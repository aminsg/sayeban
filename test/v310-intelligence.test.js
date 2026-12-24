'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const { ProcessSupervisor, computeBackoffMs } = require('../src/core/process-supervisor');
const { classifyRestrictions } = require('../src/intelligence/censorship-detector');
const { LearningEngine, USAGE_PROFILES, computeProfileQuality } = require('../src/intelligence/learning-engine');
const { evaluatePredictiveFailover } = require('../src/intelligence/ace-engine');
const {
  computeNodeQualityScore,
  buildSmartServerGroups,
  diffSubscriptionNodes,
  buildPrivacyAuditSummary,
} = require('../src/intelligence/quality-intelligence');
const { createApp } = require('../src/server');

test('v3.10 ProcessSupervisor: jittered backoff, independent healthCheck, stats, and crash circuit breaker', async () => {
  const b1 = computeBackoffMs(1, 1000, 15000, 0.2);
  const b3 = computeBackoffMs(3, 1000, 15000, 0.2);
  assert.ok(b1 >= 800 && b1 <= 1200, `unexpected attempt 1 backoff: ${b1}`);
  assert.ok(b3 >= 3200 && b3 <= 4800, `unexpected attempt 3 backoff: ${b3}`);

  const sup = new ProcessSupervisor({ maxRestartAttempts: 2, crashWindowMs: 60000 });
  let circuitEvent = null;
  sup.on('circuit_open', (ev) => { circuitEvent = ev; });

  // Healthy probe decoupled from PID liveness
  let probeHealthy = true;
  await sup.start('worker-health', process.execPath, ['-e', 'setInterval(() => {}, 1000)'], {
    healthCheck: async () => ({ ok: probeHealthy, detail: probeHealthy ? 'up' : 'stalled' }),
  });

  const h1 = await sup.checkHealth('worker-health');
  assert.equal(h1.healthy, true);
  assert.equal(h1.status, 'healthy');
  assert.equal(h1.source, 'probe');
  assert.equal(h1.pidAlive, true);

  probeHealthy = false;
  const h2 = await sup.checkHealth('worker-health');
  assert.equal(h2.healthy, false);
  assert.equal(h2.status, 'unhealthy');
  assert.equal(h2.pidAlive, true);

  const statsRunning = sup.getStats();
  assert.equal(statsRunning.running, 1);
  assert.equal(statsRunning.unhealthyCount, 1);
  await sup.stop('worker-health');

  // Crash loop opens circuit breaker
  await sup.start('flaky-proc', process.execPath, ['-e', 'process.exit(1)'], {
    autoRestart: true,
  });
  await new Promise((resolve) => setTimeout(resolve, 1600));
  const rec = sup.get('flaky-proc');
  assert.ok(rec, 'flaky-proc should remain tracked');
  assert.ok(rec.crashCount >= 2 || rec.circuitOpen, 'circuit breaker should open after repeated crashes');
  assert.equal(rec.circuitOpen, true);
  assert.ok(circuitEvent && circuitEvent.id === 'flaky-proc');
  await sup.stopAll();
});

test('v3.10 CensorshipDetector: calibrated confidence, evidenceFor/Against, and minSamplesReached', () => {
  // Single probe caps confidence at <= 0.55 and flags minSamplesReached=false
  const single = classifyRestrictions({
    probes: {
      dns: {
        system: { ok: true },
        signals: { possibleSinkhole: true },
        resolvers: [{ ok: true }],
      },
    },
  });
  assert.equal(single.sampleCount, 1);
  assert.equal(single.minSamplesReached, false);
  assert.ok(single.rawConfidence > 0.55);
  assert.ok(single.confidence <= 0.55, `single-probe confidence must be capped, got ${single.confidence}`);
  assert.ok(Array.isArray(single.evidenceFor) && single.evidenceFor.length >= 1);
  assert.ok(Array.isArray(single.evidenceAgainst));

  // Multi-probe keeps full confidence and reports counter-evidence
  const multi = classifyRestrictions({
    probes: {
      dns: {
        system: { ok: true },
        signals: { possibleSinkhole: true },
        resolvers: [{ ok: true }],
      },
      tcpCloudflare: { ok: true },
      quic: { verdict: 'quic_ok' },
    },
  });
  assert.equal(multi.sampleCount, 3);
  assert.equal(multi.minSamplesReached, true);
  assert.equal(multi.confidence, multi.rawConfidence);
  assert.ok(multi.evidenceAgainst.length >= 2);
});

test('v3.10 LearningEngine: hierarchical priors cold-start, usage profiles, and preferLowPower', () => {
  const le = new LearningEngine();
  assert.ok(Object.keys(USAGE_PROFILES).length === 7);
  for (const id of ['balanced', 'gaming', 'streaming', 'download', 'browsing', 'voip', 'ai_dev']) {
    assert.ok(USAGE_PROFILES[id], `missing profile ${id}`);
  }

  // Record outcomes on old network with shareToHierarchy=true
  for (let i = 0; i < 4; i += 1) {
    le.recordOutcome('net-old', 'vless-reality', {
      ok: true,
      latencyMs: 60,
      jitterMs: 5,
      packetLossPct: 0,
      throughputMbps: 35,
      isp: 'MCI',
      asn: 'AS44244',
      netType: 'cellular',
      shareToHierarchy: true,
    });
  }

  // Cold-start on new network with same ISP/ASN receives hierarchical prior
  const prior = le.getHierarchicalPrior('net-new', 'vless-reality', { isp: 'MCI', asn: 'AS44244', netType: 'cellular' });
  assert.ok(prior.priorScore !== null && prior.priorScore > 0.6);
  assert.ok(prior.sources.includes('isp') && prior.sources.includes('asn'));

  const ranked = le.rankStrategies('net-new', ['vless-reality', 'tor'], {
    deterministic: true,
    networkContext: { isp: 'MCI', asn: 'AS44244', netType: 'cellular' },
    allowHierarchicalPriors: true,
  });
  assert.equal(ranked[0].id, 'vless-reality');
  assert.ok(ranked[0].priorSources.length >= 1);

  // Gaming favors low latency/jitter; Download favors throughput
  const lowPing = { ewmaScore: 0.5, ewmaLatencyMs: 35, ewmaJitterMs: 4, ewmaLossPct: 0, ewmaThroughputMbps: 3, stabilityScore: 0.9 };
  const highBw = { ewmaScore: 0.5, ewmaLatencyMs: 340, ewmaJitterMs: 90, ewmaLossPct: 4, ewmaThroughputMbps: 80, stabilityScore: 0.85 };
  assert.ok(computeProfileQuality(lowPing, 'gaming') > computeProfileQuality(highBw, 'gaming'));
  assert.ok(computeProfileQuality(highBw, 'download') > computeProfileQuality(lowPing, 'download'));

  // Low-power preference penalizes high-cost strategies more strongly
  const powerRank = le.rankStrategies('net-power', [
    { id: 'heavy', estimatedCost: 1.0 },
    { id: 'light', estimatedCost: 0.1 },
  ], {
    deterministic: true,
    usageProfile: 'browsing',
    preferLowPower: true,
    allowHierarchicalPriors: false,
  });
  assert.equal(powerRank[0].id, 'light');
});

test('v3.10 Predictive Failover: low, elevated, and critical risk scoring', () => {
  const empty = evaluatePredictiveFailover([]);
  assert.equal(empty.level, 'low');
  assert.equal(empty.riskScore, 0);

  const low = evaluatePredictiveFailover([
    { latencyMs: 80, jitterMs: 10, packetLossPct: 0, throughputMbps: 20, tlsFailStreak: 0 },
    { latencyMs: 85, jitterMs: 12, packetLossPct: 0, throughputMbps: 19, tlsFailStreak: 0 },
  ]);
  assert.equal(low.level, 'low');
  assert.equal(low.shouldPrepareFallback, false);

  const elevated = evaluatePredictiveFailover([
    { latencyMs: 90, jitterMs: 10, packetLossPct: 0, throughputMbps: 20, tlsFailStreak: 0 },
    { latencyMs: 260, jitterMs: 75, packetLossPct: 6, throughputMbps: 15, tlsFailStreak: 0 },
  ]);
  assert.equal(elevated.level, 'elevated');
  assert.equal(elevated.shouldPrepareFallback, true);
  assert.equal(elevated.shouldSwitch, false);

  const critical = evaluatePredictiveFailover([
    { latencyMs: 100, jitterMs: 8, packetLossPct: 0, throughputMbps: 30, tlsFailStreak: 0 },
    { latencyMs: 700, jitterMs: 170, packetLossPct: 28, throughputMbps: 4, tlsFailStreak: 2 },
  ]);
  assert.equal(critical.level, 'critical');
  assert.equal(critical.shouldSwitch, true);
  assert.ok(critical.reasonsFa.length >= 3 && critical.reasonsEn.length >= 3);
});

test('v3.10 Quality Intelligence: honest score, smart groups, subscription diff, privacy audit', () => {
  const unmeasured = computeNodeQualityScore({ id: 'u1', name: 'Untested' });
  assert.equal(unmeasured.score, null);
  assert.equal(unmeasured.grade, '—');
  assert.equal(unmeasured.measuredMetrics, 0);

  const great = computeNodeQualityScore({
    id: 'n1',
    successRate: 0.99,
    pingMs: 55,
    p95LatencyMs: 90,
    jitterMs: 6,
    packetLossPct: 0,
    throughputMbps: 45,
    stabilityScore: 0.96,
  });
  assert.ok(great.score >= 88);
  assert.ok(['A', 'A+'].includes(great.grade));

  const nodes = [
    { id: 'n1', name: 'DE AI Gaming', protocol: 'vless', country: 'DE', pingMs: 55, jitterMs: 6, speedMbps: 45, tags: ['ai'] },
    { id: 'n2', name: 'NL Stream 4K', protocol: 'trojan', country: 'NL', pingMs: 120, jitterMs: 18, speedMbps: 60, tags: ['streaming'] },
    { id: 'n3', name: 'IR Dead', protocol: 'vmess', country: 'IR', quarantine: true, pingMs: 900 },
  ];
  const groups = buildSmartServerGroups(nodes);
  assert.equal(groups.totalNodes, 3);
  assert.equal(groups.activeNodes, 2);
  assert.ok(groups.gaming.some((n) => n.id === 'n1'));
  assert.ok(groups.streaming.some((n) => n.id === 'n2'));
  assert.ok(groups.ai.some((n) => n.id === 'n1'));
  assert.ok(groups.byCountry.DE && groups.byProtocol.vless);

  const diff = diffSubscriptionNodes(
    [
      { protocol: 'vless', host: 'a.example.com', port: 443, sni: 'a.example.com', name: 'A1' },
      { protocol: 'vmess', host: 'b.example.com', port: 443, sni: 'b.example.com', name: 'B1' },
    ],
    [
      { protocol: 'vless', host: 'a.example.com', port: 443, sni: 'a.example.com', name: 'A1-Renamed' },
      { protocol: 'trojan', host: 'c.example.com', port: 443, sni: 'c.example.com', name: 'C1' },
    ],
  );
  assert.equal(diff.added.length, 1);
  assert.equal(diff.worthTryingCount, 1);
  assert.equal(diff.changed.length, 1);
  assert.equal(diff.removed.length, 1);
  assert.equal(diff.unchangedCount, 0);

  const audit = buildPrivacyAuditSummary({ trafficMonitorEnabled: false, syncEnabled: false }, { fingerprints: 3 });
  assert.equal(audit.localOnlyByDefault, true);
  assert.equal(audit.telemetryUploaded, false);
  assert.equal(audit.items.length, 5);
  assert.equal(audit.items.find((x) => x.id === 'network_fingerprint').count, 3);
});

test('v3.10 HTTP API smoke tests for ACE v2, smart groups, subscription diff, and privacy audit', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-v310-'));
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
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, json: await res.json().catch(() => ({})) };
  };

  try {
    const profiles = await call('GET', '/api/v3/usage-profiles');
    assert.equal(profiles.status, 200);
    assert.equal(profiles.json.ok, true);
    assert.equal(profiles.json.profiles.length, 7);

    const setBad = await call('POST', '/api/v3/ace-profile', { profile: 'unknown-mode' });
    assert.equal(setBad.status, 400);

    const setOk = await call('POST', '/api/v3/ace-profile', { profile: 'gaming', allowHierarchicalPriors: false });
    assert.equal(setOk.status, 200);
    assert.equal(setOk.json.profile, 'gaming');

    const pf = await call('POST', '/api/v3/predict-failover', {
      samples: [
        { latencyMs: 70, jitterMs: 5, packetLossPct: 0, throughputMbps: 30, tlsFailStreak: 0 },
        { latencyMs: 500, jitterMs: 155, packetLossPct: 22, throughputMbps: 5, tlsFailStreak: 2 },
      ],
    });
    assert.equal(pf.status, 200);
    assert.equal(pf.json.level, 'critical');
    assert.equal(pf.json.shouldSwitch, true);

    const sg = await call('GET', '/api/v3/smart-groups');
    assert.equal(sg.status, 200);
    assert.equal(sg.json.ok, true);
    assert.ok(sg.json.groups && sg.json.scores);

    const sd = await call('POST', '/api/v3/subscription-diff', {
      prevNodes: [],
      nextNodes: [{ protocol: 'vless', host: 'x.example.com', port: 443, name: 'X' }],
    });
    assert.equal(sd.status, 200);
    assert.equal(sd.json.added.length, 1);

    const pa = await call('GET', '/api/v3/privacy-audit');
    assert.equal(pa.status, 200);
    assert.equal(pa.json.localOnlyByDefault, true);
    assert.equal(pa.json.telemetryUploaded, false);
  } finally {
    await app.close().catch(() => {});
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('v3.10 bilingual i18n and tooltips parity for FA and EN', () => {
  const i18nSrc = fs.readFileSync(path.resolve(__dirname, '..', 'public', 'i18n.js'), 'utf8');
  const tipSrc = fs.readFileSync(path.resolve(__dirname, '..', 'public', 'tooltips.js'), 'utf8');

  const sandbox = {
    window: {},
    document: {
      documentElement: { lang: 'fa', dir: 'rtl', setAttribute() {} },
      querySelectorAll: () => [],
      querySelector: () => null,
      addEventListener() {},
    },
    localStorage: { getItem: () => null, setItem() {} },
    MutationObserver: class { observe() {} disconnect() {} },
    setTimeout,
    clearTimeout,
  };
  sandbox.window = sandbox;
  vm.runInNewContext(i18nSrc, sandbox);
  const dict = sandbox.SayebanI18n.DICT || sandbox.SayebanI18n.dict;
  if (dict) {
    const faKeys = Object.keys(dict.fa.aceV2 || {});
    const enKeys = Object.keys(dict.en.aceV2 || {});
    assert.ok(faKeys.length >= 10);
    assert.deepEqual(faKeys.sort(), enKeys.sort());
    assert.deepEqual(
      Object.keys(dict.fa.aceV2.profiles).sort(),
      Object.keys(dict.en.aceV2.profiles).sort(),
    );
  } else {
    // Fallback structural check if DICT is not exported
    assert.ok(i18nSrc.includes('نسخه ۳.۱۰.۰ پرو'));
    assert.ok(i18nSrc.includes('v4.0.0 Pro'));
    assert.equal((i18nSrc.match(/aceV2:\s*\{/g) || []).length, 2);
  }

  const requiredSelectors = [
    '#ace-usage-profile',
    '#ace-hierarchical-toggle',
    '#ace-predictive-failover',
    '#cfg-quality-score',
    '#cfg-smart-groups',
    '#sub-diff-badge',
    '#privacy-dashboard-btn',
    '#android-battery-autopilot',
  ];
  for (const sel of requiredSelectors) {
    const occurrences = tipSrc.split(`'${sel}':`).length - 1;
    assert.ok(occurrences >= 2, `Tooltip ${sel} must exist in both FA and EN (found ${occurrences})`);
  }
});
