'use strict';

const fs = require('fs');
const path = require('path');
const net = require('net');
const { EventEmitter } = require('events');
const { spawn, execFile } = require('child_process');
const { ensureDir, torBinaryPath } = require('./paths');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function checkPortFree(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.unref();
    srv.once('error', () => resolve(false));
    srv.listen(port, host, () => srv.close(() => resolve(true)));
  });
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


// torrc: backslashes are escapes inside quoted strings, so use forward slashes and quote only when needed.
function torPath(p) {
  const v = String(p).replace(/\\/g, '/');
  return /\s/.test(v) ? `"${v}"` : v;
}

function findPluggableTransports(binDir) {
  const dirs = [path.join(binDir, 'pluggable_transports'), path.join(binDir, '..', 'pluggable_transports')];
  const ext = process.platform === 'win32' ? '.exe' : '';
  const find = (...names) => {
    for (const d of dirs) {
      for (const n of names) {
        const p = path.join(d, n + ext);
        if (fs.existsSync(p)) return p;
      }
    }
    return null;
  };
  const lines = [];
  const obfs = find('lyrebird', 'obfs4proxy');
  if (obfs) lines.push(`ClientTransportPlugin obfs4,meek_lite,scramblesuit exec ${String(obfs).replace(/\\/g, '/')}`);
  const snow = find('snowflake-client');
  if (snow) lines.push(`ClientTransportPlugin snowflake exec ${String(snow).replace(/\\/g, '/')}`);
  return lines;
}

function findGeoIp(binDir) {
  const dirs = [path.join(binDir, 'data'), path.join(binDir, '..', 'data')];
  for (const d of dirs) {
    const v4 = path.join(d, 'geoip');
    if (fs.existsSync(v4)) {
      const v6 = path.join(d, 'geoip6');
      return { v4, v6: fs.existsSync(v6) ? v6 : null };
    }
  }
  return null;
}

class TorManager extends EventEmitter {
  constructor(opts) {
    super();
    this.dataDir = opts.dataDir;
    this.torDir = ensureDir(path.join(this.dataDir, 'tor'));
    this.torDataDir = ensureDir(path.join(this.torDir, 'data'));
    this.supervisor = opts.supervisor || null;
    this.child = null;
    this.status = 'stopped';
    this.bootstrapPct = 0;
    this.bootstrapSummary = '';
    this.socksPort = null;
    this.controlPort = null;
    this.error = null;
    this.logs = [];
    this.stopping = false;
    this.cookieAuthEnabled = true;
    this.cookieAuthFile = path.join(this.torDataDir, 'control_auth_cookie');
  }

  binaryPath() {
    return torBinaryPath();
  }

  binaryExists() {
    const p = this.binaryPath();
    return Boolean(p && fs.existsSync(p));
  }

  statusInfo() {
    const p = this.binaryPath();
    return {
      status: this.status,
      bootstrapPct: this.bootstrapPct,
      bootstrapSummary: this.bootstrapSummary,
      socksPort: this.socksPort,
      controlPort: this.controlPort,
      error: this.error,
      binaryPath: p,
      binaryExists: Boolean(p && fs.existsSync(p)),
      logs: this.logs.slice(-40),
    };
  }

  _emitState() {
    this.emit('state', this.statusInfo());
  }

  async start(torSettings = {}) {
    if (this.status === 'running' || this.status === 'bootstrapping') {
      return this.statusInfo();
    }
    const bin = this.binaryPath();
    if (!bin || !fs.existsSync(bin)) {
      const msg = 'باینری Tor نصب نیست. از دکمه «دانلود Tor» در همین بخش استفاده کنید (یا Tor Expert Bundle را دستی در resources/bin قرار دهید).';
      this.status = 'error';
      this.error = msg;
      this._emitState();
      throw new Error(msg);
    }

    this.stopping = false;
    this.error = null;
    this.bootstrapPct = 0;
    this.bootstrapSummary = 'Starting Tor daemon...';
    this.logs = [];
    this.status = 'bootstrapping';
    this._emitState();

    let socksPort = Number(torSettings.socksPort) || 9050;
    if (!(await checkPortFree(socksPort))) {
      socksPort = await findFreePort();
    }
    let controlPort = Number(torSettings.controlPort) || 9051;
    if (controlPort === socksPort || !(await checkPortFree(controlPort))) {
      controlPort = await findFreePort();
    }
    this.socksPort = socksPort;
    this.controlPort = controlPort;

    const torrcLines = [
      `SocksPort 127.0.0.1:${socksPort}`,
      `ControlPort 127.0.0.1:${controlPort}`,
      'CookieAuthentication 1',
      `CookieAuthFile ${torPath(this.cookieAuthFile)}`,
      `DataDirectory ${torPath(this.torDataDir)}`,
      'AvoidDiskWrites 1',
    ];
    const binDirForCfg = path.dirname(bin);
    const geo = findGeoIp(binDirForCfg);
    if (geo) {
      torrcLines.push(`GeoIPFile ${torPath(geo.v4)}`);
      if (geo.v6) torrcLines.push(`GeoIPv6File ${torPath(geo.v6)}`);
    }
    if (torSettings.exitCountries && String(torSettings.exitCountries).trim() && geo) {
      const codes = String(torSettings.exitCountries)
        .split(',')
        .map((c) => c.trim().replace(/[^a-zA-Z]/g, '').toLowerCase())
        .filter((c) => c.length === 2)
        .map((c) => `{${c}}`);
      if (codes.length) {
        torrcLines.push(`ExitNodes ${codes.join(',')}`);
        torrcLines.push('StrictNodes 1');
      }
    }
    if (torSettings.useBridges && torSettings.bridges && String(torSettings.bridges).trim()) {
      const ptLines = findPluggableTransports(binDirForCfg);
      const rawBridges = String(torSettings.bridges).split(/\r?\n/).map((b) => b.trim()).filter((b) => b && !b.startsWith('#'));
      const needsObfs = rawBridges.some((b) => /^(obfs4|meek_lite|scramblesuit)\s/i.test(b));
      const needsSnow = rawBridges.some((b) => /^snowflake\s/i.test(b));
      const hasObfs = ptLines.some((l) => /obfs4/.test(l));
      const hasSnow = ptLines.some((l) => /snowflake/.test(l));
      if (needsObfs && !hasObfs) {
        const msg = 'برای استفاده از پل‌های obfs4/meek باینری lyrebird یا obfs4proxy در پوشه pluggable_transports نصب نیست.';
        this.status = 'error';
        this.error = msg;
        this._emitState();
        throw new Error(msg);
      }
      if (needsSnow && !hasSnow) {
        const msg = 'برای استفاده از پل Snowflake باینری snowflake-client در پوشه pluggable_transports نصب نیست.';
        this.status = 'error';
        this.error = msg;
        this._emitState();
        throw new Error(msg);
      }
      torrcLines.push('UseBridges 1');
      torrcLines.push(...ptLines);
      for (const b of rawBridges) torrcLines.push(`Bridge ${b}`);
    }
    const torrcPath = path.join(this.torDir, 'torrc');
    fs.writeFileSync(torrcPath, `${torrcLines.join('\n')}\n`, 'utf8');

    const env = { ...process.env };
    const binDir = path.dirname(bin);
    if (process.platform === 'linux') {
      env.LD_LIBRARY_PATH = env.LD_LIBRARY_PATH ? `${binDir}:${env.LD_LIBRARY_PATH}` : binDir;
    } else if (process.platform === 'darwin') {
      env.DYLD_LIBRARY_PATH = env.DYLD_LIBRARY_PATH ? `${binDir}:${env.DYLD_LIBRARY_PATH}` : binDir;
    }

    const handleLines = (chunk) => {
      for (const raw of String(chunk || '').split(/\r?\n/)) {
        const line = raw.trim();
        if (!line) continue;
        this.logs.push(line.slice(0, 400));
        if (this.logs.length > 200) this.logs.shift();
        const m = line.match(/Bootstrapped (\d+)% \(([^)]+)\):\s*(.*)$/);
        if (m) {
          this.bootstrapPct = Number(m[1]);
          this.bootstrapSummary = m[3] || m[2] || '';
          if (this.bootstrapPct >= 100) {
            this.status = 'running';
          }
          this._emitState();
        } else if (/\[err\]/i.test(line)) {
          this.error = line;
          this._emitState();
        }
      }
    };

    const attachChild = (child) => {
      this.child = child;
      if (child.stdout) { child.stdout.setEncoding('utf8'); child.stdout.on('data', handleLines); }
      if (child.stderr) { child.stderr.setEncoding('utf8'); child.stderr.on('data', handleLines); }
      child.once('exit', (code) => {
        this.child = null;
        if (this.stopping) return;
        this.status = code === 0 ? 'stopped' : 'error';
        if (code !== 0 && !this.error) {
          this.error = `فرایند Tor متوقف شد (کد خروج ${code})`;
        }
        this._emitState();
      });
    };

    if (this.supervisor) {
      await this.supervisor.start('sidecar:tor', bin, ['-f', torrcPath], {
        group: 'sidecar:tor',
        engineId: 'tor',
        cwd: binDir,
        env,
        autoRestart: false,
        stopTimeoutMs: 1800,
        onSpawn: attachChild,
      });
    } else {
      const child = spawn(bin, ['-f', torrcPath], {
        cwd: binDir,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        env,
      });
      attachChild(child);
    }

    // Wait up to 60s (bridged networks often need extra handshake time)
    const timeoutMs = Math.max(15000, Math.min(120000, Number(torSettings.bootstrapTimeoutMs) || (torSettings.useBridges ? 60000 : 45000)));
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (!this.child) {
        throw new Error(this.error || 'اجرای Tor متوقف شد.');
      }
      if (this.status === 'running' && this.bootstrapPct >= 100) {
        return this.statusInfo();
      }
      await sleep(300);
    }
    const lastLog = this.logs.length ? ` (${this.logs[this.logs.length - 1].slice(0, 160)})` : '';
    await this.stop();
    throw new Error(`Tor در زمان مقرر به شبکه متصل نشد (در صورت فیلتر بودن، پل/Bridge اضافه کنید).${lastLog}`);
  }

  async newIdentity() {
    if (this.status !== 'running' || !this.controlPort) {
      throw new Error('Tor در حال اجرا نیست.');
    }
    return new Promise((resolve, reject) => {
      const s = net.connect(this.controlPort, '127.0.0.1');
      s.setTimeout(5000);
      let buf = '';
      let authCmd = 'AUTHENTICATE ""';
      if (this.cookieAuthEnabled && this.cookieAuthFile && fs.existsSync(this.cookieAuthFile)) {
        try {
          const hex = fs.readFileSync(this.cookieAuthFile).toString('hex');
          if (hex) authCmd = `AUTHENTICATE ${hex}`;
        } catch {}
      }
      s.once('connect', () => {
        s.write(`${authCmd}\r\nSIGNAL NEWNYM\r\nQUIT\r\n`);
      });
      s.on('data', (c) => { buf += c.toString('utf8'); });
      s.on('end', () => {
        if (/250 OK/i.test(buf)) resolve({ ok: true });
        else reject(new Error(buf.trim() || 'NewNym failed'));
      });
      s.on('timeout', () => { s.destroy(); reject(new Error('Tor ControlPort timeout')); });
      s.on('error', reject);
    });
  }

  async stop() {
    this.stopping = true;
    const child = this.child;
    this.child = null;
    if (this.supervisor) {
      await this.supervisor.stop('sidecar:tor', 1800).catch(() => {});
    } else if (child && child.exitCode === null) {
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
            setTimeout(finish, 400);
          }
        }, 1800);
      });
    }
    this.status = 'stopped';
    this.bootstrapPct = 0;
    this.bootstrapSummary = '';
    this.socksPort = null;
    this.controlPort = null;
    this.stopping = false;
    this._emitState();
    return this.statusInfo();
  }
}

module.exports = { TorManager };
