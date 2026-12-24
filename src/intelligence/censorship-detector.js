'use strict';

/**
 * Multi-evidence Censorship & Restriction Classifier.
 * Key rules:
 * - Never claims definitive SNI interference by comparing unrelated IPs alone.
 * - Prefers controlled same-IP SNI comparisons when available.
 * - Emits explicit `inconclusive` status when evidence is weak or incomplete.
 */
function classifyRestrictions(fingerprint = {}) {
  const probes = fingerprint.probes || {};
  const summary = fingerprint.summaryMetrics || {};
  const findings = [];

  const dns = probes.dns;
  const tcpCf = probes.tcpCloudflare;
  const tcpG = probes.tcpGoogle;
  const udp = probes.udpDns;
  const tlsCf = probes.tlsCloudflare;
  const tlsYt = probes.tlsYoutube;
  const sameIpSni = probes.sameIpSni;
  const quic = probes.quic;
  const mtu = probes.mtu;

  const hasAnyProbe = Boolean(dns || tcpCf || tcpG || udp || tlsCf || tlsYt || sameIpSni || quic || mtu);
  if (!hasAnyProbe) {
    return {
      classification: 'inconclusive',
      confidence: 0.2,
      evidence: ['تست فعالی در پروفایل سریع اجرا نشده است؛ برای طبقه‌بندی دقیق‌تر از اسکن عمیق (deep) استفاده کنید.'],
      recommendedStrategies: ['proxy', 'dpi_unblocker', 'warp'],
      findings: [],
      timestamp: Date.now(),
    };
  }

  const tcpOkCount = [tcpCf, tcpG].filter((p) => p && p.ok).length;
  const tcpFailCount = [tcpCf, tcpG].filter((p) => p && p.ok === false).length;

  // DNS interference vs failure
  if (dns && dns.signals && dns.signals.possibleSinkhole) {
    const independentConfirm = Boolean(dns.resolvers && dns.resolvers.some((r) => r.ok));
    findings.push({
      classification: 'dns_interference',
      confidence: independentConfirm ? 0.9 : 0.64,
      evidence: [
        'پاسخ DNS سیستم به آدرس sinkhole/مسدودسازی شبیه است.',
        ...(independentConfirm ? ['Resolverهای مستقل خارجی پاسخ معتبر متفاوتی دادند.'] : ['شاهد مستقل دوم موجود نیست.']),
      ],
      recommendedStrategies: ['dpi_unblocker', 'proxy', 'warp', 'tor'],
    });
  } else if (dns && dns.signals && dns.signals.resolverMismatch) {
    findings.push({
      classification: 'dns_interference',
      confidence: 0.44,
      evidence: ['تفاوت بین پاسخ DNS سیستم و Resolver مستقل مشاهده شد (ممکن است CDN/GeoDNS باشد).'],
      recommendedStrategies: ['dpi_unblocker', 'proxy'],
    });
  } else if (dns && dns.system && !dns.system.ok && tcpOkCount > 0) {
    findings.push({
      classification: 'dns_failure',
      confidence: 0.72,
      evidence: ['حل نام دامنه (DNS) ناموفق بود، اما ارتباط مستقیم TCP با IP برقرار است.'],
      recommendedStrategies: ['dpi_unblocker', 'proxy', 'warp'],
    });
  }

  // TCP / Upstream / Routing / International loss
  if (tcpFailCount >= 2 && !(dns && dns.system && dns.system.ok)) {
    findings.push({
      classification: 'upstream_outage',
      confidence: 0.7,
      evidence: ['هر دو تست TCP مستقل و DNS همزمان شکست خوردند (احتمال قطعی اینترنت یا شبکه بالادستی).'],
      recommendedStrategies: ['direct'],
    });
  } else if (tcpFailCount >= 2 && !fingerprint.gateway) {
    findings.push({
      classification: 'routing_failure',
      confidence: 0.75,
      evidence: ['مسیر پیش‌فرض (Gateway) شناسایی نشد و تمام اتصال‌های TCP ناموفق بودند.'],
      recommendedStrategies: ['direct'],
    });
  } else if (tcpFailCount >= 2) {
    findings.push({
      classification: 'international_loss',
      confidence: 0.74,
      evidence: ['دسترسی TCP به چند مقصد خارجی مستقل همزمان شکست خورد.'],
      recommendedStrategies: ['tor', 'snowflake', 'psiphon', 'dnstt'],
    });
  } else if (tcpFailCount === 1 && tcpOkCount >= 1) {
    findings.push({
      classification: 'ip_blocking',
      confidence: 0.54,
      evidence: ['یکی از IPهای هدف TCP پاسخ نداد در حالی که مقصد مستقل دیگری در دسترس بود.'],
      recommendedStrategies: ['proxy', 'warp', 'tor'],
    });
  }

  // TCP Reset during TLS
  const rstSignals = [tlsCf, tlsYt].filter((p) => p && !p.ok && p.stage === 'tcp_reset');
  const tlsFailSignals = [tlsCf, tlsYt].filter((p) => p && !p.ok);
  if (tcpOkCount >= 1 && rstSignals.length >= 1) {
    findings.push({
      classification: 'tcp_reset',
      confidence: rstSignals.length >= 2 ? 0.85 : 0.58,
      evidence: [
        'اتصال TCP برقرار بود اما در مرحله TLS با ECONNRESET قطع شد.',
        rstSignals.length >= 2 ? 'تکرار RST در بیش از یک مقصد مستقل.' : 'تکرار فقط در یک مقصد (نیاز به بررسی بیشتر).',
      ],
      recommendedStrategies: ['dpi_unblocker', 'proxy', 'psiphon', 'tor'],
    });
  }

  // SNI interference: REQUIRE controlled same-IP comparison for high confidence.
  // Comparing unrelated IPs (e.g., 1.1.1.1 vs YouTube) is downgraded to `inconclusive`!
  if (sameIpSni && sameIpSni.sameIpMismatch) {
    findings.push({
      classification: 'sni_interference',
      confidence: 0.88,
      evidence: [
        `روی همان IP (${sameIpSni.ip})، SNI کنترل (${sameIpSni.controlSni}) موفق بود ولی SNI هدف (${sameIpSni.testSni}) شکست خورد.`,
        'مقایسه کنترل‌شده هم‌IP نشانگر قوی مداخله مبتنی بر SNI است.',
      ],
      recommendedStrategies: ['dpi_unblocker', 'proxy', 'warp', 'psiphon'],
    });
  } else if (tlsYt && !tlsYt.ok && tlsCf && tlsCf.ok) {
    findings.push({
      classification: 'inconclusive',
      confidence: 0.42,
      evidence: [
        'TLS به Cloudflare موفق بود اما به YouTube (روی IP متفاوت) ناموفق شد.',
        'بدون مقایسه کنترل‌شده روی همان IP نمی‌توان مداخله SNI را از مسدودیت IP/مسیر تفکیک کرد.',
      ],
      recommendedStrategies: ['dpi_unblocker', 'proxy', 'warp'],
    });
  } else if (tlsFailSignals.length >= 2 && tcpOkCount >= 1) {
    findings.push({
      classification: 'tls_interference',
      confidence: 0.76,
      evidence: ['TLS Handshake روی بیش از یک مقصد مستقل ناموفق بود در حالی که TCP باز است.'],
      recommendedStrategies: ['dpi_unblocker', 'proxy', 'psiphon', 'snowflake'],
    });
  }

  // QUIC / HTTP3 blocking (compare UDP/443 against TCP/443 on same target)
  if (quic && quic.verdict === 'quic_filtered') {
    findings.push({
      classification: 'quic_blocking',
      confidence: 0.78,
      evidence: ['TCP/443 برقرار است اما UDP/443 (QUIC / Hysteria2 / HTTP3) روی همان مقصد فیلتر یا بی‌پاسخ بود.'],
      recommendedStrategies: ['proxy', 'dpi_unblocker', 'psiphon', 'tor'],
    });
  }

  // UDP Blocking (compare UDP/53 against TCP)
  if (udp && !udp.ok && tcpOkCount >= 1) {
    findings.push({
      classification: 'udp_blocking',
      confidence: 0.7,
      evidence: ['پروب UDP/53 پاسخ نداد در حالی که TCP/443 برقرار است (ممکن است WARP/QUIC محدود باشد).'],
      recommendedStrategies: ['proxy', 'dpi_unblocker', 'psiphon', 'tor'],
    });
  }

  // Throttling / high jitter or latency degradation
  if (tcpOkCount >= 1 && (Number(summary.avgLatencyMs) > 1200 || Number(summary.jitterMs) > 250)) {
    findings.push({
      classification: 'throttling',
      confidence: 0.52,
      evidence: [
        `تاخیر یا نوسان غیرعادی مشاهده شد (میانگین ${summary.avgLatencyMs || '—'}ms · Jitter ${summary.jitterMs || '—'}ms).`,
      ],
      recommendedStrategies: ['proxy', 'warp', 'dpi_unblocker'],
    });
  }

  // MTU / PMTU issue
  if (mtu && mtu.ok && Number.isFinite(mtu.suggestedMtu) && mtu.suggestedMtu < 1450) {
    findings.push({
      classification: 'mtu_issue',
      confidence: 0.66,
      evidence: [`بزرگ‌ترین MTU بدون Fragment برابر ${mtu.suggestedMtu} بایت بود (کمتر از استاندارد 1500).`],
      recommendedStrategies: ['proxy', 'warp'],
    });
  }

  // IPv6 awareness (informational)
  if (fingerprint.ipv4Available && !fingerprint.ipv6Available) {
    findings.push({
      classification: 'ipv6_failure',
      confidence: 0.3,
      evidence: ['شبکه فعلی فقط دارای IPv4 است (استفاده از استراتژی ipv4_only پیشنهاد می‌شود).'],
      recommendedStrategies: ['proxy', 'dpi_unblocker'],
    });
  }

  const presentProbes = [dns, tcpCf, tcpG, udp, tlsCf, tlsYt, sameIpSni, quic, mtu].filter(Boolean);
  const sampleCount = presentProbes.length;
  const minSamplesReached = sampleCount >= 2;
  const evidenceAgainst = [];
  if (tcpOkCount >= 1) evidenceAgainst.push('حداقل یک مقصد مستقل TCP/443 در دسترس است.');
  if (dns && dns.system && dns.system.ok && !(dns.signals && dns.signals.possibleSinkhole)) {
    evidenceAgainst.push('پاسخ DNS سیستم نشانه واضح sinkhole ندارد.');
  }
  if (quic && quic.verdict === 'quic_ok') {
    evidenceAgainst.push('پروب UDP/443 (QUIC) بدون مسدودیت پاسخ داد.');
  }
  if (sameIpSni && !sameIpSni.sameIpMismatch && sameIpSni.ok) {
    evidenceAgainst.push('تست هم‌IP برای SNI تفاوتی نشان نداد.');
  }

  if (!findings.length) {
    return {
      classification: 'clean_or_inconclusive',
      confidence: minSamplesReached ? 0.65 : 0.42,
      sampleCount,
      minSamplesReached,
      evidence: ['در تست‌های فعلی نشانه قوی از اختلال یا فیلترینگ دیده نشد.'],
      evidenceFor: [],
      evidenceAgainst,
      recommendedStrategies: ['proxy', 'dpi_unblocker', 'warp', 'direct'],
      findings: [],
      timestamp: Date.now(),
    };
  }

  findings.sort((a, b) => b.confidence - a.confidence);
  const top = findings[0];
  const calibratedConfidence = minSamplesReached
    ? top.confidence
    : Math.min(top.confidence, 0.55);

  return {
    classification: top.classification,
    confidence: Number(calibratedConfidence.toFixed(2)),
    rawConfidence: top.confidence,
    sampleCount,
    minSamplesReached,
    evidence: top.evidence,
    evidenceFor: top.evidence.slice(),
    evidenceAgainst,
    recommendedStrategies: top.recommendedStrategies,
    findings,
    timestamp: Date.now(),
  };
}

module.exports = { classifyRestrictions };
