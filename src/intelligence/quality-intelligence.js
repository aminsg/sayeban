'use strict';

/**
 * Sayeban 3.10 — Server Quality Scoring, Smart Server Groups,
 * Subscription Intelligence (Diffing), and Privacy Audit Summary.
 */

function clamp(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function gradeFromScore(score) {
  if (score >= 92) return 'A+';
  if (score >= 84) return 'A';
  if (score >= 74) return 'B';
  if (score >= 60) return 'C';
  if (score >= 40) return 'D';
  return 'F';
}

/**
 * Compute an honest 0-100 quality score for a server node using only real measured telemetry.
 * Unmeasured metrics are excluded from the denominator instead of inventing fake numbers.
 */
function computeNodeQualityScore(node = {}, telemetry = {}) {
  const t = { ...node, ...telemetry };
  const parts = [];
  const breakdown = {};

  const add = (key, norm01, weight) => {
    const c = clamp(norm01, 0, 1);
    breakdown[key] = Math.round(c * 100);
    parts.push({ norm: c, weight });
  };

  // Connection success rate (0..1)
  if (Number.isFinite(Number(t.successRate))) {
    add('successRate', Number(t.successRate), 0.24);
  } else if (Number.isFinite(Number(t.successes)) && Number.isFinite(Number(t.failures))) {
    const tot = Math.max(1, Number(t.successes) + Number(t.failures));
    add('successRate', Number(t.successes) / tot, 0.24);
  } else if (t.lastTestOk === true) {
    add('successRate', 0.9, 0.24);
  } else if (t.lastTestOk === false || t.status === 'dead') {
    add('successRate', 0.05, 0.24);
  }

  // Average latency (ms)
  const avgLat = Number(t.avgLatencyMs ?? t.pingMs ?? t.latencyMs);
  if (Number.isFinite(avgLat) && avgLat > 0) {
    add('latency', 1 - Math.min(avgLat, 1800) / 1800, 0.22);
  }

  // P95 latency (ms)
  const p95 = Number(t.p95LatencyMs);
  if (Number.isFinite(p95) && p95 > 0) {
    add('p95Latency', 1 - Math.min(p95, 2500) / 2500, 0.10);
  }

  // Jitter (ms)
  const jitter = Number(t.jitterMs);
  if (Number.isFinite(jitter) && jitter >= 0) {
    add('jitter', 1 - Math.min(jitter, 300) / 300, 0.12);
  }

  // Packet loss (%)
  const loss = Number(t.packetLossPct);
  if (Number.isFinite(loss) && loss >= 0) {
    add('packetLoss', 1 - Math.min(loss, 50) / 50, 0.12);
  }

  // Throughput (Mbps)
  const mbps = Number(t.throughputMbps ?? t.speedMbps);
  if (Number.isFinite(mbps) && mbps >= 0) {
    add('throughput', Math.log1p(mbps) / Math.log1p(60), 0.12);
  }

  // Stability over time (0..1)
  if (Number.isFinite(Number(t.stabilityScore))) {
    add('stability', Number(t.stabilityScore), 0.08);
  }

  // Reconnection penalty
  const reconnects = Math.max(0, Number(t.reconnectCount || 0));
  const penalty = Math.min(18, reconnects * 3);

  if (!parts.length) {
    return { score: null, grade: '—', measuredMetrics: 0, breakdown: {}, reconnectPenalty: 0 };
  }

  const wSum = parts.reduce((acc, p) => acc + p.weight, 0);
  const raw = (parts.reduce((acc, p) => acc + p.norm * p.weight, 0) / Math.max(1e-6, wSum)) * 100;
  const score = Math.round(clamp(raw - penalty, 0, 100));
  return {
    score,
    grade: gradeFromScore(score),
    measuredMetrics: parts.length,
    breakdown,
    reconnectPenalty: penalty,
  };
}

/**
 * Group nodes into smart dynamic buckets for fast selection across profiles, countries, and protocols.
 */
function buildSmartServerGroups(nodes = [], telemetryById = {}) {
  const safeNodes = Array.isArray(nodes) ? nodes.filter(Boolean) : [];
  const enriched = safeNodes.map((n) => {
    const tel = telemetryById[n.id] || {};
    const q = computeNodeQualityScore(n, tel);
    const lat = Number(tel.avgLatencyMs ?? n.pingMs ?? n.latencyMs);
    const jitter = Number(tel.jitterMs ?? n.jitterMs);
    const mbps = Number(tel.throughputMbps ?? n.speedMbps ?? n.throughputMbps);
    const nameL = String(n.name || '').toLowerCase();
    const tags = Array.isArray(n.tags) ? n.tags.map((x) => String(x).toLowerCase()) : [];
    return {
      id: n.id,
      name: n.name || n.host || n.id,
      protocol: String(n.protocol || 'unknown').toLowerCase(),
      country: String(n.country || '').toUpperCase() || 'XX',
      latencyMs: Number.isFinite(lat) && lat > 0 ? Math.round(lat) : null,
      jitterMs: Number.isFinite(jitter) && jitter >= 0 ? Math.round(jitter) : null,
      throughputMbps: Number.isFinite(mbps) && mbps >= 0 ? Number(mbps.toFixed(2)) : null,
      qualityScore: q.score,
      grade: q.grade,
      quarantine: Boolean(n.quarantine),
      isAiTagged: tags.includes('ai') || /ai|gpt|gemini|claude|openai/.test(nameL),
      isStreamTagged: tags.includes('streaming') || /stream|netflix|youtube|4k/.test(nameL),
    };
  });

  const active = enriched.filter((e) => !e.quarantine);
  const byQuality = (a, b) => (b.qualityScore ?? -1) - (a.qualityScore ?? -1);
  const byLatency = (a, b) => (a.latencyMs ?? 1e9) - (b.latencyMs ?? 1e9);

  const byCountry = {};
  const byProtocol = {};
  for (const item of active) {
    if (!byCountry[item.country]) byCountry[item.country] = [];
    byCountry[item.country].push(item);
    if (!byProtocol[item.protocol]) byProtocol[item.protocol] = [];
    byProtocol[item.protocol].push(item);
  }
  Object.values(byCountry).forEach((arr) => arr.sort(byQuality));
  Object.values(byProtocol).forEach((arr) => arr.sort(byQuality));

  return {
    totalNodes: enriched.length,
    activeNodes: active.length,
    best: active.filter((e) => (e.qualityScore ?? 0) >= 60).sort(byQuality).slice(0, 10),
    gaming: active
      .filter((e) => e.latencyMs !== null && e.latencyMs <= 160 && (e.jitterMs === null || e.jitterMs <= 35))
      .sort((a, b) => ((a.latencyMs ?? 999) + (a.jitterMs ?? 10) * 2) - ((b.latencyMs ?? 999) + (b.jitterMs ?? 10) * 2))
      .slice(0, 10),
    streaming: active
      .filter((e) => e.isStreamTagged || (e.throughputMbps !== null && e.throughputMbps >= 8) || (e.qualityScore ?? 0) >= 75)
      .sort((a, b) => (b.throughputMbps ?? (b.qualityScore ?? 0)) - (a.throughputMbps ?? (a.qualityScore ?? 0)))
      .slice(0, 10),
    ai: active
      .filter((e) => e.isAiTagged || (e.country !== 'IR' && e.country !== 'RU' && e.country !== 'CN' && (e.qualityScore ?? 0) >= 65))
      .sort(byQuality)
      .slice(0, 10),
    lowPing: active.filter((e) => e.latencyMs !== null).sort(byLatency).slice(0, 10),
    stable: active.filter((e) => (e.qualityScore ?? 0) >= 70).sort(byQuality).slice(0, 10),
    byCountry,
    byProtocol,
  };
}

function nodeFingerprintKey(n = {}) {
  return String(
    n.key
    || `${String(n.protocol || '').toLowerCase()}:${String(n.host || n.server || '').toLowerCase()}:${Number(n.port || 0)}:${String(n.sni || '')}`,
  );
}

/**
 * Subscription Intelligence — compare previous snapshot vs updated subscription nodes.
 */
function diffSubscriptionNodes(prevNodes = [], nextNodes = []) {
  const prevMap = new Map();
  for (const n of (Array.isArray(prevNodes) ? prevNodes : [])) {
    if (!n) continue;
    prevMap.set(nodeFingerprintKey(n), n);
  }
  const nextMap = new Map();
  for (const n of (Array.isArray(nextNodes) ? nextNodes : [])) {
    if (!n) continue;
    nextMap.set(nodeFingerprintKey(n), n);
  }

  const added = [];
  const changed = [];
  const removed = [];
  let unchangedCount = 0;

  for (const [key, n] of nextMap.entries()) {
    if (!prevMap.has(key)) {
      added.push({ key, name: n.name || n.host || key, protocol: n.protocol || '', host: n.host || n.server || '', port: Number(n.port || 0) });
    } else {
      const old = prevMap.get(key);
      const diffs = [];
      if (String(old.name || '') !== String(n.name || '')) diffs.push('name');
      if (String(old.sni || '') !== String(n.sni || '')) diffs.push('sni');
      if (String(old.transport || old.network || '') !== String(n.transport || n.network || '')) diffs.push('transport');
      if (String(old.raw || old.rawUri || '') !== String(n.raw || n.rawUri || '') && !diffs.length) diffs.push('params');
      if (diffs.length) {
        changed.push({ key, name: n.name || old.name || key, fields: diffs });
      } else {
        unchangedCount += 1;
      }
    }
  }

  for (const [key, old] of prevMap.entries()) {
    if (!nextMap.has(key)) {
      removed.push({ key, name: old.name || old.host || key, protocol: old.protocol || '', host: old.host || old.server || '', port: Number(old.port || 0) });
    }
  }

  const worthTryingCount = added.filter((x) => /^(vless|trojan|hy2|hysteria2|tuic|vmess)$/i.test(String(x.protocol || ''))).length;
  return {
    added,
    removed,
    changed,
    unchangedCount,
    worthTryingCount,
    summaryFa: `اشتراک بررسی شد: ${added.length} جدید (${worthTryingCount} پرپتانسیل)، ${changed.length} تغییریافته، ${removed.length} حذف‌شده، ${unchangedCount} بدون تغییر.`,
    summaryEn: `Subscription diff: ${added.length} added (${worthTryingCount} recommended), ${changed.length} changed, ${removed.length} removed, ${unchangedCount} unchanged.`,
  };
}

/**
 * Privacy Dashboard transparency inventory — shows exactly what is stored locally and allows opt-out.
 */
function buildPrivacyAuditSummary(settings = {}, counts = {}) {
  const s = settings || {};
  const items = [
    {
      id: 'network_fingerprint',
      labelFa: 'اثرانگشت محلی شبکه (Network Fingerprint)',
      labelEn: 'Local Network Fingerprint',
      storedLocally: true,
      sharedExternally: false,
      enabled: s.privacyCollectFingerprint !== false,
      count: Number(counts.fingerprints || (s.aceLearningStats ? Object.keys(s.aceLearningStats).length : 0)),
    },
    {
      id: 'learning_priors',
      labelFa: 'یادگیری چندسطحی محلی (ISP / ASN / نوع شبکه)',
      labelEn: 'Local Multi-Level Learning Priors',
      storedLocally: true,
      sharedExternally: false,
      enabled: s.aceAllowHierarchicalPriors !== false,
      count: Number(counts.learningContexts || 0),
    },
    {
      id: 'blackbox_logs',
      labelFa: 'جعبه سیاه تشخیصی (Network Black Box)',
      labelEn: 'Diagnostic Event Ledger (Black Box)',
      storedLocally: true,
      sharedExternally: false,
      enabled: s.privacyStoreBlackBox !== false,
      count: Number(counts.blackBoxEvents || 0),
    },
    {
      id: 'traffic_monitor',
      labelFa: 'پایشگر زنده ترافیک (Traffic Monitor)',
      labelEn: 'Live Traffic Monitor History',
      storedLocally: true,
      sharedExternally: false,
      enabled: Boolean(s.trafficMonitorEnabled),
      count: Number(counts.trafficFlows || 0),
    },
    {
      id: 'cloud_sync',
      labelFa: 'همگام‌سازی ابری رمزنگاری‌شده (E2E)',
      labelEn: 'E2E Encrypted Cloud Sync',
      storedLocally: true,
      sharedExternally: Boolean(s.syncEnabled),
      enabled: Boolean(s.syncEnabled),
      count: Number(counts.syncProfiles || 0),
    },
  ];
  return {
    localOnlyByDefault: true,
    telemetryUploaded: false,
    items,
  };
}

module.exports = {
  computeNodeQualityScore,
  buildSmartServerGroups,
  diffSubscriptionNodes,
  buildPrivacyAuditSummary,
  gradeFromScore,
};
