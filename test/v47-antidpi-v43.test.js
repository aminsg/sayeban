'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  UTLS_FINGERPRINT_POOL,
  pickRotatedFingerprint,
  buildAnyTlsPaddingScheme,
  normalizeHopPorts,
  normalizeHopInterval,
  buildDnsPoolServers,
  buildXhttpFallbackNode,
  validateRelayChain,
} = require('../src/anti-dpi-v43');
const { parseShareLink } = require('../src/parser');
const { buildConfig } = require('../src/config');
const { buildXrayConfig } = require('../src/xray-config');
const { buildMihomoConfig } = require('../src/mihomo-config');
const { createV3Router } = require('../src/server/routes-v3');

const ROOT = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('anti-dpi-v43 helpers: uTLS rotation, padding profiles, Hysteria2 port hopping, DNS pool', () => {
  const fp1 = pickRotatedFingerprint('node-a', 'chrome', 100);
  const fp2 = pickRotatedFingerprint('node-a', 'chrome', 100);
  assert.equal(fp1, fp2);
  assert.ok(UTLS_FINGERPRINT_POOL.includes(fp1));

  assert.ok(buildAnyTlsPaddingScheme('balanced').length >= 4);
  assert.ok(buildAnyTlsPaddingScheme('aggressive').length >= 4);
  assert.ok(buildAnyTlsPaddingScheme('stealth').length >= 4);

  const hop = normalizeHopPorts('20000-20500, 30000, invalid, 50000-49990');
  assert.deepEqual(hop.singBox, ['20000:20500', '30000:30000', '49990:50000']);
  assert.equal(hop.mihomo, '20000-20500,30000,49990-50000');
  assert.equal(normalizeHopInterval('5s'), '10s');
  assert.equal(normalizeHopInterval('2m'), '120s');

  const pool = buildDnsPoolServers({ detour: 'proxy', bootstrapTag: 'dns-bootstrap' });
  assert.equal(pool.length, 4);
  assert.deepEqual(pool.map((s) => s.type), ['https', 'tls', 'quic', 'https']);
});

test('Hysteria2 parser & sing-box/Mihomo builders emit multi-port hopping cleanly', () => {
  const parsed = parseShareLink('hysteria2://secret@example.com:443/?sni=cdn.example.com&mport=20000-20100,30000&hop-interval=45s#Hy2Hop');
  assert.equal(parsed.protocol, 'hysteria2');
  assert.deepEqual(parsed.outbound.server_ports, ['20000:20100', '30000:30000']);
  assert.equal(parsed.outbound.hop_interval, '45s');

  const os = require('node:os');
  const tmpRuntime = fs.mkdtempSync(path.join(os.tmpdir(), 'syb-v47-'));
  const sbBuilt = buildConfig({
    selected: 'h1',
    nodes: [{ id: 'h1', ...parsed }],
    settings: {
      utlsRotation: true,
      dnsPoolEnabled: true,
      blockDnsLeakUdp53: true,
      paddingProfile: 'stealth',
    },
    rules: {},
  }, {
    runtimeDir: tmpRuntime,
    resourcesDir: path.join(ROOT, 'resources'),
    mode: 'tun',
    mixedPort: 10808,
    apiPort: 9090,
    secret: 'test-secret',
  });
  const sb = sbBuilt.config || sbBuilt;
  const hyOut = sb.outbounds.find((o) => o.tag === 'node-h1');
  assert.ok(hyOut);
  assert.deepEqual(hyOut.server_ports, ['20000:20100', '30000:30000']);
  assert.equal(hyOut.hop_interval, '45s');
  assert.equal(hyOut.server_port, undefined);
  assert.ok(sb.route.rules.some((r) => r.network === 'udp' && r.port === 53 && r.action === 'reject'));
  assert.ok(sb.dns.servers.some((s) => s.tag === 'dns-pool-1' && s.type === 'https'));
  assert.ok(sb.dns.servers.some((s) => s.type === 'tls'));
  assert.ok(sb.dns.servers.some((s) => s.type === 'quic'));

  const mihomo = buildMihomoConfig({
    selected: 'h1',
    nodes: [{ id: 'h1', ...parsed }],
    settings: { utlsRotation: true },
    rules: {},
  });
  const hyProxy = mihomo.config.proxies.find((p) => p.name === 'node-h1');
  assert.ok(hyProxy);
  assert.equal(hyProxy.ports, '20000-20100,30000');
  assert.equal(hyProxy['hop-interval'], 45);
});

test('Xray builder applies uTLS rotation cleanly when enabled', () => {
  const vlessNode = {
    id: 'v1',
    protocol: 'vless',
    name: 'V1',
    host: 'example.com',
    port: 443,
    outbound: {
      type: 'vless',
      server: 'example.com',
      server_port: 443,
      uuid: '11111111-1111-4111-8111-111111111111',
      tls: { enabled: true, server_name: 'example.com', utls: { enabled: true, fingerprint: 'chrome' } },
      transport: { type: 'tcp' },
    },
  };
  const xray = buildXrayConfig({
    selected: 'v1',
    nodes: [vlessNode],
    settings: { utlsRotation: true },
    rules: {},
  });
  const ob = xray.config.outbounds.find((o) => o.tag === 'node-v1');
  assert.ok(ob);
  assert.ok(UTLS_FINGERPRINT_POOL.includes(ob.streamSettings.tlsSettings.fingerprint));
});

test('XHTTP fallback derivation & relay chain cycle detection work accurately', () => {
  const src = {
    id: 'r1',
    protocol: 'vless',
    name: 'RealityMain',
    host: 'edge.example.com',
    port: 443,
    outbound: {
      type: 'vless',
      server: 'edge.example.com',
      server_port: 443,
      uuid: '11111111-1111-4111-8111-111111111111',
      flow: 'xtls-rprx-vision',
      tls: { enabled: true, server_name: 'www.cloudflare.com', reality: { enabled: true, public_key: 'abc' } },
    },
  };
  const fallback = buildXhttpFallbackNode(src, { path: 'split', mode: 'packet-up' });
  assert.equal(fallback.outbound.transport.type, 'xhttp');
  assert.equal(fallback.outbound.transport.path, '/split');
  assert.equal(fallback.outbound.transport.mode, 'packet-up');
  assert.equal(fallback.outbound.flow, undefined);
  assert.equal(fallback.outbound.tls.reality, undefined);

  const nodes = [
    { id: 'entry', name: 'Entry', detourNodeId: '' },
    { id: 'exit', name: 'Exit', detourNodeId: '' },
  ];
  assert.equal(validateRelayChain(nodes, 'entry', 'exit').ok, true);
  assert.equal(validateRelayChain(nodes, 'entry', 'entry').ok, false);
  nodes[0].detourNodeId = 'exit';
  assert.equal(validateRelayChain(nodes, 'entry', 'exit').ok, false);
});

test('v3 API routes for anti-dpi/options, xhttp-fallback, and relay-chain work end-to-end', async () => {
  const state = {
    selected: 'r1',
    nodes: [
      { id: 'entry', protocol: 'vless', name: 'Relay', host: 'r.example.com', port: 443, outbound: { type: 'vless', server: 'r.example.com', server_port: 443, uuid: '11111111-1111-4111-8111-111111111111' } },
      { id: 'r1', protocol: 'vless', name: 'Exit', host: 'e.example.com', port: 443, outbound: { type: 'vless', server: 'e.example.com', server_port: 443, uuid: '22222222-2222-4222-8222-222222222222', tls: { enabled: true, server_name: 'e.example.com' } } },
    ],
    settings: {},
  };
  const router = createV3Router({
    store: { get: () => state, save: () => {} },
    sendJson: (res, st, p) => { res.status = st; res.body = p; },
    httpError: (res, st, m) => { res.status = st; res.body = { ok: false, error: m }; },
    readBody: async (req) => req.body || {},
    broadcastState: () => {},
    restartIfRunning: async () => null,
    publicState: () => ({ ...state }),
  });

  const r1 = {};
  await router({ method: 'POST', body: { utlsRotation: true, dnsPoolEnabled: true, blockDnsLeakUdp53: true, paddingProfile: 'aggressive' } }, r1, new URL('http://localhost/api/v3/anti-dpi/options'), ['api', 'v3', 'anti-dpi', 'options']);
  assert.equal(r1.status, 200);
  assert.equal(state.settings.utlsRotation, true);
  assert.equal(state.settings.paddingProfile, 'aggressive');

  const r2 = {};
  await router({ method: 'POST', body: { nodeId: 'r1', path: '/alt' } }, r2, new URL('http://localhost/api/v3/xhttp-fallback'), ['api', 'v3', 'xhttp-fallback']);
  assert.equal(r2.status, 200);
  assert.equal(state.nodes.length, 3);
  assert.equal(r2.body.node.outbound.transport.type, 'xhttp');

  const r3 = {};
  await router({ method: 'POST', body: { entryNodeId: 'entry', exitNodeId: 'r1' } }, r3, new URL('http://localhost/api/v3/relay-chain'), ['api', 'v3', 'relay-chain']);
  assert.equal(r3.status, 200);
  assert.equal(state.nodes.find((n) => n.id === 'r1').detourNodeId, 'entry');

  const rCycle = {};
  await router({ method: 'POST', body: { entryNodeId: 'r1', exitNodeId: 'entry' } }, rCycle, new URL('http://localhost/api/v3/relay-chain'), ['api', 'v3', 'relay-chain']);
  assert.equal(rCycle.status, 400);
});

test('Version 4.3.0 (40300), docs, i18n parity, and Android JVM isolation are synced', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.version, '4.3.0');
  assert.match(read('android/app/build.gradle.kts'), /versionCode\s*=\s*40300/);
  assert.match(read('android/app/build.gradle.kts'), /versionName\s*=\s*"4\.3\.0"/);
  assert.ok(read('public/index.html').includes('v4.3.0'));
  assert.ok(read('CHANGELOG.md').includes('## [4.3.0]'));
  assert.ok(read('README.md').includes('version-4.3.0'));
  assert.ok(read('README.fa.md').includes('version-4.3.0'));
  assert.equal(/##\s+Roadmap/i.test(read('README.md')), false);

  const i18nSrc = read('public/i18n.js');
  assert.ok(i18nSrc.includes("versionTag: 'v4.3.0 Pro'"));
  assert.equal((i18nSrc.match(/antiDpi43:/g) || []).length, 2);

  const builder = read('android/app/src/main/java/ir/sayeban/vpn/config/SingBoxConfigBuilder.kt');
  assert.equal(/^\s*import\s+android\./m.test(builder), false);
  assert.equal(builder.includes('raw.githubusercontent.com'), false);
  assert.ok(builder.includes('server_ports'));
  assert.ok(builder.includes('pickRotatedFingerprint'));
  assert.ok(builder.includes('blockDnsLeakUdp53'));
});
