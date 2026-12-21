'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { buildConfig } = require('../src/config');
const { buildXrayConfig } = require('../src/xray-config');
const { buildMihomoConfig } = require('../src/mihomo-config');
const {
  lintRoutingRules,
  applyRuleConflictFixes,
  runCoreBenchmark,
  encryptSyncBundle,
  decryptSyncBundle,
  pushSyncToWebDav,
  pullSyncFromWebDav,
} = require('../src/v32-suite');
const { createApp } = require('../src/server');
const { APP_VERSION } = require('../src/version');

const resourcesDir = path.resolve(__dirname, '..', 'resources');

function makeFixtureState(overrides = {}) {
  return {
    routingMode: 'smart',
    nodes: [
      {
        id: 'n1',
        name: 'Test Node',
        protocol: 'vless',
        host: '127.0.0.1',
        port: 1,
        outbound: {
          type: 'vless',
          server: '127.0.0.1',
          server_port: 1,
          uuid: '00000000-0000-0000-0000-000000000000',
        },
      },
    ],
    settings: {
      mode: 'local',
      localPort: 2080,
      remoteDns: '1.1.1.1',
      bootstrapDns: '223.5.5.5',
      killSwitch: false,
      siteProfiles: [
        { id: 'sp1', domain: 'openai.com', action: 'proxy', dns: '1.1.1.1', enabled: true },
        { id: 'sp2', domain: 'bank.ir', action: 'direct', dns: '', enabled: true },
      ],
      splitDns: { enabled: false },
      ...(overrides.settings || {}),
    },
    rules: {
      iranDirect: true,
      adBlock: true,
      directDomains: ['example.com'],
      proxyDomains: [],
      blockDomains: [],
      appRules: [],
      ...(overrides.rules || {}),
    },
    ...overrides,
  };
}

test('Bootstrap DNS hardening & per-site split-tunnel profiles across sing-box, Xray, and Mihomo', () => {
  const runtimeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-v32-'));
  try {
    const st = makeFixtureState();

    // sing-box
    const sb = buildConfig(st, {
      runtimeDir,
      resourcesDir,
      mixedPort: 2080,
      apiPort: 29090,
      apiSecret: 's',
      nodeTags: ['node-n1'],
      selectedTag: 'node-n1',
      skipRemoteRuleSets: true,
    });
    assert.ok(sb.dns.servers.some((s) => s.tag === 'dns-bootstrap' && s.server === '223.5.5.5'));
    assert.equal(sb.route.default_domain_resolver, 'dns-bootstrap');
    assert.ok(sb.route.rules.some((r) => Array.isArray(r.ip_cidr) && r.ip_cidr.includes('223.5.5.5/32') && r.outbound === 'direct'));
    assert.ok(sb.route.rules.some((r) => Array.isArray(r.domain) && r.domain.includes('openai.com') && r.outbound === 'proxy'));
    assert.ok(sb.route.rules.some((r) => Array.isArray(r.domain) && r.domain.includes('bank.ir') && r.outbound === 'direct'));

    // Xray
    const xr = buildXrayConfig(st, { resourcesDir, mixedPort: 2080, selectedTag: 'node-n1' });
    assert.ok(xr.config.routing.rules.some((r) => Array.isArray(r.ip) && r.ip.includes('223.5.5.5/32') && r.outboundTag === 'direct'));
    assert.ok(xr.config.routing.rules.some((r) => Array.isArray(r.domain) && r.domain.includes('domain:openai.com')));

    // Mihomo
    const mh = buildMihomoConfig(st, { resourcesDir, mixedPort: 2080, selectedTag: 'node-n1' });
    assert.ok(Array.isArray(mh.config.dns['default-nameserver']) && mh.config.dns['default-nameserver'].includes('223.5.5.5'));
    assert.ok(Array.isArray(mh.config.dns['proxy-server-nameserver']) && mh.config.dns['proxy-server-nameserver'].includes('223.5.5.5'));
    assert.ok(mh.config.rules.includes('DOMAIN-SUFFIX,bank.ir,DIRECT'));
    assert.ok(mh.config.rules.includes('IP-CIDR,223.5.5.5/32,DIRECT,no-resolve'));
  } finally {
    fs.rmSync(runtimeDir, { recursive: true, force: true });
  }
});

test('Rule Conflict Linter detects overlaps, shadowing, duplicates, and app conflicts + auto-fixes cleanly', () => {
  const st = makeFixtureState({
    rules: {
      iranDirect: true,
      adBlock: true,
      directDomains: ['dup.com', 'dup.com', 'sub.google.com', 'conflict.com', 'blocked.com'],
      proxyDomains: ['google.com', 'conflict.com', 'mybank.ir'],
      blockDomains: ['blocked.com'],
      appRules: [
        { process: 'chrome.exe', action: 'proxy' },
        { process: 'chrome.exe', action: 'direct' },
      ],
    },
    settings: {
      siteProfiles: [{ id: 's1', domain: 'openai.com', action: 'direct', enabled: true }],
    },
  });
  st.rules.proxyDomains.push('openai.com');

  const lint = lintRoutingRules(st);
  assert.equal(lint.ok, true);
  assert.ok(lint.critical >= 3, 'should flag direct_vs_block, direct_vs_proxy, and app_conflict');
  assert.ok(lint.issues.some((i) => i.kind === 'shadow_proxy_over_direct'));
  assert.ok(lint.issues.some((i) => i.kind === 'ir_in_proxy'));
  assert.ok(lint.issues.some((i) => i.kind === 'dup_direct'));

  const fixed = applyRuleConflictFixes(st.rules, st.settings.siteProfiles, 'smart');
  assert.ok(!fixed.directDomains.includes('blocked.com'));
  assert.ok(!fixed.directDomains.includes('conflict.com'));
  assert.ok(!fixed.proxyDomains.includes('openai.com'));
  assert.equal(fixed.directDomains.filter((d) => d === 'dup.com').length, 1);
  assert.equal(fixed.appRules.length, 1);
});

test('E2E AES-256-GCM Encrypted Sync roundtrip, tamper rejection & SSRF protection', async () => {
  const st = makeFixtureState();
  const env = encryptSyncBundle(st, 'StrongPassphrase!123');
  assert.equal(env.format, 'sayeban-e2e-sync');
  assert.equal(env.cipher, 'aes-256-gcm');

  const restored = decryptSyncBundle(env, 'StrongPassphrase!123');
  assert.equal(restored.nodes.length, 1);
  assert.equal(restored.settings.bootstrapDns, '223.5.5.5');
  assert.equal(restored.settings.siteProfiles.length, 2);

  assert.throws(() => decryptSyncBundle(env, 'WrongPassphrase!123'));

  const tampered = { ...env, payload: Buffer.from('corrupted-data').toString('base64') };
  assert.throws(() => decryptSyncBundle(tampered, 'StrongPassphrase!123'));

  let hits = 0;
  const localSrv = http.createServer((req, res) => {
    hits += 1;
    res.writeHead(200);
    res.end('should-not-be-reached');
  });
  await new Promise((r) => localSrv.listen(0, '127.0.0.1', r));
  const { port } = localSrv.address();
  try {
    await assert.rejects(
      () => pushSyncToWebDav({
        url: `http://127.0.0.1:${port}/sync.json`,
        state: st,
        passphrase: 'StrongPassphrase!123',
      }),
      (err) => err && err.code === 'URL_BLOCKED',
    );
    await assert.rejects(
      () => pullSyncFromWebDav({
        url: `http://127.0.0.1:${port}/sync.json`,
        passphrase: 'StrongPassphrase!123',
      }),
      (err) => err && err.code === 'URL_BLOCKED',
    );
    assert.equal(hits, 0, 'loopback server must never be contacted');
  } finally {
    await new Promise((r) => localSrv.close(r));
  }
});

test('Side-by-side 5-core benchmark reports honest install and protocol compatibility statuses', async () => {
  const st = makeFixtureState();
  const report = await runCoreBenchmark({
    node: st.nodes[0],
    state: st,
    capabilities: [
      { id: 'sing-box', name: 'sing-box', installed: true, features: { tun: true, fragment: true } },
      { id: 'xray', name: 'Xray-core', installed: false, features: { fragment: true } },
      { id: 'mihomo', name: 'Mihomo', installed: false, features: {} },
      { id: 'hysteria', name: 'Hysteria2', installed: false, features: {} },
      { id: 'gost', name: 'GoST v3', installed: false, features: {} },
    ],
    buildConfig,
    buildXrayConfig,
    buildMihomoConfig,
    resourcesDir,
    runtimeDir: os.tmpdir(),
    timeoutMs: 1200,
  });
  assert.equal(report.ok, true);
  assert.equal(report.results.length, 5);
  const hy = report.results.find((r) => r.id === 'hysteria');
  assert.equal(hy.status, 'unsupported');
  const xr = report.results.find((r) => r.id === 'xray');
  assert.equal(xr.status, 'requires_install');
});

test('HTTP v3.2/v3.5 API endpoints: version 3.5.0, rules lint/fix, site-profiles CRUD, benchmark, and E2E sync', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-v32-api-'));
  const srv = createApp({ dataDir, resourcesDir, publicDir: path.resolve(__dirname, '..', 'public'), host: '127.0.0.1', port: 0 });
  const info = await srv.listen();
  const req = async (method, urlPath, body) => {
    const res = await fetch(`${info.url}${urlPath}`, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, json: await res.json() };
  };
  try {
    const ver = await req('GET', '/api/version');
    assert.equal(ver.json.version, APP_VERSION);
    assert.equal(ver.json.version, '3.5.0');

    // Save bootstrapDns
    const sd = await req('POST', '/api/settings', { settings: { bootstrapDns: '8.8.8.8' } });
    assert.equal(sd.status, 200);
    assert.equal(sd.json.state.settings.bootstrapDns, '8.8.8.8');

    // Site profile CRUD
    const addSp = await req('POST', '/api/v3/site-profiles', { domain: 'youtube.com', action: 'proxy', dns: '8.8.8.8' });
    assert.equal(addSp.status, 200);
    assert.equal(addSp.json.items.length, 1);
    const spId = addSp.json.item.id;

    // Rule linter & fix
    const lint = await req('GET', '/api/v3/rules/lint');
    assert.equal(lint.status, 200);
    assert.equal(lint.json.ok, true);

    const fix = await req('POST', '/api/v3/rules/lint-fix', { mode: 'smart' });
    assert.equal(fix.status, 200);
    assert.equal(fix.json.ok, true);

    // Benchmark
    const bm = await req('POST', '/api/v3/benchmark/cores', {});
    assert.equal(bm.status, 200);
    assert.equal(bm.json.results.length, 5);

    // Encrypted sync export / import
    const exp = await req('POST', '/api/v3/sync/export', { passphrase: 'MySecurePassword!9' });
    assert.equal(exp.status, 200);
    assert.equal(exp.json.envelope.format, 'sayeban-e2e-sync');

    const imp = await req('POST', '/api/v3/sync/import', { envelope: exp.json.envelope, passphrase: 'MySecurePassword!9' });
    assert.equal(imp.status, 200);
    assert.equal(imp.json.ok, true);

    // Delete site profile
    const delSp = await req('DELETE', `/api/v3/site-profiles/${spId}`);
    assert.equal(delSp.status, 200);
    assert.equal(delSp.json.items.length, 0);
  } finally {
    await srv.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
