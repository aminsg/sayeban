'use strict';

/**
 * Share-link parser for the formats used by v2rayNG / Hiddify / PattNG.
 * It converts links into sing-box outbound objects. Unsupported transports
 * are rejected with a clear error instead of being silently corrupted.
 */

const UTLS_FINGERPRINTS = new Set([
  'chrome', 'firefox', 'edge', 'safari', '360', 'qq', 'ios', 'android', 'random', 'randomized', 'unsafe',
]);

function safeDecode(value) {
  if (value == null) return '';
  try {
    return decodeURIComponent(String(value));
  } catch {
    return String(value);
  }
}

function decodeBase64(input) {
  let s = String(input || '').trim().replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return Buffer.from(s, 'base64').toString('utf8');
}

function cleanObject(value) {
  if (Array.isArray(value)) {
    return value.map(cleanObject).filter((v) => v !== undefined);
  }
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (v === undefined || v === null) continue;
      out[k] = cleanObject(v);
    }
    return out;
  }
  return value;
}

function stableId(input) {
  let h = 2166136261;
  const s = String(input || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function truthy(value) {
  return ['1', 'true', 'yes', 'on'].includes(String(value || '').toLowerCase());
}

function parseHostPort(hostport) {
  const m = String(hostport || '').match(/^\[([^\]]+)\]:(\d+)$/) || String(hostport || '').match(/^([^:]+):(\d+)$/);
  if (!m) return null;
  return { host: m[1], port: Number(m[2]) };
}

function fingerprintOf(fp) {
  const value = String(fp || '').toLowerCase().trim();
  return UTLS_FINGERPRINTS.has(value) ? value : 'chrome';
}

function parsePattNgExtras(params, jsonObj = null) {
  const getP = (keys) => {
    if (params && typeof params.get === 'function') {
      for (const k of keys) {
        const v = params.get(k);
        if (v !== null && v !== undefined && String(v).trim() !== '') return String(v).trim();
      }
    }
    if (jsonObj && typeof jsonObj === 'object') {
      for (const k of keys) {
        if (jsonObj[k] !== undefined && jsonObj[k] !== null && String(jsonObj[k]).trim() !== '') {
          return typeof jsonObj[k] === 'string' ? jsonObj[k].trim() : jsonObj[k];
        }
      }
    }
    return '';
  };

  const fpRaw = getP(['fp', 'fingerprint']);
  const unsafeFingerprint = String(fpRaw).toLowerCase() === 'unsafe';
  const csRaw = getP(['cs', 'cipherSuites', 'cipher_suites', 'ciphersuites']);
  const cipherSuites = csRaw
    ? (Array.isArray(csRaw)
      ? csRaw.map((x) => String(x).trim()).filter(Boolean)
      : String(csRaw).split(/[:,;\s]+/).map((x) => x.trim()).filter(Boolean))
    : [];
  const fmRaw = getP(['fm', 'finalMask', 'finalmask']);
  let finalMask = null;
  if (fmRaw) {
    if (typeof fmRaw === 'object') {
      finalMask = fmRaw;
    } else {
      try {
        finalMask = JSON.parse(fmRaw);
      } catch {
        try {
          finalMask = JSON.parse(decodeBase64(fmRaw));
        } catch {
          finalMask = { raw: String(fmRaw).slice(0, 1024) };
        }
      }
    }
  }
  const echConfig = getP(['ech', 'echConfig', 'ech_config']);
  if (!unsafeFingerprint && !cipherSuites.length && !finalMask && !echConfig) return null;
  return cleanObject({
    ...(unsafeFingerprint ? { unsafeFingerprint: true } : {}),
    ...(cipherSuites.length ? { cipherSuites } : {}),
    ...(finalMask ? { finalMask } : {}),
    ...(echConfig ? { echConfig: String(echConfig) } : {}),
  });
}

function deriveFragmentFromFinalMask(finalMask) {
  if (!finalMask || typeof finalMask !== 'object') return null;
  const serialized = JSON.stringify(finalMask).toLowerCase();
  if (/fragment|split|noise|tcp|tlshello/.test(serialized)) {
    return {
      enabled: true,
      fallbackDelay: '150ms',
      recordFragment: /record|tls/.test(serialized),
    };
  }
  return null;
}

function buildTls(params, serverHost, opts = {}) {
  const security = String(opts.security || '').toLowerCase();
  const fp = params.get('fp') || params.get('fingerprint') || '';
  const insecure = truthy(params.get('allowInsecure')) || truthy(params.get('insecure')) || truthy(params.get('allow_insecure')) || truthy(params.get('skip-cert-verify'));
  const alpnRaw = params.get('alpn') || '';
  const tls = {
    enabled: true,
    server_name: params.get('sni') || params.get('peer') || opts.sniDefault || serverHost,
    insecure,
  };
  if (alpnRaw) tls.alpn = alpnRaw.split(',').map((v) => v.trim()).filter(Boolean);
  if (fp || security === 'reality' || opts.forceUtls) {
    const chosenFp = fingerprintOf(fp);
    tls.utls = chosenFp === 'unsafe'
      ? { enabled: false, fingerprint: 'unsafe' }
      : { enabled: true, fingerprint: chosenFp };
  }
  if (security === 'reality') {
    const pbk = params.get('pbk') || params.get('publicKey') || params.get('public_key') || '';
    if (!pbk) throw new Error('کلید عمومی Reality (pbk) در لینک وجود ندارد');
    tls.reality = {
      enabled: true,
      public_key: pbk,
      short_id: params.get('sid') || params.get('shortId') || '',
    };
    if (!tls.utls) tls.utls = { enabled: true, fingerprint: 'chrome' };
  }
  return tls;
}

function buildTransport(network, params, fallbackHost) {
  const net = String(network || 'tcp').toLowerCase();
  const path = params.get('path') || params.get('serviceName') || '';
  const host = params.get('host') || '';
  const headerType = String(params.get('headerType') || '').toLowerCase();

  if (net === 'ws' || net === 'websocket') {
    const transport = { type: 'ws', path: path || '/' };
    if (host) transport.headers = { Host: host };
    return transport;
  }
  if (net === 'grpc' || net === 'gun') {
    return { type: 'grpc', service_name: params.get('serviceName') || path || '' };
  }
  if (net === 'httpupgrade') {
    return { type: 'httpupgrade', path: path || '/', ...(host ? { host } : {}) };
  }
  if (net === 'h2' || net === 'http' || net === 'h2c') {
    return { type: 'http', path: path || '/', ...(host ? { host: host.split(',').map((v) => v.trim()).filter(Boolean) } : {}) };
  }
  if (net === 'tcp' || net === 'raw' || net === '') {
    if (headerType === 'http') {
      return { type: 'http', path: path || '/', ...(host ? { host: host.split(',').map((v) => v.trim()).filter(Boolean) } : {}) };
    }
    return undefined;
  }
  if (['xhttp', 'splithttp', 'quic', 'kcp', 'mkcp'].includes(net)) {
    throw new Error(`ترنسپورت ${net} توسط موتور داخلی پشتیبانی نمی‌شود`);
  }
  throw new Error(`ترنسپورت ناشناخته: ${net}`);
}

function parseUriHostPort(line) {
  let url;
  try {
    url = new URL(line);
  } catch {
    throw new Error('لینک نامعتبر است');
  }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const port = Number(url.port || 0);
  if (!host || !port) throw new Error('آدرس یا پورت سرور در لینک وجود ندارد');
  return { url, host, port, params: url.searchParams };
}

function nameFrom(url, fallback) {
  const hash = url.hash ? safeDecode(url.hash.slice(1)).trim() : '';
  return hash || fallback;
}

function parseVless(line) {
  const { url, host, port, params } = parseUriHostPort(line);
  const uuid = safeDecode(url.username);
  if (!uuid) throw new Error('UUID در لینک VLESS وجود ندارد');
  const security = String(params.get('security') || 'none').toLowerCase();
  const network = String(params.get('type') || params.get('net') || 'tcp').toLowerCase();
  const out = {
    type: 'vless',
    server: host,
    server_port: port,
    uuid,
  };
  const flow = params.get('flow');
  if (flow) out.flow = flow;
  const packetEncoding = params.get('packetEncoding');
  if (packetEncoding) out.packet_encoding = packetEncoding;
  if (security === 'tls' || security === 'reality' || security === 'xtls') {
    out.tls = buildTls(params, host, { security });
  }
  const transport = buildTransport(network, params, host);
  if (transport) out.transport = transport;
  const pattng = parsePattNgExtras(params);
  const fragHint = pattng && deriveFragmentFromFinalMask(pattng.finalMask);
  return {
    protocol: 'vless',
    name: nameFrom(url, `VLESS ${host}:${port}`),
    host,
    port,
    outbound: out,
    ...(pattng ? { pattng } : {}),
    ...(fragHint ? { fragment: fragHint } : {}),
  };
}

function parseVmess(line) {
  const payload = line.slice('vmess://'.length).split('#')[0].trim();
  let json;
  try {
    json = JSON.parse(decodeBase64(payload).trim());
  } catch {
    throw new Error('محتوای Base64 لینک VMess معتبر نیست');
  }
  const host = String(json.add || '').trim();
  const port = Number(json.port);
  const uuid = String(json.id || '').trim();
  if (!host || !port || !uuid) throw new Error('اطلاعات سرور VMess کامل نیست');
  const securityRaw = String(json.scy || json.security || 'auto').toLowerCase();
  const allowedCiphers = ['auto', 'none', 'zero', 'aes-128-gcm', 'chacha20-poly1305', 'aes-128-ctr', 'aes-192-gcm', 'aes-256-gcm'];
  const security = allowedCiphers.includes(securityRaw) ? securityRaw : 'auto';
  const out = {
    type: 'vmess',
    server: host,
    server_port: port,
    uuid,
    security,
    alter_id: Number(json.aid || 0) || 0,
  };
  const tlsMode = String(json.tls || '').toLowerCase();
  const params = new URLSearchParams();
  if (json.sni) params.set('sni', json.sni);
  if (json.alpn) params.set('alpn', Array.isArray(json.alpn) ? json.alpn.join(',') : json.alpn);
  if (json.fp) params.set('fp', json.fp);
  if (json.insecure || json['skip-cert-verify']) params.set('insecure', '1');
  if (tlsMode === 'tls' || tlsMode === 'reality' || truthy(json.tls)) {
    out.tls = buildTls(params, host, { security: tlsMode === 'reality' ? 'reality' : 'tls', forceUtls: Boolean(json.fp) });
  }
  const net = String(json.net || 'tcp').toLowerCase();
  const transportParams = new URLSearchParams();
  if (json.host) transportParams.set('host', json.host);
  if (json.path) transportParams.set('path', json.path);
  if (json.type && String(json.type).toLowerCase() === 'http') transportParams.set('headerType', 'http');
  const transport = buildTransport(net, transportParams, host);
  if (transport) out.transport = transport;
  const pattng = parsePattNgExtras(null, json);
  const fragHint = pattng && deriveFragmentFromFinalMask(pattng.finalMask);
  return {
    protocol: 'vmess',
    name: String(json.ps || '').trim() || `VMess ${host}:${port}`,
    host,
    port,
    outbound: out,
    ...(pattng ? { pattng } : {}),
    ...(fragHint ? { fragment: fragHint } : {}),
  };
}

function parseTrojan(line) {
  const { url, host, port, params } = parseUriHostPort(line);
  let password = safeDecode(url.username);
  if (url.password) password += `:${safeDecode(url.password)}`;
  if (!password) throw new Error('رمز (password) در لینک Trojan وجود ندارد');
  const security = String(params.get('security') || 'tls').toLowerCase();
  const network = String(params.get('type') || 'tcp').toLowerCase();
  const out = {
    type: 'trojan',
    server: host,
    server_port: port,
    password,
    tls: buildTls(params, host, { security: security === 'reality' ? 'reality' : 'tls' }),
  };
  const transport = buildTransport(network, params, host);
  if (transport) out.transport = transport;
  const pattng = parsePattNgExtras(params);
  const fragHint = pattng && deriveFragmentFromFinalMask(pattng.finalMask);
  return {
    protocol: 'trojan',
    name: nameFrom(url, `Trojan ${host}:${port}`),
    host,
    port,
    outbound: out,
    ...(pattng ? { pattng } : {}),
    ...(fragHint ? { fragment: fragHint } : {}),
  };
}

function parseShadowsocks(line) {
  const raw = line.slice('ss://'.length);
  const [beforeHash] = raw.split('#');
  let name = '';
  const hashIndex = raw.indexOf('#');
  if (hashIndex >= 0) name = safeDecode(raw.slice(hashIndex + 1)).trim();
  const qIndex = beforeHash.indexOf('?');
  const base = qIndex >= 0 ? beforeHash.slice(0, qIndex) : beforeHash;
  const query = qIndex >= 0 ? new URLSearchParams(beforeHash.slice(qIndex + 1)) : new URLSearchParams();

  let userinfo;
  let hostport;
  const at = base.lastIndexOf('@');
  if (at >= 0) {
    userinfo = safeDecode(base.slice(0, at));
    hostport = decodeBase64(base.slice(at + 1)) && !base.slice(at + 1).includes(':') && !base.slice(at + 1).startsWith('[')
      ? decodeBase64(base.slice(at + 1))
      : base.slice(at + 1);
    if (!userinfo.includes(':')) {
      const decoded = decodeBase64(userinfo);
      if (!decoded.includes(':')) throw new Error('اطلاعات کاربری Shadowsocks معتبر نیست');
      userinfo = decoded;
    }
  } else {
    const decoded = decodeBase64(base);
    const lastAt = decoded.lastIndexOf('@');
    if (lastAt < 0) throw new Error('لینک Shadowsocks معتبر نیست');
    userinfo = decoded.slice(0, lastAt);
    hostport = decoded.slice(lastAt + 1);
  }

  const colon = userinfo.indexOf(':');
  if (colon < 1) throw new Error('روش رمزنگاری Shadowsocks مشخص نیست');
  const method = userinfo.slice(0, colon).trim();
  const password = userinfo.slice(colon + 1);
  const parsed = parseHostPort(hostport.trim());
  if (!parsed) throw new Error('آدرس سرور Shadowsocks معتبر نیست');
  const out = {
    type: 'shadowsocks',
    server: parsed.host,
    server_port: parsed.port,
    method,
    password,
  };
  const plugin = query.get('plugin');
  if (plugin) {
    const [pluginName, ...rest] = plugin.split(';');
    const opts = rest.join(';');
    if (pluginName === 'obfs-local' || pluginName === 'simple-obfs' || pluginName === 'obfs-local.exe') {
      out.plugin = 'obfs-local';
      out.plugin_opts = opts;
    } else {
      out.plugin = pluginName;
      if (opts) out.plugin_opts = opts;
    }
  }
  return {
    protocol: 'shadowsocks',
    name: name || `Shadowsocks ${parsed.host}:${parsed.port}`,
    host: parsed.host,
    port: parsed.port,
    outbound: out,
  };
}

function parseUserPassProxy(line) {
  const scheme = line.slice(0, line.indexOf('://')).toLowerCase();
  const raw = line.slice(line.indexOf('://') + 3);
  const hashIndex = raw.indexOf('#');
  const name = hashIndex >= 0 ? safeDecode(raw.slice(hashIndex + 1)).trim() : '';
  const beforeHash = hashIndex >= 0 ? raw.slice(0, hashIndex) : raw;
  const qIndex = beforeHash.indexOf('?');
  const base = qIndex >= 0 ? beforeHash.slice(0, qIndex) : beforeHash;
  const query = qIndex >= 0 ? new URLSearchParams(beforeHash.slice(qIndex + 1)) : new URLSearchParams();
  const at = base.lastIndexOf('@');
  let userinfo = at >= 0 ? base.slice(0, at) : '';
  const hostport = at >= 0 ? base.slice(at + 1) : base;
  let username = '';
  let password = '';
  if (userinfo) {
    userinfo = safeDecode(userinfo);
    if (!userinfo.includes(':')) {
      const decoded = decodeBase64(userinfo);
      if (decoded.includes(':')) userinfo = decoded;
    }
    const c = userinfo.indexOf(':');
    if (c >= 0) {
      username = userinfo.slice(0, c);
      password = userinfo.slice(c + 1);
    } else {
      username = userinfo;
    }
  }
  const parsed = parseHostPort(hostport);
  if (!parsed) throw new Error('آدرس سرور پروکسی معتبر نیست');
  const isSocks = scheme.startsWith('socks');
  const isHttps = scheme === 'https' || scheme === 'http+tls';
  const out = {
    type: isSocks ? 'socks' : 'http',
    server: parsed.host,
    server_port: parsed.port,
  };
  if (isSocks) out.version = '5';
  if (username) out.username = username;
  if (password) out.password = password;
  if (!isSocks && isHttps) {
    const params = new URLSearchParams(query);
    if (query.get('sni')) params.set('sni', query.get('sni'));
    out.tls = buildTls(params, parsed.host, { security: 'tls' });
  }
  const protocol = isSocks ? 'socks' : isHttps ? 'https' : 'http';
  const label = isSocks ? 'SOCKS5' : isHttps ? 'HTTPS' : 'HTTP';
  return {
    protocol,
    name: name || `${label} ${parsed.host}:${parsed.port}`,
    host: parsed.host,
    port: parsed.port,
    outbound: out,
  };
}

function parseHysteria2(line) {
  const { url, host, port, params } = parseUriHostPort(line);
  let password = safeDecode(url.username);
  if (url.password) password += `:${safeDecode(url.password)}`;
  if (!password) throw new Error('رمز (auth) در لینک Hysteria2 وجود ندارد');
  const out = {
    type: 'hysteria2',
    server: host,
    server_port: port,
    password,
    tls: buildTls(params, host, { security: 'tls' }),
  };
  const obfs = params.get('obfs');
  if (obfs && obfs !== 'none') {
    out.obfs = { type: obfs, password: params.get('obfs-password') || params.get('obfs_password') || '' };
  }
  const mport = params.get('mport') || params.get('hop-ports') || params.get('hop_ports') || '';
  if (mport) {
    const { normalizeHopPorts, normalizeHopInterval } = require('./anti-dpi-v43');
    const hop = normalizeHopPorts(mport);
    if (hop.singBox.length) {
      out.server_ports = hop.singBox;
      out.hop_interval = normalizeHopInterval(params.get('hop-interval') || params.get('hop_interval') || '30s');
    }
  }
  return {
    protocol: 'hysteria2',
    name: nameFrom(url, `Hysteria2 ${host}:${port}`),
    host,
    port,
    outbound: out,
  };
}

function parseTuic(line) {
  const { url, host, port, params } = parseUriHostPort(line);
  const uuid = safeDecode(url.username);
  const password = safeDecode(url.password);
  if (!uuid) throw new Error('UUID در لینک TUIC وجود ندارد');
  const out = {
    type: 'tuic',
    server: host,
    server_port: port,
    uuid,
    password,
    tls: buildTls(params, host, { security: 'tls' }),
  };
  const cc = params.get('congestion_control') || params.get('congestion');
  if (cc) out.congestion_control = cc;
  const relay = params.get('udp_relay_mode');
  if (relay) out.udp_relay_mode = relay;
  return {
    protocol: 'tuic',
    name: nameFrom(url, `TUIC ${host}:${port}`),
    host,
    port,
    outbound: out,
  };
}

function parseAnyTls(line) {
  const { url, host, port, params } = parseUriHostPort(line);
  let password = safeDecode(url.username);
  if (url.password) password += `:${safeDecode(url.password)}`;
  if (!password) throw new Error('رمز در لینک AnyTLS وجود ندارد');
  const out = {
    type: 'anytls',
    server: host,
    server_port: port,
    password,
    tls: buildTls(params, host, { security: 'tls', forceUtls: Boolean(params.get('fp')) }),
  };
  const paddingRaw = params.get('padding_scheme') || params.get('padding') || '';
  if (paddingRaw) {
    const lines = safeDecode(paddingRaw).split(/\r?\n|;/).map((l) => l.trim()).filter(Boolean).slice(0, 16);
    if (lines.length) out.padding_scheme = lines;
  }
  const idleCheck = params.get('idle_session_check_interval');
  if (idleCheck) out.idle_session_check_interval = idleCheck;
  const idleTimeout = params.get('idle_session_timeout');
  if (idleTimeout) out.idle_session_timeout = idleTimeout;
  const minIdle = Number(params.get('min_idle_session'));
  if (Number.isInteger(minIdle) && minIdle >= 0 && minIdle <= 64) out.min_idle_session = minIdle;
  return {
    protocol: 'anytls',
    name: nameFrom(url, `AnyTLS ${host}:${port}`),
    host,
    port,
    outbound: out,
  };
}

function parseShadowTls(line) {
  const { url, host, port, params } = parseUriHostPort(line);
  let password = safeDecode(url.username);
  if (url.password) password += `:${safeDecode(url.password)}`;
  const version = Number(params.get('version') || params.get('v') || 3);
  if (![1, 2, 3].includes(version)) throw new Error('نسخه ShadowTLS باید 1، 2 یا 3 باشد');
  if (version >= 2 && !password) throw new Error('رمز در لینک ShadowTLS v2/v3 وجود ندارد');
  const out = {
    type: 'shadowtls',
    server: host,
    server_port: port,
    version,
    ...(password ? { password } : {}),
    tls: buildTls(params, host, { security: 'tls', forceUtls: true }),
  };
  return {
    protocol: 'shadowtls',
    name: nameFrom(url, `ShadowTLS ${host}:${port}`),
    host,
    port,
    outbound: out,
  };
}

function parseHysteriaV1(line) {
  const { url, host, port, params } = parseUriHostPort(line);
  const auth = params.get('auth') || safeDecode(url.username) || '';
  const upMbps = Number(params.get('upmbps') || params.get('up') || 0);
  const downMbps = Number(params.get('downmbps') || params.get('down') || 0);
  const obfs = params.get('obfsParam') || params.get('obfs') || '';
  const protocol = params.get('protocol') || 'udp';
  const out = {
    type: 'hysteria',
    server: host,
    server_port: port,
    protocol: ['udp', 'wechat-video', 'faketcp'].includes(protocol) ? protocol : 'udp',
    ...(auth ? { auth_str: auth } : {}),
    ...(upMbps > 0 ? { up_mbps: upMbps } : {}),
    ...(downMbps > 0 ? { down_mbps: downMbps } : {}),
    ...(obfs ? { obfs } : {}),
    tls: buildTls(params, host, { security: 'tls' }),
  };
  return {
    protocol: 'hysteria',
    name: nameFrom(url, `Hysteria ${host}:${port}`),
    host,
    port,
    outbound: out,
  };
}

function parseWireGuardLink(line) {
  let url;
  try {
    url = new URL(line);
  } catch {
    throw new Error('لینک WireGuard نامعتبر است');
  }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const port = Number(url.port || 0);
  const privateKey = safeDecode(url.username);
  const params = url.searchParams;
  const publicKey = params.get('publickey') || params.get('public_key') || params.get('public-key') || safeDecode(url.password) || '';
  const addressRaw = params.get('address') || params.get('addresses') || params.get('ip') || '';
  const addresses = addressRaw.split(',').map((v) => v.trim()).filter(Boolean);
  if (!host || !port) throw new Error('آدرس یا پورت سرور در لینک WireGuard وجود ندارد');
  if (!privateKey) throw new Error('کلید خصوصی (private key) در لینک WireGuard وجود ندارد');
  if (!publicKey) throw new Error('کلید عمومی (public key) در لینک WireGuard وجود ندارد');
  const out = {
    type: 'wireguard',
    server: host,
    server_port: port,
    local_address: addresses.length ? addresses : ['172.16.0.2/32'],
    private_key: privateKey,
    peer_public_key: publicKey,
  };
  const psk = params.get('presharedkey') || params.get('preshared_key') || params.get('pre-shared-key') || '';
  if (psk) out.pre_shared_key = psk;
  const mtu = Number(params.get('mtu'));
  if (Number.isInteger(mtu) && mtu >= 576 && mtu <= 9000) out.mtu = mtu;
  const reserved = params.get('reserved');
  if (reserved) {
    const nums = reserved.split(',').map((v) => Number(v)).filter((v) => Number.isInteger(v) && v >= 0 && v <= 255);
    if (nums.length) out.reserved = nums;
  }
  return {
    protocol: 'wireguard',
    name: nameFrom(url, `WireGuard ${host}:${port}`),
    host,
    port,
    outbound: out,
  };
}

/**
 * Parse one share link. Returns null for empty/comment lines.
 * Throws on malformed links.
 */
function parseShareLink(input) {
  const line = String(input || '').trim();
  if (!line || line.startsWith('#')) return null;
  const lower = line.toLowerCase();
  let parsed;
  if (lower.startsWith('vless://')) parsed = parseVless(line);
  else if (lower.startsWith('vmess://')) parsed = parseVmess(line);
  else if (lower.startsWith('trojan://')) parsed = parseTrojan(line);
  else if (lower.startsWith('ss://')) parsed = parseShadowsocks(line);
  else if (lower.startsWith('hysteria2://') || lower.startsWith('hy2://')) parsed = parseHysteria2(line);
  else if (lower.startsWith('hysteria://')) parsed = parseHysteriaV1(line);
  else if (lower.startsWith('tuic://')) parsed = parseTuic(line);
  else if (lower.startsWith('anytls://')) parsed = parseAnyTls(line);
  else if (lower.startsWith('shadowtls://')) parsed = parseShadowTls(line);
  else if (lower.startsWith('wireguard://') || lower.startsWith('wg://')) parsed = parseWireGuardLink(line);
  else if (/^(socks5?|socks4a?|https?|http\+tls):\/\//i.test(line)) parsed = parseUserPassProxy(line);
  else throw new Error('پروتکل لینک پشتیبانی نمی‌شود');

  if (!parsed.outbound || !parsed.outbound.server || !parsed.outbound.server_port) {
    throw new Error('اطلاعات سرور در لینک کامل نیست');
  }
  if (!['vless', 'vmess', 'trojan', 'shadowsocks', 'socks', 'http', 'hysteria', 'hysteria2', 'tuic', 'anytls', 'shadowtls', 'wireguard'].includes(parsed.outbound.type)) {
    throw new Error('نوع پروتکل پشتیبانی نمی‌شود');
  }
  return {
    protocol: parsed.protocol,
    name: parsed.name,
    host: parsed.host,
    port: parsed.port,
    outbound: cleanObject(parsed.outbound),
    ...(parsed.pattng ? { pattng: cleanObject(parsed.pattng) } : {}),
    ...(parsed.fragment ? { fragment: cleanObject(parsed.fragment) } : {}),
    raw: line,
  };
}

function looksLikeBase64Blob(text) {
  const compact = String(text || '').replace(/\s+/g, '');
  return compact.length > 40 && /^[A-Za-z0-9+/=_-]+$/.test(compact) && !compact.includes('://');
}

function parseSubscriptionContent(content) {
  let text = String(content || '').replace(/^\uFEFF/, '').trim();
  const nodes = [];
  const errors = [];
  if (!text) return { nodes, errors: ['محتوای اشتراک خالی است'] };

  if (looksLikeBase64Blob(text)) {
    const decoded = decodeBase64(text);
    if (decoded.includes('://')) text = decoded;
  }

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  for (const line of lines) {
    try {
      const node = parseShareLink(line);
      if (node) nodes.push(node);
    } catch (err) {
      errors.push(err.message);
    }
  }
  if (nodes.length === 0 && errors.length === 0) errors.push('لینک معتبری در اشتراک پیدا نشد');
  return { nodes, errors };
}

/** Parse pasted text containing one or more share links (one per line). */
function parseLinksText(text) {
  const nodes = [];
  const errors = [];
  const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  for (const line of lines) {
    try {
      const node = parseShareLink(line);
      if (node) nodes.push(node);
    } catch (err) {
      errors.push(`${line.slice(0, 60)}…: ${err.message}`);
    }
  }
  return { nodes, errors };
}

module.exports = {
  parseShareLink,
  parseSubscriptionContent,
  parseLinksText,
  decodeBase64,
  cleanObject,
  stableId,
};
