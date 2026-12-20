'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  analyzeConfigCompatibility,
  annotateNodeCoreMeta,
  computeConfigHash,
} = require('../src/intelligence/core-compatibility');
const { LearningEngine } = require('../src/intelligence/learning-engine');
const { AceEngine } = require('../src/intelligence/ace-engine');
const { classifyRestrictions } = require('../src/intelligence/censorship-detector');
const { detectNetworkChange, computeJitterAndLoss } = require('../src/intelligence/network-fingerprint');
const { isOriginAllowed, validateApiRequest } = require('../src/security/api-security');
const { validateExternalUrl, safeFetch } = require('../src/security/url-validator');
const { ProcessSupervisor } = require('../src/core/process-supervisor');
const { createStrategyRegistry } = require('../src/strategies/registry');
const { createApp } = require('../src/server');

test('core-compatibility selects xray for VLESS+Reality+XHTTP and invalidates hash on change', () => {
  const node = {
    id: 'n-xray-1',
    protocol: 'vless',
    host: 'example.com',
    port: 443,
    outbound: {
      type: 'vless',
      server: 'example.com',
      server_port: 443,
      uuid: '11111111-1111-4111-8111-111111111111',
      tls: { enabled: true, reality: { enabled: true, public_key: 'abc', short_id: '01' } },
      transport: { type: 'xhttp', path: '/api' },
    },
  };
  const installed = { 'sing-box': true, xray: true, mihomo: true, hysteria: false, gost: false };
  const res = analyzeConfigCompatibility(node, { installedCores: installed });
  assert.equal(res.protocol, 'vless');
  assert.ok(res.requiredFeatures.includes('reality'));
  assert.ok(res.requiredFeatures.includes('xhttp'));
  assert.equal(res.recommendedCore, 'xray');
  assert.ok(res.compatibleCores.some((c) => c.id === 'xray' && c.compatible));

  const nodeCopy = { ...node };
  const analysis = annotateNodeCoreMeta(nodeCopy, { installedCores: installed });
  assert.ok(analysis && analysis.configHash);
  assert.ok(nodeCopy.coreMeta && nodeCopy.coreMeta.configHash);
  const modified = {
    ...nodeCopy,
    outbound: { ...nodeCopy.outbound, transport: { type: 'ws', path: '/ws' } },
  };
  assert.notEqual(computeConfigHash(nodeCopy), computeConfigHash(modified));
});

test('core-compatibility selects sing-box for TUIC and rejects invalid port cleanly', () => {
  const tuic = {
    id: 'n-tuic',
    protocol: 'tuic',
    host: 'tuic.example.com',
    port: 443,
    outbound: { type: 'tuic', server: 'tuic.example.com', server_port: 443, uuid: 'u', password: 'p' },
  };
  const res = analyzeConfigCompatibility(tuic, {
    installedCores: { 'sing-box': true, xray: true, mihomo: true, hysteria: false, gost: false },
  });
  assert.equal(res.protocol, 'tuic');
  assert.equal(res.recommendedCore, 'sing-box');

  const broken = {
    id: 'n-bad',
    protocol: 'vless',
    host: 'bad.example.com',
    port: 99999,
    outbound: { type: 'vless', server: 'bad.example.com', server_port: 99999 },
  };
  const badRes = analyzeConfigCompatibility(broken);
  assert.equal(badRes.status, 'invalid');
  assert.ok(badRes.invalidFields && badRes.invalidFields.length > 0);
});

test('LearningEngine incorporates jitter, loss, throughput, stability, and isolates networks', () => {
  const le = new LearningEngine();
  le.recordOutcome('net-a', 'fast', { ok: true, latencyMs: 60, jitterMs: 5, packetLossPct: 0, throughputMbps: 40, stability: 0.95 });
  le.recordOutcome('net-a', 'lossy', { ok: true, latencyMs: 800, jitterMs: 300, packetLossPct: 45, throughputMbps: 1, stability: 0.25 });

  const rankedA = le.rankStrategies('net-a', ['fast', 'lossy'], { deterministic: true });
  assert.equal(rankedA[0].id, 'fast');
  assert.ok(rankedA[0].ewmaThroughputMbps > rankedA[1].ewmaThroughputMbps);
  assert.ok(rankedA[0].ewmaLossPct < rankedA[1].ewmaLossPct);

  const rankedB = le.rankStrategies('net-b', ['fast', 'lossy'], { deterministic: true });
  assert.equal(rankedB[0].ewmaScore, rankedB[1].ewmaScore);
});

test('AceEngine runAutoPilot uses Thompson Sampling (non-deterministic flag)', async () => {
  let samplerCalls = 0;
  const mockRegistry = {
    async listWithStatus() {
      return [
        { id: 'direct', nameFa: 'مستقیم', status: 'available' },
        { id: 'proxy', nameFa: 'پروکسی', status: 'available' },
      ];
    },
    get() { return null; },
  };
  const ace = new AceEngine({
    registry: mockRegistry,
    sampler: () => {
      samplerCalls += 1;
      return 0.77;
    },
  });
  await ace.runAutoPilot({ allowConnect: false, profile: 'fast' });
  assert.equal(ace.lastUsedThompsonSampling, true);
  assert.ok(samplerCalls >= 1);
  assert.equal(ace.lastRanking[0].usedThompsonSampling, true);
});

test('censorship-detector requires same-IP comparison for SNI interference and supports inconclusive/QUIC/MTU', () => {
  // Unrelated IPs must NOT claim high-confidence sni_interference
  const unrelated = classifyRestrictions({
    ipv4Available: true,
    ipv6Available: true,
    probes: {
      tcpCloudflare: { ok: true, elapsedMs: 50 },
      tcpGoogle: { ok: true, elapsedMs: 60 },
      tlsCloudflare: { ok: true },
      tlsYoutube: { ok: false, stage: 'tls_timeout' },
    },
  });
  assert.equal(unrelated.classification, 'inconclusive');

  // Same-IP SNI mismatch IS strong sni_interference
  const controlled = classifyRestrictions({
    ipv4Available: true,
    ipv6Available: true,
    probes: {
      tcpCloudflare: { ok: true, elapsedMs: 50 },
      tcpGoogle: { ok: true, elapsedMs: 60 },
      sameIpSni: { ip: '1.1.1.1', controlSni: 'www.cloudflare.com', testSni: 'www.youtube.com', controlOk: true, testOk: false, sameIpMismatch: true },
    },
  });
  assert.equal(controlled.classification, 'sni_interference');
  assert.ok(controlled.confidence >= 0.85);

  // QUIC blocking
  const quicDet = classifyRestrictions({
    ipv4Available: true,
    ipv6Available: true,
    probes: {
      tcpCloudflare: { ok: true, elapsedMs: 40 },
      quic: { verdict: 'quic_filtered' },
    },
  });
  assert.equal(quicDet.classification, 'quic_blocking');

  // MTU issue
  const mtuDet = classifyRestrictions({
    ipv4Available: true,
    ipv6Available: true,
    probes: {
      tcpCloudflare: { ok: true, elapsedMs: 40 },
      mtu: { ok: true, suggestedMtu: 1280 },
    },
  });
  assert.equal(mtuDet.classification, 'mtu_issue');

  // Network change detection + jitter/loss calculation
  const change = detectNetworkChange(
    { networkId: 'net-1', primaryIface: 'eth0', subnet: '192.168.1.0/24', gateway: '192.168.1.1', ipv4Available: true, ipv6Available: false },
    { networkId: 'net-2', primaryIface: 'wlan0', subnet: '10.0.0.0/24', gateway: '10.0.0.1', ipv4Available: true, ipv6Available: false },
  );
  assert.equal(change.changed, true);
  assert.ok(change.reasons.includes('interface_changed'));
  const jl = computeJitterAndLoss([{ ok: true, elapsedMs: 40 }, { ok: true, elapsedMs: 80 }, { ok: false, elapsedMs: 200 }]);
  assert.equal(jl.jitterMs, 40);
  assert.equal(jl.packetLossPct, 33.3);
});

test('api-security rejects wildcard origins and protects /api/events SSE', () => {
  assert.equal(isOriginAllowed({ headers: { host: '127.0.0.1:3000', origin: 'https://evil.run.app' } }), false);
  assert.equal(isOriginAllowed({ headers: { host: '127.0.0.1:3000', origin: 'https://attacker.freebuff.site' } }), false);
  assert.equal(isOriginAllowed({ headers: { host: '127.0.0.1:3000', origin: 'http://127.0.0.1:3000' } }), true);

  const crossSse = validateApiRequest({
    method: 'GET',
    url: '/api/events',
    headers: { host: '127.0.0.1:3000', origin: 'https://evil.example.com' },
  });
  assert.equal(crossSse.ok, false);
  assert.equal(crossSse.status, 403);

  const prevToken = process.env.SAYEBAN_API_TOKEN;
  process.env.SAYEBAN_API_TOKEN = 'unit-test-secret';
  try {
    const noTok = validateApiRequest({ method: 'GET', url: '/api/events', headers: { host: '127.0.0.1:3000' } });
    assert.equal(noTok.ok, false);
    assert.equal(noTok.status, 401);
    const okTok = validateApiRequest({
      method: 'GET',
      url: '/api/events',
      headers: { host: '127.0.0.1:3000', authorization: 'Bearer unit-test-secret' },
    });
    assert.equal(okTok.ok, true);
  } finally {
    if (prevToken === undefined) delete process.env.SAYEBAN_API_TOKEN;
    else process.env.SAYEBAN_API_TOKEN = prevToken;
  }
});

test('url-validator blocks DNS rebinding and unsafe redirect chains', async () => {
  // Reject if ANY resolved record is private
  const check = await validateExternalUrl('https://rebind.example.com/sub', {
    lookupFn: async () => [
      { address: '93.184.216.34', family: 4 },
      { address: '127.0.0.1', family: 4 },
    ],
  });
  assert.equal(check.ok, false);

  // Direct loopback destination must be blocked BEFORE any HTTP request is sent
  let hits = 0;
  const srv = http.createServer((req, res) => {
    hits += 1;
    res.writeHead(302, { Location: 'http://169.254.169.254/latest/meta-data/' });
    res.end();
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const { port } = srv.address();
  try {
    await assert.rejects(
      () => safeFetch(`http://127.0.0.1:${port}/redir`, {}, { allowPrivate: false }),
      (err) => err && err.code === 'URL_BLOCKED',
    );
    assert.equal(hits, 0, 'blocked loopback target must not receive any request');
  } finally {
    await new Promise((r) => srv.close(r));
  }
});

test('ProcessSupervisor redacts secrets in buffered logs', () => {
  const sup = new ProcessSupervisor();
  const rec = { id: 'test', logs: [] };
  sup._pushLog(rec, 'starting with token=supersecret123 password=my-pass');
  assert.ok(!rec.logs[0].includes('supersecret123'));
  assert.ok(!rec.logs[0].includes('my-pass'));
  assert.ok(rec.logs[0].includes('[REDACTED]'));
});

test('strategy registry exposes separate installed/configured/reachable/connected booleans', async () => {
  const reg = createStrategyRegistry({});
  const list = await reg.listWithStatus();
  const direct = list.find((s) => s.id === 'direct');
  const proxy = list.find((s) => s.id === 'proxy');
  assert.equal(direct.installed, true);
  assert.equal(direct.configured, true);
  assert.equal(direct.reachable, true);
  assert.equal(direct.connected, true);
  assert.equal(proxy.installed, false);
  assert.equal(proxy.configured, false);
});

test('server exposes authoritative coreState and redacts secrets in publicState()', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-audit-'));
  const app = createApp({ dataDir: tmpDir, staticDir: path.join(__dirname, '..', 'public'), port: 0 });
  try {
    app.store.update((s) => {
      s.settings.authEnabled = true;
      s.settings.authUser = 'admin';
      s.settings.authPass = 'top-secret-pass';
      s.settings.warp = { ...(s.settings.warp || {}), enabled: true, privateKey: 'priv-key-secret', peerPublicKey: 'pub' };
      s.settings.telegramDeadDrop = { botToken: '12345:secret-bot', chatId: '-1001' };
      s.settings.coreSelectionMode = 'auto';
    });
    const pub = app.publicState();
    assert.ok(pub.coreState);
    assert.equal(pub.coreState.connectionState, 'stopped');
    assert.equal(pub.coreState.runningCore, null);
    assert.equal(pub.coreState.coreSelectionMode, 'auto');
    assert.equal(pub.settings.authPass, '');
    assert.equal(pub.settings.hasAuthPass, true);
    assert.equal(pub.settings.warp.privateKey, '');
    assert.equal(pub.settings.warp.hasPrivateKey, true);
    assert.equal(pub.settings.telegramDeadDrop.botToken, '');
    assert.equal(pub.settings.telegramDeadDrop.hasBotToken, true);
  } finally {
    await app.close().catch(() => {});
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
