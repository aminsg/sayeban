'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { Store } = require('../src/store');
const {
  PUBLIC_FREE_FEEDS,
  PSIPHON_COUNTRIES,
  sanitizeOvpnConfig,
  fetchVpnGateRelays,
  harvestFreeConfigs,
  recommendPsiphonCountries,
} = require('../src/free-access');
const { createApp } = require('../src/server');

test('sanitizeOvpnConfig strips dangerous script/plugin directives cleanly', () => {
  const dirty = [
    'client',
    'dev tun',
    'proto tcp',
    'remote 198.51.100.10 443',
    'script-security 2',
    'up /tmp/evil.sh',
    'down /tmp/evil2.sh',
    'plugin /tmp/bad.so',
    'route-up /bin/sh',
    'setenv FOO BAR',
    'nobind',
  ].join('\n');
  const clean = sanitizeOvpnConfig(dirty);
  assert.ok(clean.includes('remote 198.51.100.10 443'));
  assert.ok(!/script-security|evil\.sh|bad\.so|route-up|setenv/i.test(clean));
});

test('fetchVpnGateRelays falls back to disk cache when live VPNGate returns HTTP 502', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-vgcache-'));
  try {
    const sampleOvpn = Buffer.from('client\nproto tcp\nremote 203.0.113.5 443\n').toString('base64');
    const csv = `*vpn_servers\n#HostName,IP,Score,Ping,Speed,CountryLong,CountryShort,NumVpnSessions,Uptime,TotalUsers,TotalTraffic,LogType,Operator,Message,OpenVPN_ConfigData_Base64\nvpn1,203.0.113.5,500000,18,50000000,Japan,JP,12,1000,50,1000,2weeks,op,msg,${sampleOvpn}`;

    const live = await fetchVpnGateRelays({
      dataDir: dir,
      probeTcp: false,
      fetchFn: async () => csv,
    });
    assert.equal(live.cached, false);
    assert.equal(live.relays.length, 1);

    // Simulate HTTP 502 from VPNGate
    const fallback = await fetchVpnGateRelays({
      dataDir: dir,
      probeTcp: false,
      fetchFn: async () => { throw new Error('HTTP 502'); },
    });
    assert.equal(fallback.cached, true);
    assert.equal(fallback.relays.length, 1);
    assert.ok(fallback.warning.includes('502'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('harvestFreeConfigs uses mirror fallback, returns diagnostics, and supports unprobed fallback', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-harvest-'));
  try {
    const store = new Store(dir);
    assert.ok(PUBLIC_FREE_FEEDS.length >= 5);
    assert.ok(PUBLIC_FREE_FEEDS.every((f) => Array.isArray(f.mirrors) && f.mirrors.length >= 1));

    const feeds = [{
      id: 'test-mirror',
      nameFa: 'تست آینه',
      nameEn: 'Test Mirror',
      url: 'https://primary.invalid/list.txt',
      mirrors: ['https://mirror.invalid/list.txt'],
    }];
    const sampleLink = 'vless://11111111-1111-1111-1111-111111111111@198.51.100.42:443?security=tls&type=ws#MirrorNode';

    // When TCP probe fails and fallback is off -> 0 added with clear hint & diagnostics
    const r0 = await harvestFreeConfigs(store, {
      feeds,
      limit: 5,
      allowUnprobedFallback: false,
      fetchFn: async (u) => {
        if (u.includes('primary')) throw new Error('blocked');
        return sampleLink;
      },
      probeFn: async () => ({ ok: false, ms: null }),
    });
    assert.equal(r0.added, 0);
    assert.equal(r0.parsedTotal, 1);
    assert.equal(r0.okFeeds, 1);
    assert.ok(r0.hint.length > 10);

    // When unprobed fallback is enabled -> imports cleanly tagged [Untested]
    const r1 = await harvestFreeConfigs(store, {
      feeds,
      limit: 5,
      allowUnprobedFallback: true,
      fetchFn: async (u) => {
        if (u.includes('primary')) throw new Error('blocked');
        return sampleLink;
      },
      probeFn: async () => ({ ok: false, ms: null }),
    });
    assert.equal(r1.added, 1);
    assert.equal(r1.usedUnprobedFallback, true);
    assert.ok(r1.nodes[0].name.includes('[Untested]'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('recommendPsiphonCountries ranks reachable countries by latency', async () => {
  assert.ok(PSIPHON_COUNTRIES.length >= 20);
  const rec = await recommendPsiphonCountries({
    probeFn: async (host) => {
      if (host === 'ams-ix.net') return { ok: true, ms: 42 };
      if (host === 'dns.quad9.net') return { ok: true, ms: 85 };
      return { ok: false, ms: null };
    },
  });
  assert.equal(rec.ok, true);
  assert.equal(rec.recommended.code, 'NL');
  assert.equal(rec.recommended.ms, 42);
});

test('server API integrates VPNGate import into node list and Psiphon country picker endpoints', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-ufix-'));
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
    // Import VPNGate relay directly into server list
    let r = await call('POST', '/api/free/vpngate/import', {
      ip: '203.0.113.20',
      port: 443,
      countryShort: 'JP',
      countryLong: 'Japan',
      tcpMs: 77,
      ovpnConfig: 'client\ndev tun\nproto tcp\nremote 203.0.113.20 443\nup /tmp/evil.sh\n',
    });
    assert.equal(r.status, 200);
    assert.equal(r.json.node.protocol, 'openvpn');
    assert.ok(!r.json.node.ovpnConfig.includes('evil.sh'));
    assert.ok(r.json.state.nodes.some((n) => n.id === r.json.node.id));

    // Selecting OpenVPN node works cleanly without crashing sing-box selector
    r = await call('POST', '/api/select', { id: r.json.node.id });
    assert.equal(r.status, 200);
    assert.equal(r.json.openvpnNode, true);

    // Psiphon countries & region save
    r = await call('GET', '/api/sidecars/psiphon/countries');
    assert.equal(r.status, 200);
    assert.ok(r.json.countries.some((c) => c.code === 'DE'));

    r = await call('POST', '/api/sidecars/psiphon/region', { region: 'nl' });
    assert.equal(r.status, 200);
    assert.equal(r.json.region, 'NL');
    assert.equal(r.json.state.settings.psiphon.region, 'NL');

    r = await call('POST', '/api/sidecars/psiphon/region', { region: 'ZZ' });
    assert.equal(r.status, 400);
  } finally {
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
