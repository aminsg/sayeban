(function () {
  'use strict';

  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const getLang = () => ((document.documentElement.lang || 'fa').toLowerCase().startsWith('en') ? 'en' : 'fa');

  function getOrCreateDeviceId() {
    const key = 'sayeban_device_id';
    try {
      let id = localStorage.getItem(key);
      if (id && id.length >= 8) return id;
      const bytes = new Uint8Array(6);
      if (window.crypto && window.crypto.getRandomValues) {
        window.crypto.getRandomValues(bytes);
      } else {
        for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
      }
      const hex = Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
      id = `SYB-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
      localStorage.setItem(key, id);
      return id;
    } catch {
      return 'SYB-LOCAL-DEV';
    }
  }

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n <= 0) return '';
    if (n >= 1048576) return `${(n / 1048576).toFixed(1)} MB`;
    return `${Math.round(n / 1024)} KB`;
  }

  async function apiCall(method, url, body) {
    const opts = { method, headers: {} };
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(url, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  function downloadText(content, fileName, mime = 'text/plain;charset=utf-8') {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* -------------------------------------------------------------------------- */
  /* 1. WireGuard / AmneziaWG (.conf) Studio Modal                              */
  /* -------------------------------------------------------------------------- */
  async function openWireGuardModal({ nodes = [], targetNode = null, toast, copyText, onChanged } = {}) {
    const root = document.getElementById('modal-root');
    if (!root) return;
    const lang = getLang();
    const wgNodes = (nodes || []).filter((n) => n.protocol === 'wireguard' || (n.outbound && n.outbound.type === 'wireguard'));
    let presets = [];
    try {
      const pRes = await apiCall('GET', '/api/v3/wireguard/presets');
      presets = pRes.presets || [];
    } catch {}

    let tab = targetNode ? 'export' : 'import';
    let selectedId = (targetNode && targetNode.id) || (wgNodes[0] && wgNodes[0].id) || '';
    let exportOut = '';
    let exportFile = 'wireguard.conf';
    let exportLink = '';
    let mobilePresetOut = '';
    let mobilePresetFile = 'sayeban-mobile.conf';

    const render = () => {
      root.hidden = false;
      root.innerHTML = `
        <div class="modal-backdrop" id="wg-backdrop">
          <div class="modal-card" style="max-width:670px" role="dialog" aria-modal="true">
            <div class="modal-head">
              <h3>${esc(lang === 'en' ? 'WireGuard & AmneziaWG (.conf) Studio' : 'استودیوی WireGuard و AmneziaWG (فایل .conf)')}</h3>
              <button type="button" class="icon-btn" id="wg-close">✕</button>
            </div>
            <div class="modal-body" style="display:flex;flex-direction:column;gap:12px">
              <div class="subtab-bar" style="margin:0">
                <button type="button" class="seg-pill-btn ${tab === 'import' ? 'is-active' : ''}" data-wg-tab="import">${esc(lang === 'en' ? 'Import .conf' : 'ورود فایل / متن .conf')}</button>
                <button type="button" class="seg-pill-btn ${tab === 'export' ? 'is-active' : ''}" data-wg-tab="export">${esc(lang === 'en' ? 'Export & AmneziaWG Tune' : 'خروجی و تنظیم ضدDPI')}</button>
                <button type="button" class="seg-pill-btn ${tab === 'mobile' ? 'is-active' : ''}" data-wg-tab="mobile">${esc(lang === 'en' ? '1-Click Mobile Presets' : 'پریست موبایل تک‌کلیک')}</button>
              </div>
              ${tab === 'import' ? `
                <label class="field">
                  <span>${esc(lang === 'en' ? 'Server Name (optional)' : 'نام سرور (اختیاری)')}</span>
                  <input type="text" class="input" id="wg-name-in" placeholder="${esc(lang === 'en' ? 'e.g. Germany AmneziaWG' : 'مثلاً آلمان AmneziaWG')}">
                </label>
                <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                  <label class="btn ghost small" style="cursor:pointer">
                    ${esc(lang === 'en' ? 'Load .conf File' : 'انتخاب فایل .conf')}
                    <input type="file" id="wg-file-in" accept=".conf,.txt" hidden>
                  </label>
                  <span class="caption">${esc(lang === 'en' ? 'Supports standard [Interface]/[Peer] and AmneziaWG Jc/Jmin/Jmax/S1/S2/H1..H4 fields.' : 'پشتیبانی کامل از [Interface]/[Peer] و پارامترهای ضدسانسور AmneziaWG.')}</span>
                </div>
                <textarea class="input ltr" id="wg-conf-in" rows="9" placeholder="[Interface]&#10;PrivateKey = ...&#10;Address = 172.16.0.2/32&#10;DNS = 1.1.1.1&#10;MTU = 1280&#10;&#10;[Peer]&#10;PublicKey = ...&#10;Endpoint = 162.159.192.1:2408&#10;AllowedIPs = 0.0.0.0/0, ::/0"></textarea>
                <div style="display:flex;gap:8px;justify-content:flex-end">
                  <button type="button" class="btn primary small" id="wg-import-btn">${esc(lang === 'en' ? 'Parse & Add to Servers' : 'تحلیل و افزودن به لیست سرورها')}</button>
                </div>
              ` : tab === 'export' ? `
                ${wgNodes.length === 0 ? `<div class="empty-box">${esc(lang === 'en' ? 'No WireGuard servers found yet. Import a .conf or awg:// link first.' : 'هنوز سرور WireGuard ندارید. ابتدا یک فایل .conf یا لینک awg:// وارد کنید.')}</div>` : `
                  <label class="field">
                    <span>${esc(lang === 'en' ? 'Select WireGuard Node' : 'انتخاب سرور WireGuard')}</span>
                    <select class="input" id="wg-export-node">
                      ${wgNodes.map((n) => `<option value="${esc(n.id)}" ${n.id === selectedId ? 'selected' : ''}>${esc(n.name)} (${esc(n.host)}:${esc(n.port)})</option>`).join('')}
                    </select>
                  </label>
                  <div>
                    <span class="caption" style="display:block;margin-bottom:6px">${esc(lang === 'en' ? 'Apply AmneziaWG Anti-DPI Preset:' : 'اعمال پروفایل ضدسانسور AmneziaWG:')}</span>
                    <div style="display:flex;gap:6px;flex-wrap:wrap">
                      <button type="button" class="btn ghost small" data-wg-preset="">${esc(lang === 'en' ? 'Standard WG' : 'وایرگارد استاندارد')}</button>
                      ${presets.map((p) => `<button type="button" class="btn ghost small" data-wg-preset="${esc(p.id)}">${esc(lang === 'en' ? p.labelEn : p.labelFa)}</button>`).join('')}
                    </div>
                  </div>
                  <div style="display:flex;gap:8px;flex-wrap:wrap">
                    <button type="button" class="btn primary small" id="wg-gen-btn">${esc(lang === 'en' ? 'Generate .conf & Share Link' : 'ساخت فایل .conf و لینک')}</button>
                    ${exportOut ? `<button type="button" class="btn ghost small" id="wg-dl-btn">${esc(lang === 'en' ? 'Download .conf' : 'دانلود .conf')}</button>` : ''}
                    ${exportOut ? `<button type="button" class="btn ghost small" id="wg-copy-conf">${esc(lang === 'en' ? 'Copy .conf' : 'کپی .conf')}</button>` : ''}
                    ${exportLink ? `<button type="button" class="btn ghost small" id="wg-copy-link">${esc(lang === 'en' ? 'Copy awg:// / wg://' : 'کپی لینک')}</button>` : ''}
                  </div>
                  ${exportOut ? `<textarea class="input ltr" id="wg-out-txt" rows="9" readonly>${esc(exportOut)}</textarea>` : ''}
                `}
              ` : `
                <p class="caption" style="margin:0">${esc(lang === 'en' ? 'Generate instant mobile-ready .conf files for the official WireGuard or AmneziaWG mobile apps (Android / iOS).' : 'ساخت فوری فایل .conf آماده برای اپلیکیشن موبایل رسمی WireGuard و AmneziaWG (اندروید و آیفون).')}</p>
                <div style="display:flex;gap:8px;flex-wrap:wrap">
                  <button type="button" class="btn primary small" id="wg-mob-warp">☁ ${esc(lang === 'en' ? 'Cloudflare WARP Mobile .conf' : 'فایل موبایل Cloudflare WARP')}</button>
                  <button type="button" class="btn ghost small" id="wg-mob-awg">🛡 ${esc(lang === 'en' ? 'AmneziaWG Anti-DPI Template' : 'قالب ضدDPI موبایل AmneziaWG')}</button>
                </div>
                ${mobilePresetOut ? `
                  <div style="display:flex;gap:8px;flex-wrap:wrap">
                    <button type="button" class="btn primary small" id="wg-mob-dl">${esc(lang === 'en' ? `Download ${mobilePresetFile}` : `دانلود ${mobilePresetFile}`)}</button>
                    <button type="button" class="btn ghost small" id="wg-mob-copy">${esc(lang === 'en' ? 'Copy .conf' : 'کپی .conf')}</button>
                  </div>
                  <textarea class="input ltr" rows="10" readonly>${esc(mobilePresetOut)}</textarea>
                ` : ''}
              `}
            </div>
            <div class="modal-foot">
              <button type="button" class="btn ghost small" id="wg-done">${esc(lang === 'en' ? 'Close' : 'بستن')}</button>
            </div>
          </div>
        </div>
      `;

      const close = () => { root.hidden = true; root.innerHTML = ''; };
      root.querySelector('#wg-close')?.addEventListener('click', close);
      root.querySelector('#wg-done')?.addEventListener('click', close);
      root.querySelector('#wg-backdrop')?.addEventListener('click', (e) => { if (e.target && e.target.id === 'wg-backdrop') close(); });
      root.querySelectorAll('[data-wg-tab]').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.wgTab; render(); }));
      root.querySelector('#wg-file-in')?.addEventListener('change', async (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        const txt = await f.text();
        const ta = root.querySelector('#wg-conf-in');
        const ni = root.querySelector('#wg-name-in');
        if (ta) ta.value = txt;
        if (ni && !ni.value) ni.value = f.name.replace(/\.(conf|txt)$/i, '');
      });
      root.querySelector('#wg-import-btn')?.addEventListener('click', async () => {
        const content = (root.querySelector('#wg-conf-in')?.value || '').trim();
        const name = (root.querySelector('#wg-name-in')?.value || '').trim();
        try {
          const res = await apiCall('POST', '/api/v3/wireguard/parse', { content, name, save: true });
          if (typeof toast === 'function') toast(lang === 'en' ? `Imported ${res.added} WireGuard node(s)` : `${res.added} کانفیگ WireGuard با موفقیت اضافه شد`, 'ok');
          if (typeof onChanged === 'function') onChanged(res.state);
          close();
        } catch (err) {
          if (typeof toast === 'function') toast(err.message, 'err');
        }
      });

      const doExport = async (presetId = null) => {
        const nodeId = root.querySelector('#wg-export-node')?.value || selectedId;
        if (!nodeId) return;
        selectedId = nodeId;
        const opts = {};
        if (presetId) {
          const p = presets.find((x) => x.id === presetId);
          if (p) opts.amnezia = { Jc: p.Jc, Jmin: p.Jmin, Jmax: p.Jmax, S1: p.S1, S2: p.S2, H1: p.H1, H2: p.H2, H3: p.H3, H4: p.H4 };
        }
        try {
          const res = await apiCall('POST', '/api/v3/wireguard/export', { nodeId, options: opts });
          exportOut = res.content || '';
          exportFile = res.fileName || 'wireguard.conf';
          exportLink = res.link || '';
          render();
        } catch (err) {
          if (typeof toast === 'function') toast(err.message, 'err');
        }
      };

      const fetchMobilePreset = async (kind) => {
        try {
          const res = await apiCall('POST', '/api/v3/wireguard/mobile-preset', { kind });
          mobilePresetOut = res.content || '';
          mobilePresetFile = res.fileName || 'sayeban-mobile.conf';
          if (typeof toast === 'function') toast(lang === 'en' ? 'Mobile .conf preset ready!' : 'فایل موبایل .conf آماده شد!', 'ok');
          render();
        } catch (err) {
          if (typeof toast === 'function') toast(err.message, 'err');
        }
      };

      root.querySelector('#wg-export-node')?.addEventListener('change', (e) => { selectedId = e.target.value; });
      root.querySelector('#wg-gen-btn')?.addEventListener('click', () => doExport(null));
      root.querySelectorAll('[data-wg-preset]').forEach((b) => b.addEventListener('click', () => doExport(b.dataset.wgPreset || null)));
      root.querySelector('#wg-dl-btn')?.addEventListener('click', () => downloadText(exportOut, exportFile));
      root.querySelector('#wg-copy-conf')?.addEventListener('click', () => { if (typeof copyText === 'function') copyText(exportOut); });
      root.querySelector('#wg-copy-link')?.addEventListener('click', () => { if (typeof copyText === 'function') copyText(exportLink); });
      root.querySelector('#wg-mob-warp')?.addEventListener('click', () => fetchMobilePreset('warp-mobile'));
      root.querySelector('#wg-mob-awg')?.addEventListener('click', () => fetchMobilePreset('amnezia-dpi'));
      root.querySelector('#wg-mob-dl')?.addEventListener('click', () => downloadText(mobilePresetOut, mobilePresetFile));
      root.querySelector('#wg-mob-copy')?.addEventListener('click', () => { if (typeof copyText === 'function') copyText(mobilePresetOut); });
    };

    render();
  }

  /* -------------------------------------------------------------------------- */
  /* 2. Exclusive Sayeban Proprietary Pack (.syb / sayeban://) Studio Modal     */
  /* -------------------------------------------------------------------------- */
  function buildShareMessage(pack, msgLang) {
    const m = pack.meta || {};
    const expStr = m.expiresAt
      ? new Date(Number(m.expiresAt)).toLocaleDateString(msgLang === 'en' ? 'en-US' : 'fa-IR')
      : (msgLang === 'en' ? 'No expiry' : 'بدون انقضا');
    if (msgLang === 'en') {
      return [
        `🛡 Sayeban Exclusive Config Pack`,
        `📦 Pack: ${m.packName || 'Sayeban Pack'}`,
        m.author ? `👤 By: ${m.author}` : '',
        `🌐 Servers: ${m.nodeCount || 0}`,
        `🔐 Protection: ${m.locked ? 'Locked (AES-256-GCM)' : 'Encrypted (AES-256-GCM)'}${m.deviceBound ? ' · Device-Bound' : ''}`,
        `⏳ Valid until: ${expStr}`,
        '',
        `Open in Sayeban (Ctrl+V or Import .syb):`,
        pack.uri,
      ].filter((line) => line !== undefined && line !== null).join('\n').replace(/\n{3,}/g, '\n\n');
    }
    return [
      `🛡 بسته انحصاری اتصال سایه‌بان (Sayeban)`,
      `📦 نام بسته: ${m.packName || 'Sayeban Pack'}`,
      m.author ? `👤 سازنده: ${m.author}` : '',
      `🌐 تعداد سرورها: ${m.nodeCount || 0}`,
      `🔐 حفاظت: ${m.locked ? 'قفل‌شده (AES-256-GCM)' : 'رمزنگاری‌شده (AES-256-GCM)'}${m.deviceBound ? ' · اختصاصی یک دستگاه' : ''}`,
      `⏳ اعتبار تا: ${expStr}`,
      '',
      `برای ورود، لینک زیر را کپی کرده و در سایه‌بان (Ctrl+V یا بخش .syb) باز کنید:`,
      pack.uri,
    ].filter((line) => line !== undefined && line !== null).join('\n').replace(/\n{3,}/g, '\n\n');
  }

  function openSayebanPackModal({ nodes = [], preselectedIds = [], initialTab = 'create', initialContent = '', toast, copyText, onChanged } = {}) {
    const root = document.getElementById('modal-root');
    if (!root) return;
    const lang = getLang();
    const myDeviceId = getOrCreateDeviceId();
    let tab = initialContent ? 'import' : initialTab;
    let outPack = null;
    let inspected = null;
    let importText = initialContent || '';
    const selSet = new Set(preselectedIds && preselectedIds.length ? preselectedIds : nodes.slice(0, 1).map((n) => n.id));

    const render = () => {
      root.hidden = false;
      root.innerHTML = `
        <div class="modal-backdrop" id="syb-backdrop">
          <div class="modal-card" style="max-width:680px" role="dialog" aria-modal="true">
            <div class="modal-head">
              <h3>${esc(lang === 'en' ? 'Sayeban Exclusive Pack Studio (.syb / sayeban://)' : 'استودیوی بسته‌های انحصاری سایه‌بان (.syb / sayeban://)')}</h3>
              <button type="button" class="icon-btn" id="syb-close">✕</button>
            </div>
            <div class="modal-body" style="display:flex;flex-direction:column;gap:12px">
              <div class="sub-active-bar" style="margin:0;padding:8px 12px">
                <div class="sub-active-meta">
                  <span class="caption">${esc(lang === 'en' ? 'Your Device ID:' : 'شناسه دستگاه شما (Device ID):')}</span>
                  <strong class="ltr" style="font-size:12px">${esc(myDeviceId)}</strong>
                </div>
                <button type="button" class="btn ghost small" id="syb-copy-devid">${esc(lang === 'en' ? 'Copy ID' : 'کپی شناسه')}</button>
              </div>
              <div class="subtab-bar" style="margin:0">
                <button type="button" class="seg-pill-btn ${tab === 'create' ? 'is-active' : ''}" data-syb-tab="create">${esc(lang === 'en' ? 'Create Encrypted Pack' : 'ساخت بسته رمزنگاری‌شده')}</button>
                <button type="button" class="seg-pill-btn ${tab === 'import' ? 'is-active' : ''}" data-syb-tab="import">${esc(lang === 'en' ? 'Open / Import Pack' : 'باز کردن / ورود بسته')}</button>
              </div>
              ${tab === 'create' ? `
                <div class="ed-grid">
                  <label class="field">
                    <span>${esc(lang === 'en' ? 'Pack Name' : 'نام بسته')}</span>
                    <input type="text" class="input" id="syb-name" value="Sayeban VIP Pack">
                  </label>
                  <label class="field">
                    <span>${esc(lang === 'en' ? 'Author / Brand' : 'نام سازنده / برند')}</span>
                    <input type="text" class="input" id="syb-author" placeholder="${esc(lang === 'en' ? 'e.g. Sayeban Admin' : 'مثلاً تیم سایه‌بان')}">
                  </label>
                  <label class="field">
                    <span>${esc(lang === 'en' ? 'Passphrase (AES-256-GCM)' : 'رمز عبور رمزنگاری (AES-256-GCM)')}</span>
                    <input type="password" class="input ltr" id="syb-pass" placeholder="min 4 chars" autocomplete="off">
                  </label>
                  <label class="field">
                    <span>${esc(lang === 'en' ? 'Expiry' : 'مدت اعتبار')}</span>
                    <select class="input" id="syb-expiry">
                      <option value="0">${esc(lang === 'en' ? 'Never' : 'بدون انقضا')}</option>
                      <option value="1">${esc(lang === 'en' ? '1 Day' : '۱ روز')}</option>
                      <option value="7" selected>${esc(lang === 'en' ? '7 Days' : '۷ روز')}</option>
                      <option value="30">${esc(lang === 'en' ? '30 Days' : '۳۰ روز')}</option>
                    </select>
                  </label>
                </div>
                <div class="field">
                  <span>${esc(lang === 'en' ? 'Lock to Device ID (optional — single device pack)' : 'قفل روی شناسه یک دستگاه (اختیاری — تک‌کاربره)')}</span>
                  <div style="display:flex;gap:6px">
                    <input type="text" class="input ltr" id="syb-device-id" placeholder="SYB-XXXX-XXXX-XXXX" style="flex:1">
                    <button type="button" class="btn ghost small" id="syb-use-my-dev">${esc(lang === 'en' ? 'My Device' : 'دستگاه من')}</button>
                  </div>
                </div>
                <div style="display:flex;gap:14px;flex-wrap:wrap">
                  <label class="check-row" style="margin:0"><input type="checkbox" id="syb-locked" checked><span>${esc(lang === 'en' ? 'Lock raw details on import' : 'قفل کردن جزئیات و لینک پس از ورود')}</span></label>
                  <label class="check-row" style="margin:0"><input type="checkbox" id="syb-profile" checked><span>${esc(lang === 'en' ? 'Bundle Fragment / DNS / Split-Tunnel' : 'همراه کردن تنظیمات Fragment / DNS / Split-Tunnel')}</span></label>
                </div>
                <div class="caption">${esc(lang === 'en' ? `Included servers: ${selSet.size || nodes.length}` : `تعداد سرورهای انتخاب‌شده: ${selSet.size || nodes.length}`)}</div>
                <div style="display:flex;gap:8px;flex-wrap:wrap">
                  <button type="button" class="btn primary small" id="syb-create-btn">${esc(lang === 'en' ? 'Generate .syb Pack' : 'تولید بسته انحصاری .syb')}</button>
                  ${outPack ? `<button type="button" class="btn ghost small" id="syb-dl-btn">${esc(lang === 'en' ? 'Download .syb' : 'دانلود فایل .syb')}</button>` : ''}
                  ${outPack ? `<button type="button" class="btn ghost small" id="syb-copy-uri">${esc(lang === 'en' ? 'Copy sayeban:// Link' : 'کپی لینک sayeban://')}</button>` : ''}
                  ${outPack && window.SayebanQRStudio ? `<button type="button" class="btn ghost small" id="syb-show-qr">${esc(lang === 'en' ? 'Branded QR' : 'کارت QR اختصاصی')}</button>` : ''}
                </div>
                ${outPack ? `
                  <div style="display:flex;gap:8px;flex-wrap:wrap">
                    <button type="button" class="btn ghost small" id="syb-copy-msg-fa">📋 ${esc(lang === 'en' ? 'Copy Persian Invite Message' : 'کپی پیام آماده فارسی')}</button>
                    <button type="button" class="btn ghost small" id="syb-copy-msg-en">📋 ${esc(lang === 'en' ? 'Copy English Invite Message' : 'کپی پیام آماده انگلیسی')}</button>
                  </div>
                  <textarea class="input ltr" rows="4" readonly style="font-size:11px">${esc(outPack.uri)}</textarea>
                ` : ''}
              ` : `
                <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                  <label class="btn ghost small" style="cursor:pointer">
                    ${esc(lang === 'en' ? 'Choose .syb File' : 'انتخاب فایل .syb')}
                    <input type="file" id="syb-file-in" accept=".syb,.json,.txt" hidden>
                  </label>
                  <button type="button" class="btn ghost small" id="syb-inspect-btn">${esc(lang === 'en' ? 'Preview Metadata' : 'بررسی مشخصات بسته')}</button>
                </div>
                <textarea class="input ltr" id="syb-in-txt" rows="5" placeholder="sayeban://pack?d=... or .syb JSON">${esc(importText)}</textarea>
                ${inspected ? `
                  <div class="sub-active-bar" style="margin:0">
                    <div class="sub-active-meta">
                      <strong>${esc(inspected.meta.packName || 'Sayeban Pack')}</strong>
                      <span class="caption">${inspected.meta.author ? `${esc(inspected.meta.author)} · ` : ''}${inspected.meta.nodeCount || 0} ${esc(lang === 'en' ? 'servers' : 'سرور')}${inspected.meta.locked ? (lang === 'en' ? ' · 🔒 Locked' : ' · 🔒 قفل‌شده') : ''}${inspected.meta.deviceBound ? (lang === 'en' ? ' · 📱 Device-Bound' : ' · 📱 اختصاصی دستگاه') : ''}${inspected.expired ? (lang === 'en' ? ' · EXPIRED' : ' · منقضی‌شده') : ''}</span>
                    </div>
                  </div>
                ` : ''}
                <div class="ed-grid">
                  <label class="field">
                    <span>${esc(lang === 'en' ? 'Pack Passphrase' : 'رمز عبور بسته')}</span>
                    <input type="password" class="input ltr" id="syb-imp-pass" autocomplete="off">
                  </label>
                  <div style="display:flex;align-items:flex-end">
                    <label class="check-row" style="margin:0"><input type="checkbox" id="syb-apply-prof" checked><span>${esc(lang === 'en' ? 'Apply bundled DNS/Fragment' : 'اعمال تنظیمات همراه بسته')}</span></label>
                  </div>
                </div>
                <div style="display:flex;justify-content:flex-end">
                  <button type="button" class="btn primary small" id="syb-import-btn">${esc(lang === 'en' ? 'Decrypt & Import' : 'رمزگشایی و ورود به برنامه')}</button>
                </div>
              `}
            </div>
            <div class="modal-foot">
              <button type="button" class="btn ghost small" id="syb-done">${esc(lang === 'en' ? 'Close' : 'بستن')}</button>
            </div>
          </div>
        </div>
      `;

      const close = () => { root.hidden = true; root.innerHTML = ''; };
      root.querySelector('#syb-close')?.addEventListener('click', close);
      root.querySelector('#syb-done')?.addEventListener('click', close);
      root.querySelector('#syb-backdrop')?.addEventListener('click', (e) => { if (e.target && e.target.id === 'syb-backdrop') close(); });
      root.querySelectorAll('[data-syb-tab]').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.sybTab; render(); }));
      root.querySelector('#syb-copy-devid')?.addEventListener('click', () => { if (typeof copyText === 'function') copyText(myDeviceId); });
      root.querySelector('#syb-use-my-dev')?.addEventListener('click', () => {
        const el = root.querySelector('#syb-device-id');
        if (el) el.value = myDeviceId;
      });

      root.querySelector('#syb-create-btn')?.addEventListener('click', async () => {
        const days = Number(root.querySelector('#syb-expiry')?.value || 0);
        const expiresAt = days > 0 ? Date.now() + days * 86400 * 1000 : null;
        const deviceId = (root.querySelector('#syb-device-id')?.value || '').trim();
        try {
          outPack = await apiCall('POST', '/api/v3/sayeban-pack/create', {
            nodeIds: selSet.size ? Array.from(selSet) : [],
            packName: root.querySelector('#syb-name')?.value.trim() || 'Sayeban Pack',
            author: root.querySelector('#syb-author')?.value.trim() || '',
            passphrase: root.querySelector('#syb-pass')?.value || '',
            expiresAt,
            locked: Boolean(root.querySelector('#syb-locked')?.checked),
            includeProfile: Boolean(root.querySelector('#syb-profile')?.checked),
            deviceId,
          });
          if (typeof toast === 'function') toast(lang === 'en' ? 'Exclusive .syb pack created!' : 'بسته انحصاری سایه‌بان ساخته شد', 'ok');
          render();
        } catch (err) {
          if (typeof toast === 'function') toast(err.message, 'err');
        }
      });
      root.querySelector('#syb-dl-btn')?.addEventListener('click', () => {
        if (outPack) downloadText(outPack.content, outPack.fileName, 'application/json;charset=utf-8');
      });
      root.querySelector('#syb-copy-uri')?.addEventListener('click', () => {
        if (outPack && typeof copyText === 'function') copyText(outPack.uri);
      });
      root.querySelector('#syb-copy-msg-fa')?.addEventListener('click', () => {
        if (outPack && typeof copyText === 'function') copyText(buildShareMessage(outPack, 'fa'));
      });
      root.querySelector('#syb-copy-msg-en')?.addEventListener('click', () => {
        if (outPack && typeof copyText === 'function') copyText(buildShareMessage(outPack, 'en'));
      });
      root.querySelector('#syb-show-qr')?.addEventListener('click', () => {
        if (!outPack || !window.SayebanQRStudio) return;
        window.SayebanQRStudio.openStudio(
          { name: outPack.meta.packName, protocol: 'SYB', raw: outPack.uri, host: outPack.meta.author || 'Protected' },
          { copyText, toast },
        );
      });

      root.querySelector('#syb-file-in')?.addEventListener('change', async (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        importText = await f.text();
        const ta = root.querySelector('#syb-in-txt');
        if (ta) ta.value = importText;
      });
      root.querySelector('#syb-inspect-btn')?.addEventListener('click', async () => {
        importText = (root.querySelector('#syb-in-txt')?.value || '').trim();
        try {
          inspected = await apiCall('POST', '/api/v3/sayeban-pack/inspect', { content: importText });
          render();
        } catch (err) {
          if (typeof toast === 'function') toast(err.message, 'err');
        }
      });
      root.querySelector('#syb-import-btn')?.addEventListener('click', async () => {
        importText = (root.querySelector('#syb-in-txt')?.value || '').trim();
        const passphrase = root.querySelector('#syb-imp-pass')?.value || '';
        const applyProfile = Boolean(root.querySelector('#syb-apply-prof')?.checked);
        try {
          const res = await apiCall('POST', '/api/v3/sayeban-pack/import', {
            content: importText,
            passphrase,
            applyProfile,
            deviceId: myDeviceId,
          });
          if (typeof toast === 'function') toast(lang === 'en' ? `Imported ${res.added} exclusive server(s)` : `${res.added} سرور انحصاری از «${res.meta.packName}» اضافه شد`, 'ok');
          if (typeof onChanged === 'function') onChanged(res.state);
          close();
        } catch (err) {
          if (typeof toast === 'function') toast(err.message, 'err');
        }
      });
    };

    render();
  }

  /* -------------------------------------------------------------------------- */
  /* 3. Extended Anti-Censorship Cores Modal (AmneziaWG, Naïve, WireProxy, etc) */
  /* -------------------------------------------------------------------------- */
  async function openExtendedCoresModal({ toast } = {}) {
    const root = document.getElementById('modal-root');
    if (!root) return;
    const lang = getLang();
    let items = [];
    let totalCores = 9;
    const releaseMap = {};
    const busyMap = {};
    try {
      const res = await apiCall('GET', '/api/v3/extended-cores');
      items = res.items || [];
      totalCores = res.totalCores || 9;
    } catch (err) {
      if (typeof toast === 'function') toast(err.message, 'err');
      return;
    }

    const render = () => {
      root.hidden = false;
      root.innerHTML = `
        <div class="modal-backdrop" id="ec-backdrop">
          <div class="modal-card" style="max-width:700px" role="dialog" aria-modal="true">
            <div class="modal-head">
              <h3>${esc(lang === 'en' ? 'Helper Anti-Censorship Cores (Config & Download)' : 'هسته‌های تخصصی کمکی ضدسانسور (کانفیگ و دانلود)')}</h3>
              <button type="button" class="icon-btn" id="ec-close">✕</button>
            </div>
            <div class="modal-body" style="display:flex;flex-direction:column;gap:10px">
              <p class="caption" style="margin:0">${esc(lang === 'en' ? 'The Dashboard switches between the 5 main engine cores (sing-box, Xray, Mihomo, Hysteria2, GoST). Below are 4 optional specialized helper cores with config builders and official GitHub release lookup.' : 'در داشبورد بین ۵ هسته اصلی (sing-box، Xray، Mihomo، Hysteria2 و GoST) سوییچ می‌کنید. ۴ مورد زیر هسته‌های کمکی تخصصی با سازنده کانفیگ و لینک دانلود رسمی GitHub هستند.')}</p>
              ${items.map((c) => {
                const rel = releaseMap[c.id];
                const isBusy = Boolean(busyMap[c.id]);
                const fallbackUrl = (c.downloadSpec && c.downloadSpec.releasesUrl) || `https://github.com/${c.repo}/releases/latest`;
                return `
                  <div class="gc-result-row" style="flex-direction:column;align-items:stretch;gap:8px">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
                      <div class="gc-service-info">
                        <strong class="gc-service-name ltr">${esc(c.name)}</strong>
                        <small class="caption">${esc(lang === 'en' ? c.roleEn : c.roleFa)}</small>
                        <small class="caption ltr">${esc(c.repo)} · ${esc((c.protocols || []).join(', '))}</small>
                      </div>
                      <div class="gc-service-meta" style="flex-wrap:wrap">
                        <span class="google-badge ${c.configBuildOk ? 'ok' : 'bad'}">${esc(c.configBuildOk ? (lang === 'en' ? 'Builder ✓' : 'کانفیگ ✓') : (lang === 'en' ? 'Error' : 'خطا'))}</span>
                        <span class="google-badge ${c.installed ? 'ok' : 'warn'}">${esc(c.installed ? (lang === 'en' ? 'Installed' : 'نصب‌شده') : (lang === 'en' ? 'Optional Bin' : 'نیاز به باینری'))}</span>
                        <button type="button" class="btn ghost small" data-ec-check="${esc(c.id)}" ${isBusy ? 'disabled' : ''}>${esc(isBusy ? (lang === 'en' ? 'Checking...' : 'در حال بررسی...') : (lang === 'en' ? 'Check / Download Release' : 'دریافت آخرین نسخه'))}</button>
                      </div>
                    </div>
                    ${rel ? `
                      <div class="sub-active-bar" style="margin:0;padding:7px 10px">
                        <div class="sub-active-meta">
                          ${rel.resolved
                            ? `<strong class="ltr" style="font-size:12px">${esc(rel.latestTag || 'latest')}</strong><span class="caption ltr">${esc(rel.assetName || (lang === 'en' ? 'Open releases page for your OS' : 'فایل منطبق یافت نشد — از صفحه Releases دانلود کنید'))}${rel.sizeBytes ? ` (${esc(formatBytes(rel.sizeBytes))})` : ''}</span>`
                            : `<span class="caption">${esc(lang === 'en' ? `Could not reach GitHub API (${rel.networkError || 'network error'}). Use the official link below.` : `دسترسی مستقیم به GitHub API ممکن نشد (${rel.networkError || 'خطای شبکه'}). از لینک رسمی استفاده کنید.`)}</span>`}
                        </div>
                        <a class="btn primary small" href="${esc(rel.downloadUrl || rel.releaseUrl || fallbackUrl)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none">
                          ${esc(rel.downloadUrl ? (lang === 'en' ? 'Download Binary' : 'دانلود فایل') : (lang === 'en' ? 'Open GitHub Releases' : 'صفحه رسمی دانلود'))}
                        </a>
                      </div>
                    ` : ''}
                  </div>
                `;
              }).join('')}
            </div>
            <div class="modal-foot">
              <button type="button" class="btn primary small" id="ec-ok">${esc(lang === 'en' ? 'Close' : 'بستن')}</button>
            </div>
          </div>
        </div>
      `;

      const close = () => { root.hidden = true; root.innerHTML = ''; };
      root.querySelector('#ec-close')?.addEventListener('click', close);
      root.querySelector('#ec-ok')?.addEventListener('click', close);
      root.querySelector('#ec-backdrop')?.addEventListener('click', (e) => { if (e.target && e.target.id === 'ec-backdrop') close(); });
      root.querySelectorAll('[data-ec-check]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const coreId = btn.dataset.ecCheck;
          busyMap[coreId] = true;
          render();
          try {
            releaseMap[coreId] = await apiCall('POST', '/api/v3/extended-cores/install', { coreId });
          } catch (err) {
            if (typeof toast === 'function') toast(err.message, 'err');
          } finally {
            busyMap[coreId] = false;
            render();
          }
        });
      });
    };

    render();
  }

  /* -------------------------------------------------------------------------- */
  /* 4. QR Code Image Scanner Modal (Native BarcodeDetector API)                */
  /* -------------------------------------------------------------------------- */
  function openQrScannerModal({ toast, onDecoded } = {}) {
    const root = document.getElementById('modal-root');
    if (!root) return;
    const lang = getLang();
    const supported = typeof window !== 'undefined' && typeof window.BarcodeDetector === 'function';
    let decodedText = '';
    let statusMsg = supported
      ? ''
      : (lang === 'en'
        ? 'This browser does not support native QR image decoding (BarcodeDetector). Please use Chrome / Edge / Sayeban Desktop, or paste the link with Ctrl+V.'
        : 'مرورگر فعلی شما از خواندن مستقیم تصویر QR (BarcodeDetector) پشتیبانی نمی‌کند. لطفاً از Chrome / Edge / نسخه دسکتاپ سایه‌بان استفاده کنید یا لینک را با Ctrl+V وارد کنید.');
    let previewUrl = '';
    let busy = false;

    const close = () => {
      if (previewUrl) { try { URL.revokeObjectURL(previewUrl); } catch {} }
      root.hidden = true;
      root.innerHTML = '';
    };

    const decodeFile = async (file) => {
      if (!file) return;
      if (previewUrl) { try { URL.revokeObjectURL(previewUrl); } catch {} }
      previewUrl = URL.createObjectURL(file);
      decodedText = '';
      if (!supported) {
        render();
        return;
      }
      busy = true;
      statusMsg = lang === 'en' ? 'Scanning image for QR code...' : 'در حال اسکن تصویر برای پیدا کردن کد QR...';
      render();
      try {
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        let bitmap;
        try {
          bitmap = await createImageBitmap(file);
        } catch {
          const img = new Image();
          await new Promise((resolve, reject) => {
            img.onload = resolve;
            img.onerror = () => reject(new Error(lang === 'en' ? 'Invalid image file' : 'فایل تصویر نامعتبر است'));
            img.src = previewUrl;
          });
          bitmap = img;
        }
        const codes = await detector.detect(bitmap);
        if (bitmap && typeof bitmap.close === 'function') bitmap.close();
        if (!codes || !codes.length || !codes[0].rawValue) {
          statusMsg = lang === 'en'
            ? 'No QR code detected in this image. Try a clearer, cropped screenshot.'
            : 'هیچ کد QR در این تصویر پیدا نشد. لطفاً تصویر واضح‌تر یا برش‌خورده‌تری انتخاب کنید.';
        } else {
          decodedText = String(codes[0].rawValue).trim();
          statusMsg = lang === 'en' ? 'QR code decoded successfully!' : 'کد QR با موفقیت خوانده شد!';
        }
      } catch (err) {
        statusMsg = err.message || (lang === 'en' ? 'Could not scan image' : 'خطا در اسکن تصویر');
      } finally {
        busy = false;
        render();
      }
    };

    const render = () => {
      root.hidden = false;
      root.innerHTML = `
        <div class="modal-backdrop" id="qrs-scan-backdrop">
          <div class="modal-card" style="max-width:560px" role="dialog" aria-modal="true">
            <div class="modal-head">
              <h3>${esc(lang === 'en' ? 'Import Config from QR Image' : 'ورود کانفیگ از تصویر QR')}</h3>
              <button type="button" class="icon-btn" id="qrs-scan-close">✕</button>
            </div>
            <div class="modal-body" style="display:flex;flex-direction:column;gap:12px">
              <label class="qr-dropzone" id="qrs-dropzone">
                <input type="file" id="qrs-file-in" accept="image/png,image/jpeg,image/webp,image/*" hidden>
                <strong style="font-size:13.5px">${esc(lang === 'en' ? 'Drop a QR Screenshot Here or Click to Choose' : 'اسکرین‌شات کد QR را اینجا رها کنید یا کلیک کنید')}</strong>
                <span class="caption">${esc(lang === 'en' ? 'Supports PNG, JPG, WebP — vless://, vmess://, trojan://, wireguard://, sayeban://' : 'پشتیبانی از PNG, JPG, WebP — لینک‌های vless, vmess, trojan, wireguard و sayeban://')}</span>
              </label>
              ${previewUrl ? `<div style="display:flex;justify-content:center"><img src="${esc(previewUrl)}" alt="QR preview" style="max-height:170px;border-radius:10px;border:1px solid var(--border-soft)"></div>` : ''}
              ${statusMsg ? `<p class="caption" style="margin:0;color:${decodedText ? 'var(--up-text)' : 'var(--text-dim)'}">${esc(statusMsg)}</p>` : ''}
              ${decodedText ? `
                <textarea class="input ltr" rows="4" id="qrs-decoded-txt" readonly>${esc(decodedText)}</textarea>
                <div style="display:flex;gap:8px;justify-content:flex-end">
                  <button type="button" class="btn primary small" id="qrs-import-decoded" ${busy ? 'disabled' : ''}>${esc(lang === 'en' ? 'Import Decoded Config' : 'افزودن کانفیگ خوانده‌شده')}</button>
                </div>
              ` : ''}
            </div>
            <div class="modal-foot">
              <button type="button" class="btn ghost small" id="qrs-scan-done">${esc(lang === 'en' ? 'Close' : 'بستن')}</button>
            </div>
          </div>
        </div>
      `;

      root.querySelector('#qrs-scan-close')?.addEventListener('click', close);
      root.querySelector('#qrs-scan-done')?.addEventListener('click', close);
      root.querySelector('#qrs-scan-backdrop')?.addEventListener('click', (e) => { if (e.target && e.target.id === 'qrs-scan-backdrop') close(); });
      root.querySelector('#qrs-file-in')?.addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        if (f) decodeFile(f);
      });
      const dz = root.querySelector('#qrs-dropzone');
      if (dz) {
        dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('is-drag'); });
        dz.addEventListener('dragleave', () => dz.classList.remove('is-drag'));
        dz.addEventListener('drop', (e) => {
          e.preventDefault();
          dz.classList.remove('is-drag');
          const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
          if (f) decodeFile(f);
        });
      }
      root.querySelector('#qrs-import-decoded')?.addEventListener('click', async () => {
        if (!decodedText || typeof onDecoded !== 'function') return;
        try {
          close();
          await onDecoded(decodedText);
        } catch (err) {
          if (typeof toast === 'function') toast(err.message, 'err');
        }
      });
    };

    render();
  }

  window.SayebanV33UI = {
    openWireGuardModal,
    openSayebanPackModal,
    openExtendedCoresModal,
    openQrScannerModal,
    getOrCreateDeviceId,
  };
})();
