'use strict';

const dns = require('dns').promises;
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
 * Resolves DNS and rejects loopback/private/link-local targets unless explicitly allowed.
 */
async function validateExternalUrl(rawUrl, { allowPrivate = false, allowedHosts = null, resolveDns = true } = {}) {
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

  if (Array.isArray(allowedHosts) && allowedHosts.length) {
    const allowed = allowedHosts.some((h) => {
      const clean = String(h || '').toLowerCase();
      return host === clean || host.endsWith(`.${clean}`);
    });
    if (!allowed) {
      return { ok: false, error: `میزبان ${host} در فهرست مجاز نیست.` };
    }
  }

  if (!allowPrivate) {
    if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
      return { ok: false, error: 'دسترسی به آدرس محلی (localhost) مسدود است.' };
    }
    if (net.isIP(host.replace(/^\[|\]$/g, '')) && isPrivateOrReservedIp(host)) {
      return { ok: false, error: 'دسترسی به آدرس‌های IP داخلی/خصوصی مسدود است.' };
    }
    if (resolveDns && !net.isIP(host.replace(/^\[|\]$/g, ''))) {
      try {
        const records = await dns.lookup(host, { all: true, verbatim: true });
        for (const r of records) {
          if (isPrivateOrReservedIp(r.address)) {
            return { ok: false, error: 'دامنه به آدرس داخلی/خصوصی اشاره می‌کند و مسدود شد.' };
          }
        }
      } catch {
        // DNS failure will fail cleanly on fetch; do not confuse with SSRF block
      }
    }
  }

  return { ok: true, url: u };
}

/**
 * SSRF-safe fetch that re-validates every redirect hop.
 */
async function safeFetch(rawUrl, opts = {}, { maxRedirects = 4, allowPrivate = false, allowedHosts = null, timeoutMs = 10000 } = {}) {
  let current = String(rawUrl || '');
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const check = await validateExternalUrl(current, { allowPrivate, allowedHosts });
    if (!check.ok) {
      const err = new Error(check.error);
      err.code = 'URL_BLOCKED';
      throw err;
    }
    const res = await fetch(check.url.toString(), {
      ...opts,
      redirect: 'manual',
      signal: opts.signal || AbortSignal.timeout(timeoutMs),
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      const next = new URL(res.headers.get('location'), check.url).toString();
      current = next;
      continue;
    }
    return res;
  }
  throw new Error('تعداد تغییر مسیرهای (Redirect) بیش از حد مجاز است.');
}

module.exports = {
  isPrivateOrReservedIp,
  validateExternalUrl,
  safeFetch,
};
