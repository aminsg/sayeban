'use strict';

/**
 * Evidence-based Network Doctor (deterministic local analysis — zero fake AI/LLM calls).
 * Explicitly separates observed facts from hypotheses and safe user-confirmed recommendations.
 */
function analyzeWithNetworkDoctor({ fingerprint, detection, verifyResult, store, engine, tor, sidecars } = {}) {
  const observedFacts = [];
  const hypotheses = [];
  const recommendations = [];
  const st = store ? store.get() : { rules: {}, settings: {}, nodes: [] };
  const rules = st.rules || {};
  const settings = st.settings || {};

  // Check GFW rule bloat / conflict (explicit user complaint!)
  const proxyCount = Array.isArray(rules.proxyDomains) ? rules.proxyDomains.length : 0;
  const blockCount = Array.isArray(rules.blockDomains) ? rules.blockDomains.length : 0;
  if (proxyCount > 80 || blockCount > 80) {
    observedFacts.push(`تعداد زیادی دامنه دستی در قوانین مسیریابی ثبت شده است (${proxyCount} پروکسی / ${blockCount} مسدود).`);
    hypotheses.push('قوانین حجیم GFWList یا مسدودسازی ممکن است با CDNها یا دامنه‌های اصلی سرورهای شما تداخل کرده باشند.');
    recommendations.push({
      id: 'reset-gfw-rules',
      action: 'reset_gfw',
      requiresConfirmation: false,
      titleFa: 'ریست قوانین GFW به حالت تمیز',
      reasonFa: 'پاکسازی قوانین حجیم GFW بدون حذف سرورها، خطای «وصل شدن بدون تبادل دیتا» را در بسیاری از موارد رفع می‌کند.',
    });
  }

  // Check post-connect real traffic verification
  if (engine && engine.status === 'running') {
    if (verifyResult && !verifyResult.ok) {
      observedFacts.push(`موتور ${engine.coreType} روی پورت ${engine.mixedPort} در حال اجرا است اما عبور واقعی دیتا شکست خورد (${verifyResult.stage || verifyResult.error}).`);
      hypotheses.push('سرور متصل‌شده ممکن است مسدود باشد، یا DNS محلی مسموم شده باشد، یا TLS ClientHello فیلتر شده باشد.');
      recommendations.push({
        id: 'try-youtube-fragment',
        action: 'enable_fragment',
        requiresConfirmation: false,
        titleFa: 'فعال‌سازی TLS Fragment و DoH امن',
        reasonFa: 'تکه‌تکه‌کردن ClientHello به عبور از SNI Filtering کمک می‌کند.',
      });
    } else if (verifyResult && verifyResult.ok) {
      observedFacts.push(`تست واقعی عبور دیتا موفق بود (کد HTTP ${verifyResult.statusCode} · ${verifyResult.elapsedMs}ms · ${verifyResult.bytes} بایت).`);
    }
  } else {
    observedFacts.push('در حال حاضر هیچ موتور اتصالی (sing-box / Xray / Mihomo / ...) در حال اجرا نیست.');
  }

  // Fingerprint & restriction signals
  if (fingerprint && fingerprint.probes) {
    const p = fingerprint.probes;
    if (p.dns && p.dns.signals && p.dns.signals.possibleSinkhole) {
      observedFacts.push('DNS سیستم به یک آدرس مشکوک/sinkhole اشاره می‌کند.');
    }
    if (p.udpDns && !p.udpDns.ok && p.tcpCloudflare && p.tcpCloudflare.ok) {
      observedFacts.push('پروب UDP/53 بی‌پاسخ ماند اما TCP/443 در دسترس است.');
      hypotheses.push('محدودیت UDP در شبکه فعلی محتمل است؛ پروتکل‌های مبتنی بر UDP (مثل WARP/QUIC/Hysteria2) ممکن است ناپایدار شوند.');
      recommendations.push({
        id: 'prefer-tcp',
        action: 'prefer_tcp_strategy',
        requiresConfirmation: false,
        titleFa: 'اولویت به استراتژی‌های مبتنی بر TCP',
        reasonFa: 'استفاده از VLESS/Trojan با TCP/WS + TLS Fragment یا DPI Unblocker در شبکه‌های دارای محدودیت UDP پایدارتر است.',
      });
    }
  }

  if (detection && detection.classification && detection.classification !== 'clean_or_inconclusive') {
    observedFacts.push(`طبقه‌بندی تشخیص اختلال: ${detection.classification} (اطمینان: ${Math.round((detection.confidence || 0) * 100)}%).`);
  }

  // Tor & Psiphon honest checks
  if (tor && !tor.binaryExists()) {
    observedFacts.push('باینری Tor نصب نشده است.');
  } else if (tor && tor.status === 'error') {
    observedFacts.push(`Tor با خطا متوقف شد: ${tor.error || 'نامشخص'}`);
    hypotheses.push('در شبکه‌های ایران، Tor بدون Bridge/obfs4 یا Snowflake معمولاً در مراحل اولیه Bootstrap گیر می‌کند.');
  }
  if (sidecars && typeof sidecars.psiphonBin === 'function' && !sidecars.psiphonBin()) {
    observedFacts.push('باینری Psiphon نصب نشده است.');
  }

  // DNS config sanity
  if (settings.remoteDns === '1.1.1.1' && settings.dnsLeakProtection === false) {
    hypotheses.push('غیرفعال بودن محافظت نشت DNS می‌تواند باعث اختلال یا افشای نام دامنه‌ها شود.');
  }

  if (!recommendations.length) {
    recommendations.push({
      id: 'run-autopilot',
      action: 'run_autopilot',
      requiresConfirmation: false,
      titleFa: 'اجرای AutoPilot هوشمند (ACE)',
      reasonFa: 'اجازه دهید سایه‌بان استراتژی‌های در دسترس را ارزیابی و عبور واقعی دیتا را تأیید کند.',
    });
  }

  return {
    ok: true,
    engine: 'sayeban-deterministic-doctor-v3',
    observedFacts,
    hypotheses,
    recommendations,
    summaryFa: observedFacts.length
      ? `${observedFacts.length} مشاهده واقعی و ${hypotheses.length} فرضیه فنی ثبت شد.`
      : 'داده کافی برای تحلیل در دسترس نیست؛ ابتدا یک اسکن شبکه اجرا کنید.',
    generatedAt: Date.now(),
  };
}

module.exports = { analyzeWithNetworkDoctor };
