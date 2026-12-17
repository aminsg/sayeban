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
const { ensureDir } = require('./paths');
const { buildConfig } = require('./config');
const { recordOperatorSlaSample } = require('./circumvention-extra');
const { findFreePort } = require('./engine').findFreePort ? require('./engine') : { findFreePort: null };

let findFreePortFn = null;
try {
  // engine exports only class; re-implement locally
} catch {}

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
        if (result.download !== undefined) {
          r.download = result.download;
          r.upload = result.upload;
          if (result.decayRatio !== undefined) r.decayRatio = result.decayRatio;
          if (result.throttled !== undefined) r.throttled = Boolean(result.throttled);
          if (Array.isArray(result.speedCurve)) r.speedCurve = result.speedCurve;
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

  async _runTempEngine(node, fn, timeoutMs) {
    if (!fs.existsSync(this.binaryPath)) throw new Error('موتور داخلی پیدا نشد. ابتدا npm run engine:fetch را اجرا کنید.');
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
      const config = buildConfig(state, {
        runtimeDir: runtime,
        resourcesDir: this.resourcesDir,
        mixedPort,
        apiPort,
        apiSecret: secret,
        nodeTags: [`node-${node.id}`],
        selectedTag: `node-${node.id}`,
      });
      fs.writeFileSync(path.join(runtime, 'config.json'), JSON.stringify(config, null, 2), 'utf8');
      child = spawn(this.binaryPath, ['run', '-c', path.join(runtime, 'config.json')], {
        cwd: runtime, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env },
      });
      let ready = false;
      const deadline = Date.now() + Math.max(8000, timeoutMs * 2);
      while (Date.now() < deadline) {
        if (child.exitCode !== null) throw new Error('موتور تست پیش از آماده شدن متوقف شد.');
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
      if (!ready) throw new Error('موتور تست آماده نشد.');
      return await fn(mixedPort, timeoutMs);
    } finally {
      if (child) {
        try { child.kill('SIGTERM'); } catch {}
        await sleep(200);
        try { if (child.exitCode === null) child.kill('SIGKILL'); } catch {}
      }
      try { fs.rmSync(runtime, { recursive: true, force: true }); } catch {}
    }
  }

  async realDelayTest(node, testUrl, timeoutMs) {
    const url = testUrl || this.settings().testUrl || 'https://cp.cloudflare.com/generate_204';
    try {
      const res = await this._runTempEngine(node, async (port) => {
        const started = Date.now();
        const r = await this._proxyRequest(port, url, { method: 'GET', timeoutMs, maxBytes: 64 * 1024 });
        return { ms: Date.now() - started, status: r && r.status ? r.status : 200 };
      }, timeoutMs);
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
    const out = { download: null, upload: null, decayRatio: 0, throttled: false, speedCurve: [] };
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
    } catch {}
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
