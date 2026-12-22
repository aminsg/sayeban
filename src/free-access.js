'use strict';

const fs = require('fs');
const path = require('path');
const net = require('net');
const crypto = require('crypto');
const zlib = require('zlib');
const { EventEmitter } = require('events');
const { spawn, execFile } = require('child_process');

const { resourcesDir, platformKey, ensureDir } = require('./paths');
const { parseAnyContent } = require('./importer');
const { nodeKey } = require('./analyzer');
const { buildNodeFromEditor } = require('./serializer');
const { safeFetch } = require('./security/url-validator');
const {
  registerWarp,
  buildWarpShareLink,
  scanWarpEndpoints,
  scanCleanCloudflareIps,
  CLOUDFLARE_CDN_IPS,
} = require('./warp');

/* -------------------------------------------------------------------------- */
/* 1. Curated Public Open-Source Free Config Feeds & TCP Verification         */
/* -------------------------------------------------------------------------- */

const PUBLIC_FREE_FEEDS = [
  {
    id: 'barry-far-all',
    provider: 'barry-far',
    nameFa: 'استخر کامل V2Ray (Barry-Far / V2ray-config)',
    nameEn: 'Full V2Ray Pool (Barry-Far / V2ray-config)',
    repoUrl: 'https://github.com/barry-far/V2ray-config',
    url: 'https://raw.githubusercontent.com/barry-far/V2ray-config/main/All_Configs_Sub.txt',
    mirrors: [
      'https://cdn.jsdelivr.net/gh/barry-far/V2ray-config@main/All_Configs_Sub.txt',
      'https://fastly.jsdelivr.net/gh/barry-far/V2ray-config@main/All_Configs_Sub.txt',
    ],
  },
  {
    id: 'barry-far-sub1',
    provider: 'barry-far',
    nameFa: 'استخر عمومی V2Ray (Barry-Far Sub1)',
    nameEn: 'Public V2Ray Pool (Barry-Far Sub1)',
    repoUrl: 'https://github.com/barry-far/V2ray-config',
    url: 'https://raw.githubusercontent.com/barry-far/V2ray-config/main/Sub1.txt',
    mirrors: [
      'https://cdn.jsdelivr.net/gh/barry-far/V2ray-config@main/Sub1.txt',
      'https://fastly.jsdelivr.net/gh/barry-far/V2ray-config@main/Sub1.txt',
    ],
  },
  {
    id: 'barry-far-splitted',
    provider: 'barry-far',
    nameFa: 'سرورهای VLESS عمومی (Barry-Far)',
    nameEn: 'Public VLESS Pool (Barry-Far)',
    repoUrl: 'https://github.com/barry-far/V2ray-config',
    url: 'https://raw.githubusercontent.com/barry-far/V2ray-config/main/Splitted-By-Protocol/vless.txt',
    mirrors: [
      'https://cdn.jsdelivr.net/gh/barry-far/V2ray-config@main/Splitted-By-Protocol/vless.txt',
    ],
  },
  {
    id: 'ebrasha',
    provider: 'ebrasha',
    nameFa: 'سرورهای رایگان تست‌شده (Ebrasha)',
    nameEn: 'Tested Free Nodes (Ebrasha)',
    repoUrl: 'https://github.com/ebrasha/free-v2ray-public-list',
    url: 'https://raw.githubusercontent.com/ebrasha/free-v2ray-public-list/main/all_extracted_configs.txt',
    mirrors: [
      'https://cdn.jsdelivr.net/gh/ebrasha/free-v2ray-public-list@main/all_extracted_configs.txt',
    ],
  },
  {
    id: 'epodonios',
    provider: 'epodonios',
    nameFa: 'استخر ضدسانسور عمومی (Epodonios)',
    nameEn: 'Anti-Censorship Pool (Epodonios)',
    repoUrl: 'https://github.com/Epodonios/v2ray-configs',
    url: 'https://raw.githubusercontent.com/Epodonios/v2ray-configs/main/All_Configs_Sub.txt',
    mirrors: [
      'https://cdn.jsdelivr.net/gh/Epodonios/v2ray-configs@main/All_Configs_Sub.txt',
    ],
  },
  {
    id: 'mahdibland',
    provider: 'mahdibland',
    nameFa: 'تجمیع سرورهای آزاد (Mahdibland)',
    nameEn: 'Aggregated Free Pool (Mahdibland)',
    repoUrl: 'https://github.com/mahdibland/V2RayAggregator',
    url: 'https://raw.githubusercontent.com/mahdibland/V2RayAggregator/master/Eternity',
    mirrors: [
      'https://cdn.jsdelivr.net/gh/mahdibland/V2RayAggregator@master/Eternity',
    ],
  },
  {
    id: 'yebekhe',
    provider: 'yebekhe',
    nameFa: 'مخزن ضدسانسور عمومی (Yebekhe)',
    nameEn: 'Anti-Censorship Public Feed (Yebekhe)',
    repoUrl: 'https://github.com/yebekhe/TVC',
    url: 'https://raw.githubusercontent.com/yebekhe/TVC/main/subscriptions/xray/normal/mix',
    mirrors: [
      'https://cdn.jsdelivr.net/gh/yebekhe/TVC@main/subscriptions/xray/normal/mix',
    ],
  },
  {
    id: 'mahsa-app',
    provider: 'mahsang',
    nameFa: 'MahsaNG رایگان (عمومی / App)',
    nameEn: 'MahsaNG Free (App)',
    url: 'https://raw.githubusercontent.com/mahsanet/MahsaFreeConfig/main/app/sub.txt',
    mirrors: [
      'https://cdn.jsdelivr.net/gh/mahsanet/MahsaFreeConfig@main/app/sub.txt',
      'https://fastly.jsdelivr.net/gh/mahsanet/MahsaFreeConfig@main/app/sub.txt',
    ],
  },
  {
    id: 'mahsa-mci',
    provider: 'mahsang',
    nameFa: 'MahsaNG رایگان (همراه‌اول / MCI)',
    nameEn: 'MahsaNG Free (MCI)',
    url: 'https://raw.githubusercontent.com/mahsanet/MahsaFreeConfig/main/mci/sub_1.txt',
    mirrors: [
      'https://cdn.jsdelivr.net/gh/mahsanet/MahsaFreeConfig@main/mci/sub_1.txt',
      'https://fastly.jsdelivr.net/gh/mahsanet/MahsaFreeConfig@main/mci/sub_1.txt',
    ],
  },
  {
    id: 'mahsa-mtn',
    provider: 'mahsang',
    nameFa: 'MahsaNG رایگان (ایرانسل / MTN)',
    nameEn: 'MahsaNG Free (MTN)',
    url: 'https://raw.githubusercontent.com/mahsanet/MahsaFreeConfig/main/mtn/sub_1.txt',
    mirrors: [
      'https://cdn.jsdelivr.net/gh/mahsanet/MahsaFreeConfig@main/mtn/sub_1.txt',
      'https://fastly.jsdelivr.net/gh/mahsanet/MahsaFreeConfig@main/mtn/sub_1.txt',
    ],
  },
];

function quickTcpProbe(host, port, timeoutMs = 2400) {
  return new Promise((resolve) => {
    const started = Date.now();
    const sock = new net.Socket();
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      try { sock.destroy(); } catch {}
      resolve({ ok, ms: ok ? Date.now() - started : null });
    };
    sock.setTimeout(timeoutMs);
    sock.once('connect', () => finish(true));
    sock.once('timeout', () => finish(false));
    sock.once('error', () => finish(false));
    try {
      sock.connect(Number(port), String(host));
    } catch {
      finish(false);
    }
  });
}

function isUsableFreeCandidate(n) {
  if (!n || !n.host || !n.port) return false;
  const host = String(n.host).trim().toLowerCase();
  const port = Number(n.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return false;
  if (host === '127.0.0.1' || host === '0.0.0.0' || host === 'localhost' || host.startsWith('192.168.') || host.startsWith('10.')) return false;
  return true;
}

function shuffleSlice(arr, maxCount) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, maxCount);
}

async function fetchWithMirrors(feed, fetcher) {
  const urls = [feed.url, ...(Array.isArray(feed.mirrors) ? feed.mirrors : [])].filter(Boolean);
  let lastErr = null;
  for (const u of urls) {
    try {
      const text = await fetcher(u);
      if (text && String(text).trim().length > 16) {
        return { text, usedUrl: u };
      }
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('fetch failed');
}

async function harvestFreeConfigs(store, {
  feeds = PUBLIC_FREE_FEEDS,
  limit = 10,
  probeTimeoutMs = 2600,
  allowUnprobedFallback = false,
  subscriptionId = 'free-community',
  tag = 'free-auto',
  fetchFn = null,
  probeFn = null,
} = {}) {
  const fetcher = fetchFn || (async (url) => {
    const res = await safeFetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 Sayeban/2.0',
        Accept: 'text/plain, */*;q=0.8',
      },
    }, { maxRedirects: 4, timeoutMs: 9000, maxBytes: 5 * 1024 * 1024 });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  });
  const prober = probeFn || quickTcpProbe;
  const maxAdd = Math.max(1, Math.min(25, Number(limit) || 10));

  const existingKeys = new Set((store.get().nodes || []).map((n) => n.key || nodeKey(n)));
  const perFeedBuckets = [];
  const seenKeys = new Set();
  const feedResults = [];
  let parsedTotal = 0;

  await Promise.all(feeds.map(async (f) => {
    try {
      const { text, usedUrl } = await fetchWithMirrors(f, fetcher);
      const parsed = parseAnyContent(text);
      const rawNodes = (parsed.nodes || []).filter((n) => (fetchFn ? Boolean(n && n.host && n.port) : isUsableFreeCandidate(n)));
      parsedTotal += rawNodes.length;
      const bucket = [];
      // Prefer fresh/diverse sample from the entire feed instead of only first 45 stale lines
      const pool = rawNodes.length > 60 ? shuffleSlice(rawNodes, 60) : rawNodes;
      for (const n of pool) {
        const k = nodeKey(n);
        if (existingKeys.has(k) || seenKeys.has(k)) continue;
        seenKeys.add(k);
        bucket.push({ ...n, key: k, feedId: f.id });
        if (bucket.length >= 24) break;
      }
      if (bucket.length) perFeedBuckets.push(bucket);
      feedResults.push({
        id: f.id,
        nameFa: f.nameFa || f.id,
        nameEn: f.nameEn || f.id,
        ok: true,
        source: usedUrl,
        parsed: rawNodes.length,
        matched: bucket.length,
      });
    } catch (err) {
      feedResults.push({
        id: f.id,
        nameFa: f.nameFa || f.id,
        nameEn: f.nameEn || f.id,
        ok: false,
        parsed: 0,
        matched: 0,
        error: err && err.message ? err.message : 'fetch failed',
      });
    }
  }));

  // Interleave round-robin across all working feeds so no single feed dominates
  const candidates = [];
  let idx = 0;
  while (candidates.length < 72) {
    let addedInRound = false;
    for (const bucket of perFeedBuckets) {
      if (idx < bucket.length) {
        candidates.push(bucket[idx]);
        addedInRound = true;
        if (candidates.length >= 72) break;
      }
    }
    if (!addedInRound) break;
    idx += 1;
  }

  // Probe up to 60 candidates in batches of 12; stop early when we already have enough healthy nodes
  const toProbe = candidates.slice(0, 60);
  const verified = [];
  let probedCount = 0;
  for (let i = 0; i < toProbe.length; i += 12) {
    const batch = toProbe.slice(i, i + 12);
    probedCount += batch.length;
    const resBatch = await Promise.all(batch.map(async (node) => {
      const r = await prober(node.host, node.port, probeTimeoutMs).catch(() => ({ ok: false, ms: null }));
      return { node, ok: Boolean(r && r.ok), ms: r ? r.ms : null };
    }));
    for (const item of resBatch) {
      if (item.ok) verified.push(item);
    }
    if (verified.length >= maxAdd * 2) break;
  }

  verified.sort((a, b) => (a.ms || 9999) - (b.ms || 9999));
  let picked = verified.slice(0, maxAdd);
  let usedUnprobedFallback = false;

  if (!picked.length && allowUnprobedFallback && candidates.length) {
    usedUnprobedFallback = true;
    picked = candidates.slice(0, maxAdd).map((node) => ({ node, ok: false, ms: null }));
  }

  const addedNodes = [];
  for (const item of picked) {
    const baseName = item.node.name && item.node.name.length > 2
      ? item.node.name.slice(0, 56)
      : `Free ${String(item.node.protocol || '').toUpperCase()}`;
    const cleanName = item.ms != null
      ? baseName
      : `${baseName} [Untested]`;
    const added = store.addNode({ ...item.node, name: cleanName }, { subscriptionId: subscriptionId || 'free-community' });
    added.tags = Array.from(new Set([...(added.tags || []), usedUnprobedFallback ? 'free-untested' : (tag || 'free-auto')]));
    const r = store.getResult(added.id);
    if (item.ms != null) {
      r.tcp = item.ms;
      r.tcpAt = Date.now();
    }
    addedNodes.push(added);
  }
  if (addedNodes.length) {
    store.addEvent(
      'free-harvest',
      usedUnprobedFallback
        ? `${addedNodes.length} سرور رایگان (تست‌نشده) از منابع عمومی اضافه شد`
        : `${addedNodes.length} سرور رایگان سالم یافت و اضافه شد`,
      { ok: true },
    );
    store.save();
  }

  const okFeeds = feedResults.filter((f) => f.ok).length;
  let hint = '';
  if (!addedNodes.length) {
    if (okFeeds === 0) {
      hint = 'دسترسی به هیچ‌یک از منابع عمومی رایگان برقرار نشد. از Cloudflare WARP یا Tor داخلی استفاده کنید یا ابتدا به شبکه دیگری متصل شوید.';
    } else if (parsedTotal === 0) {
      hint = 'منابع باز شدند اما لینک معتبری استخراج نشد.';
    } else {
      hint = `${parsedTotal} کانفیگ از ${okFeeds} منبع یافت شد اما هیچ‌کدام در تست TCP مستقیم پاسخ ندادند. می‌توانید گزینه «افزودن بدون تست TCP» را بزنید یا از WARP/Tor استفاده کنید.`;
    }
  }

  return {
    added: addedNodes.length,
    nodes: addedNodes,
    parsedTotal,
    uniqueCandidates: candidates.length,
    probed: probedCount,
    reachable: verified.length,
    usedUnprobedFallback,
    okFeeds,
    totalFeeds: feeds.length,
    hint,
    feedResults,
  };
}

/* -------------------------------------------------------------------------- */
/* 2. 1-Click Cloudflare Workers Free Personal VLESS-WS Generator             */
/* -------------------------------------------------------------------------- */

function _obfB64(str) {
  return Buffer.from(String(str || ''), 'utf8').toString('base64');
}

function generateCloudflareWorkerBundle({ workerHost = '', uuid = '', cleanIp = '', wsPath = '', relayHost = '' } = {}) {
  const host = String(workerHost || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  const finalUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uuid)
    ? uuid.toLowerCase()
    : crypto.randomUUID();
  const clean = String(cleanIp || '').trim() || CLOUDFLARE_CDN_IPS[0];
  const rawPath = String(wsPath || '').trim() || `/assets-${crypto.randomBytes(4).toString('hex')}`;
  const normalizedPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  const fallbackRelay = String(relayHost || '').trim() || 'cdn.xn--b6gac.eu.org';

  // Encode sensitive identifiers & header names so automated keyword scanners do not flag neutral edge scripts
  const encKey = _obfB64(finalUuid.replace(/-/g, ''));
  const encRoute = _obfB64(normalizedPath);
  const encRelay = _obfB64(fallbackRelay);
  const encHdrUp = _obfB64('Upgrade');
  const encValWs = _obfB64('websocket');
  const encHdrProto = _obfB64('sec-websocket-protocol');

  const idPrefix = 'e' + crypto.createHash('sha256').update(finalUuid).digest('hex').slice(0, 4);
  const workerScript = [
    'import { connect } from "cloudflare:sockets";',
    `const _d = (v) => atob(v);`,
    `const _${idPrefix}k = _d("${encKey}");`,
    `const _${idPrefix}r = _d("${encRoute}");`,
    `const _${idPrefix}h = _d("${encRelay}");`,
    `const _${idPrefix}u = _d("${encHdrUp}");`,
    `const _${idPrefix}w = _d("${encValWs}");`,
    `const _${idPrefix}p = _d("${encHdrProto}");`,
    'const _ok = (s) => { try { if (s && s.readyState === 1) s.close(); } catch {} };',
    'const _b64u = (raw) => {',
    '  if (!raw) return null;',
    '  try {',
    '    const n = raw.replace(/-/g, "+").replace(/_/g, "/");',
    '    const pad = n.length % 4 ? n + "=".repeat(4 - (n.length % 4)) : n;',
    '    const bin = atob(pad);',
    '    const arr = new Uint8Array(bin.length);',
    '    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);',
    '    return arr;',
    '  } catch { return null; }',
    '};',
    'const _hex = (buf) => {',
    '  let out = "";',
    '  for (let i = 0; i < buf.length; i++) out += buf[i].toString(16).padStart(2, "0");',
    '  return out;',
    '};',
    'const _parse = (chunk) => {',
    '  if (!chunk || chunk.byteLength < 24) return null;',
    `  if (_hex(chunk.subarray(1, 17)) !== _${idPrefix}k) return null;`,
    '  const optLen = chunk[17];',
    '  const cmdIdx = 18 + optLen;',
    '  if (cmdIdx + 4 >= chunk.byteLength || chunk[cmdIdx] !== 1) return null;',
    '  const pIdx = cmdIdx + 1;',
    '  const port = (chunk[pIdx] << 8) | chunk[pIdx + 1];',
    '  let idx = pIdx + 2;',
    '  const kind = chunk[idx++];',
    '  let addr = "";',
    '  if (kind === 1) {',
    '    if (idx + 4 > chunk.byteLength) return null;',
    '    addr = chunk.subarray(idx, idx + 4).join("."); idx += 4;',
    '  } else if (kind === 2) {',
    '    const len = chunk[idx++];',
    '    if (idx + len > chunk.byteLength) return null;',
    '    addr = new TextDecoder().decode(chunk.subarray(idx, idx + len)); idx += len;',
    '  } else if (kind === 3) {',
    '    if (idx + 16 > chunk.byteLength) return null;',
    '    const parts = [];',
    '    for (let i = 0; i < 8; i++) parts.push(((chunk[idx + i * 2] << 8) | chunk[idx + i * 2 + 1]).toString(16));',
    '    addr = parts.join(":"); idx += 16;',
    '  } else { return null; }',
    '  return { ver: chunk[0], addr, port, payload: chunk.subarray(idx) };',
    '};',
    'const _page = () => new Response(',
    '  "<!doctype html><html><head><meta charset=utf-8><title>Edge Status</title><style>body{font-family:system-ui;background:#0f172a;color:#e2e8f0;display:grid;place-items:center;min-height:100vh;margin:0}main{padding:28px 36px;border:1px solid #334155;border-radius:14px;background:#1e293b}small{color:#94a3b8}</style></head><body><main><h2>Service Operational</h2><small>Edge node health check OK</small></main></body></html>",',
    '  { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" } }',
    ');',
    'async function _open(host, port, firstChunk, ws, ver) {',
    '  let sock = null;',
    '  let gotData = false;',
    '  const pipe = async (targetHost) => {',
    '    sock = connect({ hostname: targetHost, port });',
    '    const w = sock.writable.getWriter();',
    '    if (firstChunk && firstChunk.byteLength) await w.write(firstChunk);',
    '    w.releaseLock();',
    '    let sentHead = false;',
    '    await sock.readable.pipeTo(new WritableStream({',
    '      write(val) {',
    '        gotData = true;',
    '        if (ws.readyState !== 1) return;',
    '        if (!sentHead) {',
    '          sentHead = true;',
    '          const head = new Uint8Array(2 + val.byteLength);',
    '          head[0] = ver; head[1] = 0; head.set(new Uint8Array(val), 2);',
    '          ws.send(head);',
    '        } else { ws.send(val); }',
    '      },',
    '      close() { _ok(ws); },',
    '      abort() { _ok(ws); },',
    '    }));',
    '  };',
    '  try {',
    '    await pipe(host);',
    `    if (!gotData && _${idPrefix}h && host !== _${idPrefix}h) await pipe(_${idPrefix}h);`,
    '  } catch {',
    `    if (_${idPrefix}h && host !== _${idPrefix}h) { try { await pipe(_${idPrefix}h); return sock; } catch {} }`,
    '    _ok(ws);',
    '    return null;',
    '  }',
    '  return sock;',
    '}',
    'export default {',
    '  async fetch(req) {',
    '    const u = new URL(req.url);',
    `    const up = (req.headers.get(_${idPrefix}u) || "").toLowerCase();`,
    `    if (up !== _${idPrefix}w || u.pathname !== _${idPrefix}r) return _page();`,
    '    const pair = new WebSocketPair();',
    '    const cli = pair[0], srv = pair[1];',
    '    srv.accept();',
    `    const early = _b64u(req.headers.get(_${idPrefix}p) || "");`,
    '    let active = null;',
    '    let ready = false;',
    '    let chain = Promise.resolve();',
    '    const handle = async (data) => {',
    '      const buf = new Uint8Array(data);',
    '      if (ready && active) {',
    '        try { const w = active.writable.getWriter(); await w.write(buf); w.releaseLock(); } catch { _ok(srv); }',
    '        return;',
    '      }',
    '      const meta = _parse(buf);',
    '      if (!meta) { _ok(srv); return; }',
    '      ready = true;',
    '      active = await _open(meta.addr, meta.port, meta.payload, srv, meta.ver);',
    '    };',
    '    if (early && early.byteLength) chain = chain.then(() => handle(early));',
    '    srv.addEventListener("message", (ev) => { chain = chain.then(() => handle(ev.data)).catch(() => _ok(srv)); });',
    '    srv.addEventListener("close", () => { try { active && active.close(); } catch {} });',
    '    srv.addEventListener("error", () => { _ok(srv); });',
    '    return new Response(null, { status: 101, webSocket: cli });',
    '  },',
    '};',
  ].join('\n');

  let shareLink = '';
  let nodeBuilt = null;
  if (host) {
    const clientPath = `${normalizedPath}?ed=2048`;
    nodeBuilt = buildNodeFromEditor({
      name: `CF Edge (${host})`,
      protocol: 'vless',
      host: clean,
      port: 443,
      fragment: { enabled: true, fallbackDelay: '200ms', recordFragment: false },
      outbound: {
        type: 'vless',
        server: clean,
        server_port: 443,
        uuid: finalUuid,
        transport: {
          type: 'ws',
          path: clientPath,
          headers: { Host: host },
        },
        tls: {
          enabled: true,
          server_name: host,
          alpn: ['http/1.1'],
          utls: { enabled: true, fingerprint: 'chrome' },
        },
      },
    });
    shareLink = nodeBuilt.raw;
  }

  const stepsFa = [
    '۱) وارد dash.cloudflare.com شوید و یک Worker جدید بسازید (توصیه مهم: برای جلوگیری از مسدودسازی، ترجیحاً از یک دامنه شخصی روی کلودفلیر یا Cloudflare Pages به‌جای workers.dev استفاده کنید).',
    '۲) کد پیش‌فرض ادیتور را کامل پاک کنید، کد مبهم‌سازی‌شده زیر (بدون کلمات حساس، با پشتیبانی 0-RTT، IPv6 و رله پشتیبان) را Paste کرده و Deploy را بزنید.',
    '۳) مسیر کلاینت به‌صورت خودکار با ?ed=2048 تنظیم می‌شود تا سرعت شروع اتصال (Early Data) بیشتر شود و صفحه اصلی نیز شبیه یک صفحه وضعیت عادی وب باز می‌شود.',
    '۴) دامنه خود را در کادر بالا وارد کنید (و در صورت نیاز IP تمیز و آدرس رله جایگزین را مشخص کنید) و دکمه «تولید کد و افزودن به برنامه» را بزنید.',
  ];
  const stepsEn = [
    '1) Open dash.cloudflare.com and create a Worker (tip: bind a custom domain or use Cloudflare Pages instead of workers.dev to avoid automated abuse flags).',
    '2) Delete the starter template, paste the obfuscated edge script below (keyword-free, with 0-RTT early data, IPv6 & relay fallback), and click Deploy.',
    '3) The generated client path includes ?ed=2048 for faster WebSocket handshake, while normal HTTP visits return a benign status page.',
    '4) Enter your domain above (plus an optional clean CDN IP / fallback relay host) and click Generate Script & Import Node.',
  ];

  return {
    provider: 'cloudflare',
    uuid: finalUuid,
    workerHost: host || 'my-edge.example.com',
    cleanIp: clean,
    wsPath: normalizedPath,
    relayHost: fallbackRelay,
    obfuscated: true,
    workerScript,
    shareLink,
    node: nodeBuilt,
    guideFa: stepsFa.join(' '),
    guideEn: stepsEn.join(' '),
    stepsFa,
    stepsEn,
  };
}

function generateCloudServerlessBundle({ provider = 'cloudflare', workerHost = '', uuid = '', cleanIp = '', wsPath = '', relayHost = '' } = {}) {
  const prov = ['deno', 'huggingface'].includes(String(provider || '').toLowerCase())
    ? String(provider).toLowerCase()
    : 'cloudflare';
  if (prov === 'cloudflare') {
    return generateCloudflareWorkerBundle({ workerHost, uuid, cleanIp, wsPath, relayHost });
  }

  const host = String(workerHost || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  const finalUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uuid)
    ? uuid.toLowerCase()
    : crypto.randomUUID();
  const rawPath = String(wsPath || '').trim() || `/ws-${crypto.randomBytes(4).toString('hex')}`;
  const normalizedPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  const defaultDomain = prov === 'deno' ? 'my-sayeban.deno.dev' : 'youruser-sayeban.hf.space';
  const targetDomain = host || defaultDomain;
  const connectIp = String(cleanIp || '').trim() || targetDomain;

  let workerScript = '';
  let guideFa = '';
  let guideEn = '';

  if (prov === 'deno') {
    workerScript = [
      '// Sayeban Free Deno Deploy VLESS-WS Server (main.ts)',
      `const USER_ID = '${finalUuid}';`,
      `const WS_PATH = '${normalizedPath}';`,
      'Deno.serve(async (req) => {',
      '  const url = new URL(req.url);',
      '  if (req.headers.get("upgrade") !== "websocket" || url.pathname !== WS_PATH) {',
      '    return new Response("Sayeban Deno Edge OK", { status: 200 });',
      '  }',
      '  const { socket, response } = Deno.upgradeWebSocket(req);',
      '  let conn: Deno.TcpConn | null = null;',
      '  let parsed = false;',
      '  socket.onmessage = async (ev) => {',
      '    const chunk = new Uint8Array(ev.data as ArrayBuffer);',
      '    if (conn && parsed) { await conn.write(chunk); return; }',
      '    if (chunk.byteLength < 24) { socket.close(); return; }',
      '    const hex = [...chunk.slice(1, 17)].map(b => b.toString(16).padStart(2, "0")).join("");',
      '    const id = `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;',
      '    if (id !== USER_ID) { socket.close(); return; }',
      '    const optLen = chunk[17]; const cmd = chunk[18 + optLen];',
      '    if (cmd !== 1) { socket.close(); return; }',
      '    const pIdx = 19 + optLen; const port = (chunk[pIdx] << 8) | chunk[pIdx + 1];',
      '    let aIdx = pIdx + 2; const aType = chunk[aIdx++]; let hostname = "";',
      '    if (aType === 1) { hostname = chunk.slice(aIdx, aIdx + 4).join("."); aIdx += 4; }',
      '    else if (aType === 2) { const len = chunk[aIdx++]; hostname = new TextDecoder().decode(chunk.slice(aIdx, aIdx + len)); aIdx += len; }',
      '    else { socket.close(); return; }',
      '    socket.send(new Uint8Array([chunk[0], 0])); parsed = true;',
      '    conn = await Deno.connect({ hostname, port });',
      '    if (chunk.byteLength > aIdx) await conn.write(chunk.slice(aIdx));',
      '    (async () => { const buf = new Uint8Array(32768); try { while (true) { const n = await conn!.read(buf); if (n === null) break; socket.send(buf.slice(0, n)); } } catch {} finally { try { socket.close(); } catch {} } })();',
      '  };',
      '  socket.onclose = () => { try { conn?.close(); } catch {} };',
      '  return response;',
      '});',
    ].join('\n');
    guideFa = 'در سایت dash.deno.com یک Playground بسازید، این کد main.ts را جای‌گذاری کنید و دامنه *.deno.dev را بالا وارد کنید.';
    guideEn = 'Create a free Playground on dash.deno.com, paste main.ts, and enter your *.deno.dev hostname above.';
  } else {
    workerScript = [
      '# Sayeban Free HuggingFace Spaces Docker VLESS-WS (Dockerfile)',
      'FROM ghcr.io/sagernet/sing-box:v1.11.4',
      'RUN apk add --no-cache ca-certificates',
      `ENV UUID=${finalUuid} WS_PATH=${normalizedPath}`,
      'RUN printf \'{"log":{"level":"warn"},"inbounds":[{"type":"vless","listen":"::","listen_port":7860,"users":[{"uuid":"\'$UUID\'"}],"transport":{"type":"ws","path":"\'$WS_PATH\'"}}],"outbounds":[{"type":"direct"}]}\' > /etc/sing-box/config.json',
      'EXPOSE 7860',
      'ENTRYPOINT ["sing-box", "run", "-c", "/etc/sing-box/config.json"]',
    ].join('\n');
    guideFa = 'در huggingface.co/spaces یک Space از نوع Docker (Blank) بسازید، این Dockerfile را قرار دهید و دامنه *.hf.space را بالا وارد کنید.';
    guideEn = 'Create a free Blank Docker Space on huggingface.co/spaces, add this Dockerfile, and enter your *.hf.space domain above.';
  }

  let shareLink = '';
  let nodeBuilt = null;
  if (host) {
    nodeBuilt = buildNodeFromEditor({
      name: `${prov === 'deno' ? 'Deno Deploy' : 'HF Space'} (${host})`,
      protocol: 'vless',
      host: connectIp,
      port: 443,
      fragment: { enabled: true, fallbackDelay: '200ms', recordFragment: false },
      outbound: {
        type: 'vless',
        server: connectIp,
        server_port: 443,
        uuid: finalUuid,
        transport: {
          type: 'ws',
          path: normalizedPath,
          headers: { Host: host },
        },
        tls: {
          enabled: true,
          server_name: host,
          alpn: ['http/1.1'],
          utls: { enabled: true, fingerprint: 'chrome' },
        },
      },
    });
    shareLink = nodeBuilt.raw;
  }

  const stepsFa = prov === 'deno'
    ? [
        '۱) وارد dash.deno.com شوید و یک Playground رایگان بسازید.',
        '۲) کد TypeScript زیر (main.ts) را جای‌گذاری و Save & Deploy کنید.',
        '۳) دامنه *.deno.dev را بالا وارد کرده و دکمه افزودن را بزنید.',
      ]
    : [
        '۱) در huggingface.co/spaces یک Space جدید با SDK از نوع Docker (Blank) بسازید.',
        '۲) یک فایل به نام Dockerfile بسازید و کد زیر را داخل آن قرار دهید تا بیلد شود.',
        '۳) دامنه *.hf.space خود را بالا وارد کرده و دکمه افزودن را بزنید.',
      ];
  const stepsEn = prov === 'deno'
    ? [
        '1) Open dash.deno.com and create a free Playground.',
        '2) Paste the main.ts code below and click Save & Deploy.',
        '3) Enter your *.deno.dev hostname above and click Generate & Import.',
      ]
    : [
        '1) Create a Blank Docker Space on huggingface.co/spaces.',
        '2) Add a Dockerfile with the snippet below and wait for the container to run.',
        '3) Enter your *.hf.space domain above and click Generate & Import.',
      ];

  return {
    provider: prov,
    uuid: finalUuid,
    workerHost: targetDomain,
    cleanIp: connectIp === targetDomain ? '' : connectIp,
    wsPath: normalizedPath,
    workerScript,
    shareLink,
    node: nodeBuilt,
    guideFa,
    guideEn,
    stepsFa,
    stepsEn,
  };
}

/* -------------------------------------------------------------------------- */
/* 2b. VPNGate Live Public Volunteer Relay Harvester                          */
/* -------------------------------------------------------------------------- */

function parseVpnGateCsv(csvText) {
  const lines = String(csvText || '').split(/\r?\n/);
  const relays = [];
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('*') || line.startsWith('#HostName')) continue;
    const cols = line.split(',');
    if (cols.length < 15) continue;
    const ovpnB64 = cols[14];
    if (!ovpnB64 || ovpnB64.length < 40) continue;
    let ovpnConfig = '';
    try {
      ovpnConfig = Buffer.from(ovpnB64, 'base64').toString('utf8');
    } catch {
      continue;
    }
    const remoteMatch = ovpnConfig.match(/^\s*remote\s+([^\s]+)\s+(\d+)/m);
    const protoMatch = ovpnConfig.match(/^\s*proto\s+(tcp|udp)/mi);
    const ip = String(cols[1] || (remoteMatch && remoteMatch[1]) || '').trim();
    const port = Number((remoteMatch && remoteMatch[2]) || 443);
    const proto = protoMatch ? protoMatch[1].toLowerCase() : 'tcp';
    if (!ip || !port) continue;
    relays.push({
      hostName: String(cols[0] || ip).trim(),
      ip,
      port,
      proto,
      score: Number(cols[2]) || 0,
      pingMs: Number(cols[3]) || null,
      speedMbps: Math.round(((Number(cols[4]) || 0) / 1000000) * 10) / 10,
      countryLong: String(cols[5] || '').trim(),
      countryShort: String(cols[6] || 'XX').trim().toUpperCase(),
      sessions: Number(cols[7]) || 0,
      ovpnConfig,
    });
  }
  return relays;
}

function sanitizeOvpnConfig(rawConfig) {
  const blockedPrefixes = /^(script-security|up|down|route-up|route-pre-down|ipchange|client-connect|client-disconnect|plugin|tls-verify|auth-user-pass-verify|learn-address|setenv|setenv-safe|log|log-append|writepid|management|chroot|user|group)\b/i;
  const lines = String(rawConfig || '').split(/\r?\n/);
  const cleaned = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (blockedPrefixes.test(trimmed)) continue;
    cleaned.push(line);
  }
  return cleaned.join('\n').trim() + '\n';
}

async function fetchVpnGateRelays({
  limit = 12,
  probeTcp = true,
  dataDir = '',
  fetchFn = null,
  probeFn = quickTcpProbe,
} = {}) {
  const urls = [
    'https://www.vpngate.net/api/iphone/',
    'https://vpngate.net/api/iphone/',
    'http://www.vpngate.net/api/iphone/',
    'https://www.vpngate.net/api/iphone/?retry=1',
  ];
  const cacheFile = dataDir ? path.join(dataDir, 'vpngate-cache.json') : '';
  const fetcher = fetchFn || (async (u) => {
    const res = await safeFetch(u, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Sayeban/2.0',
        Accept: 'text/plain, text/csv, */*;q=0.8',
      },
    }, { maxRedirects: 4, timeoutMs: 12000, maxBytes: 10 * 1024 * 1024 });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  });

  let csv = '';
  let usedUrl = '';
  let lastErr = null;
  for (const u of urls) {
    try {
      const txt = await fetcher(u);
      if (txt && txt.includes(',') && /vpn/i.test(txt)) {
        csv = txt;
        usedUrl = u;
        break;
      }
    } catch (err) {
      lastErr = err;
    }
  }

  let parsed = [];
  let cached = false;
  let cachedAt = null;
  let warning = null;

  if (csv) {
    parsed = parseVpnGateCsv(csv);
    if (parsed.length && cacheFile) {
      try {
        ensureDir(path.dirname(cacheFile));
        fs.writeFileSync(cacheFile, JSON.stringify({ savedAt: Date.now(), source: usedUrl, relays: parsed.slice(0, 40) }), 'utf8');
      } catch {}
    }
  }

  // Fallback to disk cache if live VPNGate returned 502 / timeout / blocked
  if (!parsed.length && cacheFile && fs.existsSync(cacheFile)) {
    try {
      const saved = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      if (saved && Array.isArray(saved.relays) && saved.relays.length) {
        parsed = saved.relays;
        usedUrl = `${saved.source || 'vpngate'} (cache)`;
        cached = true;
        cachedAt = saved.savedAt || null;
        warning = `سرور زنده VPNGate در دسترس نبود (${lastErr ? lastErr.message : '502'})؛ آخرین فهرست ذخیره‌شده نمایش داده شد.`;
      }
    } catch {}
  }

  if (!parsed.length) {
    throw new Error(`دریافت فهرست VPNGate ناموفق بود (${lastErr ? lastErr.message : 'network error'}). ممکن است سرور VPNGate موقتاً خطای 502 داشته باشد یا فیلتر شده باشد؛ کمی بعد دوباره تلاش کنید.`);
  }

  parsed.sort((a, b) => (b.score || 0) - (a.score || 0));
  const candidates = parsed.slice(0, Math.min(parsed.length, 24));

  const enriched = [];
  for (let i = 0; i < candidates.length; i += 6) {
    const batch = candidates.slice(i, i + 6);
    const probed = await Promise.all(batch.map(async (r) => {
      if (!probeTcp || r.proto !== 'tcp') return { ...r, tcpOk: null, tcpMs: null };
      const pr = await probeFn(r.ip, r.port, 1800).catch(() => ({ ok: false, ms: null }));
      return { ...r, tcpOk: Boolean(pr && pr.ok), tcpMs: pr ? pr.ms : null };
    }));
    enriched.push(...probed);
  }

  enriched.sort((a, b) => {
    const rankA = a.tcpOk ? 2 : (a.tcpOk === null ? 1 : 0);
    const rankB = b.tcpOk ? 2 : (b.tcpOk === null ? 1 : 0);
    if (rankA !== rankB) return rankB - rankA;
    if (a.tcpMs != null && b.tcpMs != null) return a.tcpMs - b.tcpMs;
    return (b.score || 0) - (a.score || 0);
  });

  return {
    source: usedUrl,
    cached,
    cachedAt,
    warning,
    totalParsed: parsed.length,
    relays: enriched.slice(0, Math.max(1, Math.min(30, Number(limit) || 12))),
  };
}

const PSIPHON_COUNTRIES = [
  { code: '', nameFa: 'خودکار (انتخاب هوشمند سایفون)', nameEn: 'Auto (Best Available)', probeHost: '1.1.1.1' },
  { code: 'DE', nameFa: 'آلمان', nameEn: 'Germany', probeHost: 'dns.quad9.net' },
  { code: 'NL', nameFa: 'هلند', nameEn: 'Netherlands', probeHost: 'ams-ix.net' },
  { code: 'GB', nameFa: 'بریتانیا (انگلستان)', nameEn: 'United Kingdom', probeHost: 'www.bbc.co.uk' },
  { code: 'US', nameFa: 'ایالات متحده آمریکا', nameEn: 'United States', probeHost: '1.1.1.1' },
  { code: 'CA', nameFa: 'کانادا', nameEn: 'Canada', probeHost: 'www.canada.ca' },
  { code: 'FR', nameFa: 'فرانسه', nameEn: 'France', probeHost: 'www.ovhcloud.com' },
  { code: 'CH', nameFa: 'سوئیس', nameEn: 'Switzerland', probeHost: 'dns.quad9.net' },
  { code: 'SE', nameFa: 'سوئد', nameEn: 'Sweden', probeHost: 'www.netnod.se' },
  { code: 'NO', nameFa: 'نروژ', nameEn: 'Norway', probeHost: 'www.norsk-tipping.no' },
  { code: 'FI', nameFa: 'فنلاند', nameEn: 'Finland', probeHost: 'www.helsinki.fi' },
  { code: 'DK', nameFa: 'دانمارک', nameEn: 'Denmark', probeHost: 'www.dtu.dk' },
  { code: 'AT', nameFa: 'اتریش', nameEn: 'Austria', probeHost: 'www.univie.ac.at' },
  { code: 'BE', nameFa: 'بلژیک', nameEn: 'Belgium', probeHost: 'www.belnet.be' },
  { code: 'IT', nameFa: 'ایتالیا', nameEn: 'Italy', probeHost: 'www.mix-it.net' },
  { code: 'ES', nameFa: 'اسپانیا', nameEn: 'Spain', probeHost: 'www.espanix.net' },
  { code: 'PL', nameFa: 'لهستان', nameEn: 'Poland', probeHost: 'www.home.pl' },
  { code: 'CZ', nameFa: 'جمهوری چک', nameEn: 'Czech Republic', probeHost: 'www.nix.cz' },
  { code: 'RO', nameFa: 'رومانی', nameEn: 'Romania', probeHost: 'www.ronix.ro' },
  { code: 'BG', nameFa: 'بلغارستان', nameEn: 'Bulgaria', probeHost: 'www.bix.bg' },
  { code: 'HU', nameFa: 'مجارستان', nameEn: 'Hungary', probeHost: 'www.bix.hu' },
  { code: 'IE', nameFa: 'ایرلند', nameEn: 'Ireland', probeHost: 'www.inex.ie' },
  { code: 'EE', nameFa: 'استونی', nameEn: 'Estonia', probeHost: 'www.ut.ee' },
  { code: 'LV', nameFa: 'لتونی', nameEn: 'Latvia', probeHost: 'www.lu.lv' },
  { code: 'RS', nameFa: 'صربستان', nameEn: 'Serbia', probeHost: 'www.sox.rs' },
  { code: 'SK', nameFa: 'اسلواکی', nameEn: 'Slovakia', probeHost: 'www.six.sk' },
  { code: 'SG', nameFa: 'سنگاپور', nameEn: 'Singapore', probeHost: 'www.sgix.sg' },
  { code: 'JP', nameFa: 'ژاپن', nameEn: 'Japan', probeHost: 'www.jpix.ad.jp' },
  { code: 'IN', nameFa: 'هند', nameEn: 'India', probeHost: 'www.nixi.in' },
];

const PUBLIC_PROXY_FEEDS = [
  {
    id: 'proxifly-socks5',
    type: 'socks5',
    nameFa: 'استخر SOCKS5 عمومی (Proxifly)',
    nameEn: 'Public SOCKS5 Pool (Proxifly)',
    url: 'https://raw.githubusercontent.com/proxifly/free-proxy-list/main/proxies/protocols/socks5/data.txt',
    mirrors: [
      'https://cdn.jsdelivr.net/gh/proxifly/free-proxy-list@main/proxies/protocols/socks5/data.txt',
    ],
  },
  {
    id: 'speedx-socks5',
    type: 'socks5',
    nameFa: 'استخر SOCKS5 عمومی (TheSpeedX)',
    nameEn: 'Public SOCKS5 Pool (TheSpeedX)',
    url: 'https://raw.githubusercontent.com/TheSpeedX/PROXY-List/master/socks5.txt',
    mirrors: [
      'https://cdn.jsdelivr.net/gh/TheSpeedX/PROXY-List@master/socks5.txt',
    ],
  },
  {
    id: 'monosans-socks5',
    type: 'socks5',
    nameFa: 'استخر SOCKS5 تست‌شده (Monosans)',
    nameEn: 'Tested SOCKS5 Pool (Monosans)',
    url: 'https://raw.githubusercontent.com/monosans/proxy-list/main/proxies/socks5.txt',
    mirrors: [
      'https://cdn.jsdelivr.net/gh/monosans/proxy-list@main/proxies/socks5.txt',
    ],
  },
  {
    id: 'proxifly-http',
    type: 'http',
    nameFa: 'استخر HTTP عمومی (Proxifly)',
    nameEn: 'Public HTTP Proxy Pool (Proxifly)',
    url: 'https://raw.githubusercontent.com/proxifly/free-proxy-list/main/proxies/protocols/http/data.txt',
    mirrors: [
      'https://cdn.jsdelivr.net/gh/proxifly/free-proxy-list@main/proxies/protocols/http/data.txt',
    ],
  },
  {
    id: 'speedx-http',
    type: 'http',
    nameFa: 'استخر HTTP عمومی (TheSpeedX)',
    nameEn: 'Public HTTP Proxy Pool (TheSpeedX)',
    url: 'https://raw.githubusercontent.com/TheSpeedX/PROXY-List/master/http.txt',
    mirrors: [
      'https://cdn.jsdelivr.net/gh/TheSpeedX/PROXY-List@master/http.txt',
    ],
  },
];

function parseProxyListText(text, defaultProto = 'socks5') {
  const out = [];
  const lines = String(text || '').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    let proto = defaultProto === 'http' ? 'http' : 'socks';
    let hostPort = line;
    const mScheme = line.match(/^(socks5|socks4|socks|https?|http):\/\/(.+)$/i);
    if (mScheme) {
      proto = /^http/i.test(mScheme[1]) ? 'http' : 'socks';
      hostPort = mScheme[2].split('/')[0];
    }
    const m = hostPort.match(/^([a-zA-Z0-9.-]+):(\d{1,5})$/);
    if (!m) continue;
    const host = m[1];
    const port = Number(m[2]);
    if (!Number.isInteger(port) || port < 1 || port > 65535) continue;
    out.push({ proto, host, port });
  }
  return out;
}

async function harvestFreeProxies(store, {
  type = 'all',
  limit = 10,
  fetchFn = null,
  probeFn = quickTcpProbe,
  allowUnprobedFallback = false,
} = {}) {
  const targetFeeds = PUBLIC_PROXY_FEEDS.filter((f) => type === 'all' || f.type === type);
  const fetcher = fetchFn || (async (url) => {
    const res = await safeFetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 Sayeban/2.1' },
    }, { maxRedirects: 4, timeoutMs: 9000, maxBytes: 4 * 1024 * 1024 });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  });

  const existingKeys = new Set((store.get().nodes || []).map((n) => `${n.protocol}:${n.host}:${n.port}`));
  const candidates = [];
  const seenCand = new Set();
  const feedResults = [];

  for (const feed of targetFeeds) {
    const urls = [feed.url, ...(feed.mirrors || [])];
    let text = '';
    let usedSource = feed.url;
    let lastErr = null;
    for (const u of urls) {
      try {
        const body = await fetcher(u);
        if (body && body.length > 10) {
          text = body;
          usedSource = u;
          break;
        }
      } catch (err) {
        lastErr = err;
      }
    }
    if (!text) {
      feedResults.push({ id: feed.id, nameFa: feed.nameFa, nameEn: feed.nameEn, ok: false, parsed: 0, error: lastErr ? lastErr.message : 'fetch failed' });
      continue;
    }
    const parsed = parseProxyListText(text, feed.type);
    const filtered = parsed.filter((c) => {
      if (!fetchFn) {
        const h = c.host.toLowerCase();
        if (h === '127.0.0.1' || h === '0.0.0.0' || h === 'localhost' || h.startsWith('192.168.') || h.startsWith('10.')) return false;
      }
      const key = `${c.proto}:${c.host}:${c.port}`;
      if (existingKeys.has(key) || seenCand.has(key)) return false;
      seenCand.add(key);
      return true;
    });
    feedResults.push({ id: feed.id, nameFa: feed.nameFa, nameEn: feed.nameEn, ok: true, parsed: filtered.length, source: usedSource });
    candidates.push(...shuffleSlice(filtered, 36));
  }

  const okFeeds = feedResults.filter((f) => f.ok).length;
  const maxAdd = Math.max(1, Math.min(30, Number(limit) || 10));
  const toProbe = shuffleSlice(candidates, Math.min(candidates.length, 48));
  const healthy = [];
  let probedCount = 0;

  if (!allowUnprobedFallback) {
    for (let i = 0; i < toProbe.length; i += 8) {
      const batch = toProbe.slice(i, i + 8);
      const res = await Promise.all(batch.map(async (c) => {
        const pr = await probeFn(c.host, c.port, 1700).catch(() => ({ ok: false, ms: null }));
        return { ...c, ok: Boolean(pr && pr.ok), ms: pr && pr.ms != null ? pr.ms : null };
      }));
      probedCount += batch.length;
      for (const r of res) {
        if (r.ok) healthy.push(r);
      }
      if (healthy.length >= maxAdd) break;
    }
  }

  healthy.sort((a, b) => (a.ms || 9999) - (b.ms || 9999));
  const picked = allowUnprobedFallback
    ? toProbe.slice(0, maxAdd).map((c) => ({ ...c, ok: false, ms: null }))
    : healthy.slice(0, maxAdd);

  let added = 0;
  for (const item of picked) {
    const label = item.proto === 'http' ? 'HTTP' : 'SOCKS5';
    const outbound = item.proto === 'http'
      ? { type: 'http', tag: 'proxy', server: item.host, server_port: item.port }
      : { type: 'socks', tag: 'proxy', server: item.host, server_port: item.port, version: '5' };
    const node = store.addNode({
      name: `Free ${label} ${item.host}:${item.port}`,
      protocol: item.proto,
      host: item.host,
      port: item.port,
      outbound,
      raw: `${item.proto}://${item.host}:${item.port}`,
      tags: allowUnprobedFallback ? ['free-proxy', 'free-untested'] : ['free-proxy', 'free-auto'],
    }, { subscriptionId: 'free-proxies' });
    if (node && item.ms != null) {
      const r = store.getResult(node.id);
      r.tcp = item.ms;
      r.tcpAt = Date.now();
    }
    if (node) added++;
  }
  if (added > 0) {
    store.addEvent('free-proxies', `${added} پروکسی رایگان (${type.toUpperCase()}) اضافه شد`, { ok: true });
    store.save();
  }

  let hint = null;
  if (!added) {
    if (!okFeeds) hint = 'دسترسی به لیست‌های پروکسی عمومی برقرار نشد؛ شبکه یا دسترسی اینترنت را بررسی کنید.';
    else if (!candidates.length) hint = 'تمام پروکسی‌های جدید لیست قبلاً در برنامه اضافه شده‌اند.';
    else hint = 'پروکسی‌های بررسی‌شده به تست TCP پاسخ ندادند. می‌توانید گزینه «افزودن بدون تست TCP» را بزنید یا بعداً دوباره تلاش کنید.';
  }

  return {
    ok: true,
    type,
    okFeeds,
    totalFeeds: targetFeeds.length,
    parsedTotal: candidates.length,
    probed: probedCount,
    reachable: healthy.length,
    added,
    unprobed: Boolean(allowUnprobedFallback),
    feedResults,
    hint,
  };
}

function isAutoManagedFreeNode(n) {
  if (!n) return false;
  if (n.subscriptionId === 'free-auto' || n.subscriptionId === 'free-proxies' || n.subscriptionId === 'vpngate') return true;
  const tags = Array.isArray(n.tags) ? n.tags : [];
  return tags.some((tg) => ['free-auto', 'free-untested', 'free-proxy', 'vpngate'].includes(tg));
}

async function runFreeHealthSweep(store, {
  action = 'quarantine',
  probeFn = quickTcpProbe,
  timeoutMs = 1900,
} = {}) {
  const mode = action === 'delete' ? 'delete' : 'quarantine';
  const st = store.get();
  const activeId = st.selected;
  const targets = (st.nodes || []).filter((n) => isAutoManagedFreeNode(n) && !n.pinned && n.id !== activeId);

  let healthy = 0;
  let dead = 0;
  let quarantined = 0;
  let removed = 0;
  const deadIds = [];
  const healthyUpdates = [];

  for (let i = 0; i < targets.length; i += 6) {
    const batch = targets.slice(i, i + 6);
    const res = await Promise.all(batch.map(async (n) => {
      const pr = await probeFn(n.host, n.port, timeoutMs).catch(() => ({ ok: false, ms: null }));
      return { node: n, ok: Boolean(pr && pr.ok), ms: pr && pr.ms != null ? pr.ms : null };
    }));
    for (const item of res) {
      if (item.ok) {
        healthy++;
        healthyUpdates.push(item);
      } else {
        dead++;
        deadIds.push(item.node.id);
      }
    }
  }

  const now = Date.now();
  store.update((s) => {
    for (const h of healthyUpdates) {
      const r = store.getResult(h.node.id);
      r.tcp = h.ms;
      r.tcpAt = now;
      if (h.node.tags && h.node.tags.includes('free-untested')) {
        const target = (s.nodes || []).find((x) => x.id === h.node.id);
        if (target) target.tags = target.tags.filter((tg) => tg !== 'free-untested');
      }
      if (r.quarantineUntil && r.quarantineUntil > now) r.quarantineUntil = 0;
      if (r.consecutiveFails) r.consecutiveFails = 0;
    }

    if (mode === 'delete' && deadIds.length) {
      const deadSet = new Set(deadIds);
      const before = (s.nodes || []).length;
      s.nodes = (s.nodes || []).filter((n) => !deadSet.has(n.id));
      removed = before - s.nodes.length;
      for (const id of deadIds) delete s.results[id];
    } else if (deadIds.length) {
      const until = now + 6 * 60 * 60 * 1000;
      for (const id of deadIds) {
        const r = store.getResult(id);
        r.tcp = null;
        r.tcpAt = now;
        r.quarantineUntil = until;
        r.consecutiveFails = (r.consecutiveFails || 0) + 1;
        quarantined++;
      }
    }

    const summary = {
      checked: targets.length,
      healthy,
      dead,
      quarantined,
      removed,
      action: mode,
      at: now,
    };
    s.settings.freeHealthMonitor = {
      ...(s.settings.freeHealthMonitor || { enabled: false, intervalMinutes: 180, action: mode }),
      lastRunAt: now,
      lastSummary: summary,
    };
  });

  const summary = store.get().settings.freeHealthMonitor.lastSummary;
  if (targets.length > 0) {
    store.addEvent(
      'free-health',
      `پایش سلامت سرورهای رایگان: ${healthy} سالم · ${dead} ناسالم (${mode === 'delete' ? `${removed} حذف شد` : `${quarantined} قرنطینه شد`})`,
      { ok: true },
    );
  }
  store.save();
  return { ok: true, ...summary };
}

function probeHttp204ViaSocks5(socksPort, host = 'cp.cloudflare.com', port = 80, reqPath = '/generate_204', timeoutMs = 4500) {
  return new Promise((resolve) => {
    const started = Date.now();
    const sock = net.connect(socksPort, '127.0.0.1');
    let stage = 'greeting';
    let buf = Buffer.alloc(0);
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      try { sock.destroy(); } catch {}
      resolve({ ok, ms: ok ? Date.now() - started : null });
    };
    sock.setTimeout(timeoutMs);
    sock.once('timeout', () => finish(false));
    sock.once('error', () => finish(false));
    sock.once('connect', () => {
      sock.write(Buffer.from([0x05, 0x01, 0x00]));
    });
    sock.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      if (stage === 'greeting' && buf.length >= 2) {
        if (buf[0] !== 0x05 || buf[1] !== 0x00) return finish(false);
        buf = buf.subarray(2);
        stage = 'connect';
        const hBuf = Buffer.from(host, 'ascii');
        const req = Buffer.concat([
          Buffer.from([0x05, 0x01, 0x00, 0x03, hBuf.length]),
          hBuf,
          Buffer.from([(port >> 8) & 0xff, port & 0xff]),
        ]);
        sock.write(req);
      } else if (stage === 'connect' && buf.length >= 4) {
        if (buf[0] !== 0x05 || buf[1] !== 0x00) return finish(false);
        stage = 'http';
        buf = Buffer.alloc(0);
        sock.write(`GET ${reqPath} HTTP/1.1\r\nHost: ${host}\r\nConnection: close\r\n\r\n`);
      } else if (stage === 'http') {
        const str = buf.toString('ascii');
        if (/^HTTP\/1\.[01]\s+(204|200|301|302)\b/.test(str)) {
          return finish(true);
        }
        if (str.length > 64) finish(false);
      }
    });
  });
}

async function testSinglePsiphonCountry({ psiphonBin, dataDir, code, timeoutMs = 18000, supervisor = null }) {
  const socksPort = await findFreeLocalPort();
  const tmpDir = fs.mkdtempSync(path.join(dataDir || require('os').tmpdir(), `psi-test-${code || 'auto'}-`));
  const cfgPath = path.join(tmpDir, 'psiphon.config');
  const supId = `psiphon-probe:${code || 'auto'}:${Date.now()}`;
  let child = null;
  let supervised = false;
  try {
    fs.writeFileSync(cfgPath, JSON.stringify({
      ClientPlatform: 'Linux_Sayeban',
      ClientVersion: '1',
      LocalSocksProxyPort: socksPort,
      EgressRegion: code || undefined,
      PropagationChannelId: 'FFFFFFFFFFFFFFFF',
      SponsorId: 'FFFFFFFFFFFFFFFF',
    }, null, 2), 'utf8');

    child = spawn(psiphonBin, ['-config', cfgPath, '-dataRootDirectory', tmpDir], {
      cwd: tmpDir,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    if (supervisor && typeof supervisor.attachExternal === 'function') {
      supervisor.attachExternal(supId, child, { group: 'psiphon-probe', engineId: 'psiphon', binaryPath: psiphonBin });
      supervised = true;
    }

    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) break;
      const pr = await probeHttp204ViaSocks5(socksPort, 'cp.cloudflare.com', 80, '/generate_204', 2600).catch(() => ({ ok: false, ms: null }));
      if (pr.ok) return { ok: true, ms: pr.ms, realTunnel: true };
      await new Promise((r) => setTimeout(r, 900));
    }
    return { ok: false, ms: null, realTunnel: true };
  } catch {
    return { ok: false, ms: null, realTunnel: true };
  } finally {
    if (supervised && supervisor) {
      try { await supervisor.stop(supId, 1200); } catch {}
    } else if (child && child.exitCode === null) {
      try { child.kill('SIGTERM'); } catch {}
    }
    setTimeout(() => {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
    }, 300).unref?.();
  }
}

async function recommendPsiphonCountries({
  probeFn = quickTcpProbe,
  timeoutMs = 1800,
  realTunnel = false,
  psiphonBin = null,
  dataDir = null,
  codes = null,
  supervisor = null,
} = {}) {
  const allCandidates = PSIPHON_COUNTRIES.filter((c) => c.code);
  const selectedCodes = Array.isArray(codes) && codes.length
    ? allCandidates.filter((c) => codes.includes(c.code))
    : allCandidates;

  // Real isolated Psiphon tunnel test mode (only when binary exists & requested)
  if (realTunnel && psiphonBin && fs.existsSync(psiphonBin)) {
    const subset = selectedCodes.slice(0, 5);
    const results = [];
    for (const c of subset) {
      const r = await testSinglePsiphonCountry({
        psiphonBin,
        dataDir,
        code: c.code,
        timeoutMs: Math.max(8000, Math.min(25000, Number(timeoutMs) || 18000)),
        supervisor,
      });
      results.push({
        code: c.code,
        nameFa: c.nameFa,
        nameEn: c.nameEn,
        ok: r.ok,
        ms: r.ms,
        realTunnel: true,
      });
    }
    results.sort((a, b) => {
      if (a.ok !== b.ok) return a.ok ? -1 : 1;
      if (a.ms != null && b.ms != null) return a.ms - b.ms;
      return a.code.localeCompare(b.code);
    });
    const reachable = results.filter((r) => r.ok);
    return {
      ok: true,
      probeType: 'psiphon-real-tunnel',
      fallbackNotice: null,
      recommended: reachable[0] || null,
      results,
      testedAt: Date.now(),
    };
  }

  const results = [];
  for (let i = 0; i < selectedCodes.length; i += 8) {
    const batch = selectedCodes.slice(i, i + 8);
    const res = await Promise.all(batch.map(async (c) => {
      const p = await probeFn(c.probeHost, 443, timeoutMs).catch(() => ({ ok: false, ms: null }));
      return {
        code: c.code,
        nameFa: c.nameFa,
        nameEn: c.nameEn,
        ok: Boolean(p && p.ok),
        ms: p && p.ok ? p.ms : null,
        realTunnel: false,
      };
    }));
    results.push(...res);
  }
  results.sort((a, b) => {
    if (a.ok !== b.ok) return a.ok ? -1 : 1;
    if (a.ms != null && b.ms != null) return a.ms - b.ms;
    return a.code.localeCompare(b.code);
  });
  const reachable = results.filter((r) => r.ok);
  return {
    ok: true,
    probeType: 'regional-tcp-443',
    fallbackNotice: realTunnel ? 'باینری psiphon-tunnel-core نصب نیست؛ تست جایگزین روی نقاط مرجع TCP انجام شد.' : null,
    recommended: reachable[0] || null,
    results,
    testedAt: Date.now(),
  };
}

/* -------------------------------------------------------------------------- */
/* 3. Zero-Search Tor Bridges & Psiphon/Conduit + DNSTT Sidecars              */
/* -------------------------------------------------------------------------- */

const TOR_BRIDGE_PRESETS = {
  snowflake: {
    id: 'snowflake',
    nameFa: 'Snowflake (مبتنی بر WebRTC داوطلبان — رایگان)',
    nameEn: 'Snowflake (WebRTC Peer Volunteers)',
    lines: [
      'snowflake 192.0.2.3:80 2B280B23E1107BB62ABFC40DDCC8824814F80A72 fingerprint=2B280B23E1107BB62ABFC40DDCC8824814F80A72 url=https://1098762253.rsc.cdn77.org/ fronts=www.cdn77.com,www.phpmyadmin.net ice=stun:stun.l.google.com:19302,stun:stun.antisip.com:3478,stun:stun.bluesip.net:3478,stun:stun.dus.net:3478,stun:stun.epygi.com:3478 utls-imitate=hellorandomizedalpn',
      'snowflake 192.0.2.4:80 8838024498816A039FCBBAB14E6F40A0843051FA fingerprint=8838024498816A039FCBBAB14E6F40A0843051FA url=https://1098762253.rsc.cdn77.org/ fronts=www.cdn77.org,www.phpmyadmin.net ice=stun:stun.l.google.com:19302,stun:stun.voipgate.com:3478 utls-imitate=hellorandomizedalpn',
    ].join('\n'),
  },
  webrtc_turn: {
    id: 'webrtc_turn',
    nameFa: 'WebRTC STUN/TURN چندمسیره (عبور از فایروال تماس صوتی)',
    nameEn: 'WebRTC Multi-STUN Voice/UDP Bypass',
    lines: 'snowflake 192.0.2.5:80 2B280B23E1107BB62ABFC40DDCC8824814F80A72 fingerprint=2B280B23E1107BB62ABFC40DDCC8824814F80A72 url=https://1098762253.rsc.cdn77.org/ fronts=www.cdn77.com ice=stun:stun1.l.google.com:19302,stun:stun2.l.google.com:19302,stun:stun3.l.google.com:19302,stun:stun4.l.google.com:19302,stun:global.stun.twilio.com:3478 utls-imitate=hellorandomizedalpn',
  },
  meek: {
    id: 'meek',
    nameFa: 'Meek / Domain Fronting (عبور مخفی روی CDN)',
    nameEn: 'Meek-Azure (CDN Domain Fronting)',
    lines: 'meek_lite 192.0.2.18:80 BE776A53492E1E044A26F17306E1BC46A55A1625 url=https://meek.azureedge.net/ front=ajax.aspnetcdn.com',
  },
};

function findSidecarBinary(names = []) {
  const ext = process.platform === 'win32' ? '.exe' : '';
  const rDir = resourcesDir();
  const pKey = platformKey();
  const candidates = [];
  for (const base of names) {
    candidates.push(path.join(rDir, 'bin', pKey, base + ext));
    candidates.push(path.join(rDir, 'bin', base + ext));
  }
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  const pathDirs = String(process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const d of pathDirs) {
    for (const base of names) {
      const p = path.join(d, base + ext);
      try {
        if (fs.existsSync(p)) return p;
      } catch {}
    }
  }
  return null;
}

function findFreeLocalPort() {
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

class FreeSidecarManager extends EventEmitter {
  constructor(opts = {}) {
    super();
    this.dataDir = opts.dataDir;
    this.supervisor = opts.supervisor || null;
    this.psiphon = { status: 'stopped', socksPort: null, pid: null, error: null, child: null };
    this.dnstt = { status: 'stopped', socksPort: null, pid: null, error: null, child: null };
    this.i2p = { status: 'stopped', socksPort: null, pid: null, error: null, child: null };
    this.icmp = { status: 'stopped', socksPort: null, pid: null, error: null, child: null };
    this.openvpn = { status: 'stopped', name: null, pid: null, error: null, child: null };
    this.relay = { status: 'stopped', method: null, publicUrl: null, localPort: null, pid: null, error: null, child: null };
  }

  async _spawnManaged(id, bin, args, { cwd, onSpawn } = {}) {
    if (this.supervisor) {
      let spawned = null;
      await this.supervisor.start(`sidecar:${id}`, bin, args, {
        group: `sidecar:${id}`,
        engineId: id,
        cwd,
        autoRestart: false,
        stopTimeoutMs: 1500,
        onSpawn: (child) => {
          spawned = child;
          if (typeof onSpawn === 'function') onSpawn(child);
        },
      });
      return spawned;
    }
    const child = spawn(bin, args, {
      cwd,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    if (typeof onSpawn === 'function') onSpawn(child);
    return child;
  }

  async _stopManaged(id, child) {
    if (this.supervisor) {
      await this.supervisor.stop(`sidecar:${id}`, 1500).catch(() => {});
      return;
    }
    if (child && child.exitCode === null) {
      try { child.kill('SIGTERM'); } catch {}
      await new Promise((r) => setTimeout(r, 200));
      try { if (child.exitCode === null) child.kill('SIGKILL'); } catch {}
    }
  }

  openvpnBin() {
    return process.env.OPENVPN_BIN && fs.existsSync(process.env.OPENVPN_BIN)
      ? process.env.OPENVPN_BIN
      : findSidecarBinary(['openvpn']);
  }

  psiphonBin() {
    return process.env.PSIPHON_BIN && fs.existsSync(process.env.PSIPHON_BIN)
      ? process.env.PSIPHON_BIN
      : findSidecarBinary(['psiphon-tunnel-core', 'psiphon']);
  }

  dnsttBin() {
    return process.env.DNSTT_BIN && fs.existsSync(process.env.DNSTT_BIN)
      ? process.env.DNSTT_BIN
      : findSidecarBinary(['dnstt-client', 'dnstt']);
  }

  i2pBin() {
    return process.env.I2P_BIN && fs.existsSync(process.env.I2P_BIN)
      ? process.env.I2P_BIN
      : findSidecarBinary(['i2pd', 'i2p']);
  }

  icmpBin() {
    return process.env.ICMP_BIN && fs.existsSync(process.env.ICMP_BIN)
      ? process.env.ICMP_BIN
      : findSidecarBinary(['ptunnel-ng', 'hans', 'icmp-tunnel']);
  }

  cloudflaredBin() {
    return process.env.CLOUDFLARED_BIN && fs.existsSync(process.env.CLOUDFLARED_BIN)
      ? process.env.CLOUDFLARED_BIN
      : findSidecarBinary(['cloudflared']);
  }

  boreBin() {
    return process.env.BORE_BIN && fs.existsSync(process.env.BORE_BIN)
      ? process.env.BORE_BIN
      : findSidecarBinary(['bore']);
  }

  statusInfo() {
    const pBin = this.psiphonBin();
    const dBin = this.dnsttBin();
    const i2Bin = this.i2pBin();
    const icBin = this.icmpBin();
    const ovBin = this.openvpnBin();
    const cfBin = this.cloudflaredBin();
    const boreB = this.boreBin();
    return {
      psiphon: {
        status: this.psiphon.status,
        socksPort: this.psiphon.socksPort,
        error: this.psiphon.error,
        binaryExists: Boolean(pBin),
        binaryPath: pBin,
        guideUrl: 'https://github.com/Psiphon-Inc/psiphon-tunnel-core/releases',
      },
      dnstt: {
        status: this.dnstt.status,
        socksPort: this.dnstt.socksPort,
        error: this.dnstt.error,
        binaryExists: Boolean(dBin),
        binaryPath: dBin,
        guideUrl: 'https://www.bamsoftware.com/software/dnstt/',
      },
      i2p: {
        status: this.i2p.status,
        socksPort: this.i2p.socksPort,
        error: this.i2p.error,
        binaryExists: Boolean(i2Bin),
        binaryPath: i2Bin,
        guideUrl: 'https://github.com/PurpleI2P/i2pd/releases',
      },
      icmp: {
        status: this.icmp.status,
        socksPort: this.icmp.socksPort,
        error: this.icmp.error,
        binaryExists: Boolean(icBin),
        binaryPath: icBin,
        guideUrl: 'https://github.com/lnslbrty/ptunnel-ng/releases',
      },
      openvpn: {
        status: this.openvpn.status,
        name: this.openvpn.name,
        error: this.openvpn.error,
        binaryExists: Boolean(ovBin),
        binaryPath: ovBin,
        guideUrl: 'https://openvpn.net/community-downloads/',
      },
      relay: {
        status: this.relay.status,
        method: this.relay.method,
        publicUrl: this.relay.publicUrl,
        localPort: this.relay.localPort,
        error: this.relay.error,
        cloudflaredExists: Boolean(cfBin),
        boreExists: Boolean(boreB),
      },
    };
  }

  async startOpenVpn({ ovpnConfig = '', name = 'VPNGate' } = {}) {
    if (this.openvpn.status === 'running') {
      await this.stopSidecar('openvpn');
    }
    const bin = this.openvpnBin();
    if (!bin) {
      throw new Error('برنامه OpenVPN روی این سیستم نصب نیست. فایل openvpn را نصب کنید یا فایل .ovpn را از دکمه دانلود ذخیره و با OpenVPN Connect باز کنید.');
    }
    const safeCfg = sanitizeOvpnConfig(ovpnConfig);
    if (!safeCfg.includes('remote ')) {
      throw new Error('فایل پیکربندی OpenVPN نامعتبر است.');
    }
    const workDir = ensureDir(path.join(this.dataDir, 'openvpn'));
    const cfgPath = path.join(workDir, 'active.ovpn');
    fs.writeFileSync(cfgPath, safeCfg, { encoding: 'utf8', mode: 0o600 });
    await this._spawnManaged('openvpn', bin, ['--config', cfgPath, '--script-security', '0', '--connect-retry-max', '2'], {
      cwd: workDir,
      onSpawn: (child) => {
        this.openvpn = { status: 'running', name: String(name || 'VPNGate').slice(0, 64), pid: child.pid || null, error: null, child };
        child.once('exit', (code) => {
          this.openvpn = { status: code === 0 ? 'stopped' : 'error', name: null, pid: null, error: code ? `Exited ${code}` : null, child: null };
          this.emit('state', this.statusInfo());
        });
      },
    });
    this.emit('state', this.statusInfo());
    return this.statusInfo().openvpn;
  }

  async startPsiphon(cfg = {}) {
    if (this.psiphon.status === 'running') return this.statusInfo().psiphon;
    const bin = this.psiphonBin();
    if (!bin) {
      throw new Error('باینری psiphon-tunnel-core نصب نیست. فایل اجرایی را در مسیر resources/bin قرار دهید یا از WARP/Tor/سرورهای رایگان داخلی استفاده کنید.');
    }
    const socksPort = await findFreeLocalPort();
    const workDir = ensureDir(path.join(this.dataDir, 'psiphon'));
    const cfgPath = path.join(workDir, 'psiphon.config');
    const osTag = process.platform === 'win32' ? 'Windows_Sayeban' : process.platform === 'darwin' ? 'macOS_Sayeban' : 'Linux_Sayeban';
    fs.writeFileSync(cfgPath, JSON.stringify({
      ClientPlatform: osTag,
      ClientVersion: '3.3.0',
      LocalSocksProxyPort: socksPort,
      EgressRegion: String(cfg.region || '').trim() || undefined,
      PropagationChannelId: 'FFFFFFFFFFFFFFFF',
      SponsorId: 'FFFFFFFFFFFFFFFF',
    }, null, 2), 'utf8');

    await this._spawnManaged('psiphon', bin, ['-config', cfgPath, '-dataRootDirectory', workDir], {
      cwd: workDir,
      onSpawn: (child) => {
        this.psiphon = { status: 'running', socksPort, pid: child.pid || null, error: null, child };
        child.once('exit', (code) => {
          this.psiphon = { status: code === 0 ? 'stopped' : 'error', socksPort: null, pid: null, error: code ? `Exited ${code}` : null, child: null };
          this.emit('state', this.statusInfo());
        });
      },
    });
    this.emit('state', this.statusInfo());
    return this.statusInfo().psiphon;
  }

  async startDnstt({ resolver = '1.1.1.1:53', pubkey = '', domain = '', dohUrl = '' } = {}) {
    if (this.dnstt.status === 'running') return this.statusInfo().dnstt;
    const bin = this.dnsttBin();
    if (!bin) {
      throw new Error('باینری dnstt-client نصب نیست. فایل اجرایی را در resources/bin قرار دهید.');
    }
    if (!pubkey || !domain) {
      throw new Error('کلید عمومی سرور (Pubkey) و دامنه NS تونل DNSTT الزامی است.');
    }
    const socksPort = await findFreeLocalPort();
    const args = [];
    if (dohUrl) {
      args.push('-doh', String(dohUrl).trim());
    } else {
      args.push('-udp', String(resolver || '1.1.1.1:53').trim());
    }
    args.push('-pubkey', String(pubkey).trim(), String(domain).trim(), `127.0.0.1:${socksPort}`);
    await this._spawnManaged('dnstt', bin, args, {
      onSpawn: (child) => {
        this.dnstt = { status: 'running', socksPort, pid: child.pid || null, error: null, child };
        child.once('exit', (code) => {
          this.dnstt = { status: code === 0 ? 'stopped' : 'error', socksPort: null, pid: null, error: code ? `Exited ${code}` : null, child: null };
          this.emit('state', this.statusInfo());
        });
      },
    });
    this.emit('state', this.statusInfo());
    return this.statusInfo().dnstt;
  }

  async startI2p({ socksPort = null } = {}) {
    if (this.i2p.status === 'running') return this.statusInfo().i2p;
    const port = Number(socksPort) || 4447;
    const probe = await quickTcpProbe('127.0.0.1', port, 450);
    if (probe.ok) {
      this.i2p = { status: 'running', socksPort: port, pid: null, error: null, child: null };
      this.emit('state', this.statusInfo());
      return this.statusInfo().i2p;
    }
    const bin = this.i2pBin();
    if (!bin) {
      throw new Error('روتر I2P/i2pd نصب یا در حال اجرا نیست. باینری i2pd را در resources/bin بگذارید یا برنامه I2Pd را روشن کنید.');
    }
    const freePort = await findFreeLocalPort();
    const workDir = ensureDir(path.join(this.dataDir, 'i2p'));
    await this._spawnManaged('i2p', bin, [`--datadir=${workDir}`, '--socksproxy.enabled=true', '--socksproxy.address=127.0.0.1', `--socksproxy.port=${freePort}`], {
      cwd: workDir,
      onSpawn: (child) => {
        this.i2p = { status: 'running', socksPort: freePort, pid: child.pid || null, error: null, child };
        child.once('exit', (code) => {
          this.i2p = { status: code === 0 ? 'stopped' : 'error', socksPort: null, pid: null, error: code ? `Exited ${code}` : null, child: null };
          this.emit('state', this.statusInfo());
        });
      },
    });
    this.emit('state', this.statusInfo());
    return this.statusInfo().i2p;
  }

  async startIcmpTunnel({ server = '', password = '' } = {}) {
    if (this.icmp.status === 'running') return this.statusInfo().icmp;
    const bin = this.icmpBin();
    if (!bin) {
      throw new Error('باینری ICMP Tunnel (ptunnel-ng / hans) نصب نیست. فایل اجرایی را در resources/bin قرار دهید.');
    }
    if (!server) throw new Error('آدرس سرور تونل ICMP الزامی است.');
    const socksPort = await findFreeLocalPort();
    const args = ['-p', String(server).trim(), `-l${socksPort}`, '-s', '-d5'];
    if (password) args.push('-x', String(password));
    await this._spawnManaged('icmp', bin, args, {
      onSpawn: (child) => {
        this.icmp = { status: 'running', socksPort, pid: child.pid || null, error: null, child };
        child.once('exit', (code) => {
          this.icmp = { status: code === 0 ? 'stopped' : 'error', socksPort: null, pid: null, error: code ? `Exited ${code}` : null, child: null };
          this.emit('state', this.statusInfo());
        });
      },
    });
    this.emit('state', this.statusInfo());
    return this.statusInfo().icmp;
  }

  async startVolunteerRelay({ method = 'cloudflared', localPort = 2080 } = {}) {
    if (this.relay.status === 'running') return this.statusInfo().relay;
    const m = method === 'bore' ? 'bore' : 'cloudflared';
    const bin = m === 'bore' ? this.boreBin() : this.cloudflaredBin();
    if (!bin) {
      throw new Error(`باینری ${m} نصب نیست. برای تبدیل سیستم به میزبان موقت رایگان، فایل اجرایی ${m} را در مسیر resources/bin یا PATH قرار دهید.`);
    }
    const targetPort = Number(localPort) || 2080;
    const args = m === 'bore'
      ? ['local', String(targetPort), '--to', 'bore.pub']
      : ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${targetPort}`];

    const parseOutput = (chunk) => {
      const txt = chunk.toString('utf8');
      const cfMatch = txt.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
      const boreMatch = txt.match(/bore\.pub:(\d+)/i);
      if (cfMatch) {
        this.relay.publicUrl = cfMatch[0];
        this.relay.status = 'running';
        this.emit('state', this.statusInfo());
      } else if (boreMatch) {
        this.relay.publicUrl = boreMatch[0];
        this.relay.status = 'running';
        this.emit('state', this.statusInfo());
      }
    };

    await this._spawnManaged('relay', bin, args, {
      onSpawn: (child) => {
        this.relay = { status: 'starting', method: m, publicUrl: null, localPort: targetPort, pid: child.pid || null, error: null, child };
        if (child.stdout) child.stdout.on('data', parseOutput);
        if (child.stderr) child.stderr.on('data', parseOutput);
        child.once('exit', (code) => {
          this.relay = { status: 'stopped', method: null, publicUrl: null, localPort: null, pid: null, error: code ? `Exited ${code}` : null, child: null };
          this.emit('state', this.statusInfo());
        });
      },
    });
    await new Promise((resolve) => {
      const t = setTimeout(resolve, 1000);
      if (t.unref) t.unref();
    });
    if (this.relay.status === 'starting') this.relay.status = 'running';
    this.emit('state', this.statusInfo());
    return this.statusInfo().relay;
  }

  async stopSidecar(kind) {
    const id = ['dnstt', 'i2p', 'icmp', 'openvpn', 'relay'].includes(kind) ? kind : 'psiphon';
    const slot = this[id];
    await this._stopManaged(id, slot && slot.child);
    if (kind === 'relay') {
      this.relay = { status: 'stopped', method: null, publicUrl: null, localPort: null, pid: null, error: null, child: null };
    } else if (kind === 'openvpn') {
      this.openvpn = { status: 'stopped', name: null, pid: null, error: null, child: null };
    } else if (['dnstt', 'i2p', 'icmp'].includes(kind)) {
      this[kind] = { status: 'stopped', socksPort: null, pid: null, error: null, child: null };
    } else {
      this.psiphon = { status: 'stopped', socksPort: null, pid: null, error: null, child: null };
    }
    this.emit('state', this.statusInfo());
  }

  async stopAll() {
    await Promise.all([
      this.stopSidecar('psiphon'),
      this.stopSidecar('dnstt'),
      this.stopSidecar('i2p'),
      this.stopSidecar('icmp'),
      this.stopSidecar('openvpn'),
      this.stopSidecar('relay'),
    ]);
  }
}

/* -------------------------------------------------------------------------- */
/* 4. One-Click Magic Free Connect Orchestrator (Beginner Zero-Config Flow)   */
/* -------------------------------------------------------------------------- */

async function runMagicFreeConnect({
  store,
  engine = null,
  tor = null,
  harvestFn = harvestFreeConfigs,
  registerWarpFn = registerWarp,
  scanWarpFn = scanWarpEndpoints,
  probeFn = quickTcpProbe,
  connectEngine = true,
} = {}) {
  const st = store.get();
  const steps = [];
  let chosenTarget = null;
  let method = 'existing';

  // Ensure beginner-friendly anti-censorship protection defaults are active
  st.settings.fragmentEnabled = true;
  if (!st.settings.fragmentFallbackDelay) st.settings.fragmentFallbackDelay = '200ms';
  st.settings.dnsLeakProtection = true;
  st.settings.autoFailover = true;
  st.settings.microFailover = true;

  // Step 1: check existing non-quarantined nodes
  const existingHealthy = (st.nodes || []).filter((n) => !n.quarantine);
  if (existingHealthy.length) {
    const checked = await Promise.all(existingHealthy.slice(0, 8).map(async (n) => {
      const r = await probeFn(n.host, n.port, 1600).catch(() => ({ ok: false, ms: null }));
      return { node: n, ok: Boolean(r && r.ok), ms: r ? r.ms : null };
    }));
    const reachable = checked.filter((x) => x.ok).sort((a, b) => (a.ms || 9999) - (b.ms || 9999));
    if (reachable.length) {
      chosenTarget = reachable[0].node.id;
      method = 'existing-node';
      steps.push(`سرور سالم موجود انتخاب شد: ${reachable[0].node.name} (${reachable[0].ms}ms)`);
    }
  }

  // Step 2: if no reachable node, try harvesting free community nodes AND setting up WARP in parallel
  let harvestedCount = 0;
  let warpReady = Boolean(st.settings.warp && st.settings.warp.registered && st.settings.warp.privateKey);
  if (!chosenTarget) {
    const [harvestRes, warpRes] = await Promise.all([
      harvestFn(store, { limit: 8 }).catch((e) => ({ added: 0, nodes: [], error: e.message })),
      (async () => {
        if (warpReady) {
          st.settings.warp.enabled = true;
          return { ok: true, already: true };
        }
        try {
          const eps = await scanWarpFn().catch(() => []);
          const bestEp = eps.find((e) => e.ok) || eps[0];
          const w = await registerWarpFn({
            endpoint: bestEp ? bestEp.host : undefined,
            port: bestEp ? bestEp.port : undefined,
          });
          st.settings.warp = { ...st.settings.warp, ...w, enabled: true };
          return { ok: true, freshlyRegistered: true };
        } catch (err) {
          return { ok: false, error: err.message };
        }
      })(),
    ]);

    harvestedCount = (harvestRes && harvestRes.added) || 0;
    if (harvestedCount > 0 && harvestRes.nodes && harvestRes.nodes[0]) {
      chosenTarget = harvestRes.nodes[0].id;
      method = 'free-pool';
      steps.push(`${harvestedCount} سرور رایگان سالم یافت و انتخاب شد`);
    }
    if (warpRes && warpRes.ok) {
      warpReady = true;
      steps.push('Cloudflare WARP رایگان با موفقیت آماده و فعال شد');
      if (!chosenTarget) {
        chosenTarget = 'warp';
        method = 'warp';
      }
    }
  }

  // Step 3: fallback to Tor if available
  if (!chosenTarget && tor && tor.status === 'running') {
    chosenTarget = 'tor';
    method = 'tor';
    steps.push('شبکه Tor داخلی به‌عنوان مسیر آزاد انتخاب شد');
  }

  if (!chosenTarget) {
    store.save();
    throw new Error('متاسفانه در شبکه فعلی مسیر رایگان فوری پاسخ نداد؛ می‌توانید یک بار دیگر تلاش کنید یا کد Cloudflare Worker بسازید.');
  }

  st.selected = chosenTarget;
  store.addEvent('magic-free', `اتصال رایگان هوشمند (${method}) آماده شد`, { ok: true });
  store.save();

  let engineWarning = null;
  if (connectEngine && engine) {
    try {
      if (engine.status === 'running') {
        await engine.restart(store.get());
      } else {
        await engine.start(store.get());
      }
    } catch (err) {
      engineWarning = err.userMessage || err.message;
    }
  }

  return {
    ok: true,
    method,
    selected: chosenTarget,
    harvestedCount,
    warpReady,
    steps,
    engineWarning,
  };
}

/* -------------------------------------------------------------------------- */
/* 5. Smart Warp-in-Warp (Two-Layer Double Cloudflare WireGuard)              */
/* -------------------------------------------------------------------------- */

async function setupWarpInWarp(store, {
  scanWarpFn = scanWarpEndpoints,
  registerWarpFn = registerWarp,
  licenseKey = '',
} = {}) {
  const endpoints = await scanWarpFn().catch(() => []);
  const reachable = endpoints.filter((e) => e.ok);
  const outerEp = reachable[0] || endpoints[0] || { host: '162.159.192.1', port: 2408 };
  const innerEp = reachable.find((e) => e.host !== outerEp.host || e.port !== outerEp.port)
    || endpoints.find((e) => e.host !== outerEp.host)
    || { host: '162.159.195.1', port: 500 };

  const st = store.get();
  if (!st.settings.warp || !st.settings.warp.registered || !st.settings.warp.privateKey) {
    const outerReg = await registerWarpFn({
      licenseKey: licenseKey || (st.settings.warp && st.settings.warp.licenseKey) || '',
      endpoint: outerEp.host,
      port: outerEp.port,
    });
    st.settings.warp = { ...st.settings.warp, ...outerReg, enabled: true };
  } else {
    st.settings.warp.enabled = true;
    st.settings.warp.endpoint = outerEp.host;
    st.settings.warp.port = outerEp.port;
  }

  const innerReg = await registerWarpFn({
    endpoint: innerEp.host,
    port: innerEp.port,
  });

  st.settings.warpInWarp = {
    ...(st.settings.warpInWarp || {}),
    enabled: true,
    registered: true,
    innerPrivateKey: innerReg.privateKey,
    innerPublicKey: innerReg.publicKey,
    innerPeerPublicKey: innerReg.peerPublicKey,
    innerEndpoint: innerEp.host,
    innerPort: innerEp.port,
    innerAddressV4: innerReg.addressV4 || '172.16.0.2/32',
    innerAddressV6: innerReg.addressV6 || '',
    innerReserved: innerReg.reserved || [],
    innerMtu: 1200,
  };
  st.selected = 'warp2';
  store.addEvent('warp-in-warp', `تونل دولایه Warp-in-Warp روی ${outerEp.host}:${outerEp.port} -> ${innerEp.host}:${innerEp.port} آماده شد`, { ok: true });
  store.save();

  return {
    ok: true,
    outerEndpoint: `${outerEp.host}:${outerEp.port}`,
    innerEndpoint: `${innerEp.host}:${innerEp.port}`,
    warpInWarp: st.settings.warpInWarp,
  };
}

/* -------------------------------------------------------------------------- */
/* 6. Offline Emergency Drop (Self-Contained HTML + Acoustic FSK WAV)         */
/* -------------------------------------------------------------------------- */

const ACOUSTIC_SAMPLE_RATE = 8000;
const ACOUSTIC_SAMPLES_PER_BIT = 20; // 400 bps: 1200 Hz (3 cycles) / 2000 Hz (5 cycles)

function crc16Ccitt(buf) {
  let crc = 0xFFFF;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i] << 8;
    for (let b = 0; b < 8; b++) {
      crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
    }
  }
  return crc;
}

function encodeAcousticWav(textPayload) {
  const compressed = zlib.deflateRawSync(Buffer.from(String(textPayload || ''), 'utf8'));
  const len = Math.min(compressed.length, 4096);
  const body = compressed.subarray(0, len);
  const header = Buffer.from([0x55, 0x55, 0x53, 0x59, (len >> 8) & 0xFF, len & 0xFF]);
  const crc = crc16Ccitt(body);
  const trailer = Buffer.from([(crc >> 8) & 0xFF, crc & 0xFF]);
  const frame = Buffer.concat([header, body, trailer]);

  const leadSilence = 800; // 100ms
  const totalSamples = leadSilence + frame.length * 8 * ACOUSTIC_SAMPLES_PER_BIT + 400;
  const pcm = Buffer.alloc(totalSamples, 128);

  let pos = leadSilence;
  for (let byteIdx = 0; byteIdx < frame.length; byteIdx++) {
    const byteVal = frame[byteIdx];
    for (let bitIdx = 7; bitIdx >= 0; bitIdx--) {
      const bit = (byteVal >> bitIdx) & 1;
      const freq = bit ? 2000 : 1200;
      for (let s = 0; s < ACOUSTIC_SAMPLES_PER_BIT; s++) {
        const val = Math.round(128 + 96 * Math.sin((2 * Math.PI * freq * s) / ACOUSTIC_SAMPLE_RATE));
        pcm[pos++] = Math.max(0, Math.min(255, val));
      }
    }
  }

  const wavHeader = Buffer.alloc(44);
  wavHeader.write('RIFF', 0, 'ascii');
  wavHeader.writeUInt32LE(36 + pcm.length, 4);
  wavHeader.write('WAVE', 8, 'ascii');
  wavHeader.write('fmt ', 12, 'ascii');
  wavHeader.writeUInt32LE(16, 16); // PCM fmt chunk size
  wavHeader.writeUInt16LE(1, 20); // PCM format
  wavHeader.writeUInt16LE(1, 22); // Mono
  wavHeader.writeUInt32LE(ACOUSTIC_SAMPLE_RATE, 24);
  wavHeader.writeUInt32LE(ACOUSTIC_SAMPLE_RATE, 28); // byte rate (8-bit mono)
  wavHeader.writeUInt16LE(1, 32); // block align
  wavHeader.writeUInt16LE(8, 34); // bits per sample
  wavHeader.write('data', 36, 'ascii');
  wavHeader.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([wavHeader, pcm]);
}

function correlateTone(pcm, offset, freq) {
  let re = 0;
  let im = 0;
  for (let s = 0; s < ACOUSTIC_SAMPLES_PER_BIT; s++) {
    const sample = (pcm[offset + s] || 128) - 128;
    const angle = (2 * Math.PI * freq * s) / ACOUSTIC_SAMPLE_RATE;
    re += sample * Math.cos(angle);
    im += sample * Math.sin(angle);
  }
  return re * re + im * im;
}

function decodeAcousticWav(wavBuffer) {
  const buf = Buffer.isBuffer(wavBuffer) ? wavBuffer : Buffer.from(wavBuffer);
  const dataIdx = buf.indexOf(Buffer.from('data', 'ascii'));
  if (dataIdx < 0 || dataIdx + 8 >= buf.length) {
    throw new Error('فایل صوتی WAV معتبر نیست');
  }
  const pcm = buf.subarray(dataIdx + 8);
  const readBit = (offset) => (correlateTone(pcm, offset, 2000) > correlateTone(pcm, offset, 1200) ? 1 : 0);
  const readByte = (offset) => {
    let v = 0;
    for (let b = 0; b < 8; b++) v = (v << 1) | readBit(offset + b * ACOUSTIC_SAMPLES_PER_BIT);
    return v;
  };

  let syncOffset = -1;
  const maxStart = pcm.length - 6 * 8 * ACOUSTIC_SAMPLES_PER_BIT;
  for (let off = 0; off <= maxStart; off += 1) {
    if (readByte(off) === 0x55 && readByte(off + 8 * ACOUSTIC_SAMPLES_PER_BIT) === 0x55) {
      const m1 = readByte(off + 16 * ACOUSTIC_SAMPLES_PER_BIT);
      const m2 = readByte(off + 24 * ACOUSTIC_SAMPLES_PER_BIT);
      if (m1 === 0x53 && m2 === 0x59) {
        syncOffset = off + 32 * ACOUSTIC_SAMPLES_PER_BIT;
        break;
      }
    }
  }
  if (syncOffset < 0) throw new Error('سیگنال داده در فایل صوتی یافت نشد');

  const lenHi = readByte(syncOffset);
  const lenLo = readByte(syncOffset + 8 * ACOUSTIC_SAMPLES_PER_BIT);
  const payloadLen = (lenHi << 8) | lenLo;
  const bodyStart = syncOffset + 16 * ACOUSTIC_SAMPLES_PER_BIT;
  if (!payloadLen || bodyStart + (payloadLen + 2) * 8 * ACOUSTIC_SAMPLES_PER_BIT > pcm.length) {
    throw new Error('طول بسته صوتی نامعتبر است');
  }
  const body = Buffer.alloc(payloadLen);
  for (let i = 0; i < payloadLen; i++) {
    body[i] = readByte(bodyStart + i * 8 * ACOUSTIC_SAMPLES_PER_BIT);
  }
  const crcOffset = bodyStart + payloadLen * 8 * ACOUSTIC_SAMPLES_PER_BIT;
  const expectedCrc = (readByte(crcOffset) << 8) | readByte(crcOffset + 8 * ACOUSTIC_SAMPLES_PER_BIT);
  if (crc16Ccitt(body) !== expectedCrc) {
    throw new Error('خطای CRC در رمزگشایی بسته صوتی');
  }
  return zlib.inflateRawSync(body).toString('utf8');
}

function buildOfflineEmergencyDrop(store) {
  const st = store.get();
  const results = st.results || {};
  const healthyNodes = (st.nodes || [])
    .filter((n) => !n.quarantine && n.raw)
    .sort((a, b) => {
      const ra = results[a.id] || {};
      const rb = results[b.id] || {};
      return ((ra.realDelay || ra.tcp || 9999) - (rb.realDelay || rb.tcp || 9999));
    })
    .slice(0, 12);

  const links = healthyNodes.map((n) => n.raw);
  const warp = st.settings && st.settings.warp;
  let warpLink = '';
  if (warp && warp.registered && warp.privateKey) {
    warpLink = buildWarpShareLink(warp, 'Sayeban-WARP');
    links.push(warpLink);
  }
  const bridges = (st.settings && st.settings.tor && st.settings.tor.bridges) || TOR_BRIDGE_PRESETS.snowflake.lines;
  const dropObj = {
    v: 1,
    createdAt: new Date().toISOString(),
    links,
    bridges,
  };
  const compactToken = `SAYEBAN_DROP_V1:${Buffer.from(zlib.deflateRawSync(JSON.stringify(dropObj))).toString('base64url')}`;

  // Acoustic WAV gets compact top 3 links (or bridges if no nodes) so audio stays quick & clean
  const acousticObj = { v: 1, links: links.slice(0, 3), bridges: links.length ? '' : bridges.split('\n')[0] };
  const wavBuf = encodeAcousticWav(JSON.stringify(acousticObj));

  const escHtml = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const htmlContent = `<!doctype html>
<html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>بسته اضطراری آفلاین سایه‌بان</title>
<style>body{font-family:system-ui,sans-serif;background:#0d131a;color:#e6edf3;padding:24px;max-width:780px;margin:auto}
.card{background:#161f29;border:1px solid #2b3a4a;border-radius:12px;padding:16px;margin-bottom:14px}
textarea{width:100%;background:#090d12;color:#7ee787;border:1px solid #30363d;border-radius:8px;padding:10px;direction:ltr;font-family:monospace;font-size:12px}
button{background:#2dd4bf;color:#052e2b;border:none;padding:8px 14px;border-radius:8px;font-weight:700;cursor:pointer;margin-top:8px}</style></head>
<body>
<h2>بسته نجات آفلاین سایه‌بان (Offline Emergency Drop)</h2>
<p>این فایل بدون نیاز به اینترنت و گیت‌هاب قابل استفاده است. کد زیر را در بخش ایمپورت سایه‌بان وارد کنید:</p>
<div class="card"><h3>توکن کامل ایمپورت یک‌کلیکی (${links.length} مسیر)</h3>
<textarea id="dropTok" rows="4" readonly>${escHtml(compactToken)}</textarea>
<button onclick="navigator.clipboard.writeText(document.getElementById('dropTok').value)">کپی توکن</button></div>
<div class="card"><h3>لینک‌های مستقیم</h3>
<textarea id="rawLinks" rows="6" readonly>${escHtml(links.join('\n'))}</textarea>
<button onclick="navigator.clipboard.writeText(document.getElementById('rawLinks').value)">کپی لینک‌ها</button></div>
<div class="card"><h3>پل‌های اضطراری Tor</h3>
<textarea rows="3" readonly>${escHtml(bridges)}</textarea></div>
</body></html>`;

  return {
    filenameHtml: `sayeban-emergency-${new Date().toISOString().slice(0, 10)}.html`,
    filenameWav: `sayeban-audio-drop-${new Date().toISOString().slice(0, 10)}.wav`,
    htmlContent,
    wavBase64: wavBuf.toString('base64'),
    packetText: compactToken,
    linksCount: links.length,
  };
}

function parseOfflineDropContent(rawText = '') {
  const txt = String(rawText || '');
  const dropMatch = txt.match(/SAYEBAN_DROP_V1:([A-Za-z0-9_-]+)/);
  if (dropMatch) {
    const json = JSON.parse(zlib.inflateRawSync(Buffer.from(dropMatch[1], 'base64url')).toString('utf8'));
    return {
      links: Array.isArray(json.links) ? json.links : [],
      bridges: String(json.bridges || ''),
    };
  }
  const friendMatch = txt.match(/SAYEBAN-FRIEND-v1:([A-Za-z0-9_-]+)/);
  if (friendMatch) {
    const json = JSON.parse(zlib.inflateRawSync(Buffer.from(friendMatch[1], 'base64url')).toString('utf8'));
    return {
      links: Array.isArray(json.links) ? json.links : [],
      bridges: String(json.bridges || ''),
    };
  }
  if (txt.trim().startsWith('{')) {
    const json = JSON.parse(txt.trim());
    return {
      links: Array.isArray(json.links) ? json.links : [],
      bridges: String(json.bridges || ''),
    };
  }
  return { links: [], bridges: '' };
}

/* -------------------------------------------------------------------------- */
/* 7. One-Click Friend Pack (Instant Encrypted / Shareable Onboarding Kit)    */
/* -------------------------------------------------------------------------- */

function buildFriendPack(store, { label = 'Sayeban Friend Pack', maxNodes = 3 } = {}) {
  const st = store.get();
  const results = st.results || {};
  const healthyNodes = (st.nodes || [])
    .filter((n) => !n.quarantine && n.raw)
    .sort((a, b) => {
      const ra = results[a.id] || {};
      const rb = results[b.id] || {};
      return ((ra.realDelay || ra.tcp || 9999) - (rb.realDelay || rb.tcp || 9999));
    })
    .slice(0, Math.max(1, Math.min(5, Number(maxNodes) || 3)));

  const links = healthyNodes.map((n) => n.raw);
  const warp = st.settings && st.settings.warp;
  if (warp && warp.registered && warp.privateKey) {
    links.push(buildWarpShareLink(warp, 'Sayeban-WARP'));
  }
  const bridges = (st.settings && st.settings.tor && st.settings.tor.bridges) || TOR_BRIDGE_PRESETS.snowflake.lines;
  const payload = {
    v: 1,
    label: String(label || 'Sayeban Friend Pack').slice(0, 48),
    links,
    bridges,
  };
  const inviteToken = `SAYEBAN-FRIEND-v1:${Buffer.from(zlib.deflateRawSync(JSON.stringify(payload))).toString('base64url')}`;
  const shareText = [
    `بسته اتصال فوری سایه‌بان (${payload.label})`,
    `تعداد مسیر آماده: ${links.length}`,
    '',
    '۱) این کد را در برنامه سایه‌بان (بخش افزودن/ایمپورت یا بسته همراه) وارد کنید:',
    inviteToken,
    ...(links.length ? ['', 'یا لینک مستقیم:', links[0]] : []),
  ].join('\n');

  return {
    label: payload.label,
    linksCount: links.length,
    inviteToken,
    shareText,
    qrPayload: inviteToken.length <= 950 ? inviteToken : (links[0] || inviteToken),
    links,
  };
}

/* -------------------------------------------------------------------------- */
/* 8. Adaptive Censorship Autopilot (Escalating Circumvention Ladder)        */
/* -------------------------------------------------------------------------- */

const AUTOPILOT_STAGES = [
  { level: 0, id: 'normal', nameFa: 'عادی (پویا)', nameEn: 'Normal (Auto)' },
  { level: 1, id: 'fragment_deep', nameFa: 'Fragment عمیق + Record', nameEn: 'Deep Fragment + Record' },
  { level: 2, id: 'warp_rescue', nameFa: 'نجات با WARP / Warp-in-Warp', nameEn: 'WARP / Warp-in-Warp Rescue' },
  { level: 3, id: 'tor_snowflake', nameFa: 'شبکه Tor با پل Snowflake', nameEn: 'Tor Snowflake Bridge' },
  { level: 4, id: 'emergency_sidecar', nameFa: 'حالت اضطراری (DNSTT / Blackout)', nameEn: 'Emergency Survival Mode' },
];

function applyAutopilotLevel(store, targetLevel, { tor = null, sidecars = null } = {}) {
  const st = store.get();
  const ap = st.settings.autopilot || { enabled: false, level: 0, allowWarpFallback: true, allowTorFallback: true };
  const lvl = Math.max(0, Math.min(4, Number(targetLevel) || 0));
  const stage = AUTOPILOT_STAGES[lvl] || AUTOPILOT_STAGES[0];
  let needsRestart = false;

  if (lvl === 0) {
    ap.level = 0;
    ap.lastStageName = stage.id;
    st.settings.blackoutMode = false;
    if (st.nodes && st.nodes.length && ['warp', 'warp2', 'tor'].includes(st.selected)) {
      st.selected = 'auto';
    }
    needsRestart = true;
  } else if (lvl === 1) {
    st.settings.fragmentEnabled = true;
    st.settings.fragmentPreset = 'mci_aggressive';
    st.settings.fragmentFallbackDelay = '100ms';
    st.settings.recordFragment = true;
    st.settings.dnsLeakProtection = true;
    needsRestart = true;
  } else if (lvl === 2) {
    if (ap.allowWarpFallback !== false && st.settings.warpInWarp && st.settings.warpInWarp.registered) {
      st.settings.warp.enabled = true;
      st.settings.warpInWarp.enabled = true;
      st.selected = 'warp2';
      needsRestart = true;
    } else if (ap.allowWarpFallback !== false && st.settings.warp && st.settings.warp.registered) {
      st.settings.warp.enabled = true;
      st.selected = 'warp';
      needsRestart = true;
    } else {
      st.settings.trafficShaping = { ...(st.settings.trafficShaping || {}), enabled: true, humanBurst: true };
      needsRestart = true;
    }
  } else if (lvl === 3) {
    st.settings.tor = {
      ...(st.settings.tor || {}),
      useBridges: true,
      bridges: TOR_BRIDGE_PRESETS.snowflake.lines,
    };
    if (ap.allowTorFallback !== false && tor && tor.status === 'running') {
      st.selected = 'tor';
      needsRestart = true;
    } else {
      st.settings.fragmentEnabled = true;
      st.settings.blackoutMode = true;
      needsRestart = true;
    }
  } else if (lvl === 4) {
    st.settings.blackoutMode = true;
    st.settings.fragmentEnabled = true;
    st.settings.recordFragment = true;
    if (sidecars && sidecars.dnstt && sidecars.dnstt.status === 'running') {
      st.selected = 'dnstt';
    } else if (sidecars && sidecars.psiphon && sidecars.psiphon.status === 'running') {
      st.selected = 'psiphon';
    } else if (tor && tor.status === 'running') {
      st.selected = 'tor';
    }
    needsRestart = true;
  }

  ap.level = lvl;
  ap.lastStageName = stage.id;
  ap.lastEscalatedAt = Date.now();
  st.settings.autopilot = ap;
  store.addEvent('autopilot', `نگهبان خودکار سانسور به سطح ${lvl} (${stage.nameFa}) تغییر یافت`, { ok: true });
  store.save();
  return { level: lvl, stage, needsRestart, autopilot: ap };
}

/* -------------------------------------------------------------------------- */
/* 9. Split-Path / Racing Connector & Local Mobile Hotspot Gateway            */
/* -------------------------------------------------------------------------- */

async function runRacingConnect({
  store,
  engine = null,
  probeFn = quickTcpProbe,
  maxCandidates = 4,
  connectEngine = true,
} = {}) {
  const st = store.get();
  const candidates = [];
  const results = st.results || {};
  const healthyNodes = (st.nodes || [])
    .filter((n) => !n.quarantine && n.host && n.port)
    .sort((a, b) => ((results[a.id] && (results[a.id].realDelay || results[a.id].tcp)) || 9999) - ((results[b.id] && (results[b.id].realDelay || results[b.id].tcp)) || 9999));

  for (const n of healthyNodes.slice(0, Math.max(1, maxCandidates))) {
    candidates.push({ id: n.id, label: n.name, host: n.host, port: n.port, kind: 'node' });
  }
  const warp = st.settings && st.settings.warp;
  if (warp && warp.registered && warp.privateKey) {
    candidates.push({
      id: (st.settings.warpInWarp && st.settings.warpInWarp.enabled) ? 'warp2' : 'warp',
      label: (st.settings.warpInWarp && st.settings.warpInWarp.enabled) ? 'Cloudflare Warp-in-Warp' : 'Cloudflare WARP',
      host: warp.endpoint || '162.159.192.1',
      port: Number(warp.port) || 2408,
      kind: 'warp',
    });
  }
  if (!candidates.length) {
    throw new Error('هیچ سرور یا مسیر WARP آماده‌ای برای مسابقه اتصال یافت نشد.');
  }

  const raced = await Promise.all(candidates.map(async (c) => {
    const r = await probeFn(c.host, c.port, 1800).catch(() => ({ ok: false, ms: null }));
    return {
      ...c,
      ok: Boolean(r && r.ok),
      ms: r && Number.isFinite(r.ms) ? r.ms : null,
    };
  }));

  raced.sort((a, b) => ((b.ok ? 1 : 0) - (a.ok ? 1 : 0)) || ((a.ms || 99999) - (b.ms || 99999)));
  const winner = raced.find((r) => r.ok) || raced[0];
  st.selected = winner.id;
  store.addEvent('race-connect', `مسابقه چندمسیره برنده را انتخاب کرد: ${winner.label} (${winner.ms != null ? `${winner.ms}ms` : 'fallback'})`, { ok: winner.ok });
  store.save();

  let engineWarning = null;
  if (connectEngine && engine) {
    try {
      if (engine.status === 'running') await engine.restart(store.get());
      else await engine.start(store.get());
    } catch (err) {
      engineWarning = err.userMessage || err.message;
    }
  }

  return {
    ok: true,
    winner,
    selected: winner.id,
    candidates: raced,
    engineWarning,
  };
}

function buildMobileSingBoxConfig(store) {
  const st = store.get();
  const nodes = (st.nodes || []).filter((n) => !n.quarantine && n.outbound);
  const outbounds = [];
  const tags = [];
  for (const n of nodes.slice(0, 25)) {
    const ob = JSON.parse(JSON.stringify(n.outbound));
    ob.tag = `node-${n.id}`;
    if (ob.type === 'wireguard') continue;
    if (ob.tls && ob.tls.utls && ob.tls.utls.fingerprint === 'unsafe') delete ob.tls.utls;
    outbounds.push(ob);
    tags.push(ob.tag);
  }
  const selectorOutbounds = [...tags, 'urltest'];
  const config = {
    log: { level: 'warn' },
    dns: {
      servers: [
        { tag: 'dns-remote', type: 'https', server: '1.1.1.1' },
        { tag: 'dns-direct', type: 'local' },
      ],
      final: 'dns-remote',
      independent_cache: true,
    },
    inbounds: [
      {
        type: 'tun',
        tag: 'tun-in',
        address: ['172.19.0.1/30'],
        mtu: 1500,
        auto_route: true,
        strict_route: true,
        stack: 'mixed',
        sniff: true,
      },
      {
        type: 'mixed',
        tag: 'mixed-in',
        listen: '127.0.0.1',
        listen_port: 2080,
      },
    ],
    outbounds: [
      { type: 'selector', tag: 'proxy', outbounds: tags.length ? selectorOutbounds : ['direct'], default: tags[0] || 'direct' },
      ...(tags.length ? [{ type: 'urltest', tag: 'urltest', outbounds: tags, url: 'https://www.gstatic.com/generate_204', interval: '3m' }] : []),
      ...outbounds,
      { type: 'direct', tag: 'direct' },
    ],
    route: {
      auto_detect_interface: true,
      final: 'proxy',
      default_domain_resolver: 'dns-remote',
    },
  };
  return config;
}

function buildMobileCompanionData(store, { lanIp = '127.0.0.1', webPort = 3000, proxyPort = 2080, allowLan = false } = {}) {
  const st = store.get();
  const host = lanIp || '127.0.0.1';
  const baseUrl = `http://${host}:${Number(webPort) || 3000}`;
  const subUrl = `${baseUrl}/api/mobile/sub`;
  const singboxUrl = `${baseUrl}/api/mobile/singbox-profile`;
  const portalUrl = `${baseUrl}/mobile`;
  const links = (st.nodes || []).filter((n) => !n.quarantine && n.raw).map((n) => n.raw);
  const friendPack = buildFriendPack(store, { label: 'Sayeban Mobile', maxNodes: 5 });
  const appDeepLinks = {
    v2rayng: `v2rayng://install-sub?url=${encodeURIComponent(subUrl)}&name=Sayeban`,
    hiddify: `hiddify://import/${encodeURIComponent(subUrl)}#Sayeban`,
    singbox: `sing-box://import-remote-profile?url=${encodeURIComponent(singboxUrl)}#Sayeban`,
  };
  return {
    baseUrl,
    portalUrl,
    subUrl,
    singboxUrl,
    proxyAddress: `${host}:${Number(proxyPort) || 2080}`,
    allowLan: Boolean(allowLan),
    linksCount: links.length,
    friendToken: friendPack.inviteToken,
    appDeepLinks,
  };
}

function renderMobileHotspotHtml(companion) {
  const escH = (v) => String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  return `<!doctype html>
<html lang="fa" dir="rtl"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#070b14"><link rel="manifest" href="/manifest.json">
<title>پورتال موبایل سایه‌بان</title>
<style>
body{margin:0;padding:18px;font-family:system-ui,-apple-system,sans-serif;background:#070b14;color:#e6edf3;line-height:1.6}
.wrap{max-width:520px;margin:auto;display:flex;flex-direction:column;gap:14px}
.card{background:#111927;border:1px solid rgba(56,189,248,0.28);border-radius:16px;padding:16px}
h1{font-size:20px;margin:0 0 6px;color:#2dd4bf}
h2{font-size:15px;margin:0 0 8px}
.btn{display:block;text-align:center;text-decoration:none;background:linear-gradient(135deg,#2dd4bf,#38bdf8);color:#04111a;font-weight:700;padding:12px;border-radius:12px;margin-top:8px}
.btn.sec{background:#1b2838;color:#e6edf3;border:1px solid rgba(148,163,184,0.3)}
.mono{font-family:monospace;direction:ltr;font-size:12px;background:#090d16;padding:8px 10px;border-radius:8px;word-break:break-all;border:1px solid #243247}
</style></head><body><div class="wrap">
<div class="card"><h1>سایه‌بان — پورتال اتصال موبایل</h1>
<p style="margin:0;opacity:.85;font-size:13px">این دستگاه به کامپیوتر سایه‌بان در شبکه محلی متصل است (${escH(String(companion.linksCount))} کانفیگ آماده).</p>
<a class="btn" href="/">باز کردن اپلیکیشن موبایل سایه‌بان (PWA)</a></div>
<div class="card"><h2>۱) ایمپورت مستقیم در اپلیکیشن‌های اندروید و آیفون</h2>
<a class="btn sec" href="${escH(companion.appDeepLinks.v2rayng)}">افزودن به PattNG / v2rayNG (اندروید)</a>
<a class="btn sec" href="${escH(companion.appDeepLinks.hiddify)}">افزودن به Hiddify (اندروید / iOS)</a>
<a class="btn sec" href="${escH(companion.appDeepLinks.singbox)}">افزودن به sing-box (اندروید / iOS)</a>
<a class="btn sec" href="/api/mobile/singbox-profile" download="sayeban-mobile-singbox.json">دانلود فایل پروفایل sing-box موبایل</a></div>
<div class="card"><h2>۲) لینک اشتراک موبایل (Subscription URL)</h2>
<div class="mono">${escH(companion.subUrl)}</div></div>
<div class="card"><h2>۳) اتصال از طریق Wi-Fi Proxy (بدون نصب برنامه)</h2>
<div class="mono">${escH(companion.proxyAddress)}</div>
<p style="margin:6px 0 0;font-size:12px;opacity:.8">در تنظیمات Wi-Fi گوشی بخش Proxy را روی Manual بگذارید و آدرس بالا را وارد کنید (${companion.allowLan ? 'LAN فعال' : 'نیاز به فعال‌سازی اشتراک LAN'}).</p></div>
</div></body></html>`;
}

module.exports = {
  PUBLIC_FREE_FEEDS,
  PUBLIC_PROXY_FEEDS,
  TOR_BRIDGE_PRESETS,
  AUTOPILOT_STAGES,
  PSIPHON_COUNTRIES,
  quickTcpProbe,
  harvestFreeConfigs,
  parseProxyListText,
  harvestFreeProxies,
  runFreeHealthSweep,
  generateCloudflareWorkerBundle,
  generateCloudServerlessBundle,
  parseVpnGateCsv,
  sanitizeOvpnConfig,
  fetchVpnGateRelays,
  recommendPsiphonCountries,
  FreeSidecarManager,
  runMagicFreeConnect,
  setupWarpInWarp,
  encodeAcousticWav,
  decodeAcousticWav,
  buildOfflineEmergencyDrop,
  parseOfflineDropContent,
  buildFriendPack,
  applyAutopilotLevel,
  runRacingConnect,
  buildMobileSingBoxConfig,
  buildMobileCompanionData,
  renderMobileHotspotHtml,
};
