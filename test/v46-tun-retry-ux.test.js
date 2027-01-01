'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');

const { EngineManager } = require('../src/engine');
const { createV3Router } = require('../src/server/routes-v3');
const { NetworkBlackBox } = require('../src/intelligence/network-history');

const ROOT = path.resolve(__dirname, '..');

function read(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function makeRouter(initialState = {}) {
  const state = {
    selected: 'n1',
    nodes: [{ id: 'n1', name: 'TestNode', host: '127.0.0.1', port: 443, outbound: { tls: { server_name: 'example.com' } } }],
    settings: { usageProfile: 'balanced', blockQuic: false, fragmentEnabled: false, recordFragment: false },
    ...initialState,
  };
  let saved = 0;
  let restarted = 0;
  let broadcasted = 0;
  const store = {
    get: () => state,
    save: () => { saved += 1; },
  };
  const router = createV3Router({
    store,
    engine: {},
    tor: {},
    sidecars: {},
    unblocker: {},
    ace: {},
    registry: {},
    capabilities: {},
    blackBox: new NetworkBlackBox(path.join(require('node:os').tmpdir(), `syb-v46-bb-${Date.now()}-${Math.random()}`)),
    vault: {},
    tester: {},
    resourcesDir: '',
    dataDir: '',
    host: '127.0.0.1',
    sendJson: (res, status, payload) => { res.status = status; res.body = payload; return payload; },
    httpError: (res, status, message) => { res.status = status; res.body = { ok: false, error: message }; return res.body; },
    readBody: async (req) => req.body || {},
    broadcastState: () => { broadcasted += 1; },
    restartIfRunning: async () => { restarted += 1; return null; },
    publicState: () => ({ ...state }),
    pushNotification: () => {},
  });
  return { router, state, counters: () => ({ saved, restarted, broadcasted }) };
}

test('Desktop TUN _isTransientTunError detects recoverable interface/timing failures only', () => {
  const fn = EngineManager.prototype._isTransientTunError;
  assert.equal(typeof fn, 'function');
  assert.equal(fn('device or resource busy', true), true);
  assert.equal(fn('wintun adapter init timeout', true), true);
  assert.equal(fn('Cannot create a file when that file already exists', true), true);
  assert.equal(fn('موتور در زمان مقرر آماده نشد (timeout)', true), true);
  assert.equal(fn('device or resource busy', false), false);
  assert.equal(fn('access is denied', true), false);
  assert.equal(fn('permission denied', true), false);
  assert.equal(fn('decode config: unknown field foo', true), false);
  assert.equal(fn('enoent: binary not found', true), false);
});

test('Desktop Engine TUN mode waits longer per API probe and retries once', () => {
  const src = read('src/engine.js');
  assert.match(src, /tunRetryAttempted/);
  assert.match(src, /await sleep\(850\)/);
  assert.match(src, /const probeTimeoutMs = this\.mode === 'tun' \? 1200 : 600/);
});

test('Android SayebanVpnService has cold-start settle, single retry, and top-3 stability switcher', () => {
  const kt = read('android/app/src/main/java/ir/sayeban/vpn/vpn/SayebanVpnService.kt');
  assert.match(kt, /delay\(300L\)/);
  assert.match(kt, /delay\(550L\)/);
  assert.match(kt, /isTransientTunStartError/);
  assert.match(kt, /computeStabilityScore/);
  assert.match(kt, /\.take\(3\)/);
});

test('Android HomeScreen exposes interactive smart status chips wired in MainActivity', () => {
  const screens = read('android/app/src/main/java/ir/sayeban/vpn/ui/SayebanScreens.kt');
  const main = read('android/app/src/main/java/ir/sayeban/vpn/MainActivity.kt');
  for (const prop of ['fakeIpEnabled', 'fragmentEnabled', 'blockQuic', 'geoRulesEnabled', 'onToggleFakeIp', 'onToggleFragment', 'onToggleBlockQuic', 'onRefreshSrs']) {
    assert.ok(screens.includes(prop), `SayebanScreens.kt missing ${prop}`);
    assert.ok(main.includes(prop), `MainActivity.kt missing ${prop}`);
  }
});

test('SingBoxConfigBuilder remains JVM-isolated with zero GitHub raw rule-set URLs', () => {
  const builder = read('android/app/src/main/java/ir/sayeban/vpn/config/SingBoxConfigBuilder.kt');
  assert.equal(/^\s*import\s+android\./m.test(builder), false);
  assert.equal(builder.includes('raw.githubusercontent.com'), false);
});

test('POST /api/v3/scenario-preset updates settings cleanly and validates preset id', async () => {
  const { router, state, counters } = makeRouter();
  const resBad = {};
  await router({ method: 'POST', body: { preset: 'unknown' } }, resBad, new URL('http://localhost/api/v3/scenario-preset'), ['api', 'v3', 'scenario-preset']);
  assert.equal(resBad.status, 400);

  const resOk = {};
  await router({ method: 'POST', body: { preset: 'antidpi' } }, resOk, new URL('http://localhost/api/v3/scenario-preset'), ['api', 'v3', 'scenario-preset']);
  assert.equal(resOk.status, 200);
  assert.equal(resOk.body.ok, true);
  assert.equal(state.settings.usageProfile, 'antidpi');
  assert.equal(state.settings.blockQuic, true);
  assert.equal(state.settings.fragmentEnabled, true);
  assert.equal(state.settings.recordFragment, true);
  const c = counters();
  assert.equal(c.saved, 1);
  assert.equal(c.restarted, 1);
  assert.equal(c.broadcasted, 1);
});

test('POST /api/v3/ab-test measures live TCP probes honestly against a local listener', async () => {
  const server = net.createServer((socket) => {
    socket.destroy();
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    const { router } = makeRouter({
      nodes: [{ id: 'n1', name: 'LocalTest', host: '127.0.0.1', port, outbound: { tls: { server_name: '127.0.0.1' } } }],
      settings: { usageProfile: 'antidpi', blockQuic: true, fragmentEnabled: true, recordFragment: false },
    });
    const res = {};
    await router({ method: 'POST', body: { host: '127.0.0.1', port, samples: 2 } }, res, new URL('http://localhost/api/v3/ab-test'), ['api', 'v3', 'ab-test']);
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.baseline.samples, 2);
    assert.equal(res.body.candidate.samples, 2);
    assert.equal(res.body.baseline.okCount, 2);
    assert.equal(res.body.candidate.okCount, 2);
    assert.equal(typeof res.body.baseline.avgMs, 'number');
    assert.equal(typeof res.body.candidate.avgMs, 'number');
    assert.deepEqual(res.body.activeTactics, ['Fragment', 'Block QUIC']);
    assert.equal(typeof res.body.passDelta, 'number');
  } finally {
    server.close();
  }
});

test('Web UI contains preset buttons, A/B test modal, 24h heatmap, and zero legacy branding', () => {
  const appJs = read('public/app.js');
  const css = read('public/styles.css');
  assert.ok(appJs.includes('data-scenario-preset'));
  assert.ok(appJs.includes('dash-ab-test-btn'));
  assert.ok(appJs.includes('openAntiDpiAbTestModal'));
  assert.ok(appJs.includes('stability-heatmap'));
  assert.ok(appJs.includes('/api/v3/stability/hourly'));
  assert.ok(css.includes('.stability-heatmap'));
  assert.ok(css.includes('.preset-chip-btn'));
  for (const forbidden of ['PinVpn', '@mrfarahzad']) {
    assert.equal(appJs.includes(forbidden), false);
    assert.equal(css.includes(forbidden), false);
  }
});
