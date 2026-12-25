'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');

const { Store } = require('../src/store');
const { restoreBackupIntoStore } = require('../src/backup');
const { parseShareLink } = require('../src/parser');
const { buildConfig, validateOutboundForSingBox } = require('../src/config');
const { convertNodeToMihomoProxy } = require('../src/mihomo-config');
const {
  buildEncryptedQrFrames,
  decodeEncryptedQrPayload,
  parseQrFrame,
  reassembleQrFrames,
  computeStabilityScore,
  MAGIC,
  QR_FRAME_PREFIX,
  COMPRESSED_PREFIX,
} = require('../src/crypto-qr-sync');

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-v43-'));
}

test('Store heals numeric, unsafe, blank, and duplicate node IDs while preserving selected', () => {
  const dir = makeTempDir();
  try {
    const file = path.join(dir, 'state.json');
    fs.writeFileSync(file, JSON.stringify({
      version: 2,
      selected: 'bad/id with spaces',
      nodes: [
        { id: 'bad/id with spaces', name: 'Unsafe', protocol: 'socks', host: '127.0.0.1', port: 1080, outbound: { type: 'socks', server: '127.0.0.1', server_port: 1080 } },
        { id: 12345, name: 'Numeric', protocol: 'socks', host: '127.0.0.1', port: 1081, outbound: { type: 'socks', server: '127.0.0.1', server_port: 1081 } },
        { id: 'dup-id', name: 'Dup1', protocol: 'socks', host: '127.0.0.1', port: 1082, outbound: { type: 'socks', server: '127.0.0.1', server_port: 1082 } },
        { id: 'dup-id', name: 'Dup2', protocol: 'socks', host: '127.0.0.1', port: 1083, outbound: { type: 'socks', server: '127.0.0.1', server_port: 1083 } },
      ],
      subscriptions: [],
      results: {},
    }));
    const store = new Store(dir);
    const nodes = store.get().nodes;
    assert.equal(nodes.length, 4);
    const ids = new Set(nodes.map((n) => n.id));
    assert.equal(ids.size, 4);
    for (const n of nodes) {
      assert.match(n.id, /^[A-Za-z0-9._-]+$/);
    }
    // Selected was remapped to the healed ID of the first node
    assert.equal(store.get().selected, nodes[0].id);
    // Numeric ID became string and is selectable & deletable
    assert.equal(store.findNode(12345).name, 'Numeric');
    assert.equal(store.removeNode(12345), true);
    assert.equal(store.get().nodes.length, 3);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('restoreBackupIntoStore merge assigns safe unique IDs', () => {
  const dir = makeTempDir();
  try {
    const store = new Store(dir);
    const existing = store.addNode({
      name: 'Existing',
      protocol: 'socks',
      host: '1.1.1.1',
      port: 1080,
      outbound: { type: 'socks', server: '1.1.1.1', server_port: 1080 },
    });
    restoreBackupIntoStore(store, {
      nodes: [
        { id: existing.id, name: 'Merged Collision', protocol: 'socks', host: '2.2.2.2', port: 1080, outbound: { type: 'socks', server: '2.2.2.2', server_port: 1080 } },
        { id: 'a/b?c=1', name: 'Merged Unsafe', protocol: 'socks', host: '3.3.3.3', port: 1080, outbound: { type: 'socks', server: '3.3.3.3', server_port: 1080 } },
      ],
    }, { merge: true });
    const ids = store.get().nodes.map((n) => n.id);
    assert.equal(new Set(ids).size, 3);
    for (const id of ids) assert.match(id, /^[A-Za-z0-9._-]+$/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('SYBQR1 encrypted QR sync round-trips and matches Android wire format', () => {
  const payload = Array.from({ length: 12 }, (_, i) => `vless://11111111-1111-1111-1111-11111111111${i % 10}@server${i}.example.com:443?security=tls&sni=cdn.example.com#Node-${i}`).join('\n');
  const password = 'Sayeban!2026';
  const { envelope, frames } = buildEncryptedQrFrames(payload, password, 180);
  const parsedEnv = JSON.parse(envelope);
  assert.equal(parsedEnv.v, MAGIC);
  assert.equal(parsedEnv.iter, 100000);
  assert.ok(parsedEnv.salt && parsedEnv.iv && parsedEnv.ct);
  assert.ok(frames.length >= 2);
  assert.ok(frames.every((f) => f.startsWith(QR_FRAME_PREFIX) && f.length <= 220));
  const shuffled = [...frames].reverse();
  const parsedFrames = shuffled.map(parseQrFrame);
  assert.ok(parsedFrames.every(Boolean));
  const reassembled = reassembleQrFrames(parsedFrames);
  assert.equal(reassembled, envelope);
  const decoded = decodeEncryptedQrPayload(shuffled.join('\n'), password);
  assert.equal(decoded, payload);
  assert.ok(COMPRESSED_PREFIX === 'z:');
  assert.throws(() => decodeEncryptedQrPayload(envelope, 'wrongpass'));
});

test('Parser & builders support AnyTLS padding, ShadowTLS, Hysteria v1, and blockQuic anti-DPI rule', () => {
  const anyTls = parseShareLink('anytls://secret123@edge.example.com:443?sni=cdn.example.com&fp=chrome&padding_scheme=stop%3D8%3B0%3D30-30&min_idle_session=2#AnyEdge');
  assert.equal(anyTls.protocol, 'anytls');
  assert.deepEqual(anyTls.outbound.padding_scheme, ['stop=8', '0=30-30']);
  assert.equal(anyTls.outbound.min_idle_session, 2);
  assert.equal(validateOutboundForSingBox(anyTls).ok, true);
  assert.equal(validateOutboundForSingBox({ protocol: 'anytls', outbound: { type: 'anytls', server: 'a.com', server_port: 443 } }).ok, false);

  const mihomoAny = convertNodeToMihomoProxy({ id: 'n1', ...anyTls }, 'any-test');
  assert.equal(mihomoAny.type, 'anytls');
  assert.equal(mihomoAny.password, 'secret123');
  assert.equal(mihomoAny.sni, 'cdn.example.com');

  const stls = parseShareLink('shadowtls://stpass@st.example.com:443?version=3&sni=www.microsoft.com#ST3');
  assert.equal(stls.protocol, 'shadowtls');
  assert.equal(stls.outbound.version, 3);
  assert.equal(validateOutboundForSingBox(stls).ok, true);

  const hy1 = parseShareLink('hysteria://hy.example.com:443?auth=tok&upmbps=20&downmbps=100&sni=hy.example.com#HY1');
  assert.equal(hy1.protocol, 'hysteria');
  assert.equal(hy1.outbound.auth_str, 'tok');
  assert.equal(validateOutboundForSingBox(hy1).ok, true);

  const dir = makeTempDir();
  try {
    const cfg = buildConfig({
      routingMode: 'smart',
      nodes: [{ id: 'a1', ...anyTls }],
      settings: { mode: 'system', blockQuic: true, fragmentEnabled: true },
      rules: { iranDirect: true, adBlock: false, directDomains: [], proxyDomains: [], blockDomains: [], appRules: [] },
    }, {
      runtimeDir: dir,
      resourcesDir: path.join(__dirname, '..'),
      mixedPort: 2080,
      apiPort: 9090,
      apiSecret: 'test',
      nodeTags: ['node-a1'],
      selectedTag: 'node-a1',
      skipRemoteRuleSets: true,
    });
    assert.ok(cfg.route.rules.some((r) => r.network === 'udp' && r.port === 443 && r.action === 'reject'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('computeStabilityScore favors consistent low-jitter nodes over spiky/lossy nodes', () => {
  const stable = computeStabilityScore({
    tcp: 110,
    history: [
      { ok: true, tcp: 108 },
      { ok: true, tcp: 112 },
      { ok: true, tcp: 110 },
      { ok: true, tcp: 109 },
    ],
  });
  const spiky = computeStabilityScore({
    tcp: 90,
    history: [
      { ok: true, tcp: 90 },
      { ok: false, tcp: null },
      { ok: true, tcp: 480 },
      { ok: true, tcp: 95 },
    ],
  });
  assert.ok(stable < spiky, `Expected stable (${stable}) < spiky (${spiky})`);
  assert.equal(computeStabilityScore({ history: [] }), Number.POSITIVE_INFINITY);
});
