'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const dgram = require('node:dgram');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const { Store } = require('../src/store');
const { buildConfig } = require('../src/config');
const { parseLinksText } = require('../src/parser');
const {
  TOR_BRIDGE_PRESETS,
  harvestFreeConfigs,
  generateCloudflareWorkerBundle,
  FreeSidecarManager,
  runMagicFreeConnect,
} = require('../src/free-access');
const {
  DecoyChaffGenerator,
  probeCdnFronting,
  applyFrontingToNode,
  BLACKOUT_ESSENTIAL_DOMAINS,
  BLACKOUT_BLOCK_DOMAINS,
  parseDeadDropPayload,
  resolveDeadDropSource,
  fetchSubscriptionWithMirrors,
  buildSpaPacket,
  sendSpaKnock,
} = require('../src/circumvention-extra');
const { createApp } = require('../src/server');

test('harvestFreeConfigs filters unreachable nodes and imports fastest verified TCP nodes', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-harvest-'));
  const tcpSrv = net.createServer((sock) => sock.end());
  await new Promise((resolve) => tcpSrv.listen(0, '127.0.0.1', resolve));
  const livePort = tcpSrv.address().port;

  // Find a closed port for unreachable simulation
  const closedSrv = net.createServer();
  await new Promise((resolve) => closedSrv.listen(0, '127.0.0.1', resolve));
  const deadPort = closedSrv.address().port;
  await new Promise((resolve) => closedSrv.close(resolve));

  try {
    const store = new Store(path.join(dataDir, 'store.json'));
    const liveUuid = '11111111-2222-3333-4444-555555555501';
    const deadUuid = '11111111-2222-3333-4444-555555555502';
    const mockFeedText = [
      `vless://${deadUuid}@127.0.0.1:${deadPort}?security=none#DeadFree`,
      `vless://${liveUuid}@127.0.0.1:${livePort}?security=none#LiveFree`,
    ].join('\n');

    const res = await harvestFreeConfigs(store, {
      feeds: [{ id: 'mock', url: 'https://mock.invalid/sub.txt' }],
      limit: 5,
      probeTimeoutMs: 700,
      fetchFn: async () => mockFeedText,
    });

    assert.equal(res.probed, 2);
    assert.equal(res.reachable, 1);
    assert.equal(res.added, 1);
    assert.equal(res.nodes[0].name, 'LiveFree');
    assert.ok(res.nodes[0].tags.includes('free-auto'));
    assert.equal(typeof store.getResult(res.nodes[0].id).tcp, 'number');
  } finally {
    await new Promise((resolve) => tcpSrv.close(resolve));
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('generateCloudflareWorkerBundle produces valid VLESS WS worker script and parseable share link', () => {
  const bundle = generateCloudflareWorkerBundle({
    workerHost: 'https://edge.my-user.workers.dev/',
    cleanIp: '104.16.132.229',
    wsPath: '/chat-tunnel',
  });
  assert.equal(bundle.workerHost, 'edge.my-user.workers.dev');
  assert.equal(bundle.cleanIp, '104.16.132.229');
  assert.equal(bundle.wsPath, '/chat-tunnel');
  assert.ok(bundle.workerScript.includes('cloudflare:sockets'));
  assert.ok(bundle.workerScript.includes(bundle.uuid));
  assert.ok(bundle.workerScript.includes('/chat-tunnel'));
  assert.ok(bundle.shareLink.startsWith('vless://'));

  const parsed = parseLinksText(bundle.shareLink);
  assert.equal(parsed.nodes.length, 1);
  assert.equal(parsed.nodes[0].host, '104.16.132.229');
  assert.equal(parsed.nodes[0].outbound.tls.server_name, 'edge.my-user.workers.dev');
  assert.equal(parsed.nodes[0].outbound.transport.headers.Host, 'edge.my-user.workers.dev');
});

test('runMagicFreeConnect chooses healthy node or falls back to free pool + WARP and enables anti-censorship defaults', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-magic-'));
  try {
    // Case 1: healthy existing node available
    const store1 = new Store(path.join(dataDir, 's1.json'));
    const existing = store1.addNode({
      name: 'Existing Healthy',
      protocol: 'vless',
      host: '127.0.0.1',
      port: 443,
      outbound: { type: 'vless', server: '127.0.0.1', server_port: 443, uuid: crypto.randomUUID() },
    });
    const r1 = await runMagicFreeConnect({
      store: store1,
      connectEngine: false,
      probeFn: async () => ({ ok: true, ms: 19 }),
    });
    assert.equal(r1.ok, true);
    assert.equal(r1.method, 'existing-node');
    assert.equal(r1.selected, existing.id);
    assert.equal(store1.get().settings.fragmentEnabled, true);
    assert.equal(store1.get().settings.dnsLeakProtection, true);
    assert.equal(store1.get().settings.autoFailover, true);
    assert.equal(store1.get().settings.microFailover, true);

    // Case 2: no healthy existing nodes -> harvests free pool and registers WARP
    const store2 = new Store(path.join(dataDir, 's2.json'));
    const r2 = await runMagicFreeConnect({
      store: store2,
      connectEngine: false,
      harvestFn: async (s) => {
        const added = s.addNode({
          name: 'Harvested Node',
          protocol: 'vless',
          host: '104.16.132.229',
          port: 443,
          outbound: { type: 'vless', server: '104.16.132.229', server_port: 443, uuid: crypto.randomUUID() },
        });
        return { added: 1, nodes: [added] };
      },
      scanWarpFn: async () => [{ host: '162.159.192.1', port: 2408, ok: true, ms: 30 }],
      registerWarpFn: async () => ({
        registered: true,
        privateKey: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
        peerPublicKey: 'bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=',
        endpoint: '162.159.192.1',
        port: 2408,
      }),
    });
    assert.equal(r2.ok, true);
    assert.equal(r2.method, 'free-pool');
    assert.equal(r2.harvestedCount, 1);
    assert.equal(r2.warpReady, true);
    assert.equal(store2.get().settings.warp.enabled, true);

    // Case 3: harvest yields 0 -> falls back directly to newly registered WARP
    const store3 = new Store(path.join(dataDir, 's3.json'));
    const r3 = await runMagicFreeConnect({
      store: store3,
      connectEngine: false,
      harvestFn: async () => ({ added: 0, nodes: [] }),
      scanWarpFn: async () => [],
      registerWarpFn: async () => ({
        registered: true,
        privateKey: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
        peerPublicKey: 'bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=',
        endpoint: '162.159.192.1',
        port: 2408,
      }),
    });
    assert.equal(r3.ok, true);
    assert.equal(r3.method, 'warp');
    assert.equal(r3.selected, 'warp');
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('applyFrontingToNode and probeCdnFronting update CDN server & front SNI while preserving origin Host header', async () => {
  const probeRes = await probeCdnFronting({
    edges: [{ provider: 'LocalTest', edgeIp: '127.0.0.1', port: 1, frontSni: 'speed.cloudflare.com' }],
    timeoutMs: 300,
  });
  assert.equal(probeRes.length, 1);
  assert.equal(probeRes[0].provider, 'LocalTest');

  const node = {
    id: 'f1',
    name: 'Origin WS',
    protocol: 'vless',
    host: 'origin.example.com',
    port: 443,
    outbound: {
      type: 'vless',
      server: 'origin.example.com',
      server_port: 443,
      uuid: '11111111-2222-3333-4444-555555555555',
      tls: { enabled: true, server_name: 'origin.example.com' },
      transport: { type: 'ws', path: '/ws' },
    },
  };
  applyFrontingToNode(node, {
    edgeIp: '104.16.132.229',
    frontSni: 'speed.cloudflare.com',
  });
  assert.equal(node.host, '104.16.132.229');
  assert.equal(node.outbound.server, '104.16.132.229');
  assert.equal(node.outbound.tls.server_name, 'speed.cloudflare.com');
  assert.equal(node.outbound.transport.headers.Host, 'origin.example.com');
  assert.ok(node.raw.startsWith('vless://'));
});

test('buildConfig wires blackoutMode rules, trafficShaping record_fragment, psiphon, and dnstt outbounds', () => {
  const runtimeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-nwcfg-'));
  try {
    const cfg = buildConfig({
      routingMode: 'smart',
      settings: {
        mode: 'local',
        localPort: 2080,
        blackoutMode: true,
        trafficShaping: { enabled: true, recordFragment: true },
      },
      rules: { iranDirect: false, adBlock: false, directDomains: [], proxyDomains: [], blockDomains: [], appRules: [] },
      nodes: [
        {
          id: 'n1',
          protocol: 'vless',
          outbound: {
            type: 'vless',
            server: '1.1.1.1',
            server_port: 443,
            uuid: '11111111-2222-3333-4444-555555555555',
            tls: { enabled: true, server_name: 'cdn.example.com' },
          },
        },
      ],
    }, {
      runtimeDir,
      resourcesDir: path.resolve(__dirname, '..', 'resources'),
      mixedPort: 2080,
      apiPort: 19092,
      apiSecret: 'sec',
      nodeTags: ['node-n1'],
      selectedTag: 'node-n1',
      psiphonPort: 1081,
      dnsttPort: 5300,
    });

    const n1 = cfg.outbounds.find((o) => o.tag === 'node-n1');
    assert.equal(n1.tls.record_fragment, true);

    const psiphonOb = cfg.outbounds.find((o) => o.tag === 'psiphon');
    assert.deepEqual(psiphonOb, { type: 'socks', tag: 'psiphon', server: '127.0.0.1', server_port: 1081, version: '5' });

    const dnsttOb = cfg.outbounds.find((o) => o.tag === 'dnstt');
    assert.deepEqual(dnsttOb, { type: 'socks', tag: 'dnstt', server: '127.0.0.1', server_port: 5300, version: '5' });

    const proxySel = cfg.outbounds.find((o) => o.tag === 'proxy');
    assert.ok(proxySel.outbounds.includes('psiphon'));
    assert.ok(proxySel.outbounds.includes('dnstt'));

    assert.ok(cfg.route.rules.some((r) => r.action === 'reject' && Array.isArray(r.domain) && r.domain.includes(BLACKOUT_BLOCK_DOMAINS[0])));
    assert.ok(cfg.route.rules.some((r) => r.action === 'route' && r.outbound === 'proxy' && Array.isArray(r.domain) && r.domain.includes(BLACKOUT_ESSENTIAL_DOMAINS[0])));
  } finally {
    fs.rmSync(runtimeDir, { recursive: true, force: true });
  }
});

test('dead-drop mirrors resolve DNS TXT records and HTTPS fallbacks', async () => {
  const targetUrl = 'https://mirror.example.org/sub.txt';
  const b64 = Buffer.from(targetUrl, 'utf8').toString('base64url');
  const parsed = parseDeadDropPayload(`sayeban:${b64}`);
  assert.equal(parsed.type, 'url');
  assert.equal(parsed.value, targetUrl);

  const inlineRes = await resolveDeadDropSource('dns-txt://drop.example.org', {
    resolveTxtFn: async () => [[`sayeban:${Buffer.from('vless://11111111-2222-3333-4444-555555555555@1.1.1.1:443#DnsNode', 'utf8').toString('base64url')}`]],
  });
  assert.equal(inlineRes.via, 'dns-txt-inline');
  assert.ok(inlineRes.text.includes('#DnsNode'));

  const fetched = await fetchSubscriptionWithMirrors(
    ['https://blocked.invalid/sub', 'dns-txt://backup.example.org'],
    {
      fetchFn: async (u) => {
        if (u.includes('blocked.invalid')) throw new Error('ECONNRESET');
        return 'vless://11111111-2222-3333-4444-555555555555@2.2.2.2:443#MirrorNode';
      },
      resolveTxtFn: async () => [[`sayeban:${b64}`]],
    }
  );
  assert.equal(fetched.via, 'dns-txt-url');
  assert.ok(fetched.text.includes('#MirrorNode'));
});

test('DecoyChaffGenerator humanBurst mode executes burst reads and cleans up on stop', async () => {
  let hits = 0;
  const chaff = new DecoyChaffGenerator({
    probeFn: async (target) => {
      hits += 1;
      return { ok: true, target, bytes: 512, ms: 4 };
    },
  });
  chaff.configure({ humanBurst: true, targets: ['example.com'] });
  const res = await chaff.triggerHumanBurst(3);
  assert.equal(res.ok, true);
  assert.equal(res.count, 3);
  assert.equal(hits, 3);
  assert.equal(chaff.status().burstSequences, 1);
  assert.equal(chaff.status().packetsSent, 3);
  chaff.stop();
  assert.equal(chaff.status().running, false);
});

test('buildSpaPacket and sendSpaKnock deliver authenticated UDP SPA packets and TCP port-knock sequences', async () => {
  const pkt = buildSpaPacket({ secret: 'top-secret', targetPort: 443, timestamp: 1700000000000, nonce: Buffer.from('12345678') });
  assert.equal(pkt.length, 4 + 8 + 8 + 32); // SYB1 + ts + nonce + HMAC-SHA256 = 52 bytes
  assert.equal(pkt.subarray(0, 4).toString('ascii'), 'SYB1');

  // Test UDP SPA knock against local loopback socket
  const udpSrv = dgram.createSocket('udp4');
  await new Promise((resolve) => udpSrv.bind(0, '127.0.0.1', resolve));
  const udpPort = udpSrv.address().port;
  const receivedPromise = new Promise((resolve) => udpSrv.once('message', (msg) => resolve(msg)));

  // Test TCP port-knock sequence against two local TCP servers
  const tcp1 = net.createServer((s) => s.destroy());
  const tcp2 = net.createServer((s) => s.destroy());
  await Promise.all([
    new Promise((resolve) => tcp1.listen(0, '127.0.0.1', resolve)),
    new Promise((resolve) => tcp2.listen(0, '127.0.0.1', resolve)),
  ]);
  let seqHits = 0;
  tcp1.on('connection', () => { seqHits += 1; });
  tcp2.on('connection', () => { seqHits += 1; });

  try {
    const udpRes = await sendSpaKnock({ enabled: true, mode: 'spa', secret: 'knock-key', knockPort: udpPort }, '127.0.0.1');
    assert.equal(udpRes.sent, true);
    assert.equal(udpRes.mode, 'spa');
    const pktRecv = await receivedPromise;
    assert.equal(pktRecv.subarray(0, 4).toString('ascii'), 'SYB1');

    const seqRes = await sendSpaKnock({
      enabled: true,
      mode: 'sequence',
      sequencePorts: `${tcp1.address().port},${tcp2.address().port}`,
      delayMs: 25,
    }, '127.0.0.1');
    assert.equal(seqRes.sent, true);
    assert.equal(seqRes.ports.length, 2);
    assert.equal(seqHits, 2);
  } finally {
    await new Promise((resolve) => udpSrv.close(resolve));
    await Promise.all([
      new Promise((resolve) => tcp1.close(resolve)),
      new Promise((resolve) => tcp2.close(resolve)),
    ]);
  }
});

test('server API exposes free hub, CF worker bundle, Tor presets, sidecar status, blackout toggle, mirrors, fronting, and SPA knock', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-nwapi-'));
  const udpSrv = dgram.createSocket('udp4');
  await new Promise((resolve) => udpSrv.bind(0, '127.0.0.1', resolve));
  const udpPort = udpSrv.address().port;

  // Local HTTP mock subscription server for testing mirror saving + update
  const subSrv = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('vless://11111111-2222-3333-4444-555555555599@127.0.0.1:443#LocalMirrorNode\n');
  });
  await new Promise((resolve) => subSrv.listen(0, '127.0.0.1', resolve));
  const subUrl = `http://127.0.0.1:${subSrv.address().port}/sub.txt`;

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
    // 1. State exposes sidecars, torBridgePresets, and freeFeedsCount
    let r = await call('GET', '/api/state');
    assert.equal(r.status, 200);
    assert.ok(r.json.state.sidecars && r.json.state.sidecars.psiphon && r.json.state.sidecars.dnstt);
    assert.ok(Array.isArray(r.json.state.torBridgePresets) && r.json.state.torBridgePresets.length >= 2);
    assert.ok(r.json.state.freeFeedsCount >= 3);

    // 2. Sidecar status endpoint
    r = await call('GET', '/api/sidecars/status');
    assert.equal(r.status, 200);
    assert.equal(r.json.sidecars.psiphon.status, 'stopped');
    assert.equal(r.json.sidecars.dnstt.status, 'stopped');

    // 3. FreeSidecarManager instance status sanity check
    const mgr = new FreeSidecarManager({ dataDir });
    assert.equal(mgr.statusInfo().psiphon.status, 'stopped');

    // 4. CF Worker bundle generation + importNode
    r = await call('POST', '/api/free/worker-bundle', {
      workerHost: 'free-me.workers.dev',
      cleanIp: '104.16.132.229',
      wsPath: '/free',
      importNode: true,
    });
    assert.equal(r.status, 200);
    assert.ok(r.json.workerScript.includes('cloudflare:sockets'));
    assert.ok(r.json.importedNode && r.json.importedNode.id);
    const nodeId = r.json.importedNode.id;

    // 5. Tor bridge presets GET & apply-preset
    r = await call('GET', '/api/tor/bridge-presets');
    assert.equal(r.status, 200);
    assert.equal(r.json.presets.length, Object.keys(TOR_BRIDGE_PRESETS).length);

    r = await call('POST', '/api/tor/apply-preset', { presetId: 'snowflake', start: false });
    assert.equal(r.status, 200);
    assert.equal(r.json.state.settings.tor.useBridges, true);
    assert.ok(r.json.state.settings.tor.bridges.includes('snowflake'));

    // 6. Blackout toggle + Traffic Shaping + Chaff humanBurst settings
    r = await call('POST', '/api/blackout/toggle', { enabled: true });
    assert.equal(r.status, 200);
    assert.equal(r.json.blackoutMode, true);
    assert.equal(r.json.state.settings.blackoutMode, true);

    r = await call('POST', '/api/settings', {
      settings: { trafficShaping: { enabled: true, recordFragment: true }, chaff: { humanBurst: true } },
    });
    assert.equal(r.status, 200);
    assert.equal(r.json.state.settings.trafficShaping.enabled, true);
    assert.equal(r.json.state.settings.chaff.humanBurst, true);

    // 7. Domain fronting probe + apply to node
    r = await call('POST', '/api/tools/fronting-probe', {
      edges: [{ provider: 'LocalEdge', edgeIp: '127.0.0.1', port: 1, frontSni: 'cdn.example.net' }],
      applyNodeId: nodeId,
      edgeIp: '172.64.155.10',
      frontSni: 'speed.cloudflare.com',
      targetHost: 'free-me.workers.dev',
    });
    assert.equal(r.status, 200);
    assert.equal(r.json.results.length, 1);
    assert.equal(r.json.appliedNode.host, '172.64.155.10');
    assert.equal(r.json.appliedNode.outbound.tls.server_name, 'speed.cloudflare.com');
    assert.equal(r.json.appliedNode.outbound.transport.headers.Host, 'free-me.workers.dev');

    // 8. Subscription mirrors via Dead-Drop endpoint
    r = await call('POST', '/api/subscriptions', {
      name: 'DeadDropSub',
      url: subUrl,
    });
    assert.equal(r.status, 200);
    const subId = r.json.subscription.id;

    r = await call('POST', `/api/subscriptions/${subId}/mirrors`, {
      mirrorUrls: [subUrl, 'dns-txt://drop.example.org'],
    });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json.subscription.mirrorUrls, [subUrl, 'dns-txt://drop.example.org']);

    // 9. Single-Packet Authorization (SPA) knock on loopback node
    const loopNodeRes = await call('POST', '/api/nodes', {
      name: 'SPA Loopback Node',
      protocol: 'vless',
      host: '127.0.0.1',
      port: 443,
      outbound: { type: 'vless', server: '127.0.0.1', server_port: 443, uuid: crypto.randomUUID() },
    });
    assert.equal(loopNodeRes.status, 200);
    const spaNodeId = loopNodeRes.json.node.id;

    const udpPromise = new Promise((resolve) => udpSrv.once('message', (msg) => resolve(msg)));
    r = await call('POST', `/api/nodes/${spaNodeId}/spa-knock`, {
      spa: { enabled: true, mode: 'spa', secret: 'api-spa-key', knockPort: udpPort },
    });
    assert.equal(r.status, 200);
    assert.equal(r.json.knock.sent, true);
    const recvMsg = await udpPromise;
    assert.equal(recvMsg.subarray(0, 4).toString('ascii'), 'SYB1');
  } finally {
    await new Promise((resolve) => udpSrv.close(resolve));
    await new Promise((resolve) => subSrv.close(resolve));
    await app.close().catch(() => {});
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('AmneziaWG awg:// parser & .conf generator preserve obfuscation parameters cleanly', () => {
  const { parseWireGuard } = require('../src/importer');
  const { buildAmneziaWgConfig } = require('../src/warp');

  const privKey = 'cGFzc3dvcmQtcHJpdmF0ZS1rZXktMDAwMDAwMDAwMDA=';
  const pubKey = 'bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=';
  const awgUrl = `awg://${encodeURIComponent(privKey)}@162.159.192.1:500?publickey=${encodeURIComponent(pubKey)}&address=172.16.0.2/32&mtu=1280&jc=6&jmin=45&jmax=80&s1=15&s2=25&h1=101&h2=102&h3=103&h4=104#AmneziaTest`;
  const parsed = parseWireGuard(awgUrl);
  assert.equal(parsed.protocol, 'wireguard');
  assert.equal(parsed.name, 'AmneziaTest');
  assert.equal(parsed.outbound.type, 'wireguard');
  assert.equal(parsed.amnezia.jc, 6);
  assert.equal(parsed.amnezia.h4, 104);

  const conf = buildAmneziaWgConfig({
    privateKey: privKey,
    peerPublicKey: pubKey,
    endpoint: '162.159.192.1',
    port: 500,
    addressV4: '172.16.0.2/32',
    mtu: 1280,
  }, parsed.amnezia);
  assert.ok(conf.includes('[Interface]'));
  assert.ok(conf.includes('Jc = 6'));
  assert.ok(conf.includes('Jmax = 80'));
  assert.ok(conf.includes('[Peer]'));
  assert.ok(conf.includes('Endpoint = 162.159.192.1:500'));
});

test('Outline parseSsConfPayload & resolveSsConfLink handle JSON + ss:// formats', async () => {
  const { parseSsConfPayload, resolveSsConfLink } = require('../src/importer');

  const jsonPayload = JSON.stringify({
    server: '203.0.113.10',
    server_port: 8388,
    password: 'outline-secret-password',
    method: 'chacha20-ietf-poly1305',
    prefix: 'POST ',
  });
  const nodeJson = parseSsConfPayload(jsonPayload, 'My Outline');
  assert.equal(nodeJson.protocol, 'shadowsocks');
  assert.equal(nodeJson.host, '203.0.113.10');
  assert.equal(nodeJson.port, 8388);
  assert.equal(nodeJson.outlinePrefix, 'POST ');
  assert.ok(nodeJson.raw.startsWith('ss://'));

  const resolved = await resolveSsConfLink('ssconf://mock.outline.invalid/key.json#FreeOutline', async (url) => {
    assert.equal(url, 'https://mock.outline.invalid/key.json');
    return jsonPayload;
  });
  assert.equal(resolved.name, 'FreeOutline');
  assert.equal(resolved.outbound.type, 'shadowsocks');
});

test('generateCloudServerlessBundle supports Deno Deploy and HuggingFace Spaces templates', () => {
  const { generateCloudServerlessBundle } = require('../src/free-access');

  const denoBundle = generateCloudServerlessBundle({
    provider: 'deno',
    workerHost: 'https://sayeban-edge.deno.dev',
    wsPath: '/deno-ws',
  });
  assert.equal(denoBundle.provider, 'deno');
  assert.ok(denoBundle.workerScript.includes('Deno.upgradeWebSocket'));
  assert.ok(denoBundle.workerScript.includes('Deno.connect'));
  assert.ok(denoBundle.shareLink.startsWith('vless://'));
  const parsedDeno = parseLinksText(denoBundle.shareLink);
  assert.equal(parsedDeno.nodes.length, 1);
  assert.equal(parsedDeno.nodes[0].outbound.tls.server_name, 'sayeban-edge.deno.dev');

  const hfBundle = generateCloudServerlessBundle({
    provider: 'huggingface',
    workerHost: 'user-sayeban.hf.space',
    wsPath: '/hf-ws',
  });
  assert.equal(hfBundle.provider, 'huggingface');
  assert.ok(hfBundle.workerScript.includes('sing-box'));
  assert.ok(hfBundle.workerScript.includes('7860'));
  assert.ok(hfBundle.shareLink.startsWith('vless://'));
  const parsedHf = parseLinksText(hfBundle.shareLink);
  assert.equal(parsedHf.nodes.length, 1);
  assert.equal(parsedHf.nodes[0].outbound.tls.server_name, 'user-sayeban.hf.space');
});

test('parseVpnGateCsv & fetchVpnGateRelays decode .ovpn configs and verify TCP reachability', async () => {
  const { parseVpnGateCsv, fetchVpnGateRelays } = require('../src/free-access');

  const srv = net.createServer((s) => s.end());
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const port = srv.address().port;

  try {
    const ovpn = `client\ndev tun\nproto tcp\nremote 127.0.0.1 ${port}\n`;
    const b64 = Buffer.from(ovpn, 'utf8').toString('base64');
    const csv = [
      '*vpn_servers',
      '#HostName,IP,Score,Ping,Speed,CountryLong,CountryShort,NumVpnSessions,Uptime,TotalUsers,TotalTraffic,LogType,Operator,Message,OpenVPN_ConfigData_Base64',
      `vpn-jp,127.0.0.1,999999,15,50000000,Japan,JP,120,1000,5000,100000,2weeks,vol,,${b64}`,
    ].join('\n');

    const parsed = parseVpnGateCsv(csv);
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].countryShort, 'JP');
    assert.equal(parsed[0].port, port);
    assert.equal(parsed[0].speedMbps, 50);

    const res = await fetchVpnGateRelays({
      limit: 5,
      probeTcp: true,
      fetchFn: async () => csv,
    });
    assert.equal(res.relays.length, 1);
    assert.equal(res.relays[0].tcpOk, true);
    assert.ok(res.relays[0].ovpnConfig.includes(`remote 127.0.0.1 ${port}`));
  } finally {
    await new Promise((resolve) => srv.close(resolve));
  }
});

test('buildConfig wires i2pPort and icmpPort SOCKS5 outbounds into proxy selector', () => {
  const runtimeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-i2picmp-'));
  try {
    const cfg = buildConfig({
      routingMode: 'smart',
      settings: { mode: 'local', localPort: 2080 },
      rules: { iranDirect: false, adBlock: false, directDomains: [], proxyDomains: [], blockDomains: [], appRules: [] },
      nodes: [],
    }, {
      runtimeDir,
      resourcesDir: path.resolve(__dirname, '..', 'resources'),
      mixedPort: 2080,
      apiPort: 19093,
      apiSecret: 'sec',
      nodeTags: [],
      selectedTag: 'i2p',
      i2pPort: 4447,
      icmpPort: 5400,
    });

    const i2pOb = cfg.outbounds.find((o) => o.tag === 'i2p');
    const icmpOb = cfg.outbounds.find((o) => o.tag === 'icmp');
    assert.deepEqual(i2pOb, { type: 'socks', tag: 'i2p', server: '127.0.0.1', server_port: 4447, version: '5' });
    assert.deepEqual(icmpOb, { type: 'socks', tag: 'icmp', server: '127.0.0.1', server_port: 5400, version: '5' });

    const proxySel = cfg.outbounds.find((o) => o.tag === 'proxy');
    assert.ok(proxySel.outbounds.includes('i2p'));
    assert.ok(proxySel.outbounds.includes('icmp'));
  } finally {
    fs.rmSync(runtimeDir, { recursive: true, force: true });
  }
});

test('server API supports deno/hf worker bundles, ssconf import, warp amnezia-conf, and i2p sidecar detection', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-wave2-'));
  // Seed WARP keys so /api/warp/amnezia-conf can export AmneziaWG profile without external CF API call
  const seeded = new Store(dataDir);
  seeded.ensureDefaults();
  seeded.update((s) => {
    s.settings.warp = {
      ...s.settings.warp,
      registered: true,
      privateKey: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
      peerPublicKey: 'bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=',
      addressV4: '172.16.0.2/32',
      endpoint: '162.159.192.1',
      port: 2408,
      mtu: 1280,
    };
  });
  seeded.save();

  // Mock loopback I2P SOCKS5 port listener
  const i2pSrv = net.createServer((s) => s.end());
  await new Promise((resolve) => i2pSrv.listen(0, '127.0.0.1', resolve));
  const i2pPort = i2pSrv.address().port;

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
    // 1. Deno serverless bundle
    let r = await call('POST', '/api/free/worker-bundle', {
      provider: 'deno',
      workerHost: 'my-edge.deno.dev',
      wsPath: '/deno',
    });
    assert.equal(r.status, 200);
    assert.equal(r.json.provider, 'deno');
    assert.ok(r.json.workerScript.includes('Deno.upgradeWebSocket'));

    // 2. Outline ssconf payload import
    r = await call('POST', '/api/free/ssconf', {
      name: 'Outline API Test',
      payload: JSON.stringify({
        server: '198.51.100.20',
        server_port: 9000,
        method: 'chacha20-ietf-poly1305',
        password: 'pw-test-outline',
      }),
    });
    assert.equal(r.status, 200);
    assert.equal(r.json.node.protocol, 'shadowsocks');
    assert.equal(r.json.node.host, '198.51.100.20');

    // 3. AmneziaWG config generation from WARP
    r = await call('POST', '/api/warp/amnezia-conf', {
      amnezia: { jc: 5, jmin: 40, jmax: 75 },
    });
    assert.equal(r.status, 200);
    assert.ok(r.json.configText.includes('Jc = 5'));
    assert.ok(r.json.configText.includes('Endpoint = 162.159.192.1:2408'));

    // 4. I2P sidecar start (auto-detects local listening port) & stop
    r = await call('POST', '/api/sidecars/i2p/start', { socksPort: i2pPort });
    assert.equal(r.status, 200);
    assert.equal(r.json.i2p.status, 'running');
    assert.equal(r.json.i2p.socksPort, i2pPort);

    r = await call('POST', '/api/sidecars/i2p/stop', {});
    assert.equal(r.status, 200);
    assert.equal(r.json.sidecars.i2p.status, 'stopped');

    // 5. TOR presets include webrtc_turn
    r = await call('GET', '/api/tor/bridge-presets');
    assert.equal(r.status, 200);
    assert.ok(r.json.presets.some((p) => p.id === 'webrtc_turn'));
  } finally {
    await new Promise((resolve) => i2pSrv.close(resolve));
    await app.close().catch(() => {});
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

