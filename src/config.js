'use strict';

const fs = require('fs');
const path = require('path');
const net = require('net');
const { domainToASCII } = require('url');
const { ensureDir } = require('./paths');
const { BLACKOUT_ESSENTIAL_DOMAINS, BLACKOUT_BLOCK_DOMAINS } = require('./circumvention-extra');
const {
  pickRotatedFingerprint,
  buildAnyTlsPaddingScheme,
  normalizeHopPorts,
  normalizeHopInterval,
  buildDnsPoolServers,
} = require('./anti-dpi-v43');

function resolveBootstrapIp(settings) {
  const raw = String((settings && settings.bootstrapDns) || '').trim();
  if (!raw || raw === 'local' || raw === 'os') return null;
  const v = net.isIP(raw);
  return v === 4 || v === 6 ? raw : null;
}

function ipToHostCidr(ip) {
  return ip.includes(':') ? `${ip}/128` : `${ip}/32`;
}

function normalizeSiteProfiles(settings) {
  const list = Array.isArray(settings && settings.siteProfiles) ? settings.siteProfiles : [];
  return list
    .filter((p) => p && p.enabled !== false)
    .map((p) => ({
      id: String(p.id || ''),
      domain: normalizeDomain(p.domain),
      action: ['direct', 'proxy', 'block', 'warp'].includes(p.action) ? p.action : 'proxy',
      dns: String(p.dns || '').trim(),
      note: String(p.note || '').trim().slice(0, 120),
    }))
    .filter((p) => p.domain);
}

const FALLBACK_IRAN = ['aparat.com', 'digikala.com', 'divar.ir', 'filimo.com', 'namava.ir', 'varzesh3.com', 'snapp.ir', 'alibaba.ir', 'cafebazaar.ir'];
const FALLBACK_ADS = ['doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'adnxs.com', 'criteo.com', 'taboola.com', 'outbrain.com', 'yektanet.com'];

function readSeed(resourcesDir, name, fallback) {
  try {
    const file = path.join(resourcesDir, 'seed', name);
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).map((l) => l.trim().toLowerCase());
    const list = lines.filter((l) => l && !l.startsWith('#') && /^[a-z0-9.-]+$/.test(l));
    return list.length ? Array.from(new Set(list)) : fallback;
  } catch {
    return fallback;
  }
}

function normalizeDomain(input) {
  let s = String(input || '').trim().toLowerCase();
  if (!s || s.startsWith('#')) return '';
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
  s = s.split('/')[0].split('?')[0].split('#')[0];
  if (s.includes('@')) s = s.split('@').pop();
  if (s.startsWith('[')) return '';
  s = s.replace(/:\d+$/, '');
  s = s.replace(/^\*\./, '').replace(/^\.+/, '').replace(/\.+$/, '');
  if (!s || /\s/.test(s)) return '';
  if (s.includes('..')) return '';
  const ascii = domainToASCII(s);
  return (ascii || s).toLowerCase();
}

function isIpCidr(raw) {
  let s = String(raw || '').trim();
  if (!s || s.startsWith('#')) return null;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(s)) s += '/32';
  const v4 = s.match(/^(\d{1,3}(?:\.\d{1,3}){3})\/(\d{1,2})$/);
  if (v4) {
    const parts = v4[1].split('.').map(Number);
    if (parts.some((p) => p < 0 || p > 255) || Number(v4[2]) > 32) return null;
    return s;
  }
  if (/^[0-9a-fA-F:]+(\/\d{1,3})?$/.test(s) && s.includes(':')) {
    if (!s.includes('/')) s += '/128';
    const prefix = Number(s.split('/')[1]);
    if (prefix < 0 || prefix > 128) return null;
    return s.toLowerCase();
  }
  return null;
}

/** Split user input (array or newline text) into domains and IP/CIDR entries. */
function parseDomainEntries(input) {
  const lines = Array.isArray(input) ? input : String(input || '').split(/\r?\n/);
  const domains = [];
  const cidrs = [];
  const seen = new Set();
  for (const line of lines) {
    const raw = String(line || '').trim();
    if (!raw || raw.startsWith('#')) continue;
    const cidr = isIpCidr(raw);
    if (cidr) {
      if (!seen.has(`ip:${cidr}`)) {
        seen.add(`ip:${cidr}`);
        cidrs.push(cidr);
      }
      continue;
    }
    const domain = normalizeDomain(raw);
    if (domain && !seen.has(`d:${domain}`)) {
      seen.add(`d:${domain}`);
      domains.push(domain);
    }
  }
  return { domains, cidrs };
}

function domainRuleFields(domains, cidrs, extra = {}) {
  const rule = { ...extra };
  if (domains.length) {
    rule.domain = domains;
    rule.domain_suffix = domains.map((d) => `.${d}`);
  }
  if (cidrs.length) rule.ip_cidr = cidrs;
  return rule;
}

function writeRuleSets(runtimeDir, state, resourcesDir) {
  const rulesDir = ensureDir(path.join(runtimeDir, 'rules'));
  const iran = readSeed(resourcesDir, 'iran-domains.txt', FALLBACK_IRAN).filter((d) => d !== 'ir');
  const ads = readSeed(resourcesDir, 'ads-domains.txt', FALLBACK_ADS);
  const iranFile = path.join(rulesDir, 'iran-domains.json');
  const adsFile = path.join(rulesDir, 'ads-domains.json');
  fs.writeFileSync(iranFile, JSON.stringify({
    version: 5,
    rules: [{
      domain: iran,
      domain_suffix: ['.ir', ...iran.map((d) => `.${d}`)],
    }],
  }));
  fs.writeFileSync(adsFile, JSON.stringify({
    version: 5,
    rules: [{
      domain: ads,
      domain_suffix: ads.map((d) => `.${d}`),
    }],
  }));
  return { iranFile, adsFile };
}

const REMOTE_RULESETS = {
  'geosite-ir': 'https://raw.githubusercontent.com/Chocolate4U/Iran-sing-box-rules/rule-set/geosite-ir.srs',
  'geoip-ir': 'https://raw.githubusercontent.com/Chocolate4U/Iran-sing-box-rules/rule-set/geoip-ir.srs',
  'geosite-category-ads-all': 'https://raw.githubusercontent.com/Chocolate4U/Iran-sing-box-rules/rule-set/geosite-category-ads-all.srs',
};

function findLocalRuleSet(tag, runtimeDir, resourcesDir) {
  const candidates = [
    runtimeDir ? path.join(runtimeDir, 'rules-cache', `${tag}.srs`) : null,
    resourcesDir ? path.join(resourcesDir, 'rules', `${tag}.srs`) : null,
  ].filter(Boolean);
  for (const file of candidates) {
    try {
      const st = fs.statSync(file);
      if (st.isFile() && st.size > 64) return file;
    } catch {}
  }
  return null;
}

function buildBinaryRuleSet(tag, runtimeDir, resourcesDir) {
  const local = findLocalRuleSet(tag, runtimeDir, resourcesDir);
  if (local) return { type: 'local', format: 'binary', tag, path: local };
  return { type: 'remote', format: 'binary', tag, url: REMOTE_RULESETS[tag] };
}

function cleanPort(value, fallback, min = 1024, max = 65535) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) return fallback;
  return n;
}

function appRuleToRoute(rule) {
  const raw = String(rule.process || '').trim();
  if (!raw) return null;
  const action = ['direct', 'proxy', 'block'].includes(rule.action) ? rule.action : 'proxy';
  const isPath = /[\\/]/.test(raw);
  const matchFields = {};
  if (isPath) {
    matchFields.process_path = raw;
  } else {
    const names = [raw];
    if (process.platform === 'win32' && !/\.exe$/i.test(raw)) names.push(`${raw}.exe`);
    matchFields.process_name = names;
  }
  if (action === 'block') return { ...matchFields, action: 'reject' };
  return { ...matchFields, action: 'route', outbound: action === 'direct' ? 'direct' : 'proxy' };
}


/**
 * sing-box >= 1.13 removed the legacy `wireguard` outbound. WireGuard must be
 * declared under top-level `endpoints` instead. This converts our stored
 * (legacy-shaped) outbound into an endpoint definition.
 */
function wireguardToEndpoint(ob, tag) {
  const address = Array.isArray(ob.local_address) && ob.local_address.length
    ? ob.local_address
    : (ob.local_address ? [ob.local_address] : ['172.16.0.2/32']);
  const peer = {
    address: ob.server,
    port: Number(ob.server_port) || 2408,
    public_key: ob.peer_public_key,
    allowed_ips: ['0.0.0.0/0', '::/0'],
  };
  if (ob.pre_shared_key) peer.pre_shared_key = ob.pre_shared_key;
  if (Array.isArray(ob.reserved) && ob.reserved.length === 3) peer.reserved = ob.reserved;
  const ep = {
    type: 'wireguard',
    tag,
    address,
    private_key: ob.private_key,
    peers: [peer],
  };
  if (ob.mtu) ep.mtu = Number(ob.mtu);
  if (ob.detour) ep.detour = ob.detour;
  return ep;
}

function normalizeStateForConfig(state) {
  const rules = state.rules || {};
  return {
    direct: parseDomainEntries(rules.directDomains),
    proxy: parseDomainEntries(rules.proxyDomains),
    block: parseDomainEntries(rules.blockDomains),
    appRules: Array.isArray(rules.appRules) ? rules.appRules.filter((r) => r && String(r.process || '').trim()) : [],
    iranDirect: rules.iranDirect !== false,
    adBlock: rules.adBlock !== false,
  };
}

const SINGBOX_SUPPORTED_TYPES = new Set([
  'vless', 'vmess', 'trojan', 'shadowsocks', 'socks', 'http',
  'hysteria', 'hysteria2', 'tuic', 'wireguard', 'ssh', 'shadowtls', 'anytls',
]);

const SINGBOX_SUPPORTED_TRANSPORTS = new Set(['tcp', 'ws', 'grpc', 'http', 'httpupgrade', 'quic']);

const SINGBOX_SS_METHODS = new Set([
  '2022-blake3-aes-128-gcm', '2022-blake3-aes-256-gcm', '2022-blake3-chacha20-poly1305',
  'aes-128-gcm', 'aes-192-gcm', 'aes-256-gcm',
  'chacha20-ietf-poly1305', 'xchacha20-ietf-poly1305',
  'aes-128-ctr', 'aes-192-ctr', 'aes-256-ctr',
  'aes-128-cfb', 'aes-192-cfb', 'aes-256-cfb',
  'rc4-md5', 'chacha20-ietf', 'xchacha20', 'none',
]);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validateOutboundForSingBox(node) {
  if (!node || !node.outbound || typeof node.outbound !== 'object') {
    return { ok: false, reason: 'missing outbound definition' };
  }
  const ob = node.outbound;
  const type = String(ob.type || node.protocol || '').trim().toLowerCase();
  if (!SINGBOX_SUPPORTED_TYPES.has(type)) {
    return { ok: false, reason: `unsupported protocol: ${type || 'unknown'}` };
  }
  const server = String(ob.server || '').trim();
  const port = Number(ob.server_port);
  if (!server || /\s/.test(server) || !Number.isInteger(port) || port < 1 || port > 65535) {
    return { ok: false, reason: 'invalid server or port' };
  }
  if ((type === 'vless' || type === 'vmess' || type === 'tuic') && !UUID_RE.test(String(ob.uuid || '').trim())) {
    return { ok: false, reason: 'invalid or missing UUID' };
  }
  if ((type === 'trojan' || type === 'anytls') && !String(ob.password || '').trim()) {
    return { ok: false, reason: 'missing password' };
  }
  if (type === 'shadowtls') {
    const ver = Number(ob.version || 3);
    if (![1, 2, 3].includes(ver)) return { ok: false, reason: 'invalid shadowtls version' };
    if (ver >= 2 && !String(ob.password || '').trim()) return { ok: false, reason: 'missing shadowtls password' };
  }
  if (type === 'shadowsocks') {
    const method = String(ob.method || '').trim().toLowerCase();
    if (!method || !SINGBOX_SS_METHODS.has(method)) {
      return { ok: false, reason: `unsupported shadowsocks cipher: ${method || 'empty'}` };
    }
    if (!String(ob.password || '').trim()) {
      return { ok: false, reason: 'missing shadowsocks password' };
    }
  }
  if (type === 'wireguard') {
    const priv = String(ob.private_key || '').trim();
    const pub = String(ob.peer_public_key || '').trim();
    if (priv.length < 32 || pub.length < 32) {
      return { ok: false, reason: 'invalid wireguard keys' };
    }
  }
  if (ob.transport && typeof ob.transport === 'object' && ob.transport.type) {
    const trType = String(ob.transport.type).trim().toLowerCase();
    if (!SINGBOX_SUPPORTED_TRANSPORTS.has(trType)) {
      return { ok: false, reason: `unsupported sing-box transport: ${trType}` };
    }
  }
  if (ob.tls && ob.tls.reality && ob.tls.reality.enabled && !String(ob.tls.reality.public_key || '').trim()) {
    return { ok: false, reason: 'reality missing public_key' };
  }
  return { ok: true, reason: '' };
}

function sanitizeSingBoxOutbound(ob) {
  const type = String(ob.type || '').trim().toLowerCase();
  if (type === 'vless') {
    // sing-box rejects unknown `encryption` field on VLESS outbound
    if ('encryption' in ob) delete ob.encryption;
  }
  if (ob.transport && typeof ob.transport === 'object') {
    const trType = String(ob.transport.type || '').trim().toLowerCase();
    if (trType === 'tcp' || !trType) {
      delete ob.transport;
    } else if (ob.flow) {
      // xtls-rprx-vision only works over plain TCP; keeping it on ws/grpc/http crashes sing-box
      delete ob.flow;
    }
  }
  if (ob.tls && Array.isArray(ob.tls.alpn)) {
    ob.tls.alpn = ob.tls.alpn.map((a) => String(a || '').trim()).filter(Boolean);
    if (!ob.tls.alpn.length) delete ob.tls.alpn;
  }
  if (ob.tls && ob.tls.reality && ob.tls.reality.enabled && !ob.tls.utls) {
    ob.tls.utls = { enabled: true, fingerprint: 'chrome' };
  }
  if (ob.server_port !== undefined) ob.server_port = Number(ob.server_port);
  return ob;
}

function filterValidSingBoxNodes(nodes = []) {
  const valid = [];
  const skipped = [];
  for (const node of nodes) {
    const check = validateOutboundForSingBox(node);
    if (check.ok) valid.push(node);
    else skipped.push({ id: node && node.id, name: (node && node.name) || 'unknown', reason: check.reason });
  }
  return { valid, skipped };
}

function buildConfig(state, opts) {
  const {
    runtimeDir,
    resourcesDir,
    mixedPort,
    apiPort,
    apiSecret,
    nodeTags = [],
    selectedTag = 'auto',
    warpOutbound = null,
    warp2Outbound = null,
    torPort = null,
    psiphonPort = null,
    dnsttPort = null,
    i2pPort = null,
    icmpPort = null,
    skipRemoteRuleSets = false,
  } = opts;
  const settings = state.settings || {};
  const mode = settings.mode || 'system';
  const routingMode = ['smart', 'global', 'direct'].includes(state.routingMode) ? state.routingMode : 'smart';
  const rules = normalizeStateForConfig(state);
  const { iranFile, adsFile } = writeRuleSets(runtimeDir, state, resourcesDir);

  // Binary rule-sets are either cached locally or downloaded by sing-box at startup (through the
  // proxy). When the download cannot work yet (blocked GitHub, WireGuard still handshaking...) the
  // whole engine refuses to start, so the caller can retry without the remote ones.
  const binarySetAvailable = (tag) => Boolean(findLocalRuleSet(tag, runtimeDir, resourcesDir)) || !skipRemoteRuleSets;
  const iranSetTags = ['iran-domains'];
  if (binarySetAvailable('geosite-ir')) iranSetTags.unshift('geosite-ir');
  if (binarySetAvailable('geoip-ir')) iranSetTags.splice(iranSetTags.indexOf('iran-domains'), 0, 'geoip-ir');
  const adsBinaryAvailable = binarySetAvailable('geosite-category-ads-all');

  const hasWarp = Boolean(warpOutbound && warpOutbound.private_key && warpOutbound.peer_public_key);
  const hasWarp2 = Boolean(hasWarp && warp2Outbound && warp2Outbound.private_key && warp2Outbound.peer_public_key);
  const hasTor = Number.isInteger(Number(torPort)) && Number(torPort) > 0;
  const hasPsiphon = Number.isInteger(Number(psiphonPort)) && Number(psiphonPort) > 0;
  const hasDnstt = Number.isInteger(Number(dnsttPort)) && Number(dnsttPort) > 0;
  const hasI2p = Number.isInteger(Number(i2pPort)) && Number(i2pPort) > 0;
  const hasIcmp = Number.isInteger(Number(icmpPort)) && Number(icmpPort) > 0;

  // Validate nodes strictly so a single malformed or unsupported config never crashes the whole core
  const { valid: validNodes } = filterValidSingBoxNodes(state.nodes || []);
  const validNodeIds = new Set(validNodes.map((n) => n.id));
  const safeNodeTags = nodeTags.filter((t) => {
    if (!String(t).startsWith('node-')) return false;
    return validNodeIds.has(String(t).slice(5));
  });

  const selectorOutbounds = safeNodeTags.length ? ['auto', ...safeNodeTags] : [];
  if (hasWarp) selectorOutbounds.push('warp');
  if (hasWarp2) selectorOutbounds.push('warp2');
  if (hasTor) selectorOutbounds.push('tor');
  if (hasPsiphon) selectorOutbounds.push('psiphon');
  if (hasDnstt) selectorOutbounds.push('dnstt');
  if (hasI2p) selectorOutbounds.push('i2p');
  if (hasIcmp) selectorOutbounds.push('icmp');
  const effectiveSelectedTag = selectorOutbounds.includes(selectedTag)
    ? selectedTag
    : (selectorOutbounds[0] || 'direct');

  const now = Date.now();
  const activeGuests = (state.guestUsers || [])
    .filter((g) => g && g.username && g.password && (!g.expiresAt || g.expiresAt > now))
    .map((g) => ({ username: String(g.username), password: String(g.password) }));

  const inbounds = [{
    type: 'mixed',
    tag: 'mixed-in',
    listen: settings.allowLan ? '0.0.0.0' : '127.0.0.1',
    listen_port: mixedPort,
  }];
  if (settings.authEnabled && settings.authUser && settings.authPass) {
    inbounds[0].users = [{ username: String(settings.authUser), password: String(settings.authPass) }, ...activeGuests];
  } else if (activeGuests.length) {
    const guestPort = cleanPort(opts.guestPort || (mixedPort < 65535 ? mixedPort + 1 : mixedPort - 1), mixedPort + 1, 1024, 65535);
    inbounds.push({
      type: 'mixed',
      tag: 'guest-in',
      listen: '0.0.0.0',
      listen_port: guestPort,
      users: activeGuests,
    });
  }
  if (mode === 'tun') {
    const tunInbound = {
      type: 'tun',
      tag: 'tun-in',
      interface_name: process.platform === 'darwin' ? 'utun233' : 'Sayeban',
      address: settings.ipv6 === false
        ? ['172.19.0.1/30']
        : ['172.19.0.1/30', 'fdfe:dcba:9876::1/126'],
      mtu: settings.gamingMode ? 1400 : 9000,
      auto_route: true,
      strict_route: true,
      stack: ['system', 'gvisor', 'mixed'].includes(settings.tunStack) ? settings.tunStack : 'mixed',
    };
    if (settings.gamingMode) tunInbound.udp_timeout = '5m';
    inbounds.push(tunInbound);
  }

  const outbounds = [
    {
      type: 'selector',
      tag: 'proxy',
      outbounds: selectorOutbounds,
      default: effectiveSelectedTag,
    },
  ];
  if (safeNodeTags.length) {
    outbounds.push({
      type: 'urltest',
      tag: 'auto',
      outbounds: safeNodeTags,
      url: settings.testUrl || 'https://cp.cloudflare.com/generate_204',
      interval: settings.gamingMode ? '2m' : '10m',
      tolerance: settings.gamingMode ? 20 : 50,
    });
  }
  const lb = settings.loadBalance && typeof settings.loadBalance === 'object' ? settings.loadBalance : null;
  const lbTags = lb && lb.enabled && Array.isArray(lb.nodeIds)
    ? lb.nodeIds.map((id) => `node-${id}`).filter((t) => safeNodeTags.includes(t))
    : [];
  if (lb && lb.enabled && lbTags.length >= 2) {
    outbounds.push({
      type: 'urltest',
      tag: 'balance',
      outbounds: lbTags,
      url: settings.testUrl || 'https://cp.cloudflare.com/generate_204',
      interval: '1m',
      tolerance: lb.strategy === 'round_robin' ? 150 : 25,
    });
    if (!selectorOutbounds.includes('balance')) selectorOutbounds.splice(1, 0, 'balance');
  }
  const endpoints = [];

  const rawWarpDetour = hasWarp && settings.warp && typeof settings.warp.detourNodeId === 'string'
    ? String(settings.warp.detourNodeId).trim()
    : '';
  const reverseWarpTargetId = rawWarpDetour && validNodeIds.has(rawWarpDetour) ? rawWarpDetour : '';

  for (const node of validNodes) {
    if (!node.outbound) continue;
    const ob = sanitizeSingBoxOutbound(JSON.parse(JSON.stringify(node.outbound)));
    ob.tag = `node-${node.id}`;

    // Proxy chaining / detour (supports WARP, Tor, Psiphon, DNSTT, I2P, ICMP, or another node)
    const detour = String(node.detourNodeId || '').trim();
    const createsWarpCycle = reverseWarpTargetId === node.id && (detour === 'warp' || detour === 'warp2');
    if (createsWarpCycle) {
      // Prevent WARP <-> node cycle when WARP detours through this node
    } else if (detour === 'warp2' && hasWarp2) {
      ob.detour = 'warp2';
    } else if (detour === 'warp' && hasWarp) {
      ob.detour = 'warp';
    } else if (detour === 'tor' && hasTor) {
      ob.detour = 'tor';
    } else if (detour === 'psiphon' && hasPsiphon) {
      ob.detour = 'psiphon';
    } else if (detour === 'dnstt' && hasDnstt) {
      ob.detour = 'dnstt';
    } else if (detour === 'i2p' && hasI2p) {
      ob.detour = 'i2p';
    } else if (detour === 'icmp' && hasIcmp) {
      ob.detour = 'icmp';
    } else if (detour && detour !== node.id && validNodeIds.has(detour)) {
      ob.detour = `node-${detour}`;
    }

    // PattNG TLS optimizations: 'unsafe' fingerprint disables restrictive uTLS impersonation,
    // cipherSuites maps valid Go/sing-box TLS ciphers, and finalMask activates fragment shaping.
    const pattng = node.pattng && typeof node.pattng === 'object' ? node.pattng : null;
    if (ob.tls && ob.tls.enabled) {
      if ((ob.tls.utls && ob.tls.utls.fingerprint === 'unsafe') || (pattng && pattng.unsafeFingerprint)) {
        delete ob.tls.utls;
      } else if (settings.utlsRotation) {
        ob.tls.utls = {
          enabled: true,
          fingerprint: pickRotatedFingerprint(node.id || ob.server || '', (ob.tls.utls && ob.tls.utls.fingerprint) || 'chrome'),
        };
      }
      if (pattng && Array.isArray(pattng.cipherSuites) && pattng.cipherSuites.length) {
        const SINGBOX_CIPHERS = new Set([
          'TLS_RSA_WITH_AES_128_CBC_SHA', 'TLS_RSA_WITH_AES_256_CBC_SHA',
          'TLS_RSA_WITH_AES_128_GCM_SHA256', 'TLS_RSA_WITH_AES_256_GCM_SHA384',
          'TLS_ECDHE_ECDSA_WITH_AES_128_CBC_SHA', 'TLS_ECDHE_ECDSA_WITH_AES_256_CBC_SHA',
          'TLS_ECDHE_RSA_WITH_AES_128_CBC_SHA', 'TLS_ECDHE_RSA_WITH_AES_256_CBC_SHA',
          'TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256', 'TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384',
          'TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256', 'TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384',
          'TLS_ECDHE_RSA_WITH_CHACHA20_POLY1305_SHA256', 'TLS_ECDHE_ECDSA_WITH_CHACHA20_POLY1305_SHA256',
        ]);
        const validSuites = pattng.cipherSuites.filter((c) => SINGBOX_CIPHERS.has(c));
        if (validSuites.length) ob.tls.cipher_suites = validSuites;
      }
      const rawEch = node.echConfig || (pattng && pattng.ech) || '';
      if (rawEch && !(ob.tls.reality && ob.tls.reality.enabled)) {
        const cleanEch = String(rawEch).trim().replace(/^["']|["']$/g, '').replace(/\s+/g, '');
        if (/^[A-Za-z0-9+/=_-]{24,}$/.test(cleanEch)) {
          ob.tls.ech = { enabled: true, config: [cleanEch] };
        }
      }
    }

    // TLS Fragment & Traffic-Shaping anti-censorship
    const useFrag = (node.fragment && node.fragment.enabled) || Boolean(settings.fragmentEnabled) || Boolean(pattng && pattng.finalMask);
    const useRecordFrag = Boolean((node.fragment && node.fragment.recordFragment) || settings.recordFragment || (settings.trafficShaping && settings.trafficShaping.enabled));
    if ((useFrag || useRecordFrag) && ob.tls && ob.tls.enabled) {
      if (useFrag) {
        ob.tls.fragment = true;
        ob.tls.fragment_fallback_delay = String((node.fragment && node.fragment.fallbackDelay) || settings.fragmentFallbackDelay || '200ms');
      }
      if (useRecordFrag) {
        ob.tls.record_fragment = true;
      }
    }
    if (ob.type === 'anytls' && (settings.fragmentEnabled || settings.recordFragment || settings.paddingProfile) && !Array.isArray(ob.padding_scheme)) {
      ob.padding_scheme = buildAnyTlsPaddingScheme(settings.paddingProfile || 'balanced');
    }
    if (ob.type === 'hysteria2' && (ob.server_ports || node.hopPorts)) {
      const hop = normalizeHopPorts(ob.server_ports || node.hopPorts);
      if (hop.singBox.length) {
        ob.server_ports = hop.singBox;
        ob.hop_interval = normalizeHopInterval(ob.hop_interval || node.hopInterval || '30s');
        delete ob.server_port;
      }
    }

    // Multiplexing (only valid on non-Vision TCP outbounds)
    const useMux = (node.mux && node.mux.enabled) || Boolean(settings.muxEnabled);
    if (useMux && ['vless', 'vmess', 'trojan', 'shadowsocks'].includes(ob.type) && !ob.flow) {
      ob.multiplex = {
        enabled: true,
        protocol: ['h2mux', 'smux', 'yamux'].includes((node.mux && node.mux.protocol) || settings.muxProtocol)
          ? ((node.mux && node.mux.protocol) || settings.muxProtocol)
          : 'h2mux',
        max_connections: Math.max(1, Math.min(16, Number((node.mux && node.mux.max_connections) || settings.muxMaxConnections || 4))),
        min_streams: 4,
      };
    }

    if (ob.type === 'wireguard') {
      endpoints.push(wireguardToEndpoint(ob, ob.tag));
    } else {
      outbounds.push(ob);
    }
  }

  if (hasWarp) {
    const warpEp = wireguardToEndpoint(warpOutbound, 'warp');
    if (reverseWarpTargetId && !warpEp.detour) {
      warpEp.detour = `node-${reverseWarpTargetId}`;
    }
    endpoints.push(warpEp);
  }
  if (hasWarp2) {
    endpoints.push(wireguardToEndpoint(warp2Outbound, 'warp2'));
  }
  if (hasTor) {
    outbounds.push({
      type: 'socks',
      tag: 'tor',
      server: '127.0.0.1',
      server_port: Number(torPort),
      version: '5',
    });
  }
  if (hasPsiphon) {
    outbounds.push({
      type: 'socks',
      tag: 'psiphon',
      server: '127.0.0.1',
      server_port: Number(psiphonPort),
      version: '5',
    });
  }
  if (hasDnstt) {
    outbounds.push({
      type: 'socks',
      tag: 'dnstt',
      server: '127.0.0.1',
      server_port: Number(dnsttPort),
      version: '5',
    });
  }
  if (hasI2p) {
    outbounds.push({
      type: 'socks',
      tag: 'i2p',
      server: '127.0.0.1',
      server_port: Number(i2pPort),
      version: '5',
    });
  }
  if (hasIcmp) {
    outbounds.push({
      type: 'socks',
      tag: 'icmp',
      server: '127.0.0.1',
      server_port: Number(icmpPort),
      version: '5',
    });
  }

  outbounds.push({ type: 'direct', tag: 'direct' });

  const routeRules = [{ action: 'sniff' }];
  if (mode === 'tun') {
    routeRules.push({ protocol: 'dns', action: 'hijack-dns' });
  }
  if (settings.blockQuic) {
    // Reject UDP/443 so browsers fall back to TCP+TLS where fragment/padding anti-DPI works cleanly.
    routeRules.push({ network: 'udp', port: 443, action: 'reject' });
  }
  if (settings.blockDnsLeakUdp53 || settings.dnsPoolEnabled) {
    // Block stray plaintext UDP/53 leaks after TUN hijack-dns runs.
    routeRules.push({ network: 'udp', port: 53, action: 'reject' });
  }
  const blockedLan = Array.isArray(settings.blockedLanIps) ? settings.blockedLanIps : [];
  const blockedLanCidrs = blockedLan
    .map((ip) => String(ip || '').trim())
    .filter((ip) => ip && /^[0-9a-fA-F.:/]+$/.test(ip))
    .map((ip) => (ip.includes('/') ? ip : `${ip}/32`));
  if (blockedLanCidrs.length) {
    routeRules.push({ source_ip_cidr: blockedLanCidrs, action: 'reject' });
  }
  if (routingMode === 'smart' && rules.adBlock && adsBinaryAvailable) {
    routeRules.push({ rule_set: 'geosite-category-ads-all', action: 'reject' });
  }
  if (rules.block.domains.length || rules.block.cidrs.length) {
    routeRules.push(domainRuleFields(rules.block.domains, rules.block.cidrs, { action: 'reject' }));
  }
  for (const appRule of rules.appRules) {
    const rr = appRuleToRoute(appRule);
    if (rr) routeRules.push(rr);
  }
  const siteProfiles = normalizeSiteProfiles(settings);
  for (const sp of siteProfiles) {
    const fields = domainRuleFields([sp.domain], []);
    if (sp.action === 'block') {
      routeRules.push({ ...fields, action: 'reject' });
    } else if (sp.action === 'warp' && hasWarp) {
      routeRules.push({ ...fields, action: 'route', outbound: 'warp' });
    } else {
      routeRules.push({ ...fields, action: 'route', outbound: sp.action === 'direct' ? 'direct' : 'proxy' });
    }
  }
  if (routingMode === 'smart') {
    if (settings.blackoutMode) {
      routeRules.push({
        domain: BLACKOUT_BLOCK_DOMAINS,
        domain_suffix: BLACKOUT_BLOCK_DOMAINS.map((d) => `.${d}`),
        action: 'reject',
      });
      routeRules.push({
        domain: BLACKOUT_ESSENTIAL_DOMAINS,
        domain_suffix: BLACKOUT_ESSENTIAL_DOMAINS.map((d) => `.${d}`),
        action: 'route',
        outbound: 'proxy',
      });
    }
    if (rules.adBlock) {
      routeRules.push({ rule_set: 'ads-domains', action: 'reject' });
    }
    if (rules.proxy.domains.length || rules.proxy.cidrs.length) {
      routeRules.push(domainRuleFields(rules.proxy.domains, rules.proxy.cidrs, { action: 'route', outbound: 'proxy' }));
    }
    if (rules.direct.domains.length || rules.direct.cidrs.length) {
      routeRules.push(domainRuleFields(rules.direct.domains, rules.direct.cidrs, { action: 'route', outbound: 'direct' }));
    }
    if (rules.iranDirect && !settings.killSwitch) {
      routeRules.push({ rule_set: iranSetTags, action: 'route', outbound: 'direct' });
    }
    // Flow-Aware Multi-Path Split Routing
    const flowCfg = settings.flowRouting || {};
    if (flowCfg.enabled) {
      const resolveFlowTag = (rawTag) => {
        const t = String(rawTag || '').trim();
        if (!t || t === 'proxy') return 'proxy';
        if (t === 'auto' && safeNodeTags.length) return 'auto';
        if (t === 'warp' && hasWarp) return 'warp';
        if (t === 'warp2' && hasWarp2) return 'warp2';
        if (t === 'tor' && hasTor) return 'tor';
        if (t === 'psiphon' && hasPsiphon) return 'psiphon';
        if (t === 'dnstt' && hasDnstt) return 'dnstt';
        if (t === 'i2p' && hasI2p) return 'i2p';
        if (t === 'icmp' && hasIcmp) return 'icmp';
        const bare = t.replace(/^node-/, '');
        if (validNodeIds.has(bare)) return `node-${bare}`;
        return 'proxy';
      };
      const interOut = resolveFlowTag(flowCfg.interactiveTag);
      const bulkOut = resolveFlowTag(flowCfg.bulkTag);
      if (interOut !== 'proxy') {
        const interParsed = parseDomainEntries(flowCfg.interactiveDomains || []);
        if (interParsed.domains.length || interParsed.cidrs.length) {
          routeRules.push(domainRuleFields(interParsed.domains, interParsed.cidrs, { action: 'route', outbound: interOut }));
        }
        routeRules.push({ network: ['udp'], port: [53, 853, 3478, 3479, 5222, 5228, 27015], action: 'route', outbound: interOut });
        routeRules.push({ port: [22, 5222, 5228], action: 'route', outbound: interOut });
      }
      if (bulkOut !== 'proxy') {
        const bulkParsed = parseDomainEntries(flowCfg.bulkDomains || ['youtube.com', 'googlevideo.com', 'twitch.tv', 'githubusercontent.com']);
        if (bulkParsed.domains.length || bulkParsed.cidrs.length) {
          routeRules.push(domainRuleFields(bulkParsed.domains, bulkParsed.cidrs, { action: 'route', outbound: bulkOut }));
        }
      }
    }
  }
  routeRules.push({ ip_is_private: true, action: 'route', outbound: 'direct' });

  const remoteDns = String(settings.remoteDns || '1.1.1.1').trim() || '1.1.1.1';
  const bootstrapIp = resolveBootstrapIp(settings);
  const bootstrapTag = bootstrapIp ? 'dns-bootstrap' : 'dns-local';
  if (bootstrapIp && !settings.killSwitch) {
    routeRules.push({ ip_cidr: [ipToHostCidr(bootstrapIp)], action: 'route', outbound: 'direct' });
  }
  const splitDns = settings.splitDns && typeof settings.splitDns === 'object' ? settings.splitDns : null;
  const dnsDetour = routingMode === 'direct' && !settings.killSwitch ? 'direct' : 'proxy';
  const dnsServers = [
    { type: 'local', tag: 'dns-local' },
    ...(bootstrapIp ? [{ type: 'udp', tag: 'dns-bootstrap', server: bootstrapIp }] : []),
    {
      type: 'https',
      tag: 'dns-remote',
      server: (splitDns && splitDns.enabled && splitDns.defaultDns) ? splitDns.defaultDns : remoteDns,
      detour: dnsDetour,
      domain_resolver: bootstrapTag,
    },
  ];
  if (settings.dnsPoolEnabled) {
    const poolEntries = buildDnsPoolServers({
      pool: Array.isArray(settings.dnsPool) && settings.dnsPool.length ? settings.dnsPool : undefined,
      detour: dnsDetour,
      bootstrapTag,
    });
    for (const pe of poolEntries) {
      if (!dnsServers.some((s) => s.tag === pe.tag)) dnsServers.push(pe);
    }
  }
  const dnsRules = [];
  for (const sp of siteProfiles) {
    if (sp.dns && net.isIP(sp.dns)) {
      const spDnsTag = `dns-site-${sp.domain.replace(/[^a-z0-9]/g, '_').slice(0, 24)}`;
      if (!dnsServers.some((s) => s.tag === spDnsTag)) {
        dnsServers.push({
          type: 'https',
          tag: spDnsTag,
          server: sp.dns,
          detour: sp.action === 'direct' && !settings.killSwitch ? 'direct' : dnsDetour,
          domain_resolver: bootstrapTag,
        });
      }
      dnsRules.push({ domain: [sp.domain], domain_suffix: [`.${sp.domain}`], action: 'route', server: spDnsTag });
    }
  }
  if (splitDns && splitDns.enabled) {
    const domesticTag = splitDns.domesticDns && splitDns.domesticDns !== 'local' ? 'dns-domestic' : 'dns-local';
    if (domesticTag === 'dns-domestic') {
      dnsServers.push({ type: 'udp', tag: 'dns-domestic', server: splitDns.domesticDns });
    }
    if (splitDns.aiDns) {
      dnsServers.push({ type: 'https', tag: 'dns-ai', server: splitDns.aiDns, detour: dnsDetour, domain_resolver: bootstrapTag });
      dnsRules.push({ domain_suffix: ['.openai.com', '.chatgpt.com', '.anthropic.com', '.claude.ai', '.gemini.google.com', '.perplexity.ai'], action: 'route', server: 'dns-ai' });
    }
    if (splitDns.streamingDns) {
      dnsServers.push({ type: 'https', tag: 'dns-streaming', server: splitDns.streamingDns, detour: dnsDetour, domain_resolver: bootstrapTag });
      dnsRules.push({ domain_suffix: ['.youtube.com', '.googlevideo.com', '.netflix.com', '.spotify.com', '.twitch.tv'], action: 'route', server: 'dns-streaming' });
    }
    if (splitDns.workDns && Array.isArray(splitDns.workDomains) && splitDns.workDomains.length) {
      dnsServers.push({ type: 'https', tag: 'dns-work', server: splitDns.workDns, detour: dnsDetour, domain_resolver: bootstrapTag });
      dnsRules.push({
        domain: splitDns.workDomains,
        domain_suffix: splitDns.workDomains.map((d) => `.${d}`),
        action: 'route',
        server: 'dns-work',
      });
    }
    if (routingMode === 'smart' && !settings.killSwitch) {
      if (rules.direct.domains.length) {
        dnsRules.push({ domain: rules.direct.domains, domain_suffix: rules.direct.domains.map((d) => `.${d}`), action: 'route', server: domesticTag });
      }
      if (rules.iranDirect) {
        dnsRules.push({ rule_set: iranSetTags, action: 'route', server: domesticTag });
      }
    }
  } else if (routingMode === 'smart' && !settings.killSwitch) {
    if (rules.direct.domains.length) {
      dnsRules.push({ domain: rules.direct.domains, domain_suffix: rules.direct.domains.map((d) => `.${d}`), action: 'route', server: 'dns-local' });
    }
    if (rules.iranDirect) {
      dnsRules.push({ rule_set: iranSetTags, action: 'route', server: 'dns-local' });
    }
  }

  const dnsStrategy = settings.ipv6 === false ? 'ipv4_only' : (settings.gamingMode ? 'ipv4_only' : 'prefer_ipv4');

  const config = {
    log: { level: 'debug', timestamp: true },
    experimental: {
      clash_api: {
        external_controller: `127.0.0.1:${apiPort}`,
        secret: apiSecret,
      },
    },
    dns: {
      servers: dnsServers,
      rules: dnsRules,
      final: routingMode === 'direct' && !settings.killSwitch ? 'dns-local' : 'dns-remote',
      strategy: dnsStrategy,
      ...(splitDns && splitDns.cacheEnabled === false ? { disable_cache: true } : {}),
    },
    inbounds,
    outbounds,
    route: {
      auto_detect_interface: true,
      default_domain_resolver: bootstrapTag,
      rule_set: [
        { type: 'local', format: 'source', tag: 'iran-domains', path: iranFile },
        { type: 'local', format: 'source', tag: 'ads-domains', path: adsFile },
        ...(rules.iranDirect ? iranSetTags.filter((t) => t !== 'iran-domains').map((t) => buildBinaryRuleSet(t, runtimeDir, resourcesDir)) : []),
        ...(rules.adBlock && routingMode === 'smart' && adsBinaryAvailable ? [
          buildBinaryRuleSet('geosite-category-ads-all', runtimeDir, resourcesDir),
        ] : []),
      ],
      rules: routeRules,
      final: routingMode === 'direct' && !settings.killSwitch ? 'direct' : 'proxy',
    },
  };
  if (endpoints.length) config.endpoints = endpoints;
  config.experimental = { ...(config.experimental || {}), cache_file: { enabled: true } };

  return config;
}

module.exports = {
  buildConfig,
  validateOutboundForSingBox,
  filterValidSingBoxNodes,
  wireguardToEndpoint,
  writeRuleSets,
  normalizeDomain,
  parseDomainEntries,
  cleanPort,
  appRuleToRoute,
  REMOTE_RULESETS,
  findLocalRuleSet,
  resolveBootstrapIp,
  normalizeSiteProfiles,
};
