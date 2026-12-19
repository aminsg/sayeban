'use strict';

/**
 * Contextual Multi-Armed Bandit Learning Engine.
 * Tracks per-(networkId, strategyId) performance using EWMA + Beta Thompson Sampling
 * with temporal decay and repeated-failure cooldown so dead strategies are never pinned.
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
        ewmaLatencyMs: 300,
        consecutiveFails: 0,
        cooldownUntil: 0,
        lastUpdated: Date.now(),
      };
    }
    return this.stats[net][strategyId];
  }

  _decay(rec, now = Date.now()) {
    const elapsed = Math.max(0, now - (rec.lastUpdated || now));
    if (elapsed < 60000) return rec;
    const factor = 0.5 ** (elapsed / this.halfLifeMs);
    rec.successes = Math.max(1, 1 + (rec.successes - 1) * factor);
    rec.failures = Math.max(1, 1 + (rec.failures - 1) * factor);
    return rec;
  }

  recordOutcome(networkId, strategyId, { ok, latencyMs = null, throughputScore = 0.5 } = {}) {
    const now = Date.now();
    const rec = this._decay(this._ensure(networkId, strategyId), now);
    if (ok) {
      rec.successes += 1;
      rec.consecutiveFails = 0;
      rec.cooldownUntil = 0;
      const lat = Number.isFinite(latencyMs) && latencyMs > 0 ? latencyMs : 400;
      rec.ewmaLatencyMs = Math.round(rec.ewmaLatencyMs * (1 - this.ewmaAlpha) + lat * this.ewmaAlpha);
      const latBonus = Math.max(0, Math.min(1, 1 - (lat / 2500)));
      const quality = Math.max(0.1, Math.min(1, latBonus * 0.65 + throughputScore * 0.35));
      rec.ewmaScore = Number((rec.ewmaScore * (1 - this.ewmaAlpha) + quality * this.ewmaAlpha).toFixed(4));
    } else {
      rec.failures += 1;
      rec.consecutiveFails += 1;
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
   * Uses Thompson Sampling + EWMA + censorship recommendation boost + cooldown penalty.
   */
  rankStrategies(networkId, candidates = [], { recommended = [], deterministic = false } = {}) {
    const now = Date.now();
    const recSet = new Set(recommended || []);
    return candidates.map((s) => {
      const id = typeof s === 'string' ? s : s.id;
      const st = this._decay({ ...this._ensure(networkId, id) }, now);
      const meanRate = st.successes / (st.successes + st.failures);
      const sampled = deterministic ? meanRate : sampleBeta(st.successes, st.failures);
      const inCooldown = Boolean(st.cooldownUntil && st.cooldownUntil > now);
      const recBoost = recSet.has(id) ? 0.18 : 0;
      const costPenalty = typeof s === 'object' && Number.isFinite(s.estimatedCost) ? s.estimatedCost * 0.15 : 0;
      const finalScore = (sampled * 0.5 + st.ewmaScore * 0.5 + recBoost - costPenalty) * (inCooldown ? 0.25 : 1);
      return {
        id,
        score: Number(finalScore.toFixed(4)),
        successRate: Number(meanRate.toFixed(3)),
        ewmaScore: st.ewmaScore,
        ewmaLatencyMs: st.ewmaLatencyMs,
        consecutiveFails: st.consecutiveFails,
        inCooldown,
        recommended: recSet.has(id),
      };
    }).sort((a, b) => b.score - a.score);
  }

  exportStats() {
    return this.stats;
  }
}

module.exports = { LearningEngine };
