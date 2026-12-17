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
const { enableSystemProxy, disableSystemProxy } = require('./system-proxy');
const { engineBinaryPath, ensureDir } = require('./paths');
const { getLatestRelease, installUpdate, installEngine, installTor, httpGetBuffer, CURRENT_VERSION } = require('./tools');
const { REMOTE_RULESETS, findLocalRuleSet } = require('./config');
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
} = require('./circumvention-extra');
const {
  PUBLIC_FREE_FEEDS,
  TOR_BRIDGE_PRESETS,
  harvestFreeConfigs,
  generateCloudflareWorkerBundle,
  generateCloudServerlessBundle,
  fetchVpnGateRelays,
  FreeSidecarManager,
  runMagicFreeConnect,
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

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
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

  const tor = new TorManager({ dataDir });
  const sidecars = new FreeSidecarManager({ dataDir });
  const engine = new EngineManager({
    dataDir,
    resourcesDir,
    binaryPath: engineBinaryPath(),
    torManager: tor,
    sidecarManager: sidecars,
  });

  const tester = new Tester({ dataDir, resourcesDir, binaryPath: engineBinaryPath(), store, engine });
  tester.on('job', (job) => { if (closed) return; broadcast('job', job, 0); if (job && job.running === false) broadcastState(); });

  const chaff = new DecoyChaffGenerator();
  const p2p = new P2PShareManager();
  const initChaff = (store.get().settings && store.get().settings.chaff) || {};
  const initTs = (store.get().settings && store.get().settings.trafficShaping) || {};
  chaff.configure({
    intensity: initChaff.intensity || 'low',
    targets: initChaff.targets,
    enabled: Boolean(initChaff.enabled),
    humanBurst: Boolean(initChaff.humanBurst || initTs.humanBurst),
  });
  chaff.on('status', () => { if (!closed) broadcastState(); });
  sidecars.on('state', () => { if (!closed) broadcastState(); });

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
    if (st.settings.microFailover && st.selected !== 'auto') {
      const stalled = engine.stalledConnectionsCount();
      const stallLimit = Math.max(2, Number(st.settings.stallThreshold) || 3);
      if (stalled >= stallLimit && now - lastMicroFailoverAt > 20000) {
        lastMicroFailoverAt = now;
        await triggerParallelRaceSwitch('micro-failover').catch(() => {});
        return;
      }
    }

    if (!st.settings.autoFailover || st.selected === 'auto') { failoverFailures = 0; return; }
    const intervalMs = Math.max(10, Number(st.settings.failoverIntervalSec) || 30) * 1000;
    if (now - lastFailoverCheck < intervalMs) return;
    lastFailoverCheck = now;
    const node = st.nodes.find((n) => n.id === st.selected);
    if (!node) return;
    try {
      const res = await engine.ping(st, node.id);
      const d = res && res[node.id];
      if (typeof d === 'number' && d > 0) { failoverFailures = 0; return; }
      failoverFailures += 1;
      if (failoverFailures >= (st.settings.failoverThreshold || 3)) {
        failoverFailures = 0;
        await triggerParallelRaceSwitch('failover');
      }
    } catch { /* ignore */ }
  }, 5000);
  if (failoverTimer.unref) failoverTimer.unref();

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

  function publicState() {
    const rawState = store.get();
    const rawSettings = rawState.settings || {};
    const safeLock = rawSettings.securityLock || {};
    const safeSettings = {
      ...rawSettings,
      securityLock: {
        enabled: Boolean(safeLock.enabled && safeLock.pinHash),
        maskSensitive: Boolean(safeLock.maskSensitive),
      },
    };
    const now = Date.now();
    const activeGuests = (rawState.guestUsers || []).filter((g) => g && (!g.expiresAt || g.expiresAt > now));
    return {
      nodes: rawState.nodes,
      subscriptions: rawState.subscriptions,
      selected: rawState.selected,
      routingMode: rawState.routingMode,
      settings: safeSettings,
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
      tor: tor.statusInfo(),
      sidecars: sidecars.statusInfo(),
      torBridgePresets: Object.values(TOR_BRIDGE_PRESETS).map((p) => ({ id: p.id, nameFa: p.nameFa, nameEn: p.nameEn })),
      freeFeedsCount: PUBLIC_FREE_FEEDS.length,
      installer,
      app: {
        name: 'Sayeban',
        version: options.version || '1.0.0',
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

  engine.on('state', () => broadcastState());
  engine.on('connections', () => broadcast('connections', { active: engine.activeList() }, 40));
  engine.on('traffic', (data) => broadcast('traffic', data, 40));
  engine.on('history', (item) => broadcast('history:add', item));
  engine.on('history-cleared', () => broadcast('history-cleared', {}));
  engine.on('circuit-open', ({ nodeId, reason }) => {
    const st = store.get();
    const n = st.nodes.find((x) => x.id === nodeId);
    store.addEvent('circuit-breaker', `مدار قطع‌کن برای «${n ? n.name : nodeId}» فعال شد (${reason})`, { ok: false });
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
    sendJson(res, status, { ok: false, error: message });
  }

  async function restartIfRunning() {
    if (engine.status !== 'running' && engine.status !== 'starting') return null;
    try {
      await engine.restart(store.get());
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
        const res = await fetch(url, {
          redirect: 'follow',
          headers: {
            'User-Agent': 'v2rayNG/1.9.0',
            Accept: '*/*',
          },
          signal: AbortSignal.timeout(20000),
        });
        if (!res.ok) throw new Error(`سرور اشتراک پاسخ ${res.status} داد`);
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > 5 * 1024 * 1024) throw new Error('حجم اشتراک بیش از ۵ مگابایت است');
        const titleHeader = res.headers.get('profile-title') || '';
        let title = '';
        if (titleHeader) {
          title = titleHeader.toLowerCase().startsWith('base64:') ? decodeBase64(titleHeader.slice(7)) : titleHeader;
        }
        return { text: buf.toString('utf8'), title: title.trim(), headers: res.headers };
      } catch (err) {
        if (!mirrors.length) throw new Error(`دریافت اشتراک ناموفق بود: ${err.message}`);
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

  async function handleApi(req, res, url, segments) {
    const method = req.method || 'GET';
    const [, resource, ...rest] = segments;

    if (resource === 'state' && method === 'GET') {
      sendJson(res, 200, { ok: true, state: publicState() });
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
        await engine.start(store.get());
        broadcastState();
        sendJson(res, 200, { ok: true, state: publicState() });
      } catch (err) {
        broadcastState();
        httpError(res, 400, err.userMessage || err.message || 'اتصال ناموفق بود');
      }
      return;
    }

    if (resource === 'disconnect' && method === 'POST') {
      const info = await engine.stop();
      broadcastState();
      sendJson(res, 200, { ok: true, state: publicState(), warning: info.warning || null });
      return;
    }

    if (resource === 'select' && method === 'POST') {
      const body = await readBody(req);
      const id = String(body.id || 'auto');
      const state = store.get();
      const special = ['auto', 'warp', 'tor', 'psiphon', 'dnstt', 'i2p', 'icmp'].includes(id);
      if (!special && !state.nodes.some((n) => n.id === id)) return httpError(res, 404, 'کانفیگ پیدا نشد');
      state.selected = id;
      store.save();
      try {
        await engine.selectNode(state, id);
      } catch (err) {
        return httpError(res, 400, `تغییر کانفیگ فعال ناموفق بود: ${err.message}`);
      }
      broadcastState();
      sendJson(res, 200, { ok: true, state: publicState() });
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
      const node = store.findNode(rest[0]);
      if (!node) return httpError(res, 404, 'کانفیگ پیدا نشد');
      const hasConfigFields = body.outbound || body.host !== undefined || body.port !== undefined || body.protocol !== undefined || body.detourNodeId !== undefined || body.fragment !== undefined || body.mux !== undefined;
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
      if (!store.removeNode(rest[0])) return httpError(res, 404, 'کانفیگ پیدا نشد');
      store.save();
      const warning = await restartIfRunning();
      broadcastState();
      sendJson(res, 200, { ok: true, state: publicState(), warning });
      return;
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
        node.detourNodeId = String(body.detourNodeId || '').trim();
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

    if (resource === 'subscriptions' && method === 'GET') {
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
      if (patch.localPort !== undefined) {
        const p = Number(patch.localPort);
        if (!Number.isInteger(p) || p < 1024 || p > 65535) return httpError(res, 400, 'شماره پورت باید بین ۱۰۲۴ تا ۶۵۵۳۵ باشد');
        next.localPort = p;
      }
      if (patch.allowLan !== undefined) next.allowLan = Boolean(patch.allowLan);
      if (patch.authEnabled !== undefined) next.authEnabled = Boolean(patch.authEnabled);
      if (patch.authUser !== undefined) next.authUser = String(patch.authUser || '').trim().slice(0, 64);
      if (patch.authPass !== undefined) next.authPass = String(patch.authPass || '').slice(0, 128);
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
        const curTs = next.trafficShaping || { enabled: false, humanBurst: false };
        next.trafficShaping = {
          enabled: patch.trafficShaping.enabled !== undefined ? Boolean(patch.trafficShaping.enabled) : Boolean(curTs.enabled),
          humanBurst: patch.trafficShaping.humanBurst !== undefined ? Boolean(patch.trafficShaping.humanBurst) : Boolean(curTs.humanBurst),
        };
        chaff.configure({
          ...(next.chaff || {}),
          humanBurst: Boolean((next.chaff && next.chaff.humanBurst) || next.trafficShaping.humanBurst),
        });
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

      const uiOnlyKeys = new Set(['language', 'compactMode', 'autoStart', 'autoConnect', 'desktopNotifications', 'clipboardMonitor', 'chaff', 'operatorAutoSwitch', 'dnstt', 'psiphon']);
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
      if (!['update', 'install-engine', 'install-tor'].includes(action)) return httpError(res, 400, 'عملیات نامعتبر');
      if (installer.running) return httpError(res, 409, 'یک دانلود دیگر در حال انجام است.');
      if ((action === 'update' || action === 'install-engine') && engine.status === 'running') {
        return httpError(res, 400, 'ابتدا اتصال را قطع کنید، سپس عملیات را اجرا کنید.');
      }
      if (action === 'install-tor' && (tor.status === 'running' || tor.status === 'bootstrapping')) {
        return httpError(res, 400, 'ابتدا Tor را متوقف کنید.');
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
        } else if (action === 'install-engine') {
          result = await installEngine({ mode: 'pinned', proxyPort, onStatus });
          message = `sing-box ${result.version} نصب شد.`;
        } else {
          result = await installUpdate({ proxyPort, onStatus });
          message = `sing-box به نسخه ${result.version} به‌روزرسانی شد.`;
        }
        installer = { running: false, kind: action, message, error: null, finishedAt: Date.now() };
        broadcastState();
        sendJson(res, 200, { ok: true, message, ...result });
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
          const result = await harvestFreeConfigs(store, { limit: Number(body.limit) || 10 });
          const warning = result.added > 0 ? await restartIfRunning() : null;
          broadcastState();
          return sendJson(res, 200, { ok: true, ...result, warning, state: publicState() });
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
      if (rest[0] === 'vpngate' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        try {
          const resVg = await fetchVpnGateRelays({
            limit: Number(body.limit) || 12,
            probeTcp: body.probeTcp !== false,
          });
          return sendJson(res, 200, { ok: true, ...resVg });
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
      if (rest[0] === 'psiphon' && rest[1] === 'start' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        store.update((s) => {
          s.settings.psiphon = { region: String(body.region || '').trim().slice(0, 16) };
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

    if (pathname === '/api/events' && req.method === 'GET') {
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
      if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
        const origin = req.headers.origin;
        if (origin) {
          let ok = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin);
          if (!ok) {
            try {
              const o = new URL(origin);
              const host = String(req.headers.host || '').toLowerCase();
              const fwdHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim().toLowerCase();
              const originHost = o.hostname.toLowerCase();
              if ((host && o.host.toLowerCase() === host) || (fwdHost && (o.host.toLowerCase() === fwdHost || originHost === fwdHost.split(':')[0]))) ok = true;
              else if (originHost.endsWith('.freebuff.site') || originHost.endsWith('.freebuff.com') || originHost.endsWith('.run.app')) ok = true;
            } catch { /* ignore */ }
          }
          if (!ok) {
            httpError(res, 403, 'درخواست از مبدأ غیرمجاز رد شد');
            return;
          }
        }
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
      engine.start(st).catch(() => {});
    }
    return { host, port, url: `http://${host === '0.0.0.0' ? '127.0.0.1' : host}:${port}` };
  }

  async function close() {
    closed = true;
    chaff.stop();
    clearInterval(failoverTimer);
    clearInterval(autoUpdateTimer);
    clearInterval(quarantineRecoveryTimer);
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
      await tor.stop();
    } catch {
      // ignore
    }
    try {
      await sidecars.stopAll();
    } catch {
      // ignore
    }
    await new Promise((resolve) => server.close(() => resolve()));
  }

  return { server, engine, tor, sidecars, store, chaff, p2p, listen, close, publicState, get port() { return port; } };
}

module.exports = { createApp };
