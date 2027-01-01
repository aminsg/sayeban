'use strict';

/**
 * Sayeban v4.3 Anti-DPI Toolkit:
 * - Dynamic uTLS browser fingerprint rotation
 * - AnyTLS dynamic padding profiles
 * - Hysteria2 multi-port hopping normalization (sing-box & Mihomo)
 * - Encrypted DNS pool rotation (DoH / DoT / DoQ)
 * - Dual-transport Reality -> XHTTP/SplitHTTP fallback builder
 * - 1-click Reverse / Relay chain validator with cycle detection
 */

const UTLS_FINGERPRINT_POOL = ['chrome', 'firefox', 'safari', 'ios', 'edge', 'qq'];

const PADDING_PROFILES = {
  balanced: [
    'stop=8',
    '0=30-30',
    '1=100-400',
    '2=400-500,c,500-1000,c,500-1000,c,500-1000,c,500-1000',
  ],
  aggressive: [
    'stop=10',
    '0=40-120',
    '1=200-700',
    '2=500-900,c,600-1400,c,700-1500,c,400-1000',
  ],
  stealth: [
    'stop=12',
    '0=64-192',
    '1=256-850',
    '2=450-1200,c,550-1300,c,600-1600,c,500-1100,c,300-800',
  ],
};

const DEFAULT_DNS_POOL = [
  'https://1.1.1.1/dns-query',
  'tls://dns.quad9.net',
  'quic://dns.adguard-dns.com',
  'https://8.8.8.8/dns-query',
];

function deterministicHash(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pickRotatedFingerprint(seed = '', fallback = 'chrome', hourBucket = null) {
  const bucket = hourBucket === null || hourBucket === undefined
    ? Math.floor(Date.now() / 3600000)
    : Number(hourBucket) || 0;
  const idx = deterministicHash(`${seed || 'sayeban'}:${bucket}`) % UTLS_FINGERPRINT_POOL.length;
  return UTLS_FINGERPRINT_POOL[idx] || fallback;
}

function buildAnyTlsPaddingScheme(profile = 'balanced') {
  const key = String(profile || 'balanced').trim().toLowerCase();
  return (PADDING_PROFILES[key] || PADDING_PROFILES.balanced).slice();
}

function normalizeHopPorts(raw) {
  const input = Array.isArray(raw) ? raw.join(',') : String(raw || '').trim();
  if (!input) return { singBox: [], mihomo: '' };
  const parts = input.split(/[\s,;]+/).map((p) => p.trim()).filter(Boolean);
  const singBox = [];
  const mihomoParts = [];
  for (const part of parts) {
    const m = part.match(/^(\d{1,5})(?:[-:](\d{1,5}))?$/);
    if (!m) continue;
    const start = Number(m[1]);
    const end = m[2] !== undefined ? Number(m[2]) : start;
    if (!Number.isInteger(start) || !Number.isInteger(end)) continue;
    if (start < 1 || start > 65535 || end < 1 || end > 65535) continue;
    const lo = Math.min(start, end);
    const hi = Math.max(start, end);
    singBox.push(`${lo}:${hi}`);
    mihomoParts.push(lo === hi ? String(lo) : `${lo}-${hi}`);
  }
  return {
    singBox: singBox.slice(0, 16),
    mihomo: mihomoParts.slice(0, 16).join(','),
  };
}

function normalizeHopInterval(raw, fallback = '30s') {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return fallback;
  const m = s.match(/^(\d+)(s|m)?$/);
  if (!m) return fallback;
  let seconds = Number(m[1]);
  if (m[2] === 'm') seconds *= 60;
  if (!Number.isFinite(seconds) || seconds <= 0) return fallback;
  seconds = Math.max(10, Math.min(600, Math.round(seconds)));
  return `${seconds}s`;
}

function parseDnsEndpointSpec(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (/^https:\/\//i.test(s)) {
    try {
      const u = new URL(s);
      return { type: 'https', server: u.hostname, server_port: Number(u.port) || 443, path: `${u.pathname || '/dns-query'}${u.search || ''}` };
    } catch { return null; }
  }
  if (/^tls:\/\//i.test(s)) {
    try {
      const u = new URL(s);
      return { type: 'tls', server: u.hostname, server_port: Number(u.port) || 853 };
    } catch { return null; }
  }
  if (/^quic:\/\//i.test(s)) {
    try {
      const u = new URL(s);
      return { type: 'quic', server: u.hostname, server_port: Number(u.port) || 853 };
    } catch { return null; }
  }
  if (/^udp:\/\//i.test(s)) {
    try {
      const u = new URL(s);
      return { type: 'udp', server: u.hostname, server_port: Number(u.port) || 53 };
    } catch { return null; }
  }
  if (/^[A-Za-z0-9.:_-]+$/.test(s)) {
    return { type: 'https', server: s, server_port: 443, path: '/dns-query' };
  }
  return null;
}

function buildDnsPoolServers({ pool = DEFAULT_DNS_POOL, detour = 'proxy', bootstrapTag = 'dns-bootstrap', maxServers = 4 } = {}) {
  const list = Array.isArray(pool) && pool.length ? pool : DEFAULT_DNS_POOL;
  const out = [];
  const seen = new Set();
  for (let i = 0; i < list.length && out.length < maxServers; i += 1) {
    const spec = parseDnsEndpointSpec(list[i]);
    if (!spec || !spec.server) continue;
    const key = `${spec.type}:${spec.server}:${spec.server_port || ''}:${spec.path || ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const entry = {
      type: spec.type,
      tag: `dns-pool-${out.length + 1}`,
      server: spec.server,
      detour,
      domain_resolver: bootstrapTag,
    };
    if (spec.server_port) entry.server_port = spec.server_port;
    if (spec.path) entry.path = spec.path;
    out.push(entry);
  }
  return out;
}

function buildXhttpFallbackNode(sourceNode, options = {}) {
  if (!sourceNode || typeof sourceNode !== 'object' || !sourceNode.outbound) {
    throw new Error('سرور مبدأ نامعتبر است.');
  }
  const ob = sourceNode.outbound;
  if (!['vless', 'vmess', 'trojan'].includes(ob.type)) {
    throw new Error('مسیر پشتیبان XHTTP فقط برای پروتکل‌های VLESS، VMess و Trojan پشتیبانی می‌شود.');
  }
  const host = String(options.host || sourceNode.host || ob.server || '').trim();
  const port = Math.max(1, Math.min(65535, Number(options.port || sourceNode.port || ob.server_port || 443)));
  const sni = String(options.sni || (ob.tls && ob.tls.server_name) || host).trim();
  const rawPath = String(options.path || '/xhttp').trim();
  const xhttpPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  const xhttpMode = ['auto', 'packet-up', 'stream-up', 'stream-one'].includes(options.mode) ? options.mode : 'auto';
  const nextOb = JSON.parse(JSON.stringify(ob));
  nextOb.server = host;
  nextOb.server_port = port;
  delete nextOb.flow; // XTLS Vision flow is incompatible with XHTTP/SplitHTTP.
  nextOb.transport = {
    type: 'xhttp',
    host: sni || host,
    path: xhttpPath,
    mode: xhttpMode,
  };
  nextOb.tls = {
    enabled: true,
    server_name: sni || host,
    alpn: ['h2', 'http/1.1'],
    utls: { enabled: true, fingerprint: pickRotatedFingerprint(sourceNode.id || host) },
  };
  return {
    id: `${String(sourceNode.id || 'node').replace(/[^a-zA-Z0-9_-]/g, '')}-xhttp-${Date.now().toString(36).slice(-4)}`,
    protocol: sourceNode.protocol || ob.type,
    name: `${sourceNode.name || host} [XHTTP]`,
    host,
    port,
    outbound: nextOb,
    xhttpFallbackFor: sourceNode.id || null,
    fragment: { enabled: true, fallbackDelay: '200ms' },
  };
}

function validateRelayChain(nodes, entryNodeId, exitNodeId) {
  const list = Array.isArray(nodes) ? nodes : [];
  const entryId = String(entryNodeId || '').trim();
  const exitId = String(exitNodeId || '').trim();
  if (!entryId || !exitId) {
    return { ok: false, error: 'سرور ورودی و سرور خروجی هر دو باید انتخاب شوند.' };
  }
  if (entryId === exitId) {
    return { ok: false, error: 'سرور ورودی و خروجی نمی‌توانند یکسان باشند.' };
  }
  const byId = new Map(list.filter((n) => n && n.id).map((n) => [String(n.id), n]));
  const entryNode = byId.get(entryId);
  const exitNode = byId.get(exitId);
  if (!entryNode || !exitNode) {
    return { ok: false, error: 'یکی از سرورهای انتخاب‌شده در لیست یافت نشد.' };
  }
  // Walk entry's detour chain to guarantee linking exit -> entry does not introduce a cycle.
  const visited = new Set([exitId]);
  let cursor = entryId;
  while (cursor && byId.has(cursor)) {
    if (visited.has(cursor)) {
      return { ok: false, error: 'این ترکیب باعث ایجاد حلقه (Cycle) در زنجیره سرورها می‌شود.' };
    }
    visited.add(cursor);
    const n = byId.get(cursor);
    cursor = n && n.detourNodeId ? String(n.detourNodeId).trim() : '';
  }
  return { ok: true, entryNode, exitNode };
}

module.exports = {
  UTLS_FINGERPRINT_POOL,
  PADDING_PROFILES,
  DEFAULT_DNS_POOL,
  pickRotatedFingerprint,
  buildAnyTlsPaddingScheme,
  normalizeHopPorts,
  normalizeHopInterval,
  parseDnsEndpointSpec,
  buildDnsPoolServers,
  buildXhttpFallbackNode,
  validateRelayChain,
};
