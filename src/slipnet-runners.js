'use strict';

const fs = require('fs');
const net = require('net');
const path = require('path');
const { spawn } = require('child_process');
const { sidecarBinaryPath } = require('./paths');

function findFreeLocalPort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = addr && addr.port;
      srv.close(() => resolve(port));
    });
  });
}

function findBinary(names, resourcesDir = '') {
  const exe = process.platform === 'win32' ? '.exe' : '';
  for (const name of names) {
    try {
      const p = sidecarBinaryPath(name);
      if (p && fs.existsSync(p)) return p;
    } catch {}
    if (resourcesDir) {
      const cands = [
        path.join(resourcesDir, 'bin', `${name}${exe}`),
        path.join(resourcesDir, 'cores', name, `${name}${exe}`),
      ];
      for (const c of cands) {
        if (fs.existsSync(c)) return c;
      }
    }
  }
  return '';
}

const SLIPNET_RUNNER_SPECS = {
  noizdns: {
    id: 'noizdns',
    label: 'NoizDNS',
    binaries: ['noizdns', 'dnstt-client'],
    defaultMode: 'socks',
    descFa: 'تونل DNS ضد DPI با نویز تصادفی روی بسته‌های DNS',
  },
  slipstream: {
    id: 'slipstream',
    label: 'Slipstream',
    binaries: ['slipstream-client'],
    defaultMode: 'socks',
    descFa: 'تونل پرسرعت QUIC/DNS برای عبور از شبکه‌های محدود',
  },
  naive: {
    id: 'naive',
    label: 'NaiveProxy',
    binaries: ['naive'],
    defaultMode: 'socks',
    descFa: 'کلاینت HTTPS با استتار دقیق مرورگر Chrome',
  },
};

function buildSlipnetRunnerArgs(kind, opts = {}, socksPort = 1088) {
  const k = String(kind || '').trim().toLowerCase();
  const listen = `127.0.0.1:${Number(socksPort) || 1088}`;
  if (k === 'noizdns') {
    const domain = String(opts.domain || '').trim();
    const pubkey = String(opts.pubkey || '').trim();
    if (!domain || !pubkey) throw new Error('برای اجرای NoizDNS واردکردن دامنه (domain) و کلید عمومی (pubkey) الزامی است.');
    const resolver = String(opts.resolver || '1.1.1.1:53').trim();
    const args = [];
    if (opts.dohUrl) args.push('-doh', String(opts.dohUrl).trim());
    else args.push('-udp', resolver);
    args.push('-pubkey', pubkey, domain, listen);
    return args;
  }
  if (k === 'slipstream') {
    const domain = String(opts.domain || '').trim();
    if (!domain) throw new Error('برای اجرای Slipstream واردکردن دامنه (domain) الزامی است.');
    const resolver = String(opts.resolver || '1.1.1.1:53').trim();
    const args = ['--domain', domain, '--resolver', resolver, '--tcp-listen-port', String(Number(socksPort) || 1088)];
    if (opts.certPath) args.push('--cert', String(opts.certPath).trim());
    return args;
  }
  if (k === 'naive') {
    const proxyUrl = String(opts.proxyUrl || opts.server || '').trim();
    if (!proxyUrl || !/^(https|quic):\/\//i.test(proxyUrl)) {
      throw new Error('برای اجرای NaiveProxy آدرس سرور باید با https:// یا quic:// شروع شود.');
    }
    return [`--listen=socks://${listen}`, `--proxy=${proxyUrl}`];
  }
  throw new Error(`نوع رانر '${kind}' پشتیبانی نمی‌شود.`);
}

class SlipNetRunnerManager {
  constructor({ supervisor = null, resourcesDir = '', spawnFn = spawn } = {}) {
    this.supervisor = supervisor;
    this.resourcesDir = resourcesDir;
    this.spawnFn = spawnFn;
    this.slots = {
      noizdns: { status: 'stopped', socksPort: null, pid: null, error: null, child: null, startedAt: null, summary: '', restarts: 0, intentionalStop: false, opts: null, retryTimer: null },
      slipstream: { status: 'stopped', socksPort: null, pid: null, error: null, child: null, startedAt: null, summary: '', restarts: 0, intentionalStop: false, opts: null, retryTimer: null },
      naive: { status: 'stopped', socksPort: null, pid: null, error: null, child: null, startedAt: null, summary: '', restarts: 0, intentionalStop: false, opts: null, retryTimer: null },
    };
  }

  binaryFor(kind) {
    const spec = SLIPNET_RUNNER_SPECS[kind];
    if (!spec) return '';
    return findBinary(spec.binaries, this.resourcesDir);
  }

  statusInfo() {
    const out = {};
    for (const [k, spec] of Object.entries(SLIPNET_RUNNER_SPECS)) {
      const slot = this.slots[k];
      const bin = this.binaryFor(k);
      out[k] = {
        id: k,
        label: spec.label,
        descFa: spec.descFa,
        installed: Boolean(bin),
        binaryPath: bin || '',
        status: slot.status,
        socksPort: slot.socksPort,
        pid: slot.pid,
        error: slot.error,
        summary: slot.summary,
        startedAt: slot.startedAt,
        restarts: Number(slot.restarts || 0),
      };
    }
    return out;
  }

  async start(kind, opts = {}) {
    const k = String(kind || '').trim().toLowerCase();
    if (!SLIPNET_RUNNER_SPECS[k]) throw new Error(`رانر SlipNet '${kind}' معتبر نیست.`);
    if (this.slots[k].retryTimer) {
      clearTimeout(this.slots[k].retryTimer);
      this.slots[k].retryTimer = null;
    }
    if (this.slots[k].status === 'running') return this.statusInfo()[k];
    const bin = this.binaryFor(k);
    if (!bin) {
      throw new Error(`باینری ${SLIPNET_RUNNER_SPECS[k].label} نصب نیست. ابتدا آن را از تب «مرکز دانلود باینری‌ها» نصب کنید.`);
    }
    const socksPort = Number(opts.socksPort) > 0 ? Number(opts.socksPort) : await findFreeLocalPort();
    const args = buildSlipnetRunnerArgs(k, opts, socksPort);
    const supId = `slipnet-${k}`;
    const autoRestart = opts.autoRestart !== false;
    const savedOpts = { ...opts, socksPort, autoRestart };
    const prevRestarts = Number(opts._restartAttempt || 0);

    const child = this.spawnFn(bin, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    if (this.supervisor && typeof this.supervisor.attachExternal === 'function') {
      this.supervisor.attachExternal(supId, child, {
        kind: 'slipnet-runner',
        command: bin,
        args,
      });
    }
    this.slots[k] = {
      status: 'running',
      socksPort,
      pid: child.pid || null,
      error: null,
      child,
      startedAt: new Date().toISOString(),
      summary: `${SLIPNET_RUNNER_SPECS[k].label} -> 127.0.0.1:${socksPort}`,
      restarts: prevRestarts,
      intentionalStop: false,
      opts: savedOpts,
      retryTimer: null,
    };
    if (child && typeof child.once === 'function') {
      child.once('exit', (code) => {
        const cur = this.slots[k];
        if (!cur || cur.child !== child) return;
        const wasIntentional = cur.intentionalStop;
        const canRetry = !wasIntentional && autoRestart && code !== 0 && prevRestarts < 3;
        if (canRetry) {
          const delayMs = 1500 * (2 ** prevRestarts);
          const timer = setTimeout(() => {
            if (this.slots[k] && !this.slots[k].intentionalStop) {
              this.start(k, { ...savedOpts, _restartAttempt: prevRestarts + 1 }).catch(() => {});
            }
          }, delayMs);
          if (typeof timer.unref === 'function') timer.unref();
          this.slots[k] = {
            ...cur,
            status: 'restarting',
            pid: null,
            child: null,
            error: `Exited ${code} — retrying (${prevRestarts + 1}/3)`,
            retryTimer: timer,
          };
          return;
        }
        this.slots[k] = {
          status: wasIntentional || code === 0 ? 'stopped' : 'error',
          socksPort: null,
          pid: null,
          error: wasIntentional || !code ? null : `Exited ${code}`,
          child: null,
          startedAt: null,
          summary: '',
          restarts: prevRestarts,
          intentionalStop: wasIntentional,
          opts: savedOpts,
          retryTimer: null,
        };
      });
      child.once('error', (err) => {
        const cur = this.slots[k];
        if (!cur || cur.child !== child) return;
        this.slots[k] = {
          status: 'error',
          socksPort: null,
          pid: null,
          error: err.message,
          child: null,
          startedAt: null,
          summary: '',
          restarts: prevRestarts,
          intentionalStop: cur.intentionalStop,
          opts: savedOpts,
          retryTimer: null,
        };
      });
    }
    return this.statusInfo()[k];
  }

  async stop(kind) {
    const k = String(kind || '').trim().toLowerCase();
    if (!SLIPNET_RUNNER_SPECS[k]) throw new Error(`رانر SlipNet '${kind}' معتبر نیست.`);
    const slot = this.slots[k];
    slot.intentionalStop = true;
    if (slot.retryTimer) {
      clearTimeout(slot.retryTimer);
      slot.retryTimer = null;
    }
    const supId = `slipnet-${k}`;
    if (this.supervisor && typeof this.supervisor.stop === 'function') {
      try { await this.supervisor.stop(supId, 1500); } catch {}
    } else if (slot.child && typeof slot.child.kill === 'function') {
      try { slot.child.kill('SIGTERM'); } catch {}
    }
    this.slots[k] = {
      status: 'stopped', socksPort: null, pid: null, error: null, child: null, startedAt: null, summary: '',
      restarts: 0, intentionalStop: true, opts: null, retryTimer: null,
    };
    return this.statusInfo()[k];
  }

  async stopAll() {
    await Promise.all(Object.keys(SLIPNET_RUNNER_SPECS).map((k) => this.stop(k)));
  }
}

module.exports = {
  SLIPNET_RUNNER_SPECS,
  buildSlipnetRunnerArgs,
  SlipNetRunnerManager,
};
