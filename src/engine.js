'use strict';

const fs = require('fs');
const path = require('path');
const net = require('net');
const http = require('http');
const crypto = require('crypto');
const { EventEmitter } = require('events');
const { spawn, execFile } = require('child_process');
const { buildConfig, cleanPort, filterValidSingBoxNodes, findLocalRuleSet } = require('./config');
const { buildXrayConfig } = require('./xray-config');
const { buildMihomoConfig } = require('./mihomo-config');
const { ensureDir, xrayBinaryPath, mihomoBinaryPath, hysteriaBinaryPath, gostBinaryPath } = require('./paths');
const { buildHysteriaConfigYaml, buildGostConfigJson } = require('./v22-suite');
const { capabilities } = require('./platform');
const { ProcessLookup } = require('./process-lookup');
const { enableSystemProxy, disableSystemProxy } = require('./system-proxy');
const { buildWarpOutbound, buildWarpInWarpOutbounds } = require('./warp');
const { enableOsKillSwitch, disableOsKillSwitch, recoverOsKillSwitch } = require('./killswitch');
const { sendSpaKnock } = require('./circumvention-extra');
const { redactSecrets } = require('./security/secret-vault');
const { detectBinaryVersion } = require('./intelligence/core-compatibility');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

function checkPortFree(port, host) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.unref();
    srv.once('error', () => resolve(false));
    srv.listen(port, host, () => srv.close(() => resolve(true)));
  });
}

function baseName(p) {
  return String(p || '').split(/[\\/]/).filter(Boolean).pop() || '';
}

function iso(ms) {
  return new Date(ms).toISOString();
}

function parseDest(value) {
  const s = String(value || '').trim();
  let m = s.match(/^\[([^\]]+)\]:(\d+)$/);
  if (m) return { host: m[1], port: Number(m[2]) || 0 };
  m = s.match(/^(.+):(\d+)$/);
  if (m) return { host: m[1], port: Number(m[2]) || 0 };
  return { host: s, port: 0 };
}

function connKeyOf(ip, port) {
  return `${ip || ''}:${Number(port) || 0}`;
}

/**
 * A previous Sayeban run that was killed (crash, Task Manager, power loss) can leave its sing-box
 * process alive and still holding the TUN adapter. Opening the adapter again is then very slow
 * ("open interface take too much time to finish!") or fails. We remember the child's PID and
 * kill it if it is still a sing-box process.
 */
function isEnginePid(pid) {
  return new Promise((resolve) => {
    const done = (out) => resolve(/sing-box|xray|mihomo|hysteria|gost/i.test(String(out || '')));
    if (process.platform === 'win32') {
      execFile('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], { windowsHide: true }, (err, out) => done(err ? '' : out));
    } else {
      execFile('ps', ['-p', String(pid), '-o', 'comm='], (err, out) => done(err ? '' : out));
    }
  });
}

async function killStaleEngine(pidFile) {
  let pid = 0;
  try { pid = Number(fs.readFileSync(pidFile, 'utf8').trim()); } catch { return false; }
  try { fs.unlinkSync(pidFile); } catch {}
  if (!Number.isInteger(pid) || pid <= 0 || pid === process.pid) return false;
  if (!(await isEnginePid(pid))) return false;
  await new Promise((resolve) => {
    if (process.platform === 'win32') {
      execFile('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true }, () => resolve());
    } else {
      try { process.kill(pid, 'SIGKILL'); } catch {}
      resolve();
    }
  });
  await new Promise((r) => setTimeout(r, 1200)); // let the OS release the adapter
  return true;
}

class EngineManager extends EventEmitter {
  constructor(opts) {
    super();
    this.dataDir = opts.dataDir;
    this.resourcesDir = opts.resourcesDir;
    this.binaryPath = opts.binaryPath;
    this.xrayBinaryPath = opts.xrayBinaryPath || xrayBinaryPath();
    this.mihomoBinaryPath = opts.mihomoBinaryPath || mihomoBinaryPath();
    this.hysteriaBinaryPath = opts.hysteriaBinaryPath || hysteriaBinaryPath();
    this.gostBinaryPath = opts.gostBinaryPath || gostBinaryPath();
    this.torManager = opts.torManager || null;
    this.sidecarManager = opts.sidecarManager || null;
    this.supervisor = opts.supervisor || null;
    this._supervisedId = null;
    this.runtimeDir = ensureDir(path.join(this.dataDir, 'runtime'));
    this.backupFile = path.join(this.runtimeDir, 'system-proxy-backup.json');
    this.historyLimit = 1500;

    this.status = 'stopped';
    this.readinessStage = 'stopped';
    this.coreType = 'sing-box';
    this.restarting = false;
    this._restartPromise = null;
    this.error = null;
    this.warning = null;
    this.mode = null;
    this.child = null;
    this.pid = null;
    this.apiPort = null;
    this.mixedPort = null;
    this.socksPort = null;
    this.secret = null;
    this.startedAt = null;
    this.selectedTag = 'auto';
    this.autoNow = null;
    this.autoNowName = null;
    this.testUrl = 'https://cp.cloudflare.com/generate_204';

    this.active = new Map();
    this.history = [];
    this.totals = { download: 0, upload: 0 };
    this.speed = { down: 0, up: 0 };
    this.lastTrafficSample = null;
    this.delays = {};
    this.nodeNames = new Map();
    this.nodeOrder = [];
    this.engineLogs = [];
    this.blockTracks = new Map();
    this.logTracks = new Map();
    this.keyToLogTrack = new Map();
    this.clashToTrackKey = new Map();
    this.clashHistoryById = new Map();
    this.recentClosedByKey = new Map();
    this.snapshotClashIds = new Set();
    this.connEmitTimer = null;
    this.connEmitPending = false;
    this.auth = null;
    this.mixedHost = '127.0.0.1';

    this.ws = null;
    this.wsRetryTimer = null;
    this.safetyTimer = null;
    this.tick = 0;
    this.stopping = false;
    this.exitInfo = null;
    this.processLookup = new ProcessLookup();
    this.circuitBreakers = new Map();
    this.circuitBreakerThreshold = 3;
    this.circuitBreakerEnabled = true;
  }

  stalledConnectionsCount() {
    const now = Date.now();
    let count = 0;
    for (const item of this.active.values()) {
      if (!item || item.blocked) continue;
      if (item.route && item.route.kind !== 'proxy') continue;
      if ((now - (item.startMs || now)) > 8000 && (item.download || 0) === 0 && (item.upload || 0) > 0) {
        count += 1;
      }
    }
    return count;
  }

  circuitStatus() {
    const now = Date.now();
    const out = {};
    for (const [nodeId, rec] of this.circuitBreakers.entries()) {
      const open = Boolean(rec.openUntil && rec.openUntil > now);
      if (!open && now - (rec.lastFailAt || 0) > 120000) continue;
      out[nodeId] = {
        failures: rec.failures || 0,
        open,
        openUntil: rec.openUntil || 0,
        reason: rec.reason || '',
      };
    }
    return out;
  }

  recordNodeFailure(nodeId, reason = 'Handshake failure') {
    if (!nodeId || !this.circuitBreakerEnabled) return null;
    const now = Date.now();
    const prev = this.circuitBreakers.get(nodeId) || { failures: 0, lastFailAt: 0, openUntil: 0, reason: '' };
    const withinWindow = now - (prev.lastFailAt || 0) <= 35000;
    const failures = withinWindow ? prev.failures + 1 : 1;
    const openUntil = failures >= (this.circuitBreakerThreshold || 3) ? now + 60000 : prev.openUntil;
    const next = { failures, lastFailAt: now, openUntil, reason: String(reason || '').slice(0, 140) };
    this.circuitBreakers.set(nodeId, next);
    if (openUntil > now && (!prev.openUntil || prev.openUntil <= now)) {
      this.emit('circuit-open', { nodeId, ...next });
      this.emit('state');
    }
    return next;
  }

  recordNodeSuccess(nodeId) {
    if (!nodeId) return;
    if (this.circuitBreakers.has(nodeId)) {
      this.circuitBreakers.delete(nodeId);
      this.emit('state');
    }
  }

  resetCircuitBreaker(nodeId = null) {
    if (nodeId) this.circuitBreakers.delete(nodeId);
    else this.circuitBreakers.clear();
    this.emit('state');
  }

  isCircuitOpen(nodeId) {
    const rec = this.circuitBreakers.get(nodeId);
    if (!rec || !rec.openUntil) return false;
    if (rec.openUntil <= Date.now()) {
      this.circuitBreakers.delete(nodeId);
      return false;
    }
    return true;
  }

  _activeBinaryPathFor(coreType) {
    return coreType === 'xray'
      ? this.xrayBinaryPath
      : coreType === 'mihomo'
        ? this.mihomoBinaryPath
        : coreType === 'hysteria'
          ? this.hysteriaBinaryPath
          : coreType === 'gost'
            ? this.gostBinaryPath
            : this.binaryPath;
  }

  _coreDisplayLabel(coreType) {
    const names = {
      'sing-box': 'sing-box',
      xray: 'Xray-core',
      mihomo: 'Mihomo (Clash Meta)',
      hysteria: 'Hysteria2 Core',
      gost: 'GoST v3',
    };
    const base = names[coreType] || coreType;
    const det = detectBinaryVersion(coreType, this._activeBinaryPathFor(coreType));
    return det && det.version ? `${base} ${det.version}` : base;
  }

  statusInfo() {
    return {
      status: this.status,
      readinessStage: this.readinessStage,
      coreType: this.coreType,
      restarting: this.restarting,
      error: this.error,
      warning: this.warning,
      mode: this.mode,
      startedAt: this.startedAt,
      mixedPort: this.mixedPort,
      socksPort: this.socksPort,
      activeCount: this.active.size,
      stalledCount: this.stalledConnectionsCount(),
      circuitBreakers: this.circuitStatus(),
      totals: { ...this.totals },
      speed: { ...this.speed },
      delays: { ...this.delays },
      selectedTag: this.selectedTag,
      autoNow: this.autoNow,
      autoNowName: this.autoNowName,
      historyCount: this.history.length,
      engineVersion: this._coreDisplayLabel(this.coreType),
      xrayBinaryExists: fs.existsSync(this.xrayBinaryPath),
      mihomoBinaryExists: fs.existsSync(this.mihomoBinaryPath),
      hysteriaBinaryExists: fs.existsSync(this.hysteriaBinaryPath),
      gostBinaryExists: fs.existsSync(this.gostBinaryPath),
      singboxBinaryExists: fs.existsSync(this.binaryPath),
    };
  }

  activeList() {
    return Array.from(this.active.values());
  }

  async recoverFromCrash() {
    let any = false;
    try {
      const restored = await disableSystemProxy(process.platform, this.backupFile, { force: false });
      if (restored && restored.ok) any = true;
    } catch {}
    try {
      const ks = await recoverOsKillSwitch(this.runtimeDir);
      if (ks) any = true;
    } catch {}
    return any;
  }

  _friendlyError(raw) {
    const text = `${raw || ''}\n${this.engineLogs.slice(-25).join('\n')}`;
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const relevant = lines.filter((l) => /FATAL|ERROR|permission|denied|not permitted|address already in use|panic/i.test(l));
    const last = (relevant.length ? relevant[relevant.length - 1] : lines[lines.length - 1] || 'خطای ناشناخته').replace(/^.*?(FATAL|ERROR)\[\d+\]\s*/i, '');
    if (/operation not permitted|permission denied|access is denied|requires administrator|not permitted|must be run as/i.test(text)) {
      if (this.mode === 'tun') {
        return `برای فعال‌سازی تونل کامل (TUN)، برنامه را با دسترسی مدیر اجرا کنید (روی ویندوز: Run as administrator). جزئیات: ${last.slice(0, 220)}`;
      }
      return `دسترسی کافی برای تغییر تنظیمات شبکه وجود ندارد. برنامه را با دسترسی مدیر اجرا کنید. جزئیات: ${last.slice(0, 220)}`;
    }
    if (this.mode === 'tun' && (/موتور در زمان مقرر آماده نشد/.test(text) || (relevant.length === 0 && /take too much time/i.test(text)))) {
      return 'ساخت کارت شبکه TUN بیش از حد طول کشید. راه‌حل‌ها: ۱) برنامه را با Run as administrator اجرا کنید؛ ۲) VPN/TUN دیگر (v2rayN، Clash، WARP رسمی و ...) را کامل ببندید؛ ۳) آنتی‌ویروس/فایروال را برای پوشه برنامه مجاز کنید؛ ۴) در Device Manager > Network adapters کارت‌های قدیمی Sayeban/Wintun را حذف کنید؛ ۵) تا رفع مشکل از حالت «پروکسی سیستم» استفاده کنید.';
    }
    if (/address already in use/i.test(text)) {
      return 'پورت انتخاب‌شده در حال استفاده است. پورت پروکسی محلی را در تنظیمات عوض کنید.';
    }
    return last.slice(0, 500) || String(raw || 'موتور نتوانست اجرا شود');
  }

  _setStatus(status, error = null) {
    this.status = status;
    this.error = error;
    this.emit('state');
  }

  _stopTimers() {
    if (this.safetyTimer) {
      clearInterval(this.safetyTimer);
      this.safetyTimer = null;
    }
    if (this.wsRetryTimer) {
      clearTimeout(this.wsRetryTimer);
      this.wsRetryTimer = null;
    }
    if (this.connEmitTimer) {
      clearTimeout(this.connEmitTimer);
      this.connEmitTimer = null;
    }
  }

  _scheduleConnectionsEmit() {
    this.connEmitPending = true;
    if (this.connEmitTimer) return;
    this.connEmitTimer = setTimeout(() => {
      this.connEmitTimer = null;
      if (!this.connEmitPending) return;
      this.connEmitPending = false;
      this.emit('connections');
    }, 55);
  }

  async start(state, runOpts = {}) {
    if (this.status === 'starting' || this.status === 'running') return this.statusInfo();
    this._setStatus('starting');
    this.stopping = false;
    this.exitInfo = null;
    this.warning = null;
    this.error = null;

    try {
      const settings = state.settings || {};
      const validCores = ['sing-box', 'xray', 'mihomo', 'hysteria', 'gost'];
      const coreType = validCores.includes(settings.coreType) ? settings.coreType : 'sing-box';
      this.coreType = coreType;
      const activeBinaryPath = coreType === 'xray'
        ? this.xrayBinaryPath
        : coreType === 'mihomo'
          ? this.mihomoBinaryPath
          : coreType === 'hysteria'
            ? this.hysteriaBinaryPath
            : coreType === 'gost'
              ? this.gostBinaryPath
              : this.binaryPath;

      if (!fs.existsSync(activeBinaryPath)) {
        if (coreType === 'xray') {
          throw new Error('هسته Xray-core نصب نیست. از بخش داشبورد یا تنظیمات دکمه «نصب Xray-core» را بزنید یا هسته را روی sing-box بگذارید.');
        }
        if (coreType === 'mihomo') {
          throw new Error('هسته Mihomo (Clash Meta) نصب نیست. از بخش داشبورد یا تنظیمات دکمه «نصب Mihomo» را بزنید یا هسته دیگری انتخاب کنید.');
        }
        if (coreType === 'hysteria') {
          throw new Error('هسته Hysteria2 نصب نیست. از بخش تنظیمات دکمه «نصب Hysteria2» را بزنید یا هسته دیگری انتخاب کنید.');
        }
        if (coreType === 'gost') {
          throw new Error('هسته GoST v3 نصب نیست. از بخش تنظیمات دکمه «نصب GoST» را بزنید یا هسته دیگری انتخاب کنید.');
        }
        throw new Error(`موتور داخلی پیدا نشد: ${activeBinaryPath}. دستور «npm run engine:fetch» را اجرا کنید.`);
      }

      this.circuitBreakerEnabled = settings.circuitBreakerEnabled !== false;
      this.circuitBreakerThreshold = Math.max(2, Math.min(10, Number(settings.circuitBreakerThreshold) || 3));
      let mode = settings.mode || 'system';
      let xrayTunFallbackWarning = null;
      if (['xray', 'hysteria', 'gost'].includes(coreType) && mode === 'tun') {
        mode = capabilities().systemProxy ? 'system' : 'local';
        xrayTunFallbackWarning = `هسته ${coreType} از حالت TUN پشتیبانی مستقیم نمی‌کند و روی پروکسی سیستم/محلی اجرا شد؛ برای TUN کامل هسته sing-box را انتخاب کنید.`;
      }
      this.mode = mode;
      this.testUrl = settings.testUrl || 'https://cp.cloudflare.com/generate_204';
      this.auth = settings.authEnabled && settings.authUser && settings.authPass
        ? { enabled: true, user: String(settings.authUser), pass: String(settings.authPass) }
        : null;

      this.trafficMonitorEnabled = Boolean(settings.trafficMonitorEnabled);
      this.historyLimit = this.trafficMonitorEnabled ? 1500 : 120;
      const allRawNodes = (state.nodes || []).filter((n) => n && n.outbound && n.outbound.server && n.outbound.server_port);
      const nodes = runOpts.singleNodeOnlyId
        ? allRawNodes.filter((n) => n.id === runOpts.singleNodeOnlyId)
        : allRawNodes;
      const wiCfg = settings.warpInWarp && settings.warpInWarp.enabled && settings.warpInWarp.innerPrivateKey
        ? settings.warpInWarp
        : null;
      let warpOutbound = null;
      let warp2Outbound = null;
      if (settings.warp && settings.warp.privateKey && (settings.warp.enabled || wiCfg)) {
        if (wiCfg) {
          const pair = buildWarpInWarpOutbounds(settings.warp, wiCfg);
          warpOutbound = pair.outer;
          warp2Outbound = pair.inner;
        } else {
          warpOutbound = buildWarpOutbound(settings.warp, 'warp');
        }
      }
      const torPort = this.torManager && this.torManager.status === 'running' ? this.torManager.socksPort : null;
      const psiphonPort = this.sidecarManager && this.sidecarManager.psiphon && this.sidecarManager.psiphon.status === 'running'
        ? this.sidecarManager.psiphon.socksPort
        : null;
      const dnsttPort = this.sidecarManager && this.sidecarManager.dnstt && this.sidecarManager.dnstt.status === 'running'
        ? this.sidecarManager.dnstt.socksPort
        : null;
      const i2pPort = this.sidecarManager && this.sidecarManager.i2p && this.sidecarManager.i2p.status === 'running'
        ? this.sidecarManager.i2p.socksPort
        : null;
      const icmpPort = this.sidecarManager && this.sidecarManager.icmp && this.sidecarManager.icmp.status === 'running'
        ? this.sidecarManager.icmp.socksPort
        : null;

      if (nodes.length === 0 && !warpOutbound && !warp2Outbound && !torPort && !psiphonPort && !dnsttPort && !i2pPort && !icmpPort) {
        throw new Error('هیچ کانفیگ معتبری وجود ندارد. ابتدا یک لینک کانفیگ، اشتراک، WARP، Tor یا مسیر رایگان اضافه کنید.');
      }

      this.mixedHost = settings.allowLan ? '0.0.0.0' : '127.0.0.1';
      const preferredPort = cleanPort(settings.localPort, 2080, 1024, 65535);
      let activePort = preferredPort;
      let free = await checkPortFree(activePort, this.mixedHost);
      let portWarning = null;
      if (!free && settings.autoPortFallback !== false) {
        for (let offset = 1; offset <= 20; offset++) {
          const candidate = preferredPort + offset;
          if (candidate > 65535) break;
          if (await checkPortFree(candidate, this.mixedHost)) {
            activePort = candidate;
            free = true;
            portWarning = `پورت ${preferredPort} در حال استفاده بود؛ پروکسی به‌طور خودکار روی پورت ${activePort} راه‌اندازی شد.`;
            break;
          }
        }
      }
      if (!free) throw new Error(`پورت ${preferredPort} در حال استفاده است. پورت دیگری در تنظیمات انتخاب کنید.`);
      this.mixedPort = activePort;
      this.socksPort = coreType === 'xray' ? await findFreePort() : null;
      if (portWarning || xrayTunFallbackWarning) {
        this.warning = [xrayTunFallbackWarning, portWarning].filter(Boolean).join(' ');
      }

      this.apiPort = (coreType === 'sing-box' || coreType === 'mihomo') ? await findFreePort() : null;
      this.secret = crypto.randomBytes(16).toString('hex');
      this.nodeNames = new Map(nodes.map((n) => [`node-${n.id}`, n.name]));
      if (warpOutbound) this.nodeNames.set('warp', 'Cloudflare WARP');
      if (warp2Outbound) this.nodeNames.set('warp2', 'Cloudflare Warp-in-Warp (2x)');
      if (torPort) this.nodeNames.set('tor', 'Tor Network');
      if (psiphonPort) this.nodeNames.set('psiphon', 'Psiphon Network');
      if (dnsttPort) this.nodeNames.set('dnstt', 'DNSTT Tunnel');
      if (i2pPort) this.nodeNames.set('i2p', 'I2P Network');
      if (icmpPort) this.nodeNames.set('icmp', 'ICMP Ping Tunnel');
      this.nodeOrder = nodes.map((n) => n.id);
      if (state.selected === 'warp2' && warp2Outbound) {
        this.selectedTag = 'warp2';
      } else if (state.selected === 'warp' && warpOutbound) {
        this.selectedTag = 'warp';
      } else if (state.selected === 'tor' && torPort) {
        this.selectedTag = 'tor';
      } else if (state.selected === 'psiphon' && psiphonPort) {
        this.selectedTag = 'psiphon';
      } else if (state.selected === 'dnstt' && dnsttPort) {
        this.selectedTag = 'dnstt';
      } else if (state.selected === 'i2p' && i2pPort) {
        this.selectedTag = 'i2p';
      } else if (state.selected === 'icmp' && icmpPort) {
        this.selectedTag = 'icmp';
      } else if (state.selected && state.selected !== 'auto' && nodes.some((n) => n.id === state.selected)) {
        this.selectedTag = `node-${state.selected}`;
      } else {
        this.selectedTag = nodes.length ? 'auto' : (warp2Outbound ? 'warp2' : (warpOutbound ? 'warp' : (torPort ? 'tor' : (psiphonPort ? 'psiphon' : (dnsttPort ? 'dnstt' : (i2pPort ? 'i2p' : 'icmp'))))));
      }
      this.autoNow = null;
      this.autoNowName = null;

      if (this.selectedTag.startsWith('node-')) {
        const selId = this.selectedTag.slice(5);
        const selNode = nodes.find((n) => n.id === selId);
        if (selNode && selNode.spa && selNode.spa.enabled) {
          await sendSpaKnock(selNode.spa, selNode.host).catch(() => {});
        }
      }

      let configPath;
      if (coreType === 'xray') {
        const { config, proxyTargetTag, unsupportedProtocols } = buildXrayConfig(state, {
          resourcesDir: this.resourcesDir,
          assetDirs: [path.dirname(activeBinaryPath)],
          mixedPort: this.mixedPort,
          socksPort: this.socksPort,
          selectedTag: this.selectedTag,
          warpOutbound,
          warp2Outbound,
          torPort,
          psiphonPort,
          dnsttPort,
          i2pPort,
          icmpPort,
        });
        if (this.selectedTag === 'auto' && proxyTargetTag && proxyTargetTag !== 'direct') {
          this.autoNow = proxyTargetTag;
          this.autoNowName = this.nodeNames.get(proxyTargetTag) || proxyTargetTag;
        }
        if (unsupportedProtocols.length) {
          const names = unsupportedProtocols.slice(0, 2).map((u) => u.name || u.protocol).join('، ');
          const extra = `پروتکل‌های Hysteria2/TUIC در هسته Xray پشتیبانی نمی‌شوند (${names})؛ برای این موارد از sing-box استفاده کنید.`;
          this.warning = this.warning ? `${this.warning} ${extra}` : extra;
        }
        configPath = path.join(this.runtimeDir, 'xray-config.json');
        fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8');
      } else if (coreType === 'mihomo') {
        const { yaml, unsupportedProtocols } = buildMihomoConfig(state, {
          resourcesDir: this.resourcesDir,
          mixedPort: this.mixedPort,
          apiPort: this.apiPort,
          apiSecret: this.secret,
          selectedTag: this.selectedTag,
          warpOutbound,
          warp2Outbound,
          torPort,
          psiphonPort,
          dnsttPort,
          i2pPort,
          icmpPort,
        });
        if (unsupportedProtocols.length) {
          const names = unsupportedProtocols.slice(0, 2).map((u) => u.name || u.protocol).join('، ');
          const extra = `برخی پروتکل‌ها در هسته Mihomo پشتیبانی نمی‌شوند (${names}).`;
          this.warning = this.warning ? `${this.warning} ${extra}` : extra;
        }
        configPath = path.join(this.runtimeDir, 'mihomo-config.yaml');
        fs.writeFileSync(configPath, yaml, 'utf8');
      } else if (coreType === 'hysteria') {
        const pickedNode = (state.nodes || []).find((n) => n.id === state.selected)
          || (state.nodes || []).find((n) => String(n.protocol || '').startsWith('hysteria'))
          || nodes[0];
        if (!pickedNode) throw new Error('برای هسته Hysteria2 حداقل یک سرور Hysteria2 اضافه یا انتخاب کنید.');
        const hyYaml = buildHysteriaConfigYaml(pickedNode, { ...settings, localPort: this.mixedPort });
        configPath = path.join(this.runtimeDir, 'hysteria-config.yaml');
        fs.writeFileSync(configPath, hyYaml, 'utf8');
      } else if (coreType === 'gost') {
        const pickedNode = (state.nodes || []).find((n) => n.id === state.selected) || nodes[0] || null;
        const gostCfg = buildGostConfigJson(pickedNode, { ...settings, localPort: this.mixedPort });
        configPath = path.join(this.runtimeDir, 'gost-config.json');
        fs.writeFileSync(configPath, JSON.stringify(gostCfg, null, 2), 'utf8');
      } else {
        const { valid: sbValid, skipped: sbSkipped } = filterValidSingBoxNodes(nodes);
        if (sbSkipped.length) {
          const skipMsg = `${sbSkipped.length} کانفیگ ناسازگار/ناقص برای جلوگیری از خطا موقتاً نادیده گرفته شد (${sbSkipped.slice(0, 2).map((x) => x.name).join('، ')}).`;
          this.warning = this.warning ? `${this.warning} ${skipMsg}` : skipMsg;
        }
        const allLocalCached = ['geosite-ir', 'geoip-ir', 'geosite-category-ads-all']
          .every((tag) => Boolean(findLocalRuleSet(tag, this.runtimeDir, this.resourcesDir)));
        const skipRemote = runOpts.skipRemoteRules !== undefined
          ? Boolean(runOpts.skipRemoteRules)
          : !allLocalCached;
        const effectiveState = runOpts.singleNodeOnlyId ? { ...state, nodes: sbValid } : state;
        const config = buildConfig(effectiveState, {
          runtimeDir: this.runtimeDir,
          resourcesDir: this.resourcesDir,
          mixedPort: this.mixedPort,
          apiPort: this.apiPort,
          apiSecret: this.secret,
          nodeTags: sbValid.map((n) => `node-${n.id}`),
          selectedTag: this.selectedTag,
          warpOutbound,
          warp2Outbound,
          torPort,
          psiphonPort,
          dnsttPort,
          i2pPort,
          icmpPort,
          skipRemoteRuleSets: skipRemote,
        });
        configPath = path.join(this.runtimeDir, 'config.json');
        fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8');
      }

      // reset per-run counters and logs
      this.active.clear();
      this.blockTracks.clear();
      this.logTracks.clear();
      this.keyToLogTrack.clear();
      this.clashToTrackKey.clear();
      this.clashHistoryById.clear();
      this.recentClosedByKey.clear();
      this.snapshotClashIds.clear();
      if (this.connEmitTimer) { clearTimeout(this.connEmitTimer); this.connEmitTimer = null; }
      this.connEmitPending = false;
      this.totals = { download: 0, upload: 0 };
      this.speed = { down: 0, up: 0 };
      this.lastTrafficSample = null;
      this.delays = {};
      this.engineLogs = [];
      this.tick = 0;

      const pidFile = path.join(this.runtimeDir, 'engine.pid');
      await killStaleEngine(pidFile);
      const spawnEnv = coreType === 'xray'
        ? { ...process.env, XRAY_LOCATION_ASSET: path.dirname(activeBinaryPath) }
        : { ...process.env };
      const spawnArgs = coreType === 'mihomo'
        ? ['-d', this.runtimeDir, '-f', configPath]
        : coreType === 'hysteria'
          ? ['client', '-c', configPath]
          : coreType === 'gost'
            ? ['-C', configPath]
            : ['run', '-c', configPath];
      const attachChild = (child) => {
        this.child = child;
        this.pid = child.pid || null;
        try { if (child.pid) fs.writeFileSync(pidFile, String(child.pid)); } catch {}
        this._wireOutput(child);
        child.once('error', (err) => {
          this.exitInfo = { code: -1, signal: null, error: err.message };
          if (this.status === 'starting' || this.status === 'running') {
            this._handleUnexpectedExit();
          }
        });
        child.once('exit', (code, signal) => {
          try { fs.unlinkSync(pidFile); } catch {}
          this.exitInfo = { code, signal };
          if (this.stopping) return;
          if (this.status === 'starting' || this.status === 'running') {
            this._handleUnexpectedExit();
          }
        });
      };

      if (this.supervisor) {
        this._supervisedId = `engine:${coreType}`;
        await this.supervisor.start(this._supervisedId, activeBinaryPath, spawnArgs, {
          group: 'core-engine',
          engineId: coreType,
          cwd: this.runtimeDir,
          env: spawnEnv,
          autoRestart: false,
          stopTimeoutMs: 2200,
          onSpawn: attachChild,
        });
      } else {
        this._supervisedId = null;
        const child = spawn(activeBinaryPath, spawnArgs, {
          cwd: this.runtimeDir,
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'pipe'],
          env: spawnEnv,
        });
        attachChild(child);
      }

      this.readinessStage = 'process_started';

      if (coreType === 'xray' || coreType === 'hysteria' || coreType === 'gost') {
        await this._waitForTcpPort(this.mixedPort, '127.0.0.1', 12000);
        if (!this.child || this.exitInfo) {
          this.readinessStage = 'failed';
          throw new Error(`موتور ${coreType} پیش از آماده شدن متوقف شد.`);
        }
        this.readinessStage = 'port_available';
      } else {
        // Creating the TUN adapter on Windows can take 10-30s (wintun / firewall rules / antivirus).
        await this._waitForApi(mode === 'tun' ? 60000 : 12000);
        if (!this.child || this.exitInfo) {
          this.readinessStage = 'failed';
          throw new Error('موتور پیش از آماده شدن متوقف شد.');
        }
        this.readinessStage = 'api_available';
        try {
          await this._api('PUT', '/proxies/proxy', { name: this.selectedTag }, 1800);
        } catch {
          // selector default already matches; not fatal
        }
        // Attach events and proxy refresh without blocking connect completion
        void this._connectEvents().catch(() => {});
        void this._refreshProxies().catch(() => {});
      }

      if (mode === 'system') {
        const needsRebind = !runOpts.keepExistingSystemProxy || !fs.existsSync(this.backupFile);
        if (needsRebind) {
          const res = await enableSystemProxy(process.platform, this.mixedPort, this.backupFile);
          if (!res.ok) throw new Error(res.message);
        }
      }

      if (coreType === 'sing-box' && settings.killSwitch && mode === 'tun') {
        const ksRes = await enableOsKillSwitch(this.runtimeDir, nodes.map((n) => n.host), {
          binaryPath: activeBinaryPath,
          tunInterface: process.platform === 'darwin' ? 'utun233' : 'Sayeban',
        });
        if (!ksRes.ok && ksRes.message) {
          this.warning = `Kill Switch داخلی فعال شد (فایروال سیستم نیازمند دسترسی مدیر است: ${ksRes.message})`;
        }
      }

      this.startedAt = Date.now();
      this._setStatus('running');
      if (coreType === 'sing-box' || coreType === 'mihomo') this._startSafetyLoop();
      this.emit('connections');
      return this.statusInfo();
    } catch (err) {
      const rawMsg = `${err && err.message ? err.message : ''}\n${this.engineLogs.slice(-25).join('\n')}`;
      const ruleSetFailed = this.coreType === 'sing-box' && /initial rule-set|rule-set\[\d+\]/i.test(rawMsg);
      const configDecodeFailed = this.coreType === 'sing-box' && /decode config|unknown field|invalid outbound|outbound\[|endpoint\[|missing .*key/i.test(rawMsg);
      const hadActiveTun = this.mode === 'tun';
      const transientTunError = this._isTransientTunError(rawMsg, hadActiveTun);
      await this._cleanupFailedStart({ keepSystemProxy: Boolean(runOpts.keepExistingSystemProxy) });
      if (ruleSetFailed && !runOpts.skipRemoteRules) {
        // Geo rule-sets could not be downloaded (blocked GitHub / proxy not ready yet): start without them.
        this._setStatus('stopped');
        const info = await this.start(state, { ...runOpts, skipRemoteRules: true });
        this.warning = 'لیست‌های جغرافیایی (geosite/geoip ایران و تبلیغات) دانلود نشدند؛ برنامه با لیست داخلی اجرا شد. بعد از اتصال، از بخش «قوانین» گزینه به‌روزرسانی لیست‌ها را بزنید.';
        this.emit('state');
        return info;
      }
      if (configDecodeFailed && !runOpts.singleNodeOnlyId && this.selectedTag && this.selectedTag.startsWith('node-')) {
        const onlyId = this.selectedTag.slice(5);
        this._setStatus('stopped');
        const info = await this.start(state, { ...runOpts, skipRemoteRules: true, singleNodeOnlyId: onlyId });
        this.warning = 'یک یا چند کانفیگ ناسازگار دیگر در لیست مانع شروع هسته بود؛ اتصال به‌صورت ایمن فقط با سرور انتخاب‌شده برقرار شد.';
        this.emit('state');
        return info;
      }
      if (transientTunError && !runOpts.tunRetryAttempted) {
        // First TUN cold-start often races with Wintun/utun interface teardown or OS route flush.
        // Settle briefly after cleanup and perform one clean automatic retry.
        this._setStatus('stopped');
        await sleep(850);
        const info = await this.start(state, { ...runOpts, tunRetryAttempted: true });
        this.warning = 'آداپتور تونل در تلاش اول در حال آماده‌سازی بود؛ اتصال به‌صورت خودکار در تلاش دوم برقرار شد.';
        this.emit('state');
        return info;
      }
      if (runOpts.keepExistingSystemProxy && fs.existsSync(this.backupFile)) {
        await disableSystemProxy(process.platform, this.backupFile, { force: true }).catch(() => {});
      }
      const message = this._friendlyError(err && err.message ? err.message : String(err));
      this._setStatus('stopped', message);
      const error = new Error(message);
      error.userMessage = message;
      throw error;
    }
  }

  _isTransientTunError(rawMsg = '', isTunMode = false) {
    if (!isTunMode) return false;
    const text = String(rawMsg || '');
    if (!text) return false;
    // Never retry explicit permission/privilege denials or missing binary errors.
    if (/access is denied|permission denied|requires elevation|not found|enoent|missing .*key|unknown field|invalid outbound/i.test(text)) {
      return false;
    }
    return /device or resource busy|resource busy|wintun|adapter|tun interface|utun|file exists|cannot create a file when that file already exists|route|address already in use|bind:|in use|timed out|timeout|موتور در زمان مقرر آماده نشد|موتور پیش از آماده شدن متوقف شد/i.test(text);
  }

  _wireOutput(child) {
    let outBuf = '';
    let errBuf = '';
    const consume = (chunk, isErr) => {
      let text = isErr ? errBuf + chunk : outBuf + chunk;
      let idx;
      while ((idx = text.indexOf('\n')) >= 0) {
        const line = text.slice(0, idx).replace(/\r$/, '');
        text = text.slice(idx + 1);
        if (line.trim()) this._onLogLine(line, isErr);
      }
      if (isErr) errBuf = text;
      else outBuf = text;
    };
    if (child.stdout) child.stdout.setEncoding('utf8');
    if (child.stderr) child.stderr.setEncoding('utf8');
    if (child.stdout) child.stdout.on('data', (chunk) => consume(chunk, false));
    if (child.stderr) child.stderr.on('data', (chunk) => consume(chunk, true));
  }

  _onLogLine(line, isErr) {
    // sing-box colorizes its console output when attached to a TTY-like pipe.
    line = String(line || '').replace(/\u001b\[[0-9;]*m/g, '');
    const safeLine = String(redactSecrets(line.slice(0, 1200)));
    this.engineLogs.push(safeLine);
    if (this.engineLogs.length > 600) this.engineLogs.splice(0, this.engineLogs.length - 600);

    if (this.coreType === 'xray') {
      this._onXrayLogLine(line);
      return;
    }

    const idMatch = line.match(/\[(\d+) \d+ms\]/);
    if (!idMatch) return;
    const numeric = idMatch[1];
    let tr = this.logTracks.get(numeric);

    if (!tr) {
      const fromMatch = line.match(/inbound (?:packet )?connection from (.+)$/);
      if (!fromMatch) return;
      const src = parseDest(fromMatch[1].trim());
      const item = this._newLogItem(numeric, src, /packet connection/.test(line), line);
      tr = { numeric, item, done: false, skip: false, sniffed: false, rejected: false, matched: '', outboundTag: '', hasOutbound: false };
      this.logTracks.set(numeric, tr);
      if (src.port) this.keyToLogTrack.set(connKeyOf(src.host, src.port), numeric);
      this.active.set(item.id, item);
      this._enrichProcess(item);
      this._scheduleConnectionsEmit();
      return;
    }

    if (/=> hijack-dns/.test(line)) {
      this._dropLogTrack(tr);
      return;
    }

    const toMatch = line.match(/inbound connection to (.+)$/);
    if (toMatch) {
      const rawDest = toMatch[1].trim();
      const dest = parseDest(rawDest);
      tr.item.destRaw = rawDest;
      if ((!tr.item.host || tr.item.host === 'نامشخص' || /^[0-9a-f.:]+$/i.test(tr.item.host)) && !tr.sniffed) {
        if (dest.host) tr.item.host = dest.host;
      }
      if (!tr.item.port) tr.item.port = dest.port;
      return;
    }

    const sniff = line.match(/router: sniffed protocol: ([^,]+), domain: (\S+)/);
    if (sniff) {
      tr.sniffed = true;
      tr.item.sniff = sniff[1].trim();
      const domain = sniff[2].trim();
      if (domain && domain !== '') tr.item.host = domain;
      if (/quic|dns|udp/i.test(tr.item.sniff)) tr.item.network = 'udp';
      return;
    }

    if (/=> hijack-dns/.test(line) || /router: match\[\d+\] .*=> hijack-dns/.test(line)) {
      this._dropLogTrack(tr);
      return;
    }

    const match = line.match(/router: match\[\d+\] (.*?) => ([a-z-]+)(?:\(([^)]*)\))?/);
    if (match) {
      const info = match[1].trim();
      const action = match[2];
      if (action === 'sniff' || action === 'resolve') return;
      if (action === 'reject' || action === 'block') {
        tr.rejected = true;
        tr.item.blocked = true;
        tr.item.rule = info || 'reject';
        const rs = info.match(/rule_set=([^\s]+)/);
        if (rs) tr.item.rulePayload = rs[1];
        const dm = info.match(/(?:^|\s)domain=([^\s]+)/);
        if (dm && (!tr.item.host || tr.item.host === 'نامشخص' || /^[0-9a-f.:]+$/i.test(tr.item.host))) tr.item.host = dm[1];
        tr.item.route = { label: 'مسدود شد', kind: 'block', tag: 'block' };
        this._scheduleConnectionsEmit();
        return;
      }
      if (action === 'route') {
        if (info) {
          tr.matched = info;
          if (!tr.item.rule) tr.item.rule = info;
          const rs = info.match(/rule_set=([^\s]+)/);
          if (rs && !tr.item.rulePayload) tr.item.rulePayload = rs[1];
        }
        const target = match[3] ? match[3].trim() : '';
        if (target) {
          tr.outboundTag = target;
          this._applyOutboundTag(tr);
          this._scheduleConnectionsEmit();
        }
      }
      return;
    }

    const out = line.match(/outbound\/[^\[]+\[([^\]]+)\]: outbound (?:packet )?connection/);
    if (out) {
      tr.hasOutbound = true;
      tr.outboundTag = out[1];
      this._applyOutboundTag(tr);
      this._scheduleConnectionsEmit();
      return;
    }

    if (/connection closed(?::|$)/i.test(line)) {
      const rejected = tr.rejected || /connection closed: rejected|\(rejected/.test(line);
      if (!rejected && tr.outboundTag && tr.outboundTag.startsWith('node-')) {
        const nid = tr.outboundTag.slice(5);
        if (/tls|eof|reset|broken pipe|handshake|refused|unreachable/i.test(line) && (tr.item.download || 0) === 0) {
          this.recordNodeFailure(nid, line.replace(/^.*connection closed:\s*/i, ''));
        } else if ((tr.item.download || 0) > 0) {
          this.recordNodeSuccess(nid);
        }
      }
      this._finalizeLogTrack(tr, rejected ? 'blocked' : 'closed');
    }
  }

  _newLogItem(numericId, src, isPacket, fromLine) {
    const now = Date.now();
    const tm = fromLine.match(/inbound\/([a-z0-9_-]+)\[([^\]]+)\]/i);
    return {
      id: `log-${numericId}`,
      tracked: true,
      logId: numericId,
      clashId: '',
      host: 'نامشخص',
      destRaw: '',
      sniffHost: '',
      destinationIP: '',
      port: 0,
      network: isPacket ? 'udp' : 'tcp',
      sniff: '',
      type: tm ? `${tm[1]}/${tm[2]}` : '',
      dnsMode: '',
      process: '',
      processPath: '',
      pid: null,
      sourceIP: src.host || '',
      sourcePort: src.port || 0,
      upload: 0,
      download: 0,
      start: iso(now),
      startMs: now,
      end: null,
      endMs: null,
      durationMs: null,
      chains: [],
      rule: '',
      rulePayload: '',
      route: { label: 'در حال بررسی…', kind: 'proxy', tag: '' },
      status: 'active',
      blocked: false,
    };
  }

  _applyOutboundTag(tr) {
    if (!tr.outboundTag) return;
    tr.item.chains = [tr.outboundTag];
    tr.item.route = this._routeInfo([tr.outboundTag]);
  }

  _dropLogTrack(tr) {
    if (!tr || tr.done) return;
    tr.done = true;
    this.logTracks.delete(tr.numeric);
    const srcKey = connKeyOf(tr.item.sourceIP, tr.item.sourcePort);
    if (this.keyToLogTrack.get(srcKey) === tr.numeric) this.keyToLogTrack.delete(srcKey);
    this.active.delete(tr.item.id);
    this._scheduleConnectionsEmit();
  }

  _rememberClosed(item) {
    if (!item || !item.sourcePort) return;
    const key = connKeyOf(item.sourceIP, item.sourcePort);
    this.recentClosedByKey.set(key, { item, at: Date.now() });
    if (this.recentClosedByKey.size > 250) {
      const now = Date.now();
      for (const [k, v] of Array.from(this.recentClosedByKey.entries())) {
        if (now - v.at > 15000 || this.recentClosedByKey.size > 250) this.recentClosedByKey.delete(k);
      }
    }
  }

  _rememberClashHistory(id, item) {
    if (!id) return;
    this.clashHistoryById.set(id, item);
    if (this.clashHistoryById.size > 300) {
      const firstKey = this.clashHistoryById.keys().next().value;
      this.clashHistoryById.delete(firstKey);
    }
  }

  _finalizeLogTrack(tr, status = 'closed') {
    if (!tr || tr.done) return;
    tr.done = true;
    const item = tr.item;
    if ((!item.host || item.host === 'نامشخص') && item.destRaw) {
      const d = parseDest(item.destRaw);
      if (d.host) item.host = d.host;
      if (!item.port) item.port = d.port;
    }
    const blocked = status === 'blocked' || item.blocked || tr.rejected;
    if (blocked) {
      item.blocked = true;
      item.status = 'blocked';
      if (!item.chains.length) item.chains = ['block'];
      item.route = { label: 'مسدود شد', kind: 'block', tag: 'block' };
      if (!item.rule) item.rule = 'reject';
    } else {
      item.status = 'closed';
      if (!item.rule) item.rule = tr.matched || (tr.hasOutbound || item.chains.length ? 'final' : '—');
      if (!tr.hasOutbound && !item.chains.length) item.route = { label: 'نامشخص', kind: 'proxy', tag: '' };
    }
    const end = Date.now();
    item.end = iso(end);
    item.endMs = end;
    item.durationMs = Math.max(0, end - item.startMs);
    this.active.delete(item.id);
    this.logTracks.delete(tr.numeric);
    const srcKey = connKeyOf(item.sourceIP, item.sourcePort);
    if (this.keyToLogTrack.get(srcKey) === tr.numeric) this.keyToLogTrack.delete(srcKey);
    if (item.clashId) this._rememberClashHistory(item.clashId, item);
    this._rememberClosed(item);
    this._addHistory(item);
    this._scheduleConnectionsEmit();
  }

  _finalizeBlocked(numericId, tr) {
    const id = `blocked-${numericId}`;
    if (this.active.has(id) || this.history.some((h) => h.id === id)) return;
    let host = tr.host || '';
    let port = 0;
    if (!host && tr.dest) {
      const hm = tr.dest.match(/^\[([^\]]+)\]:(\d+)$/) || tr.dest.match(/^(.+):(\d+)$/);
      if (hm) {
        host = hm[1];
        port = Number(hm[2]) || 0;
      } else {
        host = tr.dest;
      }
    }
    if (tr.host && tr.dest) {
      const pm = tr.dest.match(/:(\d+)$/);
      if (pm) port = Number(pm[1]) || 0;
    }
    const now = Date.now();
    const item = {
      id,
      host: host || 'نامشخص',
      sniffHost: '',
      destinationIP: '',
      port,
      network: 'tcp',
      sniff: tr.sniff || '',
      type: 'mixed-in',
      process: '',
      processPath: '',
      pid: null,
      sourceIP: '',
      sourcePort: 0,
      upload: 0,
      download: 0,
      start: iso(tr.ts || now),
      startMs: tr.ts || now,
      end: now,
      endMs: now,
      durationMs: Math.max(0, now - (tr.ts || now)),
      chains: ['block'],
      rule: tr.rejectInfo || 'reject',
      rulePayload: tr.ruleSet || '',
      route: { label: 'مسدود شد', kind: 'block', tag: 'block' },
      status: 'blocked',
      blocked: true,
    };
    this._addHistory(item);
  }

  _handleUnexpectedExit() {
    if (this.stopping) return;
    this._stopTimers();
    this._closeWs();
    const lastLog = this.engineLogs.filter((l) => /FATAL|ERROR|panic/i.test(l)).slice(-1)[0] || '';
    const code = this.exitInfo ? this.exitInfo.code : '?';
    const message = this._friendlyError(`موتور به‌طور غیرمنتظره متوقف شد (کد خروج ${code}). ${lastLog}`);
    this.child = null;
    this.pid = null;
    this._supervisedId = null;
    this.readinessStage = 'failed';
    this._finishActive('closed');
    this.totals = { ...this.totals };
    this.speed = { down: 0, up: 0 };
    const shouldRestore = this.mode === 'system';
    this.mode = null;
    this.apiPort = null;
    this.startedAt = null;
    (async () => {
      if (shouldRestore) {
        try {
          await disableSystemProxy(process.platform, this.backupFile, { force: false });
        } catch {
          // ignore
        }
      }
      this._setStatus('stopped', message);
    })();
  }

  _onXrayLogLine(line) {
    // Xray access log pattern: 2026/... from 127.0.0.1:54321 accepted tcp:host:443 [http-in -> proxyTag]
    const m = line.match(/accepted\s+(?:(tcp|udp):)?([^\s]+)\s+\[([^\]]+?)\s*->\s*([^\]]+)\]/i);
    if (!m) return;
    const netType = (m[1] || 'tcp').toLowerCase();
    const dest = parseDest(m[2]);
    const inbound = m[3].trim();
    const tag = m[4].trim();
    const now = Date.now();
    const item = {
      id: `xray-${now}-${Math.random().toString(16).slice(2, 6)}`,
      tracked: false,
      host: dest.host || m[2],
      port: dest.port || 0,
      network: netType,
      type: inbound,
      process: '',
      processPath: '',
      upload: 0,
      download: 0,
      start: iso(now),
      startMs: now,
      end: iso(now),
      endMs: now,
      durationMs: 0,
      chains: [tag],
      rule: tag === 'block' ? 'reject' : 'xray-route',
      route: this._routeInfo([tag]),
      status: tag === 'block' ? 'blocked' : 'closed',
      blocked: tag === 'block',
    };
    this._addHistory(item);
  }

  async _cleanupFailedStart(opts = {}) {
    this.stopping = true;
    this._stopTimers();
    this._closeWs();
    const wasSystem = this.mode === 'system';
    if (wasSystem && !opts.keepSystemProxy) {
      try {
        await disableSystemProxy(process.platform, this.backupFile, { force: false });
      } catch {
        // ignore
      }
    }
    const child = this.child;
    if (this.supervisor && this._supervisedId) {
      await this.supervisor.stop(this._supervisedId).catch(() => {});
      this._supervisedId = null;
    } else if (child) {
      await this._killChild(child);
    }
    this.child = null;
    this.pid = null;
    this.readinessStage = 'failed';
    this._finishActive('closed');
    this.mode = null;
    this.apiPort = null;
    this.socksPort = null;
    this.startedAt = null;
    this.speed = { down: 0, up: 0 };
    this.stopping = false;
  }

  async _waitForTcpPort(port, host = '127.0.0.1', timeoutMs = 12000) {
    const deadline = Date.now() + timeoutMs;
    let lastErr = null;
    let delay = 35;
    while (Date.now() < deadline) {
      if (this.exitInfo) throw new Error('موتور پیش از آماده شدن متوقف شد.');
      const ok = await new Promise((resolve) => {
        const s = net.connect({ port, host, timeout: 350 });
        s.once('connect', () => { s.destroy(); resolve(true); });
        s.once('timeout', () => { s.destroy(); resolve(false); });
        s.once('error', (err) => { lastErr = err; s.destroy(); resolve(false); });
      });
      if (ok) return;
      await sleep(delay);
      delay = Math.min(100, delay + 15);
    }
    throw new Error(`موتور در زمان مقرر آماده نشد (${lastErr ? lastErr.message : 'timeout'}).`);
  }

  async _waitForApi(timeoutMs) {
    const deadline = Date.now() + timeoutMs;
    const probeTimeoutMs = this.mode === 'tun' ? 1200 : 600;
    let lastErr = null;
    let delay = this.mode === 'tun' ? 80 : 40;
    while (Date.now() < deadline) {
      if (this.exitInfo) throw new Error('موتور پیش از آماده شدن متوقف شد.');
      try {
        await this._api('GET', '/proxies', null, probeTimeoutMs);
        return;
      } catch (err) {
        lastErr = err;
        await sleep(delay);
        delay = Math.min(180, delay + 25);
      }
    }
    throw new Error(`موتور در زمان مقرر آماده نشد (${lastErr ? lastErr.message : 'timeout'}).`);
  }

  async _api(method, pathname, body, timeout = 3000) {
    if (!this.apiPort || !this.secret) throw new Error('API موتور در دسترس نیست');
    const res = await fetch(`http://127.0.0.1:${this.apiPort}${pathname}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.secret}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeout),
    });
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`API ${res.status}: ${text.slice(0, 200)}`);
    }
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }

  async closeConnection(id) {
    const cleanId = String(id || '').trim();
    if (!cleanId) throw new Error('شناسه اتصال نامعتبر است.');
    if (!this.apiPort || !this.secret) {
      this._onClashClosed(cleanId);
      return { ok: false, offline: true, id: cleanId };
    }
    await this._api('DELETE', `/connections/${encodeURIComponent(cleanId)}`, null, 2500);
    this._onClashClosed(cleanId);
    this._scheduleConnectionsEmit();
    return { ok: true, id: cleanId };
  }

  async closeConnectionsMatching({ host = '', app = '' } = {}) {
    const h = String(host || '').trim().toLowerCase();
    const a = String(app || '').trim().toLowerCase();
    if (!h && !a) return { closed: 0 };
    const matched = [];
    for (const [id, item] of this.active.entries()) {
      const ih = String(item.host || item.sniffHost || '').toLowerCase();
      const ia = String(item.process || '').toLowerCase();
      if ((h && (ih === h || ih.endsWith(`.${h}`))) || (a && ia === a)) {
        matched.push(item.clashId || id);
      }
    }
    let closed = 0;
    for (const cid of matched.slice(0, 50)) {
      try {
        const res = await this.closeConnection(cid);
        if (res && res.ok) closed += 1;
      } catch {}
    }
    return { closed, matched: matched.length };
  }

  async _connectEvents() {
    this._closeWs();
    await this._api('GET', '/connections', null, 2000).then((data) => this._handleSnapshot(data || {})).catch(() => {});
    if (typeof WebSocket === 'function') this._connectWs();
  }

  _connectWs() {
    if ((this.status !== 'running' && this.status !== 'starting') || this.stopping || !this.apiPort) return;
    let ws;
    try {
      ws = new WebSocket(`ws://127.0.0.1:${this.apiPort}/connections?token=${encodeURIComponent(this.secret)}`);
    } catch {
      return;
    }
    this.ws = ws;
    ws.onmessage = (event) => {
      if (this.ws !== ws) return;
      try {
        const data = JSON.parse(String(event.data));
        if (data && Array.isArray(data.connections)) this._handleSnapshot(data);
      } catch {
        // ignore malformed frame
      }
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.status === 'running' && !this.stopping) {
        this.wsRetryTimer = setTimeout(() => this._connectWs(), 1200);
      }
    };
    ws.onerror = () => {
      // onclose will schedule a retry
    };
  }

  _closeWs() {
    if (this.ws) {
      const ws = this.ws;
      this.ws = null;
      try {
        ws.close();
      } catch {
        // ignore
      }
    }
  }

  _startSafetyLoop() {
    this._stopTimers();
    const intervalMs = this.trafficMonitorEnabled ? 1600 : 4500;
    this.safetyTimer = setInterval(async () => {
      if (this.status !== 'running' || this.stopping) return;
      this.tick += 1;
      if (this.trafficMonitorEnabled || !this.ws || this.ws.readyState !== 1) {
        try {
          const data = await this._api('GET', '/connections', null, 2000);
          if (data && Array.isArray(data.connections)) this._handleSnapshot(data);
        } catch {
          // engine API may be briefly unavailable while stopping
        }
      }
      if (this.tick % 2 === 0) {
        await this._refreshProxies().catch(() => {});
      }
    }, intervalMs);
    if (this.safetyTimer.unref) this.safetyTimer.unref();
  }

  _handleSnapshot(data) {
    if (this.status !== 'running' && this.status !== 'starting') return;
    const list = Array.isArray(data.connections) ? data.connections : [];
    const totalDown = Number(data.downloadTotal);
    const totalUp = Number(data.uploadTotal);
    if (Number.isFinite(totalDown)) this.totals.download = totalDown;
    if (Number.isFinite(totalUp)) this.totals.upload = totalUp;

    const now = Date.now();
    if (this.lastTrafficSample) {
      const dt = now - this.lastTrafficSample.at;
      if (dt > 0) {
        this.speed.down = Math.max(0, Math.round(((this.totals.download - this.lastTrafficSample.download) / dt) * 1000));
        this.speed.up = Math.max(0, Math.round(((this.totals.upload - this.lastTrafficSample.upload) / dt) * 1000));
      }
    }
    this.lastTrafficSample = { at: now, download: this.totals.download, upload: this.totals.upload };

    const current = new Set();
    for (const raw of list) {
      if (!raw || !raw.id) continue;
      current.add(raw.id);
      this._ingestClashConnection(raw);
    }
    for (const oldId of Array.from(this.snapshotClashIds)) {
      if (!current.has(oldId)) this._onClashClosed(oldId);
    }
    this.snapshotClashIds = current;
    this._scheduleConnectionsEmit();
    this.emit('traffic', {
      downloadTotal: this.totals.download,
      uploadTotal: this.totals.upload,
      speed: { ...this.speed },
      activeCount: this.active.size,
    });
  }

  _findTrackByKey(trackKey) {
    if (!trackKey || !trackKey.startsWith('track-')) return null;
    return this.logTracks.get(trackKey.slice(6)) || null;
  }

  _sameConn(item, raw) {
    const md = raw.metadata || {};
    if (item.sourcePort && md.sourcePort && Number(md.sourcePort) !== Number(item.sourcePort)) return false;
    const port = Number(md.destinationPort) || 0;
    if (item.port && port && Number(item.port) !== port) return false;
    const host = String(md.host || md.sniffHost || '').toLowerCase();
    if (host && item.host && item.host !== 'نامشخص' && !/^[\d.:a-f]+$/i.test(item.host) && host !== item.host.toLowerCase()) return false;
    return true;
  }

  _ingestClashConnection(raw) {
    const md = raw.metadata || {};
    const key = connKeyOf(md.sourceIP, md.sourcePort);

    const mapped = this.clashToTrackKey.get(raw.id);
    if (mapped) {
      const tr = this._findTrackByKey(mapped);
      if (tr && !tr.done) {
        this._applyClashToItem(tr.item, raw);
        tr.item.clashId = raw.id;
        return;
      }
      const hist = this.clashHistoryById.get(raw.id);
      if (hist) {
        this._applyClashToItem(hist, raw);
        return;
      }
      this.clashToTrackKey.delete(raw.id);
    }

    const existing = this.active.get(raw.id);
    if (existing) {
      this._applyClashToItem(existing, raw);
      return;
    }
    const histById = this.clashHistoryById.get(raw.id);
    if (histById) {
      this._applyClashToItem(histById, raw);
      return;
    }

    const numeric = this.keyToLogTrack.get(key);
    if (numeric) {
      const tr = this.logTracks.get(numeric);
      if (tr && !tr.done && (!tr.item.clashId || tr.item.clashId === raw.id)) {
        this._applyClashToItem(tr.item, raw);
        tr.item.clashId = raw.id;
        this.clashToTrackKey.set(raw.id, `track-${numeric}`);
        return;
      }
    }

    const recent = this.recentClosedByKey.get(key);
    if (recent && Date.now() - recent.at < 15000 && (!recent.item.clashId || recent.item.clashId === raw.id) && this._sameConn(recent.item, raw)) {
      const item = recent.item;
      this._applyClashToItem(item, raw);
      item.clashId = raw.id;
      this._rememberClashHistory(raw.id, item);
      this.emit('history', item);
      return;
    }

    // The engine's log stream did not produce this connection: keep the API item as a fallback.
    const item = this._normalizeConnection(raw);
    this.active.set(item.id, item);
    this._enrichProcess(item);
  }

  _applyClashToItem(item, raw) {
    const md = raw.metadata || {};
    item.upload = Number(raw.upload) || item.upload || 0;
    item.download = Number(raw.download) || item.download || 0;
    if (md.destinationIP) item.destinationIP = md.destinationIP;
    if (md.sniffHost) item.sniffHost = md.sniffHost;
    const rawHost = md.host || md.sniffHost || '';
    if (rawHost && (!item.host || item.host === 'نامشخص' || (/^[\d.:a-f]+$/i.test(item.host) && !/^[\d.:a-f]+$/i.test(rawHost)))) {
      item.host = rawHost;
    }
    if (!item.port && md.destinationPort) item.port = Number(md.destinationPort) || 0;
    if (md.network) item.network = md.network;
    if (md.dnsMode) item.dnsMode = md.dnsMode;
    const procName = md.process || (md.processPath ? baseName(md.processPath) : '');
    if (procName && !item.process) item.process = procName;
    if (md.processPath && !item.processPath) item.processPath = md.processPath;
    const chains = Array.isArray(raw.chains) ? raw.chains.slice() : [];
    if (chains.length) {
      item.chains = chains;
      item.route = this._routeInfo(chains);
    }
    if (!item.rule && raw.rule) item.rule = raw.rule;
    if (!item.rulePayload && raw.rulePayload) item.rulePayload = raw.rulePayload;
  }

  _onClashClosed(id) {
    const mapped = this.clashToTrackKey.get(id);
    this.clashToTrackKey.delete(id);
    if (mapped) {
      const tr = this._findTrackByKey(mapped);
      if (tr && !tr.done) {
        this._finalizeLogTrack(tr, tr.rejected || tr.item.blocked ? 'blocked' : 'closed');
      }
      return;
    }
    const item = this.active.get(id);
    if (!item || item.tracked) return;
    const end = Date.now();
    item.endMs = end;
    item.end = iso(end);
    item.durationMs = Math.max(0, end - item.startMs);
    if (item.status === 'active') item.status = 'closed';
    this.active.delete(id);
    this._rememberClashHistory(id, item);
    this._rememberClosed(item);
    this._addHistory(item);
  }

  _normalizeConnection(raw) {
    const md = raw.metadata || {};
    const startMs = Date.parse(raw.start) || Date.now();
    const procName = md.process || (md.processPath ? baseName(md.processPath) : '');
    const chains = Array.isArray(raw.chains) ? raw.chains.slice() : [];
    return {
      id: raw.id,
      tracked: false,
      logId: null,
      clashId: raw.id,
      host: md.host || md.sniffHost || md.destinationIP || 'نامشخص',
      sniffHost: md.sniffHost || '',
      destinationIP: md.destinationIP || '',
      port: Number(md.destinationPort) || 0,
      network: md.network || '',
      sniff: '',
      type: md.type || '',
      dnsMode: md.dnsMode || '',
      process: procName,
      processPath: md.processPath || '',
      pid: null,
      sourceIP: md.sourceIP || '',
      sourcePort: Number(md.sourcePort) || 0,
      upload: Number(raw.upload) || 0,
      download: Number(raw.download) || 0,
      start: raw.start || iso(startMs),
      startMs,
      end: null,
      endMs: null,
      durationMs: null,
      chains,
      rule: raw.rule || '',
      rulePayload: raw.rulePayload || '',
      route: this._routeInfo(chains),
      status: 'active',
      blocked: false,
    };
  }

  _routeInfo(chains) {
    const first = (chains && chains[0]) || '';
    if (first === 'direct') return { label: 'مستقیم', kind: 'direct', tag: 'direct' };
    if (first === 'auto') {
      return {
        label: this.autoNowName ? `خودکار ← ${this.autoNowName}` : 'خودکار',
        kind: 'proxy',
        tag: 'auto',
      };
    }
    if (this.nodeNames.has(first)) return { label: this.nodeNames.get(first), kind: 'proxy', tag: first };
    if (!first || first === 'proxy') return { label: 'پروکسی', kind: 'proxy', tag: first || 'proxy' };
    if (/block|reject/i.test(first)) return { label: 'مسدود شد', kind: 'block', tag: first };
    return { label: first, kind: 'proxy', tag: first };
  }

  _enrichProcess(item) {
    if (item.process || !item.sourcePort) return;
    if (item.sourceIP && !/^(127\.|::1$|0:0:0:0:0:0:0:1$)/.test(item.sourceIP)) return;
    this.processLookup.lookup(item.sourcePort, this.mixedPort).then((res) => {
      if (!res) return;
      const apply = (entry) => {
        if (!entry || entry.process) return;
        entry.process = res.process || '';
        entry.processPath = res.processPath || entry.processPath || '';
        entry.pid = res.pid || entry.pid || null;
      };
      if (this.active.has(item.id)) {
        apply(this.active.get(item.id));
        this.emit('connections');
      }
      const inHistory = this.history.find((h) => h.id === item.id);
      if (inHistory) {
        const hadProcess = Boolean(inHistory.process);
        apply(inHistory);
        if (!hadProcess && inHistory.process) this.emit('history', inHistory);
      }
    }).catch(() => {});
  }

  _addHistory(item) {
    if (!item) return;
    this.history.unshift(item);
    if (this.history.length > this.historyLimit) this.history.length = this.historyLimit;
    this.emit('history', item);
  }

  _finishActive(status = 'closed') {
    const end = Date.now();
    for (const [id, item] of Array.from(this.active.entries())) {
      item.end = iso(end);
      item.endMs = end;
      item.durationMs = Math.max(0, end - item.startMs);
      item.status = status === 'blocked' || item.blocked ? 'blocked' : 'closed';
      this.active.delete(id);
      this._addHistory(item);
    }
    this.logTracks.clear();
    this.keyToLogTrack.clear();
    this.clashToTrackKey.clear();
    this.snapshotClashIds.clear();
    this.recentClosedByKey.clear();
    this.emit('connections');
  }

  async _refreshProxies() {
    const data = await this._api('GET', '/proxies', null, 4000);
    const proxies = (data && data.proxies) || {};
    let changed = false;
    for (const nodeId of this.nodeOrder) {
      const tag = `node-${nodeId}`;
      const p = proxies[tag];
      if (!p) continue;
      let delay = null;
      if (Array.isArray(p.history)) {
        for (let i = p.history.length - 1; i >= 0; i--) {
          const d = Number(p.history[i].delay);
          if (d > 0) {
            delay = d;
            break;
          }
        }
      }
      if (this.delays[nodeId] !== delay) {
        this.delays[nodeId] = delay;
        changed = true;
      }
    }
    const auto = proxies.auto;
    const autoNow = auto && auto.now ? auto.now : null;
    let autoNowName = null;
    if (autoNow) {
      if (autoNow === 'direct') autoNowName = 'مستقیم';
      else autoNowName = this.nodeNames.get(autoNow) || autoNow;
    }
    const selectorNow = proxies.proxy && proxies.proxy.now ? proxies.proxy.now : null;
    let routeChanged = false;
    if (autoNow !== this.autoNow || autoNowName !== this.autoNowName) {
      this.autoNow = autoNow;
      this.autoNowName = autoNowName;
      routeChanged = true;
    }
    if (routeChanged) {
      for (const item of this.active.values()) {
        if (item.route && item.route.tag === 'auto') item.route = this._routeInfo(item.chains);
      }
      for (const item of this.history) {
        if (item.route && item.route.tag === 'auto') item.route = this._routeInfo(item.chains);
      }
      this.emit('connections');
    }
    if (selectorNow && selectorNow !== 'proxy' && this.selectedTag !== selectorNow) {
      // external/urltest selection drift; keep reported state truthful
      this.selectedTag = selectorNow;
      changed = true;
    }
    if (changed || routeChanged) this.emit('state');
    return proxies;
  }

  async applySelection(state) {
    const nodes = (state.nodes || []).filter((n) => n && n.outbound);
    let target = 'auto';
    if (state.selected === 'warp') target = 'warp';
    else if (state.selected === 'warp2') target = 'warp2';
    else if (state.selected === 'tor') target = 'tor';
    else if (state.selected === 'psiphon') target = 'psiphon';
    else if (state.selected === 'dnstt') target = 'dnstt';
    else if (state.selected === 'i2p') target = 'i2p';
    else if (state.selected === 'icmp') target = 'icmp';
    else if (state.selected && state.selected !== 'auto') {
      const n = nodes.find((x) => x.id === state.selected);
      if (n) {
        target = `node-${n.id}`;
        if (n.spa && n.spa.enabled) await sendSpaKnock(n.spa, n.host).catch(() => {});
      }
    }
    if (this.status === 'running') {
      if (this.coreType === 'xray') {
        await this.restart(state);
        return target;
      }
      await this._api('PUT', '/proxies/proxy', { name: target }, 3000);
      this.selectedTag = target;
      await this._refreshProxies().catch(() => {});
      this.emit('state');
    }
    return target;
  }

  async _tcpProbe(host, port, timeoutMs = 4500) {
    const started = Date.now();
    return new Promise((resolve) => {
      const sock = net.connect({ host, port: Number(port) || 443, timeout: timeoutMs });
      let done = false;
      const finish = (ok) => {
        if (done) return;
        done = true;
        try { sock.destroy(); } catch {}
        resolve(ok ? Math.max(1, Date.now() - started) : null);
      };
      sock.once('connect', () => finish(true));
      sock.once('timeout', () => finish(false));
      sock.once('error', () => finish(false));
    });
  }

  async ping(state, onlyNodeId = null) {
    if (this.status !== 'running') throw new Error('برای تست پینگ ابتدا اتصال را روشن کنید.');
    const nodes = (state.nodes || []).filter((n) => n && n.outbound && (!onlyNodeId || n.id === onlyNodeId));
    if (!nodes.length) throw new Error('کانفیگی برای تست پینگ وجود ندارد.');
    if (this.coreType === 'xray') {
      const results = {};
      await Promise.all(nodes.map(async (node) => {
        const ms = await this._tcpProbe(node.outbound.server || node.host, node.outbound.server_port || node.port, 4500);
        results[node.id] = ms;
        this.delays[node.id] = ms;
      }));
      this.emit('state');
      return results;
    }
    const url = (state.settings && state.settings.testUrl) || this.testUrl;
    const results = {};
    await Promise.all(nodes.map(async (node) => {
      const tag = `node-${node.id}`;
      try {
        const data = await this._api(
          'GET',
          `/proxies/${encodeURIComponent(tag)}/delay?url=${encodeURIComponent(url)}&timeout=5000`,
          null,
          7000,
        );
        const delay = Number(data && data.delay);
        results[node.id] = Number.isFinite(delay) && delay > 0 ? delay : null;
      } catch {
        results[node.id] = null;
      }
      this.delays[node.id] = results[node.id];
    }));
    this.emit('state');
    return results;
  }

  async selectNode(state, id) {
    if (this.status !== 'running') return;
    let target = 'auto';
    if (id === 'warp') target = 'warp';
    else if (id === 'warp2') target = 'warp2';
    else if (id === 'tor') target = 'tor';
    else if (id === 'psiphon') target = 'psiphon';
    else if (id === 'dnstt') target = 'dnstt';
    else if (id === 'i2p') target = 'i2p';
    else if (id === 'icmp') target = 'icmp';
    else if (id && id !== 'auto') {
      const node = state.nodes.find((n) => n.id === id);
      if (node) {
        target = `node-${id}`;
        if (node.spa && node.spa.enabled) {
          await sendSpaKnock(node.spa, node.host).catch(() => {});
        }
      }
    }
    if (this.coreType === 'xray') {
      await this.restart(state);
      return;
    }
    try {
      await this._api('PUT', '/proxies/proxy', { name: target }, 3000);
    } catch (err) {
      const nodeExists = target.startsWith('node-') && state.nodes.some((n) => n && `node-${n.id}` === target);
      if (!nodeExists) throw err;
      // Node was added/updated after the running core loaded its config — reload once to make it selectable.
      await this.restart(state);
      return;
    }
    this.selectedTag = target;
    await this._refreshProxies().catch(() => {});
    this.emit('state');
  }

  async raceBestNodes(state, candidateIds = [], timeoutMs = 1800) {
    if (this.status !== 'running') return [];
    const url = (state.settings && state.settings.testUrl) || this.testUrl;
    const ids = (Array.isArray(candidateIds) ? candidateIds : []).slice(0, 3);
    if (!ids.length) return [];
    const settled = await Promise.all(ids.map(async (id) => {
      if (this.isCircuitOpen(id)) return null;
      const tag = `node-${id}`;
      try {
        const data = await this._api(
          'GET',
          `/proxies/${encodeURIComponent(tag)}/delay?url=${encodeURIComponent(url)}&timeout=${timeoutMs}`,
          null,
          timeoutMs + 800,
        );
        const delay = Number(data && data.delay);
        if (Number.isFinite(delay) && delay > 0) {
          this.delays[id] = delay;
          this.recordNodeSuccess(id);
          return { id, delay };
        }
      } catch {
        this.recordNodeFailure(id, 'Probe timeout/failure');
      }
      return null;
    }));
    return settled.filter(Boolean).sort((a, b) => a.delay - b.delay);
  }

  async advancedPing(state, nodeId = null, rounds = 5) {
    if (this.status !== 'running') throw new Error('برای تست پینگ پیشرفته ابتدا اتصال را روشن کنید.');
    const targetId = nodeId || (state.selected && state.selected !== 'auto' ? state.selected : (state.nodes[0] && state.nodes[0].id));
    let tag = 'auto';
    if (targetId === 'warp') tag = 'warp';
    else if (targetId === 'warp2') tag = 'warp2';
    else if (targetId === 'tor') tag = 'tor';
    else if (targetId === 'psiphon') tag = 'psiphon';
    else if (targetId === 'dnstt') tag = 'dnstt';
    else if (targetId === 'i2p') tag = 'i2p';
    else if (targetId === 'icmp') tag = 'icmp';
    else if (targetId && targetId !== 'auto') tag = `node-${targetId}`;
    const targetNode = targetId && targetId !== 'auto' && !['warp', 'warp2', 'tor', 'psiphon', 'dnstt', 'i2p', 'icmp'].includes(targetId)
      ? (state.nodes || []).find((n) => n.id === targetId)
      : (state.nodes || [])[0];
    const url = (state.settings && state.settings.testUrl) || this.testUrl;
    const nRounds = Math.max(3, Math.min(8, Number(rounds) || 5));
    const samples = [];
    for (let i = 0; i < nRounds; i++) {
      try {
        if (this.coreType === 'xray') {
          if (targetNode) {
            const ms = await this._tcpProbe(targetNode.outbound.server || targetNode.host, targetNode.outbound.server_port || targetNode.port, 4000);
            samples.push(ms);
          } else {
            samples.push(null);
          }
        } else {
          const data = await this._api(
            'GET',
            `/proxies/${encodeURIComponent(tag)}/delay?url=${encodeURIComponent(url)}&timeout=4000`,
            null,
            5500,
          );
          const delay = Number(data && data.delay);
          samples.push(Number.isFinite(delay) && delay > 0 ? delay : null);
        }
      } catch {
        samples.push(null);
      }
      if (i < nRounds - 1) await sleep(160);
    }
    const okSamples = samples.filter((x) => typeof x === 'number');
    const loss = Math.round(((samples.length - okSamples.length) / samples.length) * 100);
    if (!okSamples.length) {
      return { nodeId: targetId, samples, min: null, avg: null, max: null, jitter: null, loss: 100 };
    }
    const min = Math.min(...okSamples);
    const max = Math.max(...okSamples);
    const avg = Math.round(okSamples.reduce((a, b) => a + b, 0) / okSamples.length);
    let diffs = 0;
    for (let i = 1; i < okSamples.length; i++) diffs += Math.abs(okSamples[i] - okSamples[i - 1]);
    const jitter = okSamples.length > 1 ? Math.round(diffs / (okSamples.length - 1)) : 0;
    if (targetId && targetId !== 'auto') this.delays[targetId] = avg;
    this.emit('state');
    return { nodeId: targetId, samples, min, avg, max, jitter, loss };
  }

  async checkDnsLeak(state) {
    if (this.status !== 'running' || !this.mixedPort) {
      return {
        ok: true,
        connected: false,
        protected: Boolean(state && state.settings && state.settings.dnsLeakProtection !== false),
        leakDetected: false,
        status: 'offline',
        message: 'اتصال برقرار نیست؛ برای آزمایش زنده DNS ابتدا متصل شوید.',
      };
    }
    try {
      const ipInfo = await this.checkIp();
      const randSub = `${crypto.randomBytes(4).toString('hex')}.edns.ip-api.com`;
      const dnsRes = await new Promise((resolve, reject) => {
        const headers = { Host: randSub, 'User-Agent': 'Sayeban/1.0', Accept: 'application/json' };
        if (this.auth && this.auth.enabled) {
          headers['Proxy-Authorization'] = `Basic ${Buffer.from(`${this.auth.user}:${this.auth.pass}`).toString('base64')}`;
        }
        const req = http.request({
          host: '127.0.0.1',
          port: this.mixedPort,
          method: 'GET',
          path: `http://${randSub}/json`,
          headers,
          timeout: 8000,
        }, (res) => {
          let buf = '';
          res.setEncoding('utf8');
          res.on('data', (c) => { buf += c; });
          res.on('end', () => {
            try { resolve(JSON.parse(buf)); } catch { resolve(null); }
          });
        });
        req.on('timeout', () => req.destroy(new Error('timeout')));
        req.on('error', reject);
        req.end();
      }).catch(() => null);

      const dnsGeo = dnsRes && dnsRes.dns && dnsRes.dns.geo ? String(dnsRes.dns.geo) : '';
      const dnsIp = dnsRes && dnsRes.dns && dnsRes.dns.ip ? String(dnsRes.dns.ip) : '';
      const leakDetected = Boolean(dnsGeo && /\bIran\b/i.test(dnsGeo) && ipInfo.countryCode !== 'IR');
      return {
        ok: true,
        connected: true,
        protected: !leakDetected,
        leakDetected,
        proxyIp: ipInfo.ip,
        proxyCountry: ipInfo.country,
        proxyCountryCode: ipInfo.countryCode,
        dnsIp,
        dnsGeo,
        status: leakDetected ? 'leak' : 'safe',
      };
    } catch (err) {
      return {
        ok: false,
        connected: true,
        protected: Boolean(state && state.settings && state.settings.dnsLeakProtection !== false),
        leakDetected: false,
        status: 'error',
        error: err.message,
      };
    }
  }

  checkIp() {
    return new Promise((resolve, reject) => {
      if (this.status !== 'running' || !this.mixedPort) {
        reject(new Error('برای تست آی‌پی ابتدا اتصال را روشن کنید.'));
        return;
      }
      const headers = {
        Host: 'ip-api.com',
        'User-Agent': 'Sayeban/1.0',
        Accept: 'application/json',
      };
      if (this.auth && this.auth.enabled) {
        headers['Proxy-Authorization'] = `Basic ${Buffer.from(`${this.auth.user}:${this.auth.pass}`).toString('base64')}`;
      }
      const req = http.request({
        host: '127.0.0.1',
        port: this.mixedPort,
        method: 'GET',
        path: 'http://ip-api.com/json/?fields=status,message,country,countryCode,city,isp,query',
        headers,
        timeout: 12000,
      }, (res) => {
        let chunks = '';
        res.setEncoding('utf8');
        res.on('data', (c) => {
          chunks += c;
          if (chunks.length > 262144) req.destroy(new Error('پاسخ بیش از حد بزرگ بود'));
        });
        res.on('end', () => {
          try {
            const data = JSON.parse(chunks);
            if (data.status !== 'success') {
              reject(new Error(data.message || 'سرویس تشخیص آی‌پی پاسخ درستی نداد'));
              return;
            }
            resolve({
              ip: data.query,
              country: data.country || '',
              countryCode: data.countryCode || '',
              city: data.city || '',
              isp: data.isp || '',
            });
          } catch {
            reject(new Error('پاسخ سرویس تشخیص آی‌پی قابل خواندن نبود'));
          }
        });
      });
      req.on('timeout', () => req.destroy(new Error('زمان تست آی‌پی تمام شد')));
      req.on('error', (err) => reject(new Error(`تست آی‌پی ناموفق بود: ${err.message}`)));
      req.end();
    });
  }

  async _killChild(child) {
    if (!child || child.exitCode !== null || child.killed) return;
    await new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve();
      };
      child.once('exit', finish);
      try {
        child.kill('SIGTERM');
      } catch {
        finish();
        return;
      }
      setTimeout(() => {
        if (done) return;
        if (process.platform === 'win32' && child.pid) {
          execFile('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, () => finish());
        } else {
          try {
            child.kill('SIGKILL');
          } catch {
            // ignore
          }
        }
        setTimeout(finish, 500);
      }, 2200);
    });
  }

  async stop(opts = {}) {
    const keepSystemProxy = Boolean(opts && opts.keepSystemProxy);
    await disableOsKillSwitch(this.runtimeDir).catch(() => {});
    if (this.status === 'stopped' && !this.child) return this.statusInfo();
    this.stopping = true;
    this._stopTimers();
    this._closeWs();
    const wasSystem = this.mode === 'system';
    let warning = null;
    if (wasSystem && !keepSystemProxy) {
      try {
        const res = await disableSystemProxy(process.platform, this.backupFile, { force: true });
        if (!res.ok) warning = res.message;
      } catch (err) {
        warning = err.message;
      }
    }
    const child = this.child;
    if (this.supervisor && this._supervisedId) {
      await this.supervisor.stop(this._supervisedId).catch(() => {});
      this._supervisedId = null;
    } else if (child) {
      await this._killChild(child);
    }
    this.child = null;
    this.pid = null;
    this._finishActive('closed');
    this.status = 'stopped';
    this.readinessStage = 'stopped';
    this.error = null;
    this.warning = warning || null;
    this.mode = null;
    this.apiPort = null;
    this.socksPort = null;
    this.secret = null;
    this.startedAt = null;
    this.speed = { down: 0, up: 0 };
    this.stopping = false;
    if (!this.restarting) {
      this.emit('state');
    }
    return this.statusInfo();
  }

  async restart(state) {
    if (this._restartPromise) {
      return this._restartPromise.then(() => {
        if (this.status !== 'running' && this.status !== 'starting') return false;
        return this.restart(state);
      });
    }
    if (this.status !== 'running' && this.status !== 'starting' && !this.restarting) return false;
    const targetSettings = (state && state.settings) || {};
    const targetMode = (targetSettings.coreType === 'xray' && targetSettings.mode === 'tun')
      ? (capabilities().systemProxy ? 'system' : 'local')
      : (targetSettings.mode || 'system');
    const keepSystem = this.mode === 'system' && targetMode === 'system' && fs.existsSync(this.backupFile);

    const execRestart = async () => {
      this.restarting = true;
      this.emit('state');
      try {
        await this.stop({ keepSystemProxy: keepSystem });
        await this.start(state, { keepExistingSystemProxy: keepSystem });
        return true;
      } finally {
        this.restarting = false;
        this.emit('state');
      }
    };

    this._restartPromise = execRestart().finally(() => {
      this._restartPromise = null;
    });
    return this._restartPromise;
  }

  clearHistory() {
    this.history = [];
    this.recentClosedByKey.clear();
    this.clashHistoryById.clear();
    this.emit('history-cleared');
  }

  diagnostics() {
    return {
      coreType: this.coreType,
      binaryPath: this.binaryPath,
      binaryExists: fs.existsSync(this.binaryPath),
      xrayBinaryPath: this.xrayBinaryPath,
      xrayBinaryExists: fs.existsSync(this.xrayBinaryPath),
      mihomoBinaryPath: this.mihomoBinaryPath,
      mihomoBinaryExists: fs.existsSync(this.mihomoBinaryPath),
      platform: process.platform,
      arch: process.arch,
      status: this.status,
      restarting: this.restarting,
      error: this.error,
      engineLogs: this.engineLogs.slice(-100),
      processLookupError: this.processLookup.lastError,
      configPath: path.join(this.runtimeDir, this.coreType === 'xray' ? 'xray-config.json' : (this.coreType === 'mihomo' ? 'mihomo-config.yaml' : 'config.json')),
    };
  }
}

module.exports = { EngineManager };
