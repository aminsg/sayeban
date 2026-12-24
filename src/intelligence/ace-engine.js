'use strict';

const { collectNetworkFingerprint, detectNetworkChange } = require('./network-fingerprint');
const { classifyRestrictions } = require('./censorship-detector');
const { LearningEngine, USAGE_PROFILES } = require('./learning-engine');
const { verifyProxyTraffic, probeThroughputMbps } = require('../core/engine-manager');

/**
 * Predictive Failover Risk Estimator.
 * Evaluates trend slopes in latency, jitter, packet loss, throughput, and TLS failures
 * to warn and trigger fallback preparation before a hard disconnect happens.
 */
function evaluatePredictiveFailover(samples = []) {
  const list = Array.isArray(samples) ? samples.filter((x) => x && typeof x === 'object') : [];
  if (!list.length) {
    return {
      riskScore: 0,
      level: 'low',
      shouldPrepareFallback: false,
      shouldSwitch: false,
      reasonsFa: [],
      reasonsEn: [],
    };
  }
  const latest = list[list.length - 1];
  const prev = list.length >= 2 ? list.slice(0, -1) : [];
  const avg = (arr, field) => {
    const vals = arr.map((x) => Number(x[field])).filter((n) => Number.isFinite(n));
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  };

  let risk = 0;
  const reasonsFa = [];
  const reasonsEn = [];

  const curLat = Number(latest.latencyMs);
  const prevLat = avg(prev, 'latencyMs');
  if (Number.isFinite(curLat) && curLat > 0) {
    if (prevLat && prevLat > 0 && curLat > prevLat * 1.65 && curLat - prevLat > 90) {
      risk += 24;
      reasonsFa.push(`رشد ناگهانی تأخیر از ${Math.round(prevLat)}ms به ${Math.round(curLat)}ms`);
      reasonsEn.push(`Latency spiked from ${Math.round(prevLat)}ms to ${Math.round(curLat)}ms`);
    } else if (curLat > 900) {
      risk += 16;
      reasonsFa.push(`تأخیر بالا (${Math.round(curLat)}ms)`);
      reasonsEn.push(`Elevated latency (${Math.round(curLat)}ms)`);
    }
  }

  const curJit = Number(latest.jitterMs);
  if (Number.isFinite(curJit) && curJit >= 0) {
    if (curJit >= 140) {
      risk += 22;
      reasonsFa.push(`نوسان شدید Jitter (${Math.round(curJit)}ms)`);
      reasonsEn.push(`Severe jitter (${Math.round(curJit)}ms)`);
    } else if (curJit >= 60) {
      risk += 10;
      reasonsFa.push(`افزایش Jitter (${Math.round(curJit)}ms)`);
      reasonsEn.push(`Rising jitter (${Math.round(curJit)}ms)`);
    }
  }

  const curLoss = Number(latest.packetLossPct);
  if (Number.isFinite(curLoss) && curLoss >= 0) {
    if (curLoss >= 20) {
      risk += 30;
      reasonsFa.push(`از دست رفتن بسته بالا (${curLoss.toFixed(0)}%)`);
      reasonsEn.push(`High packet loss (${curLoss.toFixed(0)}%)`);
    } else if (curLoss >= 5) {
      risk += 14;
      reasonsFa.push(`شروع Packet Loss (${curLoss.toFixed(0)}%)`);
      reasonsEn.push(`Packet loss detected (${curLoss.toFixed(0)}%)`);
    }
  }

  const curTp = Number(latest.throughputMbps);
  const prevTp = avg(prev, 'throughputMbps');
  if (Number.isFinite(curTp) && prevTp && prevTp >= 2 && curTp < prevTp * 0.35) {
    risk += 18;
    reasonsFa.push(`افت شدید سرعت از ${prevTp.toFixed(1)} به ${curTp.toFixed(1)} Mbps`);
    reasonsEn.push(`Throughput dropped from ${prevTp.toFixed(1)} to ${curTp.toFixed(1)} Mbps`);
  }

  const tlsStreak = Math.max(0, Number(latest.tlsFailStreak || 0));
  if (tlsStreak >= 2) {
    risk += 32;
    reasonsFa.push(`${tlsStreak} شکست متوالی TLS Handshake`);
    reasonsEn.push(`${tlsStreak} consecutive TLS handshake failures`);
  } else if (tlsStreak === 1) {
    risk += 12;
    reasonsFa.push('یک شکست TLS اخیر');
    reasonsEn.push('Recent TLS handshake failure');
  }

  const riskScore = Math.max(0, Math.min(100, Math.round(risk)));
  const level = riskScore >= 65 ? 'critical' : (riskScore >= 35 ? 'elevated' : 'low');
  return {
    riskScore,
    level,
    shouldPrepareFallback: riskScore >= 35,
    shouldSwitch: riskScore >= 65,
    reasonsFa,
    reasonsEn,
  };
}

const AUTOPILOT_PHASES = [
  'idle',
  'scanning',
  'diagnosing',
  'detecting',
  'evaluating',
  'connecting',
  'verifying',
  'connected',
  'degraded',
  'failed',
];

/**
 * ACE — Adaptive Connectivity Engine (Sayeban 3.2)
 * Orchestrates: Fingerprint -> Diagnostics -> Censorship Classification ->
 * Bandit Strategy Ranking (Thompson Sampling in AutoPilot) -> Connect ->
 * Real Traffic Verification -> Failover -> Multi-Metric Learning.
 */
class AceEngine {
  constructor({ store, registry, blackBox, eventBus, engine, unblocker, sampler } = {}) {
    this.store = store;
    this.registry = registry;
    this.blackBox = blackBox;
    this.eventBus = eventBus;
    this.engine = engine;
    this.unblocker = unblocker;
    this.sampler = typeof sampler === 'function' ? sampler : undefined;

    const savedStats = store && store.get().settings ? store.get().settings.aceLearningStats : {};
    this.learning = new LearningEngine(savedStats || {});

    this.phase = 'idle';
    this.activeStrategyId = null;
    this.lastFingerprint = null;
    this.lastDetection = null;
    this.lastRanking = [];
    this.lastVerify = null;
    this.lastReasonFa = '';
    this.lastNetworkChange = null;
    this.lastUsedThompsonSampling = false;
    this.usageProfile = (store && store.get().settings && USAGE_PROFILES[store.get().settings.aceUsageProfile])
      ? store.get().settings.aceUsageProfile
      : 'balanced';
    this.networkContext = { isp: null, asn: null, netType: null };
    this.lastPredictiveFailover = evaluatePredictiveFailover([]);
    this.running = false;
    this.cancelled = false;
    this.abortController = null;
    this.updatedAt = Date.now();
  }

  setUsageProfile(profileId) {
    const id = USAGE_PROFILES[profileId] ? profileId : 'balanced';
    this.usageProfile = id;
    if (this.store) {
      try {
        this.store.update((s) => {
          s.settings.aceUsageProfile = id;
        });
      } catch {}
    }
    return this.usageProfile;
  }

  recordNetworkContext({ isp = null, asn = null, netType = null } = {}) {
    this.networkContext = {
      isp: isp ? String(isp).slice(0, 64) : this.networkContext.isp,
      asn: asn ? String(asn).slice(0, 24) : this.networkContext.asn,
      netType: netType ? String(netType).slice(0, 24) : this.networkContext.netType,
    };
    return { ...this.networkContext };
  }

  predictFailover(samples = []) {
    const rep = evaluatePredictiveFailover(samples);
    this.lastPredictiveFailover = rep;
    if (rep.shouldPrepareFallback && this.eventBus) {
      this.eventBus.publish('ace:predictive_failover', rep);
    }
    return rep;
  }

  _setPhase(phase, reasonFa = '') {
    this.phase = AUTOPILOT_PHASES.includes(phase) ? phase : 'idle';
    this.lastReasonFa = reasonFa;
    this.updatedAt = Date.now();
    if (this.eventBus) {
      this.eventBus.publish('ace:phase', { phase: this.phase, reasonFa: this.lastReasonFa, strategyId: this.activeStrategyId });
    }
  }

  _persistLearning() {
    if (!this.store) return;
    try {
      this.store.update((s) => {
        s.settings.aceLearningStats = this.learning.exportStats();
      });
    } catch {}
  }

  statusInfo() {
    return {
      phase: this.phase,
      running: this.running,
      activeStrategyId: this.activeStrategyId,
      lastReasonFa: this.lastReasonFa,
      lastFingerprint: this.lastFingerprint,
      lastDetection: this.lastDetection,
      lastRanking: this.lastRanking,
      lastVerify: this.lastVerify,
      lastNetworkChange: this.lastNetworkChange,
      networkChangeNeeded: Boolean(this.lastNetworkChange && this.lastNetworkChange.changed),
      usageProfile: this.usageProfile,
      predictiveFailover: this.lastPredictiveFailover,
      lastUsedThompsonSampling: this.lastUsedThompsonSampling,
      updatedAt: this.updatedAt,
    };
  }

  cancel() {
    this.cancelled = true;
    this.running = false;
    if (this.abortController) {
      try { this.abortController.abort(); } catch {}
      this.abortController = null;
    }
    this._setPhase('idle', 'عملیات AutoPilot توسط کاربر لغو شد.');
    return this.statusInfo();
  }

  async analyze({ fast = false, profile = null, useThompsonSampling = false, signal = null } = {}) {
    const resolvedProfile = profile || (fast ? 'fast' : 'deep');
    this._setPhase('scanning', 'در حال جمع‌آوری مشخصات شبکه (Network Fingerprinting)...');
    const prevFp = this.lastFingerprint;
    const fp = await collectNetworkFingerprint({
      systemProxyActive: Boolean(this.engine && this.engine.status === 'running'),
      fast: resolvedProfile === 'fast',
      profile: resolvedProfile,
      signal,
    });
    const change = detectNetworkChange(prevFp, fp);
    this.lastNetworkChange = change;
    this.lastFingerprint = fp;

    this._setPhase('detecting', 'در حال طبقه‌بندی شواهد محدودیت و اختلال...');
    const det = classifyRestrictions(fp);
    this.lastDetection = det;

    this._setPhase('evaluating', 'در حال رتبه‌بندی استراتژی‌های واقعاً در دسترس...');
    const statuses = this.registry ? await this.registry.listWithStatus() : [];
    const available = statuses.filter((s) => s.status === 'available' && s.id !== 'direct');
    this.lastUsedThompsonSampling = Boolean(useThompsonSampling);
    const allowHierarchicalPriors = !(this.store && this.store.get().settings && this.store.get().settings.aceAllowHierarchicalPriors === false);
    const rankOpts = {
      recommended: det.recommendedStrategies || [],
      deterministic: !useThompsonSampling,
      usageProfile: this.usageProfile,
      networkContext: this.networkContext,
      allowHierarchicalPriors,
    };
    if (this.sampler) rankOpts.sampler = this.sampler;
    const ranked = this.learning.rankStrategies(fp.networkId, available, rankOpts).map((r) => {
      const meta = statuses.find((x) => x.id === r.id) || {};
      return { ...r, nameFa: meta.nameFa || r.id, status: meta.status || 'unavailable' };
    });
    this.lastRanking = ranked;

    if (this.blackBox) {
      this.blackBox.record('ace_analysis', {
        networkId: fp.networkId,
        severity: det.classification === 'clean_or_inconclusive' || det.classification === 'inconclusive' ? 'info' : 'warning',
        summaryFa: `تحلیل شبکه (${resolvedProfile}${useThompsonSampling ? ' · Thompson' : ''}): ${det.classification} (${Math.round((det.confidence || 0) * 100)}%)`,
        metrics: { durationMs: fp.durationMs, confidence: det.confidence, usedThompsonSampling: Boolean(useThompsonSampling) },
        evidence: det.evidence,
      });
    }
    this._setPhase('idle', `تحلیل کامل شد. ${ranked.length} استراتژی قابل آزمایش شناسایی شد.`);
    return this.statusInfo();
  }

  async verifyActiveTraffic(
    targetUrl = 'https://cp.cloudflare.com/generate_204',
    timeoutMs = 5500,
    { measureThroughput = false, throughputUrl, throughputMaxBytes } = {},
  ) {
    let port = null;
    if (this.engine && this.engine.status === 'running' && this.engine.mixedPort) {
      port = this.engine.mixedPort;
    } else if (this.unblocker && this.unblocker.status === 'running' && this.unblocker.port) {
      port = this.unblocker.port;
    }
    if (!port) {
      this.lastVerify = { ok: false, stage: 'not_running', error: 'هیچ پروکسی فعالی برای تست وجود ندارد.', bytes: 0, elapsedMs: 0, throughputMbps: null };
      return this.lastVerify;
    }
    const res = await verifyProxyTraffic(port, targetUrl, timeoutMs);
    if (res.ok && measureThroughput) {
      const tp = await probeThroughputMbps(port, {
        ...(throughputUrl ? { targetUrl: throughputUrl } : {}),
        ...(throughputMaxBytes ? { maxBytes: throughputMaxBytes } : {}),
        timeoutMs: Math.max(timeoutMs, 6500),
      });
      res.throughput = tp;
      res.throughputMbps = tp.ok && Number.isFinite(tp.throughputMbps) ? tp.throughputMbps : null;
    }
    this.lastVerify = res;
    if (this.blackBox) {
      this.blackBox.record(res.ok ? 'traffic_verified' : 'traffic_stalled', {
        networkId: this.lastFingerprint ? this.lastFingerprint.networkId : 'local',
        strategyId: this.activeStrategyId || (this.engine ? this.engine.coreType : null),
        severity: res.ok ? 'success' : 'error',
        summaryFa: res.ok
          ? `عبور واقعی ترافیک تأیید شد (${res.bytes} بایت · ${res.elapsedMs}ms${Number.isFinite(res.throughputMbps) ? ` · ${res.throughputMbps} Mbps` : ''})`
          : `اتصال برقرار است اما دیتایی عبور نکرد: ${res.error}`,
        metrics: {
          bytes: res.bytes || 0,
          elapsedMs: res.elapsedMs || 0,
          statusCode: res.statusCode || 0,
          throughputMbps: Number.isFinite(res.throughputMbps) ? res.throughputMbps : null,
        },
      });
    }
    return res;
  }

  _extractMeasuredThroughputMbps(ver) {
    // Only accept real bandwidth measurements; never estimate Mbps from tiny generate_204 responses.
    if (ver && Number.isFinite(ver.throughputMbps) && ver.throughputMbps >= 0) {
      return Number(ver.throughputMbps.toFixed(3));
    }
    return null;
  }

  async runAutoPilot({ allowConnect = true, profile = 'deep', measureThroughput = false, throughputUrl, throughputMaxBytes } = {}) {
    if (this.running) return this.statusInfo();
    this.running = true;
    this.cancelled = false;
    this.abortController = new AbortController();
    try {
      await this.analyze({
        fast: profile === 'fast',
        profile,
        useThompsonSampling: true,
        signal: this.abortController.signal,
      });
      if (this.cancelled) return this.statusInfo();

      if (!allowConnect) return this.statusInfo();
      const candidates = this.lastRanking.filter((r) => r.status === 'available');
      if (!candidates.length) {
        this._setPhase('failed', 'هیچ استراتژی آماده‌ای در دسترس نیست (ابتدا کانفیگ اضافه کنید یا باینری مورد نیاز را نصب نمایید).');
        return this.statusInfo();
      }

      const netId = this.lastFingerprint ? this.lastFingerprint.networkId : 'global';
      const fpMetrics = (this.lastFingerprint && this.lastFingerprint.summaryMetrics) || {};
      for (const cand of candidates) {
        if (this.cancelled) break;
        const strat = this.registry.get(cand.id);
        if (!strat) continue;
        this.activeStrategyId = cand.id;
        this._setPhase('connecting', `در حال تلاش برای اتصال از طریق «${cand.nameFa}»...`);
        try {
          const conn = await strat.connect();
          this._setPhase('verifying', `در حال تأیید عبور واقعی دیتا از «${cand.nameFa}»...`);
          const port = conn && conn.proxyPort ? conn.proxyPort : null;
          const ver = port
            ? await verifyProxyTraffic(port, 'https://cp.cloudflare.com/generate_204', 6000)
            : { ok: false, stage: 'no_port', error: 'پورت پروکسی فعال برگردانده نشد.' };
          if (ver.ok && measureThroughput && port) {
            const tp = await probeThroughputMbps(port, {
              ...(throughputUrl ? { targetUrl: throughputUrl } : {}),
              ...(throughputMaxBytes ? { maxBytes: throughputMaxBytes } : {}),
            });
            ver.throughput = tp;
            ver.throughputMbps = tp.ok && Number.isFinite(tp.throughputMbps) ? tp.throughputMbps : null;
          }
          this.lastVerify = ver;
          const allowHierarchy = !(this.store && this.store.get().settings && this.store.get().settings.aceAllowHierarchicalPriors === false);
          this.learning.recordOutcome(netId, cand.id, {
            ok: ver.ok,
            latencyMs: Number.isFinite(ver.elapsedMs) && ver.elapsedMs > 0 ? ver.elapsedMs : null,
            jitterMs: Number.isFinite(fpMetrics.jitterMs) ? fpMetrics.jitterMs : null,
            packetLossPct: Number.isFinite(fpMetrics.packetLossPct) ? fpMetrics.packetLossPct : null,
            throughputMbps: this._extractMeasuredThroughputMbps(ver),
            stability: null,
            isp: this.networkContext.isp,
            asn: this.networkContext.asn,
            netType: this.networkContext.netType,
            shareToHierarchy: allowHierarchy,
          });
          this._persistLearning();

          if (ver.ok) {
            this._setPhase('connected', `اتصال با «${cand.nameFa}» تأیید شد (${ver.elapsedMs}ms · ${ver.bytes} بایت).`);
            if (this.blackBox) {
              this.blackBox.record('autopilot_connected', {
                networkId: netId,
                strategyId: cand.id,
                severity: 'success',
                summaryFa: `AutoPilot متصل شد: ${cand.nameFa} (${ver.elapsedMs}ms)`,
                metrics: { elapsedMs: ver.elapsedMs, bytes: ver.bytes, usedThompsonSampling: true },
              });
            }
            return this.statusInfo();
          }
          try { await strat.disconnect(); } catch {}
          if (this.blackBox) {
            this.blackBox.record('autopilot_failover', {
              networkId: netId,
              strategyId: cand.id,
              severity: 'warning',
              summaryFa: `«${cand.nameFa}» متصل شد ولی دیتایی رد نشد — رفتن به گزینه بعدی.`,
              evidence: [ver.error || ver.stage || 'no traffic'],
            });
          }
        } catch (err) {
          this.learning.recordOutcome(netId, cand.id, { ok: false, packetLossPct: null, stability: null });
          this._persistLearning();
          if (this.blackBox) {
            this.blackBox.record('autopilot_strategy_failed', {
              networkId: netId,
              strategyId: cand.id,
              severity: 'warning',
              summaryFa: `شکست در «${cand.nameFa}»: ${err.message}`,
            });
          }
        }
      }

      this._setPhase('failed', 'تمام استراتژی‌های در دسترس آزمایش شدند ولی هیچ‌کدام عبور واقعی دیتا را تأیید نکردند.');
      return this.statusInfo();
    } finally {
      this.abortController = null;
      this.running = false;
    }
  }
}

module.exports = { AceEngine, AUTOPILOT_PHASES, evaluatePredictiveFailover };
