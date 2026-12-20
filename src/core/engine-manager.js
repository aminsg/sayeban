'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const tls = require('tls');
const { URL } = require('url');

const ENGINE_CAPABILITIES = {
  'sing-box': {
    id: 'sing-box',
    name: 'sing-box',
    configFormat: 'json',
    features: {
      tun: true,
      systemProxy: true,
      mux: true,
      fragment: true,
      recordFragment: true,
      loadBalance: true,
      splitDns: true,
      wireguard: true,
      warpChain: true,
      trafficApi: true,
      perAppRouting: true,
    },
    protocols: ['vless', 'vmess', 'trojan', 'shadowsocks', 'hysteria2', 'tuic', 'wireguard', 'socks', 'http'],
  },
  xray: {
    id: 'xray',
    name: 'Xray-core',
    configFormat: 'json',
    features: {
      tun: false,
      systemProxy: true,
      mux: true,
      fragment: true,
      recordFragment: true,
      loadBalance: true,
      splitDns: true,
      wireguard: true,
      warpChain: true,
      trafficApi: false,
      perAppRouting: false,
    },
    protocols: ['vless', 'vmess', 'trojan', 'shadowsocks', 'wireguard', 'socks', 'http'],
  },
  mihomo: {
    id: 'mihomo',
    name: 'Mihomo (Clash Meta)',
    configFormat: 'yaml',
    features: {
      tun: true,
      systemProxy: true,
      mux: false,
      fragment: false,
      recordFragment: false,
      loadBalance: true,
      splitDns: true,
      wireguard: true,
      warpChain: true,
      trafficApi: true,
      perAppRouting: false,
    },
    protocols: ['vless', 'vmess', 'trojan', 'shadowsocks', 'hysteria2', 'tuic', 'wireguard', 'socks', 'http'],
  },
  hysteria: {
    id: 'hysteria',
    name: 'Hysteria2 Core',
    configFormat: 'yaml',
    features: {
      tun: false,
      systemProxy: true,
      mux: false,
      fragment: false,
      recordFragment: false,
      loadBalance: false,
      splitDns: false,
      wireguard: false,
      warpChain: false,
      trafficApi: false,
      perAppRouting: false,
    },
    protocols: ['hysteria2'],
  },
  gost: {
    id: 'gost',
    name: 'GoST v3',
    configFormat: 'json',
    features: {
      tun: false,
      systemProxy: true,
      mux: false,
      fragment: false,
      recordFragment: false,
      loadBalance: false,
      splitDns: false,
      wireguard: false,
      warpChain: false,
      trafficApi: false,
      perAppRouting: false,
    },
    protocols: ['socks', 'http', 'shadowsocks'],
  },
};

class EngineAdapter {
  constructor(id, engineRef, binaryPathFn) {
    this.id = id;
    this.engineRef = engineRef;
    this.binaryPathFn = binaryPathFn;
    this.meta = ENGINE_CAPABILITIES[id] || { id, name: id, features: {}, protocols: [] };
  }

  binaryPath() {
    return typeof this.binaryPathFn === 'function' ? this.binaryPathFn() : '';
  }

  isInstalled() {
    const p = this.binaryPath();
    return Boolean(p && fs.existsSync(p));
  }

  supportsFeature(feature) {
    return Boolean(this.meta.features && this.meta.features[feature]);
  }

  getCapabilities() {
    return {
      ...this.meta,
      installed: this.isInstalled(),
      binaryPath: this.binaryPath() ? path.basename(this.binaryPath()) : null,
    };
  }

  async validateConfig(config) {
    if (!config || (typeof config === 'object' && Object.keys(config).length === 0)) {
      return { ok: false, error: 'پیکربندی خالی است.' };
    }
    return { ok: true, format: this.meta.configFormat };
  }

  async start(state, options = {}) {
    if (!this.engineRef) throw new Error('Engine manager not attached');
    const nextState = {
      ...state,
      settings: { ...(state.settings || {}), coreType: this.id },
    };
    return this.engineRef.start(nextState, options);
  }

  async stop() {
    if (!this.engineRef) return null;
    return this.engineRef.stop();
  }

  async restart(state, options = {}) {
    await this.stop();
    return this.start(state, options);
  }

  async getStatus() {
    if (!this.engineRef) return { status: 'stopped', coreType: this.id, installed: this.isInstalled() };
    const st = this.engineRef.statusInfo();
    return { ...st, adapterId: this.id, installed: this.isInstalled(), features: this.meta.features };
  }

  async getMetrics() {
    if (!this.engineRef) return { speed: { down: 0, up: 0 }, totals: { download: 0, upload: 0 }, activeCount: 0, stalledCount: 0 };
    const st = this.engineRef.statusInfo();
    return {
      speed: st.speed,
      totals: st.totals,
      activeCount: st.activeCount,
      stalledCount: st.stalledCount || 0,
      delays: st.delays || {},
    };
  }

  async getLogs({ limit = 60 } = {}) {
    if (!this.engineRef || !Array.isArray(this.engineRef.engineLogs)) return [];
    return this.engineRef.engineLogs.slice(-Math.max(1, Math.min(300, Number(limit) || 60)));
  }

  async testConnection(targetUrl = 'https://cp.cloudflare.com/generate_204', timeoutMs = 5500) {
    const port = this.engineRef && this.engineRef.status === 'running' ? this.engineRef.mixedPort : null;
    if (!port) {
      return { ok: false, error: 'موتور متصل نیست.', bytes: 0, elapsedMs: 0 };
    }
    return verifyProxyTraffic(port, targetUrl, timeoutMs);
  }
}

/**
 * Verifies that REAL HTTP/TLS bytes actually traverse the active local proxy port.
 * Solves the "Connected but 0 bytes transferred" issue reported by Iranian users.
 */
function verifyProxyTraffic(proxyPort, targetUrl = 'https://cp.cloudflare.com/generate_204', timeoutMs = 6000) {
  return new Promise((resolve) => {
    const started = Date.now();
    let u;
    try { u = new URL(targetUrl); } catch {
      return resolve({ ok: false, error: 'آدرس تست نامعتبر است.', statusCode: 0, bytes: 0, elapsedMs: 0 });
    }
    const targetPort = Number(u.port || (u.protocol === 'https:' ? 443 : 80));
    let settled = false;
    const finish = (res) => {
      if (settled) return;
      settled = true;
      resolve({ ...res, elapsedMs: Date.now() - started, proxyPort, target: u.hostname });
    };

    const creq = http.request({
      host: '127.0.0.1',
      port: Number(proxyPort),
      method: 'CONNECT',
      path: `${u.hostname}:${targetPort}`,
      timeout: timeoutMs,
    });
    creq.on('timeout', () => { creq.destroy(); finish({ ok: false, stage: 'proxy_timeout', error: 'پاسخی از پورت پروکسی دریافت نشد.' }); });
    creq.on('error', (err) => finish({ ok: false, stage: 'proxy_error', error: err.message }));
    creq.on('connect', (cres, socket) => {
      if (cres.statusCode !== 200) {
        socket.destroy();
        return finish({ ok: false, stage: 'connect_rejected', statusCode: cres.statusCode, error: `اتصال پروکسی رد شد (${cres.statusCode})` });
      }
      if (u.protocol === 'https:') {
        const tlsSock = tls.connect({ socket, servername: u.hostname, timeout: timeoutMs });
        tlsSock.on('timeout', () => { tlsSock.destroy(); finish({ ok: false, stage: 'tls_timeout', error: 'Handshake TLS از طریق سرور بی‌پاسخ ماند (سرور متصل است ولی ترافیک رد نمی‌شود).' }); });
        tlsSock.on('error', (err) => finish({ ok: false, stage: 'tls_error', error: err.message }));
        tlsSock.once('secureConnect', () => {
          tlsSock.write(`GET ${u.pathname || '/'}${u.search || ''} HTTP/1.1\r\nHost: ${u.hostname}\r\nConnection: close\r\nUser-Agent: Sayeban-Verify/3.0\r\n\r\n`);
        });
        let total = 0;
        let head = '';
        tlsSock.on('data', (chunk) => {
          total += chunk.length;
          if (head.length < 256) head += chunk.toString('latin1');
        });
        tlsSock.on('end', () => {
          const m = head.match(/^HTTP\/\d\.\d\s+(\d{3})/i);
          const statusCode = m ? Number(m[1]) : 0;
          const ok = statusCode >= 200 && statusCode < 400;
          finish({
            ok,
            stage: ok ? 'verified' : 'http_error',
            statusCode,
            bytes: total,
            error: ok ? null : (statusCode ? `کد HTTP ناموفق: ${statusCode}` : 'هیچ دیتای معتبری از سرور دریافت نشد.'),
          });
        });
      } else {
        socket.write(`GET ${u.pathname || '/'}${u.search || ''} HTTP/1.1\r\nHost: ${u.hostname}\r\nConnection: close\r\n\r\n`);
        let total = 0;
        let head = '';
        socket.setTimeout(timeoutMs);
        socket.on('timeout', () => { socket.destroy(); finish({ ok: false, stage: 'http_timeout', error: 'دریافت داده از سرور متوقف شد.' }); });
        socket.on('data', (c) => { total += c.length; if (head.length < 256) head += c.toString('latin1'); });
        socket.on('end', () => {
          const m = head.match(/^HTTP\/\d\.\d\s+(\d{3})/i);
          const statusCode = m ? Number(m[1]) : 0;
          const ok = statusCode >= 200 && statusCode < 400;
          finish({ ok, stage: ok ? 'verified' : 'http_error', statusCode, bytes: total, error: ok ? null : 'پاسخ نامعتبر از سرور' });
        });
      }
    });
    creq.end();
  });
}

function createCapabilityRegistry(engineRef) {
  const adapters = new Map();
  const paths = {
    'sing-box': () => engineRef && engineRef.binaryPath,
    xray: () => engineRef && engineRef.xrayBinaryPath,
    mihomo: () => engineRef && engineRef.mihomoBinaryPath,
    hysteria: () => engineRef && engineRef.hysteriaBinaryPath,
    gost: () => engineRef && engineRef.gostBinaryPath,
  };
  for (const id of Object.keys(ENGINE_CAPABILITIES)) {
    adapters.set(id, new EngineAdapter(id, engineRef, paths[id]));
  }
  return {
    getAdapter: (id) => adapters.get(id) || adapters.get('sing-box'),
    listCapabilities: () => Array.from(adapters.values()).map((a) => a.getCapabilities()),
    supportsFeature: (id, feature) => {
      const a = adapters.get(id);
      return a ? a.supportsFeature(feature) : false;
    },
  };
}

/**
 * Bounded real-payload throughput probe over the active local proxy port.
 * Starts timing after HTTP response headers end so TLS handshake latency does not skew Mbps.
 * Caps downloaded bytes to avoid wasting user quota and returns null Mbps if payload is too small.
 */
function probeThroughputMbps(
  proxyPort,
  {
    targetUrl = 'https://speed.cloudflare.com/__down?bytes=524288',
    maxBytes = 512 * 1024,
    timeoutMs = 6500,
    minBytesForRate = 16384,
  } = {},
) {
  return new Promise((resolve) => {
    let u;
    try { u = new URL(targetUrl); } catch {
      return resolve({ ok: false, throughputMbps: null, bytes: 0, elapsedMs: 0, error: 'آدرس تست سرعت نامعتبر است.' });
    }
    const targetPort = Number(u.port || (u.protocol === 'https:' ? 443 : 80));
    let settled = false;
    let bodyBytes = 0;
    let bodyStartedAt = 0;
    const cap = Math.max(minBytesForRate, Math.min(2 * 1024 * 1024, Number(maxBytes) || 512 * 1024));

    const finish = (res, sockToClose = null) => {
      if (settled) return;
      settled = true;
      if (sockToClose) {
        try { sockToClose.destroy(); } catch {}
      }
      resolve(res);
    };

    const creq = http.request({
      host: '127.0.0.1',
      port: Number(proxyPort),
      method: 'CONNECT',
      path: `${u.hostname}:${targetPort}`,
      timeout: timeoutMs,
    });
    creq.on('timeout', () => {
      creq.destroy();
      finish({ ok: false, throughputMbps: null, bytes: 0, elapsedMs: 0, error: 'مهلت تست سرعت به پایان رسید.' });
    });
    creq.on('error', (err) => {
      finish({ ok: false, throughputMbps: null, bytes: 0, elapsedMs: 0, error: err.message });
    });
    creq.on('connect', (cres, socket) => {
      if (cres.statusCode !== 200) {
        return finish({ ok: false, throughputMbps: null, bytes: 0, elapsedMs: 0, error: `اتصال پروکسی رد شد (${cres.statusCode})` }, socket);
      }
      const stream = u.protocol === 'https:'
        ? tls.connect({ socket, servername: u.hostname, timeout: timeoutMs })
        : socket;
      if (u.protocol !== 'https:') stream.setTimeout(timeoutMs);

      let headerDone = false;
      let headerBuf = Buffer.alloc(0);
      let statusCode = 0;

      const sendReq = () => {
        stream.write(`GET ${u.pathname || '/'}${u.search || ''} HTTP/1.1\r\nHost: ${u.hostname}\r\nConnection: close\r\nUser-Agent: Sayeban-SpeedProbe/3.3\r\n\r\n`);
      };
      if (u.protocol === 'https:') stream.once('secureConnect', sendReq);
      else sendReq();

      const finalize = () => {
        const elapsedMs = bodyStartedAt ? Math.max(1, Date.now() - bodyStartedAt) : 0;
        const okStatus = statusCode >= 200 && statusCode < 300;
        if (!okStatus || bodyBytes < minBytesForRate || elapsedMs <= 0) {
          return finish({
            ok: false,
            statusCode,
            bytes: bodyBytes,
            elapsedMs,
            throughputMbps: null,
            error: !okStatus ? `کد HTTP ناموفق: ${statusCode || 0}` : 'حجم داده دریافتی برای محاسبه دقیق سرعت کافی نبود.',
          }, stream);
        }
        const throughputMbps = Number((((bodyBytes * 8) / (elapsedMs / 1000)) / 1e6).toFixed(3));
        finish({ ok: true, statusCode, bytes: bodyBytes, elapsedMs, throughputMbps, error: null }, stream);
      };

      stream.on('data', (chunk) => {
        if (!headerDone) {
          headerBuf = Buffer.concat([headerBuf, chunk]);
          const sep = headerBuf.indexOf('\r\n\r\n');
          if (sep >= 0) {
            headerDone = true;
            const headStr = headerBuf.subarray(0, sep).toString('latin1');
            const m = headStr.match(/^HTTP\/\d\.\d\s+(\d{3})/i);
            statusCode = m ? Number(m[1]) : 0;
            bodyStartedAt = Date.now();
            const rest = headerBuf.subarray(sep + 4);
            bodyBytes += rest.length;
            headerBuf = Buffer.alloc(0);
          } else if (headerBuf.length > 32768) {
            return finish({ ok: false, throughputMbps: null, bytes: 0, elapsedMs: 0, error: 'پاسخ هدر بیش از حد بزرگ است.' }, stream);
          }
        } else {
          bodyBytes += chunk.length;
        }
        if (headerDone && bodyBytes >= cap) {
          finalize();
        }
      });
      stream.on('end', finalize);
      stream.on('timeout', () => finalize());
      stream.on('error', (err) => {
        if (bodyBytes >= minBytesForRate) finalize();
        else finish({ ok: false, throughputMbps: null, bytes: bodyBytes, elapsedMs: 0, error: err.message }, stream);
      });
    });
    creq.end();
  });
}

module.exports = {
  ENGINE_CAPABILITIES,
  EngineAdapter,
  createCapabilityRegistry,
  verifyProxyTraffic,
  probeThroughputMbps,
};
