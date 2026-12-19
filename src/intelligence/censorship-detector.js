'use strict';

/**
 * Multi-evidence Censorship & Restriction Classifier.
 * Rule: Never claims definitive censorship from a single signal alone.
 * Confidence is calculated from number, quality, and independence of observations.
 */
function classifyRestrictions(fingerprint = {}) {
  const probes = fingerprint.probes || {};
  const findings = [];

  const dns = probes.dns;
  const tcpCf = probes.tcpCloudflare;
  const tcpG = probes.tcpGoogle;
  const udp = probes.udpDns;
  const tlsCf = probes.tlsCloudflare;
  const tlsYt = probes.tlsYoutube;

  const tcpOkCount = [tcpCf, tcpG].filter((p) => p && p.ok).length;
  const tcpFailCount = [tcpCf, tcpG].filter((p) => p && p.ok === false).length;

  // DNS interference vs failure
  if (dns && dns.signals && dns.signals.possibleSinkhole) {
    const independentConfirm = Boolean(dns.resolvers && dns.resolvers.some((r) => r.ok));
    findings.push({
      classification: 'dns_interference',
      confidence: independentConfirm ? 0.88 : 0.62,
      evidence: [
        'پاسخ DNS سیستم به آدرس sinkhole/مسدودسازی شبیه است.',
        ...(independentConfirm ? ['Resolverهای مستقل خارجی پاسخ معتبر متفاوتی دادند.'] : ['شاهد مستقل دوم موجود نیست.']),
      ],
      recommendedStrategies: ['dpi_unblocker', 'proxy', 'warp', 'tor'],
    });
  } else if (dns && dns.signals && dns.signals.resolverMismatch) {
    findings.push({
      classification: 'dns_interference',
      confidence: 0.45,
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

  // TCP / Upstream / International loss
  if (tcpFailCount >= 2 && !(dns && dns.system && dns.system.ok)) {
    findings.push({
      classification: 'upstream_outage',
      confidence: 0.68,
      evidence: ['هر دو تست TCP مستقل و DNS همزمان شکست خوردند (احتمال قطعی اینترنت یا شبکه بالادستی).'],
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
      confidence: 0.52,
      evidence: ['یکی از IPهای هدف TCP پاسخ نداد در حالی که مقصد مستقل دیگری در دسترس بود.'],
      recommendedStrategies: ['proxy', 'warp', 'tor'],
    });
  }

  // SNI / TLS interference & TCP Reset (require TCP ok first!)
  const rstSignals = [tlsCf, tlsYt].filter((p) => p && !p.ok && p.stage === 'tcp_reset');
  const tlsFailSignals = [tlsCf, tlsYt].filter((p) => p && !p.ok);
  if (tcpOkCount >= 1 && rstSignals.length >= 1) {
    findings.push({
      classification: 'tcp_reset',
      confidence: rstSignals.length >= 2 ? 0.84 : 0.56,
      evidence: [
        'اتصال TCP برقرار بود اما در مرحله TLS با ECONNRESET قطع شد.',
        rstSignals.length >= 2 ? 'تکرار RST در بیش از یک مقصد مستقل.' : 'تکرار فقط در یک مقصد (نیاز به بررسی بیشتر).',
      ],
      recommendedStrategies: ['dpi_unblocker', 'proxy', 'psiphon', 'tor'],
    });
  }
  if (tlsYt && !tlsYt.ok && tlsCf && tlsCf.ok) {
    findings.push({
      classification: 'sni_interference',
      confidence: 0.78,
      evidence: [
        'TLS به Cloudflare موفق بود اما Handshake به YouTube ناموفق شد (تفاوت بر اساس SNI).',
      ],
      recommendedStrategies: ['dpi_unblocker', 'proxy', 'warp', 'psiphon'],
    });
  } else if (tlsFailSignals.length >= 2 && tcpOkCount >= 1) {
    findings.push({
      classification: 'tls_interference',
      confidence: 0.76,
      evidence: ['TLS Handshake روی بیش از یک مقصد مستقل ناموفق بود در حالی که TCP باز است.'],
      recommendedStrategies: ['dpi_unblocker', 'proxy', 'psiphon', 'snowflake'],
    });
  }

  // UDP Blocking (compare UDP against TCP)
  if (udp && !udp.ok && tcpOkCount >= 1) {
    findings.push({
      classification: 'udp_blocking',
      confidence: 0.7,
      evidence: ['پروب UDP/53 پاسخ نداد در حالی که TCP/443 برقرار است (ممکن است WARP/QUIC محدود باشد).'],
      recommendedStrategies: ['proxy', 'dpi_unblocker', 'psiphon', 'tor'],
    });
  }

  // IPv6 awareness
  if (fingerprint.ipv4Available && !fingerprint.ipv6Available) {
    findings.push({
      classification: 'ipv6_failure',
      confidence: 0.35,
      evidence: ['شبکه فعلی فقط دارای IPv4 است (استفاده از استراتژی ipv4_only پیشنهاد می‌شود).'],
      recommendedStrategies: ['proxy', 'dpi_unblocker'],
    });
  }

  if (!findings.length) {
    return {
      classification: 'clean_or_inconclusive',
      confidence: 0.65,
      evidence: ['در تست‌های فعلی نشانه قوی از اختلال یا فیلترینگ دیده نشد.'],
      recommendedStrategies: ['proxy', 'dpi_unblocker', 'warp', 'direct'],
      findings: [],
      timestamp: Date.now(),
    };
  }

  findings.sort((a, b) => b.confidence - a.confidence);
  const top = findings[0];
  return {
    classification: top.classification,
    confidence: top.confidence,
    evidence: top.evidence,
    recommendedStrategies: top.recommendedStrategies,
    findings,
    timestamp: Date.now(),
  };
}

module.exports = { classifyRestrictions };
