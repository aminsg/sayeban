'use strict';

const crypto = require('crypto');
const zlib = require('zlib');

/**
 * Pure-Node End-to-End Encrypted QR Sync helper.
 * Byte-for-byte wire-compatible with Android's `CryptoSync.kt`:
 * - Envelope: `{"v":"sayeban-e2e-v1","iter":100000,"salt":"<b64>","iv":"<b64>","ct":"<b64>"}`
 *   where `ct` = ciphertext || 16-byte GCM authTag (matches Java AES/GCM/NoPadding).
 * - Compression: `z:` + URL-safe Base64 (no padding) of RFC 1950 zlib deflate (level 9).
 * - Multi-frame QR: `SYBQR1:<idx>/<total>:<6-hex-sid>:<chunk>` (chunkSize 80..220).
 */

const MAGIC = 'sayeban-e2e-v1';
const QR_FRAME_PREFIX = 'SYBQR1:';
const COMPRESSED_PREFIX = 'z:';
const ITERATIONS = 100000;
const KEY_BYTES = 32;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const TAG_BYTES = 16;

function deriveKey(password, salt, iterations = ITERATIONS) {
  return crypto.pbkdf2Sync(String(password), salt, iterations, KEY_BYTES, 'sha256');
}

function toBase64UrlNoPad(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str) {
  let s = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return Buffer.from(s, 'base64');
}

function encryptEnvelope(plainText, password) {
  const pwd = String(password || '');
  if (pwd.length < 6) throw new Error('رمز عبور باید حداقل ۶ کاراکتر باشد.');
  const salt = crypto.randomBytes(SALT_BYTES);
  const iv = crypto.randomBytes(IV_BYTES);
  const key = deriveKey(pwd, salt, ITERATIONS);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(Buffer.from(String(plainText), 'utf8')), cipher.final()]);
  const tag = cipher.getAuthTag();
  const ct = Buffer.concat([encrypted, tag]);
  return JSON.stringify({
    v: MAGIC,
    iter: ITERATIONS,
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    ct: ct.toString('base64'),
  });
}

function decryptEnvelope(payload, password) {
  const pwd = String(password || '');
  if (pwd.length < 6) throw new Error('رمز عبور باید حداقل ۶ کاراکتر باشد.');
  let obj;
  try {
    obj = JSON.parse(String(payload || '').trim());
  } catch {
    throw new Error('ساختار بسته رمزنگاری‌شده نامعتبر است.');
  }
  if (!obj || obj.v !== MAGIC) {
    throw new Error('نسخه یا فرمت بسته رمزنگاری‌شده پشتیبانی نمی‌شود.');
  }
  const rawIter = Number(obj.iter || ITERATIONS);
  const iter = Number.isFinite(rawIter) ? Math.max(10000, Math.min(500000, Math.floor(rawIter))) : ITERATIONS;
  const salt = Buffer.from(String(obj.salt || ''), 'base64');
  const iv = Buffer.from(String(obj.iv || ''), 'base64');
  const ctFull = Buffer.from(String(obj.ct || ''), 'base64');
  if (salt.length < 8 || iv.length !== IV_BYTES || ctFull.length <= TAG_BYTES) {
    throw new Error('داده‌های رمزنگاری‌شده ناقص یا آسیب‌دیده هستند.');
  }
  const encrypted = ctFull.subarray(0, ctFull.length - TAG_BYTES);
  const tag = ctFull.subarray(ctFull.length - TAG_BYTES);
  const key = deriveKey(pwd, salt, iter);
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  } catch {
    throw new Error('رمز عبور اشتباه است یا بسته دستکاری شده است.');
  }
}

function compressText(raw) {
  const input = Buffer.from(String(raw || ''), 'utf8');
  const deflated = zlib.deflateSync(input, { level: zlib.constants.Z_BEST_COMPRESSION });
  return `${COMPRESSED_PREFIX}${toBase64UrlNoPad(deflated)}`;
}

function decompressText(raw) {
  const str = String(raw || '');
  if (!str.startsWith(COMPRESSED_PREFIX)) return str;
  const bytes = fromBase64Url(str.slice(COMPRESSED_PREFIX.length));
  return zlib.inflateSync(bytes, { maxOutputLength: 2 * 1024 * 1024 }).toString('utf8');
}

function splitForQr(encryptedPayload, chunkSize = 180) {
  const safeChunk = Math.max(80, Math.min(220, Number(chunkSize) || 180));
  const sid = crypto.randomBytes(3).toString('hex');
  const str = String(encryptedPayload || '');
  const chunks = [];
  for (let i = 0; i < str.length; i += safeChunk) {
    chunks.push(str.slice(i, i + safeChunk));
  }
  if (!chunks.length) chunks.push('');
  const total = chunks.length;
  return chunks.map((part, idx) => `${QR_FRAME_PREFIX}${idx + 1}/${total}:${sid}:${part}`);
}

function parseQrFrame(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed.startsWith(QR_FRAME_PREFIX)) return null;
  const rest = trimmed.slice(QR_FRAME_PREFIX.length);
  const firstColon = rest.indexOf(':');
  if (firstColon <= 0) return null;
  const secondColon = rest.indexOf(':', firstColon + 1);
  if (secondColon <= firstColon + 1) return null;
  const indexTotal = rest.slice(0, firstColon).split('/');
  if (indexTotal.length !== 2) return null;
  const index = Number(indexTotal[0]);
  const total = Number(indexTotal[1]);
  if (!Number.isInteger(index) || !Number.isInteger(total) || index < 1 || index > total || total < 1 || total > 64) {
    return null;
  }
  const sessionId = rest.slice(firstColon + 1, secondColon).trim();
  if (!sessionId) return null;
  const chunk = rest.slice(secondColon + 1);
  return { index, total, sessionId, chunk };
}

function reassembleQrFrames(frames) {
  if (!Array.isArray(frames) || !frames.length) return null;
  const parsed = frames.map((f) => (typeof f === 'string' ? parseQrFrame(f) : f)).filter(Boolean);
  if (!parsed.length) return null;
  const first = parsed[0];
  const map = new Map();
  for (const fr of parsed) {
    if (fr.sessionId === first.sessionId && fr.total === first.total) {
      map.set(fr.index, fr.chunk);
    }
  }
  if (map.size < first.total) return null;
  let out = '';
  for (let i = 1; i <= first.total; i++) {
    if (!map.has(i)) return null;
    out += map.get(i);
  }
  return out;
}

function buildEncryptedQrFrames(plainJson, password, chunkSize = 180) {
  const compressed = compressText(plainJson);
  const envelope = encryptEnvelope(compressed, password);
  const frames = splitForQr(envelope, chunkSize);
  return { envelope, frames };
}

function decodeEncryptedQrPayload(envelopeOrFrames, password) {
  let envelope = '';
  if (Array.isArray(envelopeOrFrames)) {
    envelope = reassembleQrFrames(envelopeOrFrames) || '';
    if (!envelope) throw new Error('فریم‌های QR ناقص هستند یا به یک نشست تعلق ندارند.');
  } else {
    const raw = String(envelopeOrFrames || '').trim();
    if (raw.includes(QR_FRAME_PREFIX)) {
      const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      envelope = reassembleQrFrames(lines) || '';
      if (!envelope) throw new Error('فریم‌های QR ناقص هستند یا به یک نشست تعلق ندارند.');
    } else {
      envelope = raw;
    }
  }
  const decrypted = decryptEnvelope(envelope, password);
  return decompressText(decrypted);
}

/**
 * Stability-aware node score (lower is better).
 * Combines latest/average latency with jitter and timeout penalty from history samples.
 */
function computeStabilityScore(result) {
  if (!result || typeof result !== 'object') return Number.POSITIVE_INFINITY;
  const hist = Array.isArray(result.history) ? result.history : [];
  const okSamples = hist
    .map((h) => Number((h && (h.realDelay ?? h.tcp ?? h.ms)) || 0))
    .filter((v) => Number.isFinite(v) && v > 0);
  const current = Number(result.realDelay ?? result.tcp ?? 0);
  if (current > 0 && !okSamples.length) okSamples.push(current);
  if (!okSamples.length) return Number.POSITIVE_INFINITY;
  const avg = okSamples.reduce((a, b) => a + b, 0) / okSamples.length;
  const variance = okSamples.length > 1
    ? okSamples.reduce((sum, v) => sum + ((v - avg) ** 2), 0) / okSamples.length
    : 0;
  const jitter = Math.sqrt(variance);
  const failCount = hist.filter((h) => h && h.ok === false).length;
  const failRate = hist.length > 0 ? (failCount / hist.length) : (result.ok === false ? 1 : 0);
  return Math.round(avg + (jitter * 0.65) + (failRate * 450));
}

module.exports = {
  MAGIC,
  QR_FRAME_PREFIX,
  COMPRESSED_PREFIX,
  encryptEnvelope,
  decryptEnvelope,
  compressText,
  decompressText,
  splitForQr,
  parseQrFrame,
  reassembleQrFrames,
  buildEncryptedQrFrames,
  decodeEncryptedQrPayload,
  computeStabilityScore,
};
