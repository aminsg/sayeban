'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const { SayebanEventBus } = require('../src/core/event-bus');
const { ProcessSupervisor } = require('../src/core/process-supervisor');
const { ENGINE_CAPABILITIES, createCapabilityRegistry, verifyProxyTraffic } = require('../src/core/engine-manager');
const { isPrivateOrReservedIp, validateExternalUrl } = require('../src/security/url-validator');
const { SecretVault, redactSecrets } = require('../src/security/secret-vault');
const { validateApiRequest } = require('../src/security/api-security');
const { classifyRestrictions } = require('../src/intelligence/censorship-detector');
const { LearningEngine } = require('../src/intelligence/learning-engine');
const { NetworkBlackBox } = require('../src/intelligence/network-history');
const { analyzeWithNetworkDoctor } = require('../src/intelligence/network-doctor');
const { createApp } = require('../src/server');

test('url-validator blocks private/reserved IPs, IPv4-mapped IPv6, and unsafe schemes', async () => {
  for (const badIp of ['127.0.0.1', '10.0.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.5', '::1', 'fc00::1', 'fe80::1', '::ffff:127.0.0.1']) {
    assert.equal(isPrivateOrReservedIp(badIp), true, `expected ${badIp} to be blocked`);
  }
  assert.equal(isPrivateOrReservedIp('1.1.1.1'), false);
  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);

  assert.equal((await validateExternalUrl('file:///etc/passwd', { resolveDns: false })).ok, false);
  assert.equal((await validateExternalUrl('http://127.0.0.1:3000/api/state', { resolveDns: false })).ok, false);
  assert.equal((await validateExternalUrl('http://169.254.169.254/latest/meta-data', { resolveDns: false })).ok, false);
  assert.equal((await validateExternalUrl('http://[::ffff:127.0.0.1]/', { resolveDns: false })).ok, false);
  assert.equal((await validateExternalUrl('http://localhost/admin', { resolveDns: false })).ok, false);
  assert.equal((await validateExternalUrl('https://example.com/list.txt', { resolveDns: false })).ok, true);
});

test('SecretVault encrypts at rest with AES-256-GCM and redactSecrets masks deeply', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-vault-'));
  try {
    const v = new SecretVault(dir);
    assert.equal(v.exists(), false);
    const created = v.initOrUnlock('strong-pass-123');
    assert.equal(created.created, true);
    v.set('botToken', 'super-secret-token-value');
    assert.equal(v.get('botToken'), 'super-secret-token-value');

    const rawFile = fs.readFileSync(v.file, 'utf8');
    assert.equal(rawFile.includes('super-secret-token-value'), false);
    assert.ok(rawFile.includes('AES-256-GCM'));

    v.lock();
    assert.equal(v.isUnlocked(), false);
    assert.throws(() => v.get('botToken'));
    assert.throws(() => v.initOrUnlock('wrong-pass'));

    const reopened = v.initOrUnlock('strong-pass-123');
    assert.equal(reopened.created, false);
    assert.equal(v.get('botToken'), 'super-secret-token-value');

    const masked = redactSecrets({
      ok: true,
      nested: { password: 'p', botToken: 't', authorization: 'Bearer abc123', safe: 'visible' },
    });
    assert.equal(masked.nested.password, '[REDACTED]');
    assert.equal(masked.nested.botToken, '[REDACTED]');
    assert.equal(masked.nested.authorization, '[REDACTED]');
    assert.equal(masked.nested.safe, 'visible');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('api-security blocks cross-origin DELETE/POST and enforces optional token', () => {
  const prev = process.env.SAYEBAN_API_TOKEN;
  delete process.env.SAYEBAN_API_TOKEN;
  try {
    assert.equal(validateApiRequest({ method: 'DELETE', headers: { origin: 'https://evil.example', host: '127.0.0.1:3000' } }).status, 403);
    assert.equal(validateApiRequest({ method: 'POST', headers: { origin: 'https://evil.example', host: '127.0.0.1:3000' } }).status, 403);
    assert.equal(validateApiRequest({ method: 'DELETE', headers: { origin: 'http://127.0.0.1:3000', host: '127.0.0.1:3000' } }).ok, true);

    process.env.SAYEBAN_API_TOKEN = 'tok-xyz-12345';
    assert.equal(validateApiRequest({ method: 'GET', headers: {} }).status, 401);
    assert.equal(validateApiRequest({ method: 'GET', headers: { authorization: 'Bearer tok-xyz-12345' } }).ok, true);
  } finally {
    if (prev === undefined) delete process.env.SAYEBAN_API_TOKEN;
    else process.env.SAYEBAN_API_TOKEN = prev;
  }
});

test('SayebanEventBus isolates listener errors and ProcessSupervisor tracks lifecycle', async () => {
  const bus = new SayebanEventBus();
  let seen = 0;
  bus.on('evt', () => { throw new Error('boom'); });
  bus.on('evt', () => { seen += 1; });
  bus.publish('evt', { a: 1 });
  assert.equal(seen, 1);
  assert.equal(bus.getRecent('evt').length, 1);

  const sup = new ProcessSupervisor();
  assert.deepEqual(sup.list(), []);
  await sup.stopAll();
});

test('engine-manager lists 5 engines and verifyProxyTraffic detects real HTTP bytes vs closed port', async () => {
  assert.deepEqual(Object.keys(ENGINE_CAPABILITIES).sort(), ['gost', 'hysteria', 'mihomo', 'sing-box', 'xray']);
  const reg = createCapabilityRegistry({ status: 'stopped' });
  assert.equal(reg.listCapabilities().length, 5);

  // Pick a closed port by opening and immediately closing a server
  const tmpSrv = net.createServer();
  await new Promise((r) => tmpSrv.listen(0, '127.0.0.1', r));
  const closedPort = tmpSrv.address().port;
  await new Promise((r) => tmpSrv.close(r));

  const failRes = await verifyProxyTraffic(closedPort, 'http://example.com/', 1200);
  assert.equal(failRes.ok, false);

  // Local mock target + local mock HTTP CONNECT proxy
  const targetSrv = http.createServer((req, res) => {
    res.writeHead(204);
    res.end();
  });
  await new Promise((r) => targetSrv.listen(0, '127.0.0.1', r));
  const targetPort = targetSrv.address().port;

  const proxySrv = http.createServer();
  proxySrv.on('connect', (req, clientSock) => {
    const upstream = net.connect(targetPort, '127.0.0.1', () => {
      clientSock.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      upstream.pipe(clientSock);
      clientSock.pipe(upstream);
    });
    upstream.on('error', () => clientSock.destroy());
  });
  await new Promise((r) => proxySrv.listen(0, '127.0.0.1', r));
  const proxyPort = proxySrv.address().port;

  try {
    const okRes = await verifyProxyTraffic(proxyPort, `http://127.0.0.1:${targetPort}/generate_204`, 2500);
    assert.equal(okRes.ok, true);
    assert.equal(okRes.statusCode, 204);
    assert.ok(okRes.bytes > 0);
  } finally {
    await new Promise((r) => proxySrv.close(r));
    await new Promise((r) => targetSrv.close(r));
  }
});

test('censorship-detector, learning-engine, blackbox, and network-doctor behave deterministically', () => {
  const dnsDet = classifyRestrictions({
    ipv4Available: true,
    ipv6Available: true,
    probes: {
      dns: { signals: { possibleSinkhole: true }, resolvers: [{ ok: true }] },
      tcpCloudflare: { ok: true },
      tcpGoogle: { ok: true },
    },
  });
  assert.equal(dnsDet.classification, 'dns_interference');
  assert.ok(dnsDet.confidence >= 0.8);

  const unrelatedSniDet = classifyRestrictions({
    ipv4Available: true,
    ipv6Available: true,
    probes: {
      tcpCloudflare: { ok: true },
      tcpGoogle: { ok: true },
      tlsCloudflare: { ok: true },
      tlsYoutube: { ok: false, stage: 'timeout' },
    },
  });
  assert.equal(unrelatedSniDet.classification, 'inconclusive');

  const sniDet = classifyRestrictions({
    ipv4Available: true,
    ipv6Available: true,
    probes: {
      tcpCloudflare: { ok: true },
      tcpGoogle: { ok: true },
      sameIpSni: {
        ip: '1.1.1.1',
        controlSni: 'www.cloudflare.com',
        testSni: 'www.youtube.com',
        controlOk: true,
        testOk: false,
        sameIpMismatch: true,
      },
    },
  });
  assert.equal(sniDet.classification, 'sni_interference');
  assert.ok(sniDet.confidence >= 0.85);

  const udpDet = classifyRestrictions({
    ipv4Available: true,
    ipv6Available: true,
    probes: {
      tcpCloudflare: { ok: true },
      udpDns: { ok: false },
    },
  });
  assert.equal(udpDet.classification, 'udp_blocking');

  const cleanDet = classifyRestrictions({
    ipv4Available: true,
    ipv6Available: true,
    probes: {
      tcpCloudflare: { ok: true },
      tcpGoogle: { ok: true },
      tlsCloudflare: { ok: true },
      tlsYoutube: { ok: true },
      udpDns: { ok: true },
    },
  });
  assert.equal(cleanDet.classification, 'clean_or_inconclusive');

  // LearningEngine: per-network isolation & failure cooldown
  const le = new LearningEngine();
  le.recordOutcome('netA', 'proxy', { ok: true, latencyMs: 120, throughputScore: 0.9 });
  le.recordOutcome('netA', 'tor', { ok: false });
  le.recordOutcome('netA', 'tor', { ok: false });
  const rankedA = le.rankStrategies('netA', ['tor', 'proxy'], { deterministic: true });
  assert.equal(rankedA[0].id, 'proxy');
  assert.equal(rankedA[1].inCooldown, true);
  const rankedB = le.rankStrategies('netB', ['tor', 'proxy'], { deterministic: true });
  assert.equal(rankedB.find((x) => x.id === 'tor').inCooldown, false);

  // NetworkBlackBox: masked export
  const bbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-bb-'));
  try {
    const bb = new NetworkBlackBox(bbDir);
    bb.record('test_event', { severity: 'warning', summaryFa: 'test', metrics: { token: 'secret-1', latency: 50 } });
    assert.equal(bb.list({ severity: 'warning' }).length, 1);
    const exp = bb.exportMaskedReport();
    assert.equal(exp.events[0].metrics.token, '[REDACTED]');
    assert.equal(exp.events[0].metrics.latency, 50);
  } finally {
    fs.rmSync(bbDir, { recursive: true, force: true });
  }

  // NetworkDoctor: GFW bloat + stalled traffic
  const doc = analyzeWithNetworkDoctor({
    store: {
      get: () => ({
        rules: { proxyDomains: Array.from({ length: 90 }, (_, i) => `d${i}.example`), blockDomains: [] },
        settings: {},
      }),
    },
    engine: { status: 'running', coreType: 'sing-box', mixedPort: 2080 },
    verifyResult: { ok: false, stage: 'tls_timeout', error: 'timeout' },
  });
  assert.ok(doc.recommendations.some((r) => r.action === 'reset_gfw'));
  assert.ok(doc.recommendations.some((r) => r.action === 'enable_fragment'));
});

test('tor.js enforces CookieAuthentication 1 and fail-fast pluggable transport check', () => {
  const src = fs.readFileSync(path.resolve(__dirname, '..', 'src', 'tor.js'), 'utf8');
  assert.ok(src.includes('CookieAuthentication 1'));
  assert.ok(src.includes('CookieAuthFile'));
  assert.ok(src.includes('obfs4proxy') && src.includes('snowflake-client'));
});

test('Sayeban 3.0 HTTP API: ACE, capabilities, strategies, reset, youtube preset, vault, origin guard', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-v3api-'));
  const app = createApp({
    dataDir,
    resourcesDir: path.resolve(__dirname, '..', 'resources'),
    publicDir: path.resolve(__dirname, '..', 'public'),
    host: '127.0.0.1',
    port: 0,
  });
  const info = await app.listen();
  const call = async (method, p, body, extraHeaders = {}) => {
    const res = await fetch(info.url + p, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...extraHeaders,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, json: await res.json().catch(() => ({})) };
  };

  try {
    const ver = await call('GET', '/api/version');
    assert.equal(ver.status, 200);
    assert.equal(ver.json.version, '3.8.0');

    const caps = await call('GET', '/api/v3/capabilities');
    assert.equal(caps.status, 200);
    assert.equal(caps.json.engines.length, 5);

    const strats = await call('GET', '/api/v3/strategies');
    assert.equal(strats.status, 200);
    assert.ok(Array.isArray(strats.json.items) && strats.json.items.length >= 6);
    for (const s of strats.json.items) {
      assert.ok(['available', 'requires_install', 'requires_infra', 'requires_config', 'blocked', 'unavailable', 'unsupported'].includes(s.status));
    }

    const aud = await call('GET', '/api/v3/security/audit');
    assert.equal(aud.status, 200);
    assert.equal(typeof aud.json.score, 'number');

    const bb = await call('GET', '/api/v3/blackbox');
    assert.equal(bb.status, 200);
    const bbExp = await call('GET', '/api/v3/blackbox/export');
    assert.equal(bbExp.status, 200);
    assert.equal(bbExp.json.format, 'sayeban-blackbox-report-v3');

    const doc = await call('POST', '/api/v3/doctor', { runScan: false });
    assert.equal(doc.status, 200);
    assert.ok(Array.isArray(doc.json.observedFacts));

    // Vault round-trip
    const vInit = await call('POST', '/api/v3/vault', { action: 'init', passphrase: 'vault-test-password' });
    assert.equal(vInit.status, 200);
    assert.equal(vInit.json.vault.unlocked, true);
    const vSet = await call('POST', '/api/v3/vault', { action: 'set', name: 'k1', value: 'v1' });
    assert.equal(vSet.status, 200);
    assert.equal(vSet.json.ref, 'vault:k1');
    const vLock = await call('POST', '/api/v3/vault', { action: 'lock' });
    assert.equal(vLock.status, 200);
    assert.equal(vLock.json.vault.unlocked, false);

    // Psiphon countries returns binaryExists boolean
    const psi = await call('GET', '/api/sidecars/psiphon/countries');
    assert.equal(psi.status, 200);
    assert.equal(typeof psi.json.binaryExists, 'boolean');

    // Foreign Origin DELETE is rejected
    const csrf = await call('DELETE', '/api/nodes/nonexistent', undefined, { Origin: 'https://evil.example' });
    assert.equal(csrf.status, 403);

    // Add a node, pollute rules with conflicting youtube.com, test youtube-preset cleanup
    const imp = await call('POST', '/api/import', { text: 'vless://11111111-1111-1111-1111-111111111111@198.51.100.88:443?type=ws&security=tls#KeepMe' });
    assert.equal(imp.status, 200);
    assert.equal(imp.json.added, 1);

    await call('POST', '/api/rules', {
      directDomains: ['youtube.com', 'custom-direct.ir'],
      blockDomains: ['googlevideo.com', 'ads.example'],
      proxyDomains: ['legacy-gfw.example'],
    });

    const yt = await call('POST', '/api/free/youtube-preset', {});
    assert.equal(yt.status, 200);
    assert.equal(yt.json.state.rules.directDomains.includes('youtube.com'), false);
    assert.equal(yt.json.state.rules.blockDomains.includes('googlevideo.com'), false);
    assert.equal(yt.json.state.settings.fragmentPreset, 'mci_aggressive');
    assert.equal(yt.json.state.settings.fragmentEnabled, true);

    // Reset GFW clears rules while preserving node
    const rgfw = await call('POST', '/api/settings/reset', { scope: 'gfw' });
    assert.equal(rgfw.status, 200);
    assert.equal(rgfw.json.state.rules.proxyDomains.length, 0);
    assert.equal(rgfw.json.state.nodes.length, 1);

    // Factory reset requires confirmFactory: true
    const rfacNo = await call('POST', '/api/settings/reset', { scope: 'factory' });
    assert.equal(rfacNo.status, 400);
    const rfacYes = await call('POST', '/api/settings/reset', { scope: 'factory', confirmFactory: true });
    assert.equal(rfacYes.status, 200);
    assert.equal(rfacYes.json.state.nodes.length, 0);
  } finally {
    await app.close().catch(() => {});
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
