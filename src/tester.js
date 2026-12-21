'use strict';

const fs = require('fs');
const path = require('path');
const net = require('net');
const tls = require('tls');
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { EventEmitter } = require('events');
const { ensureDir, xrayBinaryPath, mihomoBinaryPath } = require('./paths');
const { buildConfig } = require('./config');
const { buildXrayConfig } = require('./xray-config');
const { buildMihomoConfig } = require('./mihomo-config');
const { recordOperatorSlaSample } = require('./circumvention-extra');

function freePort() {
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

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

function computeDecayMetrics(samples = []) {
  if (!Array.isArray(samples) || samples.length < 2) {
    return { curve: Array.isArray(samples) ? samples : [], peakBps: null, tailBps: null, decayRatio: 0, throttled: false };
  }
  const clean = samples.filter((s) => s && Number.isFinite(s.bps) && s.bps >= 0);
  if (clean.length < 2) {
    return { curve: clean, peakBps: clean[0] ? clean[0].bps : null, tailBps: clean[0] ? clean[0].bps : null, decayRatio: 0, throttled: false };
  }
  const peakBps = Math.max(...clean.map((s) => s.bps));
  const tailBps = clean[clean.length - 1].bps;
  const decayRatio = peakBps > 0 ? Math.max(0, Math.min(100, Math.round(((peakBps - tailBps) / peakBps) * 100))) : 0;
  const throttled = decayRatio >= 55 && tailBps < 350000;
  return { curve: clean, peakBps: Math.round(peakBps), tailBps: Math.round(tailBps), decayRatio, throttled };
}

class Tester extends EventEmitter {
  constructor(opts) {
    super();
    this.dataDir = opts.dataDir;
    this.resourcesDir = opts.resourcesDir;
    this.binaryPath = opts.binaryPath;
    this.xrayBinaryPath = opts.xrayBinaryPath || xrayBinaryPath();
    this.mihomoBinaryPath = opts.mihomoBinaryPath || mihomoBinaryPath();
    this.store = opts.store;
    this.engine = opts.engine;
    this.currentJob = null;
    this.settings = () => (this.store.get().settings || {});
  }

  _jobSnapshot() {
    const j = this.currentJob;
    if (!j) return null;
    return {
      id: j.id, type: j.type, total: j.total, done: j.done, running: j.running,
      canceled: j.canceled, startedAt: j.startedAt, finishedAt: j.finishedAt || null,
      ids: Array.isArray(j.ids) ? j.ids : Object.keys(j.results || {}),
      results: j.results,
    };
  }

  _emitJob() {
    this.emit('job', this._jobSnapshot());
  }

  cancelJob() {
    if (this.currentJob && this.currentJob.running) {
      this.currentJob.canceled = true;
      this._emitJob();
    }
  }

  async startJob({ type, ids, options = {} }) {
    if (this.currentJob && this.currentJob.running) throw new Error('در حال حاضر یک عملیات تست در حال اجراست.');
    const unique = Array.from(new Set(Array.isArray(ids) ? ids : [])).filter(Boolean);
    const job = {
      id: crypto.randomBytes(6).toString('hex'),
      type: type || 'tcp',
      total: unique.length,
      done: 0,
      running: true,
      canceled: false,
      startedAt: Date.now(),
      finishedAt: null,
      ids: unique,
      results: {},
      errors: [],
    };
    this.currentJob = job;
    this._emitJob();
    const workers = Math.max(1, Math.min(16, Number(options.workers || this.settings().testWorkers || 4)));
    const queue = [...unique];
    const timeoutMs = Math.max(1000, Number(options.timeoutMs || this.settings().testTimeoutMs || 5000));
    const runOne = async () => {
      while (true) {
        if (job.canceled) return;
        const id = queue.shift();
        if (id === undefined) return;
        const node = this.store.findNode(id);
        if (!node) {
          job.done += 1;
          this._emitJob();
          continue;
        }
        if (node.quarantine) {
          job.results[id] = { ok: false, error: 'کانفیگ در قرنطینه است' };
          job.done += 1;
          this._emitJob();
          continue;
        }
        let result;
        try {
          result = await this.testNode(job.type, node, { timeoutMs, ...options });
        } catch (err) {
          result = { ok: false, error: err && err.message ? err.message : String(err) };
        }
        const r = this.store.getResult(node.id);
        const now = Date.now();
        if (result.tcp !== undefined) { r.tcp = result.tcp; r.tcpAt = now; }
        if (result.realDelay !== undefined) { r.realDelay = result.realDelay; r.ok = result.ok; r.status = result.status || null; r.error = result.error || null; r.checkedAt = now; }
        if (result.download !== undefined || result.speedError !== undefined) {
          if (result.download !== undefined) r.download = result.download;
          if (result.upload !== undefined) r.upload = result.upload;
          if (result.decayRatio !== undefined) r.decayRatio = result.decayRatio;
          if (result.throttled !== undefined) r.throttled = Boolean(result.throttled);
          if (Array.isArray(result.speedCurve)) r.speedCurve = result.speedCurve;
          r.speedError = result.download != null && result.download > 0 ? null : (result.speedError || null);
          r.checkedAt = now;
        }
        if (result.jitter !== undefined) r.jitter = result.jitter;
        if (result.loss !== undefined) r.loss = result.loss;
        this.store.addHistorySample(node.id, {
          tcp: result.tcp, delay: result.realDelay, download: result.download, upload: result.upload,
          decayRatio: result.decayRatio, throttled: result.throttled,
          jitter: result.jitter, loss: result.loss, ok: result.ok,
        });
        const okSample = result.ok !== undefined ? Boolean(result.ok) : (result.tcp != null || (result.download != null && result.download > 0));
        recordOperatorSlaSample(this.store, null, {
          nodeId: node.id,
          subscriptionId: node.subscriptionId || null,
          ok: okSample,
          delayMs: result.realDelay != null ? result.realDelay : result.tcp,
          downBps: result.download || 0,
          throttled: Boolean(result.throttled),
        });
        job.results[id] = result;
        job.done += 1;
        this._emitJob();
      }
    };
    const pool = Array.from({ length: Math.min(workers, Math.max(1, unique.length)) }, () => runOne());
    await Promise.all(pool);
    job.running = false;
    job.finishedAt = Date.now();
    this.store.addEvent('test', `تست گروهی ${job.type} پایان یافت: ${job.done} مورد`, { ok: true, jobId: job.id });
    this.store.save();
    this._emitJob();
    return job;
  }

  async testNode(type, node, options) {
    const timeoutMs = options.timeoutMs || 5000;
    const result = { tcp: undefined, realDelay: undefined, download: undefined, upload: undefined, jitter: undefined, loss: undefined, ok: undefined, status: undefined, error: undefined };
    if (type === 'tcp' || type === 'full' || type === 'all') {
      const t = await this.tcpTest(node.host, node.port, timeoutMs);
      result.tcp = t.ms;
      if (!t.ok) result.tcpError = t.error;
    }
    if (type === 'real' || type === 'full' || type === 'all') {
      const rd = await this.realDelayTest(node, options.testUrl || this.settings().testUrl, timeoutMs);
      result.realDelay = rd.ms;
      result.ok = rd.ok;
      result.status = rd.status;
      result.error = rd.error;
    }
    if (type === 'speed' || type === 'full' || type === 'all') {
      const sp = await this.speedTest(node, options);
      result.download = sp.download;
      result.upload = sp.upload;
      if (sp.speedError) result.speedError = sp.speedError;
      else if (sp.download == null) result.speedError = 'تست سرعت پاسخی دریافت نکرد';
      if (sp.decayRatio !== undefined) result.decayRatio = sp.decayRatio;
      if (sp.throttled !== undefined) result.throttled = sp.throttled;
      if (sp.speedCurve) result.speedCurve = sp.speedCurve;
    }
    // cleanup undefined
    for (const k of Object.keys(result)) if (result[k] === undefined) delete result[k];
    if (result.realDelay !== undefined) {
      result.ok = result.ok === undefined ? (result.realDelay !== null && result.realDelay !== undefined) : result.ok;
    } else {
      delete result.ok;
    }
    return result;
  }

  async tcpTest(host, port, timeoutMs) {
    const started = Date.now();
    return new Promise((resolve) => {
      const socket = new net.Socket();
      let done = false;
      const finish = (ok, error) => {
        if (done) return;
        done = true;
        try { socket.destroy(); } catch {}
        resolve({ ok, ms: ok ? Date.now() - started : null, error: error || null });
      };
      socket.setTimeout(timeoutMs);
      socket.once('connect', () => finish(true));
      socket.once('timeout', () => finish(false, 'زمان اتصال TCP تمام شد'));
      socket.once('error', (err) => finish(false, err.message));
      try {
        socket.connect(Number(port), String(host));
      } catch (err) {
        finish(false, err.message);
      }
    });
  }

  async tcpTlsTest(host, port, sni = '', timeoutMs = 4000) {
    const started = Date.now();
    return new Promise((resolve) => {
      let socket;
      let tlsSock;
      let done = false;
      const finish = (res) => {
        if (done) return;
        done = true;
        try { if (tlsSock) tlsSock.destroy(); } catch {}
        try { if (socket) socket.destroy(); } catch {}
        resolve(res);
      };
      try {
        socket = net.connect(Number(port), String(host));
      } catch (err) {
        return finish({ ok: false, tcpMs: null, tlsMs: null, tlsVersion: null, error: err.message });
      }
      socket.setTimeout(timeoutMs);
      socket.once('timeout', () => finish({ ok: false, tcpMs: null, tlsMs: null, tlsVersion: null, error: 'زمان اتصال TCP تمام شد' }));
      socket.once('error', (err) => finish({ ok: false, tcpMs: null, tlsMs: null, tlsVersion: null, error: err.message }));
      socket.once('connect', () => {
        const tcpMs = Date.now() - started;
        if (!sni) {
          return finish({ ok: true, tcpMs, tlsMs: null, tlsVersion: null, error: null });
        }
        tlsSock = tls.connect({ socket, servername: String(sni), rejectUnauthorized: false });
        tlsSock.setTimeout(timeoutMs);
        tlsSock.once('secureConnect', () => {
          const ver = tlsSock.getProtocol ? tlsSock.getProtocol() : 'TLS';
          finish({ ok: true, tcpMs, tlsMs: Date.now() - started, tlsVersion: ver, error: null });
        });
        tlsSock.once('error', () => finish({ ok: true, tcpMs, tlsMs: null, tlsVersion: 'TCP', error: null }));
        tlsSock.once('timeout', () => finish({ ok: true, tcpMs, tlsMs: null, tlsVersion: 'TCP', error: null }));
      });
    });
  }

  _pickAvailableCore(preferred = '') {
    const order = [];
    const pref = ['sing-box', 'xray', 'mihomo'].includes(preferred) ? preferred : (this.settings().coreType || 'sing-box');
    order.push(pref, 'sing-box', 'xray', 'mihomo');
    const seen = new Set();
    for (const c of order) {
      if (seen.has(c)) continue;
      seen.add(c);
      if (c === 'sing-box' && this.binaryPath && fs.existsSync(this.binaryPath)) return { core: 'sing-box', bin: this.binaryPath };
      if (c === 'xray' && this.xrayBinaryPath && fs.existsSync(this.xrayBinaryPath)) return { core: 'xray', bin: this.xrayBinaryPath };
      if (c === 'mihomo' && this.mihomoBinaryPath && fs.existsSync(this.mihomoBinaryPath)) return { core: 'mihomo', bin: this.mihomoBinaryPath };
    }
    return null;
  }

  async offlineTestNode(node, options = {}) {
    const timeoutMs = Math.max(1500, Number(options.timeoutMs || this.settings().testTimeoutMs || 5000));
    const ob = node.outbound || {};
    const sni = (ob.tls && ob.tls.enabled && (ob.tls.server_name || node.host)) || '';
    const tcpRes = await this.tcpTlsTest(node.host, node.port, sni, timeoutMs);
    const out = {
      nodeId: node.id,
      tcp: tcpRes.tcpMs,
      tlsMs: tcpRes.tlsMs,
      tlsVersion: tcpRes.tlsVersion,
      realDelay: null,
      ok: tcpRes.ok,
      coreUsed: 'tcp-tls',
      mode: 'offline',
      error: tcpRes.error,
    };
    const coreInfo = this._pickAvailableCore(options.coreType || '');
    if (tcpRes.ok && coreInfo && options.realDelay !== false) {
      const rd = await this.realDelayTest(node, options.testUrl || this.settings().testUrl, timeoutMs, coreInfo.core);
      out.realDelay = rd.ms;
      out.ok = rd.ok;
      out.status = rd.status;
      out.coreUsed = coreInfo.core;
      out.error = rd.error || out.error;
    }
    return out;
  }

  async _runTempEngine(node, fn, timeoutMs, preferredCore = '') {
    const picked = this._pickAvailableCore(preferredCore);
    if (!picked) throw new Error('هیچ هسته داخلی (sing-box / Xray / Mihomo) پیدا نشد. تست TCP/TLS بدون هسته همچنان فعال است.');
    const baseDir = ensureDir(path.join(this.dataDir, 'test-runtime'));
    const runtime = fs.mkdtempSync(path.join(baseDir, 'run-'));
    let child = null;
    try {
      const mixedPort = await freePort();
      const apiPort = await freePort();
      const secret = crypto.randomBytes(8).toString('hex');
      const settings = {
        ...this.settings(),
        mode: 'local',
        coreType: picked.core,
        localPort: mixedPort,
        allowLan: false,
        authEnabled: false,
        authUser: '',
        authPass: '',
        testUrl: this.settings().testUrl || 'https://cp.cloudflare.com/generate_204',
      };
      const state = {
        nodes: [node],
        selected: node.id,
        routingMode: 'global',
        settings,
        rules: { iranDirect: false, adBlock: false, directDomains: [], proxyDomains: [], blockDomains: [], appRules: [] },
      };
      let spawnArgs;
      let spawnEnv = { ...process.env };
      if (picked.core === 'xray') {
        const built = buildXrayConfig(state, {
          resourcesDir: this.resourcesDir,
          mixedPort,
          selectedTag: `node-${node.id}`,
        });
        const cfgFile = path.join(runtime, 'xray-config.json');
        fs.writeFileSync(cfgFile, JSON.stringify(built.config, null, 2), 'utf8');
        spawnArgs = ['run', '-c', cfgFile];
        spawnEnv.XRAY_LOCATION_ASSET = path.join(this.resourcesDir, 'rules');
      } else if (picked.core === 'mihomo') {
        const built = buildMihomoConfig(state, {
          resourcesDir: this.resourcesDir,
          mixedPort,
          apiPort,
          apiSecret: secret,
          selectedTag: `node-${node.id}`,
        });
        const cfgFile = path.join(runtime, 'mihomo-config.yaml');
        fs.writeFileSync(cfgFile, built.yaml, 'utf8');
        spawnArgs = ['-d', runtime, '-f', cfgFile];
      } else {
        const config = buildConfig(state, {
          runtimeDir: runtime,
          resourcesDir: this.resourcesDir,
          mixedPort,
          apiPort,
          apiSecret: secret,
          nodeTags: [`node-${node.id}`],
          selectedTag: `node-${node.id}`,
          skipRemoteRuleSets: true,
        });
        const cfgFile = path.join(runtime, 'config.json');
        fs.writeFileSync(cfgFile, JSON.stringify(config, null, 2), 'utf8');
        spawnArgs = ['run', '-c', cfgFile];
      }
      child = spawn(picked.bin, spawnArgs, {
        cwd: runtime, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: spawnEnv,
      });
      let ready = false;
      const deadline = Date.now() + Math.max(8000, timeoutMs * 2);
      while (Date.now() < deadline) {
        if (child.exitCode !== null) throw new Error(`موتور تست (${picked.core}) پیش از آماده شدن متوقف شد.`);
        try {
          await new Promise((resolve, reject) => {
            const s = net.connect(mixedPort, '127.0.0.1', () => { s.end(); resolve(); });
            s.on('error', reject);
            s.setTimeout(500, () => { s.destroy(); reject(new Error('timeout')); });
          });
          ready = true;
          break;
        } catch {}
        await sleep(200);
      }
      if (!ready) throw new Error(`موتور تست (${picked.core}) آماده نشد.`);
      return await fn(mixedPort, timeoutMs, picked.core);
    } finally {
      if (child) {
        try { child.kill('SIGTERM'); } catch {}
        await sleep(200);
        try { if (child.exitCode === null) child.kill('SIGKILL'); } catch {}
      }
      try { fs.rmSync(runtime, { recursive: true, force: true }); } catch {}
    }
  }

  async realDelayTest(node, testUrl, timeoutMs, preferredCore = '') {
    const url = testUrl || this.settings().testUrl || 'https://cp.cloudflare.com/generate_204';
    try {
      const res = await this._runTempEngine(node, async (port) => {
        const started = Date.now();
        const r = await this._proxyRequest(port, url, { method: 'GET', timeoutMs, maxBytes: 64 * 1024 });
        return { ms: Date.now() - started, status: r && r.status ? r.status : 200 };
      }, timeoutMs, preferredCore);
      const ok = res.status >= 200 && res.status < 400;
      return { ms: res.ms, ok, status: res.status, error: ok ? null : `HTTP ${res.status}` };
    } catch (err) {
      return { ms: null, ok: false, status: null, error: err && err.message ? err.message : String(err) };
    }
  }

  async speedTest(node, options) {
    const timeoutMs = Math.max(10000, Number(options.timeoutMs || this.settings().testTimeoutMs || 5000) * 4);
    const bytes = Number(options.bytes || this.settings().speedBytes || 5000000);
    const downUrl = (this.settings().speedUrl || 'https://speed.cloudflare.com/__down?bytes=') + String(bytes);
    const upUrl = this.settings().uploadUrl || 'https://speed.cloudflare.com/__up';
    const out = { download: null, upload: null, decayRatio: 0, throttled: false, speedCurve: [], speedError: null };
    try {
      const down = await this._runTempEngine(node, async (port) => {
        const started = Date.now();
        let lastTickMs = started;
        let lastTickBytes = 0;
        const curve = [];
        const r = await this._proxyRequest(port, downUrl, {
          method: 'GET',
          timeoutMs,
          maxBytes: bytes + 1024,
          onProgress: (totalBytes) => {
            const now = Date.now();
            const dt = now - lastTickMs;
            if (dt >= 900) {
              const delta = Math.max(0, totalBytes - lastTickBytes);
              curve.push({ sec: Number(((now - started) / 1000).toFixed(1)), bps: Math.round((delta * 8 * 1000) / dt) });
              lastTickMs = now;
              lastTickBytes = totalBytes;
            }
          },
        });
        const elapsed = Math.max(1, Date.now() - started);
        const bps = (r.bytes * 8 * 1000) / elapsed;
        if (curve.length < 2 && elapsed >= 400) {
          curve.push({ sec: Number((elapsed / 1000).toFixed(1)), bps: Math.round(bps) });
        }
        return { bytes: r.bytes, ms: elapsed, bps, decay: computeDecayMetrics(curve) };
      }, timeoutMs);
      out.download = down.bps;
      if (down.decay) {
        out.decayRatio = down.decay.decayRatio;
        out.throttled = down.decay.throttled;
        out.speedCurve = down.decay.curve;
      }
    } catch (err) {
      out.speedError = (err && err.message) ? String(err.message).slice(0, 160) : 'خطای تست دانلود';
    }
    try {
      const up = await this._runTempEngine(node, async (port) => {
        const body = Buffer.alloc(Math.min(bytes, 2 * 1024 * 1024), 0x61);
        const started = Date.now();
        const r = await this._proxyRequest(port, upUrl, { method: 'POST', timeoutMs, body, maxBytes: 64 * 1024 });
        const elapsed = Math.max(1, Date.now() - started);
        const bps = (body.length * 8 * 1000) / elapsed;
        return { bytes: r.bytes, ms: elapsed, bps };
      }, timeoutMs);
      out.upload = up.bps;
    } catch {}
    if (!out.speedError && out.download != null) delete out.speedError;
    return out;
  }

  async _proxyRequest(port, url, { method = 'GET', timeoutMs = 10000, maxBytes = 64 * 1024, body = null, onProgress = null }) {
    const u = new URL(url);
    const isHttps = u.protocol === 'https:';
    const targetHost = u.hostname;
    const targetPort = Number(u.port) || (isHttps ? 443 : 80);
    const path = u.pathname + u.search;
    if (!isHttps) {
      return await new Promise((resolve, reject) => {
        const req = http.request({
          host: '127.0.0.1', port, method, path, headers: { Host: targetHost, 'User-Agent': 'Sayeban/1.0' }, timeout: timeoutMs,
        }, (res) => {
          let bytes = 0;
          res.on('data', (c) => {
            bytes += c.length;
            if (onProgress) onProgress(bytes);
            if (bytes > maxBytes) req.destroy();
          });
          res.on('end', () => resolve({ status: res.statusCode, bytes }));
          res.on('error', (e) => reject(e));
        });
        req.on('timeout', () => { req.destroy(new Error('timeout')); });
        req.on('error', reject);
        if (body) req.write(body);
        req.end();
      });
    }
    // HTTPS via CONNECT
    const socket = net.connect(port, '127.0.0.1');
    socket.setTimeout(timeoutMs);
    await new Promise((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('error', reject);
      socket.once('timeout', () => reject(new Error('proxy connect timeout')));
    });
    socket.write(`CONNECT ${targetHost}:${targetPort} HTTP/1.1\r\nHost: ${targetHost}:${targetPort}\r\n\r\n`);
    let buf = '';
    await new Promise((resolve, reject) => {
      const onData = (chunk) => {
        buf += chunk.toString('latin1');
        if (buf.indexOf('\r\n\r\n') >= 0) {
          socket.off('data', onData);
          const head = buf.slice(0, buf.indexOf('\r\n\r\n'));
          if (!/^HTTP\/1\.[01]\s+200/.test(head)) reject(new Error(`CONNECT failed: ${head.split('\r\n')[0]}`));
          else resolve();
        }
      };
      socket.on('data', onData);
      socket.on('error', reject);
      socket.on('timeout', () => reject(new Error('CONNECT timeout')));
    });
    const tlsSock = tls.connect({ socket, servername: targetHost, rejectUnauthorized: false });
    await new Promise((resolve, reject) => {
      tlsSock.once('secureConnect', resolve);
      tlsSock.once('error', reject);
      tlsSock.setTimeout(timeoutMs, () => reject(new Error('TLS timeout')));
    });
    return await new Promise((resolve, reject) => {
      const req = https.request({
        host: targetHost, port: targetPort, path, method, headers: { Host: targetHost, 'User-Agent': 'Sayeban/1.0' },
        createConnection: () => tlsSock, agent: false, timeout: timeoutMs,
      }, (res) => {
        let bytes = 0;
        res.on('data', (c) => {
          bytes += c.length;
          if (onProgress) onProgress(bytes);
          if (bytes > maxBytes) req.destroy();
        });
        res.on('end', () => resolve({ status: res.statusCode, bytes }));
        res.on('error', (e) => reject(e));
      });
      req.on('timeout', () => { req.destroy(new Error('timeout')); });
      req.on('error', reject);
      if (body) req.write(body);
      req.end();
    });
  }
}

module.exports = { Tester, computeDecayMetrics };
