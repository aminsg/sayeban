'use strict';

const { EventEmitter } = require('events');

/**
 * Shared internal event bus for Sayeban 3.0 subsystems.
 * Isolates listener errors so one failing subscriber never crashes connectivity engines.
 */
class SayebanEventBus extends EventEmitter {
  constructor(maxListeners = 40) {
    super();
    this.setMaxListeners(maxListeners);
    this.recent = [];
    this.recentLimit = 120;
  }

  publish(event, payload = {}) {
    const entry = {
      event: String(event || 'unknown'),
      payload,
      timestamp: Date.now(),
    };
    this.recent.push(entry);
    if (this.recent.length > this.recentLimit) {
      this.recent.splice(0, this.recent.length - this.recentLimit);
    }
    const listeners = this.listeners(entry.event);
    for (const fn of listeners) {
      try {
        fn(entry);
      } catch {
        // Isolate subscriber errors from core runtime
      }
    }
    return entry;
  }

  getRecent(event = '', limit = 40) {
    const n = Math.max(1, Math.min(this.recentLimit, Number(limit) || 40));
    const list = event ? this.recent.filter((e) => e.event === event) : this.recent;
    return list.slice(-n);
  }
}

module.exports = { SayebanEventBus };
