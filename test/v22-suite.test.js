'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  classifyHttpService,
  checkGoogleAiAccess,
  parseNapsternetContent,
  exportToNapsternetFormat,
  buildHysteriaConfigYaml,
  buildGostConfigJson,
  buildExtraCoreDownloadSpec,
  updateGfwRuleLists,
  recordUsageSample,
  summarizeUsageReport,
  recordNodeStability,
  computeStabilityStats,
  isTimeInRange,
  evaluateAutomationRules,
} = require('../src/v22-suite');
const { createApp } = require('../src/server');

test('classifyHttpService distinguishes ok, 403, geo-block, captcha, and timeout', () => {
  assert.equal(classifyHttpService(204, '', [204]).state, 'ok');
  assert.equal(classifyHttpService(403, 'Forbidden').state, 'blocked_403');
  assert.equal(classifyHttpService(200, 'Gemini is not available in your country').state, 'geo_blocked');
  assert.equal(classifyHttpService(200, 'Our systems have detected unusual traffic').state, 'captcha');
  assert.equal(classifyHttpService(0, '').state, 'timeout');
});

test('checkGoogleAiAccess returns accurate verdict via injected probeFn', async () => {
  const okRep = await checkGoogleAiAccess({
    proxyPort: 2080,
    probeFn: async (ep) => ({ status: ep.id === 'google' || ep.id === 'youtube' ? 204 : 200, body: 'ok', ms: 42 }),
  });
  assert.equal(okRep.verdict, 'ok');
  assert.equal(okRep.viaProxy, true);
  assert.equal(okRep.okCount, okRep.total);

  const b403 = await checkGoogleAiAccess({
    proxyPort: 2080,
    probeFn: async (ep) => ({ status: ep.id === 'gemini' ? 403 : 200, body: ep.id === 'gemini' ? 'denied' : 'ok', ms: 55 }),
  });
  assert.equal(b403.verdict, 'blocked_403');
  const gemRow = b403.results.find((r) => r.id === 'gemini');
  assert.ok(gemRow);
  assert.equal(gemRow.labelEn, 'Gemini');
  assert.equal(gemRow.serviceEn, 'Gemini');
  assert.match(gemRow.labelFa, /جمینای/);
  assert.equal(gemRow.stateLabelEn, 'HTTP 403');
  assert.match(gemRow.stateLabelFa, /403/);
  const okRow = b403.results.find((r) => r.id === 'openai');
  assert.equal(okRow.serviceEn, 'OpenAI');
  assert.equal(okRow.stateLabelEn, 'OK');

  const geo = await checkGoogleAiAccess({
    proxyPort: null,
    probeFn: async (ep) => ({ status: 200, body: ep.id === 'gemini' ? 'unsupported country' : 'ok', ms: 60 }),
  });
  assert.equal(geo.verdict, 'geo_blocked');
  assert.equal(geo.viaProxy, false);
});

test('NapsternetV codec round-trips .npv, .npvt, encrypted .npvs, and flags locked payloads', () => {
  const sampleNodes = [
    { name: 'DE-1', protocol: 'vless', host: 'de.example.com', port: 443, raw: 'vless://11111111-1111-1111-1111-111111111111@de.example.com:443?security=tls&sni=de.example.com#DE-1' },
  ];

  // .npv JSON
  const npv = exportToNapsternetFormat(sampleNodes, { format: 'npv' });
  assert.equal(npv.filename, 'sayeban-export.npv');
  const pNpv = parseNapsternetContent(npv.content, { filename: npv.filename });
  assert.equal(pNpv.ok, true);
  assert.equal(pNpv.nodes.length, 1);

  // .npvt base64 uri
  const npvt = exportToNapsternetFormat(sampleNodes, { format: 'npvt' });
  assert.ok(npvt.content.startsWith('npvt://'));
  const pNpvt = parseNapsternetContent(npvt.content, { filename: npvt.filename });
  assert.equal(pNpvt.ok, true);
  assert.equal(pNpvt.nodes.length, 1);

  // .npvs AES-256-GCM vault
  const npvs = exportToNapsternetFormat(sampleNodes, { format: 'npvs', passphrase: 'secret-pass' });
  assert.equal(npvs.encrypted, true);
  assert.throws(() => parseNapsternetContent(npvs.content, { filename: npvs.filename, passphrase: '' }));
  const pNpvs = parseNapsternetContent(npvs.content, { filename: npvs.filename, passphrase: 'secret-pass' });
  assert.equal(pNpvs.ok, true);
  assert.equal(pNpvs.decrypted, true);
  assert.equal(pNpvs.nodes.length, 1);

  // Locked proprietary payload
  const locked = parseNapsternetContent('!!OPAQUE_PROPRIETARY_BINARY_LOCKED!!', { filename: 'locked.npvt' });
  assert.equal(locked.ok, false);
  assert.equal(locked.locked, true);
});

test('Extra core builders (Hysteria2 YAML, GoST v3 JSON, download specs)', () => {
  const hy = buildHysteriaConfigYaml({
    host: 'hy.example.com',
    port: 8443,
    outbound: { password: 'pw', tls: { server_name: 'hy.example.com' }, obfs: { type: 'salamander', password: 'obfs' } },
  }, { localPort: 2080 });
  assert.match(hy, /server: hy\.example\.com:8443/);
  assert.match(hy, /salamander/);

  const gost = buildGostConfigJson({ host: '1.2.3.4', port: 1080, protocol: 'socks', outbound: {} }, { localPort: 2081 });
  assert.equal(gost.services[0].addr, '127.0.0.1:2081');
  assert.equal(gost.chains[0].hops[0].nodes[0].addr, '1.2.3.4:1080');

  assert.ok(buildExtraCoreDownloadSpec('hysteria', 'win32', 'x64').binName.endsWith('.exe'));
  assert.equal(buildExtraCoreDownloadSpec('gost', 'linux', 'x64').isArchive, true);
});

test('updateGfwRuleLists falls back to mirror and writes cache', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-gfw-'));
  try {
    let calls = 0;
    const out = await updateGfwRuleLists({
      dataDir: tmp,
      fetchFn: async (u) => {
        calls += 1;
        if (u.includes('raw.githubusercontent.com')) throw new Error('blocked');
        return '# comment\nfull:example.com\ndomain:test.ir\n';
      },
    });
    assert.equal(out.ok, true);
    assert.equal(out.meta.okCount, 3);
    assert.ok(calls >= 6);
    assert.ok(fs.existsSync(path.join(tmp, 'gfw-rules-cache.json')));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Usage ledger, stability stats, and automation rule evaluator', () => {
  let u = null;
  const ts = Date.now();
  u = recordUsageSample(u, { downDelta: 1024, upDelta: 256, app: 'chrome.exe', nodeName: 'DE-1', country: 'DE', ts });
  u = recordUsageSample(u, { downDelta: 2048, upDelta: 512, app: 'chrome.exe', nodeName: 'NL-1', country: 'NL', ts });
  const rep = summarizeUsageReport(u);
  assert.equal(rep.today.total, 3840);
  assert.equal(rep.topApps[0].name, 'chrome.exe');
  assert.equal(rep.topCountries.length, 2);

  let hist = {};
  hist = recordNodeStability(hist, 'n1', { ok: true, ms: 80, ts: ts - 1000 });
  hist = recordNodeStability(hist, 'n1', { ok: false, ms: null, ts });
  const st = computeStabilityStats(hist.n1);
  assert.equal(st.score, 50);
  assert.equal(st.avgMs, 80);

  assert.equal(isTimeInRange('01:30', '23:00', '07:00'), true);
  assert.equal(isTimeInRange('12:00', '23:00', '07:00'), false);
  const rules = [
    { id: 'r1', enabled: true, triggerType: 'time', startTime: '23:00', endTime: '07:00', actionType: 'theme', actionValue: 'stealth-oled' },
    { id: 'r2', enabled: true, triggerType: 'network', networkMatch: 'office', actionType: 'gaming', actionValue: 'true' },
  ];
  const matched = evaluateAutomationRules(rules, { now: new Date(2026, 0, 1, 2, 15), networkSignature: 'Office-WiFi-5G' });
  assert.equal(matched.length, 2);
});

test('Server v2.2/v3.5 HTTP API: version 3.5.0, 5 cores, 20 themes, tooltipMode, npv, usage, notifications, automation', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-v22-srv-'));
  const app = createApp({
    dataDir,
    resourcesDir: path.join(__dirname, '..', 'resources'),
    publicDir: path.join(__dirname, '..', 'public'),
    port: 0,
  });
  const info = await app.listen();
  const base = info.url;
  const reqJson = async (method, p, body) => {
    const res = await fetch(`${base}${p}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, json: await res.json() };
  };

  try {
    const ver = await reqJson('GET', '/api/version');
    assert.equal(ver.json.version, '3.5.0');

    const cl = await reqJson('GET', '/api/changelog');
    assert.equal(cl.status, 200);
    assert.ok(Array.isArray(cl.json.entries[0].changesFa) && cl.json.entries[0].changesFa.length > 0);
    assert.ok(Array.isArray(cl.json.entries[0].changesEn) && cl.json.entries[0].changesEn.length > 0);

    // 5 cores accepted
    for (const c of ['hysteria', 'gost', 'mihomo', 'xray', 'sing-box']) {
      const r = await reqJson('POST', '/api/settings', { settings: { coreType: c } });
      assert.equal(r.status, 200);
      assert.equal(r.json.state.settings.coreType, c);
    }

    // 20th theme & tooltipMode accepted
    const th = await reqJson('POST', '/api/settings', { settings: { theme: { preset: 'synthwave-grid', accent: '#ff2a9d' }, tooltipMode: 'medium' } });
    assert.equal(th.status, 200);
    assert.equal(th.json.state.settings.theme.preset, 'synthwave-grid');
    assert.equal(th.json.state.settings.tooltipMode, 'medium');

    // Custom theme save/delete
    const ct = await reqJson('POST', '/api/themes/custom', { action: 'save', name: 'My Neon', theme: { basePreset: 'synthwave-grid', accent: '#00ff66' } });
    assert.equal(ct.status, 200);
    assert.equal(ct.json.customThemes.length, 1);

    // NPV import/export round-trip
    const imp = await reqJson('POST', '/api/npv/import', {
      filename: 'test.npvt',
      content: 'vless://11111111-1111-1111-1111-111111111111@nl.example.com:443?security=tls&sni=nl.example.com#NL-NPV',
    });
    assert.equal(imp.status, 200);
    assert.equal(imp.json.added, 1);

    const exp = await reqJson('POST', '/api/npv/export', { format: 'npvs', passphrase: 'pw123' });
    assert.equal(exp.status, 200);
    assert.equal(exp.json.encrypted, true);

    // Usage & Notifications & Automation & Catalog
    const usg = await reqJson('GET', '/api/usage');
    assert.equal(usg.status, 200);
    assert.ok(usg.json.today);

    const ntf = await reqJson('GET', '/api/notifications');
    assert.equal(ntf.status, 200);
    assert.ok(ntf.json.items.length >= 1);
    const clr = await reqJson('POST', '/api/notifications/clear', {});
    assert.equal(clr.json.items.length, 0);

    const ar = await reqJson('POST', '/api/automation', { action: 'save', name: 'Night OLED', triggerType: 'time', startTime: '22:00', endTime: '06:00', actionType: 'theme', actionValue: 'stealth-oled' });
    assert.equal(ar.status, 200);
    assert.equal(ar.json.rules.length, 1);

    const cat = await reqJson('GET', '/api/free/catalog');
    assert.equal(cat.status, 200);
    assert.ok(cat.json.items.length >= 6);

    // Config preview for hysteria & gost
    const prevHy = await reqJson('GET', '/api/engineering/config-preview?core=hysteria');
    assert.equal(prevHy.status, 200);
    assert.equal(prevHy.json.format, 'yaml');

    const prevGost = await reqJson('GET', '/api/engineering/config-preview?core=gost');
    assert.equal(prevGost.status, 200);
    assert.equal(prevGost.json.format, 'json');

    // Verify Main navigation tooltip bug fix is in tooltips.js
    const tipSrc = fs.readFileSync(path.join(__dirname, '..', 'public', 'tooltips.js'), 'utf8');
    assert.ok(tipSrc.includes('LANDMARK_TAGS'));
    assert.ok(tipSrc.includes('main navigation'));
    assert.ok(tipSrc.includes('setMode'));
  } finally {
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
