(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const faNum = (n) => Number(n || 0).toLocaleString('fa-IR');
  const faDigits = (value) => String(value).replace(/\d/g, (d) => '0123456789'[Number(d)]);
  const pad2 = (n) => String(n).padStart(2, '0');

  const ICONS = {
    dashboard: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/></svg>',
    server: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/></svg>',
    rss: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1"/></svg>',
    connections: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h4l2.5-7 5 14 2.5-7h4"/></svg>',
    route: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h5a4 4 0 0 0 4-4V7"/></svg>',
    sliders: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h8M17 6h3M4 12h2M11 12h9M4 18h10M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="17" cy="18" r="2"/></svg>',
    power: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v9"/><path d="M6.6 6.6a8 8 0 1 0 10.8 0"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></svg>',
    copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
    edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5M3 21v-5h5"/></svg>',
    zap: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/></svg>',
    shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 4.5 6v6c0 4.4 3 8 7.5 9.5 4.5-1.5 7.5-5.1 7.5-9.5V6L12 3Z"/><path d="m9 12 2 2 4-4"/></svg>',
    globe: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9S14.5 18.3 12 21c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3Z"/></svg>',
    terminal: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m6 9 3 3-3 3M12 15h6"/></svg>',
    alert: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 9v4"/><circle cx="12" cy="17" r=".7" fill="currentColor"/><path d="M10.3 3.9 2.6 17.4A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.6L13.7 3.9a2 2 0 0 0-3.4 0Z"/></svg>',
    info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
    up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
    chart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V5M4 19h16"/><path d="m7 15 4-5 3 3 5-7"/></svg>',
    list: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg>',
    apps: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M8 14h8M8 17h5"/></svg>',
    save: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h11l3 3v15H5V3Z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/></svg>',
    download: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M4 21h16"/></svg>',
    cpu: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/></svg>',
    eraser: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 21-4-4a2 2 0 0 1 0-3l9-9a2 2 0 0 1 3 0l5 5a2 2 0 0 1 0 3l-8 8H7Z"/><path d="M18 13 11 6"/></svg>',
  };

  const PROTO_LABEL = { vless: 'VLESS', vmess: 'VMess', trojan: 'Trojan', shadowsocks: 'Shadowsocks', hysteria2: 'Hysteria2', tuic: 'TUIC', anytls: 'AnyTLS', socks: 'SOCKS5', http: 'HTTP', https: 'HTTPS', auto: 'AUTO' };
  const PROTO_CLASS = { vless: 'vless', vmess: 'vmess', trojan: 'trojan', shadowsocks: 'shadowsocks', hysteria2: 'hysteria2', tuic: 'tuic', anytls: 'anytls', socks: 'socks', http: 'http', https: 'http', auto: 'auto' };
  const COUNTRY_CODE = {
    iran: 'ir', ir: 'ir', tehran: 'ir',
    germany: 'de', de: 'de', frankfurt: 'de', berlin: 'de',
    france: 'fr', fr: 'fr', paris: 'fr',
    netherlands: 'nl', nl: 'nl', amsterdam: 'nl',
    unitedstates: 'us', usa: 'us', us: 'us', america: 'us',
    unitedkingdom: 'gb', uk: 'gb', gb: 'gb', london: 'gb',
    canada: 'ca', ca: 'ca', toronto: 'ca',
    turkey: 'tr', tr: 'tr', istanbul: 'tr',
    russia: 'ru', ru: 'ru', moscow: 'ru',
    japan: 'jp', jp: 'jp', tokyo: 'jp',
    singapore: 'sg', sg: 'sg',
    hongkong: 'hk', hk: 'hk',
    china: 'cn', cn: 'cn',
    india: 'in', in: 'in',
    uae: 'ae', ae: 'ae', dubai: 'ae',
    switzerland: 'ch', ch: 'ch', zurich: 'ch',
    sweden: 'se', se: 'se', stockholm: 'se',
    finland: 'fi', fi: 'fi',
    norway: 'no', no: 'no',
    denmark: 'dk', dk: 'dk',
    italy: 'it', it: 'it', rome: 'it', milan: 'it',
    spain: 'es', es: 'es', madrid: 'es',
    poland: 'pl', pl: 'pl',
    austria: 'at', at: 'at', vienna: 'at',
    australia: 'au', au: 'au', sydney: 'au',
    southkorea: 'kr', kr: 'kr', seoul: 'kr',
    brazil: 'br', br: 'br',
    southafrica: 'za', za: 'za',
  };
  function countryCodeOfNode(node) {
    if (!node) return '';
    if (node.flag && /^[a-z]{2}$/i.test(String(node.flag))) return String(node.flag).toLowerCase();
    const haystack = `${node.name || ''} ${node.host || ''} ${(node.tags || []).join(' ')}`.toLowerCase();
    for (const key of Object.keys(COUNTRY_CODE)) {
      const re = new RegExp('(^|[^a-z])' + key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z]|$)', 'i');
      if (re.test(haystack)) return COUNTRY_CODE[key];
    }
    const m = haystack.match(/\b([a-z]{2})\b/g);
    if (m) for (const code of m) if (COUNTRY_CODE[code]) return COUNTRY_CODE[code];
    return '';
  }
  function flagImg(code, size) {
    const cc = String(code || '').toLowerCase();
    if (!/^[a-z]{2}$/.test(cc)) return '';
    const s = size || 16;
    return `<img src="flags/${cc}.svg" alt="${cc}" width="${s}" height="${Math.round(s*0.75)}" style="vertical-align:middle;border-radius:2px;flex:none" onerror="this.style.display='none'">`;
  }
  function nodeFlag(node) {
    const code = countryCodeOfNode(node);
    if (!code) return '';
    // preserve node.flag if it is an emoji/image
    if (node.flag && !/^[a-z]{2}$/i.test(String(node.flag))) return node.flag;
    return flagImg(code, 16);
  }
  const MODE_LABEL = { tun: 'Full tunnel (TUN)', system: 'System proxy', local: 'Local proxy only' };
  const TEST_MODE_LABEL = { tun: 'Full tunnel', system: 'System proxy', local: 'Local proxy' };
  const PAGE_META = {
    dashboard: ['Dashboard', 'Connection status and quick control'],
    configs: ['Configs', 'Manage servers and select active config'],
    subscriptions: ['Subscriptions', 'Fetch and auto-update configs'],
    diagnostics: ['Diagnostics', 'Test TCP, real delay and speed of servers'],
    logs: ['Connection logs', 'Which app connects to which destination'],
    rules: ['Rules', 'Smart routing and app rules'],
    settings: ['Settings', 'Local proxy, DNS and OS integration'],
  };
  const PAGE_META_EN = {
    dashboard: ['Dashboard', 'Connection status and quick control'],
    configs: ['Configs', 'Manage servers and select active config'],
    subscriptions: ['Subscriptions', 'Fetch and auto-update configs'],
    diagnostics: ['Diagnostics', 'TCP, real delay and speed tests'],
    logs: ['Connection logs', 'Which app connects to which destination'],
    rules: ['Rules', 'Smart routing and per-app rules'],
    settings: ['Settings', 'Local proxy, DNS and OS integration'],
  };
  const NAV_ITEMS = [
    { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
    { id: 'configs', label: 'Configs', icon: 'server', badge: 'config' },
    { id: 'subscriptions', label: 'Subscriptions', icon: 'rss' },
    { id: 'diagnostics', label: 'Diagnostics', icon: 'zap' },
    { id: 'logs', label: 'Connection logs', icon: 'connections', badge: 'log' },
    { id: 'rules', label: 'Rules', icon: 'route' },
    { id: 'settings', label: 'Settings', icon: 'sliders' },
  ];
  const NAV_ITEMS_EN = [
    { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
    { id: 'configs', label: 'Configs', icon: 'server', badge: 'config' },
    { id: 'subscriptions', label: 'Subscriptions', icon: 'rss' },
    { id: 'diagnostics', label: 'Diagnostics', icon: 'zap' },
    { id: 'logs', label: 'Logs', icon: 'connections', badge: 'log' },
    { id: 'rules', label: 'Rules', icon: 'route' },
    { id: 'settings', label: 'Settings', icon: 'sliders' },
  ];

  const state = {
    S: null,
    ready: false,
    view: 'dashboard',
    sse: null,
    logs: { active: [], history: [], dirty: true, timer: null },
    logPaused: false,
    logLimit: 150,
    logAppSig: '',
    logGroupByApp: false,
    collapsedLogGroups: new Set(),
    filters: { search: '', app: '', status: '', route: '' },
    selectedNodes: new Set(),
    configFilter: { protocol: '', status: '', favorite: false, sort: 'name' },
    job: null,
    jobPollTimer: null,
    ui: {
      connectBusy: false,
      modeBusy: false,
      ipBusy: false,
      ipResult: null,
      pinging: new Set(),
      subsBusy: new Set(),
      subsAllBusy: false,
      configQuery: '',
      settingFlags: {},
      timers: {},
    },
    spark: { down: [], up: [] },
    networkCheck: null,
    configsSig: '',
    subsSig: '',
    modalResolve: null,
  };

  function isEn() { return Boolean(state.S && state.S.settings && state.S.settings.language === 'en'); }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatBytes(bytes, perSecond = false) {
    let n = Number(bytes) || 0;
    const suffix = perSecond ? '/s' : '';
    if (n < 1) return `۰ B${suffix}`;
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let i = 0;
    while (n >= 1024 && i < units.length - 1) {
      n /= 1024;
      i += 1;
    }
    const num = n >= 100 || i === 0 ? Math.round(n) : n.toFixed(1).replace(/\.0$/, '');
    return `${faNum(num)} ${units[i]}${suffix}`;
  }

  function formatDuration(ms) {
    const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    if (total < 1) return 'Less than 1 second';
    if (total < 60) return `${faNum(total)} second`;
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    if (minutes < 60) return `${faNum(minutes)} minute${seconds ? ` و ${faNum(seconds)} second` : ''}`;
    const hours = Math.floor(minutes / 60);
    return `${faNum(hours)} hours and ${faNum(minutes % 60)} minute`;
  }

  function formatUptime(startedAt) {
    if (!startedAt) return faDigits('00:00:00');
    const total = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return faDigits(`${pad2(h)}:${pad2(m)}:${pad2(s)}`);
  }

  function formatTime(ms) {
    const d = new Date(Number(ms) || Date.now());
    const time = `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
    const now = new Date();
    if (d.toDateString() !== now.toDateString()) {
      return `${faDigits(pad2(d.getMonth() + 1))}/${faDigits(pad2(d.getDate()))} ${faDigits(time)}`;
    }
    return faDigits(time);
  }

  function formatFullTime(ms) {
    const d = new Date(Number(ms) || Date.now());
    return `${faDigits(d.getFullYear())}/${faDigits(pad2(d.getMonth() + 1))}/${faDigits(pad2(d.getDate()))} ${faDigits(pad2(d.getHours()))}:${faDigits(pad2(d.getMinutes()))}:${faDigits(pad2(d.getSeconds()))}`;
  }

  function relativeTime(ts) {
    if (!ts) return '—';
    const sec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (sec < 45) return 'Just now';
    const min = Math.floor(sec / 60);
    if (min < 60) return `${faNum(min)} minutes ago`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${faNum(hr)} hours ago`;
    return `${faNum(Math.floor(hr / 24))} days ago`;
  }

  function flagEmoji(code) {
    const cc = String(code || '').toLowerCase();
    if (!/^[a-z]{2}$/.test(cc)) return '🌐';
    return flagImg(cc, 22) || '🌐';
  }

  function appAvatar(processName) {
    const raw = String(processName || '').trim();
    const base = raw.replace(/\.exe$/i, '');
    let hash = 0;
    for (let i = 0; i < base.length; i += 1) hash = (hash * 31 + base.charCodeAt(i)) % 360;
    const hue = base ? hash : 210;
    const label = base ? base.slice(0, 2).toUpperCase() : '؟';
    return `<div class="app-avatar" style="background:hsla(${hue},70%,55%,.16);color:hsl(${hue},85%,78%)">${esc(label)}</div>`;
  }

  function toast(message, type = 'info', timeout = 4500) {
    const wrap = $('#toasts');
    if (!wrap) return;
    const icon = type === 'success' ? ICONS.check : type === 'error' ? ICONS.alert : type === 'warn' ? ICONS.alert : ICONS.info;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `${icon}<div>${esc(message)}</div>`;
    wrap.appendChild(el);
    while (wrap.children.length > 4) wrap.firstElementChild.remove();
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 220);
    }, timeout);
  }

  function handleError(err) {
    console.error(err);
    toast((err && err.message) || 'Unknown error', 'error');
  }

  async function api(path, options = {}) {
    const method = options.method || 'GET';
    const init = { method, headers: {} };
    if (options.body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(options.body);
    }
    let res;
    try {
      res = await fetch(path, init);
    } catch {
      throw new Error('Could not reach internal service');
    }
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (!res.ok || (data && data.ok === false)) {
      throw new Error((data && data.error) || `Server error (${res.status})`);
    }
    return data || {};
  }

  async function refreshState() {
    try {
      const data = await api('/api/state');
      if (data.state) applyState(data.state);
    } catch {
      // keep the last good state
    }
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      ta.remove();
      return ok;
    }
  }

  function downloadBlob(filename, content, mime) {
    const blob = new Blob([content], { type: mime || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function debounce(key, fn, delay) {
    clearTimeout(state.ui.timers[key]);
    state.ui.timers[key] = setTimeout(fn, delay);
  }

  /* ------------------------------- modals ------------------------------- */

  function openModal({ title, icon, bodyHtml, footHtml = '', wide = false, onMount }) {
    const root = $('#modal-root');
    root.hidden = false;
    root.innerHTML = `
      <div class="modal-overlay" data-action="close-modal"></div>
      <div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="modal-head">
          <div class="modal-ico">${icon || ICONS.info}</div>
          <h3>${esc(title)}</h3>
          <button class="modal-close" type="button" data-action="close-modal" aria-label="Close">×</button>
        </div>
        <div class="modal-body">${bodyHtml}</div>
        ${footHtml ? `<div class="modal-foot">${footHtml}</div>` : ''}
      </div>`;
    if (onMount) onMount(root);
    return root;
  }

  function closeModal() {
    const root = $('#modal-root');
    if (!root || root.hidden) return;
    root.hidden = true;
    root.innerHTML = '';
    if (state.modalResolve) {
      const resolve = state.modalResolve;
      state.modalResolve = null;
      resolve(false);
    }
  }

  function askConfirm({ title = 'Confirm', message = '', confirmLabel = 'Confirm', danger = true, icon }) {
    return new Promise((resolve) => {
      state.modalResolve = resolve;
      openModal({
        title,
        icon: icon || ICONS.alert,
        bodyHtml: `<p style="margin-bottom:4px">${esc(message)}</p>`,
        footHtml: `<button class="btn ghost" type="button" data-action="confirm-no">Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" type="button" data-action="confirm-yes">${esc(confirmLabel)}</button>`,
      });
    });
  }

  function resolveConfirm(value) {
    const resolve = state.modalResolve;
    state.modalResolve = null;
    if (resolve) resolve(value);
    const root = $('#modal-root');
    if (root) {
      root.hidden = true;
      root.innerHTML = '';
    }
  }

  /* --------------------------- shell & routing --------------------------- */

  function buildNav() {
    const nav = $('#nav');
    const NAV = (state.S && state.S.settings && state.S.settings.language === 'en') ? NAV_ITEMS_EN : NAV_ITEMS;
    nav.innerHTML = NAV.map((item) => `
      <button class="nav-item" type="button" data-view="${item.id}" title="${esc(item.label)}">
        ${ICONS[item.icon]}
        <span class="nav-label">${esc(item.label)}</span>
        ${item.badge ? `<span class="nav-badge" id="nav-${item.badge}-badge" hidden></span>` : ''}
      </button>`).join('');
  }

  function updateTopIpBtn() {
    const btn = $('#top-ip-btn');
    if (!btn) return;
    const running = state.S && state.S.engine.status === 'running';
    btn.disabled = !running || state.ui.ipBusy;
    btn.innerHTML = state.ui.ipBusy ? '<span class="spinner"></span> Testing…' : 'Test IP';
  }

  function updateShell() {
    const S = state.S;
    if (!S) return;
    const e = S.engine;
    const PM = (state.S && state.S.settings && state.S.settings.language === 'en') ? PAGE_META_EN : PAGE_META;
    const [pageTitle, pageSub] = PM[state.view] || PM.dashboard;
    $('#page-title').textContent = pageTitle;
    $('#page-sub').textContent = pageSub;

    let pillClass = 'is-down';
    let pillText = 'Disconnected';
    if (e.status === 'running') {
      pillClass = 'is-up';
      pillText = `Connected • ${TEST_MODE_LABEL[e.mode || S.settings.mode] || ''}`;
    } else if (e.status === 'starting') {
      pillClass = 'is-starting';
      pillText = 'Connecting…';
    } else if (e.error) {
      pillClass = 'is-error';
      pillText = 'Disconnected • Error';
    }
    const pill = $('#top-status');
    pill.className = `status-pill ${pillClass}`;
    pill.innerHTML = `<i></i><span>${esc(pillText)}</span>`;
    pill.title = e.error || '';

    const chip = $('#engine-chip');
    chip.classList.remove('is-running', 'is-starting', 'is-error');
    const chipText = $('.engine-chip-text', chip);
    if (e.status === 'running') {
      chip.classList.add('is-running');
      chipText.textContent = `Connected — ${TEST_MODE_LABEL[e.mode || S.settings.mode] || ''}`;
    } else if (e.status === 'starting') {
      chip.classList.add('is-starting');
      chipText.textContent = 'Preparing engine…';
    } else if (e.error) {
      chip.classList.add('is-error');
      chipText.textContent = 'Disconnected (error)';
      chip.title = e.error;
    } else {
      chipText.textContent = 'Ready to connect';
      chip.title = '';
    }

    $$('.nav-item').forEach((btn) => btn.classList.toggle('active', btn.dataset.view === state.view));
    const logBadge = $('#nav-log-badge');
    if (logBadge) {
      const count = state.logs.active.length || e.activeCount || 0;
      logBadge.hidden = count < 1;
      logBadge.classList.add('hot');
      logBadge.textContent = count > 99 ? '+99' : faNum(count);
    }
    const cfgBadge = $('#nav-config-badge');
    if (cfgBadge) {
      const count = (S.nodes || []).length;
      cfgBadge.hidden = count < 1;
      cfgBadge.textContent = count > 99 ? '+99' : faNum(count);
    }
    document.title = e.status === 'running' ? '● Sayeban — Connected' : 'Sayeban — Proxy and tunnel client';
    updateTopIpBtn();
  }

  function configsSignature() {
    const S = state.S;
    if (!S) return '';
    return JSON.stringify([S.selected, (S.nodes || []).map((n) => [n.id, n.name, n.protocol, n.host, n.port]), Object.entries(S.results || {}).map(([id, r]) => [id, r && r.tcp, r && r.realDelay, r && r.download, r && r.upload, r && r.ok])]);
  }

  function subsSignature() {
    const S = state.S;
    if (!S) return '';
    return JSON.stringify((S.subscriptions || []).map((s) => [s.id, s.name, s.url, s.count, s.updatedAt, s.lastError]));
  }

  function applyState(next) {
    if (!next) return;
    const prevConfigs = state.configsSig;
    const prevSubs = state.subsSig;
    state.S = next;
    const lang = (next.settings && next.settings.language) || 'fa';
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl';
    state.configsSig = configsSignature();
    state.subsSig = subsSignature();
    updateShell();
    if (!state.ready) return;
    const view = state.view;
    if (view === 'dashboard') {
      scheduleDashboard();
    } else if (view === 'configs') {
      if (state.configsSig !== prevConfigs || !$('#configs-list')) renderConfigsList();
      updatePingChips();
      updateConfigsActions();
    } else if (view === 'subscriptions') {
      if (state.subsSig !== prevSubs || !$('.subs-top')) renderSubscriptions();
    } else if (view === 'diagnostics') {
      renderDiagnostics();
    } else if (view === 'rules') {
      updateRulesLive();
      updateSeenApps();
    } else if (view === 'settings') {
      updateSettingsLive();
    } else if (view === 'logs') {
      updateLogsToolbar();
      updateLogsStats();
      scheduleLogsRender(false);
    }
  }

  function setView(view) {
    const PM2 = (state.S && state.S.settings && state.S.settings.language === 'en') ? PAGE_META_EN : PAGE_META;
    if (!PM2[view]) return;
    state.view = view;
    $$('.view').forEach((el) => { el.hidden = el.dataset.view !== view; });
    $$('.nav-item').forEach((btn) => btn.classList.toggle('active', btn.dataset.view === view));
    updateShell();
    const main = $('.main');
    if (main) main.scrollTop = 0;
    if (view === 'dashboard') renderDashboard();
    else if (view === 'configs') ensureConfigsView();
    else if (view === 'subscriptions') renderSubscriptions();
    else if (view === 'diagnostics') renderDiagnostics();
    else if (view === 'logs') {
      updateLogsToolbar();
      updateLogsStats();
      updateLogsLiveBadge();
      scheduleLogsRender(true);
    } else if (view === 'rules') renderRules(false);
    else if (view === 'settings') renderSettings();
  }

  /* ------------------------------ SSE & logs ----------------------------- */

  function connectEvents() {
    if (!('EventSource' in window)) return;
    const es = new EventSource('/api/events');
    state.sse = es;
    es.onopen = () => { loadLogs(); };
    es.addEventListener('state', (ev) => {
      try { applyState(JSON.parse(ev.data)); } catch { /* ignore */ }
    });
    es.addEventListener('job', (ev) => {
      try {
        const data = JSON.parse(ev.data);
        state.job = data;
        if (state.S && data && data.results) {
          if (!state.S.results) state.S.results = {};
          for (const [id, r] of Object.entries(data.results)) {
            state.S.results[id] = { ...(state.S.results[id] || {}), ...r };
          }
        }
        if (state.view === 'diagnostics' || state.view === 'configs') {
          if (state.view === 'diagnostics') renderDiagnostics();
          if (state.view === 'configs') renderConfigsList();
        }
        updateConfigsActions();
        if (data && data.running === false) {
          refreshState();
        }
      } catch { /* ignore */ }
    });
    es.addEventListener('connections', (ev) => {
      try {
        const data = JSON.parse(ev.data);
        state.logs.active = Array.isArray(data.active) ? data.active : [];
        if (state.S) {
          state.S.engine.activeCount = state.logs.active.length;
          updateShell();
        }
        updateLogsStats();
        scheduleLogsRender(false);
        scheduleRecent();
        updateSeenApps();
      } catch { /* ignore */ }
    });
    es.addEventListener('traffic', (ev) => {
      try {
        const data = JSON.parse(ev.data);
        if (!state.S) return;
        state.S.engine.totals = { download: data.downloadTotal, upload: data.uploadTotal };
        state.S.engine.speed = data.speed || { down: 0, up: 0 };
        state.S.engine.activeCount = data.activeCount;
        pushSpark(data.speed || { down: 0, up: 0 });
        updateTrafficLive();
        if (state.view === 'logs') updateLogsStats();
      } catch { /* ignore */ }
    });
    es.addEventListener('history:add', (ev) => {
      try { addHistory(JSON.parse(ev.data)); } catch { /* ignore */ }
    });
    es.addEventListener('history-cleared', (ev) => {
      try {
        const data = JSON.parse(ev.data || '{}');
        if (data.initial) return;
        state.logs.history = [];
        updateLogsStats();
        updateLogsToolbar();
        scheduleLogsRender(true);
      } catch { /* ignore */ }
    });
  }

  async function loadLogs() {
    try {
      const data = await api('/api/logs?limit=1500');
      state.logs.history = (Array.isArray(data.items) ? data.items : []).sort((a, b) => (b.startMs || 0) - (a.startMs || 0));
      state.logs.active = Array.isArray(data.active) ? data.active : [];
      if (state.S) {
        state.S.engine.activeCount = state.logs.active.length;
        updateShell();
      }
      updateLogsToolbar();
      updateLogsStats();
      scheduleLogsRender(true);
      scheduleRecent();
      updateSeenApps();
    } catch { /* the SSE stream keeps the UI alive */ }
  }

  function addHistory(item) {
    if (!item || !item.id) return;
    const arr = state.logs.history;
    const idx = arr.findIndex((x) => x.id === item.id);
    if (idx >= 0) arr[idx] = item;
    else arr.unshift(item);
    if (arr.length > 1500) arr.length = 1500;
    if (state.view === 'logs') scheduleLogsRender(false);
    else state.logs.dirty = true;
  }

  function scheduleDashboard() {
    if (state.view !== 'dashboard') return;
    debounce('dash', () => { if (state.view === 'dashboard') renderDashboard(); }, 130);
  }

  function scheduleRecent() {
    if (state.view !== 'dashboard') return;
    debounce('recent', () => {
      const el = $('#recent-root');
      if (el) el.innerHTML = recentRowsHtml();
    }, 280);
  }

  function tickSecond() {
    const S = state.S;
    if (!S) return;
    if (S.engine.status === 'running' && S.engine.startedAt) {
      const up = $('#uptime-text');
      if (up) up.textContent = formatUptime(S.engine.startedAt);
    }
    $$('[data-duration-id]').forEach((cell) => {
      const item = findLogItem(cell.dataset.durationId);
      if (!item) return;
      const dur = item.status === 'active' ? Date.now() - item.startMs : (item.durationMs != null ? item.durationMs : 0);
      cell.textContent = formatDuration(dur);
    });
  }

  /* --------------------------- connection logs --------------------------- */

  function routeBadge(route) {
    const r = route || { label: '—', kind: 'proxy' };
    const kind = ['proxy', 'direct', 'block'].includes(r.kind) ? r.kind : 'proxy';
    return `<span class="route-badge ${kind}" title="${esc(r.label || '')}">${esc(r.label || '—')}</span>`;
  }

  function statusBadge(item) {
    if (item.status === 'active') return '<span class="status-badge active"><i></i>Active</span>';
    if (item.status === 'blocked') return '<span class="status-badge blocked"><i></i>Blocked</span>';
    return '<span class="status-badge closed"><i></i>Finished</span>';
  }

  function ruleLabel(item) {
    if (item.blocked) return item.rulePayload ? `Blocking (${item.rulePayload})` : 'Blocking';
    const r = String(item.rule || '');
    if (!r) return '—';
    if (r === 'final') return 'Default';
    if (r.startsWith('rule_set:')) {
      const n = r.slice(9);
      if (n === 'iran-domains') return 'Iranian site';
      if (n === 'ads-domains') return 'Ads';
      return n;
    }
    if (r.includes('process_name') || r.includes('process_path')) return 'App rule';
    if (r.includes('ip_is_private')) return 'Local network';
    if (r.includes('ip_cidr')) return 'Rule IP';
    if (r.includes('domain')) return 'Domain rule';
    return r;
  }

  function mergeLogs() {
    const activeIds = new Set(state.logs.active.map((x) => x.id));
    const history = state.logs.history.filter((h) => !activeIds.has(h.id));
    const all = [...state.logs.active, ...history];
    all.sort((a, b) => (b.startMs || 0) - (a.startMs || 0));
    return { all, activeIds };
  }

  function findLogItem(id) {
    return state.logs.active.find((x) => x.id === id) || state.logs.history.find((x) => x.id === id) || null;
  }

  function computeLogs(applyLimit) {
    const { all } = mergeLogs();
    const f = state.filters;
    const filtered = all.filter((item) => {
      if (f.status && item.status !== f.status) return false;
      if (f.route && (item.route && item.route.kind ? item.route.kind : 'proxy') !== f.route) return false;
      if (f.app) {
        if (f.app === '__unknown__') { if (item.process) return false; }
        else if (item.process !== f.app) return false;
      }
      if (f.search) {
        const hay = [item.host, item.destinationIP, item.process, item.processPath, item.rule, item.rulePayload, item.route && item.route.label, ruleLabel(item), item.port, item.sourceIP, item.network].join(' ').toLowerCase();
        if (!hay.includes(f.search)) return false;
      }
      return true;
    });
    return { allCount: all.length, filtered, shown: applyLimit ? filtered.slice(0, state.logLimit) : filtered };
  }

  function updateLogsToolbar() {
    const sel = $('#log-app');
    if (!sel) return;
    const { all } = mergeLogs();
    const apps = new Set();
    let hasUnknown = false;
    for (const item of all) {
      if (item.process) apps.add(item.process);
      else if (!item.blocked) hasUnknown = true;
    }
    const list = Array.from(apps).sort((a, b) => a.localeCompare(b, 'en'));
    const sig = `${list.join('|')}|${hasUnknown ? 1 : 0}`;
    if (sig === state.logAppSig) return;
    state.logAppSig = sig;
    const current = state.filters.app || '';
    sel.innerHTML = '<option value="">All apps</option>'
      + list.map((a) => `<option value="${esc(a)}">${esc(a)}</option>`).join('')
      + (hasUnknown ? '<option value="__unknown__">Unknown</option>' : '');
    if (current && (list.includes(current) || (current === '__unknown__' && hasUnknown))) sel.value = current;
    else { state.filters.app = ''; sel.value = ''; }
  }

  function updateLogsStats() {
    const el = $('#logs-stats');
    if (!el || !state.S) return;
    const e = state.S.engine;
    const activeCount = state.logs.active.length || (e.status === 'running' ? e.activeCount : 0) || 0;
    el.innerHTML = `
      <div class="stat-card teal"><div class="k">Active connections</div><div class="v">${faNum(activeCount)}<small>Connection</small></div></div>
      <div class="stat-card violet"><div class="k">Recorded connections</div><div class="v">${faNum(state.logs.history.length)}<small>item</small></div></div>
      <div class="stat-card green"><div class="k">Download this session</div><div class="v">${formatBytes(e.totals && e.totals.download)}</div></div>
      <div class="stat-card sky"><div class="k">Upload this session</div><div class="v">${formatBytes(e.totals && e.totals.upload)}</div></div>`;
    const intel = $('#app-intel');
    if (intel) {
      const map = new Map();
      const add = (it) => {
        const key = it.process || 'Unknown';
        const cur = map.get(key) || { count: 0, down: 0, up: 0 };
        cur.count += 1;
        cur.down += Number(it.download || 0);
        cur.up += Number(it.upload || 0);
        map.set(key, cur);
      };
      (state.logs.active || []).forEach(add);
      (state.logs.history || []).forEach(add);
      const rows = Array.from(map.entries()).sort((a, b) => (b[1].down + b[1].up) - (a[1].down + a[1].up)).slice(0, 8);
      intel.innerHTML = rows.length ? rows.map(([name, v]) => `<div style="display:flex;justify-content:space-between;gap:8px;padding:4px 0;border-bottom:1px solid var(--border)"><span>${esc(name)}</span><span class="caption">${faNum(v.count)} Connection • ↓ ${formatBytes(v.down)} • ↑ ${formatBytes(v.up)}</span></div>`).join('') : 'No app data recorded yet.';
    }
  }

  function updateLogsLiveBadge() {
    const el = $('#logs-live');
    if (el) {
      el.classList.toggle('paused', state.logPaused);
      el.innerHTML = state.logPaused ? '<i></i> Paused — press "Resume live" to refresh' : '<i></i> Live';
    }
    const btn = $('#log-pause');
    if (btn) btn.textContent = state.logPaused ? 'Resume live' : 'Pause live';
  }

  function scheduleLogsRender(force = false) {
    if (state.view !== 'logs') { state.logs.dirty = true; return; }
    if (state.logPaused && !force) {
      state.logs.dirty = true;
      updateLogsLiveBadge();
      return;
    }
    clearTimeout(state.logs.timer);
    state.logs.timer = setTimeout(() => {
      state.logs.timer = null;
      if (state.view === 'logs') renderLogsTableNow();
    }, force ? 20 : 110);
  }

  function logRowHtml(item) {
    const isActive = item.status === 'active';
    const hostPort = item.port ? `${item.host}:${item.port}` : item.host;
    const parts = [];
    if (item.destinationIP && item.destinationIP !== item.host) parts.push(`<span class="mono">${esc(item.destinationIP)}${item.port ? ':' + esc(item.port) : ''}</span>`);
    if (item.network) parts.push(`<span>${esc(String(item.network).toUpperCase())}</span>`);
    if (item.sourceIP && item.sourcePort) parts.push(`<span class="ltr">${esc(item.sourceIP)}:${esc(item.sourcePort)}</span>`);
    if (item.blocked) parts.push('<span>Request blocked</span>');
    const dur = isActive ? Date.now() - item.startMs : (item.durationMs != null ? item.durationMs : 0);
    const pidHtml = item.pid ? `<div class="cell-sub ltr">PID ${faDigits(item.pid)}</div>` : '';
    const rawRule = [item.rule, item.rulePayload].filter(Boolean).join(' • ');
    return `<tr class="${isActive ? 'active-row' : ''}" data-log-id="${esc(item.id)}">
      <td><span class="cell-time">${formatTime(item.startMs)}</span></td>
      <td><div class="app-cell">${appAvatar(item.process)}<div style="min-width:0"><div class="app-name" title="${esc(item.processPath || item.process || '')}">${esc(item.process || 'Unknown')}</div>${pidHtml}</div></div></td>
      <td><span class="dest-host" title="${esc(hostPort)}">${esc(hostPort)}</span><div class="dest-meta">${parts.join('')}</div></td>
      <td>${routeBadge(item.route)}</td>
      <td><span class="rule-text ${item.rule || item.blocked ? '' : 'muted'}" title="${esc(rawRule)}">${esc(ruleLabel(item))}</span></td>
      <td><div class="vol"><span class="dl">↓ ${formatBytes(item.download)}</span><br><span class="ul">↑ ${formatBytes(item.upload)}</span></div></td>
      <td><span class="cell-sub ltr" data-duration-id="${esc(item.id)}">${formatDuration(dur)}</span></td>
      <td>${statusBadge(item)}</td>
    </tr>`;
  }

  function renderLogsTableNow() {
    state.logs.dirty = false;
    const tbody = $('#logs-body');
    if (!tbody) return;
    const { allCount, filtered, shown } = computeLogs(true);
    if (state.logGroupByApp && filtered.length) {
      // group by app
      const groups = new Map();
      for (const item of filtered.slice(0, state.logLimit)) {
        const key = item.process || 'Unknown';
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(item);
      }
      const html = [];
      for (const [app, items] of groups) {
        const collapsed = state.collapsedLogGroups.has(app);
        const down = items.reduce((a, b) => a + Number(b.download || 0), 0);
        const up = items.reduce((a, b) => a + Number(b.upload || 0), 0);
        html.push(`<tr class="log-group-header" data-group="${esc(app)}" style="cursor:pointer;background:rgba(167,139,250,.08)"><td colspan="8"><strong>${esc(app)}</strong> <span class="caption">${faNum(items.length)} Connection • ↓ ${formatBytes(down)} • ↑ ${formatBytes(up)}</span> ${collapsed ? '▸' : '▾'}</td></tr>`);
        if (!collapsed) html.push(...items.map(logRowHtml));
      }
      tbody.innerHTML = html.join('');
      // attach collapse handlers
      tbody.querySelectorAll('.log-group-header').forEach((tr) => {
        tr.addEventListener('click', () => {
          const g = tr.dataset.group;
          if (state.collapsedLogGroups.has(g)) state.collapsedLogGroups.delete(g);
          else state.collapsedLogGroups.add(g);
          scheduleLogsRender(true);
        });
      });
      const footText = $('#logs-foot-text');
      if (footText) footText.textContent = `Show ${faNum(Math.min(filtered.length, state.logLimit))} From ${faNum(filtered.length)} grouped)`;
      const more = $('#log-more');
      if (more) more.hidden = filtered.length <= state.logLimit;
      updateLogsLiveBadge();
      return;
    }
    if (!filtered.length) {
      const inner = allCount === 0
        ? `<div class="empty"><div class="empty-icon">${ICONS.connections}</div><h3>No connection recorded yet</h3><p>After turning on connection, every app request is shown here: app name, domain or IP destination, proxy or direct route, rule and data volume.</p></div>`
        : `<div class="empty"><div class="empty-icon">${ICONS.search}</div><h3>No item found with these filters</h3><p>Change filters or search term to show other connections.</p></div>`;
      tbody.innerHTML = `<tr class="empty-row"><td colspan="8">${inner}</td></tr>`;
    } else {
      tbody.innerHTML = shown.map(logRowHtml).join('');
    }
    const footText = $('#logs-foot-text');
    if (footText) {
      footText.textContent = allCount === 0
        ? 'No connection recorded yet'
        : `Show ${faNum(shown.length)} From ${faNum(filtered.length)} item${filtered.length !== allCount ? ` (From ${faNum(allCount)} Connection)` : ''}`;
    }
    const more = $('#log-more');
    if (more) more.hidden = filtered.length <= shown.length;
    updateLogsLiveBadge();
  }

  function openLogDetail(item) {
    const hostPort = item.port ? `${item.host}:${item.port}` : item.host;
    const dur = item.status === 'active' ? Date.now() - item.startMs : (item.durationMs != null ? item.durationMs : 0);
    const rows = [
      { k: 'Request destination', v: hostPort, ltr: true, full: true },
      { k: 'IP Destination', v: item.destinationIP || '—', ltr: true },
      { k: 'Destination port', v: item.port || '—', ltr: true },
      { k: 'Network protocol', v: String(item.network || '—').toUpperCase(), ltr: true },
      { k: 'App', v: item.process || 'Unknown', ltr: true },
      { k: 'PID', v: item.pid || '—', ltr: true },
      { k: 'App path', v: item.processPath || '—', ltr: true, full: true },
      { k: 'Route', v: (item.route && item.route.label) || '—', ltr: false },
      { k: 'Exit chain', v: (item.chains || []).join(' ← ') || '—', ltr: true, full: true },
      { k: 'Rule', v: item.rule || '—', ltr: true },
      { k: 'Rule details', v: item.rulePayload || '—', ltr: true },
      { k: 'Connection source', v: item.sourceIP ? `${item.sourceIP}:${item.sourcePort || ''}` : '—', ltr: true },
      { k: 'Start', v: formatFullTime(item.startMs), ltr: false },
      { k: 'Duration', v: formatDuration(dur), ltr: false },
      { k: 'Download', v: formatBytes(item.download), ltr: false },
      { k: 'Upload', v: formatBytes(item.upload), ltr: false },
      { k: 'Status', v: item.status === 'active' ? 'Active' : item.status === 'blocked' ? 'Blocked' : 'Finished', ltr: false },
      { k: 'Connection ID', v: item.id, ltr: true, full: true },
    ];
    const info = rows.map((r) => `<div class="info-row ${r.full ? 'full' : ''}"><div class="k">${esc(r.k)}</div><div class="v ${r.ltr ? 'ltr' : ''}">${esc(r.v)}</div></div>`).join('');
    openModal({
      title: 'Connection details',
      icon: ICONS.connections,
      wide: true,
      bodyHtml: `<div class="modal-info-grid">${info}</div>
        <details style="margin-top:10px"><summary style="cursor:pointer;color:var(--muted);font-size:12px">Raw connection data (JSON)</summary><pre class="log-json">${esc(JSON.stringify(item, null, 2))}</pre></details>`,
      footHtml: '<button class="btn ghost" type="button" data-action="close-modal">Close</button>',
    });
  }

  function exportCsv() {
    const { filtered } = computeLogs(false);
    if (!filtered.length) {
      toast('No item to export.', 'warn');
      return;
    }
    const header = ['id', 'start', 'end', 'app', 'process_path', 'pid', 'host', 'destination_ip', 'port', 'network', 'route', 'route_kind', 'rule', 'rule_payload', 'status', 'upload_bytes', 'download_bytes', 'duration_ms'];
    const q = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    const lines = [header.join(',')];
    for (const item of filtered) {
      lines.push([
        item.id, item.start, item.end ? new Date(item.end).toISOString() : '', item.process || '', item.processPath || '', item.pid || '',
        item.host || '', item.destinationIP || '', item.port || '', item.network || '', item.route && item.route.label || '', item.route && item.route.kind || '',
        item.rule || '', item.rulePayload || '', item.status || '', item.upload || 0, item.download || 0, item.durationMs != null ? item.durationMs : '',
      ].map(q).join(','));
    }
    const d = new Date();
    const stamp = `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}`;
    downloadBlob(`sayeban-connections-${stamp}.csv`, '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
    toast(`${faNum(filtered.length)} Export to file CSV Exported.`, 'success');
  }

  async function clearLogs() {
    if (!state.logs.history.length) {
      toast('Log history is empty.', 'info');
      return;
    }
    const ok = await askConfirm({ title: 'Clear logs', message: 'Delete all saved logs? Active connections remain.', confirmLabel: 'Clear', icon: ICONS.trash });
    if (!ok) return;
    try {
      await api('/api/logs/clear', { method: 'POST' });
      state.logs.history = [];
      updateLogsStats();
      updateLogsToolbar();
      scheduleLogsRender(true);
      toast('Log history cleared.', 'success');
    } catch (err) { handleError(err); }
  }

  /* ------------------------------- dashboard ----------------------------- */

  function activeNodeLabel() {
    const S = state.S;
    if (!S) return '—';
    if (S.selected && S.selected !== 'auto') {
      const node = S.nodes.find((n) => n.id === S.selected);
      if (node) return node.name;
    }
    const e = S.engine;
    if (e.autoNowName) return `Automatic ← ${e.autoNowName}`;
    return 'Auto select (fastest)';
  }

  function modeOptHtml(m, current, caps) {
    const disabled = m.id === 'system' && !caps.systemProxy;
    const title = disabled ? (caps.systemProxyReason || 'System proxy not supported') : '';
    return `<button class="mode-opt ${current === m.id ? 'active' : ''}" type="button" data-action="set-mode" data-mode="${m.id}" ${disabled ? 'disabled' : ''} title="${esc(title)}">
      <span class="mode-ico">${ICONS[m.icon]}</span>
      <span class="mode-info"><strong>${esc(m.title)}</strong><span>${esc(m.desc)}</span></span>
      <span class="mode-flag ${m.flagClass || ''}">${esc(m.flag)}</span>
    </button>`;
  }

  function ipResultHtml() {
    const r = state.ui.ipResult;
    if (!r) return '';
    return `<div class="ip-result">
      <div class="ip-flag">${flagEmoji(r.countryCode)}</div>
      <div class="ip-main"><b class="ltr">${esc(r.ip)}</b><div class="ip-sub">${esc([r.country, r.city, r.isp].filter(Boolean).join(' • '))}</div></div>
    </div>`;
  }

  function recentRowsHtml() {
    const active = state.logs.active.slice().sort((a, b) => (b.startMs || 0) - (a.startMs || 0));
    const activeIds = new Set(active.map((x) => x.id));
    const history = state.logs.history.filter((h) => !activeIds.has(h.id)).sort((a, b) => (b.startMs || 0) - (a.startMs || 0));
    const recent = [...active, ...history].slice(0, 5);
    if (!recent.length) {
      return '<div class="recent-empty">No connection yet. After turning on connection, app requests appear here.</div>';
    }
    return recent.map((item) => {
      const hostPort = item.port ? `${item.host}:${item.port}` : item.host;
      return `<div class="recent-row" data-action="open-log" data-log-id="${esc(item.id)}" title="View details">
        <div class="recent-host">${appAvatar(item.process)}<span class="host-text ltr">${esc(hostPort)}</span></div>
        <div>${routeBadge(item.route)}</div>
        <div class="recent-rule">${esc(item.process || 'Unknown')}</div>
        <div class="cell-time">${formatTime(item.startMs)}</div>
      </div>`;
    }).join('');
  }

  function renderDashboard() {
    const root = $('#dash-root');
    const S = state.S;
    if (!root || !S) return;
    const e = S.engine;
    const caps = S.app.capabilities;
    const running = e.status === 'running';
    const starting = e.status === 'starting';
    const hasNodes = (S.nodes || []).length > 0;
    const mode = S.settings.mode;
    const port = e.mixedPort || S.settings.localPort;
    const busy = starting || state.ui.connectBusy;

    let title;
    let subtitle;
    if (running) {
      title = 'Connected';
      if (mode === 'tun') subtitle = 'All system traffic — apps, browsers and CMD — goes through the tunnel.';
      else if (mode === 'system') subtitle = S.app.platform === 'win32'
        ? 'Browsers and CLI tools use the proxy. For CMD Open a new window.'
        : 'traffic of apps that follow system proxy settings goes through the proxy.';
      else subtitle = 'Local proxy is ready; set apps to the proxy address below.';
    } else if (starting) {
      title = 'Connecting…';
      subtitle = 'Internal engine is starting and applying rules…';
    } else if (hasNodes) {
      title = 'Ready to connect';
      subtitle = 'Route traffic through the selected config with one click.';
    } else {
      title = 'Ready to start';
      subtitle = 'You have not added a config yet. Add a link VLESS، VMess، Trojan، Shadowsocks or a subscription.';
    }

    const modes = [
      { id: 'tun', icon: 'shield', title: 'Full tunnel (TUN)', desc: 'All traffic of all apps and CMD', flag: 'Strongest', flagClass: 'teal' },
      { id: 'system', icon: 'globe', title: 'System proxy', desc: 'Browsers + CMD و curl With env var', flag: 'No admin access' },
      { id: 'local', icon: 'server', title: 'Local proxy only', desc: 'Port HTTP/SOCKS For other tools', flag: 'Manual' },
    ];

    const stateClass = running ? 'is-up' : starting ? 'is-starting' : '';
    const stateLabel = running ? 'Connected' : starting ? 'Connecting' : 'Disconnected';
    const alerts = [];
    if (e.error) alerts.push(`<div class="alert error">${ICONS.alert}<span>${esc(e.error)}</span></div>`);
    if (!e.error && e.warning) alerts.push(`<div class="alert warn">${ICONS.alert}<span>${esc(e.warning)}</span></div>`);
    if (mode === 'tun' && !S.app.isAdmin) {
      alerts.push(`<div class="alert warn">${ICONS.alert}<span>for full tunnel mode (TUN)Run the app as admin (on Windows: right-click ← Run as administrator). otherwise select "System proxy" mode.</span></div>`);
    }

    const quickHint = running
      ? (state.ui.ipResult ? '' : '<p class="caption" style="margin:10px 0 0">Press "Test IP" to see exit IP and country.</p>')
      : '';

    root.innerHTML = `
      <div class="dash-grid">
        <section class="card hero-card ${running ? 'is-up' : ''} ${starting ? 'is-starting' : ''}">
          <div class="hero-top">
            <span class="hero-state ${stateClass}"><i></i>${stateLabel}</span>
            <span class="hero-mode-tag">${esc(MODE_LABEL[mode] || mode)}</span>
          </div>
          <div class="hero-main">
            <button class="power-btn ${busy ? 'busy' : ''}" type="button" data-action="toggle-connect" ${starting || state.ui.connectBusy ? 'disabled' : ''} aria-label="${running ? 'Disconnect' : 'Turn on connection'}">
              <span class="power-ico">${ICONS.power}</span>
              ${running ? '<span class="power-hint">Disconnect</span>' : ''}
            </button>
            <div class="hero-copy">
              <h2>${esc(title)}</h2>
              <p>${esc(subtitle)}</p>
              ${running ? `<div class="hero-chips">
                <span class="chip"><span class="chip-dot"></span>Active config: <b>${esc(activeNodeLabel())}</b></span>
                <span class="chip">Connection duration: <b id="uptime-text" class="ltr">${formatUptime(e.startedAt)}</b></span>
                <span class="chip">Local address: <b class="ltr">127.0.0.1:${port}</b></span>
              </div>` : ''}
            </div>
          </div>
          ${alerts.join('')}
          <button class="btn ${running ? 'danger' : 'primary'} btn-connect" type="button" data-action="${(!hasNodes && !running) ? 'add-config' : 'toggle-connect'}" ${starting || state.ui.connectBusy ? 'disabled' : ''}>
            ${busy ? `<span class="spinner ${running ? '' : 'light'}"></span> ${starting ? 'Connecting…' : 'Please wait…'}` : running ? 'Disconnect' : hasNodes ? 'Turn on connection' : 'Add first config'}
          </button>
          <div class="hero-spacer"></div>
          <div class="hero-stats">
            <div class="stat-box"><div class="k">${ICONS.down} Download</div><div class="v down ltr" id="dash-speed-down">${formatBytes(e.speed && e.speed.down, true)}</div></div>
            <div class="stat-box"><div class="k">${ICONS.up} Upload</div><div class="v up ltr" id="dash-speed-up">${formatBytes(e.speed && e.speed.up, true)}</div></div>
            <div class="stat-box"><div class="k">${ICONS.connections} Active connections</div><div class="v" id="dash-active-count">${faNum(e.activeCount || 0)}</div></div>
            <div class="stat-box"><div class="k">${ICONS.chart} All traffic</div><div class="v">${formatBytes((e.totals && e.totals.download || 0) + (e.totals && e.totals.upload || 0))}</div></div>
          </div>
          <div class="spark-wrap"><canvas id="speed-canvas" aria-label="Speed chart"></canvas></div>
        </section>
        <div class="dash-side">
          <section class="card mode-card">
            <h3 class="card-title">${ICONS.route} Connection mode</h3>
            <div class="mode-list">${modes.map((m) => modeOptHtml(m, mode, caps)).join('')}</div>
          </section>
          <section class="card quick-card">
            <div class="quick-row">
              <div>
                <span class="quick-label">${running ? 'Local proxy (HTTP + SOCKS5)' : 'Local proxy port'}</span>
                <button class="copy-addr" type="button" data-action="copy-address" title="Copy address"><span class="ltr">127.0.0.1:${port}</span>${ICONS.copy}</button>
              </div>
              <button class="btn ghost small" type="button" data-action="test-ip" ${!running || state.ui.ipBusy ? 'disabled' : ''}>
                ${state.ui.ipBusy ? '<span class="spinner"></span> Testing…' : 'Test IP'}
              </button>
            </div>
            ${ipResultHtml()}
            ${quickHint}
            <div class="quick-note">
              ${running ? `Active config: <b>${esc(activeNodeLabel())}</b>${S.settings.authEnabled ? ' • Auth enabled' : ''}${mode === 'system' && S.app.platform === 'win32' ? '<br>For use in CMD Open a new window.' : ''}` : 'To start, add a link in Configs or use Subscriptions.'}
            </div>
          </section>
        </div>
      </div>
      <section class="card recent-card">
        <div class="card-head-row">
          <h3 class="card-title">${ICONS.connections} Recent connections</h3>
          <button class="link-btn" type="button" data-action="goto-logs">View all logs ←</button>
        </div>
        <div id="recent-root">${recentRowsHtml()}</div>
      </section>`;
    drawSpark();
  }

  function pushSpark(speed) {
    const down = Math.max(0, Number(speed && speed.down) || 0);
    const up = Math.max(0, Number(speed && speed.up) || 0);
    state.spark.down.push(down);
    state.spark.up.push(up);
    if (state.spark.down.length > 60) state.spark.down.shift();
    if (state.spark.up.length > 60) state.spark.up.shift();
    drawSpark();
  }

  function drawSpark() {
    const c = $('#speed-canvas');
    if (!c || state.view !== 'dashboard') return;
    const rect = c.getBoundingClientRect();
    if (rect.width < 10) return;
    const w = rect.width;
    const h = rect.height || 46;
    const dpr = window.devicePixelRatio || 1;
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph; }
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(148,163,184,.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h - 1.5);
    ctx.lineTo(w, h - 1.5);
    ctx.stroke();
    const down = state.spark.down;
    const up = state.spark.up;
    if (!down.length) return;
    const max = Math.max(1024, ...down, ...up);
    const paint = (arr, color, fill) => {
      if (!arr.length) return;
      const n = Math.max(arr.length, 2);
      const step = w / (n - 1);
      const pts = arr.map((v, i) => [i * step, h - 4 - (v / max) * (h - 12)]);
      if (fill) {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, `${color}55`);
        g.addColorStop(1, `${color}00`);
        ctx.beginPath();
        ctx.moveTo(pts[0][0], h - 1.5);
        for (const [x, y] of pts) ctx.lineTo(x, y);
        ctx.lineTo(pts[pts.length - 1][0], h - 1.5);
        ctx.closePath();
        ctx.fillStyle = g;
        ctx.fill();
      }
      ctx.beginPath();
      pts.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.7;
      ctx.lineJoin = 'round';
      ctx.stroke();
    };
    paint(down, '#34d399', true);
    paint(up, '#38bdf8', false);
  }

  function updateTrafficLive() {
    const S = state.S;
    if (!S) return;
    const e = S.engine;
    const d = $('#dash-speed-down');
    if (d) d.textContent = formatBytes(e.speed && e.speed.down, true);
    const u = $('#dash-speed-up');
    if (u) u.textContent = formatBytes(e.speed && e.speed.up, true);
    const ac = $('#dash-active-count');
    if (ac) ac.textContent = faNum(state.logs.active.length || e.activeCount || 0);
  }

  async function toggleConnect() {
    const S = state.S;
    if (!S || state.ui.connectBusy) return;
    const e = S.engine;
    if (e.status === 'starting') {
      toast('Connection is being established; please wait.', 'info');
      return;
    }
    if (e.status === 'running') {
      state.ui.connectBusy = true;
      if (state.view === 'dashboard') renderDashboard();
      try {
        const res = await api('/api/disconnect', { method: 'POST' });
        state.ui.ipResult = null;
        if (res.state) applyState(res.state);
        if (res.warning) toast(res.warning, 'warn');
        toast('Connection lost.', 'info');
      } catch (err) {
        handleError(err);
        await refreshState();
      } finally {
        state.ui.connectBusy = false;
        if (state.view === 'dashboard') renderDashboard();
        updateTopIpBtn();
      }
      return;
    }
    if (!(S.nodes || []).length) {
      setView('configs');
      toast('To start, first add a config.', 'info');
      openAddConfigModal();
      return;
    }
    state.ui.connectBusy = true;
    if (state.view === 'dashboard') renderDashboard();
    try {
      const res = await api('/api/connect', { method: 'POST' });
      if (res.state) applyState(res.state);
      toast('Connected.', 'success');
      if (S.settings.mode === 'system' && S.app.platform === 'win32') {
        toast('For use in CMD Open a new window so proxy vars are read.', 'info', 7000);
      }
    } catch (err) {
      handleError(err);
      await refreshState();
    } finally {
      state.ui.connectBusy = false;
      if (state.view === 'dashboard') renderDashboard();
      updateTopIpBtn();
    }
  }

  async function setMode(mode) {
    const S = state.S;
    if (!S || state.ui.modeBusy || S.settings.mode === mode) return;
    const caps = S.app.capabilities;
    if (mode === 'system' && !caps.systemProxy) {
      toast(caps.systemProxyReason || 'System proxy not supported on this system.', 'warn');
      return;
    }
    const wasRunning = S.engine.status === 'running' || S.engine.status === 'starting';
    state.ui.modeBusy = true;
    if (state.view === 'dashboard') renderDashboard();
    try {
      if (wasRunning) toast('Connection mode changes; reconnecting…', 'info');
      const res = await api('/api/settings', { method: 'POST', body: { settings: { mode } } });
      if (res.state) applyState(res.state);
      if (res.warning) toast(res.warning, 'warn');
      else toast(wasRunning ? 'Connection mode changed and reconnected.' : `Mode «${TEST_MODE_LABEL[mode]}» Selected.`, 'success');
    } catch (err) {
      handleError(err);
      await refreshState();
    } finally {
      state.ui.modeBusy = false;
      if (state.view === 'dashboard') renderDashboard();
    }
  }

  async function testIp() {
    const S = state.S;
    if (!S) return;
    if (S.engine.status !== 'running') {
      toast('Turn on connection first to test IP.', 'warn');
      return;
    }
    if (state.ui.ipBusy) return;
    state.ui.ipBusy = true;
    updateTopIpBtn();
    if (state.view === 'dashboard') renderDashboard();
    try {
      const res = await api('/api/ip');
      state.ui.ipResult = res;
      toast(`Exit IP: ${res.ip}${res.country ? ` (${res.country})` : ''}`, 'success');
    } catch (err) {
      state.ui.ipResult = null;
      handleError(err);
    } finally {
      state.ui.ipBusy = false;
      updateTopIpBtn();
      if (state.view === 'dashboard') renderDashboard();
    }
  }

  /* ------------------------------- configs ------------------------------- */

  function pingChipHtml(nodeId) {
    if (state.ui.pinging.has(nodeId)) return '<span class="ping-chip testing"><span class="spinner" style="width:11px;height:11px;border-width:1.5px"></span> Test…</span>';
    const e = state.S.engine;
    if (e.status !== 'running' && e.status !== 'starting') return '<span class="ping-chip" title="Turn on connection first to test ping">—</span>';
    const d = e.delays ? e.delays[nodeId] : null;
    if (d == null) return '<span class="ping-chip">Not tested</span>';
    const cls = d < 250 ? 'good' : d < 600 ? 'mid' : 'bad';
    return `<span class="ping-chip ${cls}">${faNum(Math.round(d))} ms</span>`;
  }

  function autoNowText() {
    const S = state.S;
    const name = S.engine.autoNowName || 'Selecting…';
    return `Active: ${name} — Auto select among ${faNum(S.nodes.length)} Config`;
  }

  function ensureConfigsView() {
    const root = $('#configs-root');
    if (!root) return;
    if (!root.dataset.built) {
      root.innerHTML = `
        <div class="page-actions">
          <div class="left-actions">
            <div class="search-inline">${ICONS.search}<input class="input" id="config-search" placeholder="Search name, server, IPport or protocol…" autocomplete="off"></div>
            <select class="input select-compact" id="config-filter-proto" aria-label="Protocol filter"><option value="">All protocols</option></select>
            <select class="input select-compact" id="config-filter-status" aria-label="Status filter"><option value="">All statuses</option><option value="valid">OK</option><option value="warning">Warning</option><option value="invalid">Invalid</option><option value="quarantine">Quarantine</option><option value="favorite">Favorite</option></select>
            <select class="input select-compact" id="config-sort" aria-label="Sort"><option value="name">Name</option><option value="ping">Ping</option><option value="protocol">Protocol</option><option value="host">Server</option><option value="status">Status</option></select>
            <span class="caption" id="configs-count"></span>
          </div>
          <div class="right-actions">
            <button class="btn ghost small" type="button" data-action="select-all-configs" id="btn-select-all">Select all</button>
            <button class="btn ghost small" type="button" data-action="dedupe-configs">Remove duplicates</button>
            <button class="btn ghost small" type="button" data-action="clear-invalid-configs">Remove invalid</button>
            <button class="btn ghost small" type="button" data-action="clear-all-configs">Delete all</button>
            <button class="btn ghost" type="button" data-action="add-subscription">${ICONS.rss} Subscription</button>
            <button class="btn primary" type="button" data-action="add-config">${ICONS.plus} Add</button>
          </div>
        </div>
        <div class="bulk-bar" id="config-bulk-bar" hidden>
          <span id="config-bulk-count">0 selected</span>
          <button class="btn ghost small" type="button" data-action="bulk-favorite">Favorite</button>
          <button class="btn ghost small" type="button" data-action="bulk-tag">Tag</button>
          <button class="btn ghost small" type="button" data-action="bulk-note">Note</button>
          <button class="btn ghost small" type="button" data-action="bulk-quarantine">Quarantine</button>
          <button class="btn ghost small" type="button" data-action="bulk-copy">Copy</button>
          <button class="btn ghost small" type="button" data-action="bulk-export">Export</button>
          <button class="btn danger-ghost small" type="button" data-action="bulk-delete">Delete</button>
          <button class="btn ghost small" type="button" data-action="bulk-clear-selection">Deselect</button>
        </div>
        <div class="card nodes-card" id="configs-list"></div>`;
      root.dataset.built = '1';
      $('#config-search').addEventListener('input', (e) => {
        state.ui.configQuery = e.target.value.trim().toLowerCase();
        renderConfigsList();
      });
      $('#config-filter-proto').addEventListener('change', (e) => { state.configFilter.protocol = e.target.value; renderConfigsList(); });
      $('#config-filter-status').addEventListener('change', (e) => { state.configFilter.status = e.target.value; renderConfigsList(); });
      $('#config-sort').addEventListener('change', (e) => { state.configFilter.sort = e.target.value; renderConfigsList(); });
      updateConfigProtoFilter();
    }
    renderConfigsList();
    updateConfigBulkBar();
  }

  function updateConfigsActions() {
    const btn = $('#btn-ping-all');
    if (!btn || !state.S) return;
    const running = state.S.engine.status === 'running';
    btn.disabled = !running || !(state.S.nodes || []).length || state.ui.pinging.size > 0;
    btn.innerHTML = state.ui.pinging.size > 0
      ? '<span class="spinner"></span> Testing ping…'
      : `${ICONS.connections} Test ping all`;
  }

  function updatePingChips() {
    const root = $('#configs-root');
    if (!root) return;
    $$('[data-ping-id]', root).forEach((el) => { el.innerHTML = pingChipHtml(el.dataset.pingId); });
    const auto = $('#auto-now-text');
    if (auto && state.S) auto.textContent = autoNowText();
    updateConfigsActions();
  }

  function nodeRowHtml(node) {
    const S = state.S;
    const selected = S.selected === node.id;
    const cls = PROTO_CLASS[node.protocol] || 'http';
    const label = PROTO_LABEL[node.protocol] || String(node.protocol || '').toUpperCase();
    const r = (S.results || {})[node.id] || {};
    const delay = (S.engine.delays || {})[node.id];
    const resTxt = [];
    if (r.tcp != null) resTxt.push(`TCP ${faNum(r.tcp)}ms`);
    if (r.realDelay != null) resTxt.push(`Real ${faNum(Math.round(r.realDelay))}ms`);
    if (r.download) resTxt.push(`↓ ${formatBytes(r.download / 8, true)}`);
    const selectedCb = state.selectedNodes.has(node.id) ? 'checked' : '';
    return `<div class="node-row ${selected ? 'selected' : ''} ${node.quarantine ? 'quarantined' : ''} ${node.pinned ? 'pinned' : ''}">
      <span class="node-check"><input type="checkbox" data-select-node="${esc(node.id)}" ${selectedCb}></span>
      <button class="node-radio" type="button" data-action="select-node" data-id="${esc(node.id)}" aria-label="Select ${esc(node.name)}" title="Select config">${ICONS.check}</button>
      <div class="node-proto p-${cls}">${esc(label)}</div>
      <div class="node-main">
        <div class="node-name" title="${esc(node.name)}">${nodeFlag(node) ? nodeFlag(node) + ' ' : ''}${node.favorite ? '★ ' : ''}${node.pinned ? '📌 ' : ''}${esc(node.name)}</div>
        <div class="node-addr">${esc(node.host)}:${esc(node.port)} ${node.tags && node.tags.length ? '• ' + esc(node.tags.join(', ')) : ''}</div>
        ${resTxt.length ? `<div class="node-res">${esc(resTxt.join(' • '))}</div>` : ''}
      </div>
      <div class="node-ping" data-ping-id="${esc(node.id)}">${pingChipHtml(node.id)}</div>
      <div class="node-actions">
        <button class="icon-btn" type="button" data-action="toggle-favorite" data-id="${esc(node.id)}" title="Favorite" aria-label="Favorite">${node.favorite ? '★' : '☆'}</button>
        <button class="icon-btn" type="button" data-action="node-meta" data-id="${esc(node.id)}" title="Details and note" aria-label="Details">${ICONS.info}</button>
        <button class="icon-btn" type="button" data-action="ping-node" data-id="${esc(node.id)}" title="Ping test" aria-label="Ping test">${ICONS.connections}</button>
        <button class="icon-btn" type="button" data-action="copy-node" data-id="${esc(node.id)}" title="Copy link" aria-label="Copy link">${ICONS.copy}</button>
        <button class="icon-btn" type="button" data-action="rename-node" data-id="${esc(node.id)}" title="Rename" aria-label="Rename">${ICONS.edit}</button>
        <button class="icon-btn danger" type="button" data-action="delete-node" data-id="${esc(node.id)}" title="Delete" aria-label="Delete">${ICONS.trash}</button>
      </div>
    </div>`;
  }

  function updateConfigProtoFilter() {
    const sel = $('#config-filter-proto');
    if (!sel || !state.S) return;
    const protos = Array.from(new Set((state.S.nodes || []).map((n) => n.protocol))).sort();
    const cur = sel.value;
    sel.innerHTML = '<option value="">All protocols</option>' + protos.map((p) => `<option value="${esc(p)}" ${p === cur ? 'selected' : ''}>${esc(PROTO_LABEL[p] || p)}</option>`).join('');
  }

  function nodeStatus(node) {
    const r = (state.S && state.S.results && state.S.results[node.id]) || {};
    if (node.quarantine) return 'quarantine';
    // analyze lazily from cached? store doesn't have analysis; compute on client minimal
    return r.lastStatus || '';
  }

  function renderConfigsList() {
    const root = $('#configs-list');
    const S = state.S;
    if (!root || !S) return;
    updateConfigProtoFilter();
    const q = state.ui.configQuery;
    const nodesAll = S.nodes || [];
    const cf = state.configFilter;
    let nodes = nodesAll.slice();
    if (q) nodes = nodes.filter((n) => [n.name, n.host, String(n.port), n.protocol, (n.tags || []).join(' '), n.note || ''].join(' ').toLowerCase().includes(q));
    if (cf.protocol) nodes = nodes.filter((n) => n.protocol === cf.protocol);
    if (cf.status === 'favorite') nodes = nodes.filter((n) => n.favorite);
    if (cf.status === 'quarantine') nodes = nodes.filter((n) => n.quarantine);
    if (cf.status === 'valid' || cf.status === 'warning' || cf.status === 'invalid') {
      nodes = nodes.filter((n) => {
        // client-side quick validity: port + host
        const ok = n.host && n.port && n.outbound && n.outbound.server;
        if (cf.status === 'invalid') return !ok;
        return ok;
      });
    }
    const sorters = {
      name: (a, b) => String(a.name).localeCompare(String(b.name), 'fa'),
      ping: (a, b) => ((state.S.engine.delays || {})[b.id] || 99999) - ((state.S.engine.delays || {})[a.id] || 99999),
      protocol: (a, b) => String(a.protocol).localeCompare(String(b.protocol)),
      host: (a, b) => String(a.host).localeCompare(String(b.host)),
      status: (a, b) => (a.quarantine - b.quarantine) || (b.favorite - a.favorite),
    };
    nodes.sort(sorters[cf.sort] || sorters.name);
    // pinned first
    nodes.sort((a, b) => (b.pinned - a.pinned));

    const showAuto = !q && !cf.protocol && !cf.status;
    const selectedLabel = S.selected === 'auto' ? 'Auto select' : ((nodesAll.find((n) => n.id === S.selected) || {}).name || '—');
    const countEl = $('#configs-count');
    if (countEl) countEl.textContent = `${faNum(nodes.length)} From ${faNum(nodesAll.length)} Config • Active: ${selectedLabel}`;
    if (!nodesAll.length) {
      root.innerHTML = `<div class="empty">
        <div class="empty-icon">${ICONS.server}</div>
        <h3>No config added yet</h3>
        <p> Copy your config links and add them here, or use a subscription. Protocols VLESS، VMess، Trojan، Shadowsocks، Hysteria2، TUIC، AnyTLS، WireGuard، SOCKS5 و HTTP are supported.</p>
        <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
          <button class="btn primary" type="button" data-action="add-config">${ICONS.plus} Add config</button>
          <button class="btn ghost" type="button" data-action="add-subscription">${ICONS.rss} Add subscription</button>
          <button class="btn ghost" type="button" data-action="paste-clipboard-configs">${ICONS.copy} Paste from clipboard</button>
        </div>
      </div>`;
      updateConfigsActions();
      return;
    }
    let html = '';
    if (showAuto) {
      html += `<div class="node-row auto-row ${S.selected === 'auto' ? 'selected' : ''}">
        <span class="node-check"><input type="checkbox" data-select-node="auto" disabled></span>
        <button class="node-radio" type="button" data-action="select-node" data-id="auto" aria-label="Auto select" title="Auto select">${ICONS.check}</button>
        <div class="node-auto">${ICONS.zap}</div>
        <div class="node-main"><div class="node-name">Auto select (fastest)</div><div class="node-addr" id="auto-now-text" style="direction:rtl;text-align:right">${esc(autoNowText())}</div></div>
        <div class="node-ping"><span class="node-proto p-auto">AUTO</span></div>
        <div class="node-actions"></div>
      </div>`;
    }
    if (nodes.length) html += nodes.map(nodeRowHtml).join('');
    else html += `<div class="empty" style="padding:24px"><div class="empty-icon">${ICONS.search}</div><h3>No config found with this filter</h3><p>Change filters.</p></div>`;
    html += `<div class="nodes-foot">Show ${faNum(nodes.length)} From ${faNum(nodesAll.length)} Config</div>`;
    root.innerHTML = html;
    // restore checkbox states
    $$('#configs-list input[data-select-node]').forEach((cb) => {
      const id = cb.dataset.selectNode;
      if (id && id !== 'auto') cb.checked = state.selectedNodes.has(id);
    });
    updateConfigsActions();
    updateConfigBulkBar();
  }

  function openAddConfigModal() {
    openModal({
      title: 'Add config',
      icon: ICONS.plus,
      bodyHtml: `<form id="import-form">
        <div class="field">
          <label>Config links (one link per line)</label>
          <textarea class="input ltr" id="import-text" rows="8" placeholder="vless://...&#10;vmess://...&#10;trojan://...&#10;ss://...&#10;hysteria2://..." required></textarea>
          <span class="hint">You can paste several links on separate lines. Enter subscription links via "Add subscription".</span>
        </div>
        <div class="proto-legend"><span>VLESS</span><span>VMess</span><span>Trojan</span><span>Shadowsocks</span><span>Hysteria2</span><span>TUIC</span><span>AnyTLS</span><span>SOCKS5</span><span>HTTP</span></div>
        <div class="alert info" style="margin-top:12px">${ICONS.info}<span>If a link includes params like Reality، uTLS، WS، gRPC or HTTPUpgrade , it is passed to the internal engine automatically.</span></div>
        <div id="import-error" style="margin-top:10px"></div>
        <div class="modal-foot" style="padding:14px 0 4px">
          <button type="button" class="btn ghost" data-action="close-modal">Cancel</button>
          <button type="submit" class="btn primary" id="import-submit">${ICONS.plus} Add configs</button>
        </div>
      </form>`,
      onMount(root) {
        const form = $('#import-form', root);
        const ta = $('#import-text', root);
        ta.focus();
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const text = ta.value.trim();
          const errBox = $('#import-error', root);
          errBox.innerHTML = '';
          if (!text) { errBox.innerHTML = '<div class="alert error">Enter at least one link.</div>'; return; }
          const btn = $('#import-submit', root);
          btn.disabled = true;
          btn.innerHTML = '<span class="spinner light"></span> Adding…';
          try {
            const res = await api('/api/import', { method: 'POST', body: { text } });
            closeModal();
            if (res.state) applyState(res.state);
            toast(`${faNum(res.added)} Config added.`, 'success');
            if (res.errors && res.errors.length) toast(`${faNum(res.errors.length)} Link not read: ${res.errors[0]}`, 'warn', 7000);
            if (res.warning) toast(res.warning, 'warn');
          } catch (err) {
            errBox.innerHTML = `<div class="alert error">${ICONS.alert}<span>${esc(err.message)}</span></div>`;
            btn.disabled = false;
            btn.innerHTML = `${ICONS.plus} Add configs`;
          }
        });
      },
    });
  }

  async function selectNode(id) {
    try {
      const res = await api('/api/select', { method: 'POST', body: { id } });
      if (res.state) applyState(res.state);
      const label = id === 'auto' ? 'Auto select' : ((state.S.nodes.find((n) => n.id === id) || {}).name || 'Config');
      toast(`Active config: ${label}`, 'success');
    } catch (err) {
      handleError(err);
      await refreshState();
    }
  }

  async function pingNode(id) {
    if (!state.S) return;
    if (state.S.engine.status !== 'running') {
      toast('Turn on connection first to test ping.', 'warn');
      return;
    }
    if (state.ui.pinging.has(id)) return;
    state.ui.pinging.add(id);
    updatePingChips();
    try {
      const res = await api(`/api/nodes/${encodeURIComponent(id)}/ping`, { method: 'POST' });
      if (res.engine && state.S) state.S.engine = { ...state.S.engine, ...res.engine };
      const node = state.S.nodes.find((n) => n.id === id);
      const delay = res.results ? res.results[id] : null;
      toast(delay ? `Ping ${node ? node.name : ''}: ${faNum(Math.round(delay))} ms` : `Ping ${node ? node.name : 'Config'} Failed.`, delay ? 'success' : 'error');
    } catch (err) {
      handleError(err);
    } finally {
      state.ui.pinging.delete(id);
      updatePingChips();
      if (state.view === 'configs') updateConfigsActions();
    }
  }

  async function pingAll() {
    const S = state.S;
    if (!S) return;
    if (S.engine.status !== 'running') {
      toast('Turn on connection first to test ping.', 'warn');
      return;
    }
    const ids = S.nodes.map((n) => n.id);
    if (!ids.length || state.ui.pinging.size) return;
    ids.forEach((id) => state.ui.pinging.add(id));
    updatePingChips();
    updateConfigsActions();
    try {
      const res = await api('/api/ping', { method: 'POST', body: {} });
      if (res.engine && state.S) state.S.engine = { ...state.S.engine, ...res.engine };
      const values = Object.values(res.results || {});
      const ok = values.filter((v) => typeof v === 'number').length;
      toast(`Ping test finished: ${faNum(ok)} From ${faNum(ids.length)} Config responded.`, ok ? 'success' : 'warn');
    } catch (err) {
      handleError(err);
    } finally {
      ids.forEach((id) => state.ui.pinging.delete(id));
      updatePingChips();
      updateConfigsActions();
    }
  }

  async function copyNode(id) {
    const node = state.S && state.S.nodes.find((n) => n.id === id);
    if (!node) return;
    const text = node.raw || JSON.stringify(node.outbound, null, 2);
    const ok = await copyText(text);
    toast(ok ? 'Config link copied.' : 'Copy failed.', ok ? 'success' : 'error');
  }

  function openRenameModal(id) {
    const node = state.S && state.S.nodes.find((n) => n.id === id);
    if (!node) return;
    openModal({
      title: 'Rename config',
      icon: ICONS.edit,
      bodyHtml: `<form id="rename-form"><div class="field"><label>New name</label><input class="input" id="rename-input" maxlength="80" required value="${esc(node.name)}"><div id="rename-error" style="margin-top:10px"></div></div>
        <div class="modal-foot" style="padding:14px 0 4px"><button type="button" class="btn ghost" data-action="close-modal">Cancel</button><button type="submit" class="btn primary" id="rename-submit">${ICONS.save} Save name</button></div></form>`,
      onMount(root) {
        const form = $('#rename-form', root);
        const input = $('#rename-input', root);
        input.focus();
        input.select();
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const name = input.value.trim();
          const errBox = $('#rename-error', root);
          if (!name) { errBox.innerHTML = '<div class="alert error">Name cannot be empty.</div>'; return; }
          const btn = $('#rename-submit', root);
          btn.disabled = true;
          try {
            const res = await api(`/api/nodes/${encodeURIComponent(id)}`, { method: 'PUT', body: { name } });
            closeModal();
            if (res.state) applyState(res.state);
            if (res.warning) toast(res.warning, 'warn');
            toast('Config name changed.', 'success');
          } catch (err) {
            errBox.innerHTML = `<div class="alert error">${esc(err.message)}</div>`;
            btn.disabled = false;
          }
        });
      },
    });
  }

  async function deleteNode(id) {
    const node = state.S && state.S.nodes.find((n) => n.id === id);
    if (!node) return;
    const ok = await askConfirm({ title: 'Delete config', message: `Config «${node.name}» Delete? If active, selection returns to auto.`, confirmLabel: 'Delete config', icon: ICONS.trash });
    if (!ok) return;
    try {
      const res = await api(`/api/nodes/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (res.state) applyState(res.state);
      if (res.warning) toast(res.warning, 'warn');
      toast('Config deleted.', 'success');
    } catch (err) { handleError(err); await refreshState(); }
  }

  /* ----------------------------- subscriptions --------------------------- */

  function subCardHtml(sub) {
    const busy = state.ui.subsBusy.has(sub.id) || state.ui.subsAllBusy;
    const usage = sub.usage || {};
    const used = (usage.download || 0) + (usage.upload || 0);
    const total = usage.total || 0;
    const pct = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0;
    const expire = usage.expire ? new Date(usage.expire * 1000) : null;
    const diff = sub.lastDiff || null;
    return `<div class="card sub-card">
      <div class="sub-head">
        <input type="checkbox" data-select-sub="${esc(sub.id)}" style="margin:0 4px 0 0">
        <div class="sub-ico">${ICONS.rss}</div>
        <div style="min-width:0;flex:1">
          <div class="sub-name" title="${esc(sub.name)}">${esc(sub.name)}</div>
          <div class="sub-url" title="${esc(sub.url || '')}">${esc(sub.url || 'Manual content (no address)')}</div>
        </div>
      </div>
      <div class="sub-meta">
        <span class="badge-soft">${faNum(sub.count || 0)} Config</span>
        <span class="badge-soft">Update: ${esc(relativeTime(sub.updatedAt))}</span>
        ${sub.autoUpdateMin ? `<span class="badge-soft">Auto: every ${faNum(sub.autoUpdateMin)} minute</span>` : ''}
        ${expire ? `<span class="badge-soft">Expiry: ${esc(formatFullTime(expire.getTime()))}</span>` : ''}
        ${total ? `<span class="badge-soft">Usage: ${faNum(pct)}٪</span>` : ''}
      </div>
      ${total ? `<div class="progress-bar" style="margin:6px 0"><div class="progress-fill" style="width:${pct}%"></div></div>` : ''}
      ${sub.lastError ? `<div class="alert error" style="padding:8px 10px;font-size:11px">${esc(sub.lastError)}</div>` : ''}
      ${diff ? `<div class="sub-diff">
        <span class="badge-soft ok">+${faNum((diff.added || []).length)}</span>
        <span class="badge-soft bad">−${faNum((diff.removed || []).length)}</span>
        <span class="badge-soft">~${faNum((diff.changed || []).length)}</span>
        <span class="badge-soft">=${faNum(diff.unchanged || 0)}</span>
        <button class="btn ghost small" type="button" data-action="show-sub-diff" data-id="${esc(sub.id)}">Details</button>
      </div>` : ''}
      <div class="sub-actions">
        <select class="input select-compact" data-sub-auto="${esc(sub.id)}" aria-label="Auto update">
          <option value="0" ${!sub.autoUpdateMin ? 'selected' : ''}>Manual</option>
          <option value="60" ${sub.autoUpdateMin === 60 ? 'selected' : ''}>Every 1 hour</option>
          <option value="360" ${sub.autoUpdateMin === 360 ? 'selected' : ''}>Every 6 hours</option>
          <option value="1440" ${sub.autoUpdateMin === 1440 ? 'selected' : ''}>Every 24 hours</option>
        </select>
        <button class="btn ghost small" type="button" data-action="show-sub-diff" data-id="${esc(sub.id)}">Diff</button>
        <button class="btn ghost small" type="button" data-action="delete-sub" data-id="${esc(sub.id)}" ${state.ui.subsAllBusy ? 'disabled' : ''}>${ICONS.trash} Delete</button>
        <button class="btn small" type="button" data-action="update-sub" data-id="${esc(sub.id)}" ${busy ? 'disabled' : ''}>
          ${state.ui.subsBusy.has(sub.id) ? '<span class="spinner"></span> Updating…' : `${ICONS.refresh} Update`}
        </button>
      </div>
    </div>`;
  }

  function renderSubscriptions() {
    const root = $('#subs-root');
    const S = state.S;
    if (!root || !S) return;
    const subs = S.subscriptions || [];
    root.innerHTML = `
      <div class="subs-top">
        <p>Subscription link (Subscription) enter so its configs are added automatically. On each update, configs of that subscription are replaced with the new version.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn ghost small" type="button" data-action="bulk-delete-subs">${ICONS.trash} Bulk delete</button>
          <button class="btn ghost" type="button" data-action="update-all-subs" ${!subs.length || state.ui.subsAllBusy ? 'disabled' : ''}>${state.ui.subsAllBusy ? '<span class="spinner"></span> Updating…' : `${ICONS.refresh} Update all`}</button>
          <button class="btn primary" type="button" data-action="add-subscription">${ICONS.plus} Add subscription</button>
        </div>
      </div>
      ${subs.length
        ? `<div class="sub-grid">${subs.map(subCardHtml).join('')}</div>`
        : `<div class="card"><div class="empty">
            <div class="empty-icon">${ICONS.rss}</div>
            <h3>No subscription added yet</h3>
            <p>Enter your subscription address to add all its configs at once. If the address is not reachable due to network limits, you can paste the subscription content manually.</p>
            <button class="btn primary" type="button" data-action="add-subscription">${ICONS.plus} Add subscription</button>
          </div></div>`}`;
    state.subsSig = subsSignature();
  }

  function openAddSubscriptionModal() {
    openModal({
      title: 'Add subscription',
      icon: ICONS.rss,
      bodyHtml: `<form id="sub-form">
        <div class="form-grid">
          <div class="field"><label>Subscription name (optional)</label><input class="input" id="sub-name" maxlength="80" placeholder="e.g. main subscription"></div>
          <div class="field"><label>Subscription address (Subscription URL)</label><input class="input ltr" id="sub-url" placeholder="https://example.com/sub/xxxx" autocomplete="off"><span class="hint">The subscription server must return Base64 or a list of links vless/vmess/trojan/ss return.</span></div>
          <div class="field"><label>or paste subscription content here (optional)</label><textarea class="input ltr" id="sub-content" rows="4" placeholder="content Base64 or several links on separate lines"></textarea><span class="hint">If the subscription address is not reachable, copy its content from another app and paste here; in that case the address is not required.</span></div>
        </div>
        <div id="sub-error" style="margin-top:10px"></div>
        <div class="modal-foot" style="padding:14px 0 4px">
          <button type="button" class="btn ghost" data-action="close-modal">Cancel</button>
          <button type="submit" class="btn primary" id="sub-submit">${ICONS.download} Fetch and add subscription</button>
        </div>
      </form>`,
      onMount(root) {
        const form = $('#sub-form', root);
        const nameInput = $('#sub-name', root);
        const urlInput = $('#sub-url', root);
        const contentInput = $('#sub-content', root);
        (urlInput.value ? nameInput : urlInput).focus();
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const url = urlInput.value.trim();
          const content = contentInput.value.trim();
          const errBox = $('#sub-error', root);
          errBox.innerHTML = '';
          if (!url && !content) {
            errBox.innerHTML = '<div class="alert error">Enter subscription address or its content.</div>';
            return;
          }
          if (url && !/^https?:\/\//i.test(url)) {
            errBox.innerHTML = '<div class="alert error">The subscription address must start with http:// or https:// start.</div>';
            return;
          }
          const btn = $('#sub-submit', root);
          btn.disabled = true;
          btn.innerHTML = '<span class="spinner light"></span> Fetching…';
          try {
            const res = await api('/api/subscriptions', { method: 'POST', body: { name: nameInput.value.trim(), url, content: content || undefined } });
            closeModal();
            if (res.state) applyState(res.state);
            if (state.view === 'subscriptions') renderSubscriptions();
            toast(`${faNum(res.added)} Configs added from subscription.`, 'success');
            if (res.errors && res.errors.length) toast(`${faNum(res.errors.length)} Link not read: ${res.errors[0]}`, 'warn', 7000);
            if (res.warning) toast(res.warning, 'warn');
          } catch (err) {
            errBox.innerHTML = `<div class="alert error">${ICONS.alert}<span>${esc(err.message)}</span></div>`;
            btn.disabled = false;
            btn.innerHTML = `${ICONS.download} Fetch and add subscription`;
          }
        });
      },
    });
  }

  async function updateSub(id, silent = false) {
    if (!state.S || state.ui.subsBusy.has(id)) return false;
    state.ui.subsBusy.add(id);
    if (state.view === 'subscriptions') renderSubscriptions();
    try {
      const res = await api(`/api/subscriptions/${encodeURIComponent(id)}/update`, { method: 'POST' });
      if (res.state) applyState(res.state);
      if (res.warning && !silent) toast(res.warning, 'warn');
      if (!silent) toast(`${faNum(res.added)} Subscription configs updated.`, 'success');
      return true;
    } catch (err) {
      if (!silent) handleError(err);
      return false;
    } finally {
      state.ui.subsBusy.delete(id);
      if (state.view === 'subscriptions') renderSubscriptions();
    }
  }

  async function updateAllSubs() {
    const S = state.S;
    if (!S || state.ui.subsAllBusy) return;
    const subs = [...(S.subscriptions || [])];
    if (!subs.length) return;
    state.ui.subsAllBusy = true;
    if (state.view === 'subscriptions') renderSubscriptions();
    let ok = 0;
    let failed = 0;
    let lastState = null;
    for (const sub of subs) {
      state.ui.subsBusy.add(sub.id);
      if (state.view === 'subscriptions') renderSubscriptions();
      try {
        const res = await api(`/api/subscriptions/${encodeURIComponent(sub.id)}/update`, { method: 'POST' });
        if (res && res.state) lastState = res.state;
        if (res && res.warning) toast(res.warning, 'warn');
        ok += 1;
      } catch {
        failed += 1;
      } finally {
        state.ui.subsBusy.delete(sub.id);
      }
    }
    state.ui.subsAllBusy = false;
    if (lastState) applyState(lastState);
    else await refreshState();
    if (state.view === 'subscriptions') renderSubscriptions();
    toast(failed ? `${faNum(ok)} Subscription updated; ${faNum(failed)} items failed.` : `${faNum(ok)} Subscription updated.`, failed ? 'warn' : 'success');
  }

  async function deleteSub(id) {
    const sub = state.S && state.S.subscriptions.find((s) => s.id === id);
    if (!sub) return;
    const ok = await askConfirm({ title: 'Delete subscription', message: `Subscription «${sub.name}» و ${faNum(sub.count || 0)} Delete related configs?`, confirmLabel: 'Delete subscription', icon: ICONS.trash });
    if (!ok) return;
    try {
      const res = await api(`/api/subscriptions/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (res.state) applyState(res.state);
      if (res.warning) toast(res.warning, 'warn');
      toast('Subscription deleted.', 'success');
    } catch (err) { handleError(err); await refreshState(); }
  }

  /* --------------------------------- rules -------------------------------- */

  function routingOptHtml(id, iconName, title, desc, flag) {
    const active = state.S.routingMode === id;
    return `<button class="routing-opt ${active ? 'active' : ''}" type="button" data-action="set-routing-mode" data-mode="${id}">
      <span class="mode-ico">${ICONS[iconName]}</span>
      <span class="routing-info"><strong>${esc(title)}${flag ? ` <span class="mode-flag teal">${esc(flag)}</span>` : ''}</strong><p>${esc(desc)}</p></span>
    </button>`;
  }

  function appActionLabel(action) {
    return action === 'direct' ? 'Direct' : action === 'block' ? 'Blocked' : 'Via proxy';
  }

  function appRuleRowHtml(rule) {
    return `<div class="app-rule-row">
      ${appAvatar(rule.process)}
      <div class="app-rule-name" title="${esc(rule.process)}">${esc(rule.process)}</div>
      <span class="action-pill ${esc(rule.action)}">${esc(appActionLabel(rule.action))}</span>
      <button class="icon-btn danger" type="button" data-action="delete-app-rule" data-id="${esc(rule.id)}" title="Delete rule" aria-label="Delete rule">${ICONS.trash}</button>
    </div>`;
  }

  function renderRules(preserveDrafts = false) {
    const root = $('#rules-root');
    const S = state.S;
    if (!root || !S) return;
    const drafts = preserveDrafts && $('#rule-direct') ? {
      direct: $('#rule-direct').value,
      proxy: $('#rule-proxy').value,
      block: $('#rule-block').value,
    } : null;
    const r = S.rules;
    const directVal = drafts ? drafts.direct : (r.directDomains || []).join('\n');
    const proxyVal = drafts ? drafts.proxy : (r.proxyDomains || []).join('\n');
    const blockVal = drafts ? drafts.block : (r.blockDomains || []).join('\n');
    const appRules = r.appRules || [];

    root.innerHTML = `<div class="rules-stack">
      <section class="card">
        <h3 class="card-title">${ICONS.route} Routing mode</h3>
        <div class="routing-modes">
          ${routingOptHtml('smart', 'zap', 'Smart', 'Iranian sites, direct domains and local network without proxy; the rest via proxy.', 'Suggested')}
          ${routingOptHtml('global', 'globe', 'Global', 'All traffic except local network goes through proxy. Block and app rules still apply.', '')}
          ${routingOptHtml('direct', 'shield', 'Direct', 'No traffic goes through proxy; for debugging or comparison only.', '')}
        </div>
        <div class="rules-toggles">
          <div class="toggle-row"><div><strong>Iranian sites direct</strong><span class="toggle-sub">Domains .ir Iranian sites listed open without proxy (in smart mode).</span></div><button class="switch ${r.iranDirect ? 'on' : ''}" type="button" role="switch" aria-checked="${r.iranDirect ? 'true' : 'false'}" aria-label="Iranian sites direct" data-action="toggle-rule-flag" data-flag="iranDirect"></button></div>
          <div class="toggle-row"><div><strong>Block ads</strong><span class="toggle-sub">Common ad and tracker domains are blocked (in smart mode).</span></div><button class="switch ${r.adBlock ? 'on' : ''}" type="button" role="switch" aria-checked="${r.adBlock ? 'true' : 'false'}" aria-label="Block ads" data-action="toggle-rule-flag" data-flag="adBlock"></button></div>
        </div>
        <div class="alert info" style="margin-top:12px">${ICONS.info}<span>Rule order: ad blocking ← Domain/IP‌blocked ← App rules ← Domains "via proxy"» ← Domains "direct"» ← Iranian sites ← Local network ← Default route.</span></div>
      </section>
      <section class="card">
        <h3 class="card-title">${ICONS.list} Domain rules and IP</h3>
        <p class="caption" style="margin:0 0 12px">One domain per line (e.g. <code class="ltr">example.com</code>) or range IP (like <code class="ltr">1.2.3.0/24</code>) . Subdomains are included automatically.</p>
        <div class="domain-grid">
          <div class="domain-col"><div class="field"><label><span class="dot-mark direct"></span>Always direct</label><textarea class="input" id="rule-direct" placeholder="example.ir&#10;10.0.0.0/8" spellcheck="false">${esc(directVal)}</textarea><span class="hint">These destinations never go through proxy.</span></div></div>
          <div class="domain-col"><div class="field"><label><span class="dot-mark proxy"></span>Always via proxy</label><textarea class="input" id="rule-proxy" placeholder="chatgpt.com&#10;openai.com" spellcheck="false">${esc(proxyVal)}</textarea><span class="hint">Even if in direct or Iranian list, goes via proxy (in smart mode).</span></div></div>
          <div class="domain-col"><div class="field"><label><span class="dot-mark block"></span>Blocked</label><textarea class="input" id="rule-block" placeholder="ads.example.com" spellcheck="false">${esc(blockVal)}</textarea><span class="hint">Connections to these destinations are rejected and logged as "blocked".</span></div></div>
        </div>
        <div class="rules-save-row">
          <span class="caption">On save, rules apply to current connection and it reconnects once.</span>
          <button class="btn primary" type="button" data-action="save-domains" id="save-domains-btn">${ICONS.save} Save domain rules</button>
        </div>
      </section>
      <section class="card">
        <h3 class="card-title">${ICONS.apps} App rules <span class="badge-soft">like Proxifier</span></h3>
        <p class="caption" style="margin:0 0 12px">Specify whether each app goes via proxy, direct, or blocked. In full tunnel mode (TUN) These rules apply to all app traffic; app name on Windows usually <code class="ltr">.exe</code> is (e.g. <code class="ltr">telegram.exe</code>) You can also enter the full executable path.</p>
        <form class="app-form" id="app-rule-form">
          <select class="input" id="app-rule-action" aria-label="App rule behavior"><option value="proxy">Via proxy</option><option value="direct">Direct</option><option value="block">Blocked</option></select>
          <input class="input ltr" id="app-rule-process" list="seen-apps-list" placeholder="telegram.exe or chrome.exe" maxlength="260" autocomplete="off">
          <datalist id="seen-apps-list"></datalist>
          <button class="btn primary" type="submit" id="app-rule-submit">${ICONS.plus} Add rule</button>
        </form>
        <div class="seen-apps" id="seen-apps"></div>
        <div class="app-list" id="app-rules-list">
          ${appRules.length ? appRules.map(appRuleRowHtml).join('') : '<div class="app-empty">No app rules defined yet. For example you can <code class="ltr">telegram.exe</code> direct or block.</div>'}
        </div>
      </section>
      <section class="card">
        <h3 class="card-title">${ICONS.search} Rule simulator</h3>
        <p class="caption" style="margin:0 0 12px">Domain or IP enter app name to see its route.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <input class="input ltr" id="sim-host" placeholder="example.com" style="flex:1;min-width:180px">
          <input class="input ltr" id="sim-process" placeholder="telegram.exe" style="flex:1;min-width:180px">
          <button class="btn primary" type="button" data-action="run-rule-sim">${ICONS.zap} Simulate</button>
        </div>
        <div id="sim-result" class="caption" style="margin-top:8px"></div>
      </section>
    </div>`;

    updateSeenApps();
    const form = $('#app-rule-form', root);
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const processInput = $('#app-rule-process', root);
        const actionSel = $('#app-rule-action', root);
        const processName = processInput.value.trim();
        if (!processName) { toast('Enter app name (e.g. telegram.exe).', 'warn'); processInput.focus(); return; }
        const btn = $('#app-rule-submit', root);
        btn.disabled = true;
        try {
          const res = await api('/api/app-rules', { method: 'POST', body: { process: processName, action: actionSel.value } });
          if (res.state) applyState(res.state);
          if (res.warning) toast(res.warning, 'warn');
          toast(`App rule «${processName}» Added.`, 'success');
          if (state.view === 'rules') renderRules(true);
          const nextInput = $('#app-rule-process');
          if (nextInput) nextInput.focus();
        } catch (err) {
          handleError(err);
          btn.disabled = false;
        }
      });
    }
  }

  function updateSeenApps() {
    if (state.view !== 'rules') return;
    const list = $('#seen-apps');
    const dl = $('#seen-apps-list');
    if (!list) return;
    const names = new Set();
    for (const item of mergeLogs().all) if (item.process) names.add(item.process);
    const arr = Array.from(names).sort((a, b) => a.localeCompare(b, 'en')).slice(0, 12);
    if (dl) dl.innerHTML = arr.map((n) => `<option value="${esc(n)}"></option>`).join('');
    if (!arr.length) {
      list.innerHTML = '<span class="caption">No app seen in logs. After connecting, active app names appear here for quick selection.</span>';
    } else {
      list.innerHTML = '<span class="caption">Apps seen in logs:</span>' + arr.map((n) => `<button type="button" class="app-chip" data-action="fill-app-process" data-process="${esc(n)}">${esc(n)}</button>`).join('');
    }
  }

  function updateRulesLive() {
    const S = state.S;
    if (!S || state.view !== 'rules') return;
    $$('.routing-opt').forEach((btn) => btn.classList.toggle('active', btn.dataset.mode === S.routingMode));
    $$('[data-flag]').forEach((sw) => {
      const flag = sw.dataset.flag;
      const on = Boolean(S.rules[flag]);
      sw.classList.toggle('on', on);
      sw.setAttribute('aria-checked', on ? 'true' : 'false');
    });
  }

  async function setRoutingMode(mode) {
    if (!state.S || state.S.routingMode === mode) return;
    try {
      const res = await api('/api/rules', { method: 'POST', body: { routingMode: mode } });
      if (res.state) applyState(res.state);
      if (res.warning) toast(res.warning, 'warn');
      else toast('Routing mode applied.', 'success');
      if (state.view === 'rules') renderRules(true);
    } catch (err) {
      handleError(err);
      await refreshState();
    }
  }

  async function toggleRuleFlag(flag) {
    if (!state.S || !['iranDirect', 'adBlock'].includes(flag)) return;
    const next = !state.S.rules[flag];
    try {
      const res = await api('/api/rules', { method: 'POST', body: { [flag]: next } });
      if (res.state) applyState(res.state);
      if (res.warning) toast(res.warning, 'warn');
      else toast(next ? 'Rule enabled.' : 'Rule disabled.', 'success');
      if (state.view === 'rules') renderRules(true);
    } catch (err) {
      handleError(err);
      await refreshState();
    }
  }

  async function saveDomains() {
    if (!state.S) return;
    const btn = $('#save-domains-btn');
    const payload = {
      directDomains: $('#rule-direct').value.split(/\r?\n/).map((v) => v.trim()).filter(Boolean),
      proxyDomains: $('#rule-proxy').value.split(/\r?\n/).map((v) => v.trim()).filter(Boolean),
      blockDomains: $('#rule-block').value.split(/\r?\n/).map((v) => v.trim()).filter(Boolean),
    };
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner light"></span> Saving…'; }
    try {
      const res = await api('/api/rules', { method: 'POST', body: payload });
      if (res.state) applyState(res.state);
      if (res.warning) toast(res.warning, 'warn');
      else toast('Domain rules and IP Saved.', 'success');
      if (state.view === 'rules') renderRules(false);
    } catch (err) {
      handleError(err);
      if (btn) { btn.disabled = false; btn.innerHTML = `${ICONS.save} Save domain rules`; }
    }
  }

  async function deleteAppRule(id) {
    try {
      const res = await api(`/api/app-rules/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (res.state) applyState(res.state);
      if (res.warning) toast(res.warning, 'warn');
      toast('App rule deleted.', 'success');
      if (state.view === 'rules') renderRules(true);
    } catch (err) {
      handleError(err);
      await refreshState();
    }
  }

  /* ------------------------------- settings ------------------------------ */

  function settingSwitchHtml(name, on, label) {
    return `<button class="switch ${on ? 'on' : ''}" type="button" role="switch" aria-checked="${on ? 'true' : 'false'}" aria-label="${esc(label)}" data-action="toggle-setting" data-setting="${name}"></button>`;
  }

  function renderSettings() {
    const root = $('#settings-root');
    const S = state.S;
    if (!root || !S) return;
    const s = S.settings;
    const caps = S.app.capabilities;
    const admin = Boolean(S.app.isAdmin);
    state.ui.settingFlags = { ipv6: Boolean(s.ipv6), allowLan: Boolean(s.allowLan), authEnabled: Boolean(s.authEnabled), autoTestAfterImport: Boolean(s.autoTestAfterImport), autoTestAfterUpdate: Boolean(s.autoTestAfterUpdate), autoFailover: Boolean(s.autoFailover) };
    const engineStatusText = S.engine.status === 'running'
      ? `Connected (${TEST_MODE_LABEL[S.engine.mode || s.mode] || ''})`
      : S.engine.status === 'starting' ? 'Connecting…' : S.engine.error ? 'Disconnected (error)' : 'Ready';

    root.innerHTML = `<div class="settings-grid">
      <div class="settings-col">
        <section class="card settings-card">
          <h3 class="card-title">${ICONS.sliders} ${isEn() ? 'Local proxy & network' : 'Local proxy and network'}</h3>
          <div class="form-grid grid-2">
            <div class="field"><label for="set-port">Local proxy port (HTTP + SOCKS5)</label><input class="input ltr" type="number" id="set-port" min="1024" max="65535" value="${esc(s.localPort)}"><span class="hint">Default 2080. In "System proxy" mode this port is given to the OS.</span></div>
            <div class="field"><label for="set-language">Language / Language</label><select class="input" id="set-language"><option value="fa" ${s.language === 'fa' ? 'selected' : ''}>Persian</option><option value="en" ${s.language === 'en' ? 'selected' : ''}>English</option></select></div>
            <div class="field"><label for="set-remote-dns">DNS Remote (DoH)</label><input class="input ltr" id="set-remote-dns" value="${esc(s.remoteDns)}" placeholder="1.1.1.1"><span class="hint">DNS Non-Iranian domains via proxy and with DNS-over-HTTPS resolved so DNS not polluted.</span></div>
            <div class="field" style="grid-column:1/-1"><label for="set-test-url">Ping test and auto-select address</label><input class="input ltr" id="set-test-url" value="${esc(s.testUrl)}"><span class="hint">must respond 204 ; e.g. <code class="ltr">https://cp.cloudflare.com/generate_204</code> or <code class="ltr">https://www.gstatic.com/generate_204</code>.</span></div>
          </div>
          <hr class="divider">
          <div class="setting-row"><div class="setting-text"><strong>Enable IPv6</strong><span>Address IPv6 for tunnel TUN and preference IPv6 in DNS. if your network IPv6 has none you can turn off.</span></div>${settingSwitchHtml('ipv6', Boolean(s.ipv6), 'Enable IPv6')}</div>
          <div class="setting-row"><div class="setting-text"><strong>Stack TUN</strong><span>«mixed» best compatibility. «gvisor» more stable and «system» faster.</span></div><select class="input select-compact" id="set-tun-stack" aria-label="Stack TUN">
            <option value="mixed" ${s.tunStack === 'mixed' ? 'selected' : ''}>mixed (Suggested)</option>
            <option value="gvisor" ${s.tunStack === 'gvisor' ? 'selected' : ''}>gvisor</option>
            <option value="system" ${s.tunStack === 'system' ? 'selected' : ''}>system</option>
          </select></div>
          <div class="setting-row"><div class="setting-text"><strong>Share on local network (LAN)</strong><span>Proxy listens on address 0.0.0.0 so other devices on the network can use it. For security, auth is required.</span></div>${settingSwitchHtml('allowLan', Boolean(s.allowLan), 'Share on LAN')}</div>
          <div class="setting-row"><div class="setting-text"><strong>Local proxy authentication</strong><span>When enabled, client apps must enter proxy username and password.</span></div>${settingSwitchHtml('authEnabled', Boolean(s.authEnabled), 'Proxy auth')}</div>
          <div class="form-grid grid-2" id="auth-fields" style="margin-top:10px;${s.authEnabled ? '' : 'display:none'}">
            <div class="field"><label for="set-auth-user">Username</label><input class="input ltr" id="set-auth-user" value="${esc(s.authUser)}" autocomplete="off"></div>
            <div class="field"><label for="set-auth-pass">Password</label><input class="input ltr" id="set-auth-pass" type="password" value="${esc(s.authPass)}" autocomplete="new-password"></div>
            <div class="field" style="grid-column:1/-1"><span class="hint">If "Share on LAN" is on, username and password are required. By default proxy is only on 127.0.0.1 open.</span></div>
          </div>
          <div class="settings-actions"><span class="caption">${S.engine.status === 'running' ? 'On save, current connection reconnects to apply settings.' : 'Settings saved for next connection.'}</span><button class="btn primary" type="button" data-action="save-settings" id="settings-save">${ICONS.save} Save settings</button></div>
        </section>
        <section class="card settings-card">
          <h3 class="card-title">${ICONS.zap} ${isEn() ? 'Test & auto-select' : 'Test and auto-select settings'}</h3>
          <div class="form-grid grid-2">
            <div class="field"><label for="set-test-workers">Count Worker Test</label><input class="input ltr" type="number" id="set-test-workers" min="1" max="16" value="${esc(s.testWorkers)}"></div>
            <div class="field"><label for="set-test-timeout">Timeout Test (ms)</label><input class="input ltr" type="number" id="set-test-timeout" min="1000" max="60000" value="${esc(s.testTimeoutMs)}"></div>
            <div class="field"><label for="set-speed-bytes">Speed test size (bytes)</label><input class="input ltr" type="number" id="set-speed-bytes" min="100000" max="50000000" value="${esc(s.speedBytes)}"></div>
            <div class="field"><label for="set-auto-mode">Auto-select mode</label><select class="input" id="set-auto-mode">
              <option value="balanced" ${s.autoSelectMode === 'balanced' ? 'selected' : ''}>Balanced</option>
              <option value="fastest" ${s.autoSelectMode === 'fastest' ? 'selected' : ''}>Fastest</option>
              <option value="lowest_latency" ${s.autoSelectMode === 'lowest_latency' ? 'selected' : ''}>Lowest latency</option>
              <option value="most_stable" ${s.autoSelectMode === 'most_stable' ? 'selected' : ''}>Most stable</option>
              <option value="gaming" ${s.autoSelectMode === 'gaming' ? 'selected' : ''}>Gaming</option>
              <option value="streaming" ${s.autoSelectMode === 'streaming' ? 'selected' : ''}>Streaming</option>
            </select></div>
          </div>
          <div class="setting-row"><div class="setting-text"><strong>Auto test after Import</strong><span>TCP All new configs are tested after adding.</span></div>${settingSwitchHtml('autoTestAfterImport', Boolean(s.autoTestAfterImport), 'Auto test Import')}</div>
          <div class="setting-row"><div class="setting-text"><strong>Auto test after subscription update</strong><span></span></div>${settingSwitchHtml('autoTestAfterUpdate', Boolean(s.autoTestAfterUpdate), 'Auto test subscription')}</div>
          <div class="setting-row"><div class="setting-text"><strong>Failover Automatic</strong><span>On active server failure, switch to best available server.</span></div>${settingSwitchHtml('autoFailover', Boolean(s.autoFailover), 'Failover Automatic')}</div>
          <div class="form-grid grid-2" style="margin-top:8px">
            <div class="field"><label for="set-failover-threshold">Threshold Failover (Failure count)</label><input class="input ltr" type="number" id="set-failover-threshold" min="1" max="10" value="${esc(s.failoverThreshold)}"></div>
            <div class="field"><label for="set-failover-interval">Check interval (seconds)</label><input class="input ltr" type="number" id="set-failover-interval" min="10" max="600" value="${esc(s.failoverIntervalSec)}"></div>
          </div>
          <div class="settings-actions"><button class="btn primary" type="button" data-action="save-settings" id="settings-save2">${ICONS.save} Save</button></div>
        </section>
        <section class="card settings-card">
          <h3 class="card-title">${ICONS.terminal} ${isEn() ? 'CMD & terminal usage' : 'Used in CMD and terminal'}</h3>
          <p class="caption" style="margin:0 0 4px">After enabling "System proxy" or "Full tunnel", open a new CMD <b>new</b> window so proxy settings are read:</p>
          <pre class="code-block">curl.exe https://example.com
curl.exe -x http://127.0.0.1:${esc(s.localPort)} https://example.com</pre>
          <p class="caption" style="margin:10px 0 0">Local proxy address: <code class="ltr">127.0.0.1:${esc(s.localPort)}</code> — and HTTP and SOCKS5. If in CMD connection error, try "Full tunnel" (TUN)» mode with admin access. These requests' logs are shown in "Connection logs".</p>
        </section>
      </div>
      <div class="settings-col">
        <section class="card settings-card">
          <h3 class="card-title">${ICONS.cpu} ${isEn() ? 'System & engine' : 'System and engine'}</h3>
          <div class="kv-list">
            <div class="kv-row"><span class="k">Platform</span><span class="v">${esc(S.app.platform)} / ${esc(S.app.arch)}</span></div>
            <div class="kv-row"><span class="k">Admin access</span><span class="v">${admin ? '<span class="ok-mark">Yes</span>' : '<span class="bad-mark">No</span>'}</span></div>
            <div class="kv-row"><span class="k">OS proxy</span><span class="v">${caps.systemProxy ? '<span class="ok-mark">Supported</span>' : '<span class="bad-mark">Not supported</span>'}</span></div>
            <div class="kv-row"><span class="k">Internal engine</span><span class="v">sing-box 1.14.9</span></div>
            <div class="kv-row"><span class="k">Engine status</span><span class="v rtl" id="set-engine-status">${esc(engineStatusText)}</span></div>
            <div class="kv-row"><span class="k">App version</span><span class="v">${esc(S.app.version)}</span></div>
          </div>
          ${!caps.systemProxy ? `<div class="alert warn" style="margin-top:10px">${ICONS.alert}<span>${esc(caps.systemProxyReason || 'System proxy not supported.')}</span></div>` : ''}
          ${S.engine.status === 'running' ? `<div class="alert info" style="margin-top:10px">${ICONS.info}<span>To clean system proxy settings, disconnect first.</span></div>` : ''}
          <div class="settings-btns">
            <button class="btn ghost small" type="button" data-action="cleanup-proxy" ${!caps.systemProxy || S.engine.status === 'running' ? 'disabled' : ''}>${ICONS.eraser} Clean system proxy</button>
            <button class="btn ghost small" type="button" data-action="download-diag">${ICONS.download} Download diagnostics</button>
            <button class="btn ghost small" type="button" data-action="check-engine-update">${ICONS.refresh} Check engine update</button>
          </div>
        </section>
        <section class="card settings-card">
          <h3 class="card-title">${ICONS.save} ${isEn() ? 'Settings profiles' : 'Settings profiles'}</h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">
            <input class="input" id="profile-name" placeholder="Profile name (e.g. Gaming)" style="flex:1;min-width:160px">
            <button class="btn primary small" type="button" data-action="save-profile">Save profile</button>
          </div>
          <div id="profile-list" class="caption"></div>
        </section>
        <section class="card settings-card">
          <h3 class="card-title">${ICONS.shield} ${isEn() ? 'About Sayeban' : 'About Sayeban'}</h3>
          <p class="about-text">Sayeban is a desktop client for routing traffic through proxy and tunnel. Engine <b>sing-box 1.14.9</b> is bundled and no separate tool install is needed. Supported protocols: VLESS (TLS / Reality / WS / gRPC / HTTPUpgrade)، VMess، Trojan، Shadowsocks، Hysteria2، TUIC، AnyTLS، SOCKS5 و HTTP.</p>
          <p class="about-text" style="margin-top:8px">In <b>Full tunnel (TUN)</b> all system traffic including CMD goes through the tunnel and requires admin access. In. In <b>System proxy</b> Windows proxy settings/macOS/GNOME and env vars CMD (Windows) are set.</p>
          <div class="alert info" style="margin-top:12px">${ICONS.info}<span>Real limitation: content of HTTPS connections is encrypted; so for HTTPS Domain/SNI و IP destination is logged, not full path URL. for HTTP domain and path are visible. To see more precise logs, run TUN with admin access.</span></div>
          <div class="alert info" style="margin-top:10px">${ICONS.info}<span>In "Local proxy only" mode OS settings are not changed. To enable env vars CMD on Windows, enable "System proxy" or "Full tunnel" and reopen the CMD window.</span></div>
        </section>
      </div>
    </div>`;
    const list = $('#profile-list');
    if (list) {
      const profiles = (state.S && state.S.profiles) || [];
      list.innerHTML = profiles.length ? profiles.map((p) => `<div style="display:flex;justify-content:space-between;gap:8px;padding:4px 0;border-bottom:1px solid var(--border)"><span>${esc(p.name)}</span><span><button class="btn ghost small" type="button" data-action="apply-profile" data-id="${esc(p.id)}">Apply</button> <button class="btn danger-ghost small" type="button" data-action="delete-profile" data-id="${esc(p.id)}">Delete</button></span></div>`).join('') : 'No profile saved.';
    }
  }

  function updateSettingsLive() {
    const S = state.S;
    if (!S || state.view !== 'settings') return;
    const el = $('#set-engine-status');
    if (!el) return;
    const mode = S.engine.mode || S.settings.mode;
    el.textContent = S.engine.status === 'running'
      ? `Connected (${TEST_MODE_LABEL[mode] || ''})`
      : S.engine.status === 'starting' ? 'Connecting…' : S.engine.error ? 'Disconnected (error)' : 'Ready';
  }

  function toggleSetting(name) {
    if (!['ipv6', 'allowLan', 'authEnabled', 'autoTestAfterImport', 'autoTestAfterUpdate', 'autoFailover'].includes(name)) return;
    state.ui.settingFlags[name] = !state.ui.settingFlags[name];
    const btn = $(`[data-setting="${name}"]`);
    if (btn) {
      btn.classList.toggle('on', state.ui.settingFlags[name]);
      btn.setAttribute('aria-checked', state.ui.settingFlags[name] ? 'true' : 'false');
    }
    if (name === 'authEnabled') {
      const fields = $('#auth-fields');
      if (fields) fields.style.display = state.ui.settingFlags.authEnabled ? '' : 'none';
    }
  }

  async function saveSettings() {
    if (!state.S) return;
    const btn = $('#settings-save');
    const port = Number($('#set-port').value);
    const remoteDns = $('#set-remote-dns').value.trim();
    const testWorkers = Number($('#set-test-workers').value);
    const testTimeoutMs = Number($('#set-test-timeout').value);
    const speedBytes = Number($('#set-speed-bytes').value);
    const autoSelectMode = $('#set-auto-mode').value;
    const failoverThreshold = Number($('#set-failover-threshold').value);
    const failoverIntervalSec = Number($('#set-failover-interval').value);
    const testUrl = $('#set-test-url').value.trim();
    const tunStack = $('#set-tun-stack').value;
    const language = $('#set-language').value;
    const authUser = $('#set-auth-user').value.trim();
    const authPass = $('#set-auth-pass').value;
    const flags = { ipv6: Boolean(state.ui.settingFlags.ipv6), allowLan: Boolean(state.ui.settingFlags.allowLan), authEnabled: Boolean(state.ui.settingFlags.authEnabled), autoTestAfterImport: Boolean(state.ui.settingFlags.autoTestAfterImport), autoTestAfterUpdate: Boolean(state.ui.settingFlags.autoTestAfterUpdate), autoFailover: Boolean(state.ui.settingFlags.autoFailover) };
    if (!Number.isInteger(port) || port < 1024 || port > 65535) { toast('Port must be between 1024 and 65535.', 'warn'); return; }
    if (!remoteDns || remoteDns.includes('://') || /\s/.test(remoteDns)) { toast('Address DNS Remote is invalid (e.g. 1.1.1.1).', 'warn'); return; }
    if (!/^https?:\/\//i.test(testUrl)) { toast('Test ping address must start with http:// or https:// start.', 'warn'); return; }
    if (flags.authEnabled && (!authUser || !authPass)) { toast('Enter username and password for auth.', 'warn'); return; }
    if (flags.allowLan && !flags.authEnabled) { toast('To share on LAN, enable auth first.', 'warn'); return; }
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner light"></span> Saving…'; }
    try {
      const res = await api('/api/settings', { method: 'POST', body: { settings: { localPort: port, remoteDns, testUrl, tunStack, authUser, authPass, testWorkers, testTimeoutMs, speedBytes, autoSelectMode, failoverThreshold, failoverIntervalSec, language, ...flags } } });
      if (res.state) applyState(res.state);
      try { localStorage.setItem('sayeban_lang', language); } catch (e) {}
      if (res.warning) toast(res.warning, 'warn');
      else toast('Settings saved.', 'success');
      if (language !== (document.documentElement.lang || 'fa')) { setTimeout(function(){ location.reload(); }, 400); return; }
      if (state.view === 'settings') renderSettings();
    } catch (err) {
      handleError(err);
      if (btn) { btn.disabled = false; btn.innerHTML = `${ICONS.save} Save settings`; }
    }
  }

  async function cleanupProxy() {
    try {
      const res = await api('/api/system-proxy/cleanup', { method: 'POST' });
      toast(res.message || 'System proxy settings cleaned.', 'success');
      await refreshState();
      if (state.view === 'settings') renderSettings();
    } catch (err) {
      handleError(err);
      await refreshState();
    }
  }

  async function downloadDiagnostics() {
    try {
      const res = await api('/api/diagnostics');
      const payload = { generatedAt: new Date().toISOString(), diagnostics: res.diagnostics, app: res.app };
      downloadBlob(`sayeban-diagnostics-${Date.now()}.json`, JSON.stringify(payload, null, 2), 'application/json');
      toast('Diagnostics report received.', 'success');
    } catch (err) { handleError(err); }
  }

  async function checkEngineUpdate() {
    try {
      const res = await api('/api/tools');
      const latest = res.latest && res.latest.tag ? res.latest.tag : 'Unknown';
      const isNewer = res.latest && res.latest.version && res.latest.version !== res.currentVersion;
      if (!isNewer) {
        toast(`Current version: ${res.current} • Latest version: ${latest} (up to date)`, 'success', 6000);
        return;
      }
      const ok = window.confirm(`New version ${latest} available. Install? (engine must be off)`);
      if (!ok) return;
      toast('Downloading and installing engine…', 'info', 8000);
      const up = await api('/api/tools', { method: 'POST', body: { action: 'update' } });
      toast(up.message || 'Update done. Restart the app.', 'success', 8000);
    } catch (err) { handleError(err); }
  }

  function updateConfigBulkBar() {
    const bar = $('#config-bulk-bar');
    if (!bar) return;
    const n = state.selectedNodes.size;
    if (n > 0) {
      bar.hidden = false;
      const c = $('#config-bulk-count');
      if (c) c.textContent = `${faNum(n)} Config selected`;
    } else {
      bar.hidden = true;
    }
  }

  async function doSmartImport(text) {
    try {
      const preview = await api('/api/import/preview', { method: 'POST', body: { text } });
      const candidates = preview.candidates || [];
      const dupCount = candidates.filter((c) => c.duplicate).length;
      const invalidCount = preview.invalid || 0;
      let bodyHtml = `<div class="alert info" style="margin-bottom:10px">${ICONS.info}<span>${faNum(candidates.length)} Config identified${dupCount ? ` • ${faNum(dupCount)} Duplicate` : ''}${invalidCount ? ` • ${faNum(invalidCount)} Invalid link` : ''}.</span></div>`;
      if (!candidates.length) {
        bodyHtml += `<div class="alert error">No valid config found.</div>`;
      } else {
        bodyHtml += `<div class="import-preview-list">` + candidates.map((c, i) => `
          <label class="import-preview-item">
            <input type="checkbox" data-idx="${i}" ${c.duplicate ? '' : 'checked'}>
            <span class="node-proto p-${esc(PROTO_CLASS[c.node.protocol] || 'http')}">${esc(PROTO_LABEL[c.node.protocol] || c.node.protocol)}</span>
            <span class="import-preview-name">${esc(c.node.name)}</span>
            <span class="import-preview-addr">${esc(c.node.host)}:${esc(c.node.port)}</span>
            ${c.duplicate ? '<span class="badge-soft">Duplicate</span>' : ''}
          </label>`).join('') + `</div>`;
      }
      if (preview.errors && preview.errors.length) {
        bodyHtml += `<div class="alert warn" style="margin-top:10px;font-size:11px">${esc(preview.errors.slice(0, 5).join(' | '))}</div>`;
      }
      closeModal();
      openModal({
        title: 'Preview Import',
        icon: ICONS.plus,
        wide: true,
        bodyHtml: bodyHtml + `<div id="import-error" style="margin-top:10px"></div>
          <div class="modal-foot" style="padding:14px 0 4px">
            <button type="button" class="btn ghost" data-action="close-modal">Cancel</button>
            <button type="button" class="btn primary" id="import-confirm">${ICONS.plus} Add selected</button>
          </div>`,
        onMount(root) {
          const btn = $('#import-confirm', root);
          if (btn) btn.addEventListener('click', async () => {
            const checked = Array.from(root.querySelectorAll('.import-preview-item input[type=checkbox]:checked')).map((cb) => Number(cb.dataset.idx));
            if (!checked.length) { toast('Select at least one config.', 'warn'); return; }
            btn.disabled = true;
            btn.innerHTML = '<span class="spinner light"></span> Adding…';
            try {
              const res = await api('/api/import', { method: 'POST', body: { text, ids: checked, skipDuplicates: false } });
              closeModal();
              if (res.state) applyState(res.state);
              toast(`${faNum(res.added)} Config added.`, 'success');
              if (res.errors && res.errors.length) toast(`${faNum(res.errors.length)} Link not read.`, 'warn', 6000);
              if (res.warning) toast(res.warning, 'warn');
            } catch (err) {
              const errBox = $('#import-error', root);
              if (errBox) errBox.innerHTML = `<div class="alert error">${ICONS.alert}<span>${esc(err.message)}</span></div>`;
              btn.disabled = false;
              btn.innerHTML = `${ICONS.plus} Add selected`;
            }
          });
        },
      });
    } catch (err) {
      handleError(err);
    }
  }

  function openSmartImportModal() {
    openModal({
      title: 'Add config',
      icon: ICONS.plus,
      bodyHtml: `<form id="import-form">
        <div class="field">
          <label>Links, mixed text, Base64، JSON or Clash YAML paste</label>
          <textarea class="input ltr" id="import-text" rows="9" placeholder="vless://...&#10;vmess://...&#10;trojan://...&#10;ss://...&#10;hysteria2://...&#10;or full content Clash YAML" required></textarea>
          <span class="hint">Ctrl+V enter here. You can paste multiple configs in one text; the app detects all. You can also use clipboard directly.</span>
        </div>
        <div class="proto-legend"><span>VLESS</span><span>VMess</span><span>Trojan</span><span>Shadowsocks</span><span>Hysteria2</span><span>TUIC</span><span>AnyTLS</span><span>WireGuard</span><span>SOCKS5</span><span>HTTP</span></div>
        <div id="import-error" style="margin-top:10px"></div>
        <div class="modal-foot" style="padding:14px 0 4px">
          <button type="button" class="btn ghost" data-action="close-modal">Cancel</button>
          <button type="button" class="btn ghost" id="import-clipboard-btn">${ICONS.copy} Paste from clipboard</button>
          <button type="submit" class="btn primary" id="import-submit">${ICONS.search} Preview and check</button>
        </div>
      </form>`,
      onMount(root) {
        const form = $('#import-form', root);
        const ta = $('#import-text', root);
        ta.focus();
        $('#import-clipboard-btn', root).addEventListener('click', async () => {
          try {
            const t = await navigator.clipboard.readText();
            if (t) { ta.value = t; ta.focus(); }
            else toast('Clipboard is empty.', 'warn');
          } catch { toast('Clipboard access failed.', 'warn'); }
        });
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const text = ta.value.trim();
          const errBox = $('#import-error', root);
          errBox.innerHTML = '';
          if (!text) { errBox.innerHTML = '<div class="alert error">Enter at least one link.</div>'; return; }
          const btn = $('#import-submit', root);
          btn.disabled = true;
          btn.innerHTML = '<span class="spinner light"></span> Checking…';
          try {
            await doSmartImport(text);
          } catch (err) {
            errBox.innerHTML = `<div class="alert error">${ICONS.alert}<span>${esc(err.message)}</span></div>`;
            btn.disabled = false;
            btn.innerHTML = `${ICONS.search} Preview and check`;
          }
        });
      },
    });
  }

  function openNodeMetaModal(id) {
    const node = state.S && state.S.nodes.find((n) => n.id === id);
    if (!node) return;
    openModal({
      title: 'Config details and note',
      icon: ICONS.info,
      bodyHtml: `<form id="meta-form">
        <div class="field"><label>Name</label><input class="input" id="meta-name" maxlength="80" value="${esc(node.name)}"></div>
        <div class="field"><label>Tags (comma separated)</label><input class="input" id="meta-tags" value="${esc((node.tags || []).join(', '))}"></div>
        <div class="field"><label>Note</label><textarea class="input" id="meta-note" rows="4">${esc(node.note || '')}</textarea></div>
        <div class="field"><label>Compatibility analysis</label><div id="meta-analysis" class="caption">Checking…</div></div>
        <div id="meta-error" style="margin-top:10px"></div>
        <div class="modal-foot" style="padding:14px 0 4px">
          <button type="button" class="btn ghost" data-action="close-modal">Cancel</button>
          <button type="submit" class="btn primary" id="meta-submit">${ICONS.save} Save</button>
        </div>
      </form>`,
      onMount(root) {
        const form = $('#meta-form', root);
        api(`/api/nodes/${encodeURIComponent(id)}/analysis`).then((res) => {
          const a = res.analysis || {};
          const el = $('#meta-analysis', root);
          if (!el) return;
          const issues = (a.issues || []).map((i) => `<div class="${i.level === 'error' ? 'bad-mark' : 'warn-mark'}">${esc(i.message)}${i.fix ? ' — ' + esc(i.fix) : ''}</div>`).join('') || '<span class="ok-mark">No issue found.</span>';
          el.innerHTML = `<strong>${esc(a.label || a.status)}</strong><div style="margin-top:6px">${issues}</div>`;
        }).catch(() => {});
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const name = $('#meta-name', root).value.trim();
          const tags = $('#meta-tags', root).value.split(',').map((t) => t.trim()).filter(Boolean);
          const note = $('#meta-note', root).value;
          const errBox = $('#meta-error', root);
          errBox.innerHTML = '';
          const btn = $('#meta-submit', root);
          btn.disabled = true;
          try {
            await api(`/api/nodes/${encodeURIComponent(id)}/meta`, { method: 'PUT', body: { name, tags, note } });
            closeModal();
            await refreshState();
            toast('Details saved.', 'success');
          } catch (err) {
            errBox.innerHTML = `<div class="alert error">${esc(err.message)}</div>`;
            btn.disabled = false;
          }
        });
      },
    });
  }

  function networkQualityScore() {
    const S = state.S;
    if (!S) return null;
    const vals = [];
    for (const n of (S.nodes || [])) {
      const r = (S.results || {})[n.id] || {};
      if (r.tcp == null && r.realDelay == null && !r.download) continue;
      let s = 0;
      if (r.tcp != null) s += 20;
      if (r.realDelay != null) s += Math.max(0, 40 - Math.round(r.realDelay) / 10);
      if (r.download) s += Math.min(20, r.download / 250000);
      if (r.jitter != null) s += Math.max(0, 10 - r.jitter / 10);
      if (r.loss != null) s += Math.max(0, 10 - r.loss);
      vals.push(Math.min(100, Math.round(s)));
    }
    if (!vals.length) return null;
    return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
  }

  function renderDiagnostics() {
    const root = $('#diag-root');
    const S = state.S;
    if (!root || !S) return;
    const job = state.job;
    const progress = job ? Math.round((job.done / Math.max(1, job.total)) * 100) : 0;
    const results = S.results || {};
    const nodes = S.nodes || [];
    const rows = nodes.map((n) => {
      const r = results[n.id] || {};
      return `<tr>
        <td>${esc(n.name)}</td>
        <td>${esc(PROTO_LABEL[n.protocol] || n.protocol)}</td>
        <td>${r.tcp != null ? faNum(r.tcp) + ' ms' : '—'}</td>
        <td>${r.realDelay != null ? faNum(Math.round(r.realDelay)) + ' ms' : '—'}</td>
        <td>${r.download ? formatBytes(r.download / 8, true) : '—'}</td>
        <td>${r.upload ? formatBytes(r.upload / 8, true) : '—'}</td>
        <td>${r.ok === false ? '<span class="bad-mark">Failed</span>' : (r.realDelay != null ? '<span class="ok-mark">Success</span>' : '—')}</td>
      </tr>`;
    }).join('');
    root.innerHTML = `
      <div class="page-actions">
        <div class="left-actions">
          <h3 style="margin:0">Diagnostics</h3>
        </div>
        <div class="right-actions">
          <button class="btn ghost small" type="button" data-action="run-tcp-test">${ICONS.connections} Test TCP All</button>
          <button class="btn ghost small" type="button" data-action="run-real-test">${ICONS.zap} Real Delay All</button>
          <button class="btn ghost small" type="button" data-action="run-speed-test">${ICONS.chart} Test speed all</button>
          <button class="btn ghost small" type="button" data-action="select-best-node">${ICONS.check} Select best</button>
          ${job && job.running ? `<button class="btn danger-ghost small" type="button" data-action="cancel-test">${ICONS.x} Cancel</button>` : ''}
        </div>
      </div>
      ${job ? `<div class="card" style="margin-bottom:12px">
        <div class="caption">${esc(job.type)} — ${faNum(job.done)} From ${faNum(job.total)} (${faNum(progress)}٪)${job.canceled ? ' — Cancelled' : ''}${job.running ? ' — Running…' : ' — Finished'}</div>
        <div class="progress-bar"><div class="progress-fill" style="width:${progress}%"></div></div>
      </div>` : ''}
      <div class="card">
        <div class="table-wrap">
          <table class="log-table">
            <thead><tr><th>Config</th><th>Protocol</th><th>TCP</th><th>Real Delay</th><th>Download</th><th>Upload</th><th>Status</th></tr></thead>
            <tbody>${rows || '<tr><td colspan="7" style="text-align:center">No config.</td></tr>'}</tbody>
          </table>
        </div>
        <div class="nodes-foot" style="margin-top:8px">Test TCP No connection VPN Done. Real Delay and speed via a temporary engine instance sing-box measured.</div>
      </div>
      <div class="card" style="margin-top:12px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
          <h3 class="card-title" style="margin:0">${ICONS.chart} Network quality score: ${networkQualityScore() == null ? '—' : faNum(networkQualityScore()) + ' / 100'}</h3>
          <button class="btn ghost small" type="button" data-action="run-network-check">${ICONS.connections} Check DNS و IPv6</button>
        </div>
        ${state.networkCheck ? `<div class="caption" style="margin-top:8px">TCP: ${state.networkCheck.tcp && state.networkCheck.tcp.ok ? 'Success' : 'Failed'} • DNS IPv4: ${state.networkCheck.dns ? 'Success' : 'Failed'} • DNS IPv6: ${state.networkCheck.dnsV6 ? 'Success' : 'Failed'} • IPv6: ${state.networkCheck.ipv6 ? 'Active' : 'Disabled'}</div>` : ''}
      </div>
      <div class="card" style="margin-top:12px">
        <h3 class="card-title">${ICONS.list} Connection events (Timeline)</h3>
        <div id="timeline-root" class="timeline-list"></div>
        <div style="margin-top:8px;display:flex;gap:8px"><button class="btn ghost small" type="button" data-action="refresh-timeline">Update</button><button class="btn ghost small" type="button" data-action="clear-timeline">Clear</button></div>
      </div>`;
    loadTimeline();
  }

  async function loadTimeline() {
    try {
      const res = await api('/api/timeline?limit=100');
      const root = $('#timeline-root');
      if (!root) return;
      const items = res.items || [];
      root.innerHTML = items.length ? items.map((e) => `<div class="timeline-item ${e.ok === false ? 'bad' : 'ok'}"><span class="timeline-time">${esc(formatFullTime(e.t))}</span><span class="timeline-type">${esc(e.type)}</span><span class="timeline-msg">${esc(e.message)}</span></div>`).join('') : '<div class="empty" style="padding:12px"><p>No event recorded.</p></div>';
    } catch { /* ignore */ }
  }

  async function refreshJob() {
    try {
      const res = await api('/api/test/status');
      state.job = res.job;
    } catch { /* ignore */ }
  }

  /* ----------------------------- event wiring ---------------------------- */

  function onGlobalClick(e) {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const action = el.dataset.action;
    switch (action) {
      case 'close-modal':
        if (!$('#modal-root').hidden) closeModal();
        break;
      case 'confirm-yes':
        resolveConfirm(true);
        break;
      case 'confirm-no':
        resolveConfirm(false);
        break;
      case 'toggle-connect': toggleConnect(); break;
      case 'set-mode': setMode(el.dataset.mode); break;
      case 'copy-address': (async () => {
        if (!state.S) return;
        const port = state.S.engine.mixedPort || state.S.settings.localPort;
        const ok = await copyText(`127.0.0.1:${port}`);
        toast(ok ? 'Local proxy address copied.' : 'Copy failed.', ok ? 'success' : 'error');
      })(); break;
      case 'test-ip': testIp(); break;
      case 'goto-logs': setView('logs'); break;
      case 'open-log': {
        const item = findLogItem(el.dataset.logId);
        if (item) openLogDetail(item);
        break;
      }
      case 'add-config': openSmartImportModal(); break;
      case 'add-subscription': openAddSubscriptionModal(); break;
      case 'select-node': selectNode(el.dataset.id); break;
      case 'ping-node': pingNode(el.dataset.id); break;
      case 'ping-all': pingAll(); break;
      case 'copy-node': copyNode(el.dataset.id); break;
      case 'rename-node': openRenameModal(el.dataset.id); break;
      case 'delete-node': deleteNode(el.dataset.id); break;
      case 'update-sub': updateSub(el.dataset.id); break;
      case 'update-all-subs': updateAllSubs(); break;
      case 'delete-sub': deleteSub(el.dataset.id); break;
      case 'show-sub-diff': (async () => {
        const id = el.dataset.id;
        try {
          const res = await api(`/api/subscriptions/${encodeURIComponent(id)}/diff`);
          const d = res.diff;
          if (!d) { toast('No diff recorded.', 'info'); return; }
          const body = `
            <div class="alert info">Added: ${faNum((d.added || []).length)} • Removed: ${faNum((d.removed || []).length)} • Changed: ${faNum((d.changed || []).length)} • Unchanged: ${faNum(d.unchanged || 0)}</div>
            <h4>Added</h4><ul>${(d.added || []).map((x) => `<li>${esc(x.name)}</li>`).join('') || '<li>—</li>'}</ul>
            <h4>Removed</h4><ul>${(d.removed || []).map((x) => `<li>${esc(x.name)}</li>`).join('') || '<li>—</li>'}</ul>
            <h4>Changed</h4><ul>${(d.changed || []).map((x) => `<li>${esc(x.name)}</li>`).join('') || '<li>—</li>'}</ul>`;
          openModal({ title: 'Subscription diff', icon: ICONS.rss, bodyHtml: body, onMount() {} });
        } catch (err) { handleError(err); }
      })(); break;
      case 'bulk-delete-subs': (async () => {
        const ids = Array.from(document.querySelectorAll('input[data-select-sub]:checked')).map((cb) => cb.dataset.selectSub);
        if (!ids.length) { toast('No subscription selected.', 'warn'); return; }
        const ok = await askConfirm({ title: 'Bulk delete subscriptions', message: `${faNum(ids.length)} Delete subscription and its configs?`, confirmLabel: 'Delete', icon: ICONS.trash });
        if (!ok) return;
        try {
          const res = await api('/api/subscriptions/bulk/delete', { method: 'POST', body: { ids } });
          await refreshState();
          toast(`${faNum(res.removed)} Subscription deleted.`, 'success');
        } catch (err) { handleError(err); }
      })(); break;
      case 'set-routing-mode': setRoutingMode(el.dataset.mode); break;
      case 'toggle-rule-flag': toggleRuleFlag(el.dataset.flag); break;
      case 'save-domains': saveDomains(); break;
      case 'run-rule-sim': (async () => {
        const host = ($('#sim-host') || {}).value || '';
        const proc = ($('#sim-process') || {}).value || '';
        const out = $('#sim-result');
        try {
          const res = await api('/api/rules/simulate', { method: 'POST', body: { host: host.trim(), process: proc.trim() } });
          if (out) out.innerHTML = `<strong>${esc(res.route)}</strong> — ${esc(res.reason)}`;
        } catch (err) { if (out) out.textContent = err.message; }
      })(); break;
      case 'delete-app-rule': deleteAppRule(el.dataset.id); break;
      case 'fill-app-process': {
        const input = $('#app-rule-process');
        if (input) { input.value = el.dataset.process || ''; input.focus(); }
        break;
      }
      case 'toggle-setting': toggleSetting(el.dataset.setting); break;
      case 'save-settings': saveSettings(); break;
      case 'save-profile': (async () => {
        const name = (($('#profile-name') || {}).value || '').trim();
        if (!name) { toast('Enter profile name.', 'warn'); return; }
        try {
          await api('/api/profiles', { method: 'POST', body: { action: 'save', name } });
          await refreshState();
          toast('Profile saved.', 'success');
          if (state.view === 'settings') renderSettings();
        } catch (err) { handleError(err); }
      })(); break;
      case 'apply-profile': (async () => {
        try {
          const res = await api('/api/profiles', { method: 'POST', body: { action: 'apply', id: el.dataset.id } });
          if (res.state) applyState(res.state);
          toast('Profile applied.', 'success');
        } catch (err) { handleError(err); }
      })(); break;
      case 'delete-profile': (async () => {
        try {
          await api('/api/profiles', { method: 'POST', body: { action: 'delete', id: el.dataset.id } });
          await refreshState();
          toast('Profile deleted.', 'success');
          if (state.view === 'settings') renderSettings();
        } catch (err) { handleError(err); }
      })(); break;
      case 'cleanup-proxy': cleanupProxy(); break;
      case 'download-diag': downloadDiagnostics(); break;
      case 'check-engine-update': checkEngineUpdate(); break;
      case 'refresh-timeline': loadTimeline(); break;
      case 'run-network-check': (async () => {
        try {
          const res = await api('/api/network/check', { method: 'POST', body: { host: '1.1.1.1', port: 443 } });
          state.networkCheck = res;
          if (state.view === 'diagnostics') renderDiagnostics();
          toast('Network check done.', 'success');
        } catch (err) { handleError(err); }
      })(); break;
      case 'clear-timeline': (async () => { try { await api('/api/timeline/clear', { method: 'POST' }); loadTimeline(); toast('Timeline Cleared.', 'success'); } catch (err) { handleError(err); } })(); break;
      case 'select-all-configs': (async () => {
        if (!state.S) return;
        const all = (state.S.nodes || []).map((n) => n.id);
        const allSelected = all.length > 0 && all.every((id) => state.selectedNodes.has(id));
        if (allSelected) state.selectedNodes.clear(); else all.forEach((id) => state.selectedNodes.add(id));
        renderConfigsList();
      })(); break;
      case 'bulk-clear-selection': state.selectedNodes.clear(); renderConfigsList(); break;
      case 'bulk-delete': (async () => {
        const ids = Array.from(state.selectedNodes);
        if (!ids.length) return;
        const ok = await askConfirm({ title: 'Bulk delete', message: `${faNum(ids.length)} Delete configs?`, confirmLabel: 'Delete', icon: ICONS.trash });
        if (!ok) return;
        try {
          const res = await api('/api/nodes/bulk', { method: 'POST', body: { action: 'delete', ids } });
          state.selectedNodes.clear();
          if (res.state) applyState(res.state);
          toast(`${faNum(res.removed)} Config deleted.`, 'success');
        } catch (err) { handleError(err); }
      })(); break;
      case 'bulk-favorite': (async () => {
        const ids = Array.from(state.selectedNodes);
        if (!ids.length) return;
        try {
          await api('/api/nodes/bulk', { method: 'POST', body: { action: 'favorite', ids, value: true } });
          await refreshState(); toast('Favorite applied.', 'success');
        } catch (err) { handleError(err); }
      })(); break;
      case 'bulk-quarantine': (async () => {
        const ids = Array.from(state.selectedNodes);
        if (!ids.length) return;
        try {
          await api('/api/nodes/bulk', { method: 'POST', body: { action: 'quarantine', ids, value: true } });
          await refreshState(); toast('Configs quarantined.', 'success');
        } catch (err) { handleError(err); }
      })(); break;
      case 'bulk-copy': (async () => {
        const ids = Array.from(state.selectedNodes);
        if (!ids.length) return;
        try {
          const res = await api('/api/nodes/bulk', { method: 'POST', body: { action: 'copy', ids } });
          state.selectedNodes.clear();
          await refreshState();
          toast(`${faNum(res.copied)} Config copied.`, 'success');
        } catch (err) { handleError(err); }
      })(); break;
      case 'bulk-tag': (async () => {
        const ids = Array.from(state.selectedNodes);
        if (!ids.length) return;
        const tag = prompt('Tag:');
        if (!tag) return;
        try {
          await api('/api/nodes/bulk', { method: 'POST', body: { action: 'tag', ids, tag } });
          await refreshState(); toast('Tag applied.', 'success');
        } catch (err) { handleError(err); }
      })(); break;
      case 'bulk-note': (async () => {
        const ids = Array.from(state.selectedNodes);
        if (!ids.length) return;
        const note = prompt('Note:');
        if (note === null) return;
        try {
          await api('/api/nodes/bulk', { method: 'POST', body: { action: 'note', ids, note } });
          await refreshState(); toast('Note saved.', 'success');
        } catch (err) { handleError(err); }
      })(); break;
      case 'bulk-export': (async () => {
        const ids = Array.from(state.selectedNodes);
        if (!ids.length) return;
        try {
          const res = await api(`/api/export?ids=${encodeURIComponent(ids.join(','))}&format=links`);
          downloadBlob('sayeban-configs.txt', res.content, 'text/plain');
          toast(`${faNum(res.count)} Config exported.`, 'success');
        } catch (err) { handleError(err); }
      })(); break;
      case 'dedupe-configs': (async () => {
        try {
          const res = await api('/api/nodes/dedupe', { method: 'POST' });
          await refreshState();
          toast(`${faNum(res.removed)} Duplicate config removed.`, 'success');
        } catch (err) { handleError(err); }
      })(); break;
      case 'clear-all-configs': (async () => {
        if (!state.S || !(state.S.nodes || []).length) return;
        const ok = await askConfirm({ title: 'Delete all', message: 'Delete all configs?', confirmLabel: 'Delete all', icon: ICONS.trash });
        if (!ok) return;
        try {
          const res = await api('/api/nodes/clear', { method: 'POST', body: {} });
          state.selectedNodes.clear();
          await refreshState();
          toast(`${faNum(res.removed)} Config deleted.`, 'success');
        } catch (err) { handleError(err); }
      })(); break;
      case 'clear-invalid-configs': (async () => {
        try {
          const res = await api('/api/nodes/clear', { method: 'POST', body: { invalidOnly: true } });
          await refreshState();
          toast(`${faNum(res.removed)} Invalid config removed.`, 'success');
        } catch (err) { handleError(err); }
      })(); break;
      case 'paste-clipboard-configs': (async () => {
        try {
          const text = await navigator.clipboard.readText();
          if (!text) { toast('Clipboard is empty.', 'warn'); return; }
          await doSmartImport(text);
        } catch (err) { handleError(err); }
      })(); break;
      case 'toggle-favorite': (async () => {
        const id = el.dataset.id;
        const node = state.S && state.S.nodes.find((n) => n.id === id);
        if (!node) return;
        try {
          await api(`/api/nodes/${encodeURIComponent(id)}/meta`, { method: 'PUT', body: { favorite: !node.favorite } });
          await refreshState();
        } catch (err) { handleError(err); }
      })(); break;
      case 'node-meta': openNodeMetaModal(el.dataset.id); break;
      case 'run-tcp-test': (async () => {
        const ids = state.selectedNodes.size ? Array.from(state.selectedNodes) : (state.S ? state.S.nodes.map((n) => n.id) : []);
        if (!ids.length) { toast('No config to test.', 'warn'); return; }
        try {
          await api('/api/test/tcp', { method: 'POST', body: { ids, options: { timeoutMs: state.S.settings.testTimeoutMs } } });
          toast('Test TCP Started.', 'success');
        } catch (err) { handleError(err); }
      })(); break;
      case 'run-real-test': (async () => {
        const ids = state.selectedNodes.size ? Array.from(state.selectedNodes) : (state.S ? state.S.nodes.map((n) => n.id) : []);
        if (!ids.length) { toast('No config to test.', 'warn'); return; }
        try {
          await api('/api/test/real', { method: 'POST', body: { ids, options: { timeoutMs: state.S.settings.testTimeoutMs } } });
          toast('Test Real Delay Started.', 'success');
        } catch (err) { handleError(err); }
      })(); break;
      case 'run-speed-test': (async () => {
        const ids = state.selectedNodes.size ? Array.from(state.selectedNodes) : (state.S ? state.S.nodes.map((n) => n.id) : []);
        if (!ids.length) { toast('No config to test.', 'warn'); return; }
        try {
          await api('/api/test/speed', { method: 'POST', body: { ids, options: { timeoutMs: state.S.settings.testTimeoutMs } } });
          toast('Speed test started.', 'success');
        } catch (err) { handleError(err); }
      })(); break;
      case 'cancel-test': (async () => {
        try { await api('/api/test/cancel', { method: 'POST' }); toast('Test cancelled.', 'warn'); } catch (err) { handleError(err); }
      })(); break;
      case 'select-best-node': (async () => {
        try {
          const res = await api('/api/test/status');
          // pick best by realDelay among results
          const results = res.results || {};
          const nodes = state.S ? state.S.nodes : [];
          let best = null;
          for (const n of nodes) {
            const r = results[n.id] || {};
            if (r.realDelay == null) continue;
            if (!best || r.realDelay < (results[best.id] || {}).realDelay) best = n;
          }
          if (best) { await selectNode(best.id); toast(`Best server: ${best.name}`, 'success'); }
          else toast('Not enough test data.', 'warn');
        } catch (err) { handleError(err); }
      })(); break;
      default: break;
    }
  }

  function wireStatic() {
    $('#nav').addEventListener('click', (e) => {
      const btn = e.target.closest('.nav-item');
      if (btn) setView(btn.dataset.view);
    });
    $('#top-ip-btn').addEventListener('click', testIp);

    $('#log-search').addEventListener('input', (e) => {
      const value = e.target.value.trim().toLowerCase();
      debounce('log-search', () => {
        state.filters.search = value;
        state.logLimit = 150;
        scheduleLogsRender(true);
      }, 120);
    });
    $('#log-app').addEventListener('change', (e) => {
      state.filters.app = e.target.value;
      state.logLimit = 150;
      scheduleLogsRender(true);
    });
    $('#log-status').addEventListener('change', (e) => {
      state.filters.status = e.target.value;
      state.logLimit = 150;
      scheduleLogsRender(true);
    });
    $('#log-route').addEventListener('change', (e) => {
      state.filters.route = e.target.value;
      state.logLimit = 150;
      scheduleLogsRender(true);
    });
    $('#log-pause').addEventListener('click', () => {
      state.logPaused = !state.logPaused;
      updateLogsLiveBadge();
      if (!state.logPaused) scheduleLogsRender(true);
    });
    const groupBtn = $('#log-group');
    if (groupBtn) groupBtn.addEventListener('click', () => {
      state.logGroupByApp = !state.logGroupByApp;
      groupBtn.classList.toggle('primary', state.logGroupByApp);
      scheduleLogsRender(true);
    });
    $('#log-export').addEventListener('click', exportCsv);
    $('#log-clear').addEventListener('click', clearLogs);
    $('#log-more').addEventListener('click', () => {
      state.logLimit += 150;
      scheduleLogsRender(true);
    });
    $('#logs-body').addEventListener('click', (e) => {
      const tr = e.target.closest('tr[data-log-id]');
      if (!tr) return;
      const item = findLogItem(tr.dataset.logId);
      if (item) openLogDetail(item);
    });

    document.addEventListener('click', onGlobalClick);
    document.addEventListener('change', (e) => {
      const autoSel = e.target.closest('select[data-sub-auto]');
      if (autoSel) {
        const id = autoSel.dataset.subAuto;
        const minutes = Number(autoSel.value);
        api(`/api/subscriptions/${encodeURIComponent(id)}/auto`, { method: 'POST', body: { minutes } }).then(() => toast('Auto update set.', 'success')).catch(handleError);
        return;
      }
      const cb = e.target.closest('input[data-select-node]');
      if (!cb) return;
      const id = cb.dataset.selectNode;
      if (id === 'auto') return;
      if (cb.checked) state.selectedNodes.add(id); else state.selectedNodes.delete(id);
      updateConfigBulkBar();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !$('#modal-root').hidden) closeModal();
    });
    window.addEventListener('resize', () => { debounce('resize', drawSpark, 120); });
    setInterval(tickSecond, 1000);
  }

  async function boot() {
    wireStatic();
    buildNav();
    connectEvents();
    let lastErr = null;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      try {
        const data = await api('/api/state');
        state.ready = true;
        applyState(data.state);
        refreshJob();
        setView('dashboard');
        loadLogs();
        return;
      } catch (err) {
        lastErr = err;
        await new Promise((resolve) => setTimeout(resolve, 600));
      }
    }
    const root = $('#dash-root');
    if (root) {
      root.innerHTML = `<div class="card"><div class="empty"><div class="empty-icon">${ICONS.alert}</div><h3>Could not reach internal service</h3><p>${esc(lastErr ? lastErr.message : 'Unknown error')}</p><button class="btn primary" type="button" onclick="location.reload()">Retry</button></div></div>`;
    }
  }

  boot();
})();
