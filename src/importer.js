'use strict';

const parser = require('./parser');
const { safeFetch } = require('./security/url-validator');

const { parseShareLink, decodeBase64, cleanObject } = parser;

const FINGERPRINTS = new Set(['chrome', 'firefox', 'edge', 'safari', '360', 'qq', 'ios', 'android', 'random', 'randomized']);
const SUPPORTED_OUTBOUND_TYPES = new Set(['vless', 'vmess', 'trojan', 'shadowsocks', 'socks', 'http', 'hysteria2', 'tuic', 'anytls', 'wireguard']);

function safeDecode(value) {
  if (value == null) return '';
  try {
    return decodeURIComponent(String(value));
  } catch {
    return String(value);
  }
}

function fingerprintOf(fp) {
  const value = String(fp || '').toLowerCase();
  return FINGERPRINTS.has(value) ? value : 'chrome';
}

/* ------------------------------- WireGuard ------------------------------- */

function parseWireGuard(line) {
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
  const awg = {};
  for (const k of ['jc', 'jmin', 'jmax', 's1', 's2', 'h1', 'h2', 'h3', 'h4']) {
    const val = params.get(k) || params.get(k.toUpperCase());
    if (val != null && Number.isFinite(Number(val))) awg[k] = Number(val);
  }
  const hash = url.hash ? safeDecode(url.hash.slice(1)).trim() : '';
  return {
    protocol: 'wireguard',
    name: hash || `WireGuard ${host}:${port}`,
    host,
    port,
    outbound: cleanObject(out),
    ...(Object.keys(awg).length ? { amnezia: awg } : {}),
    raw: line,
  };
}

function parseSsConfPayload(payload, fallbackName = 'Outline Server') {
  const raw = String(payload || '').trim();
  if (!raw) throw new Error('محتوای Outline ssconf خالی است');
  if (raw.startsWith('ss://')) {
    const node = parseAnyLink(raw);
    if (!node) throw new Error('لینک Outline ss:// نامعتبر است');
    return node;
  }
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error('فرمت JSON کلید Outline (ssconf) معتبر نیست');
  }
  if (data && data.error && data.error.message) {
    throw new Error(String(data.error.message));
  }
  const server = String(data.server || '').trim();
  const port = Number(data.server_port || 0);
  const method = String(data.method || 'chacha20-ietf-poly1305').trim();
  const password = String(data.password || '');
  if (!server || !port || !password) {
    throw new Error('اطلاعات سرور، پورت یا رمز در کلید Outline کامل نیست');
  }
  const name = String(data.name || fallbackName || `Outline ${server}:${port}`).slice(0, 80);
  const out = cleanObject({
    type: 'shadowsocks',
    server,
    server_port: port,
    method,
    password,
  });
  const encodedUser = Buffer.from(`${method}:${password}`, 'utf8').toString('base64url');
  const q = data.prefix ? `?prefix=${encodeURIComponent(data.prefix)}&outline=1` : '';
  return {
    protocol: 'shadowsocks',
    name,
    host: server,
    port,
    outbound: out,
    ...(data.prefix ? { outlinePrefix: String(data.prefix) } : {}),
    raw: `ss://${encodedUser}@${server}:${port}${q}#${encodeURIComponent(name)}`,
  };
}

async function resolveSsConfLink(ssconfUrl, fetchFn = null) {
  const raw = String(ssconfUrl || '').trim();
  if (!/^ssconf:\/\//i.test(raw)) throw new Error('لینک باید با ssconf:// شروع شود');
  const withoutHash = raw.split('#')[0];
  const hashName = raw.includes('#') ? safeDecode(raw.split('#')[1]).trim() : '';
  const httpsUrl = withoutHash.replace(/^ssconf:\/\//i, 'https://');
  const fetcher = fetchFn || (async (u) => {
    const res = await safeFetch(u, { headers: { 'User-Agent': 'Outline/1.0 Sayeban/1.0' } }, { maxRedirects: 4, timeoutMs: 12000, maxBytes: 2 * 1024 * 1024 });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  });
  const body = await fetcher(httpsUrl);
  return parseSsConfPayload(body, hashName || 'Outline Free');
}

/* --------------------------- text / link input --------------------------- */

/** Extract every share link found anywhere in a block of text. */
function extractShareLinks(text) {
  const re = /(?:vless|vmess|trojan|ss|ssr|hysteria2?|hy2|tuic|anytls|wireguard|wg|awg|socks5?|socks4a?|https?|http\+tls):\/\/[^\s"'<>`]+/gi;
  const out = [];
  const seen = new Set();
  const str = String(text || '');
  let m;
  while ((m = re.exec(str))) {
    const link = m[0].replace(/[)\],.;،؛]+$/g, '');
    if (!link || seen.has(link)) continue;
    seen.add(link);
    out.push(link);
  }
  return out;
}

function parseAnyLink(link) {
  const lower = String(link || '').toLowerCase();
  if (lower.startsWith('wireguard://') || lower.startsWith('wg://') || lower.startsWith('awg://')) return parseWireGuard(link);
  return parseShareLink(link);
}

function nodeFromOutbound(ob, fallbackName) {
  const type = String(ob.type || '').toLowerCase();
  if (!SUPPORTED_OUTBOUND_TYPES.has(type)) return null;
  if (!ob.server || !ob.server_port) return null;
  const out = { ...ob };
  delete out.tag;
  const name = String(fallbackName || ob.tag || `${type.toUpperCase()} ${ob.server}:${ob.server_port}`).slice(0, 80);
  return {
    protocol: type,
    name,
    host: String(ob.server),
    port: Number(ob.server_port),
    outbound: cleanObject(out),
    raw: JSON.stringify(out),
  };
}

/** Parse sing-box config, outbound array, or Clash JSON. */
function parseJsonConfig(text) {
  const nodes = [];
  const errors = [];
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { nodes, errors: ['JSON معتبر نیست'] };
  }
  let list = null;
  if (Array.isArray(data)) list = data;
  else if (data && Array.isArray(data.outbounds)) list = data.outbounds;
  else if (data && Array.isArray(data.proxies)) list = data.proxies;
  if (!list) return { nodes, errors: ['ساختار JSON پشتیبانی نمی‌شود (outbounds یا proxies پیدا نشد)'] };
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    if (Array.isArray(item.proxies)) {
      for (const p of item.proxies) {
        try {
          const n = clashProxyToNode(p);
          if (n) nodes.push(n);
        } catch (err) {
          errors.push(err.message);
        }
      }
      continue;
    }
    if (item.type === 'vless' || item.type === 'vmess' || item.type === 'trojan' || item.type === 'shadowsocks') {
      const n = nodeFromOutbound(item, item.tag || item.name);
      if (n) nodes.push(n);
    } else {
      const n = clashProxyToNode(item);
      if (n) nodes.push(n);
    }
  }
  if (!nodes.length && !errors.length) errors.push('هیچ کانفیگ معتبری در JSON پیدا نشد');
  return { nodes, errors };
}

/* --------------------------- Clash / Mihomo YAML -------------------------- */

function yamlScalar(raw) {
  let v = String(raw || '').trim();
  if (!v) return '';
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) return v.slice(1, -1);
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (v === 'null' || v === '~') return null;
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  if (v.startsWith('[') && v.endsWith(']')) {
    return v.slice(1, -1).split(',').map((x) => yamlScalar(x)).filter((x) => x !== '');
  }
  return v;
}

function parseYamlMap(lines, start, indent, target) {
  const obj = target || {};
  let i = start;
  while (i < lines.length) {
    const raw = lines[i];
    if (!raw.trim()) { i += 1; continue; }
    const ind = raw.match(/^ */)[0].length;
    if (ind < indent) break;
    if (ind > indent) { i += 1; continue; }
    const line = raw.trim();
    const kv = line.match(/^([A-Za-z0-9_.-]+):\s*(.*)$/);
    if (!kv) { i += 1; continue; }
    const key = kv[1];
    const rest = kv[2].trim();
    if (rest) {
      obj[key] = yamlScalar(rest);
      i += 1;
      continue;
    }
    let j = i + 1;
    while (j < lines.length && !lines[j].trim()) j += 1;
    if (j < lines.length && lines[j].match(/^ */)[0].length > indent) {
      const childIndent = lines[j].match(/^ */)[0].length;
      let k = j;
      while (k < lines.length) {
        if (!lines[k].trim()) { k += 1; continue; }
        if (lines[k].match(/^ */)[0].length < childIndent) break;
        k += 1;
      }
      if (lines[j].trim().startsWith('- ')) {
        const arr = [];
        let c = j;
        while (c < k) {
          const cl = lines[c];
          if (!cl.trim()) { c += 1; continue; }
          const ci = cl.match(/^ */)[0].length;
          if (ci !== childIndent || !cl.trim().startsWith('- ')) { c += 1; continue; }
          const restItem = cl.trim().slice(2).trim();
          const km = restItem.match(/^([A-Za-z0-9_.-]+):\s*(.*)$/);
          if (km) {
            let e = c + 1;
            while (e < k) {
              if (!lines[e].trim()) { e += 1; continue; }
              if (lines[e].match(/^ */)[0].length <= ci) break;
              e += 1;
            }
            const block = [' '.repeat(ci + 2) + restItem].concat(lines.slice(c + 1, e));
            const sub = parseYamlMap(block, 0, ci + 2, {});
            arr.push(sub);
            c = e;
          } else {
            arr.push(yamlScalar(restItem));
            c += 1;
          }
        }
        obj[key] = arr;
      } else {
        obj[key] = parseYamlMap(lines, j, childIndent, {});
      }
      i = k;
      continue;
    }
    obj[key] = {};
    i += 1;
  }
  return obj;
}

function clashProxyToNode(p) {
  if (!p || typeof p !== 'object') return null;
  const type = String(p.type || '').toLowerCase();
  const server = String(p.server || '').trim();
  const port = Number(p.port);
  if (!server || !port) return null;
  const name = String(p.name || `${type.toUpperCase()} ${server}:${port}`).slice(0, 80);
  let out = null;
  const tlsOn = p.tls === true || p.tls === 'true';
  const ro = p['reality-opts'] || null;
  const sni = p.servername || p.sni || (ro && (ro['server-name'] || ro.server_name)) || server;
  const fp = p['client-fingerprint'] || 'chrome';
  const insecure = p['skip-cert-verify'] === true;
  const makeTls = (reality) => {
    const t = { enabled: true, server_name: sni, insecure };
    if (p.alpn) t.alpn = Array.isArray(p.alpn) ? p.alpn : String(p.alpn).split(',').map((x) => x.trim()).filter(Boolean);
    if (fp || reality) t.utls = { enabled: true, fingerprint: fingerprintOf(fp) };
    if (reality) {
      t.reality = {
        enabled: true,
        public_key: String((ro && (ro['public-key'] || ro.public_key)) || ''),
        short_id: String((ro && (ro['short-id'] || ro.short_id)) || ''),
      };
    }
    return t;
  };
  const makeTransport = () => {
    const net = String(p.network || p.net || 'tcp').toLowerCase();
    if (net === 'ws') {
      const o = p['ws-opts'] || {};
      const t = { type: 'ws', path: o.path || '/' };
      if (o.headers && typeof o.headers === 'object') t.headers = o.headers;
      return t;
    }
    if (net === 'grpc') {
      const o = p['grpc-opts'] || {};
      return { type: 'grpc', service_name: o['grpc-service-name'] || '' };
    }
    if (net === 'httpupgrade') {
      const o = p['ws-opts'] || p.opts || {};
      const t = { type: 'httpupgrade', path: o.path || '/' };
      if (o.headers && o.headers.Host) t.host = o.headers.Host;
      return t;
    }
    if (net === 'h2' || net === 'http') {
      const o = p['h2-opts'] || p.http_opts || {};
      const t = { type: 'http', path: o.path || '/' };
      if (o.host) t.host = Array.isArray(o.host) ? o.host : [o.host];
      return t;
    }
    return undefined;
  };
  if (type === 'vless') {
    out = { type: 'vless', server, server_port: port, uuid: String(p.uuid || '') };
    if (p.flow) out.flow = p.flow;
    if (p['packet-encoding']) out.packet_encoding = p['packet-encoding'];
    if (ro && (ro['public-key'] || ro.public_key)) out.tls = makeTls(true);
    else if (tlsOn) out.tls = makeTls(false);
    const tr = makeTransport();
    if (tr) out.transport = tr;
  } else if (type === 'vmess') {
    const cipher = String(p.cipher || 'auto').toLowerCase();
    out = {
      type: 'vmess', server, server_port: port, uuid: String(p.uuid || ''),
      alter_id: Number(p.alterId || 0) || 0,
      security: ['auto', 'none', 'zero', 'aes-128-gcm', 'chacha20-poly1305'].includes(cipher) ? cipher : 'auto',
    };
    if (tlsOn) out.tls = makeTls(false);
    const tr = makeTransport();
    if (tr) out.transport = tr;
  } else if (type === 'trojan') {
    out = {
      type: 'trojan', server, server_port: port, password: String(p.password || ''),
      tls: makeTls(Boolean(ro && (ro['public-key'] || ro.public_key))),
    };
    const tr = makeTransport();
    if (tr) out.transport = tr;
  } else if (type === 'ss' || type === 'shadowsocks') {
    out = { type: 'shadowsocks', server, server_port: port, method: String(p.cipher || 'aes-256-gcm'), password: String(p.password || '') };
    if (p.plugin) {
      out.plugin = String(p.plugin);
      const po = p['plugin-opts'];
      if (po && typeof po === 'object') {
        const parts = [];
        if (po.mode) parts.push(String(po.mode));
        if (po.host) parts.push(`host=${po.host}`);
        if (po.path) parts.push(`path=${po.path}`);
        if (parts.length) out.plugin_opts = parts.join(';');
      }
    }
  } else if (type === 'socks5' || type === 'socks') {
    out = { type: 'socks', server, server_port: port, version: '5' };
    if (p.username) out.username = String(p.username);
    if (p.password) out.password = String(p.password);
  } else if (type === 'http') {
    out = { type: 'http', server, server_port: port };
    if (p.username) out.username = String(p.username);
    if (p.password) out.password = String(p.password);
    if (tlsOn) out.tls = makeTls(false);
  } else if (type === 'hysteria2') {
    out = { type: 'hysteria2', server, server_port: port, password: String(p.password || p.auth || ''), tls: makeTls(false) };
    if (p.obfs) out.obfs = { type: String(p.obfs), password: String(p['obfs-password'] || '') };
  } else if (type === 'tuic') {
    out = {
      type: 'tuic', server, server_port: port, uuid: String(p.uuid || ''), password: String(p.password || ''),
      congestion_control: p['congestion-controller'] || 'bbr', tls: makeTls(false),
    };
  } else if (type === 'wireguard') {
    const ips = Array.isArray(p.ip) ? p.ip : (p.ip ? [String(p.ip)] : []);
    out = {
      type: 'wireguard', server, server_port: port, local_address: ips.length ? ips : ['172.16.0.2/32'],
      private_key: String(p['private-key'] || ''), peer_public_key: String(p['public-key'] || ''), mtu: Number(p.mtu) || 1408,
    };
    if (p['pre-shared-key']) out.pre_shared_key = String(p['pre-shared-key']);
    if (Array.isArray(p.reserved)) out.reserved = p.reserved;
  } else {
    return null;
  }
  if (['vless', 'vmess', 'tuic'].includes(out.type) && !out.uuid) return null;
  if (['trojan', 'shadowsocks', 'hysteria2'].includes(out.type) && !out.password) return null;
  if (out.type === 'wireguard' && (!out.private_key || !out.peer_public_key)) return null;
  if (out.tls && out.tls.reality && !out.tls.reality.public_key) return null;
  return { protocol: out.type, name, host: server, port, outbound: cleanObject(out), raw: JSON.stringify(out) };
}

function parseClashYaml(text) {
  const nodes = [];
  const errors = [];
  const lines = String(text || '').split(/\r?\n/);
  const start = lines.findIndex((l) => /^\s*proxies:\s*$/.test(l));
  if (start < 0) return { nodes, errors: ['بخش proxies در فایل Clash پیدا نشد'] };
  const baseIndent = lines.slice(start + 1).find((l) => l.trim())?.match(/^ */)[0].length || 0;
  const proxies = [];
  let i = start + 1;
  while (i < lines.length) {
    const raw = lines[i];
    if (!raw.trim()) { i += 1; continue; }
    const ind = raw.match(/^ */)[0].length;
    const trimmed = raw.trim();
    if (ind < baseIndent) break;
    if (ind === baseIndent && !trimmed.startsWith('- ')) break;
    if (ind !== baseIndent || !trimmed.startsWith('- ')) { i += 1; continue; }
    let j = i + 1;
    while (j < lines.length) {
      const l = lines[j];
      if (!l.trim()) { j += 1; continue; }
      const li = l.match(/^ */)[0].length;
      if (li <= ind) break;
      j += 1;
    }
    const block = [' '.repeat(ind + 2) + trimmed.slice(1).trim()].concat(lines.slice(i + 1, j));
    proxies.push(parseYamlMap(block, 0, ind + 2, {}));
    i = j;
  }
  for (const p of proxies) {
    try {
      const n = clashProxyToNode(p);
      if (n) nodes.push(n);
      else errors.push(`پروکسی «${p && p.name ? p.name : '?'}» پشتیبانی نمی‌شود یا اطلاعاتش کامل نیست`);
    } catch (err) {
      errors.push(err.message);
    }
  }
  if (!nodes.length && !errors.length) errors.push('هیچ پروکسی معتبری در فایل Clash پیدا نشد');
  return { nodes, errors };
}

/* ------------------------------- main entry ------------------------------ */

function looksLikeBase64Blob(text) {
  const compact = String(text || '').replace(/\s+/g, '');
  return compact.length > 40 && /^[A-Za-z0-9+/=_-]+$/.test(compact) && !compact.includes('://');
}

/** Detect content type and parse configs from links, base64, JSON or Clash YAML. */
function parseAnyContent(content, kindHint = '') {
  let text = String(content || '').replace(/^\uFEFF/, '').trim();
  const nodes = [];
  let errors = [];
  let kind = kindHint || 'text';
  if (!text) return { nodes, errors: ['محتوا خالی است'], kind };

  if (text.startsWith('{') || text.startsWith('[')) {
    const json = parseJsonConfig(text);
    if (json.nodes.length) return { ...json, kind: 'json' };
    if (text.startsWith('{') && /"proxies"\s*:/.test(text)) return { ...json, kind: 'json' };
  }
  if (/^\s*\[Interface\]\s*$/im.test(text) && /^\s*\[Peer\]\s*$/im.test(text)) {
    const { parseWireGuardConf } = require('./v33-suite');
    const wg = parseWireGuardConf(text);
    if (wg.nodes.length) return { ...wg, kind: 'wireguard-conf' };
    errors = wg.errors;
  }
  if (/^\s*proxies:\s*$/m.test(text)) {
    const yaml = parseClashYaml(text);
    if (yaml.nodes.length) return { ...yaml, kind: 'clash' };
    errors = yaml.errors;
  }
  if (looksLikeBase64Blob(text)) {
    const decoded = decodeBase64(text);
    if (decoded.includes('://')) {
      text = decoded;
      kind = 'base64';
    }
  }
  const links = [];
  const seen = new Set();
  const push = (l) => {
    const link = String(l || '').trim();
    if (!link || seen.has(link)) return;
    seen.add(link);
    links.push(link);
  };
  for (const line of text.split(/\r?\n/)) {
    const l = line.trim();
    if (!l || l.startsWith('#')) continue;
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(l) && !/^https?:\/\//i.test(l)) push(l);
  }
  for (const l of extractShareLinks(text)) push(l);
  if (!links.length) {
    errors.push('هیچ کانفیگ یا لینک معتبری در متن پیدا نشد');
    return { nodes, errors: errors.slice(-3), kind };
  }
  const seenOutbound = new Set();
  for (const link of links) {
    try {
      const node = parseAnyLink(link);
      if (!node) continue;
      const key = JSON.stringify(node.outbound);
      if (seenOutbound.has(key)) continue;
      seenOutbound.add(key);
      nodes.push(node);
    } catch (err) {
      errors.push(`${link.slice(0, 48)}…: ${err.message}`);
    }
  }
  return { nodes, errors, kind };
}

module.exports = {
  parseAnyContent,
  parseJsonConfig,
  parseClashYaml,
  clashProxyToNode,
  nodeFromOutbound,
  parseWireGuard,
  parseSsConfPayload,
  resolveSsConfLink,
  extractShareLinks,
  SUPPORTED_OUTBOUND_TYPES,
};
