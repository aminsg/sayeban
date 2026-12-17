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
    ruleSetsStatus: null,
    elevatedStatus: null,
    toolsInfo: null,
    busy: { connect: false, dns: false, advPing: false, ip: false, warp: false, warpScan: false, cdnScan: false, tor: false, ruleSets: false, sni: false, bench: false },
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
    if ($('#sidebar-killswitch')) $('#sidebar-killswitch').classList.toggle('is-on', ksOn);
    if ($('#state-killswitch')) $('#state-killswitch').textContent = ksOn ? t('active') : t('inactive');
    if ($('#sidebar-gaming')) $('#sidebar-gaming').classList.toggle('is-on', gmOn);
    if ($('#state-gaming')) $('#state-gaming').textContent = gmOn ? t('active') : t('inactive');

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

    const nodeCardHtml = (n) => {
      const r = results[n.id] || {};
      const ms = engDelays[n.id] || r.realDelay || r.tcp || null;
      const isSelected = S.selected === n.id;
      const isChecked = state.selectedNodes.has(n.id);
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
            ${n.quarantine ? `<button type="button" class="btn small ghost" data-act="unquarantine" data-id="${esc(n.id)}">${esc(t('configs.releaseQuarantine'))}</button>` : ''}
            <button type="button" class="btn small ${isSelected ? 'primary' : 'ghost'}" data-act="select" data-id="${esc(n.id)}">
              ${esc(isSelected ? t('configs.selectedNode') : t('configs.connectNode'))}
            </button>
            <button type="button" class="icon-btn ${n.pinned ? 'is-pinned' : ''}" data-act="pin" data-id="${esc(n.id)}" title="${esc(n.pinned ? t('configs.unpin') : t('configs.pin'))}">${ICONS.pin}</button>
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

  async function openCdnScanModal(targetNode) {
    const root = $('#modal-root');
    if (!root) return;
    const renderBody = (scanning, list) => {
      root.hidden = false;
      root.innerHTML = `
        <div class="modal-backdrop" id="cdn-backdrop">
          <div class="modal-card modal-wide" role="dialog" aria-modal="true">
            <div class="modal-head">
              <h3>${esc(t('configs.cleanIpTitle'))}${targetNode ? ` — ${esc(targetNode.name)}` : ''}</h3>
              <button type="button" class="icon-btn" id="cdn-close">✕</button>
            </div>
            <div class="modal-body">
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
      renderBody(true, []);
      try {
        const res = await api('POST', '/api/cdn/scan', { port: (targetNode && targetNode.port) || 443 });
        state.cdnScan = res.endpoints || [];
        renderBody(false, state.cdnScan);
      } catch (err) {
        toast(err.message, 'err');
        renderBody(false, []);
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
    const job = state.job;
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
      </section>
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

    root.innerHTML = `
      <div class="grid-2">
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
          </div>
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
    $$('[data-use-ep]', root).forEach((b) => {
      b.addEventListener('click', async () => {
        await api('POST', '/api/settings', {
          settings: { warp: { endpoint: b.dataset.useEp, port: Number(b.dataset.usePort || 2408) } },
        });
        renderExtensions();
      });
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
          <label class="check-row"><input type="checkbox" id="set-mux" ${S.muxEnabled ? 'checked' : ''}><span>${esc(t('settings.muxEnabled'))}</span></label>
          <label class="check-row"><input type="checkbox" id="set-dns-prot" ${S.dnsLeakProtection !== false ? 'checked' : ''}><span>${esc(t('settings.dnsLeakProtection'))}</span></label>
          <label class="check-row"><input type="checkbox" id="set-failover" ${S.autoFailover ? 'checked' : ''}><span>${esc(t('settings.autoFailover'))}</span></label>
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
            muxEnabled: $('#set-mux', root).checked,
            dnsLeakProtection: $('#set-dns-prot', root).checked,
            autoFailover: $('#set-failover', root).checked,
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