'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  parseLinuxProcNetDev,
  parseWindowsNetstatE,
  parseMacNetstatIbn,
  SystemNicMonitor,
  recordHourlyPerf,
  buildHourlyComparison,
  applyTopNKeepFilter,
  exportFullProfileBundle,
  importFullProfileBundle,
  getDataQuotaStatus,
  updateDataQuotaCounters,
  DEFAULT_GLOBAL_HOTKEYS,
  isValidAccelerator,
  normalizeGlobalHotkeys,
} = require('../src/v35-suite');
const { installGeoDatabase, listBinariesStatus } = require('../src/binary-hub');
const { Store } = require('../src/store');
const { createApp } = require('../src/server');

test('NIC parsers (Linux/Windows/macOS) and SystemNicMonitor rate calculation', async () => {
  const linuxRaw = [
    'Inter-|   Receive                                                |  Transmit',
    ' face |bytes    packets errs drop fifo frame compressed multicast|bytes    packets errs drop fifo colls carrier compressed',
    '    lo: 10000 100 0 0 0 0 0 0 10000 100 0 0 0 0 0 0',
    '  eth0: 50000 50 0 0 0 0 0 0 20000 20 0 0 0 0 0 0',
    ' wlan0: 10000 10 0 0 0 0 0 0 5000 5 0 0 0 0 0 0',
  ].join('\n');
  const parsed = parseLinuxProcNetDev(linuxRaw);
  assert.equal(parsed.lo, undefined);
  assert.equal(parsed.eth0.rxBytes, 50000);
  assert.equal(parsed.eth0.txBytes, 20000);
  assert.equal(parsed.wlan0.rxBytes, 10000);

  const win = parseWindowsNetstatE('Bytes   123456   78910');
  assert.equal(win.Total.rxBytes, 123456);
  assert.equal(win.Total.txBytes, 78910);

  const mac = parseMacNetstatIbn([
    'Name Mtu Network Address Ipkts Ierrs Ibytes Opkts Oerrs Obytes Coll',
    'lo0 16384 <Link#1> 10 0 1000 10 0 1000 0',
    'en0 1500 <Link#2> aa:bb:cc:dd:ee:ff 10 0 4096 10 0 2048 0',
  ].join('\n'));
  assert.equal(mac.lo0, undefined);
  assert.equal(mac.en0.rxBytes, 4096);
  assert.equal(mac.en0.txBytes, 2048);

  let step = 0;
  const mon = new SystemNicMonitor({
    reader: async () => {
      step += 1;
      return {
        source: 'mock',
        adapters: {
          eth0: { name: 'eth0', rxBytes: step * 100000, txBytes: step * 40000 },
        },
      };
    },
  });
  const s1 = await mon.sample('eth0');
  assert.equal(s1.available, true);
  assert.equal(s1.rxBps, 0);
  await new Promise((r) => setTimeout(r, 120));
  const s2 = await mon.sample('eth0');
  assert.ok(s2.rxBps > 0 && s2.txBps > 0);
  assert.equal(s2.history.length, 1);
});

test('Hourly performance buckets track congestion hours and Store prunes hourlyPerf on node delete', () => {
  const tmpData = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-v35-hourly-'));
  try {
    const store = new Store(tmpData);
    store.load();
    store.state.nodes = [{ id: 'nh1', name: 'Node H1', protocol: 'vless', host: 'h1.example.com', port: 443 }];

    const baseDay = new Date('2026-12-20T00:00:00').getTime();
    // Clean hours 02:00 & 03:00
    recordHourlyPerf(store.state, 'nh1', { realDelay: 80, download: 50, ok: true }, baseDay + 2 * 3600 * 1000);
    recordHourlyPerf(store.state, 'nh1', { realDelay: 90, download: 45, ok: true }, baseDay + 3 * 3600 * 1000);
    // Congested hour 21:00 (huge latency spike + low speed)
    recordHourlyPerf(store.state, 'nh1', { realDelay: 420, download: 10, ok: true }, baseDay + 21 * 3600 * 1000);

    const cmp = buildHourlyComparison(store.state, ['nh1']);
    assert.equal(cmp.count, 1);
    assert.ok(cmp.series[0].congestedHours.includes(21));
    assert.ok(cmp.series[0].cleanestHours.includes(2));

    // Removing the node cleans hourlyPerf memory too
    store.removeNodes(['nh1']);
    assert.equal(store.state.hourlyPerf.nh1, undefined);
  } finally {
    fs.rmSync(tmpData, { recursive: true, force: true });
  }
});

test('applyTopNKeepFilter preserves pinned nodes and keeps fastest N candidates', () => {
  const tmpData = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-v35-topn-'));
  try {
    const store = new Store(tmpData);
    store.load();
    store.state.nodes = [
      { id: 'pin', name: 'Pinned Slow', protocol: 'vless', host: 'p.example.com', port: 443, pinned: true },
      { id: 'f1', name: 'Fast 1', protocol: 'vless', host: 'f1.example.com', port: 443 },
      { id: 'f2', name: 'Fast 2', protocol: 'vless', host: 'f2.example.com', port: 443 },
      { id: 's3', name: 'Slow 3', protocol: 'vless', host: 's3.example.com', port: 443 },
      { id: 's4', name: 'Slow 4', protocol: 'vless', host: 's4.example.com', port: 443 },
    ];
    store.state.results = {
      pin: { realDelay: 900, download: 1 },
      f1: { realDelay: 60, download: 100 },
      f2: { realDelay: 80, download: 80 },
      s3: { realDelay: 400, download: 5 },
      s4: { realDelay: 600, download: 2 },
    };
    const removed = applyTopNKeepFilter(store, 2);
    assert.equal(removed, 2);
    const ids = store.state.nodes.map((n) => n.id);
    assert.ok(ids.includes('pin') && ids.includes('f1') && ids.includes('f2'));
    assert.ok(!ids.includes('s3') && !ids.includes('s4'));
  } finally {
    fs.rmSync(tmpData, { recursive: true, force: true });
  }
});

test('Encrypted full profile bundle round-trips nodes, rules, siteProfiles, customFreeFeeds, and theme', () => {
  const srcDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-v35-pb-src-'));
  const dstDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-v35-pb-dst-'));
  try {
    const src = new Store(srcDir);
    src.load();
    src.update((s) => {
      s.nodes = [{ id: 'p1', key: 'k1', name: 'Export Node', protocol: 'vless', host: 'e.example.com', port: 443 }];
      s.rules.appRules = [{ process: 'telegram.exe', action: 'direct' }];
      s.settings.siteProfiles = [{ domain: 'youtube.com', action: 'proxy' }];
      s.settings.customFreeFeeds = [{ id: 'cf1', nameFa: 'Custom Feed', url: 'https://raw.githubusercontent.com/barry-far/V2ray-config/main/Sub1.txt' }];
      s.settings.theme = { preset: 'midnight-teal', skin: 'aimp-rack', accent: '#2dd4bf' };
      s.settings.authPass = 'top-secret-should-strip';
    });

    const bundle = exportFullProfileBundle(src.get(), 'StrongPass#123');
    assert.equal(bundle.encrypted, true);
    assert.equal(bundle.bundleType, 'sayeban-full-profile');

    const dst = new Store(dstDir);
    dst.load();

    // Wrong password rejected
    assert.throws(() => importFullProfileBundle(dst, bundle, 'wrong-pass'));

    // Dry-run inspect does not mutate destination
    const preview = importFullProfileBundle(dst, bundle, 'StrongPass#123', { inspectOnly: true });
    assert.equal(preview.inspected, true);
    assert.equal(preview.summary.nodesCount, 1);
    assert.equal(preview.summary.customFreeFeedsCount, 1);
    assert.equal(dst.get().nodes.length, 0);

    // Real merge import restores everything & strips authPass secret
    const imported = importFullProfileBundle(dst, bundle, 'StrongPass#123', { merge: true });
    assert.equal(imported.addedNodes, 1);
    assert.equal(dst.get().settings.siteProfiles.length, 1);
    assert.equal(dst.get().settings.customFreeFeeds.length, 1);
    assert.equal(dst.get().rules.appRules.length, 1);
    assert.equal(dst.get().settings.theme.skin, 'aimp-rack');
    assert.notEqual(dst.get().settings.authPass, 'top-secret-should-strip');
  } finally {
    fs.rmSync(srcDir, { recursive: true, force: true });
    fs.rmSync(dstDir, { recursive: true, force: true });
  }
});

test('HTTP v3.5 APIs: nic-stats, free-feeds/schedule, watchdog, profile-bundle, and hourly-history', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-v35-api-'));
  const srv = createApp({
    dataDir,
    resourcesDir: path.resolve(__dirname, '..', 'resources'),
    publicDir: path.resolve(__dirname, '..', 'public'),
    host: '127.0.0.1',
    port: 0,
  });
  const info = await srv.listen();
  const req = async (method, urlPath, body) => {
    const res = await fetch(`${info.url}${urlPath}`, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, res };
  };

  try {
    // 1) NIC stats
    let r = await req('GET', '/api/v3/nic-stats?adapter=auto');
    assert.equal(r.status, 200);
    let data = await r.res.json();
    assert.equal(data.ok, true);
    assert.ok(typeof data.rxBps === 'number' && typeof data.txBps === 'number');
    assert.ok(data.quota && typeof data.quota.enabled === 'boolean');

    // 2) Data quota CRUD & reset
    r = await req('GET', '/api/v3/data-quota');
    assert.equal(r.status, 200);
    data = await r.res.json();
    assert.equal(data.ok, true);
    assert.equal(data.quota.enabled, false);

    r = await req('POST', '/api/v3/data-quota', {
      enabled: true,
      dailyLimitGb: 5,
      monthlyLimitGb: 50,
      warnPercent: 80,
      actionOnExceed: 'disconnect',
    });
    assert.equal(r.status, 200);
    data = await r.res.json();
    assert.equal(data.quota.enabled, true);
    assert.equal(data.quota.dailyLimitGb, 5);
    assert.equal(data.quota.monthlyLimitGb, 50);
    assert.equal(data.quota.actionOnExceed, 'disconnect');

    r = await req('POST', '/api/v3/data-quota/reset', { scope: 'day' });
    assert.equal(r.status, 200);
    data = await r.res.json();
    assert.equal(data.quota.dailyBytes, 0);

    // 3) Free-feed schedule CRUD
    r = await req('POST', '/api/v3/free-feeds/schedule', { enabled: true, intervalMin: 120, keepTopN: 50, dedupe: true, pruneDead: true });
    assert.equal(r.status, 200);
    data = await r.res.json();
    assert.equal(data.schedule.enabled, true);
    assert.equal(data.schedule.keepTopN, 50);

    // 4) Watchdog CRUD + manual check
    r = await req('POST', '/api/v3/watchdog', { enabled: true, intervalSec: 25, latencyThresholdMs: 1200, failureThreshold: 2 });
    assert.equal(r.status, 200);
    data = await r.res.json();
    assert.equal(data.watchdog.enabled, true);
    assert.equal(data.watchdog.latencyThresholdMs, 1200);

    r = await req('POST', '/api/v3/watchdog/check', {});
    assert.equal(r.status, 200);

    // 5) Profile bundle export/inspect
    r = await req('POST', '/api/v3/profile-bundle/export', { password: 'demo-password' });
    assert.equal(r.status, 200);
    const exp = await r.res.json();
    assert.equal(exp.bundle.encrypted, true);

    r = await req('POST', '/api/v3/profile-bundle/import', { bundle: exp.bundle, password: 'demo-password', inspectOnly: true });
    assert.equal(r.status, 200);
    data = await r.res.json();
    assert.equal(data.inspected, true);

    // 6) Hourly history
    r = await req('GET', '/api/v3/hourly-history');
    assert.equal(r.status, 200);
    data = await r.res.json();
    assert.equal(data.ok, true);
    assert.ok(Array.isArray(data.series));

    // 7) Global Hotkeys CRUD, validation, duplicate rejection, and reset
    r = await req('GET', '/api/v3/hotkeys');
    assert.equal(r.status, 200);
    data = await r.res.json();
    assert.equal(data.ok, true);
    assert.equal(data.hotkeys.shortcuts.toggleConnect, DEFAULT_GLOBAL_HOTKEYS.shortcuts.toggleConnect);

    r = await req('POST', '/api/v3/hotkeys', { enabled: true, shortcuts: { toggleConnect: 'Ctrl+Alt+C' } });
    assert.equal(r.status, 200);
    data = await r.res.json();
    assert.equal(data.hotkeys.shortcuts.toggleConnect, 'Ctrl+Alt+C');

    // Invalid syntax rejected with 400
    r = await req('POST', '/api/v3/hotkeys', { shortcuts: { toggleConnect: 'NotAKey+$$$' } });
    assert.equal(r.status, 400);

    // Duplicate binding across actions rejected with 400
    r = await req('POST', '/api/v3/hotkeys', { shortcuts: { nextServer: 'Ctrl+Alt+C' } });
    assert.equal(r.status, 400);

    // Reset restores defaults
    r = await req('POST', '/api/v3/hotkeys', { reset: true });
    assert.equal(r.status, 200);
    data = await r.res.json();
    assert.equal(data.hotkeys.shortcuts.toggleConnect, DEFAULT_GLOBAL_HOTKEYS.shortcuts.toggleConnect);

    // 8) Full Leak Audit endpoint
    r = await req('GET', '/api/forensics/leak-test');
    assert.equal(r.status, 200);
    data = await r.res.json();
    assert.equal(data.ok, true);
    assert.ok('dns' in data && 'tunnelIp' in data && 'ipv6' in data);

    // 9) Subscription share endpoint (unredacted URL, deep links, Base64 bundle, locked-node exclusion, 404)
    const link1 = 'vless://11111111-2222-3333-4444-555555555555@eu.example.com:443?encryption=none#EU-1';
    const link2 = 'trojan://secretpass@de.example.com:443#DE-1';
    const addSub = await req('POST', '/api/subscriptions', {
      url: 'https://sub.example.com/feed?token=demo-token-123',
      name: 'My Share Sub',
      content: `${link1}\n${link2}`,
    });
    assert.equal(addSub.status, 200);
    const subData = await addSub.res.json();
    const subId = subData.subscription.id;
    // Mark one node as locked .syb to verify it is excluded from share export
    srv.store.update((st) => {
      const target = st.nodes.find((n) => n.subscriptionId === subId && n.host === 'de.example.com');
      if (target) target.sybLocked = true;
    });
    r = await req('GET', `/api/subscriptions/${subId}/share`);
    assert.equal(r.status, 200);
    const sh = await r.res.json();
    assert.equal(sh.ok, true);
    assert.equal(sh.subscription.url, 'https://sub.example.com/feed?token=demo-token-123');
    assert.equal(sh.subscription.shareableNodesCount, 1);
    assert.equal(sh.subscription.lockedNodesCount, 1);
    assert.equal(Buffer.from(sh.subscription.base64Bundle, 'base64').toString('utf8'), link1);
    assert.ok(sh.subscription.deepLinks.v2rayng.startsWith('v2rayng://install-sub?url='));
    assert.ok(sh.subscription.deepLinks.hiddify.startsWith('hiddify://import/'));
    assert.ok(sh.subscription.deepLinks.clash.startsWith('clash://install-config?url='));

    r = await req('GET', '/api/subscriptions/nonexistent-sub-id/share');
    assert.equal(r.status, 404);

    // 10) Config-Free VPNs (Aether & Firefox VPN / Arman)
    r = await req('GET', '/api/v3/configless/status');
    assert.equal(r.status, 200);
    const cls = await r.res.json();
    assert.equal(cls.ok, true);
    assert.equal(cls.aether.repo, 'CluvexStudio/Aether');
    assert.equal(cls.firefoxVpn.repo, 'armanlife/arman-vpn-client');
    assert.ok(Array.isArray(cls.alternatives) && cls.alternatives.length >= 6);

    r = await req('POST', '/api/v3/configless/aether/config', {
      transport: 'gool',
      scanMode: 'ironclad',
      port: 1825,
      noize: true,
      torInside: false,
      team: 'my-team',
    });
    assert.equal(r.status, 200);
    const aCfg = await r.res.json();
    assert.equal(aCfg.aether.transport, 'gool');
    assert.equal(aCfg.aether.scanMode, 'ironclad');
    assert.equal(aCfg.aether.port, 1825);
    assert.equal(aCfg.aether.noize, true);

    r = await req('POST', '/api/v3/configless/aether/config', { team: 'bad;rm -rf /' });
    assert.equal(r.status, 400);

    r = await req('POST', '/api/v3/configless/aether/add-node', { port: 1825 });
    assert.equal(r.status, 200);
    const aNode = await r.res.json();
    assert.equal(aNode.node.protocol, 'socks');
    assert.equal(aNode.node.port, 1825);

    r = await req('POST', '/api/v3/configless/firefox/config', {
      proxyPort: 10812,
      dashboardPort: 10822,
      rotateQuotaPercent: 90,
      preferredLocation: 'de',
    });
    assert.equal(r.status, 200);
    const ffCfg = await r.res.json();
    assert.equal(ffCfg.firefoxVpn.proxyPort, 10812);
    assert.equal(ffCfg.firefoxVpn.rotateQuotaPercent, 90);

    r = await req('POST', '/api/v3/configless/firefox/config', { proxyPort: 10822, dashboardPort: 10822 });
    assert.equal(r.status, 400);

    r = await req('POST', '/api/v3/configless/firefox/add-node', { port: 10812 });
    assert.equal(r.status, 200);
    const ffNode = await r.res.json();
    assert.equal(ffNode.node.protocol, 'socks');
    assert.equal(ffNode.node.port, 10812);

    // When binary isn't installed expect 400; if installed locally verify start+stop cleanly
    const stCheck = await (await req('GET', '/api/v3/configless/status')).res.json();
    r = await req('POST', '/api/v3/configless/aether/start', {});
    assert.equal(r.status, stCheck.aether && stCheck.aether.binary && stCheck.aether.binary.installed ? 200 : 400);
    if (r.status === 200) await req('POST', '/api/v3/configless/aether/stop', {});
    r = await req('POST', '/api/v3/configless/firefox/start', {});
    assert.equal(r.status, stCheck.firefoxVpn && stCheck.firefoxVpn.binary && stCheck.firefoxVpn.binary.installed ? 200 : 400);
    if (r.status === 200) await req('POST', '/api/v3/configless/firefox/stop', {});
  } finally {
    await srv.close().catch(() => {});
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('Bandwidth quota counters handle deltas, negative resets, warn/disconnect once, and day/month rollover', () => {
  const GB = 1024 * 1024 * 1024;
  const state = {
    settings: {
      dataQuota: {
        enabled: true,
        dailyLimitGb: 1,
        monthlyLimitGb: 2,
        warnPercent: 80,
        actionOnExceed: 'disconnect',
      },
    },
  };
  const day1 = new Date('2026-12-20T10:00:00').getTime();
  // Baseline sample sets lastRxBytes/lastTxBytes without charging
  let res = updateDataQuotaCounters(state, { rxBytes: 1000, txBytes: 500 }, day1);
  assert.equal(res.status.dailyBytes, 0);
  assert.equal(res.shouldWarn, false);
  assert.equal(res.shouldDisconnect, false);

  // Reach 85% of 1 GB daily limit → shouldWarn true ONCE
  res = updateDataQuotaCounters(state, { rxBytes: 1000 + Math.round(0.6 * GB), txBytes: 500 + Math.round(0.25 * GB) }, day1 + 2000);
  assert.equal(res.shouldWarn, true);
  assert.equal(res.shouldDisconnect, false);
  assert.equal(res.status.dailyWarn, true);

  // Negative counter reset (NIC reboot) must be ignored
  res = updateDataQuotaCounters(state, { rxBytes: 100, txBytes: 50 }, day1 + 4000);
  assert.equal(res.shouldWarn, false);
  assert.ok(res.status.dailyBytes >= Math.round(0.84 * GB));

  // Cross 1 GB daily limit → shouldDisconnect true ONCE
  res = updateDataQuotaCounters(state, { rxBytes: 100 + Math.round(0.25 * GB), txBytes: 50 }, day1 + 6000);
  assert.equal(res.shouldDisconnect, true);
  assert.equal(res.status.dailyExceeded, true);

  // Subsequent sample on same day does not re-fire disconnect
  res = updateDataQuotaCounters(state, { rxBytes: 100 + Math.round(0.3 * GB), txBytes: 50 }, day1 + 8000);
  assert.equal(res.shouldDisconnect, false);

  // Next day resets dailyBytes while preserving monthlyBytes
  const day2 = new Date('2026-12-21T10:00:00').getTime();
  const statusDay2 = getDataQuotaStatus(state, day2);
  assert.equal(statusDay2.dailyBytes, 0);
  assert.ok(statusDay2.monthlyBytes > GB);

  // Next month resets both dailyBytes and monthlyBytes
  const month2 = new Date('2027-01-01T10:00:00').getTime();
  const statusMonth2 = getDataQuotaStatus(state, month2);
  assert.equal(statusMonth2.dailyBytes, 0);
  assert.equal(statusMonth2.monthlyBytes, 0);
});

test('Global hotkeys validation rejects invalid/duplicate accelerators and allows unbound empty strings', () => {
  assert.equal(isValidAccelerator('CommandOrControl+Shift+S'), true);
  assert.equal(isValidAccelerator('Ctrl+Alt+F9'), true);
  assert.equal(isValidAccelerator(''), true);
  assert.equal(isValidAccelerator('ShiftOnly+'), false);
  assert.equal(isValidAccelerator('Bad$$Key'), false);

  const norm = normalizeGlobalHotkeys({ enabled: true, shortcuts: { toggleConnect: 'Ctrl+Alt+X', nextServer: '' } });
  assert.equal(norm.shortcuts.toggleConnect, 'Ctrl+Alt+X');
  assert.equal(norm.shortcuts.nextServer, '');

  assert.throws(() => normalizeGlobalHotkeys({ shortcuts: { toggleConnect: 'InvalidKey' } }));
  assert.throws(() => normalizeGlobalHotkeys({ shortcuts: { toggleConnect: 'Ctrl+Alt+K', nextServer: 'ctrl+alt+k' } }));
});

test('Binary Hub geo catalog points to Loyalsoldier .dat, rejects unknown geo id, and avoids false core SHA-256 digests', async () => {
  await assert.rejects(() => installGeoDatabase('unknown-geo'));
  const status = await listBinariesStatus({ checkUpdates: false });
  assert.equal(status.ok, true);
  const geoip = status.items.find((i) => i.id === 'geoip');
  const geosite = status.items.find((i) => i.id === 'geosite');
  assert.ok(geoip && geoip.repo === 'Loyalsoldier/v2ray-rules-dat' && geoip.installer === 'geo');
  assert.ok(geosite && geosite.repo === 'Loyalsoldier/v2ray-rules-dat' && geosite.installer === 'geo');
  // Core binaries never carry an unrelated archive SHA-256 digest when checkUpdates is off
  const singbox = status.items.find((i) => i.id === 'sing-box');
  assert.ok(singbox && singbox.latestAssetSha256 === '');
});

test('QR encoder produces valid ISO/IEC 18004 matrices with zero RS syndrome errors across Versions 1..20 including long VLESS/VMess links', () => {
  const vm = require('node:vm');
  const code = fs.readFileSync(path.resolve(__dirname, '..', 'public', 'qr.js'), 'utf8');
  const ctx = { window: {}, TextEncoder };
  vm.runInNewContext(code, ctx);
  const { encodeMatrix, renderSvg } = ctx.window.SayebanQR;

  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) { GF_EXP[i] = x; GF_LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
  const gfMul = (a, b) => (a && b) ? GF_EXP[GF_LOG[a] + GF_LOG[b]] : 0;
  const checkSyn = (cw, ecLen) => {
    let bad = 0;
    for (let i = 0; i < ecLen; i++) {
      let val = 0;
      const root = GF_EXP[i];
      for (let j = 0; j < cw.length; j++) val = gfMul(val, root) ^ cw[j];
      if (val !== 0) bad++;
    }
    return bad;
  };
  const VL = eval(code.match(/const VERSIONS_L = (\[[\s\S]*?\]);/)[1]);
  const AP = eval('(' + code.match(/const ALIGN_POS = (\{[\s\S]*?\});/)[1] + ')');

  const samples = [
    'http://1.2.3.4:2080',
    'vless://11111111-2222-3333-4444-555555555555@example.com:443?encryption=none&security=reality&sni=www.microsoft.com&fp=chrome&pbk=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA&sid=12345678&type=tcp&flow=xtls-rprx-vision#Sayeban-Reality-EU',
    'vless://' + 'x'.repeat(500),
    'vmess://' + 'B'.repeat(800),
  ];
  for (const len of [10, 28, 48, 74, 100, 128, 150, 185, 225, 265, 315, 360, 415, 455, 515, 580, 640, 710, 785, 850]) {
    samples.push('vless://' + 'A'.repeat(len - 8));
  }

  for (const text of samples) {
    const mat = encodeMatrix(text);
    assert.ok(mat, `encodeMatrix returned null for length ${text.length}`);
    const size = mat.length;
    const ver = (size - 17) / 4;
    const [, , ec, b1, d1, b2, d2] = VL[ver];

    // Verify both format info copies match ECC-L + Mask 0 (0x77c4)
    const expFmt = '111011111000100';
    const c1 = [];
    for (let i = 0; i <= 5; i++) c1.push(mat[8][i]);
    c1.push(mat[8][7], mat[8][8], mat[7][8]);
    for (let i = 5; i >= 0; i--) c1.push(mat[i][8]);
    const c2 = [];
    for (let i = 0; i <= 6; i++) c2.push(mat[size - 1 - i][8]);
    for (let i = size - 8; i < size; i++) c2.push(mat[8][i]);
    assert.equal(c1.join(''), expFmt);
    assert.equal(c2.join(''), expFmt);
    assert.equal(mat[size - 8][8], 1);

    // Reserve function patterns strictly per ISO/IEC 18004
    const fixed = Array.from({ length: size }, () => new Uint8Array(size));
    const mark = (r0, c0, h, w) => {
      for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++) if (r >= 0 && c >= 0 && r < size && c < size) fixed[r][c] = 1;
    };
    mark(0, 0, 9, 9); mark(0, size - 8, 9, 8); mark(size - 8, 0, 8, 9);
    for (let i = 0; i < size; i++) { fixed[6][i] = 1; fixed[i][6] = 1; }
    for (const r of AP[ver]) for (const c of AP[ver]) {
      if ((r <= 8 && c <= 8) || (r <= 8 && c >= size - 9) || (r >= size - 9 && c <= 8)) continue;
      mark(r - 2, c - 2, 5, 5);
    }
    if (ver >= 7) { mark(0, size - 11, 6, 3); mark(size - 11, 0, 3, 6); }

    // Extract & unmask bits
    const bits = [];
    let up = true;
    for (let col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (let step = 0; step < size; step++) {
        const r = up ? size - 1 - step : step;
        for (let dc = 0; dc < 2; dc++) {
          const c = col - dc;
          if (!fixed[r][c]) bits.push(((r + c) % 2 === 0) ? (mat[r][c] ^ 1) : mat[r][c]);
        }
      }
      up = !up;
    }
    const stream = [];
    for (let i = 0; i + 8 <= bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      stream.push(b);
    }

    // Deinterleave & verify ZERO Reed-Solomon syndrome errors across EVERY block
    const numB = b1 + b2;
    const dataBlks = Array.from({ length: numB }, () => []);
    const ecBlks = Array.from({ length: numB }, () => []);
    let idx = 0;
    const maxD = Math.max(d1, d2);
    for (let i = 0; i < maxD; i++) {
      for (let b = 0; b < numB; b++) {
        const bl = b < b1 ? d1 : d2;
        if (i < bl) dataBlks[b].push(stream[idx++]);
      }
    }
    for (let i = 0; i < ec; i++) {
      for (let b = 0; b < numB; b++) ecBlks[b].push(stream[idx++]);
    }
    assert.equal(idx, stream.length, `Stream length mismatch at QR V${ver}`);
    for (let b = 0; b < numB; b++) {
      assert.equal(checkSyn([...dataBlks[b], ...ecBlks[b]], ec), 0, `RS syndrome error in V${ver} block ${b}`);
    }

    // Round-trip decode UTF-8 bytes
    const dBits = [].concat(...dataBlks).map((b) => b.toString(2).padStart(8, '0')).join('');
    assert.equal(dBits.slice(0, 4), '0100');
    const cLenBits = ver >= 10 ? 16 : 8;
    const decLen = parseInt(dBits.slice(4, 4 + cLenBits), 2);
    const out = new Uint8Array(decLen);
    for (let i = 0; i < decLen; i++) out[i] = parseInt(dBits.slice(4 + cLenBits + i * 8, 4 + cLenBits + (i + 1) * 8), 2);
    assert.equal(new TextDecoder().decode(out), text);
  }

  const svg = renderSvg(samples[1], 240);
  assert.ok(svg.includes('xmlns="http://www.w3.org/2000/svg"') && svg.includes('fill="#000000"'));
});

test('Aether & Firefox VPN configless helpers validate args, ports, sidecar specs, and Binary Hub catalog', async () => {
  const {
    buildAetherArgs,
    normalizeAetherSettings,
    normalizeFirefoxVpnSettings,
  } = require('../src/configless-vpns');
  const { buildSidecarDownloadSpec } = require('../src/tools');

  const args = buildAetherArgs({ transport: 'masque', scanMode: 'ironclad', port: 1819, noize: true, torInside: true, team: 'corp-1' });
  assert.deepEqual(args, ['--masque', '--scan', 'ironclad', '--bind', '127.0.0.1:1819', '--noize', '--tor', '--team', 'corp-1']);
  assert.throws(() => normalizeAetherSettings({ transport: 'evil' }));
  assert.throws(() => normalizeAetherSettings({ scanMode: 'unknown' }));
  assert.throws(() => normalizeAetherSettings({ team: 'bad team;id' }));
  assert.throws(() => normalizeAetherSettings({ port: 80 }));
  assert.throws(() => normalizeFirefoxVpnSettings({ rotateQuotaPercent: 10 }));
  assert.throws(() => normalizeFirefoxVpnSettings({ proxyPort: 10810, dashboardPort: 10810 }));

  const aeWin = buildSidecarDownloadSpec('aether', 'win32', 'x64');
  assert.ok(aeWin.releaseApi.includes('CluvexStudio/Aether'));
  assert.ok(aeWin.assetPatterns.some((re) => re.test('aether-windows-x86_64.zip')));

  const ffLin = buildSidecarDownloadSpec('arman-vpn', 'linux', 'x64');
  assert.ok(ffLin.releaseApi.includes('armanlife/arman-vpn-client'));
  assert.ok(ffLin.assetPatterns.some((re) => re.test('arman-vpn-core-linux-amd64.tar.gz')));

  const binStatus = await listBinariesStatus({ checkUpdates: false });
  assert.ok(binStatus.items.some((i) => i.id === 'aether' && i.category === 'configless'));
  assert.ok(binStatus.items.some((i) => i.id === 'arman-vpn' && i.category === 'configless'));
});



