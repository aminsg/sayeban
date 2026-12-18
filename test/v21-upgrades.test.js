'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');

const { Store } = require('../src/store');
const { createApp } = require('../src/server');
const { SIDECAR_INSTALLERS, buildSidecarDownloadSpec } = require('../src/tools');
const {
  parseProxyListText,
  harvestFreeProxies,
  runFreeHealthSweep,
  recommendPsiphonCountries,
} = require('../src/free-access');

function tmpDataDir(prefix = 'sayeban-v21-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('OpenVPN sidecar installer spec is registered with actionable installHint', () => {
  assert.ok(SIDECAR_INSTALLERS.openvpn);
  assert.equal(SIDECAR_INSTALLERS.openvpn.binBase, 'openvpn');
  const winSpec = buildSidecarDownloadSpec('openvpn', 'win32', 'x64');
  assert.equal(winSpec.binName, 'openvpn.exe');
  assert.ok(winSpec.installHint && winSpec.installHint.includes('winget'));
  const linSpec = buildSidecarDownloadSpec('openvpn', 'linux', 'x64');
  assert.equal(linSpec.binName, 'openvpn');
  assert.ok(linSpec.installHint && linSpec.installHint.includes('apt'));
});

test('parseProxyListText and harvestFreeProxies parse SOCKS5/HTTP with diagnostics and unprobed fallback', async () => {
  const sample = [
    '# comment',
    '198.51.100.10:1080',
    'socks5://198.51.100.11:1081',
    'http://203.0.113.20:8080',
    'bad-line',
  ].join('\n');
  const parsed = parseProxyListText(sample, 'socks5');
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].proto, 'socks');
  assert.equal(parsed[2].proto, 'http');

  const dir = tmpDataDir();
  const store = new Store(dir);
  try {
    const res1 = await harvestFreeProxies(store, {
      type: 'socks5',
      limit: 5,
      fetchFn: async () => '198.51.100.10:1080\n198.51.100.11:1081\n198.51.100.12:1082\n',
      probeFn: async (h) => ({ ok: h === '198.51.100.11', ms: 42 }),
    });
    assert.equal(res1.ok, true);
    assert.equal(res1.added, 1);
    assert.equal(res1.reachable, 1);
    assert.equal(store.get().nodes[0].protocol, 'socks');

    const res2 = await harvestFreeProxies(store, {
      type: 'http',
      limit: 2,
      allowUnprobedFallback: true,
      fetchFn: async () => '203.0.113.30:8080\n203.0.113.31:3128\n',
      probeFn: async () => ({ ok: false, ms: null }),
    });
    assert.equal(res2.added, 2);
    assert.equal(res2.unprobed, true);
    assert.ok(store.get().nodes.some((n) => n.tags && n.tags.includes('free-untested')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('runFreeHealthSweep quarantines or deletes dead free nodes while preserving pinned and active nodes', async () => {
  const dir = tmpDataDir();
  const store = new Store(dir);
  try {
    const nDead = store.addNode({ name: 'Dead Free', protocol: 'socks', host: '198.51.100.1', port: 1080, tags: ['free-proxy'] }, { subscriptionId: 'free-proxies' });
    const nHealthy = store.addNode({ name: 'Healthy Free', protocol: 'socks', host: '198.51.100.2', port: 1080, tags: ['free-auto'] }, { subscriptionId: 'free-auto' });
    const nPinned = store.addNode({ name: 'Pinned Free', protocol: 'socks', host: '198.51.100.3', port: 1080, pinned: true, tags: ['free-auto'] }, { subscriptionId: 'free-auto' });
    const nActive = store.addNode({ name: 'Active Free', protocol: 'openvpn', host: '198.51.100.4', port: 443, tags: ['vpngate'] }, { subscriptionId: 'vpngate' });
    store.update((s) => { s.selected = nActive.id; });

    const qRes = await runFreeHealthSweep(store, {
      action: 'quarantine',
      probeFn: async (host) => ({ ok: host === '198.51.100.2', ms: 55 }),
    });
    assert.equal(qRes.checked, 2);
    assert.equal(qRes.healthy, 1);
    assert.equal(qRes.dead, 1);
    assert.equal(qRes.quarantined, 1);
    assert.ok(store.getResult(nDead.id).quarantineUntil > Date.now());
    assert.equal(store.getResult(nHealthy.id).tcp, 55);
    assert.ok(store.get().nodes.some((n) => n.id === nPinned.id));
    assert.ok(store.get().nodes.some((n) => n.id === nActive.id));

    const dRes = await runFreeHealthSweep(store, {
      action: 'delete',
      probeFn: async (host) => ({ ok: host === '198.51.100.2', ms: 50 }),
    });
    assert.equal(dRes.removed, 1);
    assert.ok(!store.get().nodes.some((n) => n.id === nDead.id));
    assert.ok(store.get().nodes.some((n) => n.id === nPinned.id));
    assert.ok(store.get().nodes.some((n) => n.id === nActive.id));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('recommendPsiphonCountries falls back honestly when realTunnel requested without binary', async () => {
  const rec = await recommendPsiphonCountries({
    realTunnel: true,
    psiphonBin: '/nonexistent/psiphon-tunnel-core',
    codes: ['DE', 'NL'],
    probeFn: async (h) => ({ ok: true, ms: h.includes('quad9') ? 35 : 60 }),
  });
  assert.equal(rec.ok, true);
  assert.equal(rec.probeType, 'regional-tcp-443');
  assert.ok(rec.fallbackNotice && rec.fallbackNotice.includes('psiphon-tunnel-core'));
  assert.equal(rec.recommended.code, 'DE');
});

test('server persists 10 full-appearance theme preferences, layout options, and freeHealthMonitor settings', async () => {
  const dir = tmpDataDir();
  const app = createApp({ dataDir: dir, host: '127.0.0.1', port: 0 });
  const info = await app.listen();
  try {
    const res = await fetch(`${info.url}/api/settings`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        settings: {
          theme: {
            preset: 'bento-brutal',
            accent: '#2563eb',
            radius: 'sharp',
            fontScale: 'compact',
            surface: 'bordered',
            density: 'compact',
            bgFx: 'grid',
            sidebar: 'floating',
          },
          freeHealthMonitor: {
            enabled: true,
            intervalMinutes: 120,
            action: 'delete',
          },
        },
      }),
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.state.settings.theme.preset, 'bento-brutal');
    assert.equal(data.state.settings.theme.surface, 'bordered');
    assert.equal(data.state.settings.theme.bgFx, 'grid');
    assert.equal(data.state.settings.theme.sidebar, 'floating');
    assert.equal(data.state.settings.freeHealthMonitor.enabled, true);
    assert.equal(data.state.settings.freeHealthMonitor.intervalMinutes, 120);
    assert.equal(data.state.settings.freeHealthMonitor.action, 'delete');

    // Invalid theme values fall back safely
    const res2 = await fetch(`${info.url}/api/settings`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        settings: {
          theme: { preset: 'not-a-theme', surface: 'alien', bgFx: 'plasma', sidebar: 'orbit' },
        },
      }),
    });
    const data2 = await res2.json();
    assert.equal(data2.state.settings.theme.preset, 'bento-brutal');
    assert.equal(data2.state.settings.theme.surface, 'bordered');
    assert.equal(data2.state.settings.theme.bgFx, 'grid');
    assert.equal(data2.state.settings.theme.sidebar, 'floating');
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
