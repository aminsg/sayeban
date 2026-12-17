(() => {
  'use strict';

  const I18N = window.SayebanI18n;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const t = (k) => I18N.t(k);
  const fmtNum = (n) => I18N.fmtNum(n);

  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const ICONS = {
    dashboard: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/></svg>',
    server: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/></svg>',
    rss: '<svg viewBox="0 0 24 24"><path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1"/></svg>',
    route: '<svg viewBox="0 0 24 24"><circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h5a4 4 0 0 0 4-4V7"/></svg>',
    zap: '<svg viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/></svg>',
    connections: '<svg viewBox="0 0 24 24"><path d="M3 12h4l2.5-7 5 14 2.5-7h4"/></svg>',
    extensions: '<svg viewBox="0 0 24 24"><path d="M12 2 4 6v6c0 5 3.4 9.2 8 10 4.6-.8 8-5 8-10V6l-8-4Z"/><path d="m9 12 2 2 4-4"/></svg>',
    sliders: '<svg viewBox="0 0 24 24"><path d="M4 6h8M17 6h3M4 12h2M11 12h9M4 18h10M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="17" cy="18" r="2"/></svg>',
    power: '<svg viewBox="0 0 24 24"><path d="M12 3v9"/><path d="M6.6 6.6a8 8 0 1 0 10.8 0"/></svg>',
    pin: '<svg viewBox="0 0 24 24"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1Z"/></svg>',
    edit: '<svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    qr: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM18 18h3v3h-3zM14 19h2M19 14h2"/></svg>',
    copy: '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>',
    refresh: '<svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5M3 21v-5h5"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    shield: '<svg viewBox="0 0 24 24"><path d="M12 3 4.5 6v6c0 4.4 3 8 7.5 9.5 4.5-1.5 7.5-5.1 7.5-9.5V6L12 3Z"/><path d="m9 12 2 2 4-4"/></svg>',
    globe: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9S14.5 18.3 12 21c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3Z"/></svg>',
    lan: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="6" rx="1.5"/><rect x="3" y="14" width="18" height="6" rx="1.5"/></svg>',
  };

  const COUNTRY_MAP = {
    iran: 'ir', ir: 'ir', germany: 'de', de: 'de', frankfurt: 'de', france: 'fr', fr: 'fr',
    netherlands: 'nl', nl: 'nl', amsterdam: 'nl', usa: 'us', us: 'us', unitedstates: 'us',
    uk: 'gb', gb: 'gb', london: 'gb', canada: 'ca', ca: 'ca', turkey: 'tr', tr: 'tr',
    russia: 'ru', ru: 'ru', japan: 'jp', jp: 'jp', singapore: 'sg', sg: 'sg',
    hongkong: 'hk', hk: 'hk', uae: 'ae', ae: 'ae', dubai: 'ae', switzerland: 'ch', ch: 'ch',
    sweden: 'se', se: 'se', finland: 'fi', fi: 'fi', poland: 'pl', pl: 'pl', austria: 'at', at: 'at',
  };

  function countryCodeOfNode(node) {
    if (!node) return '';
    const hay = `${node.name || ''} ${node.host || ''}`.toLowerCase();
    for (const [k, v] of Object.entries(COUNTRY_MAP)) {
      const re = new RegExp(`(^|[^a-z])${k}([^a-z]|$)`, 'i');
      if (re.test(hay)) return v;
    }
    return '';
  }

  function flagImg(code, size = 18) {
    if (!code || !/^[a-z]{2}$/i.test(code)) return '';
    const cc = code.toLowerCase();
    return `<img src="flags/${cc}.svg" alt="${cc}" width="${size}" height="${Math.round(size * 0.72)}" style="border-radius:3px;flex:none" onerror="this.style.display='none'">`;
  }

  const state = {
    S: null,
    view: 'dashboard',
    sse: null,
    unlocked: false,
    logPaused: false,
    logLimit: 150,
    logGroupByApp: false,
    logs: { active: [], history: [] },
    filters: { search: '', app: '', status: '', route: '' },
    configFilter: { query: '', protocol: '', status: '', pinnedOnly: false, sort: 'pinned' },
    selectedNodes: new Set(),
    job: null,
    trafficHistory: Array.from({ length: 28 }, () => ({ down: 0, up: 0 })),
    dnsLeak: null,
    advPing: null,
    ipResult: null,
    warpScan: null,
    cdnScan: null,
    advisor: null,
    processes: null,
    showProcPicker: false,
    simResult: null,
    netCheck: null,
    dpiProbe: null,
    canaryHistory: null,
    p2pOffer: null,
    guestInfo: null,
    stegoOutput: null,
    ruleSetsStatus: null,
    elevatedStatus: null,
    toolsInfo: null,
    workerBundle: null,
    frontingResults: null,
    busy: { connect: false, dns: false, advPing: false, ip: false, warp: false, warpScan: false, cdnScan: false, tor: false, ruleSets: false, sni: false, bench: false, dpi: false, stego: false, rotateIp: false, canary: false, chaff: false, p2p: false, adaptTls: false, magicFree: false, freeHarvest: false, fronting: false },
  };

  function formatBytes(bytes) {
    const b = Number(bytes || 0);
    if (b < 1024) return `${b.toFixed(0)} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`;
    return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  function formatSpeed(bps) {
    const b = Number(bps || 0);
    if (b < 1024) return `${b.toFixed(0)} B/s`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB/s`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB/s`;
  }

  function maskHost(host) {
    const lock = state.S && state.S.settings && state.S.settings.securityLock;
    if (!lock || !lock.maskSensitive) return String(host || '');
    const h = String(host || '');
    if (h.length <= 6) return '••••••';
    return `${h.slice(0, 3)}••••${h.slice(-3)}`;
  }

  function toast(msg, kind = 'info') {
    const wrap = $('#toasts');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = `toast ${kind === 'err' ? 'is-err' : kind === 'ok' ? 'is-ok' : ''}`;
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => el.remove(), 3800);
  }

  async function api(method, path, body) {
    const res = await fetch(path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    if (data.state) {
      state.S = data.state;
      syncChrome();
    }
    return data;
  }

  function copyText(text) {
    const s = String(text || '');
    if (!s) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(s).then(() => toast(t('common.copied'), 'ok')).catch(() => {});
    } else {
      const ta = document.createElement('textarea');
      ta.value = s;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); toast(t('common.copied'), 'ok'); } catch {}
      ta.remove();
    }
  }

  function applyCompactMode(on) {
    document.body.classList.toggle('compact-sidebar', Boolean(on));
    try { localStorage.setItem('sayeban_compact', on ? '1' : '0'); } catch {}
  }

  function applyLanguageImmediate(lang, persistServer = true) {
    const next = I18N.setLang(lang);
    document.title = `${t('brandName')} — ${t('brandSub')}`;
    syncChrome();
    renderActiveView();
    if (persistServer && state.S) {
      api('POST', '/api/settings', { settings: { language: next } }).catch(() => {});
    }
  }

  function syncChrome() {
    const S = state.S;
    const lang = I18N.getLang();

    if ($('#brand-name')) $('#brand-name').textContent = t('brandName');
    if ($('#brand-sub')) $('#brand-sub').textContent = t('brandSub');
    if ($('#brand-ver')) $('#brand-ver').textContent = t('versionTag');
    if ($('#features-head')) $('#features-head').textContent = t('addedFeatures');
    if ($('#lbl-killswitch')) $('#lbl-killswitch').textContent = t('killSwitch');
    if ($('#lbl-gaming')) $('#lbl-gaming').textContent = t('gamingMode');
    if ($('#lbl-blackout')) $('#lbl-blackout').textContent = t('blackoutMode');
    if ($('#compact-btn-label')) $('#compact-btn-label').textContent = t('compactMode');
    if ($('#lang-btn-fa')) $('#lang-btn-fa').classList.toggle('is-active', lang === 'fa');
    if ($('#lang-btn-en')) $('#lang-btn-en').classList.toggle('is-active', lang === 'en');

    const pageMeta = t(`pages.${state.view}`);
    if (Array.isArray(pageMeta)) {
      if ($('#page-title')) $('#page-title').textContent = pageMeta[0];
      if ($('#page-sub')) $('#page-sub').textContent = pageMeta[1];
    }

    const settings = (S && S.settings) || {};
    const ksOn = Boolean(settings.killSwitch);
    const gmOn = Boolean(settings.gamingMode);
    const boOn = Boolean(settings.blackoutMode);
    if ($('#sidebar-killswitch')) $('#sidebar-killswitch').classList.toggle('is-on', ksOn);
    if ($('#state-killswitch')) $('#state-killswitch').textContent = ksOn ? t('active') : t('inactive');
    if ($('#sidebar-gaming')) $('#sidebar-gaming').classList.toggle('is-on', gmOn);
    if ($('#state-gaming')) $('#state-gaming').textContent = gmOn ? t('active') : t('inactive');
    if ($('#sidebar-blackout')) $('#sidebar-blackout').classList.toggle('is-on', boOn);
    if ($('#state-blackout')) $('#state-blackout').textContent = boOn ? t('active') : t('inactive');

    const eng = (S && S.engine) || {};
    const engStatus = eng.status || 'stopped';
    const up = engStatus === 'running';
    const busy = engStatus === 'starting';

    const chip = $('#engine-chip');
    if (chip) {
      chip.classList.toggle('is-up', up);
      chip.classList.toggle('is-busy', busy);
    }
    if ($('#engine-chip-text')) {
      $('#engine-chip-text').textContent = up ? t('connected') : (busy ? t('connecting') : t('ready'));
    }
    if ($('#sidebar-engine-ver')) {
      $('#sidebar-engine-ver').innerHTML = `${esc(t('engineLabel'))} <bdi class="ltr">${esc(eng.engineVersion || 'sing-box 1.14.9')}</bdi>`;
    }

    const topSt = $('#top-status');
    if (topSt) {
      topSt.classList.toggle('is-up', up);
      topSt.classList.toggle('is-busy', busy);
    }
    if ($('#top-status-text')) {
      $('#top-status-text').textContent = up ? t('connected') : (busy ? t('connecting') : t('ready'));
    }

    const dnsBtn = $('#top-dns-btn');
    if (dnsBtn) {
      const leak = state.dnsLeak && state.dnsLeak.leakDetected;
      dnsBtn.classList.toggle('is-warn', Boolean(leak));
      dnsBtn.classList.toggle('is-safe', !leak);
      $('#top-dns-label').textContent = state.busy.dns
        ? t('topActions.dnsChecking')
        : (leak ? t('topActions.dnsLeak') : t('topActions.dnsSafe'));
    }
    if ($('#top-ping-label')) $('#top-ping-label').textContent = t('topActions.advPing');
    if ($('#top-ip-label')) $('#top-ip-label').textContent = t('topActions.testIp');
    const liveBtn = $('#top-live-btn');
    if (liveBtn) {
      liveBtn.classList.toggle('is-live', !state.logPaused);
      liveBtn.classList.toggle('is-paused', state.logPaused);
      $('#top-live-label').textContent = state.logPaused ? t('topActions.pausedMonitor') : t('topActions.liveMonitor');
    }

    const lockEnabled = Boolean(settings.securityLock && settings.securityLock.enabled);
    if ($('#top-lock-btn')) $('#top-lock-btn').hidden = !lockEnabled;
    if ($('#lock-overlay')) $('#lock-overlay').hidden = !(lockEnabled && !state.unlocked);
    if ($('#lock-title')) $('#lock-title').textContent = t('brandName');
    if ($('#lock-sub')) $('#lock-sub').textContent = t('ext.pinPrompt');
    if ($('#lock-unlock-btn')) $('#lock-unlock-btn').textContent = t('ext.unlockBtn');

    if ($('#app-intel-title')) $('#app-intel-title').textContent = t('logs.appIntelTitle');
    if ($('#app-intel-sub')) $('#app-intel-sub').textContent = t('logs.appIntelSub');
    if ($('#log-search')) $('#log-search').placeholder = t('logs.searchPlaceholder');
    if ($('#log-group')) $('#log-group').textContent = state.logGroupByApp ? t('logs.ungroup') : t('logs.groupByApp');
    if ($('#log-pause')) $('#log-pause').textContent = state.logPaused ? t('logs.resumeLive') : t('logs.pauseLive');
    if ($('#log-export')) $('#log-export').textContent = t('logs.exportCsv');
    if ($('#log-clear')) $('#log-clear').textContent = t('logs.clear');
    if ($('#log-more')) $('#log-more').textContent = t('logs.showMore');
    if ($('#th-time')) $('#th-time').textContent = t('logs.thTime');
    if ($('#th-app')) $('#th-app').textContent = t('logs.thApp');
    if ($('#th-dest')) $('#th-dest').textContent = t('logs.thDest');
    if ($('#th-route')) $('#th-route').textContent = t('logs.thRoute');
    if ($('#th-rule')) $('#th-rule').textContent = t('logs.thRule');
    if ($('#th-vol')) $('#th-vol').textContent = t('logs.thVol');
    if ($('#th-dur')) $('#th-dur').textContent = t('logs.thDur');
    if ($('#th-status')) $('#th-status').textContent = t('logs.thStatus');

    const logStatus = $('#log-status');
    if (logStatus && logStatus.options.length >= 4) {
      logStatus.options[0].textContent = t('logs.allStatuses');
      logStatus.options[1].textContent = t('logs.statusActive');
      logStatus.options[2].textContent = t('logs.statusClosed');
      logStatus.options[3].textContent = t('logs.statusBlocked');
    }
    const logRoute = $('#log-route');
    if (logRoute && logRoute.options.length >= 4) {
      logRoute.options[0].textContent = t('logs.allRoutes');
      logRoute.options[1].textContent = t('logs.routeProxy');
      logRoute.options[2].textContent = t('logs.routeDirect');
      logRoute.options[3].textContent = t('logs.routeBlock');
    }

    renderNav();
  }

  function renderNav() {
    const nav = $('#nav');
    if (!nav) return;
    const S = state.S;
    const nodeCount = S ? (S.nodes || []).length : 0;
    const subs = S ? (S.subscriptions || []) : [];
    let subBadge = '';
    if (subs.length && subs[0].usage && subs[0].usage.total) {
      const u = subs[0].usage;
      const used = (u.upload || 0) + (u.download || 0);
      const pct = Math.max(0, Math.min(100, Math.round((used / u.total) * 100)));
      subBadge = `${pct}%`;
    }
    const items = [
      { id: 'dashboard', icon: 'dashboard', label: t('nav.dashboard') },
      { id: 'configs', icon: 'server', label: t('nav.configs'), badge: nodeCount ? fmtNum(nodeCount) : '' },
      { id: 'subscriptions', icon: 'rss', label: t('nav.subscriptions'), badge: subBadge },
      { id: 'rules', icon: 'route', label: t('nav.rules') },
      { id: 'diagnostics', icon: 'zap', label: t('nav.diagnostics') },
      { id: 'logs', icon: 'connections', label: t('nav.logs'), badge: state.logs.active.length ? fmtNum(state.logs.active.length) : '' },
      { id: 'extensions', icon: 'extensions', label: t('nav.extensions') },
      { id: 'settings', icon: 'sliders', label: t('nav.settings') },
    ];
    nav.innerHTML = items.map((it) => `
      <button type="button" class="nav-item ${state.view === it.id ? 'is-active' : ''}" data-nav="${it.id}">
        ${ICONS[it.icon] || ''}
        <span class="nav-label">${esc(it.label)}</span>
        ${it.badge ? `<span class="nav-badge">${esc(it.badge)}</span>` : ''}
      </button>
    `).join('');
    $$('[data-nav]', nav).forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.nav));
    });
  }

  function switchView(view) {
    state.view = view;
    $$('.view').forEach((v) => { v.hidden = v.dataset.view !== view; });
    syncChrome();
    renderActiveView();
  }

  function getActiveNodeInfo() {
    const S = state.S;
    if (!S) return { label: t('dash.autoServer'), proto: 'AUTO', code: '', ping: null };
    const sel = S.selected || 'auto';
    if (sel === 'warp') return { label: t('dash.warpServer'), proto: 'WireGuard · WARP', code: '', ping: null };
    if (sel === 'tor') return { label: t('dash.torServer'), proto: 'SOCKS5 · Tor Onion', code: '', ping: null };
    if (sel === 'psiphon') return { label: t('dash.psiphonServer'), proto: 'SOCKS5 · Psiphon', code: '', ping: null };
    if (sel === 'dnstt') return { label: t('dash.dnsttServer'), proto: 'DNS Tunnel · DNSTT', code: '', ping: null };
    if (sel === 'i2p') return { label: t('dash.i2pServer'), proto: 'SOCKS5 · I2P Onion', code: '', ping: null };
    if (sel === 'icmp') return { label: t('dash.icmpServer'), proto: 'ICMP · Ping Tunnel', code: '', ping: null };
    if (sel === 'auto') {
      const autoName = S.engine && S.engine.autoNowName;
      return {
        label: autoName ? `${t('dash.autoServer')} (${autoName})` : t('dash.autoServer'),
        proto: 'URLTest · Auto',
        code: '',
        ping: null,
      };
    }
    const n = (S.nodes || []).find((x) => x.id === sel);
    if (!n) return { label: t('dash.autoServer'), proto: 'AUTO', code: '', ping: null };
    const res = (S.results && S.results[n.id]) || {};
    const engDelay = S.engine && S.engine.delays ? S.engine.delays[n.id] : null;
    const ping = engDelay || res.realDelay || res.tcp || null;
    const ob = n.outbound || {};
    const net = (ob.transport && ob.transport.type) ? ob.transport.type.toUpperCase() : 'TCP';
    const sec = ob.tls && ob.tls.enabled ? (ob.tls.reality && ob.tls.reality.enabled ? 'REALITY' : 'TLS') : 'RAW';
    return {
      label: n.name,
      proto: `${String(n.protocol || '').toUpperCase()} · ${net} · ${sec}`,
      code: countryCodeOfNode(n),
      ping,
      node: n,
    };
  }

  function sortedNodes(nodes) {
    const list = [...(nodes || [])];
    list.sort((a, b) => {
      const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
      if (pinDiff !== 0) return pinDiff;
      return (a.createdAt || 0) - (b.createdAt || 0);
    });
    return list;
  }

  function renderDashboard() {
    const root = $('#dash-root');
    if (!root || !state.S) return;
    const S = state.S;
    const eng = S.engine || {};
    const settings = S.settings || {};
    const mode = settings.mode || 'system';
    const routingMode = S.routingMode || 'smart';
    const status = eng.status || 'stopped';
    const isUp = status === 'running';
    const isBusy = status === 'starting' || state.busy.connect;
    const activeInfo = getActiveNodeInfo();
    const nodes = sortedNodes(S.nodes || []);
    const hasWarp = Boolean(settings.warp && settings.warp.enabled && settings.warp.privateKey);
    const hasTor = Boolean(S.tor && S.tor.status === 'running');
    const sidecars = S.sidecars || {};
    const hasPsiphon = Boolean(sidecars.psiphon && sidecars.psiphon.status === 'running');
    const hasDnstt = Boolean(sidecars.dnstt && sidecars.dnstt.status === 'running');
    const hasI2p = Boolean(sidecars.i2p && sidecars.i2p.status === 'running');
    const hasIcmp = Boolean(sidecars.icmp && sidecars.icmp.status === 'running');

    const activeConns = (eng.activeCount != null ? eng.activeCount : state.logs.active.length) || 0;
    const speedDown = formatSpeed(eng.speed ? eng.speed.down : 0);
    const speedUp = formatSpeed(eng.speed ? eng.speed.up : 0);
    const totalDown = formatBytes(eng.totals ? eng.totals.download : 0);
    const totalUp = formatBytes(eng.totals ? eng.totals.upload : 0);
    const pingText = activeInfo.ping ? `${fmtNum(activeInfo.ping)} ms` : '—';

    // Top domains from real logs
    const domainCounts = new Map();
    for (const item of [...state.logs.active, ...state.logs.history.slice(0, 120)]) {
      const h = item && item.host;
      if (!h || h === 'نامشخص' || /^[\d.:]+$/.test(h)) continue;
      const parts = String(h).split('.');
      const short = parts.length >= 2 ? parts.slice(-2).join('.') : h;
      domainCounts.set(short, (domainCounts.get(short) || 0) + 1);
    }
    const topDests = Array.from(domainCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([d]) => d);

    // Subscription quota card
    const sub = (S.subscriptions || []).find((x) => x.usage && x.usage.total) || (S.subscriptions || [])[0] || null;
    let subHtml = '';
    if (!sub) {
      subHtml = `
        <p class="caption">${esc(t('dash.noSub'))}</p>
        <button type="button" class="btn primary small" id="dash-add-sub">${ICONS.plus} ${esc(t('dash.addSubCta'))}</button>
      `;
    } else {
      const u = sub.usage || {};
      const total = Number(u.total || 0);
      const used = Number(u.upload || 0) + Number(u.download || 0);
      const rem = Math.max(0, total - used);
      const pct = total > 0 ? Math.max(2, Math.min(100, Math.round((rem / total) * 100))) : 100;
      const days = u.expire ? Math.max(0, Math.ceil((u.expire * 1000 - Date.now()) / 86400000)) : null;
      subHtml = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <strong style="font-size:13px">${esc(sub.name)}</strong>
          ${days != null ? `<span class="caption">${fmtNum(days)} ${esc(t('dash.daysLeft'))}</span>` : ''}
        </div>
        <div class="caption num" style="margin-top:4px">
          ${total > 0 ? `${esc(formatBytes(rem))} ${esc(t('dash.remainingOf'))} ${esc(formatBytes(total))}` : `${fmtNum(sub.count || 0)} ${esc(t('subs.configsCount'))} · ${esc(t('dash.unlimited'))}`}
        </div>
        <div class="sub-progress"><div class="sub-progress-fill" style="width:${pct}%"></div></div>
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span class="caption">${pct}%</span>
          <button type="button" class="btn ghost small" id="dash-sync-sub" data-sub-id="${esc(sub.id)}">${ICONS.refresh} ${esc(t('dash.renewSub'))}</button>
        </div>
      `;
    }

    const lossText = state.advPing && state.advPing.loss != null ? `${fmtNum(state.advPing.loss)}%` : '0%';
    const dnsSafeText = state.dnsLeak && state.dnsLeak.leakDetected ? t('dash.leakYes') : t('dash.safeNo');

    root.innerHTML = `
      <div class="dash-bento">
        <div class="dash-primary-col">
          <section class="hero-card">
            <div class="hero-top">
              <div class="power-wrap">
                <button type="button" class="power-core ${isUp ? 'is-up' : ''} ${isBusy ? 'is-busy' : ''}" id="hero-power-btn" ${isBusy ? 'disabled' : ''}>
                  ${ICONS.power}
                  <span>${esc(isBusy ? t('powerStarting') : (isUp ? t('powerStop') : t('powerStart')))}</span>
                </button>
              </div>
              <div class="hero-summary">
                <div class="hero-headline">
                  <h2>${esc(isUp ? t('connected') : (isBusy ? t('connecting') : t('ready')))}</h2>
                  <p>${esc(isUp ? t('connectedHint') : t('readyHint'))}</p>
                </div>
                ${eng.error ? `<div class="hero-error">${esc(eng.error)}</div>` : ''}
                ${eng.warning ? `<div class="hero-error" style="border-color:rgba(245,158,11,0.45);color:#fde68a;background:rgba(245,158,11,0.12)">${esc(eng.warning)}</div>` : ''}
                ${eng.binaryExists === false ? `
                  <div class="hero-error">
                    <div>${esc(t('dash.engineMissing'))}</div>
                    <button type="button" class="btn primary small" id="dash-install-engine" style="margin-top:8px" ${(S.installer && S.installer.running) ? 'disabled' : ''}>
                      ${ICONS.refresh} ${esc((S.installer && S.installer.running && S.installer.kind !== 'install-tor') ? (S.installer.message || '...') : t('dash.engineInstall'))}
                    </button>
                    ${(S.installer && S.installer.error && S.installer.kind === 'install-engine') ? `<div style="margin-top:6px">${esc(S.installer.error)}</div>` : ''}
                  </div>` : ''}
                <div class="server-switcher-box">
                  <div class="server-sw-info">
                    ${flagImg(activeInfo.code, 22) || `<span class="proto-tag">${esc((activeInfo.proto || 'AUTO').split(' ')[0])}</span>`}
                    <div class="server-sw-text">
                      <select class="server-sw-select" id="hero-server-select" aria-label="Active Server">
                        <option value="auto" ${S.selected === 'auto' ? 'selected' : ''}>⚡ ${esc(t('dash.autoServer'))}</option>
                        ${hasWarp ? `<option value="warp" ${S.selected === 'warp' ? 'selected' : ''}>☁ ${esc(t('dash.warpServer'))}</option>` : ''}
                        ${hasTor ? `<option value="tor" ${S.selected === 'tor' ? 'selected' : ''}>🧅 ${esc(t('dash.torServer'))}</option>` : ''}
                        ${hasPsiphon ? `<option value="psiphon" ${S.selected === 'psiphon' ? 'selected' : ''}>🌐 ${esc(t('dash.psiphonServer'))}</option>` : ''}
                        ${hasDnstt ? `<option value="dnstt" ${S.selected === 'dnstt' ? 'selected' : ''}>🛰 ${esc(t('dash.dnsttServer'))}</option>` : ''}
                        ${hasI2p ? `<option value="i2p" ${S.selected === 'i2p' ? 'selected' : ''}>🕶 ${esc(t('dash.i2pServer'))}</option>` : ''}
                        ${hasIcmp ? `<option value="icmp" ${S.selected === 'icmp' ? 'selected' : ''}>📡 ${esc(t('dash.icmpServer'))}</option>` : ''}
                        ${nodes.map((n) => {
                          const r = (S.results && S.results[n.id]) || {};
                          const ms = (eng.delays && eng.delays[n.id]) || r.realDelay || r.tcp;
                          const pinPrefix = n.pinned ? '📌 ' : '';
                          return `<option value="${esc(n.id)}" ${S.selected === n.id ? 'selected' : ''}>${pinPrefix}${esc(n.name)}${ms ? ` (${ms}ms)` : ''}</option>`;
                        }).join('')}
                      </select>
                      <div class="server-sw-sub">
                        <span>${esc(activeInfo.proto)}</span>
                        <span>·</span>
                        <span>${fmtNum(nodes.length)} ${esc(t('dash.activeNodeCount'))}</span>
                      </div>
                    </div>
                  </div>
                  <div class="server-sw-metrics">
                    <svg class="spark-ping" viewBox="0 0 60 22" aria-hidden="true">
                      <polyline fill="none" stroke="#2dd4bf" stroke-width="1.8" stroke-linecap="round" points="2,16 12,13 22,17 34,8 46,11 58,5"/>
                    </svg>
                    <span class="ping-pill ltr">${esc(pingText)}</span>
                    <button type="button" class="icon-btn" id="hero-ping-one" title="${esc(t('dash.switchServer'))}">${ICONS.refresh}</button>
                  </div>
                </div>
              </div>
            </div>

            <div class="kpi-strip">
              <div class="kpi-tile">
                <span class="kpi-label">${esc(t('dash.activeConns'))}</span>
                <strong class="kpi-val">${fmtNum(activeConns)}</strong>
                <span class="kpi-sub">${esc(t('dash.maxLimit'))}</span>
              </div>
              <div class="kpi-tile">
                <span class="kpi-label">${esc(t('dash.livePing'))}</span>
                <strong class="kpi-val ltr">${esc(pingText)}</strong>
                <span class="kpi-sub">${esc(t('dash.stable'))}</span>
              </div>
              <div class="kpi-tile">
                <span class="kpi-label">${esc(t('dash.uploadSpeed'))}</span>
                <strong class="kpi-val ltr">${esc(speedUp)}</strong>
                <span class="kpi-sub is-indigo">${esc(t('dash.totalUp'))}: <bdi class="ltr">${esc(totalUp)}</bdi></span>
              </div>
              <div class="kpi-tile">
                <span class="kpi-label">${esc(t('dash.downloadSpeed'))}</span>
                <strong class="kpi-val ltr">${esc(speedDown)}</strong>
                <span class="kpi-sub">${esc(t('dash.totalDown'))}: <bdi class="ltr">${esc(totalDown)}</bdi></span>
              </div>
            </div>

            <div class="live-chart-wrap">
              <div class="live-chart-head">
                <strong>${esc(t('dash.liveChartTitle'))}</strong>
                <div class="legend-dots">
                  <span><i style="background:#2dd4bf"></i> ${esc(t('dash.downloadSpeed'))}</span>
                  <span><i style="background:#818cf8"></i> ${esc(t('dash.uploadSpeed'))}</span>
                </div>
              </div>
              <canvas id="speed-canvas" width="760" height="145"></canvas>
            </div>
          </section>

          <section class="card" style="border-color:rgba(45,212,191,0.34);background:linear-gradient(135deg,rgba(45,212,191,0.08),rgba(56,189,248,0.05))">
            <div class="card-head-row">
              <h3 class="card-title">${ICONS.zap} ${esc(t('dash.magicFreeTitle'))}</h3>
              <button type="button" class="btn ghost small" id="dash-open-freehub">${ICONS.extensions} ${esc(t('dash.magicFreeHubBtn'))}</button>
            </div>
            <p class="caption" style="margin:4px 0 12px">${esc(t('dash.magicFreeSub'))}</p>
            <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center">
              <button type="button" class="btn primary" id="dash-magic-free" ${state.busy.magicFree ? 'disabled' : ''}>
                ${ICONS.zap} ${esc(state.busy.magicFree ? t('dash.magicFreeWorking') : t('dash.magicFreeBtn'))}
              </button>
              <span class="caption">${fmtNum(S.freeFeedsCount || 3)} ${esc(I18N.getLang() === 'en' ? 'curated free feeds + WARP + Fragment' : 'منبع رایگان معتبر + WARP + ضدسانسور خودکار')}</span>
            </div>
          </section>

          <section class="card">
            <div class="card-head-row">
              <h3 class="card-title">${ICONS.connections} ${esc(t('dash.trafficAnalysis'))}</h3>
              <button type="button" class="btn ghost small" id="dash-view-logs">${esc(t('dash.viewFullLogs'))}</button>
            </div>
            <div class="analysis-card">
              <div>
                <div style="font-size:13px;font-weight:700">${esc(t('dash.monitoringReady'))}</div>
                <p class="caption" style="margin:4px 0 8px">${esc(t('dash.monitoringHint'))}</p>
                <div class="caption">${esc(t('dash.topDestinations'))}:</div>
                <div class="dest-chips">
                  ${(topDests.length ? topDests : ['Cloudflare', 'DNS-Over-HTTPS', 'sing-box']).map((d) => `<span class="dest-chip ltr">${esc(d)}</span>`).join('')}
                </div>
                <div class="analysis-foot">
                  <span>${esc(t('dash.dnsLeakLabel'))}: <strong>${esc(dnsSafeText)}</strong></span>
                  <span>${esc(t('dash.packetLossLabel'))}: <strong class="ltr">${esc(lossText)}</strong></span>
                  <span>${esc(t('dash.activeProtoLabel'))}: <strong class="ltr">${esc(activeInfo.proto)}</strong></span>
                </div>
              </div>
              <div class="radar-wrap" aria-hidden="true">
                <svg class="radar-svg" viewBox="0 0 160 160">
                  <defs>
                    <radialGradient id="radarBg" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stop-color="rgba(45,212,191,0.22)"/>
                      <stop offset="100%" stop-color="rgba(15,23,42,0.05)"/>
                    </radialGradient>
                  </defs>
                  <circle cx="80" cy="80" r="68" fill="url(#radarBg)" stroke="rgba(56,189,248,0.28)" stroke-width="1"/>
                  <circle cx="80" cy="80" r="46" fill="none" stroke="rgba(56,189,248,0.18)" stroke-dasharray="3 3"/>
                  <circle cx="80" cy="80" r="24" fill="none" stroke="rgba(45,212,191,0.28)"/>
                  <line x1="12" y1="80" x2="148" y2="80" stroke="rgba(56,189,248,0.14)"/>
                  <line x1="80" y1="12" x2="80" y2="148" stroke="rgba(56,189,248,0.14)"/>
                  <path class="radar-sweep" d="M80,80 L80,12 A68,68 0 0,1 136,44 Z" fill="rgba(45,212,191,0.22)"/>
                  <circle cx="80" cy="80" r="4" fill="#2dd4bf"/>
                  <circle cx="106" cy="54" r="3" fill="#38bdf8"/>
                  <circle cx="54" cy="98" r="2.5" fill="#818cf8"/>
                </svg>
              </div>
            </div>
          </section>

          ${renderAdvisorCardHtml()}
        </div>

        <aside class="dash-side-col">
          <section class="card">
            <div class="card-head-row"><h3 class="card-title">${ICONS.route} ${esc(t('dash.connectionMode'))}</h3></div>
            <div class="mode-list">
              <button type="button" class="mode-card-btn ${mode === 'tun' ? 'is-active' : ''}" data-mode="tun">
                <span class="mode-icon">${ICONS.shield}</span>
                <span class="mode-copy">
                  <strong>${esc(t('dash.tunTitle'))}</strong>
                  <small>${esc(t('dash.tunSub'))}</small>
                </span>
                <span class="mode-tag">${esc(settings.gamingMode ? t('dash.gamingUdp') : t('dash.recommended'))}</span>
              </button>
              <button type="button" class="mode-card-btn ${mode === 'system' ? 'is-active' : ''}" data-mode="system" ${S.app && S.app.capabilities && !S.app.capabilities.systemProxy ? 'disabled' : ''}>
                <span class="mode-icon">${ICONS.globe}</span>
                <span class="mode-copy">
                  <strong>${esc(t('dash.sysTitle'))}</strong>
                  <small>${esc(t('dash.sysSub'))}</small>
                </span>
                <span class="mode-tag">${esc(t('dash.noAdmin'))}</span>
              </button>
              <button type="button" class="mode-card-btn ${mode === 'local' ? 'is-active' : ''}" data-mode="local">
                <span class="mode-icon">${ICONS.lan}</span>
                <span class="mode-copy">
                  <strong>${esc(t('dash.localTitle'))}</strong>
                  <small>${esc(t('dash.localSub'))}</small>
                </span>
                <span class="mode-tag">${esc(t('dash.manual'))}</span>
              </button>
            </div>
          </section>

          <section class="card">
            <div class="card-head-row"><h3 class="card-title">${ICONS.zap} ${esc(t('dash.smartRouting'))}</h3></div>
            <div class="route-seg">
              <button type="button" class="route-seg-btn ${routingMode === 'global' ? 'is-active' : ''}" data-route-mode="global">${esc(t('dash.routeGlobal'))}</button>
              <button type="button" class="route-seg-btn ${routingMode === 'smart' ? 'is-active' : ''}" data-route-mode="smart">${esc(t('dash.routeSmart'))}</button>
              <button type="button" class="route-seg-btn ${routingMode === 'direct' ? 'is-active' : ''}" data-route-mode="direct">${esc(t('dash.routeDirect'))}</button>
            </div>
            <label class="check-row" style="margin-top:10px;margin-bottom:0">
              <input type="checkbox" id="dash-iran-bypass" ${S.rules && S.rules.iranDirect ? 'checked' : ''}>
              <span style="font-size:12px">${esc(t('dash.routeBypassIr'))}</span>
            </label>
          </section>

          <section class="card">
            <div class="card-head-row"><h3 class="card-title">${ICONS.lan} ${esc(t('dash.localPortCard'))}</h3></div>
            <div class="port-box">
              <span class="port-addr ltr">${settings.allowLan ? '0.0.0.0' : '127.0.0.1'}:${esc(eng.mixedPort || settings.localPort || 2080)}</span>
              <span class="caption">HTTP / SOCKS5</span>
            </div>
            <div class="port-actions">
              <button type="button" class="btn ghost small" style="flex:1" id="dash-copy-port">${ICONS.copy} ${esc(t('dash.copyPort'))}</button>
              <button type="button" class="btn ghost small" style="flex:1" id="dash-lan-share">${ICONS.qr} ${esc(t('dash.lanShareBtn'))}</button>
              <button type="button" class="btn ghost small" style="flex:1" id="dash-test-conn">${ICONS.refresh} ${esc(t('dash.testConn'))}</button>
            </div>
          </section>

          <section class="card">
            <div class="card-head-row"><h3 class="card-title">${ICONS.rss} ${esc(t('dash.subCardTitle'))}</h3></div>
            ${subHtml}
          </section>
        </aside>
      </div>
    `;

    $('#hero-power-btn', root)?.addEventListener('click', toggleConnection);
    $('#dash-install-engine', root)?.addEventListener('click', () => runInstall('install-engine'));
    $('#hero-server-select', root)?.addEventListener('change', async (e) => {
      try {
        await api('POST', '/api/select', { id: e.target.value });
        renderDashboard();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#hero-ping-one', root)?.addEventListener('click', () => runAdvancedPing());
    $('#dash-open-freehub', root)?.addEventListener('click', () => switchView('extensions'));
    $('#dash-magic-free', root)?.addEventListener('click', async () => {
      state.busy.magicFree = true;
      renderDashboard();
      try {
        const res = await api('POST', '/api/free/quick-connect', { connect: true });
        const summary = (res.steps && res.steps[0]) || t('common.success');
        toast(summary, res.engineWarning ? 'info' : 'ok');
        if (res.engineWarning) toast(res.engineWarning, 'err');
      } catch (err) {
        toast(err.message, 'err');
      } finally {
        state.busy.magicFree = false;
        renderDashboard();
      }
    });
    $('#dash-view-logs', root)?.addEventListener('click', () => switchView('logs'));
    $$('[data-mode]', root).forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await api('POST', '/api/settings', { settings: { mode: btn.dataset.mode } });
          renderDashboard();
        } catch (err) { toast(err.message, 'err'); }
      });
    });
    $$('[data-route-mode]', root).forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await api('POST', '/api/rules', { routingMode: btn.dataset.routeMode });
          renderDashboard();
        } catch (err) { toast(err.message, 'err'); }
      });
    });
    $('#dash-iran-bypass', root)?.addEventListener('change', async (e) => {
      try {
        await api('POST', '/api/rules', { iranDirect: e.target.checked });
        renderDashboard();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#dash-copy-port', root)?.addEventListener('click', () => {
      copyText(`127.0.0.1:${eng.mixedPort || settings.localPort || 2080}`);
    });
    $('#dash-lan-share', root)?.addEventListener('click', openLanShareModal);
    $('#dash-test-conn', root)?.addEventListener('click', () => runIpCheck());
    $('#dash-add-sub', root)?.addEventListener('click', () => switchView('subscriptions'));
    $('#dash-sync-sub', root)?.addEventListener('click', async (e) => {
      const id = e.currentTarget.dataset.subId;
      try {
        await api('POST', `/api/subscriptions/${id}/update`, {});
        toast(t('common.success'), 'ok');
        renderDashboard();
      } catch (err) { toast(err.message, 'err'); }
    });
    bindAdvisorHandlers(root);

    drawTrafficChart();
  }

  async function refreshAdvisor() {
    try {
      const res = await api('GET', '/api/advisor');
      state.advisor = res;
      if (state.view === 'dashboard') renderDashboard();
      else if (state.view === 'diagnostics') renderDiagnostics();
      else if (state.view === 'settings') renderSettings();
    } catch {}
  }

  function renderAdvisorCardHtml() {
    const adv = state.advisor;
    const list = (adv && adv.suggestions) || [];
    const lang = I18N.getLang();
    return `
      <section class="card">
        <div class="card-head-row">
          <h3 class="card-title">${ICONS.zap} ${esc(t('advisor.title'))}</h3>
          <button type="button" class="btn ghost small" data-adv-refresh="1">${ICONS.refresh} ${esc(t('advisor.refresh'))}</button>
        </div>
        ${list.length === 0
          ? `<div class="caption">${esc(t('advisor.allGood'))}</div>`
          : `<div class="advisor-list">
              ${list.slice(0, 4).map((s, idx) => `
                <div class="advisor-item sev-${esc(s.severity || 'low')}">
                  <div class="advisor-copy">
                    <div class="advisor-head">
                      <span class="sev-pill">${esc(t(`advisor.${s.severity || 'low'}`))}</span>
                      <span>${esc(lang === 'en' ? s.titleEn : s.titleFa)}</span>
                    </div>
                    <div class="caption">${esc(lang === 'en' ? s.descEn : s.descFa)}</div>
                  </div>
                  <button type="button" class="btn primary small" data-adv-apply="${idx}">
                    ${esc(lang === 'en' ? s.actionLabelEn : s.actionLabelFa)}
                  </button>
                </div>
              `).join('')}
            </div>`
        }
      </section>
    `;
  }

  function bindAdvisorHandlers(root) {
    $('[data-adv-refresh]', root)?.addEventListener('click', refreshAdvisor);
    $$('[data-adv-apply]', root).forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.dataset.advApply);
        const s = state.advisor && state.advisor.suggestions && state.advisor.suggestions[idx];
        if (!s || !s.action) return;
        try {
          if (s.action.type === 'open-diagnostics') {
            switchView('diagnostics');
            return;
          }
          if (s.action.type === 'open-rules') {
            switchView('rules');
            return;
          }
          if (s.action.type === 'open-editor') {
            const node = (state.S.nodes || []).find((x) => x.id === s.action.nodeId);
            if (node) {
              switchView('configs');
              window.SayebanEditor.open({
                node,
                nodes: state.S.nodes || [],
                hasWarp: Boolean(state.S.settings && state.S.settings.warp && state.S.settings.warp.enabled),
                hasTor: Boolean(state.S.tor && state.S.tor.status === 'running'),
                onSave: async (payload, nodeId) => {
                  await api('PUT', `/api/nodes/${nodeId}`, payload);
                  toast(t('common.success'), 'ok');
                  refreshAdvisor();
                  renderConfigs();
                },
              });
            }
            return;
          }
          await api('POST', '/api/advisor/apply', { action: s.action });
          toast(t('common.success'), 'ok');
          await refreshAdvisor();
          renderActiveView();
        } catch (err) { toast(err.message, 'err'); }
      });
    });
  }

  function drawTrafficChart() {
    const canvas = $('#speed-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle gridlines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 4; i++) {
      const y = (h / 5) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const pts = state.trafficHistory;
    const maxVal = Math.max(1024 * 10, ...pts.map((p) => Math.max(p.down, p.up)));

    const drawCurve = (key, strokeColor, fillTop, fillBottom) => {
      const coords = pts.map((p, i) => ({
        x: (i / Math.max(1, pts.length - 1)) * w,
        y: h - 10 - ((p[key] / maxVal) * (h - 24)),
      }));
      ctx.beginPath();
      ctx.moveTo(coords[0].x, coords[0].y);
      for (let i = 1; i < coords.length; i++) {
        const cx = (coords[i - 1].x + coords[i].x) / 2;
        ctx.bezierCurveTo(cx, coords[i - 1].y, cx, coords[i].y, coords[i].x, coords[i].y);
      }
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, fillTop);
      grad.addColorStop(1, fillBottom);
      ctx.fillStyle = grad;
      ctx.fill();
    };

    drawCurve('up', '#818cf8', 'rgba(129, 140, 248, 0.24)', 'rgba(129, 140, 248, 0)');
    drawCurve('down', '#2dd4bf', 'rgba(45, 212, 191, 0.30)', 'rgba(45, 212, 191, 0)');
  }

  /* ------------------------------ Configs View ----------------------------- */
  function openPasteModal() {
    const root = $('#modal-root');
    if (!root) return;
    root.hidden = false;
    root.innerHTML = `
      <div class="modal-backdrop" id="paste-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h3>${esc(t('configs.addLink'))}</h3>
            <button type="button" class="icon-btn" id="paste-close">✕</button>
          </div>
          <div class="modal-body">
            <label class="field">
              <span>VLESS / VMess / Trojan / SS / Hysteria2 / TUIC / WireGuard / Clash YAML / JSON / Base64</span>
              <textarea class="input ltr" id="paste-text" rows="7" placeholder="vless://...&#10;trojan://..."></textarea>
            </label>
            <div class="ed-error" id="paste-err"></div>
          </div>
          <div class="modal-foot">
            <div class="modal-foot-btns">
              <button type="button" class="btn ghost" id="paste-cancel">${esc(t('common.cancel'))}</button>
              <button type="button" class="btn primary" id="paste-submit">${esc(t('configs.addLink'))}</button>
            </div>
          </div>
        </div>
      </div>
    `;
    const close = () => { root.hidden = true; root.innerHTML = ''; };
    $('#paste-close', root)?.addEventListener('click', close);
    $('#paste-cancel', root)?.addEventListener('click', close);
    $('#paste-backdrop', root)?.addEventListener('click', (e) => { if (e.target.id === 'paste-backdrop') close(); });
    $('#paste-submit', root)?.addEventListener('click', async () => {
      const text = ($('#paste-text', root)?.value || '').trim();
      if (!text) return;
      try {
        const res = await api('POST', '/api/import', { text });
        toast(`${fmtNum(res.added)} ${t('subs.configsCount')}`, 'ok');
        close();
        renderConfigs();
      } catch (err) {
        if ($('#paste-err', root)) $('#paste-err', root).textContent = err.message;
      }
    });
  }

  function openQrModal(node) {
    const root = $('#modal-root');
    if (!root || !node) return;
    const link = node.raw || JSON.stringify(node.outbound || {});
    const masked = state.S && state.S.settings && state.S.settings.securityLock && state.S.settings.securityLock.maskSensitive;
    root.hidden = false;
    root.innerHTML = `
      <div class="modal-backdrop" id="qr-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h3>${esc(t('editor.qrTitle'))}</h3>
            <button type="button" class="icon-btn" id="qr-close">✕</button>
          </div>
          <div class="modal-body" style="text-align:center">
            <div style="font-weight:700;margin-bottom:10px">${esc(node.name)}</div>
            ${window.SayebanQR ? window.SayebanQR.renderSvg(link, 224) : ''}
            <p class="caption" style="margin-top:10px">${esc(t('editor.qrHint'))}</p>
            <textarea class="input ltr" rows="3" readonly style="margin-top:8px">${esc(masked ? '••••••••••••••••' : link)}</textarea>
          </div>
          <div class="modal-foot">
            <div class="modal-foot-btns">
              <button type="button" class="btn ghost" id="qr-copy">${ICONS.copy} ${esc(t('configs.copyLink'))}</button>
              <button type="button" class="btn primary" id="qr-done">${esc(t('common.close'))}</button>
            </div>
          </div>
        </div>
      </div>
    `;
    const close = () => { root.hidden = true; root.innerHTML = ''; };
    $('#qr-close', root)?.addEventListener('click', close);
    $('#qr-done', root)?.addEventListener('click', close);
    $('#qr-backdrop', root)?.addEventListener('click', (e) => { if (e.target.id === 'qr-backdrop') close(); });
    $('#qr-copy', root)?.addEventListener('click', () => copyText(link));
  }

  function renderConfigs() {
    const root = $('#configs-root');
    if (!root || !state.S) return;
    const S = state.S;
    const allNodes = S.nodes || [];
    const results = S.results || {};
    const engDelays = (S.engine && S.engine.delays) || {};
    const hasWarp = Boolean(S.settings && S.settings.warp && S.settings.warp.enabled && S.settings.warp.privateKey);
    const hasTor = Boolean(S.tor && S.tor.status === 'running');
    const q = state.configFilter.query.trim().toLowerCase();

    const filtered = allNodes.filter((n) => {
      if (state.configFilter.pinnedOnly && !n.pinned) return false;
      if (state.configFilter.protocol && n.protocol !== state.configFilter.protocol) return false;
      if (q) {
        const hay = `${n.name} ${n.host} ${n.protocol} ${(n.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const getDelay = (n) => {
      const r = results[n.id] || {};
      return engDelays[n.id] || r.realDelay || r.tcp || 999999;
    };

    filtered.sort((a, b) => {
      const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
      if (pinDiff !== 0) return pinDiff;
      if (state.configFilter.sort === 'ping' || state.configFilter.sort === 'pinned') {
        const d = getDelay(a) - getDelay(b);
        if (d !== 0) return d;
      }
      return String(a.name).localeCompare(String(b.name));
    });

    const pinnedList = filtered.filter((n) => n.pinned);
    const otherList = filtered.filter((n) => !n.pinned);
    const protocols = Array.from(new Set(allNodes.map((n) => n.protocol).filter(Boolean)));
    const selCount = state.selectedNodes.size;

    const circuitBreakers = (S.engine && S.engine.circuitBreakers) || {};

    const nodeCardHtml = (n) => {
      const r = results[n.id] || {};
      const ms = engDelays[n.id] || r.realDelay || r.tcp || null;
      const isSelected = S.selected === n.id;
      const isChecked = state.selectedNodes.has(n.id);
      const cb = circuitBreakers[n.id];
      const pingClass = ms == null ? '' : (ms < 220 ? 'is-good' : ms < 550 ? 'is-mid' : 'is-bad');
      const detourName = n.detourNodeId
        ? (n.detourNodeId === 'warp' ? 'WARP' : n.detourNodeId === 'tor' ? 'Tor' : ((allNodes.find((x) => x.id === n.detourNodeId) || {}).name || n.detourNodeId))
        : '';

      return `
        <div class="node-row ${isSelected ? 'is-selected' : ''} ${n.pinned ? 'is-pinned' : ''}" data-node-id="${esc(n.id)}">
          <div class="node-main">
            <input type="checkbox" class="node-chk" data-chk="${esc(n.id)}" ${isChecked ? 'checked' : ''} style="width:16px;height:16px;accent-color:var(--teal)">
            ${flagImg(countryCodeOfNode(n), 20)}
            <span class="proto-tag">${esc(n.protocol)}</span>
            <div class="node-meta">
              <div class="node-title">
                <span>${esc(n.name)}</span>
                ${n.quarantine ? `<span class="badge-warn">${esc(t('configs.quarantinedBadge'))}</span>` : ''}
                ${cb && cb.open ? `<span class="badge-danger" title="${esc(cb.reason || '')}">${esc(t('configs.circuitOpenBadge'))}</span>` : ''}
                ${r.throttled ? `<span class="badge-warn">${esc(t('configs.throttledBadge'))}${r.decayRatio ? ` (${r.decayRatio}%)` : ''}</span>` : ''}
                ${detourName ? `<span class="nav-badge" style="font-size:10px">${esc(t('configs.chainTag'))} ${esc(detourName)}</span>` : ''}
              </div>
              <div class="node-sub">
                <span class="ltr">${esc(maskHost(n.host))}:${esc(n.port)}</span>
                ${n.outbound && n.outbound.transport ? `<span class="ltr">${esc(n.outbound.transport.type.toUpperCase())}</span>` : ''}
                ${n.outbound && n.outbound.tls && n.outbound.tls.enabled ? `<span class="ltr">${n.outbound.tls.reality ? 'REALITY' : 'TLS'}</span>` : ''}
              </div>
            </div>
          </div>
          <div class="node-actions">
            <span class="ping-badge ${pingClass} ltr">${ms ? `${fmtNum(ms)} ms` : '—'}</span>
            ${cb && cb.open ? `<button type="button" class="btn small ghost" data-act="reset-circuit" data-id="${esc(n.id)}">${esc(t('configs.resetCircuit'))}</button>` : ''}
            ${n.quarantine ? `<button type="button" class="btn small ghost" data-act="unquarantine" data-id="${esc(n.id)}">${esc(t('configs.releaseQuarantine'))}</button>` : ''}
            <button type="button" class="btn small ${isSelected ? 'primary' : 'ghost'}" data-act="select" data-id="${esc(n.id)}">
              ${esc(isSelected ? t('configs.selectedNode') : t('configs.connectNode'))}
            </button>
            <button type="button" class="icon-btn ${n.pinned ? 'is-pinned' : ''}" data-act="pin" data-id="${esc(n.id)}" title="${esc(n.pinned ? t('configs.unpin') : t('configs.pin'))}">${ICONS.pin}</button>
            <button type="button" class="icon-btn" data-act="fp-audit" data-id="${esc(n.id)}" title="Fingerprint Drift Guard">${ICONS.shield}</button>
            <button type="button" class="icon-btn" data-act="adapt-tls" data-id="${esc(n.id)}" title="${esc(t('configs.adaptTlsBtn'))}">${ICONS.route}</button>
            <button type="button" class="icon-btn ${n.spa && n.spa.enabled ? 'is-pinned' : ''}" data-act="spa" data-id="${esc(n.id)}" title="${esc(t('configs.spaBtn'))}">${ICONS.extensions}</button>
            <button type="button" class="icon-btn" data-act="edit" data-id="${esc(n.id)}" title="${esc(t('configs.editFull'))}">${ICONS.edit}</button>
            <button type="button" class="icon-btn" data-act="cdn" data-id="${esc(n.id)}" title="${esc(t('configs.cleanIpBtn'))}">${ICONS.zap}</button>
            <button type="button" class="icon-btn" data-act="qr" data-id="${esc(n.id)}" title="${esc(t('configs.qrCode'))}">${ICONS.qr}</button>
            <button type="button" class="icon-btn" data-act="copy" data-id="${esc(n.id)}" title="${esc(t('configs.copyLink'))}">${ICONS.copy}</button>
            <button type="button" class="icon-btn" data-act="ping" data-id="${esc(n.id)}" title="${esc(t('configs.pingOne'))}">${ICONS.refresh}</button>
            <button type="button" class="icon-btn is-danger" data-act="del" data-id="${esc(n.id)}" title="${esc(t('configs.deleteOne'))}">${ICONS.trash}</button>
          </div>
        </div>
      `;
    };

    root.innerHTML = `
      <div class="toolbar-row">
        <div class="toolbar-group">
          <button type="button" class="btn primary small" id="cfg-new-btn">${ICONS.plus} ${esc(t('configs.newConfig'))}</button>
          <button type="button" class="btn ghost small" id="cfg-paste-btn">${ICONS.plus} ${esc(t('configs.addLink'))}</button>
          <button type="button" class="btn ghost small" id="cfg-test-tcp">${ICONS.zap} ${esc(t('configs.testAllTcp'))}</button>
          <button type="button" class="btn ghost small" id="cfg-cdn-scan">${ICONS.globe} ${esc(t('configs.cleanIpBtn'))}</button>
          <button type="button" class="btn ghost small" id="cfg-rotate-ip" ${state.busy.rotateIp ? 'disabled' : ''}>${ICONS.refresh} ${esc(t('configs.rotateIpBtn'))}</button>
          <button type="button" class="btn ghost small" id="cfg-dedupe">${esc(t('configs.dedupe'))}</button>
          <button type="button" class="btn ghost small" id="cfg-prune-dead">${ICONS.trash} ${esc(t('configs.pruneDead'))}</button>
          <button type="button" class="btn ghost small" id="cfg-export">${ICONS.copy} ${esc(t('configs.exportAll'))}</button>
        </div>
        <div class="toolbar-group" style="flex:1;min-width:260px">
          <div class="search-box">
            <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></svg>
            <input type="search" id="cfg-search" value="${esc(state.configFilter.query)}" placeholder="${esc(t('configs.searchPlaceholder'))}">
          </div>
          <select class="input select-compact" id="cfg-proto">
            <option value="">${esc(t('configs.allProtocols'))}</option>
            ${protocols.map((pr) => `<option value="${esc(pr)}" ${state.configFilter.protocol === pr ? 'selected' : ''}>${esc(pr.toUpperCase())}</option>`).join('')}
          </select>
          <select class="input select-compact" id="cfg-sort">
            <option value="pinned" ${state.configFilter.sort === 'pinned' ? 'selected' : ''}>${esc(t('configs.sortPinned'))}</option>
            <option value="ping" ${state.configFilter.sort === 'ping' ? 'selected' : ''}>${esc(t('configs.sortPing'))}</option>
            <option value="name" ${state.configFilter.sort === 'name' ? 'selected' : ''}>${esc(t('configs.sortName'))}</option>
          </select>
          <button type="button" class="btn small ${state.configFilter.pinnedOnly ? 'primary' : 'ghost'}" id="cfg-pinned-only">${ICONS.pin} ${esc(t('configs.pinnedOnly'))}</button>
        </div>
      </div>

      ${selCount ? `
        <div class="bulk-bar">
          <strong>${fmtNum(selCount)} ${esc(t('configs.bulkSelected'))}</strong>
          <div class="toolbar-group">
            <button type="button" class="btn small ghost" id="bulk-pin">${ICONS.pin} ${esc(t('configs.bulkPin'))}</button>
            <button type="button" class="btn small ghost" id="bulk-unpin">${esc(t('configs.bulkUnpin'))}</button>
            <button type="button" class="btn small danger-ghost" id="bulk-del">${ICONS.trash} ${esc(t('configs.bulkDelete'))}</button>
            <button type="button" class="btn small ghost" id="bulk-clear">${esc(t('configs.bulkClearSel'))}</button>
          </div>
        </div>
      ` : ''}

      ${filtered.length === 0 ? `
        <div class="empty-box">
          <h3>${esc(t('configs.emptyTitle'))}</h3>
          <p class="caption">${esc(t('configs.emptyDesc'))}</p>
          <div style="display:flex;gap:8px;justify-content:center;margin-top:12px">
            <button type="button" class="btn primary small" id="empty-new">${esc(t('configs.newConfig'))}</button>
            <button type="button" class="btn ghost small" id="empty-paste">${esc(t('configs.addLink'))}</button>
          </div>
        </div>
      ` : `
        ${pinnedList.length ? `<div class="section-heading">${ICONS.pin} ${esc(t('configs.pinnedSection'))} (${fmtNum(pinnedList.length)})</div><div class="node-list">${pinnedList.map(nodeCardHtml).join('')}</div>` : ''}
        ${otherList.length ? `<div class="section-heading" style="color:var(--text-dim)">${esc(t('configs.otherSection'))} (${fmtNum(otherList.length)})</div><div class="node-list">${otherList.map(nodeCardHtml).join('')}</div>` : ''}
      `}
    `;

    const openEditorFor = (node = null) => {
      window.SayebanEditor.open({
        node,
        nodes: allNodes,
        hasWarp,
        hasTor,
        onSave: async (payload, nodeId) => {
          if (nodeId) {
            await api('PUT', `/api/nodes/${nodeId}`, payload);
          } else {
            await api('POST', '/api/nodes', payload);
          }
          toast(t('common.success'), 'ok');
          refreshAdvisor();
          renderConfigs();
        },
      });
    };

    $('#cfg-new-btn', root)?.addEventListener('click', () => openEditorFor(null));
    $('#empty-new', root)?.addEventListener('click', () => openEditorFor(null));
    $('#cfg-paste-btn', root)?.addEventListener('click', openPasteModal);
    $('#empty-paste', root)?.addEventListener('click', openPasteModal);
    $('#cfg-cdn-scan', root)?.addEventListener('click', () => openCdnScanModal(null));
    $('#cfg-rotate-ip', root)?.addEventListener('click', async () => {
      state.busy.rotateIp = true;
      renderConfigs();
      try {
        const res = await api('POST', '/api/clean-ip/rotate', {});
        toast(`${fmtNum((res.rotated || []).length)} · ${t('common.success')}`, 'ok');
      } catch (err) {
        toast(err.message, 'err');
      } finally {
        state.busy.rotateIp = false;
        renderConfigs();
      }
    });

    $('#cfg-search', root)?.addEventListener('input', (e) => {
      const pos = e.target.selectionStart;
      state.configFilter.query = e.target.value;
      renderConfigs();
      const el = $('#cfg-search');
      if (el) {
        el.focus();
        if (typeof pos === 'number') el.setSelectionRange(pos, pos);
      }
    });
    $('#cfg-proto', root)?.addEventListener('change', (e) => { state.configFilter.protocol = e.target.value; renderConfigs(); });
    $('#cfg-sort', root)?.addEventListener('change', (e) => { state.configFilter.sort = e.target.value; renderConfigs(); });
    $('#cfg-pinned-only', root)?.addEventListener('click', () => { state.configFilter.pinnedOnly = !state.configFilter.pinnedOnly; renderConfigs(); });

    $('#cfg-test-tcp', root)?.addEventListener('click', async () => {
      try { await api('POST', '/api/test/tcp', {}); toast(t('common.success'), 'ok'); } catch (err) { toast(err.message, 'err'); }
    });
    $('#cfg-dedupe', root)?.addEventListener('click', async () => {
      try {
        const res = await api('POST', '/api/nodes/dedupe', {});
        toast(`${fmtNum(res.removed)} ${t('common.success')}`, 'ok');
        renderConfigs();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#cfg-prune-dead', root)?.addEventListener('click', async () => {
      try {
        const res = await api('POST', '/api/nodes/prune-dead', { action: 'delete' });
        toast(`${fmtNum(res.affected || 0)} ${t('configs.pruneResult')}`, res.affected ? 'ok' : 'info');
        renderConfigs();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#cfg-export', root)?.addEventListener('click', async () => {
      try {
        const res = await api('GET', '/api/export?format=links');
        copyText(res.content || '');
      } catch (err) { toast(err.message, 'err'); }
    });

    $$('.node-chk', root).forEach((chk) => {
      chk.addEventListener('change', () => {
        const id = chk.dataset.chk;
        if (chk.checked) state.selectedNodes.add(id);
        else state.selectedNodes.delete(id);
        renderConfigs();
      });
    });

    $('#bulk-pin', root)?.addEventListener('click', async () => {
      await api('POST', '/api/nodes/bulk', { ids: Array.from(state.selectedNodes), action: 'pin', value: true });
      renderConfigs();
    });
    $('#bulk-unpin', root)?.addEventListener('click', async () => {
      await api('POST', '/api/nodes/bulk', { ids: Array.from(state.selectedNodes), action: 'pin', value: false });
      renderConfigs();
    });
    $('#bulk-del', root)?.addEventListener('click', async () => {
      await api('POST', '/api/nodes/bulk', { ids: Array.from(state.selectedNodes), action: 'delete' });
      state.selectedNodes.clear();
      renderConfigs();
    });
    $('#bulk-clear', root)?.addEventListener('click', () => { state.selectedNodes.clear(); renderConfigs(); });

    $$('[data-act]', root).forEach((btn) => {
      btn.addEventListener('click', async () => {
        const act = btn.dataset.act;
        const id = btn.dataset.id;
        const node = allNodes.find((x) => x.id === id);
        if (!node) return;
        try {
          if (act === 'select') {
            await api('POST', '/api/select', { id });
            renderConfigs();
          } else if (act === 'pin') {
            await api('PUT', `/api/nodes/${id}/meta`, { pinned: !node.pinned });
            renderConfigs();
          } else if (act === 'unquarantine') {
            await api('PUT', `/api/nodes/${id}/meta`, { quarantine: false });
            refreshAdvisor();
            renderConfigs();
          } else if (act === 'reset-circuit') {
            await api('POST', '/api/engine/circuit-reset', { nodeId: id });
            toast(t('common.success'), 'ok');
            renderConfigs();
          } else if (act === 'fp-audit') {
            const res = await api('GET', `/api/nodes/${id}/fingerprint-audit`);
            openFingerprintAuditModal(node, res.audit);
          } else if (act === 'adapt-tls') {
            openAdaptTlsModal(node);
          } else if (act === 'spa') {
            openSpaModal(node);
          } else if (act === 'edit') {
            openEditorFor(node);
          } else if (act === 'cdn') {
            openCdnScanModal(node);
          } else if (act === 'qr') {
            openQrModal(node);
          } else if (act === 'copy') {
            copyText(node.raw || JSON.stringify(node.outbound));
          } else if (act === 'ping') {
            await api('POST', '/api/test/tcp', { ids: [id] });
            renderConfigs();
          } else if (act === 'del') {
            await api('DELETE', `/api/nodes/${id}`);
            state.selectedNodes.delete(id);
            renderConfigs();
          }
        } catch (err) {
          toast(err.message, 'err');
        }
      });
    });
  }

  function openSpaModal(node) {
    const root = $('#modal-root');
    if (!root || !node) return;
    const spa = node.spa || { enabled: false, mode: 'spa', secret: '', knockPort: 62201, sequencePorts: '10001,10002,10003', delayMs: 60 };
    root.hidden = false;
    root.innerHTML = `
      <div class="modal-backdrop" id="spa-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h3>${esc(t('configs.spaTitle'))} — ${esc(node.name)}</h3>
            <button type="button" class="icon-btn" id="spa-close">✕</button>
          </div>
          <div class="modal-body">
            <label class="check-row"><input type="checkbox" id="spa-en" ${spa.enabled ? 'checked' : ''}><span>${esc(t('configs.spaEnable'))}</span></label>
            <div class="ed-grid">
              <label class="field">
                <span>${esc(t('configs.spaMode'))}</span>
                <select class="input" id="spa-mode">
                  <option value="spa" ${spa.mode !== 'sequence' ? 'selected' : ''}>UDP HMAC-SHA256 SPA</option>
                  <option value="sequence" ${spa.mode === 'sequence' ? 'selected' : ''}>TCP Port Sequence</option>
                </select>
              </label>
              <label class="field">
                <span>${esc(t('configs.spaKnockPort'))}</span>
                <input class="input ltr" type="number" id="spa-port" value="${esc(spa.knockPort || 62201)}">
              </label>
              <label class="field ed-span2">
                <span>${esc(t('configs.spaSecret'))}</span>
                <input class="input ltr" type="password" id="spa-secret" value="${esc(spa.secret || '')}" placeholder="shared-secret">
              </label>
              <label class="field ed-span2">
                <span>${esc(t('configs.spaSeqPorts'))}</span>
                <input class="input ltr" id="spa-seq" value="${esc(spa.sequencePorts || '10001,10002,10003')}">
              </label>
            </div>
          </div>
          <div class="modal-foot">
            <div class="modal-foot-btns">
              <button type="button" class="btn ghost" id="spa-cancel">${esc(t('common.cancel'))}</button>
              <button type="button" class="btn ghost" id="spa-test-btn">${esc(t('configs.spaTest'))}</button>
              <button type="button" class="btn primary" id="spa-save-btn">${esc(t('common.save'))}</button>
            </div>
          </div>
        </div>
      </div>
    `;
    const close = () => { root.hidden = true; root.innerHTML = ''; };
    const collect = () => ({
      enabled: $('#spa-en', root).checked,
      mode: $('#spa-mode', root).value,
      knockPort: Number($('#spa-port', root).value || 62201),
      secret: $('#spa-secret', root).value,
      sequencePorts: $('#spa-seq', root).value.trim(),
      delayMs: 60,
    });
    $('#spa-close', root)?.addEventListener('click', close);
    $('#spa-cancel', root)?.addEventListener('click', close);
    $('#spa-backdrop', root)?.addEventListener('click', (e) => { if (e.target.id === 'spa-backdrop') close(); });
    $('#spa-save-btn', root)?.addEventListener('click', async () => {
      try {
        await api('PUT', `/api/nodes/${node.id}/meta`, { spa: collect() });
        toast(t('common.success'), 'ok');
        close();
        renderConfigs();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#spa-test-btn', root)?.addEventListener('click', async () => {
      try {
        const res = await api('POST', `/api/nodes/${node.id}/spa-knock`, { spa: collect() });
        toast(res.knock && res.knock.sent ? `Knock sent (${res.knock.mode})` : t('common.success'), 'ok');
        close();
        renderConfigs();
      } catch (err) { toast(err.message, 'err'); }
    });
  }

  function openFingerprintAuditModal(node, audit) {
    const root = $('#modal-root');
    if (!root || !node || !audit) return;
    const lang = I18N.getLang();
    const scoreClass = audit.score >= 80 ? 'badge-ok' : (audit.score >= 55 ? 'badge-warn' : 'badge-danger');
    root.hidden = false;
    root.innerHTML = `
      <div class="modal-backdrop" id="fp-backdrop">
        <div class="modal-card modal-wide" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h3>TLS Fingerprint Drift Guard — ${esc(node.name)}</h3>
            <button type="button" class="icon-btn" id="fp-close">✕</button>
          </div>
          <div class="modal-body">
            <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">
              <span class="${scoreClass}">Score: ${fmtNum(audit.score)}/100</span>
              <span class="proto-tag">${esc(audit.riskLevel)}</span>
            </div>
            ${!(audit.warnings && audit.warnings.length)
              ? `<div class="caption">${esc(t('advisor.allGood'))}</div>`
              : `<div class="advisor-list">
                  ${audit.warnings.map((w) => `
                    <div class="advisor-item sev-${esc(w.level || 'low')}">
                      <div class="advisor-copy">
                        <div class="advisor-head">
                          <span class="sev-pill">${esc(w.code)}</span>
                          <span>${esc(lang === 'en' ? w.messageEn : w.messageFa)}</span>
                        </div>
                      </div>
                    </div>
                  `).join('')}
                </div>`
            }
          </div>
          <div class="modal-foot">
            <div class="modal-foot-btns">
              <button type="button" class="btn ghost" id="fp-fix-utls">Apply chrome uTLS</button>
              <button type="button" class="btn primary" id="fp-done">${esc(t('common.close'))}</button>
            </div>
          </div>
        </div>
      </div>
    `;
    const close = () => { root.hidden = true; root.innerHTML = ''; };
    $('#fp-close', root)?.addEventListener('click', close);
    $('#fp-done', root)?.addEventListener('click', close);
    $('#fp-backdrop', root)?.addEventListener('click', (e) => { if (e.target.id === 'fp-backdrop') close(); });
    $('#fp-fix-utls', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/advisor/apply', { action: { type: 'node-utls', nodeId: node.id, fingerprint: 'chrome' } });
        toast(t('common.success'), 'ok');
        close();
        renderConfigs();
      } catch (err) { toast(err.message, 'err'); }
    });
  }

  async function openAdaptTlsModal(node) {
    const root = $('#modal-root');
    if (!root || !node) return;
    let loading = true;
    let data = null;

    const draw = () => {
      root.hidden = false;
      const prop = data && data.proposal;
      root.innerHTML = `
        <div class="modal-backdrop" id="adp-backdrop">
          <div class="modal-card modal-wide" role="dialog" aria-modal="true">
            <div class="modal-head">
              <h3>${esc(t('configs.adaptTlsTitle'))} — ${esc(node.name)}</h3>
              <button type="button" class="icon-btn" id="adp-close">✕</button>
            </div>
            <div class="modal-body">
              <div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap">
                <input class="input ltr" id="adp-cands" style="flex:1" placeholder="cdn.jsdelivr.net, fonts.googleapis.com">
                <button type="button" class="btn ghost small" id="adp-rescan" ${loading ? 'disabled' : ''}>${ICONS.refresh} ${esc(t('configs.adaptTlsScan'))}</button>
              </div>
              ${loading ? `<div class="caption">${esc(t('configs.adaptTlsScanning'))}</div>` : prop ? `
                <div class="kpi-strip" style="margin-bottom:12px">
                  <div class="kpi-tile"><span class="kpi-label">SNI</span><strong class="kpi-val ltr">${esc(prop.sni)}</strong></div>
                  <div class="kpi-tile"><span class="kpi-label">ALPN</span><strong class="kpi-val ltr">${esc((prop.alpn || []).join(', '))}</strong></div>
                  <div class="kpi-tile"><span class="kpi-label">uTLS</span><strong class="kpi-val ltr">${esc(prop.fingerprint)}</strong></div>
                  <div class="kpi-tile"><span class="kpi-label">Fragment</span><strong class="kpi-val">${prop.fragmentRecommended ? 'Recommended' : 'Optional'}</strong></div>
                </div>
                ${(prop.certSans && prop.certSans.length) ? `
                  <div class="dest-chips" style="margin-bottom:10px">
                    ${prop.certSans.map((s) => `<span class="dest-chip ltr">SAN: ${esc(s)}</span>`).join('')}
                  </div>
                ` : ''}
                <div class="node-list">
                  ${(prop.testedSnis || []).slice(0, 8).map((r) => `
                    <div class="node-row" style="padding:7px 11px">
                      <span class="ltr">${esc(r.sni)} ${r.fromCertSan ? '<span class="nav-badge" style="font-size:10px">SAN</span>' : ''}</span>
                      <span class="ping-badge ${r.ok ? 'is-good' : 'is-bad'} ltr">${r.ok ? `${fmtNum(r.ms)} ms` : (r.stage || 'fail')}</span>
                    </div>
                  `).join('')}
                </div>
              ` : ''}
            </div>
            <div class="modal-foot">
              <div class="modal-foot-btns">
                ${prop ? `<button type="button" class="btn primary" id="adp-apply" ${loading ? 'disabled' : ''}>${esc(t('configs.adaptTlsApply'))}</button>` : ''}
                <button type="button" class="btn ghost" id="adp-done">${esc(t('common.close'))}</button>
              </div>
            </div>
          </div>
        </div>
      `;
      const close = () => { root.hidden = true; root.innerHTML = ''; };
      $('#adp-close', root)?.addEventListener('click', close);
      $('#adp-done', root)?.addEventListener('click', close);
      $('#adp-backdrop', root)?.addEventListener('click', (e) => { if (e.target.id === 'adp-backdrop') close(); });
      $('#adp-rescan', root)?.addEventListener('click', () => runProbe(false));
      $('#adp-apply', root)?.addEventListener('click', () => runProbe(true));
    };

    const runProbe = async (apply) => {
      const candsRaw = ($('#adp-cands', root)?.value || '').split(',').map((x) => x.trim()).filter(Boolean);
      loading = true;
      draw();
      try {
        const res = await api('POST', `/api/nodes/${node.id}/adapt-tls`, { candidates: candsRaw, apply });
        data = res;
        if (apply) {
          toast(t('common.success'), 'ok');
          root.hidden = true;
          root.innerHTML = '';
          renderConfigs();
          return;
        }
      } catch (err) {
        toast(err.message, 'err');
      } finally {
        loading = false;
        if (!root.hidden) draw();
      }
    };

    draw();
    await runProbe(false);
  }

  async function openCdnScanModal(targetNode) {
    const root = $('#modal-root');
    if (!root) return;
    const netKey = (state.S && state.S.network && state.S.network.networkKey) || 'default';
    const renderBody = (scanning, list, poolList) => {
      root.hidden = false;
      root.innerHTML = `
        <div class="modal-backdrop" id="cdn-backdrop">
          <div class="modal-card modal-wide" role="dialog" aria-modal="true">
            <div class="modal-head">
              <h3>${esc(t('configs.cleanIpTitle'))}${targetNode ? ` — ${esc(targetNode.name)}` : ''}</h3>
              <button type="button" class="icon-btn" id="cdn-close">✕</button>
            </div>
            <div class="modal-body">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;flex-wrap:wrap">
                <span class="nav-badge ltr">${esc(netKey)}</span>
                <span class="caption ltr">Pool: ${fmtNum((poolList || []).length)} IPs</span>
              </div>
              ${scanning ? `<div class="caption">${esc(t('configs.cleanIpScanning'))}</div>` : `
                <div class="node-list">
                  ${(list || []).slice(0, 8).map((ep) => `
                    <div class="node-row" style="padding:8px 12px">
                      <span class="ltr"><strong>${esc(ep.host)}</strong>:${esc(ep.port)}</span>
                      <div style="display:flex;gap:8px;align-items:center">
                        <span class="ping-badge ${ep.ok ? 'is-good' : 'is-bad'} ltr">${ep.ok ? `${ep.ms} ms` : 'timeout'}</span>
                        ${targetNode
                          ? `<button type="button" class="btn primary small" data-apply-ip="${esc(ep.host)}">${esc(t('configs.cleanIpApply'))}</button>`
                          : `<button type="button" class="btn ghost small" data-copy-ip="${esc(ep.host)}">${esc(t('common.copy'))}</button>`
                        }
                      </div>
                    </div>
                  `).join('')}
                </div>
              `}
            </div>
            <div class="modal-foot">
              <div class="modal-foot-btns">
                <button type="button" class="btn ghost" id="cdn-rescan" ${scanning ? 'disabled' : ''}>${ICONS.refresh} ${esc(t('common.refresh'))}</button>
                <button type="button" class="btn primary" id="cdn-done">${esc(t('common.close'))}</button>
              </div>
            </div>
          </div>
        </div>
      `;
      const close = () => { root.hidden = true; root.innerHTML = ''; };
      $('#cdn-close', root)?.addEventListener('click', close);
      $('#cdn-done', root)?.addEventListener('click', close);
      $('#cdn-backdrop', root)?.addEventListener('click', (e) => { if (e.target.id === 'cdn-backdrop') close(); });
      $('#cdn-rescan', root)?.addEventListener('click', runScan);
      $$('[data-copy-ip]', root).forEach((b) => b.addEventListener('click', () => copyText(b.dataset.copyIp)));
      $$('[data-apply-ip]', root).forEach((b) => {
        b.addEventListener('click', async () => {
          try {
            await api('POST', `/api/nodes/${targetNode.id}/apply-ip`, { ip: b.dataset.applyIp });
            toast(t('common.success'), 'ok');
            close();
            renderConfigs();
          } catch (err) { toast(err.message, 'err'); }
        });
      });
    };

    const runScan = async () => {
      renderBody(true, [], []);
      try {
        const res = await api('POST', '/api/clean-ip/pool/scan', { port: (targetNode && targetNode.port) || 443 });
        state.cdnScan = res.endpoints || [];
        renderBody(false, state.cdnScan, res.pool || []);
      } catch (err) {
        toast(err.message, 'err');
        renderBody(false, [], []);
      }
    };
    runScan();
  }

  async function openLanShareModal() {
    const root = $('#modal-root');
    if (!root) return;
    try {
      const info = await api('GET', '/api/network/lan-info');
      root.hidden = false;
      root.innerHTML = `
        <div class="modal-backdrop" id="lan-backdrop">
          <div class="modal-card modal-wide" role="dialog" aria-modal="true">
            <div class="modal-head">
              <h3>${esc(t('dash.lanTitle'))}</h3>
              <button type="button" class="icon-btn" id="lan-close">✕</button>
            </div>
            <div class="modal-body">
              ${!info.allowLan ? `<div class="hero-error" style="margin-bottom:12px">${esc(t('dash.lanDisabledWarn'))}</div>` : ''}
              <div class="ed-grid" style="align-items:center">
                <div style="text-align:center">
                  ${window.SayebanQR ? window.SayebanQR.renderSvg(info.httpUrl, 190) : ''}
                  <div class="caption ltr" style="margin-top:8px">HTTP / HTTPS</div>
                </div>
                <div>
                  <div class="field"><span>HTTP Proxy</span><input class="input ltr" readonly value="${esc(info.httpUrl)}"></div>
                  <div class="field"><span>SOCKS5 Proxy</span><input class="input ltr" readonly value="${esc(info.socksUrl)}"></div>
                  <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">
                    <button type="button" class="btn ghost small" id="lan-copy-http">${ICONS.copy} HTTP</button>
                    <button type="button" class="btn ghost small" id="lan-copy-socks">${ICONS.copy} SOCKS5</button>
                    <button type="button" class="btn primary small" id="lan-fw-allow">${ICONS.shield} ${esc(t('dash.lanFirewallBtn'))}</button>
                  </div>
                  ${(info.addresses || []).length ? `<div class="dest-chips" style="margin-top:10px">${info.addresses.map((a) => `<span class="dest-chip ltr">${esc(a.iface)}: ${esc(a.ip)}:${esc(info.port)}</span>`).join('')}</div>` : ''}
                </div>
              </div>
            </div>
            <div class="modal-foot">
              <div class="modal-foot-btns"><button type="button" class="btn primary" id="lan-done">${esc(t('common.close'))}</button></div>
            </div>
          </div>
        </div>
      `;
      const close = () => { root.hidden = true; root.innerHTML = ''; };
      $('#lan-close', root)?.addEventListener('click', close);
      $('#lan-done', root)?.addEventListener('click', close);
      $('#lan-backdrop', root)?.addEventListener('click', (e) => { if (e.target.id === 'lan-backdrop') close(); });
      $('#lan-copy-http', root)?.addEventListener('click', () => copyText(info.httpUrl));
      $('#lan-copy-socks', root)?.addEventListener('click', () => copyText(info.socksUrl));
      $('#lan-fw-allow', root)?.addEventListener('click', async () => {
        try {
          const r = await api('POST', '/api/network/firewall-allow', { port: info.port });
          toast(r.message || t('common.success'), 'ok');
        } catch (err) { toast(err.message, 'err'); }
      });
    } catch (err) { toast(err.message, 'err'); }
  }

  async function openSniTestModal() {
    const root = $('#modal-root');
    if (!root) return;
    const S = state.S || {};
    const activeNode = (S.nodes || []).find((n) => n.id === S.selected) || (S.nodes || [])[0] || null;
    const defHost = (activeNode && activeNode.host) || '104.16.132.229';
    const defCandidates = 'www.microsoft.com, speed.cloudflare.com, cdn.jsdelivr.net, fonts.googleapis.com, www.apple.com';

    const renderBody = (scanning, results) => {
      root.hidden = false;
      root.innerHTML = `
        <div class="modal-backdrop" id="sni-backdrop">
          <div class="modal-card modal-wide" role="dialog" aria-modal="true">
            <div class="modal-head">
              <h3>${esc(t('diag.sniTitle'))}</h3>
              <button type="button" class="icon-btn" id="sni-close">✕</button>
            </div>
            <div class="modal-body">
              <div class="ed-grid" style="margin-bottom:10px">
                <label class="field"><span>${esc(t('diag.sniTargetHost'))}</span><input class="input ltr" id="sni-host" value="${esc(defHost)}"></label>
                <label class="field"><span>${esc(t('diag.sniCandidates'))}</span><input class="input ltr" id="sni-list" value="${esc(defCandidates)}"></label>
              </div>
              <button type="button" class="btn primary small" id="sni-run" ${scanning ? 'disabled' : ''}>${ICONS.zap} ${esc(t('diag.sniStart'))}</button>
              <div class="node-list" style="margin-top:12px">
                ${scanning ? `<div class="caption">${esc(t('common.loading'))}</div>` : (results || []).map((r) => `
                  <div class="node-row" style="padding:8px 12px">
                    <span class="ltr"><strong>${esc(r.sni)}</strong> ${r.protocol ? `(${esc(r.protocol)})` : ''}</span>
                    <div style="display:flex;gap:8px;align-items:center">
                      <span class="ping-badge ${r.ok ? 'is-good' : 'is-bad'} ltr">${r.ok ? `${r.ms} ms` : esc(r.error || 'fail')}</span>
                      ${r.ok ? `<button type="button" class="btn ghost small" data-copy-sni="${esc(r.sni)}">${esc(t('common.copy'))}</button>` : ''}
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
            <div class="modal-foot">
              <div class="modal-foot-btns"><button type="button" class="btn primary" id="sni-done">${esc(t('common.close'))}</button></div>
            </div>
          </div>
        </div>
      `;
      const close = () => { root.hidden = true; root.innerHTML = ''; };
      $('#sni-close', root)?.addEventListener('click', close);
      $('#sni-done', root)?.addEventListener('click', close);
      $('#sni-backdrop', root)?.addEventListener('click', (e) => { if (e.target.id === 'sni-backdrop') close(); });
      $$('[data-copy-sni]', root).forEach((b) => b.addEventListener('click', () => copyText(b.dataset.copySni)));
      $('#sni-run', root)?.addEventListener('click', async () => {
        const host = ($('#sni-host', root)?.value || '').trim();
        const candidates = ($('#sni-list', root)?.value || '').split(',').map((x) => x.trim()).filter(Boolean);
        renderBody(true, []);
        try {
          const res = await api('POST', '/api/tools/sni-check', { host, port: 443, candidates });
          renderBody(false, res.results || []);
        } catch (err) {
          toast(err.message, 'err');
          renderBody(false, []);
        }
      });
    };
    renderBody(false, []);
  }

  function openSubDiffModal(sub) {
    const root = $('#modal-root');
    if (!root || !sub) return;
    const d = sub.lastDiff;
    root.hidden = false;
    root.innerHTML = `
      <div class="modal-backdrop" id="diff-backdrop">
        <div class="modal-card modal-wide" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h3>${esc(t('subs.diffTitle'))} — ${esc(sub.name)}</h3>
            <button type="button" class="icon-btn" id="diff-close">✕</button>
          </div>
          <div class="modal-body">
            ${!d ? `<div class="caption">${esc(t('subs.diffNone'))}</div>` : `
              <div class="kpi-strip" style="margin-bottom:12px">
                <div class="kpi-tile"><span class="kpi-label">${esc(t('subs.diffAdded'))}</span><strong class="kpi-val" style="color:var(--teal)">+${fmtNum((d.added || []).length)}</strong></div>
                <div class="kpi-tile"><span class="kpi-label">${esc(t('subs.diffRemoved'))}</span><strong class="kpi-val" style="color:var(--danger)">-${fmtNum((d.removed || []).length)}</strong></div>
                <div class="kpi-tile"><span class="kpi-label">${esc(t('subs.diffChanged'))}</span><strong class="kpi-val" style="color:var(--amber)">~${fmtNum((d.changed || []).length)}</strong></div>
                <div class="kpi-tile"><span class="kpi-label">${esc(t('subs.diffUnchanged'))}</span><strong class="kpi-val">${fmtNum(d.unchanged || 0)}</strong></div>
              </div>
              <div class="node-list" style="max-height:260px;overflow:auto">
                ${(d.added || []).map((x) => `<div class="node-row" style="padding:7px 10px"><span style="color:var(--teal)">+ ${esc(x.name)}</span><span class="proto-tag">${esc(t('subs.diffAdded'))}</span></div>`).join('')}
                ${(d.changed || []).map((x) => `<div class="node-row" style="padding:7px 10px"><span style="color:var(--amber)">~ ${esc(x.name)}</span><span class="proto-tag">${esc(t('subs.diffChanged'))}</span></div>`).join('')}
                ${(d.removed || []).map((x) => `<div class="node-row" style="padding:7px 10px"><span style="color:var(--danger)">- ${esc(x.name)}</span><span class="proto-tag">${esc(t('subs.diffRemoved'))}</span></div>`).join('')}
              </div>
            `}
          </div>
          <div class="modal-foot">
            <div class="modal-foot-btns"><button type="button" class="btn primary" id="diff-done">${esc(t('common.close'))}</button></div>
          </div>
        </div>
      </div>
    `;
    const close = () => { root.hidden = true; root.innerHTML = ''; };
    $('#diff-close', root)?.addEventListener('click', close);
    $('#diff-done', root)?.addEventListener('click', close);
    $('#diff-backdrop', root)?.addEventListener('click', (e) => { if (e.target.id === 'diff-backdrop') close(); });
  }

  async function openRouteBenchmarkModal() {
    const root = $('#modal-root');
    if (!root) return;
    const defUrl = (state.S && state.S.settings && state.S.settings.testUrl) || 'https://cp.cloudflare.com/generate_204';
    const renderBody = (running, result) => {
      root.hidden = false;
      root.innerHTML = `
        <div class="modal-backdrop" id="bench-backdrop">
          <div class="modal-card modal-wide" role="dialog" aria-modal="true">
            <div class="modal-head">
              <h3>${esc(t('diag.routeBenchTitle'))}</h3>
              <button type="button" class="icon-btn" id="bench-close">✕</button>
            </div>
            <div class="modal-body">
              <div style="display:flex;gap:8px;margin-bottom:12px">
                <input class="input ltr" id="bench-url" value="${esc((result && result.url) || defUrl)}" placeholder="${esc(t('diag.routeBenchTarget'))}">
                <button type="button" class="btn primary small" id="bench-run" ${running ? 'disabled' : ''}>${ICONS.zap} ${esc(t('diag.routeBenchStart'))}</button>
              </div>
              <div class="node-list">
                ${running ? `<div class="caption">${esc(t('common.loading'))}</div>` : ((result && result.routes) || []).map((r) => `
                  <div class="node-row" style="padding:9px 12px">
                    <div>
                      <strong>${esc(r.label)}</strong>
                      <div class="caption">${esc(r.id.toUpperCase())}${r.status ? ` · HTTP ${r.status}` : ''}${!r.ok && r.error ? ` · ${esc(r.error)}` : ''}</div>
                    </div>
                    <span class="ping-badge ${r.ok ? 'is-good' : (r.available === false ? '' : 'is-bad')} ltr">
                      ${r.ok ? `${r.ms} ms` : (r.available === false ? 'N/A' : 'Fail')}
                    </span>
                  </div>
                `).join('')}
              </div>
            </div>
            <div class="modal-foot">
              <div class="modal-foot-btns"><button type="button" class="btn primary" id="bench-done">${esc(t('common.close'))}</button></div>
            </div>
          </div>
        </div>
      `;
      const close = () => { root.hidden = true; root.innerHTML = ''; };
      $('#bench-close', root)?.addEventListener('click', close);
      $('#bench-done', root)?.addEventListener('click', close);
      $('#bench-backdrop', root)?.addEventListener('click', (e) => { if (e.target.id === 'bench-backdrop') close(); });
      $('#bench-run', root)?.addEventListener('click', async () => {
        const url = ($('#bench-url', root)?.value || '').trim() || defUrl;
        renderBody(true, { url, routes: [] });
        try {
          const res = await api('POST', '/api/tools/route-benchmark', { url });
          renderBody(false, res);
        } catch (err) {
          toast(err.message, 'err');
          renderBody(false, { url, routes: [] });
        }
      });
    };
    renderBody(false, null);
  }

  /* ---------------------------- Subscriptions View ------------------------- */
  function renderSubscriptions() {
    const root = $('#subs-root');
    if (!root || !state.S) return;
    const subs = state.S.subscriptions || [];
    root.innerHTML = `
      <div class="card" style="margin-bottom:16px">
        <div class="card-head-row"><h3 class="card-title">${ICONS.rss} ${esc(t('subs.title'))}</h3></div>
        <div class="grid-3">
          <input class="input ltr" id="sub-url-input" placeholder="${esc(t('subs.urlPlaceholder'))}">
          <input class="input" id="sub-name-input" placeholder="${esc(t('subs.namePlaceholder'))}">
          <div style="display:flex;gap:8px">
            <button type="button" class="btn primary" id="sub-add-btn" style="flex:1">${ICONS.plus} ${esc(t('subs.addBtn'))}</button>
            <button type="button" class="btn ghost" id="sub-upd-all">${ICONS.refresh} ${esc(t('subs.updateAll'))}</button>
          </div>
        </div>
      </div>
      ${subs.length === 0 ? `<div class="empty-box">${esc(t('subs.empty'))}</div>` : `
        <div class="grid-2">
          ${subs.map((s) => {
            const u = s.usage || {};
            const total = Number(u.total || 0);
            const used = Number(u.upload || 0) + Number(u.download || 0);
            const pct = total > 0 ? Math.max(2, Math.min(100, Math.round(((total - used) / total) * 100))) : 100;
            const d = s.lastDiff;
            const diffSummary = d ? `+${(d.added || []).length} / -${(d.removed || []).length} / ~${(d.changed || []).length}` : '';
            return `
              <div class="card">
                <div class="card-head-row">
                  <strong>${esc(s.name)}</strong>
                  <div style="display:flex;gap:6px;align-items:center">
                    ${diffSummary ? `<span class="nav-badge ltr">${esc(diffSummary)}</span>` : ''}
                    <span class="nav-badge">${fmtNum(s.count || 0)} ${esc(t('subs.configsCount'))}</span>
                  </div>
                </div>
                <div class="caption ltr" style="word-break:break-all;margin-bottom:8px">${esc(maskHost(s.url))}</div>
                ${total > 0 ? `
                  <div class="caption num">${esc(formatBytes(Math.max(0, total - used)))} ${esc(t('dash.remainingOf'))} ${esc(formatBytes(total))}</div>
                  <div class="sub-progress"><div class="sub-progress-fill" style="width:${pct}%"></div></div>
                ` : ''}
                ${s.lastError ? `<div class="ed-error">${esc(s.lastError)}</div>` : ''}
                <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;align-items:center">
                  <button type="button" class="btn ghost small" data-sub-upd="${esc(s.id)}">${ICONS.refresh} ${esc(t('subs.updateOne'))}</button>
                  <button type="button" class="btn ghost small" data-sub-diff="${esc(s.id)}">${esc(t('subs.diffBtn'))}</button>
                  <button type="button" class="btn ghost small" data-sub-mirrors="${esc(s.id)}">${ICONS.globe} ${esc(t('subs.mirrorsBtn'))}${s.mirrorUrls && s.mirrorUrls.length ? ` (${fmtNum(s.mirrorUrls.length)})` : ''}</button>
                  <button type="button" class="btn ghost small" data-sub-prune="${esc(s.id)}">${ICONS.trash} ${esc(t('subs.pruneSub'))}</button>
                  <button type="button" class="btn danger-ghost small" data-sub-del="${esc(s.id)}">${ICONS.trash} ${esc(t('common.delete'))}</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    `;

    $('#sub-add-btn', root)?.addEventListener('click', async () => {
      const url = ($('#sub-url-input', root)?.value || '').trim();
      const name = ($('#sub-name-input', root)?.value || '').trim();
      if (!url) return;
      try {
        await api('POST', '/api/subscriptions', { url, name });
        toast(t('common.success'), 'ok');
        renderSubscriptions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#sub-upd-all', root)?.addEventListener('click', async () => {
      for (const s of subs) {
        try { await api('POST', `/api/subscriptions/${s.id}/update`, {}); } catch {}
      }
      toast(t('common.success'), 'ok');
      renderSubscriptions();
    });
    $$('[data-sub-upd]', root).forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          const res = await api('POST', `/api/subscriptions/${b.dataset.subUpd}/update`, {});
          const d = res.subscription && res.subscription.lastDiff;
          if (d) {
            toast(`+${(d.added || []).length} / -${(d.removed || []).length} / ~${(d.changed || []).length}`, 'ok');
          } else {
            toast(t('common.success'), 'ok');
          }
          renderSubscriptions();
        } catch (err) { toast(err.message, 'err'); }
      });
    });
    $$('[data-sub-diff]', root).forEach((b) => {
      b.addEventListener('click', () => {
        const sub = subs.find((x) => x.id === b.dataset.subDiff);
        if (sub) openSubDiffModal(sub);
      });
    });
    $$('[data-sub-mirrors]', root).forEach((b) => {
      b.addEventListener('click', () => {
        const sub = subs.find((x) => x.id === b.dataset.subMirrors);
        if (!sub) return;
        const mRoot = $('#modal-root');
        if (!mRoot) return;
        mRoot.hidden = false;
        mRoot.innerHTML = `
          <div class="modal-backdrop" id="mir-backdrop">
            <div class="modal-card" role="dialog" aria-modal="true">
              <div class="modal-head">
                <h3>${esc(t('subs.mirrorsTitle'))} — ${esc(sub.name)}</h3>
                <button type="button" class="icon-btn" id="mir-close">✕</button>
              </div>
              <div class="modal-body">
                <p class="caption" style="margin-top:0">${esc(t('subs.mirrorsHint'))}</p>
                <textarea class="input ltr" id="mir-lines" rows="5" placeholder="https://mirror.example.com/sub.txt&#10;dns-txt://sub.example.com">${esc((sub.mirrorUrls || []).join('\n'))}</textarea>
              </div>
              <div class="modal-foot">
                <div class="modal-foot-btns">
                  <button type="button" class="btn ghost" id="mir-cancel">${esc(t('common.cancel'))}</button>
                  <button type="button" class="btn primary" id="mir-save">${esc(t('common.save'))}</button>
                </div>
              </div>
            </div>
          </div>
        `;
        const closeM = () => { mRoot.hidden = true; mRoot.innerHTML = ''; };
        $('#mir-close', mRoot)?.addEventListener('click', closeM);
        $('#mir-cancel', mRoot)?.addEventListener('click', closeM);
        $('#mir-backdrop', mRoot)?.addEventListener('click', (e) => { if (e.target.id === 'mir-backdrop') closeM(); });
        $('#mir-save', mRoot)?.addEventListener('click', async () => {
          const mirrorUrls = ($('#mir-lines', mRoot)?.value || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
          try {
            await api('POST', `/api/subscriptions/${sub.id}/mirrors`, { mirrorUrls });
            toast(t('common.success'), 'ok');
            closeM();
            renderSubscriptions();
          } catch (err) { toast(err.message, 'err'); }
        });
      });
    });
    $$('[data-sub-prune]', root).forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          const res = await api('POST', '/api/nodes/prune-dead', { subscriptionId: b.dataset.subPrune, action: 'delete' });
          toast(`${fmtNum(res.affected || 0)} ${t('configs.pruneResult')}`, res.affected ? 'ok' : 'info');
          renderSubscriptions();
        } catch (err) { toast(err.message, 'err'); }
      });
    });
    $$('[data-sub-del]', root).forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          await api('DELETE', `/api/subscriptions/${b.dataset.subDel}`);
          renderSubscriptions();
        } catch (err) { toast(err.message, 'err'); }
      });
    });
  }

  /* ------------------------------- Rules View ------------------------------ */
  function renderRules() {
    const root = $('#rules-root');
    if (!root || !state.S) return;
    const R = state.S.rules || {};
    if (!state.ruleSetsStatus) {
      api('GET', '/api/rules/sets-status').then((r) => {
        state.ruleSetsStatus = r.items || [];
        if (state.view === 'rules') renderRules();
      }).catch(() => {});
    }
    const sets = state.ruleSetsStatus || [];
    root.innerHTML = `
      <div class="grid-2">
        <section class="card">
          <div class="card-head-row"><h3 class="card-title">${ICONS.route} ${esc(t('rules.title'))}</h3></div>
          <label class="check-row"><input type="checkbox" id="rl-iran" ${R.iranDirect ? 'checked' : ''}><span>${esc(t('rules.iranDirect'))}</span></label>
          <label class="check-row"><input type="checkbox" id="rl-ads" ${R.adBlock ? 'checked' : ''}><span>${esc(t('rules.adBlock'))}</span></label>
          <label class="field"><span>${esc(t('rules.directDomains'))}</span><textarea class="input ltr" id="rl-direct" rows="4">${esc((R.directDomains || []).join('\n'))}</textarea></label>
          <label class="field"><span>${esc(t('rules.proxyDomains'))}</span><textarea class="input ltr" id="rl-proxy" rows="4">${esc((R.proxyDomains || []).join('\n'))}</textarea></label>
          <label class="field"><span>${esc(t('rules.blockDomains'))}</span><textarea class="input ltr" id="rl-block" rows="3">${esc((R.blockDomains || []).join('\n'))}</textarea></label>
          <button type="button" class="btn primary" id="rl-save">${esc(t('common.save'))}</button>

          <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border-soft)">
            <div class="card-head-row" style="margin-bottom:8px">
              <strong style="font-size:12.5px">${esc(t('rules.ruleSetsTitle'))}</strong>
              <button type="button" class="btn ghost small" id="rl-upd-sets" ${state.busy.ruleSets ? 'disabled' : ''}>${ICONS.refresh} ${esc(t('rules.updateSetsBtn'))}</button>
            </div>
            <div class="dest-chips">
              ${sets.map((s) => `<span class="dest-chip ltr">${esc(s.tag)} · ${esc(s.cached ? `${t('rules.setsCached')} (${formatBytes(s.size)})` : t('rules.setsRemote'))}</span>`).join('')}
            </div>
          </div>
        </section>

        <div style="display:flex;flex-direction:column;gap:16px">
          <section class="card">
            <div class="card-head-row">
              <h3 class="card-title">${ICONS.server} ${esc(t('rules.appRules'))}</h3>
              <button type="button" class="btn ghost small" id="app-pick-btn">${ICONS.refresh} ${esc(t('rules.pickProcess'))}</button>
            </div>
            <div style="display:flex;gap:8px;margin-bottom:12px">
              <input class="input ltr" id="app-proc" placeholder="${esc(t('rules.appProcessPlaceholder'))}">
              <select class="input select-compact" id="app-action">
                <option value="proxy">Proxy</option>
                <option value="direct">Direct</option>
                <option value="block">Block</option>
              </select>
              <button type="button" class="btn primary small" id="app-add">${esc(t('rules.addAppRule'))}</button>
            </div>
            ${state.showProcPicker ? `
              <div class="proc-picker">
                ${!state.processes
                  ? `<span class="caption">${esc(t('rules.loadingProcs'))}</span>`
                  : [...(state.processes.running || []), ...(state.processes.common || [])].slice(0, 40).map((p) => `<button type="button" class="proc-chip" data-pick-proc="${esc(p)}">${esc(p)}</button>`).join('')
                }
              </div>
            ` : ''}
            <div class="node-list">
              ${(R.appRules || []).map((ar) => `
                <div class="node-row" style="padding:8px 11px">
                  <span class="ltr">${esc(ar.process)}</span>
                  <div style="display:flex;gap:8px;align-items:center">
                    <span class="proto-tag">${esc(ar.action)}</span>
                    <button type="button" class="icon-btn is-danger" data-del-app="${esc(ar.id)}">${ICONS.trash}</button>
                  </div>
                </div>
              `).join('')}
            </div>
          </section>

          <section class="card">
            <div class="card-head-row"><h3 class="card-title">${ICONS.zap} ${esc(t('rules.simulatorTitle'))}</h3></div>
            <div style="display:flex;gap:8px">
              <input class="input ltr" id="sim-host" placeholder="${esc(t('rules.simHost'))}">
              <input class="input ltr" id="sim-proc" placeholder="${esc(t('rules.simProc'))}">
              <button type="button" class="btn ghost small" id="sim-run">${esc(t('rules.simBtn'))}</button>
            </div>
            ${state.simResult ? `<div class="caption" style="margin-top:10px;color:var(--teal)"><strong>${esc(state.simResult.route)}</strong>: ${esc(state.simResult.reason)}</div>` : ''}
          </section>

          ${(() => {
            const flow = (state.S.settings && state.S.settings.flowRouting) || {};
            const allNodes = state.S.nodes || [];
            const optsHtml = (curVal) => [
              `<option value="auto" ${curVal === 'auto' ? 'selected' : ''}>⚡ Auto (URLTest)</option>`,
              `<option value="warp" ${curVal === 'warp' ? 'selected' : ''}>☁ WARP</option>`,
              `<option value="tor" ${curVal === 'tor' ? 'selected' : ''}>🧅 Tor</option>`,
              ...allNodes.map((n) => `<option value="node-${esc(n.id)}" ${curVal === `node-${n.id}` ? 'selected' : ''}>${esc(n.name)}</option>`),
            ].join('');
            return `
              <section class="card">
                <div class="card-head-row"><h3 class="card-title">${ICONS.route} ${esc(t('rules.flowTitle'))}</h3></div>
                <label class="check-row"><input type="checkbox" id="flow-enable" ${flow.enabled ? 'checked' : ''}><span>${esc(t('rules.flowEnable'))}</span></label>
                <div class="ed-grid">
                  <label class="field"><span>${esc(t('rules.flowInteractive'))}</span><select class="input" id="flow-interactive">${optsHtml(flow.interactiveTag || 'auto')}</select></label>
                  <label class="field"><span>${esc(t('rules.flowBulk'))}</span><select class="input" id="flow-bulk">${optsHtml(flow.bulkTag || 'auto')}</select></label>
                </div>
                <div class="ed-grid">
                  <label class="field"><span>${esc(t('rules.flowInteractiveDomains'))}</span><textarea class="input ltr" id="flow-inter-domains" rows="3">${esc((flow.interactiveDomains || []).join('\n'))}</textarea></label>
                  <label class="field"><span>${esc(t('rules.flowBulkDomains'))}</span><textarea class="input ltr" id="flow-bulk-domains" rows="3">${esc((flow.bulkDomains || []).join('\n'))}</textarea></label>
                </div>
                <button type="button" class="btn primary small" id="flow-save">${esc(t('common.save'))}</button>
              </section>
            `;
          })()}
        </div>
      </div>
    `;

    $('#rl-save', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/rules', {
          iranDirect: $('#rl-iran', root).checked,
          adBlock: $('#rl-ads', root).checked,
          directDomains: $('#rl-direct', root).value,
          proxyDomains: $('#rl-proxy', root).value,
          blockDomains: $('#rl-block', root).value,
        });
        toast(t('common.success'), 'ok');
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#flow-save', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/settings', {
          settings: {
            flowRouting: {
              enabled: $('#flow-enable', root).checked,
              interactiveTag: $('#flow-interactive', root).value,
              bulkTag: $('#flow-bulk', root).value,
              interactiveDomains: $('#flow-inter-domains', root).value,
              bulkDomains: $('#flow-bulk-domains', root).value,
            },
          },
        });
        toast(t('common.success'), 'ok');
        refreshAdvisor();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#rl-upd-sets', root)?.addEventListener('click', async () => {
      state.busy.ruleSets = true;
      renderRules();
      try {
        const res = await api('POST', '/api/rules/update-sets', {});
        toast(`${fmtNum((res.updated || []).length)} ${t('common.success')}`, 'ok');
        const stRes = await api('GET', '/api/rules/sets-status');
        state.ruleSetsStatus = stRes.items || [];
      } catch (err) {
        toast(err.message, 'err');
      } finally {
        state.busy.ruleSets = false;
        renderRules();
      }
    });
    $('#app-pick-btn', root)?.addEventListener('click', async () => {
      state.showProcPicker = !state.showProcPicker;
      renderRules();
      if (state.showProcPicker) {
        try {
          state.processes = await api('GET', '/api/processes');
          renderRules();
        } catch {}
      }
    });
    $$('[data-pick-proc]', root).forEach((b) => {
      b.addEventListener('click', () => {
        if ($('#app-proc', root)) $('#app-proc', root).value = b.dataset.pickProc;
      });
    });
    $('#app-add', root)?.addEventListener('click', async () => {
      const proc = ($('#app-proc', root).value || '').trim();
      const action = $('#app-action', root).value;
      if (!proc) return;
      try {
        await api('POST', '/api/app-rules', { process: proc, action });
        renderRules();
      } catch (err) { toast(err.message, 'err'); }
    });
    $$('[data-del-app]', root).forEach((b) => {
      b.addEventListener('click', async () => {
        await api('DELETE', `/api/app-rules/${b.dataset.delApp}`);
        renderRules();
      });
    });
    $('#sim-run', root)?.addEventListener('click', async () => {
      const res = await api('POST', '/api/rules/simulate', {
        host: $('#sim-host', root).value,
        process: $('#sim-proc', root).value,
      });
      state.simResult = res;
      renderRules();
    });
  }

  /* ---------------------------- Diagnostics View --------------------------- */
  function renderDiagnostics() {
    const root = $('#diag-root');
    if (!root || !state.S) return;
    const S = state.S;
    const job = state.job;
    const lang = I18N.getLang();
    const net = S.network || { networkKey: 'default', iface: 'default', subnet: 'local' };
    const ispProfiles = (S.settings && S.settings.ispProfiles) || {};
    const activeNode = (S.nodes || []).find((n) => n.id === S.selected) || (S.nodes || [])[0] || null;
    const defDpiHost = (activeNode && activeNode.host) || '1.1.1.1';
    const defDpiSni = (activeNode && activeNode.outbound && activeNode.outbound.tls && activeNode.outbound.tls.server_name) || 'www.cloudflare.com';
    const throttledList = (S.nodes || [])
      .map((n) => ({ n, r: (S.results && S.results[n.id]) || {} }))
      .filter(({ r }) => r.throttled || (Array.isArray(r.speedCurve) && r.speedCurve.length > 0));

    root.innerHTML = `
      <section class="card" style="margin-bottom:16px">
        <div class="card-head-row"><h3 class="card-title">${ICONS.zap} ${esc(t('diag.title'))}</h3></div>
        <div style="display:flex;flex-wrap:wrap;gap:10px">
          <button type="button" class="btn primary" id="dg-tcp">${esc(t('diag.runTcp'))}</button>
          <button type="button" class="btn ghost" id="dg-real">${esc(t('diag.runReal'))}</button>
          <button type="button" class="btn ghost" id="dg-speed">${esc(t('diag.runSpeed'))}</button>
          <button type="button" class="btn ghost" id="dg-advping">${esc(t('diag.runAdvPing'))}</button>
          <button type="button" class="btn ghost" id="dg-net">${esc(t('diag.runNetwork'))}</button>
          <button type="button" class="btn ghost" id="dg-cdn">${ICONS.globe} ${esc(t('configs.cleanIpBtn'))}</button>
          <button type="button" class="btn ghost" id="dg-sni">${ICONS.shield} ${esc(t('diag.runSni'))}</button>
          <button type="button" class="btn ghost" id="dg-bench">${ICONS.route} ${esc(t('diag.runRouteBench'))}</button>
          ${job && job.running ? `<button type="button" class="btn danger-ghost" id="dg-cancel">${esc(t('diag.cancelJob'))}</button>` : ''}
        </div>
        ${job && job.running ? `<div class="caption" style="margin-top:10px;color:var(--teal)">${fmtNum(job.done)} / ${fmtNum(job.total)}</div>` : ''}
        ${state.advPing ? `
          <div class="kpi-strip" style="margin-top:14px">
            <div class="kpi-tile"><span class="kpi-label">Min</span><strong class="kpi-val ltr">${state.advPing.min ?? '—'} ms</strong></div>
            <div class="kpi-tile"><span class="kpi-label">Avg</span><strong class="kpi-val ltr">${state.advPing.avg ?? '—'} ms</strong></div>
            <div class="kpi-tile"><span class="kpi-label">Jitter</span><strong class="kpi-val ltr">${state.advPing.jitter ?? '—'} ms</strong></div>
            <div class="kpi-tile"><span class="kpi-label">Loss</span><strong class="kpi-val ltr">${state.advPing.loss ?? 0}%</strong></div>
          </div>
        ` : ''}
        ${state.netCheck ? `
          <div class="kpi-strip" style="margin-top:14px">
            <div class="kpi-tile"><span class="kpi-label">Cloudflare TCP</span><strong class="kpi-val ltr">${state.netCheck.tcp && state.netCheck.tcp.ok ? `${state.netCheck.tcp.ms} ms` : 'Fail'}</strong></div>
            <div class="kpi-tile"><span class="kpi-label">DNS IPv4</span><strong class="kpi-val">${state.netCheck.dns ? 'OK' : 'Fail'}</strong></div>
            <div class="kpi-tile"><span class="kpi-label">DNS IPv6</span><strong class="kpi-val">${state.netCheck.dnsV6 ? 'OK' : 'N/A'}</strong></div>
            <div class="kpi-tile"><span class="kpi-label">IPv6 Connectivity</span><strong class="kpi-val">${state.netCheck.ipv6 ? 'OK' : 'N/A'}</strong></div>
          </div>
        ` : ''}
        ${throttledList.length ? `
          <div class="node-list" style="margin-top:14px">
            ${throttledList.slice(0, 5).map(({ n, r }) => `
              <div class="node-row" style="padding:8px 12px">
                <div>
                  <strong>${esc(n.name)}</strong>
                  ${r.throttled ? `<span class="badge-warn" style="margin-inline-start:6px">${esc(t('configs.throttledBadge'))} (${fmtNum(r.decayRatio || 0)}%)</span>` : ''}
                </div>
                <span class="caption ltr">${r.speed ? `${esc(r.speed.downMbps)} Mbps` : ''} · Decay: ${fmtNum(r.decayRatio || 0)}%</span>
              </div>
            `).join('')}
          </div>
        ` : ''}
      </section>

      <section class="card" style="margin-bottom:16px">
        <div class="card-head-row">
          <h3 class="card-title">${ICONS.shield} ${esc(t('diag.dpiTitle'))}</h3>
          <span class="nav-badge ltr">${esc(net.networkKey)} · ${esc(net.iface)}</span>
        </div>
        <p class="caption" style="margin-top:0">${esc(t('diag.dpiSub'))}</p>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px">
          <input class="input ltr" id="dpi-host" style="flex:1;min-width:180px" value="${esc(defDpiHost)}" placeholder="${esc(t('diag.dpiHostPlaceholder'))}">
          <input class="input ltr" id="dpi-sni" style="flex:1;min-width:200px" value="${esc(defDpiSni)}" placeholder="${esc(t('diag.dpiSniPlaceholder'))}">
          <button type="button" class="btn primary small" id="dpi-run-apply" ${state.busy.dpi ? 'disabled' : ''}>${ICONS.zap} ${esc(t('diag.dpiRun'))}</button>
          <button type="button" class="btn ghost small" id="dpi-run-only" ${state.busy.dpi ? 'disabled' : ''}>${esc(t('diag.dpiRunOnly'))}</button>
        </div>
        ${state.dpiProbe ? `
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px;align-items:center">
            <span class="proto-tag">DPI: ${esc(state.dpiProbe.dpiType)}</span>
            <span class="badge-ok">${esc(t('diag.dpiBestLabel'))}: ${esc(state.dpiProbe.recommended.fragmentPreset)} (${esc(state.dpiProbe.recommended.fragmentFallbackDelay)})</span>
            ${state.dpiProbe.recommended.recordFragment ? `<span class="nav-badge">Record Fragment</span>` : ''}
          </div>
          <div class="node-list" style="margin-bottom:10px">
            ${(state.dpiProbe.strategies || []).map((st) => `
              <div class="node-row" style="padding:7px 11px">
                <span>${esc(lang === 'en' ? st.labelEn : st.labelFa)}</span>
                <div style="display:flex;gap:8px;align-items:center">
                  <span class="caption ltr">${esc(st.stage || '')}</span>
                  <span class="ping-badge ${st.ok ? 'is-good' : 'is-bad'} ltr">${st.ok ? `${st.elapsedMs} ms` : (st.reason || 'blocked')}</span>
                </div>
              </div>
            `).join('')}
          </div>
        ` : ''}
        ${Object.keys(ispProfiles).length ? `
          <div class="dest-chips">
            ${Object.entries(ispProfiles).map(([k, p]) => `
              <button type="button" class="dest-chip ltr" data-apply-dpi-prof="${esc(k)}" style="cursor:pointer">
                ${esc(k)}: ${esc(p.fragmentPreset || 'standard')} (${esc(p.dpiType || '')})
              </button>
            `).join('')}
          </div>
        ` : ''}
      </section>

      ${(() => {
        if (state.canaryHistory === null) {
          state.canaryHistory = [];
          api('GET', '/api/canary/history').then((r) => {
            state.canaryHistory = r.timeline || [];
            if (state.view === 'diagnostics') renderDiagnostics();
          }).catch(() => {});
        }
        const timeline = (state.canaryHistory && state.canaryHistory.length) ? state.canaryHistory : (S.canaryLatest ? [S.canaryLatest] : []);
        const latest = timeline.length ? timeline[timeline.length - 1] : S.canaryLatest;
        const sla = S.operatorSlaSummary || { networkKey: net.networkKey, subs: [], nodes: [], bestNodeId: null };
        const slaNodes = (sla.nodes || []).filter((x) => x.checks > 0).slice(0, 6);
        const slaSubs = (sla.subs || []).filter((x) => x.checks > 0).slice(0, 4);

        return `
          <div class="grid-2" style="margin-bottom:16px">
            <section class="card">
              <div class="card-head-row">
                <h3 class="card-title">${ICONS.globe} ${esc(t('diag.canaryTitle'))}</h3>
                <button type="button" class="btn primary small" id="canary-scan-btn" ${state.busy.canary ? 'disabled' : ''}>
                  ${ICONS.refresh} ${esc(state.busy.canary ? t('diag.canaryScanning') : t('diag.canaryScan'))}
                </button>
              </div>
              <p class="caption" style="margin-top:0">${esc(t('diag.canarySub'))}</p>
              ${latest ? `
                <div class="kpi-strip" style="margin-bottom:10px">
                  <div class="kpi-tile"><span class="kpi-label">QUIC / 443</span><strong class="kpi-val ${latest.quic443 ? 'is-good' : 'is-bad'} ltr">${latest.quic443 ? `${fmtNum(latest.quic443Ms || 0)} ms` : 'Drop'}</strong></div>
                  <div class="kpi-tile"><span class="kpi-label">DoQ / 853</span><strong class="kpi-val ${latest.doq853 ? 'is-good' : 'is-bad'} ltr">${latest.doq853 ? `${fmtNum(latest.doq853Ms || 0)} ms` : 'Drop'}</strong></div>
                  <div class="kpi-tile"><span class="kpi-label">DoH</span><strong class="kpi-val ${latest.dohOk ? 'is-good' : 'is-bad'} ltr">${latest.dohOk ? `${fmtNum(latest.dohMs || 0)} ms` : 'Fail'}</strong></div>
                  <div class="kpi-tile"><span class="kpi-label">ECH / TLS</span><strong class="kpi-val ltr">${latest.echAvailable ? 'ECH' : 'No-ECH'} · ${latest.tls443 ? 'OK' : 'Blk'}</strong></div>
                </div>
              ` : ''}
              ${timeline.length ? `
                <div class="node-list">
                  ${[...timeline].reverse().slice(0, 5).map((item) => `
                    <div class="node-row" style="padding:7px 11px">
                      <div>
                        <span class="caption ltr">${esc(new Date(item.timestamp).toLocaleTimeString())} · ${esc(item.networkKey)}</span>
                        ${(item.shifts && item.shifts.length) ? `<span class="badge-danger" style="margin-inline-start:6px">${esc(t('diag.canaryShift'))}: ${esc(item.shifts.join(', '))}</span>` : ''}
                      </div>
                      <span class="caption ltr">QUIC:${item.quic443 ? '✓' : '✕'} DoH:${item.dohOk ? '✓' : '✕'} TLS:${item.tls443 ? '✓' : '✕'}</span>
                    </div>
                  `).join('')}
                </div>
              ` : ''}
            </section>

            <section class="card">
              <div class="card-head-row">
                <h3 class="card-title">${ICONS.sliders} ${esc(t('diag.slaTitle'))}</h3>
                <button type="button" class="btn ghost small" id="sla-switch-btn" ${!sla.bestNodeId ? 'disabled' : ''}>${ICONS.zap} ${esc(t('diag.slaSwitchBest'))}</button>
              </div>
              <p class="caption" style="margin-top:0">${esc(t('diag.slaSub'))} · <span class="ltr">${esc(sla.networkKey)}</span></p>
              ${(!slaNodes.length && !slaSubs.length) ? `<div class="caption">${esc(t('diag.slaEmpty'))}</div>` : `
                ${slaSubs.length ? `
                  <div class="dest-chips" style="margin-bottom:10px">
                    ${slaSubs.map((s) => `<span class="dest-chip ltr">${esc(s.name)}: SLA ${fmtNum(s.score)}/100</span>`).join('')}
                  </div>
                ` : ''}
                <div class="node-list">
                  ${slaNodes.map((n) => {
                    const cls = n.score >= 75 ? 'badge-ok' : n.score >= 45 ? 'badge-warn' : 'badge-danger';
                    const avail = Math.round((n.successes / Math.max(1, n.checks)) * 100);
                    return `
                      <div class="node-row" style="padding:7px 11px">
                        <div>
                          <strong>${esc(n.name)}</strong>
                          ${n.throttledCount ? `<span class="badge-warn" style="margin-inline-start:6px">${esc(t('configs.throttledBadge'))}×${fmtNum(n.throttledCount)}</span>` : ''}
                        </div>
                        <div style="display:flex;gap:8px;align-items:center">
                          <span class="caption ltr">${fmtNum(avail)}%${n.avgDelayMs ? ` · ${fmtNum(n.avgDelayMs)}ms` : ''}</span>
                          <span class="${cls} ltr">${fmtNum(n.score)}/100</span>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              `}
            </section>
          </div>
        `;
      })()}

      ${renderAdvisorCardHtml()}
    `;
    $('#dg-tcp', root)?.addEventListener('click', () => api('POST', '/api/test/tcp', {}).catch((e) => toast(e.message, 'err')));
    $('#dg-real', root)?.addEventListener('click', () => api('POST', '/api/test/real', {}).catch((e) => toast(e.message, 'err')));
    $('#dg-speed', root)?.addEventListener('click', () => api('POST', '/api/test/speed', {}).catch((e) => toast(e.message, 'err')));
    $('#dg-cancel', root)?.addEventListener('click', () => api('POST', '/api/test/cancel', {}).catch(() => {}));
    $('#dg-advping', root)?.addEventListener('click', runAdvancedPing);
    $('#dg-cdn', root)?.addEventListener('click', () => openCdnScanModal(null));
    $('#dg-sni', root)?.addEventListener('click', openSniTestModal);
    $('#dg-bench', root)?.addEventListener('click', openRouteBenchmarkModal);
    $('#dg-net', root)?.addEventListener('click', async () => {
      try {
        state.netCheck = await api('POST', '/api/network/check', {});
        renderDiagnostics();
      } catch (err) { toast(err.message, 'err'); }
    });
    const runDpiProbe = async (apply) => {
      state.busy.dpi = true;
      renderDiagnostics();
      try {
        const res = await api('POST', '/api/dpi/probe', {
          host: ($('#dpi-host', root)?.value || '').trim() || '1.1.1.1',
          port: 443,
          sni: ($('#dpi-sni', root)?.value || '').trim() || 'www.cloudflare.com',
          apply,
        });
        state.dpiProbe = res;
        toast(`${res.dpiType} -> ${res.recommended.fragmentPreset}`, 'ok');
      } catch (err) {
        toast(err.message, 'err');
      } finally {
        state.busy.dpi = false;
        renderDiagnostics();
        refreshAdvisor();
      }
    };
    $('#dpi-run-apply', root)?.addEventListener('click', () => runDpiProbe(true));
    $('#dpi-run-only', root)?.addEventListener('click', () => runDpiProbe(false));
    $$('[data-apply-dpi-prof]', root).forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          await api('POST', '/api/dpi/apply-profile', { networkKey: b.dataset.applyDpiProf });
          toast(t('common.success'), 'ok');
          renderDiagnostics();
        } catch (err) { toast(err.message, 'err'); }
      });
    });
    $('#canary-scan-btn', root)?.addEventListener('click', async () => {
      state.busy.canary = true;
      renderDiagnostics();
      try {
        const res = await api('POST', '/api/canary/scan', {
          quicHost: ($('#dpi-host', root)?.value || '').trim() || '1.1.1.1',
          sni: ($('#dpi-sni', root)?.value || '').trim() || 'www.cloudflare.com',
        });
        state.canaryHistory = res.timeline || [];
        toast(t('common.success'), 'ok');
      } catch (err) {
        toast(err.message, 'err');
      } finally {
        state.busy.canary = false;
        renderDiagnostics();
        refreshAdvisor();
      }
    });
    $('#sla-switch-btn', root)?.addEventListener('click', async () => {
      try {
        const res = await api('POST', '/api/sla/switch-best', {});
        toast(`${t('common.success')}${res.switchedTo ? `: ${res.switchedTo.name}` : ''}`, 'ok');
        renderDiagnostics();
      } catch (err) { toast(err.message, 'err'); }
    });
    bindAdvisorHandlers(root);
  }

  /* ------------------------------- Logs View ------------------------------- */
  function renderLogs() {
    const tbody = $('#logs-body');
    if (!tbody) return;
    const all = [...state.logs.active, ...state.logs.history];
    const q = ($('#log-search')?.value || '').trim().toLowerCase();
    const st = $('#log-status')?.value || '';
    const rt = $('#log-route')?.value || '';
    const appSel = $('#log-app');
    const selectedApp = appSel ? appSel.value : '';

    const uniqueApps = Array.from(new Set(all.map((it) => it.process).filter(Boolean))).sort();
    if (appSel) {
      const prev = appSel.value;
      appSel.innerHTML = `<option value="">${esc(t('logs.allApps'))}</option>` +
        uniqueApps.map((a) => `<option value="${esc(a)}" ${a === prev ? 'selected' : ''}>${esc(a)}</option>`).join('');
    }

    const statsWrap = $('#logs-stats');
    if (statsWrap) {
      const blockedCount = all.filter((x) => x.blocked || x.status === 'blocked').length;
      const totalBytes = all.reduce((acc, x) => acc + (x.download || 0) + (x.upload || 0), 0);
      statsWrap.innerHTML = `
        <div class="kpi-tile"><span class="kpi-label">${esc(t('logs.activeConns'))}</span><strong class="kpi-val">${fmtNum(state.logs.active.length)}</strong></div>
        <div class="kpi-tile"><span class="kpi-label">${esc(t('logs.totalLogged'))}</span><strong class="kpi-val">${fmtNum(all.length)}</strong></div>
        <div class="kpi-tile"><span class="kpi-label">${esc(t('logs.blockedCount'))}</span><strong class="kpi-val">${fmtNum(blockedCount)}</strong></div>
        <div class="kpi-tile"><span class="kpi-label">${esc(t('logs.sessionVol'))}</span><strong class="kpi-val ltr">${esc(formatBytes(totalBytes))}</strong></div>
      `;
    }

    const filtered = all.filter((it) => {
      if (selectedApp && it.process !== selectedApp) return false;
      if (st && it.status !== st) return false;
      if (rt && it.route && it.route.kind !== rt) return false;
      if (q) {
        const hay = `${it.host || ''} ${it.process || ''} ${it.rule || ''} ${it.destinationIP || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (state.logGroupByApp) {
      const groups = new Map();
      for (const it of filtered) {
        const k = it.process || 'System';
        const g = groups.get(k) || { app: k, count: 0, bytes: 0, lastMs: 0, hosts: new Set(), routes: new Set() };
        g.count += 1;
        g.bytes += (it.download || 0) + (it.upload || 0);
        if ((it.startMs || 0) > g.lastMs) g.lastMs = it.startMs || 0;
        if (it.host) g.hosts.add(it.host);
        if (it.route && it.route.label) g.routes.add(it.route.label);
        groups.set(k, g);
      }
      const rows = Array.from(groups.values()).sort((a, b) => b.bytes - a.bytes);
      tbody.innerHTML = rows.map((g) => `
        <tr>
          <td class="ltr">${esc(g.lastMs ? new Date(g.lastMs).toLocaleTimeString() : '—')}</td>
          <td><strong>${esc(g.app)}</strong></td>
          <td class="ltr">${esc(Array.from(g.hosts).slice(0, 3).join(', ') || '—')}</td>
          <td>${esc(Array.from(g.routes).slice(0, 2).join(', ') || '—')}</td>
          <td>${fmtNum(g.count)} ${esc(t('logs.requestsCount'))}</td>
          <td class="ltr">${esc(formatBytes(g.bytes))}</td>
          <td>—</td>
          <td>${esc(t('active'))}</td>
        </tr>
      `).join('');
      if ($('#log-more')) $('#log-more').hidden = true;
      if ($('#logs-foot-text')) $('#logs-foot-text').textContent = `${fmtNum(rows.length)} / ${fmtNum(filtered.length)}`;
    } else {
      const items = filtered.slice(0, state.logLimit);
      tbody.innerHTML = items.map((it) => `
        <tr>
          <td class="ltr">${esc(new Date(it.startMs || Date.now()).toLocaleTimeString())}</td>
          <td>${esc(it.process || '—')}</td>
          <td class="ltr">${esc(maskHost(it.host || '—'))}:${esc(it.port || '')}</td>
          <td>${esc((it.route && it.route.label) || '—')}</td>
          <td class="ltr">${esc(it.rule || '—')}</td>
          <td class="ltr">${esc(formatBytes((it.download || 0) + (it.upload || 0)))}</td>
          <td class="ltr">${it.durationMs != null ? `${fmtNum(it.durationMs)} ms` : '…'}</td>
          <td>${esc(it.status || '')}</td>
        </tr>
      `).join('');
      if ($('#log-more')) $('#log-more').hidden = filtered.length <= items.length;
      if ($('#logs-foot-text')) $('#logs-foot-text').textContent = `${fmtNum(items.length)} / ${fmtNum(filtered.length)}`;
    }

    const appTotals = new Map();
    for (const it of all) {
      const p = it.process || 'System';
      appTotals.set(p, (appTotals.get(p) || 0) + (it.download || 0) + (it.upload || 0));
    }
    const intel = $('#app-intel');
    if (intel) {
      const topApps = Array.from(appTotals.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8);
      intel.innerHTML = topApps.length
        ? topApps.map(([name, bytes]) => `<span class="dest-chip ltr">${esc(name)} · ${esc(formatBytes(bytes))}</span>`).join('')
        : esc(t('logs.collecting'));
    }
  }

  /* ---------------------- Extensions View (WARP, Tor, Lock) ---------------- */
  function renderExtensions() {
    const root = $('#ext-root');
    if (!root || !state.S) return;
    const S = state.S;
    const warp = (S.settings && S.settings.warp) || {};
    const tor = S.tor || {};
    const torSet = (S.settings && S.settings.tor) || {};
    const lock = (S.settings && S.settings.securityLock) || {};
    const sidecars = S.sidecars || {};
    const psSt = sidecars.psiphon || {};
    const dnSt = sidecars.dnstt || {};
    const i2St = sidecars.i2p || {};
    const icSt = sidecars.icmp || {};
    const rlSt = sidecars.relay || {};
    const psSet = (S.settings && S.settings.psiphon) || {};
    const dnSet = (S.settings && S.settings.dnstt) || {};
    const icSet = (S.settings && S.settings.icmp) || {};
    const torPresets = S.torBridgePresets || [
      { id: 'snowflake', nameFa: 'Snowflake (WebRTC رایگان)' },
      { id: 'webrtc_turn', nameFa: 'WebRTC STUN/TURN چندمسیره' },
      { id: 'meek', nameFa: 'Meek (CDN Domain Fronting)' },
    ];
    const lang = I18N.getLang();
    const wb = state.workerBundle;
    const cloudProv = state.cloudProvider || (wb && wb.provider) || 'cloudflare';
    const fr = state.frontingResults;
    const vg = state.vpngate;

    root.innerHTML = `
      <div class="grid-2">
        <section class="card ed-span2" style="grid-column:1 / -1;border-color:rgba(45,212,191,0.34)">
          <div class="card-head-row">
            <h3 class="card-title">${ICONS.zap} ${esc(t('ext.freeHubTitle'))}</h3>
            <span class="nav-badge">${fmtNum(S.freeFeedsCount || 3)} feeds</span>
          </div>
          <p class="caption" style="margin-top:0">${esc(t('ext.freeHubSub'))}</p>
          <div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:14px">
            <button type="button" class="btn primary" id="ext-magic-free" ${state.busy.magicFree ? 'disabled' : ''}>
              ${ICONS.zap} ${esc(state.busy.magicFree ? t('dash.magicFreeWorking') : t('dash.magicFreeBtn'))}
            </button>
            <button type="button" class="btn ghost" id="free-harvest-btn" ${state.busy.freeHarvest ? 'disabled' : ''}>
              ${ICONS.refresh} ${esc(state.busy.freeHarvest ? t('ext.freeHarvestBusy') : t('ext.freeHarvestBtn'))}
            </button>
            <button type="button" class="btn ghost" id="vpngate-fetch-btn" ${state.busy.vpngate ? 'disabled' : ''}>
              ${ICONS.globe} ${esc(state.busy.vpngate ? t('ext.vpngateBusy') : t('ext.vpngateFetch'))}
            </button>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;padding-top:10px;border-top:1px solid var(--border-soft)">
            <input class="input ltr" id="ssconf-url-in" style="flex:1;min-width:220px" placeholder="${esc(t('ext.ssconfPlaceholder'))}">
            <button type="button" class="btn ghost small" id="ssconf-imp-btn">${ICONS.plus} ${esc(t('ext.ssconfBtn'))}</button>
          </div>
          ${Array.isArray(vg) && vg.length ? `
            <div style="margin-bottom:14px;padding:10px;border:1px solid var(--border-soft);border-radius:10px">
              <strong style="display:block;font-size:12px;margin-bottom:8px">${esc(t('ext.vpngateTitle'))}</strong>
              <div class="dest-chips">
                ${vg.slice(0, 8).map((r, idx) => `
                  <button type="button" class="dest-chip ltr" data-dl-ovpn="${idx}" style="cursor:pointer" title="${esc(r.countryLong)}">
                    ${esc(r.countryShort)} · ${esc(r.ip)}:${esc(r.port)} · ${esc(r.speedMbps)}Mbps${r.tcpMs != null ? ` · ${r.tcpMs}ms` : ''} · ⬇ .ovpn
                  </button>
                `).join('')}
              </div>
            </div>
          ` : ''}
          <div style="padding-top:12px;border-top:1px solid var(--border-soft)">
            <strong style="display:block;font-size:13px;margin-bottom:4px">${esc(t('ext.workerTitle'))}</strong>
            <p class="caption" style="margin:0 0 10px">${esc(t('ext.workerSub'))}</p>
            <div class="ed-grid">
              <label class="field">
                <span>${esc(t('ext.cloudProvider'))}</span>
                <select class="input" id="worker-provider">
                  <option value="cloudflare" ${cloudProv === 'cloudflare' ? 'selected' : ''}>${esc(t('ext.cloudProviderCf'))}</option>
                  <option value="deno" ${cloudProv === 'deno' ? 'selected' : ''}>${esc(t('ext.cloudProviderDeno'))}</option>
                  <option value="huggingface" ${cloudProv === 'huggingface' ? 'selected' : ''}>${esc(t('ext.cloudProviderHf'))}</option>
                </select>
              </label>
              <label class="field">
                <span>${esc(t('ext.workerHost'))}</span>
                <input class="input ltr" id="worker-host-in" placeholder="${cloudProv === 'deno' ? 'my-sayeban.deno.dev' : cloudProv === 'huggingface' ? 'user-sayeban.hf.space' : 'my-sayeban.yourname.workers.dev'}" value="${esc((wb && wb.workerHost) || '')}">
              </label>
              <label class="field ed-span2">
                <span>${esc(t('ext.workerCleanIp'))}</span>
                <input class="input ltr" id="worker-clean-in" placeholder="104.16.132.229" value="${esc((wb && wb.cleanIp) || '')}">
              </label>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">
              <button type="button" class="btn primary small" id="worker-gen-btn">${ICONS.plus} ${esc(t('ext.workerGenBtn'))}</button>
              ${wb && wb.workerScript ? `<button type="button" class="btn ghost small" id="worker-copy-js">${ICONS.copy} ${esc(t('ext.workerCopyScript'))}</button>` : ''}
              ${wb && wb.shareLink ? `<button type="button" class="btn ghost small" id="worker-copy-link">${ICONS.copy} VLESS Link</button>` : ''}
            </div>
            ${wb && (wb.guideFa || wb.guideEn) ? `<p class="caption" style="margin:8px 0 0">${esc(lang === 'en' ? (wb.guideEn || '') : (wb.guideFa || ''))}</p>` : ''}
            ${wb && wb.workerScript ? `
              <textarea class="input ltr" id="worker-js-out" rows="4" readonly style="margin-top:8px;font-size:11px">${esc(wb.workerScript)}</textarea>
            ` : ''}
          </div>
        </section>

        <section class="card">
          <div class="card-head-row">
            <h3 class="card-title">${ICONS.shield} ${esc(t('ext.warpTitle'))}</h3>
            <span class="nav-badge">${esc(warp.registered ? t('ext.warpRegistered') : t('ext.warpNotRegistered'))}</span>
          </div>
          <p class="caption" style="margin-top:0">${esc(t('ext.warpSub'))}</p>
          <label class="check-row">
            <input type="checkbox" id="warp-enable" ${warp.enabled ? 'checked' : ''} ${!warp.registered ? 'disabled' : ''}>
            <span>${esc(t('ext.warpEnable'))}</span>
          </label>
          <div class="ed-grid">
            <label class="field">
              <span>${esc(t('ext.warpEndpoint'))}</span>
              <input class="input ltr" id="warp-ep" value="${esc(warp.endpoint || 'engage.cloudflareclient.com')}">
            </label>
            <label class="field">
              <span>${esc(t('ext.warpPort'))}</span>
              <input class="input ltr" id="warp-port" type="number" value="${esc(warp.port || 2408)}">
            </label>
            <label class="field ed-span2">
              <span>${esc(t('ext.warpLicense'))}</span>
              <input class="input ltr" id="warp-lic" value="${esc(warp.licenseKey || '')}" placeholder="xxxx-xxxx-xxxx">
            </label>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">
            <button type="button" class="btn primary small" id="warp-reg-btn">${ICONS.plus} ${esc(t('ext.warpRegister'))}</button>
            <button type="button" class="btn ghost small" id="warp-add-node" ${!warp.registered ? 'disabled' : ''}>${ICONS.server} ${esc(t('ext.warpAddNode'))}</button>
            <button type="button" class="btn ghost small" id="warp-scan-btn">${ICONS.zap} ${esc(t('ext.warpScan'))}</button>
            <button type="button" class="btn ghost small" id="warp-amnezia-btn" ${!warp.registered ? 'disabled' : ''}>${ICONS.shield} ${esc(t('ext.warpAmneziaBtn'))}</button>
          </div>
          ${state.amneziaConf ? `
            <div style="margin-top:10px">
              <textarea class="input ltr" id="warp-amnezia-out" rows="4" readonly style="font-size:11px">${esc(state.amneziaConf)}</textarea>
              <button type="button" class="btn ghost small" id="warp-amnezia-copy" style="margin-top:6px">${ICONS.copy} ${esc(t('common.copy'))}</button>
            </div>
          ` : ''}
          ${state.warpScan ? `
            <div class="dest-chips" style="margin-top:10px">
              ${state.warpScan.slice(0, 6).map((ep) => `
                <button type="button" class="dest-chip ltr" data-use-ep="${esc(ep.host)}" data-use-port="${esc(ep.port)}" style="cursor:pointer">
                  ${esc(ep.host)}:${esc(ep.port)} · ${ep.ok ? `${ep.ms}ms` : 'timeout'}
                </button>
              `).join('')}
            </div>
          ` : ''}
        </section>

        <section class="card">
          <div class="card-head-row">
            <h3 class="card-title">${ICONS.globe} ${esc(t('ext.torTitle'))}</h3>
            <span class="nav-badge">${esc(tor.status || 'stopped')} ${tor.bootstrapPct ? `${tor.bootstrapPct}%` : ''}</span>
          </div>
          <p class="caption" style="margin-top:0">${esc(t('ext.torSub'))}</p>
          ${!tor.binaryExists ? `
            <div class="hero-error" style="margin-bottom:10px">
              <div>${esc(t('ext.torMissingBin'))}</div>
              <button type="button" class="btn primary small" id="tor-install-btn" style="margin-top:8px" ${(S.installer && S.installer.running) ? 'disabled' : ''}>
                ${ICONS.refresh} ${esc((S.installer && S.installer.running && S.installer.kind === 'install-tor') ? (S.installer.message || '...') : t('ext.torInstall'))}
              </button>
              ${(S.installer && S.installer.error && S.installer.kind === 'install-tor') ? `<div style="margin-top:6px">${esc(S.installer.error)}</div>` : ''}
            </div>` : ''}
          ${tor.bootstrapPct > 0 && tor.bootstrapPct < 100 ? `<div class="sub-progress"><div class="sub-progress-fill" style="width:${tor.bootstrapPct}%"></div></div>` : ''}
          <div style="margin-bottom:8px">
            <span class="caption" style="display:block;margin-bottom:6px">${esc(t('ext.torPresetsLabel'))}</span>
            <div style="display:flex;flex-wrap:wrap;gap:6px">
              ${torPresets.map((p) => `<button type="button" class="btn ghost small" data-tor-preset="${esc(p.id)}">${ICONS.shield} ${esc(lang === 'en' ? (p.nameEn || p.id) : (p.nameFa || p.id))}</button>`).join('')}
            </div>
          </div>
          <label class="check-row">
            <input type="checkbox" id="tor-use-bridges" ${torSet.useBridges ? 'checked' : ''}>
            <span>${esc(t('ext.torBridgesEnable'))}</span>
          </label>
          <label class="field">
            <span>${esc(t('ext.torExitCountries'))}</span>
            <input class="input ltr" id="tor-exits" value="${esc(torSet.exitCountries || '')}" placeholder="de,nl,ch">
          </label>
          <label class="field">
            <span>${esc(t('ext.torBridges'))}</span>
            <textarea class="input ltr" id="tor-bridges" rows="3" placeholder="obfs4 ...">${esc(torSet.bridges || '')}</textarea>
          </label>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">
            ${tor.status === 'running' || tor.status === 'bootstrapping'
              ? `<button type="button" class="btn danger-ghost small" id="tor-stop-btn">${esc(t('ext.torStop'))}</button>
                 <button type="button" class="btn ghost small" id="tor-newnym-btn">${ICONS.refresh} ${esc(t('ext.torNewNym'))}</button>`
              : `<button type="button" class="btn primary small" id="tor-start-btn" ${!tor.binaryExists ? 'disabled' : ''}>${ICONS.power} ${esc(t('ext.torStart'))}</button>`
            }
            ${tor.socksPort ? `<span class="ping-badge ltr">SOCKS5 127.0.0.1:${esc(tor.socksPort)}</span>` : ''}
          </div>
        </section>

        <section class="card">
          <div class="card-head-row">
            <h3 class="card-title">${ICONS.route} ${esc(t('ext.sidecarsTitle'))}</h3>
            <span class="nav-badge ltr">P:${esc(psSt.status || 'stopped')} · D:${esc(dnSt.status || 'stopped')} · I:${esc(i2St.status || 'stopped')}</span>
          </div>
          <p class="caption" style="margin-top:0">${esc(t('ext.sidecarsSub'))}</p>
          <div style="padding-bottom:10px;border-bottom:1px solid var(--border-soft);margin-bottom:10px">
            <div class="ed-grid">
              <label class="field">
                <span>${esc(t('ext.psiphonRegion'))}</span>
                <input class="input ltr" id="psi-region" value="${esc(psSet.region || '')}" placeholder="DE">
              </label>
              <div class="field" style="justify-content:flex-end">
                ${psSt.status === 'running'
                  ? `<button type="button" class="btn danger-ghost small" id="psi-stop">${esc(t('ext.psiphonStop'))} (:${esc(psSt.socksPort)})</button>`
                  : `<button type="button" class="btn primary small" id="psi-start">${ICONS.power} ${esc(t('ext.psiphonStart'))}</button>`
                }
              </div>
            </div>
          </div>
          <div class="ed-grid" style="padding-bottom:10px;border-bottom:1px solid var(--border-soft);margin-bottom:10px">
            <label class="field">
              <span>${esc(t('ext.dnsttResolver'))}</span>
              <input class="input ltr" id="dnstt-res" value="${esc(dnSet.resolver || '1.1.1.1:53')}">
            </label>
            <label class="field">
              <span>${esc(t('ext.dnsttDomain'))}</span>
              <input class="input ltr" id="dnstt-dom" value="${esc(dnSet.domain || '')}" placeholder="t.example.com">
            </label>
            <label class="field ed-span2">
              <span>${esc(t('ext.dnsttPubkey'))}</span>
              <input class="input ltr" id="dnstt-key" value="${esc(dnSet.pubkey || '')}" placeholder="hex-pubkey">
            </label>
            <div class="ed-span2" style="display:flex;flex-wrap:wrap;gap:8px">
              ${dnSt.status === 'running'
                ? `<button type="button" class="btn danger-ghost small" id="dnstt-stop">${esc(t('ext.dnsttStop'))} (:${esc(dnSt.socksPort)})</button>`
                : `<button type="button" class="btn primary small" id="dnstt-start">${ICONS.power} ${esc(t('ext.dnsttStart'))}</button>`
              }
              ${i2St.status === 'running'
                ? `<button type="button" class="btn danger-ghost small" id="i2p-stop">${esc(t('ext.i2pStop'))} (:${esc(i2St.socksPort)})</button>`
                : `<button type="button" class="btn ghost small" id="i2p-start">${ICONS.globe} ${esc(t('ext.i2pStart'))}</button>`
              }
            </div>
          </div>
          <div class="ed-grid" style="padding-bottom:10px;border-bottom:1px solid var(--border-soft);margin-bottom:10px">
            <label class="field">
              <span>${esc(t('ext.icmpServer'))}</span>
              <input class="input ltr" id="icmp-srv" value="${esc(icSet.server || '')}" placeholder="ping.example.com">
            </label>
            <label class="field">
              <span>${esc(t('ext.icmpPass'))}</span>
              <input class="input ltr" id="icmp-pass" type="password" value="${esc(icSet.password || '')}">
            </label>
            <div class="ed-span2" style="display:flex;gap:8px">
              ${icSt.status === 'running'
                ? `<button type="button" class="btn danger-ghost small" id="icmp-stop">${esc(t('ext.icmpStop'))} (:${esc(icSt.socksPort)})</button>`
                : `<button type="button" class="btn ghost small" id="icmp-start">${ICONS.zap} ${esc(t('ext.icmpStart'))}</button>`
              }
            </div>
          </div>
          <div>
            <strong style="display:block;font-size:12px;margin-bottom:6px">${esc(t('ext.relayTitle'))}</strong>
            <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
              ${rlSt.status === 'running'
                ? `<button type="button" class="btn danger-ghost small" id="relay-stop">${esc(t('ext.relayStop'))}</button>
                   ${rlSt.publicUrl ? `<button type="button" class="btn ghost small ltr" id="relay-copy-url">${ICONS.copy} ${esc(rlSt.publicUrl)}</button>` : ''}`
                : `<button type="button" class="btn ghost small" id="relay-cf-btn">${ICONS.plus} ${esc(t('ext.relayStartCf'))}</button>
                   <button type="button" class="btn ghost small" id="relay-bore-btn">${ICONS.plus} ${esc(t('ext.relayStartBore'))}</button>`
              }
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-head-row">
            <h3 class="card-title">${ICONS.globe} ${esc(t('ext.frontingTitle'))}</h3>
          </div>
          <p class="caption" style="margin-top:0">${esc(t('ext.frontingSub'))}</p>
          <div class="ed-grid">
            <label class="field">
              <span>Target Host (WS)</span>
              <input class="input ltr" id="front-target" placeholder="your-domain.com">
            </label>
            <label class="field">
              <span>Node</span>
              <select class="input" id="front-node">
                <option value="">—</option>
                ${(S.nodes || []).map((n) => `<option value="${esc(n.id)}" ${S.selected === n.id ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}
              </select>
            </label>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">
            <button type="button" class="btn primary small" id="front-scan-btn" ${state.busy.fronting ? 'disabled' : ''}>${ICONS.zap} ${esc(t('ext.frontingScan'))}</button>
            <button type="button" class="btn ghost small" id="front-apply-btn" ${state.busy.fronting ? 'disabled' : ''}>${ICONS.shield} ${esc(t('ext.frontingApplyNode'))}</button>
          </div>
          ${Array.isArray(fr) && fr.length ? `
            <div class="dest-chips" style="margin-top:10px">
              ${fr.slice(0, 5).map((r) => `<span class="dest-chip ltr">${esc(r.provider)}: ${esc(r.frontSni)} · ${r.ok ? `${r.ms}ms` : 'fail'}</span>`).join('')}
            </div>
          ` : ''}
        </section>

        <section class="card ed-span2" style="grid-column:1 / -1">
          <div class="card-head-row">
            <h3 class="card-title">${ICONS.shield} ${esc(t('ext.lockTitle'))}</h3>
            <span class="nav-badge">${esc(lock.enabled ? t('active') : t('inactive'))}</span>
          </div>
          <p class="caption" style="margin-top:0">${esc(t('ext.lockSub'))}</p>
          <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center">
            <input type="password" class="input ltr" id="lock-new-pin" style="max-width:220px" placeholder="PIN (4-16)">
            <button type="button" class="btn primary small" id="lock-set-btn">${esc(t('ext.lockEnable'))}</button>
            ${lock.enabled ? `<button type="button" class="btn danger-ghost small" id="lock-disable-btn">${esc(t('ext.lockDisable'))}</button>` : ''}
            <label class="check-row" style="margin:0">
              <input type="checkbox" id="lock-mask-chk" ${lock.maskSensitive ? 'checked' : ''}>
              <span>${esc(t('ext.lockMask'))}</span>
            </label>
          </div>
        </section>

        <section class="card">
          <div class="card-head-row">
            <h3 class="card-title">${ICONS.qr} ${esc(t('ext.stegoTitle'))}</h3>
          </div>
          <p class="caption" style="margin-top:0">${esc(t('ext.stegoSub'))}</p>
          <label class="field">
            <span>${esc(t('ext.stegoPassword'))}</span>
            <input type="password" class="input ltr" id="stego-pass" placeholder="••••••">
          </label>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px">
            <button type="button" class="btn primary small" id="stego-enc-png">${esc(t('ext.stegoEncodePng'))}</button>
            <button type="button" class="btn ghost small" id="stego-enc-json">${esc(t('ext.stegoEncodeJson'))}</button>
            <button type="button" class="btn ghost small" id="stego-enc-text">${esc(t('ext.stegoEncodeText'))}</button>
          </div>
          ${state.stegoOutput ? (
            state.stegoOutput.format === 'png'
              ? `<div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;padding:10px;border:1px solid var(--border-soft);border-radius:10px">
                   <img src="${esc(state.stegoOutput.dataUrl)}" alt="Stego PNG" width="64" height="64" style="border-radius:8px;border:1px solid var(--border)">
                   <a class="btn primary small" href="${esc(state.stegoOutput.dataUrl)}" download="${esc(state.stegoOutput.filename || 'sayeban-stealth.png')}">${esc(t('ext.stegoDownloadPng'))}</a>
                 </div>`
              : `<div style="margin-bottom:12px">
                   <textarea class="input ltr" id="stego-out-text" rows="4" readonly>${esc(state.stegoOutput.content || '')}</textarea>
                   <button type="button" class="btn ghost small" id="stego-copy-out" style="margin-top:6px">${ICONS.copy} ${esc(t('common.copy'))}</button>
                 </div>`
          ) : ''}
          <div style="padding-top:10px;border-top:1px solid var(--border-soft)">
            <textarea class="input" id="stego-in-text" rows="3" placeholder="${esc(t('ext.stegoInputPlaceholder'))}" style="margin-bottom:8px"></textarea>
            <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
              <label class="btn ghost small" style="cursor:pointer">
                ${ICONS.plus} ${esc(t('ext.stegoUploadPng'))}
                <input type="file" id="stego-file" accept="image/png" hidden>
              </label>
              <button type="button" class="btn primary small" id="stego-dec-btn">${esc(t('ext.stegoDecodeBtn'))}</button>
            </div>
          </div>
        </section>

        <section class="card">
          ${(() => {
            if (!state.guestInfo) {
              state.guestInfo = { loading: true, guests: S.guestUsers || [], guestPort: ((S.settings && S.settings.localPort) || 2080) + 1, ips: [] };
              api('GET', '/api/lan/guest').then((r) => {
                state.guestInfo = r;
                if (state.view === 'extensions') renderExtensions();
              }).catch(() => {});
            }
            const gInfo = state.guestInfo || {};
            const guests = Array.isArray(S.guestUsers) ? S.guestUsers : (gInfo.guests || []);
            const lanIp = (gInfo.ips && gInfo.ips[0] && gInfo.ips[0].ip) || '127.0.0.1';
            const gPort = gInfo.guestPort || (((S.settings && S.settings.localPort) || 2080) + 1);
            return `
              <div class="card-head-row">
                <h3 class="card-title">${ICONS.lan} ${esc(t('ext.guestTitle'))}</h3>
                <span class="nav-badge ltr">:${fmtNum(gPort)}</span>
              </div>
              <p class="caption" style="margin-top:0">${esc(t('ext.guestSub'))}</p>
              <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px">
                <input class="input" id="guest-label" style="flex:1;min-width:150px" placeholder="${esc(t('ext.guestLabel'))}">
                <input class="input ltr" id="guest-ttl" type="number" min="5" max="1440" value="60" style="width:95px" title="${esc(t('ext.guestTtl'))}">
                <button type="button" class="btn primary small" id="guest-create">${ICONS.plus} ${esc(t('ext.guestCreate'))}</button>
              </div>
              ${!guests.length ? `<div class="caption">${esc(t('ext.guestEmpty'))}</div>` : `
                <div class="node-list">
                  ${guests.map((g) => {
                    const remMin = Math.max(1, Math.ceil(((g.expiresAt || Date.now()) - Date.now()) / 60000));
                    const url = `http://${g.username}:${g.password}@${lanIp}:${gPort}`;
                    return `
                      <div class="node-row" style="padding:8px 11px">
                        <div style="min-width:0">
                          <strong>${esc(g.label)}</strong>
                          <div class="caption ltr">${esc(g.username)}:${esc(g.password)} · ${fmtNum(remMin)}m</div>
                        </div>
                        <div style="display:flex;gap:6px;align-items:center">
                          <button type="button" class="icon-btn" data-guest-copy="${esc(url)}" title="${esc(t('common.copy'))}">${ICONS.copy}</button>
                          <button type="button" class="icon-btn is-danger" data-guest-del="${esc(g.id)}">${ICONS.trash}</button>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              `}
            `;
          })()}
        </section>

        <section class="card">
          ${(() => {
            const chaffCfg = (S.settings && S.settings.chaff) || {};
            const chaffSt = S.chaff || {};
            const active = Boolean(chaffSt.running || chaffCfg.enabled);
            return `
              <div class="card-head-row">
                <h3 class="card-title">${ICONS.zap} ${esc(t('ext.chaffTitle'))}</h3>
                <span class="nav-badge">${esc(active ? t('active') : t('inactive'))}</span>
              </div>
              <p class="caption" style="margin-top:0">${esc(t('ext.chaffSub'))}</p>
              <label class="check-row">
                <input type="checkbox" id="chaff-enable" ${active ? 'checked' : ''}>
                <span>${esc(t('ext.chaffEnable'))}</span>
              </label>
              <label class="check-row">
                <input type="checkbox" id="chaff-human-burst" ${chaffCfg.humanBurst || chaffSt.humanBurst ? 'checked' : ''}>
                <span>${esc(t('ext.chaffHumanBurst'))}</span>
              </label>
              <div class="ed-grid">
                <label class="field">
                  <span>${esc(t('ext.chaffIntensity'))}</span>
                  <select class="input" id="chaff-intensity">
                    <option value="low" ${(chaffCfg.intensity || 'low') === 'low' ? 'selected' : ''}>${esc(t('ext.chaffLow'))}</option>
                    <option value="medium" ${chaffCfg.intensity === 'medium' ? 'selected' : ''}>${esc(t('ext.chaffMedium'))}</option>
                    <option value="high" ${chaffCfg.intensity === 'high' ? 'selected' : ''}>${esc(t('ext.chaffHigh'))}</option>
                  </select>
                </label>
                <div class="field">
                  <span>${esc(t('ext.chaffStats'))}</span>
                  <div class="ping-badge ltr" style="margin-top:6px">${fmtNum(chaffSt.packetsSent || 0)} pkts · ${esc(formatBytes(chaffSt.bytesGenerated || 0))}</div>
                </div>
              </div>
              <label class="field">
                <span>${esc(t('ext.chaffTargets'))}</span>
                <textarea class="input ltr" id="chaff-targets" rows="2">${esc((chaffCfg.targets || ['www.aparat.com', 'www.digikala.com', 'www.cloudflare.com']).join('\n'))}</textarea>
              </label>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button type="button" class="btn primary small" id="chaff-save-btn">${esc(t('common.apply'))}</button>
                <button type="button" class="btn ghost small" id="chaff-burst-btn">${ICONS.zap} ${esc(t('ext.chaffBurst'))}</button>
              </div>
            `;
          })()}
        </section>

        <section class="card">
          ${(() => {
            const p2pList = S.p2pSessions || [];
            const offer = state.p2pOffer;
            return `
              <div class="card-head-row">
                <h3 class="card-title">${ICONS.shield} ${esc(t('ext.p2pTitle'))}</h3>
                <span class="nav-badge ltr">${fmtNum(p2pList.length)} active</span>
              </div>
              <p class="caption" style="margin-top:0">${esc(t('ext.p2pSub'))}</p>
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
                <input class="input" id="p2p-label" style="flex:1;min-width:140px" placeholder="Sayeban Peer">
                <button type="button" class="btn primary small" id="p2p-create-btn">${ICONS.plus} ${esc(t('ext.p2pCreate'))}</button>
              </div>
              ${offer ? `
                <div style="padding:10px;border:1px solid var(--border-soft);border-radius:10px;margin-bottom:10px">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
                    <strong style="font-size:12px">PIN: <span class="ltr" style="color:var(--teal)">${esc(offer.pin)}</span></strong>
                    <button type="button" class="btn ghost small" id="p2p-copy-offer">${ICONS.copy} ${esc(t('common.copy'))}</button>
                  </div>
                  <textarea class="input ltr" id="p2p-out-token" rows="2" readonly>${esc(offer.offerToken)}</textarea>
                </div>
              ` : ''}
              ${p2pList.length ? `
                <div class="node-list" style="margin-bottom:10px">
                  ${p2pList.map((ps) => `
                    <div class="node-row" style="padding:7px 11px">
                      <span class="caption ltr">${esc(ps.label)} · PIN:${esc(ps.pin)} · ${fmtNum(ps.count)} nodes</span>
                      <button type="button" class="icon-btn is-danger" data-p2p-del="${esc(ps.id)}">${ICONS.trash}</button>
                    </div>
                  `).join('')}
                </div>
              ` : `<div class="caption" style="margin-bottom:10px">${esc(t('ext.p2pEmpty'))}</div>`}
              <div style="padding-top:10px;border-top:1px solid var(--border-soft)">
                <strong style="display:block;font-size:12px;margin-bottom:6px">${esc(t('ext.p2pAcceptTitle'))}</strong>
                <textarea class="input ltr" id="p2p-in-token" rows="2" placeholder="${esc(t('ext.p2pOfferToken'))}" style="margin-bottom:6px"></textarea>
                <div style="display:flex;gap:8px;flex-wrap:wrap">
                  <input class="input ltr" id="p2p-in-pin" style="width:140px" placeholder="${esc(t('ext.p2pPin'))}">
                  <button type="button" class="btn primary small" id="p2p-accept-btn">${esc(t('ext.p2pAcceptBtn'))}</button>
                </div>
              </div>
            `;
          })()}
        </section>
      </div>
    `;

    $('#warp-enable', root)?.addEventListener('change', async (e) => {
      await api('POST', '/api/settings', {
        settings: {
          warp: {
            enabled: e.target.checked,
            endpoint: $('#warp-ep', root).value.trim(),
            port: Number($('#warp-port', root).value || 2408),
            licenseKey: $('#warp-lic', root).value.trim(),
          },
        },
      });
      renderExtensions();
    });
    $('#warp-reg-btn', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/warp/register', {
          licenseKey: $('#warp-lic', root).value.trim(),
          endpoint: $('#warp-ep', root).value.trim(),
          port: Number($('#warp-port', root).value || 2408),
        });
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#warp-add-node', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/warp/add-node', {});
        toast(t('common.success'), 'ok');
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#warp-scan-btn', root)?.addEventListener('click', async () => {
      try {
        const res = await api('POST', '/api/warp/scan', {});
        state.warpScan = res.endpoints || [];
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#warp-amnezia-btn', root)?.addEventListener('click', async () => {
      try {
        const res = await api('POST', '/api/warp/amnezia-conf', {
          endpoint: $('#warp-ep', root)?.value.trim(),
          port: Number($('#warp-port', root)?.value || 500),
        });
        state.amneziaConf = res.configText || '';
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#warp-amnezia-copy', root)?.addEventListener('click', () => copyText($('#warp-amnezia-out', root)?.value || ''));
    $$('[data-use-ep]', root).forEach((b) => {
      b.addEventListener('click', async () => {
        await api('POST', '/api/settings', {
          settings: { warp: { endpoint: b.dataset.useEp, port: Number(b.dataset.usePort || 2408) } },
        });
        renderExtensions();
      });
    });

    $('#ext-magic-free', root)?.addEventListener('click', async () => {
      state.busy.magicFree = true;
      renderExtensions();
      try {
        const res = await api('POST', '/api/free/quick-connect', { connect: true });
        toast((res.steps && res.steps[0]) || t('common.success'), 'ok');
      } catch (err) { toast(err.message, 'err'); }
      finally { state.busy.magicFree = false; renderExtensions(); }
    });
    $('#free-harvest-btn', root)?.addEventListener('click', async () => {
      state.busy.freeHarvest = true;
      renderExtensions();
      try {
        const res = await api('POST', '/api/free/harvest', { limit: 10 });
        toast(`${fmtNum(res.added || 0)} ${t('subs.configsCount')}`, res.added ? 'ok' : 'info');
      } catch (err) { toast(err.message, 'err'); }
      finally { state.busy.freeHarvest = false; renderExtensions(); }
    });
    $('#vpngate-fetch-btn', root)?.addEventListener('click', async () => {
      state.busy.vpngate = true;
      renderExtensions();
      try {
        const res = await api('POST', '/api/free/vpngate', { limit: 10 });
        state.vpngate = res.relays || [];
        toast(`${fmtNum(state.vpngate.length)} VPNGate`, 'ok');
      } catch (err) { toast(err.message, 'err'); }
      finally { state.busy.vpngate = false; renderExtensions(); }
    });
    $$('[data-dl-ovpn]', root).forEach((b) => {
      b.addEventListener('click', () => {
        const item = state.vpngate && state.vpngate[Number(b.dataset.dlOvpn)];
        if (!item || !item.ovpnConfig) return;
        const blob = new Blob([item.ovpnConfig], { type: 'application/x-openvpn-profile' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `vpngate-${item.countryShort}-${item.ip}.ovpn`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1500);
        toast(t('common.success'), 'ok');
      });
    });
    $('#ssconf-imp-btn', root)?.addEventListener('click', async () => {
      const url = ($('#ssconf-url-in', root)?.value || '').trim();
      if (!url) return;
      try {
        await api('POST', '/api/free/ssconf', { url });
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#worker-provider', root)?.addEventListener('change', (e) => {
      state.cloudProvider = e.target.value;
      renderExtensions();
    });
    $('#worker-gen-btn', root)?.addEventListener('click', async () => {
      const provider = $('#worker-provider', root)?.value || state.cloudProvider || 'cloudflare';
      const workerHost = ($('#worker-host-in', root)?.value || '').trim();
      const cleanIp = ($('#worker-clean-in', root)?.value || '').trim();
      try {
        const res = await api('POST', '/api/free/worker-bundle', {
          provider,
          workerHost,
          cleanIp,
          importNode: Boolean(workerHost),
        });
        state.workerBundle = res;
        state.cloudProvider = provider;
        toast(res.importedNode ? t('common.success') : t('ext.workerCopyScript'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#worker-copy-js', root)?.addEventListener('click', () => copyText($('#worker-js-out', root)?.value || ''));
    $('#worker-copy-link', root)?.addEventListener('click', () => copyText((state.workerBundle && state.workerBundle.shareLink) || ''));

    $$('[data-tor-preset]', root).forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          await api('POST', '/api/tor/apply-preset', { presetId: b.dataset.torPreset, start: Boolean(tor.binaryExists) });
          toast(t('common.success'), 'ok');
          renderExtensions();
        } catch (err) { toast(err.message, 'err'); }
      });
    });

    $('#psi-start', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/sidecars/psiphon/start', { region: $('#psi-region', root)?.value.trim() || '' });
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#psi-stop', root)?.addEventListener('click', async () => {
      await api('POST', '/api/sidecars/psiphon/stop', {});
      renderExtensions();
    });
    $('#dnstt-start', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/sidecars/dnstt/start', {
          resolver: $('#dnstt-res', root)?.value.trim() || '1.1.1.1:53',
          domain: $('#dnstt-dom', root)?.value.trim() || '',
          pubkey: $('#dnstt-key', root)?.value.trim() || '',
        });
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#dnstt-stop', root)?.addEventListener('click', async () => {
      await api('POST', '/api/sidecars/dnstt/stop', {});
      renderExtensions();
    });
    $('#i2p-start', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/sidecars/i2p/start', {});
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#i2p-stop', root)?.addEventListener('click', async () => {
      await api('POST', '/api/sidecars/i2p/stop', {});
      renderExtensions();
    });
    $('#icmp-start', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/sidecars/icmp/start', {
          server: $('#icmp-srv', root)?.value.trim() || '',
          password: $('#icmp-pass', root)?.value || '',
        });
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#icmp-stop', root)?.addEventListener('click', async () => {
      await api('POST', '/api/sidecars/icmp/stop', {});
      renderExtensions();
    });
    $('#relay-cf-btn', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/sidecars/relay/start', { method: 'cloudflared' });
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#relay-bore-btn', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/sidecars/relay/start', { method: 'bore' });
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#relay-stop', root)?.addEventListener('click', async () => {
      await api('POST', '/api/sidecars/relay/stop', {});
      renderExtensions();
    });
    $('#relay-copy-url', root)?.addEventListener('click', (e) => {
      const txt = e.currentTarget.textContent.trim();
      copyText(txt);
    });

    $('#front-scan-btn', root)?.addEventListener('click', async () => {
      state.busy.fronting = true;
      renderExtensions();
      try {
        const res = await api('POST', '/api/tools/fronting-probe', { targetHost: $('#front-target', root)?.value.trim() || '' });
        state.frontingResults = res.results || [];
      } catch (err) { toast(err.message, 'err'); }
      finally { state.busy.fronting = false; renderExtensions(); }
    });
    $('#front-apply-btn', root)?.addEventListener('click', async () => {
      const nodeId = $('#front-node', root)?.value || '';
      if (!nodeId) return;
      state.busy.fronting = true;
      renderExtensions();
      try {
        const res = await api('POST', '/api/tools/fronting-probe', {
          targetHost: $('#front-target', root)?.value.trim() || '',
          applyNodeId: nodeId,
        });
        state.frontingResults = res.results || [];
        toast(t('common.success'), 'ok');
      } catch (err) { toast(err.message, 'err'); }
      finally { state.busy.fronting = false; renderExtensions(); }
    });

    $('#tor-install-btn', root)?.addEventListener('click', () => runInstall('install-tor'));
    $('#tor-start-btn', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/tor/start', {
          useBridges: $('#tor-use-bridges', root).checked,
          bridges: $('#tor-bridges', root).value,
          exitCountries: $('#tor-exits', root).value,
        });
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#tor-stop-btn', root)?.addEventListener('click', async () => {
      await api('POST', '/api/tor/stop', {});
      renderExtensions();
    });
    $('#tor-newnym-btn', root)?.addEventListener('click', async () => {
      try { await api('POST', '/api/tor/newnym', {}); toast(t('common.success'), 'ok'); } catch (err) { toast(err.message, 'err'); }
    });

    $('#lock-set-btn', root)?.addEventListener('click', async () => {
      const pin = ($('#lock-new-pin', root).value || '').trim();
      try {
        await api('POST', '/api/lock/set', { pin, maskSensitive: $('#lock-mask-chk', root).checked });
        state.unlocked = true;
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#lock-disable-btn', root)?.addEventListener('click', async () => {
      const pin = ($('#lock-new-pin', root).value || '').trim();
      try {
        await api('POST', '/api/lock/disable', { pin });
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#lock-mask-chk', root)?.addEventListener('change', async (e) => {
      await api('POST', '/api/lock/mask', { maskSensitive: e.target.checked });
    });

    const runStegoEncode = async (format) => {
      try {
        const password = ($('#stego-pass', root)?.value || '');
        const res = await api('POST', '/api/stego/encode', { format, password });
        state.stegoOutput = res;
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    };
    $('#stego-enc-png', root)?.addEventListener('click', () => runStegoEncode('png'));
    $('#stego-enc-json', root)?.addEventListener('click', () => runStegoEncode('json'));
    $('#stego-enc-text', root)?.addEventListener('click', () => runStegoEncode('text'));
    $('#stego-copy-out', root)?.addEventListener('click', () => copyText($('#stego-out-text', root)?.value || ''));
    $('#stego-dec-btn', root)?.addEventListener('click', async () => {
      const content = ($('#stego-in-text', root)?.value || '').trim();
      if (!content) return;
      try {
        const res = await api('POST', '/api/stego/decode', {
          content,
          password: $('#stego-pass', root)?.value || '',
          import: true,
        });
        toast(`${fmtNum(res.added || res.nodesFound || 0)} ${t('subs.configsCount')}`, 'ok');
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#stego-file', root)?.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const buf = new Uint8Array(await file.arrayBuffer());
        let bin = '';
        for (let i = 0; i < buf.length; i += 0x8000) {
          bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
        }
        const pngBase64 = btoa(bin);
        const res = await api('POST', '/api/stego/decode', {
          pngBase64,
          password: $('#stego-pass', root)?.value || '',
          import: true,
        });
        toast(`${fmtNum(res.added || res.nodesFound || 0)} ${t('subs.configsCount')}`, 'ok');
      } catch (err) {
        toast(err.message, 'err');
      } finally {
        e.target.value = '';
      }
    });

    $('#guest-create', root)?.addEventListener('click', async () => {
      try {
        const res = await api('POST', '/api/lan/guest', {
          label: ($('#guest-label', root)?.value || '').trim(),
          ttlMinutes: Number($('#guest-ttl', root)?.value || 60),
        });
        state.guestInfo = { guests: (state.S && state.S.guestUsers) || [res.guest], guestPort: res.guestPort, ips: res.ips };
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $$('[data-guest-copy]', root).forEach((b) => b.addEventListener('click', () => copyText(b.dataset.guestCopy)));
    $$('[data-guest-del]', root).forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          await api('DELETE', `/api/lan/guest/${b.dataset.guestDel}`);
          state.guestInfo = null;
          renderExtensions();
        } catch (err) { toast(err.message, 'err'); }
      });
    });

    $('#chaff-save-btn', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/chaff/toggle', {
          enabled: $('#chaff-enable', root)?.checked,
          humanBurst: $('#chaff-human-burst', root)?.checked,
          intensity: $('#chaff-intensity', root)?.value || 'low',
          targets: ($('#chaff-targets', root)?.value || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean),
        });
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#chaff-burst-btn', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/chaff/burst', {});
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });

    $('#p2p-create-btn', root)?.addEventListener('click', async () => {
      try {
        const res = await api('POST', '/api/p2p/offer', {
          label: ($('#p2p-label', root)?.value || '').trim() || 'Sayeban Peer',
        });
        state.p2pOffer = res;
        toast(`PIN: ${res.pin}`, 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#p2p-copy-offer', root)?.addEventListener('click', () => copyText($('#p2p-out-token', root)?.value || ''));
    $$('[data-p2p-del]', root).forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          await api('DELETE', `/api/p2p/sessions/${b.dataset.p2pDel}`);
          renderExtensions();
        } catch (err) { toast(err.message, 'err'); }
      });
    });
    $('#p2p-accept-btn', root)?.addEventListener('click', async () => {
      try {
        const res = await api('POST', '/api/p2p/accept', {
          offerToken: ($('#p2p-in-token', root)?.value || '').trim(),
          pin: ($('#p2p-in-pin', root)?.value || '').trim(),
        });
        toast(`${fmtNum(res.added || res.found || 0)} ${t('subs.configsCount')}`, 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
  }

  /* ----------------------------- Settings View ----------------------------- */
  function renderSettings() {
    const root = $('#settings-root');
    if (!root || !state.S) return;
    if (!state.advisor) refreshAdvisor();
    if (!state.elevatedStatus) {
      api('GET', '/api/system/elevated-task').then((r) => {
        state.elevatedStatus = r;
        if (state.view === 'settings') renderSettings();
      }).catch(() => {});
    }
    const elev = state.elevatedStatus;
    const S = state.S.settings || {};
    const presets = (state.advisor && state.advisor.presets) || [];
    const profiles = state.S.profiles || [];
    const lang = I18N.getLang();
    root.innerHTML = `
      <div class="grid-2">
        <section class="card">
          <div class="card-head-row"><h3 class="card-title">${ICONS.sliders} ${esc(t('settings.title'))}</h3></div>
          <label class="field">
            <span>${esc(t('settings.language'))}</span>
            <select class="input" id="set-lang">
              <option value="fa" ${lang === 'fa' ? 'selected' : ''}>فارسی (RTL)</option>
              <option value="en" ${lang === 'en' ? 'selected' : ''}>English (LTR)</option>
            </select>
          </label>
          <div class="ed-grid">
            <label class="field">
              <span>${esc(t('settings.localPort'))}</span>
              <div style="display:flex;gap:6px">
                <input class="input ltr" type="number" id="set-port" value="${esc(S.localPort || 2080)}">
                <button type="button" class="btn ghost small" id="set-check-port">${esc(t('settings.checkPortBtn'))}</button>
              </div>
            </label>
            <label class="field"><span>${esc(t('settings.tunStack'))}</span>
              <select class="input ltr" id="set-stack">
                ${['mixed', 'gvisor', 'system'].map((v) => `<option value="${v}" ${S.tunStack === v ? 'selected' : ''}>${v}</option>`).join('')}
              </select>
            </label>
          </div>
          <label class="check-row"><input type="checkbox" id="set-port-fallback" ${S.autoPortFallback !== false ? 'checked' : ''}><span>${esc(t('settings.autoPortFallback'))}</span></label>
          <label class="field"><span>${esc(t('settings.remoteDns'))}</span><input class="input ltr" id="set-dns" value="${esc(S.remoteDns || '1.1.1.1')}"></label>
          <label class="field"><span>${esc(t('settings.testUrl'))}</span><input class="input ltr" id="set-testurl" value="${esc(S.testUrl || '')}"></label>
          <label class="check-row"><input type="checkbox" id="set-ipv6" ${S.ipv6 ? 'checked' : ''}><span>${esc(t('settings.ipv6'))}</span></label>
          <div style="display:flex;gap:8px;align-items:center;margin-bottom:8px">
            <label class="check-row" style="flex:1;margin:0"><input type="checkbox" id="set-lan" ${S.allowLan ? 'checked' : ''}><span>${esc(t('settings.allowLan'))}</span></label>
            <button type="button" class="btn ghost small" id="set-lan-btn">${ICONS.qr} ${esc(t('settings.lanOpenBtn'))}</button>
          </div>
          <label class="check-row"><input type="checkbox" id="set-auth" ${S.authEnabled ? 'checked' : ''}><span>${esc(t('settings.authEnabled'))}</span></label>
          <div class="ed-grid">
            <label class="field"><span>${esc(t('settings.authUser'))}</span><input class="input ltr" id="set-user" value="${esc(S.authUser || '')}"></label>
            <label class="field"><span>${esc(t('settings.authPass'))}</span><input class="input ltr" type="password" id="set-pass" value="${esc(S.authPass || '')}"></label>
          </div>
        </section>

        <section class="card">
          <div class="card-head-row"><h3 class="card-title">${ICONS.shield} ${esc(t('addedFeatures'))}</h3></div>
          <label class="check-row"><input type="checkbox" id="set-frag" ${S.fragmentEnabled ? 'checked' : ''}><span>${esc(t('settings.fragmentEnabled'))}</span></label>
          <div class="ed-grid">
            <label class="field">
              <span>${esc(t('settings.fragmentPreset'))}</span>
              <select class="input" id="set-frag-preset">
                <option value="standard" ${(S.fragmentPreset || 'standard') === 'standard' ? 'selected' : ''}>Standard (200ms)</option>
                <option value="mci_aggressive" ${S.fragmentPreset === 'mci_aggressive' ? 'selected' : ''}>MCI / همراه‌اول (100ms + Record)</option>
                <option value="irancell_balanced" ${S.fragmentPreset === 'irancell_balanced' ? 'selected' : ''}>Irancell / ایرانسل (250ms)</option>
                <option value="telecom_deep" ${S.fragmentPreset === 'telecom_deep' ? 'selected' : ''}>Telecom / مخابرات (350ms + Record)</option>
              </select>
            </label>
            <label class="field">
              <span>${esc(t('settings.fragmentDelay'))}</span>
              <input class="input ltr" id="set-frag-delay" value="${esc(S.fragmentFallbackDelay || '200ms')}" placeholder="200ms">
            </label>
          </div>
          <label class="check-row"><input type="checkbox" id="set-rec-frag" ${S.recordFragment ? 'checked' : ''}><span>${esc(t('settings.recordFragment'))}</span></label>
          <label class="check-row"><input type="checkbox" id="set-ts" ${S.trafficShaping && S.trafficShaping.enabled ? 'checked' : ''}><span>${esc(t('settings.trafficShaping'))}</span></label>
          <label class="check-row"><input type="checkbox" id="set-blackout" ${S.blackoutMode ? 'checked' : ''}><span>${esc(t('settings.blackoutMode'))}</span></label>
          <label class="check-row"><input type="checkbox" id="set-mux" ${S.muxEnabled ? 'checked' : ''}><span>${esc(t('settings.muxEnabled'))}</span></label>
          <label class="check-row"><input type="checkbox" id="set-dns-prot" ${S.dnsLeakProtection !== false ? 'checked' : ''}><span>${esc(t('settings.dnsLeakProtection'))}</span></label>
          <label class="check-row"><input type="checkbox" id="set-failover" ${S.autoFailover ? 'checked' : ''}><span>${esc(t('settings.autoFailover'))}</span></label>
          <label class="check-row"><input type="checkbox" id="set-micro-fo" ${S.microFailover !== false ? 'checked' : ''}><span>${esc(t('settings.microFailover'))}</span></label>
          <label class="check-row"><input type="checkbox" id="set-cb-en" ${S.circuitBreakerEnabled !== false ? 'checked' : ''}><span>${esc(t('settings.circuitBreaker'))}</span></label>
          <label class="check-row"><input type="checkbox" id="set-clean-rot" ${S.cleanIpAutoRotate ? 'checked' : ''}><span>${esc(t('settings.cleanIpAutoRotate'))}</span></label>
          <label class="check-row"><input type="checkbox" id="set-op-switch" ${S.operatorAutoSwitch !== false ? 'checked' : ''}><span>${esc(t('settings.operatorAutoSwitch'))}</span></label>
          <label class="check-row"><input type="checkbox" id="set-autostart" ${S.autoStart ? 'checked' : ''}><span>${esc(t('settings.autoStart'))}</span></label>
          <label class="check-row"><input type="checkbox" id="set-autoconn" ${S.autoConnect ? 'checked' : ''}><span>${esc(t('settings.autoConnect'))}</span></label>
          <label class="check-row"><input type="checkbox" id="set-notify" ${S.desktopNotifications !== false ? 'checked' : ''}><span>${esc(t('settings.desktopNotifications'))}</span></label>
          <label class="check-row"><input type="checkbox" id="set-clipmon" ${S.clipboardMonitor ? 'checked' : ''}><span>${esc(t('settings.clipboardMonitor'))}</span></label>
          <label class="field"><span>${esc(t('settings.failoverThreshold'))}</span><input class="input ltr" type="number" min="1" max="10" id="set-fo-th" value="${esc(S.failoverThreshold || 3)}"></label>
          ${elev && elev.supported ? `
            <div style="margin-top:10px;padding:10px 12px;border-radius:10px;background:rgba(255,255,255,0.03);border:1px solid var(--border-soft)">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px">
                <strong style="font-size:12px">${esc(t('settings.elevatedTitle'))}</strong>
                <span class="nav-badge">${esc(elev.isAdmin ? t('settings.elevatedAdminOk') : elev.installed ? t('settings.elevatedTaskReady') : t('settings.elevatedTaskMissing'))}</span>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:6px">
                ${!elev.installed ? `<button type="button" class="btn ghost small" id="elev-install">${esc(t('settings.elevatedInstall'))}</button>` : ''}
                ${elev.installed && !elev.isAdmin ? `<button type="button" class="btn primary small" id="elev-relaunch">${esc(t('settings.elevatedRelaunch'))}</button>` : ''}
                ${elev.installed ? `<button type="button" class="btn danger-ghost small" id="elev-remove">${esc(t('settings.elevatedRemove'))}</button>` : ''}
              </div>
            </div>
          ` : ''}
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:14px">
            <button type="button" class="btn primary" id="set-save">${esc(t('settings.saveSettings'))}</button>
            <button type="button" class="btn ghost" id="set-cleanup">${esc(t('settings.cleanupProxy'))}</button>
            <button type="button" class="btn ghost" id="set-core-upd">${esc(t('settings.coreUpdate'))}</button>
          </div>
        </section>

        <section class="card ed-span2" style="grid-column:1 / -1">
          <div class="card-head-row"><h3 class="card-title">${ICONS.zap} ${esc(t('settings.presetsTitle'))}</h3></div>
          <div class="preset-grid">
            ${presets.map((p) => `
              <div class="preset-card">
                <div>
                  <strong>${esc(lang === 'en' ? p.nameEn : p.nameFa)}</strong>
                  <div class="caption">${esc(lang === 'en' ? p.descEn : p.descFa)}</div>
                </div>
                <button type="button" class="btn ghost small" data-apply-preset="${esc(p.id)}">${esc(t('settings.applyPreset'))}</button>
              </div>
            `).join('')}
          </div>
          <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border-soft)">
            <div style="font-size:12.5px;font-weight:700;margin-bottom:8px">${esc(t('settings.customProfilesTitle'))}</div>
            <div style="display:flex;gap:8px;margin-bottom:10px">
              <input class="input" id="prof-name" placeholder="${esc(t('settings.profileNamePlaceholder'))}" style="max-width:260px">
              <button type="button" class="btn primary small" id="prof-save-btn">${ICONS.plus} ${esc(t('settings.saveProfile'))}</button>
            </div>
            <div class="node-list">
              ${profiles.map((pr) => `
                <div class="node-row" style="padding:8px 12px">
                  <strong>${esc(pr.name)}</strong>
                  <div style="display:flex;gap:6px">
                    <button type="button" class="btn ghost small" data-prof-apply="${esc(pr.id)}">${esc(t('common.apply'))}</button>
                    <button type="button" class="icon-btn is-danger" data-prof-del="${esc(pr.id)}">${ICONS.trash}</button>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        </section>

        <section class="card ed-span2" style="grid-column:1 / -1">
          <div class="card-head-row"><h3 class="card-title">${ICONS.shield} ${esc(t('settings.backupTitle'))}</h3></div>
          <p class="caption" style="margin-top:0">${esc(t('settings.backupSub'))}</p>
          <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center">
            <input type="password" class="input ltr" id="bak-pass" placeholder="${esc(t('settings.backupPassPlaceholder'))}" style="max-width:240px">
            <button type="button" class="btn primary small" id="bak-export">${ICONS.copy} ${esc(t('settings.backupExportBtn'))}</button>
            <label class="btn ghost small" style="cursor:pointer;display:inline-flex;align-items:center;gap:6px">
              ${ICONS.plus} ${esc(t('settings.backupImportBtn'))}
              <input type="file" id="bak-file" accept=".json,.sayeban.json" hidden>
            </label>
            <label class="check-row" style="margin:0">
              <input type="checkbox" id="bak-merge">
              <span>${esc(t('settings.backupMerge'))}</span>
            </label>
          </div>
        </section>
      </div>
    `;

    $('#set-lang', root)?.addEventListener('change', (e) => {
      applyLanguageImmediate(e.target.value, true);
    });
    $('#set-check-port', root)?.addEventListener('click', async () => {
      const p = Number($('#set-port', root).value || 2080);
      try {
        const res = await api('GET', `/api/port/check?port=${p}`);
        toast(res.free ? `Port ${p}: Free` : `Port ${p}: Occupied (${res.error || 'in use'})`, res.free ? 'ok' : 'err');
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#set-lan-btn', root)?.addEventListener('click', openLanShareModal);
    $('#elev-install', root)?.addEventListener('click', async () => {
      try {
        const r = await api('POST', '/api/system/elevated-task', { action: 'install' });
        toast(r.message || t('common.success'), 'ok');
        state.elevatedStatus = await api('GET', '/api/system/elevated-task');
        renderSettings();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#elev-relaunch', root)?.addEventListener('click', async () => {
      try {
        const r = await api('POST', '/api/system/elevated-task', { action: 'relaunch' });
        toast(r.message || t('common.success'), 'ok');
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#elev-remove', root)?.addEventListener('click', async () => {
      try {
        const r = await api('POST', '/api/system/elevated-task', { action: 'remove' });
        toast(r.message || t('common.success'), 'ok');
        state.elevatedStatus = await api('GET', '/api/system/elevated-task');
        renderSettings();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#set-frag-preset', root)?.addEventListener('change', (e) => {
      const v = e.target.value;
      const delayEl = $('#set-frag-delay', root);
      const recEl = $('#set-rec-frag', root);
      if (v === 'mci_aggressive') {
        if (delayEl) delayEl.value = '100ms';
        if (recEl) recEl.checked = true;
      } else if (v === 'irancell_balanced') {
        if (delayEl) delayEl.value = '250ms';
        if (recEl) recEl.checked = false;
      } else if (v === 'telecom_deep') {
        if (delayEl) delayEl.value = '350ms';
        if (recEl) recEl.checked = true;
      } else {
        if (delayEl) delayEl.value = '200ms';
        if (recEl) recEl.checked = false;
      }
    });
    $('#set-save', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/settings', {
          settings: {
            localPort: Number($('#set-port', root).value),
            autoPortFallback: $('#set-port-fallback', root).checked,
            tunStack: $('#set-stack', root).value,
            remoteDns: $('#set-dns', root).value.trim(),
            testUrl: $('#set-testurl', root).value.trim(),
            ipv6: $('#set-ipv6', root).checked,
            allowLan: $('#set-lan', root).checked,
            authEnabled: $('#set-auth', root).checked,
            authUser: $('#set-user', root).value.trim(),
            authPass: $('#set-pass', root).value,
            fragmentEnabled: $('#set-frag', root).checked,
            fragmentPreset: $('#set-frag-preset', root).value,
            fragmentFallbackDelay: $('#set-frag-delay', root).value.trim() || '200ms',
            recordFragment: $('#set-rec-frag', root).checked,
            blackoutMode: $('#set-blackout', root).checked,
            trafficShaping: { enabled: $('#set-ts', root).checked },
            muxEnabled: $('#set-mux', root).checked,
            dnsLeakProtection: $('#set-dns-prot', root).checked,
            autoFailover: $('#set-failover', root).checked,
            microFailover: $('#set-micro-fo', root).checked,
            circuitBreakerEnabled: $('#set-cb-en', root).checked,
            cleanIpAutoRotate: $('#set-clean-rot', root).checked,
            operatorAutoSwitch: $('#set-op-switch', root).checked,
            autoStart: $('#set-autostart', root).checked,
            autoConnect: $('#set-autoconn', root).checked,
            desktopNotifications: $('#set-notify', root).checked,
            clipboardMonitor: $('#set-clipmon', root).checked,
            failoverThreshold: Number($('#set-fo-th', root).value || 3),
          },
        });
        toast(t('common.success'), 'ok');
        refreshAdvisor();
      } catch (err) { toast(err.message, 'err'); }
    });
    $$('[data-apply-preset]', root).forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          await api('POST', '/api/advisor/preset', { id: b.dataset.applyPreset });
          toast(t('common.success'), 'ok');
          await refreshAdvisor();
          renderSettings();
        } catch (err) { toast(err.message, 'err'); }
      });
    });
    $('#prof-save-btn', root)?.addEventListener('click', async () => {
      const name = ($('#prof-name', root)?.value || '').trim();
      if (!name) return;
      try {
        await api('POST', '/api/profiles', { action: 'save', name });
        toast(t('common.success'), 'ok');
        renderSettings();
      } catch (err) { toast(err.message, 'err'); }
    });
    $$('[data-prof-apply]', root).forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          await api('POST', '/api/profiles', { action: 'apply', id: b.dataset.profApply });
          toast(t('common.success'), 'ok');
          renderSettings();
        } catch (err) { toast(err.message, 'err'); }
      });
    });
    $$('[data-prof-del]', root).forEach((b) => {
      b.addEventListener('click', async () => {
        await api('POST', '/api/profiles', { action: 'delete', id: b.dataset.profDel });
        renderSettings();
      });
    });
    $('#bak-export', root)?.addEventListener('click', async () => {
      try {
        const password = $('#bak-pass', root)?.value || '';
        const res = await api('POST', '/api/backup/export', { password });
        const blob = new Blob([JSON.stringify(res.envelope, null, 2)], { type: 'application/json;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = res.filename || 'sayeban-backup.sayeban.json';
        a.click();
        toast(t('common.success'), 'ok');
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#bak-file', root)?.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const content = await file.text();
        const password = $('#bak-pass', root)?.value || '';
        const merge = Boolean($('#bak-merge', root)?.checked);
        await api('POST', '/api/backup/import', { content, password, merge });
        toast(t('common.success'), 'ok');
        refreshAdvisor();
        renderActiveView();
      } catch (err) {
        toast(err.message, 'err');
      } finally {
        e.target.value = '';
      }
    });
    $('#set-cleanup', root)?.addEventListener('click', async () => {
      try { const r = await api('POST', '/api/system-proxy/cleanup', {}); toast(r.message || t('common.success'), 'ok'); } catch (err) { toast(err.message, 'err'); }
    });
    $('#set-core-upd', root)?.addEventListener('click', async () => {
      try { const r = await api('GET', '/api/tools'); toast(`${r.current}${r.latest ? ` · Latest: ${r.latest.version}` : ''}`, 'ok'); } catch (err) { toast(err.message, 'err'); }
    });
  }

  /* ------------------------------- Actions --------------------------------- */
  async function runInstall(action) {
    if (state.busy.install) return;
    state.busy.install = true;
    try {
      const r = await api('POST', '/api/tools', { action });
      toast(r.message || t('common.success'), 'ok');
    } catch (err) {
      toast(err.message, 'err');
    } finally {
      state.busy.install = false;
      if (state.view === 'dashboard') renderDashboard(); else renderActiveView();
    }
  }

  async function toggleConnection() {
    if (!state.S || state.busy.connect) return;
    state.busy.connect = true;
    renderDashboard();
    try {
      const up = state.S.engine && state.S.engine.status === 'running';
      await api('POST', up ? '/api/disconnect' : '/api/connect', {});
    } catch (err) {
      toast(err.message, 'err');
    } finally {
      state.busy.connect = false;
      renderDashboard();
      refreshAdvisor();
    }
  }

  async function runDnsLeakCheck() {
    state.busy.dns = true;
    syncChrome();
    try {
      const res = await api('GET', '/api/dns-leak');
      state.dnsLeak = res;
      if (!res.connected) toast(res.message || t('topActions.dnsSafe'), 'info');
      else if (res.leakDetected) toast(`${t('topActions.dnsLeak')}: ${res.dnsGeo || res.dnsIp}`, 'err');
      else toast(`${t('topActions.dnsSafe')} (${res.proxyCountry || ''} · ${res.proxyIp || ''})`, 'ok');
      if (state.view === 'dashboard') renderDashboard();
    } catch (err) {
      toast(err.message, 'err');
    } finally {
      state.busy.dns = false;
      syncChrome();
      refreshAdvisor();
    }
  }

  async function runAdvancedPing() {
    try {
      const res = await api('POST', '/api/ping/advanced', {});
      state.advPing = res;
      toast(`Avg: ${res.avg ?? '—'}ms · Jitter: ${res.jitter ?? '—'}ms · Loss: ${res.loss}%`, 'ok');
      if (state.view === 'dashboard') renderDashboard();
      if (state.view === 'diagnostics') renderDiagnostics();
      refreshAdvisor();
    } catch (err) {
      toast(err.message, 'err');
    }
  }

  async function runIpCheck() {
    try {
      const res = await api('GET', '/api/ip');
      state.ipResult = res;
      toast(`${res.ip} (${res.country || res.countryCode || ''})`, 'ok');
    } catch (err) {
      toast(err.message, 'err');
    }
  }

  function renderActiveView() {
    if (state.view === 'dashboard') renderDashboard();
    else if (state.view === 'configs') renderConfigs();
    else if (state.view === 'subscriptions') renderSubscriptions();
    else if (state.view === 'rules') renderRules();
    else if (state.view === 'diagnostics') renderDiagnostics();
    else if (state.view === 'logs') renderLogs();
    else if (state.view === 'extensions') renderExtensions();
    else if (state.view === 'settings') renderSettings();
  }

  /* --------------------------------- SSE ----------------------------------- */
  function connectSse() {
    if (state.sse) state.sse.close();
    const es = new EventSource('/api/events');
    state.sse = es;
    es.addEventListener('state', (e) => {
      try {
        state.S = JSON.parse(e.data);
        syncChrome();
        if (state.view === 'dashboard') renderDashboard();
        else if (state.view === 'extensions') renderExtensions();
      } catch {}
    });
    es.addEventListener('traffic', (e) => {
      if (state.logPaused) return;
      try {
        const d = JSON.parse(e.data);
        if (state.S && state.S.engine) {
          state.S.engine.totals = { download: d.downloadTotal, upload: d.uploadTotal };
          state.S.engine.speed = d.speed;
          state.S.engine.activeCount = d.activeCount;
        }
        state.trafficHistory.push({ down: (d.speed && d.speed.down) || 0, up: (d.speed && d.speed.up) || 0 });
        if (state.trafficHistory.length > 28) state.trafficHistory.shift();
        if (state.view === 'dashboard') {
          drawTrafficChart();
        }
      } catch {}
    });
    es.addEventListener('connections', (e) => {
      if (state.logPaused) return;
      try {
        const d = JSON.parse(e.data);
        state.logs.active = d.active || [];
        renderNav();
        if (state.view === 'logs') renderLogs();
      } catch {}
    });
    es.addEventListener('history:add', (e) => {
      if (state.logPaused) return;
      try {
        const item = JSON.parse(e.data);
        state.logs.history.unshift(item);
        if (state.logs.history.length > 800) state.logs.history.length = 800;
        if (state.view === 'logs') renderLogs();
      } catch {}
    });
    es.addEventListener('job', (e) => {
      try {
        state.job = JSON.parse(e.data);
        if (state.view === 'diagnostics') renderDiagnostics();
        if (state.job && state.job.running === false) {
          if (state.view === 'configs') renderConfigs();
          refreshAdvisor();
        }
      } catch {}
    });
    es.addEventListener('notify', (e) => {
      try {
        const n = JSON.parse(e.data);
        toast(`${n.title}: ${n.body}`, n.level === 'warn' ? 'err' : 'info');
      } catch {}
    });
    es.addEventListener('clipboard-link', (e) => {
      try {
        const d = JSON.parse(e.data);
        const wrap = $('#toasts');
        if (!wrap || !d || !d.text) return;
        const el = document.createElement('div');
        el.className = 'toast is-ok';
        el.style.display = 'flex';
        el.style.alignItems = 'center';
        el.style.gap = '10px';
        el.innerHTML = `<span>${esc(t('settings.clipboardImportPrompt'))} (${fmtNum(d.count)})</span><button type="button" class="btn primary small" id="clip-imp-btn">${esc(t('settings.clipboardImportBtn'))}</button>`;
        wrap.appendChild(el);
        $('#clip-imp-btn', el)?.addEventListener('click', async () => {
          try {
            const res = await api('POST', '/api/import', { text: d.text });
            toast(`${fmtNum(res.added)} ${t('subs.configsCount')}`, 'ok');
            el.remove();
            renderActiveView();
          } catch (err) { toast(err.message, 'err'); }
        });
        setTimeout(() => { try { el.remove(); } catch {} }, 10000);
      } catch {}
    });
  }

  /* --------------------------------- Init ---------------------------------- */
  async function init() {
    try {
      if (localStorage.getItem('sayeban_compact') === '1') applyCompactMode(true);
    } catch {}

    $('#lang-btn-fa')?.addEventListener('click', () => applyLanguageImmediate('fa', true));
    $('#lang-btn-en')?.addEventListener('click', () => applyLanguageImmediate('en', true));
    $('#compact-btn')?.addEventListener('click', () => {
      const next = !document.body.classList.contains('compact-sidebar');
      applyCompactMode(next);
    });

    $('#sidebar-killswitch')?.addEventListener('click', async () => {
      if (!state.S) return;
      try {
        await api('POST', '/api/settings', { settings: { killSwitch: !state.S.settings.killSwitch } });
        toast(`${t('killSwitch')}: ${state.S.settings.killSwitch ? t('active') : t('inactive')}`, 'ok');
        renderActiveView();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#sidebar-gaming')?.addEventListener('click', async () => {
      if (!state.S) return;
      try {
        await api('POST', '/api/settings', { settings: { gamingMode: !state.S.settings.gamingMode } });
        toast(`${t('gamingMode')}: ${state.S.settings.gamingMode ? t('active') : t('inactive')}`, 'ok');
        renderActiveView();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#sidebar-blackout')?.addEventListener('click', async () => {
      if (!state.S) return;
      try {
        const res = await api('POST', '/api/blackout/toggle', { enabled: !state.S.settings.blackoutMode });
        toast(`${t('blackoutMode')}: ${res.blackoutMode ? t('active') : t('inactive')}`, 'ok');
        renderActiveView();
      } catch (err) { toast(err.message, 'err'); }
    });

    $('#top-dns-btn')?.addEventListener('click', runDnsLeakCheck);
    $('#top-ping-btn')?.addEventListener('click', runAdvancedPing);
    $('#top-ip-btn')?.addEventListener('click', runIpCheck);
    $('#top-live-btn')?.addEventListener('click', () => {
      state.logPaused = !state.logPaused;
      syncChrome();
    });
    $('#top-lock-btn')?.addEventListener('click', () => {
      state.unlocked = false;
      syncChrome();
    });
    const submitPinUnlock = async () => {
      const pin = ($('#lock-pin-input')?.value || '').trim();
      try {
        await api('POST', '/api/lock/verify', { pin });
        state.unlocked = true;
        if ($('#lock-pin-input')) $('#lock-pin-input').value = '';
        if ($('#lock-error')) $('#lock-error').textContent = '';
        syncChrome();
      } catch (err) {
        if ($('#lock-error')) $('#lock-error').textContent = err.message;
      }
    };
    $('#lock-unlock-btn')?.addEventListener('click', submitPinUnlock);
    $('#lock-pin-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submitPinUnlock();
    });

    $('#log-search')?.addEventListener('input', renderLogs);
    $('#log-app')?.addEventListener('change', renderLogs);
    $('#log-status')?.addEventListener('change', renderLogs);
    $('#log-route')?.addEventListener('change', renderLogs);
    $('#log-group')?.addEventListener('click', () => {
      state.logGroupByApp = !state.logGroupByApp;
      syncChrome();
      renderLogs();
    });
    $('#log-more')?.addEventListener('click', () => {
      state.logLimit += 150;
      renderLogs();
    });
    $('#log-pause')?.addEventListener('click', () => { state.logPaused = !state.logPaused; syncChrome(); });
    $('#log-clear')?.addEventListener('click', async () => {
      await api('POST', '/api/logs/clear', {});
      state.logs.history = [];
      renderLogs();
    });
    $('#log-export')?.addEventListener('click', () => {
      const rows = [['Time', 'App', 'Host', 'Port', 'Route', 'Rule', 'Bytes', 'Status']];
      for (const it of [...state.logs.active, ...state.logs.history]) {
        rows.push([it.start || '', it.process || '', it.host || '', it.port || '', (it.route && it.route.label) || '', it.rule || '', (it.download || 0) + (it.upload || 0), it.status || '']);
      }
      const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `sayeban-logs-${Date.now()}.csv`;
      a.click();
    });

    try {
      const stRes = await api('GET', '/api/state');
      state.S = stRes.state;
      const savedLang = (() => { try { return localStorage.getItem('sayeban_lang'); } catch { return null; } })();
      if (savedLang && (savedLang === 'fa' || savedLang === 'en')) {
        I18N.setLang(savedLang);
      } else if (state.S.settings && state.S.settings.language) {
        I18N.setLang(state.S.settings.language);
      }
      const logsRes = await api('GET', '/api/logs?limit=250').catch(() => ({ items: [], active: [] }));
      state.logs.history = logsRes.items || [];
      state.logs.active = logsRes.active || [];
      syncChrome();
      renderActiveView();
      refreshAdvisor();
      connectSse();
    } catch (err) {
      toast(err.message, 'err');
    }
  }

  init();
})();