'use strict';

/**
 * Maps a local source port (client side of a connection to the mixed inbound)
 * to the owning process. Used to fill process names for local-proxy/TUN logs
 * when sing-box does not provide them itself (for example mixed inbound).
 */

const fs = require('fs');
const { execFile } = require('child_process');

const CACHE_TTL = 1200;

class ProcessLookup {
  constructor() {
    this.cacheByPid = null;
    this.cacheAt = 0;
    this.macCache = new Map();
    this.refreshing = null;
    this.lastError = null;
  }

  invalidate() {
    this.cacheByPid = null;
    this.cacheAt = 0;
    this.macCache.clear();
  }

  async lookup(port, expectedRemotePort) {
    const p = Number(port);
    if (!Number.isInteger(p) || p <= 0) return null;
    try {
      if (process.platform === 'linux') return this.lookupLinux(p, expectedRemotePort);
      if (process.platform === 'win32') return await this.lookupWindows(p, expectedRemotePort);
      if (process.platform === 'darwin') return await this.lookupMac(p);
    } catch (err) {
      this.lastError = err.message;
    }
    return null;
  }

  /* ---------------- Linux ---------------- */

  readLinuxSockets() {
    const tcpEntries = [];
    for (const file of ['/proc/net/tcp', '/proc/net/tcp6']) {
      let text;
      try {
        text = fs.readFileSync(file, 'utf8');
      } catch {
        continue;
      }
      const lines = text.split('\n').slice(1);
      for (const line of lines) {
        const parts = line.trim().split(/\s+/);
        if (parts.length < 10) continue;
        const local = parts[1];
        const remote = parts[2];
        const state = parts[3];
        const inode = parts[9];
        const localPort = parseInt(local.split(':').pop(), 16);
        const remotePort = parseInt(remote.split(':').pop(), 16);
        if (!Number.isInteger(localPort)) continue;
        tcpEntries.push({ localPort, remotePort, state, inode });
      }
    }
    return tcpEntries;
  }

  buildLinuxCache() {
    if (this.cacheByPid && Date.now() - this.cacheAt < CACHE_TTL) return this.cacheByPid;
    if (this.refreshing) return this.refreshing;
    this.refreshing = new Promise((resolve) => {
      try {
        const entries = this.readLinuxSockets();
        const inodes = new Set(entries.map((e) => e.inode).filter((i) => i && i !== '0'));
        const inodeToProc = new Map();
        let pids = [];
        try {
          pids = fs.readdirSync('/proc').filter((d) => /^\d+$/.test(d));
        } catch {
          pids = [];
        }
        for (const pid of pids) {
          let fds;
          try {
            fds = fs.readdirSync(`/proc/${pid}/fd`);
          } catch {
            continue;
          }
          for (const fd of fds) {
            let target;
            try {
              target = fs.readlinkSync(`/proc/${pid}/fd/${fd}`);
            } catch {
              continue;
            }
            const m = target.match(/^socket:\[(\d+)\]$/);
            if (!m || !inodes.has(m[1])) continue;
            if (inodeToProc.has(m[1])) continue;
            let name = pid;
            let pathName = '';
            try {
              name = fs.readFileSync(`/proc/${pid}/comm`, 'utf8').trim() || String(pid);
              pathName = fs.readlinkSync(`/proc/${pid}/exe`);
              // Some runtimes (Go, Node, Chromium) expose a thread name such as "MainThread" as comm.
              const exeName = pathName ? pathName.split('/').pop() : '';
              if (exeName && (!name || name === 'MainThread' || /\s/.test(name) || name.startsWith('.'))) name = exeName;
            } catch {
              // process may have exited
            }
            inodeToProc.set(m[1], { pid: Number(pid), name, path: pathName });
          }
        }
        const byPort = new Map();
        for (const entry of entries) {
          if (entry.state !== '01' || entry.remotePort === 0) continue;
          const proc = inodeToProc.get(entry.inode);
          if (!proc) continue;
          if (!byPort.has(entry.localPort)) byPort.set(entry.localPort, []);
          byPort.get(entry.localPort).push({ ...proc, remotePort: entry.remotePort });
        }
        this.cacheByPid = byPort;
        this.cacheAt = Date.now();
      } catch (err) {
        this.lastError = err.message;
        this.cacheByPid = new Map();
        this.cacheAt = Date.now();
      } finally {
        this.refreshing = null;
        resolve(this.cacheByPid);
      }
    });
    return this.refreshing;
  }

  lookupLinux(port, expectedRemotePort) {
    const map = this.buildLinuxCache();
    if (map instanceof Promise) {
      return map.then((m) => this.pick(m, port, expectedRemotePort));
    }
    return this.pick(map, port, expectedRemotePort);
  }

  pick(map, port, expectedRemotePort) {
    const list = map.get(port);
    if (!list || !list.length) return null;
    let best = list[0];
    if (expectedRemotePort) {
      const exact = list.find((x) => x.remotePort === expectedRemotePort);
      if (exact) best = exact;
    }
    return { process: best.name, processPath: best.path || '', pid: best.pid };
  }

  /* ---------------- Windows ---------------- */

  run(file, args) {
    return new Promise((resolve) => {
      execFile(file, args, { timeout: 5000, windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (err, stdout) => {
        if (err) {
          this.lastError = err.message;
          resolve('');
          return;
        }
        resolve(String(stdout || ''));
      });
    });
  }

  async lookupWindows(port, expectedRemotePort) {
    let now = Date.now();
    if (this.cacheByPid && now - this.cacheAt < CACHE_TTL) return this.pick(this.cacheByPid, port, expectedRemotePort);
    if (this.refreshing) return (await this.refreshing), this.pick(this.cacheByPid || new Map(), port, expectedRemotePort);
    this.refreshing = (async () => {
      try {
        const out = await this.run('netstat', ['-ano', '-p', 'tcp']);
        const byPort = new Map();
        const pidSet = new Set();
        for (const line of out.split(/\r?\n/)) {
          const m = line.trim().match(/^TCP\s+(\S+):(\d+)\s+(\S+):(\d+)\s+ESTABLISHED\s+(\d+)$/i);
          if (!m) continue;
          const localPort = Number(m[2]);
          const remotePort = Number(m[4]);
          const pid = Number(m[5]);
          if (!Number.isInteger(localPort) || localPort <= 0) continue;
          if (!byPort.has(localPort)) byPort.set(localPort, []);
          byPort.get(localPort).push({ pid, remotePort });
          pidSet.add(pid);
        }
        let names = new Map();
        if (pidSet.size) {
          const taskOut = await this.run('tasklist', ['/FO', 'CSV', '/NH']);
          for (const line of taskOut.split(/\r?\n/)) {
            const cols = line.match(/"([^"]*)"/g);
            if (!cols || cols.length < 2) continue;
            const image = cols[0].replace(/"/g, '');
            const pid = Number(cols[1].replace(/"/g, ''));
            if (pid) names.set(pid, image);
          }
        }
        const result = new Map();
        for (const [localPort, list] of byPort.entries()) {
          const items = list.map((x) => ({ pid: x.pid, remotePort: x.remotePort, name: names.get(x.pid) || `PID ${x.pid}`, path: '' }));
          result.set(localPort, items);
        }
        this.cacheByPid = result;
        this.cacheAt = Date.now();
      } catch (err) {
        this.lastError = err.message;
        this.cacheByPid = new Map();
        this.cacheAt = Date.now();
      } finally {
        this.refreshing = null;
      }
    })();
    await this.refreshing;
    return this.pick(this.cacheByPid || new Map(), port, expectedRemotePort);
  }

  /* ---------------- macOS ---------------- */

  async lookupMac(port) {
    const cached = this.macCache.get(port);
    if (cached && Date.now() - cached.at < CACHE_TTL) return cached.value;
    const out = await this.run('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:ESTABLISHED', '-F', 'pcn']);
    let pid = 0;
    let name = '';
    for (const line of out.split(/\r?\n/)) {
      if (line.startsWith('p')) pid = Number(line.slice(1));
      if (line.startsWith('c')) name = line.slice(1);
    }
    const value = pid ? { pid, process: name || `PID ${pid}`, processPath: '' } : null;
    this.macCache.set(port, { at: Date.now(), value });
    return value;
  }
}

module.exports = { ProcessLookup };
