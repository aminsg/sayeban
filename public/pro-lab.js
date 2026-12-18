(function () {
  'use strict';

  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  const labState = {
    tab: 'forensics', // forensics | engineering | ops
    leakRes: null,
    webrtcIps: null,
    cidrRes: null,
    dpiLabRes: null,
    jitterHistory: [],
    jitterTimer: null,
    jitterSummary: null,
    traceRes: null,
    previewCore: 'sing-box',
    previewContent: '',
    previewFormat: 'json',
    provisionRes: null,
    relayRes: null,
    lanDevices: null,
    asnPools: null,
    asnScanRes: null,
    ispPresets: null,
    sshJob: null,
    sshPoll: null,
    updateRes: null,
  };

  function getApi(ctx) {
    return ctx.api;
  }

  function runWebRtcProbe() {
    return new Promise((resolve) => {
      const RTCPeer = window.RTCPeerConnection || window.webkitRTCPeerConnection || window.mozRTCPeerConnection;
      if (!RTCPeer) return resolve({ supported: false, ips: [] });
      const ips = new Set();
      let pc;
      try {
        pc = new RTCPeer({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
        pc.createDataChannel('sayeban-probe');
        pc.onicecandidate = (e) => {
          if (!e || !e.candidate || !e.candidate.candidate) return;
          const m = e.candidate.candidate.match(/(?:\d{1,3}\.){3}\d{1,3}|[0-9a-f:]{6,}/ig);
          if (m) m.forEach((x) => { if (!x.startsWith('0.')) ips.add(x); });
        };
        pc.createOffer().then((o) => pc.setLocalDescription(o)).catch(() => {});
      } catch {
        return resolve({ supported: false, ips: [] });
      }
      setTimeout(() => {
        try { if (pc) pc.close(); } catch {}
        resolve({ supported: true, ips: Array.from(ips) });
      }, 2200);
    });
  }

  function renderJitterSvg(samples) {
    const pts = (Array.isArray(samples) ? samples : []).slice(-40);
    if (!pts.length) return '';
    const w = 360;
    const h = 64;
    const maxVal = Math.max(80, ...pts.map((s) => (s.ok && typeof s.ms === 'number' ? s.ms : 0)));
    const coords = pts.map((s, i) => {
      const x = pts.length === 1 ? w / 2 : (i / (pts.length - 1)) * w;
      const y = s.ok && typeof s.ms === 'number' ? h - 6 - ((s.ms / maxVal) * (h - 14)) : h - 4;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
    return `<svg viewBox="0 0 ${w} ${h}" style="width:100%;height:68px;background:var(--card-deep-bg);border-radius:var(--radius-sm);border:1px solid var(--border)" aria-label="Live Jitter Chart">
      <polyline fill="none" stroke="var(--teal)" stroke-width="2" points="${coords}"/>
      ${pts.map((s, i) => {
        if (s.ok) return '';
        const x = pts.length === 1 ? w / 2 : (i / (pts.length - 1)) * w;
        return `<circle cx="${x.toFixed(1)}" cy="${h - 6}" r="3" fill="var(--danger-text)"/>`;
      }).join('')}
    </svg>`;
  }

  function renderForensicsTab(ctx) {
    const S = ctx.getState() || {};
    const nodes = S.nodes || [];
    const lr = labState.leakRes;
    const dr = labState.dpiLabRes;
    const cr = labState.cidrRes;
    const js = labState.jitterSummary;

    return `
      <div class="ed-grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px">
        <div class="panel-inner" style="background:var(--card-inner-bg);border:1px solid var(--border);border-radius:var(--radius-md);padding:14px">
          <h4 style="margin:0 0 6px;font-size:13px">ممیز نشت واقعی (DNS / WebRTC / IPv6)</h4>
          <p class="caption" style="margin:0 0 10px">تست هم‌زمان مسیر تونل، ریسک IPv6 و کاندیدهای واقعی WebRTC درون مرورگر.</p>
          <button type="button" class="btn primary small" id="pl-leak-btn">اجرای تست کامل نشت</button>
          ${lr ? `
            <div style="margin-top:10px;font-size:12px;display:grid;gap:4px">
              <div>وضعیت کلی: <strong style="color:${lr.verdict === 'safe' ? 'var(--ok-text)' : 'var(--warn-text)'}">${esc(lr.verdict === 'safe' ? 'ایمن (بدون نشت)' : lr.verdict)}</strong></div>
              <div>IPv6: <span class="ltr">${esc((lr.ipv6 && lr.ipv6.ip) || '—')}</span> — ${esc((lr.ipv6 && lr.ipv6.note) || '')}</div>
              <div>WebRTC IPs: <span class="ltr">${esc(labState.webrtcIps && labState.webrtcIps.ips && labState.webrtcIps.ips.length ? labState.webrtcIps.ips.join(', ') : 'بدون نشت / پنهان')}</span></div>
            </div>` : ''}
        </div>

        <div class="panel-inner" style="background:var(--card-inner-bg);border:1px solid var(--border);border-radius:var(--radius-md);padding:14px">
          <h4 style="margin:0 0 6px;font-size:13px">تحلیل‌گر نوع سانسور مسیر (Active DPI Lab)</h4>
          <p class="caption" style="margin:0 0 8px">تشخیص مسموم‌سازی DNS، تزریق RST، فیلتر SNI و افت سرعت TLS.</p>
          <div style="display:flex;gap:6px;margin-bottom:8px">
            <input class="input ltr" id="pl-dpi-domain" value="${esc(dr ? dr.domain : 'www.youtube.com')}" placeholder="www.youtube.com">
            <button type="button" class="btn primary small" id="pl-dpi-btn">بررسی</button>
          </div>
          ${dr ? `
            <div style="font-size:12px;display:grid;gap:4px">
              <div>تشخیص: <strong class="ltr" style="color:${dr.verdict === 'clear' ? 'var(--ok-text)' : 'var(--danger-text)'}">${esc(dr.verdict)}</strong></div>
              <div class="ltr caption">System DNS: ${esc((dr.dns && dr.dns.systemIps || []).join(', ') || '—')}</div>
              <div class="ltr caption">DoH (1.1.1.1): ${esc((dr.dns && dr.dns.dohIps || []).join(', ') || '—')}</div>
              ${(dr.findings || []).map((f) => `<div style="margin-top:2px">• ${esc(f)}</div>`).join('')}
            </div>` : ''}
        </div>

        <div class="panel-inner" style="background:var(--card-inner-bg);border:1px solid var(--border);border-radius:var(--radius-md);padding:14px;grid-column:1 / -1">
          <h4 style="margin:0 0 6px;font-size:13px">اسکنر رنج IP و CDN Sweep سفارشی (CIDR + TLS 1.3)</h4>
          <div class="ed-grid" style="margin-bottom:8px">
            <label class="field"><span>رنج‌های CIDR (هر خط یک رنج)</span><textarea class="input ltr" id="pl-cidrs" rows="2">104.16.132.0/24</textarea></label>
            <label class="field"><span>SNI تست</span><input class="input ltr" id="pl-cidr-sni" value="www.cloudflare.com"></label>
            <label class="field"><span>اعمال خودکار روی سرور</span>
              <select class="input" id="pl-cidr-apply">
                <option value="">فقط نمایش نتایج</option>
                ${nodes.map((n) => `<option value="${esc(n.id)}">${esc(n.name)}</option>`).join('')}
              </select>
            </label>
          </div>
          <button type="button" class="btn primary small" id="pl-cidr-btn">شروع اسکن CIDR</button>
          ${cr ? `
            <div style="margin-top:10px;font-size:12px">
              اسکن شد: <strong>${cr.totalScanned}</strong> · سالم: <strong style="color:var(--ok-text)">${cr.reachable}</strong>
              ${cr.best ? ` · بهترین IP: <strong class="ltr">${esc(cr.best.ip)}</strong> (${cr.best.avgMs} ms, Loss ${cr.best.lossPct}%)` : ''}
              <div class="table-wrap" style="margin-top:8px;max-height:180px">
                <table class="log-table">
                  <thead><tr><th>IP</th><th>Avg</th><th>Jitter</th><th>Loss</th><th>TLS</th></tr></thead>
                  <tbody>
                    ${(cr.results || []).slice(0, 12).map((r) => `<tr><td class="ltr">${esc(r.ip)}</td><td class="ltr">${r.avgMs ?? '—'} ms</td><td class="ltr">${r.jitterMs} ms</td><td class="ltr">${r.lossPct}%</td><td class="ltr">${esc(r.tlsVersion || (r.ok ? 'OK' : r.error))}</td></tr>`).join('')}
                  </tbody>
                </table>
              </div>
            </div>` : ''}
        </div>

        <div class="panel-inner" style="background:var(--card-inner-bg);border:1px solid var(--border);border-radius:var(--radius-md);padding:14px;grid-column:1 / -1">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap">
            <div>
              <h4 style="margin:0;font-size:13px">مانیتور زنده Jitter و پایداری (ویژه ترید / بازی / SSH)</h4>
              <span class="caption">${js ? `میانگین: ${js.avgMs ?? '—'} ms · Jitter: ${js.jitterMs} ms · Loss: ${js.lossPct}%` : 'در حالت متوقف'}</span>
            </div>
            <button type="button" class="btn ${labState.jitterTimer ? 'danger-ghost' : 'primary'} small" id="pl-jitter-toggle">
              ${labState.jitterTimer ? 'توقف مانیتور زنده' : 'شروع مانیتور زنده'}
            </button>
          </div>
          ${renderJitterSvg(labState.jitterHistory)}
        </div>
      </div>
    `;
  }

  function renderEngineeringTab(ctx) {
    const S = ctx.getState() || {};
    const st = S.settings || {};
    const nodes = S.nodes || [];
    const lb = st.loadBalance || { enabled: false, strategy: 'least_ping', nodeIds: [] };
    const tr = labState.traceRes;
    const savedHops = Array.isArray(st.chainHops) ? st.chainHops : [];

    const specialOptions = [
      { id: 'warp', label: '☁ Cloudflare WARP' },
      { id: 'tor', label: '🧅 Tor' },
      { id: 'psiphon', label: '🌐 Psiphon' },
      { id: 'dnstt', label: '🛰 DNSTT' },
    ];
    const allHopOpts = [...specialOptions, ...nodes.map((n) => ({ id: n.id, label: n.name }))];

    return `
      <div class="ed-grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px">
        <div class="panel-inner" style="background:var(--card-inner-bg);border:1px solid var(--border);border-radius:var(--radius-md);padding:14px">
          <h4 style="margin:0 0 6px;font-size:13px">توزیع بار چندسروره (Load Balancer)</h4>
          <p class="caption" style="margin:0 0 8px">در Xray به‌صورت Native Balancer، در Mihomo با load-balance و در sing-box با گروه هوشمند balance فعال می‌شود.</p>
          <label class="check-row"><input type="checkbox" id="pl-lb-en" ${lb.enabled ? 'checked' : ''}><span>فعال‌سازی توزیع بار روی سرورهای انتخابی</span></label>
          <label class="field" style="margin:8px 0"><span>الگوریتم</span>
            <select class="input" id="pl-lb-strat">
              <option value="least_ping" ${lb.strategy === 'least_ping' ? 'selected' : ''}>کمترین پینگ (Least Ping / Consistent)</option>
              <option value="round_robin" ${lb.strategy === 'round_robin' ? 'selected' : ''}>چرخشی (Round Robin)</option>
            </select>
          </label>
          <div style="display:flex;flex-wrap:wrap;gap:6px;max-height:110px;overflow:auto;margin-bottom:8px">
            ${nodes.map((n) => `<label class="dest-chip" style="cursor:pointer;display:flex;align-items:center;gap:4px">
              <input type="checkbox" data-pl-lb-node="${esc(n.id)}" ${(lb.nodeIds || []).includes(n.id) ? 'checked' : ''}>
              <span>${esc(n.name)}</span>
            </label>`).join('') || '<span class="caption">سروری وجود ندارد</span>'}
          </div>
          <button type="button" class="btn primary small" id="pl-lb-save">ذخیره و اعمال</button>
        </div>

        <div class="panel-inner" style="background:var(--card-inner-bg);border:1px solid var(--border);border-radius:var(--radius-md);padding:14px">
          <h4 style="margin:0 0 6px;font-size:13px">زنجیره‌سازی چندلایه بصری (N-Hop Chain)</h4>
          <p class="caption" style="margin:0 0 8px">مسیر حرکت: دستگاه ← گام ورود ← گام میانی ← گام خروج ← اینترنت</p>
          <div style="display:grid;gap:6px;margin-bottom:8px">
            <label class="field"><span>۱. گام خروج (به اینترنت)</span>
              <select class="input" id="pl-hop-0">
                <option value="">انتخاب کنید…</option>
                ${allHopOpts.map((o) => `<option value="${esc(o.id)}" ${savedHops[0] === o.id ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
              </select>
            </label>
            <label class="field"><span>۲. گام میانی / پل</span>
              <select class="input" id="pl-hop-1">
                <option value="">انتخاب کنید…</option>
                ${allHopOpts.map((o) => `<option value="${esc(o.id)}" ${savedHops[1] === o.id ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
              </select>
            </label>
            <label class="field"><span>۳. گام ورود (اختیاری)</span>
              <select class="input" id="pl-hop-2">
                <option value="">ندارد</option>
                ${allHopOpts.map((o) => `<option value="${esc(o.id)}" ${savedHops[2] === o.id ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
              </select>
            </label>
          </div>
          <button type="button" class="btn primary small" id="pl-chain-apply">اعمال زنجیره</button>
        </div>

        <div class="panel-inner" style="background:var(--card-inner-bg);border:1px solid var(--border);border-radius:var(--radius-md);padding:14px;grid-column:1 / -1">
          <h4 style="margin:0 0 6px;font-size:13px">دیباگر زنده مسیریابی (Route Tracer)</h4>
          <div class="ed-grid" style="margin-bottom:8px">
            <label class="field"><span>دامنه یا IP مقصد</span><input class="input ltr" id="pl-trace-target" placeholder="openai.com" value="${esc(tr ? tr.target : 'openai.com')}"></label>
            <label class="field"><span>نام برنامه (اختیاری)</span><input class="input ltr" id="pl-trace-app" placeholder="chrome.exe" value="${esc(tr && tr.app ? tr.app : '')}"></label>
            <div class="field" style="justify-content:flex-end"><button type="button" class="btn primary small" id="pl-trace-btn">بررسی مسیر</button></div>
          </div>
          ${tr ? `<div style="font-size:12px;padding:8px;border-radius:var(--radius-sm);background:var(--card-deep-bg);border:1px solid var(--border)">
            مسیر: <strong class="ltr" style="color:var(--teal)">${esc(tr.outbound)}</strong> · دلیل: ${esc(tr.reason)}
          </div>` : ''}
        </div>

        <div class="panel-inner" style="background:var(--card-inner-bg);border:1px solid var(--border);border-radius:var(--radius-md);padding:14px;grid-column:1 / -1">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap">
            <h4 style="margin:0;font-size:13px">بازرس کانفیگ نهایی تولیدشده (sing-box / Xray / Mihomo)</h4>
            <div style="display:flex;gap:6px">
              <select class="input ltr" id="pl-prev-core" style="width:auto">
                <option value="sing-box" ${labState.previewCore === 'sing-box' ? 'selected' : ''}>sing-box (JSON)</option>
                <option value="xray" ${labState.previewCore === 'xray' ? 'selected' : ''}>Xray-core (JSON)</option>
                <option value="mihomo" ${labState.previewCore === 'mihomo' ? 'selected' : ''}>Mihomo (YAML)</option>
              </select>
              <button type="button" class="btn primary small" id="pl-prev-btn">بارگذاری</button>
              ${labState.previewContent ? `<button type="button" class="btn ghost small" id="pl-prev-copy">کپی</button>` : ''}
            </div>
          </div>
          ${labState.previewContent ? `<pre class="ltr" style="max-height:240px;overflow:auto;font-size:11px;padding:10px;border-radius:var(--radius-sm);background:var(--card-deep-bg);border:1px solid var(--border);margin:0">${esc(labState.previewContent)}</pre>` : '<p class="caption" style="margin:0">روی «بارگذاری» بزنید تا خروجی واقعی پیکربندی هسته را ببینید.</p>'}
        </div>
      </div>
    `;
  }

  function renderOpsTab(ctx) {
    const S = ctx.getState() || {};
    const st = S.settings || {};
    const vault = S.vault || { locked: false, hasVault: false };
    const wh = st.webhooks || { enabled: false, url: '' };
    const pr = labState.provisionRes;
    const rl = labState.relayRes;
    const ld = labState.lanDevices;

    return `
      <div class="ed-grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px">
        <div class="panel-inner" style="background:var(--card-inner-bg);border:1px solid var(--border);border-radius:var(--radius-md);padding:14px">
          <h4 style="margin:0 0 6px;font-size:13px">نصب خودکار سرور شخصی روی VPS (1-Click Script)</h4>
          <div class="ed-grid" style="margin-bottom:8px">
            <label class="field"><span>پروتکل</span>
              <select class="input ltr" id="pl-vps-proto">
                <option value="vless-reality">VLESS + Reality (sing-box)</option>
                <option value="vless-xhttp">VLESS + XHTTP (Xray)</option>
                <option value="hysteria2">Hysteria2</option>
                <option value="tuic">TUIC v5</option>
              </select>
            </label>
            <label class="field"><span>IP سرور</span><input class="input ltr" id="pl-vps-ip" value="${esc(pr ? pr.serverIp : '')}" placeholder="1.2.3.4"></label>
            <label class="field"><span>پورت</span><input class="input ltr" id="pl-vps-port" type="number" value="${esc(pr ? pr.port : 443)}"></label>
            <label class="field"><span>SNI</span><input class="input ltr" id="pl-vps-sni" value="${esc(pr ? pr.sni : 'www.microsoft.com')}"></label>
          </div>
          <button type="button" class="btn primary small" id="pl-vps-btn">تولید اسکریپت نصب</button>
          ${pr ? `
            <div style="margin-top:8px">
              <textarea class="input ltr" rows="5" readonly>${esc(pr.script)}</textarea>
              <div class="caption" style="margin-top:4px">${esc(pr.usageNote)}</div>
              <input class="input ltr" style="margin-top:6px" readonly value="${esc(pr.shareLink)}">
            </div>` : ''}
        </div>

        <div class="panel-inner" style="background:var(--card-inner-bg);border:1px solid var(--border);border-radius:var(--radius-md);padding:14px">
          <h4 style="margin:0 0 6px;font-size:13px">سازنده تانل ایران ↔ خارج (Relay Generator)</h4>
          <div class="ed-grid" style="margin-bottom:8px">
            <label class="field"><span>ابزار رله</span>
              <select class="input ltr" id="pl-rel-tool">
                <option value="gost">GOST Reverse TLS</option>
                <option value="rathole">Rathole (Rust)</option>
                <option value="iptables">iptables NAT</option>
                <option value="sing-box">sing-box Direct Relay</option>
              </select>
            </label>
            <label class="field"><span>IP ایران</span><input class="input ltr" id="pl-rel-ir" placeholder="IRAN_IP"></label>
            <label class="field"><span>IP خارج</span><input class="input ltr" id="pl-rel-fr" placeholder="FOREIGN_IP"></label>
            <label class="field"><span>پورت</span><input class="input ltr" id="pl-rel-port" type="number" value="443"></label>
          </div>
          <button type="button" class="btn primary small" id="pl-rel-btn">تولید کانفیگ تانل</button>
          ${rl ? `
            <div style="margin-top:8px;display:grid;gap:6px">
              <div class="caption">${esc(rl.iranLabel)}</div>
              <textarea class="input ltr" rows="4" readonly>${esc(rl.iranScript)}</textarea>
              <div class="caption">${esc(rl.foreignLabel)}</div>
              <textarea class="input ltr" rows="3" readonly>${esc(rl.foreignScript)}</textarea>
            </div>` : ''}
        </div>

        <div class="panel-inner" style="background:var(--card-inner-bg);border:1px solid var(--border);border-radius:var(--radius-md);padding:14px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
            <h4 style="margin:0;font-size:13px">گیت‌وی شبکه محلی و دستگاه‌های متصل (LAN)</h4>
            <button type="button" class="btn ghost small" id="pl-lan-refresh">بروزرسانی</button>
          </div>
          ${ld && ld.devices && ld.devices.length ? `
            <div class="table-wrap" style="max-height:170px">
              <table class="log-table">
                <thead><tr><th>IP</th><th>MAC</th><th>اتصال</th><th>عملیات</th></tr></thead>
                <tbody>
                  ${ld.devices.map((d) => `<tr>
                    <td class="ltr">${esc(d.ip)}</td>
                    <td class="ltr">${esc(d.mac)}</td>
                    <td>${d.activeConnections}</td>
                    <td><button type="button" class="btn small ${d.blocked ? 'primary' : 'danger-ghost'}" data-pl-lan-block="${esc(d.ip)}" data-pl-lan-next="${d.blocked ? '0' : '1'}">${d.blocked ? 'آزادسازی' : 'مسدود'}</button></td>
                  </tr>`).join('')}
                </tbody>
              </table>
            </div>` : '<p class="caption" style="margin:0">برای مشاهده لیست دستگاه‌های شبکه محلی (ARP / اتصالات فعال) روی «بروزرسانی» بزنید.</p>'}
        </div>

        <div class="panel-inner" style="background:var(--card-inner-bg);border:1px solid var(--border);border-radius:var(--radius-md);padding:14px;display:grid;gap:10px">
          <div>
            <h4 style="margin:0 0 6px;font-size:13px">گاوصندوق رمزنگاری‌شده (Vault) & دکمه اضطراری (Panic)</h4>
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:8px">
              <input class="input" type="password" id="pl-vault-pw" placeholder="رمز گاوصندوق (حداقل ۴ کاراکتر)" style="flex:1;min-width:160px">
              ${vault.locked
                ? `<button type="button" class="btn primary small" id="pl-vault-unlock">باز کردن گاوصندوق</button>`
                : `<button type="button" class="btn ghost small" id="pl-vault-lock">قفل و رمزنگاری سرورها</button>`}
            </div>
            <button type="button" class="btn danger-ghost small" id="pl-panic-btn">اجرای آنی Panic Mode (${esc(st.panicShortcut || 'Ctrl+Shift+X')})</button>
          </div>
          <div style="border-top:1px solid var(--border);padding-top:10px">
            <h4 style="margin:0 0 6px;font-size:13px">WebHook اتوماسیون و اعلان‌ها</h4>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <input class="input ltr" id="pl-wh-url" value="${esc(wh.url || '')}" placeholder="https://example.com/webhook" style="flex:1;min-width:180px">
              <button type="button" class="btn ghost small" id="pl-wh-save">ذخیره</button>
              <button type="button" class="btn primary small" id="pl-wh-test">تست</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderIspTab(ctx) {
    const S = ctx.getState() || {};
    const st = S.settings || {};
    const nodes = S.nodes || [];
    const hb = st.healthBenchmark || {};
    const pools = labState.asnPools || [
      { asn: 'AS13335', provider: 'Cloudflare CDN' },
      { asn: 'AS209242', provider: 'Cloudflare Enterprise' },
      { asn: 'AS54113', provider: 'Fastly Edge' },
      { asn: 'AS199524', provider: 'Gcore Labs' },
      { asn: 'AS15169', provider: 'Google Edge' },
    ];
    const presets = labState.ispPresets || [];
    const activeIsp = st.activeIspPreset || '';
    const scan = labState.asnScanRes;

    return `
      <div class="ed-grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px">
        <div class="panel-inner" style="background:var(--card-inner-bg);border:1px solid var(--border);border-radius:var(--radius-md);padding:14px;grid-column:1 / -1">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap">
            <div>
              <h4 style="margin:0;font-size:13px">پروفایل‌های بهینه اپراتورها (ISP Network Profiles)</h4>
              <span class="caption">مقایسه و اعمال تنظیمات پیشنهادی هسته، Fragment، MTU و پشته شبکه به تفکیک اپراتور</span>
            </div>
            <button type="button" class="btn ghost small" id="pl-isp-refresh">بارگذاری پروفایل‌ها</button>
          </div>
          ${presets.length ? `
            <div class="isp-preset-grid">
              ${presets.map((p) => `
                <div class="isp-card ${activeIsp === p.id ? 'is-active' : ''}">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                    <strong style="font-size:12.5px">${esc(p.nameFa)}</strong>
                    <span class="nav-badge ltr">${esc(p.badge || '')}</span>
                  </div>
                  <div class="caption">${esc(p.summaryFa)}</div>
                  <div class="caption ltr" style="color:var(--teal)">Core: ${esc(p.settings.coreType)} · Stack: ${esc(p.settings.tunStack)} · MTU: ${esc((p.settings.warp && p.settings.warp.mtu) || 1280)}</div>
                  <button type="button" class="btn small ${activeIsp === p.id ? 'primary' : 'ghost'}" data-pl-isp-apply="${esc(p.id)}">${activeIsp === p.id ? 'فعال است' : 'اعمال پروفایل'}</button>
                </div>
              `).join('')}
            </div>` : '<p class="caption" style="margin:0">روی «بارگذاری پروفایل‌ها» بزنید تا تنظیمات همراه اول، ایرانسل، شاتل، مخابرات و رایتل نمایش داده شود.</p>'}
        </div>

        <div class="panel-inner" style="background:var(--card-inner-bg);border:1px solid var(--border);border-radius:var(--radius-md);padding:14px">
          <h4 style="margin:0 0 6px;font-size:13px">استخر آی‌پی هوشمند ASN / BGP</h4>
          <div class="ed-grid" style="margin-bottom:8px">
            <label class="field"><span>اپراتور / ASN</span>
              <select class="input ltr" id="pl-asn-sel">
                <option value="ALL">همه ASNها</option>
                ${pools.map((p) => `<option value="${esc(p.asn)}">${esc(p.asn)} — ${esc(p.provider)}</option>`).join('')}
              </select>
            </label>
            <label class="field"><span>اعمال روی سرور</span>
              <select class="input" id="pl-asn-node">
                <option value="">فقط نمایش نتایج</option>
                ${nodes.map((n) => `<option value="${esc(n.id)}">${esc(n.name)}</option>`).join('')}
              </select>
            </label>
          </div>
          <button type="button" class="btn primary small" id="pl-asn-scan-btn">اسکن و رتبه‌بندی ASN</button>
          ${scan ? `
            <div style="margin-top:8px;font-size:12px">
              بررسی‌شده: <strong>${scan.scanned}</strong> · سالم: <strong style="color:var(--ok-text)">${scan.reachable}</strong>
              ${scan.best ? ` · بهترین: <strong class="ltr">${esc(scan.best.ip)}</strong> (${scan.best.ms} ms / ${esc(scan.best.asn)})` : ''}
              <div class="table-wrap" style="margin-top:6px;max-height:160px">
                <table class="log-table">
                  <thead><tr><th>IP</th><th>ASN</th><th>ms</th><th>TLS</th></tr></thead>
                  <tbody>
                    ${(scan.results || []).slice(0, 10).map((r) => `<tr><td class="ltr">${esc(r.ip)}</td><td class="ltr">${esc(r.asn)}</td><td class="ltr">${r.ms ?? '—'}</td><td class="ltr">${esc(r.tlsVersion || (r.ok ? 'OK' : 'Fail'))}</td></tr>`).join('')}
                  </tbody>
                </table>
              </div>
            </div>` : ''}
        </div>

        <div class="panel-inner" style="background:var(--card-inner-bg);border:1px solid var(--border);border-radius:var(--radius-md);padding:14px">
          <h4 style="margin:0 0 6px;font-size:13px">بنچمارک و پایش دوره‌ای سلامت</h4>
          <label class="check-row"><input type="checkbox" id="pl-bench-en" ${hb.enabled ? 'checked' : ''}><span>اجرای خودکار دوره‌ای روی سرورهای فعال</span></label>
          <label class="check-row"><input type="checkbox" id="pl-bench-wh" ${hb.webhookSummary ? 'checked' : ''}><span>ارسال خلاصه نتیجه به WebHook</span></label>
          <label class="field" style="margin:8px 0"><span>بازه زمانی (دقیقه)</span><input type="number" class="input ltr" id="pl-bench-min" min="5" max="240" value="${esc(hb.intervalMin || 15)}"></label>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn ghost small" id="pl-bench-save">ذخیره زمان‌بندی</button>
            <button type="button" class="btn primary small" id="pl-bench-run">اجرای فوری</button>
          </div>
          ${hb.lastSummary ? `<div class="caption" style="margin-top:8px">آخرین اجرا: سالم <strong>${hb.lastSummary.reachable}/${hb.lastSummary.total}</strong>${hb.lastSummary.bestName ? ` · سریع‌ترین: <strong>${esc(hb.lastSummary.bestName)}</strong> (${hb.lastSummary.bestMs} ms)` : ''}</div>` : ''}
        </div>
      </div>
    `;
  }

  function renderSshTab(ctx) {
    const S = ctx.getState() || {};
    const job = labState.sshJob;
    const upd = labState.updateRes;
    const ver = (S.app && S.app.version) || '2.0.0';
    return `
      <div class="ed-grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px">
        <div class="panel-inner" style="background:var(--card-inner-bg);border:1px solid var(--border);border-radius:var(--radius-md);padding:14px">
          <h4 style="margin:0 0 6px;font-size:13px">اجرای مستقیم SSH روی VPS (Live Runner)</h4>
          <p class="caption" style="margin:0 0 8px">اجرای ایمن اسکریپت نصب یا رله از طریق OpenSSH سیستم (احراز هویت کلید SSH).</p>
          <div class="ed-grid" style="margin-bottom:8px">
            <label class="field"><span>IP / هاست</span><input class="input ltr" id="pl-ssh-host" placeholder="198.51.100.10" value="${esc(job ? job.host : '')}"></label>
            <label class="field"><span>کاربر</span><input class="input ltr" id="pl-ssh-user" value="${esc(job ? job.user : 'root')}"></label>
            <label class="field"><span>پورت</span><input class="input ltr" type="number" id="pl-ssh-port" value="${esc(job ? job.port : 22)}"></label>
            <label class="field"><span>مسیر کلید خصوصی (اختیاری)</span><input class="input ltr" id="pl-ssh-key" placeholder="~/.ssh/id_ed25519"></label>
          </div>
          <label class="field" style="margin-bottom:8px"><span>دستور یا اسکریپت Bash</span>
            <textarea class="input ltr" id="pl-ssh-cmd" rows="3" placeholder="uname -a && uptime"></textarea>
          </label>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn primary small" id="pl-ssh-run">اجرا روی سرور</button>
            ${job && job.status === 'running' ? `<button type="button" class="btn danger-ghost small" id="pl-ssh-stop">توقف</button>` : ''}
          </div>
          ${job ? `
            <div class="caption" style="margin-top:8px">وضعیت: <strong class="ltr">${esc(job.status)}</strong>${job.error ? ` — ${esc(job.error)}` : ''}</div>
            <pre class="ssh-log-box">${esc(job.output || 'در انتظار خروجی...')}</pre>
            ${job.extractedLinks && job.extractedLinks.length ? `
              <button type="button" class="btn primary small" id="pl-ssh-import" style="margin-top:6px">افزودن خودکار ${job.extractedLinks.length} لینک استخراج‌شده</button>
            ` : ''}
          ` : ''}
        </div>

        <div class="panel-inner" style="background:var(--card-inner-bg);border:1px solid var(--border);border-radius:var(--radius-md);padding:14px">
          <h4 style="margin:0 0 6px;font-size:13px">نسخه برنامه، بروزرسانی و تغییرات</h4>
          <p class="caption" style="margin:0 0 10px">نسخه فعلی نصب‌شده: <strong class="ltr" style="color:var(--teal)">v${esc(ver)}</strong></p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
            <button type="button" class="btn primary small" id="pl-upd-check">بررسی بروزرسانی (Check for Update)</button>
            <button type="button" class="btn ghost small" id="pl-upd-changelog">مشاهده تاریخچه تغییرات (Changelog)</button>
          </div>
          ${upd ? `
            <div style="padding:10px;border-radius:var(--radius-sm);border:1px solid var(--border);background:var(--card-deep-bg);font-size:12px">
              <div><strong>${esc(upd.message)}</strong></div>
              <div class="caption ltr" style="margin-top:4px">Current: v${esc(upd.currentVersion)} · Latest: v${esc(upd.latestVersion)}</div>
              ${upd.releaseUrl ? `<a class="btn ghost small" style="margin-top:8px" href="${esc(upd.releaseUrl)}" target="_blank" rel="noopener">باز کردن صفحه دانلود</a>` : ''}
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  function renderProLab(root, ctx) {
    if (!root) return;
    let mount = root.querySelector('#pro-lab-mount');
    if (!mount) {
      mount = document.createElement('section');
      mount.id = 'pro-lab-mount';
      mount.className = 'card';
      mount.style.marginTop = '16px';
      root.appendChild(mount);
    }

    const bodyHtml = labState.tab === 'engineering'
      ? renderEngineeringTab(ctx)
      : (labState.tab === 'ops' ? renderOpsTab(ctx)
        : (labState.tab === 'isp' ? renderIspTab(ctx)
          : (labState.tab === 'ssh' ? renderSshTab(ctx) : renderForensicsTab(ctx))));

    mount.innerHTML = `
      <div class="card-head-row" style="flex-wrap:wrap;gap:8px">
        <h3 class="card-title">آزمایشگاه مهندسی و عملیات پیشرفته</h3>
        <div class="core-switch-bar" role="tablist">
          <button type="button" class="core-switch-btn ${labState.tab === 'forensics' ? 'is-active' : ''}" data-pl-tab="forensics">آزمایشگاه شبکه</button>
          <button type="button" class="core-switch-btn ${labState.tab === 'engineering' ? 'is-active' : ''}" data-pl-tab="engineering">مسیریابی حرفه‌ای</button>
          <button type="button" class="core-switch-btn ${labState.tab === 'isp' ? 'is-active' : ''}" data-pl-tab="isp">شبکه و ISP</button>
          <button type="button" class="core-switch-btn ${labState.tab === 'ops' ? 'is-active' : ''}" data-pl-tab="ops">عملیات و امنیت</button>
          <button type="button" class="core-switch-btn ${labState.tab === 'ssh' ? 'is-active' : ''}" data-pl-tab="ssh">SSH و بروزرسانی</button>
        </div>
      </div>
      ${bodyHtml}
    `;

    const api = getApi(ctx);
    const toast = ctx.toast;
    const rerender = () => renderProLab(root, ctx);

    mount.querySelectorAll('[data-pl-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        labState.tab = b.dataset.plTab;
        rerender();
      });
    });

    // Forensics handlers
    mount.querySelector('#pl-leak-btn')?.addEventListener('click', async () => {
      try {
        const [leak, webrtc] = await Promise.all([api('GET', '/api/forensics/leak-test'), runWebRtcProbe()]);
        labState.leakRes = leak;
        labState.webrtcIps = webrtc;
        toast('تست نشت انجام شد', 'ok');
        rerender();
      } catch (err) { toast(err.message, 'err'); }
    });

    mount.querySelector('#pl-dpi-btn')?.addEventListener('click', async () => {
      const domain = mount.querySelector('#pl-dpi-domain')?.value?.trim() || 'www.youtube.com';
      try {
        labState.dpiLabRes = await api('POST', '/api/forensics/dpi-lab', { domain });
        toast('تحلیل DPI انجام شد', 'ok');
        rerender();
      } catch (err) { toast(err.message, 'err'); }
    });

    mount.querySelector('#pl-cidr-btn')?.addEventListener('click', async () => {
      const cidrs = (mount.querySelector('#pl-cidrs')?.value || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
      const sni = mount.querySelector('#pl-cidr-sni')?.value?.trim() || 'www.cloudflare.com';
      const applyBestNodeId = mount.querySelector('#pl-cidr-apply')?.value || '';
      try {
        labState.cidrRes = await api('POST', '/api/forensics/cidr-sweep', { cidrs, sni, applyBestNodeId });
        toast(`اسکن پایان یافت (${labState.cidrRes.reachable} IP سالم)`, 'ok');
        rerender();
      } catch (err) { toast(err.message, 'err'); }
    });

    mount.querySelector('#pl-jitter-toggle')?.addEventListener('click', async () => {
      if (labState.jitterTimer) {
        clearInterval(labState.jitterTimer);
        labState.jitterTimer = null;
        rerender();
        return;
      }
      const tick = async () => {
        try {
          const res = await api('POST', '/api/forensics/jitter-sample', { history: labState.jitterHistory });
          labState.jitterHistory = (res.summary && res.summary.samples) || [];
          labState.jitterSummary = res.summary || null;
          if (document.getElementById('pro-lab-mount') && labState.tab === 'forensics') rerender();
        } catch {}
      };
      await tick();
      labState.jitterTimer = setInterval(tick, 2500);
      rerender();
    });

    // Engineering handlers
    mount.querySelector('#pl-lb-save')?.addEventListener('click', async () => {
      const enabled = Boolean(mount.querySelector('#pl-lb-en')?.checked);
      const strategy = mount.querySelector('#pl-lb-strat')?.value || 'least_ping';
      const nodeIds = Array.from(mount.querySelectorAll('[data-pl-lb-node]:checked')).map((el) => el.dataset.plLbNode);
      try {
        await api('POST', '/api/engineering/load-balance', { enabled, strategy, nodeIds });
        toast('تنظیمات توزیع بار ذخیره شد', 'ok');
      } catch (err) { toast(err.message, 'err'); }
    });

    mount.querySelector('#pl-chain-apply')?.addEventListener('click', async () => {
      const hops = ['#pl-hop-0', '#pl-hop-1', '#pl-hop-2']
        .map((sel) => mount.querySelector(sel)?.value || '')
        .filter(Boolean);
      try {
        await api('POST', '/api/engineering/chain-apply', { hops });
        toast('زنجیره چندلایه اعمال شد', 'ok');
      } catch (err) { toast(err.message, 'err'); }
    });

    mount.querySelector('#pl-trace-btn')?.addEventListener('click', async () => {
      const target = mount.querySelector('#pl-trace-target')?.value?.trim() || '';
      const app = mount.querySelector('#pl-trace-app')?.value?.trim() || '';
      try {
        labState.traceRes = await api('POST', '/api/engineering/route-trace', { target, app });
        rerender();
      } catch (err) { toast(err.message, 'err'); }
    });

    mount.querySelector('#pl-prev-btn')?.addEventListener('click', async () => {
      const core = mount.querySelector('#pl-prev-core')?.value || 'sing-box';
      labState.previewCore = core;
      try {
        const res = await api('GET', `/api/engineering/config-preview?core=${encodeURIComponent(core)}`);
        labState.previewContent = res.content || '';
        labState.previewFormat = res.format || 'json';
        rerender();
      } catch (err) { toast(err.message, 'err'); }
    });

    mount.querySelector('#pl-prev-copy')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(labState.previewContent);
        toast('کانفیگ کپی شد', 'ok');
      } catch { toast('کپی ناموفق بود', 'err'); }
    });

    // Ops handlers
    mount.querySelector('#pl-vps-btn')?.addEventListener('click', async () => {
      try {
        labState.provisionRes = await api('POST', '/api/ops/provision-script', {
          protocol: mount.querySelector('#pl-vps-proto')?.value || 'vless-reality',
          serverIp: mount.querySelector('#pl-vps-ip')?.value?.trim() || 'YOUR_SERVER_IP',
          port: Number(mount.querySelector('#pl-vps-port')?.value || 443),
          sni: mount.querySelector('#pl-vps-sni')?.value?.trim() || 'www.microsoft.com',
        });
        toast('اسکریپت نصب VPS آماده شد', 'ok');
        rerender();
      } catch (err) { toast(err.message, 'err'); }
    });

    mount.querySelector('#pl-rel-btn')?.addEventListener('click', async () => {
      try {
        labState.relayRes = await api('POST', '/api/ops/relay-script', {
          tool: mount.querySelector('#pl-rel-tool')?.value || 'gost',
          iranIp: mount.querySelector('#pl-rel-ir')?.value?.trim() || 'IRAN_SERVER_IP',
          foreignIp: mount.querySelector('#pl-rel-fr')?.value?.trim() || 'FOREIGN_SERVER_IP',
          listenPort: Number(mount.querySelector('#pl-rel-port')?.value || 443),
          targetPort: Number(mount.querySelector('#pl-rel-port')?.value || 443),
        });
        toast('کانفیگ تانل تولید شد', 'ok');
        rerender();
      } catch (err) { toast(err.message, 'err'); }
    });

    mount.querySelector('#pl-lan-refresh')?.addEventListener('click', async () => {
      try {
        labState.lanDevices = await api('GET', '/api/ops/lan-devices');
        rerender();
      } catch (err) { toast(err.message, 'err'); }
    });

    mount.querySelectorAll('[data-pl-lan-block]').forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          await api('POST', '/api/ops/lan-block', { ip: b.dataset.plLanBlock, blocked: b.dataset.plLanNext === '1' });
          labState.lanDevices = await api('GET', '/api/ops/lan-devices');
          toast('وضعیت دسترسی دستگاه به‌روز شد', 'ok');
          rerender();
        } catch (err) { toast(err.message, 'err'); }
      });
    });

    mount.querySelector('#pl-vault-lock')?.addEventListener('click', async () => {
      const password = mount.querySelector('#pl-vault-pw')?.value || '';
      try {
        await api('POST', '/api/ops/vault/lock', { password });
        toast('سرورها در گاوصندوق رمزنگاری شدند', 'ok');
        rerender();
      } catch (err) { toast(err.message, 'err'); }
    });

    mount.querySelector('#pl-vault-unlock')?.addEventListener('click', async () => {
      const password = mount.querySelector('#pl-vault-pw')?.value || '';
      try {
        await api('POST', '/api/ops/vault/unlock', { password });
        toast('گاوصندوق باز شد', 'ok');
        rerender();
      } catch (err) { toast(err.message, 'err'); }
    });

    mount.querySelector('#pl-panic-btn')?.addEventListener('click', async () => {
      try {
        const res = await api('POST', '/api/ops/panic', {});
        toast(res.message || 'حالت اضطراری اجرا شد', 'ok');
        rerender();
      } catch (err) { toast(err.message, 'err'); }
    });

    mount.querySelector('#pl-wh-save')?.addEventListener('click', async () => {
      const url = mount.querySelector('#pl-wh-url')?.value?.trim() || '';
      try {
        await api('POST', '/api/settings', { settings: { webhooks: { enabled: Boolean(url), url } } });
        toast('تنظیمات WebHook ذخیره شد', 'ok');
      } catch (err) { toast(err.message, 'err'); }
    });

    mount.querySelector('#pl-wh-test')?.addEventListener('click', async () => {
      const url = mount.querySelector('#pl-wh-url')?.value?.trim() || '';
      try {
        const res = await api('POST', '/api/ops/webhook/test', { url });
        toast(res.ok ? `WebHook موفق (${res.statusCode})` : `پاسخ: ${res.statusCode}`, res.ok ? 'ok' : 'err');
      } catch (err) { toast(err.message, 'err'); }
    });

    // ISP, ASN & Benchmark handlers
    mount.querySelector('#pl-isp-refresh')?.addEventListener('click', async () => {
      try {
        const [isp, asn] = await Promise.all([api('GET', '/api/pro/isp-presets'), api('GET', '/api/pro/asn-pools')]);
        labState.ispPresets = isp.presets || [];
        labState.asnPools = asn.pools || [];
        rerender();
      } catch (err) { toast(err.message, 'err'); }
    });
    if (labState.tab === 'isp' && !labState.ispPresets) {
      api('GET', '/api/pro/isp-presets').then((r) => {
        labState.ispPresets = r.presets || [];
        if (document.getElementById('pro-lab-mount') && labState.tab === 'isp') rerender();
      }).catch(() => {});
    }
    mount.querySelectorAll('[data-pl-isp-apply]').forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          const res = await api('POST', '/api/pro/isp-apply', { id: b.dataset.plIspApply });
          toast(`پروفایل «${res.preset.nameFa}» اعمال شد`, 'ok');
          rerender();
        } catch (err) { toast(err.message, 'err'); }
      });
    });
    mount.querySelector('#pl-asn-scan-btn')?.addEventListener('click', async () => {
      const asn = mount.querySelector('#pl-asn-sel')?.value || 'ALL';
      const applyBestNodeId = mount.querySelector('#pl-asn-node')?.value || '';
      try {
        labState.asnScanRes = await api('POST', '/api/pro/asn-scan', { asn, applyBestNodeId });
        toast(`اسکن ASN کامل شد (${labState.asnScanRes.reachable} سالم)`, 'ok');
        rerender();
      } catch (err) { toast(err.message, 'err'); }
    });
    mount.querySelector('#pl-bench-save')?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/settings', {
          settings: {
            healthBenchmark: {
              enabled: Boolean(mount.querySelector('#pl-bench-en')?.checked),
              webhookSummary: Boolean(mount.querySelector('#pl-bench-wh')?.checked),
              intervalMin: Number(mount.querySelector('#pl-bench-min')?.value || 15),
            },
          },
        });
        toast('زمان‌بندی پایش سلامت ذخیره شد', 'ok');
      } catch (err) { toast(err.message, 'err'); }
    });
    mount.querySelector('#pl-bench-run')?.addEventListener('click', async () => {
      try {
        const res = await api('POST', '/api/pro/benchmark/run', {});
        toast(res.summary ? `تست سلامت پایان یافت (${res.summary.reachable}/${res.summary.total} سالم)` : 'سروری برای تست وجود ندارد', 'ok');
        rerender();
      } catch (err) { toast(err.message, 'err'); }
    });

    // SSH Live Runner & Update Checker handlers
    const stopSshPoll = () => { if (labState.sshPoll) { clearInterval(labState.sshPoll); labState.sshPoll = null; } };
    mount.querySelector('#pl-ssh-run')?.addEventListener('click', async () => {
      const host = mount.querySelector('#pl-ssh-host')?.value?.trim() || '';
      const user = mount.querySelector('#pl-ssh-user')?.value?.trim() || 'root';
      const port = Number(mount.querySelector('#pl-ssh-port')?.value || 22);
      const keyPath = mount.querySelector('#pl-ssh-key')?.value?.trim() || '';
      const command = mount.querySelector('#pl-ssh-cmd')?.value || '';
      try {
        const res = await api('POST', '/api/pro/ssh/run', { host, user, port, keyPath, command });
        labState.sshJob = res.job;
        stopSshPoll();
        labState.sshPoll = setInterval(async () => {
          if (!labState.sshJob) return stopSshPoll();
          try {
            const p = await api('GET', `/api/pro/ssh/jobs/${encodeURIComponent(labState.sshJob.id)}`);
            labState.sshJob = p.job;
            if (p.job.status !== 'running') stopSshPoll();
            if (document.getElementById('pro-lab-mount') && labState.tab === 'ssh') rerender();
          } catch { stopSshPoll(); }
        }, 1200);
        rerender();
      } catch (err) { toast(err.message, 'err'); }
    });
    mount.querySelector('#pl-ssh-stop')?.addEventListener('click', async () => {
      if (!labState.sshJob) return;
      try {
        await api('POST', '/api/pro/ssh/stop', { id: labState.sshJob.id });
        stopSshPoll();
        toast('عملیات SSH متوقف شد', 'ok');
      } catch (err) { toast(err.message, 'err'); }
    });
    mount.querySelector('#pl-ssh-import')?.addEventListener('click', async () => {
      if (!labState.sshJob || !labState.sshJob.extractedLinks || !labState.sshJob.extractedLinks.length) return;
      try {
        const text = labState.sshJob.extractedLinks.join('\n');
        const res = await api('POST', '/api/import', { text });
        toast(`${res.added || 0} سرور از خروجی SSH اضافه شد`, 'ok');
      } catch (err) { toast(err.message, 'err'); }
    });
    mount.querySelector('#pl-upd-check')?.addEventListener('click', async () => {
      try {
        labState.updateRes = await api('GET', '/api/app-update/check');
        toast(labState.updateRes.message || 'بررسی نسخه انجام شد', 'ok');
        rerender();
      } catch (err) { toast(err.message, 'err'); }
    });
    mount.querySelector('#pl-upd-changelog')?.addEventListener('click', () => {
      if (typeof ctx.openChangelog === 'function') ctx.openChangelog();
    });
  }

  window.SayebanProLab = { renderProLab, runWebRtcProbe };
})();
