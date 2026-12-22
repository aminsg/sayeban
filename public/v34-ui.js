'use strict';

/**
 * Sayeban v3.4 Modular UI:
 *  - Unified Binary Downloads & Updates Hub (cores, sidecars, SlipNet companions, geo)
 *  - Wireshark-style Traffic Flow Monitor (filter by IP / domain / app + JSON / HAR / CSV / PCAP export)
 *  - SlipNet Studio (protocols catalog, slipnet:// import/export, real UDP DNS resolver scanner)
 *  - Comprehensive Rescue Test ("تست همه جانبه") for IP/SNI/DPI blocked proxies
 *  - Upgraded Professional Changelog Modal (timeline, stats strip, category pills, copy Markdown)
 */
(function () {
  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function lang() {
    return (window.I18N && window.I18N.getLang && window.I18N.getLang()) || 'fa';
  }

  function fmtBytes(n) {
    const b = Math.max(0, Number(n) || 0);
    if (b >= 1024 * 1024 * 1024) return `${(b / (1024 ** 3)).toFixed(2)} GB`;
    if (b >= 1024 * 1024) return `${(b / (1024 ** 2)).toFixed(1)} MB`;
    if (b >= 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${b} B`;
  }

  async function apiCall(method, url, body) {
    const res = await fetch(url, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  /* -------------------------------------------------------------------------- */
  /*  1) Binary Downloads & Updates Hub                                         */
  /* -------------------------------------------------------------------------- */
  const binState = {
    data: null,
    filter: 'all',
    loading: false,
    installing: {},
  };

  async function mountBinaries(root, { toast, checkUpdates = false } = {}) {
    if (!root) return;
    if (!binState.data || checkUpdates) {
      binState.loading = true;
      renderBinaries(root, { toast });
      try {
        binState.data = await apiCall('GET', `/api/v3/binaries${checkUpdates ? '?checkUpdates=1' : ''}`);
        if (checkUpdates && toast) {
          const u = binState.data.updatesCount || 0;
          toast(
            lang() === 'en'
              ? `Update check done (${u} update${u === 1 ? '' : 's'} available)`
              : `بررسی آپدیت انجام شد (${u} نسخه جدید موجود است)`,
            u ? 'ok' : 'info',
          );
        }
      } catch (err) {
        if (toast) toast(err.message, 'err');
      } finally {
        binState.loading = false;
      }
    }
    renderBinaries(root, { toast });
  }

  function renderBinaries(root, { toast } = {}) {
    const isEn = lang() === 'en';
    const d = binState.data;
    const catLabels = {
      all: isEn ? 'All' : 'همه',
      core: isEn ? 'Core Engines (5)' : 'هسته‌های اصلی (۵)',
      sidecar: isEn ? 'Sidecars & Anti-DPI' : 'ابزارهای جانبی و ضدسانسور',
      slipnet: isEn ? 'SlipNet Companions' : 'ابزارهای SlipNet',
      configless: isEn ? 'Config-Free VPNs' : 'VPN بدون کانفیگ',
      geo: isEn ? 'Geo Databases' : 'دیتابیس‌های Geo',
    };
    const items = (d && d.items ? d.items : []).filter((it) => binState.filter === 'all' || it.category === binState.filter);

    root.innerHTML = `
      <section class="card" style="margin-bottom:16px">
        <div class="card-head-row">
          <div>
            <h3 class="card-title">${esc(isEn ? 'Binary & Core Download Center' : 'مرکز دانلود و به‌روزرسانی باینری‌ها')}</h3>
            <p class="caption" style="margin:4px 0 0">${esc(isEn ? 'Inspect installed versions, total disk footprint, check latest GitHub releases, and download/update components from one place.' : 'وضعیت نصب، نسخه واقعی، حجم فایل‌ها و بررسی نسخه جدید از گیت‌هاب برای تمام هسته‌ها و ابزارهای داخلی.')}</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn primary small" id="bin-download-all" ${binState.loading || binState.bulkBusy ? 'disabled' : ''}>${esc(binState.bulkBusy ? (binState.bulkLabel || (isEn ? 'Installing…' : 'در حال نصب…')) : (isEn ? 'Download All Missing' : 'دانلود همه نصب‌نشده‌ها'))}</button>
            <button type="button" class="btn ghost small" id="bin-check-updates" ${binState.loading || binState.bulkBusy ? 'disabled' : ''}>${esc(binState.loading ? (isEn ? 'Checking…' : 'در حال بررسی…') : (isEn ? 'Check Updates' : 'بررسی نسخه جدید'))}</button>
            <button type="button" class="btn ghost small" id="bin-refresh" ${binState.loading || binState.bulkBusy ? 'disabled' : ''}>${esc(isEn ? 'Refresh' : 'تازه‌سازی')}</button>
          </div>
        </div>
        ${d ? `
          <div class="kpi-strip" style="margin-top:12px">
            <div class="kpi-tile"><span class="kpi-label">${esc(isEn ? 'Installed' : 'نصب‌شده')}</span><strong class="kpi-val ltr">${d.installedCount} / ${d.total}</strong></div>
            <div class="kpi-tile"><span class="kpi-label">${esc(isEn ? 'Updates' : 'آپدیت موجود')}</span><strong class="kpi-val ltr">${d.updatesCount || 0}</strong></div>
            <div class="kpi-tile"><span class="kpi-label">${esc(isEn ? 'Disk Size' : 'حجم کل باینری‌ها')}</span><strong class="kpi-val ltr">${esc(fmtBytes(d.totalBytes))}</strong></div>
            <div class="kpi-tile"><span class="kpi-label">${esc(isEn ? 'Platform' : 'پلتفرم')}</span><strong class="kpi-val ltr">${esc(d.platform)}</strong></div>
          </div>
        ` : ''}
        <div class="v34-subtabs" style="margin-top:14px">
          ${Object.entries(catLabels).map(([k, lbl]) => `
            <button type="button" class="seg-pill-btn ${binState.filter === k ? 'is-active' : ''}" data-bin-cat="${k}">${esc(lbl)}</button>
          `).join('')}
        </div>
      </section>

      <div class="v34-bin-grid">
        ${items.map((it) => {
          const busy = Boolean(binState.installing[it.id]);
          const badgeCls = it.updateAvailable ? 'v3-badge is-warn' : (it.installed ? 'v3-badge is-ok' : 'v3-badge is-info');
          const badgeTxt = it.updateAvailable
            ? (isEn ? 'Update Ready' : 'آپدیت موجود')
            : (it.installed ? (isEn ? 'Installed' : 'نصب‌شده') : (isEn ? 'Not Installed' : 'نصب نشده'));
          return `
            <article class="card v34-bin-card">
              <div class="card-head-row" style="gap:8px;align-items:flex-start">
                <div>
                  <strong class="ltr">${esc(it.label)}</strong>
                  <div class="caption">${esc(isEn ? it.category.toUpperCase() : it.labelFa)}</div>
                </div>
                <span class="${badgeCls}">${esc(badgeTxt)}</span>
              </div>
              <p class="caption" style="margin:6px 0 10px;line-height:1.55">${esc(it.descFa || '')}</p>
              <div class="v34-bin-meta ltr">
                <span>${esc(isEn ? 'Version' : 'نسخه')}: <b>${esc(it.version || '—')}</b></span>
                ${it.latestTag ? `<span>${esc(isEn ? 'Latest' : 'جدیدترین')}: <b>${esc(it.latestTag)}</b></span>` : ''}
                <span>${esc(isEn ? 'Size' : 'حجم')}: <b>${esc(it.installed ? fmtBytes(it.sizeBytes) : '—')}</b></span>
                ${it.sha256 ? `<span title="SHA-256">SHA: <b>${esc(it.sha256)}…</b></span>` : ''}
              </div>
              ${it.checkError ? `<div class="caption" style="color:var(--amber);margin-top:6px">${esc(it.checkError)}</div>` : ''}
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
                <button type="button" class="btn ${it.installed ? 'ghost' : 'primary'} small" data-bin-install="${esc(it.id)}" ${busy ? 'disabled' : ''}>
                  ${esc(busy ? (isEn ? 'Installing…' : 'در حال دانلود…') : (it.installed ? (isEn ? 'Reinstall / Update' : 'به‌روزرسانی / نصب مجدد') : (isEn ? 'Download & Install' : 'دانلود و نصب')))}
                </button>
                ${it.hasBackup ? `
                  <button type="button" class="btn ghost small" data-bin-rollback="${esc(it.id)}" ${busy ? 'disabled' : ''} title="${esc(it.backupVersion ? `v${it.backupVersion}` : (isEn ? 'Restore previous backup' : 'بازگردانی نسخه قبلی'))}">
                    ${esc(isEn ? 'Rollback' : 'بازگردانی نسخه قبل')}
                  </button>
                ` : ''}
                <a class="btn ghost small" href="${esc(it.releaseUrl)}" target="_blank" rel="noopener noreferrer">${esc(isEn ? 'Releases' : 'صفحه انتشار')}</a>
              </div>
            </article>
          `;
        }).join('') || `<div class="card"><p class="caption">${esc(binState.loading ? (isEn ? 'Scanning binaries…' : 'در حال بررسی فایل‌های باینری…') : (isEn ? 'No items in this category.' : 'موردی در این دسته وجود ندارد.'))}</p></div>`}
      </div>
    `;

    root.querySelector('#bin-download-all')?.addEventListener('click', async () => {
      const targets = (binState.data && binState.data.items ? binState.data.items : [])
        .filter((it) => !it.installed || it.updateAvailable);
      if (!targets.length) {
        if (toast) toast(isEn ? 'All binaries are already installed!' : 'تمام باینری‌ها قبلاً نصب شده‌اند.', 'info');
        return;
      }
      binState.bulkBusy = true;
      let okCnt = 0;
      let failCnt = 0;
      for (let i = 0; i < targets.length; i += 1) {
        const it = targets[i];
        binState.installing[it.id] = true;
        binState.bulkLabel = isEn ? `Installing ${i + 1}/${targets.length} (${it.id})` : `نصب ${i + 1} از ${targets.length} (${it.id})`;
        renderBinaries(root, { toast });
        try {
          const expectedSha256 = (it.latestAssetSha256 && it.latestAssetSha256.startsWith('sha256:')) ? it.latestAssetSha256 : '';
          await apiCall('POST', `/api/v3/binaries/${encodeURIComponent(it.id)}/install`, { expectedSha256 });
          okCnt += 1;
        } catch {
          failCnt += 1;
        } finally {
          binState.installing[it.id] = false;
        }
      }
      binState.bulkBusy = false;
      binState.bulkLabel = '';
      if (toast) {
        toast(
          isEn
            ? `Batch install finished: ${okCnt} succeeded, ${failCnt} failed`
            : `نصب گروهی پایان یافت: ${okCnt} موفق${failCnt ? `، ${failCnt} ناموفق` : ''}`,
          okCnt > 0 ? 'ok' : 'err',
        );
      }
      binState.data = null;
      await mountBinaries(root, { toast, checkUpdates: false });
    });
    root.querySelector('#bin-check-updates')?.addEventListener('click', () => mountBinaries(root, { toast, checkUpdates: true }));
    root.querySelector('#bin-refresh')?.addEventListener('click', () => { binState.data = null; mountBinaries(root, { toast, checkUpdates: false }); });
    root.querySelectorAll('[data-bin-cat]').forEach((b) => b.addEventListener('click', () => {
      binState.filter = b.dataset.binCat;
      renderBinaries(root, { toast });
    }));
    root.querySelectorAll('[data-bin-rollback]').forEach((b) => b.addEventListener('click', async () => {
      const id = b.dataset.binRollback;
      binState.installing[id] = true;
      renderBinaries(root, { toast });
      try {
        await apiCall('POST', `/api/v3/binaries/${encodeURIComponent(id)}/rollback`, {});
        if (toast) toast(isEn ? `Rolled back ${id} to previous version` : `نسخه قبلی ${id} بازگردانی شد`, 'ok');
        binState.data = null;
        await mountBinaries(root, { toast, checkUpdates: false });
      } catch (err) {
        if (toast) toast(err.message, 'err');
      } finally {
        binState.installing[id] = false;
        renderBinaries(root, { toast });
      }
    }));
    root.querySelectorAll('[data-bin-install]').forEach((b) => b.addEventListener('click', async () => {
      const id = b.dataset.binInstall;
      const curItem = (binState.data && binState.data.items || []).find((x) => x.id === id);
      const expectedSha256 = (curItem && curItem.latestAssetSha256 && curItem.latestAssetSha256.startsWith('sha256:'))
        ? curItem.latestAssetSha256
        : '';
      binState.installing[id] = true;
      renderBinaries(root, { toast });
      try {
        const res = await apiCall('POST', `/api/v3/binaries/${encodeURIComponent(id)}/install`, { expectedSha256 });
        if (res.manualRelease && res.info) {
          if (toast) toast(isEn ? `Release resolved: ${res.info.latestTag || res.info.releaseUrl}` : `نسخه پیدا شد: ${res.info.latestTag || 'از لینک انتشار دانلود کنید'}`, 'info');
          if (res.info.releaseUrl) window.open(res.info.releaseUrl, '_blank', 'noopener');
        } else {
          if (toast) {
            const extra = res.backupCreated ? (isEn ? ' (backup saved)' : ' (بکاپ نسخه قبل ذخیره شد)') : '';
            toast((isEn ? `${id} installed/updated` : `${id} با موفقیت دانلود و نصب شد`) + extra, 'ok');
          }
          binState.data = null;
          await mountBinaries(root, { toast, checkUpdates: false });
        }
      } catch (err) {
        if (toast) toast(err.message, 'err');
      } finally {
        binState.installing[id] = false;
        renderBinaries(root, { toast });
      }
    }));
  }

  /* -------------------------------------------------------------------------- */
  /*  2) Wireshark-style Traffic Flow Monitor & PCAP/HAR/CSV/JSON Export        */
  /* -------------------------------------------------------------------------- */
  const monState = {
    ip: '',
    domain: '',
    app: '',
    proto: '',
    route: '',
    status: '',
    enabled: false,
    paused: true,
    items: [],
    apps: [],
    total: 0,
    matched: 0,
  };

  function buildMonitorQuery() {
    const p = new URLSearchParams();
    if (monState.ip.trim()) p.set('ip', monState.ip.trim());
    if (monState.domain.trim()) p.set('domain', monState.domain.trim());
    if (monState.app.trim()) p.set('app', monState.app.trim());
    if (monState.proto) p.set('proto', monState.proto);
    if (monState.route) p.set('route', monState.route);
    if (monState.status) p.set('status', monState.status);
    return p.toString();
  }

  async function mountMonitor(root, { toast } = {}) {
    if (!root) return;
    try {
      const qs = buildMonitorQuery();
      const res = await apiCall('GET', `/api/v3/traffic/flows${qs ? `?${qs}` : ''}`);
      monState.enabled = Boolean(res.enabled);
      if (monState.enabled && !monState.paused) {
        monState.items = res.items || [];
        monState.apps = res.apps || [];
        monState.total = res.total || 0;
        monState.matched = res.matched || 0;
      } else if (!monState.enabled) {
        monState.items = [];
        monState.apps = [];
        monState.total = 0;
        monState.matched = 0;
        monState.paused = true;
      }
    } catch (err) {
      if (toast) toast(err.message, 'err');
    }
    renderMonitor(root, { toast });
  }

  function triggerExport(format) {
    const qs = buildMonitorQuery();
    const url = `/api/v3/traffic/export?format=${encodeURIComponent(format)}${qs ? `&${qs}` : ''}`;
    const a = document.createElement('a');
    a.href = url;
    a.download = '';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function renderMonitor(root, { toast } = {}) {
    const isEn = lang() === 'en';
    root.innerHTML = `
      <section class="card" style="margin-bottom:14px">
        <div class="card-head-row" style="flex-wrap:wrap;gap:10px">
          <div>
            <h3 class="card-title">${esc(isEn ? 'Traffic Monitor & Packet-Style Flow Export' : 'مانیتور ترافیک (فیلتر IP / دامنه / برنامه و خروجی Wireshark)')}</h3>
            <p class="caption" style="margin:4px 0 0">${esc(isEn ? 'Disabled by default to save CPU & RAM. Enable when inspecting live flows or exporting PCAP/HAR/CSV/JSON.' : 'برای کاهش مصرف CPU و حافظه به‌صورت پیش‌فرض خاموش است. فقط زمان بررسی زنده درخواست‌ها یا خروجی PCAP/HAR آن را روشن کنید.')}</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <button type="button" class="btn ${monState.enabled ? 'danger-ghost' : 'primary'} small" id="mon-toggle-power">${esc(monState.enabled ? (isEn ? 'Disable Monitor' : 'خاموش کردن پایشگر') : (isEn ? 'Enable Monitor' : 'روشن کردن پایشگر'))}</button>
            <button type="button" class="btn ghost small" id="mon-refresh" ${monState.enabled ? '' : 'disabled'}>${esc(isEn ? 'Refresh' : 'تازه‌سازی')}</button>
            <button type="button" class="btn ghost small" id="mon-pause" ${monState.enabled ? '' : 'disabled'}>${esc(monState.paused ? (isEn ? 'Resume' : 'ادامه پایش') : (isEn ? 'Pause' : 'توقف موقت'))}</button>
            <button type="button" class="btn danger-ghost small" id="mon-clear" ${monState.enabled ? '' : 'disabled'}>${esc(isEn ? 'Clear' : 'پاک کردن')}</button>
          </div>
        </div>
        ${!monState.enabled ? `<div class="caption" style="margin-top:10px;padding:10px 12px;border-radius:10px;background:rgba(245,158,11,0.1);border:1px solid rgba(245,158,11,0.28)">${esc(isEn ? 'Traffic Monitor is OFF to keep Sayeban fast and lightweight. Click "Enable Monitor" above when needed.' : 'پایشگر ترافیک خاموش است تا سرعت برنامه بالا و مصرف منابع کم بماند. هر زمان نیاز داشتید دکمه «روشن کردن پایشگر» را بزنید.')}</div>` : ''}

        <div class="v34-filter-grid" style="margin-top:12px">
          <input class="input ltr" id="mon-ip" value="${esc(monState.ip)}" placeholder="${esc(isEn ? 'Filter IP (e.g. 1.1.1.1)' : 'فیلتر IP (مثلاً 1.1.1.1)')}">
          <input class="input ltr" id="mon-domain" value="${esc(monState.domain)}" placeholder="${esc(isEn ? 'Filter Domain (e.g. google.com)' : 'فیلتر دامنه (مثلاً youtube.com)')}">
          <select class="input select-compact" id="mon-app">
            <option value="">${esc(isEn ? 'All Apps' : 'همه برنامه‌ها')}</option>
            ${monState.apps.map((a) => `<option value="${esc(a)}" ${monState.app === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}
          </select>
          <select class="input select-compact" id="mon-proto">
            <option value="">${esc(isEn ? 'All Protocols' : 'TCP / UDP')}</option>
            <option value="tcp" ${monState.proto === 'tcp' ? 'selected' : ''}>TCP</option>
            <option value="udp" ${monState.proto === 'udp' ? 'selected' : ''}>UDP</option>
          </select>
          <select class="input select-compact" id="mon-route">
            <option value="">${esc(isEn ? 'All Routes' : 'همه مسیرها')}</option>
            <option value="proxy" ${monState.route === 'proxy' ? 'selected' : ''}>Proxy</option>
            <option value="direct" ${monState.route === 'direct' ? 'selected' : ''}>Direct</option>
            <option value="block" ${monState.route === 'block' ? 'selected' : ''}>Block</option>
          </select>
          <button type="button" class="btn primary small" id="mon-apply">${esc(isEn ? 'Apply Filter' : 'اعمال فیلتر')}</button>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px">
          <span class="caption">${esc(isEn ? `Showing ${monState.items.length} (${monState.matched} matched of ${monState.total})` : `نمایش ${monState.items.length} رکورد (${monState.matched} مطابق از کل ${monState.total})`)}</span>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn primary small" data-mon-export="pcap">${esc(isEn ? 'Export PCAP (Wireshark)' : 'خروجی PCAP (Wireshark)')}</button>
            <button type="button" class="btn ghost small" data-mon-export="har">HAR</button>
            <button type="button" class="btn ghost small" data-mon-export="csv">CSV</button>
            <button type="button" class="btn ghost small" data-mon-export="json">JSON</button>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="table-wrap">
          <table class="log-table">
            <thead>
              <tr>
                <th>${esc(isEn ? 'Time' : 'زمان')}</th>
                <th>${esc(isEn ? 'App' : 'برنامه')}</th>
                <th>${esc(isEn ? 'Destination' : 'دامنه / مقصد')}</th>
                <th>${esc(isEn ? 'IP:Port' : 'IP:پورت')}</th>
                <th>${esc(isEn ? 'Proto' : 'پروتکل')}</th>
                <th>${esc(isEn ? 'Route' : 'مسیر')}</th>
                <th>${esc(isEn ? 'Volume' : 'حجم')}</th>
                <th>${esc(isEn ? 'Quick Rule' : 'قانون سریع')}</th>
                <th>${esc(isEn ? 'Status' : 'وضعیت')}</th>
              </tr>
            </thead>
            <tbody>
              ${monState.items.map((f) => {
                const domVal = f.host || f.domain || f.destination || '';
                const appVal = f.app || f.process || '';
                const dstStr = `${f.dstIp || f.ip || '—'}${f.port ? `:${f.port}` : ''}`;
                const srcStr = f.srcIp ? `${f.srcIp}${f.srcPort ? `:${f.srcPort}` : ''}` : '';
                return `
                <tr>
                  <td class="ltr">${esc(new Date(f.ts || f.time || Date.now()).toLocaleTimeString(isEn ? 'en-US' : 'fa-IR'))}</td>
                  <td class="ltr">${esc(appVal || '—')}</td>
                  <td class="ltr">${esc(domVal || '—')}</td>
                  <td class="ltr" title="${esc(srcStr ? `src ${srcStr}` : '')}">${esc(dstStr)}${srcStr ? `<div class="caption">${esc(srcStr)}</div>` : ''}</td>
                  <td class="ltr">${esc(String(f.proto || f.network || 'tcp').toUpperCase())}</td>
                  <td><span class="proto-tag">${esc(f.routeLabel || f.route || 'proxy')}</span></td>
                  <td class="ltr">${esc(fmtBytes((Number(f.up) || 0) + (Number(f.down) || 0)))}</td>
                  <td>
                    <div class="v34-qrule-btns">
                      ${domVal && domVal !== 'نامشخص' ? `
                        <button type="button" class="v34-qrule is-proxy" data-qr-type="domain" data-qr-val="${esc(domVal)}" data-qr-act="proxy" title="${esc(isEn ? 'Proxy domain' : 'پروکسی دامنه')}">P</button>
                        <button type="button" class="v34-qrule is-direct" data-qr-type="domain" data-qr-val="${esc(domVal)}" data-qr-act="direct" title="${esc(isEn ? 'Direct domain' : 'مستقیم دامنه')}">D</button>
                        <button type="button" class="v34-qrule is-block" data-qr-type="domain" data-qr-val="${esc(domVal)}" data-qr-act="block" title="${esc(isEn ? 'Block domain' : 'مسدود دامنه')}">B</button>
                      ` : (appVal ? `
                        <button type="button" class="v34-qrule is-proxy" data-qr-type="app" data-qr-val="${esc(appVal)}" data-qr-act="proxy" title="${esc(isEn ? 'Proxy app' : 'پروکسی برنامه')}">P</button>
                        <button type="button" class="v34-qrule is-direct" data-qr-type="app" data-qr-val="${esc(appVal)}" data-qr-act="direct" title="${esc(isEn ? 'Direct app' : 'مستقیم برنامه')}">D</button>
                        <button type="button" class="v34-qrule is-block" data-qr-type="app" data-qr-val="${esc(appVal)}" data-qr-act="block" title="${esc(isEn ? 'Block app' : 'مسدود برنامه')}">B</button>
                      ` : '—')}
                      ${f.id && String(f.status || 'active').toLowerCase() === 'active' ? `
                        <button type="button" class="v34-qrule is-block" data-kill-conn="${esc(f.id)}" title="${esc(isEn ? 'Kill active connection' : 'قطع آنی اتصال زنده')}">×</button>
                      ` : ''}
                    </div>
                  </td>
                  <td>${esc(f.status || 'active')}</td>
                </tr>`;
              }).join('') || `<tr><td colspan="9" style="text-align:center;padding:22px" class="caption">${esc(isEn ? 'No matching traffic flows captured yet.' : 'هنوز درخواستی مطابق فیلتر ثبت نشده است.')}</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>
    `;

    const applyFilter = () => {
      monState.ip = root.querySelector('#mon-ip')?.value || '';
      monState.domain = root.querySelector('#mon-domain')?.value || '';
      monState.app = root.querySelector('#mon-app')?.value || '';
      monState.proto = root.querySelector('#mon-proto')?.value || '';
      monState.route = root.querySelector('#mon-route')?.value || '';
      mountMonitor(root, { toast });
    };
    root.querySelector('#mon-apply')?.addEventListener('click', applyFilter);
    root.querySelector('#mon-toggle-power')?.addEventListener('click', async () => {
      const next = !monState.enabled;
      try {
        const res = await apiCall('POST', '/api/v3/traffic/toggle', { enabled: next });
        monState.enabled = Boolean(res.enabled);
        monState.paused = !monState.enabled;
        if (!monState.enabled) {
          monState.items = [];
          monState.apps = [];
          monState.total = 0;
          monState.matched = 0;
        }
        if (toast) {
          toast(
            monState.enabled
              ? (isEn ? 'Traffic Monitor enabled' : 'پایشگر ترافیک روشن شد')
              : (isEn ? 'Traffic Monitor disabled (low resource usage)' : 'پایشگر ترافیک خاموش شد (مصرف منابع کم)'),
            monState.enabled ? 'ok' : 'info'
          );
        }
        mountMonitor(root, { toast });
      } catch (err) {
        if (toast) toast(err.message, 'err');
      }
    });
    root.querySelector('#mon-refresh')?.addEventListener('click', () => mountMonitor(root, { toast }));
    root.querySelector('#mon-pause')?.addEventListener('click', () => { monState.paused = !monState.paused; renderMonitor(root, { toast }); });
    root.querySelector('#mon-clear')?.addEventListener('click', async () => {
      await apiCall('POST', '/api/v3/traffic/clear', {});
      monState.items = []; monState.total = 0; monState.matched = 0;
      renderMonitor(root, { toast });
    });
    root.querySelectorAll('[data-mon-export]').forEach((b) => b.addEventListener('click', () => {
      triggerExport(b.dataset.monExport);
      if (toast) toast(isEn ? `Exporting ${b.dataset.monExport.toUpperCase()}…` : `در حال ذخیره خروجی ${b.dataset.monExport.toUpperCase()}…`, 'ok');
    }));
    root.querySelectorAll('[data-qr-act]').forEach((b) => b.addEventListener('click', async () => {
      const targetType = b.dataset.qrType;
      const value = b.dataset.qrVal;
      const action = b.dataset.qrAct;
      try {
        const res = await apiCall('POST', '/api/v3/traffic/quick-rule', { targetType, value, action });
        const extra = res.killed ? (isEn ? ` (${res.killed} closed)` : ` (${res.killed} اتصال قطع شد)`) : '';
        if (toast) toast((isEn ? `Rule saved: ${value} → ${action.toUpperCase()}` : `قانون ثبت شد: ${value} ← ${action.toUpperCase()}`) + extra, 'ok');
        if (res.killed) mountMonitor(root, { toast });
      } catch (err) {
        if (toast) toast(err.message, 'err');
      }
    }));
    root.querySelectorAll('[data-kill-conn]').forEach((b) => b.addEventListener('click', async () => {
      const id = b.dataset.killConn;
      try {
        await apiCall('POST', '/api/v3/traffic/kill', { id });
        if (toast) toast(isEn ? 'Connection closed' : 'اتصال زنده قطع شد', 'ok');
        mountMonitor(root, { toast });
      } catch (err) {
        if (toast) toast(err.message, 'err');
      }
    }));
  }

  /* -------------------------------------------------------------------------- */
  /*  3) SlipNet Studio Modal (Protocols, slipnet:// Import/Export, DNS Scanner)*/
  /* -------------------------------------------------------------------------- */
  async function openSlipnetModal({ toast, onImported } = {}) {
    const mRoot = document.getElementById('modal-root');
    if (!mRoot) return;
    const isEn = lang() === 'en';
    mRoot.hidden = false;
    let catalog = [];
    let runners = {};
    let scanRes = null;
    let uriInput = '';
    let customDns = '1.1.1.1, 8.8.8.8, 9.9.9.9, 208.67.222.222, 94.140.14.14';
    let scanning = false;
    let runnerBusy = {};
    let runnerForm = { domain: '', pubkey: '', resolver: '1.1.1.1:53', proxyUrl: '' };

    try {
      const [cRes, rRes] = await Promise.all([
        apiCall('GET', '/api/v3/slipnet/catalog').catch(() => ({ protocols: [] })),
        apiCall('GET', '/api/v3/slipnet/runners').catch(() => ({ runners: {} })),
      ]);
      catalog = cRes.protocols || [];
      runners = rRes.runners || {};
    } catch {}

    const close = () => { mRoot.hidden = true; mRoot.innerHTML = ''; };
    const draw = () => {
      const runnerList = Object.values(runners);
      mRoot.innerHTML = `
        <div class="modal-backdrop" id="slp-bg">
          <div class="modal-card" style="max-width:780px">
            <div class="modal-head">
              <h3>${esc(isEn ? 'SlipNet Studio' : 'مجموعه ابزارهای SlipNet')}</h3>
              <button type="button" class="icon-btn" id="slp-close">✕</button>
            </div>
            <div class="modal-body" style="max-height:74vh;overflow-y:auto;display:flex;flex-direction:column;gap:12px">
              <div class="v34-chip-strip">
                ${catalog.map((p) => {
                  const desc = isEn ? p.descEn : p.descFa;
                  return `<span class="v34-tip-chip" tabindex="0" title="${esc(desc)}">
                    <strong class="ltr">${esc(p.name)}</strong>
                    <span class="v34-tip-pop">${esc(desc)}<br><small class="ltr">${esc(p.transport)}</small></span>
                  </span>`;
                }).join('')}
              </div>

              <div class="card" style="padding:12px">
                <h4 class="card-title" style="margin:0 0 8px">${esc(isEn ? 'Import slipnet:// URI' : 'ورود لینک slipnet://')}</h4>
                <div style="display:flex;gap:8px;flex-wrap:wrap">
                  <input class="input ltr" id="slp-uri" style="flex:1;min-width:220px" value="${esc(uriInput)}" placeholder="slipnet://dnstt@example.com:53?resolver=1.1.1.1:53&pubkey=...">
                  <button type="button" class="btn primary small" id="slp-import">${esc(isEn ? 'Import & Save' : 'افزودن به سرورها')}</button>
                </div>
              </div>

              <div class="card" style="padding:12px">
                <h4 class="card-title" style="margin:0 0 8px">${esc(isEn ? 'Built-in UDP DNS Resolver Scanner' : 'اسکنر داخلی DNS (مناسب DNSTT / NoizDNS / Slipstream)')}</h4>
                <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">
                  <input class="input ltr" id="slp-dns-list" style="flex:1;min-width:220px" value="${esc(customDns)}" placeholder="1.1.1.1, 8.8.8.8, 9.9.9.9">
                  <button type="button" class="btn primary small" id="slp-dns-scan" ${scanning ? 'disabled' : ''}>${esc(scanning ? (isEn ? 'Scanning…' : 'در حال اسکن…') : (isEn ? 'Scan Resolvers' : 'شروع اسکن DNS'))}</button>
                </div>
                ${scanRes ? `
                  <div class="caption" style="margin-bottom:8px">${esc(isEn ? `Working: ${scanRes.working}/${scanRes.tested} · Tunnel-ready: ${scanRes.tunnelReady}` : `سالم: ${scanRes.working} از ${scanRes.tested} · مناسب تونل: ${scanRes.tunnelReady}`)}</div>
                  <div class="node-list">
                    ${(scanRes.results || []).map((r) => `
                      <div class="node-row" style="padding:6px 10px">
                        <span class="ltr"><strong>${esc(r.ip)}</strong> <span class="caption">${esc(r.label || '')}</span></span>
                        <div style="display:flex;gap:6px;align-items:center">
                          ${r.poisoned ? `<span class="badge-danger">Poisoned</span>` : ''}
                          ${r.tunnelReady ? `<span class="badge-ok">Tunnel OK</span>` : ''}
                          <span class="ping-badge ${r.ok ? 'is-good' : 'is-bad'} ltr">${r.ok ? `${r.rttMs} ms` : (r.error || 'fail')}</span>
                        </div>
                      </div>
                    `).join('')}
                  </div>
                ` : ''}
              </div>

              ${runnerList.length ? `
                <div class="card" style="padding:12px">
                  <h4 class="card-title" style="margin:0 0 8px">${esc(isEn ? 'Live SlipNet Binary Runners (Supervised)' : 'اجرای زنده باینری‌های SlipNet (تحت ProcessSupervisor)')}</h4>
                  <div class="v34-filter-grid" style="margin-bottom:10px">
                    <input class="input ltr" id="slp-r-domain" value="${esc(runnerForm.domain)}" placeholder="Domain (e.g. t.example.com)">
                    <input class="input ltr" id="slp-r-pubkey" value="${esc(runnerForm.pubkey)}" placeholder="Pubkey (NoizDNS)">
                    <input class="input ltr" id="slp-r-resolver" value="${esc(runnerForm.resolver)}" placeholder="Resolver (1.1.1.1:53)">
                    <input class="input ltr" id="slp-r-proxy" value="${esc(runnerForm.proxyUrl)}" placeholder="https://user:pass@host (Naive)">
                  </div>
                  <div class="v3-stack">
                    ${runnerList.map((rn) => {
                      const isRun = rn.status === 'running';
                      const busy = Boolean(runnerBusy[rn.id]);
                      return `
                        <div class="v3-row-card" style="padding:8px 10px">
                          <div>
                            <strong class="ltr">${esc(rn.label)}</strong>
                            <span class="v3-badge ${isRun ? 'is-ok' : (rn.installed ? 'is-info' : 'is-warn')}" style="margin-inline-start:6px">${esc(isRun ? `:${rn.socksPort}` : (rn.installed ? (isEn ? 'Ready' : 'نصب‌شده') : (isEn ? 'Not Installed' : 'نصب نشده')))}</span>
                            ${rn.error ? `<div class="caption" style="color:var(--amber)">${esc(rn.error)}</div>` : ''}
                          </div>
                          ${isRun
                            ? `<button type="button" class="btn danger-ghost small" data-slp-stop="${esc(rn.id)}" ${busy ? 'disabled' : ''}>${esc(isEn ? 'Stop' : 'توقف')}</button>`
                            : `<button type="button" class="btn ghost small" data-slp-start="${esc(rn.id)}" ${(!rn.installed || busy) ? 'disabled' : ''}>${esc(isEn ? 'Start' : 'اجرا')}</button>`}
                        </div>`;
                    }).join('')}
                  </div>
                </div>
              ` : ''}
            </div>
            <div class="modal-foot">
              <button type="button" class="btn ghost small" id="slp-ok">${esc(isEn ? 'Close' : 'بستن')}</button>
            </div>
          </div>
        </div>
      `;
      mRoot.querySelector('#slp-close')?.addEventListener('click', close);
      mRoot.querySelector('#slp-ok')?.addEventListener('click', close);
      mRoot.querySelector('#slp-bg')?.addEventListener('click', (e) => { if (e.target.id === 'slp-bg') close(); });
      mRoot.querySelector('#slp-uri')?.addEventListener('input', (e) => { uriInput = e.target.value; });
      mRoot.querySelector('#slp-dns-list')?.addEventListener('input', (e) => { customDns = e.target.value; });
      mRoot.querySelector('#slp-r-domain')?.addEventListener('input', (e) => { runnerForm.domain = e.target.value; });
      mRoot.querySelector('#slp-r-pubkey')?.addEventListener('input', (e) => { runnerForm.pubkey = e.target.value; });
      mRoot.querySelector('#slp-r-resolver')?.addEventListener('input', (e) => { runnerForm.resolver = e.target.value; });
      mRoot.querySelector('#slp-r-proxy')?.addEventListener('input', (e) => { runnerForm.proxyUrl = e.target.value; });
      mRoot.querySelector('#slp-import')?.addEventListener('click', async () => {
        try {
          const r = await apiCall('POST', '/api/v3/slipnet/import', { uri: uriInput, save: true });
          if (toast) toast(isEn ? `Imported ${r.added} SlipNet config` : `${r.added} کانفیگ SlipNet اضافه شد`, 'ok');
          uriInput = '';
          if (onImported) onImported();
          draw();
        } catch (err) {
          if (toast) toast(err.message, 'err');
        }
      });
      mRoot.querySelector('#slp-dns-scan')?.addEventListener('click', async () => {
        scanning = true; draw();
        try {
          scanRes = await apiCall('POST', '/api/v3/slipnet/dns-scan', { resolvers: customDns, domain: 'cloudflare.com' });
        } catch (err) {
          if (toast) toast(err.message, 'err');
        } finally {
          scanning = false; draw();
        }
      });
      mRoot.querySelectorAll('[data-slp-start]').forEach((b) => b.addEventListener('click', async () => {
        const id = b.dataset.slpStart;
        runnerBusy[id] = true; draw();
        try {
          const res = await apiCall('POST', `/api/v3/slipnet/runners/${encodeURIComponent(id)}/start`, { ...runnerForm, autoWire: true });
          runners = res.runners || runners;
          const wireTxt = res.wiredNodeId ? (isEn ? ' · Local SOCKS node added' : ' · نود محلی SOCKS خودکار ساخته شد') : '';
          if (toast) toast((isEn ? `${id} running on 127.0.0.1:${res.runner.socksPort}` : `${id} روی پورت ${res.runner.socksPort} اجرا شد`) + wireTxt, 'ok');
          if (onImported) onImported();
        } catch (err) {
          if (toast) toast(err.message, 'err');
        } finally {
          runnerBusy[id] = false; draw();
        }
      }));
      mRoot.querySelectorAll('[data-slp-stop]').forEach((b) => b.addEventListener('click', async () => {
        const id = b.dataset.slpStop;
        runnerBusy[id] = true; draw();
        try {
          const res = await apiCall('POST', `/api/v3/slipnet/runners/${encodeURIComponent(id)}/stop`, {});
          runners = res.runners || runners;
        } catch (err) {
          if (toast) toast(err.message, 'err');
        } finally {
          runnerBusy[id] = false; draw();
        }
      }));
    };
    draw();
  }

  /* -------------------------------------------------------------------------- */
  /*  4) Comprehensive Rescue Test Modal ("تست همه جانبه")                      */
  /* -------------------------------------------------------------------------- */
  async function openRescueModal({ nodeId, toast, onAction } = {}) {
    const mRoot = document.getElementById('modal-root');
    if (!mRoot) return;
    const isEn = lang() === 'en';
    mRoot.hidden = false;
    mRoot.innerHTML = `<div class="modal-backdrop"><div class="modal-card"><div class="modal-body">${esc(isEn ? 'Running comprehensive rescue diagnostics…' : 'در حال اجرای تست همه‌جانبه اتصال و بررسی فیلترینگ IP/SNI/DNS…')}</div></div></div>`;
    const close = () => { mRoot.hidden = true; mRoot.innerHTML = ''; };
    try {
      const report = await apiCall('POST', '/api/v3/rescue-test', { nodeId });
      mRoot.innerHTML = `
        <div class="modal-backdrop" id="rsc-bg">
          <div class="modal-card" style="max-width:680px">
            <div class="modal-head">
              <h3>${esc(isEn ? 'Comprehensive Rescue Test' : 'تست همه‌جانبه و نجات اتصال')}</h3>
              <button type="button" class="icon-btn" id="rsc-close">✕</button>
            </div>
            <div class="modal-body" style="max-height:70vh;overflow-y:auto;display:flex;flex-direction:column;gap:12px">
              <div class="v3-callout ${report.verdict === 'direct_ok' ? 'is-ok' : 'is-warn'}">
                <strong class="ltr">${esc(report.host)}:${esc(report.port)} — ${esc(report.verdict)}</strong>
                <div style="margin-top:4px">${esc(isEn ? report.summaryEn : report.summaryFa)}</div>
              </div>
              <div class="node-list">
                ${(report.steps || []).map((s) => `
                  <div class="node-row" style="padding:8px 12px">
                    <span>${esc(isEn ? s.labelEn : s.labelFa)}</span>
                    <span class="ping-badge ${s.ok ? 'is-good' : 'is-bad'} ltr">${esc(s.detail || (s.ok ? 'OK' : 'FAIL'))}</span>
                  </div>
                `).join('')}
              </div>
              ${(report.actions || []).length ? `
                <div>
                  <div class="section-heading" style="margin:6px 0">${esc(isEn ? 'Recommended Rescue Actions' : 'راهکارهای پیشنهادی برای برقراری اتصال')}</div>
                  <div class="v3-stack">
                    ${report.actions.map((a, idx) => `
                      <div class="v3-row-card">
                        <div>
                          <strong>${esc(isEn ? a.labelEn : a.labelFa)}</strong>
                          <div class="caption">${esc(a.reasonFa || '')}</div>
                        </div>
                        <button type="button" class="btn primary small" data-rsc-act="${idx}">${esc(isEn ? 'Apply' : 'اعمال')}</button>
                      </div>
                    `).join('')}
                  </div>
                </div>
              ` : ''}
            </div>
            <div class="modal-foot">
              <button type="button" class="btn ghost small" id="rsc-ok">${esc(isEn ? 'Close' : 'بستن')}</button>
            </div>
          </div>
        </div>
      `;
      mRoot.querySelector('#rsc-close')?.addEventListener('click', close);
      mRoot.querySelector('#rsc-ok')?.addEventListener('click', close);
      mRoot.querySelector('#rsc-bg')?.addEventListener('click', (e) => { if (e.target.id === 'rsc-bg') close(); });
      mRoot.querySelectorAll('[data-rsc-act]').forEach((b) => b.addEventListener('click', async () => {
        const act = report.actions[Number(b.dataset.rscAct)];
        if (!act) return;
        close();
        if (onAction) await onAction(act, report);
      }));
    } catch (err) {
      close();
      if (toast) toast(err.message, 'err');
    }
  }

  /* -------------------------------------------------------------------------- */
  /*  5) Upgraded Professional Changelog Modal                                  */
  /* -------------------------------------------------------------------------- */
  async function openProChangelog({ toast } = {}) {
    const mRoot = document.getElementById('modal-root');
    if (!mRoot) return;
    const isEn = lang() === 'en';
    mRoot.hidden = false;
    mRoot.innerHTML = `<div class="modal-backdrop"><div class="modal-card"><div class="modal-body">${esc(isEn ? 'Loading changelog…' : 'در حال دریافت تاریخچه تغییرات…')}</div></div></div>`;
    const close = () => { mRoot.hidden = true; mRoot.innerHTML = ''; };
    try {
      const res = await apiCall('GET', '/api/changelog');
      const entries = res.entries || [];
      let catFilter = 'all';
      let query = '';
      const expanded = new Set(entries.slice(0, 2).map((e) => e.version));
      const parseItem = (txt) => {
        const s = String(txt || '');
        const m = s.match(/^\[(feat|sec|theme|fix|ops)\]\s*/i);
        if (m) return { cat: m[1].toLowerCase(), text: s.slice(m[0].length) };
        return { cat: 'feat', text: s };
      };
      const catMeta = {
        all: isEn ? 'All' : 'همه',
        feat: isEn ? 'NEW' : 'ویژگی',
        sec: isEn ? 'SEC' : 'امنیت',
        fix: isEn ? 'FIX' : 'رفع باگ',
        theme: isEn ? 'UI' : 'ظاهر',
        ops: isEn ? 'OPS' : 'ساخت/انتشار',
      };
      const totalItems = entries.reduce((acc, e) => acc + ((e.changesFa || e.changesEn || []).length), 0);

      const draw = () => {
        const q = query.trim().toLowerCase();
        const bodyHtml = entries.map((en, idx) => {
          const raw = (isEn ? (en.changesEn || en.changesFa) : (en.changesFa || en.changesEn)) || [];
          const items = raw.map(parseItem).filter((it) => (catFilter === 'all' || it.cat === catFilter) && (!q || it.text.toLowerCase().includes(q) || String(en.version).includes(q)));
          if (!items.length && (q || catFilter !== 'all')) return '';
          const isOpen = q || catFilter !== 'all' || expanded.has(en.version);
          return `
            <article class="changelog-entry v34-cl-card ${idx === 0 ? 'is-latest' : ''}">
              <button type="button" class="v34-cl-head" data-cl-toggle="${esc(en.version)}">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;text-align:start">
                  <span class="v3-badge ${idx === 0 ? 'is-ok' : 'is-info'} ltr">v${esc(en.version)}</span>
                  ${idx === 0 ? `<span class="badge-ok">${esc(isEn ? 'LATEST' : 'آخرین نسخه')}</span>` : ''}
                  <strong>${esc(isEn ? (en.titleEn || en.titleFa) : en.titleFa)}</strong>
                </div>
                <div style="display:flex;align-items:center;gap:8px">
                  <span class="caption ltr">${esc(en.date || '')}</span>
                  <span class="caption">${isOpen ? '▴' : '▾'}</span>
                </div>
              </button>
              ${isOpen ? `
                <ul class="v34-cl-list">
                  ${items.map((it) => `<li><span class="cl-cat-badge ${esc(it.cat)}">${esc(catMeta[it.cat] || it.cat)}</span><span>${esc(it.text)}</span></li>`).join('')}
                </ul>
              ` : ''}
            </article>
          `;
        }).filter(Boolean).join('') || `<div class="caption" style="text-align:center;padding:24px">${esc(isEn ? 'No matching changes found.' : 'موردی مطابق جست‌وجو یا فیلتر پیدا نشد.')}</div>`;

        mRoot.innerHTML = `
          <div class="modal-backdrop" id="cl-backdrop">
            <div class="modal-card" style="max-width:820px">
              <div class="modal-head">
                <div>
                  <h3 style="margin:0">${esc(isEn ? `Release Notes — Sayeban v${res.version}` : `تاریخچه حرفه‌ای تغییرات — سایه‌بان v${res.version}`)}</h3>
                  <div class="caption">${esc(isEn ? `${entries.length} releases · ${totalItems} documented improvements` : `${entries.length} نسخه منتشرشده · ${totalItems} تغییر ثبت‌شده`)}</div>
                </div>
                <button type="button" class="icon-btn" id="cl-close">✕</button>
              </div>
              <div class="modal-body" style="max-height:70vh;overflow-y:auto">
                <div class="cl-toolbar" style="flex-wrap:wrap;gap:8px;margin-bottom:12px">
                  <input type="search" class="input" id="cl-search" value="${esc(query)}" style="flex:1;min-width:190px" placeholder="${esc(isEn ? 'Search version or feature…' : 'جست‌وجو در نسخه یا تغییرات…')}">
                  <div class="seg-pill-row v34-cl-cat-bar" style="flex-wrap:wrap">
                    ${Object.entries(catMeta).map(([c, lbl]) => `<button type="button" class="seg-pill-btn ${catFilter === c ? 'is-active' : ''}" data-cl-cat="${c}" style="white-space:nowrap">${esc(lbl)}</button>`).join('')}
                  </div>
                </div>
                <div style="display:flex;flex-direction:column;gap:10px">
                  ${bodyHtml}
                </div>
              </div>
              <div class="modal-foot" style="display:flex;justify-content:space-between;width:100%">
                <button type="button" class="btn ghost small" id="cl-copy-md">${esc(isEn ? 'Copy Latest Markdown' : 'کپی یادداشت نسخه آخر (MD)')}</button>
                <button type="button" class="btn primary small" id="cl-ok">${esc(isEn ? 'Close' : 'بستن')}</button>
              </div>
            </div>
          </div>
        `;
        mRoot.querySelector('#cl-close')?.addEventListener('click', close);
        mRoot.querySelector('#cl-ok')?.addEventListener('click', close);
        mRoot.querySelector('#cl-backdrop')?.addEventListener('click', (e) => { if (e.target.id === 'cl-backdrop') close(); });
        mRoot.querySelector('#cl-search')?.addEventListener('input', (e) => {
          query = e.target.value;
          draw();
          const el = mRoot.querySelector('#cl-search');
          if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
        });
        mRoot.querySelectorAll('[data-cl-cat]').forEach((b) => b.addEventListener('click', () => { catFilter = b.dataset.clCat; draw(); }));
        mRoot.querySelectorAll('[data-cl-toggle]').forEach((b) => b.addEventListener('click', () => {
          const v = b.dataset.clToggle;
          if (expanded.has(v)) expanded.delete(v);
          else expanded.add(v);
          draw();
        }));
        mRoot.querySelector('#cl-copy-md')?.addEventListener('click', async () => {
          const top = entries[0];
          if (!top) return;
          const lines = [`## [${top.version}] — ${top.date}`, ...((isEn ? top.changesEn : top.changesFa) || []).map((x) => `- ${x}`)];
          try {
            await navigator.clipboard.writeText(lines.join('\n'));
            if (toast) toast(isEn ? 'Release notes copied as Markdown' : 'یادداشت نسخه آخر با فرمت Markdown کپی شد', 'ok');
          } catch {}
        });
      };
      draw();
    } catch (err) {
      close();
      if (toast) toast(err.message, 'err');
    }
  }

  /* -------------------------------------------------------------------------- */
  /*  6) Multi-Source GitHub Free Config Feeds Manager                          */
  /* -------------------------------------------------------------------------- */
  async function openFreeFeedsModal({ toast, onUpdated } = {}) {
    const mRoot = document.getElementById('modal-root');
    if (!mRoot) return;
    const isEn = lang() === 'en';
    mRoot.hidden = false;
    let feeds = [];
    let selected = new Set(['barry-far-all', 'mahsa-app']);
    let fetchLimit = 30;
    let busy = false;
    let customName = '';
    let customUrl = '';
    const close = () => { mRoot.hidden = true; mRoot.innerHTML = ''; };

    const loadFeeds = async () => {
      try {
        const res = await apiCall('GET', '/api/v3/free-feeds');
        feeds = res.feeds || [];
      } catch (err) {
        if (toast) toast(err.message, 'err');
      }
    };

    await loadFeeds();

    const draw = () => {
      mRoot.innerHTML = `
        <div class="modal-backdrop" id="ff-bg">
          <div class="modal-card" style="max-width:780px">
            <div class="modal-head">
              <div>
                <h3 style="margin:0">${esc(isEn ? 'GitHub Free Config Feeds' : 'منابع کانفیگ رایگان گیت‌هاب')}</h3>
                <div class="caption">${esc(isEn ? 'Manage curated repositories (Barry-Far, MahsaNG, Ebrasha, Epodonios, Mahdibland, Yebekhe) or add custom GitHub/raw subscription URLs.' : 'مدیریت خودکار مخازن معتبر گیت‌هاب (Barry-Far، MahsaNG، Ebrasha و…) و افزودن لینک مخزن دلخواه با قابلیت حذف یکجای هر منبع.')}</div>
              </div>
              <div style="display:flex;gap:6px;align-items:center">
                <button type="button" class="btn ghost small" id="ff-open-sched">${esc(isEn ? 'Auto Schedule' : 'زمان‌بندی خودکار')}</button>
                <button type="button" class="icon-btn" id="ff-close">✕</button>
              </div>
            </div>
            <div class="modal-body" style="max-height:70vh;overflow-y:auto;display:flex;flex-direction:column;gap:12px">
              <div class="v3-row-card" style="flex-wrap:wrap;gap:8px;align-items:center">
                <input class="input" id="ff-custom-name" value="${esc(customName)}" placeholder="${esc(isEn ? 'Source name (optional)' : 'نام منبع دلخواه')}" style="width:170px">
                <input class="input ltr" id="ff-custom-url" value="${esc(customUrl)}" placeholder="https://github.com/user/repo/blob/main/sub.txt" style="flex:1;min-width:220px">
                <button type="button" class="btn primary small" id="ff-add-custom">${esc(isEn ? 'Add Source' : 'افزودن منبع')}</button>
              </div>
              <div class="v3-stack">
                ${feeds.map((f) => {
                  const chk = selected.has(f.id);
                  return `
                    <div class="v3-row-card" style="gap:10px">
                      <label style="display:flex;gap:10px;align-items:flex-start;flex:1;cursor:pointer">
                        <input type="checkbox" data-ff-sel="${esc(f.id)}" ${chk ? 'checked' : ''} style="margin-top:4px">
                        <div>
                          <strong>${esc(isEn ? (f.nameEn || f.nameFa) : f.nameFa)}</strong>
                          ${f.custom ? `<span class="v3-badge is-info">${esc(isEn ? 'Custom' : 'دلخواه')}</span>` : ''}
                          ${f.nodeCount ? `<span class="v3-badge is-ok ltr">${f.nodeCount}</span>` : ''}
                          <div class="caption ltr" style="word-break:break-all">${esc(f.url)}</div>
                        </div>
                      </label>
                      <div style="display:flex;gap:6px;flex-wrap:wrap">
                        ${f.nodeCount ? `<button type="button" class="btn danger-ghost small" data-ff-clear="${esc(f.subscriptionId)}" data-ff-tag="${esc(f.provider || f.id)}">${esc(isEn ? 'Remove Nodes' : 'حذف سرورها')}</button>` : ''}
                        ${f.custom ? `<button type="button" class="btn ghost small" data-ff-del="${esc(f.id)}">✕</button>` : ''}
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
            <div class="modal-foot" style="display:flex;justify-content:space-between;align-items:center;width:100%;flex-wrap:wrap;gap:8px">
              <div style="display:flex;align-items:center;gap:8px">
                <label class="caption">${esc(isEn ? 'Per source limit:' : 'سقف از هر منبع:')}</label>
                <input type="number" min="1" max="200" class="input ltr" id="ff-limit" value="${fetchLimit}" style="width:78px">
              </div>
              <div style="display:flex;gap:8px">
                <button type="button" class="btn ghost small" id="ff-ok">${esc(isEn ? 'Close' : 'بستن')}</button>
                <button type="button" class="btn primary small" id="ff-fetch" ${busy ? 'disabled' : ''}>${esc(busy ? (isEn ? 'Fetching…' : 'در حال دریافت…') : (isEn ? 'Fetch Selected Sources' : 'دریافت از منابع انتخاب‌شده'))}</button>
              </div>
            </div>
          </div>
        </div>
      `;
      mRoot.querySelector('#ff-open-sched')?.addEventListener('click', () => {
        if (window.SayebanV35UI && window.SayebanV35UI.openFreeFeedScheduleModal) {
          window.SayebanV35UI.openFreeFeedScheduleModal({ toast, onUpdated });
        }
      });
      mRoot.querySelector('#ff-close')?.addEventListener('click', close);
      mRoot.querySelector('#ff-ok')?.addEventListener('click', close);
      mRoot.querySelector('#ff-bg')?.addEventListener('click', (e) => { if (e.target.id === 'ff-bg') close(); });
      mRoot.querySelector('#ff-custom-name')?.addEventListener('input', (e) => { customName = e.target.value; });
      mRoot.querySelector('#ff-custom-url')?.addEventListener('input', (e) => { customUrl = e.target.value; });
      mRoot.querySelector('#ff-limit')?.addEventListener('change', (e) => { fetchLimit = Math.max(1, Math.min(200, Number(e.target.value) || 30)); });
      mRoot.querySelectorAll('[data-ff-sel]').forEach((cb) => cb.addEventListener('change', () => {
        if (cb.checked) selected.add(cb.dataset.ffSel);
        else selected.delete(cb.dataset.ffSel);
      }));
      mRoot.querySelector('#ff-add-custom')?.addEventListener('click', async () => {
        try {
          const r = await apiCall('POST', '/api/v3/free-feeds/custom', { name: customName, url: customUrl });
          selected.add(r.feed.id);
          customName = ''; customUrl = '';
          await loadFeeds();
          if (toast) toast(isEn ? 'Custom GitHub feed added' : 'منبع دلخواه گیت‌هاب اضافه شد', 'ok');
          draw();
        } catch (err) {
          if (toast) toast(err.message, 'err');
        }
      });
      mRoot.querySelectorAll('[data-ff-del]').forEach((b) => b.addEventListener('click', async () => {
        await apiCall('DELETE', `/api/v3/free-feeds/custom/${encodeURIComponent(b.dataset.ffDel)}`);
        selected.delete(b.dataset.ffDel);
        await loadFeeds();
        draw();
      }));
      mRoot.querySelectorAll('[data-ff-clear]').forEach((b) => b.addEventListener('click', async () => {
        const res = await apiCall('POST', '/api/v3/free-feeds/remove-nodes', { subscriptionId: b.dataset.ffClear, tag: b.dataset.ffTag });
        if (toast) toast(isEn ? `Removed ${res.removed} configs` : `${res.removed} کانفیگ از این منبع حذف شد`, 'ok');
        await loadFeeds();
        if (onUpdated) onUpdated();
        draw();
      }));
      mRoot.querySelector('#ff-fetch')?.addEventListener('click', async () => {
        if (!selected.size) { if (toast) toast(isEn ? 'Select at least one feed' : 'حداقل یک منبع انتخاب کنید', 'err'); return; }
        busy = true; draw();
        try {
          const res = await apiCall('POST', '/api/v3/free-feeds/fetch', { feedIds: Array.from(selected), limit: fetchLimit, allowUnprobedFallback: true });
          if (toast) toast(isEn ? `Added ${res.totalAdded} free configs` : `${res.totalAdded} کانفیگ رایگان اضافه شد`, res.totalAdded > 0 ? 'ok' : 'info');
          await loadFeeds();
          if (onUpdated) onUpdated();
        } catch (err) {
          if (toast) toast(err.message, 'err');
        } finally {
          busy = false; draw();
        }
      });
    };
    draw();
  }

  /* -------------------------------------------------------------------------- */
  /*  7) Visual Chain Topology & Smart 2-Hop Chain Builder                      */
  /* -------------------------------------------------------------------------- */
  async function openChainTopologyModal({ state, toast, onChanged } = {}) {
    const mRoot = document.getElementById('modal-root');
    if (!mRoot) return;
    const isEn = lang() === 'en';
    const S = state || {};
    const nodes = S.nodes || [];
    const curCore = (S.coreState && (S.coreState.runningCore || S.coreState.selectedCore)) || (S.settings && S.settings.coreType) || 'sing-box';
    const curId = S.selected && S.selected !== 'auto' ? S.selected : (nodes[0] && nodes[0].id) || '';
    let targetNodeId = curId;
    let relayTarget = 'warp';
    const close = () => { mRoot.hidden = true; mRoot.innerHTML = ''; };

    const draw = () => {
      const target = nodes.find((n) => n.id === targetNodeId) || null;
      const curDetour = target ? (target.detourNodeId || '') : '';
      const relayLabel = curDetour
        ? (({ warp: 'WARP', warp2: 'WARP 2x', tor: 'Tor', psiphon: 'Psiphon', dnstt: 'DNSTT', i2p: 'I2P', icmp: 'ICMP' }[curDetour]) || ((nodes.find((n) => n.id === curDetour) || {}).name) || curDetour)
        : (isEn ? 'Direct Exit' : 'بدون رله (مستقیم)');
      mRoot.hidden = false;
      mRoot.innerHTML = `
        <div class="modal-backdrop" id="ct-bg">
          <div class="modal-card" style="max-width:720px">
            <div class="modal-head">
              <h3>${esc(isEn ? 'Chain Topology & Smart Relay Builder' : 'توپولوژی گرافیکی زنجیره و سازنده هوشمند')}</h3>
              <button type="button" class="icon-btn" id="ct-close">✕</button>
            </div>
            <div class="modal-body" style="display:flex;flex-direction:column;gap:16px">
              <div style="display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;padding:18px;border-radius:14px;background:var(--card-inner-bg);border:1px solid var(--border)">
                <span class="v3-badge is-info">${esc(isEn ? 'Apps' : 'برنامه‌ها')}</span>
                <span class="caption">←</span>
                <span class="v3-badge is-ok ltr">${esc(curCore)}</span>
                <span class="caption">←</span>
                <span class="v3-badge ${curDetour ? 'is-warn' : 'is-info'}">${esc(relayLabel)}</span>
                <span class="caption">←</span>
                <span class="v3-badge is-ok">${esc(target ? target.name : '—')}</span>
                <span class="caption">←</span>
                <span class="v3-badge is-info">${esc(isEn ? 'Internet' : 'اینترنت')}</span>
              </div>
              <div class="v34-filter-grid" style="grid-template-columns:1fr 1fr">
                <div>
                  <label class="caption">${esc(isEn ? 'Exit Server' : 'سرور مقصد (خروجی)')}</label>
                  <select class="input" id="ct-target">
                    ${nodes.slice(0, 200).map((n) => `<option value="${esc(n.id)}" ${n.id === targetNodeId ? 'selected' : ''}>${esc(n.name)} (${esc(n.protocol.toUpperCase())})</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label class="caption">${esc(isEn ? 'Entry Relay / Hop 1' : 'رله یا سرور واسط (پله اول)')}</label>
                  <select class="input" id="ct-relay">
                    <option value="" ${relayTarget === '' ? 'selected' : ''}>${esc(isEn ? 'None (Direct)' : 'بدون زنجیره (مستقیم)')}</option>
                    <option value="warp" ${relayTarget === 'warp' ? 'selected' : ''}>Cloudflare WARP</option>
                    <option value="tor" ${relayTarget === 'tor' ? 'selected' : ''}>Tor Network</option>
                    <option value="psiphon" ${relayTarget === 'psiphon' ? 'selected' : ''}>Psiphon Core</option>
                    <option value="dnstt" ${relayTarget === 'dnstt' ? 'selected' : ''}>DNSTT Tunnel</option>
                    ${nodes.filter((n) => n.id !== targetNodeId).slice(0, 150).map((n) => `<option value="${esc(n.id)}" ${relayTarget === n.id ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}
                  </select>
                </div>
              </div>
            </div>
            <div class="modal-foot" style="display:flex;justify-content:flex-end;gap:8px;width:100%">
              <button type="button" class="btn ghost small" id="ct-ok">${esc(isEn ? 'Close' : 'بستن')}</button>
              <button type="button" class="btn primary small" id="ct-apply">${esc(isEn ? 'Apply Chain' : 'اعمال زنجیره واقعی')}</button>
            </div>
          </div>
        </div>
      `;
      mRoot.querySelector('#ct-close')?.addEventListener('click', close);
      mRoot.querySelector('#ct-ok')?.addEventListener('click', close);
      mRoot.querySelector('#ct-bg')?.addEventListener('click', (e) => { if (e.target.id === 'ct-bg') close(); });
      mRoot.querySelector('#ct-target')?.addEventListener('change', (e) => { targetNodeId = e.target.value; draw(); });
      mRoot.querySelector('#ct-relay')?.addEventListener('change', (e) => { relayTarget = e.target.value; });
      mRoot.querySelector('#ct-apply')?.addEventListener('click', async () => {
        if (!targetNodeId) return;
        try {
          const res = await apiCall('POST', '/api/v3/auto-chain', { nodeId: targetNodeId, detour: relayTarget, select: true });
          if (toast) toast(isEn ? `Chain applied: ${res.chainPreview}` : `زنجیره اعمال شد: ${res.chainPreview}`, 'ok');
          if (onChanged) await onChanged();
          close();
        } catch (err) {
          if (toast) toast(err.message, 'err');
        }
      });
    };
    draw();
  }

  window.SayebanV34UI = {
    mountBinaries,
    mountMonitor,
    openSlipnetModal,
    openRescueModal,
    openProChangelog,
    openFreeFeedsModal,
    openChainTopologyModal,
  };
})();
