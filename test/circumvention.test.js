'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');

const {
  detectNetworkContext,
  buildProbeClientHello,
  probeDpiProfile,
  auditFingerprintDrift,
  recordCleanIps,
  pickCleanIpFromPool,
  isCdnCandidateNode,
  encodeStegoPng,
  decodeStegoPng,
  encodeStegoCover,
  decodeStegoCover,
} = require('../src/circumvention');
const { computeDecayMetrics } = require('../src/tester');
const { buildConfig } = require('../src/config');
const { EngineManager } = require('../src/engine');
const { Store } = require('../src/store');
const { createApp } = require('../src/server');

test('detectNetworkContext and buildProbeClientHello produce deterministic context and RFC-like TLS ClientHello', () => {
  const ctx = detectNetworkContext();
  assert.ok(ctx.networkKey && ctx.networkKey.startsWith('net-'));
  assert.ok(typeof ctx.iface === 'string');

  const { record, handshake } = buildProbeClientHello('www.cloudflare.com');
  assert.equal(record[0], 0x16);
  assert.equal(record[1], 0x03);
  assert.equal(record[2], 0x01);
  assert.equal(handshake[0], 0x01);
  assert.ok(record.includes(Buffer.from('www.cloudflare.com', 'ascii')));
});

test('probeDpiProfile detects baseline TLS ServerHello and tests fragment strategies against a mock TLS responder', async () => {
  const srv = net.createServer((sock) => {
    sock.once('data', () => {
      // Minimal valid TLS 1.2 ServerHello header (content type 0x16, version 0x03 0x03, len)
      sock.write(Buffer.from([0x16, 0x03, 0x03, 0x00, 0x05, 0x02, 0x00, 0x00, 0x01, 0x00]));
      setTimeout(() => sock.destroy(), 30);
    });
  });
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const { port } = srv.address();
  try {
    const res = await probeDpiProfile({ host: '127.0.0.1', port, sni: 'example.com', timeoutMs: 1500 });
    assert.equal(res.baseline.ok, true);
    assert.equal(res.dpiType, 'clean');
    assert.equal(res.strategies.length, 4);
    assert.ok(res.recommended && typeof res.recommended.fragmentPreset === 'string');
  } finally {
    await new Promise((resolve) => srv.close(resolve));
  }
});

test('auditFingerprintDrift detects missing uTLS, OS drift, WS/gRPC ALPN mismatch, and Reality without SNI', () => {
  const badWs = {
    id: 'n1',
    protocol: 'vless',
    outbound: {
      type: 'vless',
      server: '1.1.1.1',
      server_port: 443,
      transport: { type: 'ws', path: '/' },
      tls: { enabled: true, alpn: ['h2'], insecure: true },
    },
  };
  const audit1 = auditFingerprintDrift(badWs, 'win32');
  const codes1 = audit1.warnings.map((w) => w.code);
  assert.ok(codes1.includes('missing_utls'));
  assert.ok(codes1.includes('alpn_ws_mismatch'));
  assert.ok(codes1.includes('insecure_tls'));
  assert.equal(audit1.riskLevel, 'high');

  const safariOnWin = {
    id: 'n2',
    protocol: 'vless',
    outbound: {
      type: 'vless',
      server: '1.1.1.1',
      server_port: 443,
      transport: { type: 'grpc', service_name: 'grpc' },
      tls: {
        enabled: true,
        server_name: 'example.com',
        alpn: ['http/1.1'],
        utls: { enabled: true, fingerprint: 'safari' },
      },
    },
  };
  const audit2 = auditFingerprintDrift(safariOnWin, 'win32');
  const codes2 = audit2.warnings.map((w) => w.code);
  assert.ok(codes2.includes('os_fp_drift'));
  assert.ok(codes2.includes('alpn_grpc_mismatch'));

  const cleanNode = {
    id: 'n3',
    protocol: 'vless',
    outbound: {
      type: 'vless',
      server: '1.1.1.1',
      server_port: 443,
      tls: {
        enabled: true,
        server_name: 'www.microsoft.com',
        utls: { enabled: true, fingerprint: 'chrome' },
        reality: { enabled: true, public_key: 'pubkey', short_id: 'abcd' },
      },
    },
  };
  const audit3 = auditFingerprintDrift(cleanNode, 'win32');
  assert.equal(audit3.score, 100);
  assert.equal(audit3.riskLevel, 'low');
});

test('computeDecayMetrics flags throttled curves with high speed drop', () => {
  const throttled = computeDecayMetrics([
    { sec: 1, bps: 2000000 },
    { sec: 3, bps: 900000 },
    { sec: 6, bps: 180000 },
  ]);
  assert.equal(throttled.throttled, true);
  assert.ok(throttled.decayRatio >= 85);

  const steady = computeDecayMetrics([
    { sec: 1, bps: 1500000 },
    { sec: 3, bps: 1650000 },
    { sec: 6, bps: 1600000 },
  ]);
  assert.equal(steady.throttled, false);
  assert.ok(steady.decayRatio < 10);
});

test('clean IP pool scoping & rotation and EngineManager circuit breaker + stall detection', () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-pool-'));
  try {
    const store = new Store(dataDir);
    const saved = recordCleanIps(store, 'net-mci', [
      { host: '104.16.1.1', port: 443, ms: 42, ok: true },
      { host: '104.16.2.2', port: 443, ms: 28, ok: true },
      { host: '104.16.3.3', port: 443, ms: 999, ok: false },
    ]);
    assert.equal(saved.length, 2);
    const best = pickCleanIpFromPool(store, 'net-mci', '104.16.2.2');
    assert.equal(best.ip, '104.16.1.1');
    assert.equal(isCdnCandidateNode({ protocol: 'vless', outbound: { type: 'vless', transport: { type: 'ws' }, tls: { enabled: true } } }), true);
    assert.equal(isCdnCandidateNode({ protocol: 'vless', outbound: { type: 'vless', tls: { enabled: true, reality: { enabled: true } } } }), false);

    const eng = new EngineManager({ dataDir, resourcesDir: dataDir, binaryPath: 'sing-box' });
    let openedEvent = null;
    eng.on('circuit-open', (ev) => { openedEvent = ev; });
    eng.recordNodeFailure('node-a', 'tls handshake timeout');
    eng.recordNodeFailure('node-a', 'eof');
    assert.equal(eng.isCircuitOpen('node-a'), false);
    eng.recordNodeFailure('node-a', 'reset by peer');
    assert.equal(eng.isCircuitOpen('node-a'), true);
    assert.ok(openedEvent && openedEvent.nodeId === 'node-a');
    eng.resetCircuitBreaker('node-a');
    assert.equal(eng.isCircuitOpen('node-a'), false);

    // Simulate stalled active proxy connections
    const now = Date.now();
    eng.active.set('c1', { id: 'c1', route: { kind: 'proxy' }, startMs: now - 15000, download: 0, upload: 512 });
    eng.active.set('c2', { id: 'c2', route: { kind: 'proxy' }, startMs: now - 12000, download: 0, upload: 256 });
    eng.active.set('c3', { id: 'c3', route: { kind: 'proxy' }, startMs: now - 12000, download: 1024, upload: 256 });
    assert.equal(eng.stalledConnectionsCount(), 2);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('buildConfig emits flow-aware split routing rules and isolated temporary LAN guest inbound', () => {
  const runtimeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-flow-'));
  try {
    const resourcesDir = path.resolve(__dirname, '..', 'resources');
    const cfg = buildConfig({
      routingMode: 'smart',
      guestUsers: [
        { id: 'g1', label: 'Guest', username: 'guest-abc', password: 'pw1', expiresAt: Date.now() + 60000 },
        { id: 'g2', label: 'Expired', username: 'guest-old', password: 'pw2', expiresAt: Date.now() - 5000 },
      ],
      settings: {
        mode: 'local',
        localPort: 2080,
        authEnabled: false,
        flowRouting: {
          enabled: true,
          interactiveTag: 'node-n1',
          bulkTag: 'node-n2',
          interactiveDomains: ['api.telegram.org'],
          bulkDomains: ['googlevideo.com'],
        },
      },
      rules: { iranDirect: false, adBlock: false, directDomains: [], proxyDomains: [], blockDomains: [], appRules: [] },
      nodes: [
        { id: 'n1', protocol: 'vless', outbound: { type: 'vless', server: '1.1.1.1', server_port: 443, uuid: '11111111-2222-3333-4444-555555555555' } },
        { id: 'n2', protocol: 'vless', outbound: { type: 'vless', server: '2.2.2.2', server_port: 443, uuid: '11111111-2222-3333-4444-555555555556' } },
      ],
    }, {
      runtimeDir,
      resourcesDir,
      mixedPort: 2080,
      apiPort: 19092,
      apiSecret: 'sec',
      nodeTags: ['node-n1', 'node-n2'],
      selectedTag: 'node-n1',
    });

    const guestInbound = cfg.inbounds.find((i) => i.tag === 'guest-in');
    assert.ok(guestInbound);
    assert.equal(guestInbound.listen, '0.0.0.0');
    assert.equal(guestInbound.listen_port, 2081);
    assert.equal(guestInbound.users.length, 1);
    assert.equal(guestInbound.users[0].username, 'guest-abc');

    assert.ok(cfg.route.rules.some((r) => r.outbound === 'node-n1' && Array.isArray(r.domain) && r.domain.includes('api.telegram.org')));
    assert.ok(cfg.route.rules.some((r) => r.outbound === 'node-n2' && Array.isArray(r.domain) && r.domain.includes('googlevideo.com')));
    assert.ok(cfg.route.rules.some((r) => r.outbound === 'node-n1' && Array.isArray(r.network) && r.network.includes('udp')));
  } finally {
    fs.rmSync(runtimeDir, { recursive: true, force: true });
  }
});

test('stego-config PNG and JSON/text covers round-trip with and without password', () => {
  const sample = 'vless://11111111-2222-3333-4444-555555555555@example.com:443#StealthNode';
  const pngPlain = encodeStegoPng(sample, '');
  assert.equal(pngPlain.subarray(0, 4).toString('hex'), '89504e47');
  assert.equal(decodeStegoPng(pngPlain, ''), sample);

  const pngEnc = encodeStegoPng(sample, 'my-secret');
  assert.throws(() => decodeStegoPng(pngEnc, 'wrong'));
  assert.equal(decodeStegoPng(pngEnc, 'my-secret'), sample);

  const jsonCover = encodeStegoCover(sample, 'pw', 'json');
  assert.ok(jsonCover.includes('telemetry.report/v2'));
  assert.equal(decodeStegoCover(jsonCover, 'pw'), sample);

  const textCover = encodeStegoCover(sample, 'pw', 'text');
  assert.ok(textCover.includes('SB-'));
  assert.equal(decodeStegoCover(textCover, 'pw'), sample);
});

test('server API supports DPI probe, fingerprint audit, clean IP pool/rotation, stego encode/decode, LAN guest, and flowRouting settings', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-circ-srv-'));
  const srv = net.createServer((sock) => {
    sock.once('data', () => {
      sock.write(Buffer.from([0x16, 0x03, 0x03, 0x00, 0x05, 0x02, 0x00, 0x00, 0x01, 0x00]));
      setTimeout(() => sock.destroy(), 20);
    });
  });
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const { port: tlsPort } = srv.address();

  const app = createApp({
    dataDir,
    resourcesDir: path.resolve(__dirname, '..', 'resources'),
    publicDir: path.resolve(__dirname, '..', 'public'),
    host: '127.0.0.1',
    port: 0,
  });
  const info = await app.listen();
  const call = async (method, p, body) => {
    const res = await fetch(info.url + p, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, json: await res.json() };
  };

  try {
    // Seed a CDN WS node without uTLS
    let r = await call('POST', '/api/nodes', {
      name: 'CDN WS Node',
      protocol: 'vless',
      host: 'cdn.example.com',
      port: tlsPort,
      outbound: {
        type: 'vless',
        server: 'cdn.example.com',
        server_port: tlsPort,
        uuid: '11111111-2222-3333-4444-555555555555',
        tls: { enabled: true },
        transport: { type: 'ws', path: '/ws' },
      },
    });
    assert.equal(r.status, 200);
    const nodeId = r.json.node.id;

    // Fingerprint audit
    r = await call('GET', `/api/nodes/${nodeId}/fingerprint-audit`);
    assert.equal(r.status, 200);
    assert.ok(r.json.audit.warnings.some((w) => w.code === 'missing_utls'));

    // DPI probe + save/apply ISP profile
    r = await call('POST', '/api/dpi/probe', { host: '127.0.0.1', port: tlsPort, sni: 'www.cloudflare.com', apply: true });
    assert.equal(r.status, 200);
    assert.equal(r.json.dpiType, 'clean');

    r = await call('GET', '/api/dpi/profiles');
    assert.equal(r.status, 200);
    assert.ok(Object.keys(r.json.profiles).length >= 1);

    // Clean IP pool scan & rotation
    r = await call('POST', '/api/clean-ip/pool/scan', { port: tlsPort, hosts: ['127.0.0.1'] });
    assert.equal(r.status, 200);
    assert.equal(r.json.pool[0].ip, '127.0.0.1');

    r = await call('POST', '/api/clean-ip/rotate', { nodeId });
    assert.equal(r.status, 200);
    assert.equal(r.json.rotated[0].ip, '127.0.0.1');
    const updatedNode = r.json.state.nodes.find((n) => n.id === nodeId);
    assert.equal(updatedNode.outbound.tls.server_name, 'cdn.example.com');
    assert.equal(updatedNode.outbound.transport.headers.Host, 'cdn.example.com');

    // Stego PNG encode -> decode & import
    r = await call('POST', '/api/stego/encode', { format: 'png', password: 'pw', text: 'vless://22222222-2222-3333-4444-555555555555@stego.example.com:443#StegoImported' });
    assert.equal(r.status, 200);
    assert.ok(r.json.dataUrl.startsWith('data:image/png;base64,'));

    r = await call('POST', '/api/stego/decode', { pngBase64: r.json.dataUrl, password: 'pw', import: true });
    assert.equal(r.status, 200);
    assert.equal(r.json.added, 1);
    assert.ok(r.json.state.nodes.some((n) => n.name === 'StegoImported'));

    // Temporary LAN guest create / list / delete
    r = await call('POST', '/api/lan/guest', { label: 'Tablet', ttlMinutes: 30 });
    assert.equal(r.status, 200);
    const gid = r.json.guest.id;
    r = await call('GET', '/api/lan/guest');
    assert.equal(r.status, 200);
    assert.equal(r.json.guests.length, 1);
    r = await call('DELETE', `/api/lan/guest/${gid}`);
    assert.equal(r.status, 200);
    assert.equal(r.json.state.guestUsers.length, 0);

    // Flow routing & circuit breaker settings
    r = await call('POST', '/api/settings', {
      settings: {
        microFailover: true,
        circuitBreakerEnabled: true,
        cleanIpAutoRotate: true,
        flowRouting: { enabled: true, interactiveTag: 'auto', bulkTag: 'auto', interactiveDomains: ['t.me'], bulkDomains: ['youtube.com'] },
      },
    });
    assert.equal(r.status, 200);
    assert.equal(r.json.state.settings.flowRouting.enabled, true);
    assert.equal(r.json.state.settings.cleanIpAutoRotate, true);

    // Circuit breaker reset endpoint
    app.engine.recordNodeFailure(nodeId, 'timeout');
    app.engine.recordNodeFailure(nodeId, 'timeout');
    app.engine.recordNodeFailure(nodeId, 'timeout');
    assert.equal(app.engine.isCircuitOpen(nodeId), true);
    r = await call('POST', '/api/engine/circuit-reset', { nodeId });
    assert.equal(r.status, 200);
    assert.equal(app.engine.isCircuitOpen(nodeId), false);
  } finally {
    await app.close().catch(() => {});
    await new Promise((resolve) => srv.close(resolve));
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
