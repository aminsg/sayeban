'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const { APP_VERSION, CHANGELOG, compareSemver } = require('../src/version');
const { buildConfig } = require('../src/config');
const { buildXrayConfig } = require('../src/xray-config');
const { buildMihomoConfig } = require('../src/mihomo-config');
const { traceRouteForTarget } = require('../src/ops-tools');
const { Tester } = require('../src/tester');
const {
  RULE_PRESETS,
  normalizeSplitDns,
  ISP_NETWORK_PRESETS,
  ASN_IP_POOLS,
  scanAsnIpPool,
  validateSshTarget,
  extractShareLinksFromText,
  checkForAppUpdate,
} = require('../src/pro-suite');
const { createApp } = require('../src/server');

test('version single source of truth, compareSemver, and changelog entries', () => {
  const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', 'package.json'), 'utf8'));
  assert.equal(APP_VERSION, '3.2.0');
  assert.equal(pkg.version, APP_VERSION);
  assert.ok(Array.isArray(CHANGELOG) && CHANGELOG.length >= 4);
  assert.equal(CHANGELOG[0].version, APP_VERSION);
  assert.equal(compareSemver('2.0.0', '1.9.0'), 1);
  assert.equal(compareSemver('2.0.0', '2.0.0'), 0);
  assert.equal(compareSemver('1.9.9', '2.0.0'), -1);
});

test('traceRouteForTarget matches app rules saved with process field', () => {
  const st = {
    routingMode: 'smart',
    selected: 'n1',
    nodes: [{ id: 'n1', name: 'EU-1' }],
    rules: {
      iranDirect: true,
      adBlock: true,
      appRules: [{ id: 'a1', process: 'discord.exe', action: 'proxy' }],
      directDomains: [],
      proxyDomains: [],
      blockDomains: [],
    },
    settings: { remoteDns: '1.1.1.1' },
  };
  const tr = traceRouteForTarget(st, { target: 'example.com', app: 'discord.exe' });
  assert.equal(tr.outbound, 'proxy');
  assert.equal(tr.ruleType, 'app_rule');
  assert.ok(String(tr.reason || '').includes('discord.exe'));
});

test('Split-DNS rules propagate to sing-box, Xray-core, and Mihomo configs', () => {
  const splitDns = normalizeSplitDns({
    enabled: true,
    cacheEnabled: false,
    domesticDns: '178.22.122.100',
    defaultDns: '1.1.1.1',
    aiDns: '1.0.0.1',
    streamingDns: '8.8.8.8',
    workDns: '9.9.9.9',
    workDomains: ['corp.example.com'],
  });
  const baseState = {
    routingMode: 'smart',
    selected: 'n1',
    nodes: [{
      id: 'n1',
      name: 'Node 1',
      protocol: 'vless',
      host: '198.51.100.1',
      port: 443,
      outbound: { type: 'vless', tag: 'node-n1', server: '198.51.100.1', server_port: 443, uuid: crypto.randomUUID() },
    }],
    rules: { iranDirect: true, adBlock: true, directDomains: [], proxyDomains: [], blockDomains: [], appRules: [] },
    settings: { mode: 'local', localPort: 2080, remoteDns: '1.1.1.1', splitDns },
  };

  // sing-box
  const tmpRuntime = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-sb-cfg-'));
  let sb;
  try {
    sb = buildConfig(baseState, { runtimeDir: tmpRuntime, resourcesDir: path.resolve(__dirname, '..', 'resources'), skipRemoteRuleSets: true });
  } finally {
    fs.rmSync(tmpRuntime, { recursive: true, force: true });
  }
  assert.equal(sb.dns.disable_cache, true);
  assert.ok(sb.dns.servers.some((s) => s.tag === 'dns-ai' && (s.server === '1.0.0.1' || s.address === '1.0.0.1')));
  assert.ok(sb.dns.servers.some((s) => s.tag === 'dns-work' && (s.server === '9.9.9.9' || s.address === '9.9.9.9')));

  // Xray-core
  const xr = buildXrayConfig(baseState).config;
  assert.equal(xr.dns.disableCache, true);
  assert.ok(xr.dns.servers.some((s) => s && typeof s === 'object' && s.address === '1.0.0.1'));
  assert.ok(xr.dns.servers.some((s) => s && typeof s === 'object' && s.address === '9.9.9.9'));

  // Mihomo
  const mh = buildMihomoConfig(baseState);
  assert.ok(mh.yaml.includes('nameserver-policy:'));
  assert.ok(mh.yaml.includes('1.0.0.1'));
  assert.ok(mh.yaml.includes('9.9.9.9'));
  assert.ok(mh.yaml.includes('corp.example.com'));
});

test('Tester tcpTlsTest and offlineTestNode work without connecting VPN', async () => {
  const tcpSrv = net.createServer((sock) => { sock.destroy(); });
  await new Promise((resolve) => tcpSrv.listen(0, '127.0.0.1', resolve));
  const port = tcpSrv.address().port;
  try {
    const tester = new Tester({ store: { get: () => ({ settings: {} }), getResult: () => ({}), save() {} }, emit() {} });
    const res = await tester.tcpTlsTest('127.0.0.1', port, '', 1500);
    assert.equal(res.ok, true);
    assert.equal(typeof res.tcpMs, 'number');

    const off = await tester.offlineTestNode({
      id: 'local-1',
      name: 'Local Test',
      protocol: 'vless',
      host: '127.0.0.1',
      port,
      outbound: { type: 'vless', server: '127.0.0.1', server_port: port, uuid: crypto.randomUUID() },
    }, { realDelay: false, timeoutMs: 1500 });
    assert.equal(off.ok, true);
    assert.equal(typeof off.tcp, 'number');
  } finally {
    await new Promise((resolve) => tcpSrv.close(resolve));
  }
});

test('pro-suite validates SSH targets, extracts links, scans ASN pools, and checks updates safely', async () => {
  assert.equal(validateSshTarget({ host: '1.2.3.4', user: 'root', port: 22 }).host, '1.2.3.4');
  assert.throws(() => validateSshTarget({ host: '-oProxyCommand=id', user: 'root', port: 22 }));
  assert.throws(() => validateSshTarget({ host: '1.2.3.4;rm -rf /', user: 'root', port: 22 }));
  assert.throws(() => validateSshTarget({ host: '1.2.3.4', user: 'bad user', port: 22 }));

  const links = extractShareLinksFromText('done!\nvless://abc@1.2.3.4:443#EU\nhy2://pass@5.6.7.8:443#DE\nnoise');
  assert.equal(links.length, 2);

  assert.ok(ASN_IP_POOLS.length >= 2);
  const fakeProbe = async (ip) => ({ ok: ip.endsWith('.2'), ip, latency: ip.endsWith('.2') ? 45 : 999 });
  const scan = await scanAsnIpPool({ asn: 'ALL', customIps: ['198.51.100.1', '198.51.100.2'], probeFn: fakeProbe });
  assert.equal(scan.best.ip, '198.51.100.2');

  const localUpd = await checkForAppUpdate({ repo: '' });
  assert.equal(localUpd.source, 'local');
  assert.equal(localUpd.updateAvailable, false);

  const remoteUpd = await checkForAppUpdate({
    repo: 'example/sayeban',
    fetchFn: async () => ({ tag_name: 'v9.9.9', html_url: 'https://github.com/example/sayeban/releases/tag/v9.9.9', body: 'New features' }),
  });
  assert.equal(remoteUpd.updateAvailable, true);
  assert.equal(remoteUpd.latestVersion, '9.9.9');
});

test('v2.0 HTTP API endpoints work end-to-end including Mihomo, Rules Presets, Split-DNS, ISP Profiles, Changelog & SSH guard', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-v2api-'));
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
    let r = await call('GET', '/api/version');
    assert.equal(r.status, 200);
    assert.equal(r.json.version, '3.2.0');

    r = await call('GET', '/api/changelog');
    assert.equal(r.status, 200);
    assert.equal(r.json.entries[0].version, '3.2.0');

    r = await call('GET', '/api/app-update/check');
    assert.equal(r.status, 200);
    assert.equal(r.json.currentVersion, '3.2.0');

    // Mihomo setting persists
    r = await call('POST', '/api/settings', { settings: { coreType: 'mihomo' } });
    assert.equal(r.status, 200);
    assert.equal(r.json.state.settings.coreType, 'mihomo');

    // Rules presets + export + import
    r = await call('GET', '/api/rules/presets');
    assert.equal(r.status, 200);
    assert.equal(r.json.presets.length, Object.keys(RULE_PRESETS).length);

    r = await call('POST', '/api/rules/apply-preset', { id: 'ai' });
    assert.equal(r.status, 200);
    assert.ok(r.json.state.rules.proxyDomains.length > 0);

    const exported = await call('GET', '/api/rules/export');
    assert.equal(exported.status, 200);
    assert.equal(exported.json.data.version, '3.2.0');

    r = await call('POST', '/api/rules/import', { data: exported.json.data });
    assert.equal(r.status, 200);

    // ISP presets + apply
    r = await call('GET', '/api/pro/isp-presets');
    assert.equal(r.status, 200);
    assert.equal(r.json.presets.length, ISP_NETWORK_PRESETS.length);

    r = await call('POST', '/api/pro/isp-apply', { id: 'mci' });
    assert.equal(r.status, 200);
    assert.equal(r.json.state.settings.activeIspPreset, 'mci');

    // Split-DNS
    r = await call('POST', '/api/pro/split-dns', { enabled: true, aiDns: '1.0.0.1', cacheEnabled: false });
    assert.equal(r.status, 200);
    assert.equal(r.json.splitDns.aiDns, '1.0.0.1');
    assert.equal(r.json.splitDns.cacheEnabled, false);

    // ASN pools
    r = await call('GET', '/api/pro/asn-pools');
    assert.equal(r.status, 200);
    assert.ok(r.json.pools.length >= 2);

    // SSH runner rejects unsafe host
    r = await call('POST', '/api/pro/ssh/run', { host: '-oProxyCommand=bad', user: 'root', command: 'echo hi' });
    assert.equal(r.status, 400);

    // Import endpoint works (used by Ctrl+V & SSH auto-import)
    r = await call('POST', '/api/import', { text: 'vless://11111111-1111-1111-1111-111111111111@198.51.100.55:443?type=ws&security=tls#TestCtrlV' });
    assert.equal(r.status, 200);
    assert.equal(r.json.added, 1);
  } finally {
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
