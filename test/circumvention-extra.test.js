'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const dgram = require('node:dgram');

const { Store } = require('../src/store');
const { buildNodeFromEditor } = require('../src/serializer');
const {
  DecoyChaffGenerator,
  buildQuicInitialPacket,
  probeUdpQuic,
  detectCanaryShifts,
  discoverNeighborSnis,
  adaptNodeTlsProfile,
  P2PShareManager,
  recordOperatorSlaSample,
  computeOperatorSlaReport,
} = require('../src/circumvention-extra');
const { analyzeEnvironment } = require('../src/advisor');
const { createApp } = require('../src/server');

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-extra-test-'));
}

async function httpJson(baseUrl, method, route, body) {
  const res = await fetch(`${baseUrl}${route}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

test('DecoyChaffGenerator sends jittered bursts and tracks stats cleanly', async () => {
  const probed = [];
  const chaff = new DecoyChaffGenerator({
    probeFn: async (target, maxBytes) => {
      probed.push({ target, maxBytes });
      return { ok: true, target, bytes: 1024, ms: 12 };
    },
  });

  chaff.configure({
    intensity: 'medium',
    targets: ['www.aparat.com', 'www.cloudflare.com'],
    enabled: false,
  });
  assert.equal(chaff.status().running, false);

  const burst = await chaff.triggerBurst('www.aparat.com');
  assert.equal(burst.ok, true);
  assert.equal(burst.stats.packetsSent, 1);
  assert.equal(burst.stats.bytesGenerated, 1024);
  assert.equal(probed[0].target, 'www.aparat.com');
  assert.equal(probed[0].maxBytes, 12288);

  chaff.start();
  assert.equal(chaff.status().running, true);
  chaff.stop();
  assert.equal(chaff.status().running, false);
});

test('Canary Radar builds valid QUIC Initial, probes loopback UDP, and detects shifts', async () => {
  const pkt = buildQuicInitialPacket();
  assert.equal(pkt.length, 1200);
  assert.equal(pkt.readUInt32BE(1), 0x00000001);

  const udpSrv = dgram.createSocket('udp4');
  await new Promise((resolve) => udpSrv.bind(0, '127.0.0.1', resolve));
  const { port } = udpSrv.address();
  udpSrv.on('message', (msg, rinfo) => {
    udpSrv.send(Buffer.from([0xc0, 0x00, 0x00, 0x01]), rinfo.port, rinfo.address);
  });

  const probe = await probeUdpQuic('127.0.0.1', port, 1000);
  await new Promise((resolve) => udpSrv.close(resolve));

  assert.equal(probe.ok, true);
  assert.equal(probe.stage, 'quic_reply');

  const shifts = detectCanaryShifts(
    { quic443: true, doq853: true, dohOk: true, echAvailable: true, tls443: true },
    { quic443: false, doq853: false, dohOk: false, echAvailable: false, tls443: false }
  );
  assert.deepEqual(shifts.sort(), [
    'doh_blocked',
    'doq_blocked',
    'ech_stripped',
    'quic_udp_dropped',
    'sni_tls_blocked',
  ]);
});

test('Adaptive ALPN, uTLS & Neighbor SNI Rotator adapts WS and gRPC nodes using TLS probe', async () => {
  // Local loopback responder returning a TLS ServerHello record when a ClientHello arrives
  const srv = net.createServer((sock) => {
    sock.once('data', () => {
      sock.write(Buffer.from([0x16, 0x03, 0x03, 0x00, 0x04, 0x02, 0x00, 0x00, 0x00]));
      sock.end();
    });
  });
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const { port } = srv.address();

  try {
    const wsNode = buildNodeFromEditor({
      name: 'WS Node',
      protocol: 'vless',
      host: '127.0.0.1',
      port,
      outbound: {
        type: 'vless',
        server: '127.0.0.1',
        server_port: port,
        uuid: '11111111-2222-3333-4444-555555555555',
        transport: { type: 'ws', path: '/ws', headers: { Host: 'example.com' } },
        tls: { enabled: true, server_name: 'blocked.example.com' },
      },
    });

    const adapted = await adaptNodeTlsProfile(wsNode, {
      candidates: ['cdn.jsdelivr.net'],
      apply: true,
      platform: 'linux',
    });
    assert.equal(adapted.applied, true);
    assert.deepEqual(adapted.proposal.alpn, ['http/1.1']);
    assert.equal(adapted.proposal.fingerprint, 'chrome');
    assert.ok(adapted.node.outbound.tls.server_name);
    assert.ok(adapted.node.raw.includes('alpn=http%2F1.1') || adapted.node.raw.includes('alpn=http/1.1'));

    const grpcNode = buildNodeFromEditor({
      name: 'gRPC Node',
      protocol: 'trojan',
      host: '127.0.0.1',
      port,
      outbound: {
        type: 'trojan',
        server: '127.0.0.1',
        server_port: port,
        password: 'pass',
        transport: { type: 'grpc', service_name: 'grpc' },
        tls: { enabled: true, server_name: 'blocked.example.com' },
      },
    });
    const grpcAdapted = await adaptNodeTlsProfile(grpcNode, { apply: false, platform: 'darwin' });
    assert.deepEqual(grpcAdapted.proposal.alpn, ['h2']);
    assert.equal(grpcAdapted.proposal.fingerprint, 'safari');

    const disc = await discoverNeighborSnis({ host: '127.0.0.1', port, candidates: ['www.microsoft.com'], timeoutMs: 800 });
    assert.ok(disc.results.some((r) => r.ok && r.sni === 'www.microsoft.com'));
  } finally {
    await new Promise((resolve) => srv.close(resolve));
  }
});

test('P2PShareManager performs X25519 ECDH + HKDF + AES-256-GCM exchange and rejects wrong PIN', () => {
  const mgr = new P2PShareManager();
  const offerRes = mgr.createOffer({
    nodes: [{ raw: 'vless://11111111-2222-3333-4444-555555555555@1.1.1.1:443?type=tcp#P2PTest' }],
    label: 'Alice',
    ttlMinutes: 10,
    lanHost: '127.0.0.1',
    webPort: 3000,
  });

  const parsedOffer = P2PShareManager.parseOfferToken(offerRes.offerToken);
  assert.equal(parsedOffer.id, offerRes.id);

  const clientKeys = P2PShareManager.createClientEphemeralKeys();
  assert.throws(() => mgr.respondToExchange({
    sessionId: offerRes.id,
    peerPublicKeyB64: clientKeys.publicKeyB64,
    pin: '000000',
  }));

  const packet = mgr.respondToExchange({
    sessionId: offerRes.id,
    peerPublicKeyB64: clientKeys.publicKeyB64,
    pin: offerRes.pin,
  });

  const decrypted = P2PShareManager.decryptExchangePacket({
    clientPrivateKeyPem: clientKeys.privateKeyPem,
    serverPublicKeyB64: packet.serverPublicKeyB64,
    pin: offerRes.pin,
    salt: packet.salt,
    iv: packet.iv,
    tag: packet.tag,
    ciphertext: packet.ciphertext,
  });
  assert.equal(decrypted.label, 'Alice');
  assert.equal(decrypted.links.length, 1);
  assert.ok(decrypted.links[0].includes('P2PTest'));
});

test('Operator SLA scoring ranks healthy node over throttled node per networkKey', () => {
  const dir = makeTempDir();
  const store = new Store(dir);
  store.ensureDefaults();

  const n1 = store.addNode({
    name: 'Fast Clean Node',
    protocol: 'vless',
    host: '1.1.1.1',
    port: 443,
    raw: 'vless://11111111-2222-3333-4444-555555555555@1.1.1.1:443#Fast',
    outbound: { type: 'vless', server: '1.1.1.1', server_port: 443, uuid: '11111111-2222-3333-4444-555555555555' },
  });
  const n2 = store.addNode({
    name: 'Throttled Flaky Node',
    protocol: 'vless',
    host: '2.2.2.2',
    port: 443,
    raw: 'vless://11111111-2222-3333-4444-555555555555@2.2.2.2:443#Slow',
    outbound: { type: 'vless', server: '2.2.2.2', server_port: 443, uuid: '11111111-2222-3333-4444-555555555555' },
  });

  recordOperatorSlaSample(store, 'mci:10.10.0', { nodeId: n1.id, ok: true, delayMs: 85, downBps: 1400000, throttled: false });
  recordOperatorSlaSample(store, 'mci:10.10.0', { nodeId: n1.id, ok: true, delayMs: 90, downBps: 1500000, throttled: false });
  recordOperatorSlaSample(store, 'mci:10.10.0', { nodeId: n2.id, ok: false, delayMs: 950, downBps: 100000, throttled: true });
  recordOperatorSlaSample(store, 'mci:10.10.0', { nodeId: n2.id, ok: true, delayMs: 980, downBps: 90000, throttled: true });

  const report = computeOperatorSlaReport(store, 'mci:10.10.0');
  assert.equal(report.bestNodeId, n1.id);
  assert.ok(report.nodes[0].score > report.nodes[1].score);
});

test('Server APIs integrate Chaff, Canary Radar, Adapt-TLS, Live P2P Exchange, Operator SLA, and Advisor', async () => {
  const dirA = makeTempDir();
  const dirB = makeTempDir();
  const resDir = path.join(__dirname, '..', 'resources');
  const pubDir = path.join(__dirname, '..', 'public');

  const appA = createApp({ dataDir: dirA, resourcesDir: resDir, publicDir: pubDir, host: '127.0.0.1', port: 0, version: '1.0.0' });
  const appB = createApp({ dataDir: dirB, resourcesDir: resDir, publicDir: pubDir, host: '127.0.0.1', port: 0, version: '1.0.0' });

  const mockTls = net.createServer((sock) => {
    sock.once('data', () => {
      sock.write(Buffer.from([0x16, 0x03, 0x03, 0x00, 0x04, 0x02, 0x00, 0x00, 0x00]));
      sock.end();
    });
  });

  try {
    await new Promise((resolve) => mockTls.listen(0, '127.0.0.1', resolve));
    const tlsPort = mockTls.address().port;

    const infoA = await appA.listen();
    const infoB = await appB.listen();

    // 1. Add nodes to A
    const imp = await httpJson(infoA.url, 'POST', '/api/import', {
      text: `vless://11111111-2222-3333-4444-555555555555@127.0.0.1:${tlsPort}?type=ws&security=tls&sni=blocked.test#AlphaWS\nvless://11111111-2222-3333-4444-555555555555@1.0.0.1:443?type=tcp#BetaTCP`,
    });
    assert.equal(imp.status, 200);
    assert.equal(imp.data.added, 2);
    const nodeWs = imp.data.state.nodes.find((n) => n.name === 'AlphaWS');
    const nodeBeta = imp.data.state.nodes.find((n) => n.name === 'BetaTCP');

    // 2. Live P2P Exchange: A creates offer -> B accepts & imports over HTTP with ECDH
    const offer = await httpJson(infoA.url, 'POST', '/api/p2p/offer', {
      label: 'PeerA',
      lanHost: '127.0.0.1',
      ids: [nodeBeta.id],
    });
    assert.equal(offer.status, 200);
    assert.ok(offer.data.offerToken.startsWith('SBP2P-'));
    assert.equal(offer.data.count, 1);

    const wrongPin = await httpJson(infoB.url, 'POST', '/api/p2p/accept', {
      offerToken: offer.data.offerToken,
      pin: '000000',
    });
    assert.equal(wrongPin.status, 403);

    const acceptOk = await httpJson(infoB.url, 'POST', '/api/p2p/accept', {
      offerToken: offer.data.offerToken,
      pin: offer.data.pin,
    });
    assert.equal(acceptOk.status, 200);
    assert.equal(acceptOk.data.added, 1);
    assert.equal(acceptOk.data.state.nodes[0].name, 'BetaTCP');

    // 3. Chaff toggle + status
    const chaffOn = await httpJson(infoA.url, 'POST', '/api/chaff/toggle', { enabled: true, intensity: 'medium', targets: ['www.aparat.com'] });
    assert.equal(chaffOn.status, 200);
    assert.equal(chaffOn.data.chaff.running, true);
    assert.equal(chaffOn.data.chaff.intensity, 'medium');
    const chaffOff = await httpJson(infoA.url, 'POST', '/api/chaff/toggle', { enabled: false });
    assert.equal(chaffOff.data.chaff.running, false);

    // 4. Adapt-TLS API on WS node
    const adaptRes = await httpJson(infoA.url, 'POST', `/api/nodes/${nodeWs.id}/adapt-tls`, {
      candidates: ['www.microsoft.com'],
      apply: true,
    });
    assert.equal(adaptRes.status, 200);
    assert.equal(adaptRes.data.applied, true);
    assert.deepEqual(adaptRes.data.proposal.alpn, ['http/1.1']);

    // 5. Canary Radar scan & history (fast localhost probe)
    const scanRes = await httpJson(infoA.url, 'POST', '/api/canary/scan', {
      quicHost: '127.0.0.1',
      dohHost: '127.0.0.1',
      timeoutMs: 300,
    });
    assert.equal(scanRes.status, 200);
    assert.ok(scanRes.data.entry.id);
    const histRes = await httpJson(infoA.url, 'GET', '/api/canary/history');
    assert.equal(histRes.status, 200);
    assert.equal(histRes.data.timeline.length, 1);

    // 6. Operator SLA sample + switch-best
    const slaS1 = await httpJson(infoA.url, 'POST', '/api/sla/sample', {
      nodeId: nodeBeta.id,
      ok: true,
      delayMs: 65,
      downBps: 1800000,
    });
    assert.equal(slaS1.status, 200);
    const slaSwitch = await httpJson(infoA.url, 'POST', '/api/sla/switch-best', {});
    assert.equal(slaSwitch.status, 200);
    assert.equal(slaSwitch.data.switchedTo.id, nodeBeta.id);
    assert.equal(slaSwitch.data.state.selected, nodeBeta.id);

    // 7. Advisor flags canary shifts cleanly
    const adv = analyzeEnvironment({
      ...appA.store.get(),
      canaryTimeline: [{ id: 'c1', shifts: ['quic_udp_dropped'], tls443: false }],
    }, { stalledCount: 2 });
    assert.ok(adv.suggestions.some((s) => s.id.startsWith('canary-shift-')));
    assert.ok(adv.suggestions.some((s) => s.id === 'enable-decoy-chaff'));
  } finally {
    await new Promise((resolve) => mockTls.close(resolve));
    await appA.close();
    await appB.close();
  }
});
