'use strict';

/**
 * Sayeban 3.2 Modular UI — ACE AutoPilot, Strategy Registry, Engine Capabilities,
 * QUIC/HTTP3 Tester, 5-Core Benchmark, Rule Conflict Linter, Per-Site Split-Tunnel,
 * E2E Encrypted Cloud Sync (WebDAV / private GitHub Gist), Black Box, Doctor & Security Center.
 * Uses safe escaping for all dynamic values and never persists sync secrets in browser storage.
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

  const state = {
    tab: 'autopilot',
    ace: null,
    strategies: [],
    capabilities: [],
    blackbox: [],
    doctor: null,
    audit: null,
    diagResult: null,
    verifyResult: null,
    benchmark: null,
    ruleLint: null,
    siteProfiles: [],
    syncStatus: '',
    syncEnvelopeText: '',
    syncGistId: '',
    busy: false,
  };

  function statusClass(s) {
    if (s === 'available' || s === 'pass' || s === 'passed' || s === 'connected' || s === 'success' || s === 'benchmarked' || s === 'quic_supported') return 'v3-badge is-ok';
    if (s === 'requires_install' || s === 'requires_config' || s === 'requires_infra' || s === 'warn' || s === 'warning' || s === 'inconclusive' || s === 'quic_filtered') return 'v3-badge is-warn';
    if (s === 'blocked' || s === 'fail' || s === 'failed' || s === 'error' || s === 'critical' || s === 'unsupported' || s === 'unreachable') return 'v3-badge is-err';
    return 'v3-badge is-info';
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

  async function loadAll(root, toastFn) {
    try {
      const [aceR, stratR, capR, bbR, audR, lintR, spR] = await Promise.all([
        apiCall('GET', '/api/v3/ace/status'),
        apiCall('GET', '/api/v3/strategies'),
        apiCall('GET', '/api/v3/capabilities'),
        apiCall('GET', '/api/v3/blackbox?limit=40'),
        apiCall('GET', '/api/v3/security/audit'),
        apiCall('GET', '/api/v3/rules/lint'),
        apiCall('GET', '/api/v3/site-profiles'),
      ]);
      state.ace = aceR.ace;
      state.strategies = stratR.items || [];
      state.capabilities = capR.engines || [];
      state.blackbox = bbR.events || [];
      state.audit = audR;
      state.ruleLint = lintR;
      state.siteProfiles = spR.items || [];
      render(root, toastFn);
    } catch (err) {
      if (toastFn) toastFn(err.message, 'err');
    }
  }

  function renderAutopilotTab(lang) {
    const a = state.ace || { phase: 'idle', lastReasonFa: '', lastRanking: [], lastDetection: null, lastFingerprint: null };
    const det = a.lastDetection;
    const fp = a.lastFingerprint;
    const vr = state.verifyResult || a.lastVerify;
    const phases = ['scanning', 'detecting', 'evaluating', 'connecting', 'verifying', 'connected'];
    return `
      <div class="v3-grid">
        <section class="card v3-span2">
          <div class="card-head-row">
            <h3 class="card-title">${esc(lang === 'en' ? 'ACE — Adaptive Connectivity Engine & AutoPilot' : 'هسته هوشمند ACE و اتصال خودکار (AutoPilot)')}</h3>
            <span class="${statusClass(a.phase)} ltr">${esc(a.phase || 'idle')}</span>
          </div>
          <p class="caption" style="margin-top:0">${esc(a.lastReasonFa || (lang === 'en' ? 'Analyzes network restrictions, ranks honest strategies, connects, and verifies real traffic bytes.' : 'شبکه را اسکن می‌کند، نوع اختلال را با چند شاهد می‌سنجد، بهترین استراتژی در دسترس را انتخاب می‌کند و عبور واقعی دیتا را تأیید می‌کند.'))}</p>
          <div class="v3-phase-row">
            ${phases.map((p) => `<span class="v3-phase-step ${a.phase === p ? 'is-active' : ''}">${esc(p)}</span>`).join('')}
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
            <button type="button" class="btn primary small" id="v3-ace-auto" ${state.busy ? 'disabled' : ''}>${esc(lang === 'en' ? 'Run AutoPilot' : 'اجرای اتصال هوشمند AutoPilot')}</button>
            <button type="button" class="btn ghost small" id="v3-ace-scan" ${state.busy ? 'disabled' : ''}>${esc(lang === 'en' ? 'Analyze Network' : 'تحلیل وضعیت شبکه')}</button>
            <button type="button" class="btn ghost small" id="v3-verify-btn" ${state.busy ? 'disabled' : ''}>${esc(lang === 'en' ? 'Verify Real Traffic' : 'تست عبور واقعی دیتا')}</button>
            <button type="button" class="btn ghost small" id="v3-verify-speed-btn" ${state.busy ? 'disabled' : ''} title="${esc(lang === 'en' ? 'Downloads up to ~512 KB through the active proxy to measure real Mbps' : 'حداکثر ~۵۱۲ کیلوبایت دیتا برای اندازه‌گیری واقعی Mbps مصرف می‌کند')}">${esc(lang === 'en' ? 'Real Speed Test (~512 KB)' : 'تست سرعت واقعی (~512 KB)')}</button>
            <button type="button" class="btn danger-ghost small" id="v3-ace-cancel">${esc(lang === 'en' ? 'Cancel' : 'لغو')}</button>
          </div>
          ${vr ? `
            <div class="v3-callout ${vr.ok ? 'is-ok' : 'is-err'}" style="margin-top:12px">
              <strong>${vr.ok ? (lang === 'en' ? 'Traffic Verified' : 'عبور واقعی دیتا تأیید شد') : (lang === 'en' ? 'Connected Without Traffic' : 'خطا: دیتایی عبور نکرد')}</strong>
              <span class="ltr">${esc(vr.elapsedMs || 0)}ms · ${esc(vr.bytes || 0)} bytes ${vr.statusCode ? `· HTTP ${esc(vr.statusCode)}` : ''}${Number.isFinite(vr.throughputMbps) ? ` · ${esc(vr.throughputMbps)} Mbps` : ''}</span>
              ${vr.error ? `<div class="caption" style="margin-top:4px">${esc(vr.error)}</div>` : ''}
            </div>
          ` : ''}
        </section>

        <section class="card">
          <h3 class="card-title">${esc(lang === 'en' ? 'Restriction Classification' : 'تشخیص نوع اختلال (چندشاهد)')}</h3>
          ${det ? `
            <div style="margin-bottom:8px">
              <span class="${statusClass(det.classification === 'clean_or_inconclusive' ? 'pass' : 'warn')} ltr">${esc(det.classification)}</span>
              <strong style="margin-inline-start:8px">${Math.round((det.confidence || 0) * 100)}% ${esc(lang === 'en' ? 'confidence' : 'اطمینان')}</strong>
            </div>
            <ul class="v3-list">${(det.evidence || []).map((e) => `<li>${esc(e)}</li>`).join('')}</ul>
            ${fp ? `<div class="caption ltr" style="margin-top:8px">net=${esc(fp.networkId)} · ${esc(fp.connectionType)} · gw=${esc(fp.gateway || '—')} · IPv6=${fp.ipv6Available ? 'yes' : 'no'}</div>` : ''}
          ` : `<p class="caption">${esc(lang === 'en' ? 'Run Analyze Network to collect evidence.' : 'برای مشاهده شواهد واقعی شبکه، دکمه «تحلیل وضعیت شبکه» را بزنید.')}</p>`}
        </section>

        <section class="card">
          <h3 class="card-title">${esc(lang === 'en' ? 'Honest Strategy Registry' : 'رجیستری صادقانه استراتژی‌ها')}</h3>
          <div class="v3-stack">
            ${state.strategies.map((s) => `
              <div class="v3-row-card">
                <div>
                  <strong>${esc(lang === 'en' ? s.name : s.nameFa)}</strong>
                  <div class="caption">${esc(s.reasonFa || '')}</div>
                </div>
                <span class="${statusClass(s.status)}">${esc(lang === 'en' ? s.statusLabelEn : s.statusLabelFa)}</span>
              </div>
            `).join('')}
          </div>
        </section>
      </div>
    `;
  }

  function renderDiagnosticsTab(lang) {
    const dr = state.diagResult;
    return `
      <div class="v3-grid">
        <section class="card v3-span2">
          <h3 class="card-title">${esc(lang === 'en' ? 'Network Engineering Workbench (DNS / TCP / UDP / TLS / MTU / QUIC)' : 'ابزارهای مهندسی شبکه (DNS / TCP / UDP / TLS / MTU / QUIC)')}</h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
            <input type="text" class="input ltr" id="v3-diag-target" value="www.youtube.com" style="flex:1;min-width:190px" placeholder="host or domain">
            <input type="number" class="input ltr" id="v3-diag-port" value="443" style="width:90px">
            <button type="button" class="btn ghost small" data-v3-diag="dns">DNS Workbench</button>
            <button type="button" class="btn ghost small" data-v3-diag="tcp">TCP Check</button>
            <button type="button" class="btn ghost small" data-v3-diag="udp">UDP/53</button>
            <button type="button" class="btn ghost small" data-v3-diag="quic">QUIC / HTTP3</button>
            <button type="button" class="btn ghost small" data-v3-diag="tls">TLS Inspector</button>
            <button type="button" class="btn ghost small" data-v3-diag="mtu">MTU Explorer</button>
          </div>
          ${dr ? `
            ${dr.verdict ? `<div class="v3-callout ${dr.verdict === 'quic_supported' ? 'is-ok' : 'is-warn'}" style="margin-bottom:8px"><strong>${esc(lang === 'en' ? (dr.summaryEn || dr.verdict) : (dr.summaryFa || dr.verdict))}</strong></div>` : ''}
            <pre class="v3-pre ltr">${esc(JSON.stringify(dr, null, 2))}</pre>
          ` : `<p class="caption">${esc(lang === 'en' ? 'Pick a diagnostic tool above to run a real network probe (including UDP/443 QUIC/HTTP3 check).' : 'یکی از ابزارهای بالا را برای اجرای تست واقعی شبکه (از جمله بررسی باز بودن QUIC/HTTP3 روی UDP/443) انتخاب کنید.')}</p>`}
        </section>

        <section class="card v3-span2">
          <h3 class="card-title">${esc(lang === 'en' ? 'Engine Capability Registry (5 Engines)' : 'ماتریس قابلیت‌های واقعی ۵ موتور اتصال')}</h3>
          <div class="table-wrap">
            <table class="log-table">
              <thead>
                <tr>
                  <th>Engine</th><th>Installed</th><th>TUN</th><th>Mux</th><th>Fragment</th><th>Load Balance</th><th>Split-DNS</th><th>WireGuard</th>
                </tr>
              </thead>
              <tbody>
                ${state.capabilities.map((c) => `
                  <tr>
                    <td class="ltr"><strong>${esc(c.name)}</strong></td>
                    <td><span class="${statusClass(c.installed ? 'pass' : 'warn')}">${c.installed ? '✓' : '—'}</span></td>
                    <td>${c.features.tun ? '✓' : '—'}</td>
                    <td>${c.features.mux ? '✓' : '—'}</td>
                    <td>${c.features.fragment ? '✓' : '—'}</td>
                    <td>${c.features.loadBalance ? '✓' : '—'}</td>
                    <td>${c.features.splitDns ? '✓' : '—'}</td>
                    <td>${c.features.wireguard ? '✓' : '—'}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    `;
  }

  function renderBenchmarkTab(lang) {
    const bm = state.benchmark;
    return `
      <div class="v3-grid">
        <section class="card v3-span2">
          <div class="card-head-row">
            <h3 class="card-title">${esc(lang === 'en' ? 'Side-by-Side 5-Core Benchmark' : 'مقایسه زنده ۵ هسته روی یک سرور (Core Benchmark)')}</h3>
            <button type="button" class="btn primary small" id="v32-bench-run" ${state.busy ? 'disabled' : ''}>${esc(lang === 'en' ? 'Run Benchmark' : 'اجرای بنچمارک ۵ هسته')}</button>
          </div>
          <p class="caption" style="margin-top:0">${esc(lang === 'en' ? 'Builds config for each engine, verifies protocol compatibility, and measures real TCP/TLS handshake latency for installed engines honestly.' : 'برای هر هسته پیکربندی می‌سازد، سازگاری پروتکل را بررسی می‌کند و تأخیر واقعی TCP/TLS را برای هسته‌های نصب‌شده مقایسه می‌کند (بدون عدد ساختگی).')}</p>
          ${bm ? `
            ${bm.node ? `<div class="caption ltr" style="margin-bottom:10px"><strong>${esc(bm.node.name)}</strong> · ${esc(bm.node.protocol)} · ${esc(bm.node.host)}:${esc(bm.node.port)}</div>` : `<div class="caption" style="margin-bottom:10px">${esc(lang === 'en' ? 'No server selected — showing binary readiness only.' : 'سروری انتخاب نشده؛ فقط وضعیت نصب هسته‌ها بررسی شد.')}</div>`}
            <div class="v3-stack">
              ${(bm.results || []).map((r) => `
                <div class="v3-row-card" style="flex-direction:column;align-items:stretch;gap:6px">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                    <div style="display:flex;align-items:center;gap:8px">
                      <strong class="ltr">${esc(r.name)}</strong>
                      <span class="caption ltr">${r.tcpMs != null ? `TCP ${esc(r.tcpMs)}ms` : '—'} ${r.tlsMs != null ? `· TLS ${esc(r.tlsMs)}ms` : ''} · build ${esc(r.configBuildMs)}ms · ${esc(r.configBytes)}B</span>
                    </div>
                    <span class="${statusClass(r.status)}">${esc(r.status)}</span>
                  </div>
                  <div class="v32-bar-track"><div class="v32-bar-fill" style="width:${esc(r.score)}%"></div></div>
                  <div class="caption">${esc(lang === 'en' ? r.noteEn : r.noteFa)}</div>
                </div>
              `).join('')}
            </div>
          ` : `<p class="caption">${esc(lang === 'en' ? 'Click Run Benchmark to compare sing-box, Xray, Mihomo, Hysteria2, and GoST.' : 'روی «اجرای بنچمارک ۵ هسته» بزنید تا عملکرد و سازگاری همه هسته‌ها مقایسه شود.')}</p>`}
        </section>
      </div>
    `;
  }

  function renderRulesTab(lang) {
    const lint = state.ruleLint;
    const profiles = state.siteProfiles || [];
    return `
      <div class="v3-grid">
        <section class="card v3-span2">
          <div class="card-head-row">
            <h3 class="card-title">${esc(lang === 'en' ? 'Rule Conflict Linter' : 'تحلیل‌گر تداخل قوانین (Rule Conflict Linter)')}</h3>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn ghost small" id="v32-lint-refresh">${esc(lang === 'en' ? 'Re-scan Rules' : 'بررسی مجدد')}</button>
              <button type="button" class="btn primary small" id="v32-lint-fix" ${!lint || !lint.totalIssues ? 'disabled' : ''}>${esc(lang === 'en' ? 'Auto-Fix Conflicts' : 'اصلاح خودکار تداخل‌ها')}</button>
            </div>
          </div>
          ${lint ? `
            <div class="v3-callout ${lint.critical ? 'is-err' : (lint.warnings ? 'is-warn' : 'is-ok')}" style="margin-bottom:10px">
              <strong>${esc(lang === 'en' ? lint.summaryEn : lint.summaryFa)}</strong>
            </div>
            <div class="v3-stack">
              ${(lint.issues || []).map((it) => `
                <div class="v3-row-card">
                  <div>
                    <strong class="ltr">${esc(it.target)}</strong>
                    <div class="caption">${esc(lang === 'en' ? it.messageEn : it.messageFa)}</div>
                  </div>
                  <span class="${statusClass(it.severity)}">${esc(it.severity)}</span>
                </div>
              `).join('') || `<p class="caption">${esc(lang === 'en' ? 'All routing rules are clean and conflict-free.' : 'همه قوانین مسیریابی تمیز و بدون تداخل هستند.')}</p>`}
            </div>
          ` : ''}
        </section>

        <section class="card v3-span2">
          <h3 class="card-title">${esc(lang === 'en' ? 'Per-Site Split-Tunnel Profiles' : 'پروفایل مسیریابی اختصاصی برای هر سایت')}</h3>
          <div class="v32-form-row">
            <input type="text" class="input ltr" id="v32-sp-domain" placeholder="youtube.com / openai.com / bank.ir">
            <select class="input" id="v32-sp-action">
              <option value="proxy">${esc(lang === 'en' ? 'Proxy' : 'پروکسی')}</option>
              <option value="direct">${esc(lang === 'en' ? 'Direct' : 'مستقیم')}</option>
              <option value="warp">WARP</option>
              <option value="block">${esc(lang === 'en' ? 'Block' : 'مسدود')}</option>
            </select>
            <input type="text" class="input ltr" id="v32-sp-dns" placeholder="${esc(lang === 'en' ? 'Custom DNS IP (optional)' : 'DNS اختصاصی (اختیاری)')}">
            <button type="button" class="btn primary small" id="v32-sp-add">${esc(lang === 'en' ? 'Add Rule' : 'افزودن')}</button>
          </div>
          <div class="v3-stack" style="margin-top:10px">
            ${profiles.map((p) => `
              <div class="v3-row-card">
                <div>
                  <strong class="ltr">${esc(p.domain)}</strong>
                  <div class="caption ltr">action: ${esc(p.action)}${p.dns ? ` · dns: ${esc(p.dns)}` : ''}</div>
                </div>
                <button type="button" class="btn danger-ghost small" data-v32-sp-del="${esc(p.id)}">${esc(lang === 'en' ? 'Delete' : 'حذف')}</button>
              </div>
            `).join('') || `<p class="caption">${esc(lang === 'en' ? 'No per-site profiles yet.' : 'هنوز استثنای اختصاصی برای سایتی ثبت نشده است.')}</p>`}
          </div>
        </section>
      </div>
    `;
  }

  function renderSyncTab(lang) {
    return `
      <div class="v3-grid">
        <section class="card v3-span2">
          <h3 class="card-title">${esc(lang === 'en' ? 'End-to-End Encrypted Cloud Sync (AES-256-GCM)' : 'همگام‌سازی ابری رمزنگاری‌شده (AES-256-GCM)')}</h3>
          <p class="caption" style="margin-top:0">${esc(lang === 'en' ? 'Your nodes, rules, and themes are encrypted locally with scrypt + AES-256-GCM before leaving this device. Passphrases and tokens are never stored in the browser.' : 'سرورها، قوانین و تم‌های شما پیش از خروج از دستگاه با AES-256-GCM رمزنگاری می‌شوند. رمز عبور و توکن‌ها هرگز در مرورگر ذخیره نمی‌شوند.')}</p>
          <label class="field"><span>${esc(lang === 'en' ? 'Encryption Passphrase (min 8 chars)' : 'رمز عبور رمزنگاری (حداقل ۸ کاراکتر)')}</span><input type="password" class="input ltr" id="v32-sync-pass" autocomplete="off" placeholder="••••••••"></label>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0">
            <button type="button" class="btn primary small" id="v32-sync-export">${esc(lang === 'en' ? 'Export Encrypted JSON' : 'خروجی فایل رمزنگاری‌شده')}</button>
            <button type="button" class="btn ghost small" id="v32-sync-import">${esc(lang === 'en' ? 'Import Encrypted JSON' : 'بازیابی از JSON رمزنگاری‌شده')}</button>
          </div>
          <textarea class="input ltr" id="v32-sync-json" rows="4" placeholder="${esc(lang === 'en' ? 'Paste encrypted sync envelope JSON here to import...' : 'متن فایل JSON رمزنگاری‌شده را برای بازیابی اینجا قرار دهید...')}">${esc(state.syncEnvelopeText)}</textarea>
          ${state.syncStatus ? `<div class="v3-callout is-ok" style="margin-top:10px">${esc(state.syncStatus)}</div>` : ''}
        </section>

        <section class="card">
          <h3 class="card-title">WebDAV Sync</h3>
          <label class="field"><span>URL</span><input type="url" class="input ltr" id="v32-wd-url" placeholder="https://dav.example.com/sayeban-sync.json"></label>
          <div class="ed-grid">
            <label class="field"><span>${esc(lang === 'en' ? 'Username' : 'نام کاربری')}</span><input type="text" class="input ltr" id="v32-wd-user" autocomplete="off"></label>
            <label class="field"><span>${esc(lang === 'en' ? 'Password' : 'رمز عبور')}</span><input type="password" class="input ltr" id="v32-wd-pass" autocomplete="off"></label>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
            <button type="button" class="btn primary small" id="v32-wd-push">${esc(lang === 'en' ? 'Push Encrypted' : 'ارسال رمزنگاری‌شده')}</button>
            <button type="button" class="btn ghost small" id="v32-wd-pull">${esc(lang === 'en' ? 'Pull & Restore' : 'دریافت و بازیابی')}</button>
          </div>
        </section>

        <section class="card">
          <h3 class="card-title">${esc(lang === 'en' ? 'Private GitHub Gist Sync' : 'همگام‌سازی با GitHub Gist خصوصی')}</h3>
          <label class="field"><span>${esc(lang === 'en' ? 'GitHub Token (gist scope)' : 'توکن گیت‌هاب (دسترسی gist)')}</span><input type="password" class="input ltr" id="v32-gist-tok" autocomplete="off" placeholder="ghp_..."></label>
          <label class="field"><span>${esc(lang === 'en' ? 'Gist ID (optional for new push)' : 'شناسه Gist (برای ایجاد جدید خالی بگذارید)')}</span><input type="text" class="input ltr" id="v32-gist-id" value="${esc(state.syncGistId)}" placeholder="a1b2c3..."></label>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
            <button type="button" class="btn primary small" id="v32-gist-push">${esc(lang === 'en' ? 'Push Private Gist' : 'ذخیره در Gist خصوصی')}</button>
            <button type="button" class="btn ghost small" id="v32-gist-pull">${esc(lang === 'en' ? 'Pull & Restore' : 'دریافت و بازیابی')}</button>
          </div>
        </section>
      </div>
    `;
  }

  function renderBlackboxTab(lang) {
    return `
      <section class="card">
        <div class="card-head-row">
          <h3 class="card-title">${esc(lang === 'en' ? 'Network Black Box (Masked Timeline)' : 'جعبه سیاه شبکه (ثبت رخدادها و گزارش ماسک‌شده)')}</h3>
          <div style="display:flex;gap:8px">
            <button type="button" class="btn ghost small" id="v3-bb-export">${esc(lang === 'en' ? 'Export JSON' : 'خروجی JSON ماسک‌شده')}</button>
            <button type="button" class="btn danger-ghost small" id="v3-bb-clear">${esc(lang === 'en' ? 'Clear' : 'پاک کردن')}</button>
          </div>
        </div>
        <div class="v3-stack">
          ${state.blackbox.length ? state.blackbox.map((ev) => `
            <div class="v3-row-card">
              <div>
                <strong class="ltr">${esc(ev.event)}</strong>
                <div class="caption">${esc(ev.summaryFa || '')}</div>
                <small class="caption ltr">${new Date(ev.timestamp).toLocaleString()} · net:${esc(ev.networkId)}${ev.strategyId ? ` · strategy:${esc(ev.strategyId)}` : ''}</small>
              </div>
              <span class="${statusClass(ev.severity)}">${esc(ev.severity)}</span>
            </div>
          `).join('') : `<p class="caption">${esc(lang === 'en' ? 'No events recorded yet.' : 'هنوز رخدادی در جعبه سیاه ثبت نشده است.')}</p>`}
        </div>
      </section>
    `;
  }

  function renderDoctorTab(lang) {
    const doc = state.doctor;
    return `
      <section class="card">
        <div class="card-head-row">
          <h3 class="card-title">${esc(lang === 'en' ? 'Network Doctor (Evidence-Based)' : 'دستیار تشخیصی Network Doctor (مبتنی بر شواهد)')}</h3>
          <button type="button" class="btn primary small" id="v3-doc-run" ${state.busy ? 'disabled' : ''}>${esc(lang === 'en' ? 'Scan & Diagnose' : 'اسکن و تحلیل علت مشکل')}</button>
        </div>
        ${doc ? `
          <p class="caption"><strong>${esc(doc.summaryFa)}</strong></p>
          <div class="v3-grid">
            <div>
              <h4>${esc(lang === 'en' ? 'Observed Facts' : 'واقعیت‌های مشاهده‌شده')}</h4>
              <ul class="v3-list">${(doc.observedFacts || []).map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
            </div>
            <div>
              <h4>${esc(lang === 'en' ? 'Hypotheses' : 'فرضیه‌های فنی')}</h4>
              <ul class="v3-list">${(doc.hypotheses || []).map((h) => `<li>${esc(h)}</li>`).join('') || `<li>${esc(lang === 'en' ? 'No issues hypothesized.' : 'فرضیه‌ای ثبت نشد.')}</li>`}</ul>
            </div>
          </div>
          <div class="v3-stack" style="margin-top:12px">
            ${(doc.recommendations || []).map((r) => `
              <div class="v3-row-card">
                <div><strong>${esc(r.titleFa)}</strong><div class="caption">${esc(r.reasonFa)}</div></div>
                <button type="button" class="btn primary small" data-v3-doc-act="${esc(r.action)}">${esc(lang === 'en' ? 'Apply' : 'اجرا')}</button>
              </div>
            `).join('')}
          </div>
        ` : `<p class="caption">${esc(lang === 'en' ? 'Click Scan & Diagnose to separate real observed failures from hypotheses.' : 'روی «اسکن و تحلیل علت مشکل» بزنید تا علت‌های واقعی (مانند تداخل GFW یا محدودیت UDP) از فرضیه‌ها جدا شوند.')}</p>`}
      </section>
    `;
  }

  function renderSecurityTab(lang) {
    const aud = state.audit;
    return `
      <div class="v3-grid">
        <section class="card v3-span2">
          <div class="card-head-row">
            <h3 class="card-title">${esc(lang === 'en' ? 'Privacy & Security Center' : 'مرکز امنیت و حریم خصوصی')}</h3>
            ${aud ? `<span class="${statusClass(aud.score >= 70 ? 'pass' : 'warn')} ltr">${esc(aud.score)}% Score</span>` : ''}
          </div>
          <div class="v3-stack">
            ${aud ? (aud.checks || []).map((c) => `
              <div class="v3-row-card">
                <div><strong>${esc(lang === 'en' ? c.titleEn : c.titleFa)}</strong><div class="caption">${esc(c.detailFa)}</div></div>
                <span class="${statusClass(c.severity)}">${esc(c.severity)}</span>
              </div>
            `).join('') : ''}
          </div>
        </section>
      </div>
    `;
  }

  function render(root, toastFn) {
    if (!root) return;
    const lang = window.I18N && window.I18N.getLang ? window.I18N.getLang() : 'fa';
    const tabs = [
      ['autopilot', lang === 'en' ? 'AutoPilot / ACE' : 'اتصال هوشمند ACE'],
      ['diagnostics', lang === 'en' ? 'Engineering & QUIC' : 'مهندسی شبکه و QUIC'],
      ['benchmark', lang === 'en' ? 'Core Benchmark' : 'مقایسه هسته‌ها'],
      ['rules', lang === 'en' ? 'Rules & Split-Tunnel' : 'تداخل قوانین و سایت‌ها'],
      ['sync', lang === 'en' ? 'Encrypted Sync' : 'همگام‌سازی رمزنگاری'],
      ['blackbox', lang === 'en' ? 'Black Box' : 'جعبه سیاه'],
      ['doctor', lang === 'en' ? 'Network Doctor' : 'دستیار تشخیص'],
      ['security', lang === 'en' ? 'Security Center' : 'مرکز امنیت'],
    ];
    let body = '';
    if (state.tab === 'autopilot') body = renderAutopilotTab(lang);
    else if (state.tab === 'diagnostics') body = renderDiagnosticsTab(lang);
    else if (state.tab === 'benchmark') body = renderBenchmarkTab(lang);
    else if (state.tab === 'rules') body = renderRulesTab(lang);
    else if (state.tab === 'sync') body = renderSyncTab(lang);
    else if (state.tab === 'blackbox') body = renderBlackboxTab(lang);
    else if (state.tab === 'doctor') body = renderDoctorTab(lang);
    else body = renderSecurityTab(lang);

    root.innerHTML = `
      <div class="v3-tabs">
        ${tabs.map(([id, label]) => `<button type="button" class="seg-pill-btn ${state.tab === id ? 'is-active' : ''}" data-v3-tab="${id}">${esc(label)}</button>`).join('')}
      </div>
      ${body}
    `;

    root.querySelectorAll('[data-v3-tab]').forEach((b) => b.addEventListener('click', () => {
      state.tab = b.dataset.v3Tab;
      render(root, toastFn);
    }));

    const run = async (fn) => {
      state.busy = true;
      render(root, toastFn);
      try { await fn(); } catch (err) { if (toastFn) toastFn(err.message, 'err'); }
      finally { state.busy = false; render(root, toastFn); }
    };

    root.querySelector('#v3-ace-scan')?.addEventListener('click', () => run(async () => {
      const r = await apiCall('POST', '/api/v3/ace/analyze', { fast: false });
      state.ace = r.ace;
      await loadAll(root, toastFn);
    }));
    root.querySelector('#v3-ace-auto')?.addEventListener('click', () => run(async () => {
      const r = await apiCall('POST', '/api/v3/ace/autopilot', { allowConnect: true });
      state.ace = r.ace;
      state.verifyResult = r.ace && r.ace.lastVerify ? r.ace.lastVerify : null;
      if (toastFn) toastFn(r.ace.lastReasonFa || 'AutoPilot finished', r.ace.phase === 'connected' ? 'ok' : 'info');
      await loadAll(root, toastFn);
    }));
    root.querySelector('#v3-verify-btn')?.addEventListener('click', () => run(async () => {
      const r = await apiCall('POST', '/api/v3/verify-traffic', {});
      state.verifyResult = r.result;
      if (toastFn) toastFn(r.result.ok ? (lang === 'en' ? 'Real traffic verified' : 'عبور واقعی دیتا تأیید شد') : (r.result.error || (lang === 'en' ? 'No traffic passed through' : 'دیتایی عبور نکرد')), r.result.ok ? 'ok' : 'err');
    }));
    root.querySelector('#v3-verify-speed-btn')?.addEventListener('click', () => run(async () => {
      const r = await apiCall('POST', '/api/v3/verify-traffic', { measureThroughput: true });
      state.verifyResult = r.result;
      const mbps = r.result && Number.isFinite(r.result.throughputMbps) ? `${r.result.throughputMbps} Mbps` : '';
      if (toastFn) {
        toastFn(
          r.result && r.result.ok
            ? (mbps ? (lang === 'en' ? `Real speed: ${mbps}` : `سرعت واقعی اندازه‌گیری شد: ${mbps}`) : (lang === 'en' ? 'Traffic verified (throughput unavailable)' : 'ترافیک تأیید شد اما حجم داده برای Mbps کافی نبود'))
            : ((r.result && r.result.error) || (lang === 'en' ? 'Speed test failed' : 'تست سرعت ناموفق بود')),
          r.result && r.result.ok ? 'ok' : 'err',
        );
      }
    }));
    root.querySelector('#v3-ace-cancel')?.addEventListener('click', async () => {
      const r = await apiCall('POST', '/api/v3/ace/cancel', {});
      state.ace = r.ace;
      render(root, toastFn);
    });

    root.querySelectorAll('[data-v3-diag]').forEach((b) => b.addEventListener('click', () => run(async () => {
      const kind = b.dataset.v3Diag;
      const target = (root.querySelector('#v3-diag-target')?.value || 'www.youtube.com').trim();
      const port = Number(root.querySelector('#v3-diag-port')?.value || 443);
      const payload = kind === 'dns' ? { domain: target } : kind === 'udp' ? { server: target } : (kind === 'mtu' ? { target } : (kind === 'quic' ? { host: target } : { host: target, port }));
      state.diagResult = await apiCall('POST', `/api/v3/diagnostics/${kind}`, payload);
    })));

    root.querySelector('#v32-bench-run')?.addEventListener('click', () => run(async () => {
      state.benchmark = await apiCall('POST', '/api/v3/benchmark/cores', {});
      if (toastFn) toastFn(lang === 'en' ? 'Core benchmark complete' : 'بنچمارک ۵ هسته تکمیل شد', 'ok');
    }));

    root.querySelector('#v32-lint-refresh')?.addEventListener('click', () => run(async () => {
      state.ruleLint = await apiCall('GET', '/api/v3/rules/lint');
    }));
    root.querySelector('#v32-lint-fix')?.addEventListener('click', () => run(async () => {
      const r = await apiCall('POST', '/api/v3/rules/lint-fix', { mode: 'smart' });
      state.ruleLint = r.lint;
      if (toastFn) toastFn(lang === 'en' ? 'Rule conflicts cleaned up' : 'تداخل قوانین اصلاح شد', 'ok');
    }));
    root.querySelector('#v32-sp-add')?.addEventListener('click', () => run(async () => {
      const domain = (root.querySelector('#v32-sp-domain')?.value || '').trim();
      const action = root.querySelector('#v32-sp-action')?.value || 'proxy';
      const dns = (root.querySelector('#v32-sp-dns')?.value || '').trim();
      const r = await apiCall('POST', '/api/v3/site-profiles', { domain, action, dns });
      state.siteProfiles = r.items || [];
      state.ruleLint = await apiCall('GET', '/api/v3/rules/lint');
      if (toastFn) toastFn(lang === 'en' ? 'Site profile saved' : 'پروفایل سایت ذخیره شد', 'ok');
    }));
    root.querySelectorAll('[data-v32-sp-del]').forEach((b) => b.addEventListener('click', () => run(async () => {
      const r = await apiCall('DELETE', `/api/v3/site-profiles/${encodeURIComponent(b.dataset.v32SpDel)}`);
      state.siteProfiles = r.items || [];
      state.ruleLint = await apiCall('GET', '/api/v3/rules/lint');
    })));

    root.querySelector('#v32-sync-export')?.addEventListener('click', () => run(async () => {
      const passphrase = root.querySelector('#v32-sync-pass')?.value || '';
      const r = await apiCall('POST', '/api/v3/sync/export', { passphrase });
      state.syncEnvelopeText = JSON.stringify(r.envelope, null, 2);
      state.syncStatus = lang === 'en' ? 'Encrypted envelope generated — download or copy safely.' : 'فایل رمزنگاری‌شده ساخته شد؛ می‌توانید آن را ذخیره یا کپی کنید.';
      const blob = new Blob([state.syncEnvelopeText], { type: 'application/json' });
      const a = document.createElement('a');
      const url = URL.createObjectURL(blob);
      a.href = url;
      a.download = 'sayeban-sync.enc.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }));
    root.querySelector('#v32-sync-import')?.addEventListener('click', () => run(async () => {
      const passphrase = root.querySelector('#v32-sync-pass')?.value || '';
      const raw = root.querySelector('#v32-sync-json')?.value || '';
      const envelope = JSON.parse(raw);
      const r = await apiCall('POST', '/api/v3/sync/import', { envelope, passphrase });
      state.syncStatus = lang === 'en' ? `Restored ${r.nodesCount} nodes.` : `${r.nodesCount} سرور با موفقیت بازیابی شد.`;
      if (toastFn) toastFn(state.syncStatus, 'ok');
    }));
    root.querySelector('#v32-wd-push')?.addEventListener('click', () => run(async () => {
      const r = await apiCall('POST', '/api/v3/sync/webdav/push', {
        url: root.querySelector('#v32-wd-url')?.value || '',
        username: root.querySelector('#v32-wd-user')?.value || '',
        password: root.querySelector('#v32-wd-pass')?.value || '',
        passphrase: root.querySelector('#v32-sync-pass')?.value || '',
      });
      state.syncStatus = lang === 'en' ? `Encrypted backup uploaded (${r.bytes} bytes).` : `بکاپ رمزنگاری‌شده در WebDAV ذخیره شد (${r.bytes} بایت).`;
      if (toastFn) toastFn(state.syncStatus, 'ok');
    }));
    root.querySelector('#v32-wd-pull')?.addEventListener('click', () => run(async () => {
      const r = await apiCall('POST', '/api/v3/sync/webdav/pull', {
        url: root.querySelector('#v32-wd-url')?.value || '',
        username: root.querySelector('#v32-wd-user')?.value || '',
        password: root.querySelector('#v32-wd-pass')?.value || '',
        passphrase: root.querySelector('#v32-sync-pass')?.value || '',
      });
      state.syncStatus = lang === 'en' ? `Restored ${r.nodesCount} nodes from WebDAV.` : `${r.nodesCount} سرور از WebDAV بازیابی شد.`;
      if (toastFn) toastFn(state.syncStatus, 'ok');
    }));
    root.querySelector('#v32-gist-push')?.addEventListener('click', () => run(async () => {
      const r = await apiCall('POST', '/api/v3/sync/gist/push', {
        token: root.querySelector('#v32-gist-tok')?.value || '',
        gistId: root.querySelector('#v32-gist-id')?.value || '',
        passphrase: root.querySelector('#v32-sync-pass')?.value || '',
      });
      state.syncGistId = r.gistId || '';
      state.syncStatus = lang === 'en' ? `Saved to private Gist: ${r.gistId}` : `در Gist خصوصی ذخیره شد: ${r.gistId}`;
      if (toastFn) toastFn(state.syncStatus, 'ok');
    }));
    root.querySelector('#v32-gist-pull')?.addEventListener('click', () => run(async () => {
      const r = await apiCall('POST', '/api/v3/sync/gist/pull', {
        token: root.querySelector('#v32-gist-tok')?.value || '',
        gistId: root.querySelector('#v32-gist-id')?.value || '',
        passphrase: root.querySelector('#v32-sync-pass')?.value || '',
      });
      state.syncStatus = lang === 'en' ? `Restored ${r.nodesCount} nodes from Gist.` : `${r.nodesCount} سرور از Gist بازیابی شد.`;
      if (toastFn) toastFn(state.syncStatus, 'ok');
    }));

    root.querySelector('#v3-bb-clear')?.addEventListener('click', async () => {
      await apiCall('POST', '/api/v3/blackbox/clear', {});
      state.blackbox = [];
      render(root, toastFn);
    });
    root.querySelector('#v3-bb-export')?.addEventListener('click', async () => {
      const data = await apiCall('GET', '/api/v3/blackbox/export');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      const url = URL.createObjectURL(blob);
      a.href = url;
      a.download = 'sayeban-blackbox-report.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

    root.querySelector('#v3-doc-run')?.addEventListener('click', () => run(async () => {
      state.doctor = await apiCall('POST', '/api/v3/doctor', { runScan: true });
    }));
    root.querySelectorAll('[data-v3-doc-act]').forEach((b) => b.addEventListener('click', () => run(async () => {
      const act = b.dataset.v3DocAct;
      if (act === 'reset_gfw') {
        await apiCall('POST', '/api/settings/reset', { scope: 'gfw' });
        if (toastFn) toastFn(lang === 'en' ? 'GFW rules reset cleanly' : 'قوانین GFW بازنشانی شد', 'ok');
      } else if (act === 'enable_fragment') {
        await apiCall('POST', '/api/free/youtube-preset', {});
        if (toastFn) toastFn(lang === 'en' ? 'Anti-DPI & Fragment preset applied' : 'پروفایل ضد DPI و Fragment اعمال شد', 'ok');
      } else if (act === 'run_autopilot') {
        const r = await apiCall('POST', '/api/v3/ace/autopilot', { allowConnect: true });
        state.ace = r.ace;
      }
      await loadAll(root, toastFn);
    })));
  }

  window.SayebanAceUI = {
    mount(root, toastFn) {
      if (!root) return;
      const lang = window.I18N && window.I18N.getLang ? window.I18N.getLang() : 'fa';
      root.innerHTML = `<div class="caption">${esc(lang === 'en' ? 'Loading ACE Intelligence Center...' : 'در حال بارگذاری مرکز هوشمند ACE...')}</div>`;
      loadAll(root, toastFn);
    },
  };
})();
