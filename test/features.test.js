'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { buildNodeFromEditor, outboundToShareLink } = require('../src/serializer');
const { parseLinksText } = require('../src/parser');
const { generateWireGuardKeypair, buildWarpOutbound, buildWarpShareLink, scanCleanCloudflareIps } = require('../src/warp');
const { analyzeEnvironment, listRunningProcesses, PRESET_PROFILES } = require('../src/advisor');
const { buildConfig, findLocalRuleSet } = require('../src/config');
const { createBackupEnvelope, parseBackupEnvelope, checkPortAvailable, getLanInfo, normalizeBenchmarkUrl } = require('../src/backup');
const { buildKillSwitchPlan } = require('../src/killswitch');
const { createApp } = require('../src/server');

test('serializer builds and round-trips VLESS Reality, Trojan, VMess, and WireGuard nodes', () => {
  const vless = buildNodeFromEditor({
    name: 'DE Reality',
    protocol: 'vless',
    host: '1.2.3.4',
    port: 443,
    detourNodeId: 'warp',
    fragment: { enabled: true, fallbackDelay: '200ms' },
    outbound: {
      type: 'vless',
      server: '1.2.3.4',
      server_port: 443,
      uuid: '11111111-2222-3333-4444-555555555555',
      flow: 'xtls-rprx-vision',
      tls: {
        enabled: true,
        server_name: 'www.microsoft.com',
        utls: { enabled: true, fingerprint: 'chrome' },
        reality: { enabled: true, public_key: 'abcDEF123456', short_id: 'a1b2' },
      },
    },
  });
  assert.equal(vless.protocol, 'vless');
  assert.equal(vless.detourNodeId, 'warp');
  assert.ok(vless.raw.startsWith('vless://'));
  const reparsed = parseLinksText(vless.raw);
  assert.equal(reparsed.nodes.length, 1);
  assert.equal(reparsed.nodes[0].outbound.tls.reality.public_key, 'abcDEF123456');

  const trojan = buildNodeFromEditor({
    name: 'NL Trojan WS',
    protocol: 'trojan',
    host: 'nl.example.com',
    port: 443,
    outbound: {
      type: 'trojan',
      server: 'nl.example.com',
      server_port: 443,
      password: 'secret-password',
      transport: { type: 'ws', path: '/ws', headers: { Host: 'cdn.example.com' } },
      tls: { enabled: true, server_name: 'cdn.example.com' },
    },
  });
  assert.ok(trojan.raw.startsWith('trojan://'));
  assert.equal(parseLinksText(trojan.raw).nodes[0].outbound.transport.path, '/ws');

  assert.throws(() => buildNodeFromEditor({ protocol: 'vless', host: '', port: 443, outbound: {} }));
  assert.throws(() => buildNodeFromEditor({ protocol: 'vless', host: '1.1.1.1', port: 70000, outbound: {} }));
  assert.throws(() => buildNodeFromEditor({ protocol: 'unknown', host: '1.1.1.1', port: 443, outbound: {} }));
});

test('warp keygen creates valid X25519 keys, outbound, and parseable wireguard share link', () => {
  const keys = generateWireGuardKeypair();
  assert.equal(Buffer.from(keys.privateKey, 'base64').length, 32);
  assert.equal(Buffer.from(keys.publicKey, 'base64').length, 32);

  const warp = {
    privateKey: keys.privateKey,
    peerPublicKey: 'bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=',
    endpoint: '162.159.192.1',
    port: 2408,
    addressV4: '172.16.0.2/32',
    addressV6: '2606:4700:110::2/128',
    reserved: [12, 34, 56],
    mtu: 1280,
  };
  const ob = buildWarpOutbound(warp);
  assert.equal(ob.type, 'wireguard');
  assert.equal(ob.tag, 'warp');
  assert.deepEqual(ob.reserved, [12, 34, 56]);

  const link = buildWarpShareLink(warp);
  assert.ok(link.startsWith('wireguard://'));
  const parsed = parseLinksText(link);
  assert.equal(parsed.nodes.length, 1);
  assert.equal(parsed.nodes[0].outbound.server, '162.159.192.1');
});

test('buildConfig wires WARP, Tor, proxy chaining, fragment, mux, gaming mode, and kill switch', () => {
  const runtimeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-cfg2-'));
  try {
    const resourcesDir = path.resolve(__dirname, '..', 'resources');
    const warpOutbound = buildWarpOutbound({
      privateKey: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
      peerPublicKey: 'bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=',
      endpoint: '162.159.192.1',
      port: 2408,
    });
    const cfg = buildConfig({
      routingMode: 'smart',
      settings: {
        mode: 'tun',
        localPort: 2080,
        remoteDns: '1.1.1.1',
        killSwitch: true,
        gamingMode: true,
        fragmentEnabled: true,
        muxEnabled: true,
        muxProtocol: 'h2mux',
      },
      rules: { iranDirect: true, adBlock: true, directDomains: [], proxyDomains: [], blockDomains: [], appRules: [] },
      nodes: [
        {
          id: 'n1',
          protocol: 'vless',
          detourNodeId: 'warp',
          outbound: { type: 'vless', server: '1.1.1.1', server_port: 443, uuid: '11111111-2222-3333-4444-555555555555', tls: { enabled: true, server_name: 'a.com' } },
        },
        {
          id: 'n2',
          protocol: 'vless',
          detourNodeId: 'n2', // self-loop must be ignored
          outbound: { type: 'vless', server: '2.2.2.2', server_port: 443, uuid: '11111111-2222-3333-4444-555555555555', flow: 'xtls-rprx-vision', tls: { enabled: true, server_name: 'b.com' } },
        },
      ],
    }, {
      runtimeDir,
      resourcesDir,
      mixedPort: 2080,
      apiPort: 19090,
      apiSecret: 'sec',
      nodeTags: ['node-n1', 'node-n2'],
      selectedTag: 'node-n1',
      warpOutbound,
      torPort: 19050,
    });

    const proxySel = cfg.outbounds.find((o) => o.tag === 'proxy');
    assert.ok(proxySel.outbounds.includes('warp'));
    assert.ok(proxySel.outbounds.includes('tor'));

    const n1 = cfg.outbounds.find((o) => o.tag === 'node-n1');
    assert.equal(n1.detour, 'warp');
    assert.equal(n1.tls.fragment, true);
    assert.equal(n1.multiplex.enabled, true);

    const n2 = cfg.outbounds.find((o) => o.tag === 'node-n2');
    assert.equal(n2.detour, undefined);
    assert.equal(n2.multiplex, undefined); // flow xtls-rprx-vision cannot use mux

    const tun = cfg.inbounds.find((i) => i.tag === 'tun-in');
    assert.equal(tun.mtu, 1400);
    assert.equal(tun.udp_timeout, '5m');

    // Kill switch disables iranDirect bypass in DNS and routing
    assert.equal(cfg.dns.final, 'dns-remote');
    assert.equal(cfg.route.final, 'proxy');
    assert.equal(cfg.dns.rules.length, 0);
    assert.ok(!cfg.route.rule_set.some((rs) => rs.tag === 'iran-domains' && cfg.route.rules.some((r) => Array.isArray(r.rule_set) && r.rule_set.includes('iran-domains'))));
  } finally {
    fs.rmSync(runtimeDir, { recursive: true, force: true });
  }
});

test('advisor detects TLS interference, missing uTLS, DNS leak, quarantine, and lists processes', async () => {
  const report = analyzeEnvironment({
    selected: 'n1',
    settings: {
      fragmentEnabled: false,
      muxEnabled: false,
      dnsLeakProtection: false,
      autoFailover: false,
      warp: { registered: true, enabled: false },
    },
    nodes: [
      {
        id: 'n1',
        name: 'WS Node',
        protocol: 'vless',
        host: 'ws.example.com',
        port: 443,
        quarantine: false,
        outbound: {
          type: 'vless',
          server: 'ws.example.com',
          server_port: 443,
          uuid: '11111111-2222-3333-4444-555555555555',
          tls: { enabled: true, server_name: 'ws.example.com' },
          transport: { type: 'ws', path: '/' },
        },
      },
      {
        id: 'n2',
        name: 'Bad Node',
        protocol: 'trojan',
        host: 'bad.example.com',
        port: 443,
        quarantine: true,
        outbound: { type: 'trojan', server: 'bad.example.com', server_port: 443, password: 'x' },
      },
    ],
    results: { n1: { tcp: 45, ok: false } },
  }, {}, { dnsLeak: { leakDetected: true }, advPing: { loss: 35 } });

  const ids = report.suggestions.map((s) => s.id);
  assert.ok(ids.includes('enable-fragment'));
  assert.ok(ids.includes('fix-utls-n1'));
  assert.ok(ids.includes('enable-mux'));
  assert.ok(ids.includes('fix-dns-leak'));
  assert.ok(ids.includes('enable-failover'));
  assert.ok(ids.includes('recover-quarantine'));
  assert.ok(ids.includes('chain-warp'));
  assert.equal(report.quarantinedCount, 1);
  assert.ok(PRESET_PROFILES.some((p) => p.id === 'anti_censorship_ir'));

  const procs = await listRunningProcesses();
  assert.ok(Array.isArray(procs.running));
  assert.ok(Array.isArray(procs.common));
  assert.ok(procs.running.length + procs.common.length > 0);
});

test('scanCleanCloudflareIps probes endpoints and sorts reachable first', async () => {
  const srv = net.createServer((sock) => sock.end());
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const { port } = srv.address();
  try {
    const eps = await scanCleanCloudflareIps({ port, hosts: ['127.0.0.1'] });
    assert.equal(eps.length, 1);
    assert.equal(eps[0].host, '127.0.0.1');
    assert.equal(eps[0].ok, true);
    assert.equal(typeof eps[0].ms, 'number');
  } finally {
    await new Promise((resolve) => srv.close(resolve));
  }
});

test('server API supports creating/editing configs, pinning, advisor, presets, clean IP apply, processes, and security lock', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-feat-'));
  let changedSettings = null;
  const app = createApp({
    dataDir,
    resourcesDir: path.resolve(__dirname, '..', 'resources'),
    publicDir: path.resolve(__dirname, '..', 'public'),
    host: '127.0.0.1',
    port: 0,
    onSettingsChanged: (s) => { changedSettings = s; },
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
    // 1. Create config via v2ray editor endpoint
    let r = await call('POST', '/api/nodes', {
      name: 'Custom VLESS',
      protocol: 'vless',
      host: 'custom.example.com',
      port: 443,
      detourNodeId: 'warp',
      fragment: { enabled: true, fallbackDelay: '200ms' },
      outbound: {
        type: 'vless',
        server: 'custom.example.com',
        server_port: 443,
        uuid: '11111111-2222-3333-4444-555555555555',
        tls: { enabled: true },
        transport: { type: 'ws', path: '/ws' },
      },
    });
    assert.equal(r.status, 200);
    const id = r.json.node.id;
    assert.equal(r.json.node.detourNodeId, 'warp');
    assert.ok(r.json.node.raw.startsWith('vless://'));

    // 2. Apply clean IP preserves SNI & WS Host header
    r = await call('POST', `/api/nodes/${id}/apply-ip`, { ip: '104.16.132.229' });
    assert.equal(r.status, 200);
    assert.equal(r.json.node.host, '104.16.132.229');
    assert.equal(r.json.node.outbound.server, '104.16.132.229');
    assert.equal(r.json.node.outbound.tls.server_name, 'custom.example.com');
    assert.equal(r.json.node.outbound.transport.headers.Host, 'custom.example.com');

    // 3. Full edit via PUT /api/nodes/:id
    r = await call('PUT', `/api/nodes/${id}`, {
      name: 'Edited VLESS',
      port: 8443,
      outbound: {
        ...r.json.node.outbound,
        server_port: 8443,
      },
    });
    assert.equal(r.status, 200);
    assert.equal(r.json.node.port, 8443);
    assert.match(r.json.node.raw, /:8443\?/);

    // 4. Pin & unpin via /meta and /bulk
    r = await call('PUT', `/api/nodes/${id}/meta`, { pinned: true, quarantine: true });
    assert.equal(r.status, 200);
    assert.equal(r.json.node.pinned, true);
    assert.equal(r.json.node.quarantine, true);

    r = await call('POST', '/api/nodes/bulk', { ids: [id], action: 'pin', value: false });
    assert.equal(r.status, 200);
    assert.equal(r.json.state.nodes.find((n) => n.id === id).pinned, false);

    // 5. Smart Advisor GET, apply uTLS + unquarantine-all, and Preset apply
    r = await call('GET', '/api/advisor');
    assert.equal(r.status, 200);
    assert.equal(r.json.quarantinedCount, 1);
    assert.ok(Array.isArray(r.json.suggestions) && r.json.suggestions.length > 0);

    r = await call('POST', '/api/advisor/apply', { action: { type: 'node-utls', nodeId: id, fingerprint: 'chrome' } });
    assert.equal(r.status, 200);
    assert.equal(r.json.state.nodes.find((n) => n.id === id).outbound.tls.utls.fingerprint, 'chrome');

    r = await call('POST', '/api/advisor/apply', { action: { type: 'unquarantine-all' } });
    assert.equal(r.status, 200);
    assert.equal(r.json.state.nodes.find((n) => n.id === id).quarantine, false);

    r = await call('POST', '/api/advisor/preset', { id: 'anti_censorship_ir' });
    assert.equal(r.status, 200);
    assert.equal(r.json.state.settings.fragmentEnabled, true);
    assert.equal(r.json.state.settings.autoFailover, true);

    // 6. Processes & CDN scan endpoint
    r = await call('GET', '/api/processes');
    assert.equal(r.status, 200);
    assert.ok(Array.isArray(r.json.running) && Array.isArray(r.json.common));

    r = await call('POST', '/api/cdn/scan', { port: info.port, hosts: ['127.0.0.1'] });
    assert.equal(r.status, 200);
    assert.equal(r.json.endpoints[0].ok, true);

    // 7. Instant settings toggles (killSwitch, gamingMode, language, autoStart, autoConnect) + callback hook
    r = await call('POST', '/api/settings', {
      settings: { killSwitch: true, gamingMode: true, language: 'en', autoStart: true, autoConnect: true },
    });
    assert.equal(r.status, 200);
    assert.equal(r.json.state.settings.killSwitch, true);
    assert.equal(r.json.state.settings.gamingMode, true);
    assert.equal(r.json.state.settings.language, 'en');
    assert.equal(r.json.state.settings.autoStart, true);
    assert.equal(r.json.state.settings.autoConnect, true);
    assert.equal(changedSettings && changedSettings.autoStart, true);

    // 8. Security PIN lock & pinHash secrecy
    r = await call('POST', '/api/lock/set', { pin: '2468', maskSensitive: true });
    assert.equal(r.status, 200);
    assert.equal(r.json.state.settings.securityLock.enabled, true);
    assert.equal(r.json.state.settings.securityLock.maskSensitive, true);
    assert.equal(r.json.state.settings.securityLock.pinHash, undefined);

    r = await call('POST', '/api/lock/verify', { pin: '0000' });
    assert.equal(r.status, 403);
    r = await call('POST', '/api/lock/verify', { pin: '2468' });
    assert.equal(r.status, 200);
    r = await call('POST', '/api/lock/disable', { pin: '2468' });
    assert.equal(r.status, 200);
    assert.equal(r.json.state.settings.securityLock.enabled, false);

    // 9. DNS leak check when disconnected returns structured response
    r = await call('GET', '/api/dns-leak');
    assert.equal(r.status, 200);
    assert.equal(r.json.connected, false);

    // 10. Port check, LAN info, Rule-Sets status, and Encrypted Backup Export/Import
    r = await call('GET', `/api/port/check?port=${info.port}`);
    assert.equal(r.status, 200);
    assert.equal(r.json.free, false);

    r = await call('GET', '/api/network/lan-info');
    assert.equal(r.status, 200);
    assert.ok(r.json.httpUrl.startsWith('http://'));
    assert.ok(r.json.socksUrl.startsWith('socks5://'));

    r = await call('GET', '/api/rules/sets-status');
    assert.equal(r.status, 200);
    assert.equal(r.json.items.length, 3);

    r = await call('POST', '/api/backup/export', { password: 'secret-pass' });
    assert.equal(r.status, 200);
    assert.equal(r.json.envelope.encrypted, true);
    const envelope = r.json.envelope;

    // Wrong password fails
    r = await call('POST', '/api/backup/import', { data: envelope, password: 'wrong' });
    assert.equal(r.status, 400);

    // Correct password restores
    r = await call('POST', '/api/backup/import', { data: envelope, password: 'secret-pass', merge: false });
    assert.equal(r.status, 200);
    assert.ok(r.json.state.nodes.some((n) => n.id === id));
  } finally {
    await app.close().catch(() => {});
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('offline cached .srs rulesets, record_fragment, and backup encryption helpers work cleanly', async () => {
  const runtimeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-srs-'));
  try {
    const cacheDir = path.join(runtimeDir, 'rules-cache');
    fs.mkdirSync(cacheDir, { recursive: true });
    fs.writeFileSync(path.join(cacheDir, 'geosite-ir.srs'), Buffer.alloc(128, 1));
    assert.ok(findLocalRuleSet('geosite-ir', runtimeDir, null));

    const cfg = buildConfig({
      routingMode: 'smart',
      settings: { mode: 'local', localPort: 2080, fragmentEnabled: true, fragmentFallbackDelay: '100ms', recordFragment: true },
      rules: { iranDirect: true, adBlock: false, directDomains: [], proxyDomains: [], blockDomains: [], appRules: [] },
      nodes: [{ id: 'x1', protocol: 'vless', outbound: { type: 'vless', server: '1.1.1.1', server_port: 443, uuid: '11111111-2222-3333-4444-555555555555', tls: { enabled: true, server_name: 'a.com' } } }],
    }, {
      runtimeDir,
      resourcesDir: path.resolve(__dirname, '..', 'resources'),
      mixedPort: 2080,
      apiPort: 19091,
      apiSecret: 'sec',
      nodeTags: ['node-x1'],
      selectedTag: 'node-x1',
    });

    const irRule = cfg.route.rule_set.find((rs) => rs.tag === 'geosite-ir');
    assert.equal(irRule.type, 'local');
    assert.equal(irRule.format, 'binary');
    const ob = cfg.outbounds.find((o) => o.tag === 'node-x1');
    assert.equal(ob.tls.fragment_fallback_delay, '100ms');
    assert.equal(ob.tls.record_fragment, true);

    const env = createBackupEnvelope({ nodes: [{ id: '1', name: 'A', protocol: 'vless', host: '1.1.1.1', port: 443, outbound: { type: 'vless', server: '1.1.1.1', server_port: 443 } }], settings: { localPort: 2085, securityLock: { pinHash: 'secret' } } }, 'pw123');
    assert.equal(env.encrypted, true);
    assert.throws(() => parseBackupEnvelope(env, 'bad'));
    const dec = parseBackupEnvelope(env, 'pw123');
    assert.equal(dec.settings.securityLock, undefined);
    assert.equal(dec.nodes.length, 1);

    const lan = getLanInfo(2085, true, { enabled: true, user: 'u', pass: 'p' });
    assert.ok(lan.httpUrl.includes('u:p@'));
    const portCheck = await checkPortAvailable(0, '127.0.0.1');
    assert.equal(portCheck.free, true);
  } finally {
    fs.rmSync(runtimeDir, { recursive: true, force: true });
  }
});

test('kill switch plan, dead-node prune, route benchmark, elevated task status, clipboard detect, and quota notifications work', async () => {
  const plan = buildKillSwitchPlan({
    remoteHosts: ['1.2.3.4', 'example.com', '2606:4700:4700::1111'],
    binaryPath: 'C:\\Program Files\\Sayeban\\sing-box.exe',
    tunInterface: 'Sayeban',
  });
  assert.equal(plan.blockLeakDefaultOutbound, true);
  assert.ok(plan.rules.some((r) => r.name.endsWith('AllowLoopback')));
  assert.ok(plan.rules.some((r) => r.name.endsWith('AllowLAN')));
  assert.ok(plan.rules.some((r) => r.name.endsWith('AllowSingBox') && r.program.includes('sing-box.exe')));
  assert.ok(plan.rules.some((r) => r.name.endsWith('AllowTun') && r.interfaceAlias === 'Sayeban'));
  assert.deepEqual(plan.remoteIps, ['1.2.3.4', '2606:4700:4700::1111']);
  assert.equal(normalizeBenchmarkUrl('example.com/health'), 'https://example.com/health');

  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-feat2-'));
  const notified = [];
  const app = createApp({
    dataDir,
    resourcesDir: path.resolve(__dirname, '..', 'resources'),
    publicDir: path.resolve(__dirname, '..', 'public'),
    host: '127.0.0.1',
    port: 0,
    onNotify: (item) => notified.push(item),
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
    // Seed 2 nodes: one tested dead, one untested
    const imp = await call('POST', '/api/import', {
      text: [
        'vless://11111111-2222-3333-4444-555555555555@dead.example.com:443#DeadNode',
        'vless://11111111-2222-3333-4444-555555555556@live.example.com:443#UntestedNode',
      ].join('\n'),
    });
    assert.equal(imp.status, 200);
    const deadNode = imp.json.state.nodes.find((n) => n.name === 'DeadNode');
    const rDead = app.store.getResult(deadNode.id);
    rDead.ok = false;
    rDead.tcp = null;
    rDead.tcpAt = Date.now();
    app.store.save();

    const prune = await call('POST', '/api/nodes/prune-dead', { action: 'delete' });
    assert.equal(prune.status, 200);
    assert.equal(prune.json.affected, 1);
    assert.equal(prune.json.state.nodes.length, 1);
    assert.equal(prune.json.state.nodes[0].name, 'UntestedNode');

    // Route benchmark against local healthz URL must be blocked by SSRF protection
    const bench = await call('POST', '/api/tools/route-benchmark', { url: `${info.url}/healthz` });
    assert.equal(bench.status, 200);
    assert.equal(bench.json.routes.length, 4);
    const direct = bench.json.routes.find((x) => x.id === 'direct');
    assert.equal(direct.ok, false);
    assert.match(String(direct.error || ''), /خصوصی|مجاز|localhost|blocked|private/i);

    // Elevated task status + clipboard detection + settings toggles
    const elev = await call('GET', '/api/system/elevated-task');
    assert.equal(elev.status, 200);
    assert.equal(typeof elev.json.installed, 'boolean');

    const clip = await call('POST', '/api/clipboard/detected', {
      text: 'vless://11111111-2222-3333-4444-555555555557@clip.example.com:443#ClipNode',
    });
    assert.equal(clip.status, 200);
    assert.equal(clip.json.count, 1);

    const setRes = await call('POST', '/api/settings', {
      settings: { desktopNotifications: true, clipboardMonitor: true },
    });
    assert.equal(setRes.status, 200);
    assert.equal(setRes.json.state.settings.desktopNotifications, true);
    assert.equal(setRes.json.state.settings.clipboardMonitor, true);

    // Subscription quota alert emits notification
    await call('POST', '/api/subscriptions', {
      name: 'QuotaSub',
      content: 'vless://11111111-2222-3333-4444-555555555558@sub.example.com:443#SubNode',
    });
    const sub = app.store.get().subscriptions[0];
    sub.usage = { upload: 90, download: 0, total: 100 };
    app.store.save();
    // Trigger update with same content so checkSubscriptionAlerts evaluates usage
    await call('POST', `/api/subscriptions/${sub.id}/update`, {
      content: 'vless://11111111-2222-3333-4444-555555555558@sub.example.com:443#SubNode',
    });
    assert.ok(notified.some((n) => n.kind === 'quota'));
  } finally {
    await app.close().catch(() => {});
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
