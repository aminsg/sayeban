(function () {
  'use strict';

  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const PALETTES = {
    theme: { labelFa: 'هماهنگ با تم', labelEn: 'Match Theme', c1: null, c2: null },
    teal: { labelFa: 'فیروزه‌ای اقیانوسی', labelEn: 'Teal Cyan', c1: '#0d9488', c2: '#0284c7' },
    violet: { labelFa: 'بنفش سلطنتی', labelEn: 'Violet Indigo', c1: '#7c3aed', c2: '#db2777' },
    emerald: { labelFa: 'زمردی سایبری', labelEn: 'Emerald Mint', c1: '#059669', c2: '#0d9488' },
    amber: { labelFa: 'طلایی کهربایی', labelEn: 'Amber Gold', c1: '#d97706', c2: '#dc2626' },
    mono: { labelFa: 'تک‌رنگ کلاسیک', labelEn: 'Monochrome', c1: '#0f172a', c2: '#1e293b' },
  };

  function readThemeColors() {
    const cs = getComputedStyle(document.documentElement);
    const teal = (cs.getPropertyValue('--teal') || '#2dd4bf').trim() || '#2dd4bf';
    const cyan = (cs.getPropertyValue('--cyan') || '#38bdf8').trim() || '#38bdf8';
    return { c1: teal, c2: cyan };
  }

  function clampHexDark(hex) {
    const raw = String(hex || '').trim().replace(/^#/, '');
    if (!/^[0-9a-fA-F]{6}$/.test(raw)) return '#0f172a';
    const r = parseInt(raw.slice(0, 2), 16);
    const g = parseInt(raw.slice(2, 4), 16);
    const b = parseInt(raw.slice(4, 6), 16);
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    if (lum <= 0.42) return `#${raw}`;
    const factor = 0.42 / lum;
    const toHex = (v) => Math.max(0, Math.min(255, Math.round(v * factor))).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  function resolvePalette(paletteId, style) {
    if (style === 'classic') return { c1: '#000000', c2: '#000000' };
    const p = PALETTES[paletteId] || PALETTES.mono;
    if (!p.c1) {
      const th = readThemeColors();
      return { c1: clampHexDark(th.c1), c2: clampHexDark(th.c2) };
    }
    return { c1: clampHexDark(p.c1), c2: clampHexDark(p.c2) };
  }

  function isFinderZone(r, c, n) {
    const tl = r < 7 && c < 7;
    const tr = r < 7 && c >= n - 7;
    const bl = r >= n - 7 && c < 7;
    return tl || tr || bl;
  }

  function drawFinder(x, y, size, style, fgAttr) {
    const outerR = style === 'classic' ? 0 : (style === 'minimal' ? 1.2 : 1.6);
    const innerR = style === 'classic' ? 0 : (style === 'minimal' ? 0.6 : 0.9);
    const strokeW = size / 7;
    return `
      <rect x="${x + strokeW / 2}" y="${y + strokeW / 2}" width="${size - strokeW}" height="${size - strokeW}" rx="${outerR}" fill="none" stroke="${fgAttr}" stroke-width="${strokeW}"/>
      <rect x="${x + strokeW * 2}" y="${y + strokeW * 2}" width="${strokeW * 3}" height="${strokeW * 3}" rx="${innerR}" fill="${fgAttr}"/>
    `;
  }

  function buildQrCardSvg(text, opts = {}) {
    const enc = window.SayebanQR && window.SayebanQR.encodeMatrix;
    if (!enc) return null;
    const mat = enc(text);
    if (!mat) return null;

    const style = opts.style || 'sayeban';
    const shape = opts.shape || 'rounded';
    const showLogo = opts.showLogo !== false && style !== 'classic';
    const showHeader = opts.showHeader === true && style !== 'classic';
    const clipText = (val, maxLen) => {
      const s = String(val || '').trim();
      return s.length > maxLen ? `${s.slice(0, Math.max(1, maxLen - 1))}…` : s;
    };
    const title = clipText(opts.title || 'Sayeban', 22);
    const proto = String(opts.protocol || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 10);
    const subtitle = clipText(opts.subtitle || 'Sayeban Secure Config', 28);
    const { c1, c2 } = resolvePalette(opts.palette || 'theme', style);

    const n = mat.length;
    const quiet = 4;
    const qrUnits = n + quiet * 2;
    const cardW = 360;
    const padX = 28;
    const headerH = showHeader ? 68 : 24;
    const qrBoxSize = cardW - padX * 2;
    const footerH = style === 'classic' ? 24 : 46;
    const cardH = headerH + qrBoxSize + footerH;
    const modSize = (qrBoxSize - 24) / qrUnits;
    const qrOriginX = padX + 12;
    const qrOriginY = headerH + 12;

    const isDarkCard = style === 'sayeban' || style === 'neon';
    const cardBgStart = style === 'sayeban' ? '#0b1222' : (style === 'neon' ? '#050816' : '#ffffff');
    const cardBgEnd = style === 'sayeban' ? '#131d35' : (style === 'neon' ? '#111b3a' : '#f8fafc');
    const cardBorder = style === 'neon' ? c1 : (isDarkCard ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.12)');
    const textMain = isDarkCard ? '#f8fafc' : '#0f172a';
    const textSub = isDarkCard ? '#94a3b8' : '#475569';
    const trayBg = '#ffffff';
    const gradId = `sybQrG_${Math.floor(Math.random() * 1e6)}`;
    const bgId = `sybCardBg_${Math.floor(Math.random() * 1e6)}`;
    const fgAttr = style === 'classic' ? '#000000' : (style === 'minimal' && (opts.palette === 'mono' || !opts.palette) ? '#0f172a' : `url(#${gradId})`);

    // Conservative logo cutout so ECC-L cameras still read smoothly
    const logoSizeMods = showLogo && n >= 25 ? Math.min(5, Math.max(3, Math.floor(n * 0.13) | 1)) : 0;
    const logoMin = Math.floor((n - logoSizeMods) / 2);
    const logoMax = logoMin + logoSizeMods - 1;

    let modulesSvg = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (mat[r][c] !== 1) continue;
        if (isFinderZone(r, c, n)) continue;
        if (logoSizeMods && r >= logoMin && r <= logoMax && c >= logoMin && c <= logoMax) continue;
        const x = qrOriginX + (c + quiet) * modSize;
        const y = qrOriginY + (r + quiet) * modSize;
        if (shape === 'dots') {
          const rad = modSize * 0.44;
          modulesSvg += `<circle cx="${(x + modSize / 2).toFixed(2)}" cy="${(y + modSize / 2).toFixed(2)}" r="${rad.toFixed(2)}" fill="${fgAttr}"/>`;
        } else if (shape === 'diamond') {
          const cx = x + modSize / 2;
          const cy = y + modSize / 2;
          const h = modSize * 0.48;
          modulesSvg += `<polygon points="${cx.toFixed(2)},${(cy - h).toFixed(2)} ${(cx + h).toFixed(2)},${cy.toFixed(2)} ${cx.toFixed(2)},${(cy + h).toFixed(2)} ${(cx - h).toFixed(2)},${cy.toFixed(2)}" fill="${fgAttr}"/>`;
        } else if (shape === 'rounded' && style !== 'classic') {
          const pad = modSize * 0.06;
          const sz = modSize - pad * 2;
          modulesSvg += `<rect x="${(x + pad).toFixed(2)}" y="${(y + pad).toFixed(2)}" width="${sz.toFixed(2)}" height="${sz.toFixed(2)}" rx="${(sz * 0.34).toFixed(2)}" fill="${fgAttr}"/>`;
        } else {
          modulesSvg += `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${(modSize + 0.04).toFixed(2)}" height="${(modSize + 0.04).toFixed(2)}" fill="${fgAttr}"/>`;
        }
      }
    }

    const fSize = 7 * modSize;
    const findersSvg = [
      drawFinder(qrOriginX + quiet * modSize, qrOriginY + quiet * modSize, fSize, style, fgAttr),
      drawFinder(qrOriginX + (n - 7 + quiet) * modSize, qrOriginY + quiet * modSize, fSize, style, fgAttr),
      drawFinder(qrOriginX + quiet * modSize, qrOriginY + (n - 7 + quiet) * modSize, fSize, style, fgAttr),
    ].join('');

    let logoSvg = '';
    if (logoSizeMods > 0) {
      const lx = qrOriginX + (logoMin + quiet) * modSize;
      const ly = qrOriginY + (logoMin + quiet) * modSize;
      const lsz = logoSizeMods * modSize;
      const cx = lx + lsz / 2;
      const cy = ly + lsz / 2;
      const pad = lsz * 0.14;
      logoSvg = `
        <rect x="${(lx - pad).toFixed(2)}" y="${(ly - pad).toFixed(2)}" width="${(lsz + pad * 2).toFixed(2)}" height="${(lsz + pad * 2).toFixed(2)}" rx="${(lsz * 0.32).toFixed(2)}" fill="#ffffff"/>
        <rect x="${lx.toFixed(2)}" y="${ly.toFixed(2)}" width="${lsz.toFixed(2)}" height="${lsz.toFixed(2)}" rx="${(lsz * 0.28).toFixed(2)}" fill="url(#${gradId})"/>
        <path transform="translate(${(cx - lsz * 0.28).toFixed(2)},${(cy - lsz * 0.28).toFixed(2)}) scale(${(lsz * 0.56 / 24).toFixed(4)})" d="M12 2 4 6v6c0 5 3.4 9.2 8 10 4.6-.8 8-5 8-10V6l-8-4Z" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linejoin="round"/>
      `;
    }

    const badgeW = proto ? Math.max(48, Math.min(86, proto.length * 7.2 + 16)) : 0;
    const badgeX = cardW - padX - badgeW;
    const textStartX = padX + 42;
    const textMaxW = Math.max(80, (proto ? badgeX - 10 : cardW - padX) - textStartX);
    const headerClipId = `sybQrHdrClip_${Math.floor(Math.random() * 1e6)}`;

    const headerSvg = showHeader ? `
      <defs>
        <clipPath id="${headerClipId}">
          <rect x="${textStartX}" y="14" width="${textMaxW}" height="44"/>
        </clipPath>
      </defs>
      <g direction="ltr">
        <rect x="${padX}" y="20" width="32" height="32" rx="10" fill="url(#${gradId})"/>
        <path transform="translate(${padX + 7},27) scale(0.75)" d="M12 2 4 6v6c0 5 3.4 9.2 8 10 4.6-.8 8-5 8-10V6l-8-4Z" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linejoin="round"/>
        <g clip-path="url(#${headerClipId})">
          <text x="${textStartX}" y="35" text-anchor="start" direction="ltr" unicode-bidi="plaintext" font-family="Vazirmatn, system-ui, sans-serif" font-size="13.5" font-weight="800" fill="${textMain}">${esc(title)}</text>
          <text x="${textStartX}" y="51" text-anchor="start" direction="ltr" unicode-bidi="plaintext" font-family="Vazirmatn, system-ui, sans-serif" font-size="10.5" fill="${textSub}">${esc(subtitle || 'Sayeban Secure Config')}</text>
        </g>
        ${proto ? `
          <rect x="${badgeX}" y="25" width="${badgeW}" height="22" rx="11" fill="${isDarkCard ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.06)'}" stroke="${c1}" stroke-opacity="0.5"/>
          <text x="${badgeX + badgeW / 2}" y="39.5" text-anchor="middle" direction="ltr" font-family="Vazirmatn, system-ui, sans-serif" font-size="9.5" font-weight="800" fill="${isDarkCard ? c1 : '#0f172a'}">${esc(proto)}</text>
        ` : ''}
      </g>
    ` : '';

    const footerSvg = style === 'classic'
      ? ''
      : `<text x="${cardW / 2}" y="${cardH - 18}" text-anchor="middle" direction="ltr" font-family="Vazirmatn, system-ui, sans-serif" font-size="10.5" font-weight="700" letter-spacing="1.6" fill="${textSub}">SAYEBAN · SECURE QR</text>`;

    return {
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cardW} ${cardH}" width="${cardW}" height="${cardH}" role="img" aria-label="Sayeban Branded QR Code">
        <defs>
          <linearGradient id="${bgId}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="${cardBgStart}"/>
            <stop offset="100%" stop-color="${cardBgEnd}"/>
          </linearGradient>
          <linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="${c1}"/>
            <stop offset="100%" stop-color="${c2}"/>
          </linearGradient>
        </defs>
        <rect x="0.75" y="0.75" width="${cardW - 1.5}" height="${cardH - 1.5}" rx="${style === 'classic' ? 6 : 22}" fill="url(#${bgId})" stroke="${cardBorder}" stroke-width="1.5"/>
        ${headerSvg}
        <rect x="${padX}" y="${headerH}" width="${qrBoxSize}" height="${qrBoxSize}" rx="${style === 'classic' ? 4 : 18}" fill="${trayBg}"/>
        ${modulesSvg}
        ${findersSvg}
        ${logoSvg}
        ${footerSvg}
      </svg>`,
      width: cardW,
      height: cardH,
    };
  }

  function downloadSvg(svgMarkup, fileName) {
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName.endsWith('.svg') ? fileName : `${fileName}.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function downloadPng(svgMarkup, width, height, fileName, scale = 3) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const svgBlob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = width * scale;
          canvas.height = height * scale;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          URL.revokeObjectURL(url);
          const pngUrl = canvas.toDataURL('image/png');
          const a = document.createElement('a');
          a.href = pngUrl;
          a.download = fileName.endsWith('.png') ? fileName : `${fileName}.png`;
          a.click();
          resolve(true);
        } catch (err) {
          URL.revokeObjectURL(url);
          reject(err);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('PNG export failed'));
      };
      img.src = url;
    });
  }

  function openStudio(node, { copyText, toast, masked = false, onOpenPack } = {}) {
    const root = document.getElementById('modal-root');
    if (!root || !node) return;
    const lang = (document.documentElement.lang || 'fa').toLowerCase().startsWith('en') ? 'en' : 'fa';
    const link = node.sybLocked
      ? (node.raw && node.raw.startsWith('sayeban://') ? node.raw : '')
      : (node.raw || JSON.stringify(node.outbound || {}));
    const displayLink = link || (lang === 'en' ? '[Locked Sayeban Config]' : '[کانفیگ قفل‌شده سایه‌بان]');

    const state = {
      style: 'sayeban',
      shape: 'square',
      palette: 'mono',
      showLogo: false,
      showHeader: false,
    };

    const renderPreview = () => {
      const box = root.querySelector('#qrs-preview');
      if (!box) return;
      if (!link) {
        box.innerHTML = `<div class="qr-fallback">${esc(lang === 'en' ? 'Locked config cannot be exported as raw QR.' : 'این کانفیگ قفل‌شده است و خروجی QR خام ندارد.')}</div>`;
        return null;
      }
      const res = buildQrCardSvg(link, {
        ...state,
        title: node.name || 'Sayeban',
        protocol: node.protocol || '',
        subtitle: node.sybLocked ? (lang === 'en' ? 'Exclusive Protected Node' : 'کانفیگ اختصاصی محافظت‌شده') : (node.host ? `${node.host}:${node.port || ''}` : 'Sayeban Config'),
      });
      if (!res) {
        box.innerHTML = `<div class="qr-fallback">${esc(lang === 'en' ? `Link is too long for offline QR (${link.length} chars). Export as .syb file instead.` : `لینک برای QR آفلاین طولانی است (${link.length} کاراکتر). از فایل .syb استفاده کنید.`)}</div>`;
        return null;
      }
      box.innerHTML = res.svg;
      return res;
    };

    let lastRendered = null;
    const safeName = String(node.name || 'sayeban-qr').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'sayeban-qr';

    root.hidden = false;
    root.innerHTML = `
      <div class="modal-backdrop" id="qrs-backdrop">
        <div class="modal-card" style="max-width:740px" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h3>${esc(lang === 'en' ? 'Sayeban Branded QR Studio' : 'استودیوی کارت QR برند سایه‌بان')}</h3>
            <button type="button" class="icon-btn" id="qrs-close">✕</button>
          </div>
          <div class="modal-body qrs-layout">
            <div class="qrs-preview-pane">
              <div id="qrs-preview" class="qrs-preview-box"></div>
            </div>
            <div class="qrs-controls-pane">
              <label class="field">
                <span>${esc(lang === 'en' ? 'Card Style' : 'استایل کارت')}</span>
                <select class="input" id="qrs-style">
                  <option value="sayeban">${esc(lang === 'en' ? 'Sayeban Branded (Dark)' : 'کارت برند سایه‌بان (تیره)')}</option>
                  <option value="neon">${esc(lang === 'en' ? 'Cyber Neon' : 'نئون سایبری')}</option>
                  <option value="minimal">${esc(lang === 'en' ? 'Minimal Editorial (Light)' : 'مینیمال روشن')}</option>
                  <option value="classic">${esc(lang === 'en' ? 'Classic Print (B&W)' : 'استاندارد چاپی (سیاه‌وسفید)')}</option>
                </select>
              </label>
              <label class="field">
                <span>${esc(lang === 'en' ? 'Module Shape' : 'فرم نقاط QR')}</span>
                <select class="input" id="qrs-shape">
                  <option value="square" selected>${esc(lang === 'en' ? 'Sharp Square (Best Scan)' : 'مربعی کلاسیک (بهترین اسکن)')}</option>
                  <option value="rounded">${esc(lang === 'en' ? 'Rounded Modern' : 'گرد مدرن')}</option>
                  <option value="dots">${esc(lang === 'en' ? 'Dots' : 'نقطه‌ای')}</option>
                  <option value="diamond">${esc(lang === 'en' ? 'Diamond' : 'الماسی')}</option>
                </select>
              </label>
              <label class="field">
                <span>${esc(lang === 'en' ? 'Color Gradient' : 'پالت رنگی')}</span>
                <select class="input" id="qrs-palette">
                  ${Object.entries(PALETTES).map(([k, v]) => `<option value="${k}" ${k === state.palette ? 'selected' : ''}>${esc(lang === 'en' ? v.labelEn : v.labelFa)}</option>`).join('')}
                </select>
              </label>
              <label class="check-row"><input type="checkbox" id="qrs-logo"><span>${esc(lang === 'en' ? 'Show Sayeban Shield Logo (optional)' : 'نمایش لوگوی سایه‌بان در مرکز (اختیاری)')}</span></label>
              <label class="check-row"><input type="checkbox" id="qrs-header"><span>${esc(lang === 'en' ? 'Show Server Name & Protocol Badge' : 'نمایش نام سرور و نشان پروتکل')}</span></label>
              <textarea class="input ltr" rows="2" readonly style="font-size:11px;margin-top:4px">${esc(masked || node.sybLocked ? '••••••••••••••••' : displayLink)}</textarea>
            </div>
          </div>
          <div class="modal-foot" style="flex-wrap:wrap;gap:8px;justify-content:space-between">
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              ${!node.sybLocked && typeof onOpenPack === 'function' ? `<button type="button" class="btn ghost small" id="qrs-to-pack">${esc(lang === 'en' ? 'Protect as .syb' : 'قفل و ساخت بسته .syb')}</button>` : ''}
              ${!node.sybLocked ? `<button type="button" class="btn ghost small" id="qrs-encrypted">${esc(lang === 'en' ? 'Encrypted QR (SYBQR1)' : 'QR رمزنگاری‌شده (SYBQR1)')}</button>` : ''}
              <button type="button" class="btn ghost small" id="qrs-copy" ${!link ? 'disabled' : ''}>${esc(lang === 'en' ? 'Copy Link' : 'کپی لینک')}</button>
            </div>
            <div class="modal-foot-btns" style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn ghost small" id="qrs-dl-svg">${esc(lang === 'en' ? 'Download SVG' : 'دانلود SVG')}</button>
              <button type="button" class="btn primary small" id="qrs-dl-png">${esc(lang === 'en' ? 'Download PNG (HD)' : 'دانلود PNG باکیفیت')}</button>
            </div>
          </div>
        </div>
      </div>
    `;

    lastRendered = renderPreview();
    const close = () => { root.hidden = true; root.innerHTML = ''; };
    root.querySelector('#qrs-close')?.addEventListener('click', close);
    root.querySelector('#qrs-backdrop')?.addEventListener('click', (e) => { if (e.target && e.target.id === 'qrs-backdrop') close(); });
    root.querySelector('#qrs-style')?.addEventListener('change', (e) => { state.style = e.target.value; lastRendered = renderPreview(); });
    root.querySelector('#qrs-shape')?.addEventListener('change', (e) => { state.shape = e.target.value; lastRendered = renderPreview(); });
    root.querySelector('#qrs-palette')?.addEventListener('change', (e) => { state.palette = e.target.value; lastRendered = renderPreview(); });
    root.querySelector('#qrs-logo')?.addEventListener('change', (e) => { state.showLogo = e.target.checked; lastRendered = renderPreview(); });
    root.querySelector('#qrs-header')?.addEventListener('change', (e) => { state.showHeader = e.target.checked; lastRendered = renderPreview(); });
    root.querySelector('#qrs-copy')?.addEventListener('click', () => {
      if (link && typeof copyText === 'function') copyText(link);
    });
    root.querySelector('#qrs-to-pack')?.addEventListener('click', () => {
      close();
      if (typeof onOpenPack === 'function') onOpenPack([node.id]);
    });
    root.querySelector('#qrs-encrypted')?.addEventListener('click', () => {
      close();
      openEncryptedSyncModal({ text: link, nodeName: node.name || 'Sayeban', copyText, toast });
    });
    root.querySelector('#qrs-dl-svg')?.addEventListener('click', () => {
      if (!lastRendered) return;
      downloadSvg(lastRendered.svg, safeName);
      if (typeof toast === 'function') toast(lang === 'en' ? 'SVG downloaded' : 'فایل SVG دانلود شد', 'ok');
    });
    root.querySelector('#qrs-dl-png')?.addEventListener('click', async () => {
      if (!lastRendered) return;
      try {
        await downloadPng(lastRendered.svg, lastRendered.width, lastRendered.height, safeName, 3);
        if (typeof toast === 'function') toast(lang === 'en' ? 'HD PNG downloaded' : 'تصویر PNG باکیفیت دانلود شد', 'ok');
      } catch (err) {
        if (typeof toast === 'function') toast(err.message, 'err');
      }
    });
  }

  function openEncryptedSyncModal({ text = '', nodeIds = [], nodeName = 'Sayeban', copyText, toast } = {}) {
    const root = document.getElementById('modal-root');
    if (!root) return;
    const lang = (document.documentElement.lang || 'fa').toLowerCase().startsWith('en') ? 'en' : 'fa';
    let frames = [];
    let frameIndex = 0;

    const renderFrame = () => {
      const box = root.querySelector('#sybqr-preview');
      const meta = root.querySelector('#sybqr-meta');
      const prevBtn = root.querySelector('#sybqr-prev');
      const nextBtn = root.querySelector('#sybqr-next');
      const copyBtn = root.querySelector('#sybqr-copy-frames');
      const playBtn = root.querySelector('#sybqr-play');
      if (!box) return;
      if (!frames.length) {
        box.innerHTML = `<div class="qr-fallback">${esc(lang === 'en' ? 'Enter a password (min 6 chars) and generate encrypted frames compatible with Sayeban Android.' : 'رمز عبور (حداقل ۶ کاراکتر) را وارد کنید تا فریم‌های رمزنگاری‌شده سازگار با نسخه اندروید سایه‌بان ساخته شوند.')}</div>`;
        if (meta) meta.textContent = '';
        if (prevBtn) prevBtn.disabled = true;
        if (nextBtn) nextBtn.disabled = true;
        if (copyBtn) copyBtn.disabled = true;
        if (playBtn) playBtn.disabled = true;
        return;
      }
      const cur = frames[frameIndex];
      const svgRes = buildQrCardSvg(cur, { style: 'classic', shape: 'square', palette: 'mono', showLogo: false, showHeader: false });
      box.innerHTML = svgRes ? svgRes.svg : `<pre class="ltr" style="font-size:11px;word-break:break-all">${esc(cur)}</pre>`;
      if (meta) meta.textContent = lang === 'en' ? `Frame ${frameIndex + 1} / ${frames.length}` : `فریم ${frameIndex + 1} از ${frames.length}`;
      if (prevBtn) prevBtn.disabled = frameIndex <= 0;
      if (nextBtn) nextBtn.disabled = frameIndex >= frames.length - 1;
      if (copyBtn) copyBtn.disabled = false;
      if (playBtn) playBtn.disabled = frames.length <= 1;
    };

    root.hidden = false;
    root.innerHTML = `
      <div class="modal-backdrop" id="sybqr-backdrop">
        <div class="modal-card" style="max-width:740px" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h3>${esc(lang === 'en' ? 'Encrypted QR Transfer (SYBQR1 · E2E)' : 'انتقال رمزنگاری‌شده با QR (SYBQR1)')} — ${esc(nodeName)}</h3>
            <button type="button" class="icon-btn" id="sybqr-close">✕</button>
          </div>
          <div class="modal-body qrs-layout">
            <div class="qrs-preview-pane">
              <div id="sybqr-preview" class="qrs-preview-box"></div>
              <div style="display:flex;align-items:center;justify-content:center;gap:8px;margin-top:8px;flex-wrap:wrap">
                <button type="button" class="btn ghost small" id="sybqr-prev" disabled>${esc(lang === 'en' ? 'Prev' : 'قبلی')}</button>
                <span id="sybqr-meta" class="ltr" style="font-size:12px;font-weight:700"></span>
                <button type="button" class="btn ghost small" id="sybqr-next" disabled>${esc(lang === 'en' ? 'Next' : 'بعدی')}</button>
                <button type="button" class="btn ghost small" id="sybqr-play" disabled>${esc(lang === 'en' ? '▶ Play' : '▶ پخش خودکار')}</button>
                <select class="input select-compact ltr" id="sybqr-speed" style="width:auto;padding:4px 8px;font-size:12px">
                  <option value="800">0.8s</option>
                  <option value="1200" selected>1.2s</option>
                  <option value="2000">2.0s</option>
                </select>
              </div>
            </div>
            <div class="qrs-controls-pane">
              <label class="field">
                <span>${esc(lang === 'en' ? 'Encryption Password (min 6 chars)' : 'رمز عبور رمزنگاری (حداقل ۶ کاراکتر)')}</span>
                <input type="password" class="input ltr" id="sybqr-pass" placeholder="••••••" autocomplete="off">
              </label>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button type="button" class="btn primary small" id="sybqr-gen">${esc(lang === 'en' ? 'Generate SYBQR1 Frames' : 'تولید فریم‌های SYBQR1')}</button>
                <button type="button" class="btn ghost small" id="sybqr-copy-frames" disabled>${esc(lang === 'en' ? 'Copy All Frames' : 'کپی همه فریم‌ها')}</button>
              </div>
              <hr style="border:none;border-top:1px solid var(--border,rgba(255,255,255,0.1));margin:10px 0">
              <label class="field">
                <span>${esc(lang === 'en' ? 'Import from Android (SYBQR1 frames or JSON envelope)' : 'دریافت از اندروید (فریم‌های SYBQR1 یا بسته رمزنگاری‌شده)')}</span>
                <textarea class="input ltr" id="sybqr-in" rows="4" placeholder="SYBQR1:1/3:abcdef:..."></textarea>
              </label>
              <button type="button" class="btn ghost small" id="sybqr-import">${esc(lang === 'en' ? 'Decrypt & Import' : 'رمزگشایی و ایمپورت')}</button>
            </div>
          </div>
        </div>
      </div>
    `;

    let playTimer = null;
    const stopAutoPlay = () => {
      if (playTimer) {
        clearInterval(playTimer);
        playTimer = null;
      }
      const playBtn = root.querySelector('#sybqr-play');
      if (playBtn) playBtn.textContent = lang === 'en' ? '▶ Play' : '▶ پخش خودکار';
    };
    const startAutoPlay = () => {
      if (frames.length <= 1) return;
      stopAutoPlay();
      const delayMs = Number(root.querySelector('#sybqr-speed')?.value) || 1200;
      const playBtn = root.querySelector('#sybqr-play');
      if (playBtn) playBtn.textContent = lang === 'en' ? '⏸ Pause' : '⏸ توقف';
      playTimer = setInterval(() => {
        if (!frames.length) return stopAutoPlay();
        frameIndex = (frameIndex + 1) % frames.length;
        renderFrame();
      }, delayMs);
    };

    renderFrame();
    const close = () => { stopAutoPlay(); root.hidden = true; root.innerHTML = ''; };
    root.querySelector('#sybqr-close')?.addEventListener('click', close);
    root.querySelector('#sybqr-backdrop')?.addEventListener('click', (e) => { if (e.target && e.target.id === 'sybqr-backdrop') close(); });
    root.querySelector('#sybqr-prev')?.addEventListener('click', () => { stopAutoPlay(); if (frameIndex > 0) { frameIndex -= 1; renderFrame(); } });
    root.querySelector('#sybqr-next')?.addEventListener('click', () => { stopAutoPlay(); if (frameIndex < frames.length - 1) { frameIndex += 1; renderFrame(); } });
    root.querySelector('#sybqr-play')?.addEventListener('click', () => { if (playTimer) stopAutoPlay(); else startAutoPlay(); });
    root.querySelector('#sybqr-speed')?.addEventListener('change', () => { if (playTimer) startAutoPlay(); });
    root.querySelector('#sybqr-copy-frames')?.addEventListener('click', () => {
      if (frames.length && typeof copyText === 'function') copyText(frames.join('\n'));
    });
    root.querySelector('#sybqr-gen')?.addEventListener('click', async () => {
      const password = String(root.querySelector('#sybqr-pass')?.value || '');
      if (password.length < 6) {
        if (typeof toast === 'function') toast(lang === 'en' ? 'Password must be at least 6 characters.' : 'رمز عبور باید حداقل ۶ کاراکتر باشد.', 'err');
        return;
      }
      try {
        const res = await fetch('/api/v3/sync/qr-export', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password, text, nodeIds }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed');
        frames = Array.isArray(data.frames) ? data.frames : [];
        frameIndex = 0;
        renderFrame();
        if (typeof toast === 'function') toast(lang === 'en' ? `Generated ${frames.length} encrypted frame(s)` : `${frames.length} فریم رمزنگاری‌شده ساخته شد`, 'ok');
      } catch (err) {
        if (typeof toast === 'function') toast(err.message, 'err');
      }
    });
    root.querySelector('#sybqr-import')?.addEventListener('click', async () => {
      const password = String(root.querySelector('#sybqr-pass')?.value || '');
      const payload = String(root.querySelector('#sybqr-in')?.value || '').trim();
      if (password.length < 6 || !payload) {
        if (typeof toast === 'function') toast(lang === 'en' ? 'Enter password and encrypted payload.' : 'رمز عبور و متن رمزنگاری‌شده را وارد کنید.', 'err');
        return;
      }
      try {
        const res = await fetch('/api/v3/sync/qr-import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password, payload }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed');
        if (typeof toast === 'function') toast(lang === 'en' ? `Imported ${data.added || 0} config(s)` : `${data.added || 0} کانفیگ با موفقیت وارد شد`, 'ok');
        close();
      } catch (err) {
        if (typeof toast === 'function') toast(err.message, 'err');
      }
    });
  }

  window.SayebanQRStudio = { openStudio, openEncryptedSyncModal, buildQrCardSvg, PALETTES };
})();
