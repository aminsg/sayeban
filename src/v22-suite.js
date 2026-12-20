'use strict';

const fs = require('fs');
const path = require('path');
const net = require('net');
const tls = require('tls');
const zlib = require('zlib');
const crypto = require('crypto');

const { parseAnyContent } = require('./importer');
const { ensureDir } = require('./paths');
const { safeFetch } = require('./security/url-validator');

/* -------------------------------------------------------------------------- */
/* 1. Google / Gemini / AI Service 403 & Geo-Block Checker                    */
/* -------------------------------------------------------------------------- */

const AI_GOOGLE_ENDPOINTS = [
  { id: 'google', labelFa: 'گوگل (204)', labelEn: 'Google 204', host: 'www.google.com', path: '/generate_204', expect: [204, 200] },
  { id: 'gemini', labelFa: 'جمینای (Gemini)', labelEn: 'Gemini', host: 'gemini.google.com', path: '/', expect: [200, 301, 302, 307] },
  { id: 'openai', labelFa: 'ChatGPT / OpenAI', labelEn: 'OpenAI', host: 'chatgpt.com', path: '/', expect: [200, 301, 302, 307] },
  { id: 'claude', labelFa: 'Claude AI', labelEn: 'Claude', host: 'claude.ai', path: '/', expect: [200, 301, 302, 307] },
  { id: 'youtube', labelFa: 'یوتیوب', labelEn: 'YouTube', host: 'www.youtube.com', path: '/generate_204', expect: [204, 200] },
];

const GEO_BLOCK_REGEX = /(not available in your country|unsupported country|supported countries|this service is not available|region is not supported|access denied.*region|user location is not supported)/i;
const CAPTCHA_REGEX = /(unusual traffic|sorry\/index|recaptcha|verify you are human|cf-chl-bypass)/i;

function classifyHttpService(status, body, expected = [200, 204, 301, 302]) {
  const txt = String(body || '');
  if (!status || status <= 0) return { state: 'timeout', labelFa: 'پاسخ نداد', labelEn: 'Timeout', ok: false };
  if (CAPTCHA_REGEX.test(txt)) return { state: 'captcha', labelFa: 'کپچا / ترافیک غیرعادی', labelEn: 'Captcha', ok: false };
  if (GEO_BLOCK_REGEX.test(txt)) return { state: 'geo_blocked', labelFa: 'محدودیت کشور', labelEn: 'Geo-Blocked', ok: false };
  if (status === 403) return { state: 'blocked_403', labelFa: 'خطای 403 گوگل/سرویس', labelEn: 'HTTP 403', ok: false };
  if (status === 451) return { state: 'geo_blocked', labelFa: 'مسدودیت منطقه‌ای (451)', labelEn: 'HTTP 451', ok: false };
  if (expected.includes(status) || (status >= 200 && status < 400)) {
    return { state: 'ok', labelFa: 'قابل دسترسی', labelEn: 'OK', ok: true };
  }
  return { state: 'error', labelFa: `HTTP ${status}`, labelEn: `HTTP ${status}`, ok: false };
}

function httpGetViaLocalProxy({ proxyPort, host, reqPath = '/', timeoutMs = 6500 }) {
  return new Promise((resolve) => {
    const started = Date.now();
    let done = false;
    let rawSock = null;
    let tlsSock = null;
    const finish = (payload) => {
      if (done) return;
      done = true;
      try { if (tlsSock) tlsSock.destroy(); } catch {}
      try { if (rawSock) rawSock.destroy(); } catch {}
      resolve({ ms: Date.now() - started, ...payload });
    };
    const sendHttp = (stream) => {
      let buf = '';
      stream.setTimeout(timeoutMs);
      stream.once('timeout', () => finish({ status: 0, body: '', error: 'timeout' }));
      stream.once('error', (err) => finish({ status: 0, body: '', error: err.message }));
      stream.on('data', (chunk) => {
        buf += chunk.toString('utf8');
        if (buf.length > 32768) {
          stream.destroy();
        }
      });
      stream.once('close', () => {
        const m = buf.match(/^HTTP\/1\.[01]\s+(\d{3})/i);
        const status = m ? Number(m[1]) : 0;
        const bodyIdx = buf.indexOf('\r\n\r\n');
        const body = bodyIdx >= 0 ? buf.slice(bodyIdx + 4) : '';
        finish({ status, body });
      });
      stream.write(`GET ${reqPath} HTTP/1.1\r\nHost: ${host}\r\nUser-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36\r\nAccept-Language: en-US,en;q=0.9\r\nConnection: close\r\n\r\n`);
    };

    if (!proxyPort) {
      tlsSock = tls.connect({ host, port: 443, servername: host, timeout: timeoutMs }, () => sendHttp(tlsSock));
      tlsSock.once('error', (err) => finish({ status: 0, body: '', error: err.message }));
      tlsSock.once('timeout', () => finish({ status: 0, body: '', error: 'timeout' }));
      return;
    }

    rawSock = net.connect(Number(proxyPort), '127.0.0.1');
    rawSock.setTimeout(timeoutMs);
    rawSock.once('timeout', () => finish({ status: 0, body: '', error: 'proxy timeout' }));
    rawSock.once('error', (err) => finish({ status: 0, body: '', error: err.message }));
    rawSock.once('connect', () => {
      rawSock.write(`CONNECT ${host}:443 HTTP/1.1\r\nHost: ${host}:443\r\n\r\n`);
    });
    let hdr = '';
    const onProxyData = (chunk) => {
      hdr += chunk.toString('ascii');
      if (!hdr.includes('\r\n\r\n')) return;
      rawSock.removeListener('data', onProxyData);
      if (!/^HTTP\/1\.[01]\s+200\b/i.test(hdr)) {
        const m = hdr.match(/^HTTP\/1\.[01]\s+(\d{3})/i);
        return finish({ status: m ? Number(m[1]) : 0, body: '', error: 'proxy connect refused' });
      }
      tlsSock = tls.connect({ socket: rawSock, servername: host }, () => sendHttp(tlsSock));
      tlsSock.once('error', (err) => finish({ status: 0, body: '', error: err.message }));
    };
    rawSock.on('data', onProxyData);
  });
}

async function checkGoogleAiAccess({
  proxyPort = null,
  timeoutMs = 6500,
  probeFn = null,
  endpoints = AI_GOOGLE_ENDPOINTS,
} = {}) {
  const results = await Promise.all(endpoints.map(async (ep) => {
    const res = probeFn
      ? await probeFn(ep, { proxyPort, timeoutMs }).catch((e) => ({ status: 0, body: '', ms: null, error: e.message }))
      : await httpGetViaLocalProxy({ proxyPort, host: ep.host, reqPath: ep.path, timeoutMs });
    const cls = classifyHttpService(res.status, res.body, ep.expect);
    return {
      ...cls,
      id: ep.id,
      host: ep.host,
      serviceFa: ep.labelFa,
      serviceEn: ep.labelEn,
      labelFa: ep.labelFa,
      labelEn: ep.labelEn,
      stateLabelFa: cls.labelFa,
      stateLabelEn: cls.labelEn,
      status: res.status || 0,
      ms: res.ms != null ? res.ms : null,
    };
  }));

  const gemini = results.find((r) => r.id === 'gemini');
  const google = results.find((r) => r.id === 'google');
  const okCount = results.filter((r) => r.ok).length;
  let verdict = 'ok';
  let summaryFa = 'دسترسی کامل به گوگل و سرویس‌های هوش مصنوعی سالم است.';
  let summaryEn = 'Full access to Google & AI services looks clean.';

  if (okCount === 0) {
    verdict = 'unreachable';
    summaryFa = 'هیچ‌یک از سرویس‌های گوگل/AI پاسخ ندادند.';
    summaryEn = 'None of the Google/AI endpoints responded.';
  } else if (gemini && gemini.state === 'blocked_403') {
    verdict = 'blocked_403';
    summaryFa = 'خطای 403 روی جمینای/گوگل شناسایی شد — این آی‌پی برای AI محدود است.';
    summaryEn = 'HTTP 403 detected on Gemini/Google — this IP is flagged or blocked.';
  } else if (gemini && gemini.state === 'geo_blocked') {
    verdict = 'geo_blocked';
    summaryFa = 'محدودیت جغرافیایی روی جمینای شناسایی شد — کشور سرور را تغییر دهید.';
    summaryEn = 'Geo-block detected on Gemini — switch to a supported server country.';
  } else if (google && google.state === 'captcha') {
    verdict = 'captcha';
    summaryFa = 'آی‌پی سرور روی گوگل کپچا می‌دهد (کیفیت پایین IP).';
    summaryEn = 'Server IP triggers Google captcha (flagged exit IP).';
  } else if (okCount < results.length) {
    verdict = 'partial';
    summaryFa = `${okCount} از ${results.length} سرویس بدون خطا در دسترس است.`;
    summaryEn = `${okCount}/${results.length} services are reachable without errors.`;
  }

  return {
    ok: true,
    verdict,
    okCount,
    total: results.length,
    viaProxy: Boolean(proxyPort),
    summaryFa,
    summaryEn,
    results,
    checkedAt: Date.now(),
  };
}

/* -------------------------------------------------------------------------- */
/* 2. NapsternetV (.npv / .npvt / .npvs) Codec & Safe Converter               */
/* -------------------------------------------------------------------------- */

function encryptSayebanVault(plaintext, passphrase) {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(String(passphrase), salt, 32);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(Buffer.from(plaintext, 'utf8')), cipher.final()]);
  const tag = cipher.getAuthTag();
  return JSON.stringify({
    format: 'sayeban-npvs-v1',
    alg: 'AES-256-GCM',
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: enc.toString('base64'),
  }, null, 2);
}

function decryptSayebanVault(obj, passphrase) {
  if (!passphrase) throw new Error('این فایل .npvs رمزنگاری شده است؛ رمز عبور را وارد کنید.');
  const salt = Buffer.from(obj.salt, 'base64');
  const iv = Buffer.from(obj.iv, 'base64');
  const tag = Buffer.from(obj.tag, 'base64');
  const data = Buffer.from(obj.data, 'base64');
  const key = crypto.scryptSync(String(passphrase), salt, 32);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

function tryGunzipBuffer(buf) {
  if (!buf || buf.length < 2) return null;
  // gzip magic 1f 8b
  if (buf[0] === 0x1f && buf[1] === 0x8b) {
    try { return zlib.gunzipSync(buf); } catch { return null; }
  }
  return null;
}

function extractUrisFromObject(obj, acc = []) {
  if (!obj) return acc;
  if (typeof obj === 'string') {
    const matches = obj.match(/(?:vless|vmess|trojan|ss|ssr|hysteria2?|hy2|tuic|wireguard|wg|socks5?|http):\/\/[^\s"'<>]+/gi);
    if (matches) acc.push(...matches);
    return acc;
  }
  if (Array.isArray(obj)) {
    for (const it of obj) extractUrisFromObject(it, acc);
    return acc;
  }
  if (typeof obj === 'object') {
    for (const v of Object.values(obj)) extractUrisFromObject(v, acc);
  }
  return acc;
}

function parseNapsternetContent(rawInput, { filename = '', passphrase = '' } = {}) {
  let text = String(rawInput || '').trim();
  const ext = path.extname(String(filename || '')).toLowerCase();
  const isNpv = ['.npv', '.npvt', '.npvs'].includes(ext) || /^(npvt|npv4|npvs):\/\//i.test(text);

  if (!text) {
    return { ok: false, error: 'محتوای فایل یا لینک خالی است.', nodes: [], format: ext || 'unknown' };
  }

  // Strip custom scheme prefix if pasted as npvt://... or npv4://...
  text = text.replace(/^(npvt|npv4|npvs):\/\//i, '').trim();

  // Check if Sayeban encrypted .npvs JSON envelope
  try {
    const parsedJson = JSON.parse(text);
    if (parsedJson && parsedJson.format === 'sayeban-npvs-v1' && parsedJson.data) {
      const decrypted = decryptSayebanVault(parsedJson, passphrase);
      const inner = parseNapsternetContent(decrypted, { filename: 'inner.npv' });
      return { ...inner, decrypted: true, format: 'npvs-encrypted' };
    }
    const uris = extractUrisFromObject(parsedJson);
    if (uris.length) {
      const res = parseAnyContent(uris.join('\n'));
      return {
        ok: res.nodes.length > 0,
        format: ext || 'npv-json',
        decodedMethod: 'json-extract',
        nodes: res.nodes,
        errors: res.errors || [],
        rawCount: uris.length,
      };
    }
  } catch (err) {
    if (err.message && err.message.includes('رمز')) throw err;
  }

  // Try direct URI parsing first
  const direct = parseAnyContent(text);
  if (direct.nodes && direct.nodes.length > 0) {
    return {
      ok: true,
      format: isNpv ? (ext || 'npvt-uri') : 'uri-list',
      decodedMethod: 'direct',
      nodes: direct.nodes,
      errors: direct.errors || [],
      rawCount: direct.nodes.length,
    };
  }

  // Try Base64 (url-safe or standard) + optional gzip
  const cleanB64 = text.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (/^[A-Za-z0-9+/=]{16,}$/.test(cleanB64)) {
    try {
      const buf = Buffer.from(cleanB64, 'base64');
      const gunzipped = tryGunzipBuffer(buf);
      const decoded = (gunzipped || buf).toString('utf8');
      try {
        const j = JSON.parse(decoded);
        if (j && j.format === 'sayeban-npvs-v1' && j.data) {
          const decrypted = decryptSayebanVault(j, passphrase);
          const inner = parseNapsternetContent(decrypted, { filename: 'inner.npv' });
          return { ...inner, decrypted: true, format: 'npvs-encrypted' };
        }
        const uris = extractUrisFromObject(j);
        if (uris.length) {
          const res = parseAnyContent(uris.join('\n'));
          return {
            ok: res.nodes.length > 0,
            format: gunzipped ? 'npvt-gzip-b64' : 'npvt-b64-json',
            decodedMethod: gunzipped ? 'gzip+base64' : 'base64-json',
            nodes: res.nodes,
            errors: res.errors || [],
            rawCount: uris.length,
          };
        }
      } catch (err) {
        if (err.message && err.message.includes('رمز')) throw err;
      }
      const resText = parseAnyContent(decoded);
      if (resText.nodes && resText.nodes.length > 0) {
        return {
          ok: true,
          format: gunzipped ? 'npvt-gzip-b64' : 'npvt-b64',
          decodedMethod: gunzipped ? 'gzip+base64' : 'base64',
          nodes: resText.nodes,
          errors: resText.errors || [],
          rawCount: resText.nodes.length,
        };
      }
    } catch (err) {
      if (err.message && err.message.includes('رمز')) throw err;
    }
  }

  // Honest explanation for proprietary locked NapsternetV account-bound configs
  return {
    ok: false,
    format: ext || 'npvt-locked',
    locked: true,
    nodes: [],
    error: 'این فایل احتمالاً با کلید اختصاصی و قفل‌شده اپلیکیشن NapsternetV رمزنگاری شده است و بدون کلید اصلی سازنده قابل بازگشایی نیست. فایل‌های .npv / .npvt / .npvs باز، Base64، Gzip، JSON یا رمزنگاری‌شده با سایه‌بان به‌طور کامل پشتیبانی می‌شوند.',
  };
}

function exportToNapsternetFormat(nodes = [], { format = 'npvt', passphrase = '' } = {}) {
  const cleanFmt = ['npv', 'npvt', 'npvs'].includes(format) ? format : 'npvt';
  const list = (nodes || [])
    .filter((n) => n && n.raw)
    .map((n) => ({
      name: n.name,
      protocol: n.protocol,
      host: n.host,
      port: n.port,
      uri: n.raw,
    }));
  const payload = JSON.stringify({
    generator: 'Sayeban',
    format: cleanFmt,
    exportedAt: new Date().toISOString(),
    count: list.length,
    configs: list,
  }, null, 2);

  if (cleanFmt === 'npv') {
    return { filename: `sayeban-export.npv`, mime: 'application/json', content: payload, count: list.length, encrypted: false };
  }
  if (cleanFmt === 'npvt') {
    const b64 = Buffer.from(payload, 'utf8').toString('base64');
    return { filename: `sayeban-export.npvt`, mime: 'text/plain', content: `npvt://${b64}`, count: list.length, encrypted: false };
  }
  if (passphrase) {
    const enc = encryptSayebanVault(payload, passphrase);
    return { filename: `sayeban-export.npvs`, mime: 'application/json', content: enc, count: list.length, encrypted: true };
  }
  return { filename: `sayeban-export.npvs`, mime: 'application/json', content: payload, count: list.length, encrypted: false };
}

/* -------------------------------------------------------------------------- */
/* 3. Extra Cores: Hysteria2 Standalone & GoST v3 Builders + Download Specs   */
/* -------------------------------------------------------------------------- */

function buildHysteriaConfigYaml(node, settings = {}) {
  if (!node || !node.host) throw new Error('سرور معتبری انتخاب نشده است.');
  const ob = node.outbound || {};
  const port = Number(node.port || ob.server_port || 443);
  const auth = String(ob.password || ob.uuid || '').trim();
  const sni = String((ob.tls && ob.tls.server_name) || node.host).trim();
  const insecure = Boolean(ob.tls && ob.tls.insecure);
  const localPort = Number(settings.localPort) || 2080;
  const allowLan = Boolean(settings.allowLan);
  const listenHost = allowLan ? '0.0.0.0' : '127.0.0.1';
  const lines = [
    `server: ${node.host}:${port}`,
    `auth: ${JSON.stringify(auth)}`,
    'tls:',
    `  sni: ${JSON.stringify(sni)}`,
    `  insecure: ${insecure ? 'true' : 'false'}`,
  ];
  if (ob.obfs && ob.obfs.type) {
    lines.push('obfs:');
    lines.push(`  type: ${ob.obfs.type}`);
    if (ob.obfs.password) {
      lines.push('  salamander:');
      lines.push(`    password: ${JSON.stringify(String(ob.obfs.password))}`);
    }
  }
  lines.push(
    'socks5:',
    `  listen: ${listenHost}:${localPort}`,
    'http:',
    `  listen: ${listenHost}:${Math.min(65535, localPort + 1)}`,
    'lazy: true',
  );
  return lines.join('\n') + '\n';
}

function buildGostConfigJson(node, settings = {}) {
  const localPort = Number(settings.localPort) || 2080;
  const allowLan = Boolean(settings.allowLan);
  const listenHost = allowLan ? '0.0.0.0' : '127.0.0.1';
  const proto = String((node && node.protocol) || 'socks').toLowerCase();
  const host = (node && node.host) || '';
  const port = Number((node && node.port) || 443);
  const ob = (node && node.outbound) || {};
  const chainNode = host ? {
    name: 'upstream-0',
    addr: `${host}:${port}`,
    connector: {
      type: proto === 'http' ? 'http' : (proto === 'ss' || proto === 'shadowsocks' ? 'ss' : 'socks5'),
      ...(ob.username && ob.password ? { auth: { username: String(ob.username), password: String(ob.password) } } : {}),
    },
    dialer: {
      type: (ob.tls && ob.tls.enabled) ? 'tls' : 'tcp',
      ...((ob.tls && ob.tls.server_name) ? { tls: { serverName: String(ob.tls.server_name) } } : {}),
    },
  } : null;

  return {
    services: [
      {
        name: 'sayeban-mixed',
        addr: `${listenHost}:${localPort}`,
        handler: {
          type: 'auto',
          ...(chainNode ? { chain: 'sayeban-chain' } : {}),
        },
        listener: { type: 'tcp' },
      },
    ],
    chains: chainNode ? [{ name: 'sayeban-chain', hops: [{ name: 'hop-0', nodes: [chainNode] }] }] : [],
  };
}

function buildExtraCoreDownloadSpec(kind, plat = process.platform, arch = process.arch) {
  const isWin = plat === 'win32';
  const isMac = plat === 'darwin';
  const isArm64 = arch === 'arm64';
  const goArch = isArm64 ? 'arm64' : (arch === 'ia32' ? '386' : 'amd64');
  const ext = isWin ? '.exe' : '';

  if (kind === 'hysteria') {
    const osName = isWin ? 'windows' : isMac ? 'darwin' : 'linux';
    const file = `hysteria-${osName}-${goArch}${ext}`;
    return {
      binName: `hysteria${ext}`,
      directUrls: [`https://github.com/apernet/hysteria/releases/latest/download/${file}`],
      isArchive: false,
    };
  }
  if (kind === 'gost') {
    const osName = isWin ? 'windows' : isMac ? 'darwin' : 'linux';
    const patterns = [
      new RegExp(`gost_.*_${osName}_${goArch}\\.(zip|tar\\.gz)$`, 'i'),
      new RegExp(`${osName}_${goArch}\\.(zip|tar\\.gz)$`, 'i'),
    ];
    return {
      binName: `gost${ext}`,
      releaseApi: 'https://api.github.com/repos/go-gost/gost/releases/latest',
      assetPatterns: patterns,
      isArchive: true,
    };
  }
  throw new Error(`هسته «${kind}» ناشناخته است.`);
}

/* -------------------------------------------------------------------------- */
/* 4. Auto GFW Rule Updater + YouTube/Google Fast Preset + Free Catalog       */
/* -------------------------------------------------------------------------- */

const GFW_RULE_SOURCES = [
  {
    id: 'iran-domains',
    nameFa: 'دامنه‌های مستقیم ایران',
    nameEn: 'Iran Direct Domains',
    url: 'https://raw.githubusercontent.com/bootmortis/iran-hosted-domains/main/rules/domain.txt',
    mirrors: ['https://cdn.jsdelivr.net/gh/bootmortis/iran-hosted-domains@main/rules/domain.txt'],
    target: 'directDomains',
  },
  {
    id: 'gfwlist',
    nameFa: 'فهرست دامنه‌های فیلترشده (GFWList)',
    nameEn: 'GFWList Proxy Domains',
    url: 'https://raw.githubusercontent.com/Loyalsoldier/v2ray-rules-dat/release/proxy-list.txt',
    mirrors: ['https://cdn.jsdelivr.net/gh/Loyalsoldier/v2ray-rules-dat@release/proxy-list.txt'],
    target: 'proxyDomains',
  },
  {
    id: 'ads-block',
    nameFa: 'فهرست مسدودسازی تبلیغات و ردیاب‌ها',
    nameEn: 'Ads & Trackers Blocklist',
    url: 'https://raw.githubusercontent.com/Loyalsoldier/v2ray-rules-dat/release/reject-list.txt',
    mirrors: ['https://cdn.jsdelivr.net/gh/Loyalsoldier/v2ray-rules-dat@release/reject-list.txt'],
    target: 'blockDomains',
  },
];

function extractDomainLines(text, max = 300) {
  const out = [];
  const seen = new Set();
  for (const raw of String(text || '').split(/\r?\n/)) {
    let line = raw.trim().toLowerCase();
    if (!line || line.startsWith('#') || line.startsWith('!')) continue;
    line = line.replace(/^(full:|domain:|keyword:|regexp:)/i, '').replace(/^\.+/, '');
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(line)) continue;
    if (seen.has(line)) continue;
    seen.add(line);
    out.push(line);
    if (out.length >= max) break;
  }
  return out;
}

async function updateGfwRuleLists({ dataDir = '', fetchFn = null, maxPerList = 200 } = {}) {
  const fetcher = fetchFn || (async (u) => {
    const res = await safeFetch(u, {
      headers: { 'User-Agent': 'Sayeban/2.2' },
    }, { maxRedirects: 4, timeoutMs: 10000, maxBytes: 8 * 1024 * 1024 });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  });

  const results = [];
  const extracted = { directDomains: [], proxyDomains: [], blockDomains: [] };
  for (const src of GFW_RULE_SOURCES) {
    const urls = [src.url, ...(src.mirrors || [])];
    let body = '';
    let usedUrl = src.url;
    let lastErr = null;
    for (const u of urls) {
      try {
        const txt = await fetcher(u);
        if (txt && txt.length > 20) {
          body = txt;
          usedUrl = u;
          break;
        }
      } catch (err) {
        lastErr = err;
      }
    }
    if (!body) {
      results.push({ id: src.id, nameFa: src.nameFa, nameEn: src.nameEn, ok: false, count: 0, error: lastErr ? lastErr.message : 'fetch failed' });
      continue;
    }
    const domains = extractDomainLines(body, maxPerList);
    extracted[src.target] = domains;
    results.push({ id: src.id, nameFa: src.nameFa, nameEn: src.nameEn, ok: true, count: domains.length, source: usedUrl });
  }

  const meta = {
    updatedAt: Date.now(),
    okCount: results.filter((r) => r.ok).length,
    total: results.length,
    results,
  };

  if (dataDir) {
    try {
      ensureDir(dataDir);
      fs.writeFileSync(path.join(dataDir, 'gfw-rules-cache.json'), JSON.stringify({ meta, extracted }), 'utf8');
    } catch {}
  }

  return { ok: true, meta, extracted };
}

const YOUTUBE_GOOGLE_PRESET = {
  id: 'youtube-google-fast',
  nameFa: 'کانفیگ بهینه یوتیوب و گوگل (ضدسانسور + DPI)',
  nameEn: 'YouTube & Google Fast Preset (Anti-DPI)',
  proxyDomains: [
    'youtube.com', 'googlevideo.com', 'ytimg.com', 'youtu.be',
    'youtubei.googleapis.com', 'youtube-nocookie.com', 'ggpht.com', 'yt3.ggpht.com',
    'withyoutube.com', 'googleusercontent.com', 'accounts.google.com',
    'google.com', 'gstatic.com', 'googleapis.com', 'fonts.googleapis.com',
    'gemini.google.com', 'aistudio.google.com', 'ai.google.dev',
    'generativelanguage.googleapis.com', 'notebooklm.google.com', 'deepmind.google',
  ],
  fragmentEnabled: true,
  fragmentPreset: 'mci_aggressive',
  fragmentFallbackDelay: '100ms',
  recordFragment: true,
  dnsLeakProtection: true,
  remoteDns: '1.1.1.1',
  splitDns: {
    enabled: true,
    cacheEnabled: true,
    defaultDns: '1.1.1.1',
    streamingDns: '8.8.8.8',
    aiDns: '1.1.1.1',
  },
  dpiUnblocker: {
    preset: 'aggressive',
    dohServer: '1.1.1.1',
    port: 2089,
  },
};

const BUILTIN_FREE_CATALOG = [
  { id: 'v2ray-pools', kind: 'harvest', nameFa: 'استخر ۶ مخزن رایگان V2Ray', nameEn: '6 Public V2Ray Pools', descFa: 'جست‌وجو و تست TCP خودکار سرورهای VLESS/VMess/Trojan/SS با آینه jsDelivr.' },
  { id: 'proxy-pools', kind: 'proxy', nameFa: 'استخر پروکسی رایگان SOCKS5/HTTP', nameEn: 'Public SOCKS5/HTTP Pools', descFa: 'جایگزین سریع در زمان اختلال مخازن V2Ray.' },
  { id: 'vpngate', kind: 'vpngate', nameFa: 'رله‌های داوطلبانه VPNGate', nameEn: 'VPNGate Volunteer Relays', descFa: 'سرورهای رایگان ژاپن و جهان با کش ضدخطای 502 و نصب OpenVPN داخلی.' },
  { id: 'youtube-fast', kind: 'youtube', nameFa: 'پروفایل بهینه یوتیوب و گوگل', nameEn: 'YouTube & Google Fast Preset', descFa: 'اعمال Fragment، Split-DNS و مسیریابی ویژه یوتیوب، گوگل و جمینای.' },
  { id: 'gfw-updater', kind: 'gfw', nameFa: 'به‌روزرسان خودکار فهرست GFW / ایران', nameEn: 'Auto GFW / Iran Rule Updater', descFa: 'دریافت آخرین دامنه‌های ایران، فیلترشده (GFW) و تبلیغات.' },
  { id: 'cf-worker', kind: 'worker', nameFa: 'سرور شخصی رایگان Cloudflare Workers', nameEn: 'Free Cloudflare Worker Server', descFa: 'ساخت کانفیگ اختصاصی پایدار روی اکانت رایگان کلودفلیر.' },
];

/* -------------------------------------------------------------------------- */
/* 5. Usage Ledger (Daily / Monthly / App / Node / Country)                   */
/* -------------------------------------------------------------------------- */

function dayKey(ts = Date.now()) {
  const d = new Date(ts);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function monthKey(ts = Date.now()) {
  return dayKey(ts).slice(0, 7);
}

function emptyUsageStats() {
  return { daily: {}, monthly: {}, byApp: {}, byNode: {}, byCountry: {}, totalDown: 0, totalUp: 0 };
}

function recordUsageSample(usageStats, { downDelta = 0, upDelta = 0, app = '', nodeName = '', country = '', ts = Date.now() } = {}) {
  const u = usageStats && typeof usageStats === 'object' ? usageStats : emptyUsageStats();
  if (!u.daily) u.daily = {};
  if (!u.monthly) u.monthly = {};
  if (!u.byApp) u.byApp = {};
  if (!u.byNode) u.byNode = {};
  if (!u.byCountry) u.byCountry = {};

  const down = Math.max(0, Number(downDelta) || 0);
  const up = Math.max(0, Number(upDelta) || 0);
  if (down === 0 && up === 0) return u;

  const dk = dayKey(ts);
  const mk = monthKey(ts);
  u.totalDown = (u.totalDown || 0) + down;
  u.totalUp = (u.totalUp || 0) + up;

  u.daily[dk] = u.daily[dk] || { down: 0, up: 0 };
  u.daily[dk].down += down;
  u.daily[dk].up += up;

  u.monthly[mk] = u.monthly[mk] || { down: 0, up: 0 };
  u.monthly[mk].down += down;
  u.monthly[mk].up += up;

  if (app) {
    const k = String(app).slice(0, 48);
    u.byApp[k] = (u.byApp[k] || 0) + down + up;
  }
  if (nodeName) {
    const k = String(nodeName).slice(0, 48);
    u.byNode[k] = (u.byNode[k] || 0) + down + up;
  }
  if (country) {
    const k = String(country).toUpperCase().slice(0, 4);
    u.byCountry[k] = (u.byCountry[k] || 0) + down + up;
  }

  // Keep max 45 days & 12 months
  const days = Object.keys(u.daily).sort();
  while (days.length > 45) delete u.daily[days.shift()];
  const months = Object.keys(u.monthly).sort();
  while (months.length > 12) delete u.monthly[months.shift()];

  return u;
}

function summarizeUsageReport(usageStats) {
  const u = usageStats || emptyUsageStats();
  const dk = dayKey();
  const mk = monthKey();
  const today = (u.daily && u.daily[dk]) || { down: 0, up: 0 };
  const thisMonth = (u.monthly && u.monthly[mk]) || { down: 0, up: 0 };
  const topList = (obj) => Object.entries(obj || {})
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .slice(0, 8)
    .map(([name, bytes]) => ({ name, bytes: Number(bytes) || 0 }));
  const dailySeries = Object.keys(u.daily || {})
    .sort()
    .slice(-14)
    .map((date) => ({ date, down: u.daily[date].down || 0, up: u.daily[date].up || 0 }));

  return {
    today: { date: dk, down: today.down, up: today.up, total: today.down + today.up },
    month: { month: mk, down: thisMonth.down, up: thisMonth.up, total: thisMonth.down + thisMonth.up },
    total: { down: u.totalDown || 0, up: u.totalUp || 0, total: (u.totalDown || 0) + (u.totalUp || 0) },
    dailySeries,
    topApps: topList(u.byApp),
    topNodes: topList(u.byNode),
    topCountries: topList(u.byCountry),
  };
}

/* -------------------------------------------------------------------------- */
/* 6. 24h Node Stability Tracker & Sparkline Helper                           */
/* -------------------------------------------------------------------------- */

function recordNodeStability(nodeHistory, nodeId, { ok = false, ms = null, ts = Date.now() } = {}) {
  const hist = nodeHistory && typeof nodeHistory === 'object' ? nodeHistory : {};
  if (!nodeId) return hist;
  const arr = Array.isArray(hist[nodeId]) ? hist[nodeId] : [];
  arr.push({ t: ts, ok: Boolean(ok), ms: ok && ms != null ? Math.round(Number(ms)) : null });
  const cutoff = ts - 24 * 60 * 60 * 1000;
  const pruned = arr.filter((s) => s && s.t >= cutoff).slice(-48);
  hist[nodeId] = pruned;
  return hist;
}

function computeStabilityStats(samples = []) {
  const arr = Array.isArray(samples) ? samples : [];
  if (!arr.length) return { score: null, avgMs: null, samples: 0, points: [] };
  const okSamples = arr.filter((s) => s.ok);
  const score = Math.round((okSamples.length / arr.length) * 100);
  const msVals = okSamples.map((s) => s.ms).filter((x) => typeof x === 'number' && Number.isFinite(x));
  const avgMs = msVals.length ? Math.round(msVals.reduce((a, b) => a + b, 0) / msVals.length) : null;
  return { score, avgMs, samples: arr.length, points: arr.slice(-24) };
}

/* -------------------------------------------------------------------------- */
/* 7. Automation Profiles Evaluator (Time Window / Network Trigger)           */
/* -------------------------------------------------------------------------- */

function isTimeInRange(hourMinute, start, end) {
  if (!start || !end) return false;
  const toMin = (s) => {
    const [h, m] = String(s).split(':').map((x) => Number(x) || 0);
    return h * 60 + m;
  };
  const cur = toMin(hourMinute);
  const st = toMin(start);
  const en = toMin(end);
  if (st <= en) return cur >= st && cur <= en;
  // Overnight range e.g. 23:00 -> 07:00
  return cur >= st || cur <= en;
}

function evaluateAutomationRules(rules = [], { now = new Date(), networkSignature = '' } = {}) {
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const matched = [];
  for (const r of rules || []) {
    if (!r || !r.enabled) continue;
    let hit = false;
    if (r.triggerType === 'time') {
      hit = isTimeInRange(hhmm, r.startTime, r.endTime);
    } else if (r.triggerType === 'network' && r.networkMatch && networkSignature) {
      hit = String(networkSignature).toLowerCase().includes(String(r.networkMatch).toLowerCase());
    }
    if (hit) matched.push(r);
  }
  return matched;
}

module.exports = {
  AI_GOOGLE_ENDPOINTS,
  classifyHttpService,
  checkGoogleAiAccess,
  parseNapsternetContent,
  exportToNapsternetFormat,
  buildHysteriaConfigYaml,
  buildGostConfigJson,
  buildExtraCoreDownloadSpec,
  GFW_RULE_SOURCES,
  updateGfwRuleLists,
  YOUTUBE_GOOGLE_PRESET,
  BUILTIN_FREE_CATALOG,
  emptyUsageStats,
  recordUsageSample,
  summarizeUsageReport,
  recordNodeStability,
  computeStabilityStats,
  isTimeInRange,
  evaluateAutomationRules,
};
