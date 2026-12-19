'use strict';

const { collectNetworkFingerprint } = require('./network-fingerprint');
const { classifyRestrictions } = require('./censorship-detector');
const { LearningEngine } = require('./learning-engine');
const { verifyProxyTraffic } = require('../core/engine-manager');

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
 * ACE — Adaptive Connectivity Engine (Sayeban 3.0)
 * Orchestrates: Fingerprint -> Diagnostics -> Censorship Classification ->
 * Bandit Strategy Ranking -> Connect -> Real Traffic Verification -> Failover -> Learning.
 */
class AceEngine {
  constructor({ store, registry, blackBox, eventBus, engine, unblocker } = {}) {
    this.store = store;
    this.registry = registry;
    this.blackBox = blackBox;
    this.eventBus = eventBus;
    this.engine = engine;
    this.unblocker = unblocker;

    const savedStats = store && store.get().settings ? store.get().settings.aceLearningStats : {};
    this.learning = new LearningEngine(savedStats || {});

    this.phase = 'idle';
    this.activeStrategyId = null;
    this.lastFingerprint = null;
    this.lastDetection = null;
    this.lastRanking = [];
    this.lastVerify = null;
    this.lastReasonFa = '';
    this.running = false;
    this.cancelled = false;
    this.updatedAt = Date.now();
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
      updatedAt: this.updatedAt,
    };
  }

  cancel() {
    this.cancelled = true;
    this.running = false;
    this._setPhase('idle', 'عملیات AutoPilot توسط کاربر لغو شد.');
    return this.statusInfo();
  }

  async analyze({ fast = false } = {}) {
    this._setPhase('scanning', 'در حال جمع‌آوری مشخصات شبکه (Network Fingerprinting)...');
    const fp = await collectNetworkFingerprint({ systemProxyActive: Boolean(this.engine && this.engine.status === 'running'), fast });
    this.lastFingerprint = fp;

    this._setPhase('detecting', 'در حال طبقه‌بندی شواهد محدودیت و اختلال...');
    const det = classifyRestrictions(fp);
    this.lastDetection = det;

    this._setPhase('evaluating', 'در حال رتبه‌بندی استراتژی‌های واقعاً در دسترس...');
    const statuses = this.registry ? await this.registry.listWithStatus() : [];
    const available = statuses.filter((s) => s.status === 'available' && s.id !== 'direct');
    const ranked = this.learning.rankStrategies(fp.networkId, available, {
      recommended: det.recommendedStrategies || [],
      deterministic: true,
    }).map((r) => {
      const meta = statuses.find((x) => x.id === r.id) || {};
      return { ...r, nameFa: meta.nameFa || r.id, status: meta.status || 'unavailable' };
    });
    this.lastRanking = ranked;

    if (this.blackBox) {
      this.blackBox.record('ace_analysis', {
        networkId: fp.networkId,
        severity: det.classification === 'clean_or_inconclusive' ? 'info' : 'warning',
        summaryFa: `تحلیل شبکه: ${det.classification} (${Math.round((det.confidence || 0) * 100)}%)`,
        metrics: { durationMs: fp.durationMs, confidence: det.confidence },
        evidence: det.evidence,
      });
    }
    this._setPhase('idle', `تحلیل کامل شد. ${ranked.length} استراتژی قابل آزمایش شناسایی شد.`);
    return this.statusInfo();
  }

  async verifyActiveTraffic(targetUrl = 'https://cp.cloudflare.com/generate_204', timeoutMs = 5500) {
    let port = null;
    if (this.engine && this.engine.status === 'running' && this.engine.mixedPort) {
      port = this.engine.mixedPort;
    } else if (this.unblocker && this.unblocker.status === 'running' && this.unblocker.port) {
      port = this.unblocker.port;
    }
    if (!port) {
      this.lastVerify = { ok: false, stage: 'not_running', error: 'هیچ پروکسی فعالی برای تست وجود ندارد.', bytes: 0, elapsedMs: 0 };
      return this.lastVerify;
    }
    const res = await verifyProxyTraffic(port, targetUrl, timeoutMs);
    this.lastVerify = res;
    if (this.blackBox) {
      this.blackBox.record(res.ok ? 'traffic_verified' : 'traffic_stalled', {
        networkId: this.lastFingerprint ? this.lastFingerprint.networkId : 'local',
        strategyId: this.activeStrategyId || (this.engine ? this.engine.coreType : null),
        severity: res.ok ? 'success' : 'error',
        summaryFa: res.ok
          ? `عبور واقعی ترافیک تأیید شد (${res.bytes} بایت · ${res.elapsedMs}ms)`
          : `اتصال برقرار است اما دیتایی عبور نکرد: ${res.error}`,
        metrics: { bytes: res.bytes || 0, elapsedMs: res.elapsedMs || 0, statusCode: res.statusCode || 0 },
      });
    }
    return res;
  }

  async runAutoPilot({ allowConnect = true } = {}) {
    if (this.running) return this.statusInfo();
    this.running = true;
    this.cancelled = false;
    try {
      await this.analyze({ fast: false });
      if (this.cancelled) return this.statusInfo();

      if (!allowConnect) return this.statusInfo();
      const candidates = this.lastRanking.filter((r) => r.status === 'available');
      if (!candidates.length) {
        this._setPhase('failed', 'هیچ استراتژی آماده‌ای در دسترس نیست (ابتدا کانفیگ اضافه کنید یا باینری مورد نیاز را نصب نمایید).');
        return this.statusInfo();
      }

      const netId = this.lastFingerprint ? this.lastFingerprint.networkId : 'global';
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
          this.lastVerify = ver;
          this.learning.recordOutcome(netId, cand.id, { ok: ver.ok, latencyMs: ver.elapsedMs });
          this._persistLearning();

          if (ver.ok) {
            this._setPhase('connected', `اتصال با «${cand.nameFa}» تأیید شد (${ver.elapsedMs}ms · ${ver.bytes} بایت).`);
            if (this.blackBox) {
              this.blackBox.record('autopilot_connected', {
                networkId: netId,
                strategyId: cand.id,
                severity: 'success',
                summaryFa: `AutoPilot متصل شد: ${cand.nameFa} (${ver.elapsedMs}ms)`,
                metrics: { elapsedMs: ver.elapsedMs, bytes: ver.bytes },
              });
            }
            return this.statusInfo();
          }
          // Traffic stalled: disconnect failed strategy before trying next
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
          this.learning.recordOutcome(netId, cand.id, { ok: false });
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
      this.running = false;
    }
  }
}

module.exports = { AceEngine, AUTOPILOT_PHASES };
