'use strict';

const fs = require('fs');
const path = require('path');
const { redactSecrets } = require('../security/secret-vault');

/**
 * Network Black Box — persistent diagnostic event ledger.
 * Masks secrets before persisting or exporting diagnostic bundles.
 */
class NetworkBlackBox {
  constructor(dataDir, { limit = 400 } = {}) {
    this.file = dataDir ? path.join(dataDir, 'network-blackbox.json') : null;
    this.hourlyFile = dataDir ? path.join(dataDir, 'network-blackbox-hourly.json') : null;
    this.limit = limit;
    this.events = this._load();
    this.hourly = this._loadHourly();
  }

  _loadHourly() {
    if (!this.hourlyFile || !fs.existsSync(this.hourlyFile)) return {};
    try {
      const data = JSON.parse(fs.readFileSync(this.hourlyFile, 'utf8'));
      return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
    } catch {
      return {};
    }
  }

  _saveHourly() {
    if (!this.hourlyFile) return;
    try {
      fs.mkdirSync(path.dirname(this.hourlyFile), { recursive: true });
      const tmp = `${this.hourlyFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.hourly, null, 2), 'utf8');
      fs.renameSync(tmp, this.hourlyFile);
    } catch {}
  }

  recordHourlySample(nodeId, { operator = 'default', ok = false, latencyMs = null, hour = new Date().getHours() } = {}) {
    const id = String(nodeId || '').trim();
    if (!id) return null;
    const op = String(operator || 'default').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '_') || 'default';
    const hr = String(Math.max(0, Math.min(23, Number(hour) || 0)));
    if (!this.hourly[id]) this.hourly[id] = {};
    if (!this.hourly[id][op]) this.hourly[id][op] = {};
    const prev = this.hourly[id][op][hr] || { ok: 0, fail: 0, latSum: 0, latCount: 0, lastAt: 0 };
    if (ok) {
      prev.ok += 1;
      const ms = Number(latencyMs);
      if (Number.isFinite(ms) && ms > 0) {
        prev.latSum += ms;
        prev.latCount += 1;
      }
    } else {
      prev.fail += 1;
    }
    prev.lastAt = Date.now();
    this.hourly[id][op][hr] = prev;
    this._saveHourly();
    return prev;
  }

  getHourlyOperatorStats(nodeId = '', operator = '') {
    const targetOp = String(operator || '').trim().toLowerCase();
    const out = {};
    const ids = nodeId ? [String(nodeId)] : Object.keys(this.hourly);
    for (const id of ids) {
      const byOp = this.hourly[id];
      if (!byOp || typeof byOp !== 'object') continue;
      out[id] = {};
      for (const [op, hours] of Object.entries(byOp)) {
        if (targetOp && op !== targetOp) continue;
        out[id][op] = {};
        for (const [hr, b] of Object.entries(hours || {})) {
          const total = (b.ok || 0) + (b.fail || 0);
          out[id][op][hr] = {
            total,
            ok: b.ok || 0,
            fail: b.fail || 0,
            successRate: total ? Number(((b.ok || 0) / total).toFixed(3)) : null,
            avgLatencyMs: b.latCount ? Math.round(b.latSum / b.latCount) : null,
            lastAt: b.lastAt || 0,
          };
        }
      }
    }
    return out;
  }

  shouldQuarantineNode(nodeId, { operator = 'default', hour = new Date().getHours(), minSamples = 3, failRateThreshold = 0.65 } = {}) {
    const op = String(operator || 'default').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '_') || 'default';
    const hr = String(Math.max(0, Math.min(23, Number(hour) || 0)));
    const bucket = this.hourly[String(nodeId || '')]?.[op]?.[hr];
    if (!bucket) return { quarantine: false, samples: 0, failRate: 0, operator: op, hour: Number(hr) };
    const total = (bucket.ok || 0) + (bucket.fail || 0);
    const failRate = total ? (bucket.fail || 0) / total : 0;
    return {
      quarantine: total >= minSamples && failRate >= failRateThreshold,
      samples: total,
      failRate: Number(failRate.toFixed(3)),
      operator: op,
      hour: Number(hr),
    };
  }

  _load() {
    if (!this.file || !fs.existsSync(this.file)) return [];
    try {
      const data = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      return Array.isArray(data) ? data.slice(-this.limit) : [];
    } catch {
      return [];
    }
  }

  _save() {
    if (!this.file) return;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.events.slice(-this.limit), null, 2), 'utf8');
      fs.renameSync(tmp, this.file);
    } catch {}
  }

  record(event, { networkId = 'local', strategyId = null, severity = 'info', summaryFa = '', metrics = {}, evidence = [] } = {}) {
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      event: String(event || 'network_event'),
      timestamp: Date.now(),
      networkId: String(networkId || 'local'),
      strategyId: strategyId ? String(strategyId) : null,
      severity: ['info', 'warning', 'error', 'success'].includes(severity) ? severity : 'info',
      summaryFa: String(summaryFa || '').slice(0, 260),
      metrics: redactSecrets(metrics || {}),
      evidence: Array.isArray(evidence) ? evidence.slice(0, 8).map((e) => String(e).slice(0, 220)) : [],
    };
    this.events.push(entry);
    if (this.events.length > this.limit) {
      this.events.splice(0, this.events.length - this.limit);
    }
    this._save();
    return entry;
  }

  list({ severity = '', event = '', limit = 80 } = {}) {
    const n = Math.max(1, Math.min(this.limit, Number(limit) || 80));
    return this.events
      .filter((e) => (!severity || e.severity === severity) && (!event || e.event === event))
      .slice(-n)
      .reverse();
  }

  clear() {
    this.events = [];
    this.hourly = {};
    this._save();
    this._saveHourly();
    return { ok: true, count: 0 };
  }

  exportMaskedReport(extra = {}) {
    return redactSecrets({
      format: 'sayeban-blackbox-report-v3',
      exportedAt: new Date().toISOString(),
      totalEvents: this.events.length,
      events: this.events.slice(-150),
      ...extra,
    });
  }
}

module.exports = { NetworkBlackBox };
