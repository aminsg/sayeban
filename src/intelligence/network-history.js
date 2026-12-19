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
    this.limit = limit;
    this.events = this._load();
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
    this._save();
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
