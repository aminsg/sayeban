'use strict';

const os = require('os');
const net = require('net');
const crypto = require('crypto');
const zlib = require('zlib');

/* -------------------------------------------------------------------------- */
/* 1. Network Context Detection (ISP / Local Interface Key)                    */
/* -------------------------------------------------------------------------- */

function detectNetworkContext() {
  const ifaces = os.networkInterfaces();
  const candidates = [];
  for (const [name, addrs] of Object.entries(ifaces || {})) {
    if (!Array.isArray(addrs)) continue;
    for (const addr of addrs) {
      if (!addr || addr.internal || addr.family !== 'IPv4') continue;
      if (/^(169\.254\.|172\.19\.)/.test(addr.address)) continue;
      const parts = addr.address.split('.');
      const subnet = parts.length === 4 ? `${parts[0]}.${parts[1]}.${parts[2]}.0/24` : addr.address;
      candidates.push({
        iface: name,
        ip: addr.address,
        subnet,
        mac: addr.mac || '00:00:00:00:00:00',
      });
    }
  }
  candidates.sort((a, b) => a.iface.localeCompare(b.iface));
  const primary = candidates[0] || { iface: 'default', ip: '127.0.0.1', subnet: 'local', mac: '00:00:00:00:00:00' };
  const rawKey = `${primary.subnet}|${primary.iface}`;
  const hash = crypto.createHash('sha1').update(rawKey).digest('hex').slice(0, 8);
  const networkKey = `net-${primary.subnet.replace(/[^0-9a-z]/gi, '_')}-${hash}`;
  return {
    networkKey,
    iface: primary.iface,
    ip: primary.ip,
    subnet: primary.subnet,
    interfaces: candidates,
  };
}

/* -------------------------------------------------------------------------- */
/* 2. Live DPI Fingerprinter & Fragment Auto-Tuner                             */
/* -------------------------------------------------------------------------- */

const FRAGMENT_STRATEGIES = [
  { id: 'standard', labelFa: 'استاندارد (200ms)', labelEn: 'Standard (200ms)', chunkSize: 32, delayMs: 25, fallbackDelay: '200ms', recordFragment: false },
  { id: 'mci_aggressive', labelFa: 'تهاجمی همراه/موبایل (100ms + Record)', labelEn: 'Mobile Aggressive (100ms + Record)', chunkSize: 5, delayMs: 20, fallbackDelay: '100ms', recordFragment: true },
  { id: 'irancell_balanced', labelFa: 'متعادل ایرانسل (250ms)', labelEn: 'Balanced Mobile (250ms)', chunkSize: 12, delayMs: 30, fallbackDelay: '250ms', recordFragment: false },
  { id: 'telecom_deep', labelFa: 'عمیق مخابرات/ADSL (350ms + Record)', labelEn: 'Deep Telecom (350ms + Record)', chunkSize: 3, delayMs: 35, fallbackDelay: '350ms', recordFragment: true },
];

/**
 * Builds a minimal, RFC-compliant TLS 1.2/1.3 ClientHello packet with a custom SNI.
 * Used exclusively to fingerprint middlebox behavior (RST/Drop vs ServerHello).
 */
function buildProbeClientHello(sni = 'www.cloudflare.com') {
  const hostBuf = Buffer.from(String(sni || 'www.cloudflare.com'), 'ascii');
  // SNI extension (0x0000)
  const sniEntry = Buffer.concat([Buffer.from([0x00]), Buffer.alloc(2), hostBuf]);
  sniEntry.writeUInt16BE(hostBuf.length, 1);
  const sniList = Buffer.concat([Buffer.alloc(2), sniEntry]);
  sniList.writeUInt16BE(sniEntry.length, 0);
  const sniExt = Buffer.concat([Buffer.from([0x00, 0x00]), Buffer.alloc(2), sniList]);
  sniExt.writeUInt16BE(sniList.length, 2);

  // Supported versions (TLS 1.3 + 1.2) + ALPN h2/http1.1 + EC point formats + Supported groups
  const extraExts = Buffer.from([
    0x00, 0x0b, 0x00, 0x02, 0x01, 0x00, // ec_point_formats
    0x00, 0x0a, 0x00, 0x06, 0x00, 0x04, 0x00, 0x1d, 0x00, 0x17, // supported_groups: x25519, secp256r1
    0x00, 0x10, 0x00, 0x0e, 0x00, 0x0c, 0x02, 0x68, 0x32, 0x08, 0x68, 0x74, 0x74, 0x70, 0x2f, 0x31, 0x2e, 0x31, // alpn
    0x00, 0x0d, 0x00, 0x06, 0x00, 0x04, 0x04, 0x03, 0x08, 0x04, // signature_algorithms
    0x00, 0x2b, 0x00, 0x05, 0x04, 0x03, 0x04, 0x03, 0x03, // supported_versions
  ]);

  const extensions = Buffer.concat([sniExt, extraExts]);
  const extLenBuf = Buffer.alloc(2);
  extLenBuf.writeUInt16BE(extensions.length, 0);

  const clientRandom = crypto.randomBytes(32);
  const cipherSuites = Buffer.from([
    0x00, 0x0a, // 5 suites (10 bytes)
    0x13, 0x01, // TLS_AES_128_GCM_SHA256
    0x13, 0x02, // TLS_AES_256_GCM_SHA384
    0xc0, 0x2b, // ECDHE_ECDSA_AES_128_GCM
    0xc0, 0x2f, // ECDHE_RSA_AES_128_GCM
    0xcc, 0xa9, // ECDHE_ECDSA_CHACHA20_POLY1305
  ]);
  const body = Buffer.concat([
    Buffer.from([0x03, 0x03]), // TLS 1.2 legacy version
    clientRandom,
    Buffer.from([0x00]), // session id len = 0
    cipherSuites,
    Buffer.from([0x01, 0x00]), // compression methods: null
    extLenBuf,
    extensions,
  ]);

  const handshake = Buffer.concat([
    Buffer.from([0x01, (body.length >> 16) & 0xff, (body.length >> 8) & 0xff, body.length & 0xff]),
    body,
  ]);

  const record = Buffer.concat([
    Buffer.from([0x16, 0x03, 0x01]),
    Buffer.alloc(2),
    handshake,
  ]);
  record.writeUInt16BE(handshake.length, 3);
  return { record, handshake };
}

function splitTlsRecords(handshake, chunkSize) {
  const out = [];
  const size = Math.max(2, Number(chunkSize) || 16);
  for (let i = 0; i < handshake.length; i += size) {
    const slice = handshake.subarray(i, i + size);
    const hdr = Buffer.from([0x16, 0x03, 0x01, (slice.length >> 8) & 0xff, slice.length & 0xff]);
    out.push(Buffer.concat([hdr, slice]));
  }
  return out;
}

function runTlsProbe({ host, port = 443, sni = 'www.cloudflare.com', chunkSize = 0, delayMs = 0, recordFragment = false, timeoutMs = 3500 }) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setNoDelay(true);
    const started = Date.now();
    let tcpMs = null;
    let done = false;
    const finish = (res) => {
      if (done) return;
      done = true;
      try { socket.destroy(); } catch {}
      resolve(res);
    };

    socket.setTimeout(timeoutMs);
    socket.once('timeout', () => {
      finish({ ok: false, stage: tcpMs === null ? 'tcp' : 'tls_timeout', tcpMs, elapsedMs: Date.now() - started, reason: tcpMs === null ? 'TCP timeout' : 'TLS ClientHello dropped/timeout' });
    });
    socket.once('error', (err) => {
      const code = err && err.code ? err.code : '';
      const stage = tcpMs === null ? 'tcp_error' : (/ECONNRESET|EPIPE/.test(code) ? 'dpi_rst' : 'tls_error');
      finish({ ok: false, stage, tcpMs, elapsedMs: Date.now() - started, reason: err.message || code });
    });
    socket.once('end', () => {
      finish({ ok: false, stage: tcpMs === null ? 'tcp_eof' : 'dpi_fin', tcpMs, elapsedMs: Date.now() - started, reason: 'Connection closed by remote/middlebox' });
    });

    socket.once('data', (chunk) => {
      const elapsedMs = Date.now() - started;
      // Valid TLS record starts with 0x16 (Handshake) or 0x15 (Alert)
      if (chunk && chunk.length >= 3 && chunk[0] === 0x16 && chunk[1] === 0x03) {
        finish({ ok: true, stage: 'server_hello', tcpMs, elapsedMs, bytes: chunk.length });
      } else if (chunk && chunk.length >= 3 && chunk[0] === 0x15) {
        finish({ ok: false, stage: 'tls_alert', tcpMs, elapsedMs, reason: 'TLS Alert received' });
      } else {
        finish({ ok: false, stage: 'unexpected_data', tcpMs, elapsedMs, reason: 'Non-TLS response' });
      }
    });

    socket.connect(Number(port), String(host), async () => {
      tcpMs = Date.now() - started;
      const { record, handshake } = buildProbeClientHello(sni);
      try {
        if (!chunkSize) {
          socket.write(record);
          return;
        }
        const parts = recordFragment
          ? splitTlsRecords(handshake, chunkSize)
          : (() => {
              const arr = [];
              for (let i = 0; i < record.length; i += chunkSize) arr.push(record.subarray(i, i + chunkSize));
              return arr;
            })();
        for (let i = 0; i < parts.length; i++) {
          if (done || socket.destroyed) return;
          socket.write(parts[i]);
          if (delayMs > 0 && i < parts.length - 1) {
            await new Promise((r) => setTimeout(r, delayMs));
          }
        }
      } catch (err) {
        finish({ ok: false, stage: 'write_error', tcpMs, elapsedMs: Date.now() - started, reason: err.message });
      }
    });
  });
}

async function probeDpiProfile({ host = '1.1.1.1', port = 443, sni = 'www.cloudflare.com', timeoutMs = 3200 } = {}) {
  const ctx = detectNetworkContext();
  const targetHost = String(host || '1.1.1.1').trim();
  const targetPort = Number(port) || 443;
  const targetSni = String(sni || 'www.cloudflare.com').trim();

  // Layer 1 + 2: Baseline unfragmented probe
  const baseline = await runTlsProbe({ host: targetHost, port: targetPort, sni: targetSni, timeoutMs });

  let dpiType = 'clean';
  if (!baseline.ok) {
    if (baseline.stage === 'tcp' || baseline.stage === 'tcp_error' || baseline.stage === 'tcp_eof') {
      dpiType = 'ip_port_block';
    } else if (baseline.stage === 'dpi_rst' || baseline.stage === 'dpi_fin') {
      dpiType = 'sni_rst_injection';
    } else if (baseline.stage === 'tls_timeout') {
      dpiType = 'sni_packet_drop';
    } else {
      dpiType = 'tls_interference';
    }
  }

  // Layer 3: Test Fragment strategies
  const strategyResults = [];
  for (const st of FRAGMENT_STRATEGIES) {
    const r = await runTlsProbe({
      host: targetHost,
      port: targetPort,
      sni: targetSni,
      chunkSize: st.chunkSize,
      delayMs: st.delayMs,
      recordFragment: st.recordFragment,
      timeoutMs,
    });
    strategyResults.push({
      id: st.id,
      labelFa: st.labelFa,
      labelEn: st.labelEn,
      fallbackDelay: st.fallbackDelay,
      recordFragment: st.recordFragment,
      ok: r.ok,
      stage: r.stage,
      tcpMs: r.tcpMs,
      elapsedMs: r.elapsedMs,
      reason: r.reason || null,
    });
  }

  const passing = strategyResults.filter((s) => s.ok).sort((a, b) => (a.elapsedMs || 9999) - (b.elapsedMs || 9999));
  const bestStrategy = passing[0] || null;
  const recommended = bestStrategy
    ? {
        fragmentEnabled: !baseline.ok || bestStrategy.id !== 'standard',
        fragmentPreset: bestStrategy.id,
        fragmentFallbackDelay: bestStrategy.fallbackDelay,
        recordFragment: bestStrategy.recordFragment,
      }
    : {
        fragmentEnabled: !baseline.ok,
        fragmentPreset: 'mci_aggressive',
        fragmentFallbackDelay: '100ms',
        recordFragment: true,
      };

  return {
    networkKey: ctx.networkKey,
    network: ctx,
    target: { host: targetHost, port: targetPort, sni: targetSni },
    baseline,
    dpiType,
    strategies: strategyResults,
    bestStrategy,
    recommended,
    testedAt: Date.now(),
  };
}

/* -------------------------------------------------------------------------- */
/* 3. Pre-Flight Fingerprint Drift Guard                                       */
/* -------------------------------------------------------------------------- */

function auditFingerprintDrift(node, platform = process.platform) {
  const warnings = [];
  if (!node || !node.outbound) {
    return { score: 0, riskLevel: 'high', warnings: [{ code: 'empty_node', level: 'error', messageFa: 'ساختار کانفیگ ناقص است.', messageEn: 'Missing outbound configuration.' }] };
  }
  const ob = node.outbound;
  const tls = ob.tls || {};
  const transport = ob.transport || {};

  if (tls.enabled) {
    const fp = tls.utls && tls.utls.enabled ? String(tls.utls.fingerprint || '').toLowerCase() : '';
    if (!fp) {
      warnings.push({
        code: 'missing_utls',
        level: 'high',
        messageFa: 'اثر انگشت uTLS تنظیم نشده است؛ الگوی TLS خام Node/Go به‌راحتی توسط DPI شناسایی می‌شود.',
        messageEn: 'uTLS fingerprint is missing; raw TLS ClientHello is easily fingerprinted by DPI.',
      });
    } else if (fp === 'random' || fp === 'randomized') {
      warnings.push({
        code: 'random_utls',
        level: 'medium',
        messageFa: 'اثر انگشت تصادفی (randomized) در برخی فایروال‌ها مشکوک تلقی می‌شود؛ chrome یا firefox طبیعی‌تر است.',
        messageEn: 'Randomized uTLS can trigger anomaly heuristics; chrome or firefox is more natural.',
      });
    } else if (platform === 'win32' && fp === 'safari') {
      warnings.push({
        code: 'os_fp_drift',
        level: 'medium',
        messageFa: 'اثر انگشت Safari روی ویندوز با سیستم‌عامل کاربر همخوانی ندارد (توصیه: chrome یا edge).',
        messageEn: 'Safari uTLS fingerprint mismatches Windows host OS (use chrome or edge).',
      });
    } else if (platform === 'linux' && (fp === 'ios' || fp === 'safari' || fp === 'edge')) {
      warnings.push({
        code: 'os_fp_drift',
        level: 'low',
        messageFa: `اثر انگشت «${fp}» روی لینوکس غیرعادی است (توصیه: chrome یا firefox).`,
        messageEn: `uTLS "${fp}" is uncommon on Linux (chrome or firefox recommended).`,
      });
    }

    const alpn = Array.isArray(tls.alpn) ? tls.alpn.map((x) => String(x).toLowerCase()) : [];
    if (transport.type === 'ws' && alpn.length && !alpn.includes('http/1.1')) {
      warnings.push({
        code: 'alpn_ws_mismatch',
        level: 'high',
        messageFa: 'ترنسپورت WebSocket نیاز به ALPN http/1.1 دارد اما فقط h2 تنظیم شده است (خطر Handshake Error).',
        messageEn: 'WebSocket transport requires http/1.1 ALPN but only h2 is set.',
      });
    }
    if (transport.type === 'grpc' && alpn.length && !alpn.includes('h2')) {
      warnings.push({
        code: 'alpn_grpc_mismatch',
        level: 'high',
        messageFa: 'ترنسپورت gRPC نیازمند ALPN h2 است.',
        messageEn: 'gRPC transport requires h2 in ALPN.',
      });
    }
    if (tls.insecure) {
      warnings.push({
        code: 'insecure_tls',
        level: 'medium',
        messageFa: 'allowInsecure روشن است که ریسک حمله MITM و شناسایی فعال را بالا می‌برد.',
        messageEn: 'allowInsecure is enabled, increasing MITM and active-probe risk.',
      });
    }
    if (tls.reality && tls.reality.enabled && !tls.server_name) {
      warnings.push({
        code: 'reality_no_sni',
        level: 'high',
        messageFa: 'Reality بدون SNI معتبر کار نمی‌کند و Handshakeهای ناموفق باعث سوختن IP سرور می‌شود.',
        messageEn: 'Reality requires a valid SNI to avoid detectable failed handshakes.',
      });
    }
  }

  const penalty = warnings.reduce((acc, w) => acc + (w.level === 'high' ? 35 : w.level === 'medium' ? 18 : 8), 0);
  const score = Math.max(0, 100 - penalty);
  const riskLevel = score >= 80 ? 'low' : score >= 50 ? 'medium' : 'high';
  return { score, riskLevel, warnings };
}

/* -------------------------------------------------------------------------- */
/* 5. ASN / Network-Scoped Clean IP Pool                                       */
/* -------------------------------------------------------------------------- */

function recordCleanIps(store, networkKey, endpoints = []) {
  const key = String(networkKey || detectNetworkContext().networkKey);
  const s = store.get();
  if (!s.cleanIpPool || typeof s.cleanIpPool !== 'object') s.cleanIpPool = {};
  const existing = Array.isArray(s.cleanIpPool[key]) ? s.cleanIpPool[key] : [];
  const byIp = new Map(existing.map((e) => [e.ip, e]));
  const now = Date.now();
  for (const ep of endpoints || []) {
    if (!ep || !ep.host || !ep.ok) continue;
    const prev = byIp.get(ep.host) || { ip: ep.host, port: Number(ep.port) || 443, failures: 0 };
    byIp.set(ep.host, {
      ip: ep.host,
      port: Number(ep.port) || prev.port || 443,
      ms: Number(ep.ms) || 999,
      failures: Math.max(0, (prev.failures || 0) - 1),
      updatedAt: now,
    });
  }
  const merged = Array.from(byIp.values())
    .sort((a, b) => (a.failures - b.failures) || (a.ms - b.ms))
    .slice(0, 30);
  s.cleanIpPool[key] = merged;
  store.save();
  return merged;
}

function pickCleanIpFromPool(store, networkKey, excludeIp = '') {
  const key = String(networkKey || detectNetworkContext().networkKey);
  const s = store.get();
  const list = (s.cleanIpPool && Array.isArray(s.cleanIpPool[key])) ? s.cleanIpPool[key] : [];
  if (!list.length) return null;
  const sorted = [...list].sort((a, b) => (a.failures - b.failures) || (a.ms - b.ms));
  const alt = sorted.find((x) => x.ip !== excludeIp);
  return alt || sorted[0];
}

function isCdnCandidateNode(node) {
  if (!node || !node.outbound) return false;
  const ob = node.outbound;
  if (!['vless', 'vmess', 'trojan'].includes(String(node.protocol || ob.type || '').toLowerCase())) return false;
  if (ob.tls && ob.tls.reality && ob.tls.reality.enabled) return false;
  return Boolean(ob.transport && ['ws', 'grpc', 'httpupgrade', 'http'].includes(ob.transport.type));
}

/* -------------------------------------------------------------------------- */
/* 7. Native Config Steganography (PNG + Cover Text)                           */
/* -------------------------------------------------------------------------- */

const STEGO_MAGIC = Buffer.from('SYBN1', 'ascii');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encryptStegoBytes(text, password = '') {
  const compressed = zlib.deflateSync(Buffer.from(String(text || ''), 'utf8'));
  const pass = String(password || '');
  if (!pass) {
    return Buffer.concat([STEGO_MAGIC, Buffer.from([0x00]), compressed]);
  }
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(pass, salt, 32);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(compressed), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([STEGO_MAGIC, Buffer.from([0x01]), salt, iv, tag, enc]);
}

function decryptStegoBytes(buf, password = '') {
  if (!Buffer.isBuffer(buf) || buf.length < 7) throw new Error('داده استگانوگرافی معتبر نیست');
  if (!buf.subarray(0, 5).equals(STEGO_MAGIC)) throw new Error('امضای Sayeban در فایل/متن پیدا نشد');
  const flag = buf[5];
  if (flag === 0x00) {
    return zlib.inflateSync(buf.subarray(6)).toString('utf8');
  }
  if (flag === 0x01) {
    const pass = String(password || '');
    if (!pass) throw new Error('این بسته رمزنگاری شده است؛ رمز عبور را وارد کنید');
    if (buf.length < 6 + 16 + 12 + 16 + 1) throw new Error('بسته رمزنگاری‌شده آسیب دیده است');
    const salt = buf.subarray(6, 22);
    const iv = buf.subarray(22, 34);
    const tag = buf.subarray(34, 50);
    const enc = buf.subarray(50);
    try {
      const key = crypto.scryptSync(pass, salt, 32);
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      const plain = Buffer.concat([decipher.update(enc), decipher.final()]);
      return zlib.inflateSync(plain).toString('utf8');
    } catch {
      throw new Error('رمز عبور اشتباه است یا محتوا تغییر کرده است');
    }
  }
  throw new Error('فرمت استگانوگرافی پشتیبانی نمی‌شود');
}

function encodeStegoPng(text, password = '') {
  const payload = encryptStegoBytes(text, password);
  const width = 96;
  const height = 96;
  // Build raw RGBA/RGB scanlines (color type 2 = RGB, 8-bit) with a smooth teal/indigo gradient
  const rows = [];
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + width * 3);
    row[0] = 0; // filter none
    for (let x = 0; x < width; x++) {
      const idx = 1 + x * 3;
      row[idx] = Math.min(255, 10 + Math.round((x / width) * 35));
      row[idx + 1] = Math.min(255, 30 + Math.round((y / height) * 165));
      row[idx + 2] = Math.min(255, 65 + Math.round(((x + y) / (width + height)) * 170));
    }
    rows.push(row);
  }
  const idat = zlib.deflateSync(Buffer.concat(rows));
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const b64Payload = payload.toString('base64');
  const textData = Buffer.from(`sayeban_profile\0${b64Payload}`, 'latin1');

  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('tEXt', textData),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
  return png;
}

function decodeStegoPng(pngBuffer, password = '') {
  if (!Buffer.isBuffer(pngBuffer) || pngBuffer.length < 16) throw new Error('فایل PNG معتبر نیست');
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (!pngBuffer.subarray(0, 8).equals(sig)) throw new Error('فایل ورودی فرمت PNG ندارد');
  let pos = 8;
  while (pos + 12 <= pngBuffer.length) {
    const len = pngBuffer.readUInt32BE(pos);
    const type = pngBuffer.subarray(pos + 4, pos + 8).toString('ascii');
    const dataStart = pos + 8;
    const dataEnd = dataStart + len;
    if (dataEnd + 4 > pngBuffer.length) break;
    if (type === 'tEXt') {
      const chunkData = pngBuffer.subarray(dataStart, dataEnd).toString('latin1');
      const nul = chunkData.indexOf('\0');
      if (nul > 0 && chunkData.slice(0, nul) === 'sayeban_profile') {
        const b64 = chunkData.slice(nul + 1);
        return decryptStegoBytes(Buffer.from(b64, 'base64'), password);
      }
    }
    pos = dataEnd + 4;
    if (type === 'IEND') break;
  }
  throw new Error('هیچ پروفایل پنهانی در این تصویر PNG پیدا نشد');
}

function encodeStegoCover(text, password = '', format = 'json') {
  const payload = encryptStegoBytes(text, password).toString('base64url');
  if (format === 'text') {
    // Wrap in innocent Persian diagnostic note with invisible marker token
    return `گزارش وضعیت شبکه و هواشناسی روزانه\nوضعیت: پایدار · دمای سرور: ۲۴ درجه\nکد پیگیری: SB-${payload}\n`;
  }
  return JSON.stringify({
    schema: 'telemetry.report/v2',
    generatedAt: new Date().toISOString(),
    metrics: { cpu: 14, mem: 42, latencyMs: 38 },
    traceId: payload,
  }, null, 2);
}

function decodeStegoCover(input, password = '') {
  const raw = String(input || '').trim();
  if (!raw) throw new Error('متن یا فایل استگانوگرافی خالی است');
  // Base64 PNG data URL
  if (/^data:image\/png;base64,/i.test(raw)) {
    const b64 = raw.replace(/^data:image\/png;base64,/i, '');
    return decodeStegoPng(Buffer.from(b64, 'base64'), password);
  }
  // Telemetry JSON cover
  if (raw.startsWith('{')) {
    try {
      const obj = JSON.parse(raw);
      if (obj && typeof obj.traceId === 'string') {
        return decryptStegoBytes(Buffer.from(obj.traceId, 'base64url'), password);
      }
    } catch {}
  }
  // Persian text cover
  const m = raw.match(/SB-([A-Za-z0-9_-]+)/);
  if (m) {
    return decryptStegoBytes(Buffer.from(m[1], 'base64url'), password);
  }
  throw new Error('فرمت پوششی معتبر در متن ورودی شناسایی نشد');
}

module.exports = {
  detectNetworkContext,
  FRAGMENT_STRATEGIES,
  buildProbeClientHello,
  probeDpiProfile,
  auditFingerprintDrift,
  recordCleanIps,
  pickCleanIpFromPool,
  isCdnCandidateNode,
  encodeStegoPng,
  decodeStegoPng,
  encodeStegoCover,
  decodeStegoCover,
};
