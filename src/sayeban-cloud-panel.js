'use strict';

const crypto = require('crypto');
const https = require('https');
const { buildNodeFromEditor } = require('./serializer');

const SAFE_WORKER_NAME_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const SAFE_ACCOUNT_ID_RE = /^[a-f0-9]{16,64}$/i;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE_HOST_RE = /^[a-zA-Z0-9._:-]{1,253}$/;
const SAFE_PATH_RE = /^\/[a-zA-Z0-9._\-/]{1,64}$/;

const CLOUDFLARE_TLS_PORTS = [443, 2053, 2083, 2087, 2096, 8443];

const THEME_ACCENTS = {
  'midnight-teal': { bg: '#050810', card: '#0d1526', accent: '#2dd4bf', text: '#eef4ff', muted: '#94a3b8' },
  'obsidian-violet': { bg: '#070511', card: '#141028', accent: '#a78bfa', text: '#f3f0ff', muted: '#a5b4fc' },
  'emerald-cyber': { bg: '#030b08', card: '#0b241a', accent: '#10b981', text: '#ecfdf5', muted: '#6ee7b7' },
  'amber-carbon': { bg: '#0d0a07', card: '#221a12', accent: '#f59e0b', text: '#fef3c7', muted: '#d6d3d1' },
  'royal-obsidian': { bg: '#080706', card: '#1c1813', accent: '#d4af37', text: '#fafaf9', muted: '#d6d3d1' },
  'daylight-crisp': { bg: '#f1f5f9', card: '#ffffff', accent: '#0d9488', text: '#0f172a', muted: '#475569' },
  'crimson-ops': { bg: '#100406', card: '#220b10', accent: '#f43f5e', text: '#fff1f2', muted: '#fda4af' },
  'aurora-jade': { bg: '#04120e', card: '#0b2921', accent: '#34d399', text: '#ecfdf5', muted: '#99f6e4' },
};

function sanitizePath(raw, fallback) {
  const s = String(raw || '').trim();
  if (!s) return fallback;
  const prefixed = s.startsWith('/') ? s : `/${s}`;
  return SAFE_PATH_RE.test(prefixed) ? prefixed : fallback;
}

function sanitizeHost(raw, fallback = '') {
  const s = String(raw || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  if (!s) return fallback;
  return SAFE_HOST_RE.test(s) ? s : fallback;
}

function sanitizeCleanIps(input, fallbackHost) {
  const arr = Array.isArray(input)
    ? input
    : String(input || '').split(/[\s,;]+/);
  const cleaned = arr
    .map((x) => sanitizeHost(x, ''))
    .filter(Boolean)
    .slice(0, 12);
  if (!cleaned.length && fallbackHost) return [fallbackHost];
  return Array.from(new Set(cleaned));
}

function sha224Hex(text) {
  return crypto.createHash('sha224').update(String(text || ''), 'utf8').digest('hex');
}

function randomSlug(bytes = 4) {
  return crypto.randomBytes(bytes).toString('hex');
}

function randomToken(bytes = 12) {
  return crypto.randomBytes(bytes).toString('base64url');
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildWorkerPanelHtml({ panelName, themeId, panelPath, subPath, defaultLang = 'fa' }) {
  const th = THEME_ACCENTS[themeId] || THEME_ACCENTS['midnight-teal'];
  const title = escapeHtml(panelName || 'Sayeban Cloud Panel');
  const isFa = defaultLang !== 'en';
  return `<!doctype html>
<html lang="${isFa ? 'fa' : 'en'}" dir="${isFa ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<style>
:root{--bg:${th.bg};--card:${th.card};--acc:${th.accent};--txt:${th.text};--mut:${th.muted};--brd:rgba(148,163,184,.22)}
*{box-sizing:border-box}body{margin:0;min-height:100vh;font-family:system-ui,-apple-system,Segoe UI,Tahoma,sans-serif;background:radial-gradient(circle at 18% 0%,rgba(45,212,191,.13),transparent 42%),var(--bg);color:var(--txt);padding:20px}
.wrap{max-width:960px;margin:0 auto;display:flex;flex-direction:column;gap:14px}
.hdr{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;background:var(--card);border:1px solid var(--brd);border-radius:16px;padding:16px 20px}
.brand{display:flex;align-items:center;gap:12px}.logo{width:38px;height:38px;border-radius:12px;background:linear-gradient(135deg,var(--acc),#38bdf8);display:grid;place-items:center;color:#041016;font-weight:900;font-size:18px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px}
.card{background:var(--card);border:1px solid var(--brd);border-radius:16px;padding:16px;display:flex;flex-direction:column;gap:10px}
.card h3{margin:0;font-size:14px}.mut{color:var(--mut);font-size:12px;margin:0}
.btn{cursor:pointer;border:1px solid var(--brd);background:rgba(255,255,255,.06);color:var(--txt);border-radius:10px;padding:8px 12px;font-size:12px;font-weight:600}
.btn.p{background:var(--acc);color:#041016;border-color:transparent}.inp{width:100%;padding:8px 10px;border-radius:10px;border:1px solid var(--brd);background:rgba(0,0,0,.22);color:var(--txt);direction:ltr;font-family:ui-monospace,monospace;font-size:12px}
.badge{display:inline-block;padding:3px 9px;border-radius:8px;font-size:11px;border:1px solid var(--brd);color:var(--acc)}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
pre{margin:0;padding:10px;border-radius:10px;background:rgba(0,0,0,.3);border:1px solid var(--brd);overflow:auto;max-height:170px;font-size:11px;direction:ltr}
.ok{color:#22c55e}.err{color:#ef4444}
</style>
</head>
<body>
<div class="wrap">
  <header class="hdr">
    <div class="brand"><div class="logo">S</div><div><strong style="font-size:16px">${title}</strong><p class="mut" id="subttl">پنل ابری اختصاصی سایه‌بان · Cloudflare Edge</p></div></div>
    <div class="row">
      <span class="badge" id="colo-badge">EDGE</span>
      <button class="btn" id="lang-btn">FA / EN</button>
      <button class="btn p" id="ping-btn">Ping Edge</button>
    </div>
  </header>
  <section class="grid">
    <div class="card">
      <h3 id="t-auth">ورود مدیریت</h3>
      <input class="inp" id="tok" type="password" placeholder="Admin Token">
      <div class="row"><button class="btn p" id="load-btn">Load Status</button><span class="mut" id="msg"></span></div>
    </div>
    <div class="card">
      <h3 id="t-sub">لینک‌های اشتراک</h3>
      <input class="inp" id="sub-uri" readonly value="${escapeHtml(subPath)}">
      <div class="row">
        <button class="btn" onclick="cp('sub-uri')">Copy URI</button>
        <button class="btn" onclick="cp('sub-sb')">sing-box</button>
        <button class="btn" onclick="cp('sub-cl')">Clash</button>
      </div>
      <input class="inp" id="sub-sb" readonly value="${escapeHtml(subPath)}?format=singbox">
      <input class="inp" id="sub-cl" readonly value="${escapeHtml(subPath)}?format=clash">
    </div>
  </section>
  <section class="card">
    <h3 id="t-cfg">تنظیمات زنده (ProxyIP / IPهای تمیز / پروتکل‌ها)</h3>
    <div class="grid">
      <input class="inp" id="proxy-ip" placeholder="ProxyIP fallback (optional)">
      <input class="inp" id="clean-ips" placeholder="Clean IPs (comma separated)">
    </div>
    <div class="row">
      <label class="mut"><input type="checkbox" id="p-vless" checked> VLESS-WS</label>
      <label class="mut"><input type="checkbox" id="p-trojan" checked> Trojan-WS</label>
      <label class="mut"><input type="checkbox" id="p-ech"> Frag/uTLS Hints</label>
      <button class="btn p" id="save-btn">Save (KV)</button>
      <button class="btn" id="nodes-btn">Show Configs</button>
    </div>
    <pre id="out">Waiting...</pre>
  </section>
</div>
<script>
const P=${JSON.stringify(panelPath)};
const S=${JSON.stringify(subPath)};
const q=id=>document.getElementById(id);
const cp=id=>{const el=q(id);if(!el)return;navigator.clipboard&&navigator.clipboard.writeText(el.value);q('msg').textContent='Copied!';};
let lang=${JSON.stringify(isFa ? 'fa' : 'en')};
const applyLang=()=>{
  document.documentElement.lang=lang;document.documentElement.dir=lang==='fa'?'rtl':'ltr';
  q('subttl').textContent=lang==='fa'?'پنل ابری اختصاصی سایه‌بان · Cloudflare Edge':'Sayeban Dedicated Cloud Panel · Cloudflare Edge';
  q('t-auth').textContent=lang==='fa'?'ورود مدیریت':'Admin Access';
  q('t-sub').textContent=lang==='fa'?'لینک‌های اشتراک':'Subscription Links';
  q('t-cfg').textContent=lang==='fa'?'تنظیمات زنده (ProxyIP / IPهای تمیز / پروتکل‌ها)':'Live Settings (ProxyIP / Clean IPs / Protocols)';
};
applyLang();
q('lang-btn').onclick=()=>{lang=lang==='fa'?'en':'fa';applyLang();};
const base=location.origin;
q('sub-uri').value=base+S;q('sub-sb').value=base+S+'?format=singbox';q('sub-cl').value=base+S+'?format=clash';
q('ping-btn').onclick=async()=>{const t0=Date.now();const r=await fetch('/health');const j=await r.json();q('colo-badge').textContent=(j.colo||'CF')+' · '+(Date.now()-t0)+'ms';q('out').textContent=JSON.stringify(j,null,2);};
const hdr=()=>({'content-type':'application/json','authorization':'Bearer '+(q('tok').value||'')});
q('load-btn').onclick=async()=>{const r=await fetch(P+'/api/status',{headers:hdr()});const j=await r.json();q('msg').textContent=r.ok?'OK':'Unauthorized';q('msg').className='mut '+(r.ok?'ok':'err');if(r.ok){q('proxy-ip').value=j.config.proxyIp||'';q('clean-ips').value=(j.config.cleanIps||[]).join(',');q('p-vless').checked=j.config.protocols.vless!==false;q('p-trojan').checked=j.config.protocols.trojan!==false;q('p-ech').checked=Boolean(j.config.fragmentHint);q('out').textContent=JSON.stringify(j,null,2);}};
q('save-btn').onclick=async()=>{const body={proxyIp:q('proxy-ip').value.trim(),cleanIps:q('clean-ips').value.split(/[,\\s]+/).filter(Boolean),protocols:{vless:q('p-vless').checked,trojan:q('p-trojan').checked},fragmentHint:q('p-ech').checked};const r=await fetch(P+'/api/settings',{method:'POST',headers:hdr(),body:JSON.stringify(body)});const j=await r.json();q('msg').textContent=r.ok?'Saved':'Error';q('msg').className='mut '+(r.ok?'ok':'err');q('out').textContent=JSON.stringify(j,null,2);};
q('nodes-btn').onclick=async()=>{const r=await fetch(P+'/api/nodes',{headers:hdr()});const j=await r.json();q('out').textContent=r.ok?(j.links||[]).join('\\n\\n'):JSON.stringify(j,null,2);};
fetch('/health').then(r=>r.json()).then(j=>{if(j.colo)q('colo-badge').textContent=j.colo;}).catch(()=>{});
</script>
</body>
</html>`;
}

/**
 * Generates a dedicated Sayeban-branded Cloudflare Worker Serverless Panel (_worker.js).
 * Features:
 * - Multi-protocol WebSocket tunnels: VLESS-WS (0-RTT) & Trojan-WS (SHA-224)
 * - Fallback ProxyIP relay support
 * - Dynamic subscription endpoints (URI list, sing-box JSON, Clash/Mihomo YAML)
 * - Built-in Sayeban-themed FA/EN management panel protected by admin token
 * - Optional Cloudflare KV persistence (SAYEBAN_KV) with graceful stateless fallback
 * - Benign cover page on / to protect the panel path
 */
function generateSayebanCloudPanelBundle({
  workerHost = '',
  workerName = 'sayeban-cloud-edge',
  uuid = '',
  trojanPassword = '',
  adminToken = '',
  panelPath = '',
  wsPath = '',
  trojanPath = '',
  subPath = '',
  cleanIp = '',
  cleanIps = [],
  proxyIp = '',
  relayHost = '',
  themeId = 'midnight-teal',
  enableVless = true,
  enableTrojan = true,
  enableCoverPage = true,
  defaultLang = 'fa',
  ports = [443],
  fragmentHint = true,
  panelTitle = 'Sayeban Cloud Panel',
} = {}) {
  const safeName = SAFE_WORKER_NAME_RE.test(String(workerName || '').trim().toLowerCase())
    ? String(workerName).trim().toLowerCase()
    : 'sayeban-cloud-edge';
  const host = sanitizeHost(workerHost, '');
  const displayHost = host || `${safeName}.workers.dev`;
  const finalUuid = UUID_RE.test(String(uuid || '').trim())
    ? String(uuid).trim().toLowerCase()
    : crypto.randomUUID();
  const finalTrojanPass = String(trojanPassword || '').trim() || randomToken(12);
  const finalTrojanHash = sha224Hex(finalTrojanPass);
  const finalAdminToken = String(adminToken || '').trim() || randomToken(16);
  const finalPanelPath = sanitizePath(panelPath, `/panel-${randomSlug(3)}`);
  const finalWsPath = sanitizePath(wsPath, `/v-${randomSlug(4)}`);
  const finalTrojanPath = sanitizePath(trojanPath, `/t-${randomSlug(4)}`);
  const finalSubPath = sanitizePath(subPath, `/sub-${randomSlug(4)}`);
  const finalProxyIp = sanitizeHost(proxyIp || relayHost, '');
  const resolvedCleanIps = sanitizeCleanIps(
    cleanIps && cleanIps.length ? cleanIps : (cleanIp ? [cleanIp] : []),
    host || displayHost,
  );
  const safePorts = (Array.isArray(ports) ? ports : [443])
    .map((p) => Number(p))
    .filter((p) => CLOUDFLARE_TLS_PORTS.includes(p));
  const finalPorts = safePorts.length ? Array.from(new Set(safePorts)) : [443];

  const defaultConfig = {
    panelTitle: String(panelTitle || 'Sayeban Cloud Panel').slice(0, 64),
    uuid: finalUuid,
    trojanPass: finalTrojanPass,
    trojanHash: finalTrojanHash,
    adminToken: finalAdminToken,
    panelPath: finalPanelPath,
    wsPath: finalWsPath,
    trojanPath: finalTrojanPath,
    subPath: finalSubPath,
    proxyIp: finalProxyIp,
    cleanIps: resolvedCleanIps,
    ports: finalPorts,
    protocols: {
      vless: enableVless !== false,
      trojan: enableTrojan !== false,
    },
    fragmentHint: Boolean(fragmentHint),
    coverPage: enableCoverPage !== false,
  };

  const panelHtml = buildWorkerPanelHtml({
    panelName: defaultConfig.panelTitle,
    themeId,
    panelPath: finalPanelPath,
    subPath: finalSubPath,
    defaultLang,
  });

  const workerScript = `// Sayeban Cloud Panel v4.0 — Dedicated Cloudflare Worker Serverless Suite
// Multi-protocol (VLESS-WS 0-RTT & Trojan-WS), ProxyIP fallback, Subscriptions & KV-ready Admin UI.
import { connect } from 'cloudflare:sockets';

const DEFAULT_CFG = ${JSON.stringify(defaultConfig, null, 2)};
const PANEL_HTML = ${JSON.stringify(panelHtml)};
const COVER_HTML = '<!doctype html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Edge Gateway</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#070c16;color:#dbeafe;font-family:system-ui,sans-serif}main{padding:26px 34px;border:1px solid rgba(148,163,184,.2);border-radius:16px;background:#0f172a;text-align:center}p{margin:6px 0 0;color:#94a3b8;font-size:13px}</style></head><body><main><h2 style="margin:0">Gateway Operational</h2><p>All edge services responding normally.</p></main></body></html>';

const HEX = (arr) => [...arr].map((b) => b.toString(16).padStart(2, '0')).join('');
const safeClose = (ws) => { try { ws.close(); } catch {} };

function decodeBase64Url(input) {
  if (!input) return null;
  try {
    const b64 = input.replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const bin = atob(pad);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch { return null; }
}

async function loadCfg(env) {
  const merged = {
    ...DEFAULT_CFG,
    protocols: { ...DEFAULT_CFG.protocols },
    cleanIps: [...DEFAULT_CFG.cleanIps],
    ports: [...DEFAULT_CFG.ports],
  };
  if (env && env.UUID) merged.uuid = String(env.UUID).trim().toLowerCase();
  if (env && env.PROXY_IP) merged.proxyIp = String(env.PROXY_IP).trim();
  if (env && env.ADMIN_TOKEN) merged.adminToken = String(env.ADMIN_TOKEN).trim();
  if (env && env.SAYEBAN_KV) {
    try {
      const saved = await env.SAYEBAN_KV.get('sayeban_cfg', 'json');
      if (saved && typeof saved === 'object') {
        if (typeof saved.proxyIp === 'string') merged.proxyIp = saved.proxyIp.trim();
        if (Array.isArray(saved.cleanIps) && saved.cleanIps.length) merged.cleanIps = saved.cleanIps.slice(0, 12);
        if (saved.protocols && typeof saved.protocols === 'object') {
          merged.protocols = { vless: saved.protocols.vless !== false, trojan: saved.protocols.trojan !== false };
        }
        if (typeof saved.fragmentHint === 'boolean') merged.fragmentHint = saved.fragmentHint;
      }
    } catch {}
  }
  return merged;
}

function isAuthorized(req, cfg) {
  const auth = req.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : (new URL(req.url).searchParams.get('token') || '');
  if (!token || !cfg.adminToken || token.length !== cfg.adminToken.length) return false;
  let diff = 0;
  for (let i = 0; i < token.length; i++) diff |= token.charCodeAt(i) ^ cfg.adminToken.charCodeAt(i);
  return diff === 0;
}

function parseVlessHeader(chunk, expectedUuid) {
  if (chunk.byteLength < 24) return null;
  const h = HEX(chunk.subarray(1, 17));
  const id = h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  if (id !== expectedUuid.toLowerCase()) return null;
  const optLen = chunk[17];
  const cmdIdx = 18 + optLen;
  if (cmdIdx + 4 >= chunk.byteLength || chunk[cmdIdx] !== 1) return null;
  let idx = cmdIdx + 1;
  const port = (chunk[idx] << 8) | chunk[idx + 1];
  idx += 2;
  const atyp = chunk[idx++];
  let host = '';
  if (atyp === 1) {
    if (idx + 4 > chunk.byteLength) return null;
    host = chunk.subarray(idx, idx + 4).join('.');
    idx += 4;
  } else if (atyp === 2) {
    const len = chunk[idx++];
    if (idx + len > chunk.byteLength) return null;
    host = new TextDecoder().decode(chunk.subarray(idx, idx + len));
    idx += len;
  } else if (atyp === 3) {
    if (idx + 16 > chunk.byteLength) return null;
    const parts = [];
    for (let i = 0; i < 8; i++) parts.push(((chunk[idx + i * 2] << 8) | chunk[idx + i * 2 + 1]).toString(16));
    host = parts.join(':');
    idx += 16;
  } else return null;
  return { ver: chunk[0], host, port, payload: chunk.subarray(idx) };
}

function parseTrojanHeader(chunk, expectedHash) {
  if (chunk.byteLength < 62) return null;
  const hash = new TextDecoder().decode(chunk.subarray(0, 56));
  if (hash !== expectedHash || chunk[56] !== 13 || chunk[57] !== 10) return null;
  if (chunk[58] !== 1) return null;
  let idx = 59;
  const atyp = chunk[idx++];
  let host = '';
  if (atyp === 1) {
    if (idx + 4 > chunk.byteLength) return null;
    host = chunk.subarray(idx, idx + 4).join('.');
    idx += 4;
  } else if (atyp === 3) {
    const len = chunk[idx++];
    if (idx + len > chunk.byteLength) return null;
    host = new TextDecoder().decode(chunk.subarray(idx, idx + len));
    idx += len;
  } else if (atyp === 4) {
    if (idx + 16 > chunk.byteLength) return null;
    const parts = [];
    for (let i = 0; i < 8; i++) parts.push(((chunk[idx + i * 2] << 8) | chunk[idx + i * 2 + 1]).toString(16));
    host = parts.join(':');
    idx += 16;
  } else return null;
  if (idx + 4 > chunk.byteLength) return null;
  const port = (chunk[idx] << 8) | chunk[idx + 1];
  idx += 4; // port + CRLF
  return { host, port, payload: chunk.subarray(idx) };
}

async function openUpstream(host, port, firstChunk, ws, vlessVer = null, fallbackHost = '') {
  const pipe = async (target) => {
    const sock = connect({ hostname: target, port });
    const writer = sock.writable.getWriter();
    if (firstChunk && firstChunk.byteLength) await writer.write(firstChunk);
    writer.releaseLock();
    let gotAny = false;
    let sentHead = vlessVer === null;
    await sock.readable.pipeTo(new WritableStream({
      write(val) {
        gotAny = true;
        if (ws.readyState !== 1) return;
        if (!sentHead) {
          sentHead = true;
          const head = new Uint8Array(2 + val.byteLength);
          head[0] = vlessVer; head[1] = 0; head.set(new Uint8Array(val), 2);
          ws.send(head);
        } else ws.send(val);
      },
      close() { safeClose(ws); },
      abort() { safeClose(ws); },
    }));
    return { sock, gotAny };
  };
  try {
    const r = await pipe(host);
    if (!r.gotAny && fallbackHost && fallbackHost !== host) await pipe(fallbackHost);
    return r.sock;
  } catch {
    if (fallbackHost && fallbackHost !== host) {
      try { return (await pipe(fallbackHost)).sock; } catch {}
    }
    safeClose(ws);
    return null;
  }
}

function buildLinks(cfg, originHost) {
  const links = [];
  const outbounds = [];
  const clashProxies = [];
  const wsClientPath = cfg.wsPath + '?ed=2048';
  const trClientPath = cfg.trojanPath + '?ed=2048';
  const targets = cfg.cleanIps.length ? cfg.cleanIps : [originHost];
  for (const addr of targets) {
    for (const port of cfg.ports) {
      const label = 'Sayeban-' + addr.replace(/[^a-zA-Z0-9.-]/g, '') + '-' + port;
      if (cfg.protocols.vless) {
        const uri = 'vless://' + cfg.uuid + '@' + addr + ':' + port
          + '?encryption=none&security=tls&sni=' + encodeURIComponent(originHost)
          + '&fp=chrome&alpn=http%2F1.1&type=ws&host=' + encodeURIComponent(originHost)
          + '&path=' + encodeURIComponent(wsClientPath) + '#' + encodeURIComponent(label + '-VLESS');
        links.push(uri);
        outbounds.push({
          type: 'vless', tag: label + '-VLESS', server: addr, server_port: port, uuid: cfg.uuid,
          tls: { enabled: true, server_name: originHost, alpn: ['http/1.1'], utls: { enabled: true, fingerprint: 'chrome' } },
          transport: { type: 'ws', path: wsClientPath, headers: { Host: originHost } },
        });
        clashProxies.push({
          name: label + '-VLESS', type: 'vless', server: addr, port, uuid: cfg.uuid, tls: true,
          servername: originHost, 'client-fingerprint': 'chrome', network: 'ws',
          'ws-opts': { path: wsClientPath, headers: { Host: originHost } },
        });
      }
      if (cfg.protocols.trojan) {
        const uri = 'trojan://' + encodeURIComponent(cfg.trojanPass) + '@' + addr + ':' + port
          + '?security=tls&sni=' + encodeURIComponent(originHost)
          + '&fp=chrome&alpn=http%2F1.1&type=ws&host=' + encodeURIComponent(originHost)
          + '&path=' + encodeURIComponent(trClientPath) + '#' + encodeURIComponent(label + '-Trojan');
        links.push(uri);
        outbounds.push({
          type: 'trojan', tag: label + '-Trojan', server: addr, server_port: port, password: cfg.trojanPass,
          tls: { enabled: true, server_name: originHost, alpn: ['http/1.1'], utls: { enabled: true, fingerprint: 'chrome' } },
          transport: { type: 'ws', path: trClientPath, headers: { Host: originHost } },
        });
        clashProxies.push({
          name: label + '-Trojan', type: 'trojan', server: addr, port, password: cfg.trojanPass,
          sni: originHost, 'client-fingerprint': 'chrome', network: 'ws',
          'ws-opts': { path: trClientPath, headers: { Host: originHost } },
        });
      }
    }
  }
  return { links, outbounds, clashProxies };
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const cfg = await loadCfg(env);
    const up = (req.headers.get('upgrade') || '').toLowerCase();

    if (url.pathname === '/health') {
      const cf = req.cf || {};
      return new Response(JSON.stringify({
        ok: true,
        service: 'sayeban-cloud-panel',
        colo: cf.colo || 'CF',
        country: cf.country || '',
        kvBound: Boolean(env && env.SAYEBAN_KV),
        protocols: cfg.protocols,
        ts: Date.now(),
      }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
    }

    if (up === 'websocket' && ((cfg.protocols.vless && url.pathname === cfg.wsPath) || (cfg.protocols.trojan && url.pathname === cfg.trojanPath))) {
      const isTrojan = url.pathname === cfg.trojanPath;
      const pair = new WebSocketPair();
      const cli = pair[0], srv = pair[1];
      srv.accept();
      const early = decodeBase64Url(req.headers.get('sec-websocket-protocol') || '');
      let sock = null;
      let ready = false;
      let chain = Promise.resolve();
      const handle = async (data) => {
        const buf = new Uint8Array(data);
        if (ready && sock) {
          const w = sock.writable.getWriter();
          await w.write(buf);
          w.releaseLock();
          return;
        }
        const meta = isTrojan ? parseTrojanHeader(buf, cfg.trojanHash) : parseVlessHeader(buf, cfg.uuid);
        if (!meta) { safeClose(srv); return; }
        ready = true;
        sock = await openUpstream(meta.host, meta.port, meta.payload, srv, isTrojan ? null : meta.ver, cfg.proxyIp);
      };
      if (early && early.byteLength) chain = chain.then(() => handle(early));
      srv.addEventListener('message', (ev) => { chain = chain.then(() => handle(ev.data)).catch(() => safeClose(srv)); });
      srv.addEventListener('close', () => { try { sock && sock.close(); } catch {} });
      srv.addEventListener('error', () => safeClose(srv));
      return new Response(null, { status: 101, webSocket: cli });
    }

    if (url.pathname === cfg.subPath) {
      const fmt = (url.searchParams.get('format') || 'uri').toLowerCase();
      const built = buildLinks(cfg, url.hostname);
      if (fmt === 'singbox') {
        const sb = {
          log: { level: 'warn' },
          outbounds: [...built.outbounds, { type: 'direct', tag: 'direct' }],
        };
        return new Response(JSON.stringify(sb, null, 2), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
      }
      if (fmt === 'clash') {
        const yaml = 'proxies:\\n' + built.clashProxies.map((p) => '  - ' + JSON.stringify(p)).join('\\n');
        return new Response(yaml, { headers: { 'content-type': 'text/yaml; charset=utf-8', 'cache-control': 'no-store' } });
      }
      const raw = built.links.join('\\n');
      return new Response(url.searchParams.get('b64') === '1' ? btoa(raw) : raw, {
        headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
      });
    }

    if (url.pathname === cfg.panelPath || url.pathname === cfg.panelPath + '/') {
      return new Response(PANEL_HTML, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
    }

    if (url.pathname.startsWith(cfg.panelPath + '/api/')) {
      if (!isAuthorized(req, cfg)) {
        return new Response(JSON.stringify({ ok: false, error: 'Unauthorized' }), { status: 401, headers: { 'content-type': 'application/json' } });
      }
      const ep = url.pathname.slice(cfg.panelPath.length + 5);
      if (ep === 'status' && req.method === 'GET') {
        return new Response(JSON.stringify({
          ok: true,
          kvBound: Boolean(env && env.SAYEBAN_KV),
          config: {
            proxyIp: cfg.proxyIp,
            cleanIps: cfg.cleanIps,
            ports: cfg.ports,
            protocols: cfg.protocols,
            fragmentHint: cfg.fragmentHint,
          },
        }), { headers: { 'content-type': 'application/json' } });
      }
      if (ep === 'nodes' && req.method === 'GET') {
        return new Response(JSON.stringify({ ok: true, ...buildLinks(cfg, url.hostname) }), { headers: { 'content-type': 'application/json' } });
      }
      if (ep === 'settings' && req.method === 'POST') {
        if (!env || !env.SAYEBAN_KV) {
          return new Response(JSON.stringify({ ok: false, error: 'Bind SAYEBAN_KV namespace to persist live edits.' }), { status: 400, headers: { 'content-type': 'application/json' } });
        }
        const body = await req.json().catch(() => ({}));
        const next = {
          proxyIp: typeof body.proxyIp === 'string' ? body.proxyIp.trim().slice(0, 200) : cfg.proxyIp,
          cleanIps: Array.isArray(body.cleanIps) ? body.cleanIps.map((x) => String(x).trim()).filter(Boolean).slice(0, 12) : cfg.cleanIps,
          protocols: body.protocols && typeof body.protocols === 'object'
            ? { vless: body.protocols.vless !== false, trojan: body.protocols.trojan !== false }
            : cfg.protocols,
          fragmentHint: typeof body.fragmentHint === 'boolean' ? body.fragmentHint : cfg.fragmentHint,
        };
        await env.SAYEBAN_KV.put('sayeban_cfg', JSON.stringify(next));
        return new Response(JSON.stringify({ ok: true, config: next }), { headers: { 'content-type': 'application/json' } });
      }
      return new Response(JSON.stringify({ ok: false, error: 'Not found' }), { status: 404, headers: { 'content-type': 'application/json' } });
    }

    if (cfg.coverPage) {
      return new Response(COVER_HTML, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
    }
    return new Response(PANEL_HTML, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
  },
};
`;

  const primaryIp = resolvedCleanIps[0] || displayHost;
  const primaryPort = finalPorts[0] || 443;
  const wsClientPath = `${finalWsPath}?ed=2048`;
  const trClientPath = `${finalTrojanPath}?ed=2048`;

  let vlessNode = null;
  let trojanNode = null;
  if (enableVless !== false) {
    vlessNode = buildNodeFromEditor({
      name: `Sayeban Cloud (${displayHost}) · VLESS`,
      protocol: 'vless',
      host: primaryIp,
      port: primaryPort,
      fragment: { enabled: Boolean(fragmentHint), fallbackDelay: '200ms', recordFragment: false },
      outbound: {
        type: 'vless',
        server: primaryIp,
        server_port: primaryPort,
        uuid: finalUuid,
        transport: { type: 'ws', path: wsClientPath, headers: { Host: displayHost } },
        tls: { enabled: true, server_name: displayHost, alpn: ['http/1.1'], utls: { enabled: true, fingerprint: 'chrome' } },
      },
    });
  }
  if (enableTrojan !== false) {
    trojanNode = buildNodeFromEditor({
      name: `Sayeban Cloud (${displayHost}) · Trojan`,
      protocol: 'trojan',
      host: primaryIp,
      port: primaryPort,
      fragment: { enabled: Boolean(fragmentHint), fallbackDelay: '200ms', recordFragment: false },
      outbound: {
        type: 'trojan',
        server: primaryIp,
        server_port: primaryPort,
        password: finalTrojanPass,
        transport: { type: 'ws', path: trClientPath, headers: { Host: displayHost } },
        tls: { enabled: true, server_name: displayHost, alpn: ['http/1.1'], utls: { enabled: true, fingerprint: 'chrome' } },
      },
    });
  }

  const allLinks = [];
  for (const ip of resolvedCleanIps) {
    for (const p of finalPorts) {
      if (enableVless !== false) {
        allLinks.push(`vless://${finalUuid}@${ip}:${p}?encryption=none&security=tls&sni=${encodeURIComponent(displayHost)}&fp=chrome&alpn=http%2F1.1&type=ws&host=${encodeURIComponent(displayHost)}&path=${encodeURIComponent(wsClientPath)}#${encodeURIComponent(`Sayeban-${ip}-${p}-VLESS`)}`);
      }
      if (enableTrojan !== false) {
        allLinks.push(`trojan://${encodeURIComponent(finalTrojanPass)}@${ip}:${p}?security=tls&sni=${encodeURIComponent(displayHost)}&fp=chrome&alpn=http%2F1.1&type=ws&host=${encodeURIComponent(displayHost)}&path=${encodeURIComponent(trClientPath)}#${encodeURIComponent(`Sayeban-${ip}-${p}-Trojan`)}`);
      }
    }
  }

  const baseUrl = `https://${displayHost}`;
  const stepsFa = [
    '۱) Account ID و API Token کلودفلیر (با دسترسی Workers Scripts: Edit) را وارد کنید تا با یک کلیک مستقیم روی اکانت شما مستقر شود.',
    '۲) یا اسکریپت کامل را کپی کرده و در dash.cloudflare.com به‌صورت یک Worker جدید Paste و Deploy کنید.',
    '۳) پس از استقرار، پنل اختصاصی سایه‌بان روی مسیر پنل در دسترس است و لینک اشتراک (URI / sing-box / Clash) فوراً آماده استفاده است.',
    '۴) برای ویرایش زنده ProxyIP و IPهای تمیز داخل پنل وب، یک KV Namespace با نام binding برابر SAYEBAN_KV متصل کنید (در حالت بدون KV هم تمام تونل‌ها کامل کار می‌کنند).',
  ];
  const stepsEn = [
    '1) Enter your Cloudflare Account ID and API Token (Workers Scripts: Edit permission) to deploy in one click directly from Sayeban.',
    '2) Or copy the generated ES Module script and paste it into a new Worker on dash.cloudflare.com.',
    '3) After deploy, your branded Sayeban Cloud Panel is live at the panel path with instant URI, sing-box, and Clash subscription endpoints.',
    '4) Optionally bind a KV namespace named SAYEBAN_KV for live editing of ProxyIP and clean IPs right inside the web panel.',
  ];

  return {
    provider: 'cloudflare',
    brand: 'Sayeban Cloud Panel',
    workerName: safeName,
    workerHost: displayHost,
    uuid: finalUuid,
    trojanPassword: finalTrojanPass,
    adminToken: finalAdminToken,
    panelPath: finalPanelPath,
    wsPath: finalWsPath,
    trojanPath: finalTrojanPath,
    subPath: finalSubPath,
    panelUrl: `${baseUrl}${finalPanelPath}`,
    subscriptionUrl: `${baseUrl}${finalSubPath}`,
    subSingboxUrl: `${baseUrl}${finalSubPath}?format=singbox`,
    subClashUrl: `${baseUrl}${finalSubPath}?format=clash`,
    healthUrl: `${baseUrl}/health`,
    cleanIp: primaryIp,
    cleanIps: resolvedCleanIps,
    proxyIp: finalProxyIp,
    relayHost: finalProxyIp,
    ports: finalPorts,
    protocols: defaultConfig.protocols,
    workerScript,
    shareLink: (vlessNode && vlessNode.raw) || (trojanNode && trojanNode.raw) || '',
    trojanShareLink: (trojanNode && trojanNode.raw) || '',
    allLinks,
    node: host ? (vlessNode || trojanNode) : (vlessNode || trojanNode),
    trojanNode: trojanNode || null,
    stepsFa,
    stepsEn,
    guideFa: stepsFa.join(' '),
    guideEn: stepsEn.join(' '),
  };
}

function cfApiRequest({ method = 'GET', apiPath, apiToken, body = null, contentType = 'application/json', timeoutMs = 20000 }) {
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: 'api.cloudflare.com',
      port: 443,
      path: apiPath,
      method,
      headers: {
        Authorization: `Bearer ${apiToken}`,
        'User-Agent': 'Sayeban-Cloud-Deployer/4.0.0',
        ...(body ? { 'Content-Type': contentType, 'Content-Length': Buffer.byteLength(body) } : {}),
      },
      timeout: timeoutMs,
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch {}
        resolve({ status: res.statusCode || 0, ok: res.statusCode >= 200 && res.statusCode < 300, json, text });
      });
    });
    req.on('timeout', () => req.destroy(new Error('Cloudflare API timeout')));
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

function validateCfCredentials({ accountId, apiToken }) {
  const acc = String(accountId || '').trim();
  const tok = String(apiToken || '').trim();
  if (!SAFE_ACCOUNT_ID_RE.test(acc)) {
    throw new Error('Account ID کلودفلیر نامعتبر است (باید رشته هگز ۱۶ تا ۶۴ کاراکتری باشد).');
  }
  if (!tok || tok.length < 20) {
    throw new Error('API Token کلودفلیر وارد نشده یا بیش از حد کوتاه است.');
  }
  return { acc, tok };
}

function buildMultipartWorkerBody({ script, bindings = [], compatibilityDate = '2024-11-01' }) {
  const boundary = `----SayebanCloud${crypto.randomBytes(8).toString('hex')}`;
  const metadata = JSON.stringify({
    main_module: 'worker.js',
    compatibility_date: compatibilityDate,
    bindings,
  });
  const parts = [
    `--${boundary}\r\nContent-Disposition: form-data; name="metadata"; filename="metadata.json"\r\nContent-Type: application/json\r\n\r\n${metadata}\r\n`,
    `--${boundary}\r\nContent-Disposition: form-data; name="worker.js"; filename="worker.js"\r\nContent-Type: application/javascript+module\r\n\r\n${script}\r\n`,
    `--${boundary}--\r\n`,
  ];
  return {
    contentType: `multipart/form-data; boundary=${boundary}`,
    body: Buffer.from(parts.join(''), 'utf8'),
  };
}

async function verifyCloudflareCredentials({ accountId, apiToken, requestFn = cfApiRequest }) {
  const { acc, tok } = validateCfCredentials({ accountId, apiToken });
  const res = await requestFn({
    method: 'GET',
    apiPath: `/client/v4/accounts/${acc}/workers/subdomain`,
    apiToken: tok,
  });
  if (!res.ok) {
    const msg = (res.json && res.json.errors && res.json.errors[0] && res.json.errors[0].message) || `HTTP ${res.status}`;
    throw new Error(`تایید دسترسی کلودفلیر ناموفق بود: ${msg}`);
  }
  const subdomain = (res.json && res.json.result && res.json.result.subdomain) || '';
  return { ok: true, accountId: acc, subdomain };
}

async function ensureSayebanKvNamespace({ accountId, apiToken, workerName, requestFn = cfApiRequest }) {
  const title = `${workerName}-sayeban-kv`;
  const listRes = await requestFn({
    method: 'GET',
    apiPath: `/client/v4/accounts/${accountId}/storage/kv/namespaces?per_page=100`,
    apiToken,
  });
  if (listRes.ok && listRes.json && Array.isArray(listRes.json.result)) {
    const found = listRes.json.result.find((ns) => ns && ns.title === title);
    if (found && found.id) return { id: found.id, title, created: false };
  }
  const createRes = await requestFn({
    method: 'POST',
    apiPath: `/client/v4/accounts/${accountId}/storage/kv/namespaces`,
    apiToken,
    body: JSON.stringify({ title }),
  });
  if (createRes.ok && createRes.json && createRes.json.result && createRes.json.result.id) {
    return { id: createRes.json.result.id, title, created: true };
  }
  return null;
}

async function deployWorkerToCloudflare({
  accountId,
  apiToken,
  workerName = 'sayeban-cloud-edge',
  bundleOpts = {},
  scriptOverride = '',
  enableKv = true,
  enableWorkersDev = true,
  requestFn = cfApiRequest,
} = {}) {
  const { acc, tok } = validateCfCredentials({ accountId, apiToken });
  const name = String(workerName || 'sayeban-cloud-edge').trim().toLowerCase();
  if (!SAFE_WORKER_NAME_RE.test(name)) {
    throw new Error('نام Worker باید فقط شامل حروف کوچک انگلیسی، عدد و خط تیره باشد.');
  }

  let subdomain = '';
  try {
    const subRes = await requestFn({
      method: 'GET',
      apiPath: `/client/v4/accounts/${acc}/workers/subdomain`,
      apiToken: tok,
    });
    if (subRes.ok && subRes.json && subRes.json.result && subRes.json.result.subdomain) {
      subdomain = String(subRes.json.result.subdomain).trim();
    }
  } catch {}

  const inferredHost = bundleOpts.workerHost || (subdomain ? `${name}.${subdomain}.workers.dev` : `${name}.workers.dev`);
  const bundle = generateSayebanCloudPanelBundle({
    ...bundleOpts,
    workerName: name,
    workerHost: inferredHost,
  });

  const bindings = [];
  let kvInfo = null;
  if (enableKv) {
    try {
      kvInfo = await ensureSayebanKvNamespace({ accountId: acc, apiToken: tok, workerName: name, requestFn });
      if (kvInfo && kvInfo.id) {
        bindings.push({ type: 'kv_namespace', name: 'SAYEBAN_KV', namespace_id: kvInfo.id });
      }
    } catch {}
  }

  const mp = buildMultipartWorkerBody({
    script: scriptOverride || bundle.workerScript,
    bindings,
  });
  const upload = await requestFn({
    method: 'PUT',
    apiPath: `/client/v4/accounts/${acc}/workers/scripts/${name}`,
    apiToken: tok,
    body: mp.body,
    contentType: mp.contentType,
  });
  if (!upload.ok || (upload.json && upload.json.success === false)) {
    const errMsg = (upload.json && upload.json.errors && upload.json.errors[0] && upload.json.errors[0].message) || `HTTP ${upload.status}`;
    throw new Error(`استقرار Worker روی کلودفلیر ناموفق بود: ${errMsg}`);
  }

  let workersDevEnabled = false;
  if (enableWorkersDev) {
    try {
      const pubRes = await requestFn({
        method: 'POST',
        apiPath: `/client/v4/accounts/${acc}/workers/scripts/${name}/subdomain`,
        apiToken: tok,
        body: JSON.stringify({ enabled: true }),
      });
      workersDevEnabled = Boolean(pubRes.ok);
    } catch {}
  }

  return {
    ok: true,
    deployed: true,
    workerName: name,
    subdomain,
    kvBound: Boolean(kvInfo && kvInfo.id),
    kvNamespaceId: kvInfo ? kvInfo.id : null,
    workersDevEnabled,
    ...bundle,
  };
}

module.exports = {
  CLOUDFLARE_TLS_PORTS,
  THEME_ACCENTS,
  generateSayebanCloudPanelBundle,
  buildMultipartWorkerBody,
  verifyCloudflareCredentials,
  deployWorkerToCloudflare,
};
