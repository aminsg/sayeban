(function () {
  'use strict';

  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const isEn = () => String(document.documentElement.lang || 'fa').toLowerCase().startsWith('en');

  function fmtBytes(n) {
    const v = Number(n || 0);
    if (!v) return '0 B';
    if (v < 1024) return `${v} B`;
    if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KB`;
    return `${(v / (1024 * 1024)).toFixed(1)} MB`;
  }

  async function apiCall(method, url, body) {
    const res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `HTTP ${res.status}`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function flashCard(el) {
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('search-highlight');
    setTimeout(() => el.classList.remove('search-highlight'), 2200);
  }

  function closeExistingFirefoxModal() {
    const prev = document.getElementById('sayeban-firefox-vpn-modal');
    if (prev) prev.remove();
    document.body.classList.remove('modal-open-ffm');
  }

  async function openFirefoxVpnModal({ toast, onNodesChanged, onSelectNode } = {}) {
    closeExistingFirefoxModal();
    const en = isEn();
    const notify = (msg, kind = 'ok') => { if (typeof toast === 'function') toast(msg, kind); };

    const backdrop = document.createElement('div');
    backdrop.id = 'sayeban-firefox-vpn-modal';
    backdrop.className = 'modal-backdrop ffm-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', 'Firefox VPN (Mozilla)');

    backdrop.innerHTML = `
      <div class="modal-card ffm-modal-card">
        <div class="modal-head ffm-modal-head">
          <div style="display:flex;align-items:center;gap:10px;min-width:0">
            <span class="ffm-brand-mark" aria-hidden="true">🦊</span>
            <div style="min-width:0">
              <h3 class="modal-title" style="margin:0">${esc(en ? 'Firefox VPN · Mozilla IP Protection' : 'Firefox VPN · شبکه امن موزیلا')}</h3>
              <p class="caption" style="margin:2px 0 0">${esc(en ? 'Sign in with a free Mozilla account, choose a country, and connect right inside Sayeban.' : 'اکانت رایگان فایرفاکس خود را همین‌جا اضافه کنید، کشور دلخواه را انتخاب کنید و مستقیم وصل شوید.')}</p>
            </div>
          </div>
          <button type="button" class="icon-btn" id="ffm-close-btn" aria-label="${esc(en ? 'Close' : 'بستن')}">✕</button>
        </div>
        <div class="modal-body ffm-modal-body" id="ffm-body">
          <p class="caption" style="margin:0">${esc(en ? 'Loading Firefox VPN status...' : 'در حال خواندن وضعیت Firefox VPN...')}</p>
        </div>
      </div>
    `;

    document.body.appendChild(backdrop);

    let pollTimer = null;
    const stopPolling = () => {
      if (pollTimer) { clearTimeout(pollTimer); pollTimer = null; }
    };

    const onKey = (e) => {
      if (e.key === 'Escape') {
        stopPolling();
        document.removeEventListener('keydown', onKey);
        closeExistingFirefoxModal();
      }
    };
    document.addEventListener('keydown', onKey);
    const closeModal = () => {
      stopPolling();
      document.removeEventListener('keydown', onKey);
      closeExistingFirefoxModal();
    };
    backdrop.querySelector('#ffm-close-btn')?.addEventListener('click', closeModal);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal();
    });

    let authTab = 'credentials';
    let selectedLocation = 'auto';
    let locationsList = [];
    let locationsSource = 'builtin-catalog';
    let searchQuery = '';
    let activeSignIn = null;
    let editingAccountId = '';
    let confirmDeleteId = '';
    let lastTestSummary = '';

    const formatQuotaBytes = (bytes) => {
      const n = Number(bytes || 0);
      if (!Number.isFinite(n) || n <= 0) return '0 B';
      if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(2)} GB`;
      if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(1)} MB`;
      return `${Math.round(n / 1024)} KB`;
    };

    const accStatusLabel = (acc) => {
      if (!acc.enabled) return { cls: 'is-off', text: en ? 'Disabled' : 'غیرفعال' };
      if (acc.reasonCode === 'not_entitled') return { cls: 'is-bad', text: en ? 'Not entitled' : 'غیرمجاز موزیلا' };
      if (acc.active && acc.status === 'ready') return { cls: 'is-active', text: en ? 'Active' : 'فعال (متصل)' };
      if (acc.status === 'ready') return { cls: 'is-ready', text: en ? 'Ready' : 'آماده' };
      if (acc.status === 'reauth_required') return { cls: 'is-warn', text: en ? 'Sign in again' : 'نیاز به ورود مجدد' };
      if (acc.status === 'quota_exceeded' || acc.status === 'exhausted') return { cls: 'is-warn', text: en ? 'Quota full' : 'اتمام سهمیه' };
      if (acc.status === 'cooldown' || acc.status === 'rate_limited') return { cls: 'is-warn', text: en ? 'Waiting' : 'در انتظار' };
      return { cls: 'is-off', text: acc.status || (en ? 'Unknown' : 'نامشخص') };
    };

    const signInErrorFa = {
      no_account: 'هیچ اکانت فایرفاکسی با این ایمیل ثبت نشده است.',
      wrong_password: 'رمز عبور اشتباه است.',
      no_password: 'این اکانت رمز ندارد (با گوگل یا اپل ساخته شده)؛ از تب «توکن نشست» استفاده کنید.',
      too_many_attempts: 'تلاش‌های بیش از حد مجاز؛ چند دقیقه صبر کنید و دوباره امتحان کنید.',
      unblock_code_rejected: 'کد رفع انسداد ایمیل رد شد.',
      wrong_code: 'کد تایید ایمیل اشتباه است.',
      wrong_totp: 'کد احراز هویت دو مرحله‌ای (TOTP) اشتباه است.',
      too_many_codes: 'تعداد کدهای اشتباه زیاد شد؛ ورود را از ابتدا شروع کنید.',
      timed_out: 'مهلت ورود به پایان رسید؛ دوباره تلاش کنید.',
      network: 'ارتباط با سرورهای موزیلا برقرار نشد.',
      dns: 'خطای DNS در ارتباط با موزیلا.',
      blocked: 'درخواست ورود توسط محافظت Fastly مسدود شد.',
      token_blocked: 'درخواست نهایی دریافت توکن توسط Fastly رد شد.',
    };

    const signInStepLabel = (s) => {
      if (!s) return '';
      const map = {
        working: en ? 'Contacting Mozilla...' : 'در حال ارتباط با موزیلا...',
        need_email_code: en ? 'Enter the verification code sent to your email:' : 'کد تایید ارسال‌شده به ایمیل خود را وارد کنید:',
        need_totp: en ? 'Enter your 6-digit authenticator (2FA/TOTP) code:' : 'کد ۶ رقمی برنامه احراز هویت (2FA) را وارد کنید:',
        need_unblock_code: en ? 'Enter the unblock code emailed by Mozilla:' : 'کد رفع انسداد ارسال‌شده به ایمیل را وارد کنید:',
        need_captcha: en ? 'Solve the captcha below and submit the answer:' : 'پاسخ کپچای زیر را وارد کنید:',
        need_email_link: en ? 'Open your inbox and click the confirmation link from Mozilla. This window updates automatically.' : 'ایمیل خود را باز کنید و روی لینک تایید موزیلا بزنید؛ این پنجره به‌صورت خودکار ادامه می‌دهد.',
        done: en ? 'Account added and verified!' : 'اکانت با موفقیت اضافه و تایید شد!',
        failed: en ? 'Sign-in failed.' : 'ورود ناموفق بود.',
        cancelled: en ? 'Sign-in cancelled.' : 'فرآیند ورود لغو شد.',
      };
      return map[s.step] || s.message || s.step;
    };

    function scheduleSignInPoll(id) {
      stopPolling();
      pollTimer = setTimeout(async () => {
        if (!activeSignIn || activeSignIn.id !== id || !document.body.contains(backdrop)) return;
        try {
          const res = await apiCall('GET', `/api/v3/configless/firefox/signin/${encodeURIComponent(id)}`);
          const view = res.session || res;
          activeSignIn = view;
          if (view.step === 'done') {
            stopPolling();
            notify(en ? 'Firefox account added & ready!' : 'اکانت فایرفاکس با موفقیت اضافه شد!', 'ok');
            activeSignIn = null;
            renderModalBody();
            return;
          }
          if (view.step === 'failed' || view.step === 'cancelled') {
            stopPolling();
            renderModalBody();
            return;
          }
          renderModalBody();
          scheduleSignInPoll(id);
        } catch (err) {
          stopPolling();
          notify(err.message, 'err');
        }
      }, 1000);
    }

    async function renderModalBody() {
      const bodyEl = backdrop.querySelector('#ffm-body');
      if (!bodyEl || !document.body.contains(backdrop)) return;

      let statusData;
      try {
        statusData = await apiCall('GET', '/api/v3/configless/status');
      } catch (err) {
        bodyEl.innerHTML = `<div class="ed-error">${esc(err.message)}</div>`;
        return;
      }

      const ff = statusData.firefoxVpn || {};
      const ffCfg = ff.settings || {};
      const ffBin = ff.binary || {};
      const ffRun = ff.runtime || {};
      const ffDash = ff.dashboardInfo || {};
      const accounts = Array.isArray(ffDash.accounts) ? ffDash.accounts : [];
      const threshold = Number(ffDash.switchThresholdPercent || ffCfg.rotateQuotaPercent || 95);
      const mainMixedPort = Number(statusData.mainMixedPort || 10808);
      const isolatedPort = Number(ffCfg.proxyPort || 10810);
      const portConflict = Boolean(statusData.portConflict || isolatedPort === mainMixedPort);
      const isolatedProxyUrl = statusData.isolatedProxyUrl || `socks5://127.0.0.1:${isolatedPort}`;

      if (!selectedLocation || (selectedLocation === 'auto' && ffCfg.preferredLocation)) {
        selectedLocation = String(ffCfg.preferredLocation || 'auto').toLowerCase();
      }
      if (!locationsList.length) {
        const baseList = Array.isArray(ff.locations) && ff.locations.length
          ? ff.locations
          : [{ code: 'auto', nameFa: 'بهترین کشور (انتخاب هوشمند خودکار)', nameEn: 'Best Location (Auto)', flag: '🌐' }];
        locationsList = baseList.some((l) => l.code === 'fastest')
          ? baseList
          : [baseList[0], { code: 'fastest', nameFa: 'سریع‌ترین کشور (کمترین پینگ)', nameEn: 'Fastest Location', flag: '⚡' }, ...baseList.slice(1)];
      }

      const installed = Boolean(ffBin.installed);
      const running = Boolean(ffRun.status === 'running' || ffRun.proxyPortOpen || ffRun.dashboardPortOpen);
      const dashReady = Boolean(ffDash.reachable || ffRun.dashboardPortOpen);
      const hasAccounts = accounts.length > 0 || ffDash.hasAccount === true;
      const rawState = ffDash.state;
      const coreStateRaw = (typeof rawState === 'string' && rawState.trim())
        ? rawState.trim()
        : (rawState && typeof rawState === 'object'
          ? String(rawState.status || rawState.state || rawState.phase || rawState.label || rawState.name || rawState.mode || (rawState.connected ? 'connected' : (rawState.on ? 'on' : 'running')))
          : (running ? 'running' : 'stopped'));
      const coreStateKey = coreStateRaw.toLowerCase();
      const stateLabels = en
        ? {
          connected: 'Connected',
          ready: 'Ready',
          running: 'Running',
          on: 'ON',
          connecting: 'Connecting',
          starting: 'Starting',
          sleeping: 'Idle',
          idle: 'Idle',
          off: 'OFF',
          stopped: 'Stopped',
          disconnected: 'Disconnected',
          error: 'Error',
          failed: 'Failed',
        }
        : {
          connected: 'متصل',
          ready: 'آماده',
          running: 'در حال اجرا',
          on: 'روشن',
          connecting: 'در حال اتصال',
          starting: 'در حال راه‌اندازی',
          sleeping: 'آماده‌باش',
          idle: 'آماده‌باش',
          off: 'خاموش',
          stopped: 'متوقف',
          disconnected: 'قطع',
          error: 'خطا',
          failed: 'ناموفق',
        };
      const coreStateLabel = stateLabels[coreStateKey] || coreStateRaw;
      const powerIsOn = typeof ffDash.powerOn === 'boolean'
        ? ffDash.powerOn
        : (['on', 'connected', 'ready', 'connecting', 'sleeping'].includes(coreStateKey) || ffDash.connected === true);
      const connectedReady = Boolean(running && ffRun.proxyPortOpen && powerIsOn);
      const exitInfo = ffDash.exit || null;
      const activeAcc = ffDash.activeAccount || accounts.find((a) => a.active) || null;

      const filteredLocs = locationsList.filter((loc) => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return true;
        return String(loc.code || '').toLowerCase().includes(q)
          || String(loc.nameFa || '').toLowerCase().includes(q)
          || String(loc.nameEn || '').toLowerCase().includes(q);
      });

      const statusText = !installed
        ? (en ? 'Core engine is not installed yet. Click "Install Engine" once to set up Firefox VPN inside Sayeban.' : 'هسته داخلی Firefox VPN هنوز نصب نشده است. برای استفاده، یک‌بار روی «نصب هسته» بزنید.')
        : (!running
          ? (en ? 'Core engine is installed. Click "Start Engine" to manage Mozilla accounts and connect.' : 'هسته نصب و آماده است. برای مدیریت اکانت‌های فایرفاکس و اتصال، روی «راه‌اندازی هسته» بزنید.')
          : (ffDash.authRequired
            ? (en ? 'Core dashboard requires login or local-api.token. Make sure Sayeban launched the core.' : 'داشبورد هسته نیاز به احراز هویت یا فایل local-api.token دارد.')
            : (hasAccounts
              ? (en ? `${accounts.length || 1} Mozilla account(s) loaded · Active: ${activeAcc ? activeAcc.name : '—'}` : `${accounts.length || 1} اکانت فایرفاکس متصل · اکانت فعال: ${activeAcc ? activeAcc.name : '—'}`)
              : (en ? 'Core is running! Sign in with your free Mozilla account below.' : 'هسته فعال است! اکانت رایگان فایرفاکس خود را در بخش پایین اضافه کنید.'))));

      const needsInputStep = activeSignIn && String(activeSignIn.step || '').startsWith('need_') && activeSignIn.step !== 'need_email_link';

      bodyEl.innerHTML = `
        <div class="cl-steps-bar ffm-steps">
          <div class="cl-step ${installed ? 'is-done' : ''}"><span>1</span><small>${esc(en ? 'Install Core' : 'نصب هسته')}</small></div>
          <div class="cl-step ${running ? 'is-done' : ''}"><span>2</span><small>${esc(en ? 'Start Engine' : 'اجرای هسته')}</small></div>
          <div class="cl-step ${hasAccounts ? 'is-done' : ''}"><span>3</span><small>${esc(en ? 'Mozilla Account' : 'اکانت فایرفاکس')}</small></div>
          <div class="cl-step ${connectedReady ? 'is-done' : ''}"><span>4</span><small>${esc(en ? 'Pick & Connect' : 'انتخاب کشور و اتصال')}</small></div>
        </div>

        <div class="ffm-status-banner ${running ? 'is-live' : (!installed ? 'is-warn' : '')}">
          <div class="ffm-status-copy">
            <strong>${esc(running ? (en ? `Core Active · ${coreStateLabel}` : `هسته فعال · وضعیت: ${coreStateLabel}`) : (installed ? (en ? 'Ready to Start' : 'آماده اجرا') : (en ? 'Setup Required' : 'نیاز به نصب اولیه')))}</strong>
            <div class="caption" style="margin-top:2px">${esc(statusText)}</div>
            ${exitInfo && (exitInfo.ipv4 || exitInfo.country_code) ? `
              <div class="ffm-exit-bar ltr">
                <span>IP: ${esc(exitInfo.ipv4 || exitInfo.ipv6 || '—')}</span>
                ${exitInfo.country_code ? `<span>· ${esc(exitInfo.country_name || exitInfo.country_code)}</span>` : ''}
                ${exitInfo.city ? `<span>(${esc(exitInfo.city)})</span>` : ''}
                ${exitInfo.latency_ms ? `<span>· ${esc(exitInfo.latency_ms)}ms</span>` : ''}
              </div>
            ` : ''}
            ${lastTestSummary ? `<div class="caption" style="margin-top:3px;color:var(--ok-text)">${esc(lastTestSummary)}</div>` : ''}
            ${ffDash.connectFailure ? `<div class="caption" style="margin-top:3px;color:var(--danger-text)">${esc(ffDash.connectFailure)}</div>` : ''}
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;flex:0 0 auto;align-items:center">
            ${!installed
              ? `<button type="button" class="btn primary small" id="ffm-install-btn">${esc(en ? 'Install Engine' : 'نصب هسته')}</button>`
              : (!running
                ? `<button type="button" class="btn primary small" id="ffm-start-btn">${esc(en ? 'Start Engine' : 'راه‌اندازی هسته')}</button>`
                : `
                  <button type="button" class="btn ${powerIsOn ? 'ghost' : 'primary'} small" id="ffm-power-btn" ${!hasAccounts ? 'disabled' : ''}>${esc(powerIsOn ? (en ? 'Turn Off VPN' : 'قطع VPN') : (en ? 'Turn On VPN' : 'اتصال VPN'))}</button>
                  <button type="button" class="btn ghost small" id="ffm-test-btn" ${!hasAccounts ? 'disabled' : ''}>${esc(en ? 'Test' : 'تست')}</button>
                  <button type="button" class="btn danger-ghost small" id="ffm-stop-btn">${esc(en ? 'Stop' : 'توقف')}</button>
                `)}
            <button type="button" class="btn ghost small" id="ffm-refresh-btn">${esc(en ? 'Refresh' : 'تازه‌سازی')}</button>
          </div>
        </div>
        ${ffRun.lastError ? `<div class="ed-error" style="margin-top:8px">${esc(ffRun.lastError)}</div>` : ''}

        <div class="ffm-section-grid">
          <!-- Column 1: Mozilla Account Management (Full native arman-vpn-core API) -->
          <div class="ffm-form-card">
            <div class="card-head-row" style="gap:6px;margin-bottom:8px;flex-wrap:wrap">
              <h4 style="margin:0;font-size:13px">${esc(en ? 'Firefox / Mozilla Accounts' : 'اکانت‌های فایرفاکس (موزیلا)')}</h4>
              <span class="nav-badge">${esc(en ? `${accounts.length} linked · rotate @${threshold}%` : `${accounts.length} اکانت · چرخش ${threshold}%`)}</span>
            </div>

            ${accounts.length ? `
              <div class="ffm-acc-list">
                ${accounts.map((acc, idx) => {
                  const id = String(acc.id || '');
                  const st = accStatusLabel(acc);
                  const usage = acc.usage || null;
                  const usedPct = Number.isFinite(Number(acc.usedPercent)) ? Math.round(Number(acc.usedPercent)) : null;
                  const isEditing = editingAccountId === id;
                  const isConfirmDel = confirmDeleteId === id;
                  const refused = acc.reasonCode === 'not_entitled';
                  const canActivate = acc.enabled && !acc.active && acc.status !== 'reauth_required' && !refused;
                  return `
                    <article class="ffm-acc-card ${acc.active ? 'is-active' : ''} ${!acc.enabled ? 'is-disabled' : ''}">
                      <div class="ffm-acc-top">
                        <span class="ffm-acc-pos" title="${esc(en ? 'Priority order' : 'اولویت چرخش')}">#${esc(acc.position || idx + 1)}</span>
                        <div style="min-width:0;flex:1">
                          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                            <strong style="font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(acc.name || acc.email || id)}</strong>
                            <span class="ffm-acc-chip ${st.cls}">${esc(st.text)}</span>
                          </div>
                          ${acc.email ? `<div class="caption ltr" style="font-size:11px;opacity:.85;overflow:hidden;text-overflow:ellipsis">${esc(acc.email)}</div>` : ''}
                          ${acc.customLabel && acc.coreName && acc.customLabel !== acc.coreName ? `<div class="caption" style="font-size:10.5px;opacity:.65">${esc(acc.coreName)}</div>` : ''}
                        </div>
                        <div style="display:flex;gap:3px;flex:0 0 auto">
                          <button type="button" class="btn ghost small ffm-icon-btn" data-ffm-move="${esc(id)}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} title="${esc(en ? 'Move up' : 'انتقال به بالا')}">↑</button>
                          <button type="button" class="btn ghost small ffm-icon-btn" data-ffm-move="${esc(id)}" data-dir="1" ${idx === accounts.length - 1 ? 'disabled' : ''} title="${esc(en ? 'Move down' : 'انتقال به پایین')}">↓</button>
                        </div>
                      </div>

                      ${usedPct !== null ? `
                        <div class="ffm-quota-wrap">
                          <div class="ffm-quota-bar"><span style="width:${Math.min(100, usedPct)}%;${usedPct >= threshold ? 'background:var(--red)' : ''}"></span></div>
                          <small class="caption ltr">${usage && usage.total_bytes ? `${esc(formatQuotaBytes(usage.used_bytes))} / ${esc(formatQuotaBytes(usage.total_bytes))} ` : ''}(${esc(usedPct)}%)</small>
                        </div>
                      ` : ''}

                      ${acc.reason ? `<div class="caption" style="font-size:11px;color:${refused ? 'var(--danger-text)' : 'var(--warn-text)'};margin-top:4px">${esc(acc.reason)}</div>` : ''}

                      ${isEditing ? `
                        <form class="ffm-edit-form" data-ffm-edit-form="${esc(id)}">
                          <input class="input" type="text" data-ffm-label-input value="${esc(acc.customLabel || acc.name || '')}" placeholder="${esc(en ? 'Custom display label...' : 'نام نمایشی دلخواه در سایه‌بان...')}">
                          <div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap">
                            <button type="submit" class="btn primary small">${esc(en ? 'Save Label' : 'ذخیره نام')}</button>
                            <button type="button" class="btn ghost small" data-ffm-reauth="${esc(id)}">${esc(en ? 'Re-sign in' : 'ورود مجدد / تمدید')}</button>
                            <button type="button" class="btn ghost small" data-ffm-edit-cancel>${esc(en ? 'Cancel' : 'انصراف')}</button>
                          </div>
                        </form>
                      ` : isConfirmDel ? `
                        <div class="ffm-confirm-del">
                          <span class="caption" style="color:var(--danger-text)">${esc(en ? 'Remove this account and its stored credentials?' : 'این اکانت و اطلاعات ورودش حذف شود؟')}</span>
                          <div style="display:flex;gap:6px">
                            <button type="button" class="btn danger-ghost small" data-ffm-del-confirm="${esc(id)}">${esc(en ? 'Confirm Remove' : 'تایید حذف')}</button>
                            <button type="button" class="btn ghost small" data-ffm-del-cancel>${esc(en ? 'Cancel' : 'انصراف')}</button>
                          </div>
                        </div>
                      ` : `
                        <div class="ffm-acc-actions">
                          ${canActivate ? `<button type="button" class="btn primary small" data-ffm-activate="${esc(id)}">${esc(en ? 'Use & Connect' : 'اتصال با این اکانت')}</button>` : ''}
                          ${(acc.status === 'reauth_required' || refused) ? `<button type="button" class="btn primary small" data-ffm-reauth="${esc(id)}">${esc(en ? 'Sign in again' : 'ورود مجدد')}</button>` : ''}
                          <button type="button" class="btn ghost small" data-ffm-edit="${esc(id)}">${esc(en ? 'Edit' : 'ویرایش')}</button>
                          <button type="button" class="btn ghost small" data-ffm-acc-refresh="${esc(id)}" title="${esc(en ? 'Refresh quota' : 'تازه‌سازی سهمیه')}">↻</button>
                          <button type="button" class="btn ghost small" data-ffm-toggle="${esc(id)}" data-next-enabled="${acc.enabled ? '0' : '1'}">${esc(acc.enabled ? (en ? 'Disable' : 'غیرفعال') : (en ? 'Enable' : 'فعال'))}</button>
                          <button type="button" class="btn danger-ghost small" data-ffm-del-ask="${esc(id)}">${esc(en ? 'Remove' : 'حذف')}</button>
                        </div>
                      `}
                    </article>
                  `;
                }).join('')}
              </div>
            ` : `
              <div class="caption" style="margin-bottom:8px;opacity:.9">
                ${esc(dashReady
                  ? (en ? 'No Mozilla account linked yet. Sign in below via arman-vpn-core — credentials stay strictly local.' : 'هنوز اکانتی اضافه نشده است. اطلاعات ورود مستقیماً به هسته محلی ارسال می‌شود و در سایه‌بان ذخیره نمی‌گردد.')
                  : (en ? 'Start the local engine above to link your Mozilla account directly from here.' : 'برای مدیریت یا افزودن اکانت موزیلا از داخل همین پنجره، ابتدا هسته را از بالا راه‌اندازی کنید.'))}
              </div>
            `}

            ${activeSignIn ? `
              <div class="ffm-signin-box">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                  <strong style="font-size:12.5px">${esc(en ? 'Mozilla Sign-In Verification' : 'تایید ورود اکانت فایرفاکس')}</strong>
                  <button type="button" class="btn ghost small" id="ffm-signin-cancel">${esc(en ? 'Cancel' : 'لغو')}</button>
                </div>
                <div class="caption" style="margin-top:4px">${esc(signInStepLabel(activeSignIn))}</div>
                ${activeSignIn.error ? `<div class="ed-error" style="margin-top:6px;padding:6px 8px;font-size:11.5px">${esc((!en && activeSignIn.error_code && signInErrorFa[activeSignIn.error_code]) ? signInErrorFa[activeSignIn.error_code] : activeSignIn.error)}</div>` : ''}
                ${activeSignIn.captcha ? `<img src="${esc(activeSignIn.captcha)}" alt="CAPTCHA" style="max-width:100%;border-radius:8px;margin-top:8px;background:#fff;padding:4px">` : ''}
                ${needsInputStep ? `
                  <form id="ffm-signin-answer-form" style="display:flex;gap:6px;margin-top:8px">
                    <input class="input ltr" type="text" id="ffm-signin-answer" placeholder="${esc(activeSignIn.step === 'need_captcha' ? 'CAPTCHA' : '123456')}" required style="flex:1">
                    <button type="submit" class="btn primary small">${esc(en ? 'Submit' : 'تایید')}</button>
                  </form>
                ` : ''}
                ${activeSignIn.step === 'failed' || activeSignIn.step === 'cancelled' ? `
                  <button type="button" class="btn ghost small" id="ffm-signin-dismiss" style="margin-top:8px;width:100%">${esc(en ? 'Try Again' : 'تلاش مجدد')}</button>
                ` : ''}
              </div>
            ` : `
              <div class="ffm-auth-tabs" role="tablist">
                <button type="button" class="ffm-auth-tab ${authTab === 'credentials' ? 'is-active' : ''}" data-ffm-authtab="credentials">${esc(en ? 'Email & Password' : 'ایمیل و رمز عبور')}</button>
                <button type="button" class="ffm-auth-tab ${authTab === 'token' ? 'is-active' : ''}" data-ffm-authtab="token">${esc(en ? 'Session Token (64-hex)' : 'توکن نشست (64 کاراکتر)')}</button>
              </div>

              <form id="ffm-acc-form" autocomplete="off">
                <label class="field" style="margin:8px 0 0">
                  <span>${esc(en ? 'Mozilla Email' : 'ایمیل اکانت فایرفاکس')}</span>
                  <input class="input ltr" type="email" id="ffm-email" placeholder="you@example.com" required>
                </label>
                ${authTab === 'credentials' ? `
                  <label class="field" style="margin:8px 0 0">
                    <span>${esc(en ? 'Password' : 'رمز عبور')}</span>
                    <input class="input ltr" type="password" id="ffm-password" placeholder="••••••••" required>
                  </label>
                  <p class="caption" style="margin:6px 0 0;opacity:.8">
                    ${esc(en ? 'If Mozilla asks for an email code, 2FA/TOTP, or captcha, the verification box appears right here automatically.' : 'اگر موزیلا کد ایمیل، کد دو مرحله‌ای (2FA) یا کپچا بخواهد، کادر تایید به‌صورت خودکار همین‌جا باز می‌شود.')}
                  </p>
                ` : `
                  <label class="field" style="margin:8px 0 0">
                    <span>${esc(en ? 'Session Token (64 lowercase hex chars)' : 'توکن نشست فایرفاکس (۶۴ کاراکتر هگز)')}</span>
                    <textarea class="input ltr" id="ffm-tok-val" rows="2" placeholder="0123abcd... (64 hex chars)" required></textarea>
                  </label>
                `}
                <div id="ffm-acc-msg" class="caption" style="margin-top:8px"></div>
                <button type="submit" class="btn primary small" id="ffm-acc-submit" style="margin-top:8px;width:100%" ${!running ? 'disabled' : ''}>
                  ${esc(en ? 'Add Firefox Account' : 'افزودن اکانت فایرفاکس')}
                </button>
              </form>
            `}

            <details class="ffm-advanced-details">
              <summary>${esc(en ? 'Advanced ports & rotation' : 'پورت‌های محلی و چرخش اکانت')}</summary>
              <div class="grid-2" style="gap:8px;margin-top:8px">
                <label class="field" style="margin:0">
                  <span>${esc(en ? 'SOCKS5 Port' : 'پورت SOCKS5')}</span>
                  <input class="input ltr" type="number" min="1024" max="65535" id="ffm-proxy-port" value="${esc(ffCfg.proxyPort || 10810)}">
                </label>
                <label class="field" style="margin:0">
                  <span>${esc(en ? 'Control Port' : 'پورت کنترل محلی')}</span>
                  <input class="input ltr" type="number" min="1024" max="65535" id="ffm-dash-port" value="${esc(ffCfg.dashboardPort || 10820)}">
                </label>
                <label class="field" style="margin:0">
                  <span>${esc(en ? 'Rotate at (%)' : 'چرخش اکانت (%)')}</span>
                  <input class="input ltr" type="number" min="50" max="99" id="ffm-rot-pct" value="${esc(ffCfg.rotateQuotaPercent || 95)}">
                </label>
                <div style="display:flex;align-items:flex-end">
                  <button type="button" class="btn ghost small" id="ffm-save-ports" style="width:100%">${esc(en ? 'Save Ports' : 'ذخیره پورت‌ها')}</button>
                </div>
              </div>
              <p class="caption" style="margin:8px 0 0;opacity:.85">
                ${esc(en
                  ? 'Local API token (user-data/local-api.token) is read automatically by Sayeban so every account action works without login prompts.'
                  : 'سایه‌بان توکن امن محلی (user-data/local-api.token) را خودکار می‌خواند و تنظیمات پورت را در user-data/config.json همگام‌سازی می‌کند.')}
              </p>
            </details>
          </div>

          <!-- Column 2: Country / Fastest Selector + Ping + Connect -->
          <div class="ffm-form-card">
            <div class="card-head-row" style="gap:6px;margin-bottom:8px;flex-wrap:wrap">
              <h4 style="margin:0;font-size:13px">${esc(en ? 'Select Country / Fastest Server' : 'انتخاب کشور یا سریع‌ترین سرور')}</h4>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button type="button" class="btn ghost small" id="ffm-ping-locs" ${!running ? 'disabled' : ''}>${esc(en ? 'Ping All' : 'تست پینگ')}</button>
                <button type="button" class="btn ghost small" id="ffm-reload-locs">${esc(en ? '↻ Refresh' : '↻ لیست زنده')}</button>
              </div>
            </div>
            <input type="search" class="input" id="ffm-loc-search" value="${esc(searchQuery)}" placeholder="${esc(en ? 'Search country...' : 'جستجوی نام یا کد کشور...')}" style="margin-bottom:8px">
            <div class="ffm-loc-grid" id="ffm-loc-grid">
              ${filteredLocs.map((loc) => {
                const code = String(loc.code || 'auto').toLowerCase();
                const label = en ? (loc.nameEn || code.toUpperCase()) : (loc.nameFa || loc.nameEn || code.toUpperCase());
                const active = selectedLocation === code;
                return `
                  <button type="button" class="ffm-loc-btn ${active ? 'is-active' : ''}" data-ffm-loc="${esc(code)}">
                    <span class="ffm-loc-flag" aria-hidden="true">${esc(loc.flag || '🌐')}</span>
                    <span class="ffm-loc-name">${esc(label)}</span>
                    ${Number.isFinite(Number(loc.latencyMs)) && loc.latencyMs > 0 ? `<small class="ltr caption">${esc(Math.round(Number(loc.latencyMs)))}ms</small>` : ''}
                  </button>
                `;
              }).join('')}
            </div>
            <div class="caption" style="margin-top:6px;opacity:.8">
              ${esc(en ? `Source: ${locationsSource} · ${locationsList.length} options` : `منبع لیست سرورها: ${locationsSource} · ${locationsList.length} گزینه`)}
            </div>
            <div style="margin-top:10px;padding:10px 12px;border:1px solid ${portConflict ? 'rgba(245,158,11,0.5)' : 'var(--border-soft)'};border-radius:10px;background:var(--card-inner-bg)">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px">
                <strong style="font-size:12px">${esc(en ? 'Isolated Local Proxy (No Conflict)' : 'پروکسی محلی مجزا (بدون تداخل با پروکسی اصلی)')}</strong>
                <span class="nav-badge" style="font-size:10px;${portConflict ? 'background:rgba(245,158,11,0.18);color:#f59e0b' : 'background:rgba(16,185,129,0.14);color:#10b981'}">
                  ${esc(portConflict ? (en ? `Conflict with :${mainMixedPort}` : `تداخل با پورت اصلی :${mainMixedPort}`) : (en ? `Main: :${mainMixedPort} · Isolated: :${isolatedPort}` : `اصلی: :${mainMixedPort} · مجزا: :${isolatedPort}`))}
                </span>
              </div>
              <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
                <input class="input ltr" id="ffm-isolated-url" readonly value="${esc(isolatedProxyUrl)}" style="flex:1 1 180px;font-size:12px;padding:6px 10px">
                <button type="button" class="btn ghost small" id="ffm-copy-isolated">${esc(en ? 'Copy' : 'کپی')}</button>
                <button type="button" class="btn ghost small" id="ffm-test-isolated">${esc(en ? 'Test Port' : 'تست پورت')}</button>
              </div>
              <p class="caption" id="ffm-isolated-hint" style="margin:6px 0 0;opacity:.85">
                ${esc(en
                  ? 'Connecting here runs Firefox VPN solely on this isolated SOCKS5 port without changing your active Sayeban connection.'
                  : 'اتصال در این پنجره فقط روی همین پورت مجزا اجرا می‌شود و پروکسی یا سرور فعال اصلی شما در سایه‌بان تغییر نمی‌کند.')}
              </p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
              <button type="button" class="btn primary" id="ffm-connect-btn" style="flex:1 1 180px">
                ${esc(en ? `Connect Isolated (:${isolatedPort})` : `اتصال مجزا روی پورت :${isolatedPort}`)}
              </button>
              <button type="button" class="btn ghost" id="ffm-addnode-btn">
                ${esc(en ? 'Add to Servers (No Switch)' : 'افزودن به سرورها (بدون تعویض)')}
              </button>
            </div>
          </div>
        </div>
      `;

      // Core controls
      bodyEl.querySelector('#ffm-refresh-btn')?.addEventListener('click', renderModalBody);
      bodyEl.querySelector('#ffm-install-btn')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        notify(en ? 'Downloading Firefox VPN core...' : 'در حال دانلود و نصب هسته Firefox VPN...', 'info');
        try {
          await apiCall('POST', '/api/v3/configless/firefox/install', {});
          notify(en ? 'Core installed successfully' : 'هسته Firefox VPN با موفقیت نصب شد', 'ok');
          renderModalBody();
        } catch (err) { notify(err.message, 'err'); btn.disabled = false; }
      });
      bodyEl.querySelector('#ffm-start-btn')?.addEventListener('click', async () => {
        try {
          await apiCall('POST', '/api/v3/configless/firefox/start', {});
          notify(en ? 'Firefox VPN engine started' : 'هسته Firefox VPN راه‌اندازی شد', 'ok');
          if (typeof onNodesChanged === 'function') onNodesChanged();
          setTimeout(renderModalBody, 450);
        } catch (err) { notify(err.message, 'err'); }
      });
      bodyEl.querySelector('#ffm-stop-btn')?.addEventListener('click', async () => {
        try {
          stopPolling();
          await apiCall('POST', '/api/v3/configless/firefox/stop', {});
          notify(en ? 'Firefox VPN engine stopped' : 'هسته Firefox VPN متوقف شد', 'info');
          renderModalBody();
        } catch (err) { notify(err.message, 'err'); }
      });
      bodyEl.querySelector('#ffm-power-btn')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget; btn.disabled = true;
        try {
          await apiCall('POST', '/api/v3/configless/firefox/power', { on: !powerIsOn });
          notify(!powerIsOn ? (en ? 'VPN turned ON' : 'اتصال VPN روشن شد') : (en ? 'VPN turned OFF' : 'اتصال VPN قطع شد'), 'ok');
          setTimeout(renderModalBody, 500);
        } catch (err) { notify(err.message, 'err'); btn.disabled = false; }
      });
      bodyEl.querySelector('#ffm-test-btn')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget; btn.disabled = true;
        try {
          const res = await apiCall('POST', '/api/v3/configless/firefox/test', {});
          const r = res.result || {};
          lastTestSummary = r.ok
            ? (en ? `Connection test OK · ${r.latency_ms || r.latencyMs || '?'}ms` : `تست اتصال موفق · تاخیر: ${r.latency_ms || r.latencyMs || '?'}ms`)
            : (r.error || (en ? 'Connection test failed' : 'تست اتصال ناموفق بود'));
          notify(lastTestSummary, r.ok ? 'ok' : 'err');
          renderModalBody();
        } catch (err) { notify(err.message, 'err'); btn.disabled = false; }
      });

      // Auth tabs
      bodyEl.querySelectorAll('[data-ffm-authtab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          authTab = btn.dataset.ffmAuthtab || 'credentials';
          renderModalBody();
        });
      });

      // Account actions: activate, edit label, re-sign in, refresh, enable/disable, reorder, remove
      bodyEl.querySelectorAll('[data-ffm-activate]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          btn.disabled = true;
          try {
            await apiCall('POST', '/api/v3/configless/firefox/account/activate', { id: btn.dataset.ffmActivate, powerOn: true });
            notify(en ? 'Switched account & connected!' : 'اکانت فعال شد و اتصال برقرار گردید!', 'ok');
            if (typeof onNodesChanged === 'function') onNodesChanged();
            setTimeout(renderModalBody, 450);
          } catch (err) { notify(err.message, 'err'); btn.disabled = false; }
        });
      });
      bodyEl.querySelectorAll('[data-ffm-refresh-acc], [data-ffm-acc-refresh]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          btn.disabled = true;
          try {
            await apiCall('POST', '/api/v3/configless/firefox/account/refresh', { id: btn.dataset.ffmAccRefresh });
            notify(en ? 'Quota refreshed' : 'سهمیه اکانت تازه‌سازی شد', 'ok');
            renderModalBody();
          } catch (err) { notify(err.message, 'err'); btn.disabled = false; }
        });
      });
      bodyEl.querySelectorAll('[data-ffm-toggle]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          btn.disabled = true;
          const nextEnabled = btn.dataset.nextEnabled === '1';
          try {
            await apiCall('POST', '/api/v3/configless/firefox/account/enabled', { id: btn.dataset.ffmToggle, enabled: nextEnabled });
            notify(nextEnabled ? (en ? 'Account enabled' : 'اکانت فعال شد') : (en ? 'Account disabled' : 'اکانت غیرفعال شد'), 'ok');
            renderModalBody();
          } catch (err) { notify(err.message, 'err'); btn.disabled = false; }
        });
      });
      bodyEl.querySelectorAll('[data-ffm-move]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = btn.dataset.ffmMove;
          const delta = Number(btn.dataset.dir || 0);
          const ids = accounts.map((a) => String(a.id));
          const idx = ids.indexOf(id);
          const target = idx + delta;
          if (idx < 0 || target < 0 || target >= ids.length) return;
          const [moved] = ids.splice(idx, 1);
          ids.splice(target, 0, moved);
          try {
            await apiCall('POST', '/api/v3/configless/firefox/account/reorder', { ids });
            renderModalBody();
          } catch (err) { notify(err.message, 'err'); }
        });
      });
      bodyEl.querySelectorAll('[data-ffm-edit]').forEach((btn) => {
        btn.addEventListener('click', () => {
          confirmDeleteId = '';
          editingAccountId = btn.dataset.ffmEdit || '';
          renderModalBody();
        });
      });
      bodyEl.querySelectorAll('[data-ffm-edit-cancel]').forEach((btn) => {
        btn.addEventListener('click', () => { editingAccountId = ''; renderModalBody(); });
      });
      bodyEl.querySelectorAll('[data-ffm-edit-form]').forEach((form) => {
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const id = form.dataset.ffmEditForm;
          const label = (form.querySelector('[data-ffm-label-input]')?.value || '').trim();
          try {
            await apiCall('POST', '/api/v3/configless/firefox/account/label', { id, label });
            editingAccountId = '';
            notify(en ? 'Account label saved' : 'نام نمایشی اکانت ذخیره شد', 'ok');
            renderModalBody();
          } catch (err) { notify(err.message, 'err'); }
        });
      });
      bodyEl.querySelectorAll('[data-ffm-reauth]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = btn.dataset.ffmReauth;
          btn.disabled = true;
          try {
            const res = await apiCall('POST', '/api/v3/configless/firefox/signin/start', { accountId: id });
            editingAccountId = '';
            activeSignIn = res.session || { id: '', step: 'working' };
            renderModalBody();
            if (activeSignIn.id) scheduleSignInPoll(activeSignIn.id);
          } catch (err) { notify(err.message, 'err'); btn.disabled = false; }
        });
      });
      bodyEl.querySelectorAll('[data-ffm-del-ask]').forEach((btn) => {
        btn.addEventListener('click', () => {
          editingAccountId = '';
          confirmDeleteId = btn.dataset.ffmDelAsk || '';
          renderModalBody();
        });
      });
      bodyEl.querySelectorAll('[data-ffm-del-cancel]').forEach((btn) => {
        btn.addEventListener('click', () => { confirmDeleteId = ''; renderModalBody(); });
      });
      bodyEl.querySelectorAll('[data-ffm-del-confirm]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          btn.disabled = true;
          try {
            await apiCall('POST', '/api/v3/configless/firefox/account/remove', { id: btn.dataset.ffmDelConfirm });
            confirmDeleteId = '';
            notify(en ? 'Account removed' : 'اکانت با موفقیت حذف شد', 'ok');
            renderModalBody();
          } catch (err) { notify(err.message, 'err'); btn.disabled = false; }
        });
      });

      // Sign-in start form
      bodyEl.querySelector('#ffm-acc-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const msgEl = bodyEl.querySelector('#ffm-acc-msg');
        const submitBtn = bodyEl.querySelector('#ffm-acc-submit');
        if (submitBtn) submitBtn.disabled = true;
        if (msgEl) { msgEl.style.color = ''; msgEl.textContent = en ? 'Starting Mozilla sign-in...' : 'در حال شروع ورود به اکانت موزیلا...'; }
        const payload = authTab === 'token'
          ? {
            email: (bodyEl.querySelector('#ffm-email')?.value || '').trim(),
            sessionToken: (bodyEl.querySelector('#ffm-tok-val')?.value || '').trim(),
          }
          : {
            email: (bodyEl.querySelector('#ffm-email')?.value || '').trim(),
            password: bodyEl.querySelector('#ffm-password')?.value || '',
          };
        try {
          const res = await apiCall('POST', '/api/v3/configless/firefox/signin/start', payload);
          activeSignIn = res.session || res.data || null;
          renderModalBody();
          if (activeSignIn && activeSignIn.id && !['done', 'failed', 'cancelled'].includes(activeSignIn.step)) {
            scheduleSignInPoll(activeSignIn.id);
          }
        } catch (err) {
          if (msgEl) { msgEl.style.color = 'var(--danger-text)'; msgEl.textContent = err.message; }
          notify(err.message, 'err');
          if (submitBtn) submitBtn.disabled = false;
        }
      });

      // Interactive sign-in answer & cancel
      bodyEl.querySelector('#ffm-signin-answer-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!activeSignIn || !activeSignIn.id) return;
        const val = (bodyEl.querySelector('#ffm-signin-answer')?.value || '').trim();
        if (!val) return;
        try {
          const res = await apiCall('POST', `/api/v3/configless/firefox/signin/${encodeURIComponent(activeSignIn.id)}`, { value: val });
          activeSignIn = res.session || activeSignIn;
          renderModalBody();
          if (activeSignIn.id) scheduleSignInPoll(activeSignIn.id);
        } catch (err) { notify(err.message, 'err'); }
      });
      bodyEl.querySelector('#ffm-signin-cancel')?.addEventListener('click', async () => {
        stopPolling();
        if (activeSignIn && activeSignIn.id) {
          try { await apiCall('DELETE', `/api/v3/configless/firefox/signin/${encodeURIComponent(activeSignIn.id)}`, {}); } catch {}
        }
        activeSignIn = null;
        renderModalBody();
      });
      bodyEl.querySelector('#ffm-signin-dismiss')?.addEventListener('click', () => {
        stopPolling();
        activeSignIn = null;
        renderModalBody();
      });

      // Ports & settings
      bodyEl.querySelector('#ffm-save-ports')?.addEventListener('click', async () => {
        try {
          await apiCall('POST', '/api/v3/configless/firefox/config', {
            proxyPort: Number(bodyEl.querySelector('#ffm-proxy-port')?.value || 10810),
            dashboardPort: Number(bodyEl.querySelector('#ffm-dash-port')?.value || 10820),
            rotateQuotaPercent: Number(bodyEl.querySelector('#ffm-rot-pct')?.value || 95),
          });
          notify(en ? 'Ports saved & synced to user-data/config.json' : 'پورت‌ها ذخیره و در config.json همگام‌سازی شدند', 'ok');
          renderModalBody();
        } catch (err) { notify(err.message, 'err'); }
      });

      // Locations search, select, ping, refresh, connect
      bodyEl.querySelector('#ffm-loc-search')?.addEventListener('input', (e) => {
        searchQuery = e.target.value || '';
        const grid = bodyEl.querySelector('#ffm-loc-grid');
        if (!grid) return;
        const q = searchQuery.trim().toLowerCase();
        grid.querySelectorAll('.ffm-loc-btn').forEach((btn) => {
          const code = btn.dataset.ffmLoc || '';
          const txt = (btn.textContent || '').toLowerCase();
          btn.hidden = Boolean(q && !code.includes(q) && !txt.includes(q));
        });
      });
      bodyEl.querySelectorAll('[data-ffm-loc]').forEach((btn) => {
        btn.addEventListener('click', () => {
          selectedLocation = btn.dataset.ffmLoc || 'auto';
          bodyEl.querySelectorAll('[data-ffm-loc]').forEach((b) => b.classList.toggle('is-active', b === btn));
        });
      });
      bodyEl.querySelector('#ffm-reload-locs')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        try {
          const res = await apiCall('GET', '/api/v3/configless/firefox/locations');
          if (Array.isArray(res.locations) && res.locations.length) {
            locationsList = res.locations;
            locationsSource = res.source || 'mozilla-live';
            notify(en ? `Loaded ${locationsList.length} locations` : `${locationsList.length} موقعیت بارگذاری شد`, 'ok');
            renderModalBody();
          }
        } catch (err) { notify(err.message, 'err'); }
        finally { btn.disabled = false; }
      });
      bodyEl.querySelector('#ffm-ping-locs')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget; btn.disabled = true;
        notify(en ? 'Pinging locations via arman-vpn-core...' : 'در حال تست پینگ کشورها از طریق هسته محلی...', 'info');
        try {
          const codes = locationsList.map((l) => l.code).filter((c) => /^[a-z]{2}$/i.test(c));
          await apiCall('POST', '/api/v3/configless/firefox/locations/ping', { codes, fresh: true });
          const refreshed = await apiCall('GET', '/api/v3/configless/firefox/locations');
          if (Array.isArray(refreshed.locations) && refreshed.locations.length) {
            locationsList = refreshed.locations;
            locationsSource = refreshed.source || 'arman-local';
          }
          notify(en ? 'Location pings updated' : 'پینگ کشورها به‌روزرسانی شد', 'ok');
          renderModalBody();
        } catch (err) { notify(err.message, 'err'); btn.disabled = false; }
      });
      bodyEl.querySelector('#ffm-copy-isolated')?.addEventListener('click', () => {
        const val = bodyEl.querySelector('#ffm-isolated-url')?.value || isolatedProxyUrl;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(val).catch(() => {});
        }
        notify(en ? `Copied ${val}` : `آدرس ${val} کپی شد`, 'ok');
      });
      bodyEl.querySelector('#ffm-test-isolated')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const hint = bodyEl.querySelector('#ffm-isolated-hint');
        btn.disabled = true;
        try {
          const r = await apiCall('POST', '/api/v3/configless/firefox/test-isolated', { port: isolatedPort });
          const msg = r.ok
            ? (en
              ? `Isolated SOCKS5 :${r.port} reachable (${r.socks5Ready ? 'SOCKS5 OK' : 'TCP OK'} · ${r.latencyMs}ms)`
              : `پورت مجزای :${r.port} فعال است (${r.socks5Ready ? 'SOCKS5 آماده' : 'TCP متصل'} · ${r.latencyMs}ms)`)
            : (en
              ? `Isolated port :${r.port} is not listening yet (${r.error || 'offline'})`
              : `پورت مجزای :${r.port} هنوز پاسخ نمی‌دهد (${r.error || 'آفلاین'})`);
          if (hint) {
            hint.textContent = msg;
            hint.style.color = r.ok ? '#10b981' : 'var(--danger-text)';
          }
          notify(msg, r.ok ? 'ok' : 'err');
        } catch (err) {
          notify(err.message, 'err');
        } finally {
          btn.disabled = false;
        }
      });
      bodyEl.querySelector('#ffm-connect-btn')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        try {
          const res = await apiCall('POST', '/api/v3/configless/firefox/connect', {
            location: selectedLocation,
            isolated: true,
            addNode: false,
            proxyPort: isolatedPort,
          });
          const pMsg = res.portBumped
            ? (en ? ` (auto-moved to :${res.proxyPort} to avoid conflict)` : ` (برای جلوگیری از تداخل به پورت :${res.proxyPort} منتقل شد)`)
            : '';
          notify(
            res.coreSynced
              ? (en ? `Connected isolated on ${res.isolatedProxyUrl}${pMsg}` : `روی پورت مجزای ${res.isolatedProxyUrl} متصل شد${pMsg}`)
              : (en ? `Isolated port ${res.isolatedProxyUrl} ready${pMsg}. Start core & sign in if prompted.` : `پورت مجزای ${res.isolatedProxyUrl} آماده شد${pMsg}؛ در صورت نیاز هسته را اجرا و اکانت را وارد کنید.`),
            'ok'
          );
          setTimeout(renderModalBody, 450);
        } catch (err) { notify(err.message, 'err'); btn.disabled = false; }
      });
      bodyEl.querySelector('#ffm-addnode-btn')?.addEventListener('click', async () => {
        try {
          await apiCall('POST', '/api/v3/configless/firefox/config', { preferredLocation: selectedLocation });
          await apiCall('POST', '/api/v3/configless/firefox/add-node', { port: isolatedPort });
          notify(en ? 'Added to server list without changing active proxy' : 'به لیست سرورها اضافه شد (پروکسی فعال شما تغییر نکرد)', 'ok');
          if (typeof onNodesChanged === 'function') onNodesChanged();
        } catch (err) { notify(err.message, 'err'); }
      });
    }

    await renderModalBody();
  }

  async function fetchRiseupServers({ toast, onNodesChanged } = {}) {
    const en = isEn();
    const notify = (msg, kind = 'ok') => { if (typeof toast === 'function') toast(msg, kind); };
    notify(en ? 'Fetching live RiseupVPN gateways & certificate...' : 'در حال دریافت سرورها و گواهی ناشناس از RiseupVPN...', 'info');
    try {
      const res = await apiCall('POST', '/api/v3/configless/riseup/fetch', { maxNodes: 6 });
      notify(
        en
          ? `Added/updated ${res.totalFetched} RiseupVPN OpenVPN servers`
          : `${res.totalFetched} سرور واقعی RiseupVPN (OpenVPN) به لیست سرورها اضافه/به‌روز شد`,
        'ok'
      );
      if (typeof onNodesChanged === 'function') await onNodesChanged();
      return res;
    } catch (err) {
      notify(err.message, 'err');
      throw err;
    }
  }

  async function renderConfiglessPanel(container, { toast, onNodesChanged, onNavigate, onOpenWireGuardModal } = {}) {
    if (!container) return;
    const en = isEn();
    container.innerHTML = `<div class="card"><p class="caption" style="margin:0">${esc(en ? 'Loading config-free VPN status...' : 'در حال خواندن وضعیت روش‌های اتصال بدون کانفیگ...')}</p></div>`;

    let data;
    try {
      data = await apiCall('GET', '/api/v3/configless/status');
    } catch (err) {
      container.innerHTML = `<div class="card"><div class="ed-error">${esc(err.message)}</div></div>`;
      return;
    }

    const ae = data.aether || {};
    const aeCfg = ae.settings || {};
    const aeBin = ae.binary || {};
    const aeRun = ae.runtime || {};

    const ff = data.firefoxVpn || {};
    const ffCfg = ff.settings || {};
    const ffBin = ff.binary || {};
    const ffRun = ff.runtime || {};
    const ffDash = ff.dashboardInfo || {};
    const ffAccountCount = Array.isArray(ffDash.accounts) ? ffDash.accounts.length : (ffDash.hasAccount ? 1 : 0);

    const alts = Array.isArray(data.alternatives) ? data.alternatives : [];

    const statusBadge = (running, installed) => {
      if (running) return `<span class="nav-badge" style="background:rgba(16,185,129,0.18);color:#10b981">${esc(en ? 'Running' : 'در حال اجرا')}</span>`;
      if (installed) return `<span class="nav-badge">${esc(en ? 'Installed' : 'نصب‌شده')}</span>`;
      return `<span class="nav-badge" style="background:rgba(245,158,11,0.16);color:#f59e0b">${esc(en ? 'Not Installed' : 'نصب‌نشده')}</span>`;
    };

    const transportLabels = {
      masque: en ? 'MASQUE (HTTP/3 & HTTP/2 — Default)' : 'MASQUE (پوشش HTTP/3 و HTTP/2 — پیشنهادی)',
      wg: en ? 'WireGuard (Direct UDP)' : 'WireGuard (مستقیم UDP)',
      gool: en ? 'Gool (WireGuard inside MASQUE + NAT64)' : 'Gool (تودرتو: WireGuard درون MASQUE)',
    };
    const transportHints = {
      masque: en
        ? 'Disguises WARP tunnel traffic as standard HTTPS/QUIC web traffic (best when plain WireGuard UDP is blocked).'
        : 'ترافیک تونل WARP را به‌شکل وب عادی HTTPS/QUIC مخفی می‌کند؛ بهترین گزینه وقتی WireGuard مستقیم مسدود است.',
      wg: en
        ? 'Direct Cloudflare WireGuard over UDP — lowest overhead when your ISP does not throttle UDP.'
        : 'اتصال مستقیم WireGuard روی UDP با کمترین سربار؛ مناسب اینترنت‌هایی که UDP را محدود نمی‌کنند.',
      gool: en
        ? 'Double-hop mode wrapping WireGuard inside MASQUE with NAT64 fallback to change your exit IP and bypass strict DPI.'
        : 'حالت دولایه (WireGuard درون MASQUE با پشتیبانی NAT64) برای تغییر IP خروجی و عبور از فیلترینگ بسیار سخت.',
    };
    const scanLabels = {
      turbo: en ? 'Turbo (Fastest)' : 'Turbo (سریع‌ترین)',
      balanced: en ? 'Balanced (Default)' : 'Balanced (متعادل — پیش‌فرض)',
      thorough: en ? 'Thorough (Deep scan)' : 'Thorough (اسکن عمیق)',
      stealth: en ? 'Stealth (Low footprint)' : 'Stealth (آرام و کم‌ردپا)',
      ironclad: en ? 'Ironclad (Real tunnel + HTTP probe)' : 'Ironclad (تست واقعی تونل و درخواست HTTP)',
    };
    const scanHints = {
      turbo: en ? 'Fast quick scan — picks the first responsive endpoints within seconds.' : 'اسکن سریع برای اتصال فوری با اولین Endpoint پاسخ‌گو.',
      balanced: en ? 'Good mix of speed and reliability for daily connections.' : 'تعادل خوب میان سرعت یافتن سرور و پایداری اتصال روزمره.',
      thorough: en ? 'Tests a broader IP pool to uncover cleaner routes during heavy throttling.' : 'آزمایش استخر وسیع‌تر برای یافتن مسیرهای سالم‌تر هنگام اختلال شدید.',
      stealth: en ? 'Slower rate-limited probes to avoid triggering ISP DPI heuristics.' : 'اسکن آرام و کم‌سرعت برای جلوگیری از شناسایی توسط سیستم‌های فیلترینگ.',
      ironclad: en ? 'Builds real test tunnels and sends an actual HTTP request before accepting an endpoint.' : 'پیش از قبول هر IP، تونل واقعی برقرار کرده و درخواست HTTP آزمایشی می‌فرستد (دقیق‌ترین حالت).',
    };

    const ffStep1Done = Boolean(ffBin.installed);
    const ffStep2Done = Boolean(ffRun.status === 'running' || ffRun.proxyPortOpen || ffRun.dashboardPortOpen);
    const ffStep3Done = Boolean(ffDash.reachable && ffAccountCount > 0);
    const ffStep4Done = Boolean(ffStep2Done && ffRun.proxyPortOpen);

    container.innerHTML = `
      <div class="cl-intro-card card" style="margin-bottom:16px">
        <div class="card-head-row" style="flex-wrap:wrap;gap:10px">
          <div>
            <h3 class="card-title" style="margin:0">${esc(en ? 'Config-Free VPN Hub (No Subscription Required)' : 'مرکز اتصال بدون کانفیگ (بدون نیاز به خرید اشتراک)')}</h3>
            <p class="caption" style="margin:4px 0 0">${esc(en
              ? 'Use Aether (Cloudflare WARP/MASQUE), Firefox VPN (built-in modal), RiseupVPN (live fetch), or ProtonVPN (.conf import) directly inside Sayeban.'
              : 'اینجا می‌توانید مستقیماً با Aether (کلودفلر WARP/MASQUE)، Firefox VPN (مودال داخلی اکانت و کشورها)، RiseupVPN (دریافت زنده داخلی) و ProtonVPN (ایمپورت .conf) وصل شوید.')}</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn ghost small" id="cl-refresh-all">${esc(en ? 'Refresh Status' : 'به‌روزرسانی وضعیت')}</button>
          </div>
        </div>
      </div>

      <div class="grid-2" style="gap:16px">
        <!-- Card 1: Aether (Cloudflare WARP / MASQUE / Gool) -->
        <section class="card" id="cl-aether-card" style="border-color:rgba(45,212,191,0.34)">
          <div class="card-head-row" style="gap:8px;flex-wrap:wrap">
            <div>
              <h3 class="card-title" style="margin:0">Aether · Cloudflare WARP (MASQUE / Gool)</h3>
              <div class="caption ltr" style="margin-top:2px">WARP over HTTPS/QUIC · No Account</div>
            </div>
            ${statusBadge(aeRun.status === 'running' || aeRun.portOpen, aeBin.installed)}
          </div>
          <p class="caption" style="margin-top:8px">
            ${esc(en
              ? 'No account required. Wraps free Cloudflare WARP inside HTTPS/MASQUE so it works even when standard WireGuard is blocked, and can nest Tor or another WARP hop inside.'
              : 'بدون نیاز به اکانت یا کانفیگ. سرویس رایگان Cloudflare WARP را داخل HTTPS/MASQUE استتار می‌کند تا حتی هنگام مسدود بودن WireGuard وصل شود. قابلیت Usque هم داخل همین هسته پوشش داده شده است.')}
          </p>
          <div class="caption" style="margin-bottom:10px">
            ${aeBin.installed
              ? esc(`${en ? 'Binary' : 'فایل اجرایی'}: ${aeBin.version || (en ? 'installed' : 'نصب‌شده')} · ${fmtBytes(aeBin.sizeBytes)}`)
              : esc(en ? 'Click "Download & Install" once to fetch the Aether core binary directly inside Sayeban.' : 'برای استفاده مستقیم داخل سایه‌بان، یک‌بار روی «دانلود و نصب» کلیک کنید.')}
          </div>

          <div class="grid-2" style="gap:10px">
            <label class="field" style="margin:0">
              <span>${esc(en ? 'Tunnel Transport' : 'پروتکل تونل')}</span>
              <select class="input" id="cl-ae-transport">
                ${(ae.transports || ['masque', 'wg', 'gool']).map((tr) => `<option value="${esc(tr)}" ${aeCfg.transport === tr ? 'selected' : ''}>${esc(transportLabels[tr] || tr)}</option>`).join('')}
              </select>
            </label>
            <label class="field" style="margin:0">
              <span>${esc(en ? 'Endpoint Scan Mode' : 'حالت اسکن مسیر')}</span>
              <select class="input" id="cl-ae-scan">
                ${(ae.scanModes || ['turbo', 'balanced', 'thorough', 'stealth', 'ironclad']).map((sm) => `<option value="${esc(sm)}" ${aeCfg.scanMode === sm ? 'selected' : ''}>${esc(scanLabels[sm] || sm)}</option>`).join('')}
              </select>
            </label>
          </div>
          <div class="cl-hint-box" id="cl-ae-mode-hint">
            <div><strong>${esc(en ? 'Transport:' : 'پروتکل:')}</strong> <span id="cl-ae-tr-hint">${esc(transportHints[aeCfg.transport || 'masque'] || '')}</span></div>
            <div><strong>${esc(en ? 'Scan:' : 'اسکن:')}</strong> <span id="cl-ae-sc-hint">${esc(scanHints[aeCfg.scanMode || 'balanced'] || '')}</span></div>
          </div>

          <div class="grid-2" style="gap:10px;margin-top:10px">
            <label class="field" style="margin:0">
              <span>${esc(en ? 'Local SOCKS5 Port' : 'پورت محلی SOCKS5')}</span>
              <input class="input ltr" type="number" min="1024" max="65535" id="cl-ae-port" value="${esc(aeCfg.port || 1819)}">
            </label>
            <label class="field" style="margin:0">
              <span>${esc(en ? 'Zero Trust Team (optional)' : 'تیم Zero Trust (اختیاری)')}</span>
              <input class="input ltr" id="cl-ae-team" placeholder="my-team" value="${esc(aeCfg.team || '')}">
            </label>
          </div>
          <label class="field" style="margin-top:10px">
            <span>${esc(en ? 'Handshake-Via Relay (optional)' : 'رله کمکی دست‌تکانی / handshake-via (اختیاری)')}</span>
            <input class="input ltr" id="cl-ae-handoff" placeholder="socks5://127.0.0.1:10808" value="${esc(aeCfg.handshakeVia || '')}">
          </label>
          <div style="display:flex;flex-wrap:wrap;gap:14px;margin:10px 0">
            <label class="check-row"><input type="checkbox" id="cl-ae-noize" ${aeCfg.noize ? 'checked' : ''}><span>${esc(en ? 'Packet Obfuscation (--noize)' : 'مبهم‌سازی بسته‌ها (--noize)')}</span></label>
            <label class="check-row"><input type="checkbox" id="cl-ae-tor" ${aeCfg.torInside ? 'checked' : ''}><span>${esc(en ? 'Nest Tor Inside (--tor)' : 'عبور Tor از داخل تونل (--tor)')}</span></label>
            <label class="check-row"><input type="checkbox" id="cl-ae-autonode" ${aeCfg.autoAddNode !== false ? 'checked' : ''}><span>${esc(en ? 'Auto-add as Sayeban server' : 'افزودن خودکار به لیست سرورها')}</span></label>
          </div>
          ${aeRun.lastError ? `<div class="ed-error" style="margin-bottom:10px">${esc(aeRun.lastError)}</div>` : ''}
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
            <button type="button" class="btn ghost small" id="cl-ae-save">${esc(en ? 'Save Settings' : 'ذخیره تنظیمات')}</button>
            <button type="button" class="btn ghost small" id="cl-ae-install">${esc(aeBin.installed ? (en ? 'Update Binary' : 'به‌روزرسانی باینری') : (en ? 'Download & Install' : 'دانلود و نصب'))}</button>
            ${aeRun.status === 'running'
              ? `<button type="button" class="btn danger-ghost small" id="cl-ae-stop">${esc(en ? 'Stop Aether' : 'توقف Aether')}</button>`
              : `<button type="button" class="btn primary small" id="cl-ae-start">${esc(en ? 'Start Aether' : 'شروع اتصال Aether')}</button>`}
            <button type="button" class="btn ghost small" id="cl-ae-addnode">${esc(en ? 'Add to Servers' : 'افزودن به سرورها')}</button>
          </div>
          <div class="caption ltr" style="margin-top:8px">SOCKS5: 127.0.0.1:${esc(aeCfg.port || 1819)} ${aeRun.portOpen ? '● OPEN' : '○ CLOSED'}${aeRun.pid ? ` · PID ${esc(aeRun.pid)}` : ''}</div>
          ${aeRun.logs && aeRun.logs.length ? `<pre class="input ltr" style="margin-top:8px;max-height:110px;overflow:auto;font-size:10.5px;white-space:pre-wrap">${esc(aeRun.logs.slice(-15).join('\n'))}</pre>` : ''}
        </section>

        <!-- Card 2: Firefox VPN (Built-in Modal Launcher) -->
        <section class="card" id="cl-firefox-card" style="border-color:rgba(249,115,22,0.36);display:flex;flex-direction:column;justify-content:space-between">
          <div>
            <div class="card-head-row" style="gap:8px;flex-wrap:wrap">
              <div>
                <h3 class="card-title" style="margin:0">🦊 Firefox VPN · Mozilla IP Protection</h3>
                <div class="caption" style="margin-top:2px">${esc(en ? 'Fastly HTTP/2 & HTTP/3 · In-App Modal' : 'شبکه پرسرعت Fastly · مدیریت کامل داخل مودال سایه‌بان')}</div>
              </div>
              ${statusBadge(ffRun.status === 'running' || ffRun.proxyPortOpen || ffRun.dashboardPortOpen, ffBin.installed)}
            </div>
            <p class="caption" style="margin-top:8px">
              ${esc(en
                ? 'Connect via a free Mozilla account with country selection (Auto / Germany / Netherlands / UK / US & more). Everything opens in a clean built-in modal — no external form or redirect.'
                : 'با یک اکانت رایگان فایرفاکس، به سرورهای موزیلا در کشورهای مختلف (خودکار، آلمان، هلند، بریتانیا، آمریکا و...) وصل شوید. افزودن اکانت و انتخاب کشور مستقیماً داخل یک مودال ساده در سایه‌بان انجام می‌شود.')}
            </p>

            <div class="cl-steps-bar">
              <div class="cl-step ${ffStep1Done ? 'is-done' : ''}"><span>1</span><small>${esc(en ? 'Install Core' : 'نصب هسته')}</small></div>
              <div class="cl-step ${ffStep2Done ? 'is-done' : ''}"><span>2</span><small>${esc(en ? 'Start Engine' : 'اجرای هسته')}</small></div>
              <div class="cl-step ${ffStep3Done ? 'is-done' : ''}"><span>3</span><small>${esc(en ? 'Mozilla Account' : 'اکانت فایرفاکس')}</small></div>
              <div class="cl-step ${ffStep4Done ? 'is-done' : ''}"><span>4</span><small>${esc(en ? 'Pick & Connect' : 'انتخاب کشور')}</small></div>
            </div>

            <div class="cl-hint-box" style="margin-bottom:12px">
              <div>
                <strong>${esc(en ? 'Current Status:' : 'وضعیت فعلی:')}</strong>
                <span>${esc(
                  ffAccountCount > 0
                    ? (en ? `${ffAccountCount} account(s) ready · Location: ${String(ffCfg.preferredLocation || 'auto').toUpperCase()}` : `${ffAccountCount} اکانت آماده · کشور فعلی: ${String(ffCfg.preferredLocation || 'auto').toUpperCase()}`)
                    : (ffBin.installed
                      ? (en ? 'Core installed — open the modal to start and link your Mozilla account.' : 'هسته نصب شده است — مودال را باز کنید تا هسته اجرا و اکانت فایرفاکس اضافه شود.')
                      : (en ? 'Open the built-in modal to install the engine, link your account, and pick a country.' : 'برای نصب هسته، افزودن اکانت و انتخاب کشور روی دکمه زیر بزنید.'))
                )}</span>
              </div>
              <div class="caption ltr" style="opacity:.8">SOCKS5 127.0.0.1:${esc(ffCfg.proxyPort || 10810)} ${ffRun.proxyPortOpen ? '● OPEN' : '○ CLOSED'}</div>
            </div>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
            <button type="button" class="btn primary" id="cl-ff-open-modal" style="flex:1 1 200px">
              🦊 ${esc(en ? 'Manage Account & Connect (Modal)' : 'افزودن اکانت و اتصال (مودال داخلی)')}
            </button>
            ${ffRun.status === 'running'
              ? `<button type="button" class="btn danger-ghost small" id="cl-ff-stop">${esc(en ? 'Stop' : 'توقف')}</button>`
              : ''}
            <button type="button" class="btn ghost small" id="cl-riseup-quick">
              ${esc(en ? 'Fetch RiseupVPN' : 'دریافت RiseupVPN')}
            </button>
          </div>
        </section>

        <!-- Card 3: Actionable Comparison of ALL Config-Free VPN Options -->
        <section class="card" style="grid-column:1 / -1">
          <div class="card-head-row" style="gap:8px;flex-wrap:wrap">
            <div>
              <h3 class="card-title" style="margin:0">${esc(en ? 'All Config-Free VPN Methods (Direct Launch)' : 'همه روش‌های اتصال بدون کانفیگ (مقایسه و اجرای مستقیم)')}</h3>
              <p class="caption" style="margin:4px 0 0">${esc(en ? 'Click any row button to open the built-in tool, fetch live servers, or read why closed-protocol apps cannot be embedded natively.' : 'روی دکمه عملیات هر ردیف بزنید تا همان روش مستقیماً داخل سایه‌بان باز شود یا وضعیت پیاده‌سازی داخلی آن را ببینید.')}</p>
            </div>
            <span class="nav-badge">${esc(en ? `${alts.length} options` : `${alts.length} روش`)}</span>
          </div>
          <div style="overflow:auto;margin-top:10px">
            <table class="table" style="width:100%;border-collapse:collapse;font-size:12.5px">
              <thead>
                <tr>
                  <th style="text-align:${en ? 'left' : 'right'};padding:8px">${esc(en ? 'Service / Core' : 'سرویس / هسته')}</th>
                  <th style="text-align:${en ? 'left' : 'right'};padding:8px">${esc(en ? 'Protocol' : 'پروتکل')}</th>
                  <th style="text-align:${en ? 'left' : 'right'};padding:8px">${esc(en ? 'Account' : 'نیاز به اکانت')}</th>
                  <th style="text-align:${en ? 'left' : 'right'};padding:8px">${esc(en ? 'Status' : 'وضعیت')}</th>
                  <th style="text-align:${en ? 'left' : 'right'};padding:8px">${esc(en ? 'Notes' : 'توضیحات')}</th>
                  <th style="text-align:center;padding:8px;white-space:nowrap">${esc(en ? 'Action' : 'عملیات')}</th>
                </tr>
              </thead>
              <tbody>
                ${alts.map((a, idx) => {
                  const actLabel = en ? (a.actionEn || (a.actionType === 'external' ? 'Open Link' : 'Open')) : (a.actionFa || (a.actionType === 'external' ? 'مشاهده' : 'استفاده'));
                  let actionHtml = '—';
                  if (a.actionType === 'external' && a.actionUrl) {
                    actionHtml = `<a class="btn ghost small" href="${esc(a.actionUrl)}" target="_blank" rel="noopener noreferrer">${esc(actLabel)} ↗</a>`;
                  } else if (['scroll', 'nav', 'firefox-modal', 'riseup-fetch', 'wg-modal'].includes(a.actionType)) {
                    actionHtml = `<button type="button" class="btn ${a.status === 'integrated' ? 'primary' : 'ghost'} small" data-cl-alt-idx="${idx}">${esc(actLabel)}</button>`;
                  }
                  return `
                  <tr style="border-top:1px solid var(--line)">
                    <td style="padding:8px"><strong>${esc(en ? a.nameEn : a.nameFa)}</strong><div class="caption ltr">${esc(a.repo)}</div></td>
                    <td class="ltr" style="padding:8px;font-size:11.5px">${esc(a.protocol)}</td>
                    <td style="padding:8px">${esc(en ? a.authEn : a.authFa)}</td>
                    <td style="padding:8px">
                      <span class="nav-badge" style="${a.status === 'integrated' ? 'background:rgba(16,185,129,0.16);color:#10b981' : ''}">${esc(a.status === 'integrated' ? (en ? 'Integrated' : 'داخلی / فعال') : (en ? 'External / Note' : 'محدودیت خارجی'))}</span>
                    </td>
                    <td style="padding:8px" class="caption">${esc(en ? a.noteEn : a.noteFa)}</td>
                    <td style="padding:8px;text-align:center;white-space:nowrap">${actionHtml}</td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    `;

    const notify = (msg, kind = 'ok') => { if (typeof toast === 'function') toast(msg, kind); };
    const reload = () => renderConfiglessPanel(container, { toast, onNodesChanged, onNavigate, onOpenWireGuardModal });

    container.querySelector('#cl-refresh-all')?.addEventListener('click', reload);
    container.querySelector('#cl-ff-open-modal')?.addEventListener('click', () => {
      openFirefoxVpnModal({
        toast,
        onNodesChanged: async () => {
          if (typeof onNodesChanged === 'function') await onNodesChanged();
          reload();
        },
      });
    });
    container.querySelector('#cl-ff-stop')?.addEventListener('click', async () => {
      try {
        await apiCall('POST', '/api/v3/configless/firefox/stop', {});
        notify(en ? 'Firefox VPN stopped' : 'هسته Firefox VPN متوقف شد', 'info');
        reload();
      } catch (err) { notify(err.message, 'err'); }
    });
    container.querySelector('#cl-riseup-quick')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      try { await fetchRiseupServers({ toast, onNodesChanged }); } catch {}
      finally { btn.disabled = false; }
    });

    // Dynamic hints for Aether transport & scan selectors
    container.querySelector('#cl-ae-transport')?.addEventListener('change', (e) => {
      const hint = container.querySelector('#cl-ae-tr-hint');
      if (hint) hint.textContent = transportHints[e.target.value] || '';
    });
    container.querySelector('#cl-ae-scan')?.addEventListener('change', (e) => {
      const hint = container.querySelector('#cl-ae-sc-hint');
      if (hint) hint.textContent = scanHints[e.target.value] || '';
    });

    // Actionable comparison table handlers
    container.querySelectorAll('[data-cl-alt-idx]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const alt = alts[Number(btn.dataset.clAltIdx)];
        if (!alt) return;
        if (alt.actionType === 'firefox-modal') {
          openFirefoxVpnModal({ toast, onNodesChanged });
        } else if (alt.actionType === 'riseup-fetch') {
          btn.disabled = true;
          try { await fetchRiseupServers({ toast, onNodesChanged }); } catch {}
          finally { btn.disabled = false; }
        } else if (alt.actionType === 'wg-modal') {
          if (typeof onOpenWireGuardModal === 'function') {
            onOpenWireGuardModal();
          } else if (typeof onNavigate === 'function') {
            onNavigate('configs', null, '#cfg-wg-btn');
          } else {
            notify(en ? 'Open Servers → Add → WireGuard .conf' : 'از منوی سرورها ← افزودن ← وایرگارد .conf فایل خود را وارد کنید.', 'info');
          }
        } else if (alt.actionType === 'scroll' && alt.actionTarget) {
          flashCard(container.querySelector(alt.actionTarget));
        } else if (alt.actionType === 'nav') {
          if (typeof onNavigate === 'function') {
            onNavigate(alt.actionView || 'extensions', alt.actionExtTab || 'free', alt.actionTarget || null);
          } else {
            notify(en ? 'Open the matching tab to use this tool.' : 'برای استفاده، تب مربوطه را باز کنید.', 'info');
          }
        }
      });
    });

    const readAetherForm = () => ({
      transport: container.querySelector('#cl-ae-transport')?.value || 'masque',
      scanMode: container.querySelector('#cl-ae-scan')?.value || 'balanced',
      port: Number(container.querySelector('#cl-ae-port')?.value || 1819),
      team: (container.querySelector('#cl-ae-team')?.value || '').trim(),
      handshakeVia: (container.querySelector('#cl-ae-handoff')?.value || '').trim(),
      noize: Boolean(container.querySelector('#cl-ae-noize')?.checked),
      torInside: Boolean(container.querySelector('#cl-ae-tor')?.checked),
      autoAddNode: Boolean(container.querySelector('#cl-ae-autonode')?.checked),
    });

    container.querySelector('#cl-ae-save')?.addEventListener('click', async () => {
      try {
        await apiCall('POST', '/api/v3/configless/aether/config', readAetherForm());
        notify(en ? 'Aether settings saved' : 'تنظیمات Aether ذخیره شد', 'ok');
        reload();
      } catch (err) { notify(err.message, 'err'); }
    });
    container.querySelector('#cl-ae-install')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget; btn.disabled = true;
      notify(en ? 'Downloading Aether binary...' : 'در حال دانلود باینری Aether...', 'info');
      try {
        await apiCall('POST', '/api/v3/configless/aether/install', {});
        notify(en ? 'Aether binary installed' : 'باینری Aether با موفقیت نصب شد', 'ok');
        reload();
      } catch (err) { notify(err.message, 'err'); btn.disabled = false; }
    });
    container.querySelector('#cl-ae-start')?.addEventListener('click', async () => {
      try {
        await apiCall('POST', '/api/v3/configless/aether/config', readAetherForm());
        await apiCall('POST', '/api/v3/configless/aether/start', {});
        notify(en ? 'Aether started' : 'Aether اجرا شد', 'ok');
        if (typeof onNodesChanged === 'function') onNodesChanged();
        reload();
      } catch (err) { notify(err.message, 'err'); }
    });
    container.querySelector('#cl-ae-stop')?.addEventListener('click', async () => {
      try {
        await apiCall('POST', '/api/v3/configless/aether/stop', {});
        notify(en ? 'Aether stopped' : 'Aether متوقف شد', 'info');
        reload();
      } catch (err) { notify(err.message, 'err'); }
    });
    container.querySelector('#cl-ae-addnode')?.addEventListener('click', async () => {
      try {
        await apiCall('POST', '/api/v3/configless/aether/add-node', { port: readAetherForm().port });
        notify(en ? 'Aether local SOCKS5 added to servers' : 'سرور محلی Aether (SOCKS5) به لیست سرورها اضافه شد', 'ok');
        if (typeof onNodesChanged === 'function') onNodesChanged();
      } catch (err) { notify(err.message, 'err'); }
    });
  }

  window.SayebanConfiglessUI = {
    renderConfiglessPanel,
    openFirefoxVpnModal,
    fetchRiseupServers,
  };
})();
