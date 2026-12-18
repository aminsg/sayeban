'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const net = require('net');
const dns = require('dns');
const { EventEmitter } = require('events');
const { enableSystemProxy, disableSystemProxy } = require('./system-proxy');

const DPI_PRESETS = {
  balanced: {
    id: 'balanced',
    labelFa: 'متعادل (پیشنهادی)',
    labelEn: 'Balanced (Recommended)',
    firstSplit: 2,
    chunkSize: 5,
    delayMs: 2,
  },
  aggressive: {
    id: 'aggressive',
    labelFa: 'تهاجمی (برای DPI قوی)',
    labelEn: 'Aggressive',
    firstSplit: 1,
    chunkSize: 3,
    delayMs: 4,
  },
  ultra_split: {
    id: 'ultra_split',
    labelFa: 'تکه‌تکه حداکثری (۱ بایتی)',
    labelEn: 'Ultra Split (1-byte)',
    firstSplit: 1,
    chunkSize: 1,
    delayMs: 3,
  },
};

const DOH_ENDPOINTS = {
  '1.1.1.1': { host: '1.1.1.1', port: 443, path: '/dns-query', servername: 'cloudflare-dns.com' },
  '8.8.8.8': { host: '8.8.8.8', port: 443, path: '/resolve', servername: 'dns.google' },
  '9.9.9.9': { host: '9.9.9.9', port: 5053, path: '/dns-query', servername: 'dns.quad9.net' },
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseAuthority(raw, defaultPort = 443) {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (s.startsWith('[')) {
    const m = s.match(/^\[([^\]]+)\](?::(\d+))?$/);
    if (!m) return null;
    const port = Number(m[2] || defaultPort);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
    return { host: m[1], port };
  }
  const idx = s.lastIndexOf(':');
  if (idx > 0) {
    const host = s.slice(0, idx).trim();
    const port = Number(s.slice(idx + 1).trim());
    if (!host || !Number.isInteger(port) || port < 1 || port > 65535) return null;
    return { host, port };
  }
  return { host: s, port: defaultPort };
}

function sliceBufferWithPlan(buf, { firstSplit = 2, chunkSize = 5 } = {}) {
  if (!Buffer.isBuffer(buf) || buf.length === 0) return [];
  const fsLen = Math.max(1, Number(firstSplit) || 2);
  const cLen = Math.max(1, Number(chunkSize) || 5);
  if (buf.length <= fsLen) return [buf];
  const parts = [buf.subarray(0, fsLen)];
  let offset = fsLen;
  // Fragment the TLS ClientHello record (up to 512 bytes covers SNI cleanly without hurting bulk transfers)
  const cap = Math.min(buf.length, Math.max(512, fsLen + cLen * 40));
  while (offset < cap) {
    const next = Math.min(cap, offset + cLen);
    parts.push(buf.subarray(offset, next));
    offset = next;
  }
  if (offset < buf.length) {
    parts.push(buf.subarray(offset));
  }
  return parts;
}

async function writeChunkedBuffer(socket, parts, delayMs = 2) {
  for (let i = 0; i < parts.length; i++) {
    if (socket.destroyed || !socket.writable) return false;
    socket.write(parts[i]);
    if (i < parts.length - 1 && delayMs > 0) {
      await sleep(delayMs);
    }
  }
  return true;
}

class DpiUnblocker extends EventEmitter {
  constructor(opts = {}) {
    super();
    this.dataDir = opts.dataDir || '';
    this.runtimeDir = opts.runtimeDir || (this.dataDir ? path.join(this.dataDir, 'runtime') : '');
    this.backupFile = opts.backupFile || (this.runtimeDir ? path.join(this.runtimeDir, 'dpi-proxy-backup.json') : '');
    this.resolveFn = typeof opts.resolveFn === 'function' ? opts.resolveFn : null;

    this.server = null;
    this.sockets = new Set();
    this.dnsCache = new Map();

    this.status = 'stopped';
    this.port = 2089;
    this.preset = 'balanced';
    this.dohServer = '1.1.1.1';
    this.systemProxyEnabled = false;
    this.startedAt = null;
    this.error = null;
    this.warning = null;

    this.connectionsTotal = 0;
    this.activeConnections = 0;
    this.bytesTransferred = 0;
    this.lastHosts = [];
  }

  statusInfo() {
    return {
      status: this.status,
      port: this.port,
      preset: this.preset,
      dohServer: this.dohServer,
      systemProxyEnabled: this.systemProxyEnabled,
      startedAt: this.startedAt,
      error: this.error,
      warning: this.warning,
      connectionsTotal: this.connectionsTotal,
      activeConnections: this.activeConnections,
      bytesTransferred: this.bytesTransferred,
      lastHosts: this.lastHosts.slice(0, 10),
      presets: Object.values(DPI_PRESETS).map(({ id, labelFa, labelEn }) => ({ id, labelFa, labelEn })),
    };
  }

  _recordHost(host) {
    if (!host) return;
    const clean = String(host).slice(0, 120);
    this.lastHosts = [clean, ...this.lastHosts.filter((x) => x !== clean)].slice(0, 10);
  }

  async resolveHost(hostname) {
    if (!hostname) throw new Error('Empty hostname');
    if (net.isIP(hostname)) return hostname;
    if (this.resolveFn) return this.resolveFn(hostname);

    const key = `${this.dohServer}:${hostname.toLowerCase()}`;
    const cached = this.dnsCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.ip;
    }

    try {
      const ip = await this._dohLookup(hostname, this.dohServer);
      if (ip) {
        this.dnsCache.set(key, { ip, expiresAt: Date.now() + 180000 });
        return ip;
      }
    } catch {
      // Fall back to system resolver if DoH endpoint is unreachable
    }

    return new Promise((resolve, reject) => {
      dns.resolve4(hostname, (err, addrs) => {
        if (!err && Array.isArray(addrs) && addrs.length) {
          this.dnsCache.set(key, { ip: addrs[0], expiresAt: Date.now() + 60000 });
          resolve(addrs[0]);
          return;
        }
        dns.lookup(hostname, { family: 4 }, (err2, address) => {
          if (err2 || !address) reject(err2 || err || new Error(`DNS resolve failed for ${hostname}`));
          else resolve(address);
        });
      });
    });
  }

  _dohLookup(hostname, dohKey) {
    const ep = DOH_ENDPOINTS[dohKey] || DOH_ENDPOINTS['1.1.1.1'];
    return new Promise((resolve, reject) => {
      const reqPath = `${ep.path}?name=${encodeURIComponent(hostname)}&type=A`;
      const req = https.request({
        host: ep.host,
        port: ep.port,
        path: reqPath,
        method: 'GET',
        servername: ep.servername,
        headers: {
          Accept: 'application/dns-json',
          Host: ep.servername,
          'User-Agent': 'Sayeban-DoH/1.0',
        },
        timeout: 4500,
      }, (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (c) => {
          body += c;
          if (body.length > 65536) req.destroy();
        });
        res.on('end', () => {
          try {
            const json = JSON.parse(body);
            const ans = Array.isArray(json.Answer) ? json.Answer : [];
            const record = ans.find((a) => a && a.type === 1 && a.data && net.isIP(a.data) === 4);
            resolve(record ? record.data : null);
          } catch {
            resolve(null);
          }
        });
      });
      req.on('timeout', () => req.destroy(new Error('DoH timeout')));
      req.on('error', reject);
      req.end();
    });
  }

  async recoverFromCrash() {
    if (!this.backupFile || !fs.existsSync(this.backupFile)) return false;
    try {
      const res = await disableSystemProxy(process.platform, this.backupFile, { force: true });
      return Boolean(res && res.ok);
    } catch {
      return false;
    }
  }

  async start(opts = {}) {
    if (this.status === 'running' && this.server) return this.statusInfo();

    const rawPort = Number(opts.port !== undefined ? opts.port : this.port);
    this.port = Number.isInteger(rawPort) && rawPort >= 1024 && rawPort <= 65535 ? rawPort : 2089;
    this.preset = DPI_PRESETS[opts.preset] ? opts.preset : 'balanced';
    this.dohServer = DOH_ENDPOINTS[opts.dohServer] ? opts.dohServer : '1.1.1.1';
    const wantSysProxy = Boolean(opts.setSystemProxy);

    this.error = null;
    this.warning = null;
    this.status = 'starting';
    this.emit('state');

    const srv = http.createServer((req, res) => this._handleHttpRequest(req, res));
    srv.on('connect', (req, clientSock, head) => this._handleConnect(req, clientSock, head));
    srv.on('clientError', (err, sock) => {
      try {
        if (sock.writable) sock.end('HTTP/1.1 400 Bad Request\r\n\r\n');
      } catch {}
    });

    this.server = srv;

    try {
      await new Promise((resolve, reject) => {
        const onErr = (err) => {
          srv.removeListener('listening', onListen);
          reject(err);
        };
        const onListen = () => {
          srv.removeListener('error', onErr);
          resolve();
        };
        srv.once('error', onErr);
        srv.once('listening', onListen);
        srv.listen(this.port, '127.0.0.1');
      });
    } catch (err) {
      this.server = null;
      this.status = 'stopped';
      this.error = err && err.code === 'EADDRINUSE'
        ? `پورت ${this.port} توسط برنامه دیگری اشغال شده است.`
        : (err && err.message) || 'راه‌اندازی بازکننده مستقیم با خطا مواجه شد.';
      this.emit('state');
      throw new Error(this.error);
    }

    const addr = srv.address();
    if (addr && typeof addr === 'object') this.port = addr.port;
    this.startedAt = Date.now();

    if (wantSysProxy && this.backupFile) {
      try {
        const sysRes = await enableSystemProxy(process.platform, this.port, this.backupFile);
        if (sysRes && sysRes.ok) {
          this.systemProxyEnabled = true;
        } else if (sysRes && sysRes.message) {
          this.warning = sysRes.message;
        }
      } catch (err) {
        this.warning = err.message;
      }
    }

    this.status = 'running';
    this.emit('state');
    return this.statusInfo();
  }

  _trackSocketPair(a, b) {
    this.connectionsTotal += 1;
    this.activeConnections += 1;
    this.sockets.add(a);
    if (b) this.sockets.add(b);
    let decremented = false;
    const done = () => {
      this.sockets.delete(a);
      if (b) this.sockets.delete(b);
      if (!decremented) {
        decremented = true;
        this.activeConnections = Math.max(0, this.activeConnections - 1);
      }
    };
    a.once('close', done);
    if (b) b.once('close', done);
  }

  async _handleConnect(req, clientSock, head) {
    const auth = parseAuthority(req.url, 443);
    if (!auth) {
      try { clientSock.end('HTTP/1.1 400 Bad Request\r\n\r\n'); } catch {}
      return;
    }

    this._recordHost(auth.host);
    let remoteIp;
    try {
      remoteIp = await this.resolveHost(auth.host);
    } catch {
      try { clientSock.end('HTTP/1.1 502 Bad Gateway\r\n\r\n'); } catch {}
      return;
    }

    const remoteSock = net.connect({ host: remoteIp, port: auth.port, noDelay: true });
    remoteSock.setNoDelay(true);
    clientSock.setNoDelay(true);

    this._trackSocketPair(clientSock, remoteSock);

    let established = false;
    remoteSock.once('error', () => {
      if (!established) {
        try { clientSock.end('HTTP/1.1 502 Bad Gateway\r\n\r\n'); } catch {}
      } else {
        try { clientSock.destroy(); } catch {}
      }
    });
    clientSock.once('error', () => {
      try { remoteSock.destroy(); } catch {}
    });

    remoteSock.once('connect', () => {
      established = true;
      try {
        clientSock.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      } catch {
        remoteSock.destroy();
        return;
      }

      const plan = DPI_PRESETS[this.preset] || DPI_PRESETS.balanced;
      let firstPacketHandled = false;

      const relayFromClient = async (chunk) => {
        this.bytesTransferred += chunk.length;
        if (!firstPacketHandled) {
          firstPacketHandled = true;
          // 0x16 = TLS Handshake record (ClientHello containing SNI)
          if (chunk.length > 4 && chunk[0] === 0x16) {
            clientSock.pause();
            const parts = sliceBufferWithPlan(chunk, plan);
            await writeChunkedBuffer(remoteSock, parts, plan.delayMs);
            if (!clientSock.destroyed && !remoteSock.destroyed) {
              clientSock.resume();
              clientSock.pipe(remoteSock);
            }
            return;
          }
          if (!remoteSock.destroyed && remoteSock.writable) {
            remoteSock.write(chunk);
          }
          if (!clientSock.destroyed && !remoteSock.destroyed) {
            clientSock.pipe(remoteSock);
          }
        }
      };

      remoteSock.on('data', (chunk) => {
        this.bytesTransferred += chunk.length;
      });
      remoteSock.pipe(clientSock);

      if (head && head.length > 0) {
        relayFromClient(head).catch(() => {
          try { remoteSock.destroy(); } catch {}
        });
      } else {
        clientSock.once('data', (chunk) => {
          relayFromClient(chunk).catch(() => {
            try { remoteSock.destroy(); } catch {}
          });
        });
      }
    });
  }

  async _handleHttpRequest(req, res) {
    let target;
    try {
      const rawUrl = /^https?:\/\//i.test(req.url)
        ? req.url
        : `http://${req.headers.host || ''}${req.url || '/'}`;
      target = new URL(rawUrl);
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bad Proxy Request');
      return;
    }

    const host = target.hostname;
    const port = Number(target.port || (target.protocol === 'https:' ? 443 : 80));
    this._recordHost(host);

    let remoteIp;
    try {
      remoteIp = await this.resolveHost(host);
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(`DNS failed: ${err.message}`);
      return;
    }

    const reqSock = net.connect({ host: remoteIp, port, noDelay: true });
    reqSock.setNoDelay(true);
    this._trackSocketPair(req.socket, reqSock);

    reqSock.once('error', () => {
      if (!res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
      }
      try { res.end(); } catch {}
    });

    const outHeaders = { ...req.headers };
    delete outHeaders['proxy-connection'];
    delete outHeaders['proxy-authenticate'];
    delete outHeaders['proxy-authorization'];
    const hostVal = outHeaders.host || target.host;
    delete outHeaders.host;

    reqSock.once('connect', async () => {
      const reqLine = `${req.method || 'GET'} ${target.pathname}${target.search} HTTP/1.1\r\n`;
      const headerLines = [`Host: ${hostVal}`];
      for (const [k, v] of Object.entries(outHeaders)) {
        if (Array.isArray(v)) {
          for (const item of v) headerLines.push(`${k}: ${item}`);
        } else if (v !== undefined) {
          headerLines.push(`${k}: ${v}`);
        }
      }
      headerLines.push('Connection: close');
      const fullHead = `${reqLine}${headerLines.join('\r\n')}\r\n\r\n`;
      const plan = DPI_PRESETS[this.preset] || DPI_PRESETS.balanced;
      const parts = sliceBufferWithPlan(Buffer.from(fullHead, 'utf8'), {
        firstSplit: Math.max(2, plan.firstSplit),
        chunkSize: Math.max(4, plan.chunkSize),
      });
      await writeChunkedBuffer(reqSock, parts.slice(0, 6), plan.delayMs);
      if (parts.length > 6 && !reqSock.destroyed && reqSock.writable) {
        reqSock.write(Buffer.concat(parts.slice(6)));
      }
      req.pipe(reqSock);
    });

    // Forward upstream HTTP response cleanly, decoding upstream chunked framing if present
    let headerBuf = Buffer.alloc(0);
    let headersParsed = false;
    let isChunked = false;
    let chunkBuf = Buffer.alloc(0);
    let chunkEnded = false;

    const flushChunked = (piece) => {
      if (chunkEnded) return;
      if (piece && piece.length) chunkBuf = Buffer.concat([chunkBuf, piece]);
      while (!chunkEnded) {
        const lineEnd = chunkBuf.indexOf('\r\n');
        if (lineEnd < 0) break;
        const sizeLine = chunkBuf.subarray(0, lineEnd).toString('ascii').split(';')[0].trim();
        const size = parseInt(sizeLine, 16);
        if (!Number.isFinite(size) || size < 0) {
          chunkEnded = true;
          try { res.end(); } catch {}
          break;
        }
        if (size === 0) {
          if (chunkBuf.length < lineEnd + 4) break;
          chunkEnded = true;
          chunkBuf = Buffer.alloc(0);
          try { res.end(); } catch {}
          break;
        }
        const totalNeeded = lineEnd + 2 + size + 2;
        if (chunkBuf.length < totalNeeded) break;
        const payload = chunkBuf.subarray(lineEnd + 2, lineEnd + 2 + size);
        try { if (payload.length) res.write(payload); } catch {}
        chunkBuf = chunkBuf.subarray(totalNeeded);
      }
    };

    reqSock.on('data', (chunk) => {
      this.bytesTransferred += chunk.length;
      if (headersParsed) {
        if (isChunked) flushChunked(chunk);
        else { try { res.write(chunk); } catch {} }
        return;
      }
      headerBuf = Buffer.concat([headerBuf, chunk]);
      const sepIdx = headerBuf.indexOf('\r\n\r\n');
      if (sepIdx < 0) return;
      headersParsed = true;
      const headText = headerBuf.subarray(0, sepIdx).toString('latin1');
      const restBody = headerBuf.subarray(sepIdx + 4);
      headerBuf = Buffer.alloc(0);
      const lines = headText.split('\r\n');
      const statusMatch = (lines[0] || '').match(/^HTTP\/\d\.\d\s+(\d{3})/i);
      const statusCode = statusMatch ? Number(statusMatch[1]) : 200;
      const respHeaders = {};
      for (let i = 1; i < lines.length; i++) {
        const colon = lines[i].indexOf(':');
        if (colon <= 0) continue;
        const hk = lines[i].slice(0, colon).trim().toLowerCase();
        const hv = lines[i].slice(colon + 1).trim();
        if (hk === 'transfer-encoding') {
          if (/chunked/i.test(hv)) isChunked = true;
          continue;
        }
        if (hk === 'connection') continue;
        if (respHeaders[hk] === undefined) respHeaders[hk] = hv;
        else if (Array.isArray(respHeaders[hk])) respHeaders[hk].push(hv);
        else respHeaders[hk] = [respHeaders[hk], hv];
      }
      try {
        res.writeHead(statusCode, respHeaders);
        if (restBody.length) {
          if (isChunked) flushChunked(restBody);
          else res.write(restBody);
        }
      } catch {}
    });
    reqSock.on('end', () => {
      if (!res.writableEnded) {
        try { res.end(); } catch {}
      }
    });
  }

  async stop() {
    if (this.systemProxyEnabled && this.backupFile) {
      try {
        await disableSystemProxy(process.platform, this.backupFile, { force: true });
      } catch {}
      this.systemProxyEnabled = false;
    }

    for (const sock of Array.from(this.sockets)) {
      try { sock.destroy(); } catch {}
    }
    this.sockets.clear();

    if (this.server) {
      const srv = this.server;
      this.server = null;
      await new Promise((resolve) => {
        try { srv.close(() => resolve()); } catch { resolve(); }
      });
    }

    this.status = 'stopped';
    this.startedAt = null;
    this.activeConnections = 0;
    this.emit('state');
    return this.statusInfo();
  }
}

module.exports = {
  DpiUnblocker,
  DPI_PRESETS,
  DOH_ENDPOINTS,
  sliceBufferWithPlan,
};
