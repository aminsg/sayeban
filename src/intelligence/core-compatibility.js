'use strict';

const crypto = require('crypto');
const fs = require('fs');
const { execFileSync } = require('child_process');

const VERSION_CACHE = new Map();
const VERSION_ARGS = {
  'sing-box': ['version'],
  xray: ['version'],
  mihomo: ['-v'],
  hysteria: ['version'],
  gost: ['-V'],
};

function detectBinaryVersion(coreId, binaryPath) {
  if (!binaryPath || !fs.existsSync(binaryPath)) {
    return { version: null, raw: '', source: 'missing' };
  }
  let stat;
  try {
    stat = fs.statSync(binaryPath);
  } catch {
    return { version: null, raw: '', source: 'missing' };
  }
  const cacheKey = `${coreId}:${binaryPath}:${stat.size}:${Math.round(stat.mtimeMs)}`;
  if (VERSION_CACHE.has(cacheKey)) {
    return VERSION_CACHE.get(cacheKey);
  }
  const args = VERSION_ARGS[coreId] || ['--version'];
  let result;
  try {
    const out = execFileSync(binaryPath, args, {
      encoding: 'utf8',
      timeout: 2500,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const raw = String(out || '').trim().split(/\r?\n/)[0] || '';
    const m = raw.match(/\bv?(\d+\.\d+(?:\.\d+)?(?:-[A-Za-z0-9.]+)?)\b/);
    result = m
      ? { version: m[1], raw: raw.slice(0, 120), source: 'detected' }
      : { version: null, raw: raw.slice(0, 120), source: 'unparsed' };
  } catch (err) {
    result = { version: null, raw: String((err && err.message) || '').slice(0, 120), source: 'error' };
  }
  VERSION_CACHE.set(cacheKey, result);
  return result;
}

const CORE_ORDER = ['sing-box', 'xray', 'mihomo', 'hysteria', 'gost'];

/**
 * Real capability matrix aligned with the actual config generators in this repository:
 * - sing-box: src/config.js
 * - xray:     src/xray-config.js
 * - mihomo:   src/mihomo-config.js
 * - hysteria: src/v22-suite.js (buildHysteriaConfigYaml)
 * - gost:     src/v22-suite.js (buildGostConfigJson)
 */
const CORE_CAPABILITY_MATRIX = {
  'sing-box': {
    id: 'sing-box',
    name: 'sing-box',
    defaultVersion: '1.14.9',
    protocols: new Set(['vless', 'vmess', 'trojan', 'shadowsocks', 'socks', 'http', 'hysteria2', 'tuic', 'wireguard', 'ssh']),
    transports: new Set(['tcp', 'ws', 'grpc', 'httpupgrade', 'http', 'quic']),
    features: new Set([
      'vmess', 'vless', 'trojan', 'shadowsocks', 'socks', 'http', 'hysteria2', 'tuic', 'wireguard', 'ssh',
      'reality', 'xtls-vision', 'httpupgrade', 'websocket', 'grpc', 'tcp', 'udp', 'quic',
      'tls', 'utls', 'ech', 'mux', 'fragment', 'routing', 'dns-rules', 'tun',
    ]),
    priorityBase: 85,
  },
  xray: {
    id: 'xray',
    name: 'Xray-core',
    defaultVersion: '26.x',
    protocols: new Set(['vless', 'vmess', 'trojan', 'shadowsocks', 'socks', 'http', 'wireguard']),
    transports: new Set(['tcp', 'ws', 'grpc', 'xhttp', 'splithttp', 'httpupgrade', 'http', 'kcp', 'mkcp', 'quic']),
    features: new Set([
      'vmess', 'vless', 'trojan', 'shadowsocks', 'socks', 'http', 'wireguard',
      'reality', 'xtls-vision', 'xhttp', 'splithttp', 'httpupgrade', 'websocket', 'grpc', 'kcp',
      'tcp', 'udp', 'quic', 'tls', 'utls', 'mux', 'fragment', 'routing', 'dns-rules',
    ]),
    priorityBase: 82,
  },
  mihomo: {
    id: 'mihomo',
    name: 'Mihomo (Clash Meta)',
    defaultVersion: '1.19.x',
    protocols: new Set(['vless', 'vmess', 'trojan', 'shadowsocks', 'socks', 'http', 'hysteria2', 'tuic', 'wireguard']),
    transports: new Set(['tcp', 'ws', 'grpc', 'httpupgrade', 'http']),
    features: new Set([
      'vmess', 'vless', 'trojan', 'shadowsocks', 'socks', 'http', 'hysteria2', 'tuic', 'wireguard',
      'reality', 'xtls-vision', 'httpupgrade', 'websocket', 'grpc',
      'tcp', 'udp', 'tls', 'utls', 'routing', 'dns-rules', 'tun',
    ]),
    priorityBase: 76,
  },
  hysteria: {
    id: 'hysteria',
    name: 'Hysteria2 Core',
    defaultVersion: '2.x',
    protocols: new Set(['hysteria2']),
    transports: new Set(['quic', 'udp']),
    features: new Set(['hysteria2', 'quic', 'udp', 'tls']),
    priorityBase: 70,
  },
  gost: {
    id: 'gost',
    name: 'GoST v3',
    defaultVersion: '3.x',
    protocols: new Set(['socks', 'http', 'shadowsocks']),
    transports: new Set(['tcp', 'ws']),
    features: new Set(['socks', 'http', 'shadowsocks', 'tcp', 'udp', 'tls', 'websocket']),
    priorityBase: 55,
  },
};

function normalizeProtocol(node) {
  const ob = (node && node.outbound) || {};
  const rawProto = String((node && node.protocol) || ob.type || '').trim().toLowerCase();
  if (rawProto === 'hy2') return 'hysteria2';
  if (rawProto === 'ss') return 'shadowsocks';
  if (rawProto === 'socks5' || rawProto === 'socks4' || rawProto === 'socks4a') return 'socks';
  if (rawProto === 'wg' || rawProto === 'awg' || rawProto === 'amneziawg') return 'wireguard';
  return rawProto;
}

function normalizeTransport(node) {
  const ob = (node && node.outbound) || {};
  const tr = ob.transport || {};
  const raw = String(tr.type || (node && node.transport) || (node && node.net) || '').trim().toLowerCase();
  if (raw === 'websocket') return 'ws';
  if (raw === 'http-upgrade') return 'httpupgrade';
  if (raw === 'split-http') return 'splithttp';
  if (raw === 'mkcp') return 'kcp';
  if (raw) return raw;
  const proto = normalizeProtocol(node);
  if (proto === 'hysteria2' || proto === 'tuic') return 'quic';
  if (proto === 'wireguard') return 'udp';
  // Check raw share link hint when outbound transport is absent
  if (node && typeof node.raw === 'string') {
    const m = node.raw.match(/[?&](?:type|net)=([a-z0-9_-]+)/i);
    if (m) {
      const linkType = m[1].toLowerCase();
      if (linkType === 'websocket') return 'ws';
      if (linkType === 'mkcp') return 'kcp';
      return linkType;
    }
  }
  return 'tcp';
}

function computeConfigHash(node) {
  const ob = (node && node.outbound) || {};
  const tr = ob.transport || {};
  const tls = ob.tls || {};
  const sig = {
    p: normalizeProtocol(node),
    t: normalizeTransport(node),
    s: ob.server || (node && node.host) || '',
    port: Number(ob.server_port || (node && node.port) || 0),
    flow: ob.flow || '',
    tls: Boolean(tls.enabled),
    reality: Boolean(tls.reality && tls.reality.enabled),
    utls: Boolean(tls.utls && tls.utls.enabled),
    ech: Boolean(tls.ech && tls.ech.enabled),
    mux: Boolean(ob.multiplex && ob.multiplex.enabled),
    frag: Boolean(node && node.fragmentEnabled),
    xhttp: Boolean(tr.mode || (tr.type === 'xhttp') || (tr.type === 'splithttp')),
  };
  return crypto.createHash('sha256').update(JSON.stringify(sig)).digest('hex').slice(0, 16);
}

/**
 * Extracts actual required features & protocol-specific metadata from a parsed node.
 */
function extractNodeRequirements(node = {}) {
  const ob = node.outbound || {};
  const tr = ob.transport || {};
  const tls = ob.tls || {};
  const proto = normalizeProtocol(node);
  const transport = normalizeTransport(node);
  const features = new Set();
  const invalidFields = [];
  const unsupportedFields = [];

  if (proto) features.add(proto);

  // Transport feature
  if (transport === 'ws') features.add('websocket');
  else if (transport === 'grpc') features.add('grpc');
  else if (transport === 'xhttp') features.add('xhttp');
  else if (transport === 'splithttp') {
    features.add('splithttp');
    features.add('xhttp');
  } else if (transport === 'httpupgrade') features.add('httpupgrade');
  else if (transport === 'kcp' || transport === 'mkcp') features.add('kcp');
  else if (transport === 'quic') features.add('quic');
  else if (transport === 'udp') features.add('udp');
  else if (transport === 'tcp') features.add('tcp');

  // Protocol transport expectations
  if (proto === 'hysteria2' || proto === 'tuic' || proto === 'wireguard') {
    features.add('udp');
  }
  if (ob.network === 'udp' || ob.udp === true) features.add('udp');

  // TLS / Reality / uTLS / ECH
  if (tls.enabled || ['hysteria2', 'tuic'].includes(proto)) features.add('tls');
  if (tls.reality && tls.reality.enabled) {
    features.add('reality');
    if (!tls.reality.public_key) {
      invalidFields.push('tls.reality.public_key');
    }
  }
  if (tls.utls && tls.utls.enabled) features.add('utls');
  if (tls.ech && tls.ech.enabled) features.add('ech');

  // Flow (XTLS Vision)
  if (typeof ob.flow === 'string' && /xtls-rprx-vision/i.test(ob.flow)) {
    features.add('xtls-vision');
  }

  // Raw link fallback inspection for features not yet mapped on outbound
  const raw = typeof node.raw === 'string' ? node.raw : '';
  if (raw) {
    if (/[?&]security=reality\b/i.test(raw)) features.add('reality');
    if (/[?&]flow=xtls-rprx-vision/i.test(raw)) features.add('xtls-vision');
    if (/[?&]type=(xhttp|splithttp)\b/i.test(raw)) {
      features.add('xhttp');
      if (/splithttp/i.test(raw)) features.add('splithttp');
    }
    if (/[?&]type=httpupgrade\b/i.test(raw)) features.add('httpupgrade');
    if (/[?&]type=kcp\b/i.test(raw)) features.add('kcp');
    if (/[?&]ech=/i.test(raw)) features.add('ech');
    if (/[?&]fp=/i.test(raw) && !features.has('reality')) features.add('utls');
  }

  // Per-node mux / fragment
  if (ob.multiplex && ob.multiplex.enabled) features.add('mux');
  if (node.fragmentEnabled || (ob.fragment && ob.fragment.enabled)) features.add('fragment');

  // Validation checks
  const host = String(node.host || ob.server || '').trim();
  const port = Number(node.port || ob.server_port || 0);
  if (!proto) invalidFields.push('protocol');
  if (proto !== 'openvpn' && (!host || !Number.isInteger(port) || port < 1 || port > 65535)) {
    if (!host) invalidFields.push('server');
    if (!Number.isInteger(port) || port < 1 || port > 65535) invalidFields.push('server_port');
  }
  if ((proto === 'vless' || proto === 'vmess') && !ob.uuid && !node.uuid && !node.sybLocked) {
    invalidFields.push('uuid');
  }
  if (proto === 'trojan' && !ob.password && !node.sybLocked) {
    invalidFields.push('password');
  }
  if (proto === 'wireguard' && !ob.private_key && !node.sybLocked) {
    invalidFields.push('private_key');
  }
  if (tr.type && !['tcp', 'ws', 'grpc', 'http', 'httpupgrade', 'xhttp', 'splithttp', 'kcp', 'mkcp', 'quic'].includes(String(tr.type).toLowerCase())) {
    unsupportedFields.push(`transport:${tr.type}`);
  }
  if (proto === 'openvpn') {
    unsupportedFields.push('sidecar:openvpn');
  }

  // Extra preference metadata
  const prefersXray = features.has('xhttp') || features.has('splithttp') || features.has('kcp');
  const prefersSingbox = features.has('tuic') || features.has('ssh') || features.has('ech') || (proto === 'hysteria2');

  return {
    protocol: proto || 'unknown',
    transport,
    requiredFeatures: Array.from(features),
    invalidFields,
    unsupportedFields,
    prefersXray,
    prefersSingbox,
  };
}

/**
 * Analyzes a configuration against all 5 cores using actual feature compatibility
 * and installed binary availability.
 */
function analyzeConfigCompatibility(node, { installedCores = {}, coreVersions = {}, preferredCore = 'sing-box', mode = 'system' } = {}) {
  if (!node || typeof node !== 'object') {
    return {
      configId: null,
      configHash: null,
      protocol: 'unknown',
      transport: 'tcp',
      requiredFeatures: [],
      compatibleCores: [],
      incompatibleCores: [],
      recommendedCore: null,
      confidence: 0,
      status: 'invalid',
      ambiguous: false,
      reason: 'کانفیگ معتبر نیست.',
      reasonEn: 'Invalid configuration object.',
      invalidFields: ['config'],
      unsupportedFields: [],
    };
  }

  const req = extractNodeRequirements(node);
  const configHash = computeConfigHash(node);
  const compatibleCores = [];
  const incompatibleCores = [];

  for (const id of CORE_ORDER) {
    const cap = CORE_CAPABILITY_MATRIX[id];
    const installed = installedCores[id] === undefined ? true : Boolean(installedCores[id]);
    const version = coreVersions[id] || cap.defaultVersion;
    const missing = [];

    if (!cap.protocols.has(req.protocol)) {
      missing.push(`protocol:${req.protocol}`);
    }
    if (req.transport && req.transport !== 'tcp' && req.transport !== 'udp' && !cap.transports.has(req.transport)) {
      missing.push(`transport:${req.transport}`);
    }
    for (const feat of req.requiredFeatures) {
      if (!cap.features.has(feat)) {
        missing.push(feat);
      }
    }
    if (req.unsupportedFields.length) {
      missing.push(...req.unsupportedFields);
    }

    const uniqueMissing = Array.from(new Set(missing));
    if (uniqueMissing.length === 0) {
      let score = cap.priorityBase;
      if (installed) score += 20;
      if (req.prefersXray && id === 'xray') score += 18;
      if (req.prefersSingbox && id === 'sing-box') score += 12;
      if (req.protocol === 'hysteria2' && id === 'hysteria') score += 8;
      if (mode === 'tun' && cap.features.has('tun')) score += 6;
      if (id === preferredCore) score += 3;
      // Historical success boost only when hash matches
      if (node.coreMeta && node.coreMeta.lastSuccessfulCore === id && node.coreMeta.configHash === configHash) {
        score += 10;
      }
      compatibleCores.push({
        id,
        name: cap.name,
        version,
        compatible: true,
        installed,
        score,
        reasons: buildCompatibleReasons(id, req, version),
      });
    } else {
      incompatibleCores.push({
        id,
        name: cap.name,
        version,
        compatible: false,
        installed,
        missingFeatures: uniqueMissing,
        reasons: uniqueMissing.map((m) => `پشتیبانی نمی‌شود: ${m}`),
        reasonsEn: uniqueMissing.map((m) => `Unsupported: ${m}`),
      });
    }
  }

  compatibleCores.sort((a, b) => b.score - a.score);

  const installedCompatible = compatibleCores.filter((c) => c.installed);
  const bestInstalled = installedCompatible[0] || null;
  const bestOverall = compatibleCores[0] || null;
  const recommended = bestInstalled || bestOverall;

  let status = 'compatible';
  let ambiguous = false;
  let confidence = 0.9;
  let reason = '';
  let reasonEn = '';

  if (req.invalidFields.length && !node.sybLocked) {
    status = 'invalid';
    confidence = 0.2;
    reason = `فیلدهای ضروری کانفیگ ناقص یا نامعتبر است: ${req.invalidFields.join(', ')}`;
    reasonEn = `Missing or invalid required fields: ${req.invalidFields.join(', ')}`;
  } else if (compatibleCores.length === 0) {
    status = 'unsupported';
    confidence = 0.95;
    reason = req.protocol === 'openvpn'
      ? 'این سرور OpenVPN است و از طریق سایدکار اختصاصی OpenVPN اجرا می‌شود.'
      : `هیچ‌یک از ۵ هسته فعلی از ترکیب پروتکل «${req.protocol}» و ویژگی‌های (${req.requiredFeatures.join(', ')}) پشتیبانی نمی‌کنند.`;
    reasonEn = req.protocol === 'openvpn'
      ? 'OpenVPN nodes run via the dedicated OpenVPN sidecar.'
      : `No core supports protocol "${req.protocol}" with required features (${req.requiredFeatures.join(', ')}).`;
  } else if (!bestInstalled) {
    status = 'requires_install';
    confidence = 0.85;
    reason = `این کانفیگ با هسته ${bestOverall.name} سازگار است اما باینری آن هنوز نصب نشده.`;
    reasonEn = `Compatible with ${bestOverall.name}, but its binary is not installed yet.`;
  } else {
    if (installedCompatible.length >= 2 && Math.abs(installedCompatible[0].score - installedCompatible[1].score) <= 6) {
      ambiguous = true;
      confidence = 0.82;
    } else if (compatibleCores.length === 1) {
      confidence = 1.0;
    } else {
      confidence = 0.92;
    }
    if (compatibleCores.length === 1) {
      reason = `تمام ویژگی‌های موردنیاز (${req.requiredFeatures.join(', ')}) فقط توسط هسته ${recommended.name} پشتیبانی می‌شود.`;
      reasonEn = `Required features (${req.requiredFeatures.join(', ')}) are supported by ${recommended.name}.`;
    } else if (req.prefersXray && recommended.id === 'xray') {
      reason = `به‌دلیل استفاده از ویژگی‌های اختصاصی Xray (${req.requiredFeatures.filter((f) => ['xhttp', 'splithttp', 'kcp'].includes(f)).join(', ')})، هسته Xray پیشنهاد شد.`;
      reasonEn = `Xray is recommended for transport features (${req.requiredFeatures.filter((f) => ['xhttp', 'splithttp', 'kcp'].includes(f)).join(', ')}).`;
    } else {
      reason = `هسته ${recommended.name} تمام ویژگی‌های لازم (${req.requiredFeatures.join(', ')}) را پشتیبانی می‌کند و آماده اجرا است.`;
      reasonEn = `${recommended.name} supports all required features (${req.requiredFeatures.join(', ')}) and is installed.`;
    }
  }

  return {
    configId: node.id || null,
    configHash,
    protocol: req.protocol,
    transport: req.transport,
    requiredFeatures: req.requiredFeatures,
    invalidFields: req.invalidFields,
    unsupportedFields: req.unsupportedFields,
    compatibleCores,
    incompatibleCores,
    recommendedCore: recommended ? recommended.id : null,
    recommendedCoreInstalled: Boolean(bestInstalled),
    confidence: Number(confidence.toFixed(2)),
    status,
    ambiguous,
    reason,
    reasonEn,
    analyzedAt: Date.now(),
  };
}

function buildCompatibleReasons(coreId, req, version) {
  const cap = CORE_CAPABILITY_MATRIX[coreId];
  const parts = [`${cap.name} (${version}) supports ${req.protocol}`];
  if (req.transport && req.transport !== 'tcp') parts.push(`transport ${req.transport}`);
  const special = req.requiredFeatures.filter((f) => ['reality', 'xhttp', 'splithttp', 'xtls-vision', 'ech', 'fragment', 'mux'].includes(f));
  if (special.length) parts.push(`features: ${special.join(', ')}`);
  return parts;
}

/**
 * Updates node.coreMeta safely, invalidating historical test/success records
 * when the config hash or core version changes.
 */
function annotateNodeCoreMeta(node, opts = {}) {
  if (!node || typeof node !== 'object') return node;
  const analysis = analyzeConfigCompatibility(node, opts);
  const prev = node.coreMeta && typeof node.coreMeta === 'object' ? node.coreMeta : {};
  const coreVersions = opts.coreVersions || {};
  const sameConfig = prev.configHash && prev.configHash === analysis.configHash;
  const lastOkCore = sameConfig ? (prev.lastSuccessfulCore || null) : null;
  const lastOkVer = sameConfig ? (prev.lastSuccessfulCoreVersion || null) : null;
  const verChanged = lastOkCore && lastOkVer && coreVersions[lastOkCore] && coreVersions[lastOkCore] !== lastOkVer;

  node.coreMeta = {
    detectedProtocol: analysis.protocol,
    transport: analysis.transport,
    requiredFeatures: analysis.requiredFeatures,
    compatibleCores: analysis.compatibleCores.map((c) => c.id),
    recommendedCore: analysis.recommendedCore,
    confidence: analysis.confidence,
    compatibilityStatus: analysis.status,
    configHash: analysis.configHash,
    reason: analysis.reason,
    reasonEn: analysis.reasonEn,
    lastSuccessfulCore: verChanged ? null : lastOkCore,
    lastSuccessfulCoreVersion: verChanged ? null : lastOkVer,
    lastTestedCore: sameConfig ? (prev.lastTestedCore || null) : null,
    lastTestResult: sameConfig ? (prev.lastTestResult || null) : null,
    updatedAt: Date.now(),
  };
  return analysis;
}

module.exports = {
  CORE_ORDER,
  CORE_CAPABILITY_MATRIX,
  normalizeProtocol,
  normalizeTransport,
  computeConfigHash,
  extractNodeRequirements,
  analyzeConfigCompatibility,
  annotateNodeCoreMeta,
  detectBinaryVersion,
};
