(function () {
  'use strict';

  const LAYOUT_SKINS = [
    {
      id: 'classic',
      nameFa: 'سایدبار کلاسیک',
      nameEn: 'Classic Sidebar',
      descFa: 'منوی کناری کامل با هدر استاندارد و کارت‌های متوازن',
      descEn: 'Full-height sidebar with standard top header and balanced grid',
      wire: '<rect x="2" y="2" width="18" height="36" rx="2" class="skw-nav"/><rect x="24" y="2" width="54" height="7" rx="2" class="skw-bar"/><rect x="24" y="12" width="35" height="26" rx="2" class="skw-box"/><rect x="62" y="12" width="16" height="26" rx="2" class="skw-box"/>',
    },
    {
      id: 'topbar',
      nameFa: 'نوار فرمان بالا',
      nameEn: 'Top Command Deck',
      descFa: 'کل منو به نوار افقی بالا منتقل می‌شود؛ فضای کاری تمام‌عرض',
      descEn: 'Navigation transforms into a full-width horizontal top command bar',
      wire: '<rect x="2" y="2" width="76" height="9" rx="2" class="skw-nav"/><rect x="2" y="14" width="24" height="24" rx="2" class="skw-box"/><rect x="29" y="14" width="49" height="11" rx="2" class="skw-bar"/><rect x="29" y="28" width="49" height="10" rx="2" class="skw-box"/>',
    },
    {
      id: 'dock',
      nameFa: 'داک شناور (Floating)',
      nameEn: 'Floating Dock',
      descFa: 'منو به‌شکل داک شناور در پایین صفحه با نمای وسط‌چین و خلوت',
      descEn: 'Centered floating bottom navigation dock with clean stage canvas',
      wire: '<rect x="6" y="2" width="68" height="6" rx="2" class="skw-bar"/><rect x="6" y="11" width="68" height="18" rx="3" class="skw-box"/><rect x="16" y="31" width="48" height="7" rx="3.5" class="skw-nav"/>',
    },
    {
      id: 'compact',
      nameFa: 'مینی‌بار فشرده (Win-Bar)',
      nameEn: 'Compact Win-Bar',
      descFa: 'طراحی بسیار فشرده شبیه مینی‌پلیر AIMP با نوار بالا و کارت‌های جمع‌وجور',
      descEn: 'Ultra-dense AIMP mini-player style toolbar with tight stacked cards',
      wire: '<rect x="2" y="2" width="76" height="6" rx="1.5" class="skw-nav"/><rect x="2" y="10" width="37" height="6" rx="1.5" class="skw-bar"/><rect x="41" y="10" width="37" height="6" rx="1.5" class="skw-box"/><rect x="2" y="18" width="76" height="20" rx="1.5" class="skw-box"/>',
    },
    {
      id: 'cyberdeck',
      nameFa: 'کابین تاکتیکی (HUD)',
      nameEn: 'Tactical HUD Rail',
      descFa: 'ریل عمودی باریک آیکونی، گوشه‌های تیز و نمایش عددی فنی',
      descEn: 'Slim vertical icon rail, sharp chamfered panels, tabular readout style',
      wire: '<rect x="2" y="2" width="8" height="36" rx="0.5" class="skw-nav"/><rect x="13" y="2" width="65" height="6" rx="0.5" class="skw-bar"/><rect x="13" y="11" width="42" height="27" rx="0.5" class="skw-box"/><rect x="58" y="11" width="20" height="27" rx="0.5" class="skw-box"/>',
    },
    {
      id: 'aimp-rack',
      nameFa: 'رک استریو (AIMP Rack)',
      nameEn: 'AIMP Audio Rack',
      descFa: 'چیدمان دستگاهی رک صوتی با پنل‌های برجسته، LED و نوار ترنسپورت پایین',
      descEn: 'Stacked hardware audio-rack console with bottom transport bar and inset wells',
      wire: '<rect x="2" y="2" width="76" height="8" rx="1" class="skw-bar"/><rect x="2" y="12" width="25" height="16" rx="1" class="skw-box"/><rect x="29" y="12" width="49" height="16" rx="1" class="skw-box"/><rect x="2" y="30" width="76" height="8" rx="1" class="skw-nav"/>',
    },
  ];

  function lang() {
    return (window.I18N && window.I18N.getLang && window.I18N.getLang()) || 'fa';
  }

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function apiCall(method, url, body) {
    const opts = { method, headers: {} };
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    const r = await fetch(url, opts);
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
    return data;
  }

  function fmtBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n.toFixed(0)} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
    return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  function fmtRate(bps) {
    return `${fmtBytes(bps)}/s`;
  }

  function fmtTime(ts) {
    if (!ts) return '—';
    try { return new Date(ts).toLocaleTimeString(lang() === 'en' ? 'en-US' : 'fa-IR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); }
    catch { return '—'; }
  }

  /* -------------------------------------------------------------------------- */
  /*  1) AIMP-Style Structural Layout Skins                                      */
  /* -------------------------------------------------------------------------- */
  function renderSkinSelectorHtml(activeSkin = 'classic', isEn = false) {
    const cur = LAYOUT_SKINS.some((s) => s.id === activeSkin) ? activeSkin : 'classic';
    return `
      <div class="skin-grid" role="radiogroup" aria-label="${esc(isEn ? 'Layout Skin' : 'پوسته ساختاری برنامه')}">
        ${LAYOUT_SKINS.map((sk) => `
          <button type="button" role="radio" aria-checked="${cur === sk.id}" class="skin-card ${cur === sk.id ? 'is-active' : ''}" data-skin-pick="${esc(sk.id)}">
            <svg viewBox="0 0 80 40" class="skin-wire" aria-hidden="true">${sk.wire}</svg>
            <div class="skin-meta">
              <strong>${esc(isEn ? sk.nameEn : sk.nameFa)}</strong>
              <small>${esc(isEn ? sk.descEn : sk.descFa)}</small>
            </div>
          </button>
        `).join('')}
      </div>
    `;
  }

  function bindSkinSelector(container, { onSelect } = {}) {
    if (!container) return;
    container.querySelectorAll('[data-skin-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.skinPick;
        if (typeof onSelect === 'function') onSelect(id);
      });
    });
  }

  function openSkinQuickModal({ currentSkin = 'classic', onSelect, toast } = {}) {
    const mRoot = document.getElementById('modal-root');
    if (!mRoot) return;
    const isEn = lang() === 'en';
    mRoot.hidden = false;
    let active = currentSkin || 'classic';
    const close = () => { mRoot.hidden = true; mRoot.innerHTML = ''; };
    const draw = () => {
      mRoot.innerHTML = `
        <div class="modal-backdrop" id="skin-bg">
          <div class="modal-card modal-wide" role="dialog" aria-modal="true" style="max-width:780px">
            <div class="modal-head">
              <div>
                <h3 style="margin:0">${esc(isEn ? 'Layout Skins (Full UI Morph)' : 'پوسته‌های ساختاری (تغییر کامل چیدمان و منو)')}</h3>
                <div class="caption">${esc(isEn ? 'Changes navigation placement, density, frame geometry, and control layout — pairs with any of the 20 color themes.' : 'کل منوبندی، جایگاه نوار ناوبری، فشردگی و ساختار ظاهری برنامه را تغییر می‌دهد و با تمام ۲۰ تم رنگی سازگار است.')}</div>
              </div>
              <button type="button" class="icon-btn" id="skin-close">✕</button>
            </div>
            <div class="modal-body">
              ${renderSkinSelectorHtml(active, isEn)}
            </div>
            <div class="modal-foot">
              <div class="modal-foot-btns">
                <button type="button" class="btn ghost" id="skin-done">${esc(isEn ? 'Close' : 'بستن')}</button>
              </div>
            </div>
          </div>
        </div>
      `;
      mRoot.querySelector('#skin-close')?.addEventListener('click', close);
      mRoot.querySelector('#skin-done')?.addEventListener('click', close);
      mRoot.querySelector('#skin-bg')?.addEventListener('click', (e) => { if (e.target.id === 'skin-bg') close(); });
      bindSkinSelector(mRoot, {
        onSelect: (id) => {
          active = id;
          if (typeof onSelect === 'function') onSelect(id);
          const found = LAYOUT_SKINS.find((s) => s.id === id);
          if (toast && found) toast(`${isEn ? 'Skin applied' : 'پوسته فعال شد'}: ${isEn ? found.nameEn : found.nameFa}`, 'ok');
          draw();
        },
      });
    };
    draw();
  }

  /* -------------------------------------------------------------------------- */
  /*  2) Dashboard Live Network Card (NIC) Bandwidth Widget                      */
  /* -------------------------------------------------------------------------- */
  let _nicTimer = null;
  let _nicAdapter = (() => {
    try { return localStorage.getItem('sayeban_nic_adapter') || 'auto'; } catch { return 'auto'; }
  })();
  let _nicBusy = false;

  function stopNicPolling() {
    if (_nicTimer) {
      clearInterval(_nicTimer);
      _nicTimer = null;
    }
  }

  function buildSmoothPath(points) {
    if (!points.length) return '';
    if (points.length === 1) return `M ${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
    let d = `M ${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const cx = ((p0.x + p1.x) / 2).toFixed(1);
      d += ` C ${cx},${p0.y.toFixed(1)} ${cx},${p1.y.toFixed(1)} ${p1.x.toFixed(1)},${p1.y.toFixed(1)}`;
    }
    return d;
  }

  function renderNicSparkline(history = [], isEn = false) {
    const w = 320;
    const h = 84;
    const padT = 8;
    const padB = 6;
    const plotH = h - padT - padB;
    const baseY = h - padB;
    if (!history.length) {
      return `
        <svg viewBox="0 0 ${w} ${h}" class="nic-spark-svg" preserveAspectRatio="none" aria-hidden="true">
          <line x1="0" y1="${padT}" x2="${w}" y2="${padT}" stroke="var(--border-soft)" stroke-width="1" stroke-dasharray="2 4"/>
          <line x1="0" y1="${(padT + plotH * 0.5).toFixed(1)}" x2="${w}" y2="${(padT + plotH * 0.5).toFixed(1)}" stroke="var(--border-soft)" stroke-width="1" stroke-dasharray="2 4"/>
          <line x1="0" y1="${baseY}" x2="${w}" y2="${baseY}" stroke="var(--border)" stroke-width="1"/>
        </svg>
        <div class="nic-chart-empty">${esc(isEn ? 'Sampling network interface…' : 'در حال دریافت اولین نمونه…')}</div>
      `;
    }
    const peak = Math.max(0, ...history.map((p) => Math.max(p.rxBps || 0, p.txBps || 0)));
    const maxVal = Math.max(1024, peak * 1.15);
    const mapPts = (key) => history.map((p, i) => ({
      x: history.length === 1 ? w : (i / (history.length - 1)) * w,
      y: baseY - ((Math.max(0, p[key] || 0) / maxVal) * plotH),
    }));
    const rxPts = mapPts('rxBps');
    const txPts = mapPts('txBps');
    const rxLine = buildSmoothPath(rxPts);
    const txLine = buildSmoothPath(txPts);
    const closeArea = (pts, line) => {
      if (!pts.length) return '';
      const first = pts[0];
      const last = pts[pts.length - 1];
      return `${line} L ${last.x.toFixed(1)},${baseY} L ${first.x.toFixed(1)},${baseY} Z`;
    };
    const rxLast = rxPts[rxPts.length - 1];
    const txLast = txPts[txPts.length - 1];
    const rxGrad = 'nic-grad-rx';
    const txGrad = 'nic-grad-tx';
    return `
      <span class="nic-chart-scale mono ltr">${esc(fmtRate(peak || 0))}</span>
      <svg viewBox="0 0 ${w} ${h}" class="nic-spark-svg" preserveAspectRatio="none" role="img" aria-label="${esc(isEn ? 'Network card speed graph' : 'نمودار سرعت کارت شبکه')}">
        <defs>
          <linearGradient id="${rxGrad}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--teal)" stop-opacity="0.34"/>
            <stop offset="100%" stop-color="var(--teal)" stop-opacity="0.01"/>
          </linearGradient>
          <linearGradient id="${txGrad}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#818cf8" stop-opacity="0.24"/>
            <stop offset="100%" stop-color="#818cf8" stop-opacity="0.01"/>
          </linearGradient>
        </defs>
        <line x1="0" y1="${padT}" x2="${w}" y2="${padT}" stroke="var(--border-soft)" stroke-width="1" stroke-dasharray="2 4"/>
        <line x1="0" y1="${(padT + plotH * 0.5).toFixed(1)}" x2="${w}" y2="${(padT + plotH * 0.5).toFixed(1)}" stroke="var(--border-soft)" stroke-width="1" stroke-dasharray="2 4"/>
        <line x1="0" y1="${baseY}" x2="${w}" y2="${baseY}" stroke="var(--border)" stroke-width="1"/>
        ${txPts.length > 1 ? `<path d="${closeArea(txPts, txLine)}" fill="url(#${txGrad})"/>` : ''}
        ${rxPts.length > 1 ? `<path d="${closeArea(rxPts, rxLine)}" fill="url(#${rxGrad})"/>` : ''}
        <path d="${txLine}" fill="none" stroke="#818cf8" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>
        <path d="${rxLine}" fill="none" stroke="var(--teal)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
        ${txLast ? `<circle cx="${txLast.x.toFixed(1)}" cy="${txLast.y.toFixed(1)}" r="2.6" fill="#818cf8" stroke="var(--surface)" stroke-width="1"/>` : ''}
        ${rxLast ? `<circle cx="${rxLast.x.toFixed(1)}" cy="${rxLast.y.toFixed(1)}" r="3.2" fill="var(--teal)" stroke="var(--surface)" stroke-width="1.2"/>` : ''}
      </svg>
    `;
  }

  function renderQuotaStripHtml(quota, isEn) {
    if (!quota || !quota.enabled) return '';
    const rows = [];
    if (quota.dailyLimitGb > 0) {
      const pct = Math.min(100, Math.max(0, Number(quota.dailyPercent) || 0));
      const cls = quota.dailyExceeded ? 'is-over' : (quota.dailyWarn ? 'is-warn' : '');
      const stateTxt = quota.dailyExceeded
        ? (isEn ? 'Limit reached' : 'تکمیل‌شده')
        : (quota.dailyWarn ? (isEn ? 'Near limit' : 'نزدیک به سقف') : '');
      rows.push(`
        <div class="quota-row">
          <div class="quota-meta">
            <span class="quota-label">${esc(isEn ? 'Daily Quota' : 'سقف روزانه')}${stateTxt ? ` · <strong class="quota-state ${cls}">${esc(stateTxt)}</strong>` : ''}</span>
            <span class="mono ltr quota-vals">${esc(fmtBytes(quota.dailyBytes))} / ${esc(quota.dailyLimitGb)} GB · ${Number(quota.dailyPercent) || 0}%</span>
          </div>
          <div class="quota-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
            <div class="quota-fill ${cls}" style="width:${pct}%"></div>
          </div>
        </div>
      `);
    }
    if (quota.monthlyLimitGb > 0) {
      const pct = Math.min(100, Math.max(0, Number(quota.monthlyPercent) || 0));
      const cls = quota.monthlyExceeded ? 'is-over' : (quota.monthlyWarn ? 'is-warn' : '');
      const stateTxt = quota.monthlyExceeded
        ? (isEn ? 'Limit reached' : 'تکمیل‌شده')
        : (quota.monthlyWarn ? (isEn ? 'Near limit' : 'نزدیک به سقف') : '');
      rows.push(`
        <div class="quota-row">
          <div class="quota-meta">
            <span class="quota-label">${esc(isEn ? 'Monthly Quota' : 'سقف ماهانه')}${stateTxt ? ` · <strong class="quota-state ${cls}">${esc(stateTxt)}</strong>` : ''}</span>
            <span class="mono ltr quota-vals">${esc(fmtBytes(quota.monthlyBytes))} / ${esc(quota.monthlyLimitGb)} GB · ${Number(quota.monthlyPercent) || 0}%</span>
          </div>
          <div class="quota-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
            <div class="quota-fill ${cls}" style="width:${pct}%"></div>
          </div>
        </div>
      `);
    }
    if (!rows.length) return '';
    return rows.join('');
  }

  function mountNicWidget(container) {
    stopNicPolling();
    if (!container) return;
    const isEn = lang() === 'en';
    container.innerHTML = `
      <div class="nic-widget nic-pro" id="nic-widget-inner">
        <div class="nic-pro-head">
          <div class="nic-pro-title-wrap">
            <div class="nic-pro-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
            </div>
            <div class="nic-pro-heading">
              <h3 class="card-title nic-pro-title">${esc(isEn ? 'Network Adapter Traffic' : 'ترافیک لحظه‌ای کارت شبکه')}</h3>
              <div class="nic-pro-sub ltr" id="nic-source-tag">${esc(isEn ? 'Connecting…' : 'در حال اتصال…')}</div>
            </div>
          </div>
          <button type="button" class="nic-quota-btn" id="nic-quota-btn" title="${esc(isEn ? 'Daily & monthly bandwidth quota rules' : 'قوانین و هشدار سقف مصرف روزانه و ماهانه')}">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
            <span>${esc(isEn ? 'Quota' : 'سقف حجم')}</span>
          </button>
        </div>

        <div class="nic-pro-toolbar">
          <select class="input select-compact nic-adapter-sel" dir="auto" id="nic-adapter-sel" aria-label="${esc(isEn ? 'Network adapter' : 'انتخاب کارت شبکه')}">
            <option value="auto">${esc(isEn ? 'All Adapters' : 'همه کارت‌ها')}</option>
          </select>
          <div class="nic-legend" aria-hidden="true">
            <span class="nic-leg-item is-rx"><i></i>${esc(isEn ? 'Down' : 'دانلود')}</span>
            <span class="nic-leg-item is-tx"><i></i>${esc(isEn ? 'Up' : 'آپلود')}</span>
          </div>
        </div>

        <div class="nic-hero-grid">
          <div class="nic-hero-col is-rx">
            <div class="nic-hero-label">
              <span class="nic-dir-arrow" aria-hidden="true">↓</span>
              <span>${esc(isEn ? 'Download' : 'دانلود لحظه‌ای')}</span>
            </div>
            <strong class="nic-hero-val mono ltr" id="nic-rx-rate">—</strong>
            <small class="nic-hero-sub mono ltr" id="nic-rx-total">${esc(isEn ? 'Total: —' : 'کل: —')}</small>
          </div>
          <div class="nic-hero-divider" aria-hidden="true"></div>
          <div class="nic-hero-col is-tx">
            <div class="nic-hero-label">
              <span class="nic-dir-arrow" aria-hidden="true">↑</span>
              <span>${esc(isEn ? 'Upload' : 'آپلود لحظه‌ای')}</span>
            </div>
            <strong class="nic-hero-val mono ltr" id="nic-tx-rate">—</strong>
            <small class="nic-hero-sub mono ltr" id="nic-tx-total">${esc(isEn ? 'Total: —' : 'کل: —')}</small>
          </div>
        </div>

        <div class="nic-chart-frame" id="nic-spark-box">${renderNicSparkline([], isEn)}</div>

        <div class="nic-foot-row">
          <span class="nic-foot-item">
            <span class="nic-foot-key">${esc(isEn ? 'Combined' : 'مجموع')}</span>
            <strong class="mono ltr" id="nic-combined-total">—</strong>
          </span>
          <span class="nic-foot-sep" aria-hidden="true">·</span>
          <span class="nic-foot-item">
            <span class="nic-foot-key">${esc(isEn ? 'Peak' : 'بیشینه')}</span>
            <strong class="mono ltr" id="nic-peak-rate">—</strong>
          </span>
        </div>

        <div class="quota-strip" id="nic-quota-strip" hidden></div>
        <div class="nic-empty-msg" id="nic-empty-msg" hidden></div>
      </div>
    `;

    const sel = container.querySelector('#nic-adapter-sel');
    if (sel) {
      sel.addEventListener('change', () => {
        _nicAdapter = sel.value || 'auto';
        try { localStorage.setItem('sayeban_nic_adapter', _nicAdapter); } catch {}
        poll();
      });
    }

    const quotaBtn = container.querySelector('#nic-quota-btn');
    if (quotaBtn) {
      quotaBtn.addEventListener('click', () => {
        openDataQuotaModal({ onUpdated: poll });
      });
    }

    const poll = async () => {
      if (_nicBusy || document.hidden || !document.body.contains(container)) return;
      _nicBusy = true;
      try {
        const snap = await apiCall('GET', `/api/v3/nic-stats?adapter=${encodeURIComponent(_nicAdapter)}`);
        if (!document.body.contains(container)) return;
        const srcTag = container.querySelector('#nic-source-tag');
        const rxRateEl = container.querySelector('#nic-rx-rate');
        const txRateEl = container.querySelector('#nic-tx-rate');
        const rxTotEl = container.querySelector('#nic-rx-total');
        const txTotEl = container.querySelector('#nic-tx-total');
        const combinedEl = container.querySelector('#nic-combined-total');
        const peakEl = container.querySelector('#nic-peak-rate');
        const sparkEl = container.querySelector('#nic-spark-box');
        const emptyEl = container.querySelector('#nic-empty-msg');
        const quotaEl = container.querySelector('#nic-quota-strip');

        if (quotaEl) {
          const qHtml = renderQuotaStripHtml(snap.quota, isEn);
          if (qHtml) {
            quotaEl.innerHTML = qHtml;
            quotaEl.hidden = false;
          } else {
            quotaEl.innerHTML = '';
            quotaEl.hidden = true;
          }
        }
        if (quotaBtn && snap.quota) {
          const warnActive = snap.quota.enabled && (snap.quota.dailyWarn || snap.quota.monthlyWarn);
          const overActive = snap.quota.enabled && (snap.quota.dailyExceeded || snap.quota.monthlyExceeded);
          quotaBtn.classList.toggle('is-warn', Boolean(warnActive && !overActive));
          quotaBtn.classList.toggle('is-over', Boolean(overActive));
          quotaBtn.classList.toggle('is-active', Boolean(snap.quota.enabled && !warnActive && !overActive));
        }

        if (!snap.available) {
          if (srcTag) srcTag.textContent = isEn ? 'Unavailable' : 'در دسترس نیست';
          if (emptyEl) {
            emptyEl.hidden = false;
            emptyEl.textContent = isEn
              ? 'OS network adapter counters are unavailable in this runtime.'
              : 'خواندن شمارنده کارت شبکه سیستم‌عامل در این محیط در دسترس نیست.';
          }
          return;
        }
        if (emptyEl) emptyEl.hidden = true;
        if (srcTag) {
          const iface = snap.adapter === 'auto' ? (snap.primaryAdapter || (isEn ? 'All' : 'همه کارت‌ها')) : snap.adapter;
          const liveWord = isEn ? 'Live' : 'زنده';
          srcTag.textContent = `${iface} · ${liveWord}`;
        }
        if (sel && Array.isArray(snap.adapters)) {
          const existing = new Set(Array.from(sel.options).map((o) => o.value));
          for (const a of snap.adapters) {
            if (!existing.has(a.name)) {
              const opt = document.createElement('option');
              opt.value = a.name;
              opt.textContent = a.name;
              sel.appendChild(opt);
            }
          }
          if (sel.value !== _nicAdapter && (existing.has(_nicAdapter) || snap.adapters.some((a) => a.name === _nicAdapter))) {
            sel.value = _nicAdapter;
          }
        }
        const history = Array.isArray(snap.history) ? snap.history : [];
        const peak = history.reduce((acc, p) => Math.max(acc, p.rxBps || 0, p.txBps || 0), Math.max(snap.rxBps || 0, snap.txBps || 0));
        if (rxRateEl) rxRateEl.textContent = fmtRate(snap.rxBps);
        if (txRateEl) txRateEl.textContent = fmtRate(snap.txBps);
        if (rxTotEl) rxTotEl.textContent = `${isEn ? 'Total' : 'کل'}: ${fmtBytes(snap.rxBytes)}`;
        if (txTotEl) txTotEl.textContent = `${isEn ? 'Total' : 'کل'}: ${fmtBytes(snap.txBytes)}`;
        if (combinedEl) combinedEl.textContent = fmtBytes((Number(snap.rxBytes) || 0) + (Number(snap.txBytes) || 0));
        if (peakEl) peakEl.textContent = fmtRate(peak);
        if (sparkEl) sparkEl.innerHTML = renderNicSparkline(history, isEn);
      } catch {} finally {
        _nicBusy = false;
      }
    };

    poll();
    _nicTimer = setInterval(poll, 2000);
  }

  /* -------------------------------------------------------------------------- */
  /*  2b) Daily & Monthly Bandwidth Quota Rules Modal                            */
  /* -------------------------------------------------------------------------- */
  async function openDataQuotaModal({ toast, onUpdated } = {}) {
    const mRoot = document.getElementById('modal-root');
    if (!mRoot) return;
    const isEn = lang() === 'en';
    mRoot.hidden = false;
    const close = () => { mRoot.hidden = true; mRoot.innerHTML = ''; };
    let quota = {
      enabled: false,
      dailyLimitGb: 0,
      monthlyLimitGb: 0,
      warnPercent: 80,
      actionOnExceed: 'warn',
      dailyBytes: 0,
      monthlyBytes: 0,
      dailyPercent: 0,
      monthlyPercent: 0,
      dailyWarn: false,
      monthlyWarn: false,
      dailyExceeded: false,
      monthlyExceeded: false,
    };
    try {
      const res = await apiCall('GET', '/api/v3/data-quota');
      if (res.quota) quota = res.quota;
    } catch (err) {
      if (toast) toast(err.message, 'err');
    }

    const notify = (msg, kind) => {
      if (typeof toast === 'function') toast(msg, kind);
      else if (window.SayebanToast) window.SayebanToast(msg, kind);
    };

    const draw = () => {
      const stripHtml = renderQuotaStripHtml({ ...quota, enabled: true }, isEn);
      mRoot.innerHTML = `
        <div class="modal-backdrop" id="dq-bg">
          <div class="modal-card" role="dialog" aria-modal="true" style="max-width:560px">
            <div class="modal-head">
              <div>
                <h3 style="margin:0">${esc(isEn ? 'Bandwidth Quota Rules' : 'قوانین سقف مصرف حجم (روزانه و ماهانه)')}</h3>
                <div class="caption">${esc(isEn ? 'Track real OS network usage and warn or auto-disconnect when hitting your limit.' : 'پایش مصرف واقعی کارت شبکه و هشدار یا قطع خودکار اتصال هنگام رسیدن به سقف مجاز.')}</div>
              </div>
              <button type="button" class="icon-btn" id="dq-close">✕</button>
            </div>
            <div class="modal-body" style="display:flex;flex-direction:column;gap:14px">
              <label class="check-row" style="margin:0">
                <input type="checkbox" id="dq-enabled" ${quota.enabled ? 'checked' : ''}>
                <span><strong>${esc(isEn ? 'Enable bandwidth quota monitoring' : 'فعال‌سازی پایش سقف مصرف حجم')}</strong></span>
              </label>

              <div class="grid-2" style="gap:10px">
                <label class="field">
                  <span>${esc(isEn ? 'Daily limit (GB, 0 = off)' : 'سقف روزانه (GB، ۰ = غیرفعال)')}</span>
                  <input type="number" class="input ltr" id="dq-daily" min="0" max="100000" step="0.5" value="${Number(quota.dailyLimitGb) || 0}">
                </label>
                <label class="field">
                  <span>${esc(isEn ? 'Monthly limit (GB, 0 = off)' : 'سقف ماهانه (GB، ۰ = غیرفعال)')}</span>
                  <input type="number" class="input ltr" id="dq-monthly" min="0" max="1000000" step="1" value="${Number(quota.monthlyLimitGb) || 0}">
                </label>
                <label class="field">
                  <span>${esc(isEn ? 'Warning threshold (%)' : 'درصد هشدار زودهنگام (%)')}</span>
                  <input type="number" class="input ltr" id="dq-warn" min="50" max="99" value="${Number(quota.warnPercent) || 80}">
                </label>
                <label class="field">
                  <span>${esc(isEn ? 'When limit is reached' : 'اقدام هنگام تکمیل سقف')}</span>
                  <select class="input" id="dq-action">
                    <option value="warn" ${quota.actionOnExceed !== 'disconnect' ? 'selected' : ''}>${esc(isEn ? 'Show warning notification' : 'فقط نمایش هشدار')}</option>
                    <option value="disconnect" ${quota.actionOnExceed === 'disconnect' ? 'selected' : ''}>${esc(isEn ? 'Warn and disconnect proxy' : 'هشدار و قطع خودکار اتصال')}</option>
                  </select>
                </label>
              </div>

              <div class="v3-row-card" style="flex-direction:column;align-items:stretch;gap:8px">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                  <strong style="font-size:12.5px">${esc(isEn ? 'Current Period Usage' : 'مصرف ثبت‌شده دوره فعلی')}</strong>
                  <span class="caption ltr">${esc(isEn ? 'Today' : 'امروز')}: ${esc(fmtBytes(quota.dailyBytes))} · ${esc(isEn ? 'Month' : 'این ماه')}: ${esc(fmtBytes(quota.monthlyBytes))}</span>
                </div>
                ${stripHtml ? `<div class="quota-strip" style="margin-top:2px;padding-top:8px">${stripHtml}</div>` : `<div class="caption">${esc(isEn ? 'Set a daily or monthly limit above 0 GB to see progress bars.' : 'برای نمایش نوار پیشرفت، سقف روزانه یا ماهانه را بیشتر از ۰ گیگابایت قرار دهید.')}</div>`}
                <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:2px">
                  <button type="button" class="btn ghost small" id="dq-reset-day">${esc(isEn ? 'Reset Daily Counter' : 'صفر کردن مصرف امروز')}</button>
                  <button type="button" class="btn ghost small" id="dq-reset-month">${esc(isEn ? 'Reset Monthly Counter' : 'صفر کردن مصرف ماه')}</button>
                </div>
              </div>
            </div>
            <div class="modal-foot">
              <div class="modal-foot-btns">
                <button type="button" class="btn ghost" id="dq-cancel">${esc(isEn ? 'Close' : 'بستن')}</button>
                <button type="button" class="btn primary" id="dq-save">${esc(isEn ? 'Save Quota Rules' : 'ذخیره قوانین')}</button>
              </div>
            </div>
          </div>
        </div>
      `;

      mRoot.querySelector('#dq-close')?.addEventListener('click', close);
      mRoot.querySelector('#dq-cancel')?.addEventListener('click', close);
      mRoot.querySelector('#dq-bg')?.addEventListener('click', (e) => { if (e.target.id === 'dq-bg') close(); });
      mRoot.querySelector('#dq-reset-day')?.addEventListener('click', async () => {
        try {
          const res = await apiCall('POST', '/api/v3/data-quota/reset', { scope: 'day' });
          if (res.quota) quota = res.quota;
          notify(isEn ? 'Daily usage counter reset' : 'شمارنده مصرف روزانه صفر شد', 'ok');
          if (typeof onUpdated === 'function') onUpdated();
          draw();
        } catch (err) { notify(err.message, 'err'); }
      });
      mRoot.querySelector('#dq-reset-month')?.addEventListener('click', async () => {
        try {
          const res = await apiCall('POST', '/api/v3/data-quota/reset', { scope: 'month' });
          if (res.quota) quota = res.quota;
          notify(isEn ? 'Monthly usage counter reset' : 'شمارنده مصرف ماهانه صفر شد', 'ok');
          if (typeof onUpdated === 'function') onUpdated();
          draw();
        } catch (err) { notify(err.message, 'err'); }
      });
      mRoot.querySelector('#dq-save')?.addEventListener('click', async () => {
        try {
          const payload = {
            enabled: Boolean(mRoot.querySelector('#dq-enabled')?.checked),
            dailyLimitGb: Math.max(0, Number(mRoot.querySelector('#dq-daily')?.value) || 0),
            monthlyLimitGb: Math.max(0, Number(mRoot.querySelector('#dq-monthly')?.value) || 0),
            warnPercent: Math.max(50, Math.min(99, Number(mRoot.querySelector('#dq-warn')?.value) || 80)),
            actionOnExceed: mRoot.querySelector('#dq-action')?.value === 'disconnect' ? 'disconnect' : 'warn',
          };
          const res = await apiCall('POST', '/api/v3/data-quota', payload);
          if (res.quota) quota = res.quota;
          notify(isEn ? 'Bandwidth quota rules saved' : 'قوانین سقف مصرف حجم ذخیره شد', 'ok');
          if (typeof onUpdated === 'function') onUpdated();
          close();
        } catch (err) { notify(err.message, 'err'); }
      });
    };
    draw();
  }

  /* -------------------------------------------------------------------------- */
  /*  3) Scheduled Free-Feeds Auto-Refresh & Auto-Prune Modal                    */
  /* -------------------------------------------------------------------------- */
  async function openFreeFeedScheduleModal({ toast, onUpdated } = {}) {
    const mRoot = document.getElementById('modal-root');
    if (!mRoot) return;
    const isEn = lang() === 'en';
    mRoot.hidden = false;
    const close = () => { mRoot.hidden = true; mRoot.innerHTML = ''; };
    let sched = { enabled: false, intervalMin: 360, feedIds: ['barry-far-all'], limitPerFeed: 30, dedupe: true, pruneDead: true, keepTopN: 0, lastRunAt: 0, lastSummary: null };
    let feeds = [];
    try {
      const [sRes, fRes] = await Promise.all([apiCall('GET', '/api/v3/free-feeds/schedule'), apiCall('GET', '/api/v3/free-feeds')]);
      if (sRes.schedule) sched = sRes.schedule;
      if (Array.isArray(fRes.feeds)) feeds = fRes.feeds;
    } catch (err) { if (toast) toast(err.message, 'err'); }

    const draw = () => {
      const selSet = new Set(sched.feedIds || []);
      mRoot.innerHTML = `
        <div class="modal-backdrop" id="ffs-bg">
          <div class="modal-card" role="dialog" aria-modal="true" style="max-width:680px">
            <div class="modal-head">
              <div>
                <h3 style="margin:0">${esc(isEn ? 'Auto-Refresh & Prune Schedule' : 'زمان‌بندی خودکار دریافت و هرس منابع رایگان')}</h3>
                <div class="caption">${esc(isEn ? 'Automatically fetch curated GitHub feeds, remove duplicates/dead nodes, and keep only the fastest N configs.' : 'دریافت دوره‌ای منابع انتخاب‌شده، حذف خودکار تکراری‌ها و مرده‌ها و نگهداری فقط سریع‌ترین N کانفیگ.')}</div>
              </div>
              <button type="button" class="icon-btn" id="ffs-close">✕</button>
            </div>
            <div class="modal-body" style="display:flex;flex-direction:column;gap:12px;max-height:68vh;overflow-y:auto">
              <label class="check-row"><input type="checkbox" id="ffs-enabled" ${sched.enabled ? 'checked' : ''}><span><strong>${esc(isEn ? 'Enable automatic scheduled sync' : 'فعال‌سازی اجرای خودکار زمان‌بندی‌شده')}</strong></span></label>
              <div class="grid-2" style="gap:10px">
                <label class="field"><span>${esc(isEn ? 'Interval (minutes)' : 'فاصله زمانی (دقیقه)')}</span><input type="number" class="input ltr" id="ffs-interval" min="15" max="10080" value="${Number(sched.intervalMin) || 360}"></label>
                <label class="field"><span>${esc(isEn ? 'Limit per feed' : 'حداکثر کانفیگ از هر منبع')}</span><input type="number" class="input ltr" id="ffs-limit" min="5" max="200" value="${Number(sched.limitPerFeed) || 30}"></label>
                <label class="field"><span>${esc(isEn ? 'Keep Top N fastest (0 = unlimited)' : 'نگهداری فقط N سرور سریع‌تر (۰ = نامحدود)')}</span><input type="number" class="input ltr" id="ffs-topn" min="0" max="5000" value="${Number(sched.keepTopN) || 0}"></label>
              </div>
              <div style="display:flex;gap:16px;flex-wrap:wrap">
                <label class="check-row"><input type="checkbox" id="ffs-dedupe" ${sched.dedupe !== false ? 'checked' : ''}><span>${esc(isEn ? 'Auto remove duplicates' : 'حذف خودکار تکراری‌ها')}</span></label>
                <label class="check-row"><input type="checkbox" id="ffs-prune" ${sched.pruneDead !== false ? 'checked' : ''}><span>${esc(isEn ? 'Auto prune dead nodes' : 'حذف خودکار سرورهای مرده')}</span></label>
              </div>
              <div class="field">
                <span>${esc(isEn ? 'Feeds included in schedule' : 'منابع مشمول زمان‌بندی')}</span>
                <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:6px;margin-top:6px">
                  ${feeds.map((f) => `<label class="check-row" style="margin:0"><input type="checkbox" data-ffs-feed="${esc(f.id)}" ${selSet.has(f.id) ? 'checked' : ''}><span>${esc(isEn ? (f.nameEn || f.nameFa) : f.nameFa)}</span></label>`).join('')}
                </div>
              </div>
              ${sched.lastSummary ? `<div class="caption">${esc(isEn ? 'Last run:' : 'آخرین اجرا:')} ${esc(fmtTime(sched.lastRunAt))} · +${sched.lastSummary.added || 0} / -${(sched.lastSummary.removedDup || 0) + (sched.lastSummary.removedDead || 0) + (sched.lastSummary.removedTopN || 0)}</div>` : ''}
            </div>
            <div class="modal-foot">
              <button type="button" class="btn ghost" id="ffs-run-now">${esc(isEn ? 'Run Maintenance Now' : 'اجرای همین الان')}</button>
              <div class="modal-foot-btns">
                <button type="button" class="btn ghost" id="ffs-cancel">${esc(isEn ? 'Cancel' : 'انصراف')}</button>
                <button type="button" class="btn primary" id="ffs-save">${esc(isEn ? 'Save Schedule' : 'ذخیره زمان‌بندی')}</button>
              </div>
            </div>
          </div>
        </div>
      `;
      const collect = () => ({
        enabled: Boolean(mRoot.querySelector('#ffs-enabled')?.checked),
        intervalMin: Number(mRoot.querySelector('#ffs-interval')?.value) || 360,
        limitPerFeed: Number(mRoot.querySelector('#ffs-limit')?.value) || 30,
        keepTopN: Number(mRoot.querySelector('#ffs-topn')?.value) || 0,
        dedupe: Boolean(mRoot.querySelector('#ffs-dedupe')?.checked),
        pruneDead: Boolean(mRoot.querySelector('#ffs-prune')?.checked),
        feedIds: Array.from(mRoot.querySelectorAll('[data-ffs-feed]:checked')).map((el) => el.dataset.ffsFeed),
      });
      mRoot.querySelector('#ffs-close')?.addEventListener('click', close);
      mRoot.querySelector('#ffs-cancel')?.addEventListener('click', close);
      mRoot.querySelector('#ffs-bg')?.addEventListener('click', (e) => { if (e.target.id === 'ffs-bg') close(); });
      mRoot.querySelector('#ffs-save')?.addEventListener('click', async () => {
        try {
          const res = await apiCall('POST', '/api/v3/free-feeds/schedule', collect());
          sched = res.schedule;
          if (toast) toast(isEn ? 'Schedule saved' : 'زمان‌بندی ذخیره شد', 'ok');
          if (onUpdated) onUpdated();
          close();
        } catch (err) { if (toast) toast(err.message, 'err'); }
      });
      mRoot.querySelector('#ffs-run-now')?.addEventListener('click', async () => {
        try {
          await apiCall('POST', '/api/v3/free-feeds/schedule', collect());
          if (toast) toast(isEn ? 'Running free-feed sync & prune…' : 'در حال دریافت و هرس منابع…', 'info');
          const res = await apiCall('POST', '/api/v3/free-feeds/schedule/run', {});
          const s = res.summary || {};
          if (toast) toast(`${isEn ? 'Done' : 'انجام شد'}: +${s.added || 0} / -${(s.removedDup || 0) + (s.removedDead || 0) + (s.removedTopN || 0)}`, 'ok');
          if (onUpdated) onUpdated();
          close();
        } catch (err) { if (toast) toast(err.message, 'err'); }
      });
    };
    draw();
  }

  /* -------------------------------------------------------------------------- */
  /*  4) Auto-Healing Watchdog Modal                                             */
  /* -------------------------------------------------------------------------- */
  async function openWatchdogModal({ toast, onUpdated } = {}) {
    const mRoot = document.getElementById('modal-root');
    if (!mRoot) return;
    const isEn = lang() === 'en';
    mRoot.hidden = false;
    const close = () => { mRoot.hidden = true; mRoot.innerHTML = ''; };
    let wd = { enabled: false, intervalSec: 30, latencyThresholdMs: 1800, failureThreshold: 2, autoSwitch: true, healCount: 0, lastStatus: 'idle', lastLatencyMs: null, history: [] };
    try {
      const res = await apiCall('GET', '/api/v3/watchdog');
      if (res.watchdog) wd = res.watchdog;
    } catch {}

    const draw = () => {
      const hist = Array.isArray(wd.history) ? [...wd.history].reverse().slice(0, 10) : [];
      mRoot.innerHTML = `
        <div class="modal-backdrop" id="wd-bg">
          <div class="modal-card" role="dialog" aria-modal="true" style="max-width:640px">
            <div class="modal-head">
              <div>
                <h3 style="margin:0">${esc(isEn ? 'Auto-Healing Connection Watchdog' : 'پایشگر سلامت خودکار (Auto-Healing Watchdog)')}</h3>
                <div class="caption">${esc(isEn ? 'Continuously monitors active latency and automatically switches to the healthiest backup node on drops or sustained slowdowns.' : 'پایش پس‌زمینه پینگ اتصال فعال و جابه‌جایی خودکار به بهترین سرور پشتیبان هنگام قطعی یا افت شدید.')}</div>
              </div>
              <button type="button" class="icon-btn" id="wd-close">✕</button>
            </div>
            <div class="modal-body" style="display:flex;flex-direction:column;gap:12px">
              <label class="check-row"><input type="checkbox" id="wd-enabled" ${wd.enabled ? 'checked' : ''}><span><strong>${esc(isEn ? 'Enable Watchdog monitoring' : 'فعال‌سازی پایشگر خودکار')}</strong></span></label>
              <label class="check-row"><input type="checkbox" id="wd-autoswitch" ${wd.autoSwitch !== false ? 'checked' : ''}><span>${esc(isEn ? 'Automatically switch to fastest healthy backup on failure' : 'جابه‌جایی خودکار به سرور سالم پشتیبان هنگام خطا')}</span></label>
              <div class="grid-2" style="gap:10px">
                <label class="field"><span>${esc(isEn ? 'Check interval (sec)' : 'فاصله بررسی (ثانیه)')}</span><input type="number" class="input ltr" id="wd-interval" min="10" max="600" value="${Number(wd.intervalSec) || 30}"></label>
                <label class="field"><span>${esc(isEn ? 'Max healthy latency (ms)' : 'آستانه کندی پینگ (ms)')}</span><input type="number" class="input ltr" id="wd-lat" min="250" max="10000" value="${Number(wd.latencyThresholdMs) || 1800}"></label>
                <label class="field"><span>${esc(isEn ? 'Consecutive fails before switch' : 'تعداد خطای پیاپی تا جابه‌جایی')}</span><input type="number" class="input ltr" id="wd-fail" min="1" max="10" value="${Number(wd.failureThreshold) || 2}"></label>
              </div>
              <div class="caption">${esc(isEn ? 'Status:' : 'وضعیت:')} <strong>${esc(wd.lastStatus || 'idle')}</strong> · ${esc(isEn ? 'Total auto-heals:' : 'تعداد بازیابی خودکار:')} <strong class="mono">${Number(wd.healCount) || 0}</strong>${wd.lastLatencyMs ? ` · <span class="mono">${wd.lastLatencyMs} ms</span>` : ''}</div>
              ${hist.length ? `
                <div class="table-wrap" style="max-height:180px;overflow-y:auto">
                  <table class="log-table">
                    <thead><tr><th>${esc(isEn ? 'Time' : 'زمان')}</th><th>${esc(isEn ? 'Status' : 'وضعیت')}</th><th>${esc(isEn ? 'Latency' : 'پینگ')}</th><th>${esc(isEn ? 'Note' : 'توضیح')}</th></tr></thead>
                    <tbody>
                      ${hist.map((h) => `<tr><td class="mono ltr">${esc(fmtTime(h.at))}</td><td>${esc(h.status)}</td><td class="mono ltr">${h.latencyMs != null ? `${h.latencyMs} ms` : '—'}</td><td>${esc(h.reason || '—')}</td></tr>`).join('')}
                    </tbody>
                  </table>
                </div>
              ` : `<div class="caption">${esc(isEn ? 'No watchdog checks recorded yet.' : 'هنوز بررسی پایشگر ثبت نشده است.')}</div>`}
            </div>
            <div class="modal-foot">
              <button type="button" class="btn ghost" id="wd-check">${esc(isEn ? 'Check Now' : 'بررسی لحظه‌ای')}</button>
              <div class="modal-foot-btns">
                <button type="button" class="btn ghost" id="wd-cancel">${esc(isEn ? 'Cancel' : 'بستن')}</button>
                <button type="button" class="btn primary" id="wd-save">${esc(isEn ? 'Save Settings' : 'ذخیره تنظیمات')}</button>
              </div>
            </div>
          </div>
        </div>
      `;
      const collect = () => ({
        enabled: Boolean(mRoot.querySelector('#wd-enabled')?.checked),
        autoSwitch: Boolean(mRoot.querySelector('#wd-autoswitch')?.checked),
        intervalSec: Number(mRoot.querySelector('#wd-interval')?.value) || 30,
        latencyThresholdMs: Number(mRoot.querySelector('#wd-lat')?.value) || 1800,
        failureThreshold: Number(mRoot.querySelector('#wd-fail')?.value) || 2,
      });
      mRoot.querySelector('#wd-close')?.addEventListener('click', close);
      mRoot.querySelector('#wd-cancel')?.addEventListener('click', close);
      mRoot.querySelector('#wd-bg')?.addEventListener('click', (e) => { if (e.target.id === 'wd-bg') close(); });
      mRoot.querySelector('#wd-save')?.addEventListener('click', async () => {
        try {
          const res = await apiCall('POST', '/api/v3/watchdog', collect());
          wd = res.watchdog;
          if (toast) toast(isEn ? 'Watchdog saved' : 'تنظیمات پایشگر ذخیره شد', 'ok');
          if (onUpdated) onUpdated();
          draw();
        } catch (err) { if (toast) toast(err.message, 'err'); }
      });
      mRoot.querySelector('#wd-check')?.addEventListener('click', async () => {
        try {
          const res = await apiCall('POST', '/api/v3/watchdog/check', {});
          if (res.watchdog) wd = res.watchdog;
          if (toast) toast(`${isEn ? 'Check result' : 'نتیجه بررسی'}: ${(res.result && res.result.status) || 'ok'}`, 'info');
          draw();
        } catch (err) { if (toast) toast(err.message, 'err'); }
      });
    };
    draw();
  }

  /* -------------------------------------------------------------------------- */
  /*  5) Full Portable Encrypted Profile Bundle Export / Import                  */
  /* -------------------------------------------------------------------------- */
  function openProfileBundleModal({ toast, onImported } = {}) {
    const mRoot = document.getElementById('modal-root');
    if (!mRoot) return;
    const isEn = lang() === 'en';
    mRoot.hidden = false;
    let loadedBundle = null;
    let previewInfo = null;
    const close = () => { mRoot.hidden = true; mRoot.innerHTML = ''; };

    const draw = () => {
      mRoot.innerHTML = `
        <div class="modal-backdrop" id="pb-bg">
          <div class="modal-card" role="dialog" aria-modal="true" style="max-width:680px">
            <div class="modal-head">
              <div>
                <h3 style="margin:0">${esc(isEn ? 'Portable Full Profile Bundle (Encrypted)' : 'خروجی و ورود پروفایل کامل (رمزگذاری‌شده)')}</h3>
                <div class="caption">${esc(isEn ? 'Move all configs, subscriptions, routing rules, site profiles, custom free feeds, and theme across Windows devices in one file.' : 'انتقال تمام کانفیگ‌ها، اشتراک‌ها، قوانین مسیریابی، منابع رایگان، زمان‌بندی و پوسته بین دو سیستم ویندوزی در یک فایل رمزگذاری‌شده.')}</div>
              </div>
              <button type="button" class="icon-btn" id="pb-close">✕</button>
            </div>
            <div class="modal-body" style="display:flex;flex-direction:column;gap:14px">
              <div class="v3-row-card" style="flex-direction:column;align-items:stretch;gap:8px">
                <strong>${esc(isEn ? 'Export Full Profile' : 'ساخت فایل پروفایل کامل')}</strong>
                <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
                  <input type="password" class="input ltr" id="pb-exp-pass" placeholder="${esc(isEn ? 'Passphrase (recommended for encryption)' : 'رمز عبور برای رمزگذاری AES-256')}" style="flex:1;min-width:200px">
                  <button type="button" class="btn primary small" id="pb-export-btn">${esc(isEn ? 'Download Profile' : 'دانلود فایل پروفایل')}</button>
                </div>
              </div>
              <div class="v3-row-card" style="flex-direction:column;align-items:stretch;gap:8px">
                <strong>${esc(isEn ? 'Import Profile File' : 'ورود فایل پروفایل')}</strong>
                <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
                  <label class="btn ghost small" style="cursor:pointer">${esc(isEn ? 'Choose .json file' : 'انتخاب فایل پروفایل')}<input type="file" id="pb-imp-file" accept=".json,.sayeban-profile" hidden></label>
                  <input type="password" class="input ltr" id="pb-imp-pass" placeholder="${esc(isEn ? 'Passphrase (if encrypted)' : 'رمز عبور (اگر رمزگذاری شده)')}" style="flex:1;min-width:180px">
                  <button type="button" class="btn ghost small" id="pb-inspect-btn" ${loadedBundle ? '' : 'disabled'}>${esc(isEn ? 'Preview' : 'پیش‌نمایش')}</button>
                </div>
                <label class="check-row" style="margin:0"><input type="checkbox" id="pb-merge" checked><span>${esc(isEn ? 'Merge with existing configs & rules (recommended)' : 'ادغام با کانفیگ‌ها و قوانین فعلی (پیشنهادی)')}</span></label>
                ${previewInfo ? `<div class="caption">${esc(isEn ? 'Ready to import:' : 'آماده ورود:')} ${previewInfo.nodesCount} ${esc(isEn ? 'configs' : 'کانفیگ')} · ${previewInfo.subscriptionsCount} ${esc(isEn ? 'subs' : 'اشتراک')} · ${previewInfo.siteProfilesCount} ${esc(isEn ? 'site profiles' : 'پروفایل سایت')} · ${previewInfo.customFreeFeedsCount} ${esc(isEn ? 'feeds' : 'منبع رایگان')}</div>` : ''}
                <div style="display:flex;justify-content:flex-end">
                  <button type="button" class="btn primary small" id="pb-import-btn" ${loadedBundle ? '' : 'disabled'}>${esc(isEn ? 'Import Profile Now' : 'اعمال و ورود پروفایل')}</button>
                </div>
              </div>
            </div>
            <div class="modal-foot">
              <div class="modal-foot-btns"><button type="button" class="btn ghost" id="pb-done">${esc(isEn ? 'Close' : 'بستن')}</button></div>
            </div>
          </div>
        </div>
      `;
      mRoot.querySelector('#pb-close')?.addEventListener('click', close);
      mRoot.querySelector('#pb-done')?.addEventListener('click', close);
      mRoot.querySelector('#pb-bg')?.addEventListener('click', (e) => { if (e.target.id === 'pb-bg') close(); });
      mRoot.querySelector('#pb-export-btn')?.addEventListener('click', async () => {
        try {
          const password = mRoot.querySelector('#pb-exp-pass')?.value || '';
          const res = await apiCall('POST', '/api/v3/profile-bundle/export', { password });
          const blob = new Blob([JSON.stringify(res.bundle, null, 2)], { type: 'application/json' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = `sayeban-profile-${new Date().toISOString().slice(0, 10)}.json`;
          a.click();
          URL.revokeObjectURL(a.href);
          if (toast) toast(isEn ? 'Profile bundle exported' : 'فایل پروفایل کامل دانلود شد', 'ok');
        } catch (err) { if (toast) toast(err.message, 'err'); }
      });
      mRoot.querySelector('#pb-imp-file')?.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          const text = await file.text();
          loadedBundle = JSON.parse(text);
          previewInfo = null;
          if (toast) toast(`${isEn ? 'Loaded' : 'فایل انتخاب شد'}: ${file.name}`, 'info');
          draw();
        } catch {
          if (toast) toast(isEn ? 'Invalid JSON file' : 'فایل انتخاب‌شده معتبر نیست', 'err');
        }
      });
      mRoot.querySelector('#pb-inspect-btn')?.addEventListener('click', async () => {
        try {
          const password = mRoot.querySelector('#pb-imp-pass')?.value || '';
          const res = await apiCall('POST', '/api/v3/profile-bundle/import', { bundle: loadedBundle, password, inspectOnly: true });
          previewInfo = res.summary || null;
          draw();
        } catch (err) { if (toast) toast(err.message, 'err'); }
      });
      mRoot.querySelector('#pb-import-btn')?.addEventListener('click', async () => {
        try {
          const password = mRoot.querySelector('#pb-imp-pass')?.value || '';
          const merge = Boolean(mRoot.querySelector('#pb-merge')?.checked);
          const res = await apiCall('POST', '/api/v3/profile-bundle/import', { bundle: loadedBundle, password, merge });
          if (toast) toast(`${isEn ? 'Imported' : 'وارد شد'}: +${res.addedNodes || 0} (${res.totalNodes || 0})`, 'ok');
          if (onImported) await onImported();
          close();
        } catch (err) { if (toast) toast(err.message, 'err'); }
      });
    };
    draw();
  }

  /* -------------------------------------------------------------------------- */
  /*  6) 24-Hour Node Speed & Stability Comparison Chart Modal                   */
  /* -------------------------------------------------------------------------- */
  async function openHourlyHistoryModal({ toast } = {}) {
    const mRoot = document.getElementById('modal-root');
    if (!mRoot) return;
    const isEn = lang() === 'en';
    mRoot.hidden = false;
    const close = () => { mRoot.hidden = true; mRoot.innerHTML = ''; };
    let data = { series: [], totalTrackedNodes: 0 };
    let metric = 'avgPing';
    try {
      data = await apiCall('GET', '/api/v3/hourly-history');
    } catch (err) { if (toast) toast(err.message, 'err'); }

    const colors = ['#2dd4bf', '#818cf8', '#f59e0b', '#38bdf8', '#fb7185', '#4ade80'];

    const buildChartSvg = () => {
      const w = 680;
      const h = 220;
      const padL = 42;
      const padR = 16;
      const padT = 14;
      const padB = 28;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;
      const allVals = [];
      for (const s of data.series || []) {
        for (const row of s.hours || []) {
          if (row[metric] != null) allVals.push(row[metric]);
        }
      }
      const maxV = metric === 'successRate' ? 100 : Math.max(metric === 'avgPing' ? 300 : 10, ...allVals, 1);
      const xFor = (hr) => padL + (hr / 23) * plotW;
      const yFor = (val) => padT + plotH - (Math.min(maxV, Math.max(0, val)) / maxV) * plotH;

      const lines = (data.series || []).map((s, idx) => {
        const col = colors[idx % colors.length];
        const segs = [];
        let cur = [];
        for (const row of s.hours || []) {
          if (row[metric] != null) cur.push(`${xFor(row.hour).toFixed(1)},${yFor(row[metric]).toFixed(1)}`);
          else if (cur.length) { segs.push(cur); cur = []; }
        }
        if (cur.length) segs.push(cur);
        const circles = (s.hours || []).filter((r) => r[metric] != null).map((r) =>
          `<circle cx="${xFor(r.hour).toFixed(1)}" cy="${yFor(r[metric]).toFixed(1)}" r="3.2" fill="${col}"><title>${esc(s.name)} @ ${r.hour}:00 → ${r[metric]}${metric === 'avgPing' ? 'ms' : (metric === 'successRate' ? '%' : ' Mbps')}</title></circle>`
        ).join('');
        return segs.map((pts) => `<polyline fill="none" stroke="${col}" stroke-width="2" points="${pts.join(' ')}"/>`).join('') + circles;
      }).join('');

      const hourTicks = [0, 3, 6, 9, 12, 15, 18, 21, 23].map((hr) =>
        `<text x="${xFor(hr).toFixed(1)}" y="${h - 8}" text-anchor="middle" fill="var(--text-muted)" font-size="10">${String(hr).padStart(2, '0')}:00</text>`
      ).join('');

      const unit = metric === 'avgPing' ? 'ms' : (metric === 'successRate' ? '%' : 'Mbps');
      return `
        <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;display:block" role="img" aria-label="24 hour comparison chart">
          <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="var(--border)"/>
          <line x1="${padL}" y1="${padT + plotH}" x2="${w - padR}" y2="${padT + plotH}" stroke="var(--border)"/>
          <line x1="${padL}" y1="${padT + plotH / 2}" x2="${w - padR}" y2="${padT + plotH / 2}" stroke="var(--border-soft)" stroke-dasharray="3 3"/>
          <text x="${padL - 6}" y="${padT + 8}" text-anchor="end" fill="var(--text-muted)" font-size="10">${Math.round(maxV)}${unit}</text>
          <text x="${padL - 6}" y="${padT + plotH}" text-anchor="end" fill="var(--text-muted)" font-size="10">0</text>
          ${hourTicks}
          ${lines}
        </svg>
      `;
    };

    const draw = () => {
      mRoot.innerHTML = `
        <div class="modal-backdrop" id="hh-bg">
          <div class="modal-card modal-wide" role="dialog" aria-modal="true" style="max-width:780px">
            <div class="modal-head">
              <div>
                <h3 style="margin:0">${esc(isEn ? '24-Hour Speed & Stability Comparison' : 'مقایسه تاریخچه سرعت و پایداری در طول روز (۲۴ ساعته)')}</h3>
                <div class="caption">${esc(isEn ? 'Built automatically from your real ping and speed tests to spot peak-hour throttling.' : 'به‌صورت خودکار از روی تست‌های واقعی شما ساخته می‌شود تا ساعت‌های شلوغ و افت سرعت مشخص شوند.')}</div>
              </div>
              <button type="button" class="icon-btn" id="hh-close">✕</button>
            </div>
            <div class="modal-body" style="display:flex;flex-direction:column;gap:12px">
              <div class="seg-pill-row">
                <button type="button" class="seg-pill-btn ${metric === 'avgPing' ? 'is-active' : ''}" data-hh-m="avgPing">${esc(isEn ? 'Latency (ms)' : 'میانگین پینگ (ms)')}</button>
                <button type="button" class="seg-pill-btn ${metric === 'avgDown' ? 'is-active' : ''}" data-hh-m="avgDown">${esc(isEn ? 'Download (Mbps)' : 'سرعت دانلود (Mbps)')}</button>
                <button type="button" class="seg-pill-btn ${metric === 'successRate' ? 'is-active' : ''}" data-hh-m="successRate">${esc(isEn ? 'Stability (%)' : 'پایداری (٪)')}</button>
              </div>
              ${!(data.series || []).length
                ? `<div class="card"><p class="caption" style="margin:0">${esc(isEn ? 'No hourly samples recorded yet. Run ping or speed tests across the day to compare servers.' : 'هنوز داده‌ای در طول روز ثبت نشده است؛ پس از انجام چند تست پینگ یا سرعت، نمودار مقایسه‌ای اینجا نمایش داده می‌شود.')}</p></div>`
                : `
                  <div class="v3-row-card" style="display:block">${buildChartSvg()}</div>
                  <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px">
                    ${(data.series || []).map((s, idx) => `
                      <div class="v3-row-card" style="flex-direction:column;align-items:flex-start;gap:4px">
                        <div style="display:flex;align-items:center;gap:6px">
                          <span style="width:10px;height:10px;border-radius:99px;background:${colors[idx % colors.length]}"></span>
                          <strong>${esc(s.name)}</strong>
                        </div>
                        <small class="caption ltr">${s.basePing != null ? `${s.basePing} ms` : '—'} · ${s.baseDown != null ? `${s.baseDown} Mbps` : '—'}</small>
                        <small class="caption">${s.congestedHours && s.congestedHours.length ? `${esc(isEn ? 'Peak drop hours:' : 'ساعت‌های افت/شلوغی:')} ${s.congestedHours.map((h) => `${h}:00`).join('، ')}` : esc(isEn ? 'No congestion detected' : 'بدون افت محسوس')}</small>
                      </div>
                    `).join('')}
                  </div>
                `}
            </div>
            <div class="modal-foot">
              <div class="modal-foot-btns"><button type="button" class="btn ghost" id="hh-done">${esc(isEn ? 'Close' : 'بستن')}</button></div>
            </div>
          </div>
        </div>
      `;
      mRoot.querySelector('#hh-close')?.addEventListener('click', close);
      mRoot.querySelector('#hh-done')?.addEventListener('click', close);
      mRoot.querySelector('#hh-bg')?.addEventListener('click', (e) => { if (e.target.id === 'hh-bg') close(); });
      mRoot.querySelectorAll('[data-hh-m]').forEach((b) => b.addEventListener('click', () => {
        metric = b.dataset.hhM;
        draw();
      }));
    };
    draw();
  }

  /* -------------------------------------------------------------------------- */
  /*  7) Global Hotkeys Modal (Electron globalShortcut + in-app fallback)        */
  /* -------------------------------------------------------------------------- */
  const HOTKEY_LABELS = [
    { key: 'toggleConnect', fa: 'قطع / وصل اتصال', en: 'Toggle Connect / Disconnect' },
    { key: 'nextServer', fa: 'رفتن به سرور بعدی', en: 'Switch to Next Server' },
    { key: 'toggleGaming', fa: 'روشن/خاموش حالت بازی', en: 'Toggle Gaming Mode' },
    { key: 'toggleKillSwitch', fa: 'روشن/خاموش Kill Switch', en: 'Toggle Kill Switch' },
    { key: 'toggleHttpsUnlock', fa: 'روشن/خاموش باز کردن HTTPS', en: 'Toggle HTTPS Unlock' },
    { key: 'toggleWindow', fa: 'نمایش / مخفی کردن پنجره', en: 'Show / Hide Window (Desktop)' },
  ];

  function eventToAccelerator(e) {
    const k = String(e.key || '');
    if (['Control', 'Shift', 'Alt', 'Meta'].includes(k)) return '';
    const mods = [];
    if (e.ctrlKey || e.metaKey) mods.push('CommandOrControl');
    if (e.altKey) mods.push('Alt');
    if (e.shiftKey) mods.push('Shift');
    if (!mods.length) return '';
    let keyName = k;
    if (k === ' ') keyName = 'Space';
    else if (k === 'ArrowUp') keyName = 'Up';
    else if (k === 'ArrowDown') keyName = 'Down';
    else if (k === 'ArrowLeft') keyName = 'Left';
    else if (k === 'ArrowRight') keyName = 'Right';
    else if (k.length === 1) keyName = k.toUpperCase();
    return `${mods.join('+')}+${keyName}`;
  }

  async function openGlobalHotkeysModal({ toast, onUpdated } = {}) {
    const mRoot = document.getElementById('modal-root');
    if (!mRoot) return;
    const isEn = lang() === 'en';
    mRoot.hidden = false;
    const close = () => { mRoot.hidden = true; mRoot.innerHTML = ''; };
    let cfg = { enabled: true, shortcuts: {} };
    try {
      const res = await apiCall('GET', '/api/v3/hotkeys');
      if (res.hotkeys) cfg = res.hotkeys;
    } catch (err) { if (toast) toast(err.message, 'err'); }

    let capturingKey = '';
    const notify = (msg, kind) => {
      if (typeof toast === 'function') toast(msg, kind);
    };

    const draw = () => {
      mRoot.innerHTML = `
        <div class="modal-backdrop" id="hk-bg">
          <div class="modal-card" role="dialog" aria-modal="true" style="max-width:620px">
            <div class="modal-head">
              <div>
                <h3 style="margin:0">${esc(isEn ? 'Global Keyboard Shortcuts' : 'کلیدهای میانبر سراسری ویندوز')}</h3>
                <div class="caption">${esc(isEn ? 'System-wide in the Windows desktop app, and active inside this window in web preview.' : 'در نسخه دسکتاپ ویندوز حتی وقتی پنجره بسته است کار می‌کند و در نسخه وب درون برنامه فعال است.')}</div>
              </div>
              <button type="button" class="icon-btn" id="hk-close">✕</button>
            </div>
            <div class="modal-body" style="display:flex;flex-direction:column;gap:12px">
              <label class="check-row" style="margin:0">
                <input type="checkbox" id="hk-enabled" ${cfg.enabled ? 'checked' : ''}>
                <span><strong>${esc(isEn ? 'Enable global shortcuts' : 'فعال‌سازی کلیدهای میانبر سراسری')}</strong></span>
              </label>
              <div style="display:flex;flex-direction:column;gap:8px">
                ${HOTKEY_LABELS.map((item) => {
                  const val = (cfg.shortcuts && cfg.shortcuts[item.key]) || '';
                  const activeCap = capturingKey === item.key;
                  return `
                    <div class="v3-row-card" style="justify-content:space-between;align-items:center;gap:10px;padding:10px 12px">
                      <span style="font-size:12.5px;font-weight:600">${esc(isEn ? item.en : item.fa)}</span>
                      <div style="display:flex;align-items:center;gap:6px">
                        <input type="text" class="input ltr mono" data-hk-input="${esc(item.key)}" value="${esc(val)}" placeholder="${esc(isEn ? 'Unbound' : 'خاموش')}" style="width:185px;height:32px;font-size:11.5px">
                        <button type="button" class="btn ${activeCap ? 'primary' : 'ghost'} small" data-hk-cap="${esc(item.key)}">${esc(activeCap ? (isEn ? 'Press keys…' : 'کلید بزنید…') : (isEn ? 'Record' : 'ثبت'))}</button>
                        <button type="button" class="icon-btn" data-hk-clr="${esc(item.key)}" title="${esc(isEn ? 'Clear' : 'پاک کردن')}">✕</button>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
              <div class="caption">${esc(isEn ? 'Tip: Always include Ctrl, Alt, or Shift (e.g. CommandOrControl+Shift+C).' : 'راهنما: برای جلوگیری از تداخل با تایپ روزانه، ترکیب را همراه با Ctrl، Alt یا Shift ثبت کنید.')}</div>
            </div>
            <div class="modal-foot">
              <button type="button" class="btn ghost" id="hk-reset">${esc(isEn ? 'Reset Defaults' : 'بازنشانی پیش‌فرض')}</button>
              <div class="modal-foot-btns">
                <button type="button" class="btn ghost" id="hk-cancel">${esc(isEn ? 'Close' : 'بستن')}</button>
                <button type="button" class="btn primary" id="hk-save">${esc(isEn ? 'Save Shortcuts' : 'ذخیره میانبرها')}</button>
              </div>
            </div>
          </div>
        </div>
      `;

      const collect = () => {
        const shortcuts = {};
        for (const item of HOTKEY_LABELS) {
          const inp = mRoot.querySelector(`[data-hk-input="${item.key}"]`);
          shortcuts[item.key] = inp ? inp.value.trim() : '';
        }
        return { enabled: Boolean(mRoot.querySelector('#hk-enabled')?.checked), shortcuts };
      };

      const onCapture = (e) => {
        if (!capturingKey) return;
        e.preventDefault();
        e.stopPropagation();
        const acc = eventToAccelerator(e);
        if (acc) {
          if (!cfg.shortcuts) cfg.shortcuts = {};
          cfg.shortcuts[capturingKey] = acc;
          capturingKey = '';
          window.removeEventListener('keydown', onCapture, true);
          draw();
        }
      };

      const cleanupAndClose = () => {
        capturingKey = '';
        window.removeEventListener('keydown', onCapture, true);
        close();
      };

      mRoot.querySelector('#hk-close')?.addEventListener('click', cleanupAndClose);
      mRoot.querySelector('#hk-cancel')?.addEventListener('click', cleanupAndClose);
      mRoot.querySelector('#hk-bg')?.addEventListener('click', (e) => { if (e.target.id === 'hk-bg') cleanupAndClose(); });
      mRoot.querySelectorAll('[data-hk-cap]').forEach((b) => b.addEventListener('click', () => {
        const k = b.dataset.hkCap;
        cfg = collect();
        capturingKey = capturingKey === k ? '' : k;
        window.removeEventListener('keydown', onCapture, true);
        if (capturingKey) window.addEventListener('keydown', onCapture, true);
        draw();
      }));
      mRoot.querySelectorAll('[data-hk-clr]').forEach((b) => b.addEventListener('click', () => {
        cfg = collect();
        cfg.shortcuts[b.dataset.hkClr] = '';
        draw();
      }));
      mRoot.querySelector('#hk-reset')?.addEventListener('click', async () => {
        try {
          const res = await apiCall('POST', '/api/v3/hotkeys', { reset: true });
          if (res.hotkeys) cfg = res.hotkeys;
          notify(isEn ? 'Shortcuts reset to defaults' : 'میانبرها به حالت پیش‌فرض برگشتند', 'ok');
          if (typeof onUpdated === 'function') onUpdated();
          draw();
        } catch (err) { notify(err.message, 'err'); }
      });
      mRoot.querySelector('#hk-save')?.addEventListener('click', async () => {
        try {
          const res = await apiCall('POST', '/api/v3/hotkeys', collect());
          if (res.hotkeys) cfg = res.hotkeys;
          notify(isEn ? 'Global shortcuts saved' : 'کلیدهای میانبر سراسری ذخیره شدند', 'ok');
          if (typeof onUpdated === 'function') onUpdated();
          cleanupAndClose();
        } catch (err) { notify(err.message, 'err'); }
      });
    };
    draw();
  }

  /* -------------------------------------------------------------------------- */
  /*  8) 1-Click IPv6, DNS & WebRTC Leak Audit Modal                             */
  /* -------------------------------------------------------------------------- */
  function runBrowserWebRtcProbe(timeoutMs = 2800) {
    return new Promise((resolve) => {
      const RTCPC = window.RTCPeerConnection || window.webkitRTCPeerConnection;
      if (!RTCPC) {
        resolve({ available: false, publicIps: [], localMdns: [], rawCount: 0, note: 'WebRTC unavailable' });
        return;
      }
      let pc = null;
      let done = false;
      const publicIps = new Set();
      const localMdns = new Set();
      let rawCount = 0;

      const finish = () => {
        if (done) return;
        done = true;
        try { if (pc) pc.close(); } catch {}
        resolve({
          available: true,
          publicIps: Array.from(publicIps),
          localMdns: Array.from(localMdns),
          rawCount,
        });
      };

      const isPrivateIp = (ip) => {
        if (!ip) return true;
        if (ip.endsWith('.local')) return true;
        if (/^(10\.|127\.|169\.254\.|192\.168\.|0\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(ip)) return true;
        if (/^(::1|fe80:|fc|fd)/i.test(ip)) return true;
        return false;
      };

      try {
        pc = new RTCPC({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
        pc.createDataChannel('sayeban-leak-check');
        pc.onicecandidate = (ev) => {
          if (!ev || !ev.candidate || !ev.candidate.candidate) {
            finish();
            return;
          }
          const cand = String(ev.candidate.candidate);
          rawCount += 1;
          const m = cand.match(/\b([0-9]{1,3}(?:\.[0-9]{1,3}){3}|[a-f0-9:]{3,39}|[a-z0-9-]+\.local)\b/i);
          if (m && m[1]) {
            const addr = m[1];
            if (addr.endsWith('.local')) localMdns.add(addr);
            else if (!isPrivateIp(addr)) publicIps.add(addr);
          }
        };
        pc.createOffer().then((offer) => pc.setLocalDescription(offer)).catch(() => finish());
        setTimeout(finish, timeoutMs);
      } catch {
        finish();
      }
    });
  }

  async function openLeakAuditModal({ toast, onResult } = {}) {
    const mRoot = document.getElementById('modal-root');
    if (!mRoot) return;
    const isEn = lang() === 'en';
    mRoot.hidden = false;
    const close = () => { mRoot.hidden = true; mRoot.innerHTML = ''; };
    let loading = true;
    let audit = null;
    let webrtc = null;
    let errMsg = '';

    const runAudit = async () => {
      loading = true;
      errMsg = '';
      draw();
      try {
        const [backRes, rtcRes] = await Promise.all([
          apiCall('GET', '/api/forensics/leak-test').catch((err) => ({ ok: false, error: err.message })),
          runBrowserWebRtcProbe(2800),
        ]);
        if (backRes && backRes.ok === false && backRes.error) {
          errMsg = backRes.error;
        } else {
          audit = backRes;
          if (typeof onResult === 'function' && backRes.dns) onResult(backRes.dns);
        }
        webrtc = rtcRes;
      } catch (err) {
        errMsg = err.message;
      } finally {
        loading = false;
        draw();
      }
    };

    const draw = () => {
      const dns = (audit && audit.dns) || null;
      const tip = (audit && audit.tunnelIp) || null;
      const v6 = (audit && audit.ipv6) || null;
      const tunnelIpStr = (tip && tip.ip) || (dns && dns.proxyIp) || '';
      const rtcExposed = (webrtc && webrtc.publicIps) || [];
      const rtcMismatch = Boolean(tunnelIpStr && rtcExposed.length && rtcExposed.some((ip) => ip !== tunnelIpStr));

      const statusLine = (stateKey, txt) => `<strong style="color:${stateKey === 'bad' ? '#ef4444' : (stateKey === 'warn' ? '#f59e0b' : 'var(--teal)')}">${esc(txt)}</strong>`;

      mRoot.innerHTML = `
        <div class="modal-backdrop" id="la-bg">
          <div class="modal-card" role="dialog" aria-modal="true" style="max-width:640px">
            <div class="modal-head">
              <div>
                <h3 style="margin:0">${esc(isEn ? 'IPv6, DNS & WebRTC Leak Audit' : 'بررسی یک‌کلیکی نشت IPv6، DNS و WebRTC')}</h3>
                <div class="caption">${esc(isEn ? 'Verifies exit IP country, DNS resolver leakage, IPv6 exposure, and browser WebRTC ICE candidates.' : 'بررسی واقعی کشور خروجی، نشت DNS، در دسترس بودن IPv6 و آدرس‌های لو رفته در WebRTC مرورگر.')}</div>
              </div>
              <button type="button" class="icon-btn" id="la-close">✕</button>
            </div>
            <div class="modal-body" style="display:flex;flex-direction:column;gap:10px">
              ${loading ? `
                <div class="v3-row-card" style="justify-content:center;padding:24px">
                  <span class="caption">${esc(isEn ? 'Running live DNS, IPv6 & WebRTC probes…' : 'در حال اجرای تست زنده DNS، IPv6 و WebRTC…')}</span>
                </div>
              ` : `
                ${errMsg ? `<div class="caption" style="color:#ef4444">${esc(errMsg)}</div>` : ''}
                <div class="v3-row-card" style="flex-direction:column;align-items:stretch;gap:4px">
                  <div style="display:flex;justify-content:space-between;align-items:center">
                    <strong>${esc(isEn ? 'Exit IP & Server Country' : 'آی‌پی و کشور واقعی خروجی')}</strong>
                    ${statusLine(audit && audit.engineRunning ? 'ok' : 'warn', audit && audit.engineRunning ? (isEn ? 'Tunnel Active' : 'تونل فعال') : (isEn ? 'Direct (Proxy Off)' : 'مستقیم (تونل خاموش)'))}
                  </div>
                  <div class="caption ltr">${tunnelIpStr ? `${esc(tunnelIpStr)}${tip && tip.country ? ` · ${esc(tip.country)}` : ''}${tip && tip.isp ? ` · ${esc(tip.isp)}` : ''}` : (isEn ? 'Could not resolve exit IP (offline or blocked).' : 'دریافت آی‌پی خروجی ناموفق بود (آفلاین یا محدود).')}</div>
                </div>

                <div class="v3-row-card" style="flex-direction:column;align-items:stretch;gap:4px">
                  <div style="display:flex;justify-content:space-between;align-items:center">
                    <strong>${esc(isEn ? 'DNS Leak Check' : 'بررسی نشت DNS')}</strong>
                    ${dns
                      ? statusLine(dns.leakDetected || dns.leaked ? 'bad' : 'ok', dns.leakDetected || dns.leaked ? (isEn ? 'Leak Detected' : 'نشت شناسایی شد') : (isEn ? 'No DNS Leak' : 'بدون نشت DNS'))
                      : statusLine('warn', isEn ? 'Unavailable' : 'نامشخص')}
                  </div>
                  <div class="caption">${dns ? esc(dns.message || dns.dnsGeo || dns.dnsIp || (isEn ? 'Queries routed safely.' : 'درخواست‌های DNS بررسی شدند.')) : esc(isEn ? 'No DNS probe result returned.' : 'نتیجه بررسی DNS دریافت نشد.')}</div>
                </div>

                <div class="v3-row-card" style="flex-direction:column;align-items:stretch;gap:4px">
                  <div style="display:flex;justify-content:space-between;align-items:center">
                    <strong>${esc(isEn ? 'IPv6 Exposure' : 'وضعیت و نشت IPv6')}</strong>
                    ${v6
                      ? statusLine(v6.leakRisk ? 'bad' : (v6.isIpv6 ? 'warn' : 'ok'), v6.leakRisk ? (isEn ? 'Leak Risk' : 'ریسک نشت IPv6') : (v6.isIpv6 ? (isEn ? 'IPv6 Active' : 'IPv6 فعال') : (isEn ? 'Safe (No IPv6 Leak)' : 'ایمن (بدون نشت IPv6)')))
                      : statusLine('warn', isEn ? 'Unavailable' : 'نامشخص')}
                  </div>
                  <div class="caption">${v6 ? esc(`${v6.ip ? `${v6.ip} · ` : ''}${v6.note || ''}`) : '—'}</div>
                </div>

                <div class="v3-row-card" style="flex-direction:column;align-items:stretch;gap:4px">
                  <div style="display:flex;justify-content:space-between;align-items:center">
                    <strong>${esc(isEn ? 'Browser WebRTC Probe' : 'بررسی WebRTC مرورگر')}</strong>
                    ${!webrtc || !webrtc.available
                      ? statusLine('warn', isEn ? 'Unavailable' : 'در دسترس نیست')
                      : (rtcMismatch
                        ? statusLine('bad', isEn ? 'IP Mismatch / Leak' : 'احتمال نشت IP واقعی')
                        : (rtcExposed.length
                          ? statusLine('warn', isEn ? 'Public IP Exposed' : 'IP عمومی نمایان است')
                          : statusLine('ok', isEn ? 'Safe / Masked' : 'ایمن / مخفی‌شده')))}
                  </div>
                  <div class="caption ltr">
                    ${!webrtc || !webrtc.available
                      ? esc(isEn ? 'WebRTC API is disabled or unsupported in this window.' : 'قابلیت WebRTC در این پنجره غیرفعال یا پشتیبانی نشده است.')
                      : (rtcExposed.length
                        ? esc(`Public: ${rtcExposed.join(', ')}${rtcMismatch ? ` (vs tunnel ${tunnelIpStr})` : ''}`)
                        : esc(webrtc.localMdns.length ? `Masked via mDNS (${webrtc.localMdns.length} local candidate)` : (isEn ? 'No public IP exposed via WebRTC ICE.' : 'هیچ IP عمومی از مسیر WebRTC لو نرفت.')))}
                  </div>
                </div>
              `}
            </div>
            <div class="modal-foot">
              <button type="button" class="btn ghost" id="la-rerun" ${loading ? 'disabled' : ''}>${esc(isEn ? 'Run Again' : 'تست مجدد')}</button>
              <div class="modal-foot-btns">
                <button type="button" class="btn primary" id="la-done">${esc(isEn ? 'Close' : 'بستن')}</button>
              </div>
            </div>
          </div>
        </div>
      `;

      mRoot.querySelector('#la-close')?.addEventListener('click', close);
      mRoot.querySelector('#la-done')?.addEventListener('click', close);
      mRoot.querySelector('#la-bg')?.addEventListener('click', (e) => { if (e.target.id === 'la-bg') close(); });
      mRoot.querySelector('#la-rerun')?.addEventListener('click', runAudit);
    };

    runAudit();
  }

  window.SayebanV35UI = {
    LAYOUT_SKINS,
    renderSkinSelectorHtml,
    bindSkinSelector,
    openSkinQuickModal,
    mountNicWidget,
    stopNicPolling,
    openDataQuotaModal,
    openFreeFeedScheduleModal,
    openWatchdogModal,
    openProfileBundleModal,
    openHourlyHistoryModal,
    openGlobalHotkeysModal,
    openLeakAuditModal,
  };
})();
