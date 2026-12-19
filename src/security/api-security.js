'use strict';

const crypto = require('crypto');

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function isOriginAllowed(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  if (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin)) return true;
  try {
    const o = new URL(origin);
    const host = String(req.headers.host || '').toLowerCase();
    const fwdHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim().toLowerCase();
    const originHost = o.hostname.toLowerCase();
    if (host && o.host.toLowerCase() === host) return true;
    if (fwdHost && (o.host.toLowerCase() === fwdHost || originHost === fwdHost.split(':')[0])) return true;
    if (originHost.endsWith('.freebuff.site') || originHost.endsWith('.freebuff.com') || originHost.endsWith('.run.app')) return true;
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

function validateApiRequest(req) {
  if (MUTATING_METHODS.has(req.method) && !isOriginAllowed(req)) {
    return { ok: false, status: 403, error: 'درخواست از مبدأ غیرمجاز رد شد' };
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
  validateApiRequest,
};
