'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function keyFile(dataDir) { return path.join(dataDir, '.secret.key'); }
function secretsFile(dataDir) { return path.join(dataDir, 'secrets.enc'); }

function ensureKey(dataDir) {
  const file = keyFile(dataDir);
  try {
    if (fs.existsSync(file)) {
      const buf = fs.readFileSync(file);
      if (buf.length === 32) return buf;
    }
  } catch {}
  const k = crypto.randomBytes(32);
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(file, k, { mode: 0o600 });
  try { fs.chmodSync(file, 0o600); } catch {}
  return k;
}

function encrypt(dataDir, plain) {
  const key = ensureKey(dataDir);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(String(plain || ''), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString('base64');
}

function decrypt(dataDir, payload) {
  if (!payload) return '';
  try {
    const key = ensureKey(dataDir);
    const buf = Buffer.from(payload, 'base64');
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const enc = buf.subarray(28);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return decipher.update(enc, undefined, 'utf8') + decipher.final('utf8');
  } catch {
    return '';
  }
}

function loadSecrets(dataDir) {
  try {
    if (fs.existsSync(secretsFile(dataDir))) {
      const raw = fs.readFileSync(secretsFile(dataDir), 'utf8');
      const json = decrypt(dataDir, raw);
      return json ? JSON.parse(json) : {};
    }
  } catch {}
  return {};
}

function saveSecrets(dataDir, secrets) {
  fs.mkdirSync(dataDir, { recursive: true });
  const payload = encrypt(dataDir, JSON.stringify(secrets || {}));
  fs.writeFileSync(secretsFile(dataDir), payload, { mode: 0o600 });
  try { fs.chmodSync(secretsFile(dataDir), 0o600); } catch {}
}

function getSecret(dataDir, key) {
  const s = loadSecrets(dataDir);
  return Object.prototype.hasOwnProperty.call(s, key) ? s[key] : '';
}

function setSecret(dataDir, key, value) {
  const s = loadSecrets(dataDir);
  if (value === null || value === undefined || value === '') delete s[key];
  else s[key] = value;
  saveSecrets(dataDir, s);
}

module.exports = { ensureKey, encrypt, decrypt, loadSecrets, saveSecrets, getSecret, setSecret };
