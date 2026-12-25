'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const { URL } = require('url');
const crypto = require('crypto');
const { Store, randomId } = require('./store');
const { EngineManager } = require('./engine');
const { TorManager } = require('./tor');
const { registerWarp, scanWarpEndpoints, scanCleanCloudflareIps, buildWarpShareLink, buildWarpOutbound, buildAmneziaWgConfig } = require('./warp');
const { buildNodeFromEditor, outboundToShareLink } = require('./serializer');
const { PRESET_PROFILES, analyzeEnvironment, listRunningProcesses } = require('./advisor');
const { parseLinksText, parseSubscriptionContent, decodeBase64 } = require('./parser');
const { parseAnyContent, parseSsConfPayload, resolveSsConfLink } = require('./importer');
const { analyzeNode, nodeKey } = require('./analyzer');
const { Tester } = require('./tester');
const { capabilities, isAdmin } = require('./platform');
const { DpiUnblocker, DPI_PRESETS, DOH_ENDPOINTS } = require('./dpi-unblocker');
const { enableSystemProxy, disableSystemProxy } = require('./system-proxy');
const { engineBinaryPath, xrayBinaryPath, mihomoBinaryPath, hysteriaBinaryPath, gostBinaryPath, ensureDir } = require('./paths');
const { getLatestRelease, installUpdate, installEngine, installXray, installMihomo, installTor, SIDECAR_INSTALLERS, installSidecar, httpGetBuffer, CURRENT_VERSION } = require('./tools');
const { REMOTE_RULESETS, findLocalRuleSet, buildConfig } = require('./config');
const { buildXrayConfig } = require('./xray-config');
const { buildMihomoConfig } = require('./mihomo-config');
const { runCidrSweep, runActiveDpiLab, runFullLeakAudit, summarizeJitterSamples } = require('./forensics');
const {
  traceRouteForTarget,
  generateVpsProvisionScript,
  generateRelayScripts,
  getLanDevices,
  getVaultStatus,
  lockVault,
  unlockVault,
  sendWebhookNotification,
} = require('./ops-tools');
const { APP_VERSION, CHANGELOG } = require('./version');
const {
  RULE_PRESETS,
  normalizeSplitDns,
  ISP_NETWORK_PRESETS,
  ASN_IP_POOLS,
  scanAsnIpPool,
  SshLiveRunner,
  checkForAppUpdate,
} = require('./pro-suite');
const { SlipNetRunnerManager } = require('./slipnet-runners');
const {
  detectNetworkContext,
  probeDpiProfile,
  auditFingerprintDrift,
  recordCleanIps,
  pickCleanIpFromPool,
  isCdnCandidateNode,
  encodeStegoPng,
  decodeStegoPng,
  encodeStegoCover,
  decodeStegoCover,
} = require('./circumvention');
const {
  DecoyChaffGenerator,
  runCanaryRadar,
  adaptNodeTlsProfile,
  P2PShareManager,
  recordOperatorSlaSample,
  computeOperatorSlaReport,
  probeCdnFronting,
  applyFrontingToNode,
  fetchSubscriptionWithMirrors,
  sendSpaKnock,
  scanRealitySniCandidates,
  applyRealitySniToNode,
  captureGeoIspProfile,
  applyGeoIspProfileForNetwork,
  fetchTelegramBotDrop,
} = require('./circumvention-extra');
const {
  PUBLIC_FREE_FEEDS,
  TOR_BRIDGE_PRESETS,
  AUTOPILOT_STAGES,
  PSIPHON_COUNTRIES,
  harvestFreeConfigs,
  harvestFreeProxies,
  runFreeHealthSweep,
  generateCloudflareWorkerBundle,
  generateCloudServerlessBundle,
  sanitizeOvpnConfig,
  fetchVpnGateRelays,
  recommendPsiphonCountries,
  FreeSidecarManager,
  runMagicFreeConnect,
  setupWarpInWarp,
  decodeAcousticWav,
  buildOfflineEmergencyDrop,
  parseOfflineDropContent,
  buildFriendPack,
  applyAutopilotLevel,
  runRacingConnect,
  buildMobileSingBoxConfig,
  buildMobileCompanionData,
  renderMobileHotspotHtml,
} = require('./free-access');
const {
  createBackupEnvelope,
  parseBackupEnvelope,
  restoreBackupIntoStore,
  getLanInfo,
  checkPortAvailable,
  allowWindowsFirewallPort,
  scanSniCandidates,
  getElevatedTaskStatus,
  installElevatedTask,
  runElevatedTask,
  removeElevatedTask,
  runRouteBenchmark,
} = require('./backup');
const {
  checkGoogleAiAccess,
  parseNapsternetContent,
  exportToNapsternetFormat,
  buildHysteriaConfigYaml,
  buildGostConfigJson,
  updateGfwRuleLists,
  YOUTUBE_GOOGLE_PRESET,
  BUILTIN_FREE_CATALOG,
  recordUsageSample,
  summarizeUsageReport,
  recordNodeStability,
  computeStabilityStats,
  evaluateAutomationRules,
} = require('./v22-suite');
const { SayebanEventBus } = require('./core/event-bus');
const { ProcessSupervisor } = require('./core/process-supervisor');
const { createCapabilityRegistry, verifyProxyTraffic } = require('./core/engine-manager');
const { SecretVault, redactSecrets } = require('./security/secret-vault');
const { validateApiRequest, createSseTicket } = require('./security/api-security');
const { safeFetch } = require('./security/url-validator');
const { createStrategyRegistry } = require('./strategies/registry');
const { NetworkBlackBox } = require('./intelligence/network-history');
const { AceEngine } = require('./intelligence/ace-engine');
const {
  CORE_CAPABILITY_MATRIX,
  analyzeConfigCompatibility,
  annotateNodeCoreMeta,
  detectBinaryVersion,
} = require('./intelligence/core-compatibility');
const { createV3Router } = require('./server/routes-v3');
const {
  DEFAULT_FREE_FEED_SCHEDULE,
  DEFAULT_WATCHDOG,
  SystemNicMonitor,
  applyTopNKeepFilter,
} = require('./v35-suite');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};

function cleanLines(input, max = 3000) {
  const arr = Array.isArray(input) ? input : String(input || '').split(/\r?\n/);
  const seen = new Set();
  const out = [];
  for (const raw of arr) {
    const value = String(raw == null ? '' : raw).trim();
    if (!value || value.length > 512 || seen.has(value)) continue;
    seen.add(value);
    out.push(value);
    if (out.length >= max) break;
  }
  return out;
}

function validHttpUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function createApp(options = {}) {
  const dataDir = ensureDir(options.dataDir);
  const resourcesDir = options.resourcesDir;
  const publicDir = options.publicDir;
  const host = options.host || '127.0.0.1';
  let port = options.port == null ? 3000 : options.port;

  const store = new Store(dataDir);
  store.ensureDefaults();
  store.save();

  const supervisor = new ProcessSupervisor();
  const tor = new TorManager({ dataDir, supervisor });
  const sidecars = new FreeSidecarManager({ dataDir, supervisor });
  const slipnetRunners = new SlipNetRunnerManager({ supervisor, resourcesDir });
  const unblocker = new DpiUnblocker({ dataDir });
  const engine = new EngineManager({
    dataDir,
    resourcesDir,
    binaryPath: engineBinaryPath(),
    xrayBinaryPath: xrayBinaryPath(),
    mihomoBinaryPath: mihomoBinaryPath(),
    hysteriaBinaryPath: hysteriaBinaryPath(),
    gostBinaryPath: gostBinaryPath(),
    torManager: tor,
    sidecarManager: sidecars,
    supervisor,
  });

  const verifyTrafficFn = typeof options.verifyTrafficFn === 'function'
    ? options.verifyTrafficFn
    : verifyProxyTraffic;
  const safeFetchFn = typeof options.safeFetchFn === 'function'
    ? options.safeFetchFn
    : safeFetch;

  // Sayeban 3.0 modular subsystems
  const eventBus = new SayebanEventBus();
  const capabilityRegistry = createCapabilityRegistry(engine);
  const secretVault = new SecretVault(dataDir);
  const blackBox = new NetworkBlackBox(dataDir);
  const strategyRegistry = createStrategyRegistry({ store, engine, tor, sidecars, unblocker });
  const ace = new AceEngine({ store, registry: strategyRegistry, blackBox, eventBus, engine, unblocker });

  const tester = new Tester({
    dataDir,
    resourcesDir,
    binaryPath: engineBinaryPath(),
    xrayBinaryPath: xrayBinaryPath(),
    mihomoBinaryPath: mihomoBinaryPath(),
    store,
    engine,
  });
  tester.on('job', (job) => {
    if (closed) return;
    broadcast('job', job, 0);
    if (job && job.running === false) {
      try {
        const st = store.get();
        const resMap = st.results || {};
        const hist = { ...((st.settings && st.settings.nodeHistory) || {}) };
        let changed = false;
        for (const n of (st.nodes || [])) {
          const r = resMap[n.id];
          if (!r || !r.testedAt) continue;
          const ok = r.status === 'ok' || (typeof r.tcpMs === 'number' && r.tcpMs > 0);
          const ms = r.delayMs || r.tcpMs || null;
          const last = Array.isArray(hist[n.id]) && hist[n.id].length ? hist[n.id][hist[n.id].length - 1] : null;
          if (!last || last.t < r.testedAt) {
            recordNodeStability(hist, n.id, { ok, ms, ts: r.testedAt });
            changed = true;
          }
        }
        if (changed) {
          store.update((s) => { s.settings.nodeHistory = hist; });
        }
      } catch {}
      broadcastState();
    }
  });
  const sshRunner = new SshLiveRunner({ supervisor });

  const chaff = new DecoyChaffGenerator();
  const p2p = new P2PShareManager();
  const initChaff = (store.get().settings && store.get().settings.chaff) || {};
  const initTs = (store.get().settings && store.get().settings.trafficShaping) || {};
  chaff.configure({
    intensity: initChaff.intensity || 'low',
    targets: initChaff.targets,
    enabled: Boolean(initChaff.enabled),
    humanBurst: Boolean(initChaff.humanBurst || initTs.humanBurst),
    stealthSchedule: initTs.stealthSchedule || 'off',
  });
  chaff.on('status', () => { if (!closed) broadcastState(); });
  sidecars.on('state', () => { if (!closed) broadcastState(); });
  unblocker.on('state', () => { if (!closed) broadcastState(); });

  let lastNetworkKey = detectNetworkContext().networkKey;
  let lastNetworkSwitchCheck = 0;

  let failoverFailures = 0;
  function pickBestNode(state, exclude = []) {
    const nodes = (state.nodes || []).filter((n) => !n.quarantine && !exclude.includes(n.id));
    if (!nodes.length) return null;
    const mode = state.settings.autoSelectMode || 'balanced';
    const w = state.settings.rankingWeights || {};
    const scored = nodes.map((n) => {
      const r = state.results[n.id] || {};
      const delay = (engine.delays && engine.delays[n.id]) || r.realDelay || r.tcp || 9999;
      const down = r.download || 0;
      const up = r.upload || 0;
      const jitter = r.jitter || 0;
      const loss = r.loss || 0;
      const tcpOk = r.tcp != null;
      const realOk = r.ok !== false && r.realDelay != null;
      let score = 0;
      if (mode === 'fastest') score = down;
      else if (mode === 'lowest_latency') score = 1e9 / Math.max(1, delay);
      else if (mode === 'most_stable') score = (100 - Math.min(100, jitter)) + (100 - Math.min(100, loss * 10));
      else if (mode === 'gaming') score = 1e9 / Math.max(1, delay) - jitter * 5;
      else if (mode === 'streaming') score = down;
      else {
        const latScore = Math.max(0, 100 - delay / 10);
        const downScore = Math.min(100, down / 50000);
        const upScore = Math.min(100, up / 50000);
        const jitScore = Math.max(0, 100 - jitter);
        const lossScore = Math.max(0, 100 - loss * 10);
        score = latScore * (w.latency || 30) / 100 + downScore * (w.download || 25) / 100 + upScore * (w.upload || 10) / 100 + jitScore * (w.jitter || 15) / 100 + lossScore * (w.loss || 20) / 100;
      }
      const availability = (tcpOk ? 0.5 : 0) + (realOk ? 0.5 : 0);
      score = score * Math.max(0.1, availability);
      return { node: n, score };
    });
    scored.sort((a, b) => b.score - a.score);
    return scored[0].node;
  }

  let lastFailoverCheck = 0;
  let lastMicroFailoverAt = 0;
  let microFailoverBusy = false;

  async function triggerParallelRaceSwitch(reasonLabel = 'micro-failover') {
    if (microFailoverBusy || closed || engine.status !== 'running') return null;
    const st = store.get();
    if (st.selected === 'auto') return null;
    const candidates = (st.nodes || [])
      .filter((n) => !n.quarantine && n.id !== st.selected && !engine.isCircuitOpen(n.id))
      .map((n) => n.id);
    if (!candidates.length) return null;
    microFailoverBusy = true;
    try {
      const winners = await engine.raceBestNodes(st, candidates.slice(0, 3), 1800);
      const chosen = winners[0] ? st.nodes.find((n) => n.id === winners[0].id) : pickBestNode(st, [st.selected]);
      if (!chosen || chosen.id === st.selected) return null;
      const prevNode = st.nodes.find((n) => n.id === st.selected);
      st.selected = chosen.id;
      store.save();
      await engine.selectNode(st, chosen.id).catch(() => {});
      store.addEvent(reasonLabel, `جابه‌جایی سریع از ${prevNode ? prevNode.name : 'سرور قبلی'} به ${chosen.name}${winners[0] ? ` (${winners[0].delay}ms)` : ''}`, { ok: true });
      store.save();
      broadcastState();
      emitNotify({
        kind: reasonLabel,
        title: reasonLabel === 'circuit-breaker' ? 'مدار قطع‌کن هوشمند (Circuit Breaker)' : 'جابه‌جایی بدون قطعی (Micro-Failover)',
        body: `مسیر جدید: «${chosen.name}»`,
        level: 'info',
      });
      return chosen;
    } finally {
      microFailoverBusy = false;
    }
  }

  const failoverTimer = setInterval(async () => {
    if (closed) return;
    const st = store.get();
    const now = Date.now();

    if (now - lastNetworkSwitchCheck >= 15000) {
      lastNetworkSwitchCheck = now;
      const ctxNow = detectNetworkContext();
      if (ctxNow.networkKey && ctxNow.networkKey !== lastNetworkKey) {
        const prevNet = lastNetworkKey;
        lastNetworkKey = ctxNow.networkKey;
        store.addEvent('network-shift', `تغییر شبکه تشخیص داده شد: ${prevNet} -> ${ctxNow.networkKey}`, { ok: true });
        if (st.settings && st.settings.geoIspAutoProfile) {
          const geoRes = applyGeoIspProfileForNetwork(store, ctxNow);
          if (geoRes.applied && engine.status === 'running') {
            restartIfRunning().catch(() => {});
          }
          broadcastState();
        }
        if (st.settings && st.settings.operatorAutoSwitch) {
          const sla = computeOperatorSlaReport(store, ctxNow.networkKey);
          let needRestart = false;
          const prof = st.settings.ispProfiles && st.settings.ispProfiles[ctxNow.networkKey];
          if (prof) {
            st.settings.fragmentEnabled = Boolean(prof.fragmentEnabled);
            st.settings.fragmentPreset = prof.fragmentPreset || 'standard';
            st.settings.fragmentFallbackDelay = prof.fragmentFallbackDelay || '200ms';
            st.settings.recordFragment = Boolean(prof.recordFragment);
            needRestart = true;
          }
          const topNode = sla.nodes && sla.nodes[0];
          if (topNode && topNode.checks > 0 && st.selected !== 'auto' && st.selected !== topNode.id) {
            st.selected = topNode.id;
            if (engine.status === 'running') engine.selectNode(st, topNode.id).catch(() => {});
          }
          store.save();
          if (needRestart && engine.status === 'running') restartIfRunning().catch(() => {});
          broadcastState();
        }
      }
    }

    if (engine.status !== 'running') { failoverFailures = 0; return; }

    // Prune expired guest LAN shares automatically
    if (Array.isArray(st.guestUsers) && st.guestUsers.some((g) => g.expiresAt && g.expiresAt <= now)) {
      st.guestUsers = st.guestUsers.filter((g) => !g.expiresAt || g.expiresAt > now);
      store.save();
      restartIfRunning().catch(() => {});
      broadcastState();
    }

    // Zero-Drop Staggered Probing Micro-Failover on stalled connections
    const stalled = engine.stalledConnectionsCount();
    const stallLimit = Math.max(2, Number(st.settings.stallThreshold) || 3);
    if (st.settings.microFailover && st.selected !== 'auto') {
      if (stalled >= stallLimit && now - lastMicroFailoverAt > 20000) {
        lastMicroFailoverAt = now;
        const switched = await triggerParallelRaceSwitch('micro-failover').catch(() => null);
        if (switched) return;
      }
    }

    // Adaptive Censorship Autopilot escalation ladder on persistent stalls
    const ap = st.settings.autopilot || {};
    if (ap.enabled && stalled >= stallLimit && now - (ap.lastEscalatedAt || 0) >= 45000 && (ap.level || 0) < 4) {
      const resAp = applyAutopilotLevel(store, (ap.level || 0) + 1, { tor, sidecars });
      broadcastState();
      emitNotify({
        kind: 'autopilot',
        title: 'نگهبان خودکار سانسور (Autopilot)',
        body: `ارتقا به سطح ${resAp.level}: ${resAp.stage.nameFa}`,
        level: 'warn',
      });
      if (resAp.needsRestart) restartIfRunning().catch(() => {});
      return;
    }

    if (st.settings.autoFailover && st.selected !== 'auto') {
      const intervalMs = Math.max(10, Number(st.settings.failoverIntervalSec) || 30) * 1000;
      if (now - lastFailoverCheck >= intervalMs) {
        lastFailoverCheck = now;
        const node = st.nodes.find((n) => n.id === st.selected);
        if (node) {
          try {
            const res = await engine.ping(st, node.id);
            const d = res && res[node.id];
            if (typeof d === 'number' && d > 0) { failoverFailures = 0; }
            else {
              failoverFailures += 1;
              if (failoverFailures >= (st.settings.failoverThreshold || 3)) {
                failoverFailures = 0;
                const switched = await triggerParallelRaceSwitch('failover');
                if (!switched && ap.enabled && now - (ap.lastEscalatedAt || 0) >= 45000 && (ap.level || 0) < 4) {
                  const resAp = applyAutopilotLevel(store, (ap.level || 0) + 1, { tor, sidecars });
                  broadcastState();
                  emitNotify({
                    kind: 'autopilot',
                    title: 'نگهبان خودکار سانسور (Autopilot)',
                    body: `ارتقا به سطح ${resAp.level}: ${resAp.stage.nameFa}`,
                    level: 'warn',
                  });
                  if (resAp.needsRestart) restartIfRunning().catch(() => {});
                }
              }
            }
          } catch { /* ignore */ }
        }
      }
    } else {
      failoverFailures = 0;
    }

    // Auto-Healing Watchdog (handles both dead drops and sustained latency spikes)
    await runWatchdogCheck(false).catch(() => {});
  }, 5000);
  if (failoverTimer.unref) failoverTimer.unref();

  let watchdogFailures = 0;
  let lastWatchdogCheck = 0;
  const nicMonitor = new SystemNicMonitor();

  async function runWatchdogCheck(force = false) {
    if (closed) return { status: 'closed' };
    const st = store.get();
    const wd = { ...DEFAULT_WATCHDOG, ...((st.settings && st.settings.watchdog) || {}) };
    if (!force && !wd.enabled) return { status: 'disabled' };
    const now = Date.now();
    const intervalMs = Math.max(10, Number(wd.intervalSec) || 30) * 1000;
    if (!force && now - lastWatchdogCheck < intervalMs) return { status: 'skipped' };
    lastWatchdogCheck = now;

    if (engine.status !== 'running') {
      return { status: 'engine_stopped' };
    }
    const targetId = st.selected && st.selected !== 'auto'
      ? st.selected
      : (engine.activeNodeId || (st.nodes[0] && st.nodes[0].id));
    if (!targetId) return { status: 'no_node' };

    let latency = null;
    try {
      const res = await engine.ping(st, targetId);
      const d = res && res[targetId];
      if (typeof d === 'number' && d > 0) latency = d;
    } catch {}

    const spike = latency !== null && latency > (Number(wd.latencyThresholdMs) || 1800);
    const dead = latency === null;
    let status = 'healthy';
    let healed = false;
    let reason = '';

    if (dead || spike) {
      watchdogFailures += 1;
      status = dead ? 'down' : 'slow';
      reason = dead ? 'بدون پاسخ' : `تاخیر بالا (${latency}ms)`;
      if (wd.autoSwitch && watchdogFailures >= (Number(wd.failureThreshold) || 2)) {
        watchdogFailures = 0;
        const switched = await triggerParallelRaceSwitch('watchdog').catch(() => false);
        healed = Boolean(switched);
        status = healed ? 'healed' : status;
        if (healed) {
          emitNotify({
            kind: 'watchdog',
            title: 'پایشگر سلامت خودکار (Watchdog)',
            body: `جابه‌جایی خودکار انجام شد (${reason})`,
            level: 'info',
          });
        }
      }
    } else {
      watchdogFailures = 0;
      store.addHistorySample(targetId, { realDelay: latency, ok: true });
    }

    const hist = Array.isArray(wd.history) ? wd.history.slice(-19) : [];
    hist.push({ at: now, status, latencyMs: latency, nodeId: targetId, reason });
    store.update((s) => {
      s.settings.watchdog = {
        ...wd,
        lastCheckAt: now,
        lastStatus: status,
        lastLatencyMs: latency,
        lastHealAt: healed ? now : wd.lastHealAt,
        lastHealReason: healed ? reason : wd.lastHealReason,
        healCount: (Number(wd.healCount) || 0) + (healed ? 1 : 0),
        history: hist,
      };
    });
    broadcastState();
    return { status, latencyMs: latency, healed, reason };
  }

  let freeMaintRunning = false;
  async function runFreeFeedMaintenance(force = false) {
    if (closed || freeMaintRunning) return { status: 'busy' };
    const st = store.get();
    const sched = { ...DEFAULT_FREE_FEED_SCHEDULE, ...((st.settings && st.settings.freeFeedSchedule) || {}) };
    if (!force && !sched.enabled) return { status: 'disabled' };
    const now = Date.now();
    const intervalMs = Math.max(15, Number(sched.intervalMin) || 360) * 60 * 1000;
    if (!force && sched.lastRunAt && now - sched.lastRunAt < intervalMs) return { status: 'not_due' };

    freeMaintRunning = true;
    try {
      const customFeeds = Array.isArray(st.settings.customFreeFeeds) ? st.settings.customFreeFeeds : [];
      const allFeeds = [...PUBLIC_FREE_FEEDS, ...customFeeds];
      const chosen = Array.isArray(sched.feedIds) && sched.feedIds.length
        ? allFeeds.filter((f) => sched.feedIds.includes(f.id))
        : allFeeds.slice(0, 2);
      let added = 0;
      const errors = [];
      for (const f of chosen) {
        const subId = f.provider === 'mahsang' ? 'mahsang-free' : `free-${f.provider || f.id}`;
        try {
          const out = await harvestFreeConfigs(store, {
            feeds: [f],
            limit: Math.max(5, Math.min(200, Number(sched.limitPerFeed) || 30)),
            allowUnprobedFallback: true,
            subscriptionId: subId,
            tag: f.provider || f.id,
          });
          added += Number(out.added || 0);
        } catch (err) {
          errors.push({ id: f.id, error: err.message });
        }
      }
      const removedDup = sched.dedupe ? store.removeNodesByFilter({ scope: 'duplicates' }) : 0;
      const removedDead = sched.pruneDead ? store.removeNodesByFilter({ scope: 'dead' }) : 0;
      const freeSubIds = chosen.map((f) => (f.provider === 'mahsang' ? 'mahsang-free' : `free-${f.provider || f.id}`));
      const removedTopN = Number(sched.keepTopN) > 0 ? applyTopNKeepFilter(store, sched.keepTopN, freeSubIds) : 0;
      const summary = { at: Date.now(), feeds: chosen.length, added, removedDup, removedDead, removedTopN, errors };
      store.update((s) => {
        s.settings.freeFeedSchedule = { ...sched, lastRunAt: summary.at, lastSummary: summary };
      });
      store.addEvent('free-feed', `به‌روزرسانی زمان‌بندی‌شده: +${added} جدید / -${removedDup + removedDead + removedTopN} هرس‌شده`, { ok: true });
      store.save();
      await restartIfRunning().catch(() => {});
      broadcastState();
      return { status: 'done', summary };
    } finally {
      freeMaintRunning = false;
    }
  }

  const autoUpdateTimer = setInterval(async () => {
    if (closed) return;
    const st = store.get();
    const now = Date.now();
    for (const sub of [...(st.subscriptions || [])]) {
      if (!sub.autoUpdateMin || sub.autoUpdateMin <= 0) continue;
      if (sub.updatedAt && now - sub.updatedAt < sub.autoUpdateMin * 60 * 1000) continue;
      try {
        const fetched = await fetchSubscription(sub.url, sub.mirrorUrls || []);
        const result = upsertSubscription({ existingId: sub.id, url: sub.url, content: fetched.text, headers: fetched.headers });
        const warning = await restartIfRunning();
        broadcastState();
        store.addEvent('subscription', `اشتراک «${result.sub.name}» به‌صورت خودکار بروزرسانی شد`, { ok: true });
        store.save();
        if (warning) store.addEvent('subscription', warning, { ok: false });
      } catch (err) {
        sub.lastError = err.message;
        sub.lastStatus = 'error';
        store.save();
        broadcastState();
      }
    }
    await runFreeFeedMaintenance(false).catch(() => {});
  }, 60000);
  if (autoUpdateTimer.unref) autoUpdateTimer.unref();

  const quarantineRecoveryTimer = setInterval(async () => {
    if (closed) return;
    const st = store.get();
    const quarantined = (st.nodes || []).filter((n) => n.quarantine);
    if (!quarantined.length) return;
    let recovered = 0;
    for (const n of quarantined.slice(0, 5)) {
      try {
        const res = await tester.tcpTest(n.host, n.port, 3500);
        if (res.ok) {
          n.quarantine = false;
          const r = store.getResult(n.id);
          r.tcp = res.ms;
          r.tcpAt = Date.now();
          recovered += 1;
        }
      } catch {}
    }
    if (recovered > 0) {
      store.addEvent('recovery', `${recovered} کانفیگ قرنطینه‌شده با موفقیت بازیابی شد`, { ok: true });
      store.save();
      broadcastState();
    }
  }, 5 * 60 * 1000);
  if (quarantineRecoveryTimer.unref) quarantineRecoveryTimer.unref();

  let benchmarkRunning = false;
  async function runScheduledBenchmark(force = false) {
    if (benchmarkRunning || closed) return null;
    const st = store.get();
    const hb = (st.settings && st.settings.healthBenchmark) || {};
    if (!force && !hb.enabled) return null;
    const intervalMs = Math.max(5, Number(hb.intervalMin || 15)) * 60 * 1000;
    if (!force && hb.lastRunAt && (Date.now() - hb.lastRunAt) < intervalMs) return null;
    const nodes = (st.nodes || []).filter((n) => !n.quarantine).slice(0, 8);
    if (!nodes.length) return null;
    benchmarkRunning = true;
    try {
      const results = [];
      for (const n of nodes) {
        const res = await tester.offlineTestNode(n, { realDelay: false, timeoutMs: 3000 });
        const r = store.getResult(n.id);
        r.tcp = res.tcp;
        r.tcpAt = Date.now();
        results.push({ id: n.id, name: n.name, ok: res.ok, tcp: res.tcp, tlsMs: res.tlsMs });
      }
      const reachable = results.filter((x) => x.ok);
      reachable.sort((a, b) => (a.tcp || 9999) - (b.tcp || 9999));
      const best = reachable[0] || null;
      const summary = {
        at: Date.now(),
        total: results.length,
        reachable: reachable.length,
        bestId: best ? best.id : null,
        bestName: best ? best.name : null,
        bestMs: best ? best.tcp : null,
        results,
      };
      store.update((s) => {
        s.settings.healthBenchmark = { ...(s.settings.healthBenchmark || {}), lastRunAt: summary.at, lastSummary: summary };
      });
      if (hb.webhookSummary && st.settings.webhooks && st.settings.webhooks.enabled && st.settings.webhooks.url) {
        sendWebhookNotification(st.settings.webhooks.url, { event: 'health_benchmark', summary }).catch(() => {});
      }
      broadcastState();
      return summary;
    } finally {
      benchmarkRunning = false;
    }
  }
  const healthBenchmarkTimer = setInterval(() => {
    runScheduledBenchmark(false).catch(() => {});
  }, 60 * 1000);
  if (healthBenchmarkTimer.unref) healthBenchmarkTimer.unref();

  let freeHealthRunning = false;
  async function runScheduledFreeHealth(force = false) {
    if (freeHealthRunning) return null;
    const st = store.get();
    const cfg = (st.settings && st.settings.freeHealthMonitor) || {};
    if (!force) {
      if (!cfg.enabled) return null;
      const intervalMs = Math.max(15, Number(cfg.intervalMinutes) || 180) * 60 * 1000;
      if (Date.now() - Number(cfg.lastRunAt || 0) < intervalMs) return null;
    }
    freeHealthRunning = true;
    try {
      const summary = await runFreeHealthSweep(store, {
        action: cfg.action === 'delete' ? 'delete' : 'quarantine',
      });
      broadcastState();
      return summary;
    } finally {
      freeHealthRunning = false;
    }
  }
  const freeHealthMonitorTimer = setInterval(() => {
    runScheduledFreeHealth(false).catch(() => {});
  }, 60 * 1000);
  if (freeHealthMonitorTimer.unref) freeHealthMonitorTimer.unref();

  let lastDnsLeak = null;
  let lastAdvPing = null;
  let admin = false;
  let recoveredFromCrash = false;
  let closed = false;

  isAdmin().then((v) => {
    admin = v;
  }).catch(() => {});

  /* ----------------------------- public state ----------------------------- */

  let installer = { running: false, kind: null, message: '', error: null, finishedAt: null };

  let coreSwitching = null;
  let autoSelectedCore = null;

  function getInstalledCoresMap() {
    return {
      'sing-box': fs.existsSync(engine.binaryPath),
      xray: fs.existsSync(engine.xrayBinaryPath),
      mihomo: fs.existsSync(engine.mihomoBinaryPath),
      hysteria: fs.existsSync(engine.hysteriaBinaryPath),
      gost: fs.existsSync(engine.gostBinaryPath),
    };
  }

  function getCoreVersionDetailsMap() {
    return {
      'sing-box': detectBinaryVersion('sing-box', engine.binaryPath),
      xray: detectBinaryVersion('xray', engine.xrayBinaryPath),
      mihomo: detectBinaryVersion('mihomo', engine.mihomoBinaryPath),
      hysteria: detectBinaryVersion('hysteria', engine.hysteriaBinaryPath),
      gost: detectBinaryVersion('gost', engine.gostBinaryPath),
    };
  }

  function getCoreVersionsMap() {
    const details = getCoreVersionDetailsMap();
    return {
      'sing-box': details['sing-box'].version,
      xray: details.xray.version,
      mihomo: details.mihomo.version,
      hysteria: details.hysteria.version,
      gost: details.gost.version,
    };
  }

  function buildCoreState(rawState) {
    const rawSettings = (rawState && rawState.settings) || {};
    const validCores = ['sing-box', 'xray', 'mihomo', 'hysteria', 'gost'];
    const preferredCore = validCores.includes(rawSettings.coreType) ? rawSettings.coreType : 'sing-box';
    const coreSelectionMode = ['auto', 'manual', 'ask'].includes(rawSettings.coreSelectionMode)
      ? rawSettings.coreSelectionMode
      : 'auto';
    const installedCores = getInstalledCoresMap();
    const coreVersionDetails = getCoreVersionDetailsMap();
    const coreVersions = {
      'sing-box': coreVersionDetails['sing-box'].version,
      xray: coreVersionDetails.xray.version,
      mihomo: coreVersionDetails.mihomo.version,
      hysteria: coreVersionDetails.hysteria.version,
      gost: coreVersionDetails.gost.version,
    };
    const nodes = (rawState && rawState.nodes) || [];
    const selectedNode = nodes.find((n) => n && n.id === rawState.selected) || null;
    const analysis = selectedNode
      ? analyzeConfigCompatibility(selectedNode, {
        installedCores,
        coreVersions,
        preferredCore,
        mode: rawSettings.mode || 'system',
      })
      : null;

    const engStatus = engine.status || 'stopped';
    const isRunning = engStatus === 'running';
    const isStarting = engStatus === 'starting';
    const runningCore = (isRunning || isStarting) ? (engine.coreType || preferredCore) : null;
    const recommendedCore = analysis && analysis.recommendedCore ? analysis.recommendedCore : preferredCore;
    const selectedCore = coreSelectionMode === 'auto'
      ? (autoSelectedCore || (analysis && analysis.recommendedCore) || preferredCore)
      : preferredCore;
    const activeCore = runningCore || selectedCore;
    const coreVersion = coreVersions[activeCore] || null;
    const connectionState = coreSwitching
      ? 'switching'
      : (isRunning ? 'connected' : (isStarting ? 'connecting' : (engStatus === 'error' ? 'error' : 'stopped')));

    return {
      preferredCore,
      autoSelectedCore: coreSelectionMode === 'auto' ? autoSelectedCore : null,
      coreSelectionMode,
      selectedCore,
      recommendedCore,
      activeCore,
      runningCore,
      coreVersion,
      readinessStage: engine.readinessStage || 'stopped',
      connectionState,
      switching: coreSwitching ? { ...coreSwitching } : null,
      installedCores,
      coreVersions,
      coreVersionDetails,
      selectedNodeCompatibility: analysis,
    };
  }

  function maskNodeSecrets(node) {
    if (!node || typeof node !== 'object') return node;
    const out = { ...node };
    let hasSecret = false;
    if (out.outbound && typeof out.outbound === 'object') {
      const ob = { ...out.outbound };
      for (const field of ['uuid', 'password', 'private_key', 'preshared_key', 'auth_str', 'token', 'secret', 'user']) {
        if (ob[field]) {
          ob[field] = '';
          hasSecret = true;
        }
      }
      if (ob.tls && ob.tls.reality && ob.tls.reality.short_id) {
        ob.tls = { ...ob.tls, reality: { ...ob.tls.reality, short_id: '' } };
        hasSecret = true;
      }
      out.outbound = ob;
    }
    if (out.raw) {
      out.raw = '';
      hasSecret = true;
    }
    if (out.ovpnConfig) {
      out.ovpnConfig = '';
      hasSecret = true;
    }
    if (hasSecret) {
      out.hasSecret = true;
      out.secretMasked = true;
    }
    return out;
  }

  function publicState({ masked = false } = {}) {
    const rawState = store.get();
    const rawSettings = rawState.settings || {};
    const safeLock = rawSettings.securityLock || {};
    const rawWarp = rawSettings.warp || {};
    const rawWarp2 = rawSettings.warpInWarp || {};
    const rawTg = rawSettings.telegramDeadDrop || {};
    const rawIcmp = rawSettings.icmp || {};
    const shouldMaskNodes = Boolean(masked || safeLock.maskSensitive);
    const safeSettings = {
      ...rawSettings,
      coreSelectionMode: ['auto', 'manual', 'ask'].includes(rawSettings.coreSelectionMode) ? rawSettings.coreSelectionMode : 'auto',
      authPass: '',
      hasAuthPass: Boolean(rawSettings.authPass),
      warp: {
        ...rawWarp,
        privateKey: '',
        hasPrivateKey: Boolean(rawWarp.privateKey),
      },
      warpInWarp: {
        ...rawWarp2,
        innerPrivateKey: '',
        hasInnerPrivateKey: Boolean(rawWarp2.innerPrivateKey),
      },
      telegramDeadDrop: {
        ...rawTg,
        botToken: '',
        hasBotToken: Boolean(rawTg.botToken),
      },
      icmp: {
        ...rawIcmp,
        password: '',
        hasPassword: Boolean(rawIcmp.password),
      },
      securityLock: {
        enabled: Boolean(safeLock.enabled && safeLock.pinHash),
        maskSensitive: Boolean(safeLock.maskSensitive),
      },
    };
    const safeSubscriptions = (rawState.subscriptions || []).map((sub) => {
      if (!sub || typeof sub !== 'object') return sub;
      const maskedUrl = typeof sub.url === 'string' ? redactSecrets(sub.url) : sub.url;
      return {
        ...sub,
        url: maskedUrl,
        hasSecretUrl: Boolean(typeof sub.url === 'string' && maskedUrl !== sub.url),
      };
    });
    const safeNodes = shouldMaskNodes
      ? (rawState.nodes || []).map((n) => maskNodeSecrets(n))
      : rawState.nodes;
    const coreState = buildCoreState(rawState);
    const now = Date.now();
    const activeGuests = (rawState.guestUsers || []).filter((g) => g && (!g.expiresAt || g.expiresAt > now));
    return {
      nodes: safeNodes,
      subscriptions: safeSubscriptions,
      selected: rawState.selected,
      routingMode: rawState.routingMode,
      settings: safeSettings,
      coreState,
      rules: rawState.rules,
      results: rawState.results,
      profiles: rawState.profiles || [],
      cleanIpPool: rawState.cleanIpPool || {},
      guestUsers: activeGuests,
      network: detectNetworkContext(),
      chaff: chaff.status(),
      canaryLatest: (rawState.canaryTimeline && rawState.canaryTimeline.length) ? rawState.canaryTimeline[rawState.canaryTimeline.length - 1] : null,
      canaryCount: (rawState.canaryTimeline || []).length,
      p2pSessions: p2p.listSessions(),
      operatorSlaSummary: computeOperatorSlaReport(store),
      timelineCount: (rawState.timeline || []).length,
      engine: engine.statusInfo(),
      unblocker: unblocker.statusInfo(),
      vault: getVaultStatus(dataDir),
      tor: tor.statusInfo(),
      sidecars: sidecars.statusInfo(),
      sidecarInstallers: Object.keys(SIDECAR_INSTALLERS),
      torBridgePresets: Object.values(TOR_BRIDGE_PRESETS).map((p) => ({ id: p.id, nameFa: p.nameFa, nameEn: p.nameEn })),
      autopilotStages: AUTOPILOT_STAGES,
      freeFeedsCount: PUBLIC_FREE_FEEDS.length,
      installer,
      v3: {
        ace: { phase: ace.phase, running: ace.running, activeStrategyId: ace.activeStrategyId, lastReasonFa: ace.lastReasonFa, lastVerify: ace.lastVerify },
        capabilities: capabilityRegistry.listCapabilities(),
        blackBoxCount: blackBox.events.length,
        vault: secretVault.status(),
        supervisorCount: supervisor.list().length,
      },
      app: {
        name: 'Sayeban',
        version: options.version || APP_VERSION,
        platform: process.platform,
        arch: process.arch,
        capabilities: capabilities(),
        isAdmin: admin,
        recoveredFromCrash,
        dataDir,
      },
    };
  }

  /* ------------------------------- SSE clients ---------------------------- */

  const sseClients = new Set();
  const debounceTimers = new Map();

  function sseWrite(res, event, data) {
    try {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    } catch {
      // client gone
    }
  }

  function sendToAll(event, data) {
    for (const res of sseClients) sseWrite(res, event, data);
  }

  function broadcast(event, data, delay = 0) {
    if (closed) return;
    if (!delay) {
      sendToAll(event, data);
      return;
    }
    if (debounceTimers.has(event)) return;
    debounceTimers.set(event, setTimeout(() => {
      debounceTimers.delete(event);
      if (!closed) sendToAll(event, data);
    }, delay));
  }

  function broadcastState() {
    const snap = publicState();
    broadcast('state', snap, 60);
    if (typeof options.onStateChanged === 'function') {
      try { options.onStateChanged(snap); } catch {}
    }
  }

  const lastSubAlertAt = new Map();
  function emitNotify(payload) {
    if (!payload || closed) return;
    const st = store.get();
    if (st.settings && st.settings.desktopNotifications === false) return;
    const item = { id: randomId(8), at: Date.now(), level: 'info', ...payload };
    broadcast('notify', item, 0);
    if (typeof options.onNotify === 'function') {
      try { options.onNotify(item); } catch {}
    }
  }

  function checkSubscriptionAlerts(subs = []) {
    const now = Date.now();
    for (const sub of subs) {
      if (!sub || !sub.usage) continue;
      const last = lastSubAlertAt.get(sub.id) || 0;
      if (now - last < 6 * 60 * 60 * 1000) continue;
      const u = sub.usage;
      const total = Number(u.total || 0);
      const used = Number(u.upload || 0) + Number(u.download || 0);
      if (total > 0 && used / total >= 0.85) {
        const pctLeft = Math.max(0, Math.round(((total - used) / total) * 100));
        lastSubAlertAt.set(sub.id, now);
        emitNotify({
          kind: 'quota',
          title: `هشدار حجم اشتراک «${sub.name}»`,
          body: `تنها ${pctLeft}% از حجم اشتراک شما باقی مانده است.`,
          level: 'warn',
        });
        continue;
      }
      if (u.expire && Number(u.expire) > 0) {
        const msLeft = Number(u.expire) * 1000 - now;
        if (msLeft > 0 && msLeft <= 3 * 24 * 60 * 60 * 1000) {
          const days = Math.max(1, Math.ceil(msLeft / (24 * 60 * 60 * 1000)));
          lastSubAlertAt.set(sub.id, now);
          emitNotify({
            kind: 'expiry',
            title: `نزدیک به انقضای «${sub.name}»`,
            body: `کمتر از ${days} روز تا پایان اعتبار اشتراک باقی مانده است.`,
            level: 'warn',
          });
        }
      }
    }
  }

  function pushNotification(title, body, level = 'info') {
    const entry = {
      id: randomId('ntf'),
      title: String(title || '').slice(0, 120),
      body: String(body || '').slice(0, 320),
      level: ['info', 'ok', 'warn', 'bad'].includes(level) ? level : 'info',
      ts: Date.now(),
    };
    store.update((s) => {
      const cur = Array.isArray(s.settings.notifications) ? s.settings.notifications : [];
      s.settings.notifications = [entry, ...cur].slice(0, 40);
    });
    if (typeof options.onNotify === 'function') {
      try { options.onNotify(entry); } catch {}
    }
    broadcast('notification', entry, 0);
    return entry;
  }

  let prevDownTotal = 0;
  let prevUpTotal = 0;
  let lastUsageSaveAt = 0;

  engine.on('state', () => {
    if (engine.status !== 'running') {
      prevDownTotal = 0;
      prevUpTotal = 0;
    }
    broadcastState();
  });
  engine.on('connections', () => broadcast('connections', { active: engine.activeList() }, 40));
  engine.on('traffic', (data) => {
    broadcast('traffic', data, 40);
    try {
      const curDown = Number(data && data.downloadTotal) || 0;
      const curUp = Number(data && data.uploadTotal) || 0;
      const downDelta = curDown >= prevDownTotal ? curDown - prevDownTotal : 0;
      const upDelta = curUp >= prevUpTotal ? curUp - prevUpTotal : 0;
      prevDownTotal = curDown;
      prevUpTotal = curUp;
      const nowTs = Date.now();
      if ((downDelta > 0 || upDelta > 0) && nowTs - lastUsageSaveAt >= 15000) {
        lastUsageSaveAt = nowTs;
        const st = store.get();
        const activeNode = (st.nodes || []).find((n) => n.id === st.selected);
        const activeList = engine.activeList ? engine.activeList() : [];
        const topApp = (activeList[0] && (activeList[0].process || activeList[0].processPath)) || '';
        const updated = recordUsageSample(st.settings && st.settings.usageStats, {
          downDelta,
          upDelta,
          app: topApp ? path.basename(String(topApp)) : '',
          nodeName: activeNode ? activeNode.name : String(st.selected || ''),
          country: activeNode ? (activeNode.country || '') : '',
          ts: nowTs,
        });
        store.update((s) => { s.settings.usageStats = updated; });
      }
    } catch {}
  });
  engine.on('history', (item) => broadcast('history:add', item));
  engine.on('history-cleared', () => broadcast('history-cleared', {}));
  engine.on('circuit-open', ({ nodeId, reason }) => {
    const st = store.get();
    const n = st.nodes.find((x) => x.id === nodeId);
    store.addEvent('circuit-breaker', `مدار قطع‌کن برای «${n ? n.name : nodeId}» فعال شد (${reason})`, { ok: false });
    pushNotification('مدار قطع‌کن فعال شد', `سرور «${n ? n.name : nodeId}» به‌علت ${reason} موقتاً خارج شد.`, 'warn');
    store.save();
    if (st.selected === nodeId && (st.settings.autoFailover || st.settings.microFailover)) {
      triggerParallelRaceSwitch('circuit-breaker').catch(() => {});
    }
  });
  tor.on('state', () => broadcastState());

  const heartbeat = setInterval(() => {
    for (const res of sseClients) {
      try {
        res.write(': ping\n\n');
      } catch {
        // ignore
      }
    }
  }, 20000);
  if (heartbeat.unref) heartbeat.unref();

  /* ------------------------------- helpers -------------------------------- */

  function sendJson(res, status, payload) {
    const body = JSON.stringify(payload);
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(body),
      'Cache-Control': 'no-store',
    });
    res.end(body);
  }

  function readBody(req, limit = 3 * 1024 * 1024) {
    return new Promise((resolve, reject) => {
      let size = 0;
      const chunks = [];
      req.on('data', (chunk) => {
        size += chunk.length;
        if (size > limit) {
          reject(new Error('حجم درخواست بیش از حد مجاز است'));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        if (!chunks.length) {
          resolve({});
          return;
        }
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        } catch {
          reject(new Error('بدنه درخواست JSON معتبر نیست'));
        }
      });
      req.on('error', reject);
    });
  }

  function httpError(res, status, message) {
    sendJson(res, status, { ok: false, error: redactSecrets(String(message || '')) });
  }

  async function connectWithCorePipeline({
    confirmCoreSwitch = false,
    targetCore = null,
    verifyTraffic = true,
    source = 'manual',
    keepExistingSystemProxy = false,
  } = {}) {
    const curSt = store.get();
    const activeNode = (curSt.nodes || []).find((n) => n.id === curSt.selected);
    const installedCores = getInstalledCoresMap();
    const coreVersions = getCoreVersionsMap();
    const preferredCore = (curSt.settings && curSt.settings.coreType) || 'sing-box';
    const selectionMode = ['auto', 'manual', 'ask'].includes(curSt.settings && curSt.settings.coreSelectionMode)
      ? curSt.settings.coreSelectionMode
      : 'auto';

    let analysis = null;
    let candidates = [preferredCore];
    let compatibilityWarning = null;

    if (activeNode) {
      analysis = annotateNodeCoreMeta(activeNode, {
        installedCores,
        coreVersions,
        preferredCore,
        mode: (curSt.settings && curSt.settings.mode) || 'system',
      });
      store.save();

      const compatInstalled = analysis.compatibleCores.filter((c) => c.installed).map((c) => c.id);
      const prefCompatible = analysis.compatibleCores.some((c) => c.id === preferredCore);

      if (selectionMode === 'auto') {
        if (analysis.status === 'unsupported' || analysis.status === 'invalid') {
          return {
            ok: false,
            status: 400,
            error: analysis.reason || 'هیچ هسته‌ای با این کانفیگ سازگار نیست.',
            analysis,
          };
        }
        if (!compatInstalled.length) {
          return {
            ok: false,
            status: 400,
            error: analysis.reason || 'هسته سازگار با این کانفیگ نصب نیست.',
            analysis,
          };
        }
        candidates = compatInstalled;
      } else if (selectionMode === 'ask') {
        if (source === 'manual' && analysis.recommendedCore && analysis.recommendedCore !== preferredCore && !confirmCoreSwitch) {
          const recInstalled = Boolean(installedCores[analysis.recommendedCore]);
          return {
            ok: false,
            status: 409,
            conflict: {
              ok: false,
              needsCoreSwitchConfirmation: true,
              currentCore: preferredCore,
              recommendedCore: analysis.recommendedCore,
              recommendedInstalled: recInstalled,
              compatibilityStatus: analysis.status,
              reason: analysis.reason || `برای این کانفیگ هسته ${analysis.recommendedCore} پیشنهاد می‌شود.`,
              analysis,
              error: analysis.reason || `برای این کانفیگ هسته ${analysis.recommendedCore} پیشنهاد می‌شود.`,
            },
          };
        }
        if (confirmCoreSwitch && compatInstalled.length) {
          const chosen = targetCore && compatInstalled.includes(targetCore) ? targetCore : compatInstalled[0];
          candidates = [chosen, ...compatInstalled.filter((id) => id !== chosen)];
        } else if (!prefCompatible && source !== 'manual' && compatInstalled.length) {
          // For background reconnect/autoConnect in ask mode, do not silently switch away from user preference.
          candidates = [preferredCore];
          compatibilityWarning = analysis.reason;
        }
      } else if (selectionMode === 'manual' && !prefCompatible) {
        // Never override manual core selection.
        compatibilityWarning = analysis.reason;
      }
    }

    const testUrl = (curSt.settings && curSt.settings.testUrl) || 'https://cp.cloudflare.com/generate_204';
    let lastErr = null;
    let startedCore = null;
    let verifiedTraffic = null;
    const attempts = [];

    for (const coreId of candidates) {
      const prevCore = engine.status === 'running' ? engine.coreType : preferredCore;
      try {
        if (coreId !== prevCore || engine.status === 'running') {
          coreSwitching = coreId !== prevCore ? { from: prevCore, to: coreId } : null;
          if (coreSwitching) broadcastState();
          if (engine.status === 'running' || engine.status === 'starting') {
            await engine.stop({ keepSystemProxy: Boolean(keepExistingSystemProxy && coreId === prevCore) });
          }
        }
        const startState = {
          ...curSt,
          settings: { ...(curSt.settings || {}), coreType: coreId },
        };
        await engine.start(startState, {
          keepExistingSystemProxy: Boolean(keepExistingSystemProxy && coreId === prevCore),
        });

        if (verifyTraffic && engine.mixedPort) {
          const ver = await verifyTrafficFn(engine.mixedPort, testUrl, 6000);
          verifiedTraffic = ver;
          if (!ver || !ver.ok) {
            const failMsg = (ver && ver.error) || 'عبور واقعی ترافیک از پروکسی تأیید نشد.';
            engine.readinessStage = 'failed';
            await engine.stop().catch(() => {});
            const err = new Error(failMsg);
            attempts.push({ coreId, ok: false, stage: 'traffic_verify', error: failMsg });
            lastErr = err;
            if (activeNode) {
              activeNode.coreMeta = {
                ...(activeNode.coreMeta || {}),
                lastTestedCore: coreId,
                lastTestResult: `traffic_verify_failed: ${failMsg}`,
                updatedAt: Date.now(),
              };
              store.save();
            }
            continue;
          }
          engine.readinessStage = 'traffic_verified';
        }

        startedCore = coreId;
        attempts.push({ coreId, ok: true, stage: verifyTraffic ? 'traffic_verified' : engine.readinessStage });
        if (selectionMode === 'auto') {
          // Keep user's preferred coreType intact; record auto-selected core separately.
          autoSelectedCore = coreId;
        } else {
          autoSelectedCore = null;
          if (confirmCoreSwitch && coreId !== preferredCore) {
            store.update((s) => { s.settings.coreType = coreId; });
          }
        }
        if (activeNode) {
          activeNode.coreMeta = {
            ...(activeNode.coreMeta || {}),
            lastSuccessfulCore: coreId,
            lastSuccessfulCoreVersion: coreVersions[coreId] || null,
            lastTestedCore: coreId,
            lastTestResult: 'ok',
            updatedAt: Date.now(),
          };
          store.save();
        }
        break;
      } catch (err) {
        lastErr = err;
        attempts.push({ coreId, ok: false, stage: 'start', error: err.userMessage || err.message });
        if (activeNode) {
          activeNode.coreMeta = {
            ...(activeNode.coreMeta || {}),
            lastTestedCore: coreId,
            lastTestResult: `failed: ${err.message}`,
            updatedAt: Date.now(),
          };
          store.save();
        }
      } finally {
        coreSwitching = null;
      }
    }

    if (!startedCore) {
      autoSelectedCore = null;
      return {
        ok: false,
        status: 400,
        error: (lastErr && (lastErr.userMessage || lastErr.message)) || 'اتصال ناموفق بود',
        analysis,
        attempts,
        verifiedTraffic,
      };
    }

    return {
      ok: true,
      activeCore: startedCore,
      analysis,
      compatibilityWarning,
      verifiedTraffic,
      attempts,
    };
  }

  async function restartIfRunning() {
    if (engine.status !== 'running' && engine.status !== 'starting') return null;
    try {
      const result = await connectWithCorePipeline({
        verifyTraffic: true,
        source: 'restart',
        keepExistingSystemProxy: engine.mode === 'system',
      });
      if (!result.ok) {
        return result.error || (result.conflict && result.conflict.error) || 'راه‌اندازی مجدد ناموفق بود';
      }
      return null;
    } catch (err) {
      return err.userMessage || err.message;
    }
  }

  async function fetchSubscription(url, mirrorUrls = []) {
    const mirrors = Array.isArray(mirrorUrls) ? mirrorUrls.filter(Boolean) : [];
    const isDnsTxt = String(url || '').startsWith('dns-txt://');
    if (!isDnsTxt && !validHttpUrl(url) && !mirrors.length) {
      throw new Error('آدرس اشتراک باید با http:// یا https:// شروع شود');
    }
    if (!isDnsTxt && validHttpUrl(url)) {
      try {
        const res = await safeFetchFn(url, {
          method: 'GET',
          headers: {
            'User-Agent': 'v2rayNG/1.9.0',
            Accept: '*/*',
          },
        }, {
          maxRedirects: 4,
          timeoutMs: 20000,
          maxBytes: 5 * 1024 * 1024,
        });
        if (!res.ok) throw new Error(`سرور اشتراک پاسخ ${res.status} داد`);
        const buf = Buffer.from(await res.arrayBuffer());
        const titleHeader = res.headers.get('profile-title') || '';
        let title = '';
        if (titleHeader) {
          title = titleHeader.toLowerCase().startsWith('base64:') ? decodeBase64(titleHeader.slice(7)) : titleHeader;
        }
        return { text: buf.toString('utf8'), title: title.trim(), headers: res.headers };
      } catch (err) {
        if (!mirrors.length) throw new Error(`دریافت اشتراک ناموفق بود: ${redactSecrets(err.message)}`);
      }
    }
    const resMirror = await fetchSubscriptionWithMirrors([url, ...mirrors]);
    return { text: resMirror.text, title: '', headers: null, via: resMirror.via, source: resMirror.source };
  }

  function parseSubscriptionUsage(headers) {
    const raw = headers && typeof headers.get === 'function' ? (headers.get('subscription-userinfo') || '') : (headers && headers['subscription-userinfo']) || '';
    if (!raw) return null;
    const out = {};
    for (const part of String(raw).split(';')) {
      const [k, v] = part.trim().split('=');
      if (!k) continue;
      const n = Number(v);
      if (Number.isFinite(n)) out[k.trim()] = n;
    }
    return Object.keys(out).length ? out : null;
  }

  function upsertSubscription({ existingId, url, name, content, title, headers }) {
    const state = store.get();
    const parsed = parseSubscriptionContent(content);
    if (!parsed.nodes.length) {
      throw new Error(parsed.errors[0] || 'در این اشتراک هیچ کانفیگ معتبری پیدا نشد');
    }
    let sub = existingId ? state.subscriptions.find((s) => s.id === existingId) : null;
    if (!sub && existingId) throw new Error('اشتراک پیدا نشد');
    let oldSnapshot = [];
    if (sub) {
      oldSnapshot = state.nodes.filter((n) => n.subscriptionId === sub.id).map((n) => ({ id: n.id, name: n.name, key: n.key }));
      const oldIds = new Set(oldSnapshot.map((n) => n.id));
      for (const id of oldIds) {
        if (state.selected === id) state.selected = 'auto';
      }
      state.nodes = state.nodes.filter((n) => n.subscriptionId !== sub.id);
      sub.url = url || sub.url;
      sub.name = String(name || title || sub.name || 'اشتراک').slice(0, 80) || 'اشتراک';
    } else {
      sub = {
        id: require('crypto').randomUUID().replace(/-/g, '').slice(0, 10),
        name: String(name || title || (url ? new URL(url).hostname : 'اشتراک')).slice(0, 80) || 'اشتراک',
        url: url || '',
        nodeIds: [],
        count: 0,
        updatedAt: null,
        lastError: null,
      };
      state.subscriptions.push(sub);
    }
    const added = store.addNodes(parsed.nodes, { subscriptionId: sub.id });
    sub.nodeIds = added.map((n) => n.id);
    sub.count = added.length;
    sub.updatedAt = Date.now();
    sub.lastError = null;
    sub.lastStatus = 'ok';
    const newKeys = new Set(added.map((n) => n.key));
    const oldKeySet = new Set(oldSnapshot.map((n) => n.key));
    const changedItems = [];
    const usedNew = new Set();
    const usedOld = new Set();
    for (const o of oldSnapshot) {
      if (newKeys.has(o.key)) continue;
      const cand = added.find((n) => !usedNew.has(n.id) && !oldKeySet.has(n.key) && n.name === o.name);
      if (cand) {
        changedItems.push({ name: o.name, from: o.key, to: cand.key });
        usedNew.add(cand.id);
        usedOld.add(o);
      }
    }
    const addedItems = added.filter((n) => !oldKeySet.has(n.key) && !usedNew.has(n.id)).map((n) => ({ id: n.id, name: n.name }));
    const removedItems = oldSnapshot.filter((o) => !newKeys.has(o.key) && !usedOld.has(o)).map((n) => ({ name: n.name }));
    const unchangedCount = added.filter((n) => oldKeySet.has(n.key)).length;
    sub.lastDiff = {
      at: Date.now(),
      added: addedItems,
      removed: removedItems,
      changed: changedItems,
      unchanged: unchangedCount,
    };
    sub.snapshot = added.map((n) => ({ name: n.name, key: n.key }));
    const usage = parseSubscriptionUsage(headers);
    if (usage) sub.usage = usage;
    const auto = store.get().settings;
    if ((auto.autoTestAfterImport || auto.autoTestAfterUpdate) && added.length) {
      tester.startJob({ type: 'tcp', ids: added.map((n) => n.id), options: {} }).catch(() => {});
    }
    store.save();
    checkSubscriptionAlerts([sub]);
    return { sub, count: added.length, errors: parsed.errors };
  }

  /* -------------------------------- routes -------------------------------- */

  const handleV3 = createV3Router({
    store,
    engine,
    tor,
    sidecars,
    unblocker,
    ace,
    registry: strategyRegistry,
    capabilities: capabilityRegistry,
    blackBox,
    vault: secretVault,
    tester,
    resourcesDir,
    dataDir,
    host,
    sendJson,
    httpError,
    readBody,
    broadcastState,
    restartIfRunning,
    publicState,
    pushNotification: (...args) => { if (typeof pushNotification === 'function') pushNotification(...args); },
    installers: { installEngine, installXray, installMihomo, installTor, installSidecar },
    slipnetRunners,
    nicMonitor,
    runFreeFeedMaintenance,
    runWatchdogCheck,
  });

  async function handleApi(req, res, url, segments) {
    const method = req.method || 'GET';
    const [, resource, ...rest] = segments;

    const v3Handled = await handleV3(req, res, url, segments);
    if (v3Handled !== false) return;

    if (resource === 'state' && method === 'GET') {
      const masked = url.searchParams.get('masked') === '1' || url.searchParams.get('masked') === 'true';
      sendJson(res, 200, { ok: true, state: publicState({ masked }) });
      return;
    }

    if (resource === 'logs' && method === 'GET') {
      const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 500, 1), 1500);
      const offset = Math.max(Number(url.searchParams.get('offset')) || 0, 0);
      sendJson(res, 200, {
        ok: true,
        items: engine.history.slice(offset, offset + limit),
        total: engine.history.length,
        active: engine.activeList(),
      });
      return;
    }

    if (resource === 'logs' && rest[0] === 'clear' && method === 'POST') {
      engine.clearHistory();
      sendJson(res, 200, { ok: true });
      return;
    }

    if (resource === 'connect' && rest[0] === 'race' && method === 'POST') {
      try {
        const result = await runRacingConnect({ store, engine, connectEngine: true });
        broadcastState();
        sendJson(res, 200, { ...result, state: publicState() });
      } catch (err) {
        broadcastState();
        httpError(res, 400, err.userMessage || err.message || 'مسابقه اتصال ناموفق بود');
      }
      return;
    }

    if (resource === 'connect' && method === 'POST') {
      const body = await readBody(req);
      if (body.mode) {
        if (!['tun', 'system', 'local'].includes(body.mode)) return httpError(res, 400, 'حالت اتصال نامعتبر است');
        if (body.mode === 'system' && !capabilities().systemProxy) {
          return httpError(res, 400, capabilities().systemProxyReason || 'پروکسی سیستم‌عامل روی این سیستم پشتیبانی نمی‌شود.');
        }
        store.update((s) => { s.settings.mode = body.mode; });
        broadcastState();
      }
      try {
        const curSt = store.get();
        const activeNode = (curSt.nodes || []).find((n) => n.id === curSt.selected);
        if (activeNode && activeNode.protocol === 'openvpn' && activeNode.ovpnConfig) {
          await sidecars.startOpenVpn({ ovpnConfig: activeNode.ovpnConfig, name: activeNode.name });
          store.addEvent('openvpn', `اتصال OpenVPN به «${activeNode.name}» شروع شد`, { ok: true });
          broadcastState();
          return sendJson(res, 200, { ok: true, mode: 'openvpn', state: publicState() });
        }

        const result = await connectWithCorePipeline({
          confirmCoreSwitch: Boolean(body.confirmCoreSwitch),
          targetCore: body.targetCore || null,
          verifyTraffic: body.verifyTraffic !== false,
          source: 'manual',
        });

        if (result.conflict) {
          return sendJson(res, 409, result.conflict);
        }
        if (!result.ok) {
          broadcastState();
          return httpError(res, result.status || 400, result.error || 'اتصال ناموفق بود');
        }

        broadcastState();
        sendJson(res, 200, {
          ok: true,
          activeCore: result.activeCore,
          compatibility: result.analysis,
          compatibilityWarning: result.compatibilityWarning,
          verifiedTraffic: result.verifiedTraffic,
          attempts: result.attempts,
          state: publicState(),
        });
      } catch (err) {
        coreSwitching = null;
        broadcastState();
        httpError(res, 400, err.userMessage || err.message || 'اتصال ناموفق بود');
      }
      return;
    }

    if (resource === 'disconnect' && method === 'POST') {
      autoSelectedCore = null;
      const info = await engine.stop();
      if (sidecars.openvpn && sidecars.openvpn.status === 'running') {
        await sidecars.stopSidecar('openvpn').catch(() => {});
      }
      broadcastState();
      sendJson(res, 200, { ok: true, state: publicState(), warning: info.warning || null });
      return;
    }

    if (resource === 'select' && method === 'POST') {
      const body = await readBody(req);
      const id = String(body.id || 'auto').trim();
      const state = store.get();
      const special = ['auto', 'warp', 'warp2', 'tor', 'psiphon', 'dnstt', 'i2p', 'icmp'].includes(id);
      if (!special && !state.nodes.some((n) => n && String(n.id) === id)) return httpError(res, 404, 'کانفیگ پیدا نشد');
      state.selected = id;
      const pickedNode = (state.nodes || []).find((n) => n && String(n.id) === id);
      let compatibility = null;
      if (pickedNode) {
        compatibility = annotateNodeCoreMeta(pickedNode, {
          installedCores: getInstalledCoresMap(),
          coreVersions: getCoreVersionsMap(),
          preferredCore: (state.settings && state.settings.coreType) || 'sing-box',
          mode: (state.settings && state.settings.mode) || 'system',
        });
      }
      store.save();
      try {
        if (pickedNode && pickedNode.protocol === 'openvpn' && pickedNode.ovpnConfig) {
          broadcastState();
          return sendJson(res, 200, { ok: true, openvpnNode: true, compatibility, state: publicState() });
        }
        await engine.selectNode(state, id);
      } catch (err) {
        return httpError(res, 400, `تغییر کانفیگ فعال ناموفق بود: ${err.message}`);
      }
      broadcastState();
      sendJson(res, 200, { ok: true, compatibility, state: publicState() });
      return;
    }

    if (resource === 'import' && rest[0] === 'preview' && method === 'POST') {
      const body = await readBody(req);
      const text = String(body.text || body.content || '');
      const parsed = parseAnyContent(text);
      const existingKeys = new Set((store.get().nodes || []).map((n) => n.key || nodeKey(n)));
      const candidates = parsed.nodes.map((n) => {
        const k = nodeKey(n);
        return { node: n, key: k, duplicate: existingKeys.has(k) };
      });
      sendJson(res, 200, {
        ok: true,
        kind: parsed.kind,
        candidates,
        invalid: parsed.errors.length,
        errors: parsed.errors.slice(0, 20),
        total: parsed.nodes.length,
      });
      return;
    }

    if (resource === 'import' && method === 'POST') {
      const body = await readBody(req);
      let text = String(body.text || body.content || '');
      if (/SAYEBAN_DROP_V1:|SAYEBAN-FRIEND-v1:/.test(text)) {
        try {
          const dropParsed = parseOfflineDropContent(text);
          if (dropParsed.links && dropParsed.links.length) {
            text = `${dropParsed.links.join('\n')}\n${text}`;
          }
          if (dropParsed.bridges) {
            store.update((s) => {
              s.settings.tor = { ...(s.settings.tor || {}), useBridges: true, bridges: dropParsed.bridges };
            });
          }
        } catch {}
      }
      const ssconfMatches = text.match(/ssconf:\/\/[^\s"'<>`]+/gi) || [];
      const extraSsNodes = [];
      for (const scUrl of ssconfMatches.slice(0, 5)) {
        try {
          const resolvedNode = await resolveSsConfLink(scUrl);
          if (resolvedNode) extraSsNodes.push(resolvedNode);
        } catch {}
      }
      const parsed = extraSsNodes.length && text.replace(/ssconf:\/\/[^\s"'<>`]+/gi, '').trim() === ''
        ? { nodes: [], errors: [] }
        : parseAnyContent(text);
      if (extraSsNodes.length) {
        parsed.nodes = [...extraSsNodes, ...(parsed.nodes || [])];
      }
      if (!parsed.nodes.length) {
        return httpError(res, 400, (parsed.errors && parsed.errors[0]) || 'هیچ لینک معتبری پیدا نشد');
      }
      let toAdd = parsed.nodes;
      if (body.skipDuplicates !== false) {
        const existingKeys = new Set((store.get().nodes || []).map((n) => n.key || nodeKey(n)));
        toAdd = parsed.nodes.filter((n) => !existingKeys.has(nodeKey(n)));
      }
      if (body.ids && Array.isArray(body.ids)) {
        const set = new Set(body.ids);
        toAdd = parsed.nodes.filter((_, i) => set.has(i));
      }
      if (!toAdd.length) {
        return sendJson(res, 200, { ok: true, added: 0, skipped: parsed.nodes.length, errors: parsed.errors.slice(0, 10), state: publicState() });
      }
      const added = store.addNodes(toAdd, {});
      store.save();
      store.addEvent('import', `${added.length} کانفیگ اضافه شد`, { ok: true });
      if (store.get().settings.autoTestAfterImport) {
        tester.startJob({ type: 'tcp', ids: added.map((n) => n.id), options: {} }).catch(() => {});
      }
      const warning = await restartIfRunning();
      broadcastState();
      sendJson(res, 200, {
        ok: true,
        added: added.length,
        skipped: parsed.nodes.length - toAdd.length,
        errors: parsed.errors.slice(0, 10),
        warning,
        state: publicState(),
      });
      return;
    }

    if (resource === 'nodes' && method === 'POST' && rest.length === 0) {
      const body = await readBody(req);
      let built;
      try {
        built = buildNodeFromEditor(body);
      } catch (err) {
        return httpError(res, 400, err.message);
      }
      const added = store.addNode(built, {
        detourNodeId: built.detourNodeId,
        fragment: built.fragment,
        mux: built.mux,
        pattng: built.pattng,
      });
      store.save();
      store.addEvent('config', `کانفیگ «${added.name}» ایجاد شد`, { ok: true });
      const warning = await restartIfRunning();
      broadcastState();
      sendJson(res, 200, { ok: true, node: added, state: publicState(), warning });
      return;
    }

    if (resource === 'nodes' && method === 'PUT' && rest[0] && !rest[1]) {
      const body = await readBody(req);
      let nodeIdParam = String(rest[0]);
      try { nodeIdParam = decodeURIComponent(nodeIdParam); } catch {}
      const node = store.findNode(nodeIdParam);
      if (!node) return httpError(res, 404, 'کانفیگ پیدا نشد');
      const hasConfigFields = body.outbound || body.host !== undefined || body.port !== undefined || body.protocol !== undefined || body.detourNodeId !== undefined || body.fragment !== undefined || body.mux !== undefined || body.pattng !== undefined;
      if (hasConfigFields) {
        let built;
        try {
          built = buildNodeFromEditor({
            name: body.name !== undefined ? body.name : node.name,
            protocol: body.protocol || node.protocol,
            host: body.host !== undefined ? body.host : node.host,
            port: body.port !== undefined ? body.port : node.port,
            outbound: body.outbound || node.outbound,
            detourNodeId: body.detourNodeId !== undefined ? body.detourNodeId : node.detourNodeId,
            fragment: body.fragment !== undefined ? body.fragment : node.fragment,
            mux: body.mux !== undefined ? body.mux : node.mux,
            pattng: body.pattng !== undefined ? body.pattng : node.pattng,
          });
        } catch (err) {
          return httpError(res, 400, err.message);
        }
        node.name = built.name;
        node.protocol = built.protocol;
        node.host = built.host;
        node.port = built.port;
        node.outbound = built.outbound;
        node.raw = built.raw;
        node.key = built.key;
        node.detourNodeId = built.detourNodeId || '';
        node.fragment = built.fragment;
        node.mux = built.mux;
        if (built.pattng) node.pattng = built.pattng;
        else delete node.pattng;
        if (body.note !== undefined) node.note = String(body.note || '').slice(0, 500);
        if (body.pinned !== undefined) node.pinned = Boolean(body.pinned);
        if (body.favorite !== undefined) node.favorite = Boolean(body.favorite);
      } else {
        const name = String(body.name || '').trim().slice(0, 80);
        if (!name) return httpError(res, 400, 'نام کانفیگ نمی‌تواند خالی باشد');
        node.name = name;
      }
      store.save();
      const warning = await restartIfRunning();
      broadcastState();
      sendJson(res, 200, { ok: true, node, state: publicState(), warning });
      return;
    }

    if (resource === 'nodes' && method === 'DELETE' && rest[0]) {
      let nodeIdParam = String(rest[0]);
      try { nodeIdParam = decodeURIComponent(nodeIdParam); } catch {}
      if (!store.removeNode(nodeIdParam)) return httpError(res, 404, 'کانفیگ پیدا نشد');
      store.save();
      const warning = await restartIfRunning();
      broadcastState();
      sendJson(res, 200, { ok: true, state: publicState(), warning });
      return;
    }

    if (resource === 'nodes' && rest[0] === 'bulk-filter' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const scope = String(body.scope || '').trim();
      if (!['all', 'dead', 'duplicates', 'subscription', 'tag'].includes(scope)) {
        return httpError(res, 400, 'نوع حذف گروهی نامعتبر است.');
      }
      if (scope === 'all' && !body.confirmAll) {
        return httpError(res, 400, 'برای حذف همه کانفیگ‌ها تأیید صریح لازم است.');
      }
      const removed = store.removeNodesByFilter({
        scope,
        subscriptionId: String(body.subscriptionId || '').trim(),
        tag: String(body.tag || '').trim(),
      });
      store.save();
      const warning = await restartIfRunning();
      store.addEvent('config', `حذف گروهی (${scope}): ${removed} کانفیگ حذف شد`, { ok: true });
      broadcastState();
      return sendJson(res, 200, { ok: true, scope, removed, remaining: store.get().nodes.length, state: publicState(), warning });
    }

    if (resource === 'nodes' && rest[0] === 'bulk' && method === 'POST') {
      const body = await readBody(req);
      const ids = Array.isArray(body.ids) ? body.ids : [];
      const action = String(body.action || '');
      const state = store.get();
      if (!ids.length) return httpError(res, 400, 'هیچ کانفیگی انتخاب نشده است');
      if (action === 'delete') {
        const removed = store.removeNodes(ids);
        store.save();
        const warning = await restartIfRunning();
        store.addEvent('config', `${removed} کانفیگ حذف شد`, { ok: true });
        broadcastState();
        return sendJson(res, 200, { ok: true, removed, state: publicState(), warning });
      }
      if (action === 'favorite') {
        const on = body.value !== false;
        for (const id of ids) {
          const n = store.findNode(id);
          if (n) n.favorite = Boolean(on);
        }
        store.save();
        broadcastState();
        return sendJson(res, 200, { ok: true, state: publicState() });
      }
      if (action === 'pin') {
        const on = body.value !== false;
        for (const id of ids) {
          const n = store.findNode(id);
          if (n) n.pinned = Boolean(on);
        }
        store.save();
        broadcastState();
        return sendJson(res, 200, { ok: true, state: publicState() });
      }
      if (action === 'tag') {
        const tag = String(body.tag || '').trim().slice(0, 32);
        if (!tag) return httpError(res, 400, 'برچسب خالی است');
        for (const id of ids) {
          const n = store.findNode(id);
          if (n && !n.tags.includes(tag)) n.tags.push(tag);
        }
        store.save();
        broadcastState();
        return sendJson(res, 200, { ok: true, state: publicState() });
      }
      if (action === 'untag') {
        const tag = String(body.tag || '').trim();
        for (const id of ids) {
          const n = store.findNode(id);
          if (n) n.tags = (n.tags || []).filter((t) => t !== tag);
        }
        store.save();
        broadcastState();
        return sendJson(res, 200, { ok: true, state: publicState() });
      }
      if (action === 'note') {
        const note = String(body.note || '').slice(0, 500);
        for (const id of ids) {
          const n = store.findNode(id);
          if (n) n.note = note;
        }
        store.save();
        broadcastState();
        return sendJson(res, 200, { ok: true, state: publicState() });
      }
      if (action === 'quarantine') {
        const on = body.value !== false;
        for (const id of ids) {
          const n = store.findNode(id);
          if (n) n.quarantine = Boolean(on);
        }
        store.save();
        broadcastState();
        return sendJson(res, 200, { ok: true, state: publicState() });
      }
      if (action === 'move-subscription') {
        const subId = body.subscriptionId === null ? null : String(body.subscriptionId || '');
        for (const id of ids) {
          const n = store.findNode(id);
          if (n) n.subscriptionId = subId;
        }
        store.save();
        broadcastState();
        return sendJson(res, 200, { ok: true, state: publicState() });
      }
      if (action === 'copy') {
        const copies = [];
        for (const id of ids) {
          const n = store.findNode(id);
          if (!n) continue;
          const copy = store.addNode({ name: `${n.name} (کپی)`, protocol: n.protocol, host: n.host, port: n.port, raw: n.raw, outbound: JSON.parse(JSON.stringify(n.outbound)) }, { subscriptionId: n.subscriptionId });
          copy.tags = [...(n.tags || [])];
          copy.favorite = n.favorite;
          copy.note = n.note;
          copies.push(copy);
        }
        store.save();
        broadcastState();
        return sendJson(res, 200, { ok: true, copied: copies.length, state: publicState() });
      }
      return httpError(res, 400, 'عملیات گروهی نامعتبر است');
    }

    if (resource === 'nodes' && rest[0] === 'dedupe' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const state = store.get();
      const groups = new Map();
      for (const n of state.nodes) {
        const k = n.key || nodeKey(n);
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(n);
      }
      const toRemove = [];
      for (const list of groups.values()) {
        if (list.length < 2) continue;
        list.sort((a, b) => (b.favorite - a.favorite) || (b.pinned - a.pinned) || (a.createdAt - b.createdAt));
        for (let i = 1; i < list.length; i++) toRemove.push(list[i].id);
      }
      const removed = store.removeNodes(toRemove);
      store.save();
      const warning = await restartIfRunning();
      broadcastState();
      return sendJson(res, 200, { ok: true, removed, state: publicState(), warning });
    }

    if (resource === 'nodes' && rest[0] === 'clear' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const state = store.get();
      let ids = state.nodes.map((n) => n.id);
      if (body.quarantinedOnly) ids = state.nodes.filter((n) => n.quarantine).map((n) => n.id);
      if (body.invalidOnly) {
        ids = state.nodes.filter((n) => {
          const a = analyzeNode(n);
          return a.status === 'invalid' || a.status === 'unsupported';
        }).map((n) => n.id);
      }
      const removed = store.removeNodes(ids);
      store.save();
      const warning = await restartIfRunning();
      broadcastState();
      return sendJson(res, 200, { ok: true, removed, state: publicState(), warning });
    }

    if (resource === 'nodes' && rest[0] === 'prune-dead' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const subId = body.subscriptionId ? String(body.subscriptionId) : null;
      const action = body.action === 'quarantine' ? 'quarantine' : 'delete';
      const includeQuarantined = Boolean(body.includeQuarantined);
      const st = store.get();
      const deadIds = [];
      for (const n of st.nodes || []) {
        if (subId && n.subscriptionId !== subId) continue;
        const r = (st.results && st.results[n.id]) || {};
        const testedTcpFail = r.tcpAt != null && r.tcp == null;
        const testedRealFail = r.checkedAt != null && r.realDelay == null && !r.ok;
        const isDead = r.ok === false || testedTcpFail || testedRealFail || (includeQuarantined && Boolean(n.quarantine));
        if (isDead) deadIds.push(n.id);
      }
      if (!deadIds.length) {
        return sendJson(res, 200, { ok: true, affected: 0, action, state: publicState() });
      }
      let affected = 0;
      if (action === 'quarantine') {
        const deadSet = new Set(deadIds);
        for (const n of st.nodes) {
          if (deadSet.has(n.id)) { n.quarantine = true; affected += 1; }
        }
      } else {
        affected = store.removeNodes(deadIds);
      }
      store.addEvent('prune', `${affected} سرور ناموفق ${action === 'quarantine' ? 'قرنطینه' : 'حذف'} شد`, { ok: true });
      store.save();
      const warning = await restartIfRunning();
      broadcastState();
      return sendJson(res, 200, { ok: true, affected, action, state: publicState(), warning });
    }

    if (resource === 'nodes' && rest[0] && rest[1] === 'meta' && method === 'PUT') {
      const node = store.findNode(rest[0]);
      if (!node) return httpError(res, 404, 'کانفیگ پیدا نشد');
      const body = await readBody(req);
      let needsRestart = false;
      if (body.name !== undefined) node.name = String(body.name || '').trim().slice(0, 80) || node.name;
      if (body.note !== undefined) node.note = String(body.note || '').slice(0, 500);
      if (body.tags !== undefined && Array.isArray(body.tags)) node.tags = body.tags.map((t) => String(t).trim().slice(0, 32)).filter(Boolean).slice(0, 20);
      if (body.favorite !== undefined) node.favorite = Boolean(body.favorite);
      if (body.pinned !== undefined) node.pinned = Boolean(body.pinned);
      if (body.quarantine !== undefined) node.quarantine = Boolean(body.quarantine);
      if (body.detourNodeId !== undefined) {
        const nextDetour = String(body.detourNodeId || '').trim();
        const curWarpDetour = store.get().settings && store.get().settings.warp && store.get().settings.warp.detourNodeId;
        if (curWarpDetour === node.id && (nextDetour === 'warp' || nextDetour === 'warp2')) {
          return httpError(res, 400, 'این سرور هم‌اکنون به عنوان زیرساخت WARP معکوس تنظیم شده است؛ ابتدا مسیر WARP را تغییر دهید');
        }
        node.detourNodeId = nextDetour;
        needsRestart = true;
      }
      if (body.fragment !== undefined) {
        node.fragment = body.fragment;
        needsRestart = true;
      }
      if (body.mux !== undefined) {
        node.mux = body.mux;
        needsRestart = true;
      }
      if (body.spa !== undefined) {
        node.spa = body.spa && typeof body.spa === 'object' ? {
          enabled: Boolean(body.spa.enabled),
          mode: body.spa.mode === 'sequence' ? 'sequence' : 'spa',
          secret: String(body.spa.secret || '').slice(0, 128),
          knockPort: Math.max(1, Math.min(65535, Number(body.spa.knockPort) || 62201)),
          sequencePorts: String(body.spa.sequencePorts || '').slice(0, 64),
          delayMs: Math.max(20, Math.min(500, Number(body.spa.delayMs) || 60)),
        } : null;
      }
      if (body.outbound && typeof body.outbound === 'object') {
        node.outbound = body.outbound;
        needsRestart = true;
      }
      node.key = nodeKey(node);
      store.save();
      const warning = needsRestart ? await restartIfRunning() : null;
      broadcastState();
      return sendJson(res, 200, { ok: true, node, state: publicState(), warning });
    }

    if (resource === 'nodes' && rest[0] && rest[1] === 'analysis' && method === 'GET') {
      const node = store.findNode(rest[0]);
      if (!node) return httpError(res, 404, 'کانفیگ پیدا نشد');
      return sendJson(res, 200, { ok: true, analysis: analyzeNode(node) });
    }

    if (resource === 'nodes' && rest[0] && rest[1] === 'fingerprint-audit' && method === 'GET') {
      const node = store.findNode(rest[0]);
      if (!node) return httpError(res, 404, 'کانفیگ پیدا نشد');
      return sendJson(res, 200, { ok: true, audit: auditFingerprintDrift(node) });
    }

    if (resource === 'nodes' && rest[0] && rest[1] === 'secrets' && method === 'GET') {
      const node = store.findNode(rest[0]);
      if (!node) return httpError(res, 404, 'کانفیگ پیدا نشد');
      res.setHeader('Cache-Control', 'no-store');
      return sendJson(res, 200, {
        ok: true,
        id: node.id,
        raw: node.raw || '',
        outbound: node.outbound || null,
        ovpnConfig: node.ovpnConfig || '',
      });
    }

    if (resource === 'export' && method === 'GET') {
      const idsParam = url.searchParams.get('ids');
      const format = url.searchParams.get('format') || 'links';
      const state = store.get();
      const ids = idsParam ? idsParam.split(',').filter(Boolean) : state.nodes.map((n) => n.id);
      const nodes = ids.map((id) => state.nodes.find((n) => n.id === id)).filter(Boolean);
      if (format === 'json') {
        const out = nodes.map((n) => ({ id: n.id, name: n.name, protocol: n.protocol, host: n.host, port: n.port, outbound: n.outbound }));
        return sendJson(res, 200, { ok: true, content: JSON.stringify(out, null, 2), count: nodes.length });
      }
      if (format === 'base64') {
        const links = nodes.map((n) => n.raw || '').filter(Boolean).join('\n');
        return sendJson(res, 200, { ok: true, content: Buffer.from(links, 'utf8').toString('base64'), count: nodes.length });
      }
      const content = nodes.map((n) => n.raw || '').filter(Boolean).join('\n');
      return sendJson(res, 200, { ok: true, content, count: nodes.length });
    }

    if (resource === 'nodes' && rest[0] && rest[1] === 'apply-ip' && method === 'POST') {
      const node = store.findNode(rest[0]);
      if (!node) return httpError(res, 404, 'کانفیگ پیدا نشد');
      const body = await readBody(req).catch(() => ({}));
      const cleanIp = String(body.ip || body.host || '').trim();
      if (!cleanIp) return httpError(res, 400, 'آی‌پی تمیز معتبر نیست');
      const ob = node.outbound || {};
      const oldHost = ob.server || node.host;
      if (ob.tls && ob.tls.enabled && !ob.tls.server_name && oldHost && !/^\d+\.\d+\.\d+\.\d+$/.test(oldHost)) {
        ob.tls.server_name = oldHost;
      }
      if (ob.transport && ob.transport.type === 'ws' && (!ob.transport.headers || !ob.transport.headers.Host) && oldHost && !/^\d+\.\d+\.\d+\.\d+$/.test(oldHost)) {
        ob.transport.headers = { ...(ob.transport.headers || {}), Host: oldHost };
      }
      ob.server = cleanIp;
      node.host = cleanIp;
      node.outbound = ob;
      node.raw = outboundToShareLink(node);
      node.key = nodeKey(node);
      store.save();
      const warning = await restartIfRunning();
      broadcastState();
      return sendJson(res, 200, { ok: true, node, state: publicState(), warning });
    }

    if (resource === 'nodes' && rest[0] && rest[1] === 'offline-test' && method === 'POST') {
      const node = store.findNode(rest[0]);
      if (!node) return httpError(res, 404, 'کانفیگ پیدا نشد');
      const body = await readBody(req).catch(() => ({}));
      try {
        const result = await tester.offlineTestNode(node, {
          realDelay: body.realDelay !== false,
          coreType: body.coreType || '',
          timeoutMs: body.timeoutMs,
          testUrl: body.testUrl,
        });
        const r = store.getResult(node.id);
        const now = Date.now();
        if (result.tcp !== undefined) { r.tcp = result.tcp; r.tcpAt = now; }
        if (result.realDelay !== null) {
          r.realDelay = result.realDelay;
          r.ok = result.ok;
          r.status = result.status || null;
          r.error = result.error || null;
          r.checkedAt = now;
        }
        store.save();
        broadcastState();
        return sendJson(res, 200, { ok: true, result, state: publicState() });
      } catch (err) {
        return httpError(res, 400, err.message);
      }
    }

    if (resource === 'nodes' && rest[0] && rest[1] === 'ping' && method === 'POST') {
      try {
        const results = await engine.ping(store.get(), rest[0]);
        sendJson(res, 200, { ok: true, results, engine: engine.statusInfo() });
      } catch (err) {
        httpError(res, 409, err.userMessage || err.message);
      }
      return;
    }

    if (resource === 'ping' && rest[0] === 'advanced' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      try {
        const resPing = await engine.advancedPing(store.get(), body.id || null, body.rounds || 5);
        lastAdvPing = resPing;
        sendJson(res, 200, { ok: true, ...resPing, engine: engine.statusInfo() });
      } catch (err) {
        httpError(res, 409, err.userMessage || err.message);
      }
      return;
    }

    if (resource === 'ping' && method === 'POST') {
      const body = await readBody(req);
      try {
        const results = await engine.ping(store.get(), body.id || null);
        sendJson(res, 200, { ok: true, results, engine: engine.statusInfo() });
      } catch (err) {
        httpError(res, 409, err.userMessage || err.message);
      }
      return;
    }

    if (resource === 'test' && ['tcp', 'real', 'speed', 'full', 'all'].includes(rest[0]) && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const ids = Array.isArray(body.ids) && body.ids.length ? body.ids : store.get().nodes.filter((n) => !n.quarantine).map((n) => n.id);
      if (!ids.length) return httpError(res, 400, 'کانفیگی برای تست وجود ندارد');
      try {
        const job = await tester.startJob({ type: rest[0] === 'all' ? 'full' : rest[0], ids, options: body.options || {} });
        sendJson(res, 200, { ok: true, job: tester._jobSnapshot(), state: publicState() });
      } catch (err) {
        httpError(res, 409, err.message);
      }
      return;
    }

    if (resource === 'test' && rest[0] === 'cancel' && method === 'POST') {
      tester.cancelJob();
      sendJson(res, 200, { ok: true, job: tester._jobSnapshot() });
      return;
    }

    if (resource === 'test' && rest[0] === 'status' && method === 'GET') {
      sendJson(res, 200, { ok: true, job: tester._jobSnapshot(), results: store.get().results });
      return;
    }

    if (resource === 'network' && rest[0] === 'check' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const host = String(body.host || '1.1.1.1');
      const port = Number(body.port || 443);
      const tcp = await tester.tcpTest(host, port, 5000);
      let dnsOk = false;
      let dnsV6Ok = false;
      let ipv6Ok = false;
      try {
        await new Promise((resolve, reject) => {
          require('dns').resolve4('example.com', (err) => (err ? reject(err) : resolve()));
        });
        dnsOk = true;
      } catch { dnsOk = false; }
      try {
        await new Promise((resolve, reject) => {
          require('dns').resolve6('example.com', (err, addrs) => (err || !addrs || !addrs.length ? reject(err || new Error('no ipv6')) : resolve()));
        });
        dnsV6Ok = true;
      } catch { dnsV6Ok = false; }
      try {
        const r = await tester.tcpTest('2001:4860:4860::8888', 53, 4000);
        ipv6Ok = !!r.ok;
      } catch { ipv6Ok = false; }
      sendJson(res, 200, { ok: true, tcp, dns: dnsOk, dnsV6: dnsV6Ok, ipv4: true, ipv6: ipv6Ok });
      return;
    }

    if (resource === 'timeline' && method === 'GET') {
      const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 200, 1), 500);
      const items = (store.get().timeline || []).slice(-limit).reverse();
      sendJson(res, 200, { ok: true, items, total: (store.get().timeline || []).length });
      return;
    }

    if (resource === 'timeline' && rest[0] === 'clear' && method === 'POST') {
      store.get().timeline = [];
      store.save();
      sendJson(res, 200, { ok: true });
      return;
    }

    if (resource === 'ip' && method === 'GET') {
      try {
        const info = await engine.checkIp();
        sendJson(res, 200, { ok: true, ...info });
      } catch (err) {
        httpError(res, 409, err.message);
      }
      return;
    }

    if (resource === 'dns-leak' && method === 'GET') {
      const info = await engine.checkDnsLeak(store.get());
      lastDnsLeak = info;
      sendJson(res, 200, info);
      return;
    }

    if (resource === 'advisor') {
      if (rest.length === 0 && method === 'GET') {
        const report = analyzeEnvironment(store.get(), engine.statusInfo(), { dnsLeak: lastDnsLeak, advPing: lastAdvPing });
        return sendJson(res, 200, { ok: true, ...report });
      }
      if (rest[0] === 'preset' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const preset = PRESET_PROFILES.find((p) => p.id === body.id);
        if (!preset) return httpError(res, 400, 'پروفایل پیشنهادی پیدا نشد');
        store.update((s) => {
          s.settings = { ...s.settings, ...preset.settings };
          if (preset.rules) {
            if (preset.rules.routingMode) s.routingMode = preset.rules.routingMode;
            if (preset.rules.iranDirect !== undefined) s.rules.iranDirect = preset.rules.iranDirect;
            if (preset.rules.adBlock !== undefined) s.rules.adBlock = preset.rules.adBlock;
          }
        });
        store.addEvent('preset', `پروفایل «${preset.nameFa}» اعمال شد`, { ok: true });
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, preset, state: publicState(), warning });
      }
      if (rest[0] === 'apply' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const action = body.action || body;
        let warning = null;
        if (action.type === 'node-utls' && action.nodeId) {
          const node = store.findNode(action.nodeId);
          if (!node) return httpError(res, 404, 'کانفیگ پیدا نشد');
          if (!node.outbound.tls) node.outbound.tls = { enabled: true };
          node.outbound.tls.utls = { enabled: true, fingerprint: action.fingerprint || 'chrome' };
          node.raw = outboundToShareLink(node);
          node.key = nodeKey(node);
          store.save();
          warning = await restartIfRunning();
        } else if (action.type === 'unquarantine-all') {
          store.update((s) => {
            for (const n of s.nodes || []) n.quarantine = false;
          });
          warning = await restartIfRunning();
        } else if (action.type === 'settings' && action.patch) {
          store.update((s) => {
            s.settings = { ...s.settings, ...action.patch };
            if (action.patch.chaff) {
              chaff.configure(s.settings.chaff);
            }
          });
          warning = action.patch.chaff && Object.keys(action.patch).length === 1 ? null : await restartIfRunning();
        } else if (action.type === 'adapt-tls' && action.nodeId) {
          const node = store.findNode(action.nodeId);
          if (!node) return httpError(res, 404, 'کانفیگ پیدا نشد');
          await adaptNodeTlsProfile(node, { apply: true });
          node.key = nodeKey(node);
          store.save();
          warning = await restartIfRunning();
        } else {
          return httpError(res, 400, 'عملیات پیشنهاد هوشمند نامعتبر است');
        }
        broadcastState();
        return sendJson(res, 200, { ok: true, state: publicState(), warning });
      }
    }

    if (resource === 'cdn' && rest[0] === 'scan' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const endpoints = await scanCleanCloudflareIps({ port: body.port || 443, hosts: body.hosts });
      const ctx = detectNetworkContext();
      const pool = recordCleanIps(store, ctx.networkKey, endpoints);
      broadcastState();
      return sendJson(res, 200, { ok: true, networkKey: ctx.networkKey, endpoints, pool });
    }

    if (resource === 'processes' && method === 'GET') {
      const procs = await listRunningProcesses();
      return sendJson(res, 200, { ok: true, ...procs });
    }

    if (resource === 'port' && rest[0] === 'check' && method === 'GET') {
      const st = store.get().settings || {};
      const p = Number(url.searchParams.get('port') || st.localPort || 2080);
      const h = st.allowLan ? '0.0.0.0' : '127.0.0.1';
      const info = await checkPortAvailable(p, h);
      return sendJson(res, 200, { ok: true, ...info });
    }

    if (resource === 'network' && rest[0] === 'lan-info' && method === 'GET') {
      const st = store.get().settings || {};
      const activePort = engine.status === 'running' && engine.mixedPort ? engine.mixedPort : (st.localPort || 2080);
      const info = getLanInfo(activePort, st.allowLan, { enabled: st.authEnabled, user: st.authUser, pass: st.authPass });
      return sendJson(res, 200, { ok: true, ...info });
    }

    if (resource === 'network' && rest[0] === 'firewall-allow' && method === 'POST') {
      const st = store.get().settings || {};
      const body = await readBody(req).catch(() => ({}));
      const p = Number(body.port || (engine.status === 'running' && engine.mixedPort) || st.localPort || 2080);
      const result = await allowWindowsFirewallPort(p);
      return sendJson(res, result.ok ? 200 : 400, { ok: result.ok, ...result, error: result.ok ? undefined : result.message });
    }

    if (resource === 'tools' && rest[0] === 'sni-check' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const targetHost = String(body.host || '104.16.132.229').trim();
      const targetPort = Number(body.port || 443);
      const candidates = Array.isArray(body.candidates) && body.candidates.length
        ? body.candidates.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 12)
        : undefined;
      const results = await scanSniCandidates({ host: targetHost, port: targetPort, candidates });
      return sendJson(res, 200, { ok: true, results });
    }

    if (resource === 'tools' && rest[0] === 'route-benchmark' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const st = store.get();
      const activeNode = (st.nodes || []).find((n) => n.id === st.selected) || (st.nodes || []).find((n) => !n.quarantine) || null;
      const warpSet = (st.settings && st.settings.warp) || {};
      const warpOutbound = warpSet.enabled && warpSet.privateKey ? buildWarpOutbound(warpSet, 'warp') : null;
      const torPort = tor.status === 'running' ? tor.socksPort : null;
      try {
        const result = await runRouteBenchmark({
          url: body.url || (st.settings && st.settings.testUrl) || 'https://cp.cloudflare.com/generate_204',
          activeNode,
          warpOutbound,
          torPort,
          tester,
        });
        return sendJson(res, 200, { ok: true, ...result });
      } catch (err) {
        return httpError(res, 400, err.message);
      }
    }

    if (resource === 'system' && rest[0] === 'elevated-task') {
      if (method === 'GET') {
        const status = await getElevatedTaskStatus(admin);
        return sendJson(res, 200, { ok: true, ...status });
      }
      if (method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const action = String(body.action || 'install');
        if (action === 'install') {
          const result = await installElevatedTask(options.exePath || process.execPath, options.relaunchArgs || []);
          return sendJson(res, result.ok ? 200 : 400, { ok: result.ok, ...result, error: result.ok ? undefined : result.message });
        }
        if (action === 'remove') {
          const result = await removeElevatedTask();
          return sendJson(res, result.ok ? 200 : 400, { ok: result.ok, ...result, error: result.ok ? undefined : result.message });
        }
        if (action === 'run' || action === 'relaunch') {
          const result = await runElevatedTask();
          if (result.ok && action === 'relaunch' && typeof options.onRelaunch === 'function') {
            try { options.onRelaunch(); } catch {}
          }
          return sendJson(res, result.ok ? 200 : 400, { ok: result.ok, ...result, error: result.ok ? undefined : result.message });
        }
        return httpError(res, 400, 'عملیات نامعتبر است');
      }
    }

    if (resource === 'clipboard' && rest[0] === 'detected' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const text = String(body.text || '').trim();
      if (!text) return sendJson(res, 200, { ok: true, count: 0 });
      const parsed = parseAnyContent(text);
      if (parsed.nodes && parsed.nodes.length) {
        broadcast('clipboard-link', {
          count: parsed.nodes.length,
          names: parsed.nodes.slice(0, 3).map((n) => n.name),
          text,
        }, 0);
      }
      return sendJson(res, 200, { ok: true, count: parsed.nodes ? parsed.nodes.length : 0 });
    }

    if (resource === 'backup' && rest[0] === 'export' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const envelope = createBackupEnvelope(store.get(), body.password || '');
      return sendJson(res, 200, {
        ok: true,
        envelope,
        filename: `sayeban-backup-${new Date().toISOString().slice(0, 10)}.sayeban.json`,
      });
    }

    if (resource === 'backup' && rest[0] === 'import' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      try {
        const parsed = parseBackupEnvelope(body.data || body.content, body.password || '');
        restoreBackupIntoStore(store, parsed, { merge: Boolean(body.merge) });
        store.addEvent('backup', 'نسخه پشتیبان با موفقیت بازیابی شد', { ok: true });
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, state: publicState(), warning });
      } catch (err) {
        return httpError(res, 400, err.message);
      }
    }

    if (resource === 'warp') {
      if (rest[0] === 'status' && method === 'GET') {
        return sendJson(res, 200, { ok: true, warp: store.get().settings.warp });
      }
      if (rest[0] === 'register' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const cur = store.get().settings.warp || {};
        try {
          const w = await registerWarp({
            licenseKey: body.licenseKey !== undefined ? body.licenseKey : cur.licenseKey,
            endpoint: body.endpoint || cur.endpoint,
            port: body.port || cur.port,
          });
          store.update((s) => {
            s.settings.warp = { ...s.settings.warp, ...w, enabled: body.enabled !== undefined ? Boolean(body.enabled) : true };
          });
          store.addEvent('warp', 'حساب Cloudflare WARP با موفقیت ساخته شد', { ok: true });
          const warning = await restartIfRunning();
          broadcastState();
          return sendJson(res, 200, { ok: true, warp: store.get().settings.warp, state: publicState(), warning });
        } catch (err) {
          return httpError(res, 400, err.message || 'ثبت نام WARP ناموفق بود');
        }
      }
      if (rest[0] === 'add-node' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const warp = store.get().settings.warp || {};
        if (!warp.privateKey || !warp.peerPublicKey) {
          return httpError(res, 400, 'ابتدا کلیدهای WARP را ثبت یا تولید کنید');
        }
        const name = String(body.name || 'Cloudflare WARP').trim().slice(0, 80);
        const outbound = buildWarpOutbound(warp);
        delete outbound.tag;
        const added = store.addNode({
          name,
          protocol: 'wireguard',
          host: outbound.server,
          port: outbound.server_port,
          outbound,
          raw: buildWarpShareLink(warp, name),
        }, {});
        store.save();
        store.addEvent('warp', `کانفیگ «${added.name}» به لیست سرورها اضافه شد`, { ok: true });
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, node: added, state: publicState(), warning });
      }
      if (rest[0] === 'scan' && method === 'POST') {
        const endpoints = await scanWarpEndpoints();
        return sendJson(res, 200, { ok: true, endpoints });
      }
      if (rest[0] === 'chain' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const rawNodeId = String(body.nodeId || '').trim();
        const enable = body.enabled !== undefined ? Boolean(body.enabled) : Boolean(rawNodeId);
        const nodeId = enable ? rawNodeId : '';
        const st = store.get();
        if (nodeId) {
          const target = (st.nodes || []).find((n) => n.id === nodeId);
          if (!target) return httpError(res, 404, 'سرور انتخاب‌شده پیدا نشد');
          if (target.detourNodeId === 'warp' || target.detourNodeId === 'warp2') {
            target.detourNodeId = '';
          }
        }
        store.update((s) => {
          const prevDetour = (s.settings.warp && s.settings.warp.detourNodeId) || '';
          s.settings.warp = {
            ...s.settings.warp,
            detourNodeId: nodeId,
            enabled: enable ? true : Boolean(body.keepWarpEnabled && s.settings.warp && s.settings.warp.privateKey),
          };
          if (enable && body.selectWarp && s.settings.warp.enabled && s.settings.warp.privateKey) {
            s.selected = (s.settings.warpInWarp && s.settings.warpInWarp.enabled) ? 'warp2' : 'warp';
          } else if (!enable && (s.selected === 'warp' || s.selected === 'warp2')) {
            const fallbackId = rawNodeId || prevDetour;
            if (fallbackId && (s.nodes || []).some((n) => n.id === fallbackId)) {
              s.selected = fallbackId;
            }
          }
        });
        store.addEvent('warp', nodeId ? 'مسیر WARP روی کانفیگ شخصی تنظیم شد' : 'زنجیره‌سازی WARP غیرفعال شد', { ok: true });
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, warp: store.get().settings.warp, state: publicState(), warning });
      }
    }

    if (resource === 'tor') {
      if (rest[0] === 'status' && method === 'GET') {
        return sendJson(res, 200, { ok: true, tor: tor.statusInfo(), settings: store.get().settings.tor });
      }
      if (rest[0] === 'start' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        store.update((s) => {
          s.settings.tor = {
            ...s.settings.tor,
            enabled: true,
            ...(body.useBridges !== undefined ? { useBridges: Boolean(body.useBridges) } : {}),
            ...(body.bridges !== undefined ? { bridges: String(body.bridges || '') } : {}),
            ...(body.exitCountries !== undefined ? { exitCountries: String(body.exitCountries || '') } : {}),
          };
        });
        try {
          const info = await tor.start(store.get().settings.tor);
          store.addEvent('tor', `شبکه Tor روی پورت ${info.socksPort} متصل شد`, { ok: true });
          const warning = await restartIfRunning();
          broadcastState();
          return sendJson(res, 200, { ok: true, tor: info, state: publicState(), warning });
        } catch (err) {
          store.update((s) => { s.settings.tor.enabled = false; });
          broadcastState();
          return httpError(res, 400, err.message);
        }
      }
      if (rest[0] === 'stop' && method === 'POST') {
        await tor.stop();
        store.update((s) => {
          s.settings.tor.enabled = false;
          if (s.selected === 'tor') s.selected = 'auto';
        });
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, tor: tor.statusInfo(), state: publicState(), warning });
      }
      if (rest[0] === 'newnym' && method === 'POST') {
        try {
          await tor.newIdentity();
          return sendJson(res, 200, { ok: true });
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
    }

    if (resource === 'lock') {
      const hashPin = (pin, salt) => crypto.scryptSync(String(pin), salt, 32).toString('hex');
      if (rest[0] === 'set' && method === 'POST') {
        const body = await readBody(req);
        const pin = String(body.pin || '').trim();
        if (pin.length < 4 || pin.length > 16) return httpError(res, 400, 'رمز عبور باید بین ۴ تا ۱۶ کاراکتر باشد');
        const salt = crypto.randomBytes(16).toString('hex');
        const pinHash = hashPin(pin, salt);
        store.update((s) => {
          s.settings.securityLock = { enabled: true, pinHash, pinSalt: salt, maskSensitive: Boolean(body.maskSensitive) };
        });
        broadcastState();
        return sendJson(res, 200, { ok: true, state: publicState() });
      }
      if (rest[0] === 'verify' && method === 'POST') {
        const body = await readBody(req);
        const lock = store.get().settings.securityLock || {};
        if (!lock.enabled || !lock.pinHash) return sendJson(res, 200, { ok: true, valid: true });
        const valid = hashPin(String(body.pin || '').trim(), lock.pinSalt) === lock.pinHash;
        if (!valid) return httpError(res, 403, 'رمز عبور اشتباه است');
        return sendJson(res, 200, { ok: true, valid: true });
      }
      if (rest[0] === 'disable' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const lock = store.get().settings.securityLock || {};
        if (lock.enabled && lock.pinHash) {
          if (hashPin(String(body.pin || '').trim(), lock.pinSalt) !== lock.pinHash) {
            return httpError(res, 403, 'رمز فعلی صحیح نیست');
          }
        }
        store.update((s) => {
          s.settings.securityLock = { enabled: false, pinHash: '', pinSalt: '', maskSensitive: Boolean(s.settings.securityLock && s.settings.securityLock.maskSensitive) };
        });
        broadcastState();
        return sendJson(res, 200, { ok: true, state: publicState() });
      }
      if (rest[0] === 'mask' && method === 'POST') {
        const body = await readBody(req);
        store.update((s) => {
          if (!s.settings.securityLock) s.settings.securityLock = {};
          s.settings.securityLock.maskSensitive = Boolean(body.maskSensitive);
        });
        broadcastState();
        return sendJson(res, 200, { ok: true, state: publicState() });
      }
    }

    if (resource === 'subscriptions' && method === 'GET' && rest.length === 0) {
      sendJson(res, 200, { ok: true, subscriptions: store.get().subscriptions });
      return;
    }

    if (resource === 'subscriptions' && method === 'POST' && rest.length === 0) {
      const body = await readBody(req);
      const url = String(body.url || '').trim();
      const contentInput = String(body.content || '').trim();
      let content = contentInput;
      let title = '';
      let fetched = null;
      if (!content) {
        try {
          fetched = await fetchSubscription(url);
          content = fetched.text;
          title = fetched.title;
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      const existing = url ? store.get().subscriptions.find((s) => s.url === url) : null;
      try {
        const result = upsertSubscription({ existingId: existing ? existing.id : null, url, name: body.name, content, title, headers: (fetched ? fetched.headers : null) });
        const warning = await restartIfRunning();
        broadcastState();
        sendJson(res, 200, { ok: true, subscription: result.sub, added: result.count, errors: result.errors.slice(0, 8), warning, state: publicState() });
      } catch (err) {
        return httpError(res, 400, err.message);
      }
      return;
    }

    if (resource === 'subscriptions' && rest[0] && rest[1] === 'update' && method === 'POST') {
      const sub = store.get().subscriptions.find((s) => s.id === rest[0]);
      if (!sub) return httpError(res, 404, 'اشتراک پیدا نشد');
      const body = await readBody(req);
      let content = String(body.content || '').trim();
      let fetched = null;
      if (!content) {
        try {
          fetched = await fetchSubscription(sub.url, sub.mirrorUrls || []);
          content = fetched.text;
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      try {
        const result = upsertSubscription({ existingId: sub.id, url: sub.url, content, headers: (fetched ? fetched.headers : null) });
        const warning = await restartIfRunning();
        broadcastState();
        sendJson(res, 200, { ok: true, subscription: result.sub, added: result.count, errors: result.errors.slice(0, 8), warning, state: publicState() });
      } catch (err) {
        return httpError(res, 400, err.message);
      }
      return;
    }

    if (resource === 'subscriptions' && rest[0] && rest[1] === 'diff' && method === 'GET') {
      const sub = store.get().subscriptions.find((s) => s.id === rest[0]);
      if (!sub) return httpError(res, 404, 'اشتراک پیدا نشد');
      sendJson(res, 200, { ok: true, diff: sub.lastDiff || null });
      return;
    }

    if (resource === 'subscriptions' && rest[0] && rest[1] === 'share' && method === 'GET') {
      const st = store.get();
      const sub = (st.subscriptions || []).find((s) => s.id === rest[0]);
      if (!sub) return httpError(res, 404, 'اشتراک پیدا نشد');
      const subUrl = String(sub.url || '').trim();
      const subName = String(sub.name || 'Sayeban Subscription').trim();
      const mirrors = Array.isArray(sub.mirrorUrls) ? sub.mirrorUrls.map((m) => String(m || '').trim()).filter(Boolean) : [];
      const subNodes = (st.nodes || []).filter((n) => n && n.subscriptionId === sub.id);
      let lockedNodesCount = 0;
      const rawLinks = [];
      for (const n of subNodes) {
        if (n.sybLocked) { lockedNodesCount += 1; continue; }
        const raw = typeof n.raw === 'string' ? n.raw.trim() : '';
        if (raw && !raw.startsWith('sayeban://')) rawLinks.push(raw);
      }
      const plainLinks = rawLinks.join('\n');
      const base64Bundle = plainLinks ? Buffer.from(plainLinks, 'utf8').toString('base64') : '';
      const encUrl = encodeURIComponent(subUrl);
      const encName = encodeURIComponent(subName);
      const deepLinks = subUrl ? {
        v2rayng: `v2rayng://install-sub?url=${encUrl}&name=${encName}`,
        hiddify: `hiddify://import/${encUrl}#${encName}`,
        v2box: `v2box://install-sub?url=${encUrl}&name=${encName}`,
        streisand: `streisand://import/${encUrl}`,
        clash: `clash://install-config?url=${encUrl}&name=${encName}`,
      } : {};
      const lines = [`${subName}`];
      if (subUrl) lines.push(subUrl);
      if (mirrors.length) {
        lines.push('', 'Mirrors:');
        for (const m of mirrors) lines.push(m);
      }
      return sendJson(res, 200, {
        ok: true,
        subscription: {
          id: sub.id,
          name: subName,
          url: subUrl,
          mirrorUrls: mirrors,
          count: subNodes.length,
          shareableNodesCount: rawLinks.length,
          lockedNodesCount,
          usage: sub.usage || null,
          updatedAt: sub.updatedAt || null,
          deepLinks,
          plainLinks,
          base64Bundle,
          shareText: lines.join('\n'),
        },
      });
    }

    if (resource === 'subscriptions' && rest[0] && rest[1] === 'auto' && method === 'POST') {
      const sub = store.get().subscriptions.find((s) => s.id === rest[0]);
      if (!sub) return httpError(res, 404, 'اشتراک پیدا نشد');
      const body = await readBody(req);
      const minutes = Number(body.minutes);
      if (!Number.isInteger(minutes) || minutes < 0 || minutes > 10080) return httpError(res, 400, 'فاصله بروزرسانی نامعتبر است');
      sub.autoUpdateMin = minutes;
      store.save();
      broadcastState();
      return sendJson(res, 200, { ok: true, state: publicState() });
    }

    if (resource === 'subscriptions' && rest[0] === 'bulk' && rest[1] === 'delete' && method === 'POST') {
      const body = await readBody(req);
      const ids = Array.isArray(body.ids) ? body.ids : [];
      if (!ids.length) return httpError(res, 400, 'هیچ اشتراکی انتخاب نشده است');
      const state = store.get();
      let removedNodes = 0;
      for (const id of ids) {
        const idx = state.subscriptions.findIndex((s) => s.id === id);
        if (idx < 0) continue;
        const removeIds = new Set(state.nodes.filter((n) => n.subscriptionId === id).map((n) => n.id));
        state.nodes = state.nodes.filter((n) => n.subscriptionId !== id);
        removedNodes += removeIds.size;
        if (removeIds.has(state.selected)) state.selected = 'auto';
        state.subscriptions.splice(idx, 1);
      }
      store.save();
      const warning = await restartIfRunning();
      broadcastState();
      return sendJson(res, 200, { ok: true, removed: ids.length, removedNodes, state: publicState(), warning });
    }

    if (resource === 'subscriptions' && method === 'DELETE' && rest[0]) {
      const state = store.get();
      const idx = state.subscriptions.findIndex((s) => s.id === rest[0]);
      if (idx < 0) return httpError(res, 404, 'اشتراک پیدا نشد');
      const removeIds = new Set(state.nodes.filter((n) => n.subscriptionId === rest[0]).map((n) => n.id));
      state.nodes = state.nodes.filter((n) => n.subscriptionId !== rest[0]);
      if (removeIds.has(state.selected)) state.selected = 'auto';
      state.subscriptions.splice(idx, 1);
      store.save();
      const warning = await restartIfRunning();
      broadcastState();
      sendJson(res, 200, { ok: true, state: publicState(), warning });
      return;
    }

    if (resource === 'settings' && method === 'POST') {
      const body = await readBody(req);
      const patch = body.settings && typeof body.settings === 'object' ? body.settings : body;
      const next = { ...store.get().settings };
      if (patch.mode !== undefined) {
        if (!['tun', 'system', 'local'].includes(patch.mode)) return httpError(res, 400, 'حالت اتصال نامعتبر است');
        if (patch.mode === 'system' && !capabilities().systemProxy) {
          return httpError(res, 400, capabilities().systemProxyReason || 'پروکسی سیستم‌عامل پشتیبانی نمی‌شود');
        }
        next.mode = patch.mode;
      }
      if (patch.coreType !== undefined) {
        if (!['sing-box', 'xray', 'mihomo', 'hysteria', 'gost'].includes(patch.coreType)) return httpError(res, 400, 'نوع هسته نامعتبر است');
        next.coreType = patch.coreType;
      }
      if (patch.coreSelectionMode !== undefined) {
        if (!['auto', 'manual', 'ask'].includes(patch.coreSelectionMode)) return httpError(res, 400, 'حالت انتخاب هسته نامعتبر است');
        next.coreSelectionMode = patch.coreSelectionMode;
      }
      if (patch.localPort !== undefined) {
        const p = Number(patch.localPort);
        if (!Number.isInteger(p) || p < 1024 || p > 65535) return httpError(res, 400, 'شماره پورت باید بین ۱۰۲۴ تا ۶۵۵۳۵ باشد');
        next.localPort = p;
      }
      if (patch.allowLan !== undefined) next.allowLan = Boolean(patch.allowLan);
      if (patch.authEnabled !== undefined) next.authEnabled = Boolean(patch.authEnabled);
      if (patch.authUser !== undefined) next.authUser = String(patch.authUser || '').trim().slice(0, 64);
      if (patch.authPass !== undefined) {
        const nextPass = String(patch.authPass || '').slice(0, 128);
        if (nextPass) {
          next.authPass = nextPass;
        } else if (patch.clearAuthPass === true) {
          next.authPass = '';
        }
      }
      if (next.authEnabled && (!next.authUser || !next.authPass)) {
        return httpError(res, 400, 'برای فعال‌سازی احراز هویت، نام کاربری و رمز عبور را وارد کنید');
      }
      if (next.allowLan && !next.authEnabled) {
        return httpError(res, 400, 'برای اشتراک‌گذاری پروکسی در شبکه محلی، ابتدا احراز هویت را فعال کنید');
      }
      if (patch.testUrl !== undefined) {
        const u = String(patch.testUrl || '').trim();
        if (!validHttpUrl(u)) return httpError(res, 400, 'آدرس تست پینگ باید یک URL معتبر http/https باشد');
        next.testUrl = u;
      }
      if (patch.remoteDns !== undefined) {
        const d = String(patch.remoteDns || '').trim();
        if (!d || /\s/.test(d) || d.includes('://')) return httpError(res, 400, 'آدرس DNS راه دور معتبر نیست (مثلاً 1.1.1.1)');
        next.remoteDns = d;
      }
      if (patch.bootstrapDns !== undefined) {
        const b = String(patch.bootstrapDns || '').trim();
        if (b && b !== 'local' && b !== 'os' && !/^[0-9a-fA-F.:]+$/.test(b)) {
          return httpError(res, 400, 'آدرس DNS بوت‌استرپ باید یک IP معتبر یا local باشد');
        }
        next.bootstrapDns = b;
      }
      if (patch.testWorkers !== undefined) {
        const w = Number(patch.testWorkers);
        if (!Number.isInteger(w) || w < 1 || w > 16) return httpError(res, 400, 'تعداد Worker باید بین ۱ تا ۱۶ باشد');
        next.testWorkers = w;
      }
      if (patch.testTimeoutMs !== undefined) {
        const t = Number(patch.testTimeoutMs);
        if (!Number.isInteger(t) || t < 1000 || t > 60000) return httpError(res, 400, 'Timeout باید بین ۱۰۰۰ تا ۶۰۰۰۰ میلی‌ثانیه باشد');
        next.testTimeoutMs = t;
      }
      if (patch.speedBytes !== undefined) {
        const b = Number(patch.speedBytes);
        if (!Number.isInteger(b) || b < 100000 || b > 50000000) return httpError(res, 400, 'حجم تست سرعت نامعتبر است');
        next.speedBytes = b;
      }
      if (patch.speedUrl !== undefined) next.speedUrl = String(patch.speedUrl || '').trim();
      if (patch.uploadUrl !== undefined) next.uploadUrl = String(patch.uploadUrl || '').trim();
      if (patch.autoTestAfterImport !== undefined) next.autoTestAfterImport = Boolean(patch.autoTestAfterImport);
      if (patch.autoTestAfterUpdate !== undefined) next.autoTestAfterUpdate = Boolean(patch.autoTestAfterUpdate);
      if (patch.autoSelectMode !== undefined) {
        if (!['fastest', 'lowest_latency', 'most_stable', 'gaming', 'streaming', 'balanced', 'custom'].includes(patch.autoSelectMode)) return httpError(res, 400, 'حالت انتخاب خودکار نامعتبر است');
        next.autoSelectMode = patch.autoSelectMode;
      }
      if (patch.rankingWeights !== undefined && typeof patch.rankingWeights === 'object') {
        next.rankingWeights = { ...next.rankingWeights, ...patch.rankingWeights };
      }
      if (patch.autoFailover !== undefined) next.autoFailover = Boolean(patch.autoFailover);
      if (patch.failoverThreshold !== undefined) {
        const n = Number(patch.failoverThreshold);
        if (!Number.isInteger(n) || n < 1 || n > 10) return httpError(res, 400, 'آستانه Failover نامعتبر است');
        next.failoverThreshold = n;
      }
      if (patch.failoverIntervalSec !== undefined) {
        const n = Number(patch.failoverIntervalSec);
        if (!Number.isInteger(n) || n < 10 || n > 600) return httpError(res, 400, 'فاصله Failover نامعتبر است');
        next.failoverIntervalSec = n;
      }
      if (patch.ipv6 !== undefined) next.ipv6 = Boolean(patch.ipv6);
      if (patch.language !== undefined) { if (!['fa', 'en'].includes(patch.language)) return httpError(res, 400, 'زبان نامعتبر است'); next.language = patch.language; }
      if (patch.tunStack !== undefined) {
        if (!['mixed', 'gvisor', 'system'].includes(patch.tunStack)) return httpError(res, 400, 'نوع پشته TUN نامعتبر است');
        next.tunStack = patch.tunStack;
      }
      if (patch.killSwitch !== undefined) next.killSwitch = Boolean(patch.killSwitch);
      if (patch.gamingMode !== undefined) next.gamingMode = Boolean(patch.gamingMode);
      if (patch.compactMode !== undefined) next.compactMode = Boolean(patch.compactMode);
      if (patch.tooltipMode !== undefined) {
        if (!['full', 'medium', 'off'].includes(patch.tooltipMode)) return httpError(res, 400, 'حالت راهنمای ابزار نامعتبر است');
        next.tooltipMode = patch.tooltipMode;
      }
      if (patch.autoStart !== undefined) next.autoStart = Boolean(patch.autoStart);
      if (patch.autoConnect !== undefined) next.autoConnect = Boolean(patch.autoConnect);
      if (patch.autoPortFallback !== undefined) next.autoPortFallback = Boolean(patch.autoPortFallback);
      if (patch.desktopNotifications !== undefined) next.desktopNotifications = Boolean(patch.desktopNotifications);
      if (patch.clipboardMonitor !== undefined) next.clipboardMonitor = Boolean(patch.clipboardMonitor);
      if (patch.dnsLeakProtection !== undefined) next.dnsLeakProtection = Boolean(patch.dnsLeakProtection);
      if (patch.fragmentEnabled !== undefined) next.fragmentEnabled = Boolean(patch.fragmentEnabled);
      if (patch.fragmentPreset !== undefined) next.fragmentPreset = String(patch.fragmentPreset || 'standard').slice(0, 32);
      if (patch.fragmentFallbackDelay !== undefined) next.fragmentFallbackDelay = String(patch.fragmentFallbackDelay || '200ms').slice(0, 16);
      if (patch.recordFragment !== undefined) next.recordFragment = Boolean(patch.recordFragment);
      if (patch.muxEnabled !== undefined) next.muxEnabled = Boolean(patch.muxEnabled);
      if (patch.muxProtocol !== undefined && ['h2mux', 'smux', 'yamux'].includes(patch.muxProtocol)) next.muxProtocol = patch.muxProtocol;
      if (patch.muxMaxConnections !== undefined) {
        const c = Number(patch.muxMaxConnections);
        if (Number.isInteger(c) && c >= 1 && c <= 16) next.muxMaxConnections = c;
      }
      if (patch.warp && typeof patch.warp === 'object') {
        next.warp = { ...next.warp };
        if (patch.warp.enabled !== undefined) next.warp.enabled = Boolean(patch.warp.enabled);
        if (patch.warp.endpoint !== undefined) next.warp.endpoint = String(patch.warp.endpoint || '').trim() || 'engage.cloudflareclient.com';
        if (patch.warp.port !== undefined) {
          const wp = Number(patch.warp.port);
          if (Number.isInteger(wp) && wp >= 1 && wp <= 65535) next.warp.port = wp;
        }
        if (patch.warp.mtu !== undefined) {
          const wm = Number(patch.warp.mtu);
          if (Number.isInteger(wm) && wm >= 576 && wm <= 9000) next.warp.mtu = wm;
        }
        if (patch.warp.licenseKey !== undefined) next.warp.licenseKey = String(patch.warp.licenseKey || '').trim().slice(0, 64);
        if (patch.warp.detourNodeId !== undefined) {
          const dNode = String(patch.warp.detourNodeId || '').trim();
          if (dNode) {
            const target = (store.get().nodes || []).find((n) => n.id === dNode);
            if (!target) return httpError(res, 400, 'سرور زیرساخت WARP پیدا نشد');
            if (target.detourNodeId === 'warp' || target.detourNodeId === 'warp2') {
              return httpError(res, 400, 'سرور انتخابی هم‌اکنون از WARP عبور می‌کند و برای جلوگیری از حلقه نمی‌تواند میزبان WARP شود');
            }
          }
          next.warp.detourNodeId = dNode;
        }
      }
      if (patch.tor && typeof patch.tor === 'object') {
        next.tor = { ...next.tor };
        if (patch.tor.useBridges !== undefined) next.tor.useBridges = Boolean(patch.tor.useBridges);
        if (patch.tor.bridges !== undefined) next.tor.bridges = String(patch.tor.bridges || '').slice(0, 4000);
        if (patch.tor.exitCountries !== undefined) next.tor.exitCountries = String(patch.tor.exitCountries || '').slice(0, 64);
        if (patch.tor.socksPort !== undefined) {
          const sp = Number(patch.tor.socksPort);
          if (Number.isInteger(sp) && sp >= 1024 && sp <= 65535) next.tor.socksPort = sp;
        }
      }

      if (patch.microFailover !== undefined) next.microFailover = Boolean(patch.microFailover);
      if (patch.stallThreshold !== undefined) {
        const stNum = Number(patch.stallThreshold);
        if (Number.isInteger(stNum) && stNum >= 1 && stNum <= 20) next.stallThreshold = stNum;
      }
      if (patch.circuitBreakerEnabled !== undefined) next.circuitBreakerEnabled = Boolean(patch.circuitBreakerEnabled);
      if (patch.circuitBreakerThreshold !== undefined) {
        const cbNum = Number(patch.circuitBreakerThreshold);
        if (Number.isInteger(cbNum) && cbNum >= 2 && cbNum <= 10) next.circuitBreakerThreshold = cbNum;
      }
      if (patch.cleanIpAutoRotate !== undefined) next.cleanIpAutoRotate = Boolean(patch.cleanIpAutoRotate);
      if (patch.operatorAutoSwitch !== undefined) next.operatorAutoSwitch = Boolean(patch.operatorAutoSwitch);
      if (patch.chaff && typeof patch.chaff === 'object') {
        const curChaff = next.chaff || { enabled: false, intensity: 'low', humanBurst: false, targets: ['www.aparat.com', 'www.digikala.com', 'www.cloudflare.com'] };
        const intensity = ['low', 'medium', 'high'].includes(patch.chaff.intensity) ? patch.chaff.intensity : (curChaff.intensity || 'low');
        const targets = patch.chaff.targets !== undefined ? cleanLines(patch.chaff.targets, 12) : (curChaff.targets || []);
        const hb = patch.chaff.humanBurst !== undefined ? Boolean(patch.chaff.humanBurst) : Boolean(curChaff.humanBurst);
        next.chaff = {
          enabled: patch.chaff.enabled !== undefined ? Boolean(patch.chaff.enabled) : Boolean(curChaff.enabled),
          intensity,
          humanBurst: hb,
          targets: targets.length ? targets : ['www.aparat.com', 'www.digikala.com', 'www.cloudflare.com'],
        };
        chaff.configure(next.chaff);
      }
      if (patch.blackoutMode !== undefined) {
        next.blackoutMode = Boolean(patch.blackoutMode);
      }
      if (patch.trafficShaping && typeof patch.trafficShaping === 'object') {
        const curTs = next.trafficShaping || { enabled: false, humanBurst: false, stealthSchedule: 'off' };
        const sched = ['off', 'night_strict', 'always_adaptive'].includes(patch.trafficShaping.stealthSchedule)
          ? patch.trafficShaping.stealthSchedule
          : (curTs.stealthSchedule || 'off');
        next.trafficShaping = {
          enabled: patch.trafficShaping.enabled !== undefined ? Boolean(patch.trafficShaping.enabled) : Boolean(curTs.enabled),
          humanBurst: patch.trafficShaping.humanBurst !== undefined ? Boolean(patch.trafficShaping.humanBurst) : Boolean(curTs.humanBurst),
          stealthSchedule: sched,
        };
        chaff.configure({
          ...(next.chaff || {}),
          humanBurst: Boolean((next.chaff && next.chaff.humanBurst) || next.trafficShaping.humanBurst),
          stealthSchedule: sched,
        });
      }
      if (patch.geoIspAutoProfile !== undefined) {
        next.geoIspAutoProfile = Boolean(patch.geoIspAutoProfile);
      }
      if (patch.telegramDeadDrop && typeof patch.telegramDeadDrop === 'object') {
        const incomingToken = patch.telegramDeadDrop.botToken !== undefined
          ? String(patch.telegramDeadDrop.botToken || '').trim().slice(0, 128)
          : undefined;
        next.telegramDeadDrop = {
          ...(next.telegramDeadDrop || {}),
          ...(incomingToken ? { botToken: incomingToken } : (patch.telegramDeadDrop.clearBotToken === true ? { botToken: '' } : {})),
          ...(patch.telegramDeadDrop.chatId !== undefined ? { chatId: String(patch.telegramDeadDrop.chatId || '').trim().slice(0, 64) } : {}),
        };
      }
      if (patch.dnstt && typeof patch.dnstt === 'object') {
        next.dnstt = {
          resolver: String(patch.dnstt.resolver || (next.dnstt && next.dnstt.resolver) || '1.1.1.1:53').slice(0, 64),
          dohUrl: String(patch.dnstt.dohUrl || (next.dnstt && next.dnstt.dohUrl) || '').slice(0, 256),
          pubkey: String(patch.dnstt.pubkey || (next.dnstt && next.dnstt.pubkey) || '').slice(0, 128),
          domain: String(patch.dnstt.domain || (next.dnstt && next.dnstt.domain) || '').slice(0, 128),
        };
      }
      if (patch.psiphon && typeof patch.psiphon === 'object') {
        next.psiphon = {
          region: String(patch.psiphon.region || '').slice(0, 16),
        };
      }
      if (patch.flowRouting && typeof patch.flowRouting === 'object') {
        const curFlow = next.flowRouting || {};
        next.flowRouting = {
          enabled: patch.flowRouting.enabled !== undefined ? Boolean(patch.flowRouting.enabled) : Boolean(curFlow.enabled),
          interactiveTag: patch.flowRouting.interactiveTag !== undefined ? String(patch.flowRouting.interactiveTag || 'auto').slice(0, 64) : (curFlow.interactiveTag || 'auto'),
          bulkTag: patch.flowRouting.bulkTag !== undefined ? String(patch.flowRouting.bulkTag || 'auto').slice(0, 64) : (curFlow.bulkTag || 'auto'),
          interactiveDomains: patch.flowRouting.interactiveDomains !== undefined ? cleanLines(patch.flowRouting.interactiveDomains, 1000) : (curFlow.interactiveDomains || []),
          bulkDomains: patch.flowRouting.bulkDomains !== undefined ? cleanLines(patch.flowRouting.bulkDomains, 1000) : (curFlow.bulkDomains || []),
        };
      }
      if (patch.warpInWarp && typeof patch.warpInWarp === 'object') {
        const incomingInnerKey = patch.warpInWarp.innerPrivateKey !== undefined
          ? String(patch.warpInWarp.innerPrivateKey || '').trim()
          : undefined;
        const { innerPrivateKey: _ignoredInner, clearInnerPrivateKey, hasInnerPrivateKey: _ignoredHas, ...restWarp2 } = patch.warpInWarp;
        next.warpInWarp = {
          ...(next.warpInWarp || {}),
          ...restWarp2,
          ...(incomingInnerKey ? { innerPrivateKey: incomingInnerKey } : (clearInnerPrivateKey === true ? { innerPrivateKey: '' } : {})),
        };
      }
      if (patch.autopilot && typeof patch.autopilot === 'object') {
        const curAp = next.autopilot || { enabled: false, level: 0, lastStageName: 'normal', allowWarpFallback: true, allowTorFallback: true };
        next.autopilot = {
          ...curAp,
          ...(patch.autopilot.enabled !== undefined ? { enabled: Boolean(patch.autopilot.enabled) } : {}),
          ...(patch.autopilot.allowWarpFallback !== undefined ? { allowWarpFallback: Boolean(patch.autopilot.allowWarpFallback) } : {}),
          ...(patch.autopilot.allowTorFallback !== undefined ? { allowTorFallback: Boolean(patch.autopilot.allowTorFallback) } : {}),
        };
      }

      if (patch.dpiUnblocker && typeof patch.dpiUnblocker === 'object') {
        const curU = next.dpiUnblocker || { preset: 'balanced', port: 2089, dohServer: '1.1.1.1', setSystemProxy: false };
        const up = Number(patch.dpiUnblocker.port);
        next.dpiUnblocker = {
          preset: DPI_PRESETS[patch.dpiUnblocker.preset] ? patch.dpiUnblocker.preset : (curU.preset || 'balanced'),
          port: (Number.isInteger(up) && up >= 1024 && up <= 65535) ? up : (curU.port || 2089),
          dohServer: DOH_ENDPOINTS[patch.dpiUnblocker.dohServer] ? patch.dpiUnblocker.dohServer : (curU.dohServer || '1.1.1.1'),
          setSystemProxy: patch.dpiUnblocker.setSystemProxy !== undefined ? Boolean(patch.dpiUnblocker.setSystemProxy) : Boolean(curU.setSystemProxy),
        };
      }
      if (patch.theme && typeof patch.theme === 'object') {
        const curTh = next.theme || {
          preset: 'midnight-teal', accent: '#2dd4bf', radius: 'balanced', fontScale: 'normal',
          surface: 'glass', density: 'normal', bgFx: 'subtle', sidebar: 'dock',
        };
        const presetList = [
          'midnight-teal', 'obsidian-violet', 'emerald-cyber', 'amber-carbon', 'daylight-crisp',
          'aero-glass', 'paper-editorial', 'bento-brutal', 'hud-command', 'nordic-soft',
          'synthwave-grid', 'matrix-mono', 'swiss-bauhaus', 'royal-obsidian', 'oceanic-depth',
          'solarized-warm', 'sakura-mist', 'blueprint-cad', 'clay-neumorph', 'stealth-oled',
        ];
        const customIds = (next.customThemes || []).map((t) => `custom:${t.id}`);
        const requestedPreset = String(patch.theme.preset || '');
        const validPreset = presetList.includes(requestedPreset) || customIds.includes(requestedPreset) || requestedPreset.startsWith('custom:');
        const accentRaw = String(patch.theme.accent || curTh.accent || '#2dd4bf').trim();
        const accentClean = /^#[0-9a-fA-F]{6}$/.test(accentRaw) ? accentRaw : (curTh.accent || '#2dd4bf');
        next.theme = {
          preset: validPreset ? requestedPreset : (curTh.preset || 'midnight-teal'),
          accent: accentClean,
          radius: ['sharp', 'balanced', 'soft'].includes(patch.theme.radius) ? patch.theme.radius : (curTh.radius || 'balanced'),
          fontScale: ['compact', 'normal', 'comfortable'].includes(patch.theme.fontScale) ? patch.theme.fontScale : (curTh.fontScale || 'normal'),
          surface: ['glass', 'solid', 'bordered', 'flat'].includes(patch.theme.surface) ? patch.theme.surface : (curTh.surface || 'glass'),
          density: ['compact', 'normal', 'spacious'].includes(patch.theme.density) ? patch.theme.density : (curTh.density || 'normal'),
          bgFx: ['subtle', 'grid', 'aurora', 'none'].includes(patch.theme.bgFx) ? patch.theme.bgFx : (curTh.bgFx || 'subtle'),
          sidebar: ['dock', 'floating', 'minimal'].includes(patch.theme.sidebar) ? patch.theme.sidebar : (curTh.sidebar || 'dock'),
        };
      }
      if (patch.freeHealthMonitor && typeof patch.freeHealthMonitor === 'object') {
        const curFm = next.freeHealthMonitor || { enabled: false, intervalMinutes: 180, action: 'quarantine', lastRunAt: 0, lastSummary: null };
        const iv = Number(patch.freeHealthMonitor.intervalMinutes);
        next.freeHealthMonitor = {
          ...curFm,
          enabled: patch.freeHealthMonitor.enabled !== undefined ? Boolean(patch.freeHealthMonitor.enabled) : Boolean(curFm.enabled),
          intervalMinutes: (Number.isFinite(iv) && iv >= 15 && iv <= 1440) ? Math.round(iv) : (curFm.intervalMinutes || 180),
          action: ['quarantine', 'delete'].includes(patch.freeHealthMonitor.action) ? patch.freeHealthMonitor.action : (curFm.action || 'quarantine'),
        };
      }

      if (patch.loadBalance && typeof patch.loadBalance === 'object') {
        const curLb = next.loadBalance || { enabled: false, strategy: 'least_ping', nodeIds: [] };
        next.loadBalance = {
          enabled: patch.loadBalance.enabled !== undefined ? Boolean(patch.loadBalance.enabled) : Boolean(curLb.enabled),
          strategy: ['least_ping', 'round_robin'].includes(patch.loadBalance.strategy) ? patch.loadBalance.strategy : (curLb.strategy || 'least_ping'),
          nodeIds: Array.isArray(patch.loadBalance.nodeIds)
            ? patch.loadBalance.nodeIds.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 20)
            : (curLb.nodeIds || []),
        };
      }
      if (Array.isArray(patch.blockedLanIps)) {
        next.blockedLanIps = patch.blockedLanIps
          .map((x) => String(x || '').trim())
          .filter((x) => x && /^[0-9a-fA-F.:/]+$/.test(x))
          .slice(0, 64);
      }
      if (patch.webhooks && typeof patch.webhooks === 'object') {
        const curWh = next.webhooks || { enabled: false, url: '', events: ['disconnect', 'failover', 'panic'] };
        next.webhooks = {
          enabled: patch.webhooks.enabled !== undefined ? Boolean(patch.webhooks.enabled) : Boolean(curWh.enabled),
          url: patch.webhooks.url !== undefined ? String(patch.webhooks.url || '').trim().slice(0, 500) : (curWh.url || ''),
          events: Array.isArray(patch.webhooks.events) ? patch.webhooks.events.map(String).slice(0, 10) : (curWh.events || ['disconnect', 'failover', 'panic']),
        };
      }
      if (patch.panicShortcut !== undefined) {
        next.panicShortcut = String(patch.panicShortcut || 'Ctrl+Shift+X').trim().slice(0, 32);
      }
      if (Array.isArray(patch.chainHops)) {
        next.chainHops = patch.chainHops.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 8);
      }
      if (patch.activeIspPreset !== undefined) {
        next.activeIspPreset = String(patch.activeIspPreset || '').trim().slice(0, 40);
      }
      if (patch.splitDns && typeof patch.splitDns === 'object') {
        next.splitDns = normalizeSplitDns(patch.splitDns, next.splitDns);
      }
      if (patch.healthBenchmark && typeof patch.healthBenchmark === 'object') {
        const curHb = next.healthBenchmark || {};
        next.healthBenchmark = {
          ...curHb,
          enabled: patch.healthBenchmark.enabled !== undefined ? Boolean(patch.healthBenchmark.enabled) : Boolean(curHb.enabled),
          intervalMin: Math.max(5, Math.min(240, Number(patch.healthBenchmark.intervalMin || curHb.intervalMin || 15))),
          autoSwitchOnDrop: patch.healthBenchmark.autoSwitchOnDrop !== undefined ? Boolean(patch.healthBenchmark.autoSwitchOnDrop) : Boolean(curHb.autoSwitchOnDrop),
          webhookSummary: patch.healthBenchmark.webhookSummary !== undefined ? Boolean(patch.healthBenchmark.webhookSummary) : Boolean(curHb.webhookSummary),
        };
      }

      const uiOnlyKeys = new Set([
        'language', 'compactMode', 'tooltipMode', 'autoStart', 'autoConnect',
        'desktopNotifications', 'clipboardMonitor', 'chaff', 'operatorAutoSwitch',
        'geoIspAutoProfile', 'telegramDeadDrop', 'dnstt', 'psiphon', 'autopilot',
        'theme', 'customThemes', 'automationRules', 'gfwRulesMeta', 'notifications',
        'freeHealthMonitor', 'dpiUnblocker', 'webhooks', 'panicShortcut',
        'healthBenchmark', 'activeIspPreset',
      ]);
      const needsEngineRestart = Object.keys(patch).some((k) => !uiOnlyKeys.has(k));
      store.update((s) => { s.settings = next; });
      if (typeof options.onSettingsChanged === 'function') {
        try { options.onSettingsChanged(store.get().settings); } catch {}
      }
      const warning = needsEngineRestart ? await restartIfRunning() : null;
      broadcastState();
      sendJson(res, 200, { ok: true, state: publicState(), warning });
      return;
    }

    if (resource === 'rules' && rest[0] === 'simulate' && method === 'POST') {
      const body = await readBody(req);
      const host = String(body.host || '').trim().toLowerCase();
      const processName = String(body.process || '').trim().toLowerCase();
      const st = store.get();
      const rules = st.rules || {};
      let route = 'proxy';
      let reason = 'هیچ قانون خاصی اعمال نشد؛ مسیر پیش‌فرض پروکسی است.';
      // app rules
      if (processName) {
        const appRule = (rules.appRules || []).find((r) => String(r.process || '').toLowerCase() === processName);
        if (appRule) {
          if (appRule.action === 'direct') { route = 'direct'; reason = `قانون برنامه «${appRule.process}»: مستقیم`; }
          else if (appRule.action === 'block') { route = 'block'; reason = `قانون برنامه «${appRule.process}»: مسدود`; }
          else if (appRule.action === 'proxy') { route = 'proxy'; reason = `قانون برنامه «${appRule.process}»: پروکسی`; }
        }
      }
      // domain rules
      if (route === 'proxy' || route === 'direct') {
        const domain = host;
        if (rules.blockDomains && rules.blockDomains.some((d) => domain.includes(String(d).toLowerCase()))) { route = 'block'; reason = 'دامنه در لیست مسدودسازی است.'; }
        else if (rules.directDomains && rules.directDomains.some((d) => domain.includes(String(d).toLowerCase()))) { route = 'direct'; reason = 'دامنه در لیست مستقیم است.'; }
        else if (rules.proxyDomains && rules.proxyDomains.some((d) => domain.includes(String(d).toLowerCase()))) { route = 'proxy'; reason = 'دامنه در لیست پروکسی است.'; }
      }
      // iran direct heuristic
      if (route === 'proxy' && rules.iranDirect && /\.ir$/.test(host)) { route = 'direct'; reason = 'دامنه .ir با قانون «عبور مستقیم ایران» مستقیم شد.'; }
      return sendJson(res, 200, { ok: true, host, process: processName, route, reason });
    }

    if (resource === 'profiles' && method === 'GET') {
      return sendJson(res, 200, { ok: true, profiles: store.get().profiles || [] });
    }

    if (resource === 'profiles' && method === 'POST') {
      const body = await readBody(req);
      const action = String(body.action || 'save').trim();
      if (action === 'save') {
        const name = String(body.name || '').trim().slice(0, 60);
        if (!name) return httpError(res, 400, 'نام پروفایل الزامی است');
        const profile = { id: randomId(10), name, settings: JSON.parse(JSON.stringify(store.get().settings)), createdAt: Date.now() };
        store.update((s) => { if (!Array.isArray(s.profiles)) s.profiles = []; s.profiles.push(profile); });
        broadcastState();
        return sendJson(res, 200, { ok: true, profile, state: publicState() });
      }
      if (action === 'apply') {
        const id = String(body.id || '');
        const p = (store.get().profiles || []).find((x) => x.id === id);
        if (!p) return httpError(res, 404, 'پروفایل پیدا نشد');
        store.update((s) => { s.settings = JSON.parse(JSON.stringify(p.settings)); });
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, state: publicState(), warning });
      }
      if (action === 'delete') {
        const id = String(body.id || '');
        store.update((s) => { s.profiles = (s.profiles || []).filter((x) => x.id !== id); });
        broadcastState();
        return sendJson(res, 200, { ok: true, state: publicState() });
      }
      return httpError(res, 400, 'عملیات پروفایل نامعتبر است');
    }

    if (resource === 'rules' && rest[0] === 'sets-status' && method === 'GET') {
      const runtimeDir = path.join(dataDir, 'runtime');
      const items = Object.keys(REMOTE_RULESETS).map((tag) => {
        const local = findLocalRuleSet(tag, runtimeDir, resourcesDir);
        let size = 0;
        let updatedAt = null;
        if (local) {
          try {
            const st = fs.statSync(local);
            size = st.size;
            updatedAt = st.mtimeMs;
          } catch {}
        }
        return { tag, cached: Boolean(local), path: local || null, size, updatedAt };
      });
      return sendJson(res, 200, { ok: true, items });
    }

    if (resource === 'rules' && rest[0] === 'update-sets' && method === 'POST') {
      const cacheDir = ensureDir(path.join(dataDir, 'runtime', 'rules-cache'));
      const updated = [];
      const errors = [];
      for (const [tag, remoteUrl] of Object.entries(REMOTE_RULESETS)) {
        try {
          const proxyPort = engine.status === 'running' && engine.mixedPort && !engine.auth ? engine.mixedPort : null;
          let buf;
          try {
            buf = await httpGetBuffer(remoteUrl, { proxyPort, timeout: 25000 });
          } catch (e1) {
            if (!proxyPort) throw e1;
            buf = await httpGetBuffer(remoteUrl, { proxyPort: null, timeout: 25000 });
          }
          if (buf.length < 64) throw new Error('فایل دریافتی معتبر نیست');
          const dest = path.join(cacheDir, `${tag}.srs`);
          fs.writeFileSync(dest, buf);
          updated.push({ tag, size: buf.length });
        } catch (err) {
          errors.push({ tag, error: err.message });
        }
      }
      const warning = updated.length ? await restartIfRunning() : null;
      return sendJson(res, updated.length ? 200 : 502, {
        ok: updated.length > 0,
        updated,
        errors,
        warning,
        error: updated.length ? undefined : (errors[0] && errors[0].error) || 'دریافت قوانین ناموفق بود',
      });
    }

    if (resource === 'rules' && rest[0] === 'presets' && method === 'GET') {
      return sendJson(res, 200, { ok: true, presets: Object.values(RULE_PRESETS) });
    }

    if (resource === 'rules' && rest[0] === 'apply-preset' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const preset = RULE_PRESETS[String(body.id || '')];
      if (!preset) return httpError(res, 404, 'قالب قانون پیدا نشد');
      const targetKey = preset.action === 'direct' ? 'directDomains' : (preset.action === 'block' ? 'blockDomains' : 'proxyDomains');
      const st = store.get();
      const cur = Array.isArray(st.rules[targetKey]) ? st.rules[targetKey] : [];
      st.rules[targetKey] = cleanLines([...cur, ...preset.domains], 4000);
      store.addEvent('rules', `قالب قانون «${preset.nameFa}» اعمال شد (${preset.domains.length} دامنه)`, { ok: true });
      store.save();
      const warning = await restartIfRunning();
      broadcastState();
      return sendJson(res, 200, { ok: true, preset, state: publicState(), warning });
    }

    if (resource === 'rules' && rest[0] === 'export' && method === 'GET') {
      const st = store.get();
      return sendJson(res, 200, {
        ok: true,
        data: {
          routingMode: st.routingMode,
          rules: st.rules,
          splitDns: st.settings.splitDns,
          exportedAt: new Date().toISOString(),
          version: APP_VERSION,
        },
      });
    }

    if (resource === 'rules' && rest[0] === 'import' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const data = body.data && typeof body.data === 'object' ? body.data : body;
      const incoming = data.rules && typeof data.rules === 'object' ? data.rules : null;
      if (!incoming) return httpError(res, 400, 'ساختار JSON قوانین نامعتبر است');
      const st = store.get();
      if (data.routingMode && ['smart', 'global', 'direct'].includes(data.routingMode)) st.routingMode = data.routingMode;
      st.rules = {
        ...st.rules,
        iranDirect: incoming.iranDirect !== undefined ? Boolean(incoming.iranDirect) : st.rules.iranDirect,
        adBlock: incoming.adBlock !== undefined ? Boolean(incoming.adBlock) : st.rules.adBlock,
        directDomains: incoming.directDomains ? cleanLines(incoming.directDomains, 4000) : st.rules.directDomains,
        proxyDomains: incoming.proxyDomains ? cleanLines(incoming.proxyDomains, 4000) : st.rules.proxyDomains,
        blockDomains: incoming.blockDomains ? cleanLines(incoming.blockDomains, 4000) : st.rules.blockDomains,
        appRules: Array.isArray(incoming.appRules) ? incoming.appRules.slice(0, 200) : st.rules.appRules,
      };
      if (data.splitDns && typeof data.splitDns === 'object') {
        st.settings.splitDns = normalizeSplitDns(data.splitDns, st.settings.splitDns);
      }
      store.save();
      const warning = await restartIfRunning();
      broadcastState();
      return sendJson(res, 200, { ok: true, state: publicState(), warning });
    }

    if (resource === 'rules' && method === 'POST') {
      const body = await readBody(req);
      const state = store.get();
      const next = { ...state.rules };
      if (body.routingMode !== undefined) {
        if (!['smart', 'global', 'direct'].includes(body.routingMode)) return httpError(res, 400, 'حالت مسیریابی نامعتبر است');
        state.routingMode = body.routingMode;
      }
      if (body.iranDirect !== undefined) next.iranDirect = Boolean(body.iranDirect);
      if (body.adBlock !== undefined) next.adBlock = Boolean(body.adBlock);
      if (body.directDomains !== undefined) next.directDomains = cleanLines(body.directDomains, 4000);
      if (body.proxyDomains !== undefined) next.proxyDomains = cleanLines(body.proxyDomains, 4000);
      if (body.blockDomains !== undefined) next.blockDomains = cleanLines(body.blockDomains, 4000);
      state.rules = next;
      store.save();
      const warning = await restartIfRunning();
      broadcastState();
      sendJson(res, 200, { ok: true, state: publicState(), warning });
      return;
    }

    if (resource === 'app-rules' && method === 'POST' && rest.length === 0) {
      const body = await readBody(req);
      const processName = String(body.process || '').trim().slice(0, 260);
      const action = String(body.action || '');
      if (!processName) return httpError(res, 400, 'نام برنامه را وارد کنید (مثلاً telegram.exe)');
      if (!['direct', 'proxy', 'block'].includes(action)) return httpError(res, 400, 'عملکرد قانون برنامه نامعتبر است');
      const state = store.get();
      const rule = { id: require('crypto').randomUUID().replace(/-/g, '').slice(0, 10), process: processName, action };
      state.rules.appRules.push(rule);
      store.save();
      const warning = await restartIfRunning();
      broadcastState();
      sendJson(res, 200, { ok: true, rule, state: publicState(), warning });
      return;
    }

    if (resource === 'app-rules' && method === 'DELETE' && rest[0]) {
      const state = store.get();
      const before = state.rules.appRules.length;
      state.rules.appRules = state.rules.appRules.filter((r) => r.id !== rest[0]);
      if (state.rules.appRules.length === before) return httpError(res, 404, 'قانون برنامه پیدا نشد');
      store.save();
      const warning = await restartIfRunning();
      broadcastState();
      sendJson(res, 200, { ok: true, state: publicState(), warning });
      return;
    }

    if (resource === 'system-proxy' && rest[0] === 'cleanup' && method === 'POST') {
      if (!capabilities().systemProxy) {
        return httpError(res, 400, 'پروکسی سیستم‌عامل روی این سیستم پشتیبانی نمی‌شود');
      }
      if (engine.status === 'running') return httpError(res, 409, 'ابتدا اتصال را قطع کنید');
      const result = await disableSystemProxy(process.platform, engine.backupFile, { force: true });
      broadcastState();
      sendJson(res, result.ok ? 200 : 400, { ok: result.ok, message: result.message, error: result.ok ? undefined : result.message, state: publicState() });
      return;
    }

    if (resource === 'diagnostics' && method === 'GET') {
      sendJson(res, 200, { ok: true, diagnostics: engine.diagnostics(), app: publicState().app });
      return;
    }

    if (resource === 'tools' && rest.length === 0 && method === 'GET') {
      const current = `sing-box ${CURRENT_VERSION}`;
      let latest = null;
      let assetUrl = null;
      try {
        const info = await getLatestRelease();
        latest = { tag: info.tag, version: info.version, url: info.htmlUrl, assetUrl: info.url, publishedAt: '' };
        assetUrl = info.url;
      } catch {}
      sendJson(res, 200, { ok: true, current, currentVersion: CURRENT_VERSION, latest, assetUrl, canUpdate: true });
      return;
    }

    if (resource === 'tools' && rest.length === 0 && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const action = body && body.action ? body.action : 'update';
      const sidecarKindMatch = String(action).match(/^install-(psiphon|dnstt|i2p|icmp|cloudflared|openvpn|hysteria|gost)$/);
      if (!['update', 'install-engine', 'install-xray', 'install-mihomo', 'install-tor'].includes(action) && !sidecarKindMatch) {
        return httpError(res, 400, 'عملیات نامعتبر');
      }
      if (installer.running) return httpError(res, 409, 'یک دانلود دیگر در حال انجام است.');
      if ((action === 'update' || action === 'install-engine' || action === 'install-xray' || action === 'install-mihomo') && engine.status === 'running') {
        return httpError(res, 400, 'ابتدا اتصال را قطع کنید، سپس عملیات را اجرا کنید.');
      }
      if (action === 'install-tor' && (tor.status === 'running' || tor.status === 'bootstrapping')) {
        return httpError(res, 400, 'ابتدا Tor را متوقف کنید.');
      }
      if (sidecarKindMatch) {
        const scKind = sidecarKindMatch[1] === 'cloudflared' ? 'relay' : sidecarKindMatch[1];
        if (sidecars[scKind] && (sidecars[scKind].status === 'running' || sidecars[scKind].status === 'starting')) {
          await sidecars.stopSidecar(scKind).catch(() => {});
        }
      }
      // If the VPN is already up (GitHub / torproject often blocked) tunnel the download through it.
      const proxyPort = engine.status === 'running' && engine.mixedPort && !engine.auth ? engine.mixedPort : null;
      installer = { running: true, kind: action, message: 'در حال شروع...', error: null, finishedAt: null };
      broadcastState();
      const onStatus = (message) => {
        if (installer.message === message) return;
        installer.message = message;
        broadcastState();
      };
      try {
        let result;
        let message;
        if (action === 'install-tor') {
          result = await installTor({ proxyPort, onStatus });
          message = `Tor ${result.version} نصب شد.`;
        } else if (action === 'install-xray') {
          result = await installXray({ proxyPort, onStatus });
          message = `Xray-core (${result.version}) نصب شد.`;
        } else if (action === 'install-mihomo') {
          result = await installMihomo({ proxyPort, onStatus });
          message = `Mihomo (${result.version}) نصب شد.`;
        } else if (sidecarKindMatch) {
          result = await installSidecar(sidecarKindMatch[1], { proxyPort, onStatus });
          message = `${SIDECAR_INSTALLERS[sidecarKindMatch[1]].label} نصب شد.`;
        } else if (action === 'install-engine') {
          result = await installEngine({ mode: 'pinned', proxyPort, onStatus });
          message = `sing-box ${result.version} نصب شد.`;
        } else {
          result = await installUpdate({ proxyPort, onStatus });
          message = `sing-box به نسخه ${result.version} به‌روزرسانی شد.`;
        }
        installer = { running: false, kind: action, message, error: null, finishedAt: Date.now() };
        broadcastState();
        sendJson(res, 200, { ok: true, message, ...result, sidecars: sidecars.statusInfo() });
      } catch (err) {
        installer = { running: false, kind: action, message: '', error: err.message || 'عملیات ناموفق بود', finishedAt: Date.now() };
        broadcastState();
        httpError(res, 500, installer.error);
      }
      return;
    }

    if (resource === 'dpi') {
      if (rest[0] === 'profiles' && method === 'GET') {
        return sendJson(res, 200, {
          ok: true,
          network: detectNetworkContext(),
          profiles: (store.get().settings && store.get().settings.ispProfiles) || {},
        });
      }
      if (rest[0] === 'probe' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const st = store.get();
        const activeNode = (st.nodes || []).find((n) => n.id === st.selected) || (st.nodes || [])[0] || null;
        const targetHost = String(body.host || (activeNode && activeNode.host) || '1.1.1.1').trim();
        const targetPort = Number(body.port || (activeNode && activeNode.port) || 443);
        const targetSni = String(body.sni || (activeNode && activeNode.outbound && activeNode.outbound.tls && activeNode.outbound.tls.server_name) || 'www.cloudflare.com').trim();
        const result = await probeDpiProfile({ host: targetHost, port: targetPort, sni: targetSni });
        let warning = null;
        store.update((s) => {
          if (!s.settings.ispProfiles) s.settings.ispProfiles = {};
          s.settings.ispProfiles[result.networkKey] = {
            ...result.recommended,
            dpiType: result.dpiType,
            updatedAt: Date.now(),
            iface: result.network.iface,
            subnet: result.network.subnet,
          };
          if (body.apply) {
            s.settings.fragmentEnabled = Boolean(result.recommended.fragmentEnabled);
            s.settings.fragmentPreset = result.recommended.fragmentPreset;
            s.settings.fragmentFallbackDelay = result.recommended.fragmentFallbackDelay;
            s.settings.recordFragment = Boolean(result.recommended.recordFragment);
          }
        });
        if (body.apply) {
          store.addEvent('dpi-tuner', `پروفایل ضدسانسور شبکه (${result.recommended.fragmentPreset}) اعمال شد`, { ok: true });
          warning = await restartIfRunning();
        }
        broadcastState();
        return sendJson(res, 200, { ok: true, ...result, applied: Boolean(body.apply), state: publicState(), warning });
      }
      if (rest[0] === 'apply-profile' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const key = String(body.networkKey || detectNetworkContext().networkKey);
        const prof = store.get().settings.ispProfiles && store.get().settings.ispProfiles[key];
        if (!prof) return httpError(res, 404, 'پروفایل ذخیره شده برای این شبکه پیدا نشد');
        store.update((s) => {
          s.settings.fragmentEnabled = Boolean(prof.fragmentEnabled);
          s.settings.fragmentPreset = prof.fragmentPreset || 'standard';
          s.settings.fragmentFallbackDelay = prof.fragmentFallbackDelay || '200ms';
          s.settings.recordFragment = Boolean(prof.recordFragment);
        });
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, state: publicState(), warning });
      }
    }

    if (resource === 'engine' && rest[0] === 'circuit-reset' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      engine.resetCircuitBreaker(body.nodeId || null);
      broadcastState();
      return sendJson(res, 200, { ok: true, state: publicState() });
    }

    if (resource === 'clean-ip') {
      if (rest[0] === 'pool' && method === 'GET') {
        return sendJson(res, 200, { ok: true, network: detectNetworkContext(), pool: store.get().cleanIpPool || {} });
      }
      if (rest[0] === 'pool' && rest[1] === 'scan' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const endpoints = await scanCleanCloudflareIps({ port: body.port || 443, hosts: body.hosts });
        const ctx = detectNetworkContext();
        const saved = recordCleanIps(store, ctx.networkKey, endpoints);
        broadcastState();
        return sendJson(res, 200, { ok: true, networkKey: ctx.networkKey, endpoints, pool: saved, state: publicState() });
      }
      if (rest[0] === 'rotate' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const ctx = detectNetworkContext();
        const st = store.get();
        const targets = body.nodeId
          ? [store.findNode(body.nodeId)].filter(Boolean)
          : (st.nodes || []).filter((n) => isCdnCandidateNode(n));
        if (!targets.length) return httpError(res, 400, 'هیچ نود CDN برای چرخش IP پیدا نشد');
        const rotated = [];
        for (const node of targets) {
          const picked = pickCleanIpFromPool(store, ctx.networkKey, node.host);
          if (!picked) continue;
          const ob = node.outbound || {};
          const oldHost = ob.server || node.host;
          if (ob.tls && ob.tls.enabled && !ob.tls.server_name && oldHost && !/^\d+\.\d+\.\d+\.\d+$/.test(oldHost)) {
            ob.tls.server_name = oldHost;
          }
          if (ob.transport && ob.transport.type === 'ws' && (!ob.transport.headers || !ob.transport.headers.Host) && oldHost && !/^\d+\.\d+\.\d+\.\d+$/.test(oldHost)) {
            ob.transport.headers = { ...(ob.transport.headers || {}), Host: oldHost };
          }
          ob.server = picked.ip;
          node.host = picked.ip;
          node.outbound = ob;
          node.raw = outboundToShareLink(node);
          node.key = nodeKey(node);
          rotated.push({ id: node.id, name: node.name, ip: picked.ip, ms: picked.ms });
        }
        if (!rotated.length) return httpError(res, 400, 'استخر IP تمیز برای این شبکه خالی است؛ ابتدا اسکن انجام دهید');
        store.addEvent('clean-ip', `چرخش IP تمیز برای ${rotated.length} نود CDN انجام شد`, { ok: true });
        store.save();
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, rotated, state: publicState(), warning });
      }
    }

    if (resource === 'unblocker') {
      if (rest[0] === 'status' && method === 'GET') {
        return sendJson(res, 200, { ok: true, unblocker: unblocker.statusInfo() });
      }
      if (rest[0] === 'start' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const st = store.get();
        const cur = (st.settings && st.settings.dpiUnblocker) || { preset: 'balanced', port: 2089, dohServer: '1.1.1.1', setSystemProxy: false };
        const p = body.port !== undefined ? Number(body.port) : Number(cur.port || 2089);
        if (!Number.isInteger(p) || p < 1024 || p > 65535) {
          return httpError(res, 400, 'پورت باید بین ۱۰۲۴ تا ۶۵۵۳۵ باشد');
        }
        const cfg = {
          preset: DPI_PRESETS[body.preset] ? body.preset : (cur.preset || 'balanced'),
          port: p,
          dohServer: DOH_ENDPOINTS[body.dohServer] ? body.dohServer : (cur.dohServer || '1.1.1.1'),
          setSystemProxy: body.setSystemProxy !== undefined ? Boolean(body.setSystemProxy) : Boolean(cur.setSystemProxy),
        };
        if (cfg.setSystemProxy && engine.status === 'running' && engine.mode === 'system') {
          cfg.setSystemProxy = false;
        }
        store.update((s) => { s.settings.dpiUnblocker = cfg; });
        try {
          if (unblocker.status === 'running') await unblocker.stop();
          const info = await unblocker.start(cfg);
          store.addEvent('dpi-unblocker', `بازکننده مستقیم بدون VPN روی پورت ${info.port} روشن شد (${cfg.preset})`, { ok: true });
          store.save();
          broadcastState();
          return sendJson(res, 200, { ok: true, unblocker: info, state: publicState() });
        } catch (err) {
          broadcastState();
          return httpError(res, 400, err.message);
        }
      }
      if (rest[0] === 'stop' && method === 'POST') {
        const info = await unblocker.stop();
        store.addEvent('dpi-unblocker', 'بازکننده مستقیم بدون VPN متوقف شد', { ok: true });
        store.save();
        broadcastState();
        return sendJson(res, 200, { ok: true, unblocker: info, state: publicState() });
      }
    }

    if (resource === 'stego') {
      if (rest[0] === 'encode' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const st = store.get();
        let text = String(body.text || '').trim();
        if (!text) {
          const ids = Array.isArray(body.ids) && body.ids.length ? new Set(body.ids) : null;
          const list = (st.nodes || []).filter((n) => !ids || ids.has(n.id));
          text = list.map((n) => n.raw || '').filter(Boolean).join('\n');
        }
        if (!text) return httpError(res, 400, 'هیچ کانفیگ یا متنی برای پنهان‌سازی وجود ندارد');
        const format = ['png', 'json', 'text'].includes(body.format) ? body.format : 'png';
        const password = String(body.password || '');
        if (format === 'png') {
          const buf = encodeStegoPng(text, password);
          return sendJson(res, 200, {
            ok: true,
            format: 'png',
            dataUrl: `data:image/png;base64,${buf.toString('base64')}`,
            filename: `sayeban-stealth-${new Date().toISOString().slice(0, 10)}.png`,
          });
        }
        const cover = encodeStegoCover(text, password, format);
        return sendJson(res, 200, { ok: true, format, content: cover });
      }
      if (rest[0] === 'decode' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const password = String(body.password || '');
        let extracted = '';
        try {
          if (body.pngBase64) {
            const b64 = String(body.pngBase64).replace(/^data:image\/png;base64,/i, '');
            extracted = decodeStegoPng(Buffer.from(b64, 'base64'), password);
          } else {
            extracted = decodeStegoCover(body.content || '', password);
          }
        } catch (err) {
          return httpError(res, 400, err.message);
        }
        const parsed = parseAnyContent(extracted);
        let added = 0;
        let warning = null;
        if (body.import && parsed.nodes && parsed.nodes.length) {
          const existingKeys = new Set((store.get().nodes || []).map((n) => n.key || nodeKey(n)));
          const toAdd = parsed.nodes.filter((n) => !existingKeys.has(nodeKey(n)));
          if (toAdd.length) {
            const resAdd = store.addNodes(toAdd, {});
            added = resAdd.length;
            store.addEvent('stego-import', `${added} کانفیگ از بسته استگانوگرافی استخراج و اضافه شد`, { ok: true });
            store.save();
            warning = await restartIfRunning();
            broadcastState();
          }
        }
        return sendJson(res, 200, {
          ok: true,
          extracted,
          nodesFound: parsed.nodes ? parsed.nodes.length : 0,
          added,
          warning,
          state: publicState(),
        });
      }
    }

    if (resource === 'lan' && rest[0] === 'guest') {
      const st = store.get();
      const now = Date.now();
      st.guestUsers = (st.guestUsers || []).filter((g) => !g.expiresAt || g.expiresAt > now);
      if (method === 'GET' && !rest[1]) {
        const activePort = engine.status === 'running' && engine.mixedPort ? engine.mixedPort : (st.settings.localPort || 2080);
        const guestPort = st.settings.authEnabled ? activePort : (activePort < 65535 ? activePort + 1 : activePort - 1);
        const lan = getLanInfo(guestPort, true, { enabled: false });
        return sendJson(res, 200, { ok: true, guests: st.guestUsers, guestPort, ips: lan.ips || [] });
      }
      if (method === 'POST' && !rest[1]) {
        const body = await readBody(req).catch(() => ({}));
        const ttlMin = Math.max(5, Math.min(1440, Number(body.ttlMinutes) || 60));
        const guest = {
          id: randomId(8),
          label: String(body.label || 'مهمان موقت').trim().slice(0, 40) || 'مهمان موقت',
          username: `guest-${randomId(5)}`,
          password: randomId(10),
          ttlMinutes: ttlMin,
          createdAt: now,
          expiresAt: now + ttlMin * 60 * 1000,
        };
        st.guestUsers.push(guest);
        store.addEvent('lan-guest', `دسترسی موقت LAN «${guest.label}» برای ${ttlMin} دقیقه ایجاد شد`, { ok: true });
        store.save();
        const warning = await restartIfRunning();
        broadcastState();
        const activePort = engine.status === 'running' && engine.mixedPort ? engine.mixedPort : (st.settings.localPort || 2080);
        const guestPort = st.settings.authEnabled ? activePort : (activePort < 65535 ? activePort + 1 : activePort - 1);
        const lan = getLanInfo(guestPort, true, { enabled: false });
        return sendJson(res, 200, { ok: true, guest, guestPort, ips: lan.ips || [], state: publicState(), warning });
      }
      if (method === 'DELETE' && rest[1]) {
        const before = st.guestUsers.length;
        st.guestUsers = st.guestUsers.filter((g) => g.id !== rest[1]);
        if (st.guestUsers.length === before) return httpError(res, 404, 'دسترسی مهمان پیدا نشد');
        store.save();
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, state: publicState(), warning });
      }
    }

    if (resource === 'chaff') {
      if (rest[0] === 'status' && method === 'GET') {
        return sendJson(res, 200, { ok: true, chaff: chaff.status() });
      }
      if (rest[0] === 'toggle' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const st = store.get();
        const cur = st.settings.chaff || { enabled: false, intensity: 'low', humanBurst: false, targets: ['www.aparat.com', 'www.digikala.com', 'www.cloudflare.com'] };
        const intensity = ['low', 'medium', 'high'].includes(body.intensity) ? body.intensity : (cur.intensity || 'low');
        const targets = body.targets !== undefined ? cleanLines(body.targets, 12) : (cur.targets || []);
        const nextCfg = {
          enabled: body.enabled !== undefined ? Boolean(body.enabled) : !cur.enabled,
          intensity,
          humanBurst: body.humanBurst !== undefined ? Boolean(body.humanBurst) : Boolean(cur.humanBurst),
          targets: targets.length ? targets : ['www.aparat.com', 'www.digikala.com', 'www.cloudflare.com'],
        };
        st.settings.chaff = nextCfg;
        chaff.configure(nextCfg);
        store.addEvent('chaff', `ترافیک پوششی ضدتحلیل ${nextCfg.enabled ? 'فعال' : 'متوقف'} شد (${nextCfg.intensity})`, { ok: true });
        store.save();
        broadcastState();
        return sendJson(res, 200, { ok: true, chaff: chaff.status(), state: publicState() });
      }
      if (rest[0] === 'burst' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const burst = await chaff.triggerBurst(body.target || null);
        broadcastState();
        return sendJson(res, 200, { ok: true, burst, chaff: chaff.status(), state: publicState() });
      }
    }

    if (resource === 'canary') {
      if (rest[0] === 'history' && method === 'GET') {
        const tl = store.get().canaryTimeline || [];
        return sendJson(res, 200, { ok: true, timeline: tl, latest: tl.length ? tl[tl.length - 1] : null });
      }
      if (rest[0] === 'scan' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const st = store.get();
        if (!Array.isArray(st.canaryTimeline)) st.canaryTimeline = [];
        const prevEntry = st.canaryTimeline.length ? st.canaryTimeline[st.canaryTimeline.length - 1] : null;
        const entry = await runCanaryRadar({
          quicHost: String(body.quicHost || '1.1.1.1').trim(),
          dohHost: String(body.dohHost || '1.1.1.1').trim(),
          sni: String(body.sni || 'www.cloudflare.com').trim(),
          timeoutMs: Number(body.timeoutMs || 2200),
          prevEntry,
        });
        st.canaryTimeline.push(entry);
        if (st.canaryTimeline.length > 60) st.canaryTimeline = st.canaryTimeline.slice(-60);
        if (entry.shifts && entry.shifts.length) {
          store.addEvent('canary-radar', `رادار سانسور تغییر جدید ثبت کرد: ${entry.shifts.join(', ')}`, { ok: false });
        } else {
          store.addEvent('canary-radar', `اسکن رادار سانسور کامل شد (QUIC:${entry.quic443 ? 'OK' : 'Drop'} / DoH:${entry.dohOk ? 'OK' : 'Fail'})`, { ok: true });
        }
        store.save();
        broadcastState();
        return sendJson(res, 200, { ok: true, entry, timeline: st.canaryTimeline, state: publicState() });
      }
    }

    if (resource === 'nodes' && rest[0] && rest[1] === 'adapt-tls' && method === 'POST') {
      const node = store.findNode(rest[0]);
      if (!node) return httpError(res, 404, 'کانفیگ پیدا نشد');
      const body = await readBody(req).catch(() => ({}));
      const candidates = Array.isArray(body.candidates) ? body.candidates : [];
      const apply = Boolean(body.apply);
      try {
        const resAdapt = await adaptNodeTlsProfile(node, { candidates, apply });
        let warning = null;
        if (apply) {
          node.key = nodeKey(node);
          store.addEvent('adapt-tls', `پروفایل TLS و SNI «${node.name}» روی ${resAdapt.proposal.sni} تنظیم شد`, { ok: true });
          store.save();
          warning = await restartIfRunning();
          broadcastState();
        }
        return sendJson(res, 200, { ok: true, ...resAdapt, warning, state: publicState() });
      } catch (err) {
        return httpError(res, 400, err.message);
      }
    }

    if (resource === 'p2p') {
      if (rest[0] === 'sessions' && method === 'GET' && !rest[1]) {
        return sendJson(res, 200, { ok: true, sessions: p2p.listSessions() });
      }
      if (rest[0] === 'sessions' && rest[1] && method === 'DELETE') {
        if (!p2p.revokeSession(rest[1])) return httpError(res, 404, 'نشست P2P پیدا نشد');
        broadcastState();
        return sendJson(res, 200, { ok: true, sessions: p2p.listSessions(), state: publicState() });
      }
      if (rest[0] === 'offer' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const st = store.get();
        const ids = Array.isArray(body.ids) && body.ids.length ? new Set(body.ids) : null;
        const nodes = (st.nodes || []).filter((n) => !n.quarantine && (!ids || ids.has(n.id)));
        if (!nodes.length) return httpError(res, 400, 'هیچ کانفیگی برای اشتراک‌گذاری P2P وجود ندارد');
        const lan = getLanInfo(port, true, { enabled: false });
        const lanHost = body.lanHost || (lan.ips && lan.ips[0] && lan.ips[0].ip) || '127.0.0.1';
        const offer = p2p.createOffer({
          nodes,
          label: body.label || 'Sayeban Peer',
          ttlMinutes: body.ttlMinutes || 15,
          lanHost,
          webPort: port,
        });
        store.addEvent('p2p', `نشست P2P رمزنگاری‌شده با ${offer.count} کانفیگ ایجاد شد`, { ok: true });
        broadcastState();
        return sendJson(res, 200, { ok: true, ...offer, sessions: p2p.listSessions(), state: publicState() });
      }
      if (rest[0] === 'exchange' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        try {
          const packet = p2p.respondToExchange({
            sessionId: String(body.sessionId || ''),
            peerPublicKeyB64: String(body.peerPublicKeyB64 || ''),
            pin: String(body.pin || ''),
          });
          broadcastState();
          return sendJson(res, 200, { ok: true, packet });
        } catch (err) {
          return httpError(res, 403, err.message);
        }
      }
      if (rest[0] === 'accept' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const pin = String(body.pin || '').trim();
        if (!pin) return httpError(res, 400, 'کد PIN الزامی است');
        let offer;
        try {
          offer = P2PShareManager.parseOfferToken(body.offerToken);
        } catch (err) {
          return httpError(res, 400, err.message);
        }
        const clientKeys = P2PShareManager.createClientEphemeralKeys();
        let packet = body.exchangePacket || null;
        if (!packet) {
          if (!offer.endpoint || !validHttpUrl(offer.endpoint)) {
            return httpError(res, 400, 'آدرس همتای P2P معتبر نیست');
          }
          let resp;
          try {
            resp = await fetch(offer.endpoint, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ sessionId: offer.id, peerPublicKeyB64: clientKeys.publicKeyB64, pin }),
              signal: AbortSignal.timeout(8000),
            });
          } catch (err) {
            return httpError(res, 502, `اتصال به همتا ناموفق بود: ${err.message}`);
          }
          const json = await resp.json().catch(() => ({}));
          if (!resp.ok || !json.ok || !json.packet) {
            return httpError(res, resp.status || 400, json.error || 'تبادل P2P ناموفق بود');
          }
          packet = json.packet;
        }
        let payload;
        try {
          payload = P2PShareManager.decryptExchangePacket({
            clientPrivateKeyPem: clientKeys.privateKeyPem,
            serverPublicKeyB64: packet.serverPublicKeyB64 || offer.pub,
            pin,
            salt: packet.salt,
            iv: packet.iv,
            tag: packet.tag,
            ciphertext: packet.ciphertext,
          });
        } catch {
          return httpError(res, 403, 'رمزگشایی P2P ناموفق بود (PIN یا کلید نامعتبر است)');
        }
        const linksText = Array.isArray(payload.links) ? payload.links.join('\n') : String(payload.links || '');
        const parsed = parseAnyContent(linksText);
        const existingKeys = new Set((store.get().nodes || []).map((n) => n.key || nodeKey(n)));
        const toAdd = (parsed.nodes || []).filter((n) => !existingKeys.has(nodeKey(n)));
        let added = [];
        if (toAdd.length) {
          added = store.addNodes(toAdd, {});
          store.addEvent('p2p-import', `${added.length} کانفیگ از همتای P2P («${payload.label || offer.label || 'Peer'}») دریافت شد`, { ok: true });
          store.save();
        }
        const warning = added.length ? await restartIfRunning() : null;
        broadcastState();
        return sendJson(res, 200, {
          ok: true,
          label: payload.label || offer.label || 'Peer',
          found: (parsed.nodes || []).length,
          added: added.length,
          skipped: (parsed.nodes || []).length - added.length,
          warning,
          state: publicState(),
        });
      }
    }

    if (resource === 'sla') {
      if (rest[0] === 'report' && method === 'GET') {
        const key = url.searchParams.get('networkKey') || null;
        return sendJson(res, 200, { ok: true, report: computeOperatorSlaReport(store, key) });
      }
      if (rest[0] === 'sample' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const bucket = recordOperatorSlaSample(store, body.networkKey || null, body);
        broadcastState();
        return sendJson(res, 200, { ok: true, bucket, report: computeOperatorSlaReport(store, body.networkKey || null), state: publicState() });
      }
      if (rest[0] === 'switch-best' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const report = computeOperatorSlaReport(store, body.networkKey || null);
        if (!report.bestNodeId) return httpError(res, 400, 'هیچ نود فعالی برای انتخاب در این شبکه وجود ندارد');
        const st = store.get();
        const chosen = store.findNode(report.bestNodeId);
        st.selected = report.bestNodeId;
        let needRestart = false;
        if (report.ispProfile) {
          st.settings.fragmentEnabled = Boolean(report.ispProfile.fragmentEnabled);
          st.settings.fragmentPreset = report.ispProfile.fragmentPreset || 'standard';
          st.settings.fragmentFallbackDelay = report.ispProfile.fragmentFallbackDelay || '200ms';
          st.settings.recordFragment = Boolean(report.ispProfile.recordFragment);
          needRestart = true;
        }
        store.addEvent('sla-switch', `سوئیچ به بهترین نود اپراتور ${report.networkKey}: «${chosen ? chosen.name : report.bestNodeId}»`, { ok: true });
        store.save();
        let warning = null;
        if (engine.status === 'running') {
          if (needRestart) warning = await restartIfRunning();
          else await engine.selectNode(st, report.bestNodeId).catch((e) => { warning = e.message; });
        }
        broadcastState();
        return sendJson(res, 200, { ok: true, switchedTo: chosen, report, warning, state: publicState() });
      }
    }

    if (resource === 'free') {
      if (rest[0] === 'harvest' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        try {
          const provider = String(body.provider || '').trim().toLowerCase();
          const feeds = provider === 'mahsang'
            ? PUBLIC_FREE_FEEDS.filter((f) => f.provider === 'mahsang')
            : PUBLIC_FREE_FEEDS;
          const result = await harvestFreeConfigs(store, {
            feeds: feeds.length ? feeds : PUBLIC_FREE_FEEDS,
            limit: Number(body.limit) || (provider === 'mahsang' ? 15 : 10),
            allowUnprobedFallback: Boolean(body.allowUnprobedFallback),
            subscriptionId: provider === 'mahsang' ? 'mahsang-free' : 'free-community',
            tag: provider === 'mahsang' ? 'mahsang' : 'free-auto',
          });
          const warning = result.added > 0 ? await restartIfRunning() : null;
          broadcastState();
          return sendJson(res, 200, { ok: true, ...result, warning, state: publicState() });
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      if (rest[0] === 'mahsang' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        try {
          const mahsaFeeds = PUBLIC_FREE_FEEDS.filter((f) => f.provider === 'mahsang');
          const feedFilter = String(body.feed || '').trim().toLowerCase();
          const selectedFeeds = (feedFilter && ['app', 'mci', 'mtn'].includes(feedFilter))
            ? mahsaFeeds.filter((f) => f.id === `mahsa-${feedFilter}`)
            : mahsaFeeds;
          const result = await harvestFreeConfigs(store, {
            feeds: selectedFeeds.length ? selectedFeeds : mahsaFeeds,
            limit: Math.min(25, Math.max(1, Number(body.limit) || 15)),
            allowUnprobedFallback: Boolean(body.allowUnprobedFallback),
            subscriptionId: 'mahsang-free',
            tag: 'mahsang',
          });
          // Ensure a dedicated refreshable MahsaNG subscription entry exists when nodes are added
          const st = store.get();
          const mahsaNodesCount = (st.nodes || []).filter((n) => n.subscriptionId === 'mahsang-free').length;
          if (mahsaNodesCount > 0 && !st.subscriptions.some((s) => s.id === 'mahsang-free')) {
            st.subscriptions.push({
              id: 'mahsang-free',
              name: 'MahsaNG Free',
              url: 'https://raw.githubusercontent.com/mahsanet/MahsaFreeConfig/main/app/sub.txt',
              mirrorUrls: [
                'https://cdn.jsdelivr.net/gh/mahsanet/MahsaFreeConfig@main/app/sub.txt',
                'https://raw.githubusercontent.com/mahsanet/MahsaFreeConfig/main/mci/sub_1.txt',
                'https://cdn.jsdelivr.net/gh/mahsanet/MahsaFreeConfig@main/mci/sub_1.txt',
                'https://raw.githubusercontent.com/mahsanet/MahsaFreeConfig/main/mtn/sub_1.txt',
                'https://cdn.jsdelivr.net/gh/mahsanet/MahsaFreeConfig@main/mtn/sub_1.txt',
              ],
              enabled: true,
              autoUpdateMin: 360,
              updatedAt: Date.now(),
              lastError: null,
              count: mahsaNodesCount,
              usage: {},
            });
            store.save();
          } else {
            const existingSub = st.subscriptions.find((s) => s.id === 'mahsang-free');
            if (existingSub) {
              existingSub.count = mahsaNodesCount;
              existingSub.updatedAt = Date.now();
              existingSub.lastError = null;
              store.save();
            }
          }
          const warning = result.added > 0 ? await restartIfRunning() : null;
          broadcastState();
          return sendJson(res, 200, { ok: true, subscriptionId: 'mahsang-free', ...result, warning, state: publicState() });
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      if (rest[0] === 'harvest-proxies' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        try {
          const type = ['all', 'socks5', 'http'].includes(body.type) ? body.type : 'all';
          const result = await harvestFreeProxies(store, {
            type,
            limit: Number(body.limit) || 10,
            allowUnprobedFallback: Boolean(body.allowUnprobedFallback),
          });
          const warning = result.added > 0 ? await restartIfRunning() : null;
          broadcastState();
          return sendJson(res, 200, { ok: true, ...result, warning, state: publicState() });
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      if (rest[0] === 'health-sweep' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        try {
          const curFm = (store.get().settings && store.get().settings.freeHealthMonitor) || {};
          const action = ['quarantine', 'delete'].includes(body.action) ? body.action : (curFm.action || 'quarantine');
          const summary = await runFreeHealthSweep(store, { action });
          broadcastState();
          return sendJson(res, 200, { ok: true, ...summary, state: publicState() });
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      if (rest[0] === 'quick-connect' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        try {
          const result = await runMagicFreeConnect({
            store,
            engine,
            tor,
            connectEngine: body.connect !== false,
          });
          broadcastState();
          return sendJson(res, 200, { ...result, state: publicState() });
        } catch (err) {
          broadcastState();
          return httpError(res, 400, err.userMessage || err.message);
        }
      }
      if (rest[0] === 'worker-bundle' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        try {
          const bundle = generateCloudServerlessBundle({
            provider: body.provider || 'cloudflare',
            workerHost: body.workerHost,
            uuid: body.uuid,
            cleanIp: body.cleanIp,
            wsPath: body.wsPath,
            relayHost: body.relayHost,
          });
          let importedNode = null;
          let warning = null;
          if (body.importNode && bundle.node) {
            importedNode = store.addNode(bundle.node, { fragment: bundle.node.fragment });
            store.addEvent('worker-import', `سرور شخصی ${bundle.provider} «${importedNode.name}» اضافه شد`, { ok: true });
            store.save();
            warning = await restartIfRunning();
            broadcastState();
          }
          return sendJson(res, 200, { ok: true, ...bundle, importedNode, warning, state: publicState() });
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      if (rest[0] === 'vpngate' && rest[1] === 'import' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const rawOvpn = String(body.ovpnConfig || '').trim();
        const ip = String(body.ip || '').trim();
        const port = Number(body.port) || 443;
        const countryShort = String(body.countryShort || 'XX').trim().toUpperCase().slice(0, 2);
        const countryLong = String(body.countryLong || '').trim().slice(0, 48);
        if (!rawOvpn || !ip) return httpError(res, 400, 'اطلاعات رله VPNGate ناقص است');
        const safeOvpn = sanitizeOvpnConfig(rawOvpn);
        const name = String(body.name || `VPNGate [${countryShort}] ${countryLong || ip}`).slice(0, 64);
        const node = store.addNode({
          name,
          protocol: 'openvpn',
          host: ip,
          port,
          country: countryShort,
          outbound: null,
          ovpnConfig: safeOvpn,
          raw: '',
          tags: ['vpngate', 'openvpn'],
        }, { subscriptionId: 'vpngate' });
        if (body.tcpMs != null) {
          const r = store.getResult(node.id);
          r.tcp = Number(body.tcpMs);
          r.tcpAt = Date.now();
        }
        store.addEvent('vpngate-import', `رله VPNGate «${node.name}» به لیست سرورها اضافه شد`, { ok: true });
        store.save();
        broadcastState();
        return sendJson(res, 200, {
          ok: true,
          node,
          openvpnBinaryExists: Boolean(sidecars.openvpnBin()),
          state: publicState(),
        });
      }
      if (rest[0] === 'vpngate' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        try {
          const resVg = await fetchVpnGateRelays({
            limit: Number(body.limit) || 12,
            probeTcp: body.probeTcp !== false,
            dataDir,
          });
          return sendJson(res, 200, {
            ok: true,
            ...resVg,
            openvpnBinaryExists: Boolean(sidecars.openvpnBin()),
          });
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      if (rest[0] === 'ssconf' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        try {
          const rawUrl = String(body.url || '').trim();
          const built = rawUrl
            ? await resolveSsConfLink(rawUrl)
            : parseSsConfPayload(body.payload || '', body.name || 'Outline Server');
          const added = store.addNode(built, { subscriptionId: 'outline-ssconf' });
          store.addEvent('ssconf-import', `کلید رایگان Outline «${added.name}» اضافه شد`, { ok: true });
          store.save();
          const warning = await restartIfRunning();
          broadcastState();
          return sendJson(res, 200, { ok: true, node: added, warning, state: publicState() });
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
    }

    if (resource === 'warp' && rest[0] === 'amnezia-conf' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const st = store.get();
      if (!st.settings.warp || !st.settings.warp.privateKey) {
        return httpError(res, 400, 'ابتدا یک کلید WARP رایگان بسازید');
      }
      if (body.amnezia && typeof body.amnezia === 'object') {
        store.update((s) => {
          s.settings.warp.amnezia = { ...s.settings.warp.amnezia, ...body.amnezia };
        });
      }
      const warpCfg = {
        ...store.get().settings.warp,
        ...(body.endpoint ? { endpoint: String(body.endpoint) } : {}),
        ...(body.port ? { port: Number(body.port) } : {}),
      };
      const configText = buildAmneziaWgConfig(warpCfg, store.get().settings.warp.amnezia || {});
      broadcastState();
      return sendJson(res, 200, { ok: true, configText, amnezia: store.get().settings.warp.amnezia, state: publicState() });
    }

    if (resource === 'tor' && rest[0] === 'bridge-presets' && method === 'GET') {
      return sendJson(res, 200, { ok: true, presets: Object.values(TOR_BRIDGE_PRESETS) });
    }

    if (resource === 'tor' && rest[0] === 'apply-preset' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const preset = TOR_BRIDGE_PRESETS[String(body.presetId || '').trim()];
      if (!preset) return httpError(res, 404, 'پریست پل Tor پیدا نشد');
      store.update((s) => {
        s.settings.tor = {
          ...s.settings.tor,
          useBridges: true,
          bridges: preset.lines,
        };
      });
      store.addEvent('tor-preset', `پل آماده Tor (${preset.nameFa}) تنظیم شد`, { ok: true });
      let torInfo = tor.statusInfo();
      let warning = null;
      if (body.start) {
        try {
          await tor.stop().catch(() => {});
          store.update((s) => { s.settings.tor.enabled = true; });
          torInfo = await tor.start(store.get().settings.tor);
          warning = await restartIfRunning();
        } catch (err) {
          store.update((s) => { s.settings.tor.enabled = false; });
          broadcastState();
          return httpError(res, 400, err.message);
        }
      }
      broadcastState();
      return sendJson(res, 200, { ok: true, preset, tor: torInfo, warning, state: publicState() });
    }

    if (resource === 'sidecars') {
      if (rest[0] === 'status' && method === 'GET') {
        return sendJson(res, 200, { ok: true, sidecars: sidecars.statusInfo() });
      }
      if (rest[0] === 'openvpn' && rest[1] === 'start' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        try {
          let ovpnConfig = String(body.ovpnConfig || '');
          let name = String(body.name || 'VPNGate');
          if (body.nodeId) {
            const node = store.findNode(String(body.nodeId));
            if (!node || !node.ovpnConfig) return httpError(res, 404, 'پروفایل OpenVPN پیدا نشد');
            ovpnConfig = node.ovpnConfig;
            name = node.name;
          }
          const info = await sidecars.startOpenVpn({ ovpnConfig, name });
          store.addEvent('openvpn', `اتصال OpenVPN به «${name}» شروع شد`, { ok: true });
          broadcastState();
          return sendJson(res, 200, { ok: true, openvpn: info, sidecars: sidecars.statusInfo(), state: publicState() });
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      if (rest[0] === 'openvpn' && rest[1] === 'stop' && method === 'POST') {
        await sidecars.stopSidecar('openvpn');
        broadcastState();
        return sendJson(res, 200, { ok: true, sidecars: sidecars.statusInfo(), state: publicState() });
      }
      if (rest[0] === 'psiphon' && rest[1] === 'countries' && method === 'GET') {
        const binExists = Boolean(sidecars && sidecars.psiphonBin && sidecars.psiphonBin());
        return sendJson(res, 200, {
          ok: true,
          countries: PSIPHON_COUNTRIES,
          selected: (store.get().settings.psiphon && store.get().settings.psiphon.region) || '',
          binaryExists: binExists,
          status: binExists ? 'available' : 'requires_install',
        });
      }
      if (rest[0] === 'psiphon' && rest[1] === 'region' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const code = String(body.region || '').trim().toUpperCase().slice(0, 2);
        if (code && !PSIPHON_COUNTRIES.some((c) => c.code === code)) {
          return httpError(res, 400, 'کد کشور سایفون نامعتبر است');
        }
        store.update((s) => {
          s.settings.psiphon = { ...(s.settings.psiphon || {}), region: code };
        });
        store.addEvent('psiphon', code ? `کشور خروجی سایفون روی ${code} تنظیم شد` : 'کشور خروجی سایفون روی حالت خودکار تنظیم شد', { ok: true });
        broadcastState();
        return sendJson(res, 200, { ok: true, region: code, state: publicState() });
      }
      if (rest[0] === 'psiphon' && rest[1] === 'recommend' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        try {
          const rec = await recommendPsiphonCountries({
            realTunnel: Boolean(body.realTunnel),
            psiphonBin: sidecars.psiphonBin(),
            dataDir,
            supervisor,
            codes: Array.isArray(body.codes) ? body.codes.map((x) => String(x || '').toUpperCase().slice(0, 2)).filter(Boolean) : null,
          });
          return sendJson(res, 200, rec);
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      if (rest[0] === 'psiphon' && rest[1] === 'start' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        store.update((s) => {
          s.settings.psiphon = { region: String(body.region || '').trim().toUpperCase().slice(0, 16) };
        });
        try {
          const info = await sidecars.startPsiphon(store.get().settings.psiphon);
          store.addEvent('psiphon', `Psiphon Core روی پورت ${info.socksPort} آماده شد`, { ok: true });
          const warning = await restartIfRunning();
          broadcastState();
          return sendJson(res, 200, { ok: true, psiphon: info, sidecars: sidecars.statusInfo(), warning, state: publicState() });
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      if (rest[0] === 'psiphon' && rest[1] === 'stop' && method === 'POST') {
        await sidecars.stopSidecar('psiphon');
        store.update((s) => { if (s.selected === 'psiphon') s.selected = 'auto'; });
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, sidecars: sidecars.statusInfo(), warning, state: publicState() });
      }
      if (rest[0] === 'dnstt' && rest[1] === 'start' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        store.update((s) => {
          s.settings.dnstt = {
            resolver: String(body.resolver || (s.settings.dnstt && s.settings.dnstt.resolver) || '1.1.1.1:53').trim().slice(0, 64),
            dohUrl: String(body.dohUrl !== undefined ? body.dohUrl : ((s.settings.dnstt && s.settings.dnstt.dohUrl) || '')).trim().slice(0, 256),
            pubkey: String(body.pubkey !== undefined ? body.pubkey : ((s.settings.dnstt && s.settings.dnstt.pubkey) || '')).trim().slice(0, 128),
            domain: String(body.domain !== undefined ? body.domain : ((s.settings.dnstt && s.settings.dnstt.domain) || '')).trim().slice(0, 128),
          };
        });
        try {
          const info = await sidecars.startDnstt(store.get().settings.dnstt);
          store.addEvent('dnstt', `تونل اضطراری DNS (DNSTT) روی پورت ${info.socksPort} متصل شد`, { ok: true });
          const warning = await restartIfRunning();
          broadcastState();
          return sendJson(res, 200, { ok: true, dnstt: info, sidecars: sidecars.statusInfo(), warning, state: publicState() });
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      if (rest[0] === 'dnstt' && rest[1] === 'stop' && method === 'POST') {
        await sidecars.stopSidecar('dnstt');
        store.update((s) => { if (s.selected === 'dnstt') s.selected = 'auto'; });
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, sidecars: sidecars.statusInfo(), warning, state: publicState() });
      }
      if (rest[0] === 'i2p' && rest[1] === 'start' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        try {
          const info = await sidecars.startI2p({ socksPort: body.socksPort || null });
          store.addEvent('i2p', `شبکه I2P روی پورت ${info.socksPort} متصل شد`, { ok: true });
          const warning = await restartIfRunning();
          broadcastState();
          return sendJson(res, 200, { ok: true, i2p: info, sidecars: sidecars.statusInfo(), warning, state: publicState() });
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      if (rest[0] === 'i2p' && rest[1] === 'stop' && method === 'POST') {
        await sidecars.stopSidecar('i2p');
        store.update((s) => { if (s.selected === 'i2p') s.selected = 'auto'; });
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, sidecars: sidecars.statusInfo(), warning, state: publicState() });
      }
      if (rest[0] === 'icmp' && rest[1] === 'start' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        store.update((s) => {
          s.settings.icmp = {
            server: String(body.server || (s.settings.icmp && s.settings.icmp.server) || '').trim().slice(0, 128),
            password: String(body.password || (s.settings.icmp && s.settings.icmp.password) || '').slice(0, 64),
          };
        });
        try {
          const info = await sidecars.startIcmpTunnel(store.get().settings.icmp);
          store.addEvent('icmp', `تونل پینگ (ICMP) روی پورت ${info.socksPort} متصل شد`, { ok: true });
          const warning = await restartIfRunning();
          broadcastState();
          return sendJson(res, 200, { ok: true, icmp: info, sidecars: sidecars.statusInfo(), warning, state: publicState() });
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      if (rest[0] === 'icmp' && rest[1] === 'stop' && method === 'POST') {
        await sidecars.stopSidecar('icmp');
        store.update((s) => { if (s.selected === 'icmp') s.selected = 'auto'; });
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, sidecars: sidecars.statusInfo(), warning, state: publicState() });
      }
      if (rest[0] === 'relay' && rest[1] === 'start' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        try {
          const localPort = Number(body.localPort) || store.get().settings.localPort || 2080;
          const info = await sidecars.startVolunteerRelay({ method: body.method || 'cloudflared', localPort });
          store.addEvent('relay', `حالت میزبان موقت (${info.method}) روی پورت ${localPort} فعال شد`, { ok: true });
          broadcastState();
          return sendJson(res, 200, { ok: true, relay: info, sidecars: sidecars.statusInfo(), state: publicState() });
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      if (rest[0] === 'relay' && rest[1] === 'stop' && method === 'POST') {
        await sidecars.stopSidecar('relay');
        broadcastState();
        return sendJson(res, 200, { ok: true, sidecars: sidecars.statusInfo(), state: publicState() });
      }
      if (SIDECAR_INSTALLERS[rest[0]] && rest[1] === 'install' && method === 'POST') {
        const kind = rest[0];
        if (installer.running) return httpError(res, 409, 'یک دانلود دیگر در حال انجام است.');
        const scSlot = kind === 'cloudflared' ? 'relay' : kind;
        if (sidecars[scSlot] && (sidecars[scSlot].status === 'running' || sidecars[scSlot].status === 'starting')) {
          await sidecars.stopSidecar(scSlot).catch(() => {});
        }
        const proxyPort = engine.status === 'running' && engine.mixedPort && !engine.auth ? engine.mixedPort : null;
        installer = { running: true, kind: `install-${kind}`, message: 'در حال شروع...', error: null, finishedAt: null };
        broadcastState();
        const onStatus = (message) => {
          if (installer.message === message) return;
          installer.message = message;
          broadcastState();
        };
        try {
          const result = await installSidecar(kind, { proxyPort, onStatus });
          const message = `${SIDECAR_INSTALLERS[kind].label} نصب شد.`;
          installer = { running: false, kind: `install-${kind}`, message, error: null, finishedAt: Date.now() };
          broadcastState();
          return sendJson(res, 200, { ok: true, message, ...result, sidecars: sidecars.statusInfo(), state: publicState() });
        } catch (err) {
          installer = { running: false, kind: `install-${kind}`, message: '', error: err.message || 'نصب ناموفق بود', finishedAt: Date.now() };
          broadcastState();
          return httpError(res, 500, installer.error);
        }
      }
    }

    if (resource === 'blackout' && rest[0] === 'toggle' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const st = store.get();
      const nextEnabled = body.enabled !== undefined ? Boolean(body.enabled) : !Boolean(st.settings.blackoutMode);
      store.update((s) => {
        s.settings.blackoutMode = nextEnabled;
        if (nextEnabled) {
          s.settings.fragmentEnabled = true;
          s.settings.dnsLeakProtection = true;
        }
      });
      store.addEvent('blackout', `حالت بقای قطعی شدید (Blackout Mode) ${nextEnabled ? 'فعال' : 'غیرفعال'} شد`, { ok: true });
      const warning = await restartIfRunning();
      broadcastState();
      return sendJson(res, 200, { ok: true, blackoutMode: nextEnabled, warning, state: publicState() });
    }

    if (resource === 'tools' && rest[0] === 'fronting-probe' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const results = await probeCdnFronting({
        targetHost: String(body.targetHost || '').trim(),
        port: Number(body.port || 443),
        edges: Array.isArray(body.edges) ? body.edges : undefined,
      });
      let appliedNode = null;
      let warning = null;
      if (body.applyNodeId) {
        const node = store.findNode(String(body.applyNodeId));
        if (!node) return httpError(res, 404, 'نود برای اعمال Domain Fronting پیدا نشد');
        const best = results.find((r) => r.ok) || results[0];
        if (best) {
          applyFrontingToNode(node, {
            edgeIp: body.edgeIp || best.edgeIp,
            frontSni: body.frontSni || best.frontSni,
            targetHost: body.targetHost || undefined,
          });
          node.key = nodeKey(node);
          store.addEvent('fronting', `Domain Fronting (${best.provider}: ${best.frontSni}) روی «${node.name}» اعمال شد`, { ok: true });
          store.save();
          appliedNode = node;
          warning = await restartIfRunning();
          broadcastState();
        }
      }
      return sendJson(res, 200, { ok: true, results, appliedNode, warning, state: publicState() });
    }

    if (resource === 'subscriptions' && rest[0] && rest[1] === 'mirrors' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const sub = store.get().subscriptions.find((s) => s.id === rest[0]);
      if (!sub) return httpError(res, 404, 'اشتراک پیدا نشد');
      sub.mirrorUrls = cleanLines(body.mirrorUrls, 10);
      store.addEvent('sub-mirrors', `${sub.mirrorUrls.length} آینه پشتیبان/Dead-Drop برای «${sub.name}» ثبت شد`, { ok: true });
      store.save();
      broadcastState();
      return sendJson(res, 200, { ok: true, subscription: sub, state: publicState() });
    }

    if (resource === 'nodes' && rest[0] && rest[1] === 'spa-knock' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const node = store.findNode(rest[0]);
      if (!node) return httpError(res, 404, 'کانفیگ پیدا نشد');
      if (body.spa && typeof body.spa === 'object') {
        node.spa = {
          enabled: Boolean(body.spa.enabled),
          mode: body.spa.mode === 'sequence' ? 'sequence' : 'spa',
          secret: String(body.spa.secret || '').slice(0, 128),
          knockPort: Math.max(1, Math.min(65535, Number(body.spa.knockPort) || 62201)),
          sequencePorts: String(body.spa.sequencePorts || '').slice(0, 64),
          delayMs: Math.max(20, Math.min(500, Number(body.spa.delayMs) || 60)),
        };
        store.save();
        broadcastState();
      }
      try {
        const knockRes = node.spa && node.spa.enabled
          ? await sendSpaKnock(node.spa, node.host)
          : { sent: false, skipped: true };
        return sendJson(res, 200, { ok: true, node, knock: knockRes, state: publicState() });
      } catch (err) {
        return httpError(res, 400, err.message);
      }
    }

    if (resource === 'warp' && rest[0] === 'in-warp' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      try {
        const resWarp = await setupWarpInWarp(store, { licenseKey: body.licenseKey || '' });
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, ...resWarp, warning, state: publicState() });
      } catch (err) {
        return httpError(res, 400, err.message);
      }
    }

    if (resource === 'tools' && rest[0] === 'reality-scan' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const candidates = Array.isArray(body.candidates) && body.candidates.length
        ? body.candidates.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 20)
        : undefined;
      try {
        const scanRes = await scanRealitySniCandidates({
          host: body.host ? String(body.host).trim() : '',
          candidates,
          port: Number(body.port) || 443,
          timeoutMs: Number(body.timeoutMs) || 2600,
        });
        const results = Array.isArray(scanRes) ? scanRes : (scanRes.results || []);
        const best = (scanRes && scanRes.best) || results.find((r) => r.realityReady || r.ok) || results[0] || null;
        let appliedNode = null;
        let warning = null;
        if (body.applyNodeId) {
          const node = store.findNode(String(body.applyNodeId));
          if (!node) return httpError(res, 404, 'نود برای اعمال Reality SNI پیدا نشد');
          const chosen = body.sni
            ? (results.find((r) => r.sni === body.sni) || { sni: String(body.sni).trim() })
            : best;
          if (chosen && chosen.sni) {
            applyRealitySniToNode(node, {
              sni: chosen.sni,
              server: body.applyDest ? chosen.sni : undefined,
            });
            node.key = nodeKey(node);
            store.addEvent('reality-sni', `دامنه Reality SNI «${node.name}» روی ${chosen.sni} تنظیم شد`, { ok: true });
            store.save();
            appliedNode = node;
            warning = await restartIfRunning();
            broadcastState();
          }
        }
        return sendJson(res, 200, { ok: true, results, best, appliedNode, warning, state: publicState() });
      } catch (err) {
        return httpError(res, 400, err.message);
      }
    }

    if (resource === 'free' && rest[0] === 'offline-drop' && !rest[1] && method === 'POST') {
      try {
        const drop = buildOfflineEmergencyDrop(store);
        store.addEvent('offline-drop', `بسته اضطراری آفلاین (${drop.linksCount} مسیر + فایل صوتی WAV) تولید شد`, { ok: true });
        store.save();
        broadcastState();
        return sendJson(res, 200, { ok: true, ...drop, state: publicState() });
      } catch (err) {
        return httpError(res, 400, err.message);
      }
    }

    if (resource === 'free' && rest[0] === 'offline-drop' && rest[1] === 'import' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      try {
        let rawText = String(body.content || '');
        if (body.wavBase64) {
          const b64 = String(body.wavBase64).replace(/^data:audio\/[^;]+;base64,/i, '');
          rawText = decodeAcousticWav(Buffer.from(b64, 'base64'));
        }
        let drop = { links: [], bridges: '' };
        try {
          drop = parseOfflineDropContent(rawText);
        } catch {
          // treat as plain share links text if not wrapped
        }
        const linksText = (drop.links && drop.links.length) ? drop.links.join('\n') : rawText;
        const parsed = parseAnyContent(linksText);
        const existingKeys = new Set((store.get().nodes || []).map((n) => n.key || nodeKey(n)));
        const toAdd = (parsed.nodes || []).filter((n) => !existingKeys.has(nodeKey(n)));
        let added = [];
        if (toAdd.length) {
          added = store.addNodes(toAdd, {});
        }
        if (drop.bridges) {
          store.update((s) => {
            s.settings.tor = { ...(s.settings.tor || {}), useBridges: true, bridges: drop.bridges };
          });
        }
        store.addEvent('offline-drop-import', `بسته آفلاین بازیابی شد (${added.length} سرور جدید)`, { ok: true });
        store.save();
        const warning = added.length ? await restartIfRunning() : null;
        broadcastState();
        return sendJson(res, 200, {
          ok: true,
          added: added.length,
          found: (parsed.nodes || []).length,
          bridgesApplied: Boolean(drop.bridges),
          warning,
          state: publicState(),
        });
      } catch (err) {
        return httpError(res, 400, err.message);
      }
    }

    if (resource === 'free' && rest[0] === 'friend-pack' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      try {
        const pack = buildFriendPack(store, { label: body.label || 'Sayeban Friend Pack', maxNodes: body.maxNodes || 3 });
        store.addEvent('friend-pack', `پک اشتراک سریع دوستان (${pack.linksCount} مسیر) آماده شد`, { ok: true });
        store.save();
        broadcastState();
        return sendJson(res, 200, { ok: true, ...pack, state: publicState() });
      } catch (err) {
        return httpError(res, 400, err.message);
      }
    }

    if (resource === 'autopilot') {
      if (rest[0] === 'toggle' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const st = store.get();
        const cur = st.settings.autopilot || { enabled: false, level: 0, lastStageName: 'normal', lastEscalatedAt: 0, allowWarpFallback: true, allowTorFallback: true };
        const nextEnabled = body.enabled !== undefined ? Boolean(body.enabled) : !Boolean(cur.enabled);
        st.settings.autopilot = {
          ...cur,
          enabled: nextEnabled,
          ...(body.allowWarpFallback !== undefined ? { allowWarpFallback: Boolean(body.allowWarpFallback) } : {}),
          ...(body.allowTorFallback !== undefined ? { allowTorFallback: Boolean(body.allowTorFallback) } : {}),
        };
        store.addEvent('autopilot', `نگهبان خودکار سانسور ${nextEnabled ? 'فعال' : 'غیرفعال'} شد`, { ok: true });
        store.save();
        broadcastState();
        return sendJson(res, 200, { ok: true, autopilot: st.settings.autopilot, state: publicState() });
      }
      if (rest[0] === 'step' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const st = store.get();
        const curLevel = Number((st.settings.autopilot && st.settings.autopilot.level) || 0);
        const target = body.level !== undefined ? Number(body.level) : Math.min(4, curLevel + 1);
        const resAp = applyAutopilotLevel(store, target, { tor, sidecars });
        const warning = resAp.needsRestart ? await restartIfRunning() : null;
        broadcastState();
        return sendJson(res, 200, { ok: true, ...resAp, warning, state: publicState() });
      }
      if (rest[0] === 'reset' && method === 'POST') {
        const resAp = applyAutopilotLevel(store, 0, { tor, sidecars });
        const warning = resAp.needsRestart ? await restartIfRunning() : null;
        broadcastState();
        return sendJson(res, 200, { ok: true, ...resAp, warning, state: publicState() });
      }
    }

    if (resource === 'geo-isp') {
      if (rest[0] === 'capture' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const profile = captureGeoIspProfile(store, body.networkKey ? { networkKey: String(body.networkKey) } : null);
        broadcastState();
        return sendJson(res, 200, { ok: true, profile, state: publicState() });
      }
      if (rest[0] === 'apply' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const resGeo = applyGeoIspProfileForNetwork(store, body.networkKey ? { networkKey: String(body.networkKey) } : null);
        if (!resGeo.applied) return httpError(res, 404, 'پروفایل ذخیره‌شده برای این شبکه پیدا نشد');
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, ...resGeo, warning, state: publicState() });
      }
    }

    if (resource === 'dead-drop' && rest[0] === 'telegram' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const curTg = (store.get().settings && store.get().settings.telegramDeadDrop) || {};
      const providedToken = String(body.botToken !== undefined ? body.botToken : '').trim();
      const botToken = providedToken || String(curTg.botToken || '').trim();
      const chatId = String(body.chatId !== undefined ? body.chatId : (curTg.chatId || '')).trim();
      try {
        const dropRes = await fetchTelegramBotDrop({
          botToken,
          chatId,
          offset: body.ignoreOffset ? 0 : (curTg.lastUpdateId || 0),
        });
        let expandedText = dropRes.combinedText || '';
        if (/SAYEBAN_DROP_V1:|SAYEBAN-FRIEND-v1:/.test(expandedText)) {
          try {
            const inner = parseOfflineDropContent(expandedText);
            if (inner.links && inner.links.length) expandedText = `${inner.links.join('\n')}\n${expandedText}`;
          } catch {}
        }
        const parsed = expandedText ? parseAnyContent(expandedText) : { nodes: [] };
        const existingKeys = new Set((store.get().nodes || []).map((n) => n.key || nodeKey(n)));
        const toAdd = (parsed.nodes || []).filter((n) => !existingKeys.has(nodeKey(n)));
        const added = toAdd.length ? store.addNodes(toAdd, {}) : [];
        store.update((s) => {
          s.settings.telegramDeadDrop = { botToken, chatId, lastUpdateId: dropRes.maxUpdateId || curTg.lastUpdateId || 0 };
        });
        if (added.length) store.addEvent('telegram-drop', `${added.length} کانفیگ از Dead-Drop تلگرام دریافت شد`, { ok: true });
        store.save();
        const warning = added.length ? await restartIfRunning() : null;
        broadcastState();
        return sendJson(res, 200, {
          ok: true,
          messagesFound: dropRes.messagesFound,
          added: added.length,
          warning,
          state: publicState(),
        });
      } catch (err) {
        return httpError(res, 400, err.message);
      }
    }

    if (resource === 'mobile') {
      const st = store.get();
      const reqHost = String(req.headers.host || '127.0.0.1').split(':')[0];
      const activePort = engine.status === 'running' && engine.mixedPort ? engine.mixedPort : ((st.settings && st.settings.localPort) || 2080);
      const lan = getLanInfo(activePort, Boolean(st.settings && st.settings.allowLan), { enabled: false });
      const lanIp = (lan.ips && lan.ips[0] && lan.ips[0].ip) || reqHost || '127.0.0.1';
      if (rest[0] === 'bundle' && method === 'GET') {
        const companion = buildMobileCompanionData(store, {
          lanIp,
          webPort: port,
          proxyPort: activePort,
          allowLan: Boolean(st.settings && st.settings.allowLan),
        });
        return sendJson(res, 200, { ok: true, ...companion });
      }
      if (rest[0] === 'sub' && method === 'GET') {
        const links = (st.nodes || []).filter((n) => !n.quarantine && n.raw).map((n) => n.raw).join('\n');
        const payload = url.searchParams.get('raw') === '1'
          ? links
          : Buffer.from(links, 'utf8').toString('base64');
        res.writeHead(200, {
          'Content-Type': 'text/plain; charset=utf-8',
          'Content-Length': Buffer.byteLength(payload),
          'Cache-Control': 'no-store',
        });
        res.end(payload);
        return;
      }
      if (rest[0] === 'singbox-profile' && method === 'GET') {
        const cfgJson = JSON.stringify(buildMobileSingBoxConfig(store), null, 2);
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': 'attachment; filename="sayeban-mobile-singbox.json"',
          'Content-Length': Buffer.byteLength(cfgJson),
          'Cache-Control': 'no-store',
        });
        res.end(cfgJson);
        return;
      }
    }

    if (resource === 'forensics') {
      if (rest[0] === 'leak-test' && (method === 'GET' || method === 'POST')) {
        const audit = await runFullLeakAudit({ engine, store });
        lastDnsLeak = audit.dns;
        return sendJson(res, 200, { ok: true, ...audit });
      }
      if (rest[0] === 'cidr-sweep' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        try {
          const sweep = await runCidrSweep({
            cidrs: body.cidrs || ['104.16.132.0/24'],
            port: Number(body.port || 443),
            sni: String(body.sni || 'www.cloudflare.com').trim(),
            maxPerCidr: Number(body.maxPerCidr || 24),
            concurrency: Number(body.concurrency || 12),
            timeoutMs: Number(body.timeoutMs || 1800),
            rounds: Number(body.rounds || 2),
          });
          if (body.applyBestNodeId && sweep.best) {
            const target = store.findNode(String(body.applyBestNodeId));
            if (target) {
              target.host = sweep.best.ip;
              if (target.outbound) target.outbound.server = sweep.best.ip;
              store.save();
              await restartIfRunning();
              broadcastState();
            }
          }
          return sendJson(res, 200, { ok: true, ...sweep });
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      if (rest[0] === 'dpi-lab' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        try {
          const lab = await runActiveDpiLab({
            domain: body.domain || 'www.youtube.com',
            port: Number(body.port || 443),
            timeoutMs: Number(body.timeoutMs || 3000),
          });
          return sendJson(res, 200, { ok: true, ...lab });
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      if (rest[0] === 'jitter-sample' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const st = store.get();
        const activeNode = st.nodes.find((n) => n.id === st.selected) || st.nodes[0] || null;
        let sample = { t: Date.now(), ok: false, ms: null };
        if (activeNode) {
          const tcpMs = await tester.tcpPing(activeNode.host, activeNode.port, 2000).catch(() => null);
          sample = { t: Date.now(), ok: typeof tcpMs === 'number', ms: typeof tcpMs === 'number' ? tcpMs : null, host: activeNode.host };
        }
        const prev = Array.isArray(body.history) ? body.history : [];
        return sendJson(res, 200, { ok: true, sample, summary: summarizeJitterSamples([...prev, sample]) });
      }
    }

    if (resource === 'engineering') {
      if (rest[0] === 'config-preview' && method === 'GET') {
        const st = store.get();
        const core = ['sing-box', 'xray', 'mihomo', 'hysteria', 'gost'].includes(url.searchParams.get('core'))
          ? url.searchParams.get('core')
          : ((st.settings && st.settings.coreType) || 'sing-box');
        const warpSet = (st.settings && st.settings.warp) || {};
        const warpOutbound = warpSet.enabled && warpSet.privateKey ? buildWarpOutbound(warpSet, 'warp') : null;
        const selectedTag = st.selected === 'auto' ? 'auto' : (['warp', 'warp2', 'tor', 'psiphon', 'dnstt', 'i2p', 'icmp'].includes(st.selected) ? st.selected : `node-${st.selected}`);
        if (core === 'xray') {
          const built = buildXrayConfig(st, { resourcesDir, assetDirs: [path.dirname(xrayBinaryPath())], mixedPort: (st.settings && st.settings.localPort) || 2080, selectedTag, warpOutbound });
          return sendJson(res, 200, { ok: true, core, format: 'json', content: JSON.stringify(built.config, null, 2), unsupportedProtocols: built.unsupportedProtocols });
        }
        if (core === 'mihomo') {
          const built = buildMihomoConfig(st, { resourcesDir, mixedPort: (st.settings && st.settings.localPort) || 2080, selectedTag, warpOutbound });
          return sendJson(res, 200, { ok: true, core, format: 'yaml', content: built.yaml, unsupportedProtocols: built.unsupportedProtocols });
        }
        if (core === 'hysteria') {
          const picked = (st.nodes || []).find((n) => n.id === st.selected) || (st.nodes || []).find((n) => String(n.protocol || '').startsWith('hysteria')) || (st.nodes || [])[0];
          const yaml = picked ? buildHysteriaConfigYaml(picked, st.settings || {}) : '# ابتدا یک سرور Hysteria2 اضافه کنید';
          return sendJson(res, 200, { ok: true, core, format: 'yaml', content: yaml, unsupportedProtocols: [] });
        }
        if (core === 'gost') {
          const picked = (st.nodes || []).find((n) => n.id === st.selected) || (st.nodes || [])[0] || null;
          const cfgGost = buildGostConfigJson(picked, st.settings || {});
          return sendJson(res, 200, { ok: true, core, format: 'json', content: JSON.stringify(cfgGost, null, 2), unsupportedProtocols: [] });
        }
        const cfg = buildConfig(st, {
          runtimeDir: path.join(dataDir, 'runtime'),
          resourcesDir,
          mixedPort: (st.settings && st.settings.localPort) || 2080,
          apiPort: 9090,
          apiSecret: '***',
          nodeTags: (st.nodes || []).filter((n) => n && n.outbound).map((n) => `node-${n.id}`),
          selectedTag,
          warpOutbound,
          skipRemoteRuleSets: true,
        });
        return sendJson(res, 200, { ok: true, core, format: 'json', content: JSON.stringify(cfg, null, 2), unsupportedProtocols: [] });
      }
      if (rest[0] === 'route-trace' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const trace = traceRouteForTarget(store.get(), body);
        return sendJson(res, 200, { ok: true, ...trace });
      }
      if (rest[0] === 'chain-apply' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const hops = Array.isArray(body.hops) ? body.hops.map((h) => String(h || '').trim()).filter(Boolean) : [];
        if (hops.length < 2) return httpError(res, 400, 'برای ساخت زنجیره حداقل ۲ گام انتخاب کنید');
        const unique = new Set(hops);
        if (unique.size !== hops.length) return httpError(res, 400, 'امکان انتخاب تکراری یک سرور در زنجیره وجود ندارد');
        const st = store.get();
        const isSpecial = (id) => ['warp', 'warp2', 'tor', 'psiphon', 'dnstt', 'i2p', 'icmp'].includes(id);
        for (const h of hops) {
          if (!isSpecial(h) && !st.nodes.some((n) => n.id === h)) {
            return httpError(res, 400, `سرور «${h}» پیدا نشد`);
          }
        }
        // Apply order: hops[0] is exit (client -> hops[last] -> ... -> hops[0] -> internet)
        store.update((s) => {
          s.settings.chainHops = hops;
          for (let i = 0; i < hops.length - 1; i++) {
            const curr = hops[i];
            const prev = hops[i + 1];
            if (curr === 'warp') {
              s.settings.warp = { ...s.settings.warp, detourNodeId: isSpecial(prev) ? '' : prev, enabled: true };
            } else if (!isSpecial(curr)) {
              const node = s.nodes.find((n) => n.id === curr);
              if (node) node.detourNodeId = prev;
            }
          }
          s.selected = hops[0];
        });
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, hops, selected: store.get().selected, state: publicState(), warning });
      }
      if (rest[0] === 'load-balance' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        store.update((s) => {
          s.settings.loadBalance = {
            enabled: Boolean(body.enabled),
            strategy: ['least_ping', 'round_robin'].includes(body.strategy) ? body.strategy : 'least_ping',
            nodeIds: Array.isArray(body.nodeIds) ? body.nodeIds.map(String).filter(Boolean).slice(0, 20) : [],
          };
          if (s.settings.loadBalance.enabled && s.settings.loadBalance.nodeIds.length >= 2) {
            s.selected = 'auto';
          }
        });
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, loadBalance: store.get().settings.loadBalance, state: publicState(), warning });
      }
    }

    if (resource === 'ops') {
      if (rest[0] === 'provision-script' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const resObj = generateVpsProvisionScript({
          protocol: body.protocol || 'vless-reality',
          serverIp: body.serverIp || 'YOUR_SERVER_IP',
          port: body.port || 443,
          sni: body.sni || 'www.microsoft.com',
          wsPath: body.wsPath || '/sayeban-xhttp',
          label: body.label || 'Sayeban-VPS',
        });
        return sendJson(res, 200, { ok: true, ...resObj });
      }
      if (rest[0] === 'relay-script' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const resObj = generateRelayScripts({
          tool: body.tool || 'gost',
          iranIp: body.iranIp || 'IRAN_SERVER_IP',
          foreignIp: body.foreignIp || 'FOREIGN_SERVER_IP',
          listenPort: body.listenPort || 443,
          targetPort: body.targetPort || 443,
          tunnelPort: body.tunnelPort || 2333,
        });
        return sendJson(res, 200, { ok: true, ...resObj });
      }
      if (rest[0] === 'lan-devices' && method === 'GET') {
        const st = store.get();
        const blocked = (st.settings && st.settings.blockedLanIps) || [];
        const info = await getLanDevices(blocked, engine.activeList());
        return sendJson(res, 200, { ok: true, ...info });
      }
      if (rest[0] === 'lan-block' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const ip = String(body.ip || '').trim();
        if (!ip || !/^[0-9a-fA-F.:/]+$/.test(ip)) return httpError(res, 400, 'آدرس IP نامعتبر است');
        store.update((s) => {
          const cur = Array.isArray(s.settings.blockedLanIps) ? s.settings.blockedLanIps : [];
          if (body.blocked === false) s.settings.blockedLanIps = cur.filter((x) => x !== ip);
          else if (!cur.includes(ip)) s.settings.blockedLanIps = [...cur, ip].slice(0, 64);
        });
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, blockedLanIps: store.get().settings.blockedLanIps, warning });
      }
      if (rest[0] === 'vault') {
        if (rest[1] === 'status' && method === 'GET') {
          return sendJson(res, 200, { ok: true, ...getVaultStatus(dataDir) });
        }
        if (rest[1] === 'lock' && method === 'POST') {
          const body = await readBody(req).catch(() => ({}));
          try {
            if (engine.status === 'running') await engine.stop();
            const info = lockVault(dataDir, store, body.password);
            broadcastState();
            return sendJson(res, 200, { ok: true, ...info, state: publicState() });
          } catch (err) {
            return httpError(res, 400, err.message);
          }
        }
        if (rest[1] === 'unlock' && method === 'POST') {
          const body = await readBody(req).catch(() => ({}));
          try {
            const info = unlockVault(dataDir, store, body.password);
            broadcastState();
            return sendJson(res, 200, { ok: true, ...info, state: publicState() });
          } catch (err) {
            return httpError(res, 400, err.message);
          }
        }
      }
      if (rest[0] === 'panic' && method === 'POST') {
        await engine.stop().catch(() => {});
        await unblocker.stop().catch(() => {});
        await tor.stop().catch(() => {});
        await sidecars.stopAll().catch(() => {});
        engine.clearHistory();
        store.update((s) => { s.timeline = []; });
        try { await disableSystemProxy(process.platform, engine.backupFile, { force: true }); } catch {}
        const wh = store.get().settings && store.get().settings.webhooks;
        if (wh && wh.enabled && wh.url) {
          sendWebhookNotification(wh.url, { event: 'panic', message: 'Sayeban Panic Mode triggered' }).catch(() => {});
        }
        broadcastState();
        return sendJson(res, 200, { ok: true, message: 'حالت اضطراری اجرا شد: اتصال قطع، پروکسی پاک‌سازی و لاگ‌ها تخلیه شدند.', state: publicState() });
      }
      if (rest[0] === 'webhook' && rest[1] === 'test' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const whUrl = String(body.url || (store.get().settings && store.get().settings.webhooks && store.get().settings.webhooks.url) || '').trim();
        if (!whUrl) return httpError(res, 400, 'آدرس WebHook وارد نشده است');
        try {
          const out = await sendWebhookNotification(whUrl, { event: 'test', message: 'Sayeban webhook test ping' }, { allowLocalTest: Boolean(body.allowLocalTest) });
          return sendJson(res, 200, { ok: true, ...out });
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
    }

    if (resource === 'version' && method === 'GET') {
      return sendJson(res, 200, { ok: true, version: options.version || APP_VERSION, name: 'Sayeban' });
    }

    if (resource === 'changelog' && method === 'GET') {
      return sendJson(res, 200, { ok: true, version: options.version || APP_VERSION, entries: CHANGELOG });
    }

    if (resource === 'app-update' && rest[0] === 'check' && method === 'GET') {
      const repo = url.searchParams.get('repo') || process.env.SAYEBAN_UPDATE_REPO || 'aminsg/sayeban';
      const info = await checkForAppUpdate({ repo });
      return sendJson(res, 200, info);
    }

    if (resource === 'pro') {
      if (rest[0] === 'asn-pools' && method === 'GET') {
        return sendJson(res, 200, { ok: true, pools: ASN_IP_POOLS });
      }
      if (rest[0] === 'asn-scan' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const scan = await scanAsnIpPool({
          asn: body.asn || 'ALL',
          sni: body.sni || 'www.cloudflare.com',
          port: body.port || 443,
          customIps: body.customIps || [],
        });
        let appliedNodeId = null;
        if (body.applyBestNodeId && scan.best && scan.best.ip) {
          const node = store.findNode(body.applyBestNodeId);
          if (node) {
            const oldHost = node.outbound.server || node.host;
            if (node.outbound.tls && node.outbound.tls.enabled && !node.outbound.tls.server_name && oldHost && !/^\d+\.\d+\.\d+\.\d+$/.test(oldHost)) {
              node.outbound.tls.server_name = oldHost;
            }
            node.outbound.server = scan.best.ip;
            node.host = scan.best.ip;
            node.raw = outboundToShareLink(node);
            node.key = nodeKey(node);
            store.save();
            appliedNodeId = node.id;
            await restartIfRunning();
            broadcastState();
          }
        }
        return sendJson(res, 200, { ok: true, ...scan, appliedNodeId });
      }
      if (rest[0] === 'isp-presets' && method === 'GET') {
        return sendJson(res, 200, { ok: true, presets: ISP_NETWORK_PRESETS, activePreset: store.get().settings.activeIspPreset || '' });
      }
      if (rest[0] === 'isp-apply' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const preset = ISP_NETWORK_PRESETS.find((p) => p.id === body.id);
        if (!preset) return httpError(res, 404, 'پروفایل اپراتور پیدا نشد');
        store.update((s) => {
          const nextSettings = { ...s.settings, ...preset.settings };
          if (preset.settings.warp) nextSettings.warp = { ...s.settings.warp, ...preset.settings.warp };
          nextSettings.activeIspPreset = preset.id;
          s.settings = nextSettings;
          if (preset.routingMode) s.routingMode = preset.routingMode;
        });
        store.addEvent('isp-profile', `پروفایل اپراتور «${preset.nameFa}» اعمال شد`, { ok: true });
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, preset, state: publicState(), warning });
      }
      if (rest[0] === 'split-dns' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        store.update((s) => {
          s.settings.splitDns = normalizeSplitDns(body, s.settings.splitDns);
        });
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, splitDns: store.get().settings.splitDns, state: publicState(), warning });
      }
      if (rest[0] === 'benchmark' && rest[1] === 'run' && method === 'POST') {
        const summary = await runScheduledBenchmark(true);
        return sendJson(res, 200, { ok: true, summary, state: publicState() });
      }
      if (rest[0] === 'ssh') {
        if (rest[1] === 'jobs' && !rest[2] && method === 'GET') {
          return sendJson(res, 200, { ok: true, jobs: sshRunner.listJobs() });
        }
        if (rest[1] === 'jobs' && rest[2] && method === 'GET') {
          const job = sshRunner.getJob(rest[2]);
          if (!job) return httpError(res, 404, 'کار SSH پیدا نشد');
          return sendJson(res, 200, { ok: true, job });
        }
        if (rest[1] === 'run' && method === 'POST') {
          const body = await readBody(req).catch(() => ({}));
          try {
            const job = sshRunner.startJob({
              host: body.host,
              user: body.user || 'root',
              port: body.port || 22,
              keyPath: body.keyPath || '',
              command: body.command || '',
            });
            return sendJson(res, 200, { ok: true, job });
          } catch (err) {
            return httpError(res, 400, err.message);
          }
        }
        if (rest[1] === 'stop' && method === 'POST') {
          const body = await readBody(req).catch(() => ({}));
          const stopped = sshRunner.stopJob(String(body.id || ''));
          return sendJson(res, 200, { ok: true, stopped });
        }
      }
    }

    /* ---------------------- v2.2 Suite Endpoints ---------------------- */

    if (resource === 'nodes' && rest[0] === 'check-google' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const nodeId = String(body.nodeId || '').trim();
      const proxyPort = (engine.status === 'running' && engine.mixedPort && !engine.auth) ? engine.mixedPort : null;
      const report = await checkGoogleAiAccess({
        proxyPort,
        timeoutMs: Math.min(12000, Math.max(2500, Number(body.timeoutMs) || 6500)),
      });
      const targetId = nodeId || (store.get().selected && !['auto', 'warp', 'warp2', 'tor', 'psiphon'].includes(store.get().selected) ? store.get().selected : '');
      if (targetId && store.findNode(targetId)) {
        store.update((s) => {
          s.results[targetId] = {
            ...(s.results[targetId] || {}),
            googleCheck: {
              verdict: report.verdict,
              okCount: report.okCount,
              total: report.total,
              viaProxy: report.viaProxy,
              summaryFa: report.summaryFa,
              checkedAt: report.checkedAt,
              results: report.results,
            },
          };
        });
      }
      if (report.verdict === 'blocked_403' || report.verdict === 'geo_blocked' || report.verdict === 'captcha') {
        pushNotification('بررسی گوگل/جمینای', report.summaryFa, 'warn');
      }
      broadcastState();
      return sendJson(res, 200, { ...report, nodeId: targetId || null });
    }

    if (resource === 'npv') {
      if (rest[0] === 'import' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        try {
          const parsed = parseNapsternetContent(body.content || '', {
            filename: String(body.filename || ''),
            passphrase: String(body.passphrase || ''),
          });
          if (!parsed.ok) {
            return sendJson(res, parsed.locked ? 422 : 400, parsed);
          }
          const existingKeys = new Set((store.get().nodes || []).map((n) => n.key || nodeKey(n)));
          let added = 0;
          let skipped = 0;
          for (const rawNode of parsed.nodes) {
            const k = nodeKey(rawNode);
            if (existingKeys.has(k)) {
              skipped += 1;
              continue;
            }
            const addedNode = store.addNode(rawNode);
            if (addedNode && addedNode.id) {
              existingKeys.add(k);
              added += 1;
            } else {
              skipped += 1;
            }
          }
          store.save();
          if (added > 0) {
            pushNotification('ورود فایل NapsternetV', `${added} کانفیگ از فایل ${body.filename || parsed.format} اضافه شد.`, 'ok');
          }
          broadcastState();
          return sendJson(res, 200, {
            ok: true,
            added,
            skipped,
            format: parsed.format,
            decodedMethod: parsed.decodedMethod || 'direct',
            decrypted: Boolean(parsed.decrypted),
            state: publicState(),
          });
        } catch (err) {
          return httpError(res, 400, err.message || 'خطا در رمزگشایی فایل NapsternetV');
        }
      }
      if (rest[0] === 'export' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const format = ['npv', 'npvt', 'npvs'].includes(body.format) ? body.format : 'npvt';
        const nodeIds = Array.isArray(body.nodeIds) && body.nodeIds.length ? new Set(body.nodeIds.map(String)) : null;
        const nodes = (store.get().nodes || []).filter((n) => !nodeIds || nodeIds.has(n.id));
        const out = exportToNapsternetFormat(nodes, { format, passphrase: String(body.passphrase || '') });
        return sendJson(res, 200, { ok: true, ...out });
      }
    }

    if (resource === 'gfw') {
      if (rest[0] === 'status' && method === 'GET') {
        return sendJson(res, 200, { ok: true, meta: (store.get().settings && store.get().settings.gfwRulesMeta) || null });
      }
      if (rest[0] === 'update' && method === 'POST') {
        const out = await updateGfwRuleLists({ dataDir, maxPerList: 250 });
        store.update((s) => {
          s.rules = s.rules || {};
          if (out.extracted.directDomains.length) {
            s.rules.directDomains = Array.from(new Set([...(s.rules.directDomains || []), ...out.extracted.directDomains])).slice(0, 3000);
          }
          if (out.extracted.proxyDomains.length) {
            s.rules.proxyDomains = Array.from(new Set([...(s.rules.proxyDomains || []), ...out.extracted.proxyDomains])).slice(0, 3000);
          }
          if (out.extracted.blockDomains.length) {
            s.rules.blockDomains = Array.from(new Set([...(s.rules.blockDomains || []), ...out.extracted.blockDomains])).slice(0, 3000);
          }
          s.settings.gfwRulesMeta = out.meta;
        });
        pushNotification('آپدیت خودکار GFW', `${out.meta.okCount} از ${out.meta.total} لیست قوانین با موفقیت به‌روزرسانی شد.`, out.meta.okCount > 0 ? 'ok' : 'warn');
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, meta: out.meta, warning, state: publicState() });
      }
    }

    if (resource === 'free' && rest[0] === 'youtube-preset' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const ytSet = new Set(YOUTUBE_GOOGLE_PRESET.proxyDomains.map((d) => d.toLowerCase()));
      const isConflict = (d) => {
        const clean = String(d || '').toLowerCase().replace(/^\./, '');
        return ytSet.has(clean) || Array.from(ytSet).some((yd) => clean === yd || clean.endsWith(`.${yd}`));
      };
      store.update((s) => {
        s.rules = s.rules || {};
        // Remove conflicting direct/block entries left behind by GFW updater
        s.rules.directDomains = (s.rules.directDomains || []).filter((d) => !isConflict(d));
        s.rules.blockDomains = (s.rules.blockDomains || []).filter((d) => !isConflict(d));
        s.rules.proxyDomains = Array.from(new Set([...(s.rules.proxyDomains || []), ...YOUTUBE_GOOGLE_PRESET.proxyDomains])).slice(0, 3000);
        s.settings.remoteDns = YOUTUBE_GOOGLE_PRESET.remoteDns || '1.1.1.1';
        s.settings.fragmentEnabled = true;
        s.settings.fragmentPreset = YOUTUBE_GOOGLE_PRESET.fragmentPreset;
        s.settings.fragmentFallbackDelay = YOUTUBE_GOOGLE_PRESET.fragmentFallbackDelay || '100ms';
        s.settings.recordFragment = true;
        s.settings.dnsLeakProtection = true;
        s.settings.splitDns = normalizeSplitDns(YOUTUBE_GOOGLE_PRESET.splitDns, s.settings.splitDns);
        s.settings.dpiUnblocker = { ...(s.settings.dpiUnblocker || {}), ...YOUTUBE_GOOGLE_PRESET.dpiUnblocker };
      });
      let unblockerStarted = false;
      if (body && body.startDirectUnblocker) {
        try {
          await unblocker.start({ ...YOUTUBE_GOOGLE_PRESET.dpiUnblocker, setSystemProxy: Boolean(body.setSystemProxy) });
          unblockerStarted = true;
        } catch {}
      }
      if (blackBox) {
        blackBox.record('youtube_preset_applied', {
          severity: 'info',
          summaryFa: 'پروفایل بهینه یوتیوب و گوگل اعمال شد و تداخل دامنه‌های قبلی پاک‌سازی شد.',
        });
      }
      pushNotification('پروفایل یوتیوب و گوگل فعال شد', 'دامنه‌های کامل YouTube/Google/AI، Fragment تهاجمی، Split-DNS و پاکسازی تداخل GFW انجام شد.', 'ok');
      const warning = await restartIfRunning();
      broadcastState();
      return sendJson(res, 200, { ok: true, preset: YOUTUBE_GOOGLE_PRESET, unblockerStarted, warning, state: publicState() });
    }

    if (resource === 'free' && rest[0] === 'catalog' && method === 'GET') {
      return sendJson(res, 200, { ok: true, items: BUILTIN_FREE_CATALOG });
    }

    if (resource === 'themes' && rest[0] === 'custom' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const action = String(body.action || 'save');
      if (action === 'delete') {
        const id = String(body.id || '').trim();
        store.update((s) => {
          s.settings.customThemes = (s.settings.customThemes || []).filter((t) => t.id !== id);
          if (s.settings.theme && s.settings.theme.preset === `custom:${id}`) {
            s.settings.theme.preset = 'midnight-teal';
          }
        });
        broadcastState();
        return sendJson(res, 200, { ok: true, customThemes: store.get().settings.customThemes, state: publicState() });
      }
      if (action === 'import') {
        const incoming = Array.isArray(body.themes) ? body.themes : (body.theme ? [body.theme] : []);
        if (!incoming.length) return httpError(res, 400, 'داده‌ای برای ورود تم یافت نشد');
        const cleaned = incoming
          .filter((t) => t && typeof t === 'object' && t.name)
          .slice(0, 15)
          .map((t) => ({
            id: String(t.id || randomId('cth')).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || randomId('cth'),
            name: String(t.name).trim().slice(0, 48),
            basePreset: String(t.basePreset || 'midnight-teal').slice(0, 32),
            accent: /^#[0-9a-fA-F]{6}$/.test(String(t.accent || '')) ? t.accent : '#2dd4bf',
            radius: ['sharp', 'balanced', 'soft'].includes(t.radius) ? t.radius : 'balanced',
            fontScale: ['compact', 'normal', 'comfortable'].includes(t.fontScale) ? t.fontScale : 'normal',
            surface: ['glass', 'solid', 'bordered', 'flat'].includes(t.surface) ? t.surface : 'glass',
            density: ['compact', 'normal', 'spacious'].includes(t.density) ? t.density : 'normal',
            bgFx: ['subtle', 'grid', 'aurora', 'none'].includes(t.bgFx) ? t.bgFx : 'subtle',
            sidebar: ['dock', 'floating', 'minimal'].includes(t.sidebar) ? t.sidebar : 'dock',
            createdAt: Date.now(),
          }));
        store.update((s) => {
          const map = new Map((s.settings.customThemes || []).map((x) => [x.id, x]));
          for (const c of cleaned) map.set(c.id, c);
          s.settings.customThemes = Array.from(map.values()).slice(0, 25);
        });
        broadcastState();
        return sendJson(res, 200, { ok: true, imported: cleaned.length, customThemes: store.get().settings.customThemes, state: publicState() });
      }
      // save
      const name = String(body.name || '').trim().slice(0, 48);
      if (!name) return httpError(res, 400, 'نام تم سفارشی الزامی است');
      const curTh = (store.get().settings && store.get().settings.theme) || {};
      const src = body.theme && typeof body.theme === 'object' ? body.theme : curTh;
      const item = {
        id: randomId('cth'),
        name,
        basePreset: String(src.basePreset || (String(src.preset || '').startsWith('custom:') ? 'midnight-teal' : (src.preset || 'midnight-teal'))).slice(0, 32),
        accent: /^#[0-9a-fA-F]{6}$/.test(String(src.accent || '')) ? src.accent : '#2dd4bf',
        radius: ['sharp', 'balanced', 'soft'].includes(src.radius) ? src.radius : 'balanced',
        fontScale: ['compact', 'normal', 'comfortable'].includes(src.fontScale) ? src.fontScale : 'normal',
        surface: ['glass', 'solid', 'bordered', 'flat'].includes(src.surface) ? src.surface : 'glass',
        density: ['compact', 'normal', 'spacious'].includes(src.density) ? src.density : 'normal',
        bgFx: ['subtle', 'grid', 'aurora', 'none'].includes(src.bgFx) ? src.bgFx : 'subtle',
        sidebar: ['dock', 'floating', 'minimal'].includes(src.sidebar) ? src.sidebar : 'dock',
        createdAt: Date.now(),
      };
      store.update((s) => {
        s.settings.customThemes = [item, ...(s.settings.customThemes || [])].slice(0, 25);
      });
      broadcastState();
      return sendJson(res, 200, { ok: true, theme: item, customThemes: store.get().settings.customThemes, state: publicState() });
    }

    if (resource === 'usage' && method === 'GET') {
      return sendJson(res, 200, { ok: true, ...summarizeUsageReport(store.get().settings && store.get().settings.usageStats) });
    }

    if (resource === 'notifications') {
      if (rest.length === 0 && method === 'GET') {
        const list = (store.get().settings && store.get().settings.notifications) || [];
        return sendJson(res, 200, { ok: true, items: list });
      }
      if (rest[0] === 'clear' && method === 'POST') {
        store.update((s) => { s.settings.notifications = []; });
        broadcastState();
        return sendJson(res, 200, { ok: true, items: [] });
      }
    }

    if (resource === 'automation' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const action = String(body.action || 'save');
      if (action === 'delete') {
        const id = String(body.id || '');
        store.update((s) => { s.settings.automationRules = (s.settings.automationRules || []).filter((r) => r.id !== id); });
        broadcastState();
        return sendJson(res, 200, { ok: true, rules: store.get().settings.automationRules, state: publicState() });
      }
      if (action === 'toggle') {
        const id = String(body.id || '');
        store.update((s) => {
          s.settings.automationRules = (s.settings.automationRules || []).map((r) => (r.id === id ? { ...r, enabled: body.enabled !== undefined ? Boolean(body.enabled) : !r.enabled } : r));
        });
        broadcastState();
        return sendJson(res, 200, { ok: true, rules: store.get().settings.automationRules, state: publicState() });
      }
      if (action === 'evaluate') {
        const ctx = detectNetworkContext();
        const sig = String(body.networkSignature || ctx.interfaceName || ctx.networkKey || '');
        const matched = evaluateAutomationRules(store.get().settings.automationRules || [], { networkSignature: sig });
        return sendJson(res, 200, { ok: true, networkSignature: sig, matched });
      }
      const name = String(body.name || '').trim().slice(0, 64);
      if (!name) return httpError(res, 400, 'نام پروفایل اتوماسیون الزامی است');
      const rule = {
        id: randomId('auto'),
        name,
        enabled: true,
        triggerType: body.triggerType === 'network' ? 'network' : 'time',
        startTime: String(body.startTime || '22:00').slice(0, 5),
        endTime: String(body.endTime || '07:00').slice(0, 5),
        networkMatch: String(body.networkMatch || '').trim().slice(0, 48),
        actionType: ['theme', 'gaming', 'blackout', 'killswitch'].includes(body.actionType) ? body.actionType : 'theme',
        actionValue: String(body.actionValue || 'stealth-oled').slice(0, 48),
        createdAt: Date.now(),
      };
      store.update((s) => {
        s.settings.automationRules = [rule, ...(s.settings.automationRules || [])].slice(0, 20);
      });
      broadcastState();
      return sendJson(res, 200, { ok: true, rule, rules: store.get().settings.automationRules, state: publicState() });
    }

    if (resource === 'stability' && method === 'GET') {
      const nodeId = url.searchParams.get('nodeId') || '';
      const hist = (store.get().settings && store.get().settings.nodeHistory) || {};
      if (nodeId) return sendJson(res, 200, { ok: true, nodeId, ...computeStabilityStats(hist[nodeId] || []) });
      const summary = {};
      for (const [id, arr] of Object.entries(hist)) summary[id] = computeStabilityStats(arr);
      return sendJson(res, 200, { ok: true, summary });
    }

    httpError(res, 404, 'مسیر API پیدا نشد');
  }

  function serveStatic(req, res, url) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed');
      return;
    }
    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      res.writeHead(400);
      res.end('Bad Request');
      return;
    }
    if (pathname === '/') pathname = '/index.html';
    const filePath = path.resolve(publicDir, `.${pathname}`);
    if (!filePath.startsWith(path.resolve(publicDir) + path.sep)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    fs.stat(filePath, (err, stat) => {
      if (err || !stat.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Content-Length': stat.size,
        'Cache-Control': ext === '.woff2' ? 'public, max-age=2592000' : 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      fs.createReadStream(filePath).pipe(res);
    });
  }

  const server = http.createServer(async (req, res) => {
    let url;
    try {
      url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    } catch {
      res.writeHead(400);
      res.end('Bad Request');
      return;
    }
    const pathname = url.pathname;

    if (pathname === '/api/events/session' && req.method === 'POST') {
      const sseSessSec = validateApiRequest(req);
      if (!sseSessSec.ok) {
        httpError(res, sseSessSec.status, sseSessSec.error);
        return;
      }
      const ticket = createSseTicket(30000);
      sendJson(res, 200, { ok: true, ticket, expiresInMs: 30000 });
      return;
    }

    if (pathname === '/api/events' && req.method === 'GET') {
      const sseSec = validateApiRequest(req);
      if (!sseSec.ok) {
        httpError(res, sseSec.status, sseSec.error);
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      res.write('retry: 1500\n\n');
      sseClients.add(res);
      sseWrite(res, 'state', publicState());
      sseWrite(res, 'connections', { active: engine.activeList() });
      sseWrite(res, 'history-cleared', { initial: true });
      req.on('close', () => sseClients.delete(res));
      req.on('error', () => sseClients.delete(res));
      return;
    }

    if (pathname === '/healthz') {
      sendJson(res, 200, { ok: true, status: engine.status });
      return;
    }

    if (pathname.startsWith('/api/')) {
      const sec = validateApiRequest(req);
      if (!sec.ok) {
        httpError(res, sec.status, sec.error);
        return;
      }
      const segments = pathname.split('/').filter(Boolean).map((s) => {
        try {
          return decodeURIComponent(s);
        } catch {
          return s;
        }
      });
      try {
        await handleApi(req, res, url, segments);
      } catch (err) {
        if (!res.headersSent) httpError(res, 500, err.message || 'خطای داخلی سرور');
        else res.end();
      }
      return;
    }

    if (pathname === '/mobile' && (req.method === 'GET' || req.method === 'HEAD')) {
      const st = store.get();
      const reqHost = String(req.headers.host || '127.0.0.1').split(':')[0];
      const activePort = engine.status === 'running' && engine.mixedPort ? engine.mixedPort : ((st.settings && st.settings.localPort) || 2080);
      const lan = getLanInfo(activePort, Boolean(st.settings && st.settings.allowLan), { enabled: false });
      const lanIp = (lan.ips && lan.ips[0] && lan.ips[0].ip) || reqHost || '127.0.0.1';
      const companion = buildMobileCompanionData(store, {
        lanIp,
        webPort: port,
        proxyPort: activePort,
        allowLan: Boolean(st.settings && st.settings.allowLan),
      });
      const html = renderMobileHotspotHtml(companion);
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Length': Buffer.byteLength(html),
        'Cache-Control': 'no-store',
      });
      if (req.method === 'HEAD') { res.end(); return; }
      res.end(html);
      return;
    }

    serveStatic(req, res, url);
  });

  async function listen() {
    if (fs.existsSync(engine.backupFile)) {
      try {
        await engine.recoverFromCrash();
        recoveredFromCrash = true;
      } catch {
        // ignore recovery errors
      }
    }
    if (fs.existsSync(unblocker.backupFile)) {
      try {
        await unblocker.recoverFromCrash();
        recoveredFromCrash = true;
      } catch {}
    }
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, host, () => resolve());
    });
    const addr = server.address();
    port = addr && typeof addr === 'object' ? addr.port : port;
    const st = store.get();
    if (recoveredFromCrash) {
      emitNotify({
        kind: 'recovery',
        title: 'بازیابی ایمن شبکه پس از بسته شدن ناگهانی',
        body: 'تنظیمات پروکسی سیستم و فایروال به‌طور خودکار به حالت عادی بازگردانده شد.',
        level: 'info',
      });
    }
    checkSubscriptionAlerts(st.subscriptions || []);
    if (st.settings && st.settings.autoConnect && ((st.nodes && st.nodes.length) || (st.settings.warp && st.settings.warp.enabled))) {
      connectWithCorePipeline({ verifyTraffic: true, source: 'autoConnect' }).catch(() => {});
    }
    return { host, port, url: `http://${host === '0.0.0.0' ? '127.0.0.1' : host}:${port}` };
  }

  async function close() {
    closed = true;
    chaff.stop();
    clearInterval(failoverTimer);
    clearInterval(autoUpdateTimer);
    clearInterval(quarantineRecoveryTimer);
    clearInterval(healthBenchmarkTimer);
    clearInterval(freeHealthMonitorTimer);
    clearInterval(heartbeat);
    for (const timer of debounceTimers.values()) clearTimeout(timer);
    debounceTimers.clear();
    for (const res of sseClients) {
      try {
        res.end();
      } catch {
        // ignore
      }
    }
    sseClients.clear();
    try {
      await engine.stop();
    } catch {
      // ignore
    }
    try {
      await unblocker.stop();
    } catch {
      // ignore
    }
    try {
      await tor.stop();
    } catch {
      // ignore
    }
    try {
      await sidecars.stopAll();
    } catch {
      // ignore
    }
    try {
      await slipnetRunners.stopAll();
    } catch {
      // ignore
    }
    try {
      await supervisor.stopAll();
    } catch {
      // ignore
    }
    await new Promise((resolve) => server.close(() => resolve()));
  }

  return { server, engine, unblocker, tor, sidecars, slipnetRunners, store, chaff, p2p, ace, blackBox, secretVault, capabilityRegistry, strategyRegistry, supervisor, eventBus, listen, close, publicState, get port() { return port; } };
}

module.exports = { createApp };
