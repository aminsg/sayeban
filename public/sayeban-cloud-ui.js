/* Sayeban Cloud Panel Pro v4.2 — Dedicated 1-Click Cloudflare Worker Serverless UI */
(function () {
  'use strict';

  const TLS_PORTS = [443, 2053, 2083, 2087, 2096, 8443];
  const UTLS_FPS = ['chrome', 'firefox', 'safari', 'ios', 'edge', 'random'];
  const ALPN_OPTS = ['http/1.1', 'h2,http/1.1', 'h3'];
  const FRAGMENT_PRESETS = {
    balanced: { packets: 'tlshello', length: '100-200', interval: '10-20' },
    aggressive: { packets: '1-3', length: '10-30', interval: '5-15' },
    stealth: { packets: 'tlshello', length: '20-50', interval: '10-25' },
  };
  const PANEL_THEMES = [
    { id: 'midnight-teal', fa: 'نیمه‌شب فیروزه‌ای', en: 'Midnight Teal' },
    { id: 'obsidian-violet', fa: 'ابسیدین بنفش', en: 'Obsidian Violet' },
    { id: 'emerald-cyber', fa: 'سایبر زمردی', en: 'Emerald Cyber' },
    { id: 'amber-carbon', fa: 'کربن کهربایی', en: 'Amber Carbon' },
    { id: 'daylight-crisp', fa: 'روز شفاف', en: 'Daylight Crisp' },
    { id: 'aero-glass', fa: 'آئرو شیشه‌ای', en: 'Aero Glass' },
    { id: 'paper-editorial', fa: 'کاغذی کلاسیک', en: 'Paper Editorial' },
    { id: 'bento-brutal', fa: 'بنتو بروتال', en: 'Bento Brutal' },
    { id: 'hud-command', fa: 'فرماندهی HUD', en: 'HUD Command' },
    { id: 'nordic-soft', fa: 'نوردیک نرم', en: 'Nordic Soft' },
    { id: 'synthwave-grid', fa: 'سینث‌ویو', en: 'Synthwave Grid' },
    { id: 'matrix-mono', fa: 'ماتریکس مونو', en: 'Matrix Mono' },
    { id: 'swiss-bauhaus', fa: 'سوئیس باوهاوس', en: 'Swiss Bauhaus' },
    { id: 'royal-obsidian', fa: 'سلطنتی طلایی', en: 'Royal Obsidian' },
    { id: 'oceanic-depth', fa: 'ژرفای اقیانوس', en: 'Oceanic Depth' },
    { id: 'solarized-warm', fa: 'سولارایزد گرم', en: 'Solarized Warm' },
    { id: 'sakura-mist', fa: 'مه ساکورا', en: 'Sakura Mist' },
    { id: 'blueprint-cad', fa: 'بلوپرینت مهندسی', en: 'Blueprint CAD' },
    { id: 'clay-neumorph', fa: 'نئومورفیک رسی', en: 'Clay Neumorph' },
    { id: 'stealth-oled', fa: 'مخفی OLED', en: 'Stealth OLED' },
    { id: 'crimson-ops', fa: 'عملیات زرشکی', en: 'Crimson Ops' },
    { id: 'aurora-jade', fa: 'شفق یشمی', en: 'Aurora Jade' },
    { id: 'desert-mirage', fa: 'سراب کویر', en: 'Desert Mirage' },
    { id: 'arctic-frost', fa: 'یخ‌زدگی قطبی', en: 'Arctic Frost' },
    { id: 'vapor-sunset', fa: 'غروب ویپور', en: 'Vapor Sunset' },
    { id: 'graphite-pro', fa: 'گرافیت حرفه‌ای', en: 'Graphite Pro' },
    { id: 'forest-sage', fa: 'مریم‌گلی جنگل', en: 'Forest Sage' },
    { id: 'cobalt-neon', fa: 'نئون کبالت', en: 'Cobalt Neon' },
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
    const proxyIps = opts.proxyIps || opts.proxyIp || (bundle && Array.isArray(bundle.proxyIps) ? bundle.proxyIps.join(', ') : ((bundle && bundle.proxyIp) || ''));
    const utlsFp = opts.utlsFp || (bundle && bundle.utlsFp) || 'chrome';
    const alpn = opts.alpn || (bundle && bundle.alpn) || 'http/1.1';
    const egressLabel = opts.egressLabel || (bundle && bundle.egressLabel) || '';
    const frag = opts.fragment || (bundle && bundle.fragment) || FRAGMENT_PRESETS.balanced;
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
            <strong style="font-size:14px">${esc(tx('cloudPanel.title', 'پنل ابری حرفه‌ای سایه‌بان (Cloudflare Worker)', 'Sayeban Cloud Panel Pro (Cloudflare Worker)'))}</strong>
            <p class="caption" style="margin:3px 0 0">${esc(tx('cloudPanel.sub', 'ساخت و استقرار تک‌کلیک پنل ۶ تبی سایه‌بان با ۲۸ تم، چندکاربره و سهمیه KV، چرخش ProxyIP، تنظیم Fragment/uTLS، ربات تلگرام و پشتیبان‌گیری', '1-click deployment of the 6-tab Sayeban Worker panel with 28 themes, multi-user KV quotas, rotating ProxyIP pool, Fragment/uTLS tuning, Telegram bot webhook, and backup/restore'))}</p>
          </div>
          <span class="nav-badge" style="background:var(--accent-soft);color:var(--teal);font-weight:700">v4.1 Pro · ${esc(en ? '28 Themes' : '۲۸ تم')}</span>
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
            <span>${esc(tx('cloudPanel.panelTheme', 'تم پنل وب کلودفلیر (۲۸ تم)', 'Embedded Panel Theme (28)'))}</span>
            <select class="input" id="scp-theme">
              ${PANEL_THEMES.map((th) => `<option value="${th.id}" ${th.id === selectedTheme ? 'selected' : ''}>${esc(en ? th.en : th.fa)}</option>`).join('')}
            </select>
          </label>
          <label class="field">
            <span style="display:flex;align-items:center;justify-content:space-between;gap:6px">
              <span>${esc(tx('cloudPanel.cleanIps', 'IPهای تمیز (جدا با کاما)', 'Clean IP Pool (comma separated)'))}</span>
              <button type="button" class="btn ghost small" id="scp-use-scanned-btn" style="padding:2px 8px;font-size:11px">${esc(tx('cloudPanel.useScannedIps', 'استفاده از اسکن‌شده‌ها', 'Use Scanned IPs'))}</button>
            </span>
            <input class="input ltr" id="scp-clean-ips" placeholder="104.16.132.229, 172.64.150.1" value="${esc(cleanIps)}">
          </label>
          <label class="field">
            <span>${esc(tx('cloudPanel.proxyIp', 'استخر ProxyIP چرخشی (جدا با کاما)', 'Rotating ProxyIP Pool (comma separated)'))}</span>
            <input class="input ltr" id="scp-proxy-ip" placeholder="cdn1.example.net, cdn2.example.net" value="${esc(proxyIps)}">
          </label>
          <label class="field">
            <span>${esc(tx('cloudPanel.utlsFp', 'اثرانگشت uTLS', 'uTLS Fingerprint'))}</span>
            <select class="input ltr" id="scp-utls-fp">
              ${UTLS_FPS.map((fp) => `<option value="${fp}" ${fp === utlsFp ? 'selected' : ''}>${fp}</option>`).join('')}
            </select>
          </label>
          <label class="field">
            <span>${esc(tx('cloudPanel.alpn', 'پروتکل ALPN', 'ALPN'))}</span>
            <select class="input ltr" id="scp-alpn">
              ${ALPN_OPTS.map((a) => `<option value="${a}" ${a === alpn ? 'selected' : ''}>${a}</option>`).join('')}
            </select>
          </label>
          <label class="field">
            <span>${esc(tx('cloudPanel.egressLabel', 'برچسب خروجی (اختیاری)', 'Egress Label (optional)'))}</span>
            <input class="input" id="scp-egress-label" placeholder="${esc(en ? 'e.g. Frankfurt Edge' : 'مثلاً لبه فرانکفورت')}" value="${esc(egressLabel)}">
          </label>
          <label class="field">
            <span>${esc(tx('cloudPanel.fragPreset', 'پیش‌تنظیم Fragment', 'Fragment Preset'))}</span>
            <select class="input" id="scp-frag-preset">
              <option value="custom">${esc(tx('cloudPanel.fragCustom', 'سفارشی', 'Custom'))}</option>
              <option value="balanced">${esc(tx('cloudPanel.fragBalanced', 'متعادل (100-200 / 10-20ms)', 'Balanced (100-200 / 10-20ms)'))}</option>
              <option value="aggressive">${esc(tx('cloudPanel.fragAggressive', 'تهاجمی (10-30 / 5-15ms)', 'Aggressive (10-30 / 5-15ms)'))}</option>
              <option value="stealth">${esc(tx('cloudPanel.fragStealth', 'مخفی (20-50 / 10-25ms)', 'Stealth (20-50 / 10-25ms)'))}</option>
            </select>
          </label>
          <label class="field">
            <span>${esc(tx('cloudPanel.fragParams', 'بسته‌ها / طول / فاصله Fragment', 'Fragment Packets / Length / Interval'))}</span>
            <div style="display:flex;gap:6px">
              <input class="input ltr" id="scp-frag-packets" placeholder="tlshello" value="${esc(frag.packets || 'tlshello')}" style="width:34%">
              <input class="input ltr" id="scp-frag-length" placeholder="100-200" value="${esc(frag.length || '100-200')}" style="width:33%">
              <input class="input ltr" id="scp-frag-interval" placeholder="10-20" value="${esc(frag.interval || '10-20')}" style="width:33%">
            </div>
          </label>
        </div>

        <div style="padding:10px 12px;border:1px solid var(--border-soft);border-radius:10px;background:var(--card-inner-bg);display:flex;flex-direction:column;gap:8px">
          <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center">
            <label class="check-row" style="margin:0"><input type="checkbox" id="scp-vless" ${enableVless ? 'checked' : ''}><span>VLESS-WS (0-RTT)</span></label>
            <label class="check-row" style="margin:0"><input type="checkbox" id="scp-trojan" ${enableTrojan ? 'checked' : ''}><span>Trojan-WS</span></label>
            <label class="check-row" style="margin:0"><input type="checkbox" id="scp-cover" ${enableCover ? 'checked' : ''}><span>${esc(tx('cloudPanel.coverPage', 'صفحه استتار در ریشه /', 'Neutral cover page on /'))}</span></label>
            <label class="check-row" style="margin:0"><input type="checkbox" id="scp-frag" ${enableFrag ? 'checked' : ''}><span>${esc(tx('cloudPanel.fragHint', 'فعال‌سازی Fragment / uTLS', 'Fragment / uTLS Hints'))}</span></label>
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
              <strong style="font-size:12.5px">${esc(tx('cloudPanel.resultTitle', 'خروجی پنل ابری حرفه‌ای سایه‌بان', 'Sayeban Cloud Panel Pro Output'))}</strong>
              <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
                ${bundle.deployed ? `<span class="nav-badge" style="background:rgba(16,185,129,0.18);color:#10b981">${esc(en ? 'Deployed Live' : 'مستقر شد')} ${bundle.kvBound ? '· KV ✓' : ''}</span>` : `<span class="nav-badge">${esc(en ? 'Ready to Paste' : 'آماده استقرار')}</span>`}
                <button type="button" class="btn ghost small" id="scp-health-btn" data-scp-health="${esc(bundle.healthUrl || '')}">${esc(tx('cloudPanel.testHealth', 'تست /health', 'Test /health'))}</button>
                <button type="button" class="btn ghost small" id="scp-push-kv-btn" data-scp-panel="${esc(bundle.panelUrl || '')}" data-scp-tok="${esc(bundle.adminToken || '')}">${esc(tx('cloudPanel.pushKv', 'ارسال زنده به KV', 'Push Live KV'))}</button>
              </div>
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
                <span>${esc(tx('cloudPanel.subUrl', 'لینک اشتراک زنده (۶ فرمت)', 'Live Subscription URLs (6 formats)'))}</span>
                <div style="display:flex;gap:6px;flex-wrap:wrap">
                  <input class="input ltr" readonly value="${esc(bundle.subscriptionUrl || '')}" id="scp-out-sub" style="flex:1 1 200px">
                  <button type="button" class="btn ghost small" data-scp-copy="scp-out-sub">URI</button>
                  <button type="button" class="btn ghost small" data-scp-raw="${esc(bundle.subBase64Url || '')}">Base64</button>
                  <button type="button" class="btn ghost small" data-scp-raw="${esc(bundle.subSingboxUrl || '')}">sing-box</button>
                  <button type="button" class="btn ghost small" data-scp-raw="${esc(bundle.subClashUrl || '')}">Clash</button>
                  <button type="button" class="btn ghost small" data-scp-raw="${esc(bundle.subFragmentUrl || '')}">Fragment</button>
                  <button type="button" class="btn ghost small" data-scp-raw="${esc(bundle.subWireguardUrl || '')}">WARP</button>
                </div>
              </label>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:6px">
              <button type="button" class="btn ghost small" data-scp-copy="worker-js-out">${esc(tx('ext.workerCopyScript', 'کپی اسکریپت کامل', 'Copy Worker Script'))}</button>
              ${bundle.shareLink ? `<button type="button" class="btn ghost small" data-scp-raw="${esc(bundle.shareLink)}">${esc(en ? 'Copy VLESS URI' : 'کپی لینک VLESS')}</button>` : ''}
              ${bundle.trojanShareLink ? `<button type="button" class="btn ghost small" data-scp-raw="${esc(bundle.trojanShareLink)}">${esc(en ? 'Copy Trojan URI' : 'کپی لینک Trojan')}</button>` : ''}
              ${bundle.healthUrl ? `<button type="button" class="btn ghost small" data-scp-raw="${esc(bundle.healthUrl)}">${esc(en ? 'Copy /health URL' : 'کپی لینک /health')}</button>` : ''}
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
    const proxyRaw = (root.querySelector('#scp-proxy-ip')?.value || '').trim();
    const proxyIps = proxyRaw ? proxyRaw.split(/[\s,;]+/).filter(Boolean) : [];
    return {
      workerName: (root.querySelector('#scp-worker-name')?.value || 'sayeban-cloud-edge').trim(),
      workerHost: (root.querySelector('#scp-worker-host')?.value || '').trim(),
      themeId: root.querySelector('#scp-theme')?.value || 'midnight-teal',
      cleanIps: cleanRaw ? cleanRaw.split(/[\s,;]+/).filter(Boolean) : [],
      proxyIp: proxyIps[0] || '',
      proxyIps,
      utlsFp: root.querySelector('#scp-utls-fp')?.value || 'chrome',
      alpn: root.querySelector('#scp-alpn')?.value || 'http/1.1',
      egressLabel: (root.querySelector('#scp-egress-label')?.value || '').trim(),
      fragment: {
        packets: (root.querySelector('#scp-frag-packets')?.value || 'tlshello').trim(),
        length: (root.querySelector('#scp-frag-length')?.value || '100-200').trim(),
        interval: (root.querySelector('#scp-frag-interval')?.value || '10-20').trim(),
      },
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

  function bindEvents(root, { api, toast, onBundle, onProviderChange, getScannedCleanIps }) {
    const setMsg = (msg, ok = true) => {
      const el = root.querySelector('#scp-status-msg');
      if (!el) return;
      el.textContent = msg || '';
      el.style.color = ok ? '#10b981' : 'var(--danger-text)';
    };

    root.querySelector('#worker-provider')?.addEventListener('change', (e) => {
      if (typeof onProviderChange === 'function') onProviderChange(e.target.value);
    });

    root.querySelector('#scp-frag-preset')?.addEventListener('change', (e) => {
      const p = FRAGMENT_PRESETS[e.target.value];
      if (!p) return;
      const pkt = root.querySelector('#scp-frag-packets');
      const len = root.querySelector('#scp-frag-length');
      const itv = root.querySelector('#scp-frag-interval');
      if (pkt) pkt.value = p.packets;
      if (len) len.value = p.length;
      if (itv) itv.value = p.interval;
    });

    root.querySelector('#scp-use-scanned-btn')?.addEventListener('click', () => {
      const scanned = typeof getScannedCleanIps === 'function'
        ? getScannedCleanIps()
        : (Array.isArray(window.__sayebanLastCfScan) ? window.__sayebanLastCfScan : []);
      if (!scanned || !scanned.length) {
        const msg = isEn() ? 'Run the Clean IP scanner first to populate results.' : 'ابتدا اسکنر IP تمیز کلودفلیر را اجرا کنید.';
        setMsg(msg, false);
        if (toast) toast(msg, 'err');
        return;
      }
      const input = root.querySelector('#scp-clean-ips');
      if (input) input.value = Array.from(new Set(scanned)).slice(0, 12).join(', ');
      const okMsg = isEn() ? `Imported ${Math.min(scanned.length, 12)} scanned clean IPs.` : `${Math.min(scanned.length, 12)} IP تمیز اسکن‌شده وارد شد.`;
      setMsg(okMsg, true);
      if (toast) toast(okMsg, 'ok');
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
          proxyIps: form.proxyIps,
          utlsFp: form.utlsFp,
          alpn: form.alpn,
          egressLabel: form.egressLabel,
          fragment: form.fragment,
          enableVless: form.enableVless,
          enableTrojan: form.enableTrojan,
          enableCoverPage: form.enableCoverPage,
          fragmentHint: form.fragmentHint,
          importNode: form.importNode,
          ports: form.ports,
          defaultLang: form.defaultLang,
        });
        if (toast) toast(isEn() ? 'Sayeban Cloud Panel Pro v4.2 script generated!' : 'اسکریپت پنل حرفه‌ای سایه‌بان v4.2 تولید شد!', 'ok');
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
      setMsg(isEn() ? 'Deploying Sayeban Cloud Panel Pro to Cloudflare...' : 'در حال استقرار مستقیم پنل حرفه‌ای سایه‌بان روی کلودفلیر...', true);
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

    root.querySelector('#scp-health-btn')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const healthUrl = btn.dataset.scpHealth || '';
      if (!healthUrl) return;
      btn.disabled = true;
      setMsg(isEn() ? 'Probing /health...' : 'در حال بررسی سلامت /health ...', true);
      try {
        const res = await api('POST', '/api/v3/cloud-panel/health', { healthUrl });
        const d = res.data || {};
        const msg = res.ok
          ? (isEn() ? `Healthy! ${res.rttMs}ms · KV: ${d.kvBound ? 'Yes' : 'No'} · Users: ${d.users || 0}` : `سالم! ${res.rttMs}ms · KV: ${d.kvBound ? 'متصل' : 'خاموش'} · کاربران: ${d.users || 0}`)
          : (isEn() ? `Health check returned HTTP ${res.status}` : `پاسخ سلامت: HTTP ${res.status}`);
        setMsg(msg, Boolean(res.ok));
        if (toast) toast(msg, res.ok ? 'ok' : 'err');
      } catch (err) {
        setMsg(err.message, false);
        if (toast) toast(err.message, 'err');
      } finally {
        btn.disabled = false;
      }
    });

    root.querySelector('#scp-push-kv-btn')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const panelUrl = btn.dataset.scpPanel || '';
      const adminToken = btn.dataset.scpTok || '';
      if (!panelUrl || !adminToken) return;
      const form = readForm(root);
      btn.disabled = true;
      setMsg(isEn() ? 'Pushing live settings to KV...' : 'در حال ارسال تنظیمات زنده به KV ...', true);
      try {
        await api('POST', '/api/v3/cloud-panel/push-kv', {
          panelUrl,
          adminToken,
          settings: {
            cleanIps: form.cleanIps,
            proxyIps: form.proxyIps,
            ports: form.ports,
            utlsFp: form.utlsFp,
            alpn: form.alpn,
            egressLabel: form.egressLabel,
            fragmentHint: form.fragmentHint,
            fragment: form.fragment,
            coverPage: form.enableCoverPage,
            protocols: { vless: form.enableVless, trojan: form.enableTrojan },
          },
        });
        const msg = isEn() ? 'Live KV settings updated without redeploy!' : 'تنظیمات زنده KV بدون استقرار مجدد به‌روزرسانی شد!';
        setMsg(msg, true);
        if (toast) toast(msg, 'ok');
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
    UTLS_FPS,
    ALPN_OPTS,
    FRAGMENT_PRESETS,
    PANEL_THEMES,
    renderCloudflarePanelHtml,
    bindEvents,
  };
})();
