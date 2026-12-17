'use strict';

const { execFile } = require('child_process');
const { analyzeNode } = require('./analyzer');
const { auditFingerprintDrift } = require('./circumvention');

const PRESET_PROFILES = [
  {
    id: 'anti_censorship_ir',
    nameFa: 'ضدسانسور هوشمند (ایران)',
    nameEn: 'Smart Anti-Censorship (IR)',
    descFa: 'فعال‌سازی TLS Fragment، محافظت نشت DNS، بایپس سایت‌های ایران و Failover خودکار',
    descEn: 'Enables TLS Fragment, DNS leak protection, Iran bypass & auto failover',
    settings: {
      fragmentEnabled: true,
      fragmentFallbackDelay: '200ms',
      muxEnabled: false,
      dnsLeakProtection: true,
      gamingMode: false,
      autoFailover: true,
      failoverThreshold: 2,
      killSwitch: false,
      remoteDns: '1.1.1.1',
    },
    rules: { routingMode: 'smart', iranDirect: true, adBlock: true },
  },
  {
    id: 'gaming_low_latency',
    nameFa: 'گیمینگ و پینگ پایین',
    nameEn: 'Gaming & Low Latency',
    descFa: 'تونل کامل TUN با MTU بهینه 1400، اولویت UDP و انتخاب خودکار کمترین پینگ',
    descEn: 'TUN MTU 1400, UDP optimization, IPv4-first DNS & lowest-latency auto select',
    settings: {
      gamingMode: true,
      fragmentEnabled: false,
      muxEnabled: false,
      autoSelectMode: 'gaming',
      autoFailover: true,
      failoverThreshold: 2,
      ipv6: false,
    },
    rules: { routingMode: 'smart', iranDirect: true, adBlock: true },
  },
  {
    id: 'max_anonymity',
    nameFa: 'حداکثر امنیت و ناشناسی',
    nameEn: 'Maximum Anonymity',
    descFa: 'روشن کردن Kill Switch، مسدودسازی کامل تبلیغات، تونل سراسری و مخفی‌سازی نشت DNS',
    descEn: 'Enables Kill Switch, strict DoH DNS, global tunnel & ad blocking',
    settings: {
      killSwitch: true,
      dnsLeakProtection: true,
      fragmentEnabled: true,
      fragmentFallbackDelay: '200ms',
      gamingMode: false,
    },
    rules: { routingMode: 'global', iranDirect: false, adBlock: true },
  },
  {
    id: 'balanced_daily',
    nameFa: 'روزمره و پایدار',
    nameEn: 'Balanced Daily',
    descFa: 'تنظیمات متعادل برای وب‌گردی، دانلود سریع و مصرف بهینه',
    descEn: 'Balanced routing, standard MTU, ad blocking & smart bypass',
    settings: {
      killSwitch: false,
      gamingMode: false,
      fragmentEnabled: false,
      muxEnabled: false,
      dnsLeakProtection: true,
      autoSelectMode: 'balanced',
      autoFailover: true,
    },
    rules: { routingMode: 'smart', iranDirect: true, adBlock: true },
  },
];

function findActiveNode(state, engineStatus) {
  const nodes = state.nodes || [];
  if (state.selected && !['auto', 'warp', 'tor'].includes(state.selected)) {
    return nodes.find((n) => n.id === state.selected) || null;
  }
  if (engineStatus && engineStatus.autoNow) {
    const id = String(engineStatus.autoNow).replace(/^node-/, '');
    return nodes.find((n) => n.id === id) || null;
  }
  return nodes[0] || null;
}

function analyzeEnvironment(state, engineStatus = {}, extra = {}) {
  const settings = state.settings || {};
  const nodes = state.nodes || [];
  const results = state.results || {};
  const suggestions = [];
  const activeNode = findActiveNode(state, engineStatus);
  const activeRes = activeNode ? (results[activeNode.id] || {}) : {};
  const quarantinedNodes = nodes.filter((n) => n.quarantine);

  const hasTlsNode = activeNode && activeNode.outbound && activeNode.outbound.tls && activeNode.outbound.tls.enabled;
  const tcpGoodRealBad = activeRes.tcp != null && (activeRes.ok === false || (activeRes.realDelay && activeRes.realDelay > activeRes.tcp * 5));
  const engineErrored = Boolean(engineStatus && engineStatus.error);

  if (!settings.fragmentEnabled && (hasTlsNode || tcpGoodRealBad || engineErrored || nodes.length > 0)) {
    const highUrgency = Boolean(tcpGoodRealBad || engineErrored);
    suggestions.push({
      id: 'enable-fragment',
      severity: highUrgency ? 'high' : 'medium',
      titleFa: highUrgency ? 'اختلال TLS تشخیص داده شد · فعال‌سازی TLS Fragment' : 'پیشنهاد هوشمند: فعال‌سازی ضدسانسور TLS Fragment',
      titleEn: highUrgency ? 'TLS Interference Detected · Enable Fragment' : 'Smart Tip: Enable TLS Fragment',
      descFa: highUrgency
        ? 'پورت TCP در دسترس است اما اتصال واقعی کند یا قطع می‌شود؛ تیکه‌تکه کردن ClientHello با Fragment معمولاً این فیلتر را دور می‌زند.'
        : 'برای پایداری بیشتر روی اینترنت‌های محدودشده، فعال‌سازی TLS Fragment (تاخیر 200ms) توصیه می‌شود.',
      descEn: highUrgency
        ? 'TCP reaches the server while TLS/HTTP stalls; splitting the TLS ClientHello via Fragment typically restores connectivity.'
        : 'Enabling TLS Fragment (200ms fallback) improves TLS handshake resilience on filtered networks.',
      actionLabelFa: 'اعمال Fragment هوشمند',
      actionLabelEn: 'Enable Smart Fragment',
      action: { type: 'settings', patch: { fragmentEnabled: true, fragmentFallbackDelay: '200ms' } },
    });
  }

  if (activeNode && activeNode.outbound) {
    const ob = activeNode.outbound;
    const analysis = analyzeNode(activeNode);
    const missingUtls = ob.tls && ob.tls.enabled && (!ob.tls.utls || !ob.tls.utls.enabled);
    if (missingUtls) {
      suggestions.push({
        id: `fix-utls-${activeNode.id}`,
        severity: 'medium',
        titleFa: `افزودن uTLS Fingerprint به «${activeNode.name}»`,
        titleEn: `Add uTLS Fingerprint to "${activeNode.name}"`,
        descFa: 'این کانفیگ TLS دارد ولی اثر انگشت مرورگر (chrome) روی آن تنظیم نشده است که احتمال شناسایی را بالا می‌برد.',
        descEn: 'TLS is enabled without a browser uTLS fingerprint, which increases handshake fingerprintability.',
        actionLabelFa: 'تنظیم chrome uTLS',
        actionLabelEn: 'Apply chrome uTLS',
        action: { type: 'node-utls', nodeId: activeNode.id, fingerprint: 'chrome' },
      });
    }
    const cdnCandidate = ['vless', 'vmess', 'trojan'].includes(activeNode.protocol)
      && ob.transport && ['ws', 'grpc', 'httpupgrade'].includes(ob.transport.type);
    if (cdnCandidate && !settings.muxEnabled && !ob.flow) {
      suggestions.push({
        id: 'enable-mux',
        severity: 'low',
        titleFa: 'بهینه‌سازی سرعت با Multiplex (h2mux)',
        titleEn: 'Boost Throughput with Multiplex (h2mux)',
        descFa: 'کانفیگ فعال از ترنسپورت WS/gRPC استفاده می‌کند؛ فعال‌سازی Mux تأخیر باز شدن صفحات متعدد را کاهش می‌دهد.',
        descEn: 'Your active WS/gRPC node supports h2mux multiplexing to reduce connection setup overhead.',
        actionLabelFa: 'فعال‌سازی Mux',
        actionLabelEn: 'Enable Mux',
        action: { type: 'settings', patch: { muxEnabled: true, muxProtocol: 'h2mux' } },
      });
    }
    const firstIssue = analysis.issues.find((i) => i.code !== 'reality_utls');
    if (firstIssue && firstIssue.level === 'warning') {
      suggestions.push({
        id: `node-warn-${activeNode.id}`,
        severity: 'low',
        titleFa: firstIssue.message,
        titleEn: `Config check (${activeNode.name}): ${firstIssue.code}`,
        descFa: firstIssue.fix || 'این مورد را از ویرایشگر کامل کانفیگ بررسی کنید.',
        descEn: firstIssue.fix || 'Review this parameter in the full config editor.',
        actionLabelFa: 'ویرایش کانفیگ',
        actionLabelEn: 'Edit Config',
        action: { type: 'open-editor', nodeId: activeNode.id },
      });
    }
  }

  if (!settings.dnsLeakProtection || (extra.dnsLeak && extra.dnsLeak.leakDetected)) {
    suggestions.push({
      id: 'fix-dns-leak',
      severity: 'high',
      titleFa: 'هشدار امنیت DNS · فعال‌سازی محافظت سختگیرانه',
      titleEn: 'DNS Security Alert · Enable Leak Protection',
      descFa: 'برای جلوگیری از ارسال درخواست‌های DNS به خارج از تونل، محافظت DNS را فعال کنید.',
      descEn: 'Enable strict DNS leak protection so all queries resolve safely through the remote DoH tunnel.',
      actionLabelFa: 'ایمن‌سازی DNS',
      actionLabelEn: 'Secure DNS',
      action: { type: 'settings', patch: { dnsLeakProtection: true } },
    });
  }

  if (nodes.length > 1 && !settings.autoFailover) {
    suggestions.push({
      id: 'enable-failover',
      severity: 'low',
      titleFa: 'فعال‌سازی تعویض خودکار سرور (Auto Failover)',
      titleEn: 'Enable Automatic Server Failover',
      descFa: 'در صورت قطعی یا افت سرعت سرور فعلی، برنامه به‌صورت خودکار بهترین سرور جایگزین را انتخاب می‌کند.',
      descEn: 'Automatically switch to the healthiest backup node if the active server stops responding.',
      actionLabelFa: 'فعال‌سازی Failover',
      actionLabelEn: 'Enable Failover',
      action: { type: 'settings', patch: { autoFailover: true, failoverThreshold: 3 } },
    });
  }

  if (quarantinedNodes.length > 0) {
    suggestions.push({
      id: 'recover-quarantine',
      severity: 'medium',
      titleFa: `${quarantinedNodes.length} کانفیگ در قرنطینه قرار دارد`,
      titleEn: `${quarantinedNodes.length} Node(s) Currently Quarantined`,
      descFa: 'می‌توانید کانفیگ‌های قرنطینه‌شده را آزاد کنید و دوباره پینگ بگیرید تا سرورهای سالم بازگردند.',
      descEn: 'Release quarantined nodes and re-run latency checks to restore any recovered endpoints.',
      actionLabelFa: 'آزادسازی و بررسی',
      actionLabelEn: 'Release Nodes',
      action: { type: 'unquarantine-all' },
    });
  }

  if (extra.advPing && extra.advPing.loss != null && extra.advPing.loss >= 20 && settings.warp && settings.warp.registered && !settings.warp.enabled) {
    suggestions.push({
      id: 'chain-warp',
      severity: 'high',
      titleFa: 'پکت‌لاس بالا · عبور زنجیره‌ای از Cloudflare WARP',
      titleEn: 'High Packet Loss · Route via Cloudflare WARP',
      descFa: 'حساب WARP شما آماده است؛ فعال‌سازی خروجی WARP می‌تواند پایداری مسیر را بهتر کند.',
      descEn: 'Your WARP keypair is ready; enabling the WARP outbound provides an alternate clean route.',
      actionLabelFa: 'فعال‌سازی WARP',
      actionLabelEn: 'Enable WARP',
      action: { type: 'settings', patch: { warp: { enabled: true } } },
    });
  }

  if (activeNode) {
    const fpAudit = auditFingerprintDrift(activeNode);
    const highDrift = fpAudit.warnings.find((w) => w.level === 'high' && w.code !== 'missing_utls');
    if (highDrift) {
      suggestions.push({
        id: `fp-drift-${activeNode.id}`,
        severity: 'high',
        titleFa: `هشدار ناهماهنگی اثر انگشت TLS در «${activeNode.name}»`,
        titleEn: `TLS Fingerprint Drift Warning on "${activeNode.name}"`,
        descFa: highDrift.messageFa,
        descEn: highDrift.messageEn,
        actionLabelFa: 'بررسی در ویرایشگر',
        actionLabelEn: 'Inspect Config',
        action: { type: 'open-editor', nodeId: activeNode.id },
      });
    }
    if (activeRes.throttled || (activeRes.decayRatio != null && activeRes.decayRatio >= 50)) {
      suggestions.push({
        id: `decay-${activeNode.id}`,
        severity: 'high',
        titleFa: `افت سرعت تاخیری (${activeRes.decayRatio || 0}%) روی «${activeNode.name}»`,
        titleEn: `Delayed Throttling (${activeRes.decayRatio || 0}% Decay) on "${activeNode.name}"`,
        descFa: 'این سرور در ثانیه‌های ابتدایی سریع است اما بعد از چند ثانیه دچار افت شدید (Throttling) می‌شود. تغییر سرور یا استفاده از Fragment/چرخاندن IP تمیز توصیه می‌شود.',
        descEn: 'This node starts fast but throttles after a few seconds. Consider rotating CDN IP or enabling DPI tuning.',
        actionLabelFa: 'تست و تنظیم DPI',
        actionLabelEn: 'Run DPI Auto-Tuner',
        action: { type: 'open-diagnostics' },
      });
    }
  }

  if (engineStatus && Number(engineStatus.stalledCount || 0) >= 2 && !settings.microFailover) {
    suggestions.push({
      id: 'enable-micro-failover',
      severity: 'high',
      titleFa: `${engineStatus.stalledCount} اتصال معلق شناسایی شد · فعال‌سازی Micro-Failover`,
      titleEn: `${engineStatus.stalledCount} Stalled Connections · Enable Micro-Failover`,
      descFa: 'با فعال‌سازی جابه‌جایی موازی (Zero-Drop)، سایه‌بان هنگام گیرکردن اتصالات بدون قطعی نشست‌های قبلی به سریع‌ترین نود سوئیچ می‌کند.',
      descEn: 'Zero-Drop Micro-Failover races backup nodes in parallel when connections stall.',
      actionLabelFa: 'فعال‌سازی Micro-Failover',
      actionLabelEn: 'Enable Micro-Failover',
      action: { type: 'settings', patch: { microFailover: true } },
    });
  }

  const healthyNodes = nodes.filter((n) => !n.quarantine);
  if (healthyNodes.length >= 2 && !(settings.flowRouting && settings.flowRouting.enabled)) {
    suggestions.push({
      id: 'enable-flow-routing',
      severity: 'low',
      titleFa: 'پیشنهاد: تفکیک هوشمند جریان‌ها (Flow-Aware Split Routing)',
      titleEn: 'Tip: Enable Flow-Aware Multi-Path Routing',
      descFa: 'با داشتن ۲ سرور یا بیشتر، می‌توانید ترافیک تعاملی (پیام‌رسان/UDP) را از سرور کم‌پینگ و دانلودهای سنگین را از سرور پرسرعت عبور دهید.',
      descEn: 'With 2+ nodes, route low-latency interactive/UDP flows separately from bulk streaming/downloads.',
      actionLabelFa: 'تنظیم در بخش قوانین',
      actionLabelEn: 'Open Routing Rules',
      action: { type: 'open-rules' },
    });
  }

  const timeline = state.canaryTimeline || [];
  const latestCanary = timeline.length ? timeline[timeline.length - 1] : null;
  if (latestCanary && Array.isArray(latestCanary.shifts) && latestCanary.shifts.length > 0) {
    suggestions.push({
      id: `canary-shift-${latestCanary.id || 'latest'}`,
      severity: 'high',
      titleFa: `هشدار رادار سانسور: تغییر وضعیت پروتکل (${latestCanary.shifts.join('، ')})`,
      titleEn: `Canary Radar Alert: Protocol Shift (${latestCanary.shifts.join(', ')})`,
      descFa: 'رادار دوره‌ای محدودیت جدید روی QUIC/DoH/TLS شبکه فعلی ثبت کرده است. بررسی تیونر DPI یا چرخش SNI/IP توصیه می‌شود.',
      descEn: 'Canary radar detected newly dropped QUIC/DoH/TLS probes on this network. Inspect diagnostics or adapt TLS/SNI.',
      actionLabelFa: 'مشاهده رادار در آزمایش شبکه',
      actionLabelEn: 'Open Diagnostics Radar',
      action: { type: 'open-diagnostics' },
    });
  }

  const chaffEnabled = Boolean(settings.chaff && settings.chaff.enabled);
  if (!chaffEnabled && (activeRes.throttled || (engineStatus && Number(engineStatus.stalledCount || 0) >= 2) || (latestCanary && latestCanary.shifts && latestCanary.shifts.length > 0))) {
    suggestions.push({
      id: 'enable-decoy-chaff',
      severity: 'medium',
      titleFa: 'فعال‌سازی ترافیک پوششی ضدتحلیل (Decoy Chaff)',
      titleEn: 'Enable Anti-Traffic-Analysis Decoy Chaff',
      descFa: 'تولید ترافیک HTTPS هم‌پوشان کم‌حجم با زمان‌بندی تصادفی، شناسایی الگوی بسته و افت سرعت تاخیری توسط DPI را دشوارتر می‌کند.',
      descEn: 'Lightweight randomized cover HTTPS chaff masks packet-timing and burst signatures against ML-based DPI throttling.',
      actionLabelFa: 'فعال‌سازی Chaff (کم)',
      actionLabelEn: 'Enable Low Chaff',
      action: { type: 'settings', patch: { chaff: { ...(settings.chaff || {}), enabled: true, intensity: 'low' } } },
    });
  }

  if (activeNode && activeNode.outbound && activeNode.outbound.tls && activeNode.outbound.tls.enabled && (tcpGoodRealBad || (latestCanary && latestCanary.tls443 === false))) {
    suggestions.push({
      id: `adapt-tls-${activeNode.id}`,
      severity: 'high',
      titleFa: `انطباق خودکار ALPN و SNI همسایه روی «${activeNode.name}»`,
      titleEn: `Run Adaptive ALPN & Neighbor SNI Rotator on "${activeNode.name}"`,
      descFa: 'هندشیک TLS این سرور روی شبکه فعلی با اختلال روبه‌روست؛ تست گواهی‌های همسایه و هم‌ترازی ALPN/uTLS می‌تواند اتصال را بازیابی کند.',
      descEn: 'TLS handshake interference detected; probing SAN neighbor SNIs and aligning transport ALPN/uTLS may restore connectivity.',
      actionLabelFa: 'تطبیق خودکار TLS',
      actionLabelEn: 'Adapt TLS/SNI Now',
      action: { type: 'adapt-tls', nodeId: activeNode.id },
    });
  }

  return {
    suggestions,
    presets: PRESET_PROFILES,
    quarantinedCount: quarantinedNodes.length,
  };
}

const COMMON_APPS_WIN = [
  'chrome.exe', 'msedge.exe', 'firefox.exe', 'brave.exe',
  'Telegram.exe', 'Discord.exe', 'steam.exe', 'Spotify.exe',
  'Code.exe', 'WhatsApp.exe', 'qbittorrent.exe', 'IDMan.exe',
];
const COMMON_APPS_UNIX = [
  'chrome', 'chromium', 'firefox', 'brave', 'telegram-desktop', 'discord', 'steam', 'code', 'curl',
];

function execSafe(cmd, args) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: 4000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => {
      if (err) return resolve('');
      resolve(String(stdout || ''));
    });
  });
}

async function listRunningProcesses() {
  const found = new Set();
  const defaults = process.platform === 'win32' ? COMMON_APPS_WIN : COMMON_APPS_UNIX;

  if (process.platform === 'win32') {
    const out = await execSafe('tasklist', ['/FO', 'CSV', '/NH']);
    for (const line of out.split(/\r?\n/)) {
      const m = line.match(/^"([^"]+)"/);
      if (m && m[1]) {
        const name = m[1].trim();
        if (name && !/^(System|Idle|svchost\.exe|csrss\.exe|wininit\.exe|smss\.exe|lsass\.exe)$/i.test(name)) {
          found.add(name);
        }
      }
    }
  } else {
    const out = await execSafe('ps', ['-eo', 'comm']);
    for (const line of out.split(/\r?\n/).slice(1)) {
      const name = line.trim().split('/').pop();
      if (name && name.length > 1 && name.length < 48 && !/^(ps|sh|bash|systemd|kworker)/.test(name)) {
        found.add(name);
      }
    }
  }

  const running = Array.from(found).sort((a, b) => a.localeCompare(b));
  const common = defaults.filter((d) => !found.has(d));
  return { running, common };
}

module.exports = {
  PRESET_PROFILES,
  analyzeEnvironment,
  listRunningProcesses,
};
