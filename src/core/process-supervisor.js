'use strict';

const { spawn, execFile } = require('child_process');
const { EventEmitter } = require('events');
const { redactSecrets } = require('../security/secret-vault');

/**
 * Central Process Supervisor for external engines and sidecars.
 * Handles duplicate prevention, bounded log buffering, crash detection,
 * controlled restart backoff, timeouts, and graceful shutdown.
 */
function computeBackoffMs(attempt, baseMs = 800, maxMs = 15000, jitterRatio = 0.2) {
  const safeAttempt = Math.max(1, Number(attempt) || 1);
  const exp = Math.min(maxMs, baseMs * (2 ** (safeAttempt - 1)));
  const jitter = exp * jitterRatio * (Math.random() * 2 - 1);
  return Math.max(100, Math.round(exp + jitter));
}

class ProcessSupervisor extends EventEmitter {
  constructor({ maxLogsPerProc = 200, maxRestartAttempts = 3, crashWindowMs = 60000 } = {}) {
    super();
    this.maxLogsPerProc = maxLogsPerProc;
    this.maxRestartAttempts = maxRestartAttempts;
    this.crashWindowMs = crashWindowMs;
    this.procs = new Map();
    this.healthChecks = new Map();
    this.shuttingDown = false;
  }

  registerHealthCheck(id, checkFn) {
    if (typeof checkFn === 'function') this.healthChecks.set(id, checkFn);
    else this.healthChecks.delete(id);
  }

  async checkHealth(id) {
    const rec = this.procs.get(id);
    if (!rec) return { id, status: 'missing', healthy: false, reason: 'not_registered' };
    const pidAlive = Boolean(rec.child && rec.child.exitCode === null);
    const fn = this.healthChecks.get(id);
    if (!fn) {
      rec.healthStatus = pidAlive ? 'unknown' : 'unhealthy';
      rec.lastHealthCheckAt = Date.now();
      return { id, status: rec.healthStatus, healthy: pidAlive, pidAlive, source: 'pid_only' };
    }
    try {
      const res = await fn(rec);
      const healthy = typeof res === 'boolean' ? res : Boolean(res && res.ok);
      rec.healthStatus = healthy ? 'healthy' : 'unhealthy';
      rec.lastHealthCheckAt = Date.now();
      return {
        id,
        status: rec.healthStatus,
        healthy,
        pidAlive,
        source: 'probe',
        detail: typeof res === 'object' && res ? (res.detail || null) : null,
      };
    } catch (err) {
      rec.healthStatus = 'unhealthy';
      rec.lastHealthCheckAt = Date.now();
      return { id, status: 'unhealthy', healthy: false, pidAlive, source: 'probe', detail: err.message };
    }
  }

  get(id) {
    const rec = this.procs.get(id);
    if (!rec) return null;
    return {
      id: rec.id,
      engineId: rec.engineId || rec.id,
      group: rec.group,
      pid: rec.child ? rec.child.pid : (rec.lastPid || null),
      status: rec.status,
      startedAt: rec.startedAt,
      uptimeMs: rec.status === 'running' ? Math.max(0, Date.now() - (rec.startedAt || Date.now())) : 0,
      exitCode: rec.exitCode,
      exitSignal: rec.exitSignal || null,
      restarts: rec.restarts,
      crashCount: Array.isArray(rec.crashTimestamps) ? rec.crashTimestamps.length : 0,
      circuitOpen: Boolean(rec.circuitOpen),
      healthStatus: rec.healthStatus || 'unknown',
      lastHealthCheckAt: rec.lastHealthCheckAt || null,
      lastError: rec.lastError,
      logs: rec.logs.slice(-40),
    };
  }

  getStats() {
    const list = this.list();
    return {
      total: list.length,
      running: list.filter((p) => p.status === 'running').length,
      crashed: list.filter((p) => p.status === 'crashed').length,
      circuitOpenCount: list.filter((p) => p.circuitOpen).length,
      unhealthyCount: list.filter((p) => p.healthStatus === 'unhealthy').length,
    };
  }

  list() {
    return Array.from(this.procs.keys()).map((id) => this.get(id));
  }

  _pushLog(rec, line) {
    const raw = String(line || '').trim().slice(0, 400);
    if (!raw) return;
    const masked = String(redactSecrets(raw))
      .replace(/((?:password|passwd|token|secret|apiKey|privateKey|authorization)\s*[:=]\s*)(\S+)/gi, '$1[REDACTED]');
    rec.logs.push(masked);
    if (rec.logs.length > this.maxLogsPerProc) {
      rec.logs.splice(0, rec.logs.length - this.maxLogsPerProc);
    }
    this.emit('log', { id: rec.id, line: masked, timestamp: Date.now() });
  }

  /**
   * Spawn a supervised child process.
   * Stops any existing process sharing the same id or exclusive group first.
   */
  async start(id, binaryPath, args = [], opts = {}) {
    if (this.shuttingDown) {
      throw new Error('Supervisor در حال خاموش شدن است.');
    }
    const group = opts.group || null;
    if (this.procs.has(id)) {
      await this.stop(id);
    }
    if (group) {
      for (const [otherId, rec] of this.procs.entries()) {
        if (otherId !== id && rec.group === group && (rec.status === 'running' || rec.status === 'starting')) {
          await this.stop(otherId);
        }
      }
    }

    const rec = {
      id,
      engineId: opts.engineId || id,
      group,
      binaryPath,
      args: Array.isArray(args) ? args.slice() : [],
      child: null,
      lastPid: null,
      status: 'starting',
      startedAt: Date.now(),
      exitCode: null,
      exitSignal: null,
      restarts: 0,
      crashTimestamps: [],
      circuitOpen: false,
      healthStatus: 'unknown',
      lastHealthCheckAt: null,
      lastError: null,
      logs: [],
      stopping: false,
      env: opts.env || process.env,
      cwd: opts.cwd || undefined,
      autoRestart: Boolean(opts.autoRestart),
      onSpawn: typeof opts.onSpawn === 'function' ? opts.onSpawn : null,
      onExit: typeof opts.onExit === 'function' ? opts.onExit : null,
      onError: typeof opts.onError === 'function' ? opts.onError : null,
      stopTimeoutMs: Number.isFinite(opts.stopTimeoutMs) ? opts.stopTimeoutMs : 2200,
    };
    if (typeof opts.healthCheck === 'function') {
      this.registerHealthCheck(id, opts.healthCheck);
    }
    this.procs.set(id, rec);

    const launch = () => new Promise((resolve, reject) => {
      let settled = false;
      let child;
      try {
        child = spawn(rec.binaryPath, rec.args, {
          cwd: rec.cwd,
          env: rec.env,
          windowsHide: true,
          shell: false,
          stdio: ['ignore', 'pipe', 'pipe'],
        });
      } catch (err) {
        rec.status = 'error';
        rec.lastError = String(redactSecrets(err.message || String(err)));
        if (rec.onError) {
          try { rec.onError(err, rec); } catch {}
        }
        return reject(err);
      }

      rec.child = child;
      rec.lastPid = child.pid || null;
      rec.status = 'running';
      rec.exitCode = null;
      rec.exitSignal = null;
      this.emit('state', this.get(id));

      if (rec.onSpawn) {
        try { rec.onSpawn(child, rec); } catch {}
      }

      const onData = (chunk) => {
        for (const l of String(chunk || '').split(/\r?\n/)) {
          this._pushLog(rec, l);
        }
      };
      if (child.stdout) { child.stdout.setEncoding('utf8'); child.stdout.on('data', onData); }
      if (child.stderr) { child.stderr.setEncoding('utf8'); child.stderr.on('data', onData); }

      child.once('error', (err) => {
        rec.lastError = String(redactSecrets(err.message || String(err)));
        rec.status = 'error';
        this.emit('state', this.get(id));
        if (rec.onError) {
          try { rec.onError(err, rec); } catch {}
        }
        if (!settled) { settled = true; reject(err); }
      });

      child.once('exit', (code, signal) => {
        rec.child = null;
        rec.exitCode = code;
        rec.exitSignal = signal || null;
        if (rec.stopping || this.shuttingDown) {
          rec.status = 'stopped';
          this.emit('state', this.get(id));
          if (rec.onExit) {
            try { rec.onExit(code, signal, rec); } catch {}
          }
          return;
        }
        rec.status = code === 0 ? 'stopped' : 'crashed';
        const now = Date.now();
        if (code !== 0) {
          rec.crashTimestamps = [...rec.crashTimestamps.filter((ts) => now - ts <= this.crashWindowMs), now];
          if (!rec.lastError) {
            rec.lastError = `Process exited with code ${code}`;
          }
          if (rec.crashTimestamps.length >= this.maxRestartAttempts) {
            rec.circuitOpen = true;
            this.emit('circuit_open', { id: rec.id, crashCount: rec.crashTimestamps.length, timestamp: now });
          }
        }
        this.emit('crash', { id: rec.id, engineId: rec.engineId, code, signal: signal || null, lastError: rec.lastError, circuitOpen: rec.circuitOpen, timestamp: now });
        this.emit('state', this.get(id));
        if (rec.onExit) {
          try { rec.onExit(code, signal, rec); } catch {}
        }
        if (rec.autoRestart && !rec.circuitOpen && rec.restarts < this.maxRestartAttempts && !this.shuttingDown) {
          rec.restarts += 1;
          const backoff = computeBackoffMs(rec.restarts);
          setTimeout(() => {
            if (!rec.stopping && !this.shuttingDown && !rec.circuitOpen) {
              launch().catch(() => {});
            }
          }, backoff);
        }
      });

      // Allow spawn failure to fire synchronously/next tick
      setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(this.get(id));
        }
      }, 60);
    });

    return launch();
  }

  /**
   * Register an externally spawned child process (e.g., stdin-piped SSH job)
   * so it receives PID tracking, redacted log buffering, crash events, and stopAll cleanup.
   */
  attachExternal(id, child, opts = {}) {
    if (!child) return null;
    const rec = {
      id,
      engineId: opts.engineId || id,
      group: opts.group || null,
      binaryPath: opts.binaryPath || id,
      args: Array.isArray(opts.args) ? opts.args.slice() : [],
      child,
      lastPid: child.pid || null,
      status: 'running',
      startedAt: Date.now(),
      exitCode: null,
      exitSignal: null,
      restarts: 0,
      lastError: null,
      logs: [],
      stopping: false,
      env: process.env,
      cwd: undefined,
      autoRestart: false,
      stopTimeoutMs: Number.isFinite(opts.stopTimeoutMs) ? opts.stopTimeoutMs : 2000,
    };
    this.procs.set(id, rec);
    this.emit('state', this.get(id));

    const onData = (chunk) => {
      for (const l of String(chunk || '').split(/\r?\n/)) {
        this._pushLog(rec, l);
      }
    };
    if (child.stdout) child.stdout.on('data', onData);
    if (child.stderr) child.stderr.on('data', onData);

    child.once('error', (err) => {
      rec.lastError = String(redactSecrets(err.message || String(err)));
      rec.status = 'error';
      this.emit('state', this.get(id));
    });
    child.once('exit', (code, signal) => {
      rec.child = null;
      rec.exitCode = code;
      rec.exitSignal = signal || null;
      rec.status = rec.stopping || this.shuttingDown || code === 0 ? 'stopped' : 'crashed';
      if (rec.status === 'crashed' && !rec.lastError) {
        rec.lastError = `Process exited with code ${code}`;
      }
      if (rec.status === 'crashed') {
        this.emit('crash', { id: rec.id, engineId: rec.engineId, code, signal: signal || null, lastError: rec.lastError, timestamp: Date.now() });
      }
      this.emit('state', this.get(id));
    });
    return this.get(id);
  }

  async stop(id, timeoutMs = null) {
    const rec = this.procs.get(id);
    if (!rec) return false;
    rec.stopping = true;
    const waitMs = Number.isFinite(timeoutMs) ? timeoutMs : (rec.stopTimeoutMs || 2200);
    const child = rec.child;
    rec.child = null;
    if (child && child.exitCode === null) {
      await new Promise((resolve) => {
        let done = false;
        const finish = () => { if (!done) { done = true; resolve(); } };
        child.once('exit', finish);
        try { child.kill('SIGTERM'); } catch { finish(); return; }
        setTimeout(() => {
          if (done) return;
          if (process.platform === 'win32' && child.pid) {
            execFile('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, () => finish());
          } else {
            try { child.kill('SIGKILL'); } catch {}
            setTimeout(finish, 250);
          }
        }, waitMs);
      });
    }
    rec.status = 'stopped';
    this.emit('state', this.get(id));
    return true;
  }

  async stopAll() {
    this.shuttingDown = true;
    const ids = Array.from(this.procs.keys());
    await Promise.all(ids.map((id) => this.stop(id)));
    this.shuttingDown = false;
  }
}

module.exports = { ProcessSupervisor, computeBackoffMs };
