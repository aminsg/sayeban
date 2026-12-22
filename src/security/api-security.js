'use strict';

const crypto = require('crypto');

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function getConfiguredOrigins() {
  return String(process.env.SAYEBAN_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

function isOriginAllowed(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  if (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin)) return true;
  try {
    const o = new URL(origin);
    const originHostPort = o.host.toLowerCase();
    const originFull = o.origin.toLowerCase();
    const host = String(req.headers.host || '').toLowerCase();
    const fwdHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim().toLowerCase();
    if (host && originHostPort === host) return true;
    if (fwdHost && originHostPort === fwdHost) return true;
    const allowlist = getConfiguredOrigins();
    if (allowlist.length && (allowlist.includes(originFull) || allowlist.includes(originHostPort))) {
      return true;
    }
    // Reverse proxies (e.g. Cloud Run / preview iframes) may rewrite Host to localhost
    // without forwarding x-forwarded-host. Browsers forbid cross-site JS from spoofing
    // Sec-Fetch-Site: same-origin, so accept same-origin fetches whose Referer agrees.
    const secFetchSite = String(req.headers['sec-fetch-site'] || '').trim().toLowerCase();
    if (secFetchSite === 'same-origin' && (o.protocol === 'https:' || o.protocol === 'http:')) {
      const referer = String(req.headers.referer || '').trim();
      if (!referer) return true;
      try {
        const refOrigin = new URL(referer).origin.toLowerCase();
        if (refOrigin === originFull) return true;
      } catch {
        return false;
      }
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * Optional token check for deployments exposing the local API beyond loopback.
 * Reads SAYEBAN_API_TOKEN from process.env (never hardcoded).
 */
function checkApiToken(req) {
  const configured = String(process.env.SAYEBAN_API_TOKEN || '').trim();
  if (!configured) return true;
  const authHeader = String(req.headers.authorization || '');
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const provided = match ? match[1].trim() : String(req.headers['x-sayeban-token'] || '').trim();
  if (!provided || provided.length !== configured.length) return false;
  return crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(configured));
}

const sseTickets = new Map();

function pruneSseTickets(now = Date.now()) {
  for (const [k, exp] of sseTickets.entries()) {
    if (exp <= now) sseTickets.delete(k);
  }
}

function createSseTicket(ttlMs = 30000) {
  pruneSseTickets();
  const ticket = crypto.randomBytes(24).toString('base64url');
  sseTickets.set(ticket, Date.now() + Math.max(5000, Math.min(120000, ttlMs)));
  return ticket;
}

function consumeSseTicket(ticket) {
  const tok = String(ticket || '').trim();
  if (!tok) return false;
  pruneSseTickets();
  const exp = sseTickets.get(tok);
  if (!exp || exp <= Date.now()) return false;
  sseTickets.delete(tok);
  return true;
}

function validateApiRequest(req) {
  const rawUrl = String(req.url || '');
  const qIdx = rawUrl.indexOf('?');
  const pathname = qIdx >= 0 ? rawUrl.slice(0, qIdx) : rawUrl;
  const isSse = pathname === '/api/events';

  if ((MUTATING_METHODS.has(req.method) || isSse) && !isOriginAllowed(req)) {
    return { ok: false, status: 403, error: 'درخواست از مبدأ غیرمجاز رد شد' };
  }

  // Never allow permanent API tokens in URL query strings.
  if (qIdx >= 0) {
    const params = new URLSearchParams(rawUrl.slice(qIdx + 1));
    if (params.has('token') || params.has('api_token') || params.has('apiKey')) {
      return { ok: false, status: 401, error: 'ارسال توکن دائم در URL مجاز نیست' };
    }
    if (isSse && params.has('ticket')) {
      if (!String(process.env.SAYEBAN_API_TOKEN || '').trim()) return { ok: true };
      if (consumeSseTicket(params.get('ticket'))) return { ok: true };
      return { ok: false, status: 401, error: 'شناسه نشست SSE نامعتبر یا منقضی است' };
    }
  }

  if (isSse && req.headers['x-sse-ticket'] && consumeSseTicket(req.headers['x-sse-ticket'])) {
    return { ok: true };
  }

  if (!checkApiToken(req)) {
    return { ok: false, status: 401, error: 'توکن احراز هویت API معتبر نیست' };
  }
  return { ok: true };
}

module.exports = {
  MUTATING_METHODS,
  isOriginAllowed,
  checkApiToken,
  createSseTicket,
  consumeSseTicket,
  validateApiRequest,
};
