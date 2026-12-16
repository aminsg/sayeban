'use strict';

const { SUPPORTED_OUTBOUND_TYPES } = require('./importer');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const WG_KEY_RE = /^[A-Za-z0-9+/]{42}[AEIMQUYcgkosw048]=$/;
const TRANSPORTS = new Set(['ws', 'grpc', 'http', 'httpupgrade']);

function isHostValid(host) {
  const h = String(host || '').trim();
  if (!h || /\s/.test(h)) return false;
  if (/^\[?[0-9a-fA-F:]+\]?$/.test(h) && h.includes(':')) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) return h.split('.').every((p) => Number(p) <= 255);
  return /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*$/.test(h);
}

function checkTls(tls, issues, protocol) {
  if (!tls) {
    if (protocol === 'trojan') issues.push({ level: 'error', code: 'missing_tls', message: 'کانفیگ Trojan بدون TLS معمولاً کار نمی‌کند.', fix: 'مقدار tls را در کانفیگ فعال کنید.' });
    return;
  }
  if (!tls.enabled) return;
  if (!tls.server_name) issues.push({ level: 'warning', code: 'missing_sni', message: 'نام سرور TLS (SNI) خالی است.', fix: 'پارامتر sni را برابر دامنه سرور قرار دهید.' });
  if (tls.insecure) issues.push({ level: 'warning', code: 'insecure_tls', message: 'بررسی گواهی TLS غیرفعال است (insecure).', fix: 'در صورت امکان allowInsecure را خاموش کنید.' });
  if (tls.reality && tls.reality.enabled) {
    if (!tls.reality.public_key) issues.push({ level: 'error', code: 'reality_key', message: 'کلید عمومی Reality وجود ندارد.', fix: 'پارامتر pbk را از لینک اضافه کنید.' });
    if (!tls.utls || !tls.utls.enabled) issues.push({ level: 'warning', code: 'reality_utls', message: 'Reality بدون uTLS معمولاً رد می‌شود.', fix: 'utls را با fingerprint مثل chrome فعال کنید.' });
    if (tls.reality.short_id && !/^[0-9a-f]{0,16}$/i.test(tls.reality.short_id)) issues.push({ level: 'warning', code: 'reality_sid', message: 'short_id باید هگز و حداکثر ۱۶ کاراکتر باشد.' });
  }
}

/** Static compatibility check of one node against the bundled sing-box engine. */
function analyzeNode(node) {
  const issues = [];
  const out = (node && node.outbound) || {};
  const type = String(out.type || node.protocol || '').toLowerCase();
  if (!type) issues.push({ level: 'error', code: 'no_type', message: 'نوع پروتکل مشخص نیست.' });
  else if (!SUPPORTED_OUTBOUND_TYPES.has(type)) issues.push({ level: 'error', code: 'unsupported_protocol', message: `پروتکل ${type} توسط موتور داخلی پشتیبانی نمی‌شود.`, fix: 'از هسته دیگری (Custom Core) استفاده کنید یا کانفیگ دیگری انتخاب کنید.' });
  if (!isHostValid(out.server)) issues.push({ level: 'error', code: 'bad_host', message: 'آدرس سرور معتبر نیست.' });
  const port = Number(out.server_port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) issues.push({ level: 'error', code: 'bad_port', message: 'شماره پورت معتبر نیست.' });

  if (type === 'vless') {
    if (!UUID_RE.test(String(out.uuid || ''))) issues.push({ level: 'error', code: 'bad_uuid', message: 'UUID کانفیگ VLESS معتبر نیست.', fix: 'UUID را با فرمت 8-4-4-4-12 وارد کنید.' });
    if (out.flow && out.flow !== 'xtls-rprx-vision') issues.push({ level: 'warning', code: 'flow', message: `مقدار flow («${out.flow}») توسط sing-box پشتیبانی نمی‌شود.`, fix: 'flow را خالی یا xtls-rprx-vision بگذارید.' });
    if (out.flow && out.transport && out.transport.type !== 'tcp') issues.push({ level: 'error', code: 'flow_transport', message: 'flow فقط با ترنسپورت tcp/raw سازگار است.', fix: 'flow را حذف کنید.' });
  } else if (type === 'vmess') {
    if (!UUID_RE.test(String(out.uuid || ''))) issues.push({ level: 'error', code: 'bad_uuid', message: 'UUID کانفیگ VMess معتبر نیست.' });
  } else if (type === 'trojan') {
    if (!out.password) issues.push({ level: 'error', code: 'missing_password', message: 'رمز کانفیگ Trojan وجود ندارد.' });
    checkTls(out.tls, issues, 'trojan');
  } else if (type === 'shadowsocks') {
    if (!out.method) issues.push({ level: 'error', code: 'missing_method', message: 'روش رمزنگاری Shadowsocks مشخص نیست.' });
    if (!out.password) issues.push({ level: 'error', code: 'missing_password', message: 'رمز Shadowsocks وجود ندارد.' });
    if (out.method === 'none') issues.push({ level: 'warning', code: 'ss_none', message: 'Shadowsocks بدون رمزنگاری امن نیست.' });
  } else if (type === 'hysteria2') {
    if (!out.password) issues.push({ level: 'error', code: 'missing_password', message: 'رمز Hysteria2 وجود ندارد.' });
    checkTls(out.tls, issues, 'hysteria2');
  } else if (type === 'tuic') {
    if (!UUID_RE.test(String(out.uuid || ''))) issues.push({ level: 'error', code: 'bad_uuid', message: 'UUID کانفیگ TUIC معتبر نیست.' });
    if (!out.password) issues.push({ level: 'error', code: 'missing_password', message: 'رمز TUIC وجود ندارد.' });
    checkTls(out.tls, issues, 'tuic');
  } else if (type === 'wireguard') {
    if (!out.private_key) issues.push({ level: 'error', code: 'wg_private', message: 'کلید خصوصی WireGuard وجود ندارد.' });
    else if (!WG_KEY_RE.test(String(out.private_key))) issues.push({ level: 'warning', code: 'wg_private_format', message: 'فرمت کلید خصوصی WireGuard استاندارد نیست.' });
    if (!out.peer_public_key) issues.push({ level: 'error', code: 'wg_public', message: 'کلید عمومی WireGuard وجود ندارد.' });
    if (!Array.isArray(out.local_address) || !out.local_address.length) issues.push({ level: 'warning', code: 'wg_address', message: 'آدرس محلی WireGuard تنظیم نشده است.' });
  } else if (type === 'anytls') {
    if (!out.password) issues.push({ level: 'error', code: 'missing_password', message: 'رمز AnyTLS وجود ندارد.' });
    checkTls(out.tls, issues, 'anytls');
  } else if (type === 'socks' || type === 'http') {
    if (!out.server || !out.server_port) issues.push({ level: 'error', code: 'missing_server', message: 'اطلاعات سرور کامل نیست.' });
  }

  if (out.tls && out.tls.enabled && !['trojan', 'hysteria2', 'tuic', 'anytls'].includes(type)) checkTls(out.tls, issues, type);
  if (out.transport && out.transport.type && !TRANSPORTS.has(out.transport.type)) {
    issues.push({ level: 'error', code: 'bad_transport', message: `ترنسپورت ${out.transport.type} پشتیبانی نمی‌شود.` });
  }
  if (out.transport && out.transport.type === 'grpc' && !out.transport.service_name) {
    issues.push({ level: 'warning', code: 'grpc_service', message: 'نام سرویس gRPC خالی است.' });
  }

  const errors = issues.filter((i) => i.level === 'error');
  const warns = issues.filter((i) => i.level === 'warning');
  const unsupported = issues.some((i) => ['unsupported_protocol', 'bad_transport'].includes(i.code));
  let status = 'valid';
  if (errors.length) status = unsupported ? 'unsupported' : 'invalid';
  else if (warns.length) status = 'warning';
  const labels = { valid: 'سالم', warning: 'هشدار', invalid: 'نامعتبر', unsupported: 'پشتیبانی نمی‌شود' };
  return { status, label: labels[status], issues };
}

/** Canonical connection identity used for duplicate detection (name-independent). */
function nodeKey(node) {
  const out = (node && node.outbound) || {};
  const pick = {};
  const keys = [
    'type', 'server', 'server_port', 'uuid', 'password', 'method', 'security', 'alter_id', 'flow',
    'peer_public_key', 'private_key', 'pre_shared_key', 'local_address', 'username', 'version', 'plugin', 'plugin_opts',
  ];
  for (const k of keys) if (out[k] !== undefined && out[k] !== null && out[k] !== '') pick[k] = out[k];
  const normalize = (v) => {
    if (Array.isArray(v)) return v.map(normalize);
    if (v && typeof v === 'object') {
      const o = {};
      for (const k of Object.keys(v).sort()) {
        if (v[k] === undefined || v[k] === null || v[k] === '') continue;
        o[k] = normalize(v[k]);
      }
      return o;
    }
    if (typeof v === 'string') return v.trim();
    return v;
  };
  const norm = normalize(pick);
  norm.server = String(norm.server || '').toLowerCase();
  return JSON.stringify(norm);
}

module.exports = { analyzeNode, nodeKey, isHostValid };
