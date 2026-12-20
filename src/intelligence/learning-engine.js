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
    } = {},
  ) {
    const now = Date.now();
    const rec = this._decay(this._ensure(networkId, strategyId), now);
    const updateEwma = (prev, val, round = false) => {
      const next = Number.isFinite(prev) ? prev * (1 - this.ewmaAlpha) + val * this.ewmaAlpha : val;
      return round ? Math.round(next) : Number(next.toFixed(2));
    };

    if (ok) {
      rec.successes += 1;
      rec.consecutiveFails = 0;
      rec.cooldownUntil = 0;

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

      // Derive stability from explicit input, or from empirical success rate blended with measured loss/jitter.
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
          ? rec.stabilityScore * (1 - this.ewmaAlpha) + obsStability * this.ewmaAlpha
          : obsStability).toFixed(4),
      );
      addComponent(rec.stabilityScore, 0.12);

      const quality = totalWeight > 0
        ? Math.max(0.1, Math.min(1, weightedSum / totalWeight))
        : empiricalRate;
      rec.ewmaScore = Number((rec.ewmaScore * (1 - this.ewmaAlpha) + quality * this.ewmaAlpha).toFixed(4));
    } else {
      rec.failures += 1;
      rec.consecutiveFails += 1;
      if (Number.isFinite(packetLossPct) && packetLossPct >= 0) {
        const lossObs = Math.max(0, Math.min(100, packetLossPct));
        rec.ewmaLossPct = updateEwma(rec.ewmaLossPct, lossObs, false);
      }
      const prevStab = Number.isFinite(rec.stabilityScore) ? rec.stabilityScore : (rec.successes / (rec.successes + rec.failures));
      rec.stabilityScore = Number((prevStab * (1 - this.ewmaAlpha)).toFixed(4));
      rec.ewmaScore = Number((rec.ewmaScore * (1 - this.ewmaAlpha)).toFixed(4));
      if (rec.consecutiveFails >= 2) {
        rec.cooldownUntil = now + Math.min(15 * 60000, 60000 * (2 ** (rec.consecutiveFails - 2)));
      }
    }
    rec.lastUpdated = now;
    return { ...rec };
  }

  /**
   * Ranks candidate strategy IDs for the given network context.
   * Uses Beta Thompson Sampling (when deterministic=false) + EWMA quality
   * (latency/jitter/loss/throughput/stability) + recommendation boost + cooldown penalty.
   */
  rankStrategies(networkId, candidates = [], { recommended = [], deterministic = false, sampler = sampleBeta } = {}) {
    const now = Date.now();
    const recSet = new Set(recommended || []);
    return candidates.map((s) => {
      const id = typeof s === 'string' ? s : s.id;
      const st = this._decay({ ...this._ensure(networkId, id) }, now);
      const meanRate = st.successes / (st.successes + st.failures);
      const sampled = deterministic ? meanRate : sampler(st.successes, st.failures);
      const inCooldown = Boolean(st.cooldownUntil && st.cooldownUntil > now);
      const recBoost = recSet.has(id) ? 0.18 : 0;
      const costPenalty = typeof s === 'object' && Number.isFinite(s.estimatedCost) ? s.estimatedCost * 0.15 : 0;
      const finalScore = (sampled * 0.5 + st.ewmaScore * 0.5 + recBoost - costPenalty) * (inCooldown ? 0.25 : 1);
      return {
        id,
        score: Number(finalScore.toFixed(4)),
        sampledRate: Number(sampled.toFixed(4)),
        successRate: Number(meanRate.toFixed(3)),
        ewmaScore: st.ewmaScore,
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

module.exports = { LearningEngine, sampleBeta };
