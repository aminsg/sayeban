'use strict';

const fs = require('fs');
const path = require('path');
const net = require('net');
const http = require('http');
const crypto = require('crypto');
const { EventEmitter } = require('events');
const { spawn, execFile } = require('child_process');
const { buildConfig, cleanPort } = require('./config');
const { ensureDir } = require('./paths');
const { ProcessLookup } = require('./process-lookup');
const { enableSystemProxy, disableSystemProxy } = require('./system-proxy');
const { buildWarpOutbound } = require('./warp');
const { enableOsKillSwitch, disableOsKillSwitch, recoverOsKillSwitch } = require('./killswitch');
const { sendSpaKnock } = require('./circumvention-extra');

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
function isSingBoxPid(pid) {
  return new Promise((resolve) => {
    const done = (out) => resolve(/sing-box/i.test(String(out || '')));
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
  if (!(await isSingBoxPid(pid))) return false;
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
    this.torManager = opts.torManager || null;
    this.sidecarManager = opts.sidecarManager || null;
    this.runtimeDir = ensureDir(path.join(this.dataDir, 'runtime'));
    this.backupFile = path.join(this.runtimeDir, 'system-proxy-backup.json');
    this.historyLimit = 1500;

    this.status = 'stopped';
    this.error = null;
    this.warning = null;
    this.mode = null;
    this.child = null;
    this.pid = null;
    this.apiPort = null;
    this.mixedPort = null;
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

  statusInfo() {
    return {
      status: this.status,
      error: this.error,
      warning: this.warning,
      mode: this.mode,
      startedAt: this.startedAt,
      mixedPort: this.mixedPort,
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
      engineVersion: 'sing-box 1.14.9',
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
      if (!fs.existsSync(this.binaryPath)) {
        throw new Error(`موتور داخلی پیدا نشد: ${this.binaryPath}. دستور «npm run engine:fetch» را اجرا کنید.`);
      }
      const settings = state.settings || {};
      this.circuitBreakerEnabled = settings.circuitBreakerEnabled !== false;
      this.circuitBreakerThreshold = Math.max(2, Math.min(10, Number(settings.circuitBreakerThreshold) || 3));
      const mode = settings.mode || 'system';
      this.mode = mode;
      this.testUrl = settings.testUrl || 'https://cp.cloudflare.com/generate_204';
      this.auth = settings.authEnabled && settings.authUser && settings.authPass
        ? { enabled: true, user: String(settings.authUser), pass: String(settings.authPass) }
        : null;

      const nodes = (state.nodes || []).filter((n) => n && n.outbound && n.outbound.server && n.outbound.server_port);
      const warpOutbound = settings.warp && settings.warp.enabled && settings.warp.privateKey
        ? buildWarpOutbound(settings.warp, 'warp')
        : null;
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

      if (nodes.length === 0 && !warpOutbound && !torPort && !psiphonPort && !dnsttPort && !i2pPort && !icmpPort) {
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
      if (portWarning) this.warning = portWarning;

      this.apiPort = await findFreePort();
      this.secret = crypto.randomBytes(16).toString('hex');
      this.nodeNames = new Map(nodes.map((n) => [`node-${n.id}`, n.name]));
      if (warpOutbound) this.nodeNames.set('warp', 'Cloudflare WARP');
      if (torPort) this.nodeNames.set('tor', 'Tor Network');
      if (psiphonPort) this.nodeNames.set('psiphon', 'Psiphon Network');
      if (dnsttPort) this.nodeNames.set('dnstt', 'DNSTT Tunnel');
      if (i2pPort) this.nodeNames.set('i2p', 'I2P Network');
      if (icmpPort) this.nodeNames.set('icmp', 'ICMP Ping Tunnel');
      this.nodeOrder = nodes.map((n) => n.id);
      if (state.selected === 'warp' && warpOutbound) {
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
        this.selectedTag = nodes.length ? 'auto' : (warpOutbound ? 'warp' : (torPort ? 'tor' : (psiphonPort ? 'psiphon' : (dnsttPort ? 'dnstt' : (i2pPort ? 'i2p' : 'icmp')))));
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

      const config = buildConfig(state, {
        runtimeDir: this.runtimeDir,
        resourcesDir: this.resourcesDir,
        mixedPort: this.mixedPort,
        apiPort: this.apiPort,
        apiSecret: this.secret,
        nodeTags: nodes.map((n) => `node-${n.id}`),
        selectedTag: this.selectedTag,
        warpOutbound,
        torPort,
        psiphonPort,
        dnsttPort,
        i2pPort,
        icmpPort,
        skipRemoteRuleSets: Boolean(runOpts.skipRemoteRules),
      });
      const configPath = path.join(this.runtimeDir, 'config.json');
      fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8');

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
      const child = spawn(this.binaryPath, ['run', '-c', configPath], {
        cwd: this.runtimeDir,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env },
      });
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

      // Creating the TUN adapter on Windows can take 10-30s (wintun / firewall rules / antivirus).
      await this._waitForApi(mode === 'tun' ? 60000 : 12000);
      if (!this.child || this.exitInfo) {
        throw new Error('موتور پیش از آماده شدن متوقف شد.');
      }

      await this._connectEvents();
      try {
        await this._api('PUT', '/proxies/proxy', { name: this.selectedTag }, 3000);
      } catch {
        // selector default already matches; not fatal
      }
      await this._refreshProxies().catch(() => {});

      if (mode === 'system') {
        const res = await enableSystemProxy(process.platform, this.mixedPort, this.backupFile);
        if (!res.ok) throw new Error(res.message);
      }

      if (settings.killSwitch && mode === 'tun') {
        const ksRes = await enableOsKillSwitch(this.runtimeDir, nodes.map((n) => n.host), {
          binaryPath: this.binaryPath,
          tunInterface: process.platform === 'darwin' ? 'utun233' : 'Sayeban',
        });
        if (!ksRes.ok && ksRes.message) {
          this.warning = `Kill Switch داخلی فعال شد (فایروال سیستم نیازمند دسترسی مدیر است: ${ksRes.message})`;
        }
      }

      this.startedAt = Date.now();
      this._setStatus('running');
      this._startSafetyLoop();
      this.emit('connections');
      return this.statusInfo();
    } catch (err) {
      const rawMsg = `${err && err.message ? err.message : ''}\n${this.engineLogs.slice(-25).join('\n')}`;
      const ruleSetFailed = /initial rule-set|rule-set\[\d+\]/i.test(rawMsg);
      await this._cleanupFailedStart();
      if (ruleSetFailed && !runOpts.skipRemoteRules) {
        // Geo rule-sets could not be downloaded (blocked GitHub / proxy not ready yet): start without them.
        this._setStatus('stopped');
        const info = await this.start(state, { skipRemoteRules: true });
        this.warning = 'لیست‌های جغرافیایی (geosite/geoip ایران و تبلیغات) دانلود نشدند؛ برنامه با لیست داخلی اجرا شد. بعد از اتصال، از بخش «قوانین» گزینه به‌روزرسانی لیست‌ها را بزنید.';
        this.emit('state');
        return info;
      }
      const message = this._friendlyError(err && err.message ? err.message : String(err));
      this._setStatus('stopped', message);
      const error = new Error(message);
      error.userMessage = message;
      throw error;
    }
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
    this.engineLogs.push(line.slice(0, 1200));
    if (this.engineLogs.length > 600) this.engineLogs.splice(0, this.engineLogs.length - 600);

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

  async _cleanupFailedStart() {
    this.stopping = true;
    this._stopTimers();
    this._closeWs();
    const wasSystem = this.mode === 'system';
    if (wasSystem) {
      try {
        await disableSystemProxy(process.platform, this.backupFile, { force: false });
      } catch {
        // ignore
      }
    }
    const child = this.child;
    if (child) {
      await this._killChild(child);
    }
    this.child = null;
    this.pid = null;
    this._finishActive('closed');
    this.mode = null;
    this.apiPort = null;
    this.startedAt = null;
    this.speed = { down: 0, up: 0 };
    this.stopping = false;
  }

  async _waitForApi(timeoutMs) {
    const deadline = Date.now() + timeoutMs;
    let lastErr = null;
    while (Date.now() < deadline) {
      if (this.exitInfo) throw new Error('موتور پیش از آماده شدن متوقف شد.');
      try {
        await this._api('GET', '/proxies', null, 800);
        return;
      } catch (err) {
        lastErr = err;
        await sleep(180);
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
    this.safetyTimer = setInterval(async () => {
      if (this.status !== 'running' || this.stopping) return;
      this.tick += 1;
      try {
        const data = await this._api('GET', '/connections', null, 2500);
        if (data && Array.isArray(data.connections)) this._handleSnapshot(data);
      } catch {
        // engine API may be briefly unavailable while stopping
      }
      if (this.tick % 2 === 0) {
        await this._refreshProxies().catch(() => {});
      }
    }, 1600);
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
      await this._api('PUT', '/proxies/proxy', { name: target }, 3000);
      this.selectedTag = target;
      await this._refreshProxies().catch(() => {});
      this.emit('state');
    }
    return target;
  }

  async ping(state, onlyNodeId = null) {
    if (this.status !== 'running') throw new Error('برای تست پینگ ابتدا اتصال را روشن کنید.');
    const nodes = (state.nodes || []).filter((n) => n && n.outbound && (!onlyNodeId || n.id === onlyNodeId));
    if (!nodes.length) throw new Error('کانفیگی برای تست پینگ وجود ندارد.');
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
    await this._api('PUT', '/proxies/proxy', { name: target }, 3000);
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
    else if (targetId === 'tor') tag = 'tor';
    else if (targetId === 'psiphon') tag = 'psiphon';
    else if (targetId === 'dnstt') tag = 'dnstt';
    else if (targetId === 'i2p') tag = 'i2p';
    else if (targetId === 'icmp') tag = 'icmp';
    else if (targetId && targetId !== 'auto') tag = `node-${targetId}`;
    const url = (state.settings && state.settings.testUrl) || this.testUrl;
    const nRounds = Math.max(3, Math.min(8, Number(rounds) || 5));
    const samples = [];
    for (let i = 0; i < nRounds; i++) {
      try {
        const data = await this._api(
          'GET',
          `/proxies/${encodeURIComponent(tag)}/delay?url=${encodeURIComponent(url)}&timeout=4000`,
          null,
          5500,
        );
        const delay = Number(data && data.delay);
        samples.push(Number.isFinite(delay) && delay > 0 ? delay : null);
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

  async stop() {
    await disableOsKillSwitch(this.runtimeDir).catch(() => {});
    if (this.status === 'stopped' && !this.child) return this.statusInfo();
    this.stopping = true;
    this._stopTimers();
    this._closeWs();
    const wasSystem = this.mode === 'system';
    let warning = null;
    if (wasSystem) {
      try {
        const res = await disableSystemProxy(process.platform, this.backupFile, { force: true });
        if (!res.ok) warning = res.message;
      } catch (err) {
        warning = err.message;
      }
    }
    const child = this.child;
    if (child) await this._killChild(child);
    this.child = null;
    this.pid = null;
    this._finishActive('closed');
    this.status = 'stopped';
    this.error = null;
    this.warning = warning || null;
    this.mode = null;
    this.apiPort = null;
    this.secret = null;
    this.startedAt = null;
    this.speed = { down: 0, up: 0 };
    this.stopping = false;
    this.emit('state');
    return this.statusInfo();
  }

  async restart(state) {
    if (this.status !== 'running' && this.status !== 'starting') return false;
    await this.stop();
    await this.start(state);
    return true;
  }

  clearHistory() {
    this.history = [];
    this.recentClosedByKey.clear();
    this.clashHistoryById.clear();
    this.emit('history-cleared');
  }

  diagnostics() {
    return {
      binaryPath: this.binaryPath,
      binaryExists: fs.existsSync(this.binaryPath),
      platform: process.platform,
      arch: process.arch,
      status: this.status,
      error: this.error,
      engineLogs: this.engineLogs.slice(-100),
      processLookupError: this.processLookup.lastError,
      configPath: path.join(this.runtimeDir, 'config.json'),
    };
  }
}

module.exports = { EngineManager };
