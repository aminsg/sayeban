'use strict';

const fs = require('fs');
const { execFile } = require('child_process');
const { createBackupEnvelope, parseBackupEnvelope, restoreBackupIntoStore } = require('./backup');

const DEFAULT_FREE_FEED_SCHEDULE = {
  enabled: false,
  intervalMin: 360,
  feedIds: ['barry-far-all', 'mahsanet-v2'],
  limitPerFeed: 30,
  dedupe: true,
  pruneDead: true,
  keepTopN: 0,
  lastRunAt: 0,
  lastSummary: null,
};

const DEFAULT_WATCHDOG = {
  enabled: false,
  intervalSec: 30,
  latencyThresholdMs: 1800,
  failureThreshold: 2,
  autoSwitch: true,
  lastCheckAt: 0,
  lastStatus: 'idle',
  lastLatencyMs: null,
  lastHealAt: 0,
  lastHealReason: '',
  healCount: 0,
  history: [],
};

const DEFAULT_DATA_QUOTA = {
  enabled: false,
  dailyLimitGb: 0,
  monthlyLimitGb: 0,
  warnPercent: 80,
  actionOnExceed: 'warn', // warn | disconnect
  dayKey: '',
  monthKey: '',
  dailyBytes: 0,
  monthlyBytes: 0,
  lastRxBytes: null,
  lastTxBytes: null,
  warnedDay: false,
  warnedMonth: false,
  exceededDay: false,
  exceededMonth: false,
};

const DEFAULT_GLOBAL_HOTKEYS = {
  enabled: true,
  shortcuts: {
    toggleConnect: 'CommandOrControl+Shift+C',
    nextServer: 'CommandOrControl+Shift+Right',
    toggleGaming: 'CommandOrControl+Shift+G',
    toggleKillSwitch: 'CommandOrControl+Shift+K',
    toggleHttpsUnlock: 'CommandOrControl+Shift+H',
    toggleWindow: 'CommandOrControl+Shift+S',
  },
};

const HOTKEY_ACTION_KEYS = Object.keys(DEFAULT_GLOBAL_HOTKEYS.shortcuts);
const SAFE_ACCELERATOR_RE = /^(?:(?:CommandOrControl|CmdOrCtrl|Ctrl|Control|Alt|Option|Shift|Super|Meta)\+){1,3}(?:[A-Za-z0-9]|F(?:[1-9]|1[0-9]|2[0-4])|Up|Down|Left|Right|Space|Enter|Return|Tab|Escape|Esc|Backspace|Delete|Home|End|PageUp|PageDown|Plus|Minus)$/i;

function isValidAccelerator(acc) {
  const s = String(acc || '').trim();
  if (!s) return true; // Empty string means unbound/disabled for that action
  return s.length <= 48 && SAFE_ACCELERATOR_RE.test(s);
}

function normalizeGlobalHotkeys(input, current = DEFAULT_GLOBAL_HOTKEYS) {
  const base = {
    enabled: current && current.enabled !== undefined ? Boolean(current.enabled) : true,
    shortcuts: { ...DEFAULT_GLOBAL_HOTKEYS.shortcuts, ...((current && current.shortcuts) || {}) },
  };
  const next = {
    enabled: input && input.enabled !== undefined ? Boolean(input.enabled) : base.enabled,
    shortcuts: { ...base.shortcuts },
  };
  if (input && input.shortcuts && typeof input.shortcuts === 'object') {
    const seen = new Map();
    for (const key of HOTKEY_ACTION_KEYS) {
      if (input.shortcuts[key] !== undefined) {
        const val = String(input.shortcuts[key] || '').trim();
        if (!isValidAccelerator(val)) {
          throw new Error(`ترکیب کلید نامعتبر برای «${key}»: ${val}`);
        }
        next.shortcuts[key] = val;
      }
      const norm = String(next.shortcuts[key] || '').trim().toLowerCase();
      if (norm) {
        if (seen.has(norm)) {
          throw new Error(`ترکیب کلید تکراری بین «${seen.get(norm)}» و «${key}» مجاز نیست.`);
        }
        seen.set(norm, key);
      }
    }
  }
  return next;
}

function quotaPeriodKeys(nowMs = Date.now()) {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return { dayKey: `${y}-${m}-${day}`, monthKey: `${y}-${m}` };
}

function getDataQuotaStatus(state, nowMs = Date.now()) {
  const cur = { ...DEFAULT_DATA_QUOTA, ...((state && state.settings && state.settings.dataQuota) || {}) };
  const keys = quotaPeriodKeys(nowMs);
  const dailyBytes = cur.dayKey === keys.dayKey ? Math.max(0, Number(cur.dailyBytes) || 0) : 0;
  const monthlyBytes = cur.monthKey === keys.monthKey ? Math.max(0, Number(cur.monthlyBytes) || 0) : 0;
  const dailyLimitBytes = Math.max(0, Number(cur.dailyLimitGb) || 0) * 1024 * 1024 * 1024;
  const monthlyLimitBytes = Math.max(0, Number(cur.monthlyLimitGb) || 0) * 1024 * 1024 * 1024;
  const dailyPercent = dailyLimitBytes > 0 ? Math.min(999, Math.round((dailyBytes / dailyLimitBytes) * 100)) : 0;
  const monthlyPercent = monthlyLimitBytes > 0 ? Math.min(999, Math.round((monthlyBytes / monthlyLimitBytes) * 100)) : 0;
  const warnPct = Math.max(50, Math.min(99, Number(cur.warnPercent) || 80));
  return {
    enabled: Boolean(cur.enabled),
    dailyLimitGb: Number(cur.dailyLimitGb) || 0,
    monthlyLimitGb: Number(cur.monthlyLimitGb) || 0,
    warnPercent: warnPct,
    actionOnExceed: cur.actionOnExceed === 'disconnect' ? 'disconnect' : 'warn',
    dayKey: keys.dayKey,
    monthKey: keys.monthKey,
    dailyBytes,
    monthlyBytes,
    dailyLimitBytes,
    monthlyLimitBytes,
    dailyPercent,
    monthlyPercent,
    dailyWarn: Boolean(cur.enabled && dailyLimitBytes > 0 && dailyPercent >= warnPct && dailyPercent < 100),
    monthlyWarn: Boolean(cur.enabled && monthlyLimitBytes > 0 && monthlyPercent >= warnPct && monthlyPercent < 100),
    dailyExceeded: Boolean(cur.enabled && dailyLimitBytes > 0 && dailyBytes >= dailyLimitBytes),
    monthlyExceeded: Boolean(cur.enabled && monthlyLimitBytes > 0 && monthlyBytes >= monthlyLimitBytes),
  };
}

function updateDataQuotaCounters(state, sample = {}, nowMs = Date.now()) {
  if (!state) return { status: getDataQuotaStatus(null, nowMs), shouldWarn: false, shouldDisconnect: false, eventReason: '' };
  if (!state.settings) state.settings = {};
  const q = { ...DEFAULT_DATA_QUOTA, ...(state.settings.dataQuota || {}) };
  const keys = quotaPeriodKeys(nowMs);
  if (q.dayKey !== keys.dayKey) {
    q.dayKey = keys.dayKey;
    q.dailyBytes = 0;
    q.warnedDay = false;
    q.exceededDay = false;
  }
  if (q.monthKey !== keys.monthKey) {
    q.monthKey = keys.monthKey;
    q.monthlyBytes = 0;
    q.warnedMonth = false;
    q.exceededMonth = false;
  }
  const rx = Number(sample.rxBytes);
  const tx = Number(sample.txBytes);
  if (Number.isFinite(rx) && Number.isFinite(tx) && rx >= 0 && tx >= 0) {
    if (q.lastRxBytes !== null && q.lastTxBytes !== null) {
      const dRx = rx - q.lastRxBytes;
      const dTx = tx - q.lastTxBytes;
      // Ignore negative counter resets (adapter reconnect/reboot)
      if (dRx >= 0 && dTx >= 0 && (dRx + dTx) < 100 * 1024 * 1024 * 1024) {
        q.dailyBytes = Math.max(0, Number(q.dailyBytes) || 0) + dRx + dTx;
        q.monthlyBytes = Math.max(0, Number(q.monthlyBytes) || 0) + dRx + dTx;
      }
    }
    q.lastRxBytes = rx;
    q.lastTxBytes = tx;
  }
  state.settings.dataQuota = q;
  const status = getDataQuotaStatus(state, nowMs);
  let shouldWarn = false;
  let shouldDisconnect = false;
  let eventReason = '';

  if (status.enabled) {
    if (status.dailyExceeded && !q.exceededDay) {
      q.exceededDay = true;
      eventReason = `سقف مصرف روزانه (${status.dailyLimitGb} GB) تکمیل شد`;
      if (status.actionOnExceed === 'disconnect') shouldDisconnect = true;
      else shouldWarn = true;
    } else if (status.monthlyExceeded && !q.exceededMonth) {
      q.exceededMonth = true;
      eventReason = `سقف مصرف ماهانه (${status.monthlyLimitGb} GB) تکمیل شد`;
      if (status.actionOnExceed === 'disconnect') shouldDisconnect = true;
      else shouldWarn = true;
    } else if (status.dailyWarn && !q.warnedDay) {
      q.warnedDay = true;
      shouldWarn = true;
      eventReason = `مصرف روزانه به ${status.dailyPercent}% سقف مجاز رسید`;
    } else if (status.monthlyWarn && !q.warnedMonth) {
      q.warnedMonth = true;
      shouldWarn = true;
      eventReason = `مصرف ماهانه به ${status.monthlyPercent}% سقف مجاز رسید`;
    }
  }
  state.settings.dataQuota = q;
  return { status, shouldWarn, shouldDisconnect, eventReason };
}

function parseLinuxProcNetDev(raw) {
  const adapters = {};
  const lines = String(raw || '').split(/\r?\n/);
  for (let i = 2; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line || !line.includes(':')) continue;
    const [namePart, rest] = line.split(':');
    const name = namePart.trim();
    if (!name || name === 'lo') continue;
    const cols = rest.trim().split(/\s+/);
    if (cols.length < 10) continue;
    const rx = Number(cols[0]) || 0;
    const tx = Number(cols[8]) || 0;
    adapters[name] = { name, rxBytes: rx, txBytes: tx };
  }
  return adapters;
}

function parseWindowsNetstatE(raw) {
  const m = String(raw || '').match(/Bytes\s+(\d+)\s+(\d+)/i) || String(raw || '').match(/(\d+)\s+(\d+)/);
  if (!m) return {};
  return {
    Total: { name: 'Total', rxBytes: Number(m[1]) || 0, txBytes: Number(m[2]) || 0 },
  };
}

function parseMacNetstatIbn(raw) {
  const adapters = {};
  const lines = String(raw || '').split(/\r?\n/);
  const hdr = (lines[0] || '').trim().split(/\s+/);
  const rxIdx = hdr.indexOf('Ibytes') >= 0 ? hdr.indexOf('Ibytes') : 6;
  const txIdx = hdr.indexOf('Obytes') >= 0 ? hdr.indexOf('Obytes') : 9;
  for (let i = 1; i < lines.length; i += 1) {
    const cols = lines[i].trim().split(/\s+/);
    if (cols.length <= Math.max(rxIdx, txIdx)) continue;
    const name = cols[0];
    if (!name || name.startsWith('lo') || !cols[2].startsWith('<Link')) continue;
    // When Address is blank on some Link rows, numeric offset shifts left by 1
    const hasMac = cols[3] && (cols[3].includes(':') || cols[3].includes('.'));
    const adj = hasMac ? 0 : -1;
    const rx = Number(cols[rxIdx + adj]) || 0;
    const tx = Number(cols[txIdx + adj]) || 0;
    if (!adapters[name] || (rx + tx) > (adapters[name].rxBytes + adapters[name].txBytes)) {
      adapters[name] = { name, rxBytes: rx, txBytes: tx };
    }
  }
  return adapters;
}

function execFileAsync(cmd, args, timeout = 3500) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout, windowsHide: true, maxBuffer: 1024 * 1024 }, (err, stdout) => {
      if (err) reject(err);
      else resolve(String(stdout || ''));
    });
  });
}

async function readOsAdapters() {
  if (process.platform === 'linux') {
    try {
      const raw = await fs.promises.readFile('/proc/net/dev', 'utf8');
      const adapters = parseLinuxProcNetDev(raw);
      return { source: 'proc_net_dev', adapters };
    } catch {}
  }

  if (process.platform === 'win32') {
    try {
      const out = await execFileAsync('powershell.exe', [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        'Get-NetAdapterStatistics | Select-Object Name,ReceivedBytes,SentBytes | ConvertTo-Json -Compress',
      ], 4000);
      const parsed = JSON.parse(out.trim() || '[]');
      const list = Array.isArray(parsed) ? parsed : [parsed];
      const adapters = {};
      for (const item of list) {
        if (!item || !item.Name) continue;
        const n = String(item.Name).trim();
        adapters[n] = {
          name: n,
          rxBytes: Number(item.ReceivedBytes) || 0,
          txBytes: Number(item.SentBytes) || 0,
        };
      }
      if (Object.keys(adapters).length) return { source: 'win_netadapter', adapters };
    } catch {}
    try {
      const out = await execFileAsync('netstat.exe', ['-e'], 3000);
      const adapters = parseWindowsNetstatE(out);
      if (Object.keys(adapters).length) return { source: 'netstat', adapters };
    } catch {}
  }

  if (process.platform === 'darwin') {
    try {
      const out = await execFileAsync('netstat', ['-ibn'], 3000);
      const adapters = parseMacNetstatIbn(out);
      if (Object.keys(adapters).length) return { source: 'netstat', adapters };
    } catch {}
  }

  return { source: 'unavailable', adapters: {} };
}

class SystemNicMonitor {
  constructor({ reader = readOsAdapters, maxHistory = 60 } = {}) {
    this.reader = reader;
    this.maxHistory = maxHistory;
    this.prevByAdapter = new Map();
    this.prevAt = 0;
    this.history = [];
    this.lastSelected = 'auto';
  }

  async sample(preferredAdapter = 'auto') {
    const reqAdapter = String(preferredAdapter || 'auto').trim() || 'auto';
    const now = Date.now();
    const { source, adapters } = await this.reader();
    const list = Object.values(adapters || {});

    if (source === 'unavailable' || !list.length) {
      return {
        ok: true,
        available: false,
        source,
        adapter: reqAdapter,
        adapters: [],
        rxBytes: 0,
        txBytes: 0,
        rxBps: 0,
        txBps: 0,
        ts: now,
        history: this.history.slice(-this.maxHistory),
      };
    }

    let totalRx = 0;
    let totalTx = 0;
    for (const a of list) {
      totalRx += a.rxBytes;
      totalTx += a.txBytes;
    }

    const active = reqAdapter !== 'auto' && adapters[reqAdapter]
      ? adapters[reqAdapter]
      : { name: 'auto', rxBytes: totalRx, txBytes: totalTx };

    const key = active.name;
    const prev = this.prevByAdapter.get(key);
    let rxBps = 0;
    let txBps = 0;
    if (prev && now > prev.ts) {
      const dtSec = (now - prev.ts) / 1000;
      const dRx = active.rxBytes - prev.rxBytes;
      const dTx = active.txBytes - prev.txBytes;
      if (dtSec > 0.05 && dRx >= 0 && dTx >= 0) {
        rxBps = Math.round(dRx / dtSec);
        txBps = Math.round(dTx / dtSec);
      }
    }
    this.prevByAdapter.set(key, { rxBytes: active.rxBytes, txBytes: active.txBytes, ts: now });
    // Reset history cleanly if user switched adapter
    if (this.lastSelected !== key) {
      this.history = [];
      this.lastSelected = key;
    }
    this.prevAt = now;

    // Also pick display name for the busiest interface when in auto mode
    const adapterNames = list.map((a) => ({
      name: a.name,
      rxBytes: a.rxBytes,
      txBytes: a.txBytes,
    })).sort((a, b) => (b.rxBytes + b.txBytes) - (a.rxBytes + a.txBytes));

    if (prev) {
      this.history.push({ t: now, rxBps, txBps });
      if (this.history.length > this.maxHistory) {
        this.history = this.history.slice(-this.maxHistory);
      }
    }

    return {
      ok: true,
      available: true,
      source,
      adapter: key,
      primaryAdapter: adapterNames[0] ? adapterNames[0].name : '',
      adapters: adapterNames,
      rxBytes: active.rxBytes,
      txBytes: active.txBytes,
      rxBps,
      txBps,
      ts: now,
      history: this.history.slice(-this.maxHistory),
    };
  }
}

function recordHourlyPerf(state, nodeId, sample = {}, nowMs = Date.now()) {
  if (!state || !nodeId) return null;
  if (!state.hourlyPerf || typeof state.hourlyPerf !== 'object') state.hourlyPerf = {};
  const hour = String(new Date(nowMs).getHours());
  if (!state.hourlyPerf[nodeId]) state.hourlyPerf[nodeId] = {};
  const bucket = state.hourlyPerf[nodeId][hour] || {
    samples: 0,
    okCount: 0,
    pingSum: 0,
    pingCount: 0,
    pingMin: null,
    pingMax: null,
    downSum: 0,
    downCount: 0,
    upSum: 0,
    upCount: 0,
  };
  bucket.samples += 1;
  const ping = typeof sample.realDelay === 'number' && sample.realDelay > 0
    ? sample.realDelay
    : (typeof sample.tcp === 'number' && sample.tcp > 0 ? sample.tcp : null);
  const ok = sample.ok === true || (sample.ok === undefined && ping !== null);
  if (ok) bucket.okCount += 1;
  if (ping !== null) {
    bucket.pingSum += ping;
    bucket.pingCount += 1;
    bucket.pingMin = bucket.pingMin === null ? ping : Math.min(bucket.pingMin, ping);
    bucket.pingMax = bucket.pingMax === null ? ping : Math.max(bucket.pingMax, ping);
  }
  if (typeof sample.download === 'number' && sample.download > 0) {
    bucket.downSum += sample.download;
    bucket.downCount += 1;
  }
  if (typeof sample.upload === 'number' && sample.upload > 0) {
    bucket.upSum += sample.upload;
    bucket.upCount += 1;
  }
  state.hourlyPerf[nodeId][hour] = bucket;
  return bucket;
}

function buildHourlyComparison(state, nodeIds = []) {
  const s = state || {};
  const nodes = s.nodes || [];
  const hp = s.hourlyPerf || {};
  const targetNodes = nodeIds && nodeIds.length
    ? nodes.filter((n) => nodeIds.includes(n.id))
    : nodes.filter((n) => hp[n.id]).slice(0, 8);

  const series = targetNodes.map((n) => {
    const raw = hp[n.id] || {};
    const hours = [];
    let totalPingSum = 0;
    let totalPingCnt = 0;
    let totalDownSum = 0;
    let totalDownCnt = 0;
    for (let h = 0; h < 24; h += 1) {
      const b = raw[String(h)];
      if (!b || !b.samples) {
        hours.push({ hour: h, samples: 0, successRate: null, avgPing: null, avgDown: null, avgUp: null });
        continue;
      }
      const avgPing = b.pingCount ? Math.round(b.pingSum / b.pingCount) : null;
      const avgDown = b.downCount ? Number((b.downSum / b.downCount).toFixed(2)) : null;
      const avgUp = b.upCount ? Number((b.upSum / b.upCount).toFixed(2)) : null;
      if (avgPing !== null) { totalPingSum += avgPing; totalPingCnt += 1; }
      if (avgDown !== null) { totalDownSum += avgDown; totalDownCnt += 1; }
      hours.push({
        hour: h,
        samples: b.samples,
        successRate: Math.round((b.okCount / b.samples) * 100),
        avgPing,
        minPing: b.pingMin,
        maxPing: b.pingMax,
        avgDown,
        avgUp,
      });
    }
    const basePing = totalPingCnt ? totalPingSum / totalPingCnt : null;
    const baseDown = totalDownCnt ? totalDownSum / totalDownCnt : null;
    const congestedHours = [];
    const cleanestHours = [];
    for (const row of hours) {
      if (!row.samples) continue;
      const pingSpike = basePing !== null && row.avgPing !== null && row.avgPing > basePing * 1.35;
      const downDrop = baseDown !== null && row.avgDown !== null && row.avgDown < baseDown * 0.65;
      const unstable = row.successRate !== null && row.successRate < 70;
      if (pingSpike || downDrop || unstable) congestedHours.push(row.hour);
      else if (row.successRate >= 90 && (basePing === null || row.avgPing <= basePing * 1.05)) cleanestHours.push(row.hour);
    }
    return {
      id: n.id,
      name: n.name,
      protocol: n.protocol || '',
      basePing: basePing !== null ? Math.round(basePing) : null,
      baseDown: baseDown !== null ? Number(baseDown.toFixed(2)) : null,
      congestedHours,
      cleanestHours,
      hours,
    };
  });

  return {
    ok: true,
    count: series.length,
    totalTrackedNodes: Object.keys(hp).length,
    series,
  };
}

function applyTopNKeepFilter(store, keepTopN, subscriptionIds = []) {
  const limit = Number(keepTopN) || 0;
  if (limit <= 0) return 0;
  const st = store.get();
  const subSet = new Set((subscriptionIds || []).filter(Boolean));
  const results = st.results || {};
  const candidates = (st.nodes || []).filter((n) => {
    if (n.pinned) return false;
    if (subSet.size && !subSet.has(n.subscriptionId)) return false;
    return true;
  });
  if (candidates.length <= limit) return 0;
  const score = (n) => {
    const r = results[n.id];
    if (!r) return 999999;
    if (typeof r.download === 'number' && r.download > 0) return -r.download * 100 + (r.realDelay || r.tcp || 500);
    if (typeof r.realDelay === 'number' && r.realDelay > 0) return r.realDelay;
    if (typeof r.tcp === 'number' && r.tcp > 0) return r.tcp + 1000;
    return 99999;
  };
  candidates.sort((a, b) => score(a) - score(b));
  const toRemove = new Set(candidates.slice(limit).map((n) => n.id));
  if (!toRemove.size) return 0;
  return store.removeNodes(toRemove);
}

function exportFullProfileBundle(state, password = '', { includeSecrets = false } = {}) {
  const clone = JSON.parse(JSON.stringify(state || {}));
  if (clone.settings && !includeSecrets) {
    delete clone.settings.authPass;
    delete clone.settings.webdavPass;
    if (clone.settings.telegramDeadDrop) clone.settings.telegramDeadDrop.botToken = '';
    if (clone.settings.cloudSync) delete clone.settings.cloudSync.token;
  }
  const env = createBackupEnvelope(clone, password);
  return {
    ...env,
    bundleType: 'sayeban-full-profile',
    meta: {
      exportedAt: new Date().toISOString(),
      nodesCount: (clone.nodes || []).length,
      subscriptionsCount: (clone.subscriptions || []).length,
      siteProfilesCount: ((clone.settings && clone.settings.siteProfiles) || []).length,
      customFreeFeedsCount: ((clone.settings && clone.settings.customFreeFeeds) || []).length,
      hasRules: Boolean(clone.rules && ((clone.rules.domainRules || []).length || (clone.rules.appRules || []).length)),
      encrypted: Boolean(env.encrypted),
    },
  };
}

function importFullProfileBundle(store, rawEnvelope, password = '', { merge = true, inspectOnly = false } = {}) {
  const data = parseBackupEnvelope(rawEnvelope, password);
  const summary = {
    nodesCount: Array.isArray(data.nodes) ? data.nodes.length : 0,
    subscriptionsCount: Array.isArray(data.subscriptions) ? data.subscriptions.length : 0,
    siteProfilesCount: (data.settings && Array.isArray(data.settings.siteProfiles)) ? data.settings.siteProfiles.length : 0,
    customFreeFeedsCount: (data.settings && Array.isArray(data.settings.customFreeFeeds)) ? data.settings.customFreeFeeds.length : 0,
    appRulesCount: (data.rules && Array.isArray(data.rules.appRules)) ? data.rules.appRules.length : 0,
    domainRulesCount: (data.rules && Array.isArray(data.rules.domainRules)) ? data.rules.domainRules.length : 0,
    hasTheme: Boolean(data.settings && data.settings.theme),
    hasFreeFeedSchedule: Boolean(data.settings && data.settings.freeFeedSchedule),
  };
  if (inspectOnly) {
    return { ok: true, inspected: true, summary };
  }
  const beforeNodes = (store.get().nodes || []).length;
  restoreBackupIntoStore(store, data, { merge });

  if (merge && data.settings) {
    store.update((s) => {
      if (Array.isArray(data.settings.siteProfiles)) {
        const cur = Array.isArray(s.settings.siteProfiles) ? s.settings.siteProfiles : [];
        const seen = new Set(cur.map((p) => String(p.domain || '').toLowerCase()));
        for (const p of data.settings.siteProfiles) {
          const d = String((p && p.domain) || '').toLowerCase();
          if (d && !seen.has(d)) { cur.push(p); seen.add(d); }
        }
        s.settings.siteProfiles = cur;
      }
      if (Array.isArray(data.settings.customFreeFeeds)) {
        const cur = Array.isArray(s.settings.customFreeFeeds) ? s.settings.customFreeFeeds : [];
        const seen = new Set(cur.map((f) => f.url));
        for (const f of data.settings.customFreeFeeds) {
          if (f && f.url && !seen.has(f.url)) { cur.push(f); seen.add(f.url); }
        }
        s.settings.customFreeFeeds = cur.slice(-50);
      }
      if (data.settings.freeFeedSchedule && typeof data.settings.freeFeedSchedule === 'object') {
        s.settings.freeFeedSchedule = { ...DEFAULT_FREE_FEED_SCHEDULE, ...data.settings.freeFeedSchedule };
      }
      if (data.rules && typeof data.rules === 'object') {
        const r = s.rules || {};
        if (Array.isArray(data.rules.appRules)) {
          const curA = Array.isArray(r.appRules) ? r.appRules : [];
          const seenA = new Set(curA.map((x) => `${x.process}:${x.action}`));
          for (const x of data.rules.appRules) {
            const k = `${x.process}:${x.action}`;
            if (x.process && !seenA.has(k)) { curA.push(x); seenA.add(k); }
          }
          r.appRules = curA;
        }
        if (Array.isArray(data.rules.domainRules)) {
          const curD = Array.isArray(r.domainRules) ? r.domainRules : [];
          const seenD = new Set(curD.map((x) => `${x.value}:${x.action}`));
          for (const x of data.rules.domainRules) {
            const k = `${x.value}:${x.action}`;
            if (x.value && !seenD.has(k)) { curD.push(x); seenD.add(k); }
          }
          r.domainRules = curD;
        }
        s.rules = r;
      }
      if (data.settings.theme && typeof data.settings.theme === 'object') {
        s.settings.theme = { ...(s.settings.theme || {}), ...data.settings.theme };
      }
    });
  }
  store.save();
  const afterNodes = (store.get().nodes || []).length;
  return {
    ok: true,
    inspected: false,
    merge,
    addedNodes: Math.max(0, afterNodes - beforeNodes),
    totalNodes: afterNodes,
    summary,
  };
}

module.exports = {
  DEFAULT_FREE_FEED_SCHEDULE,
  DEFAULT_WATCHDOG,
  DEFAULT_DATA_QUOTA,
  getDataQuotaStatus,
  updateDataQuotaCounters,
  DEFAULT_GLOBAL_HOTKEYS,
  HOTKEY_ACTION_KEYS,
  isValidAccelerator,
  normalizeGlobalHotkeys,
  parseLinuxProcNetDev,
  parseWindowsNetstatE,
  parseMacNetstatIbn,
  readOsAdapters,
  SystemNicMonitor,
  recordHourlyPerf,
  buildHourlyComparison,
  applyTopNKeepFilter,
  exportFullProfileBundle,
  importFullProfileBundle,
};
