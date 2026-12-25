'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { defaultMode, capabilities } = require('./platform');
const { nodeKey } = require('./analyzer');
const secure = require('./secure');
const { redactSecrets } = require('./security/secret-vault');
const { DEFAULT_FREE_FEED_SCHEDULE, DEFAULT_WATCHDOG, DEFAULT_DATA_QUOTA, DEFAULT_GLOBAL_HOTKEYS, recordHourlyPerf } = require('./v35-suite');

const DEFAULT_TEST_URL = 'https://cp.cloudflare.com/generate_204';
const DEFAULT_SPEED_URL = 'https://speed.cloudflare.com/__down?bytes=';
const DEFAULT_UPLOAD_URL = 'https://speed.cloudflare.com/__up';
const TIMELINE_LIMIT = 500;
const PERF_HISTORY_LIMIT = 40;

function defaultResult() {
  return {
    tcp: null, realDelay: null, download: null, upload: null, jitter: null, loss: null,
    decayRatio: null, throttled: false, speedCurve: [],
    ok: null, status: null, error: null, checkedAt: null, tcpAt: null,
    history: [],
  };
}

function defaultState() {
  return {
    version: 2,
    nodes: [],
    subscriptions: [],
    selected: 'auto',
    routingMode: 'smart',
    results: {},
    timeline: [],
    profiles: [],
    cleanIpPool: {},
    guestUsers: [],
    canaryTimeline: [],
    operatorSla: {},
    hourlyPerf: {},
    settings: {
      mode: defaultMode(),
      coreType: 'sing-box',
      coreSelectionMode: 'auto', // auto | manual | ask
      localPort: 2080,
      allowLan: false,
      authEnabled: false,
      authUser: '',
      authPass: '',
      testUrl: DEFAULT_TEST_URL,
      speedUrl: DEFAULT_SPEED_URL,
      uploadUrl: DEFAULT_UPLOAD_URL,
      speedBytes: 5000000,
      testWorkers: 4,
      testTimeoutMs: 5000,
      realDelayRounds: 1,
      autoTestAfterImport: false,
      autoTestAfterUpdate: false,
      remoteDns: '1.1.1.1',
      bootstrapDns: '1.1.1.1',
      siteProfiles: [],
      customFreeFeeds: [],
      freeFeedSchedule: { ...DEFAULT_FREE_FEED_SCHEDULE },
      watchdog: { ...DEFAULT_WATCHDOG },
      dataQuota: { ...DEFAULT_DATA_QUOTA },
      globalHotkeys: {
        enabled: DEFAULT_GLOBAL_HOTKEYS.enabled,
        shortcuts: { ...DEFAULT_GLOBAL_HOTKEYS.shortcuts },
      },
      language: 'fa',
      ipv6: true,
      tunStack: 'mixed',
      autoSelectMode: 'balanced',
      rankingWeights: { latency: 30, download: 25, upload: 10, jitter: 15, loss: 20 },
      autoFailover: false,
      failoverThreshold: 3,
      failoverIntervalSec: 30,
      microFailover: true,
      stallThreshold: 3,
      circuitBreakerEnabled: true,
      circuitBreakerThreshold: 3,
      cleanIpAutoRotate: false,
      operatorAutoSwitch: true,
      chaff: {
        enabled: false,
        intensity: 'low',
        humanBurst: false,
        targets: ['www.aparat.com', 'www.digikala.com', 'www.cloudflare.com'],
      },
      blackoutMode: false,
      trafficShaping: {
        enabled: false,
        humanBurst: false,
        stealthSchedule: 'off', // off | night_strict | always_adaptive
      },
      geoIspAutoProfile: true,
      geoIspProfiles: {},
      telegramDeadDrop: {
        botToken: '',
        chatId: '',
        lastUpdateId: 0,
      },
      dnstt: {
        resolver: '1.1.1.1:53',
        dohUrl: '',
        pubkey: '',
        domain: '',
      },
      psiphon: {
        region: '',
      },
      aether: {
        enabled: false,
        transport: 'masque',
        scanMode: 'balanced',
        port: 1819,
        noize: false,
        torInside: false,
        team: '',
        handshakeVia: '',
        autoAddNode: true,
      },
      firefoxVpn: {
        enabled: false,
        proxyPort: 10810,
        dashboardPort: 10820,
        rotateQuotaPercent: 95,
        preferredLocation: 'auto',
        autoAddNode: true,
      },
      icmp: {
        server: '',
        password: '',
      },
      ispProfiles: {},
      flowRouting: {
        enabled: false,
        interactiveTag: 'auto',
        bulkTag: 'auto',
        interactiveDomains: [],
        bulkDomains: ['youtube.com', 'googlevideo.com', 'twitch.tv', 'githubusercontent.com'],
      },
      killSwitch: false,
      gamingMode: false,
      compactMode: false,
      autoStart: false,
      autoConnect: false,
      autoPortFallback: true,
      desktopNotifications: true,
      clipboardMonitor: false,
      trafficMonitorEnabled: false,
      dnsLeakProtection: true,
      fragmentEnabled: false,
      fragmentPreset: 'standard',
      fragmentFallbackDelay: '200ms',
      recordFragment: false,
      blockQuic: false,
      muxEnabled: false,
      muxProtocol: 'h2mux',
      muxMaxConnections: 4,
      warp: {
        enabled: false,
        registered: false,
        accountId: '',
        privateKey: '',
        publicKey: '',
        peerPublicKey: 'bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=',
        endpoint: 'engage.cloudflareclient.com',
        port: 2408,
        addressV4: '172.16.0.2/32',
        addressV6: '',
        reserved: [],
        mtu: 1280,
        licenseKey: '',
        warpPlus: false,
        detourNodeId: '',
        amnezia: { jc: 4, jmin: 40, jmax: 70, s1: 0, s2: 0, h1: 1, h2: 2, h3: 3, h4: 4 },
      },
      warpInWarp: {
        enabled: false,
        registered: false,
        innerPrivateKey: '',
        innerPublicKey: '',
        innerPeerPublicKey: 'bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=',
        innerEndpoint: '162.159.195.1',
        innerPort: 500,
        innerAddressV4: '172.16.0.2/32',
        innerAddressV6: '',
        innerReserved: [],
        innerMtu: 1200,
      },
      autopilot: {
        enabled: false,
        level: 0,
        lastStageName: 'normal',
        lastEscalatedAt: 0,
        allowWarpFallback: true,
        allowTorFallback: true,
      },
      tor: {
        enabled: false,
        socksPort: 9050,
        controlPort: 9051,
        useBridges: false,
        bridges: '',
        exitCountries: '',
      },
      securityLock: {
        enabled: false,
        pinHash: '',
        pinSalt: '',
        maskSensitive: false,
      },
      dpiUnblocker: {
        preset: 'balanced',
        port: 2089,
        dohServer: '1.1.1.1',
        setSystemProxy: false,
      },
      theme: {
        preset: 'midnight-teal',
        accent: '#2dd4bf',
        radius: 'balanced',
        fontScale: 'normal',
        surface: 'glass',
        density: 'normal',
        bgFx: 'subtle',
        sidebar: 'dock',
      },
      freeHealthMonitor: {
        enabled: false,
        intervalMinutes: 180,
        action: 'quarantine',
        lastRunAt: 0,
        lastSummary: null,
      },
      tooltipMode: 'full', // full | medium | off
      customThemes: [],
      automationRules: [],
      gfwRulesMeta: null,
      nodeHistory: {},
      usageStats: { daily: {}, monthly: {}, byApp: {}, byNode: {}, byCountry: {}, totalDown: 0, totalUp: 0 },
      notifications: [],
      loadBalance: {
        enabled: false,
        strategy: 'least_ping', // least_ping | round_robin
        nodeIds: [],
      },
      blockedLanIps: [],
      webhooks: {
        enabled: false,
        url: '',
        events: ['disconnect', 'failover', 'panic'],
      },
      panicShortcut: 'Ctrl+Shift+X',
      chainHops: [],
      activeIspPreset: '',
      splitDns: {
        enabled: true,
        cacheEnabled: true,
        prefetch: false,
        domesticDns: '223.5.5.5',
        defaultDns: '1.1.1.1',
        aiDns: '1.1.1.1',
        streamingDns: '8.8.8.8',
        workDns: '9.9.9.9',
        workDomains: ['github.com', 'gitlab.com', 'slack.com', 'zoom.us', 'notion.so'],
      },
      healthBenchmark: {
        enabled: false,
        intervalMin: 15,
        autoSwitchOnDrop: true,
        webhookSummary: false,
        lastRunAt: 0,
        lastSummary: null,
      },
    },
    rules: {
      iranDirect: true,
      adBlock: true,
      directDomains: [],
      proxyDomains: [],
      blockDomains: [],
      appRules: [],
    },
  };
}

function isObject(v) {
  return v && typeof v === 'object' && !Array.isArray(v);
}

function deepMerge(base, patch) {
  if (!isObject(patch)) return base;
  const out = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (isObject(v) && isObject(base[k])) out[k] = deepMerge(base[k], v);
    else if (v !== undefined) out[k] = v;
  }
  return out;
}

function randomId(len = 12) {
  return crypto.randomUUID().replace(/-/g, '').slice(0, len);
}

class Store {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.file = path.join(dataDir, 'state.json');
    this.state = this.load();
    this._migrate();
  }

  load() {
    try {
      if (fs.existsSync(this.file)) {
        const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
        const merged = deepMerge(defaultState(), raw);
        merged.settings = { ...defaultState().settings, ...(merged.settings || {}) };
        merged.settings.authPass = secure.getSecret(this.dataDir, 'authPass') || merged.settings.authPass || '';
        if (!merged.settings || typeof merged.settings.localPort !== 'number') {
          merged.settings = { ...defaultState().settings, ...(merged.settings || {}) };
        }
        return merged;
      }
    } catch {
      // corrupted state file: keep a copy and start clean
      try {
        if (fs.existsSync(this.file)) fs.copyFileSync(this.file, `${this.file}.corrupt-${Date.now()}`);
      } catch {
        // ignore
      }
    }
    const s = defaultState();
    s.settings.authPass = secure.getSecret(this.dataDir, 'authPass') || '';
    return s;
  }

  _migrate() {
    const s = this.state;
    const def = defaultState();
    if (!isObject(s.results)) s.results = {};
    if (!Array.isArray(s.timeline)) s.timeline = [];
    if (!Array.isArray(s.profiles)) s.profiles = [];
    if (!isObject(s.cleanIpPool)) s.cleanIpPool = {};
    if (!Array.isArray(s.guestUsers)) s.guestUsers = [];
    if (!Array.isArray(s.canaryTimeline)) s.canaryTimeline = [];
    if (!isObject(s.operatorSla)) s.operatorSla = {};
    const seenNodeIds = new Set();
    const healedNodes = [];
    const safeIdRe = /^[A-Za-z0-9._-]+$/;
    for (const node of s.nodes || []) {
      if (!node || typeof node !== 'object') continue;
      if (!Array.isArray(node.tags)) node.tags = [];
      const prevRawId = node.id;
      const rawIdStr = typeof node.id === 'string' ? node.id.trim() : (typeof node.id === 'number' && Number.isFinite(node.id) ? String(node.id) : '');
      if (!rawIdStr || !safeIdRe.test(rawIdStr)) {
        const isLocalSocks = node.protocol === 'socks' && node.host === '127.0.0.1';
        if (isLocalSocks && /firefox\s*vpn/i.test(String(node.name || ''))) {
          if (seenNodeIds.has('configless-firefox-vpn')) continue;
          node.id = 'configless-firefox-vpn';
          if (!node.tags.includes('firefox-vpn')) node.tags.push('firefox-vpn');
          if (!node.tags.includes('configless')) node.tags.push('configless');
        } else if (isLocalSocks && /^aether\b/i.test(String(node.name || ''))) {
          if (seenNodeIds.has('configless-aether')) continue;
          node.id = 'configless-aether';
          if (!node.tags.includes('aether')) node.tags.push('aether');
          if (!node.tags.includes('configless')) node.tags.push('configless');
        } else {
          node.id = randomId(12);
        }
      } else {
        node.id = rawIdStr;
      }
      if (seenNodeIds.has(node.id)) {
        node.id = randomId(12);
      }
      if (prevRawId !== undefined && String(s.selected) === String(prevRawId) && s.selected !== node.id) {
        s.selected = node.id;
      }
      seenNodeIds.add(node.id);
      if (typeof node.favorite !== 'boolean') node.favorite = false;
      if (typeof node.pinned !== 'boolean') node.pinned = false;
      if (typeof node.note !== 'string') node.note = '';
      if (typeof node.quarantine !== 'boolean') node.quarantine = false;
      if (typeof node.detourNodeId !== 'string') node.detourNodeId = '';
      if (node.spa === undefined) node.spa = null;
      if (!node.key) node.key = nodeKey(node);
      healedNodes.push(node);
    }
    s.nodes = healedNodes;
    for (const sub of s.subscriptions || []) {
      if (!Array.isArray(sub.tags)) sub.tags = [];
      if (!Array.isArray(sub.mirrorUrls)) sub.mirrorUrls = [];
      if (sub.autoUpdateMin === undefined) sub.autoUpdateMin = 0;
      if (sub.lastDiff === undefined) sub.lastDiff = null;
      if (sub.usage === undefined) sub.usage = null;
      if (sub.lastStatus === undefined) sub.lastStatus = sub.lastError ? 'error' : (sub.updatedAt ? 'ok' : null);
      if (!Array.isArray(sub.snapshot)) {
        sub.snapshot = (s.nodes || []).filter((n) => n.subscriptionId === sub.id).map((n) => ({ name: n.name, key: n.key }));
      }
    }
    for (const [k, v] of Object.entries(s.settings)) {
      if (v === undefined) delete s.settings[k];
    }
    s.settings = deepMerge(def.settings, s.settings);
    s.version = 2;
  }

  save() {
    fs.mkdirSync(this.dataDir, { recursive: true });
    try { secure.setSecret(this.dataDir, 'authPass', this.state.settings && this.state.settings.authPass); } catch {}
    const out = JSON.parse(JSON.stringify(this.state));
    if (out.settings) out.settings.authPass = '';
    const tmp = `${this.file}.tmp`;
    const isLarge = Array.isArray(out.nodes) && out.nodes.length > 500;
    fs.writeFileSync(tmp, isLarge ? JSON.stringify(out) : JSON.stringify(out, null, 2), 'utf8');
    fs.renameSync(tmp, this.file);
  }

  get() {
    return this.state;
  }

  update(mutator) {
    mutator(this.state);
    this.save();
    return this.state;
  }

  addNode(parsed, extra = {}) {
    const node = {
      id: randomId(12),
      name: parsed.name,
      protocol: parsed.protocol,
      host: parsed.host,
      port: parsed.port,
      raw: parsed.raw || '',
      outbound: parsed.outbound,
      key: nodeKey(parsed),
      subscriptionId: extra.subscriptionId || null,
      favorite: Boolean(extra.favorite || parsed.favorite),
      pinned: Boolean(extra.pinned || parsed.pinned),
      tags: Array.isArray(extra.tags) ? [...extra.tags] : (Array.isArray(parsed.tags) ? [...parsed.tags] : []),
      note: '',
      quarantine: false,
      detourNodeId: extra.detourNodeId || parsed.detourNodeId || '',
      fragment: extra.fragment || parsed.fragment || null,
      mux: extra.mux || parsed.mux || null,
      spa: extra.spa || parsed.spa || null,
      ...(parsed.country || extra.country ? { country: parsed.country || extra.country } : {}),
      ...(parsed.ovpnConfig || extra.ovpnConfig ? { ovpnConfig: parsed.ovpnConfig || extra.ovpnConfig } : {}),
      ...(parsed.pattng || extra.pattng ? { pattng: parsed.pattng || extra.pattng } : {}),
      createdAt: Date.now(),
    };
    this.state.nodes.push(node);
    return node;
  }

  addNodes(parsedNodes, extra = {}) {
    return parsedNodes.map((p) => this.addNode(p, extra));
  }

  findNode(id) {
    const target = String(id == null ? '' : id);
    if (!target) return null;
    return this.state.nodes.find((n) => n && String(n.id) === target) || null;
  }

  removeNode(id) {
    const target = String(id == null ? '' : id);
    if (!target) return false;
    const idx = this.state.nodes.findIndex((n) => n && String(n.id) === target);
    if (idx < 0) return false;
    const realId = this.state.nodes[idx].id;
    this.state.nodes.splice(idx, 1);
    delete this.state.results[realId];
    delete this.state.results[target];
    if (String(this.state.selected) === String(realId) || String(this.state.selected) === target) this.state.selected = 'auto';
    return true;
  }

  removeNodes(ids) {
    const set = new Set(Array.from(ids || []).map((x) => String(x)));
    const before = this.state.nodes.length;
    this.state.nodes = this.state.nodes.filter((n) => n && !set.has(String(n.id)));
    for (const id of set) {
      delete this.state.results[id];
      if (this.state.hourlyPerf) delete this.state.hourlyPerf[id];
    }
    if (set.has(String(this.state.selected))) this.state.selected = 'auto';
    return before - this.state.nodes.length;
  }

  removeNodesByFilter({ scope = '', subscriptionId = '', tag = '' } = {}) {
    const nodes = this.state.nodes || [];
    const results = this.state.results || {};
    const toRemove = new Set();
    if (scope === 'all') {
      for (const n of nodes) toRemove.add(n.id);
    } else if (scope === 'subscription' && subscriptionId) {
      for (const n of nodes) {
        if (n.subscriptionId === subscriptionId) toRemove.add(n.id);
      }
    } else if (scope === 'tag' && tag) {
      const tLow = String(tag).toLowerCase();
      for (const n of nodes) {
        if (Array.isArray(n.tags) && n.tags.some((t) => String(t).toLowerCase() === tLow)) toRemove.add(n.id);
      }
    } else if (scope === 'dead') {
      for (const n of nodes) {
        if (n.pinned) continue;
        const r = results[n.id];
        if (!r) continue;
        const failedTcp = r.tcp === null && r.tcpAt != null;
        const failedReal = r.ok === false && r.checkedAt != null;
        if (failedTcp || failedReal) toRemove.add(n.id);
      }
    } else if (scope === 'duplicates') {
      const seen = new Set();
      for (const n of nodes) {
        const k = n.key || nodeKey(n);
        if (seen.has(k)) {
          if (!n.pinned) toRemove.add(n.id);
        } else {
          seen.add(k);
        }
      }
    }
    if (!toRemove.size) return 0;
    return this.removeNodes(toRemove);
  }

  getResult(nodeId) {
    if (!this.state.results[nodeId]) this.state.results[nodeId] = defaultResult();
    const r = this.state.results[nodeId];
    if (!Array.isArray(r.history)) r.history = [];
    return r;
  }

  addHistorySample(nodeId, sample) {
    const r = this.getResult(nodeId);
    const now = Date.now();
    r.history.push({ t: now, ...sample });
    if (r.history.length > PERF_HISTORY_LIMIT) r.history = r.history.slice(-PERF_HISTORY_LIMIT);
    recordHourlyPerf(this.state, nodeId, sample, now);
  }

  addEvent(type, message, extra = {}) {
    const safeExtra = redactSecrets(extra && typeof extra === 'object' ? extra : {});
    const event = {
      id: randomId(10),
      t: Date.now(),
      type,
      message: redactSecrets(String(message || '')),
      ok: safeExtra.ok !== false,
      ...safeExtra,
    };
    delete event.id2;
    this.state.timeline.push(event);
    if (this.state.timeline.length > TIMELINE_LIMIT) this.state.timeline = this.state.timeline.slice(-TIMELINE_LIMIT);
    return event;
  }

  ensureDefaults() {
    const fresh = defaultState();
    if (!capabilities().systemProxy && this.state.settings.mode === 'system') {
      // A state copied from another machine (or a Linux box without gsettings)
      // must not silently pretend the system proxy is active.
      this.state.settings.mode = fresh.settings.mode;
    }
  }
}

module.exports = { Store, defaultState, defaultResult, DEFAULT_TEST_URL, deepMerge, randomId, TIMELINE_LIMIT };
