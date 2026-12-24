'use strict';

/**
 * Contextual Multi-Armed Bandit Learning Engine.
 * Tracks per-(networkId, strategyId) performance using EWMA + Beta Thompson Sampling
 * across latency, jitter, packet loss, throughput, and stability with temporal decay
 * and repeated-failure cooldown so dead strategies are never pinned.
 */

function sampleGamma(shape) {
  if (shape < 1) {
    return sampleGamma(1 + shape) * (Math.random() ** (1 / shape));
  }
  const d = shape - (1 / 3);
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x;
    let v;
    do {
      const u1 = Math.max(1e-12, Math.random());
      const u2 = Math.random();
      x = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      v = (1 + c * x) ** 3;
    } while (v <= 0);
    const u = Math.random();
    if (u < 1 - 0.0331 * (x ** 4)) return d * v;
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

function sampleBeta(alpha, beta) {
  const a = Math.max(0.1, alpha);
  const b = Math.max(0.1, beta);
  const x = sampleGamma(a);
  const y = sampleGamma(b);
  return x / Math.max(1e-12, x + y);
}

function clamp01(value, fallback = 0.5) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, n));
}

/**
 * Usage profiles for Profile-Aware AutoPilot ranking.
 * Weights sum to 1.0 across latency, jitter, packetLoss, throughput, stability.
 */
const USAGE_PROFILES = {
  balanced: {
    id: 'balanced',
    labelFa: 'متعادل',
    labelEn: 'Balanced',
    weights: { latency: 0.34, jitter: 0.14, loss: 0.16, throughput: 0.24, stability: 0.12 },
    batteryPenalty: 0.04,
  },
  gaming: {
    id: 'gaming',
    labelFa: 'بازی (پینگ و جیتر کم)',
    labelEn: 'Gaming',
    weights: { latency: 0.42, jitter: 0.28, loss: 0.20, throughput: 0.02, stability: 0.08 },
    batteryPenalty: 0.02,
  },
  streaming: {
    id: 'streaming',
    labelFa: 'استریم و ویدیو',
    labelEn: 'Streaming',
    weights: { latency: 0.12, jitter: 0.10, loss: 0.12, throughput: 0.46, stability: 0.20 },
    batteryPenalty: 0.04,
  },
  download: {
    id: 'download',
    labelFa: 'دانلود پرسرعت',
    labelEn: 'Download',
    weights: { latency: 0.08, jitter: 0.04, loss: 0.10, throughput: 0.64, stability: 0.14 },
    batteryPenalty: 0.02,
  },
  browsing: {
    id: 'browsing',
    labelFa: 'وب‌گردی سریع',
    labelEn: 'Browsing',
    weights: { latency: 0.46, jitter: 0.12, loss: 0.12, throughput: 0.14, stability: 0.16 },
    batteryPenalty: 0.08,
  },
  voip: {
    id: 'voip',
    labelFa: 'تماس صوتی و تصویری (VoIP)',
    labelEn: 'VoIP',
    weights: { latency: 0.28, jitter: 0.30, loss: 0.28, throughput: 0.04, stability: 0.10 },
    batteryPenalty: 0.06,
  },
  ai_dev: {
    id: 'ai_dev',
    labelFa: 'هوش مصنوعی و برنامه‌نویسی',
    labelEn: 'AI & Development',
    weights: { latency: 0.26, jitter: 0.12, loss: 0.18, throughput: 0.14, stability: 0.30 },
    batteryPenalty: 0.04,
  },
};

function computeProfileQuality(st, profileId = 'balanced') {
  const prof = USAGE_PROFILES[profileId] || USAGE_PROFILES.balanced;
  const w = prof.weights;
  let sum = 0;
  let totalW = 0;
  const add = (norm, wt) => {
    if (!Number.isFinite(norm) || wt <= 0) return;
    sum += clamp01(norm, 0.5) * wt;
    totalW += wt;
  };
  if (Number.isFinite(st.ewmaLatencyMs) && st.ewmaLatencyMs > 0) add(1 - st.ewmaLatencyMs / 2500, w.latency);
  if (Number.isFinite(st.ewmaJitterMs) && st.ewmaJitterMs >= 0) add(1 - st.ewmaJitterMs / 350, w.jitter);
  if (Number.isFinite(st.ewmaLossPct) && st.ewmaLossPct >= 0) add(1 - st.ewmaLossPct / 100, w.loss);
  if (Number.isFinite(st.ewmaThroughputMbps) && st.ewmaThroughputMbps >= 0) add(Math.log1p(st.ewmaThroughputMbps) / Math.log1p(50), w.throughput);
  if (Number.isFinite(st.stabilityScore)) add(st.stabilityScore, w.stability);
  if (totalW <= 0) return st.ewmaScore;
  return Number(Math.max(0.05, Math.min(1, sum / totalW)).toFixed(4));
}

function buildHierarchyKeys(networkId, ctx = {}) {
  const keys = [];
  const primary = String(networkId || 'global');
  keys.push({ key: primary, weight: 1.0, level: 'network' });
  if (ctx.isp) keys.push({ key: `isp:${String(ctx.isp).toLowerCase().trim()}`, weight: 0.35, level: 'isp' });
  if (ctx.asn) keys.push({ key: `asn:${String(ctx.asn).toUpperCase().trim()}`, weight: 0.3, level: 'asn' });
  if (ctx.netType) keys.push({ key: `type:${String(ctx.netType).toLowerCase().trim()}`, weight: 0.2, level: 'netType' });
  if (primary !== 'global') keys.push({ key: 'global', weight: 0.12, level: 'global' });
  return keys;
}

class LearningEngine {
  constructor(initialStats = {}) {
    this.stats = initialStats && typeof initialStats === 'object' ? { ...initialStats } : {};
    this.ewmaAlpha = 0.35;
    this.halfLifeMs = 48 * 3600 * 1000;
  }

  _ensure(networkId, strategyId) {
    const net = String(networkId || 'global');
    if (!this.stats[net]) this.stats[net] = {};
    if (!this.stats[net][strategyId]) {
      this.stats[net][strategyId] = {
        successes: 1,
        failures: 1,
        ewmaScore: 0.5,
        ewmaLatencyMs: null,
        ewmaJitterMs: null,
        ewmaLossPct: null,
        ewmaThroughputMbps: null,
        stabilityScore: null,
        consecutiveFails: 0,
        cooldownUntil: 0,
        lastUpdated: Date.now(),
      };
    } else {
      const rec = this.stats[net][strategyId];
      if (!Number.isFinite(rec.ewmaLatencyMs)) rec.ewmaLatencyMs = null;
      if (!Number.isFinite(rec.ewmaJitterMs)) rec.ewmaJitterMs = null;
      if (!Number.isFinite(rec.ewmaLossPct)) rec.ewmaLossPct = null;
      if (!Number.isFinite(rec.ewmaThroughputMbps)) rec.ewmaThroughputMbps = null;
      if (!Number.isFinite(rec.stabilityScore)) rec.stabilityScore = null;
    }
    return this.stats[net][strategyId];
  }

  _decay(rec, now = Date.now()) {
    const elapsed = Math.max(0, now - (rec.lastUpdated || now));
    if (elapsed < 60000) return rec;
    const factor = 0.5 ** (elapsed / this.halfLifeMs);
    rec.successes = Math.max(1, 1 + (rec.successes - 1) * factor);
    rec.failures = Math.max(1, 1 + (rec.failures - 1) * factor);
    if (Number.isFinite(rec.stabilityScore)) {
      rec.stabilityScore = Number((0.5 + (rec.stabilityScore - 0.5) * factor).toFixed(4));
    }
    return rec;
  }

  _applyOutcomeToBucket(bucketKey, strategyId, outcome, now, mirror = false) {
    const rec = this._decay(this._ensure(bucketKey, strategyId), now);
    const alpha = mirror ? this.ewmaAlpha * 0.45 : this.ewmaAlpha;
    const { ok, latencyMs, jitterMs, packetLossPct, throughputMbps, throughputScore, stability } = outcome;
    const updateEwma = (prev, val, round = false) => {
      const next = Number.isFinite(prev) ? prev * (1 - alpha) + val * alpha : val;
      return round ? Math.round(next) : Number(next.toFixed(2));
    };

    if (ok) {
      rec.successes += mirror ? 0.45 : 1;
      if (!mirror) {
        rec.consecutiveFails = 0;
        rec.cooldownUntil = 0;
      }

      let weightedSum = 0;
      let totalWeight = 0;
      const addComponent = (norm, weight) => {
        weightedSum += norm * weight;
        totalWeight += weight;
      };

      if (Number.isFinite(latencyMs) && latencyMs > 0) {
        rec.ewmaLatencyMs = updateEwma(rec.ewmaLatencyMs, latencyMs, true);
        addComponent(clamp01(1 - (latencyMs / 2500), 0.5), 0.34);
      }
      if (Number.isFinite(jitterMs) && jitterMs >= 0) {
        rec.ewmaJitterMs = updateEwma(rec.ewmaJitterMs, jitterMs, true);
        addComponent(clamp01(1 - (jitterMs / 350), 0.5), 0.14);
      }
      if (Number.isFinite(packetLossPct) && packetLossPct >= 0) {
        const lossClamped = Math.max(0, Math.min(100, packetLossPct));
        rec.ewmaLossPct = updateEwma(rec.ewmaLossPct, lossClamped, false);
        addComponent(clamp01(1 - (lossClamped / 100), 0.5), 0.16);
      }
      if (Number.isFinite(throughputMbps) && throughputMbps >= 0) {
        rec.ewmaThroughputMbps = updateEwma(rec.ewmaThroughputMbps, throughputMbps, false);
        addComponent(clamp01(Math.log1p(throughputMbps) / Math.log1p(50), 0.5), 0.24);
      } else if (Number.isFinite(throughputScore)) {
        addComponent(clamp01(throughputScore, 0.5), 0.24);
      }

      const empiricalRate = rec.successes / (rec.successes + rec.failures);
      let obsStability = empiricalRate;
      if (Number.isFinite(stability)) {
        obsStability = clamp01(stability, empiricalRate);
      } else {
        const stabParts = [empiricalRate];
        if (Number.isFinite(packetLossPct) && packetLossPct >= 0) {
          stabParts.push(clamp01(1 - (Math.max(0, Math.min(100, packetLossPct)) / 100), empiricalRate));
        }
        if (Number.isFinite(jitterMs) && jitterMs >= 0) {
          stabParts.push(clamp01(1 - (jitterMs / 350), empiricalRate));
        }
        obsStability = stabParts.reduce((a, b) => a + b, 0) / stabParts.length;
      }
      rec.stabilityScore = Number(
        (Number.isFinite(rec.stabilityScore)
          ? rec.stabilityScore * (1 - alpha) + obsStability * alpha
          : obsStability).toFixed(4),
      );
      addComponent(rec.stabilityScore, 0.12);

      const quality = totalWeight > 0
        ? Math.max(0.1, Math.min(1, weightedSum / totalWeight))
        : empiricalRate;
      rec.ewmaScore = Number((rec.ewmaScore * (1 - alpha) + quality * alpha).toFixed(4));
    } else {
      rec.failures += mirror ? 0.45 : 1;
      if (!mirror) rec.consecutiveFails += 1;
      if (Number.isFinite(packetLossPct) && packetLossPct >= 0) {
        const lossObs = Math.max(0, Math.min(100, packetLossPct));
        rec.ewmaLossPct = updateEwma(rec.ewmaLossPct, lossObs, false);
      }
      const prevStab = Number.isFinite(rec.stabilityScore) ? rec.stabilityScore : (rec.successes / (rec.successes + rec.failures));
      rec.stabilityScore = Number((prevStab * (1 - alpha)).toFixed(4));
      rec.ewmaScore = Number((rec.ewmaScore * (1 - alpha)).toFixed(4));
      if (!mirror && rec.consecutiveFails >= 2) {
        rec.cooldownUntil = now + Math.min(15 * 60000, 60000 * (2 ** (rec.consecutiveFails - 2)));
      }
    }
    rec.lastUpdated = now;
    return rec;
  }

  recordOutcome(
    networkId,
    strategyId,
    {
      ok,
      latencyMs = null,
      jitterMs = null,
      packetLossPct = null,
      throughputMbps = null,
      throughputScore = null,
      stability = null,
      isp = null,
      asn = null,
      netType = null,
      shareToHierarchy = false,
    } = {},
  ) {
    const now = Date.now();
    const outcome = { ok, latencyMs, jitterMs, packetLossPct, throughputMbps, throughputScore, stability };
    const primaryRec = this._applyOutcomeToBucket(networkId, strategyId, outcome, now, false);
    if (shareToHierarchy) {
      for (const h of buildHierarchyKeys(networkId, { isp, asn, netType })) {
        if (h.level === 'network') continue;
        this._applyOutcomeToBucket(h.key, strategyId, outcome, now, true);
      }
    }
    return { ...primaryRec };
  }

  /**
   * Look up blended hierarchical prior score from ISP/ASN/networkType/global buckets
   * when the current network has little or no local history (cold-start intelligence).
   */
  getHierarchicalPrior(networkId, strategyId, ctx = {}) {
    const now = Date.now();
    let weighted = 0;
    let totalW = 0;
    const sources = [];
    for (const h of buildHierarchyKeys(networkId, ctx)) {
      if (h.level === 'network') continue;
      const bucket = this.stats[h.key] && this.stats[h.key][strategyId];
      if (!bucket) continue;
      const obs = Math.max(0, (bucket.successes - 1) + (bucket.failures - 1));
      if (obs < 0.25) continue;
      const st = this._decay({ ...bucket }, now);
      const rate = st.successes / (st.successes + st.failures);
      const score = rate * 0.5 + st.ewmaScore * 0.5;
      weighted += score * h.weight;
      totalW += h.weight;
      sources.push(h.level);
    }
    return totalW > 0 ? { priorScore: Number((weighted / totalW).toFixed(4)), sources } : { priorScore: null, sources: [] };
  }

  /**
   * Ranks candidate strategy IDs for the given network context.
   * Uses Beta Thompson Sampling (when deterministic=false) + profile-weighted EWMA quality
   * + hierarchical cold-start priors + recommendation boost + battery/cost penalty + cooldown.
   */
  rankStrategies(
    networkId,
    candidates = [],
    {
      recommended = [],
      deterministic = false,
      sampler = sampleBeta,
      usageProfile = 'balanced',
      networkContext = {},
      allowHierarchicalPriors = true,
      preferLowPower = false,
    } = {},
  ) {
    const now = Date.now();
    const recSet = new Set(recommended || []);
    const profileObj = USAGE_PROFILES[usageProfile] || USAGE_PROFILES.balanced;
    return candidates.map((s) => {
      const id = typeof s === 'string' ? s : s.id;
      const st = this._decay({ ...this._ensure(networkId, id) }, now);
      const localObs = Math.max(0, (st.successes - 1) + (st.failures - 1));
      const meanRate = st.successes / (st.successes + st.failures);
      const sampled = deterministic ? meanRate : sampler(st.successes, st.failures);
      const profileQuality = computeProfileQuality(st, profileObj.id);
      const prior = (allowHierarchicalPriors && localObs < 2)
        ? this.getHierarchicalPrior(networkId, id, networkContext)
        : { priorScore: null, sources: [] };
      const inCooldown = Boolean(st.cooldownUntil && st.cooldownUntil > now);
      const recBoost = recSet.has(id) ? 0.18 : 0;
      const baseCostWeight = preferLowPower ? Math.max(0.18, profileObj.batteryPenalty * 2) : 0.15;
      const costPenalty = typeof s === 'object' && Number.isFinite(s.estimatedCost) ? s.estimatedCost * baseCostWeight : 0;
      const baseScore = sampled * 0.45 + profileQuality * 0.55;
      const blended = prior.priorScore !== null
        ? baseScore * 0.72 + prior.priorScore * 0.28
        : baseScore;
      const finalScore = (blended + recBoost - costPenalty) * (inCooldown ? 0.25 : 1);
      return {
        id,
        score: Number(finalScore.toFixed(4)),
        sampledRate: Number(sampled.toFixed(4)),
        successRate: Number(meanRate.toFixed(3)),
        ewmaScore: st.ewmaScore,
        profileScore: profileQuality,
        usageProfile: profileObj.id,
        priorSources: prior.sources,
        ewmaLatencyMs: st.ewmaLatencyMs,
        ewmaJitterMs: st.ewmaJitterMs,
        ewmaLossPct: st.ewmaLossPct,
        ewmaThroughputMbps: st.ewmaThroughputMbps,
        stabilityScore: st.stabilityScore,
        consecutiveFails: st.consecutiveFails,
        inCooldown,
        recommended: recSet.has(id),
        usedThompsonSampling: !deterministic,
      };
    }).sort((a, b) => b.score - a.score);
  }

  exportStats() {
    return this.stats;
  }
}

module.exports = { LearningEngine, sampleBeta, USAGE_PROFILES, computeProfileQuality };
