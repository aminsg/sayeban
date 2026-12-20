'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SENSITIVE_KEY_RE = /(password|passwd|pinHash|pinSalt|privateKey|private_key|secret|token|botToken|licenseKey|apiKey|authorization|cookie|passphrase)/i;

/**
 * Deeply redacts secret values before logging, exporting diagnostics, or sending public state.
 */
function redactSecrets(value, depth = 0) {
  if (depth > 8 || value === null || value === undefined) return value;
  if (typeof value === 'string') {
    let s = value;
    s = s.replace(/\bBearer\s+\S+/gi, 'Bearer [REDACTED]');
    s = s.replace(/\bbot\d{6,}:[A-Za-z0-9_-]{8,}/g, 'bot[REDACTED]');
    s = s.replace(/(https?:\/\/)[^/\s:@]+:[^/\s@]+@/gi, '$1[REDACTED]@');
    s = s.replace(/([?&](?:token|access_token|api_?key|key|secret|pass|password|passwd|auth|sig|signature)=)[^&#\s]+/gi, '$1[REDACTED]');
    s = s.replace(/((?:password|passwd|token|secret|api_?key|private_?key|innerPrivateKey|botToken|passphrase|authorization)\s*[:=]\s*["']?)([^\s"',;]+)/gi, '$1[REDACTED]');
    return s;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSecrets(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_KEY_RE.test(k) && v) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactSecrets(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

/**
 * AES-256-GCM Secret Vault for encrypting sensitive credentials at rest.
 */
class SecretVault {
  constructor(dataDir) {
    this.file = path.join(dataDir, 'secret-vault.v3.json');
    this.key = null;
    this.cache = null;
  }

  exists() {
    return fs.existsSync(this.file);
  }

  isUnlocked() {
    return Boolean(this.key);
  }

  _deriveKey(passphrase, salt) {
    return crypto.scryptSync(String(passphrase), salt, 32);
  }

  _saveEncrypted(mapObj) {
    if (!this.key) throw new Error('صندوقچه کلید قفل است.');
    const salt = this._salt || crypto.randomBytes(16);
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.key, iv);
    const ct = Buffer.concat([cipher.update(JSON.stringify(mapObj), 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    const env = {
      version: 3,
      alg: 'AES-256-GCM',
      salt: salt.toString('base64'),
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      data: ct.toString('base64'),
      updatedAt: Date.now(),
    };
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(env, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, this.file);
    this._salt = salt;
    this.cache = { ...mapObj };
  }

  initOrUnlock(passphrase) {
    const pass = String(passphrase || '');
    if (pass.length < 4) throw new Error('رمز صندوقچه باید حداقل ۴ نویسه باشد.');
    if (!this.exists()) {
      this._salt = crypto.randomBytes(16);
      this.key = this._deriveKey(pass, this._salt);
      this._saveEncrypted({});
      return { ok: true, created: true, keys: [] };
    }
    const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
    const salt = Buffer.from(raw.salt, 'base64');
    const iv = Buffer.from(raw.iv, 'base64');
    const tag = Buffer.from(raw.tag, 'base64');
    const data = Buffer.from(raw.data, 'base64');
    const key = this._deriveKey(pass, salt);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const pt = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
    this._salt = salt;
    this.key = key;
    this.cache = JSON.parse(pt || '{}');
    return { ok: true, created: false, keys: Object.keys(this.cache) };
  }

  lock() {
    this.key = null;
    this.cache = null;
    return { ok: true, locked: true };
  }

  set(name, value) {
    if (!this.key) throw new Error('صندوقچه کلید قفل است.');
    const k = String(name || '').trim().slice(0, 80);
    if (!k) throw new Error('نام کلید خالی است.');
    const next = { ...(this.cache || {}), [k]: String(value ?? '') };
    this._saveEncrypted(next);
    return { ok: true, ref: `vault:${k}` };
  }

  get(name) {
    if (!this.key || !this.cache) throw new Error('صندوقچه کلید قفل است.');
    return Object.prototype.hasOwnProperty.call(this.cache, name) ? this.cache[name] : null;
  }

  listKeys() {
    if (!this.key || !this.cache) return [];
    return Object.keys(this.cache);
  }

  status() {
    return {
      exists: this.exists(),
      unlocked: this.isUnlocked(),
      count: this.isUnlocked() ? this.listKeys().length : 0,
      keys: this.listKeys(),
    };
  }
}

function sha256File(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

module.exports = {
  SecretVault,
  redactSecrets,
  sha256File,
};
