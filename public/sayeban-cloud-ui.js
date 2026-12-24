/* Sayeban Cloud Panel v4.0 — Dedicated 1-Click Cloudflare Worker Serverless UI */
(function () {
  'use strict';

  const TLS_PORTS = [443, 2053, 2083, 2087, 2096, 8443];
  const PANEL_THEMES = [
    { id: 'midnight-teal', fa: 'نیمه‌شب فیروزه‌ای', en: 'Midnight Teal' },
    { id: 'obsidian-violet', fa: 'ابسیدین بنفش', en: 'Obsidian Violet' },
    { id: 'emerald-cyber', fa: 'سایبر زمردی', en: 'Emerald Cyber' },
    { id: 'amber-carbon', fa: 'کربن کهربایی', en: 'Amber Carbon' },
    { id: 'royal-obsidian', fa: 'سلطنتی طلایی', en: 'Royal Obsidian' },
    { id: 'daylight-crisp', fa: 'روز شفاف', en: 'Daylight Crisp' },
    { id: 'crimson-ops', fa: 'عملیات زرشکی', en: 'Crimson Ops' },
    { id: 'aurora-jade', fa: 'شفق یشمی', en: 'Aurora Jade' },
  ];

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function isEn() {
    return window.I18N && window.I18N.getLang && window.I18N.getLang() === 'en';
  }

  function tx(key, fa, en) {
    if (window.I18N && window.I18N.t) {
      const v = window.I18N.t(key);
      if (v && v !== key) return v;
    }
    return isEn() ? en : fa;
  }

  function copy(text, toast) {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        if (toast) toast(isEn() ? 'Copied to clipboard' : 'در حافظه کپی شد', 'ok');
      }).catch(() => {});
    }
  }

  function renderCloudflarePanelHtml(bundle, opts = {}) {
    const en = isEn();
    const curTheme = document.documentElement.getAttribute('data-theme') || 'midnight-teal';
    const defaultTheme = PANEL_THEMES.some((p) => p.id === curTheme) ? curTheme : 'midnight-teal';
    const selectedTheme = opts.themeId || defaultTheme;
    const workerName = opts.workerName || (bundle && bundle.workerName) || 'sayeban-cloud-edge';
    const workerHost = opts.workerHost || (bundle && bundle.workerHost && !bundle.workerHost.endsWith('.workers.dev') ? bundle.workerHost : '');
    const cleanIps = opts.cleanIps || (bundle && Array.isArray(bundle.cleanIps) ? bundle.cleanIps.join(', ') : '');
    const proxyIp = opts.proxyIp || (bundle && bundle.proxyIp) || '';
    const activePorts = Array.isArray(opts.ports) && opts.ports.length ? opts.ports : ((bundle && bundle.ports) || [443, 2053, 8443]);
    const enableVless = opts.enableVless !== false;
    const enableTrojan = opts.enableTrojan !== false;
    const enableCover = opts.enableCoverPage !== false;
    const enableFrag = opts.fragmentHint !== false;
    const enableKv = opts.enableKv !== false;
    const importNode = opts.importNode !== false;

    return `
      <div class="scp-panel" style="display:flex;flex-direction:column;gap:12px">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
          <div>
            <strong style="font-size:14px">${esc(tx('cloudPanel.title', 'پنل ابری اختصاصی سایه‌بان (Cloudflare Worker)', 'Sayeban Cloud Panel (Cloudflare Worker)'))}</strong>
            <p class="caption" style="margin:3px 0 0">${esc(tx('cloudPanel.sub', 'ساخت و استقرار تک‌کلیک پنل اختصاصی سایه‌بان روی کلودفلیر با پشتیبانی VLESS-WS، Trojan-WS، لینک اشتراک و KV زنده', '1-click deployment of your dedicated Sayeban Cloudflare Worker with VLESS-WS, Trojan-WS, dynamic subscriptions, and optional KV live editing'))}</p>
          </div>
          <span class="nav-badge" style="background:var(--accent-soft);color:var(--teal);font-weight:700">v4.0 · ${esc(en ? '1-Click Deploy' : 'استقرار تک‌کلیک')}</span>
        </div>

        <div class="ed-grid">
          <label class="field">
            <span>${esc(tx('ext.cloudProvider', 'سرویس‌دهنده ابری', 'Cloud Provider'))}</span>
            <select class="input" id="worker-provider">
              <option value="cloudflare" selected>${esc(tx('cloudPanel.providerCf', 'پنل اختصاصی سایه‌بان (Cloudflare)', 'Sayeban Cloud Panel (Cloudflare)'))}</option>
              <option value="deno">${esc(tx('ext.cloudProviderDeno', 'Deno Deploy', 'Deno Deploy'))}</option>
              <option value="huggingface">${esc(tx('ext.cloudProviderHf', 'HuggingFace Spaces', 'HuggingFace Spaces'))}</option>
            </select>
          </label>
          <label class="field">
            <span>${esc(tx('cloudPanel.workerName', 'نام Worker (انگلیسی کوچک و خط تیره)', 'Worker Name (lowercase + hyphen)'))}</span>
            <input class="input ltr" id="scp-worker-name" placeholder="sayeban-cloud-edge" value="${esc(workerName)}">
          </label>
          <label class="field">
            <span>${esc(tx('cloudPanel.customDomain', 'دامنه اختصاصی (اختیاری)', 'Custom Domain (optional)'))}</span>
            <input class="input ltr" id="scp-worker-host" placeholder="edge.yourdomain.com" value="${esc(workerHost)}">
          </label>
          <label class="field">
            <span>${esc(tx('cloudPanel.panelTheme', 'تم پنل وب کلودفلیر', 'Embedded Panel Theme'))}</span>
            <select class="input" id="scp-theme">
              ${PANEL_THEMES.map((th) => `<option value="${th.id}" ${th.id === selectedTheme ? 'selected' : ''}>${esc(en ? th.en : th.fa)}</option>`).join('')}
            </select>
          </label>
          <label class="field">
            <span>${esc(tx('cloudPanel.cleanIps', 'IPهای تمیز (جدا با کاما)', 'Clean IP Pool (comma separated)'))}</span>
            <input class="input ltr" id="scp-clean-ips" placeholder="104.16.132.229, 172.64.150.1" value="${esc(cleanIps)}">
          </label>
          <label class="field">
            <span>${esc(tx('cloudPanel.proxyIp', 'ProxyIP کمکی (اختیاری)', 'Fallback ProxyIP (optional)'))}</span>
            <input class="input ltr" id="scp-proxy-ip" placeholder="cdn.example.net" value="${esc(proxyIp)}">
          </label>
        </div>

        <div style="padding:10px 12px;border:1px solid var(--border-soft);border-radius:10px;background:var(--card-inner-bg);display:flex;flex-direction:column;gap:8px">
          <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center">
            <label class="check-row" style="margin:0"><input type="checkbox" id="scp-vless" ${enableVless ? 'checked' : ''}><span>VLESS-WS (0-RTT)</span></label>
            <label class="check-row" style="margin:0"><input type="checkbox" id="scp-trojan" ${enableTrojan ? 'checked' : ''}><span>Trojan-WS</span></label>
            <label class="check-row" style="margin:0"><input type="checkbox" id="scp-cover" ${enableCover ? 'checked' : ''}><span>${esc(tx('cloudPanel.coverPage', 'صفحه استتار در ریشه /', 'Neutral cover page on /'))}</span></label>
            <label class="check-row" style="margin:0"><input type="checkbox" id="scp-frag" ${enableFrag ? 'checked' : ''}><span>${esc(tx('cloudPanel.fragHint', 'پیشنهاد Fragment / uTLS', 'Fragment / uTLS Hints'))}</span></label>
            <label class="check-row" style="margin:0"><input type="checkbox" id="scp-import" ${importNode ? 'checked' : ''}><span>${esc(tx('cloudPanel.autoImport', 'افزودن خودکار نودها به لیست سرورها', 'Import nodes into server list'))}</span></label>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
            <small class="caption" style="margin:0">${esc(tx('cloudPanel.tlsPorts', 'پورت‌های TLS کلودفلیر:', 'Cloudflare TLS Ports:'))}</small>
            ${TLS_PORTS.map((p) => `<label class="check-row" style="margin:0"><input type="checkbox" data-scp-port="${p}" ${activePorts.includes(p) ? 'checked' : ''}><span class="ltr">${p}</span></label>`).join('')}
          </div>
        </div>

        <div style="padding:12px;border:1px solid var(--border);border-radius:12px;background:var(--card-inner-bg);display:flex;flex-direction:column;gap:8px">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
            <strong style="font-size:12.5px;color:var(--teal)">${esc(tx('cloudPanel.deployBoxTitle', 'استقرار مستقیم با یک کلیک (Cloudflare API)', '1-Click Direct Deploy (Cloudflare API)'))}</strong>
            <small class="caption" style="margin:0">${esc(tx('cloudPanel.tokenNote', 'توکن در سیستم ذخیره نمی‌شود و فقط برای ارسال مستقیم به Cloudflare استفاده می‌گردد.', 'API Token is never stored locally and is only sent directly to Cloudflare.'))}</small>
          </div>
          <div class="ed-grid">
            <label class="field" style="margin:0">
              <span>${esc(tx('cloudPanel.accountId', 'Cloudflare Account ID', 'Cloudflare Account ID'))}</span>
              <input class="input ltr" id="scp-account-id" autocomplete="off" placeholder="32-char hex account id">
            </label>
            <label class="field" style="margin:0">
              <span>${esc(tx('cloudPanel.apiToken', 'Cloudflare API Token (Workers Scripts: Edit)', 'Cloudflare API Token (Workers Scripts: Edit)'))}</span>
              <input class="input ltr" id="scp-api-token" type="password" autocomplete="off" placeholder="••••••••••••••">
            </label>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:2px">
            <label class="check-row" style="margin:0"><input type="checkbox" id="scp-kv" ${enableKv ? 'checked' : ''}><span>${esc(tx('cloudPanel.bindKv', 'ساخت و اتصال خودکار KV (SAYEBAN_KV)', 'Auto-create & bind SAYEBAN_KV'))}</span></label>
            <button type="button" class="btn ghost small" id="scp-verify-btn">${esc(tx('cloudPanel.verifyBtn', 'تایید دسترسی', 'Verify Token'))}</button>
            <button type="button" class="btn primary small" id="scp-deploy-btn">${esc(tx('cloudPanel.deployBtn', 'استقرار تک‌کلیک در کلودفلیر', 'Deploy with 1 Click'))}</button>
            <button type="button" class="btn ghost small" id="scp-gen-btn">${esc(tx('cloudPanel.genOnlyBtn', 'فقط تولید اسکریپت (آفلاین)', 'Generate Script Only'))}</button>
          </div>
          <div id="scp-status-msg" class="caption" style="margin:0"></div>
        </div>

        ${bundle && bundle.workerScript ? `
          <div style="padding:12px;border:1px solid var(--border-soft);border-radius:12px;background:var(--card-inner-bg);display:flex;flex-direction:column;gap:8px">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
              <strong style="font-size:12.5px">${esc(tx('cloudPanel.resultTitle', 'خروجی پنل ابری سایه‌بان', 'Sayeban Cloud Panel Output'))}</strong>
              ${bundle.deployed ? `<span class="nav-badge" style="background:rgba(16,185,129,0.18);color:#10b981">${esc(en ? 'Deployed Live' : 'مستقر شد')} ${bundle.kvBound ? '· KV ✓' : ''}</span>` : `<span class="nav-badge">${esc(en ? 'Ready to Paste' : 'آماده استقرار')}</span>`}
            </div>
            <div class="ed-grid">
              <label class="field" style="margin:0">
                <span>${esc(tx('cloudPanel.panelUrl', 'آدرس پنل مدیریت اختصاصی', 'Panel URL'))}</span>
                <div style="display:flex;gap:6px"><input class="input ltr" readonly value="${esc(bundle.panelUrl || '')}" id="scp-out-panel"><button type="button" class="btn ghost small" data-scp-copy="scp-out-panel">${esc(en ? 'Copy' : 'کپی')}</button></div>
              </label>
              <label class="field" style="margin:0">
                <span>${esc(tx('cloudPanel.adminToken', 'توکن ورود به پنل (Admin Token)', 'Panel Admin Token'))}</span>
                <div style="display:flex;gap:6px"><input class="input ltr" readonly value="${esc(bundle.adminToken || '')}" id="scp-out-token"><button type="button" class="btn ghost small" data-scp-copy="scp-out-token">${esc(en ? 'Copy' : 'کپی')}</button></div>
              </label>
              <label class="field ed-span2" style="margin:0">
                <span>${esc(tx('cloudPanel.subUrl', 'لینک اشتراک زنده (URI)', 'Live Subscription URL (URI)'))}</span>
                <div style="display:flex;gap:6px;flex-wrap:wrap">
                  <input class="input ltr" readonly value="${esc(bundle.subscriptionUrl || '')}" id="scp-out-sub" style="flex:1 1 220px">
                  <button type="button" class="btn ghost small" data-scp-copy="scp-out-sub">URI</button>
                  <button type="button" class="btn ghost small" data-scp-raw="${esc(bundle.subSingboxUrl || '')}">sing-box</button>
                  <button type="button" class="btn ghost small" data-scp-raw="${esc(bundle.subClashUrl || '')}">Clash</button>
                </div>
              </label>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:6px">
              <button type="button" class="btn ghost small" data-scp-copy="worker-js-out">${esc(tx('ext.workerCopyScript', 'کپی اسکریپت کامل', 'Copy Worker Script'))}</button>
              ${bundle.shareLink ? `<button type="button" class="btn ghost small" data-scp-raw="${esc(bundle.shareLink)}">${esc(en ? 'Copy VLESS URI' : 'کپی لینک VLESS')}</button>` : ''}
              ${bundle.trojanShareLink ? `<button type="button" class="btn ghost small" data-scp-raw="${esc(bundle.trojanShareLink)}">${esc(en ? 'Copy Trojan URI' : 'کپی لینک Trojan')}</button>` : ''}
            </div>
            <textarea class="input ltr" id="worker-js-out" rows="5" readonly style="font-size:11px">${esc(bundle.workerScript)}</textarea>
          </div>
        ` : ''}
      </div>
    `;
  }

  function readForm(root) {
    const ports = Array.from(root.querySelectorAll('[data-scp-port]:checked')).map((el) => Number(el.dataset.scpPort)).filter(Boolean);
    const cleanRaw = (root.querySelector('#scp-clean-ips')?.value || '').trim();
    return {
      workerName: (root.querySelector('#scp-worker-name')?.value || 'sayeban-cloud-edge').trim(),
      workerHost: (root.querySelector('#scp-worker-host')?.value || '').trim(),
      themeId: root.querySelector('#scp-theme')?.value || 'midnight-teal',
      cleanIps: cleanRaw ? cleanRaw.split(/[\s,;]+/).filter(Boolean) : [],
      proxyIp: (root.querySelector('#scp-proxy-ip')?.value || '').trim(),
      enableVless: root.querySelector('#scp-vless') ? root.querySelector('#scp-vless').checked : true,
      enableTrojan: root.querySelector('#scp-trojan') ? root.querySelector('#scp-trojan').checked : true,
      enableCoverPage: root.querySelector('#scp-cover') ? root.querySelector('#scp-cover').checked : true,
      fragmentHint: root.querySelector('#scp-frag') ? root.querySelector('#scp-frag').checked : true,
      enableKv: root.querySelector('#scp-kv') ? root.querySelector('#scp-kv').checked : true,
      importNode: root.querySelector('#scp-import') ? root.querySelector('#scp-import').checked : true,
      ports: ports.length ? ports : [443],
      defaultLang: isEn() ? 'en' : 'fa',
      accountId: (root.querySelector('#scp-account-id')?.value || '').trim(),
      apiToken: (root.querySelector('#scp-api-token')?.value || '').trim(),
    };
  }

  function bindEvents(root, { api, toast, onBundle, onProviderChange }) {
    const setMsg = (msg, ok = true) => {
      const el = root.querySelector('#scp-status-msg');
      if (!el) return;
      el.textContent = msg || '';
      el.style.color = ok ? '#10b981' : 'var(--danger-text)';
    };

    root.querySelector('#worker-provider')?.addEventListener('change', (e) => {
      if (typeof onProviderChange === 'function') onProviderChange(e.target.value);
    });

    root.querySelector('#scp-verify-btn')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const form = readForm(root);
      btn.disabled = true;
      setMsg(isEn() ? 'Verifying Cloudflare credentials...' : 'در حال تایید دسترسی کلودفلیر...', true);
      try {
        const res = await api('POST', '/api/v3/cloud-panel/verify', {
          accountId: form.accountId,
          apiToken: form.apiToken,
        });
        const msg = isEn()
          ? `Connected! Account verified${res.subdomain ? ` (${res.subdomain}.workers.dev)` : ''}`
          : `دسترسی تایید شد${res.subdomain ? ` (${res.subdomain}.workers.dev)` : ''}`;
        setMsg(msg, true);
        if (toast) toast(msg, 'ok');
      } catch (err) {
        setMsg(err.message, false);
        if (toast) toast(err.message, 'err');
      } finally {
        btn.disabled = false;
      }
    });

    root.querySelector('#scp-gen-btn')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const form = readForm(root);
      btn.disabled = true;
      try {
        const res = await api('POST', '/api/v3/cloud-panel/generate', {
          workerName: form.workerName,
          workerHost: form.workerHost,
          themeId: form.themeId,
          cleanIps: form.cleanIps,
          proxyIp: form.proxyIp,
          enableVless: form.enableVless,
          enableTrojan: form.enableTrojan,
          enableCoverPage: form.enableCoverPage,
          fragmentHint: form.fragmentHint,
          importNode: form.importNode,
          ports: form.ports,
          defaultLang: form.defaultLang,
        });
        if (toast) toast(isEn() ? 'Sayeban Cloud Panel script generated!' : 'اسکریپت پنل اختصاصی سایه‌بان تولید شد!', 'ok');
        if (typeof onBundle === 'function') onBundle(res, form);
      } catch (err) {
        setMsg(err.message, false);
        if (toast) toast(err.message, 'err');
      } finally {
        btn.disabled = false;
      }
    });

    root.querySelector('#scp-deploy-btn')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const form = readForm(root);
      btn.disabled = true;
      setMsg(isEn() ? 'Deploying Sayeban Cloud Panel to Cloudflare...' : 'در حال استقرار مستقیم پنل سایه‌بان روی کلودفلیر...', true);
      try {
        const res = await api('POST', '/api/v3/cloud-panel/deploy', form);
        const msg = isEn()
          ? `Deployed! Panel: ${res.panelUrl}`
          : `با موفقیت مستقر شد! پنل: ${res.panelUrl}`;
        setMsg(msg, true);
        if (toast) toast(msg, 'ok');
        if (typeof onBundle === 'function') onBundle(res, form);
      } catch (err) {
        setMsg(err.message, false);
        if (toast) toast(err.message, 'err');
      } finally {
        btn.disabled = false;
      }
    });

    root.querySelectorAll('[data-scp-copy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = root.querySelector(`#${btn.dataset.scpCopy}`);
        copy(target ? target.value : '', toast);
      });
    });

    root.querySelectorAll('[data-scp-raw]').forEach((btn) => {
      btn.addEventListener('click', () => copy(btn.dataset.scpRaw || '', toast));
    });
  }

  window.SayebanCloudUI = {
    TLS_PORTS,
    PANEL_THEMES,
    renderCloudflarePanelHtml,
    bindEvents,
  };
})();
