'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const dgram = require('dgram');
const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  SLIPNET_PROTOCOLS,
  encodeDnsQuery,
  parseDnsResponseHeader,
  scanDnsResolvers,
  parseSlipnetUri,
  exportSlipnetUri,
  runComprehensiveRescueTest,
  filterTrafficFlows,
  exportFlowsAsCsv,
  exportFlowsAsHar,
  exportFlowsAsPcap,
  applyHttpsUnlockSettings,
} = require('../src/v34-suite');
const { createApp } = require('../src/server');

test('SlipNet URI parser/exporter round-trips both base64-JSON and URL-style links', () => {
  const urlStyle = 'slipnet://noizdns@tunnel.example.com:53?resolver=1.1.1.1:53&pubkey=abc123&chain=1&sshUser=root#My%20Noiz';
  const parsed = parseSlipnetUri(urlStyle);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.node.slipnetProtocol, 'noizdns');
  assert.equal(parsed.node.host, 'tunnel.example.com');
  assert.equal(parsed.node.port, 53);
  assert.equal(parsed.node.slipnet.pubkey, 'abc123');
  assert.equal(parsed.node.slipnet.chained, true);
  assert.equal(parsed.node.name, 'My Noiz');

  const exported = exportSlipnetUri(parsed.node);
  assert.ok(exported.startsWith('slipnet://'));
  const roundTrip = parseSlipnetUri(exported);
  assert.equal(roundTrip.node.slipnetProtocol, 'noizdns');
  assert.equal(roundTrip.node.host, 'tunnel.example.com');
  assert.equal(roundTrip.node.slipnet.pubkey, 'abc123');
  assert.equal(roundTrip.node.slipnet.chained, true);
  assert.ok(SLIPNET_PROTOCOLS.length >= 7);
});

test('UDP DNS resolver scanner handles real responses and detects DNS poisoning', async () => {
  const sock = dgram.createSocket('udp4');
  let mode = 'clean';

  sock.on('message', (msg, rinfo) => {
    const txId = msg.readUInt16BE(0);
    // Echo question section
    let off = 12;
    while (off < msg.length && msg[off] !== 0) off += 1 + msg[off];
    const qEnd = off + 5;
    const question = msg.subarray(12, qEnd);

    const header = Buffer.alloc(12);
    header.writeUInt16BE(txId, 0);
    header.writeUInt16BE(0x8180, 2); // QR=1, RD=1, RA=1, NOERROR
    header.writeUInt16BE(1, 4); // QDCOUNT=1
    header.writeUInt16BE(1, 6); // ANCOUNT=1

    const ipBytes = mode === 'poisoned' ? [10, 10, 34, 35] : [1, 1, 1, 1];
    const answer = Buffer.from([
      0xc0, 0x0c, // pointer to QNAME
      0x00, 0x01, // A
      0x00, 0x01, // IN
      0x00, 0x00, 0x00, 0x3c, // TTL 60
      0x00, 0x04, // RDLENGTH 4
      ...ipBytes,
    ]);
    sock.send(Buffer.concat([header, question, answer]), rinfo.port, rinfo.address);
  });

  await new Promise((resolve) => sock.bind(0, '127.0.0.1', resolve));
  const { port } = sock.address();

  try {
    const q = encodeDnsQuery('cloudflare.com', 0x4242, 1);
    assert.ok(q.length > 12);
    assert.equal(parseDnsResponseHeader(Buffer.alloc(4)), null);

    const cleanRes = await scanDnsResolvers({
      resolvers: [{ ip: '127.0.0.1', port, label: 'MockClean' }],
      domain: 'cloudflare.com',
      timeoutMs: 1200,
    });
    assert.equal(cleanRes.working, 1);
    assert.equal(cleanRes.tunnelReady, 1);
    assert.deepEqual(cleanRes.results[0].answers, ['1.1.1.1']);

    mode = 'poisoned';
    const poisonRes = await scanDnsResolvers({
      resolvers: [{ ip: '127.0.0.1', port, label: 'MockPoison' }],
      domain: 'example.com',
      timeoutMs: 1200,
    });
    assert.equal(poisonRes.working, 0);
    assert.equal(poisonRes.results[0].poisoned, true);
    assert.equal(poisonRes.results[0].error, 'suspected_dns_poisoning');
  } finally {
    await new Promise((resolve) => sock.close(resolve));
  }
});

test('runComprehensiveRescueTest covers direct_ok, sni_dpi_blocked, dns_poisoned, cdn rescue, and relay needed', async () => {
  const baseNode = {
    id: 'n1',
    name: 'Test Node',
    host: 'proxy.example.com',
    port: 443,
    protocol: 'vless',
    outbound: { type: 'vless', server: 'proxy.example.com', server_port: 443, tls: { enabled: true, server_name: 'proxy.example.com' } },
  };
  const installedCores = { 'sing-box': true, xray: true };

  // 1) direct_ok
  let r = await runComprehensiveRescueTest(baseNode, {
    installedCores,
    probes: {
      tcp: async () => ({ ok: true, ms: 42 }),
      tls: async () => ({ ok: true, ms: 85, alpn: 'h2' }),
      dns: async () => ({ ok: true, rttMs: 20, answers: ['104.16.1.1'], poisoned: false }),
    },
  });
  assert.equal(r.verdict, 'direct_ok');

  // 2) sni_dpi_blocked
  r = await runComprehensiveRescueTest(baseNode, {
    installedCores,
    probes: {
      tcp: async () => ({ ok: true, ms: 40 }),
      tls: async () => ({ ok: false, error: 'ECONNRESET' }),
      dns: async () => ({ ok: true, rttMs: 20, answers: ['104.16.1.1'], poisoned: false }),
    },
  });
  assert.equal(r.verdict, 'sni_dpi_blocked');
  assert.equal(r.actions[0].id, 'enable_https_unlock');

  // 3) dns_poisoned
  r = await runComprehensiveRescueTest(baseNode, {
    installedCores,
    probes: {
      tcp: async () => ({ ok: false, error: 'timeout' }),
      dns: async () => ({ ok: false, poisoned: true, answers: ['10.10.34.35'], error: 'suspected_dns_poisoning' }),
    },
  });
  assert.equal(r.verdict, 'dns_poisoned');
  assert.ok(r.actions.some((a) => a.id === 'enable_doh'));

  // 4) ip_filtered_cdn_rescued
  r = await runComprehensiveRescueTest(baseNode, {
    installedCores,
    cleanIpCandidates: ['104.16.132.229'],
    probes: {
      tcp: async (h) => (h === '104.16.132.229' ? { ok: true, ms: 55 } : { ok: false, error: 'timeout' }),
      dns: async () => ({ ok: true, rttMs: 20, answers: ['104.16.1.1'], poisoned: false }),
    },
  });
  assert.equal(r.verdict, 'ip_filtered_cdn_rescued');
  assert.ok(r.actions.some((a) => a.id === 'apply_clean_ip' && a.ip === '104.16.132.229'));

  // 5) ip_filtered_needs_relay
  r = await runComprehensiveRescueTest(baseNode, {
    installedCores,
    hasWarp: true,
    probes: {
      tcp: async () => ({ ok: false, error: 'timeout' }),
      dns: async () => ({ ok: true, rttMs: 20, answers: ['203.0.113.5'], poisoned: false }),
    },
  });
  assert.equal(r.verdict, 'ip_filtered_needs_relay');
  assert.ok(r.actions.some((a) => a.id === 'chain_relay' && a.detour === 'warp'));
});

test('Traffic flow filtering & CSV / HAR / valid libpcap v2.4 PCAP export', () => {
  const flows = [
    { ts: 1700000000000, app: 'chrome.exe', host: 'youtube.com', dstIp: '142.250.185.78', port: 443, proto: 'tcp', route: 'proxy', rule: 'proxy:youtube.com', up: 500, down: 2048, durationMs: 120, status: 'active' },
    { ts: 1700000001000, app: 'telegram.exe', host: 'api.telegram.org', dstIp: '149.154.167.220', port: 443, proto: 'udp', route: 'direct', rule: 'direct:test', up: 100, down: 300, durationMs: 50, status: 'closed' },
  ];

  const filtered = filterTrafficFlows(flows, { domain: 'youtube', proto: 'tcp', app: 'chrome' });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].dstIp, '142.250.185.78');

  const csv = exportFlowsAsCsv(filtered);
  assert.ok(csv.includes('youtube.com'));
  assert.ok(csv.includes('142.250.185.78'));

  const har = JSON.parse(exportFlowsAsHar(filtered));
  assert.equal(har.log.version, '1.2');
  assert.equal(har.log.entries.length, 1);
  assert.equal(har.log.entries[0].serverIPAddress, '142.250.185.78');

  const pcap = exportFlowsAsPcap(flows);
  assert.ok(Buffer.isBuffer(pcap));
  assert.equal(pcap.readUInt32LE(0), 0xa1b2c3d4); // libpcap magic
  assert.equal(pcap.readUInt16LE(4), 2); // major
  assert.equal(pcap.readUInt16LE(6), 4); // minor
  assert.equal(pcap.readUInt32LE(20), 1); // Ethernet linktype
  const pktLen = pcap.readUInt32LE(24 + 8);
  assert.ok(pktLen >= 54);
  assert.equal(pcap.readUInt32LE(24 + 12), pktLen);
});

test('applyHttpsUnlockSettings toggles Anti-DPI Fragment and DoH safely', () => {
  const s = {};
  const on = applyHttpsUnlockSettings(s, { enabled: true, preset: 'aggressive' });
  assert.equal(on.enabled, true);
  assert.equal(s.fragmentEnabled, true);
  assert.equal(s.recordFragment, true);
  assert.ok(String(s.remoteDns).startsWith('https://'));

  const off = applyHttpsUnlockSettings(s, { enabled: false });
  assert.equal(off.enabled, false);
  assert.equal(s.fragmentEnabled, false);
  assert.equal(s.recordFragment, false);
});

test('HTTP v3.4 APIs: slipnet catalog, https-unlock, traffic monitor/pcap export, and binaries hub', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-v34-api-'));
  const srv = createApp({
    dataDir,
    resourcesDir: path.resolve(__dirname, '..', 'resources'),
    publicDir: path.resolve(__dirname, '..', 'public'),
    host: '127.0.0.1',
    port: 0,
  });
  const info = await srv.listen();
  const req = async (method, urlPath, body) => {
    const res = await fetch(`${info.url}${urlPath}`, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, res };
  };

  try {
    let r = await req('GET', '/api/v3/slipnet/catalog');
    assert.equal(r.status, 200);
    const cat = await r.res.json();
    assert.ok(Array.isArray(cat.protocols) && cat.protocols.length >= 7);

    r = await req('POST', '/api/v3/https-unlock', { enabled: true, preset: 'balanced' });
    assert.equal(r.status, 200);
    const hu = await r.res.json();
    assert.equal(hu.httpsUnlock.enabled, true);

    r = await req('GET', '/api/v3/traffic/flows');
    assert.equal(r.status, 200);
    const fl = await r.res.json();
    assert.ok(Array.isArray(fl.items));

    r = await req('GET', '/api/v3/traffic/export?format=pcap');
    assert.equal(r.status, 200);
    const buf = Buffer.from(await r.res.arrayBuffer());
    assert.equal(buf.readUInt32LE(0), 0xa1b2c3d4);

    r = await req('GET', '/api/v3/binaries');
    assert.equal(r.status, 200);
    const bins = await r.res.json();
    assert.ok(Array.isArray(bins.items) && bins.items.length >= 10);
  } finally {
    await srv.close().catch(() => {});
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('binary-hub: SHA-256 verification, backup/rollback, and fetchLatestTag uses res.json()', async () => {
  const {
    sha256File,
    verifySha256File,
    createBinaryBackup,
    readBackupMeta,
    restoreBinaryBackup,
    runVerifiedBinaryInstall,
  } = require('../src/binary-hub');

  // Ensure fetchLatestTag uses await res.json() rather than removed res.body.toString()
  const bhSrc = fs.readFileSync(path.resolve(__dirname, '..', 'src', 'binary-hub.js'), 'utf8');
  assert.ok(bhSrc.includes('await res.json()'), 'fetchLatestTag must read JSON via res.json()');
  assert.ok(!bhSrc.includes('res.body.toString('), 'must not call res.body.toString() on safeFetch response');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-bh-test-'));
  const binFile = path.join(tmpDir, 'mock-bin');
  try {
    fs.writeFileSync(binFile, 'original-v1-bytes');
    const origHash = sha256File(binFile);
    assert.equal(origHash.length, 64);

    assert.equal(verifySha256File(binFile, origHash).verified, true);
    assert.equal(verifySha256File(binFile, `sha256:${origHash.toUpperCase()}`).verified, true);
    assert.equal(verifySha256File(binFile, '0'.repeat(64)).verified, false);
    assert.equal(verifySha256File(binFile, '').skipped, true);

    const bak = createBinaryBackup(binFile, { version: '1.0.0' });
    assert.ok(bak && bak.sha256 === origHash);
    const meta = readBackupMeta(binFile);
    assert.equal(meta.version, '1.0.0');
    assert.equal(meta.sha256, origHash);

    fs.writeFileSync(binFile, 'corrupted-v2-bytes');
    assert.notEqual(sha256File(binFile), origHash);

    const restored = restoreBinaryBackup(binFile);
    assert.equal(restored.ok, true);
    assert.equal(fs.readFileSync(binFile, 'utf8'), 'original-v1-bytes');
    assert.equal(restored.sha256, origHash);

    // runVerifiedBinaryInstall auto-rollback on SHA-256 mismatch
    const coresDir = path.join(tmpDir, 'cores', 'gost');
    fs.mkdirSync(coresDir, { recursive: true });
    const gostName = process.platform === 'win32' ? 'gost.exe' : 'gost';
    const gostFile = path.join(coresDir, gostName);
    fs.writeFileSync(gostFile, 'gost-v1');
    const gostV1Hash = sha256File(gostFile);

    await assert.rejects(
      () => runVerifiedBinaryInstall(
        'gost',
        async () => { fs.writeFileSync(gostFile, 'gost-bad-v2'); },
        { resourcesDir: tmpDir, expectedSha256: 'f'.repeat(64) },
      ),
      /SHA-256/,
    );
    // Original binary must be restored automatically
    assert.equal(sha256File(gostFile), gostV1Hash);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('SlipNetRunnerManager builds strict argv and supervises start/stop lifecycle', async () => {
  const { spawn } = require('child_process');
  const { buildSlipnetRunnerArgs, SlipNetRunnerManager } = require('../src/slipnet-runners');

  const noizArgs = buildSlipnetRunnerArgs('noizdns', { domain: 't.example.com', pubkey: 'deadbeef', resolver: '8.8.8.8:53' }, 1099);
  assert.deepEqual(noizArgs, ['-udp', '8.8.8.8:53', '-pubkey', 'deadbeef', 't.example.com', '127.0.0.1:1099']);

  const noizDohArgs = buildSlipnetRunnerArgs('noizdns', { domain: 't.example.com', pubkey: 'deadbeef', dohUrl: 'https://dns.google/dns-query' }, 1099);
  assert.deepEqual(noizDohArgs, ['-doh', 'https://dns.google/dns-query', '-pubkey', 'deadbeef', 't.example.com', '127.0.0.1:1099']);

  const slipArgs = buildSlipnetRunnerArgs('slipstream', { domain: 's.example.com', resolver: '1.1.1.1:53' }, 2088);
  assert.deepEqual(slipArgs, ['--domain', 's.example.com', '--resolver', '1.1.1.1:53', '--tcp-listen-port', '2088']);

  const naiveArgs = buildSlipnetRunnerArgs('naive', { proxyUrl: 'https://user:pass@proxy.example.com:443' }, 3088);
  assert.deepEqual(naiveArgs, ['--listen=socks://127.0.0.1:3088', '--proxy=https://user:pass@proxy.example.com:443']);

  assert.throws(() => buildSlipnetRunnerArgs('noizdns', { domain: 'only.com' }, 1099));
  assert.throws(() => buildSlipnetRunnerArgs('naive', { proxyUrl: 'http://insecure.example.com' }, 3088));
  assert.throws(() => buildSlipnetRunnerArgs('unknown', {}, 1099));

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-sliprun-'));
  const exe = process.platform === 'win32' ? '.exe' : '';
  const fakeBinDir = path.join(tmpDir, 'bin');
  fs.mkdirSync(fakeBinDir, { recursive: true });
  fs.writeFileSync(path.join(fakeBinDir, `slipstream-client${exe}`), 'stub');

  const events = [];
  const mockSupervisor = {
    attachExternal: (id, child, meta) => events.push({ ev: 'attach', id, pid: child.pid, meta }),
    stop: async (id) => {
      events.push({ ev: 'stop', id });
      const active = children.get(id);
      if (active) active.kill('SIGTERM');
    },
  };
  const children = new Map();
  const mgr = new SlipNetRunnerManager({
    supervisor: mockSupervisor,
    resourcesDir: tmpDir,
    spawnFn: () => {
      const ch = spawn(process.execPath, ['-e', 'setTimeout(()=>{}, 15000)'], { stdio: ['ignore', 'pipe', 'pipe'] });
      children.set('slipnet-slipstream', ch);
      return ch;
    },
  });

  try {
    const info = await mgr.start('slipstream', { domain: 's.example.com', resolver: '1.1.1.1:53', socksPort: 45123 });
    assert.equal(info.status, 'running');
    assert.equal(info.socksPort, 45123);
    assert.ok(info.pid > 0);
    assert.ok(events.some((e) => e.ev === 'attach' && e.id === 'slipnet-slipstream'));

    const stopped = await mgr.stop('slipstream');
    assert.equal(stopped.status, 'stopped');
    assert.ok(events.some((e) => e.ev === 'stop' && e.id === 'slipnet-slipstream'));
  } finally {
    await mgr.stopAll().catch(() => {});
    for (const ch of children.values()) { try { ch.kill('SIGKILL'); } catch {} }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('normalizeFlow & enrichTrafficFlows map Clash API fields and cache DNS lookups', async () => {
  const { normalizeFlow, enrichTrafficFlows } = require('../src/v34-suite');

  const clashFlow = {
    id: 'c1',
    start: '2026-12-20T12:00:00Z',
    host: 'enrich-unique-test.example.org',
    destinationIP: '',
    sourceIP: '127.0.0.1',
    sourcePort: 54321,
    port: 443,
    process: 'firefox.exe',
    network: 'TCP',
    upload: 1200,
    download: 8800,
    route: { kind: 'proxy', label: 'Frankfurt VLESS', tag: 'node-1' },
  };
  const norm = normalizeFlow(clashFlow);
  assert.equal(norm.app, 'firefox.exe');
  assert.equal(norm.proto, 'tcp');
  assert.equal(norm.srcIp, '127.0.0.1');
  assert.equal(norm.srcPort, 54321);
  assert.equal(norm.up, 1200);
  assert.equal(norm.down, 8800);
  assert.equal(norm.route, 'proxy');
  assert.equal(norm.routeLabel, 'Frankfurt VLESS');

  let lookups = 0;
  const fakeLookup = async (name) => {
    lookups += 1;
    if (name === 'enrich-unique-test.example.org') return '93.184.216.34';
    return '';
  };
  const enriched = await enrichTrafficFlows([clashFlow, { ...clashFlow, id: 'c2' }], {
    lookupFn: fakeLookup,
    maxLookups: 5,
    cacheTtlMs: 60000,
  });
  assert.equal(lookups, 1, 'repeated domain should be resolved once per batch/cache');
  assert.equal(enriched[0].dstIp, '93.184.216.34');
  assert.equal(enriched[1].dstIp, '93.184.216.34');

  const csv = exportFlowsAsCsv(enriched);
  assert.ok(csv.includes('srcIp,srcPort'));
  assert.ok(csv.includes('127.0.0.1'));
  assert.ok(csv.includes('93.184.216.34'));
});

test('HTTP v3.4+ APIs: auto-chain cycle guard, slipnet runners, quick-rule, rollback 400, default update repo', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-v34p-api-'));
  const srv = createApp({
    dataDir,
    resourcesDir: path.resolve(__dirname, '..', 'resources'),
    publicDir: path.resolve(__dirname, '..', 'public'),
    host: '127.0.0.1',
    port: 0,
  });
  const info = await srv.listen();
  const req = async (method, urlPath, body) => {
    const res = await fetch(`${info.url}${urlPath}`, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, res };
  };

  try {
    // Seed 2 nodes in store for auto-chain testing
    srv.store.update((s) => {
      s.nodes = [
        { id: 'nA', name: 'Node A', protocol: 'vless', host: 'a.example.com', port: 443, outbound: { type: 'vless', server: 'a.example.com', server_port: 443 } },
        { id: 'nB', name: 'Node B', protocol: 'trojan', host: 'b.example.com', port: 443, outbound: { type: 'trojan', server: 'b.example.com', server_port: 443 } },
      ];
      s.selected = 'nA';
      s.settings.warp = { ...(s.settings.warp || {}), enabled: false, detourNodeId: 'nA' };
    });

    // Chain nA -> nB succeeds
    let r = await req('POST', '/api/v3/auto-chain', { nodeId: 'nA', detour: 'nB' });
    assert.equal(r.status, 200);
    let data = await r.res.json();
    assert.equal(data.detour, 'nB');
    assert.equal(srv.store.findNode('nA').detourNodeId, 'nB');

    // Self-chain blocked
    r = await req('POST', '/api/v3/auto-chain', { nodeId: 'nA', detour: 'nA' });
    assert.equal(r.status, 400);

    // 2-hop cycle nB -> nA blocked
    r = await req('POST', '/api/v3/auto-chain', { nodeId: 'nB', detour: 'nA' });
    assert.equal(r.status, 400);

    // Chaining nA -> warp clears conflicting reverse warp.detourNodeId === 'nA'
    r = await req('POST', '/api/v3/auto-chain', { nodeId: 'nA', detour: 'warp' });
    assert.equal(r.status, 200);
    data = await r.res.json();
    assert.equal(data.cycleCleared, true);
    assert.equal(srv.store.get().settings.warp.detourNodeId, '');

    // SlipNet runners status
    r = await req('GET', '/api/v3/slipnet/runners');
    assert.equal(r.status, 200);
    data = await r.res.json();
    assert.ok(data.runners.noizdns && data.runners.slipstream && data.runners.naive);

    // Traffic quick-rule (domain & app)
    r = await req('POST', '/api/v3/traffic/quick-rule', { targetType: 'domain', value: 'youtube.com', action: 'proxy' });
    assert.equal(r.status, 200);
    assert.ok(srv.store.get().settings.siteProfiles.some((p) => p.domain === 'youtube.com' && p.action === 'proxy'));

    r = await req('POST', '/api/v3/traffic/quick-rule', { targetType: 'app', value: 'telegram.exe', action: 'direct' });
    assert.equal(r.status, 200);
    assert.ok(srv.store.get().rules.appRules.some((ar) => ar.process === 'telegram.exe' && ar.action === 'direct'));

    // Binary rollback without backup returns clean 400
    r = await req('POST', '/api/v3/binaries/i2p/rollback');
    assert.equal(r.status, 400);

    // App update check defaults to aminsg/sayeban instead of asking for SAYEBAN_UPDATE_REPO
    const prevEnv = process.env.SAYEBAN_UPDATE_REPO;
    delete process.env.SAYEBAN_UPDATE_REPO;
    try {
      r = await req('GET', '/api/app-update/check');
      assert.equal(r.status, 200);
      data = await r.res.json();
      assert.notEqual(data.source, 'local');
      assert.ok(!String(data.message || '').includes('SAYEBAN_UPDATE_REPO'));
    } finally {
      if (prevEnv !== undefined) process.env.SAYEBAN_UPDATE_REPO = prevEnv;
    }
  } finally {
    await srv.close().catch(() => {});
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('sidecarBinaryPath, extended core aliases, and sidecar download specs for slipstream/naive/amneziawg', () => {
  const { sidecarBinaryPath, platformKey } = require('../src/paths');
  const { buildExtendedCoreDownloadSpec, probeExtendedCoreInstalled } = require('../src/v33-suite');
  const { buildSidecarDownloadSpec } = require('../src/tools');

  const tmpRes = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-sidecar-path-'));
  try {
    const ext = process.platform === 'win32' ? '.exe' : '';
    const binDir = path.join(tmpRes, 'bin', platformKey());
    fs.mkdirSync(binDir, { recursive: true });
    const fakeCloudflared = path.join(binDir, `cloudflared${ext}`);
    fs.writeFileSync(fakeCloudflared, 'binary-stub');
    assert.equal(sidecarBinaryPath('cloudflared', tmpRes), fakeCloudflared);

    const naiveProbe = path.join(binDir, `naive${ext}`);
    fs.writeFileSync(naiveProbe, 'naive-stub');
    const probed = probeExtendedCoreInstalled('naive', tmpRes, process.platform);
    assert.equal(probed.installed, true);
    assert.equal(probed.binaryPath, naiveProbe);
  } finally {
    fs.rmSync(tmpRes, { recursive: true, force: true });
  }

  const naiveSpec = buildExtendedCoreDownloadSpec('naive', 'win32', 'x64');
  assert.ok(naiveSpec && naiveSpec.id === 'naiveproxy' && naiveSpec.binName === 'naive.exe');

  const slipSpec = buildExtendedCoreDownloadSpec('slipstream', 'win32', 'x64');
  assert.ok(slipSpec && slipSpec.repo === 'Mygod/slipstream-rust' && slipSpec.binName === 'slipstream-client.exe');

  const amzWin = buildExtendedCoreDownloadSpec('amneziawg', 'win32', 'x64');
  assert.ok(amzWin && amzWin.repo === 'amnezia-vpn/amneziawg-windows-client' && amzWin.windowsInstallerOnly === true);

  assert.ok(buildSidecarDownloadSpec('slipstream', 'win32', 'x64'));
  assert.ok(buildSidecarDownloadSpec('naive', 'win32', 'x64'));
  assert.ok(buildSidecarDownloadSpec('amneziawg', 'win32', 'x64'));
});

test('SlipNetRunnerManager tracks auto-restart backoff on unexpected exit and suppresses restart on intentional stop', async () => {
  const { EventEmitter } = require('events');
  const { SlipNetRunnerManager } = require('../src/slipnet-runners');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-slipretry-'));
  const exe = process.platform === 'win32' ? '.exe' : '';
  const fakeBinDir = path.join(tmpDir, 'bin');
  fs.mkdirSync(fakeBinDir, { recursive: true });
  fs.writeFileSync(path.join(fakeBinDir, `slipstream-client${exe}`), 'stub');

  const fakeChildren = [];
  const mgr = new SlipNetRunnerManager({
    supervisor: { attachExternal: () => {}, stop: async () => {} },
    resourcesDir: tmpDir,
    spawnFn: () => {
      const ch = new EventEmitter();
      ch.pid = 10000 + fakeChildren.length;
      ch.kill = () => {};
      fakeChildren.push(ch);
      return ch;
    },
  });

  try {
    await mgr.start('slipstream', { domain: 's.example.com', resolver: '1.1.1.1:53', socksPort: 46123, autoRestart: true });
    assert.equal(mgr.statusInfo().slipstream.status, 'running');

    // Unexpected non-zero exit triggers restarting state with scheduled timer
    fakeChildren[0].emit('exit', 1);
    const retrying = mgr.statusInfo().slipstream;
    assert.equal(retrying.status, 'restarting');
    assert.ok(String(retrying.error || '').includes('1/3'));

    // Intentional stop cancels pending retry timer and transitions to stopped
    const stopped = await mgr.stop('slipstream');
    assert.equal(stopped.status, 'stopped');
    assert.equal(mgr.slots.slipstream.retryTimer, null);
  } finally {
    await mgr.stopAll().catch(() => {});
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Store removeNodesByFilter handles duplicates, dead, subscription, tag, and 10,000-node bulk deletion fast', () => {
  const { Store } = require('../src/store');
  const tmpData = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-10k-'));
  try {
    const store = new Store(tmpData);
    store.load();

    // Seed 10,000 nodes quickly
    const t0 = Date.now();
    const batch = [];
    for (let i = 0; i < 10000; i += 1) {
      batch.push({
        id: `n_${i}`,
        key: i < 100 ? `dup_${i % 50}` : `unique_${i}`,
        name: `Node ${i}`,
        protocol: 'vless',
        host: `s${i}.example.com`,
        port: 443,
        subscriptionId: i < 500 ? 'sub_a' : 'sub_b',
        tags: i >= 500 && i < 600 ? ['custom-tag'] : [],
        pinned: i === 0,
      });
    }
    store.state.nodes = batch;
    store.state.results.n_600 = { tcp: null, tcpAt: Date.now(), ok: false, checkedAt: Date.now() };
    store.state.results.n_0 = { tcp: null, tcpAt: Date.now(), ok: false, checkedAt: Date.now() }; // pinned: must survive dead prune

    assert.equal(store.removeNodesByFilter({ scope: 'duplicates' }), 50);
    assert.equal(store.removeNodesByFilter({ scope: 'dead' }), 1);
    assert.equal(store.removeNodesByFilter({ scope: 'tag', tag: 'custom-tag' }), 100);
    assert.equal(store.removeNodesByFilter({ scope: 'subscription', subscriptionId: 'sub_a' }), 450);
    const removedAll = store.removeNodesByFilter({ scope: 'all' });
    assert.equal(removedAll, 9399);
    assert.equal(store.state.nodes.length, 0);
    assert.ok(Date.now() - t0 < 1500, '10k node bulk operations should stay fast (<1.5s)');
  } finally {
    fs.rmSync(tmpData, { recursive: true, force: true });
  }
});

test('HTTP APIs: bulk-filter delete-all guard, multi-source GitHub free feeds, and traffic kill validation', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-v34-new-'));
  const srv = createApp({
    dataDir,
    resourcesDir: path.resolve(__dirname, '..', 'resources'),
    publicDir: path.resolve(__dirname, '..', 'public'),
    host: '127.0.0.1',
    port: 0,
  });
  const info = await srv.listen();
  const req = async (method, urlPath, body) => {
    const res = await fetch(`${info.url}${urlPath}`, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, res };
  };

  try {
    // 1) bulk-filter requires confirmAll: true for scope: 'all'
    srv.store.update((s) => {
      s.nodes = [
        { id: 'bf1', key: 'bf1', name: 'BF 1', protocol: 'vless', host: '1.example.com', port: 443, tags: ['free-feed:test'] },
        { id: 'bf2', key: 'bf2', name: 'BF 2', protocol: 'trojan', host: '2.example.com', port: 443, subscriptionId: 'free-test' },
      ];
    });
    let r = await req('POST', '/api/nodes/bulk-filter', { scope: 'all' });
    assert.equal(r.status, 400);
    assert.equal(srv.store.get().nodes.length, 2);

    r = await req('POST', '/api/nodes/bulk-filter', { scope: 'all', confirmAll: true });
    assert.equal(r.status, 200);
    let data = await r.res.json();
    assert.equal(data.removed, 2);
    assert.equal(srv.store.get().nodes.length, 0);

    // 2) Free Feeds catalog includes barry-far/V2ray-config
    r = await req('GET', '/api/v3/free-feeds');
    assert.equal(r.status, 200);
    data = await r.res.json();
    assert.ok(Array.isArray(data.feeds));
    assert.ok(data.feeds.some((f) => f.id === 'barry-far-all' || String(f.url || '').includes('barry-far/V2ray-config')));

    // 3) Add custom GitHub blob URL -> converted to raw.githubusercontent.com
    r = await req('POST', '/api/v3/free-feeds/custom', {
      label: 'My Test Feed',
      url: 'https://github.com/barry-far/V2ray-config/blob/main/Sub1.txt',
    });
    assert.equal(r.status, 200);
    data = await r.res.json();
    assert.equal(data.feed.url, 'https://raw.githubusercontent.com/barry-far/V2ray-config/main/Sub1.txt');
    const customId = data.feed.id;

    // Unsafe localhost URL rejected
    r = await req('POST', '/api/v3/free-feeds/custom', {
      label: 'Bad Feed',
      url: 'http://127.0.0.1:8080/secret',
    });
    assert.equal(r.status, 400);

    // Delete custom feed
    r = await req('DELETE', `/api/v3/free-feeds/custom/${encodeURIComponent(customId)}`);
    assert.equal(r.status, 200);

    // Remove nodes by feed id
    srv.store.update((s) => {
      s.nodes = [
        { id: 'ff1', key: 'ff1', name: 'FF 1', protocol: 'vless', host: 'ff.example.com', port: 443, subscriptionId: 'barry-far-all' },
      ];
    });
    r = await req('POST', '/api/v3/free-feeds/remove-nodes', { subscriptionId: 'barry-far-all' });
    assert.equal(r.status, 200);
    data = await r.res.json();
    assert.equal(data.removed, 1);

    // 4) Traffic kill endpoint rejects empty payload cleanly
    r = await req('POST', '/api/v3/traffic/kill', {});
    assert.equal(r.status, 400);
  } finally {
    await srv.close().catch(() => {});
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});


