'use strict';

const { safeFetch } = require('./security/url-validator');

const DOMAIN_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const ECH_PARAM_RE = /\bech=["']?([A-Za-z0-9+/=_-]{24,})["']?/i;

/**
 * Validates and extracts a raw base64 ECH config list string (strips quotes/PEM wrappers if present).
 */
function normalizeEchConfig(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.includes('BEGIN ECH CONFIGS')) {
    const body = s
      .split(/\r?\n/)
      .filter((l) => l && !l.startsWith('-----'))
      .join('')
      .trim();
    return /^[A-Za-z0-9+/=_-]{24,}$/.test(body) ? body : '';
  }
  const clean = s.replace(/^["']|["']$/g, '').replace(/\s+/g, '');
  return /^[A-Za-z0-9+/=_-]{24,}$/.test(clean) ? clean : '';
}

/**
 * Parses Cloudflare / Google DNS-over-HTTPS JSON response for type=65 (HTTPS) records
 * and extracts the real `ech=...` SvcParam value.
 */
function extractEchFromDohJson(payload) {
  const answers = Array.isArray(payload && payload.Answer) ? payload.Answer : [];
  for (const ans of answers) {
    if (!ans || Number(ans.type) !== 65) continue;
    const data = String(ans.data || '');
    const m = data.match(ECH_PARAM_RE);
    if (m && m[1]) {
      const normalized = normalizeEchConfig(m[1]);
      if (normalized) return { found: true, echConfig: normalized, rawRecord: data };
    }
  }
  return { found: false, echConfig: '', rawRecord: '' };
}

/**
 * Performs a real DoH HTTPS (type 65) lookup for a domain to discover its ECH config list.
 */
async function lookupEchConfig(domain, { fetchFn = safeFetch, timeoutMs = 7000 } = {}) {
  const host = String(domain || '').trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0].split(':')[0];
  if (!DOMAIN_RE.test(host)) {
    return { ok: false, domain: host, found: false, echConfig: '', error: 'نام دامنه نامعتبر است.' };
  }
  const endpoints = [
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=HTTPS`,
    `https://dns.google/resolve?name=${encodeURIComponent(host)}&type=HTTPS`,
  ];
  let lastError = '';
  for (const url of endpoints) {
    try {
      const res = await fetchFn(url, {
        headers: { Accept: 'application/dns-json' },
        timeoutMs,
      });
      if (!res || !res.ok) {
        lastError = `HTTP ${res ? res.status : 'error'}`;
        continue;
      }
      const data = typeof res.json === 'function' ? await res.json() : JSON.parse(await res.text());
      const parsed = extractEchFromDohJson(data);
      if (parsed.found) {
        return { ok: true, domain: host, source: url.includes('cloudflare') ? 'cloudflare' : 'google', ...parsed };
      }
    } catch (err) {
      lastError = err && err.message ? err.message : String(err);
    }
  }
  return { ok: true, domain: host, found: false, echConfig: '', note: lastError || 'رکورد ECH برای این دامنه یافت نشد.' };
}

/**
 * Applies a validated ECH config list onto a sing-box outbound TLS object (non-Reality only).
 */
function applyEchToSingBoxOutbound(outbound, echConfigRaw) {
  if (!outbound || !outbound.tls || !outbound.tls.enabled) return false;
  if (outbound.tls.reality && outbound.tls.reality.enabled) return false;
  const ech = normalizeEchConfig(echConfigRaw);
  if (!ech) return false;
  outbound.tls.ech = {
    enabled: true,
    config: [ech],
  };
  return true;
}

module.exports = {
  normalizeEchConfig,
  extractEchFromDohJson,
  lookupEchConfig,
  applyEchToSingBoxOutbound,
};
