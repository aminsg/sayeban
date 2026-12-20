'use strict';

const crypto = require('crypto');
const dgram = require('dgram');
const dns = require('dns');
const https = require('https');
const net = require('net');
const tls = require('tls');
const { EventEmitter } = require('events');
const { detectNetworkContext, buildProbeClientHello } = require('./circumvention');
const { outboundToShareLink } = require('./serializer');
const { safeFetch } = require('./security/url-validator');

/* -------------------------------------------------------------------------- */
/* 1. Active Decoy Chaff Generator (Anti-Traffic-Analysis Cover Traffic)      */
/* -------------------------------------------------------------------------- */

const INTENSITY_PRESETS = {
  low: { minDelayMs: 4000, maxDelayMs: 9000, maxBytes: 4096 },
  medium: { minDelayMs: 1800, maxDelayMs: 4500, maxBytes: 12288 },
  high: { minDelayMs: 700, maxDelayMs: 2000, maxBytes: 24576 },
};

function defaultDecoyProbe(targetHost, maxBytes = 4096, timeoutMs = 2500) {
  return new Promise((resolve) => {
    const started = Date.now();
    const padToken = crypto.randomBytes(6 + (crypto.randomInt(0, 12))).toString('hex');
    const req = https.request({
      hostname: targetHost,
      port: 443,
      method: 'HEAD',
      path: `/?_${padToken}`,
      timeout: timeoutMs,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
        'X-Pad': crypto.randomBytes(crypto.randomInt(8, 32)).toString('base64url'),
      },
    }, (res) => {
      let bytes = 240; // approximate TLS + header bytes
      res.on('data', (chunk) => {
        bytes += chunk.length;
        if (bytes >= maxBytes) res.destroy();
      });
      res.on('end', () => resolve({ ok: true, target: targetHost, bytes, ms: Date.now() - started }));
      res.on('close', () => resolve({ ok: true, target: targetHost, bytes, ms: Date.now() - started }));
    });
    req.on('timeout', () => {
      req.destroy();
      resolve({ ok: false, target: targetHost, bytes: 180, ms: Date.now() - started });
    });
    req.on('error', () => {
      resolve({ ok: false, target: targetHost, bytes: 120, ms: Date.now() - started });
    });
    req.end();
  });
}

class DecoyChaffGenerator extends EventEmitter {
  constructor(opts = {}) {
    super();
    this.enabled = false;
    this.intensity = 'low';
    this.humanBurst = false;
    this.stealthSchedule = ['off', 'night_strict', 'always_adaptive'].includes(opts.stealthSchedule)
      ? opts.stealthSchedule
      : 'off'; // off | night_strict | always_adaptive
    this.targets = ['www.aparat.com', 'www.digikala.com', 'www.cloudflare.com'];
    this.probeFn = typeof opts.probeFn === 'function' ? opts.probeFn : defaultDecoyProbe;
    this.timer = null;
    this.running = false;
    this.stats = {
      packetsSent: 0,
      bytesGenerated: 0,
      lastTarget: null,
      lastSentAt: null,
      lastOk: null,
      burstSequences: 0,
    };
  }

  _isStealthWindow(date = new Date()) {
    if (this.stealthSchedule === 'always_adaptive') return true;
    if (this.stealthSchedule === 'night_strict') {
      const hr = date.getHours();
      return hr >= 20 || hr < 6;
    }
    return false;
  }

  configure(cfg = {}) {
    if (cfg.intensity && INTENSITY_PRESETS[cfg.intensity]) this.intensity = cfg.intensity;
    if (cfg.humanBurst !== undefined) this.humanBurst = Boolean(cfg.humanBurst);
    if (['off', 'night_strict', 'always_adaptive'].includes(cfg.stealthSchedule)) {
      this.stealthSchedule = cfg.stealthSchedule;
    }
    if (Array.isArray(cfg.targets)) {
      const cleaned = cfg.targets.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 12);
      if (cleaned.length) this.targets = cleaned;
    }
    if (cfg.enabled !== undefined) {
      if (cfg.enabled) this.start();
      else this.stop();
    }
    this.emit('status', this.status());
  }

  start() {
    this.enabled = true;
    if (this.running) return;
    this.running = true;
    this._scheduleNext(300);
    this.emit('status', this.status());
  }

  stop() {
    this.enabled = false;
    this.running = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.emit('status', this.status());
  }

  _scheduleNext(explicitDelayMs = null) {
    if (!this.running) return;
    if (this.timer) clearTimeout(this.timer);
    const preset = INTENSITY_PRESETS[this.intensity] || INTENSITY_PRESETS.low;
    const stealthActive = this._isStealthWindow();
    const delay = explicitDelayMs != null
      ? explicitDelayMs
      : (stealthActive
        ? crypto.randomInt(4200, 18500) // Low-entropy randomized night/adaptive timing
        : (this.humanBurst
          ? crypto.randomInt(3200, 13500)
          : crypto.randomInt(preset.minDelayMs, preset.maxDelayMs + 1)));
    this.timer = setTimeout(async () => {
      if (!this.running) return;
      if (this.humanBurst || stealthActive) await this.triggerHumanBurst().catch(() => {});
      else await this.triggerBurst().catch(() => {});
      this._scheduleNext();
    }, delay);
    if (this.timer.unref) this.timer.unref();
  }

  async triggerHumanBurst(countOverride = null) {
    const assetCount = countOverride != null ? Math.max(1, Math.min(5, Number(countOverride))) : crypto.randomInt(2, 4);
    const results = [];
    this.stats.burstSequences += 1;
    for (let i = 0; i < assetCount; i++) {
      results.push(await this.triggerBurst());
      if (i < assetCount - 1) {
        await new Promise((r) => setTimeout(r, crypto.randomInt(60, 260)));
      }
    }
    return { ok: true, count: assetCount, results, stats: { ...this.stats } };
  }

  async triggerBurst(targetOverride = null) {
    const list = this.targets.length ? this.targets : ['www.cloudflare.com'];
    const target = targetOverride || list[crypto.randomInt(0, list.length)];
    const preset = INTENSITY_PRESETS[this.intensity] || INTENSITY_PRESETS.low;
    const res = await this.probeFn(target, preset.maxBytes, 2500);
    this.stats.packetsSent += 1;
    this.stats.bytesGenerated += Number(res && res.bytes) || 120;
    this.stats.lastTarget = target;
    this.stats.lastSentAt = Date.now();
    this.stats.lastOk = Boolean(res && res.ok);
    this.emit('burst', { ...res, stats: { ...this.stats } });
    return { ...res, stats: { ...this.stats } };
  }

  status() {
    return {
      enabled: this.enabled,
      running: this.running,
      intensity: this.intensity,
      humanBurst: this.humanBurst,
      stealthSchedule: this.stealthSchedule,
      stealthWindowActive: this._isStealthWindow(),
      targets: [...this.targets],
      ...this.stats,
    };
  }
}

/* -------------------------------------------------------------------------- */
/* 2. Canary Censorship Radar (QUIC / DoQ / DoH / ECH / TLS Timeline)         */
/* -------------------------------------------------------------------------- */

function buildQuicInitialPacket() {
  // RFC 9000 Long Header Initial packet (v1 = 0x00000001), 1200 bytes padded
  const pkt = Buffer.alloc(1200, 0);
  pkt[0] = 0xc3; // Long header (1), Fixed (1), Initial (00), Reserved+PNLen (0011)
  pkt.writeUInt32BE(0x00000001, 1); // QUIC v1
  pkt[5] = 8; // DCID len = 8
  crypto.randomBytes(8).copy(pkt, 6);
  pkt[14] = 8; // SCID len = 8
  crypto.randomBytes(8).copy(pkt, 15);
  pkt[23] = 0; // token len = 0
  // Length field (varint 2 bytes: 1175 bytes remaining)
  pkt[24] = 0x44;
  pkt[25] = 0x97;
  // CRYPTO frame stub + random bytes so DPI treats it as an encrypted Initial
  crypto.randomBytes(64).copy(pkt, 26);
  return pkt;
}

function probeUdpQuic(host = '1.1.1.1', port = 443, timeoutMs = 2000) {
  return new Promise((resolve) => {
    const sock = dgram.createSocket('udp4');
    const started = Date.now();
    let done = false;
    const finish = (res) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { sock.close(); } catch {}
      resolve(res);
    };
    const timer = setTimeout(() => {
      finish({ ok: false, port, host, ms: null, stage: 'udp_timeout' });
    }, timeoutMs);

    sock.once('error', (err) => {
      finish({ ok: false, port, host, ms: null, stage: 'udp_error', error: err.message });
    });
    sock.once('message', (msg) => {
      finish({ ok: true, port, host, ms: Date.now() - started, stage: 'quic_reply', bytes: msg.length });
    });

    const packet = buildQuicInitialPacket();
    sock.send(packet, port, host, (err) => {
      if (err) finish({ ok: false, port, host, ms: null, stage: 'udp_send_err', error: err.message });
    });
  });
}

function probeDohAndEch(host = '1.1.1.1', servername = 'cloudflare-dns.com', timeoutMs = 2500) {
  return new Promise((resolve) => {
    const started = Date.now();
    let done = false;
    const finish = (res) => {
      if (done) return;
      done = true;
      resolve(res);
    };
    const req = https.request({
      host,
      port: 443,
      servername,
      path: '/dns-query?name=crypto.cloudflare.com&type=65',
      method: 'GET',
      timeout: timeoutMs,
      headers: { Accept: 'application/dns-json' },
    }, (res) => {
      let body = '';
      res.on('data', (c) => {
        body += c.toString('utf8');
        if (body.length > 16384) res.destroy();
      });
      res.on('end', () => {
        let hasEch = false;
        try {
          const j = JSON.parse(body);
          hasEch = Array.isArray(j.Answer) && j.Answer.some((a) => String(a.data || '').includes('ech='));
        } catch {}
        finish({
          dohOk: res.statusCode >= 200 && res.statusCode < 400,
          echAvailable: hasEch,
          status: res.statusCode,
          ms: Date.now() - started,
        });
      });
    });
    req.on('timeout', () => {
      req.destroy();
      finish({ dohOk: false, echAvailable: false, error: 'timeout', ms: null });
    });
    req.on('error', (err) => {
      finish({ dohOk: false, echAvailable: false, error: err.message, ms: null });
    });
    req.end();
  });
}

function probeTlsCanary(host = '1.1.1.1', port = 443, sni = 'www.cloudflare.com', timeoutMs = 2500) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    const started = Date.now();
    let done = false;
    const finish = (res) => {
      if (done) return;
      done = true;
      try { socket.destroy(); } catch {}
      resolve(res);
    };
    socket.setTimeout(timeoutMs);
    socket.once('timeout', () => finish({ ok: false, stage: 'timeout', ms: null }));
    socket.once('error', (err) => finish({ ok: false, stage: err.code || 'error', ms: null }));
    socket.once('data', (buf) => {
      const ok = Boolean(buf && buf.length >= 3 && buf[0] === 0x16 && buf[1] === 0x03);
      finish({ ok, stage: ok ? 'server_hello' : 'unexpected', ms: Date.now() - started });
    });
    socket.connect(port, host, () => {
      const { record } = buildProbeClientHello(sni);
      socket.write(record);
    });
  });
}

function detectCanaryShifts(prevEntry, currEntry) {
  const shifts = [];
  if (!prevEntry || !currEntry) return shifts;
  if (prevEntry.quic443 && !currEntry.quic443) shifts.push('quic_udp_dropped');
  if (!prevEntry.quic443 && currEntry.quic443) shifts.push('quic_udp_restored');
  if (prevEntry.doq853 && !currEntry.doq853) shifts.push('doq_blocked');
  if (prevEntry.dohOk && !currEntry.dohOk) shifts.push('doh_blocked');
  if (prevEntry.echAvailable && !currEntry.echAvailable) shifts.push('ech_stripped');
  if (prevEntry.tls443 && !currEntry.tls443) shifts.push('sni_tls_blocked');
  return shifts;
}

async function runCanaryRadar({ quicHost = '1.1.1.1', dohHost = '1.1.1.1', sni = 'www.cloudflare.com', timeoutMs = 2200, prevEntry = null } = {}) {
  const ctx = detectNetworkContext();
  const [quic443Res, doq853Res, dohRes, tlsRes] = await Promise.all([
    probeUdpQuic(quicHost, 443, timeoutMs),
    probeUdpQuic(quicHost, 853, timeoutMs),
    probeDohAndEch(dohHost, 'cloudflare-dns.com', timeoutMs),
    probeTlsCanary(quicHost, 443, sni, timeoutMs),
  ]);

  const entry = {
    id: crypto.randomBytes(5).toString('hex'),
    timestamp: Date.now(),
    networkKey: ctx.networkKey,
    iface: ctx.iface,
    quic443: Boolean(quic443Res.ok),
    quic443Ms: quic443Res.ms,
    doq853: Boolean(doq853Res.ok),
    doq853Ms: doq853Res.ms,
    dohOk: Boolean(dohRes.dohOk),
    dohMs: dohRes.ms,
    echAvailable: Boolean(dohRes.echAvailable),
    tls443: Boolean(tlsRes.ok),
    tls443Ms: tlsRes.ms,
    tlsStage: tlsRes.stage,
    shifts: [],
  };
  entry.shifts = detectCanaryShifts(prevEntry, entry);
  return entry;
}

/* -------------------------------------------------------------------------- */
/* 3. Adaptive ALPN, Padding & Neighbor SNI Rotator                           */
/* -------------------------------------------------------------------------- */

const DEFAULT_NEIGHBOR_SNIS = [
  'www.microsoft.com',
  'www.apple.com',
  'cdn.jsdelivr.net',
  'fonts.googleapis.com',
  'speed.cloudflare.com',
  'www.samsung.com',
  'dl.google.com',
];

function inspectTlsCertSans(host, port = 443, timeoutMs = 2500) {
  return new Promise((resolve) => {
    const started = Date.now();
    let done = false;
    const finish = (res) => {
      if (done) return;
      done = true;
      resolve(res);
    };
    const sock = tls.connect({
      host,
      port: Number(port) || 443,
      rejectUnauthorized: false,
      timeout: timeoutMs,
      ALPNProtocols: ['h2', 'http/1.1'],
    }, () => {
      const ms = Date.now() - started;
      let sans = [];
      let alpn = sock.alpnProtocol || null;
      try {
        const cert = sock.getPeerCertificate(true);
        if (cert && cert.subjectaltname) {
          sans = String(cert.subjectaltname)
            .split(',')
            .map((p) => p.trim().replace(/^DNS:/i, ''))
            .filter((d) => d && !d.includes('*') && !/^[\d.:]+$/.test(d))
            .slice(0, 8);
        }
      } catch {}
      sock.destroy();
      finish({ ok: true, ms, alpn, sans });
    });
    sock.on('timeout', () => { sock.destroy(); finish({ ok: false, sans: [] }); });
    sock.on('error', () => { sock.destroy(); finish({ ok: false, sans: [] }); });
  });
}

async function discoverNeighborSnis({ host, port = 443, candidates = [], timeoutMs = 2200 } = {}) {
  const sanRes = host ? await inspectTlsCertSans(host, port, timeoutMs) : { ok: false, sans: [] };
  const merged = Array.from(new Set([
    ...(sanRes.sans || []),
    ...(Array.isArray(candidates) ? candidates : []),
    ...DEFAULT_NEIGHBOR_SNIS,
  ].map((s) => String(s || '').trim()).filter(Boolean))).slice(0, 10);

  const tested = [];
  for (const sni of merged) {
    const r = await probeTlsCanary(host || '1.1.1.1', port, sni, timeoutMs);
    tested.push({ sni, ok: r.ok, ms: r.ms, stage: r.stage, fromCertSan: (sanRes.sans || []).includes(sni) });
  }
  tested.sort((a, b) => ((b.ok ? 1 : 0) - (a.ok ? 1 : 0)) || ((a.ms || 9999) - (b.ms || 9999)));
  return { certSans: sanRes.sans || [], certAlpn: sanRes.alpn || null, results: tested };
}

async function adaptNodeTlsProfile(node, { candidates = [], apply = false, platform = process.platform } = {}) {
  if (!node || !node.outbound) throw new Error('ساختار نود معتبر نیست');
  const ob = JSON.parse(JSON.stringify(node.outbound));
  const host = ob.server || node.host;
  const port = Number(ob.server_port || node.port || 443);
  const transportType = (ob.transport && ob.transport.type) || 'tcp';

  // Choose ALPN strictly compatible with transport
  const recommendedAlpn = transportType === 'ws'
    ? ['http/1.1']
    : transportType === 'grpc'
      ? ['h2']
      : ['h2', 'http/1.1'];

  // Choose natural OS-aligned uTLS fingerprint
  const recommendedFp = platform === 'darwin' ? 'safari' : 'chrome';

  // Probe SNI candidates on host
  const curSni = (ob.tls && ob.tls.server_name) || (!net.isIP(host) ? host : '');
  const list = Array.from(new Set([curSni, ...candidates].filter(Boolean)));
  const discovery = await discoverNeighborSnis({ host, port, candidates: list, timeoutMs: 2200 });
  const bestSniItem = discovery.results.find((r) => r.ok) || null;
  const bestSni = (bestSniItem && bestSniItem.sni) || curSni || 'www.microsoft.com';
  const baselineFail = curSni
    ? Boolean(discovery.results.find((r) => r.sni === curSni && !r.ok))
    : !bestSniItem;

  const proposal = {
    sni: bestSni,
    alpn: recommendedAlpn,
    fingerprint: recommendedFp,
    fragmentRecommended: baselineFail || (node.fragment && node.fragment.enabled),
    certSans: discovery.certSans,
    testedSnis: discovery.results,
  };

  let updatedNode = null;
  if (apply) {
    if (!ob.tls) ob.tls = { enabled: true };
    ob.tls.enabled = true;
    ob.tls.server_name = proposal.sni;
    ob.tls.alpn = proposal.alpn;
    ob.tls.utls = { enabled: true, fingerprint: proposal.fingerprint };
    node.outbound = ob;
    if (proposal.fragmentRecommended) {
      node.fragment = {
        enabled: true,
        fallbackDelay: (node.fragment && node.fragment.fallbackDelay) || '150ms',
        recordFragment: true,
      };
    }
    node.raw = outboundToShareLink(node);
    updatedNode = node;
  }

  return { proposal, applied: Boolean(apply), node: updatedNode };
}

/* -------------------------------------------------------------------------- */
/* 4. Zero-Central-Server P2P Encrypted Config Exchange & Relay Session       */
/* -------------------------------------------------------------------------- */

function deriveP2PKey(privPem, peerPubDerB64, pin, salt) {
  const privKey = crypto.createPrivateKey(privPem);
  const peerPubKey = crypto.createPublicKey({
    key: Buffer.from(peerPubDerB64, 'base64'),
    format: 'der',
    type: 'spki',
  });
  const sharedSecret = crypto.diffieHellman({ privateKey: privKey, publicKey: peerPubKey });
  const keyBuf = crypto.hkdfSync(
    'sha256',
    sharedSecret,
    salt,
    Buffer.from(`sayeban-p2p-v1:${String(pin || '')}`, 'utf8'),
    32
  );
  return Buffer.from(keyBuf);
}

class P2PShareManager {
  constructor() {
    this.sessions = new Map();
  }

  pruneExpired() {
    const now = Date.now();
    for (const [id, sess] of this.sessions.entries()) {
      if (sess.expiresAt && sess.expiresAt <= now) {
        this.sessions.delete(id);
      }
    }
  }

  createOffer({ nodes = [], label = 'Sayeban Peer', ttlMinutes = 15, lanHost = '127.0.0.1', webPort = 3000 } = {}) {
    this.pruneExpired();
    const { publicKey, privateKey } = crypto.generateKeyPairSync('x25519', {
      publicKeyEncoding: { type: 'spki', format: 'der' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    const sessionId = crypto.randomBytes(6).toString('hex');
    const pin = String(crypto.randomInt(100000, 999999));
    const ttl = Math.max(2, Math.min(240, Number(ttlMinutes) || 15));
    const expiresAt = Date.now() + ttl * 60 * 1000;
    const pubB64 = Buffer.from(publicKey).toString('base64');

    const sharePayloadLinks = (nodes || []).map((n) => n.raw || '').filter(Boolean);
    const session = {
      id: sessionId,
      label: String(label || 'Sayeban Peer').slice(0, 48),
      pin,
      publicKeyB64: pubB64,
      privateKeyPem: privateKey,
      links: sharePayloadLinks,
      createdAt: Date.now(),
      expiresAt,
      exchanges: 0,
    };
    this.sessions.set(sessionId, session);

    const offer = {
      v: 1,
      id: sessionId,
      label: session.label,
      pub: pubB64,
      endpoint: `http://${lanHost}:${webPort}/api/p2p/exchange`,
      expiresAt,
    };
    const offerToken = `SBP2P-${Buffer.from(JSON.stringify(offer), 'utf8').toString('base64url')}`;
    return {
      id: sessionId,
      label: session.label,
      pin,
      publicKeyB64: pubB64,
      count: sharePayloadLinks.length,
      expiresAt,
      offer,
      offerToken,
    };
  }

  respondToExchange({ sessionId, peerPublicKeyB64, pin }) {
    this.pruneExpired();
    const sess = this.sessions.get(sessionId);
    if (!sess) throw new Error('نشست P2P پیدا نشد یا منقضی شده است');
    if (String(pin || '').trim() !== sess.pin) {
      throw new Error('کد PIN همتا نادرست است');
    }
    const salt = crypto.randomBytes(16);
    const key = deriveP2PKey(sess.privateKeyPem, peerPublicKeyB64, sess.pin, salt);
    const iv = crypto.randomBytes(12);
    const plaintext = Buffer.from(JSON.stringify({
      label: sess.label,
      links: sess.links,
      createdAt: Date.now(),
    }), 'utf8');
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const tag = cipher.getAuthTag();
    sess.exchanges += 1;
    return {
      sessionId: sess.id,
      serverPublicKeyB64: sess.publicKeyB64,
      salt: salt.toString('base64url'),
      iv: iv.toString('base64url'),
      tag: tag.toString('base64url'),
      ciphertext: ciphertext.toString('base64url'),
    };
  }

  static parseOfferToken(token) {
    const raw = String(token || '').trim();
    const body = raw.startsWith('SBP2P-') ? raw.slice(6) : raw;
    try {
      const obj = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
      if (!obj || !obj.id || !obj.pub) throw new Error('bad offer');
      return obj;
    } catch {
      throw new Error('توکن نشست P2P معتبر نیست');
    }
  }

  static createClientEphemeralKeys() {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('x25519', {
      publicKeyEncoding: { type: 'spki', format: 'der' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    return {
      publicKeyB64: Buffer.from(publicKey).toString('base64'),
      privateKeyPem: privateKey,
    };
  }

  static decryptExchangePacket({ clientPrivateKeyPem, serverPublicKeyB64, pin, salt, iv, tag, ciphertext }) {
    const key = deriveP2PKey(
      clientPrivateKeyPem,
      serverPublicKeyB64,
      pin,
      Buffer.from(salt, 'base64url')
    );
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(ciphertext, 'base64url')),
      decipher.final(),
    ]);
    return JSON.parse(plain.toString('utf8'));
  }

  listSessions() {
    this.pruneExpired();
    return Array.from(this.sessions.values()).map((s) => ({
      id: s.id,
      label: s.label,
      pin: s.pin,
      count: s.links.length,
      exchanges: s.exchanges,
      createdAt: s.createdAt,
      expiresAt: s.expiresAt,
    }));
  }

  revokeSession(id) {
    return this.sessions.delete(id);
  }
}

/* -------------------------------------------------------------------------- */
/* 5. Per-Operator Subscription SLA Scoring & Auto-Switch Engine              */
/* -------------------------------------------------------------------------- */

function computeSlaScore(rec) {
  if (!rec || !rec.checks) return 50;
  const availRatio = Math.max(0, Math.min(1, rec.successes / Math.max(1, rec.checks)));
  const availScore = availRatio * 50;
  const latencyScore = rec.avgDelayMs != null
    ? Math.max(0, Math.min(25, 25 - (rec.avgDelayMs / 60)))
    : 12;
  const throttlePenalty = Math.min(20, (rec.throttledCount || 0) * 6);
  const speedBonus = rec.avgDownBps > 0 ? Math.min(25, (rec.avgDownBps / 1500000) * 25) : 12;
  return Math.max(0, Math.min(100, Math.round(availScore + latencyScore + Math.max(0, speedBonus - throttlePenalty))));
}

function recordOperatorSlaSample(store, networkKey, sample = {}) {
  const key = String(networkKey || detectNetworkContext().networkKey);
  const st = store.get();
  if (!st.operatorSla || typeof st.operatorSla !== 'object') st.operatorSla = {};
  if (!st.operatorSla[key]) st.operatorSla[key] = { nodes: {}, subs: {}, updatedAt: Date.now() };
  const bucket = st.operatorSla[key];
  const now = Date.now();

  const updateEntry = (map, itemId) => {
    if (!itemId) return;
    const prev = map[itemId] || {
      checks: 0,
      successes: 0,
      throttledCount: 0,
      avgDelayMs: null,
      avgDownBps: 0,
      score: 50,
      updatedAt: now,
    };
    prev.checks += 1;
    if (sample.ok !== false) prev.successes += 1;
    if (sample.throttled) prev.throttledCount += 1;
    if (Number.isFinite(sample.delayMs) && sample.delayMs > 0) {
      prev.avgDelayMs = prev.avgDelayMs == null
        ? Math.round(sample.delayMs)
        : Math.round(prev.avgDelayMs * 0.7 + sample.delayMs * 0.3);
    }
    if (Number.isFinite(sample.downBps) && sample.downBps > 0) {
      prev.avgDownBps = prev.avgDownBps > 0
        ? Math.round(prev.avgDownBps * 0.7 + sample.downBps * 0.3)
        : Math.round(sample.downBps);
    }
    prev.score = computeSlaScore(prev);
    prev.updatedAt = now;
    map[itemId] = prev;
  };

  if (sample.nodeId) updateEntry(bucket.nodes, sample.nodeId);
  const subId = sample.subscriptionId || (sample.nodeId && (store.findNode(sample.nodeId) || {}).subscriptionId);
  if (subId) updateEntry(bucket.subs, subId);
  bucket.updatedAt = now;
  store.save();
  return bucket;
}

function computeOperatorSlaReport(store, networkKey = null) {
  const ctx = detectNetworkContext();
  const key = String(networkKey || ctx.networkKey);
  const st = store.get();
  const bucket = (st.operatorSla && st.operatorSla[key]) || { nodes: {}, subs: {}, updatedAt: null };
  const subs = (st.subscriptions || []).map((s) => {
    const rec = bucket.subs[s.id] || { checks: 0, successes: 0, throttledCount: 0, avgDelayMs: null, avgDownBps: 0, score: 50 };
    return { id: s.id, name: s.name, ...rec };
  }).sort((a, b) => b.score - a.score);

  const nodes = (st.nodes || []).filter((n) => !n.quarantine).map((n) => {
    const rec = bucket.nodes[n.id] || { checks: 0, successes: 0, throttledCount: 0, avgDelayMs: null, avgDownBps: 0, score: 50 };
    return { id: n.id, name: n.name, subscriptionId: n.subscriptionId || null, ...rec };
  }).sort((a, b) => b.score - a.score);

  const ispProfile = (st.settings && st.settings.ispProfiles && st.settings.ispProfiles[key]) || null;
  return {
    networkKey: key,
    network: ctx,
    ispProfile,
    subs,
    nodes,
    bestSubId: subs[0] ? subs[0].id : null,
    bestNodeId: nodes[0] ? nodes[0].id : null,
    allNetworks: Object.keys(st.operatorSla || {}),
  };
}

/* -------------------------------------------------------------------------- */
/* 6. Domain Fronting & CDN Edge Mirror Finder                                */
/* -------------------------------------------------------------------------- */

const DEFAULT_FRONTING_EDGES = [
  { provider: 'Cloudflare', edgeIp: '104.16.132.229', frontSni: 'speed.cloudflare.com' },
  { provider: 'Cloudflare-Alt', edgeIp: '172.64.155.10', frontSni: 'cdn.cloudflare.net' },
  { provider: 'Fastly', edgeIp: 'fastly.jsdelivr.net', frontSni: 'cdn.jsdelivr.net' },
  { provider: 'CloudFront', edgeIp: 'd111111abcdef8.cloudfront.net', frontSni: 'cdn.static-assets.net' },
  { provider: 'Gcore', edgeIp: 'cdn.gcore.com', frontSni: 'gcore.com' },
];

async function probeCdnFronting({ targetHost = '', port = 443, edges = DEFAULT_FRONTING_EDGES, timeoutMs = 2200 } = {}) {
  const list = Array.isArray(edges) && edges.length ? edges : DEFAULT_FRONTING_EDGES;
  const results = await Promise.all(list.map(async (edge) => {
    const r = await probeTlsCanary(edge.edgeIp, Number(edge.port || port || 443), edge.frontSni, timeoutMs);
    return {
      provider: edge.provider || 'CDN',
      edgeIp: edge.edgeIp,
      port: Number(edge.port || port || 443),
      frontSni: edge.frontSni,
      targetHost: targetHost || '',
      ok: Boolean(r.ok),
      ms: r.ms,
      stage: r.stage,
    };
  }));
  results.sort((a, b) => ((b.ok ? 1 : 0) - (a.ok ? 1 : 0)) || ((a.ms || 9999) - (b.ms || 9999)));
  return results;
}

function applyFrontingToNode(node, { edgeIp, frontSni, targetHost } = {}) {
  if (!node || !node.outbound) throw new Error('ساختار نود معتبر نیست');
  const ob = JSON.parse(JSON.stringify(node.outbound));
  const origHost = targetHost || (ob.transport && ob.transport.headers && ob.transport.headers.Host) || (ob.tls && ob.tls.server_name) || node.host;
  if (edgeIp) {
    ob.server = String(edgeIp).trim();
    node.host = ob.server;
  }
  if (!ob.tls) ob.tls = { enabled: true };
  ob.tls.enabled = true;
  if (frontSni) ob.tls.server_name = String(frontSni).trim();
  if (!ob.transport) ob.transport = { type: 'ws', path: '/' };
  if (ob.transport.type === 'ws' || ob.transport.type === 'httpupgrade') {
    ob.transport.headers = { ...(ob.transport.headers || {}), Host: origHost };
  }
  node.outbound = ob;
  node.raw = outboundToShareLink(node);
  return node;
}

/* -------------------------------------------------------------------------- */
/* 7. Blackout / Emergency Low-Bandwidth Survival Constants                   */
/* -------------------------------------------------------------------------- */

const BLACKOUT_ESSENTIAL_DOMAINS = [
  'telegram.org',
  't.me',
  'web.telegram.org',
  'whatsapp.com',
  'whatsapp.net',
  'signal.org',
  'github.com',
  'cloudflare.com',
];

const BLACKOUT_BLOCK_DOMAINS = [
  'googlevideo.com',
  'nflxvideo.net',
  'netflix.com',
  'ttvnw.net',
  'tiktokcdn.com',
  'tiktokv.com',
  'steamcontent.com',
  'windowsupdate.com',
  'doubleclick.net',
  'googlesyndication.com',
];

/* -------------------------------------------------------------------------- */
/* 8. Distributed Dead-Drop Subscription Mirrors (HTTPS + DNS TXT)            */
/* -------------------------------------------------------------------------- */

function parseDeadDropPayload(rawTxt) {
  const txt = String(rawTxt || '').trim();
  if (!txt) return { type: 'empty', value: '' };
  const cleaned = txt.replace(/^["']|["']$/g, '').trim();
  if (cleaned.startsWith('https://') || cleaned.startsWith('http://')) {
    return { type: 'url', value: cleaned };
  }
  if (cleaned.startsWith('sayeban:')) {
    try {
      const decoded = Buffer.from(cleaned.slice(8), 'base64url').toString('utf8').trim();
      if (decoded.startsWith('http://') || decoded.startsWith('https://')) return { type: 'url', value: decoded };
      return { type: 'content', value: decoded };
    } catch {}
  }
  if (/^(?:vless|vmess|trojan|ss|hysteria2|hy2|tuic|wireguard):\/\//i.test(cleaned)) {
    return { type: 'content', value: cleaned };
  }
  return { type: 'content', value: cleaned };
}

async function resolveDeadDropSource(source, { fetchFn = null, resolveTxtFn = null } = {}) {
  const src = String(source || '').trim();
  if (!src) throw new Error('منبع Dead-Drop خالی است');
  const fetcher = fetchFn || (async (url) => {
    const res = await safeFetch(url, {}, { maxRedirects: 4, timeoutMs: 10000, maxBytes: 4 * 1024 * 1024 });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  });
  const txtResolver = resolveTxtFn || ((domain) => new Promise((resolve, reject) => {
    dns.resolveTxt(domain, (err, records) => (err ? reject(err) : resolve(records)));
  }));

  if (src.startsWith('dns-txt://') || (!src.includes('://') && /^[a-z0-9_.-]+\.[a-z]{2,}$/i.test(src))) {
    const domain = src.replace(/^dns-txt:\/\//i, '').split('/')[0];
    const records = await txtResolver(domain);
    const joined = (records || []).map((chunks) => (Array.isArray(chunks) ? chunks.join('') : String(chunks))).filter(Boolean);
    for (const rec of joined) {
      const parsed = parseDeadDropPayload(rec);
      if (parsed.type === 'url') {
        const text = await fetcher(parsed.value);
        return { text, source: `${domain} -> ${parsed.value}`, via: 'dns-txt-url' };
      }
      if (parsed.type === 'content' && parsed.value) {
        return { text: parsed.value, source: domain, via: 'dns-txt-inline' };
      }
    }
    throw new Error('هیچ رکورد معتبر اشتراک در DNS TXT پیدا نشد');
  }

  const text = await fetcher(src);
  return { text, source: src, via: 'https-mirror' };
}

async function fetchSubscriptionWithMirrors(sources = [], opts = {}) {
  const list = Array.from(new Set((Array.isArray(sources) ? sources : [sources]).map((x) => String(x || '').trim()).filter(Boolean)));
  if (!list.length) throw new Error('هیچ آدرس یا آینه‌ای برای اشتراک تعریف نشده است');
  const errors = [];
  for (const src of list) {
    try {
      const res = await resolveDeadDropSource(src, opts);
      if (res && res.text && res.text.trim()) return res;
    } catch (err) {
      errors.push(`${src}: ${err.message}`);
    }
  }
  throw new Error(`تمام آینه‌ها ناموفق بودند (${errors.slice(0, 2).join(' | ')})`);
}

/* -------------------------------------------------------------------------- */
/* 9. Single-Packet Authorization (SPA) & Port-Knock Client                   */
/* -------------------------------------------------------------------------- */

function buildSpaPacket({ secret = '', targetPort = 443, timestamp = Date.now(), nonce = null } = {}) {
  if (!secret) throw new Error('کلید مشترک SPA نمی‌تواند خالی باشد');
  const tsBuf = Buffer.alloc(8);
  tsBuf.writeBigUInt64BE(BigInt(Math.floor(Number(timestamp) || Date.now())));
  const nonceBuf = nonce ? Buffer.from(nonce).subarray(0, 8) : crypto.randomBytes(8);
  const body = Buffer.concat([
    Buffer.from('SYB1', 'ascii'),
    tsBuf,
    nonceBuf.length === 8 ? nonceBuf : Buffer.concat([nonceBuf, Buffer.alloc(8 - nonceBuf.length)]),
  ]);
  const mac = crypto
    .createHmac('sha256', String(secret))
    .update(Buffer.concat([body, Buffer.from(`:${Number(targetPort) || 443}`)]))
    .digest();
  return Buffer.concat([body, mac]);
}

async function sendSpaKnock(spaConfig = {}, host = '') {
  if (!spaConfig || !spaConfig.enabled || !host) return { sent: false, skipped: true };
  const mode = spaConfig.mode === 'sequence' ? 'sequence' : 'spa';

  if (mode === 'sequence') {
    const ports = (Array.isArray(spaConfig.sequencePorts) ? spaConfig.sequencePorts : String(spaConfig.sequencePorts || '').split(','))
      .map((p) => Number(String(p).trim()))
      .filter((p) => Number.isInteger(p) && p > 0 && p <= 65535)
      .slice(0, 8);
    if (!ports.length) return { sent: false, error: 'پورت‌های توالی Knock تعریف نشده است' };
    const delayMs = Math.max(20, Math.min(500, Number(spaConfig.delayMs) || 60));
    for (const kp of ports) {
      await new Promise((resolve) => {
        const s = new net.Socket();
        s.setTimeout(350);
        s.once('connect', () => { s.destroy(); resolve(); });
        s.once('timeout', () => { s.destroy(); resolve(); });
        s.once('error', () => { s.destroy(); resolve(); });
        try { s.connect(kp, host); } catch { resolve(); }
      });
      await new Promise((r) => setTimeout(r, delayMs));
    }
    return { sent: true, mode: 'sequence', host, ports };
  }

  const knockPort = Number(spaConfig.knockPort || 62201);
  const packet = buildSpaPacket({
    secret: spaConfig.secret || '',
    targetPort: Number(spaConfig.targetPort || 443),
  });
  await new Promise((resolve, reject) => {
    const sock = dgram.createSocket('udp4');
    sock.send(packet, knockPort, host, (err) => {
      try { sock.close(); } catch {}
      if (err) reject(err);
      else resolve();
    });
  });
  return { sent: true, mode: 'spa', host, knockPort, bytes: packet.length };
}

/* -------------------------------------------------------------------------- */
/* 10. Auto-Reality SNI Scanner (TLSv1.3 + HTTP/2 Target Finder)              */
/* -------------------------------------------------------------------------- */

const REALITY_SNI_CANDIDATES = [
  'www.microsoft.com',
  'www.apple.com',
  'dl.google.com',
  'cdn.cloudflare.net',
  'aws.amazon.com',
  'www.samsung.com',
  'addons.mozilla.org',
  'swdist.apple.com',
  'www.yahoo.com',
  'www.speedtest.net',
];

function probeRealitySni(sni, { host = '', port = 443, timeoutMs = 2400 } = {}) {
  const targetSni = String(sni || '').trim();
  const connectHost = String(host || targetSni).trim();
  return new Promise((resolve) => {
    const started = Date.now();
    let settled = false;
    let sock = null;
    const finish = (res) => {
      if (settled) return;
      settled = true;
      try { if (sock) sock.destroy(); } catch {}
      resolve(res);
    };
    try {
      sock = tls.connect({
        host: connectHost,
        port: Number(port) || 443,
        servername: targetSni,
        ALPNProtocols: ['h2', 'http/1.1'],
        minVersion: 'TLSv1.3',
        rejectUnauthorized: false,
      }, () => {
        const ms = Date.now() - started;
        const proto = typeof sock.getProtocol === 'function' ? sock.getProtocol() : '';
        const alpn = sock.alpnProtocol || '';
        const cert = typeof sock.getPeerCertificate === 'function' ? sock.getPeerCertificate(false) : {};
        const subject = (cert && cert.subject && cert.subject.CN) || '';
        const tls13 = proto === 'TLSv1.3';
        const h2 = alpn === 'h2';
        const realityReady = Boolean(tls13 && h2);
        finish({
          sni: targetSni,
          host: connectHost,
          port: Number(port) || 443,
          ok: tls13,
          realityReady,
          protocol: proto || 'unknown',
          tlsVersion: proto || 'unknown',
          tls13,
          alpn: alpn || 'none',
          h2,
          certCn: subject,
          ms,
          score: (tls13 ? 60 : 0) + (h2 ? 30 : 0) + Math.max(0, 10 - Math.floor(ms / 150)),
        });
      });
      sock.setTimeout(timeoutMs, () => {
        finish({
          sni: targetSni,
          host: connectHost,
          port: Number(port) || 443,
          ok: false,
          realityReady: false,
          protocol: 'timeout',
          tlsVersion: 'timeout',
          tls13: false,
          alpn: 'none',
          h2: false,
          certCn: '',
          ms: null,
          score: 0,
        });
      });
      sock.on('error', () => {
        finish({
          sni: targetSni,
          host: connectHost,
          port: Number(port) || 443,
          ok: false,
          realityReady: false,
          protocol: 'reset',
          tlsVersion: 'reset',
          tls13: false,
          alpn: 'none',
          h2: false,
          certCn: '',
          ms: null,
          score: 0,
        });
      });
    } catch {
      finish({
        sni: targetSni,
        host: connectHost,
        port: Number(port) || 443,
        ok: false,
        realityReady: false,
        protocol: 'error',
        tlsVersion: 'error',
        tls13: false,
        alpn: 'none',
        h2: false,
        certCn: '',
        ms: null,
        score: 0,
      });
    }
  });
}

async function scanRealitySniCandidates({
  host = '',
  port = 443,
  candidates = REALITY_SNI_CANDIDATES,
  timeoutMs = 2400,
  probeFn = null,
} = {}) {
  const list = Array.from(new Set((Array.isArray(candidates) && candidates.length ? candidates : REALITY_SNI_CANDIDATES).map((x) => String(x || '').trim()).filter(Boolean))).slice(0, 20);
  const prober = probeFn || probeRealitySni;
  const results = [];
  for (let i = 0; i < list.length; i += 5) {
    const batch = list.slice(i, i + 5);
    const out = await Promise.all(batch.map((sni) => prober(sni, { host, port, timeoutMs }).catch(() => ({
      sni, host: host || sni, port: Number(port) || 443, ok: false, realityReady: false, tls13: false, h2: false, ms: null, score: 0,
    }))));
    results.push(...out.map((item) => ({
      ...item,
      realityReady: item.realityReady !== undefined ? Boolean(item.realityReady) : Boolean(item.tls13 && item.h2),
      protocol: item.protocol || item.tlsVersion || (item.tls13 ? 'TLSv1.3' : ''),
    })));
  }
  results.sort((a, b) => {
    if (Boolean(a.realityReady) !== Boolean(b.realityReady)) return a.realityReady ? -1 : 1;
    if ((b.score || 0) !== (a.score || 0)) return (b.score || 0) - (a.score || 0);
    if (a.ok !== b.ok) return a.ok ? -1 : 1;
    return (a.ms || 99999) - (b.ms || 99999);
  });
  return {
    host: host || null,
    port: Number(port) || 443,
    best: results.find((r) => r.realityReady) || results.find((r) => r.ok) || results[0] || null,
    results,
  };
}

function applyRealitySniToNode(node, sniOrOpts, extraOpts = {}) {
  if (!node || !node.outbound) throw new Error('ساختار نود معتبر نیست');
  const opts = typeof sniOrOpts === 'string'
    ? { sni: sniOrOpts, server: extraOpts && extraOpts.applyDest ? sniOrOpts : (extraOpts && extraOpts.server) }
    : (sniOrOpts || {});
  const sni = String(opts.sni || '').trim();
  const server = String(opts.server || (opts.applyDest ? sni : '')).trim();
  const ob = JSON.parse(JSON.stringify(node.outbound));
  if (server) {
    ob.server = server;
    node.host = server;
  }
  if (!ob.tls) ob.tls = { enabled: true };
  ob.tls.enabled = true;
  if (sni) ob.tls.server_name = sni;
  if (ob.tls.reality && ob.tls.reality.handshake && server) {
    ob.tls.reality.handshake.server = server;
  }
  if (!ob.tls.utls) ob.tls.utls = { enabled: true, fingerprint: 'chrome' };
  node.outbound = ob;
  node.raw = outboundToShareLink(node);
  return node;
}

/* -------------------------------------------------------------------------- */
/* 11. Geo-ISP Auto Profile Manager & Telegram Bot Dead-Drop Pull             */
/* -------------------------------------------------------------------------- */

function captureGeoIspProfile(store, ctxOverride = null) {
  const ctx = ctxOverride || detectNetworkContext();
  const st = store.get();
  if (!st.settings.geoIspProfiles || typeof st.settings.geoIspProfiles !== 'object') {
    st.settings.geoIspProfiles = {};
  }
  const profile = {
    networkKey: ctx.networkKey,
    iface: ctx.iface || 'unknown',
    selected: st.selected || 'auto',
    fragmentEnabled: Boolean(st.settings.fragmentEnabled),
    fragmentPreset: st.settings.fragmentPreset || 'standard',
    fragmentFallbackDelay: st.settings.fragmentFallbackDelay || '200ms',
    recordFragment: Boolean(st.settings.recordFragment),
    remoteDns: st.settings.remoteDns || '1.1.1.1',
    stealthSchedule: (st.settings.trafficShaping && st.settings.trafficShaping.stealthSchedule) || 'off',
    updatedAt: Date.now(),
  };
  st.settings.geoIspProfiles[ctx.networkKey] = profile;
  store.addEvent('geo-isp', `پروفایل شبکه «${ctx.networkKey}» ذخیره شد`, { ok: true });
  store.save();
  return profile;
}

function applyGeoIspProfileForNetwork(store, ctxOverride = null) {
  const ctx = ctxOverride || detectNetworkContext();
  const st = store.get();
  const profiles = st.settings && st.settings.geoIspProfiles;
  const profile = profiles && profiles[ctx.networkKey];
  if (!profile) return { applied: false, networkKey: ctx.networkKey, profile: null };

  const nodeExists = profile.selected === 'auto'
    || ['warp', 'warp2', 'tor', 'psiphon', 'dnstt', 'i2p', 'icmp'].includes(profile.selected)
    || (st.nodes || []).some((n) => n.id === profile.selected);

  st.settings.fragmentEnabled = Boolean(profile.fragmentEnabled);
  st.settings.fragmentPreset = profile.fragmentPreset || 'standard';
  st.settings.fragmentFallbackDelay = profile.fragmentFallbackDelay || '200ms';
  st.settings.recordFragment = Boolean(profile.recordFragment);
  if (profile.remoteDns) st.settings.remoteDns = profile.remoteDns;
  if (profile.stealthSchedule) {
    st.settings.trafficShaping = { ...(st.settings.trafficShaping || {}), stealthSchedule: profile.stealthSchedule };
  }
  if (nodeExists && profile.selected) {
    st.selected = profile.selected;
  }
  store.addEvent('geo-isp', `پروفایل ذخیره‌شده شبکه «${ctx.networkKey}» اعمال شد`, { ok: true });
  store.save();
  return { applied: true, networkKey: ctx.networkKey, profile };
}

async function fetchTelegramBotDrop({
  botToken = '',
  chatId = '',
  offset = 0,
  fetchFn = null,
} = {}) {
  const token = String(botToken || '').trim();
  if (!token) throw new Error('توکن ربات تلگرام (Bot Token) وارد نشده است');
  const url = `https://api.telegram.org/bot${encodeURIComponent(token)}/getUpdates?limit=25${offset ? `&offset=${Number(offset) + 1}` : ''}`;
  const fetcher = fetchFn || (async (u) => {
    const res = await safeFetch(u, {}, { maxRedirects: 2, timeoutMs: 12000, allowedHosts: ['api.telegram.org'], maxBytes: 2 * 1024 * 1024 });
    if (!res.ok) throw new Error(`Telegram HTTP ${res.status}`);
    return await res.json();
  });
  const data = await fetcher(url);
  if (!data || !data.ok || !Array.isArray(data.result)) {
    throw new Error('پاسخ معتبر از Telegram Bot API دریافت نشد');
  }

  const texts = [];
  let maxUpdateId = Number(offset) || 0;
  const targetChat = String(chatId || '').trim();

  for (const upd of data.result) {
    if (upd.update_id && upd.update_id > maxUpdateId) maxUpdateId = upd.update_id;
    const msg = upd.message || upd.channel_post || upd.edited_message;
    if (!msg || !msg.text) continue;
    if (targetChat && String(msg.chat && msg.chat.id) !== targetChat && `@${String(msg.chat && msg.chat.username || '')}` !== targetChat) {
      continue;
    }
    const txt = String(msg.text).trim();
    if (/((?:vless|vmess|trojan|ss|hysteria2|hy2|tuic|anytls|wireguard|wg):\/\/|SAYEBAN_DROP_V1:|SAYEBAN-FRIEND-v1:)/i.test(txt)) {
      texts.push(txt);
    }
  }

  return {
    ok: true,
    messagesFound: texts.length,
    maxUpdateId,
    combinedText: texts.join('\n'),
  };
}

module.exports = {
  INTENSITY_PRESETS,
  DecoyChaffGenerator,
  buildQuicInitialPacket,
  probeUdpQuic,
  probeDohAndEch,
  detectCanaryShifts,
  runCanaryRadar,
  discoverNeighborSnis,
  adaptNodeTlsProfile,
  P2PShareManager,
  recordOperatorSlaSample,
  computeOperatorSlaReport,
  DEFAULT_FRONTING_EDGES,
  probeCdnFronting,
  applyFrontingToNode,
  BLACKOUT_ESSENTIAL_DOMAINS,
  BLACKOUT_BLOCK_DOMAINS,
  parseDeadDropPayload,
  resolveDeadDropSource,
  fetchSubscriptionWithMirrors,
  buildSpaPacket,
  sendSpaKnock,
  REALITY_SNI_CANDIDATES,
  probeRealitySni,
  scanRealitySniCandidates,
  applyRealitySniToNode,
  captureGeoIspProfile,
  applyGeoIspProfileForNetwork,
  fetchTelegramBotDrop,
};
