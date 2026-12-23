'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  buildFirefoxVpnArgs,
  syncFirefoxCoreConfig,
  mapLocationToArmanCountry,
  probeFirefoxDashboard,
  fetchFirefoxLocations,
  pingFirefoxLocationsOnCore,
  selectFirefoxLocationOnCore,
  setFirefoxPowerOnCore,
  testFirefoxConnectionOnCore,
  retryFirefoxConnectionOnCore,
  startFirefoxSignIn,
  pollFirefoxSignIn,
  answerFirefoxSignIn,
  cancelFirefoxSignIn,
  activateFirefoxAccount,
  setFirefoxAccountEnabled,
  refreshFirefoxAccount,
  reorderFirefoxAccounts,
  removeFirefoxAccountOnCore,
} = require('../src/configless-vpns');

const TEST_TOKEN = 'a'.repeat(64);
const TEST_SESSION_TOKEN = '0123456789abcdef'.repeat(4);

function createTempResourcesDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-ff-test-'));
  const dataDir = path.join(dir, 'cores', 'arman-vpn', 'user-data');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'local-api.token'), TEST_TOKEN + '\n', { mode: 0o600 });
  return { dir, dataDir };
}

function startMockArmanCore() {
  const state = {
    power: false,
    location: '',
    requests: [],
    signIns: new Map(),
    accounts: [
      {
        id: 'acc-1',
        name: 'Primary Firefox',
        email: 'first@example.com',
        position: 1,
        enabled: true,
        active: true,
        status: 'ready',
        usage: { used_bytes: 2 * 1024 ** 3, total_bytes: 5 * 1024 ** 3 },
        used_percent: 40,
      },
      {
        id: 'acc-2',
        name: 'Backup Firefox',
        email: 'second@example.com',
        position: 2,
        enabled: true,
        active: false,
        status: 'ready',
        usage: { used_bytes: 0, total_bytes: 5 * 1024 ** 3 },
        used_percent: 0,
      },
    ],
    locations: [
      { code: 'DE', name: 'Germany', city: 'Frankfurt', recommended: true, ping_ms: 48 },
      { code: 'NL', name: 'Netherlands', city: 'Amsterdam', recommended: false, ping_ms: 52 },
    ],
  };

  function readJson(req) {
    return new Promise((resolve) => {
      let raw = '';
      req.on('data', (c) => { raw += c; });
      req.on('end', () => {
        if (!raw) return resolve({});
        try { resolve(JSON.parse(raw)); } catch { resolve(null); }
      });
    });
  }

  function sendJson(res, status, obj) {
    const body = JSON.stringify(obj);
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(body);
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const p = url.pathname;
    const method = req.method || 'GET';

    // Exact guard() rules from armanlife/arman-vpn-client dashboard.go
    const tok = req.headers['x-local-token'];
    if (tok !== TEST_TOKEN) {
      return sendJson(res, 401, { error: 'unauthorized' });
    }
    if (method !== 'GET' && method !== 'HEAD') {
      const ct = String(req.headers['content-type'] || '');
      if (!ct.toLowerCase().includes('application/json')) {
        return sendJson(res, 415, { error: 'Content-Type must be application/json' });
      }
    }

    const body = (method === 'GET' || method === 'HEAD') ? undefined : await readJson(req);
    if (body === null) {
      return sendJson(res, 400, { error: 'invalid JSON body' });
    }

    state.requests.push({ method, path: p, contentType: req.headers['content-type'] || '', body });

    if (method === 'GET' && p === '/api/status') {
      const activeAcc = state.accounts.find((a) => a.active) || null;
      return sendJson(res, 200, {
        state: state.power ? 'connected' : 'stopped',
        selection: state.location,
        selection_name: state.location ? state.location.toUpperCase() : 'Auto',
        active_account: activeAcc,
        exit: state.power ? { ipv4: '198.51.100.10', country_code: state.location || 'DE', latency_ms: 48 } : null,
        accounts: { total: state.accounts.length, ready: state.accounts.filter((a) => a.status === 'ready').length },
        switch_threshold_percent: 95,
        version: '0.9.9',
      });
    }

    if (method === 'GET' && p === '/api/accounts') {
      return sendJson(res, 200, { accounts: state.accounts, switch_threshold_percent: 95 });
    }

    if (method === 'POST' && p === '/api/accounts/order') {
      const ids = Array.isArray(body.ids) ? body.ids : [];
      const map = new Map(state.accounts.map((a) => [a.id, a]));
      state.accounts = ids.map((id, i) => ({ ...map.get(id), position: i + 1 })).filter(Boolean);
      return sendJson(res, 200, { ok: true });
    }

    const accMatch = p.match(/^\/api\/accounts\/([^/]+)(?:\/(activate|enabled|refresh))?$/);
    if (accMatch) {
      const id = decodeURIComponent(accMatch[1]);
      const action = accMatch[2] || '';
      const acc = state.accounts.find((a) => a.id === id);
      if (!acc) return sendJson(res, 404, { error: 'account not found' });

      if (method === 'DELETE' && !action) {
        state.accounts = state.accounts.filter((a) => a.id !== id);
        return sendJson(res, 200, { ok: true });
      }
      if (method === 'POST' && action === 'activate') {
        state.accounts.forEach((a) => { a.active = a.id === id; });
        return sendJson(res, 200, { ok: true, active: id });
      }
      if (method === 'POST' && action === 'enabled') {
        acc.enabled = Boolean(body.enabled);
        return sendJson(res, 200, { ok: true, enabled: acc.enabled });
      }
      if (method === 'POST' && action === 'refresh') {
        acc.used_percent = 45;
        return sendJson(res, 200, { ok: true, account: acc });
      }
    }

    if (method === 'POST' && p === '/api/signin') {
      const sid = '1122334455667788aabbccdd';
      const sess = body.account_id
        ? { id: sid, step: 'need_totp', email: 'first@example.com' }
        : { id: sid, step: 'need_email_code', email: body.email };
      state.signIns.set(sid, sess);
      return sendJson(res, 202, sess);
    }

    if (method === 'POST' && p === '/api/signin/browser') {
      if (!/^[0-9a-f]{64}$/.test(String(body.session_token || ''))) {
        return sendJson(res, 400, { error: 'invalid session_token' });
      }
      return sendJson(res, 202, { id: 'abcdef0123456789abcdef01', step: 'done', email: body.email });
    }

    const siMatch = p.match(/^\/api\/signin\/([^/]+)$/);
    if (siMatch) {
      const sid = decodeURIComponent(siMatch[1]);
      const sess = state.signIns.get(sid);
      if (!sess) return sendJson(res, 404, { error: 'not found' });
      if (method === 'GET') return sendJson(res, 200, sess);
      if (method === 'POST') {
        if (!body.value) return sendJson(res, 400, { error: 'missing value' });
        sess.step = 'done';
        return sendJson(res, 200, sess);
      }
      if (method === 'DELETE') {
        sess.step = 'cancelled';
        return sendJson(res, 200, { ok: true });
      }
    }

    if (method === 'GET' && p === '/api/locations') {
      return sendJson(res, 200, { locations: state.locations, pinged_at: '2026-12-23T00:00:00Z' });
    }

    if (method === 'POST' && p === '/api/locations/ping') {
      state.locations = state.locations.map((l, idx) => ({ ...l, ping_ms: 30 + idx * 10 }));
      return sendJson(res, 200, { ok: true, count: state.locations.length });
    }

    if (method === 'POST' && p === '/api/location') {
      state.location = String(body.country || '');
      return sendJson(res, 200, { ok: true, country: state.location });
    }

    if (method === 'POST' && p === '/api/power') {
      state.power = Boolean(body.on);
      return sendJson(res, 200, { ok: true, on: state.power });
    }

    if (method === 'POST' && p === '/api/test') {
      return sendJson(res, 200, { ok: true, latency_ms: 42 });
    }

    if (method === 'POST' && p === '/api/retry') {
      return sendJson(res, 200, { ok: true });
    }

    return sendJson(res, 404, { error: `unknown route ${method} ${p}` });
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        port: addr.port,
        state,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

test('v3.7 Firefox VPN: config sync merges cleanly and builds -plain/-data-dir args', () => {
  const { dir, dataDir } = createTempResourcesDir();
  try {
    const cfgPath = path.join(dataDir, 'config.json');
    fs.writeFileSync(cfgPath, JSON.stringify({ custom_keep: 'hello', proxy: { mode: 'socks5' } }, null, 2));

    const res = syncFirefoxCoreConfig({
      proxyPort: 10815,
      dashboardPort: 10825,
      preferredLocation: 'de',
      rotateQuotaPercent: 88,
    }, { resourcesDir: dir });

    assert.equal(res.dataDir, dataDir);
    const written = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    assert.equal(written.custom_keep, 'hello');
    assert.equal(written.proxy.mode, 'socks5');
    assert.equal(written.proxy.listen, '127.0.0.1:10815');
    assert.equal(written.proxy.country, 'DE');
    assert.equal(written.dashboard.enabled, true);
    assert.equal(written.dashboard.listen, '127.0.0.1:10825');
    assert.equal(written.accounts.switch_threshold_percent, 88);

    const args = buildFirefoxVpnArgs({}, { dataDir });
    assert.deepEqual(args, ['-plain', '-data-dir', dataDir]);
    assert.equal(mapLocationToArmanCountry('auto'), '');
    assert.equal(mapLocationToArmanCountry('recommended'), '');
    assert.equal(mapLocationToArmanCountry('fastest'), 'fastest');
    assert.equal(mapLocationToArmanCountry('de'), 'DE');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('v3.7 Firefox VPN: full arman-vpn-core API contract with X-Local-Token & JSON DELETE', async () => {
  const { dir } = createTempResourcesDir();
  const mock = await startMockArmanCore();
  const opts = { resourcesDir: dir };
  try {
    // Status counts map vs accounts array + custom label overlay
    const dash = await probeFirefoxDashboard(mock.port, {
      resourcesDir: dir,
      accountLabels: { 'acc-1': 'Work Account' },
    });
    assert.equal(dash.reachable, true);
    assert.equal(dash.authRequired, false);
    assert.equal(dash.hasAccount, true);
    assert.equal(dash.accounts.length, 2);
    assert.equal(dash.accounts[0].name, 'Work Account');
    assert.equal(dash.accounts[0].coreName, 'Primary Firefox');
    assert.equal(dash.accountsCountMap.total, 2);

    // Location & ping & power & test & retry
    const locList = await fetchFirefoxLocations({ dashboardPort: mock.port, tryRemote: false, resourcesDir: dir });
    assert.equal(locList.source, 'arman-local');
    assert.ok(locList.locations.some((l) => l.code === 'auto'));
    assert.ok(locList.locations.some((l) => l.code === 'fastest'));
    assert.ok(locList.locations.some((l) => l.code === 'de' && l.latencyMs === 48));

    assert.equal((await pingFirefoxLocationsOnCore(mock.port, ['de', 'nl'], opts)).ok, true);
    assert.equal((await selectFirefoxLocationOnCore(mock.port, 'auto', opts)).country, '');
    assert.equal((await selectFirefoxLocationOnCore(mock.port, 'fastest', opts)).country, 'fastest');
    assert.equal((await selectFirefoxLocationOnCore(mock.port, 'de', opts)).country, 'DE');
    assert.equal(mock.state.location, 'DE');

    assert.equal((await setFirefoxPowerOnCore(mock.port, true, opts)).ok, true);
    assert.equal(mock.state.power, true);
    assert.equal((await testFirefoxConnectionOnCore(mock.port, opts)).result.latency_ms, 42);
    assert.equal((await retryFirefoxConnectionOnCore(mock.port, opts)).ok, true);

    // Interactive sign-in (email/password -> code -> done)
    const si = await startFirefoxSignIn(mock.port, { email: 'new@example.com', password: 'pw' }, opts);
    assert.equal(si.ok, true);
    assert.equal(si.session.step, 'need_email_code');
    const polled = await pollFirefoxSignIn(mock.port, si.session.id, opts);
    assert.equal(polled.session.step, 'need_email_code');
    const answered = await answerFirefoxSignIn(mock.port, si.session.id, '123456', opts);
    assert.equal(answered.session.step, 'done');
    const cancelled = await cancelFirefoxSignIn(mock.port, si.session.id, opts);
    assert.equal(cancelled.ok, true);

    // Re-sign in existing account & browser token validation
    const reauth = await startFirefoxSignIn(mock.port, { accountId: 'acc-1' }, opts);
    assert.equal(reauth.session.step, 'need_totp');
    await assert.rejects(() => startFirefoxSignIn(mock.port, { email: 'x@y.z', sessionToken: 'short' }, opts));
    const tokSi = await startFirefoxSignIn(mock.port, { email: 'x@y.z', sessionToken: TEST_SESSION_TOKEN }, opts);
    assert.equal(tokSi.ok, true);
    assert.equal(tokSi.session.step, 'done');

    // Account CRUD: activate, enable/disable, refresh, reorder, DELETE (with JSON content-type)
    const act = await activateFirefoxAccount(mock.port, 'acc-2', { resourcesDir: dir, powerOn: true });
    assert.equal(act.ok, true);
    assert.equal(act.powered, true);
    assert.equal(mock.state.accounts.find((a) => a.id === 'acc-2').active, true);

    const dis = await setFirefoxAccountEnabled(mock.port, 'acc-2', false, opts);
    assert.equal(dis.ok, true);
    assert.equal(mock.state.accounts.find((a) => a.id === 'acc-2').enabled, false);

    const ref = await refreshFirefoxAccount(mock.port, 'acc-1', opts);
    assert.equal(ref.ok, true);
    assert.equal(mock.state.accounts.find((a) => a.id === 'acc-1').used_percent, 45);

    const reord = await reorderFirefoxAccounts(mock.port, ['acc-2', 'acc-1'], opts);
    assert.equal(reord.ok, true);
    assert.deepEqual(mock.state.accounts.map((a) => a.id), ['acc-2', 'acc-1']);

    const rem = await removeFirefoxAccountOnCore(mock.port, 'acc-2', opts);
    assert.equal(rem.ok, true);
    assert.equal(mock.state.accounts.length, 1);
    const deleteReq = mock.state.requests.find((r) => r.method === 'DELETE' && r.path === '/api/accounts/acc-2');
    assert.ok(deleteReq, 'DELETE /api/accounts/acc-2 must be sent');
    assert.ok(deleteReq.contentType.includes('application/json'), 'DELETE must include Content-Type: application/json');
  } finally {
    await mock.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('v3.7 regression: object-shaped status.state never stringifies to [object Object] & local socks nodes always keep valid id', async () => {
  const { Store } = require('../src/store');
  const { upsertLocalSocksNode } = require('../src/configless-vpns');

  // 1) Object-shaped state from /api/status
  const { dir } = createTempResourcesDir();
  const server = http.createServer((req, res) => {
    if (req.url === '/api/status') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({
        state: { phase: 'connected', on: true, detail: 'tunnel up' },
        selection: { code: 'DE', name: 'Germany' },
        connect_failure: { message: '' },
        accounts: { total: 1, ready: 1 },
      }));
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ accounts: [] }));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const dash = await probeFirefoxDashboard(server.address().port, { resourcesDir: dir });
    assert.equal(dash.state, 'connected');
    assert.ok(!dash.state.includes('[object Object]'));
    assert.equal(dash.powerOn, true);
    assert.equal(dash.connected, true);
    assert.equal(dash.stateDetail, 'tunnel up');
    assert.equal(dash.currentLocation, 'de');
    assert.equal(dash.currentLocationName, 'Germany');
  } finally {
    await new Promise((r) => server.close(r));
    fs.rmSync(dir, { recursive: true, force: true });
  }

  // 2) Store migration heals legacy ID-less Firefox VPN ghost nodes & deduplicates them
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-store-heal-'));
  try {
    fs.writeFileSync(path.join(dataDir, 'state.json'), JSON.stringify({
      version: 2,
      nodes: [
        { protocol: 'socks', name: 'Firefox VPN · Auto', host: '127.0.0.1', port: 10810, outbound: { type: 'socks', server: '127.0.0.1', server_port: 10810 } },
        { protocol: 'socks', name: 'Firefox VPN · Auto', host: '127.0.0.1', port: 10810, outbound: { type: 'socks', server: '127.0.0.1', server_port: 10810 } },
      ],
    }));
    const st = new Store(dataDir);
    assert.equal(st.get().nodes.length, 1);
    const healed = st.get().nodes[0];
    assert.equal(healed.id, 'configless-firefox-vpn');
    assert.ok(healed.tags.includes('firefox-vpn'));
    assert.ok(st.findNode('configless-firefox-vpn'));

    // 3) upsertLocalSocksNode keeps id, tags, user flags, and supports removeNode
    healed.pinned = true;
    healed.note = 'keep-me';
    const updated = upsertLocalSocksNode(st, { id: 'configless-firefox-vpn', name: 'Firefox VPN · DE', port: 10810, tag: 'firefox-vpn' });
    assert.equal(updated.id, 'configless-firefox-vpn');
    assert.equal(updated.name, 'Firefox VPN · DE');
    assert.equal(updated.pinned, true);
    assert.equal(updated.note, 'keep-me');
    assert.ok(updated.tags.includes('firefox-vpn'));
    assert.equal(st.removeNode('configless-firefox-vpn'), true);
    assert.equal(st.get().nodes.length, 0);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('v3.7 regression: arman-vpn download spec matches real Windows, macOS, and Linux v1.0.24 release assets', () => {
  const { buildSidecarDownloadSpec } = require('../src/tools');
  const assets = [
    { name: 'Arman-VPN-Android-universal.apk' },
    { name: 'Arman-VPN-Windows-Setup-x64.exe' },
    { name: 'Arman-VPN-Windows-x64.zip' },
    { name: 'Arman-VPN-macOS.dmg' },
    { name: 'Arman-VPN-macOS.tar.gz' },
    { name: 'arman-vpn-core-linux-amd64.tar.gz' },
    { name: 'arman-vpn-core-linux-arm64.tar.gz' },
  ];
  const pick = (spec) => {
    for (const pat of spec.assetPatterns) {
      const m = assets.find((a) => pat.test(a.name));
      if (m) return m.name;
    }
    return '';
  };

  assert.equal(pick(buildSidecarDownloadSpec('arman-vpn', 'win32', 'x64')), 'Arman-VPN-Windows-x64.zip');
  assert.equal(pick(buildSidecarDownloadSpec('arman-vpn', 'darwin', 'arm64')), 'Arman-VPN-macOS.tar.gz');
  assert.equal(pick(buildSidecarDownloadSpec('arman-vpn', 'darwin', 'x64')), 'Arman-VPN-macOS.tar.gz');
  assert.equal(pick(buildSidecarDownloadSpec('arman-vpn', 'linux', 'x64')), 'arman-vpn-core-linux-amd64.tar.gz');
  assert.equal(pick(buildSidecarDownloadSpec('arman-vpn', 'linux', 'arm64')), 'arman-vpn-core-linux-arm64.tar.gz');
});
