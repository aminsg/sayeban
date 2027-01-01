'use strict';

const crypto = require('crypto');
const https = require('https');
const { buildNodeFromEditor } = require('./serializer');
const { safeFetch } = require('./security/url-validator');

const SAFE_WORKER_NAME_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const SAFE_ACCOUNT_ID_RE = /^[a-f0-9]{16,64}$/i;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE_HOST_RE = /^[a-zA-Z0-9._:-]{1,253}$/;
const SAFE_PATH_RE = /^\/[a-zA-Z0-9._\-/]{1,64}$/;

const CLOUDFLARE_TLS_PORTS = [443, 2053, 2083, 2087, 2096, 8443];
const UTLS_FINGERPRINTS = ['chrome', 'firefox', 'safari', 'ios', 'edge', 'random'];
const ALPN_OPTIONS = ['http/1.1', 'h2,http/1.1', 'h3'];
const FRAGMENT_PRESETS = {
  balanced: { packets: 'tlshello', length: '100-200', interval: '10-20' },
  aggressive: { packets: '1-3', length: '10-30', interval: '5-15' },
  stealth: { packets: 'tlshello', length: '20-50', interval: '10-25' },
};

// All 28 Sayeban architectural theme palettes synchronized with Web & Android
const THEME_ACCENTS = {
  'midnight-teal': { bg: '#050810', card: '#0d1526', accent: '#2dd4bf', text: '#eef4ff', muted: '#94a3b8' },
  'obsidian-violet': { bg: '#070511', card: '#141028', accent: '#a78bfa', text: '#f3f0ff', muted: '#a5b4fc' },
  'emerald-cyber': { bg: '#030b08', card: '#0b241a', accent: '#10b981', text: '#ecfdf5', muted: '#6ee7b7' },
  'amber-carbon': { bg: '#0d0a07', card: '#221a12', accent: '#f59e0b', text: '#fef3c7', muted: '#d6d3d1' },
  'daylight-crisp': { bg: '#f1f5f9', card: '#ffffff', accent: '#0d9488', text: '#0f172a', muted: '#475569' },
  'aero-glass': { bg: '#071324', card: '#0f223d', accent: '#38bdf8', text: '#f0f9ff', muted: '#93c5fd' },
  'paper-editorial': { bg: '#f7f3eb', card: '#fffdf9', accent: '#b45309', text: '#1c1917', muted: '#78716c' },
  'bento-brutal': { bg: '#fef08a', card: '#ffffff', accent: '#18181b', text: '#09090b', muted: '#52525b' },
  'hud-command': { bg: '#02070d', card: '#071826', accent: '#22d3ee', text: '#ecfeff', muted: '#67e8f9' },
  'nordic-soft': { bg: '#e5e9f0', card: '#eceff4', accent: '#5e81ac', text: '#2e3440', muted: '#4c566a' },
  'synthwave-grid': { bg: '#130722', card: '#240f3f', accent: '#f472b6', text: '#fdf2f8', muted: '#d8b4fe' },
  'matrix-mono': { bg: '#010802', card: '#061809', accent: '#22c55e', text: '#dcfce7', muted: '#86efac' },
  'swiss-bauhaus': { bg: '#f4f4f0', card: '#ffffff', accent: '#dc2626', text: '#111111', muted: '#525252' },
  'royal-obsidian': { bg: '#080706', card: '#1c1813', accent: '#d4af37', text: '#fafaf9', muted: '#d6d3d1' },
  'oceanic-depth': { bg: '#03121c', card: '#072436', accent: '#06b6d4', text: '#ecfeff', muted: '#7dd3fc' },
  'solarized-warm': { bg: '#fdf6e3', card: '#eee8d5', accent: '#268bd2', text: '#073642', muted: '#586e75' },
  'sakura-mist': { bg: '#fff5f7', card: '#ffffff', accent: '#ec4899', text: '#4a1d34', muted: '#9d4edd' },
  'blueprint-cad': { bg: '#0a2540', card: '#103457', accent: '#7dd3fc', text: '#f0f9ff', muted: '#bae6fd' },
  'clay-neumorph': { bg: '#e8ecf3', card: '#f1f4f9', accent: '#6366f1', text: '#1e293b', muted: '#64748b' },
  'stealth-oled': { bg: '#000000', card: '#0c0c0e', accent: '#e4e4e7', text: '#fafafa', muted: '#a1a1aa' },
  'crimson-ops': { bg: '#100406', card: '#220b10', accent: '#f43f5e', text: '#fff1f2', muted: '#fda4af' },
  'aurora-jade': { bg: '#04120e', card: '#0b2921', accent: '#34d399', text: '#ecfdf5', muted: '#99f6e4' },
  'desert-mirage': { bg: '#1a1109', card: '#2d1d10', accent: '#fb923c', text: '#fff7ed', muted: '#fdba74' },
  'arctic-frost': { bg: '#edf5fb', card: '#ffffff', accent: '#0284c7', text: '#0c4a6e', muted: '#475569' },
  'vapor-sunset': { bg: '#16091f', card: '#281238', accent: '#fb7185', text: '#fff1f2', muted: '#f0abfc' },
  'graphite-pro': { bg: '#111317', card: '#1b1f26', accent: '#60a5fa', text: '#f8fafc', muted: '#94a3b8' },
  'forest-sage': { bg: '#09120d', card: '#13241a', accent: '#84cc16', text: '#f7fee7', muted: '#bef264' },
  'cobalt-neon': { bg: '#04091e', card: '#0a163b', accent: '#3b82f6', text: '#eff6ff', muted: '#93c5fd' },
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

function sanitizeHostList(input, fallbackList = [], max = 24) {
  const arr = Array.isArray(input)
    ? input
    : String(input || '').split(/[\s,;]+/);
  const cleaned = arr
    .map((x) => sanitizeHost(x, ''))
    .filter(Boolean)
    .slice(0, max);
  if (!cleaned.length && fallbackList.length) return fallbackList.slice(0, max);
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
  const themesJson = JSON.stringify(THEME_ACCENTS);

  return `<!doctype html>
<html lang="${isFa ? 'fa' : 'en'}" dir="${isFa ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<style>
:root{--bg:${th.bg};--card:${th.card};--acc:${th.accent};--txt:${th.text};--mut:${th.muted};--brd:rgba(148,163,184,.22);--ok:#22c55e;--warn:#f59e0b;--err:#ef4444}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;font-family:system-ui,-apple-system,Segoe UI,Tahoma,sans-serif;background:radial-gradient(circle at 12% 0%,color-mix(in srgb,var(--acc) 18%,transparent),transparent 42%),radial-gradient(circle at 88% 92%,rgba(56,189,248,.12),transparent 40%),var(--bg);color:var(--txt);padding:16px}
.wrap{max-width:1120px;margin:0 auto;display:flex;flex-direction:column;gap:14px}
.hdr{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;background:var(--card);border:1px solid var(--brd);border-radius:18px;padding:14px 18px;backdrop-filter:blur(12px)}
.brand{display:flex;align-items:center;gap:12px}
.logo{width:42px;height:42px;border-radius:13px;background:linear-gradient(135deg,var(--acc),#38bdf8);display:grid;place-items:center;color:#041016;font-weight:900;font-size:20px;box-shadow:0 6px 20px rgba(0,0,0,.25)}
.tabs{display:flex;gap:6px;flex-wrap:wrap;padding:6px;border-radius:14px;background:var(--card);border:1px solid var(--brd)}
.tab{cursor:pointer;border:0;background:transparent;color:var(--mut);padding:8px 14px;border-radius:10px;font-size:12.5px;font-weight:600;transition:.16s}
.tab.active{background:var(--acc);color:#041016}
.panel{display:none;flex-direction:column;gap:12px}
.panel.active{display:flex}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px}
.card{background:var(--card);border:1px solid var(--brd);border-radius:16px;padding:16px;display:flex;flex-direction:column;gap:10px}
.stat-v{font-size:22px;font-weight:800;letter-spacing:-.02em;color:var(--acc)}
.card h3{margin:0;font-size:14px;display:flex;align-items:center;justify-content:space-between;gap:8px}
.mut{color:var(--mut);font-size:12px;margin:0}
.btn{cursor:pointer;border:1px solid var(--brd);background:rgba(148,163,184,.1);color:var(--txt);border-radius:10px;padding:8px 12px;font-size:12px;font-weight:600;transition:.15s}
.btn:hover{border-color:var(--acc)}
.btn.p{background:var(--acc);color:#041016;border-color:transparent}
.btn.d{color:var(--err);border-color:rgba(239,68,68,.35)}
.btn.sm{padding:5px 9px;font-size:11px}
.inp,select,textarea{width:100%;padding:8px 10px;border-radius:10px;border:1px solid var(--brd);background:rgba(0,0,0,.22);color:var(--txt);font-size:12px}
.inp.ltr,textarea.ltr{direction:ltr;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
.badge{display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:9px;font-size:11px;font-weight:700;border:1px solid var(--brd);color:var(--acc)}
.badge.ok{color:var(--ok);border-color:rgba(34,197,94,.4)}
.badge.err{color:var(--err);border-color:rgba(239,68,68,.4)}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.lbl{display:flex;flex-direction:column;gap:4px;font-size:11.5px;color:var(--mut)}
pre{margin:0;padding:12px;border-radius:12px;background:rgba(0,0,0,.32);border:1px solid var(--brd);overflow:auto;max-height:290px;font-size:11px;direction:ltr;white-space:pre-wrap;word-break:break-all}
table{width:100%;border-collapse:collapse;font-size:12px}
th,td{padding:8px;border-bottom:1px solid var(--brd);text-align:start;vertical-align:middle}
th{color:var(--mut);font-weight:600;font-size:11px}
.bar{height:6px;border-radius:99px;background:rgba(148,163,184,.2);overflow:hidden;min-width:80px}
.bar>i{display:block;height:100%;background:var(--acc);border-radius:99px}
.ok{color:var(--ok)}.err{color:var(--err)}.warn{color:var(--warn)}
.toast{position:fixed;bottom:16px;inset-inline-end:16px;background:var(--card);border:1px solid var(--acc);color:var(--txt);padding:10px 14px;border-radius:12px;font-size:12px;font-weight:600;box-shadow:0 8px 30px rgba(0,0,0,.4);opacity:0;pointer-events:none;transition:.2s}
.toast.show{opacity:1}
@media(max-width:640px){.hdr{padding:12px}table{display:block;overflow-x:auto}}
</style>
</head>
<body>
<div class="wrap">
  <header class="hdr">
    <div class="brand">
      <div class="logo">S</div>
      <div>
        <strong style="font-size:16px">${title}</strong>
        <p class="mut" id="subttl">پنل ابری حرفه‌ای سایه‌بان · Cloudflare Edge v4.1</p>
      </div>
    </div>
    <div class="row">
      <span class="badge ok" id="colo-badge">EDGE</span>
      <select id="theme-sel" style="width:auto;min-width:130px" title="Theme"></select>
      <button class="btn" id="lang-btn">FA / EN</button>
      <button class="btn p" id="ping-btn">Ping</button>
    </div>
  </header>

  <section class="card" id="auth-bar">
    <div class="row" style="justify-content:space-between">
      <strong style="font-size:13px" id="t-auth">احراز هویت مدیریت (Admin Token)</strong>
      <span class="mut" id="auth-msg"></span>
    </div>
    <div class="row">
      <input class="inp ltr" id="tok" type="password" placeholder="Bearer Admin Token" style="flex:1 1 240px">
      <button class="btn p" id="load-btn">Connect & Load</button>
    </div>
  </section>

  <nav class="tabs" id="nav-tabs">
    <button class="tab active" data-tab="overview" id="tb-ov">نمای کلی</button>
    <button class="tab" data-tab="users" id="tb-us">کاربران و سهمیه</button>
    <button class="tab" data-tab="subs" id="tb-sb">اشتراک‌ها و کانفیگ</button>
    <button class="tab" data-tab="tuning" id="tb-tn">تنظیمات و فرگمنت</button>
    <button class="tab" data-tab="telegram" id="tb-tg">ربات تلگرام</button>
    <button class="tab" data-tab="backup" id="tb-bk">پشتیبان‌گیری</button>
  </nav>

  <!-- Overview -->
  <section class="panel active" id="p-overview">
    <div class="grid">
      <div class="card"><span class="mut" id="k-colo">مرکز داده لبه</span><div class="stat-v" id="v-colo">—</div><span class="mut" id="v-country">—</span></div>
      <div class="card"><span class="mut" id="k-kv">وضعیت ذخیره‌سازی KV</span><div class="stat-v" id="v-kv">—</div><span class="mut" id="v-kv-sub">SAYEBAN_KV</span></div>
      <div class="card"><span class="mut" id="k-users">کاربران فعال</span><div class="stat-v" id="v-users">—</div><span class="mut" id="v-hits">—</span></div>
      <div class="card"><span class="mut" id="k-proto">پروتکل‌ها و پورت‌ها</span><div class="stat-v" id="v-proto" style="font-size:17px">VLESS · Trojan</div><span class="mut" id="v-ports">—</span></div>
    </div>
    <div class="card">
      <h3><span id="k-health">گزارش زنده Edge & Clean IP</span><button class="btn sm" id="probe-ips-btn">Test Clean IPs</button></h3>
      <pre id="health-out">Waiting for /health...</pre>
    </div>
  </section>

  <!-- Users & Quotas -->
  <section class="panel" id="p-users">
    <div class="card">
      <h3 id="u-add-ttl">افزودن کاربر جدید (نیازمند KV)</h3>
      <div class="grid">
        <label class="lbl"><span id="u-lbl-name">نام / برچسب کاربر</span><input class="inp" id="u-name" placeholder="Ali / Phone"></label>
        <label class="lbl"><span id="u-lbl-days">اعتبار (روز، ۰ = نامحدود)</span><input class="inp ltr" id="u-days" type="number" min="0" value="30"></label>
        <label class="lbl"><span id="u-lbl-max">سقف درخواست (۰ = نامحدود)</span><input class="inp ltr" id="u-max" type="number" min="0" value="0"></label>
        <label class="lbl"><span id="u-lbl-note">یادداشت</span><input class="inp" id="u-note" placeholder="optional"></label>
      </div>
      <div class="row">
        <button class="btn p" id="u-create-btn">Create User</button>
        <button class="btn" id="u-refresh-btn">Refresh Users</button>
      </div>
    </div>
    <div class="card">
      <h3 id="u-list-ttl">فهرست کاربران</h3>
      <table>
        <thead><tr><th>User</th><th>Status</th><th>Usage / Quota</th><th>Expires</th><th>Actions</th></tr></thead>
        <tbody id="u-tbody"><tr><td colspan="5" class="mut">Load status with Admin Token first.</td></tr></tbody>
      </table>
    </div>
  </section>

  <!-- Subscriptions -->
  <section class="panel" id="p-subs">
    <div class="card">
      <h3 id="s-ttl">لینک‌های اشتراک پویا</h3>
      <div class="grid2">
        <label class="lbl"><span>URI (v2rayNG / v2rayN / Shadowrocket)</span><div class="row"><input class="inp ltr" id="sub-uri" readonly style="flex:1"><button class="btn sm" data-cp="sub-uri">Copy</button></div></label>
        <label class="lbl"><span>Base64 Subscription</span><div class="row"><input class="inp ltr" id="sub-b64" readonly style="flex:1"><button class="btn sm" data-cp="sub-b64">Copy</button></div></label>
        <label class="lbl"><span>sing-box JSON</span><div class="row"><input class="inp ltr" id="sub-sb" readonly style="flex:1"><button class="btn sm" data-cp="sub-sb">Copy</button></div></label>
        <label class="lbl"><span>Clash / Mihomo YAML</span><div class="row"><input class="inp ltr" id="sub-cl" readonly style="flex:1"><button class="btn sm" data-cp="sub-cl">Copy</button></div></label>
        <label class="lbl"><span>Fragment JSON (Anti-DPI)</span><div class="row"><input class="inp ltr" id="sub-fg" readonly style="flex:1"><button class="btn sm" data-cp="sub-fg">Copy</button></div></label>
        <label class="lbl"><span>WARP WireGuard Template</span><div class="row"><input class="inp ltr" id="sub-wg" readonly style="flex:1"><button class="btn sm" data-cp="sub-wg">Copy</button></div></label>
      </div>
      <div class="row">
        <select id="cfg-fmt" style="width:auto">
          <option value="uri">URI Links</option>
          <option value="singbox">sing-box JSON</option>
          <option value="clash">Clash YAML</option>
          <option value="fragment">Fragment JSON</option>
        </select>
        <button class="btn p" id="nodes-btn">Load Preview</button>
        <button class="btn" id="dl-cfg-btn">Download</button>
      </div>
      <pre id="nodes-out">Click "Load Preview" to inspect generated configs.</pre>
    </div>
  </section>

  <!-- Routing & Fragment Tuning -->
  <section class="panel" id="p-tuning">
    <div class="card">
      <h3 id="tn-ttl">تنظیمات زنده شبکه، فرگمنت و TLS (ذخیره در KV)</h3>
      <div class="grid2">
        <label class="lbl"><span>ProxyIP Fallbacks (comma separated)</span><input class="inp ltr" id="proxy-ips" placeholder="cdn1.example.net, cdn2.example.net"></label>
        <label class="lbl"><span>Clean IP Pool (comma separated, max 24)</span><input class="inp ltr" id="clean-ips" placeholder="104.16.132.229, 172.64.150.1"></label>
        <label class="lbl"><span>uTLS Fingerprint</span><select id="utls-fp"><option>chrome</option><option>firefox</option><option>safari</option><option>ios</option><option>edge</option><option>random</option></select></label>
        <label class="lbl"><span>ALPN</span><select id="alpn-sel"><option>http/1.1</option><option>h2,http/1.1</option><option>h3</option></select></label>
        <label class="lbl"><span>Fragment Packets</span><input class="inp ltr" id="frag-pkt" value="tlshello"></label>
        <label class="lbl"><span>Fragment Length</span><input class="inp ltr" id="frag-len" value="100-200"></label>
        <label class="lbl"><span>Fragment Interval (ms)</span><input class="inp ltr" id="frag-int" value="10-20"></label>
        <label class="lbl"><span>Preferred Edge Region Label</span><input class="inp" id="egress-lbl" placeholder="Auto / EU / US"></label>
      </div>
      <div class="row">
        <label class="mut"><input type="checkbox" id="p-vless" checked> VLESS-WS (0-RTT)</label>
        <label class="mut"><input type="checkbox" id="p-trojan" checked> Trojan-WS (SHA-224)</label>
        <label class="mut"><input type="checkbox" id="p-frag" checked> Fragment Hints</label>
        <label class="mut"><input type="checkbox" id="p-cover" checked> Neutral Cover on /</label>
      </div>
      <div class="row" id="port-boxes"></div>
      <div class="row">
        <button class="btn p" id="save-btn">Save Live Settings (KV)</button>
      </div>
      <pre id="save-out">—</pre>
    </div>
  </section>

  <!-- Telegram Bot -->
  <section class="panel" id="p-telegram">
    <div class="card">
      <h3 id="tg-ttl">یکپارچه‌سازی اختیاری ربات تلگرام (Webhook)</h3>
      <p class="mut" id="tg-desc">با وارد کردن Bot Token و Chat ID ادمین، می‌توانید وضعیت، لیست کاربران و لینک اشتراک را مستقیماً از تلگرام دریافت کنید (/status, /users, /sub, /health).</p>
      <div class="grid2">
        <label class="lbl"><span>Telegram Bot Token</span><input class="inp ltr" id="tg-tok" type="password" placeholder="123456:ABC..."></label>
        <label class="lbl"><span>Admin Chat ID</span><input class="inp ltr" id="tg-chat" placeholder="123456789"></label>
      </div>
      <label class="lbl"><span>Webhook Endpoint</span><div class="row"><input class="inp ltr" id="tg-wh" readonly style="flex:1"><button class="btn sm" data-cp="tg-wh">Copy</button></div></label>
      <div class="row">
        <button class="btn p" id="tg-save-btn">Save & Set Webhook</button>
      </div>
      <pre id="tg-out">—</pre>
    </div>
  </section>

  <!-- Backup -->
  <section class="panel" id="p-backup">
    <div class="card">
      <h3 id="bk-ttl">پشتیبان‌گیری و بازیابی کامل پنل (JSON)</h3>
      <div class="row">
        <button class="btn p" id="bk-export-btn">Export Backup</button>
        <button class="btn" id="bk-dl-btn">Download JSON</button>
        <button class="btn" id="bk-import-btn">Restore Backup</button>
      </div>
      <textarea class="ltr" id="bk-text" rows="10" placeholder='{"config":...,"users":[...]}'></textarea>
    </div>
  </section>
</div>
<div class="toast" id="toast"></div>
<script>
const P=${JSON.stringify(panelPath)};
const S=${JSON.stringify(subPath)};
const THEMES=${themesJson};
const PORTS=[443,2053,2083,2087,2096,8443];
const q=id=>document.getElementById(id);
const toast=m=>{const el=q('toast');el.textContent=m;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),2200);};
const copy=v=>{if(!v)return;navigator.clipboard&&navigator.clipboard.writeText(v).then(()=>toast('Copied!')).catch(()=>{});};
document.querySelectorAll('[data-cp]').forEach(b=>b.onclick=()=>copy(q(b.dataset.cp).value));

// Theme switcher
const ts=q('theme-sel');
Object.keys(THEMES).forEach(k=>{const o=document.createElement('option');o.value=k;o.textContent=k;if(k===${JSON.stringify(themeId in THEME_ACCENTS ? themeId : 'midnight-teal')})o.selected=true;ts.appendChild(o);});
const applyTheme=id=>{const t=THEMES[id];if(!t)return;const r=document.documentElement.style;r.setProperty('--bg',t.bg);r.setProperty('--card',t.card);r.setProperty('--acc',t.accent);r.setProperty('--txt',t.text);r.setProperty('--mut',t.muted);try{localStorage.setItem('sb_cp_th',id);}catch{}};
try{const st=localStorage.getItem('sb_cp_th');if(st&&THEMES[st]){ts.value=st;applyTheme(st);}}catch{}
ts.onchange=()=>applyTheme(ts.value);

// Language
let lang=${JSON.stringify(isFa ? 'fa' : 'en')};
const applyLang=()=>{
  const f=lang==='fa';
  document.documentElement.lang=lang;document.documentElement.dir=f?'rtl':'ltr';
  q('subttl').textContent=f?'پنل ابری حرفه‌ای سایه‌بان · Cloudflare Edge v4.1':'Sayeban Cloud Panel Pro · Cloudflare Edge v4.1';
  q('t-auth').textContent=f?'احراز هویت مدیریت (Admin Token)':'Admin Authentication (Token)';
  q('tb-ov').textContent=f?'نمای کلی':'Overview';
  q('tb-us').textContent=f?'کاربران و سهمیه':'Users & Quotas';
  q('tb-sb').textContent=f?'اشتراک‌ها و کانفیگ':'Subscriptions';
  q('tb-tn').textContent=f?'تنظیمات و فرگمنت':'Routing & Fragment';
  q('tb-tg').textContent=f?'ربات تلگرام':'Telegram Bot';
  q('tb-bk').textContent=f?'پشتیبان‌گیری':'Backup';
  q('k-colo').textContent=f?'مرکز داده لبه':'Edge Colo';
  q('k-kv').textContent=f?'وضعیت ذخیره‌سازی KV':'KV Storage';
  q('k-users').textContent=f?'کاربران فعال':'Active Users';
  q('k-proto').textContent=f?'پروتکل‌ها و پورت‌ها':'Protocols & Ports';
  q('k-health').textContent=f?'گزارش زنده Edge و تست Clean IP':'Live Edge Health & Clean IP Probe';
};
applyLang();
q('lang-btn').onclick=()=>{lang=lang==='fa'?'en':'fa';applyLang();};

// Tabs
document.querySelectorAll('.tab').forEach(btn=>{
  btn.onclick=()=>{
    document.querySelectorAll('.tab').forEach(t=>t.classList.remove('active'));
    document.querySelectorAll('.panel').forEach(p=>p.classList.remove('active'));
    btn.classList.add('active');
    q('p-'+btn.dataset.tab).classList.add('active');
  };
});

// Port checkboxes
const pbox=q('port-boxes');
PORTS.forEach(p=>{const l=document.createElement('label');l.className='mut';l.innerHTML='<input type="checkbox" data-port="'+p+'"> '+p;pbox.appendChild(l);});

// URLs
const base=location.origin;
q('sub-uri').value=base+S;
q('sub-b64').value=base+S+'?b64=1';
q('sub-sb').value=base+S+'?format=singbox';
q('sub-cl').value=base+S+'?format=clash';
q('sub-fg').value=base+S+'?format=fragment';
q('sub-wg').value=base+S+'?format=wireguard';
q('tg-wh').value=base+P+'/tg-webhook';

const hdr=()=>({'content-type':'application/json','authorization':'Bearer '+(q('tok').value||'')});

const loadHealth=async()=>{
  const t0=Date.now();
  const r=await fetch('/health');
  const j=await r.json();
  const rtt=Date.now()-t0;
  q('colo-badge').textContent=(j.colo||'CF')+' · '+rtt+'ms';
  q('v-colo').textContent=j.colo||'CF';
  q('v-country').textContent=(j.country||'')+(j.asn?' · AS'+j.asn:'')+' · '+rtt+'ms';
  q('v-kv').textContent=j.kvBound?'ONLINE':'STATELESS';
  q('v-proto').textContent=[j.protocols?.vless?'VLESS':'',j.protocols?.trojan?'Trojan':''].filter(Boolean).join(' · ')||'None';
  q('v-ports').textContent=(j.ports||[]).join(', ');
  q('health-out').textContent=JSON.stringify(j,null,2);
};
loadHealth().catch(()=>{});
q('ping-btn').onclick=()=>loadHealth().then(()=>toast('Ping updated'));

const renderUsers=users=>{
  const tb=q('u-tbody');
  if(!users||!users.length){tb.innerHTML='<tr><td colspan="5" class="mut">No extra users yet (default owner active).</td></tr>';return;}
  tb.innerHTML='';
  users.forEach(u=>{
    const tr=document.createElement('tr');
    const pct=u.maxHits>0?Math.min(100,Math.round((u.hits||0)*100/u.maxHits)):0;
    const exp=u.expiresAt?new Date(u.expiresAt).toISOString().slice(0,10):'∞';
    const sub=base+S+'?user='+encodeURIComponent(u.id);
    tr.innerHTML='<td><strong>'+u.name.replace(/</g,'&lt;')+'</strong><div class="mut">'+u.id.slice(0,8)+'</div></td>'
      +'<td><span class="badge '+(u.enabled!==false?'ok':'err')+'">'+(u.enabled!==false?'Active':'Off')+'</span></td>'
      +'<td>'+(u.hits||0)+' / '+(u.maxHits>0?u.maxHits:'∞')+(u.maxHits>0?'<div class="bar"><i style="width:'+pct+'%"></i></div>':'')+'</td>'
      +'<td>'+exp+'</td>'
      +'<td><div class="row">'
      +'<button class="btn sm" data-usub="'+sub+'">Sub</button>'
      +'<button class="btn sm" data-utog="'+u.id+'">Toggle</button>'
      +'<button class="btn sm d" data-udel="'+u.id+'">Del</button></div></td>';
    tb.appendChild(tr);
  });
  tb.querySelectorAll('[data-usub]').forEach(b=>b.onclick=()=>copy(b.dataset.usub));
  tb.querySelectorAll('[data-utog]').forEach(b=>b.onclick=async()=>{const r=await fetch(P+'/api/users/toggle',{method:'POST',headers:hdr(),body:JSON.stringify({id:b.dataset.utog})});if(r.ok)loadStatus();else toast('Error');});
  tb.querySelectorAll('[data-udel]').forEach(b=>b.onclick=async()=>{const r=await fetch(P+'/api/users/delete',{method:'POST',headers:hdr(),body:JSON.stringify({id:b.dataset.udel})});if(r.ok)loadStatus();else toast('Error');});
};

const loadStatus=async()=>{
  const r=await fetch(P+'/api/status',{headers:hdr()});
  const j=await r.json();
  q('auth-msg').textContent=r.ok?'Authorized ✓':'Unauthorized';
  q('auth-msg').className='mut '+(r.ok?'ok':'err');
  if(!r.ok)return;
  const c=j.config||{};
  q('v-kv').textContent=j.kvBound?'ONLINE':'STATELESS';
  q('v-users').textContent=String(1+((j.users||[]).filter(u=>u.enabled!==false).length));
  q('v-hits').textContent='Total Hits: '+String(j.totalHits||0);
  q('proxy-ips').value=(c.proxyIps||[]).join(', ');
  q('clean-ips').value=(c.cleanIps||[]).join(', ');
  q('utls-fp').value=c.utlsFp||'chrome';
  q('alpn-sel').value=c.alpn||'http/1.1';
  q('frag-pkt').value=(c.fragment&&c.fragment.packets)||'tlshello';
  q('frag-len').value=(c.fragment&&c.fragment.length)||'100-200';
  q('frag-int').value=(c.fragment&&c.fragment.interval)||'10-20';
  q('egress-lbl').value=c.egressLabel||'';
  q('p-vless').checked=c.protocols?.vless!==false;
  q('p-trojan').checked=c.protocols?.trojan!==false;
  q('p-frag').checked=Boolean(c.fragmentHint);
  q('p-cover').checked=c.coverPage!==false;
  document.querySelectorAll('[data-port]').forEach(cb=>{cb.checked=(c.ports||[443]).includes(Number(cb.dataset.port));});
  renderUsers(j.users||[]);
};
q('load-btn').onclick=loadStatus;
q('u-refresh-btn').onclick=loadStatus;

q('u-create-btn').onclick=async()=>{
  const body={name:q('u-name').value.trim()||'User',days:Number(q('u-days').value||0),maxHits:Number(q('u-max').value||0),note:q('u-note').value.trim()};
  const r=await fetch(P+'/api/users',{method:'POST',headers:hdr(),body:JSON.stringify(body)});
  const j=await r.json();
  if(r.ok){toast('User created!');q('u-name').value='';loadStatus();}else toast(j.error||'Error');
};

q('save-btn').onclick=async()=>{
  const ports=[...document.querySelectorAll('[data-port]:checked')].map(el=>Number(el.dataset.port));
  const body={
    proxyIps:q('proxy-ips').value.split(/[,\\s]+/).filter(Boolean),
    cleanIps:q('clean-ips').value.split(/[,\\s]+/).filter(Boolean),
    ports:ports.length?ports:[443],
    protocols:{vless:q('p-vless').checked,trojan:q('p-trojan').checked},
    utlsFp:q('utls-fp').value,
    alpn:q('alpn-sel').value,
    fragmentHint:q('p-frag').checked,
    coverPage:q('p-cover').checked,
    egressLabel:q('egress-lbl').value.trim(),
    fragment:{packets:q('frag-pkt').value.trim()||'tlshello',length:q('frag-len').value.trim()||'100-200',interval:q('frag-int').value.trim()||'10-20'},
  };
  const r=await fetch(P+'/api/settings',{method:'POST',headers:hdr(),body:JSON.stringify(body)});
  const j=await r.json();
  q('save-out').textContent=JSON.stringify(j,null,2);
  toast(r.ok?'Saved to KV!':(j.error||'Failed'));
};

q('nodes-btn').onclick=async()=>{
  const fmt=q('cfg-fmt').value;
  const r=await fetch(S+'?format='+encodeURIComponent(fmt));
  q('nodes-out').textContent=await r.text();
};
q('dl-cfg-btn').onclick=()=>{
  const fmt=q('cfg-fmt').value;
  const ext=fmt==='clash'?'yaml':(fmt==='uri'?'txt':'json');
  const blob=new Blob([q('nodes-out').textContent],{type:'text/plain'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='sayeban-cloud.'+ext;a.click();
};
q('probe-ips-btn').onclick=async()=>{
  const ips=(q('clean-ips').value||'').split(/[,\\s]+/).filter(Boolean).slice(0,8);
  const res=[];
  for(const ip of ips){
    const t0=Date.now();
    try{await fetch('https://'+ip+'/cdn-cgi/trace',{mode:'no-cors',cache:'no-store'});res.push(ip+' -> '+(Date.now()-t0)+'ms');}
    catch{res.push(ip+' -> err');}
  }
  q('health-out').textContent=res.length?res.join('\\n'):'Add Clean IPs in Routing tab first.';
};
q('tg-save-btn').onclick=async()=>{
  const r=await fetch(P+'/api/telegram',{method:'POST',headers:hdr(),body:JSON.stringify({botToken:q('tg-tok').value.trim(),chatId:q('tg-chat').value.trim(),webhookUrl:q('tg-wh').value})});
  const j=await r.json();q('tg-out').textContent=JSON.stringify(j,null,2);toast(r.ok?'Telegram linked!':(j.error||'Failed'));
};
q('bk-export-btn').onclick=async()=>{
  const r=await fetch(P+'/api/backup',{headers:hdr()});const j=await r.json();q('bk-text').value=JSON.stringify(j,null,2);toast(r.ok?'Exported':'Error');
};
q('bk-dl-btn').onclick=()=>{const b=new Blob([q('bk-text').value],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='sayeban-cloud-backup.json';a.click();};
q('bk-import-btn').onclick=async()=>{
  try{const p=JSON.parse(q('bk-text').value||'{}');const r=await fetch(P+'/api/backup',{method:'POST',headers:hdr(),body:JSON.stringify(p)});const j=await r.json();toast(r.ok?'Restored!':(j.error||'Failed'));if(r.ok)loadStatus();}catch{toast('Invalid JSON');}
};
</script>
</body>
</html>`;
}

/**
 * Generates Sayeban Cloud Panel Pro v4.1 Cloudflare Worker (_worker.js).
 * Dedicated serverless management panel — 100% Sayeban branded:
 * - Multi-protocol WebSocket tunnels: VLESS-WS (0-RTT) & Trojan-WS (SHA-224)
 * - Rotating ProxyIP fallback pool
 * - Multi-user management with expiry & request quotas (when SAYEBAN_KV is bound)
 * - Dynamic subscriptions: URI, Base64, sing-box JSON, Clash/Mihomo YAML, Fragment JSON, WARP template
 * - Optional Telegram Bot Webhook (/status, /users, /sub, /health)
 * - Full 28-theme bilingual FA/EN web admin UI with backup/restore & live IP probe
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
  proxyIps = [],
  relayHost = '',
  themeId = 'midnight-teal',
  enableVless = true,
  enableTrojan = true,
  enableCoverPage = true,
  defaultLang = 'fa',
  ports = [443, 2053, 8443],
  fragmentHint = true,
  fragment = null,
  utlsFp = 'chrome',
  alpn = 'http/1.1',
  egressLabel = '',
  panelTitle = 'Sayeban Cloud Panel',
  backupDomains = [],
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

  const resolvedProxyIps = sanitizeHostList(
    Array.isArray(proxyIps) && proxyIps.length ? proxyIps : (proxyIp || relayHost ? [proxyIp || relayHost] : []),
    [],
    16,
  );
  const finalProxyIp = resolvedProxyIps[0] || '';
  const resolvedCleanIps = sanitizeHostList(
    cleanIps && cleanIps.length ? cleanIps : (cleanIp ? [cleanIp] : []),
    [host || displayHost],
    24,
  );
  const safePorts = (Array.isArray(ports) ? ports : [443, 2053, 8443])
    .map((p) => Number(p))
    .filter((p) => CLOUDFLARE_TLS_PORTS.includes(p));
  const finalPorts = safePorts.length ? Array.from(new Set(safePorts)) : [443];
  const safeFp = UTLS_FINGERPRINTS.includes(utlsFp) ? utlsFp : 'chrome';
  const safeAlpn = ALPN_OPTIONS.includes(alpn) ? alpn : 'http/1.1';
  const safeFrag = {
    packets: (fragment && fragment.packets) || FRAGMENT_PRESETS.balanced.packets,
    length: (fragment && fragment.length) || FRAGMENT_PRESETS.balanced.length,
    interval: (fragment && fragment.interval) || FRAGMENT_PRESETS.balanced.interval,
  };

  const defaultConfig = {
    version: '4.3.0',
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
    proxyIps: resolvedProxyIps,
    cleanIps: resolvedCleanIps,
    ports: finalPorts,
    protocols: {
      vless: enableVless !== false,
      trojan: enableTrojan !== false,
    },
    utlsFp: safeFp,
    alpn: safeAlpn,
    fragmentHint: Boolean(fragmentHint),
    fragment: safeFrag,
    egressLabel: String(egressLabel || '').slice(0, 32),
    coverPage: enableCoverPage !== false,
    backupDomains: sanitizeHostList(Array.isArray(backupDomains) ? backupDomains : [], [], 8),
  };

  const panelHtml = buildWorkerPanelHtml({
    panelName: defaultConfig.panelTitle,
    themeId,
    panelPath: finalPanelPath,
    subPath: finalSubPath,
    defaultLang,
  });

  const workerScript = `// Sayeban Cloud Panel Pro v4.2 — Dedicated Cloudflare Worker Serverless Suite
// Multi-protocol (VLESS-WS 0-RTT & Trojan-WS), rotating ProxyIP pool, multi-user quotas (KV),
// dynamic subscriptions (URI / Base64 / sing-box / Clash / Fragment), optional Telegram webhook.
import { connect } from 'cloudflare:sockets';

const DEFAULT_CFG = ${JSON.stringify(defaultConfig, null, 2)};
const PANEL_HTML = ${JSON.stringify(panelHtml)};
const COVER_HTML = '<!doctype html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Edge Gateway</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#070c16;color:#dbeafe;font-family:system-ui,sans-serif}main{padding:26px 34px;border:1px solid rgba(148,163,184,.2);border-radius:16px;background:#0f172a;text-align:center}p{margin:6px 0 0;color:#94a3b8;font-size:13px}</style></head><body><main><h2 style="margin:0">Gateway Operational</h2><p>All edge services responding normally.</p></main></body></html>';

const HEX = (arr) => [...arr].map((b) => b.toString(16).padStart(2, '0')).join('');
const safeClose = (ws) => { try { ws.close(); } catch {} };

async function sha224Hex(text) {
  // Minimal SHA-224 in pure JS (Cloudflare Workers WebCrypto doesn't expose SHA-224).
  const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  let H=[0xc1059ed8,0x367cd507,0x3070dd17,0xf70e5939,0xffc00b31,0x68581511,0x64f98fa7,0xbefa4fa4];
  const b=new TextEncoder().encode(text);const l=b.length;const pl=((l+9+63)>>6)<<6;const m=new Uint8Array(pl);m.set(b);m[l]=0x80;
  const dv=new DataView(m.buffer);dv.setUint32(pl-4,l*8,false);dv.setUint32(pl-8,Math.floor(l/536870912),false);
  const w=new Uint32Array(64);const r=(x,n)=>(x>>>n)|(x<<(32-n));
  for(let i=0;i<pl;i+=64){
    for(let j=0;j<16;j++)w[j]=dv.getUint32(i+j*4,false);
    for(let j=16;j<64;j++){const s0=r(w[j-15],7)^r(w[j-15],18)^(w[j-15]>>>3);const s1=r(w[j-2],17)^r(w[j-2],19)^(w[j-2]>>>10);w[j]=(w[j-16]+s0+w[j-7]+s1)>>>0;}
    let[a,b0,c,d,e,f,g,h]=H;
    for(let j=0;j<64;j++){const S1=r(e,6)^r(e,11)^r(e,25);const ch=(e&f)^((~e)&g);const t1=(h+S1+ch+K[j]+w[j])>>>0;const S0=r(a,2)^r(a,13)^r(a,22);const maj=(a&b0)^(a&c)^(b0&c);const t2=(S0+maj)>>>0;h=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b0;b0=a;a=(t1+t2)>>>0;}
    H=[(H[0]+a)>>>0,(H[1]+b0)>>>0,(H[2]+c)>>>0,(H[3]+d)>>>0,(H[4]+e)>>>0,(H[5]+f)>>>0,(H[6]+g)>>>0,(H[7]+h)>>>0];
  }
  return H.slice(0,7).map(x=>x.toString(16).padStart(8,'0')).join('');
}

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

async function loadState(env) {
  const cfg = {
    ...DEFAULT_CFG,
    protocols: { ...DEFAULT_CFG.protocols },
    cleanIps: [...DEFAULT_CFG.cleanIps],
    proxyIps: [...(DEFAULT_CFG.proxyIps || (DEFAULT_CFG.proxyIp ? [DEFAULT_CFG.proxyIp] : []))],
    ports: [...DEFAULT_CFG.ports],
    fragment: { ...DEFAULT_CFG.fragment },
  };
  let users = [];
  let tg = null;
  let totalHits = 0;
  if (env && env.UUID) cfg.uuid = String(env.UUID).trim().toLowerCase();
  if (env && env.PROXY_IP) { cfg.proxyIp = String(env.PROXY_IP).trim(); cfg.proxyIps = cfg.proxyIp.split(/[,\\s]+/).filter(Boolean); }
  if (env && env.ADMIN_TOKEN) cfg.adminToken = String(env.ADMIN_TOKEN).trim();
  if (env && env.SAYEBAN_KV) {
    try {
      const saved = await env.SAYEBAN_KV.get('sayeban_cfg', 'json');
      if (saved && typeof saved === 'object') {
        if (Array.isArray(saved.proxyIps)) cfg.proxyIps = saved.proxyIps.slice(0, 16);
        else if (typeof saved.proxyIp === 'string') cfg.proxyIps = saved.proxyIp.split(/[,\\s]+/).filter(Boolean);
        cfg.proxyIp = cfg.proxyIps[0] || '';
        if (Array.isArray(saved.cleanIps) && saved.cleanIps.length) cfg.cleanIps = saved.cleanIps.slice(0, 24);
        if (Array.isArray(saved.ports) && saved.ports.length) cfg.ports = saved.ports.slice(0, 6);
        if (saved.protocols && typeof saved.protocols === 'object') cfg.protocols = { vless: saved.protocols.vless !== false, trojan: saved.protocols.trojan !== false };
        if (typeof saved.utlsFp === 'string') cfg.utlsFp = saved.utlsFp;
        if (typeof saved.alpn === 'string') cfg.alpn = saved.alpn;
        if (typeof saved.fragmentHint === 'boolean') cfg.fragmentHint = saved.fragmentHint;
        if (typeof saved.coverPage === 'boolean') cfg.coverPage = saved.coverPage;
        if (typeof saved.egressLabel === 'string') cfg.egressLabel = saved.egressLabel;
        if (saved.fragment && typeof saved.fragment === 'object') cfg.fragment = { ...cfg.fragment, ...saved.fragment };
      }
      const u = await env.SAYEBAN_KV.get('sayeban_users', 'json');
      if (Array.isArray(u)) users = u;
      tg = await env.SAYEBAN_KV.get('sayeban_tg', 'json');
      totalHits = Number(await env.SAYEBAN_KV.get('sayeban_hits')) || 0;
    } catch {}
  }
  return { cfg, users, tg, totalHits };
}

function isAuthorized(req, cfg) {
  const auth = req.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : (new URL(req.url).searchParams.get('token') || '');
  if (!token || !cfg.adminToken || token.length !== cfg.adminToken.length) return false;
  let diff = 0;
  for (let i = 0; i < token.length; i++) diff |= token.charCodeAt(i) ^ cfg.adminToken.charCodeAt(i);
  return diff === 0;
}

function userAllowed(u) {
  if (!u || u.enabled === false) return false;
  if (u.expiresAt && Date.now() > u.expiresAt) return false;
  if (u.maxHits > 0 && (u.hits || 0) >= u.maxHits) return false;
  return true;
}

function parseVlessHeader(chunk, allowedUuids) {
  if (chunk.byteLength < 24) return null;
  const h = HEX(chunk.subarray(1, 17));
  const id = h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  const match = allowedUuids.find((x) => x.uuid.toLowerCase() === id);
  if (!match) return null;
  const optLen = chunk[17];
  const cmdIdx = 18 + optLen;
  if (cmdIdx + 4 >= chunk.byteLength || chunk[cmdIdx] !== 1) return null;
  let idx = cmdIdx + 1;
  const port = (chunk[idx] << 8) | chunk[idx + 1];
  idx += 2;
  const atyp = chunk[idx++];
  let host = '';
  if (atyp === 1) { if (idx + 4 > chunk.byteLength) return null; host = chunk.subarray(idx, idx + 4).join('.'); idx += 4; }
  else if (atyp === 2) { const len = chunk[idx++]; if (idx + len > chunk.byteLength) return null; host = new TextDecoder().decode(chunk.subarray(idx, idx + len)); idx += len; }
  else if (atyp === 3) { if (idx + 16 > chunk.byteLength) return null; const p = []; for (let i = 0; i < 8; i++) p.push(((chunk[idx + i * 2] << 8) | chunk[idx + i * 2 + 1]).toString(16)); host = p.join(':'); idx += 16; }
  else return null;
  return { ver: chunk[0], host, port, payload: chunk.subarray(idx), userId: match.userId };
}

function parseTrojanHeader(chunk, allowedHashes) {
  if (chunk.byteLength < 62) return null;
  const hash = new TextDecoder().decode(chunk.subarray(0, 56));
  const match = allowedHashes.find((x) => x.hash === hash);
  if (!match || chunk[56] !== 13 || chunk[57] !== 10 || chunk[58] !== 1) return null;
  let idx = 59;
  const atyp = chunk[idx++];
  let host = '';
  if (atyp === 1) { if (idx + 4 > chunk.byteLength) return null; host = chunk.subarray(idx, idx + 4).join('.'); idx += 4; }
  else if (atyp === 3) { const len = chunk[idx++]; if (idx + len > chunk.byteLength) return null; host = new TextDecoder().decode(chunk.subarray(idx, idx + len)); idx += len; }
  else if (atyp === 4) { if (idx + 16 > chunk.byteLength) return null; const p = []; for (let i = 0; i < 8; i++) p.push(((chunk[idx + i * 2] << 8) | chunk[idx + i * 2 + 1]).toString(16)); host = p.join(':'); idx += 16; }
  else return null;
  if (idx + 4 > chunk.byteLength) return null;
  const port = (chunk[idx] << 8) | chunk[idx + 1];
  idx += 4;
  return { host, port, payload: chunk.subarray(idx), userId: match.userId };
}

async function openUpstream(host, port, firstChunk, ws, vlessVer = null, proxyIps = []) {
  const candidates = [host, ...proxyIps.filter((x) => x && x !== host)];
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
        if (!sentHead) { sentHead = true; const head = new Uint8Array(2 + val.byteLength); head[0] = vlessVer; head[1] = 0; head.set(new Uint8Array(val), 2); ws.send(head); }
        else ws.send(val);
      },
      close() { safeClose(ws); },
      abort() { safeClose(ws); },
    }));
    return { sock, gotAny };
  };
  for (let i = 0; i < candidates.length; i++) {
    try {
      const r = await pipe(candidates[i]);
      if (r.gotAny || i === candidates.length - 1) return r.sock;
    } catch {}
  }
  safeClose(ws);
  return null;
}

function buildLinks(cfg, originHost, userOverride = null) {
  const uId = userOverride ? userOverride.uuid : cfg.uuid;
  const tPass = userOverride ? userOverride.trojanPass : cfg.trojanPass;
  const tagPrefix = userOverride ? ('Sayeban-' + userOverride.name.replace(/[^a-zA-Z0-9-]/g, '')) : ('Sayeban' + (cfg.egressLabel ? '-' + cfg.egressLabel.replace(/[^a-zA-Z0-9-]/g, '') : ''));
  const fp = cfg.utlsFp || 'chrome';
  const alpnList = (cfg.alpn || 'http/1.1').split(',').map((s) => s.trim()).filter(Boolean);
  const alpnEnc = encodeURIComponent(cfg.alpn || 'http/1.1');
  const links = [], outbounds = [], clashProxies = [], fragmentConfigs = [];
  const wsClientPath = cfg.wsPath + '?ed=2048';
  const trClientPath = cfg.trojanPath + '?ed=2048';
  const targets = cfg.cleanIps.length ? cfg.cleanIps : [originHost];
  const sniHosts = Array.from(new Set([originHost, ...(Array.isArray(cfg.backupDomains) ? cfg.backupDomains.filter(Boolean) : [])]));
  for (const sniHost of sniHosts) {
   for (const addr of targets) {
    for (const port of cfg.ports) {
      const relayTag = sniHost === originHost ? '' : '-R';
      const label = tagPrefix + relayTag + '-' + addr.replace(/[^a-zA-Z0-9.-]/g, '') + '-' + port;
      if (cfg.protocols.vless) {
        const uri = 'vless://' + uId + '@' + addr + ':' + port
          + '?encryption=none&security=tls&sni=' + encodeURIComponent(sniHost)
          + '&fp=' + encodeURIComponent(fp) + '&alpn=' + alpnEnc
          + '&type=ws&host=' + encodeURIComponent(sniHost)
          + '&path=' + encodeURIComponent(wsClientPath) + '#' + encodeURIComponent(label + '-VLESS');
        links.push(uri);
        outbounds.push({
          type: 'vless', tag: label + '-VLESS', server: addr, server_port: port, uuid: uId,
          tls: { enabled: true, server_name: sniHost, alpn: alpnList, utls: { enabled: true, fingerprint: fp } },
          transport: { type: 'ws', path: wsClientPath, headers: { Host: sniHost } },
        });
        clashProxies.push({
          name: label + '-VLESS', type: 'vless', server: addr, port, uuid: uId, tls: true,
          servername: sniHost, 'client-fingerprint': fp, alpn: alpnList, network: 'ws',
          'ws-opts': { path: wsClientPath, headers: { Host: sniHost } },
        });
        fragmentConfigs.push({
          remarks: label + '-VLESS-Frag',
          outbounds: [
            { tag: 'proxy', protocol: 'vless', settings: { vnext: [{ address: addr, port, users: [{ id: uId, encryption: 'none' }] }] },
              streamSettings: { network: 'ws', security: 'tls', tlsSettings: { serverName: sniHost, alpn: alpnList, fingerprint: fp }, wsSettings: { path: wsClientPath, headers: { Host: sniHost } }, sockopt: { dialerProxy: 'fragment' } } },
            { tag: 'fragment', protocol: 'freedom', settings: { fragment: cfg.fragment || { packets: 'tlshello', length: '100-200', interval: '10-20' } } },
          ],
        });
      }
      if (cfg.protocols.trojan) {
        const uri = 'trojan://' + encodeURIComponent(tPass) + '@' + addr + ':' + port
          + '?security=tls&sni=' + encodeURIComponent(sniHost)
          + '&fp=' + encodeURIComponent(fp) + '&alpn=' + alpnEnc
          + '&type=ws&host=' + encodeURIComponent(sniHost)
          + '&path=' + encodeURIComponent(trClientPath) + '#' + encodeURIComponent(label + '-Trojan');
        links.push(uri);
        outbounds.push({
          type: 'trojan', tag: label + '-Trojan', server: addr, server_port: port, password: tPass,
          tls: { enabled: true, server_name: sniHost, alpn: alpnList, utls: { enabled: true, fingerprint: fp } },
          transport: { type: 'ws', path: trClientPath, headers: { Host: sniHost } },
        });
        clashProxies.push({
          name: label + '-Trojan', type: 'trojan', server: addr, port, password: tPass,
          sni: sniHost, 'client-fingerprint': fp, alpn: alpnList, network: 'ws',
          'ws-opts': { path: trClientPath, headers: { Host: sniHost } },
        });
      }
    }
   }
  }
  return { links, outbounds, clashProxies, fragmentConfigs };
}

async function trackHit(env, ctx, state, userId) {
  if (!env || !env.SAYEBAN_KV) return;
  const work = async () => {
    try {
      await env.SAYEBAN_KV.put('sayeban_hits', String((state.totalHits || 0) + 1));
      if (userId) {
        const next = state.users.map((u) => u.id === userId ? { ...u, hits: (u.hits || 0) + 1, lastSeen: Date.now() } : u);
        await env.SAYEBAN_KV.put('sayeban_users', JSON.stringify(next));
      }
    } catch {}
  };
  if (ctx && ctx.waitUntil) ctx.waitUntil(work()); else await work();
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const state = await loadState(env);
    const { cfg, users, tg, totalHits } = state;
    const up = (req.headers.get('upgrade') || '').toLowerCase();

    if (url.pathname === '/health') {
      const cf = req.cf || {};
      return new Response(JSON.stringify({
        ok: true,
        version: cfg.version,
        service: 'sayeban-cloud-panel',
        colo: cf.colo || 'CF',
        country: cf.country || '',
        asn: cf.asn || '',
        kvBound: Boolean(env && env.SAYEBAN_KV),
        protocols: cfg.protocols,
        ports: cfg.ports,
        usersCount: 1 + users.filter((u) => u.enabled !== false).length,
        totalHits,
        ts: Date.now(),
      }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
    }

    if (up === 'websocket' && ((cfg.protocols.vless && url.pathname === cfg.wsPath) || (cfg.protocols.trojan && url.pathname === cfg.trojanPath))) {
      const isTrojan = url.pathname === cfg.trojanPath;
      const pair = new WebSocketPair();
      const cli = pair[0], srv = pair[1];
      srv.accept();
      const activeUsers = users.filter(userAllowed);
      const allowedUuids = [{ userId: null, uuid: cfg.uuid }, ...activeUsers.map((u) => ({ userId: u.id, uuid: u.uuid }))];
      const allowedHashes = [{ userId: null, hash: cfg.trojanHash }, ...activeUsers.map((u) => ({ userId: u.id, hash: u.trojanHash }))];
      const early = decodeBase64Url(req.headers.get('sec-websocket-protocol') || '');
      let sock = null, ready = false, chain = Promise.resolve();
      const handle = async (data) => {
        const buf = new Uint8Array(data);
        if (ready && sock) { const w = sock.writable.getWriter(); await w.write(buf); w.releaseLock(); return; }
        const meta = isTrojan ? parseTrojanHeader(buf, allowedHashes) : parseVlessHeader(buf, allowedUuids);
        if (!meta) { safeClose(srv); return; }
        ready = true;
        trackHit(env, ctx, state, meta.userId);
        sock = await openUpstream(meta.host, meta.port, meta.payload, srv, isTrojan ? null : meta.ver, cfg.proxyIps || []);
      };
      if (early && early.byteLength) chain = chain.then(() => handle(early));
      srv.addEventListener('message', (ev) => { chain = chain.then(() => handle(ev.data)).catch(() => safeClose(srv)); });
      srv.addEventListener('close', () => { try { sock && sock.close(); } catch {} });
      srv.addEventListener('error', () => safeClose(srv));
      return new Response(null, { status: 101, webSocket: cli });
    }

    if (url.pathname === cfg.subPath) {
      const uid = url.searchParams.get('user');
      let userOverride = null;
      if (uid) {
        const found = users.find((u) => u.id === uid);
        if (!found || !userAllowed(found)) return new Response('Subscription disabled or expired', { status: 403 });
        userOverride = found;
      }
      const fmt = (url.searchParams.get('format') || 'uri').toLowerCase();
      const built = buildLinks(cfg, url.hostname, userOverride);
      if (fmt === 'singbox') {
        const sb = {
          log: { level: 'warn' },
          outbounds: [
            { type: 'selector', tag: 'select', outbounds: built.outbounds.map((o) => o.tag) },
            ...built.outbounds,
            { type: 'direct', tag: 'direct' },
          ],
        };
        return new Response(JSON.stringify(sb, null, 2), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
      }
      if (fmt === 'clash') {
        const yaml = 'proxies:\\n' + built.clashProxies.map((p) => '  - ' + JSON.stringify(p)).join('\\n');
        return new Response(yaml, { headers: { 'content-type': 'text/yaml; charset=utf-8', 'cache-control': 'no-store' } });
      }
      if (fmt === 'fragment') {
        return new Response(JSON.stringify(built.fragmentConfigs, null, 2), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
      }
      if (fmt === 'wireguard') {
        const wg = '[Interface]\\nPrivateKey = REPLACE_WITH_WARP_KEY\\nAddress = 172.16.0.2/32\\nDNS = 1.1.1.1\\nMTU = 1280\\n\\n[Peer]\\nPublicKey = bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=\\nEndpoint = engage.cloudflareclient.com:2408\\nAllowedIPs = 0.0.0.0/0, ::/0\\n';
        return new Response(wg, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
      }
      const raw = built.links.join('\\n');
      return new Response(url.searchParams.get('b64') === '1' ? btoa(raw) : raw, {
        headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
      });
    }

    if (url.pathname === cfg.panelPath + '/tg-webhook' && req.method === 'POST') {
      if (!tg || !tg.botToken || !tg.chatId) return new Response('disabled', { status: 200 });
      const upd = await req.json().catch(() => ({}));
      const msg = upd.message || {};
      const chatId = String((msg.chat && msg.chat.id) || '');
      if (chatId !== String(tg.chatId)) return new Response('ignored', { status: 200 });
      const text = String(msg.text || '').trim();
      let reply = 'Sayeban Cloud Panel Pro v4.2\\n/status · /users · /sub · /health';
      if (text.startsWith('/status') || text.startsWith('/health')) reply = 'Edge: ' + ((req.cf && req.cf.colo) || 'CF') + '\\nHits: ' + totalHits + '\\nUsers: ' + (1 + users.filter((u) => u.enabled !== false).length);
      else if (text.startsWith('/users')) reply = users.length ? users.map((u) => (u.enabled !== false ? '✅ ' : '⏸ ') + u.name + ' (' + (u.hits || 0) + ')').join('\\n') : 'No extra users.';
      else if (text.startsWith('/sub')) reply = 'https://' + url.hostname + cfg.subPath;
      await fetch('https://api.telegram.org/bot' + tg.botToken + '/sendMessage', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text: reply }),
      }).catch(() => {});
      return new Response('ok', { status: 200 });
    }

    if (url.pathname === cfg.panelPath || url.pathname === cfg.panelPath + '/') {
      return new Response(PANEL_HTML, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
    }

    if (url.pathname.startsWith(cfg.panelPath + '/api/')) {
      if (!isAuthorized(req, cfg)) return new Response(JSON.stringify({ ok: false, error: 'Unauthorized' }), { status: 401, headers: { 'content-type': 'application/json' } });
      const ep = url.pathname.slice(cfg.panelPath.length + 5);
      const hasKv = Boolean(env && env.SAYEBAN_KV);
      const jsonRes = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

      if (ep === 'status' && req.method === 'GET') {
        return jsonRes({ ok: true, kvBound: hasKv, totalHits, users: users.map(({ trojanHash, ...rest }) => rest), config: { proxyIp: cfg.proxyIp, proxyIps: cfg.proxyIps, cleanIps: cfg.cleanIps, ports: cfg.ports, protocols: cfg.protocols, utlsFp: cfg.utlsFp, alpn: cfg.alpn, fragmentHint: cfg.fragmentHint, fragment: cfg.fragment, coverPage: cfg.coverPage, egressLabel: cfg.egressLabel } });
      }
      if (ep === 'nodes' && req.method === 'GET') return jsonRes({ ok: true, ...buildLinks(cfg, url.hostname) });
      if (ep === 'settings' && req.method === 'POST') {
        if (!hasKv) return jsonRes({ ok: false, error: 'Bind SAYEBAN_KV namespace to persist live edits.' }, 400);
        const body = await req.json().catch(() => ({}));
        const nextProxyIps = Array.isArray(body.proxyIps) ? body.proxyIps.map((x) => String(x).trim()).filter(Boolean).slice(0, 16) : (typeof body.proxyIp === 'string' ? body.proxyIp.split(/[,\\s]+/).filter(Boolean).slice(0, 16) : cfg.proxyIps);
        const next = {
          proxyIp: nextProxyIps[0] || '',
          proxyIps: nextProxyIps,
          cleanIps: Array.isArray(body.cleanIps) ? body.cleanIps.map((x) => String(x).trim()).filter(Boolean).slice(0, 24) : cfg.cleanIps,
          ports: Array.isArray(body.ports) ? body.ports.map(Number).filter((p) => [443,2053,2083,2087,2096,8443].includes(p)) : cfg.ports,
          protocols: body.protocols && typeof body.protocols === 'object' ? { vless: body.protocols.vless !== false, trojan: body.protocols.trojan !== false } : cfg.protocols,
          utlsFp: typeof body.utlsFp === 'string' ? body.utlsFp : cfg.utlsFp,
          alpn: typeof body.alpn === 'string' ? body.alpn : cfg.alpn,
          fragmentHint: typeof body.fragmentHint === 'boolean' ? body.fragmentHint : cfg.fragmentHint,
          coverPage: typeof body.coverPage === 'boolean' ? body.coverPage : cfg.coverPage,
          egressLabel: typeof body.egressLabel === 'string' ? body.egressLabel.slice(0, 32) : cfg.egressLabel,
          fragment: body.fragment && typeof body.fragment === 'object' ? { packets: String(body.fragment.packets || 'tlshello'), length: String(body.fragment.length || '100-200'), interval: String(body.fragment.interval || '10-20') } : cfg.fragment,
        };
        if (!next.ports.length) next.ports = [443];
        await env.SAYEBAN_KV.put('sayeban_cfg', JSON.stringify(next));
        return jsonRes({ ok: true, config: next });
      }
      if (ep === 'users' && req.method === 'POST') {
        if (!hasKv) return jsonRes({ ok: false, error: 'Bind SAYEBAN_KV to manage multi-user quotas.' }, 400);
        const body = await req.json().catch(() => ({}));
        const tPass = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
        const u = { id: crypto.randomUUID().slice(0, 12), name: String(body.name || 'User').slice(0, 40), uuid: crypto.randomUUID(), trojanPass: tPass, trojanHash: await sha224Hex(tPass), enabled: true, maxHits: Math.max(0, Number(body.maxHits || 0)), hits: 0, expiresAt: Number(body.days || 0) > 0 ? Date.now() + Number(body.days) * 86400000 : 0, note: String(body.note || '').slice(0, 120), createdAt: Date.now() };
        const next = [...users, u];
        await env.SAYEBAN_KV.put('sayeban_users', JSON.stringify(next));
        return jsonRes({ ok: true, user: { ...u, trojanHash: undefined } });
      }
      if (ep === 'users/toggle' && req.method === 'POST') {
        if (!hasKv) return jsonRes({ ok: false, error: 'KV required' }, 400);
        const { id } = await req.json().catch(() => ({}));
        const next = users.map((u) => u.id === id ? { ...u, enabled: u.enabled === false } : u);
        await env.SAYEBAN_KV.put('sayeban_users', JSON.stringify(next));
        return jsonRes({ ok: true });
      }
      if (ep === 'users/delete' && req.method === 'POST') {
        if (!hasKv) return jsonRes({ ok: false, error: 'KV required' }, 400);
        const { id } = await req.json().catch(() => ({}));
        const next = users.filter((u) => u.id !== id);
        await env.SAYEBAN_KV.put('sayeban_users', JSON.stringify(next));
        return jsonRes({ ok: true });
      }
      if (ep === 'telegram' && req.method === 'POST') {
        if (!hasKv) return jsonRes({ ok: false, error: 'KV required' }, 400);
        const body = await req.json().catch(() => ({}));
        const botToken = String(body.botToken || '').trim();
        const chatId = String(body.chatId || '').trim();
        const wh = String(body.webhookUrl || ('https://' + url.hostname + cfg.panelPath + '/tg-webhook')).trim();
        await env.SAYEBAN_KV.put('sayeban_tg', JSON.stringify({ botToken, chatId }));
        let webhookResult = null;
        if (botToken) {
          webhookResult = await fetch('https://api.telegram.org/bot' + botToken + '/setWebhook?url=' + encodeURIComponent(wh)).then((r) => r.json()).catch((e) => ({ ok: false, description: String(e) }));
        }
        return jsonRes({ ok: true, webhookResult });
      }
      if (ep === 'backup' && req.method === 'GET') {
        return jsonRes({ ok: true, version: cfg.version, config: cfg, users, totalHits });
      }
      if (ep === 'backup' && req.method === 'POST') {
        if (!hasKv) return jsonRes({ ok: false, error: 'KV required' }, 400);
        const body = await req.json().catch(() => ({}));
        if (body.config && typeof body.config === 'object') await env.SAYEBAN_KV.put('sayeban_cfg', JSON.stringify(body.config));
        if (Array.isArray(body.users)) await env.SAYEBAN_KV.put('sayeban_users', JSON.stringify(body.users));
        return jsonRes({ ok: true });
      }
      return jsonRes({ ok: false, error: 'Not found' }, 404);
    }

    return new Response(cfg.coverPage ? COVER_HTML : PANEL_HTML, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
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
        tls: { enabled: true, server_name: displayHost, alpn: safeAlpn.split(','), utls: { enabled: true, fingerprint: safeFp } },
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
        tls: { enabled: true, server_name: displayHost, alpn: safeAlpn.split(','), utls: { enabled: true, fingerprint: safeFp } },
      },
    });
  }

  const allLinks = [];
  for (const ip of resolvedCleanIps) {
    for (const p of finalPorts) {
      if (enableVless !== false) {
        allLinks.push(`vless://${finalUuid}@${ip}:${p}?encryption=none&security=tls&sni=${encodeURIComponent(displayHost)}&fp=${encodeURIComponent(safeFp)}&alpn=${encodeURIComponent(safeAlpn)}&type=ws&host=${encodeURIComponent(displayHost)}&path=${encodeURIComponent(wsClientPath)}#${encodeURIComponent(`Sayeban-${ip}-${p}-VLESS`)}`);
      }
      if (enableTrojan !== false) {
        allLinks.push(`trojan://${encodeURIComponent(finalTrojanPass)}@${ip}:${p}?security=tls&sni=${encodeURIComponent(displayHost)}&fp=${encodeURIComponent(safeFp)}&alpn=${encodeURIComponent(safeAlpn)}&type=ws&host=${encodeURIComponent(displayHost)}&path=${encodeURIComponent(trClientPath)}#${encodeURIComponent(`Sayeban-${ip}-${p}-Trojan`)}`);
      }
    }
  }

  const baseUrl = `https://${displayHost}`;
  const stepsFa = [
    '۱) Account ID و API Token کلودفلیر (Workers Scripts: Edit) را وارد کرده و با یک کلیک روی اکانت خود مستقر کنید.',
    '۲) پنل ابری حرفه‌ای سایه‌بان v4.1 دارای ۶ تب (نمای کلی، کاربران و سهمیه، اشتراک‌ها، فرگمنت/TLS، ربات تلگرام و پشتیبان‌گیری) با ۲۸ تم اختصاصی است.',
    '۳) در صورت اتصال KV (SAYEBAN_KV)، می‌توانید IPهای تمیز، ProxyIPها، کاربران دارای سقف مصرف/تاریخ انقضا و تنظیمات Fragment را بدون Deploy مجدد تغییر دهید.',
    '۴) لینک‌های اشتراک در قالب‌های URI، Base64، sing-box، Clash، Fragment JSON و WARP بلافاصله آماده استفاده هستند.',
  ];
  const stepsEn = [
    '1) Enter your Cloudflare Account ID & API Token (Workers Scripts: Edit) to deploy in one click.',
    '2) Sayeban Cloud Panel Pro v4.2 ships a 6-tab dashboard (Overview, Users & Quotas, Subscriptions, Fragment/TLS Tuning, Telegram Bot, Backup) with all 28 themes.',
    '3) With SAYEBAN_KV bound, edit clean IPs, ProxyIP pool, user quotas/expiry, and Fragment tuning live without redeploying.',
    '4) Subscriptions are served instantly as URI, Base64, sing-box, Clash, Fragment JSON, and WARP template.',
  ];

  return {
    version: '4.3.0',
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
    subBase64Url: `${baseUrl}${finalSubPath}?b64=1`,
    subSingboxUrl: `${baseUrl}${finalSubPath}?format=singbox`,
    subClashUrl: `${baseUrl}${finalSubPath}?format=clash`,
    subFragmentUrl: `${baseUrl}${finalSubPath}?format=fragment`,
    subWireguardUrl: `${baseUrl}${finalSubPath}?format=wireguard`,
    healthUrl: `${baseUrl}/health`,
    cleanIp: primaryIp,
    cleanIps: resolvedCleanIps,
    proxyIp: finalProxyIp,
    proxyIps: resolvedProxyIps,
    relayHost: finalProxyIp,
    ports: finalPorts,
    utlsFp: safeFp,
    alpn: safeAlpn,
    fragment: safeFrag,
    egressLabel: defaultConfig.egressLabel,
    protocols: defaultConfig.protocols,
    workerScript,
    shareLink: (vlessNode && vlessNode.raw) || (trojanNode && trojanNode.raw) || '',
    trojanShareLink: (trojanNode && trojanNode.raw) || '',
    allLinks,
    node: vlessNode || trojanNode,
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
        'User-Agent': 'Sayeban-Cloud-Deployer/4.3.0',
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

async function probeWorkerHealth({ healthUrl, fetchFn = safeFetch, timeoutMs = 8000 }) {
  const url = String(healthUrl || '').trim();
  if (!/^https?:\/\//i.test(url)) {
    throw new Error('آدرس /health معتبر نیست.');
  }
  const t0 = Date.now();
  const res = await fetchFn(url, { method: 'GET', timeoutMs });
  const rttMs = Date.now() - t0;
  const text = typeof res.text === 'function' ? await res.text() : String(res.body || '');
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return {
    ok: Boolean(res.ok && json && json.ok),
    status: res.status || 0,
    rttMs,
    data: json,
  };
}

async function pushWorkerLiveSettings({ panelUrl, adminToken, settings = {}, fetchFn = safeFetch, timeoutMs = 10000 }) {
  const base = String(panelUrl || '').trim().replace(/\/+$/, '');
  const tok = String(adminToken || '').trim();
  if (!/^https:\/\//i.test(base) && !/^http:\/\/127\.0\.0\.1/i.test(base)) {
    throw new Error('آدرس پنل باید با https:// شروع شود.');
  }
  if (!tok) throw new Error('Admin Token الزامی است.');
  const res = await fetchFn(`${base}/api/settings`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${tok}`,
    },
    body: JSON.stringify(settings),
    timeoutMs,
  });
  const text = typeof res.text === 'function' ? await res.text() : String(res.body || '');
  let json = null;
  try { json = JSON.parse(text); } catch {}
  if (!res.ok || (json && json.ok === false)) {
    throw new Error((json && json.error) || `HTTP ${res.status}`);
  }
  return { ok: true, config: (json && json.config) || settings };
}

module.exports = {
  CLOUDFLARE_TLS_PORTS,
  UTLS_FINGERPRINTS,
  ALPN_OPTIONS,
  FRAGMENT_PRESETS,
  THEME_ACCENTS,
  generateSayebanCloudPanelBundle,
  buildMultipartWorkerBody,
  verifyCloudflareCredentials,
  deployWorkerToCloudflare,
  probeWorkerHealth,
  pushWorkerLiveSettings,
};
