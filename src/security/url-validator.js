'use strict';

const dns = require('dns').promises;
const http = require('http');
const https = require('https');
const net = require('net');
const { URL } = require('url');

function parseIpv4ToInt(ip) {
  const parts = String(ip).split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return (((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3]) >>> 0;
}

function isPrivateOrReservedIp(rawIp) {
  let ip = String(rawIp || '').trim().toLowerCase();
  if (!ip) return true;
  if (ip.startsWith('[') && ip.endsWith(']')) ip = ip.slice(1, -1);
  // Handle IPv4-mapped IPv6 e.g. ::ffff:127.0.0.1 or URL-normalized ::ffff:7f00:1
  if (ip.startsWith('::ffff:')) {
    const tail = ip.slice(7);
    if (net.isIPv4(tail)) {
      ip = tail;
    } else {
      const hm = tail.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
      if (hm) {
        const hi = parseInt(hm[1], 16);
        const lo = parseInt(hm[2], 16);
        ip = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      }
    }
  }
  if (net.isIPv4(ip)) {
    const n = parseIpv4ToInt(ip);
    if (n === null) return true;
    const inRange = (base, maskBits) => {
      const mask = maskBits === 0 ? 0 : (0xffffffff << (32 - maskBits)) >>> 0;
      return (n & mask) === (parseIpv4ToInt(base) & mask);
    };
    return inRange('0.0.0.0', 8)
      || inRange('10.0.0.0', 8)
      || inRange('100.64.0.0', 10)
      || inRange('127.0.0.0', 8)
      || inRange('169.254.0.0', 16)
      || inRange('172.16.0.0', 12)
      || inRange('192.168.0.0', 16)
      || inRange('224.0.0.0', 4)
      || inRange('240.0.0.0', 4);
  }
  if (net.isIPv6(ip)) {
    if (ip === '::' || ip === '::1') return true;
    if (/^(fc|fd|fe8|fe9|fea|feb)/i.test(ip)) return true;
    if (ip.startsWith('ff')) return true;
    return false;
  }
  return false;
}

/**
 * Validates an outbound URL against SSRF and unsafe schemes.
 * Resolves DNS once, rejects if ANY resolved IP is private/loopback/link-local/reserved,
 * and returns the pinned IP + family so callers avoid DNS rebinding TOCTOU.
 */
async function validateExternalUrl(
  rawUrl,
  { allowPrivate = false, allowedHosts = null, resolveDns = true, lookupFn = null } = {},
) {
  let u;
  try {
    u = new URL(String(rawUrl || '').trim());
  } catch {
    return { ok: false, error: 'آدرس URL نامعتبر است.' };
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') {
    return { ok: false, error: 'فقط پروتکل‌های http و https مجاز هستند.' };
  }
  const host = u.hostname.toLowerCase();
  if (!host) return { ok: false, error: 'نام میزبان خالی است.' };
  const literalHost = host.replace(/^\[|\]$/g, '');

  if (Array.isArray(allowedHosts) && allowedHosts.length) {
    const allowed = allowedHosts.some((h) => {
      const clean = String(h || '').toLowerCase();
      return host === clean || host.endsWith(`.${clean}`);
    });
    if (!allowed) {
      return { ok: false, error: `میزبان ${host} در فهرست مجاز نیست.` };
    }
  }

  let resolvedAddress = net.isIP(literalHost) ? literalHost : null;
  let resolvedFamily = resolvedAddress ? net.isIP(resolvedAddress) : null;

  if (!allowPrivate) {
    if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
      return { ok: false, error: 'دسترسی به آدرس محلی (localhost) مسدود است.' };
    }
    if (resolvedAddress && isPrivateOrReservedIp(resolvedAddress)) {
      return { ok: false, error: 'دسترسی به آدرس‌های IP داخلی/خصوصی مسدود است.' };
    }
    if (resolveDns && !resolvedAddress) {
      const doLookup = typeof lookupFn === 'function'
        ? lookupFn
        : (h) => dns.lookup(h, { all: true, verbatim: true });
      try {
        const records = await doLookup(literalHost);
        const list = Array.isArray(records) ? records : [];
        if (!list.length) {
          return { ok: false, error: 'نام میزبان قابل حل شدن نیست.' };
        }
        for (const r of list) {
          if (isPrivateOrReservedIp(r.address)) {
            return { ok: false, error: 'دامنه به آدرس داخلی/خصوصی اشاره می‌کند و مسدود شد.' };
          }
        }
        resolvedAddress = list[0].address;
        resolvedFamily = list[0].family || net.isIP(resolvedAddress) || 4;
      } catch {
        return { ok: false, error: 'حل نام دامنه (DNS) ناموفق بود.' };
      }
    }
  }

  return { ok: true, url: u, resolvedAddress, resolvedFamily };
}

/**
 * Validates an external URL and throws with code='URL_BLOCKED' if unsafe.
 */
async function assertSafeExternalUrl(rawUrl, opts = {}) {
  const check = await validateExternalUrl(rawUrl, opts);
  if (!check.ok) {
    const err = new Error(check.error);
    err.code = 'URL_BLOCKED';
    throw err;
  }
  return check.url;
}

const SENSITIVE_REDIRECT_HEADERS = new Set([
  'authorization',
  'proxy-authorization',
  'cookie',
  'x-sayeban-token',
]);

function cloneHeaders(headers = {}) {
  const out = {};
  for (const [k, v] of Object.entries(headers || {})) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function stripHeadersByName(headers, predicate) {
  const out = {};
  for (const [k, v] of Object.entries(headers || {})) {
    if (!predicate(k.toLowerCase())) out[k] = v;
  }
  return out;
}

function makePinnedResponse(res, bodyBuffer, finalUrl) {
  const headersObj = {};
  for (const [k, v] of Object.entries(res.headers || {})) {
    headersObj[k.toLowerCase()] = Array.isArray(v) ? v.join(', ') : String(v ?? '');
  }
  const status = res.statusCode || 0;
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: res.statusMessage || '',
    url: finalUrl,
    headers: {
      get: (name) => {
        const key = String(name || '').toLowerCase();
        return Object.prototype.hasOwnProperty.call(headersObj, key) ? headersObj[key] : null;
      },
      has: (name) => Object.prototype.hasOwnProperty.call(headersObj, String(name || '').toLowerCase()),
      entries: () => Object.entries(headersObj)[Symbol.iterator](),
    },
    arrayBuffer: async () => bodyBuffer.buffer.slice(bodyBuffer.byteOffset, bodyBuffer.byteOffset + bodyBuffer.byteLength),
    text: async () => bodyBuffer.toString('utf8'),
    json: async () => JSON.parse(bodyBuffer.toString('utf8')),
  };
}

function requestWithPinnedIp(urlObj, opts, pinnedIp, pinnedFamily, timeoutMs, maxBytes = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const isHttps = urlObj.protocol === 'https:';
    const transport = isHttps ? https : http;
    const hostname = urlObj.hostname.replace(/^\[|\]$/g, '');
    const method = String(opts.method || 'GET').toUpperCase();
    const reqHeaders = cloneHeaders(opts.headers);
    if (!Object.keys(reqHeaders).some((k) => k.toLowerCase() === 'host')) {
      reqHeaders.Host = urlObj.host;
    }

    const requestOpts = {
      protocol: urlObj.protocol,
      hostname,
      port: urlObj.port || (isHttps ? 443 : 80),
      path: `${urlObj.pathname}${urlObj.search}`,
      method,
      headers: reqHeaders,
      timeout: timeoutMs,
    };

    if (isHttps && !net.isIP(hostname)) {
      requestOpts.servername = hostname;
    }
    if (pinnedIp) {
      const fam = pinnedFamily || net.isIP(pinnedIp) || 4;
      requestOpts.lookup = (_host, lookupOpts, cb) => {
        const callback = typeof lookupOpts === 'function' ? lookupOpts : cb;
        if (lookupOpts && typeof lookupOpts === 'object' && lookupOpts.all) {
          return callback(null, [{ address: pinnedIp, family: fam }]);
        }
        return callback(null, pinnedIp, fam);
      };
    }

    let settled = false;
    const settleErr = (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    };
    const settleOk = (val) => {
      if (!settled) {
        settled = true;
        resolve(val);
      }
    };

    const req = transport.request(requestOpts, (res) => {
      const chunks = [];
      let total = 0;
      const limit = Number.isFinite(maxBytes) && maxBytes > 0 ? maxBytes : (12 * 1024 * 1024);
      const declaredLen = Number(res.headers && res.headers['content-length']);
      if (Number.isFinite(declaredLen) && declaredLen > limit) {
        res.destroy();
        const err = new Error(`حجم پاسخ بیش از حد مجاز است (${declaredLen} > ${limit} بایت).`);
        err.code = 'RESPONSE_TOO_LARGE';
        return settleErr(err);
      }
      res.on('data', (chunk) => {
        total += chunk.length;
        if (total > limit) {
          res.destroy();
          const err = new Error(`حجم پاسخ بیش از حد مجاز است (>${limit} بایت).`);
          err.code = 'RESPONSE_TOO_LARGE';
          settleErr(err);
          return;
        }
        chunks.push(chunk);
      });
      res.once('end', () => {
        settleOk(makePinnedResponse(res, Buffer.concat(chunks), urlObj.toString()));
      });
      res.once('error', settleErr);
    });

    const onAbort = () => {
      req.destroy(new Error('Request aborted'));
    };
    if (opts.signal) {
      if (opts.signal.aborted) {
        onAbort();
        return;
      }
      opts.signal.addEventListener('abort', onAbort, { once: true });
      req.once('close', () => opts.signal.removeEventListener('abort', onAbort));
    }

    req.once('timeout', () => {
      const err = new Error('Request timeout');
      err.code = 'TIMEOUT';
      req.destroy(err);
    });
    req.once('error', settleErr);

    if (opts.body !== undefined && opts.body !== null && method !== 'GET' && method !== 'HEAD') {
      req.write(opts.body);
    }
    req.end();
  });
}

/**
 * SSRF-safe & DNS-rebinding-resistant fetch.
 * - Resolves DNS once per hop and pins the resolved IP on the socket (preserving TLS SNI & Host).
 * - Re-validates every redirect hop independently.
 * - Strips Authorization/Cookie/Proxy-Authorization on cross-origin redirects.
 * - Handles 301/302/303 (switch to GET, drop body) and 307/308 (preserve method & body).
 * - Rejects oversized responses with RESPONSE_TOO_LARGE instead of truncating silently.
 */
async function safeFetch(
  rawUrl,
  opts = {},
  {
    maxRedirects = 4,
    allowPrivate = false,
    allowedHosts = null,
    timeoutMs = 10000,
    maxBytes = 12 * 1024 * 1024,
    lookupFn = null,
  } = {},
) {
  let current = String(rawUrl || '');
  let currentMethod = String(opts.method || 'GET').toUpperCase();
  let currentHeaders = cloneHeaders(opts.headers);
  let currentBody = opts.body;

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const check = await validateExternalUrl(current, {
      allowPrivate,
      allowedHosts,
      resolveDns: true,
      lookupFn,
    });
    if (!check.ok) {
      const err = new Error(check.error);
      err.code = 'URL_BLOCKED';
      throw err;
    }

    const res = await requestWithPinnedIp(
      check.url,
      {
        ...opts,
        method: currentMethod,
        headers: currentHeaders,
        body: currentBody,
      },
      check.resolvedAddress,
      check.resolvedFamily,
      timeoutMs,
      maxBytes,
    );

    const location = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && location) {
      if (hop >= maxRedirects) {
        const err = new Error('تعداد تغییر مسیرهای (Redirect) بیش از حد مجاز است.');
        err.code = 'TOO_MANY_REDIRECTS';
        throw err;
      }
      let nextUrl;
      try {
        nextUrl = new URL(location, check.url);
      } catch {
        const err = new Error('آدرس تغییر مسیر (Redirect) نامعتبر است.');
        err.code = 'URL_BLOCKED';
        throw err;
      }

      const crossOrigin = nextUrl.origin !== check.url.origin;
      currentHeaders = stripHeadersByName(currentHeaders, (k) => {
        if (k === 'host') return true;
        if (crossOrigin && SENSITIVE_REDIRECT_HEADERS.has(k)) return true;
        return false;
      });

      if (res.status === 303 && currentMethod !== 'HEAD') {
        currentMethod = 'GET';
        currentBody = undefined;
        currentHeaders = stripHeadersByName(currentHeaders, (k) => k === 'content-length' || k === 'content-type' || k === 'transfer-encoding');
      } else if ((res.status === 301 || res.status === 302) && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(currentMethod)) {
        currentMethod = 'GET';
        currentBody = undefined;
        currentHeaders = stripHeadersByName(currentHeaders, (k) => k === 'content-length' || k === 'content-type' || k === 'transfer-encoding');
      }
      // 307 / 308 preserve method and body.

      current = nextUrl.toString();
      continue;
    }

    return res;
  }

  const err = new Error('تعداد تغییر مسیرهای (Redirect) بیش از حد مجاز است.');
  err.code = 'TOO_MANY_REDIRECTS';
  throw err;
}

module.exports = {
  isPrivateOrReservedIp,
  validateExternalUrl,
  assertSafeExternalUrl,
  safeFetch,
};
