'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  AMNEZIA_PRESETS,
  parseWireGuardConf,
  exportNodeToWireGuardConf,
  buildAmneziaWgConf,
  buildWireProxyConf,
  buildNaiveProxyConfigJson,
  buildJuicityConfigJson,
  buildMobileWireGuardPreset,
  resolveExtendedCoreRelease,
  runExtendedCoresStatus,
  createSayebanPack,
  inspectSayebanPack,
  openSayebanPack,
} = require('../src/v33-suite');
const { parseAnyContent } = require('../src/importer');
const { createApp } = require('../src/server');

const SAMPLE_AWG_CONF = `
[Interface]
PrivateKey = cHJpdmF0ZS1rZXktMzItYnl0ZXMtdGVzdC0wMDAwMDE=
Address = 10.66.66.2/32, fd42:42:42::2/128
DNS = 1.1.1.1, 8.8.8.8
MTU = 1320
Jc = 5
Jmin = 40
Jmax = 80
S1 = 32
S2 = 64
H1 = 12345678
H2 = 23456789
H3 = 34567890
H4 = 45678901

[Peer]
PublicKey = cHVibGljLWtleS0zMi1ieXRlcy10ZXN0LTAwMDAwMDAy=
PresharedKey = cHNrLWtleS0zMi1ieXRlcy10ZXN0LTAwMDAwMDAwMDM=
Endpoint = 162.159.192.1:2408
AllowedIPs = 0.0.0.0/0, ::/0
PersistentKeepalive = 25
`;

test('WireGuard & AmneziaWG .conf round-trip and parseAnyContent auto-detection', () => {
  const parsed = parseWireGuardConf(SAMPLE_AWG_CONF, 'DE-AWG');
  assert.equal(parsed.nodes.length, 1);
  const n = parsed.nodes[0];
  assert.equal(n.protocol, 'wireguard');
  assert.equal(n.host, '162.159.192.1');
  assert.equal(n.port, 2408);
  assert.equal(n.outbound.mtu, 1320);
  assert.equal(n.amnezia.Jc, 5);
  assert.equal(n.amnezia.H4, 45678901);
  assert.ok(n.raw.startsWith('awg://'));

  const exported = exportNodeToWireGuardConf(n);
  assert.match(exported, /\[Interface\]/);
  assert.match(exported, /\[Peer\]/);
  assert.match(exported, /Jc = 5/);
  assert.match(exported, /Endpoint = 162\.159\.192\.1:2408/);

  // Auto-detect via parseAnyContent (Ctrl+V flow)
  const auto = parseAnyContent(SAMPLE_AWG_CONF);
  assert.equal(auto.kind, 'wireguard-conf');
  assert.equal(auto.nodes.length, 1);
});

test('Extended 4 anti-censorship cores build valid configs and report readiness', () => {
  const wgNode = parseWireGuardConf(SAMPLE_AWG_CONF, 'AWG-Test').nodes[0];
  const awgConf = buildAmneziaWgConf(wgNode, { amnezia: AMNEZIA_PRESETS[1] });
  assert.match(awgConf, /Jc = 6/);

  const wpConf = buildWireProxyConf(wgNode, { socksPort: 10808, httpPort: 10809 });
  assert.match(wpConf, /\[Socks5\]/);
  assert.match(wpConf, /127\.0\.0\.1:10808/);

  const naive = buildNaiveProxyConfigJson({ host: 'edge.example.com', port: 443, outbound: { username: 'u', password: 'p' } });
  assert.match(naive.proxy, /^https:\/\/u:p@edge\.example\.com:443$/);

  const juicity = buildJuicityConfigJson({ host: 'j.example.com', port: 8443, outbound: { uuid: '11111111-1111-1111-1111-111111111111', password: 'pw' } });
  assert.equal(juicity.server, 'j.example.com:8443');

  const status = runExtendedCoresStatus({ resourcesDirPath: '' });
  assert.equal(status.length, 4);
  assert.ok(status.every((c) => c.configBuildOk === true));
});

test('Exclusive Sayeban .syb / sayeban:// pack encrypts, inspects, checks expiry & rejects wrong pass', () => {
  const sampleNodes = [
    { name: 'NL-VIP', protocol: 'vless', host: 'nl.example.com', port: 443, raw: 'vless://11111111-1111-1111-1111-111111111111@nl.example.com:443#NL-VIP' },
  ];
  const pack = createSayebanPack({
    nodes: sampleNodes,
    settings: { fragmentEnabled: true, fragmentLength: '10-20', bootstrapDns: '1.1.1.1' },
    rules: { iranDirect: true },
    packName: 'Sayeban VIP',
    author: 'Sayeban Team',
    passphrase: 'strong-pack-password',
    expiresAt: Date.now() + 3600 * 1000,
    locked: true,
    includeProfile: true,
  });

  assert.equal(pack.format, 'sayeban-pack');
  assert.ok(pack.fileName.endsWith('.syb'));
  assert.ok(pack.uri.startsWith('sayeban://pack?d='));

  // Metadata inspection works without passphrase
  const info = inspectSayebanPack(pack.uri);
  assert.equal(info.meta.packName, 'Sayeban VIP');
  assert.equal(info.meta.author, 'Sayeban Team');
  assert.equal(info.meta.locked, true);
  assert.equal(info.expired, false);

  // Wrong passphrase fails
  assert.throws(() => openSayebanPack(pack.uri, 'wrong-password'));

  // Correct passphrase decrypts & flags nodes locked
  const opened = openSayebanPack(pack.content, 'strong-pack-password');
  assert.equal(opened.nodes.length, 1);
  assert.equal(opened.nodes[0].sybLocked, true);
  assert.equal(opened.profile.fragmentEnabled, true);

  // Expired pack is rejected
  const expiredPack = createSayebanPack({
    nodes: sampleNodes,
    packName: 'Expired',
    passphrase: 'valid-password',
    expiresAt: Date.now() - 5000,
  });
  assert.equal(inspectSayebanPack(expiredPack.uri).expired, true);
  assert.throws(() => openSayebanPack(expiredPack.uri, 'valid-password'));
});

test('HTTP v3.3 endpoints: wireguard parse/export, extended-cores, and sayeban-pack round-trip', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-v33-'));
  const resourcesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-v33-res-'));
  const app = createApp({
    dataDir: tmpDir,
    resourcesDir,
    publicDir: path.resolve(__dirname, '..', 'public'),
    port: 0,
    host: '127.0.0.1',
  });
  const { port } = await app.listen();
  const base = `http://127.0.0.1:${port}`;
  const reqJson = async (method, urlPath, body) => {
    const res = await fetch(`${base}${urlPath}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, json: await res.json() };
  };

  try {
    const wgImp = await reqJson('POST', '/api/v3/wireguard/parse', { content: SAMPLE_AWG_CONF, name: 'API-AWG', save: true });
    assert.equal(wgImp.status, 200);
    assert.equal(wgImp.json.added, 1);
    const nodeId = wgImp.json.nodes[0].id;

    const wgExp = await reqJson('POST', '/api/v3/wireguard/export', { nodeId });
    assert.equal(wgExp.status, 200);
    assert.match(wgExp.json.content, /\[Interface\]/);

    const ec = await reqJson('GET', '/api/v3/extended-cores');
    assert.equal(ec.status, 200);
    assert.equal(ec.json.items.length, 4);
    assert.equal(ec.json.totalCores, 9);

    const created = await reqJson('POST', '/api/v3/sayeban-pack/create', {
      nodeIds: [nodeId],
      packName: 'API Pack',
      author: 'Tester',
      passphrase: 'pass1234',
      locked: true,
      includeProfile: true,
    });
    assert.equal(created.status, 200);
    assert.ok(created.json.uri.startsWith('sayeban://pack?d='));

    const imported = await reqJson('POST', '/api/v3/sayeban-pack/import', {
      uri: created.json.uri,
      passphrase: 'pass1234',
      applyProfile: true,
    });
    assert.equal(imported.status, 200);
    assert.equal(imported.json.meta.packName, 'API Pack');
  } finally {
    await app.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.rmSync(resourcesDir, { recursive: true, force: true });
  }
});

test('Device-bound .syb pack enforces matching Device ID & mobile WireGuard presets build valid .conf', () => {
  const sampleNodes = [
    { name: 'DE-Bound', protocol: 'vless', host: 'de.example.com', port: 443, raw: 'vless://11111111-1111-1111-1111-111111111111@de.example.com:443#DE-Bound' },
  ];
  const boundPack = createSayebanPack({
    nodes: sampleNodes,
    packName: 'Device Locked',
    passphrase: 'secret-password',
    deviceId: 'SYB-AAAA-BBBB-CCCC',
  });
  assert.equal(boundPack.meta.deviceBound, true);
  assert.equal(inspectSayebanPack(boundPack.uri).meta.deviceBound, true);
  assert.throws(() => openSayebanPack(boundPack.uri, 'secret-password', { deviceId: '' }));
  assert.throws(() => openSayebanPack(boundPack.uri, 'secret-password', { deviceId: 'SYB-XXXX-YYYY-ZZZZ' }));
  const opened = openSayebanPack(boundPack.uri, 'secret-password', { deviceId: 'syb-aaaa-bbbb-cccc' });
  assert.equal(opened.nodes.length, 1);

  const awgPreset = buildMobileWireGuardPreset('amnezia-dpi');
  assert.match(awgPreset.content, /\[Interface\]/);
  assert.match(awgPreset.content, /Jc = 6/);

  assert.throws(() => buildMobileWireGuardPreset('warp-mobile', {}));
  const warpPreset = buildMobileWireGuardPreset('warp-mobile', {
    privateKey: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
    addressV4: '172.16.0.2/32',
    addressV6: '2606:4700:110::2/128',
    endpoint: 'engage.cloudflareclient.com',
    port: 2408,
    mtu: 1280,
  });
  assert.match(warpPreset.content, /engage\.cloudflareclient\.com:2408/);
  assert.match(warpPreset.content, /PrivateKey = AAAA/);
});

test('WARP chain toggle OFF clears detourNodeId and extended-cores/install resolves releases cleanly', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-warp-'));
  const resourcesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-warp-res-'));
  const app = createApp({
    dataDir: tmpDir,
    resourcesDir,
    publicDir: path.resolve(__dirname, '..', 'public'),
    port: 0,
    host: '127.0.0.1',
  });
  const { port } = await app.listen();
  const base = `http://127.0.0.1:${port}`;
  const reqJson = async (method, urlPath, body) => {
    const res = await fetch(`${base}${urlPath}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, json: await res.json() };
  };

  try {
    const wgImp = await reqJson('POST', '/api/v3/wireguard/parse', { content: SAMPLE_AWG_CONF, name: 'HostNode', save: true });
    const nodeId = wgImp.json.nodes[0].id;

    // Enable chain
    const onRes = await reqJson('POST', '/api/warp/chain', { nodeId, enabled: true, selectWarp: true });
    assert.equal(onRes.status, 200);
    assert.equal(onRes.json.warp.detourNodeId, nodeId);
    assert.equal(onRes.json.warp.enabled, true);

    // Disable chain even if client passes nodeId
    const offRes = await reqJson('POST', '/api/warp/chain', { nodeId, enabled: false, selectWarp: false });
    assert.equal(offRes.status, 200);
    assert.equal(offRes.json.warp.detourNodeId, '');
    assert.equal(offRes.json.warp.enabled, false);

    // Invalid extended core rejected
    const badCore = await reqJson('POST', '/api/v3/extended-cores/install', { coreId: 'unknown-core' });
    assert.equal(badCore.status, 400);

    // Resolver picks matching asset when mocked
    const resolved = await resolveExtendedCoreRelease('wireproxy', {
      platform: 'linux',
      arch: 'x64',
      fetchImpl: async () => ({
        ok: true,
        json: async () => ({
          tag_name: 'v1.0.9',
          html_url: 'https://github.com/windtf/wireproxy/releases/tag/v1.0.9',
          assets: [
            { name: 'wireproxy_linux_amd64.tar.gz', browser_download_url: 'https://github.com/windtf/wireproxy/releases/download/v1.0.9/wireproxy_linux_amd64.tar.gz', size: 4200000 },
            { name: 'wireproxy_windows_amd64.zip', browser_download_url: 'https://github.com/windtf/wireproxy/releases/download/v1.0.9/wireproxy_windows_amd64.zip', size: 4300000 },
          ],
        }),
      }),
    });
    assert.equal(resolved.resolved, true);
    assert.equal(resolved.latestTag, 'v1.0.9');
    assert.equal(resolved.assetName, 'wireproxy_linux_amd64.tar.gz');
  } finally {
    await app.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.rmSync(resourcesDir, { recursive: true, force: true });
  }
});
