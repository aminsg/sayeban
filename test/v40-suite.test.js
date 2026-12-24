'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

const {
  CLOUDFLARE_TLS_PORTS,
  generateSayebanCloudPanelBundle,
  buildMultipartWorkerBody,
  verifyCloudflareCredentials,
  deployWorkerToCloudflare,
} = require('../src/sayeban-cloud-panel');
const { buildSidecarDownloadSpec, selectReleaseAsset } = require('../src/tools');
const { createApp } = require('../src/server');

test('Sayeban Cloud Panel v4.0: generates full branded multi-protocol bundle without Zeus references', () => {
  const b = generateSayebanCloudPanelBundle({
    workerName: 'my-sayeban-edge',
    workerHost: 'edge.example.com',
    cleanIps: ['104.16.132.229', '172.64.150.1'],
    proxyIp: 'proxy.example.net',
    themeId: 'crimson-ops',
    enableVless: true,
    enableTrojan: true,
    enableCoverPage: true,
    ports: [443, 2053, 8443, 99999],
  });
  assert.equal(b.brand, 'Sayeban Cloud Panel');
  assert.deepEqual(b.ports, [443, 2053, 8443]);
  assert.ok(b.workerScript.includes('Sayeban Cloud Panel v4.0'));
  assert.ok(b.workerScript.includes('parseVlessHeader'));
  assert.ok(b.workerScript.includes('parseTrojanHeader'));
  assert.ok(b.workerScript.includes('SAYEBAN_KV'));
  assert.ok(b.workerScript.includes('/health'));
  assert.ok(!b.workerScript.toLowerCase().includes('zeus'));
  assert.ok(!b.guideFa.toLowerCase().includes('zeus'));
  assert.ok(!b.guideEn.toLowerCase().includes('zeus'));
  assert.ok(b.shareLink.startsWith('vless://'));
  assert.ok(b.trojanShareLink.startsWith('trojan://'));
  assert.equal(b.allLinks.length, 2 * 3 * 2);
  assert.ok(b.panelUrl.startsWith('https://edge.example.com/'));
  assert.ok(b.subscriptionUrl.startsWith('https://edge.example.com/'));
  assert.ok(b.subSingboxUrl.endsWith('?format=singbox'));
  assert.ok(b.subClashUrl.endsWith('?format=clash'));
  assert.equal(CLOUDFLARE_TLS_PORTS.includes(8443), true);
});

test('Sayeban Cloud Panel v4.0: multipart builder, verify, and 1-click deploy work cleanly with mocked API', async () => {
  const mp = buildMultipartWorkerBody({
    script: 'export default {}',
    bindings: [{ type: 'kv_namespace', name: 'SAYEBAN_KV', namespace_id: 'kv123' }],
  });
  assert.ok(mp.contentType.startsWith('multipart/form-data; boundary='));
  const text = mp.body.toString('utf8');
  assert.ok(text.includes('application/javascript+module'));
  assert.ok(text.includes('SAYEBAN_KV'));

  const fakeAcc = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
  const fakeTok = 'cf_token_placeholder_for_unit_test_123456';
  const calls = [];
  const mockReq = async ({ method, apiPath }) => {
    calls.push(`${method} ${apiPath}`);
    if (method === 'GET' && apiPath.endsWith('/workers/subdomain')) {
      return { status: 200, ok: true, json: { success: true, result: { subdomain: 'mysub' } } };
    }
    if (method === 'GET' && apiPath.includes('/storage/kv/namespaces')) {
      return { status: 200, ok: true, json: { success: true, result: [] } };
    }
    if (method === 'POST' && apiPath.endsWith('/storage/kv/namespaces')) {
      return { status: 200, ok: true, json: { success: true, result: { id: 'kv-created-1' } } };
    }
    if (method === 'PUT' && apiPath.includes('/workers/scripts/')) {
      return { status: 200, ok: true, json: { success: true, result: {} } };
    }
    if (method === 'POST' && apiPath.endsWith('/subdomain')) {
      return { status: 200, ok: true, json: { success: true, result: { enabled: true } } };
    }
    return { status: 404, ok: false, json: { success: false, errors: [{ message: 'unexpected' }] } };
  };

  const vr = await verifyCloudflareCredentials({ accountId: fakeAcc, apiToken: fakeTok, requestFn: mockReq });
  assert.equal(vr.ok, true);
  assert.equal(vr.subdomain, 'mysub');

  const dep = await deployWorkerToCloudflare({
    accountId: fakeAcc,
    apiToken: fakeTok,
    workerName: 'sayeban-edge-test',
    bundleOpts: { cleanIps: ['104.16.132.229'] },
    enableKv: true,
    enableWorkersDev: true,
    requestFn: mockReq,
  });
  assert.equal(dep.ok, true);
  assert.equal(dep.deployed, true);
  assert.equal(dep.kvBound, true);
  assert.equal(dep.workersDevEnabled, true);
  assert.equal(dep.workerHost, 'sayeban-edge-test.mysub.workers.dev');
  assert.ok(!JSON.stringify(dep).includes(fakeTok));
  assert.ok(calls.some((c) => c.startsWith('PUT /client/v4/accounts/')));
});

test('Firefox VPN Windows installer spec excludes Setup installers and prefers portable zip', () => {
  const spec = buildSidecarDownloadSpec('arman-vpn', 'win32', 'x64');
  assert.equal(spec.binName, 'arman-vpn-core.exe');
  assert.equal(spec.isArchive, false);
  const assets = [
    { name: 'Arman-VPN-Setup-1.2.0-x64.exe', browser_download_url: 'https://example.com/setup.exe' },
    { name: 'Arman-VPN-Portable-1.2.0-win-x64.zip', browser_download_url: 'https://example.com/portable.zip' },
  ];
  const chosen = selectReleaseAsset(assets, spec.assetPatterns, spec.excludePattern);
  assert.ok(chosen);
  assert.equal(chosen.name, 'Arman-VPN-Portable-1.2.0-win-x64.zip');
  const onlySetup = [{ name: 'Arman-VPN-Setup-1.2.0-x64.exe', browser_download_url: 'https://example.com/setup.exe' }];
  assert.equal(selectReleaseAsset(onlySetup, spec.assetPatterns, spec.excludePattern), null);
});

test('Themes v4.0: 28 presets on Web & Android and layout skin preserved on every theme switch', () => {
  const appJs = fs.readFileSync(path.resolve(__dirname, '..', 'public', 'app.js'), 'utf8');
  const css = fs.readFileSync(path.resolve(__dirname, '..', 'public', 'styles.css'), 'utf8');
  const androidTheme = fs.readFileSync(path.resolve(__dirname, '..', 'android', 'app', 'src', 'main', 'java', 'ir', 'sayeban', 'vpn', 'ui', 'theme', 'SayebanTheme.kt'), 'utf8');

  const newThemes = ['crimson-ops', 'aurora-jade', 'desert-mirage', 'arctic-frost', 'vapor-sunset', 'graphite-pro', 'forest-sage', 'cobalt-neon'];
  for (const id of newThemes) {
    assert.ok(appJs.includes(`id: '${id}'`), `Missing ${id} in public/app.js`);
    assert.ok(css.includes(`html[data-theme="${id}"]`), `Missing ${id} in public/styles.css`);
    assert.ok(androidTheme.includes(`"${id}"`), `Missing ${id} in SayebanTheme.kt`);
  }

  // Preset click handler must preserve skin
  const presetIdx = appJs.lastIndexOf("$$('[data-theme-preset]', root)");
  assert.ok(presetIdx > 0);
  const presetSlice = appJs.slice(presetIdx, presetIdx + 700);
  assert.ok(presetSlice.includes('skin: keptSkin'));

  // Random theme generator must preserve skin
  const randIdx = appJs.indexOf('function generateRandomTheme(');
  const randSlice = appJs.slice(randIdx, randIdx + 1400);
  assert.ok(randSlice.includes('skin:'));

  // Zero Zeus mentions in Sayeban Cloud UI & Android generator
  const uiJs = fs.readFileSync(path.resolve(__dirname, '..', 'public', 'sayeban-cloud-ui.js'), 'utf8');
  const kt = fs.readFileSync(path.resolve(__dirname, '..', 'android', 'app', 'src', 'main', 'java', 'ir', 'sayeban', 'vpn', 'tools', 'SayebanCloudPanel.kt'), 'utf8');
  assert.ok(!uiJs.toLowerCase().includes('zeus'));
  assert.ok(!kt.toLowerCase().includes('zeus'));
});

test('i18n & tooltips v4.0: complete bilingual coverage for Cloud Panel and isolated Firefox VPN', () => {
  const i18n = fs.readFileSync(path.resolve(__dirname, '..', 'public', 'i18n.js'), 'utf8');
  const tips = fs.readFileSync(path.resolve(__dirname, '..', 'public', 'tooltips.js'), 'utf8');
  assert.ok(i18n.includes('v4.0.0 Pro'));
  assert.ok(i18n.includes('۴.۰.۰'));
  assert.equal((i18n.match(/cloudPanel:/g) || []).length, 2);
  for (const sel of ['#scp-deploy-btn', '#scp-verify-btn', '#scp-gen-btn', '#scp-proxy-ip', '#scp-clean-ips', '#ffm-isolated-url', '#ffm-test-isolated']) {
    assert.equal((tips.match(new RegExp(`'${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}':`, 'g')) || []).length, 2, `Expected FA+EN tooltip for ${sel}`);
  }
});

test('HTTP v4.0 endpoints: cloud-panel meta/generate and firefox isolated-port status/connect/test', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-v40-'));
  const app = createApp({
    dataDir: tmpDir,
    resourcesDir: tmpDir,
    publicDir: path.resolve(__dirname, '..', 'public'),
    host: '127.0.0.1',
    port: 0,
  });
  const info = await app.listen();
  const { port } = info;

  const reqJson = (method, p, body = null) => new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request({
      host: '127.0.0.1',
      port,
      path: p,
      method,
      headers: data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {},
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve({ status: res.statusCode, json: JSON.parse(text) });
      });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });

  try {
    const meta = await reqJson('GET', '/api/v3/cloud-panel/meta');
    assert.equal(meta.status, 200);
    assert.equal(meta.json.brand, 'Sayeban Cloud Panel');

    const gen = await reqJson('POST', '/api/v3/cloud-panel/generate', {
      workerName: 'http-edge-test',
      workerHost: 'http-edge.example.com',
      cleanIps: ['104.16.132.229'],
      importNode: true,
    });
    assert.equal(gen.status, 200);
    assert.equal(gen.json.importedNodes.length, 2);
    assert.ok(gen.json.workerScript.includes('Sayeban Cloud Panel v4.0'));

    const status = await reqJson('GET', '/api/v3/configless/status');
    assert.equal(status.status, 200);
    assert.ok(Number(status.json.mainMixedPort) > 0);
    assert.ok(String(status.json.isolatedProxyUrl).startsWith('socks5://127.0.0.1:'));

    const ffConnect = await reqJson('POST', '/api/v3/configless/firefox/connect', {
      location: 'de',
      isolated: true,
      proxyPort: status.json.mainMixedPort,
    });
    assert.equal(ffConnect.status, 200);
    assert.equal(ffConnect.json.isolated, true);
    assert.equal(ffConnect.json.portBumped, true);
    assert.notEqual(ffConnect.json.proxyPort, status.json.mainMixedPort);
    assert.equal(ffConnect.json.node, null);

    const ffTest = await reqJson('POST', '/api/v3/configless/firefox/test-isolated', { port: 1 });
    assert.equal(ffTest.status, 200);
    assert.equal(typeof ffTest.json.ok, 'boolean');
    assert.ok(ffTest.json.proxyUrl.endsWith(':1'));
  } finally {
    await app.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
