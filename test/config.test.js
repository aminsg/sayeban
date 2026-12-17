'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { buildConfig, normalizeDomain, parseDomainEntries } = require('../src/config');
const { engineBinaryPath } = require('../src/paths');

const resourcesDir = path.resolve(__dirname, '..', 'resources');

function makeState(overrides = {}) {
  return {
    routingMode: 'smart',
    nodes: [
      {
        id: 'node1',
        name: 'Node One',
        outbound: { type: 'socks', server: '127.0.0.1', server_port: 1080 },
      },
    ],
    settings: {
      mode: 'local',
      localPort: 2080,
      allowLan: false,
      authEnabled: false,
      ipv6: true,
      tunStack: 'mixed',
      testUrl: 'https://cp.cloudflare.com/generate_204',
      remoteDns: '1.1.1.1',
    },
    rules: {
      iranDirect: false,
      adBlock: false,
      directDomains: [],
      proxyDomains: [],
      blockDomains: [],
      appRules: [],
      ...(overrides.rules || {}),
    },
    ...overrides,
  };
}

function baseOpts(runtimeDir) {
  return {
    runtimeDir,
    resourcesDir,
    mixedPort: 2080,
    apiPort: 29090,
    apiSecret: 'test-secret',
    nodeTags: ['node-node1'],
    selectedTag: 'auto',
  };
}

test('normalizeDomain and parseDomainEntries', () => {
  assert.equal(normalizeDomain('  https://Sub.Example.COM:8443/path?x=1 '), 'sub.example.com');
  assert.equal(normalizeDomain('*.example.org'), 'example.org');
  assert.equal(normalizeDomain('bad domain'), '');
  const { domains, cidrs } = parseDomainEntries(['Example.com', 'example.com', '1.2.3.4', '10.0.0.0/8', '::1', '# skip', '*.ok.net']);
  assert.deepEqual(domains, ['example.com', 'ok.net']);
  assert.deepEqual(cidrs, ['1.2.3.4/32', '10.0.0.0/8', '::1/128']);
});

test('local-mode config: mixed inbound, selector, rules order', () => {
  const runtimeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-cfg-'));
  const state = makeState({
    rules: {
      iranDirect: false,
      adBlock: true,
      directDomains: ['direct.example.com'],
      proxyDomains: ['proxy.example.com'],
      blockDomains: ['blocked.example.com', '1.2.3.4'],
      appRules: [
        { process: 'chrome.exe', action: 'proxy' },
        { process: 'Telegram.exe', action: 'direct' },
        { process: 'game.exe', action: 'block' },
      ],
    },
  });
  try {
    const cfg = buildConfig(state, baseOpts(runtimeDir));
    assert.equal(cfg.log.level, 'debug');
    assert.equal(cfg.inbounds.length, 1);
    assert.equal(cfg.inbounds[0].type, 'mixed');
    assert.equal(cfg.inbounds[0].listen, '127.0.0.1');
    assert.equal(cfg.inbounds[0].listen_port, 2080);
    assert.equal(cfg.outbounds[0].type, 'selector');
    assert.equal(cfg.outbounds[0].tag, 'proxy');
    assert.deepEqual(cfg.outbounds[0].outbounds, ['auto', 'node-node1']);
    assert.equal(cfg.outbounds[1].type, 'urltest');
    assert.deepEqual(cfg.outbounds[1].outbounds, ['node-node1']);
    assert.equal(cfg.outbounds[2].tag, 'node-node1');
    assert.equal(cfg.outbounds[2].type, 'socks');
    assert.equal(cfg.outbounds.at(-1).tag, 'direct');

    const rules = cfg.route.rules;
    assert.deepEqual(rules[0], { action: 'sniff' });
    assert.equal(rules[1].rule_set, 'geosite-category-ads-all');
    assert.equal(rules[1].action, 'reject');
    assert.equal(rules[2].action, 'reject');
    assert.deepEqual(rules[2].domain, ['blocked.example.com']);
    assert.deepEqual(rules[2].ip_cidr, ['1.2.3.4/32']);
    // app rules: proxy uses selector 'proxy'; direct uses 'direct'; block uses reject
    assert.deepEqual(rules[3], { process_name: ['chrome.exe'], action: 'route', outbound: 'proxy' });
    assert.equal(rules[4].outbound, 'direct');
    assert.equal(rules[5].action, 'reject');
    // proxy domains come before direct domains
    const proxyIdx = rules.findIndex((r) => Array.isArray(r.domain) && r.domain.includes('proxy.example.com'));
    const directIdx = rules.findIndex((r) => Array.isArray(r.domain) && r.domain.includes('direct.example.com'));
    assert.ok(proxyIdx > 0 && directIdx > proxyIdx, 'proxy domains before direct domains');
    assert.equal(rules.at(-1).ip_is_private, true);
    assert.equal(rules.at(-1).outbound, 'direct');
    assert.equal(cfg.route.final, 'proxy');
    // Rule set files are written
    assert.ok(fs.existsSync(path.join(runtimeDir, 'rules', 'iran-domains.json')));
    assert.ok(fs.existsSync(path.join(runtimeDir, 'rules', 'ads-domains.json')));
  } finally {
    fs.rmSync(runtimeDir, { recursive: true, force: true });
  }
});

test('tun-mode config and direct/global routing modes', () => {
  const runtimeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-cfg-'));
  try {
    const tunState = makeState();
    tunState.settings = { ...tunState.settings, mode: 'tun', allowLan: true, authEnabled: true, authUser: 'u', authPass: 'p', ipv6: false, tunStack: 'gvisor' };
    const tun = buildConfig(tunState, baseOpts(runtimeDir));
    const tunIn = tun.inbounds.find((i) => i.type === 'tun');
    assert.ok(tunIn, 'tun inbound exists');
    assert.equal(tunIn.stack, 'gvisor');
    assert.deepEqual(tunIn.address, ['172.19.0.1/30']);
    assert.equal(tunIn.auto_route, true);
    assert.equal(tun.inbounds[0].listen, '0.0.0.0');
    assert.deepEqual(tun.inbounds[0].users, [{ username: 'u', password: 'p' }]);
    assert.equal(tun.route.rules[1].action, 'hijack-dns');
    assert.equal(tun.dns.strategy, 'ipv4_only');

    const directState = makeState({ routingMode: 'direct' });
    directState.rules.iranDirect = true;
    const direct = buildConfig(directState, baseOpts(runtimeDir));
    assert.equal(direct.route.final, 'direct');
    assert.equal(direct.dns.final, 'dns-local');
    assert.ok(!direct.route.rules.some((r) => r.rule_set === 'iran-domains'));

    const globalState = makeState({ routingMode: 'global' });
    globalState.rules.iranDirect = true;
    globalState.rules.adBlock = true;
    const globalCfg = buildConfig(globalState, baseOpts(runtimeDir));
    assert.equal(globalCfg.route.final, 'proxy');
    assert.ok(!globalCfg.route.rules.some((r) => r.rule_set === 'iran-domains' || r.rule_set === 'ads-domains'));
  } finally {
    fs.rmSync(runtimeDir, { recursive: true, force: true });
  }
});

test('generated configs pass sing-box check', { skip: !fs.existsSync(engineBinaryPath()) }, () => {
  const runtimeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-cfg-'));
  try {
    for (const mode of ['local', 'system', 'tun']) {
      const state = makeState();
      state.settings = { ...state.settings, mode };
      const cfg = buildConfig(state, baseOpts(runtimeDir));
      cfg.experimental.clash_api.external_controller = '127.0.0.1:0';
      const file = path.join(runtimeDir, `config-${mode}.json`);
      fs.writeFileSync(file, JSON.stringify(cfg));
      execFileSync(engineBinaryPath(), ['check', '-c', file], { stdio: 'pipe' });
    }
  } finally {
    fs.rmSync(runtimeDir, { recursive: true, force: true });
  }
});

const { buildWarpOutbound, generateWireGuardKeypair } = require('../src/warp');

function warpFixture() {
  const k = generateWireGuardKeypair();
  return buildWarpOutbound({
    privateKey: k.privateKey,
    peerPublicKey: 'bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=',
    endpoint: 'engage.cloudflareclient.com',
    port: 2408,
    addressV4: '172.16.0.2/32',
    addressV6: '2606:4700:110:8a36:df92:102a:9602:fa00/128',
    reserved: [1, 2, 3],
  }, 'warp');
}

test('WireGuard/WARP is emitted as an endpoint, never as a legacy outbound (sing-box >= 1.13)', () => {
  const runtimeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-wg-'));
  try {
    const warp = warpFixture();
    const wgNode = { id: 'wg1', name: 'WARP node', outbound: { ...warp, tag: undefined } };
    const state = makeState();
    state.nodes = [...state.nodes, wgNode];
    const cfg = buildConfig(state, { ...baseOpts(runtimeDir), nodeTags: ['node-node1', 'node-wg1'], warpOutbound: warp });
    assert.ok(!cfg.outbounds.some((o) => o.type === 'wireguard'), 'no legacy wireguard outbound');
    const tags = (cfg.endpoints || []).map((e) => e.tag).sort();
    assert.deepEqual(tags, ['node-wg1', 'warp']);
    assert.equal(cfg.endpoints[0].peers[0].reserved.length, 3);
    if (fs.existsSync(engineBinaryPath())) {
      cfg.experimental.clash_api.external_controller = '127.0.0.1:0';
      const file = path.join(runtimeDir, 'wg.json');
      fs.writeFileSync(file, JSON.stringify(cfg));
      execFileSync(engineBinaryPath(), ['check', '-c', file], { stdio: 'pipe' });
    }
  } finally {
    fs.rmSync(runtimeDir, { recursive: true, force: true });
  }
});

test('WARP-only / Tor-only configs do not create an empty urltest group', () => {
  const runtimeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-wg-'));
  try {
    const state = makeState();
    state.nodes = [];
    const cfg = buildConfig(state, { ...baseOpts(runtimeDir), nodeTags: [], selectedTag: 'warp', warpOutbound: warpFixture(), torPort: 9050 });
    assert.ok(!cfg.outbounds.some((o) => o.tag === 'auto'));
    const sel = cfg.outbounds.find((o) => o.tag === 'proxy');
    assert.deepEqual(sel.outbounds, ['warp', 'tor']);
    if (fs.existsSync(engineBinaryPath())) {
      cfg.experimental.clash_api.external_controller = '127.0.0.1:0';
      const file = path.join(runtimeDir, 'warp-only.json');
      fs.writeFileSync(file, JSON.stringify(cfg));
      execFileSync(engineBinaryPath(), ['check', '-c', file], { stdio: 'pipe' });
    }
  } finally {
    fs.rmSync(runtimeDir, { recursive: true, force: true });
  }
});
