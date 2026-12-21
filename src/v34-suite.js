'use strict';

const dgram = require('dgram');
const dns = require('dns').promises;
const net = require('net');
const tls = require('tls');
const { URL } = require('url');
const { redactSecrets } = require('./security/secret-vault');
const { analyzeConfigCompatibility } = require('./intelligence/core-compatibility');

/* -------------------------------------------------------------------------- */
/*  SlipNet Protocols, URI Parser/Exporter & Built-in UDP DNS Scanner         */
/* -------------------------------------------------------------------------- */

const SLIPNET_PROTOCOLS = [
  {
    id: 'dnstt',
    name: 'DNSTT',
    nameFa: 'تونل DNS کلاسیک (DNSTT)',
    transport: 'UDP/53 · DNS',
    descFa: 'انتقال امن ترافیک درون پرس‌وجوهای DNS — مقاوم‌ترین گزینه هنگام اختلال شدید یا قطعی HTTP/TLS.',
    descEn: 'Encapsulates traffic inside standard DNS queries and responses for heavily restricted networks.',
    requiresBinary: 'dnstt-client',
    supportsSshChain: true,
  },
  {
    id: 'noizdns',
    name: 'NoizDNS',
    nameFa: 'تونل NoizDNS (ضد DPI)',
    transport: 'UDP/53 · Noisy DNS',
    descFa: 'توسعه ضدسانسور DNSTT با افزودن نویز و تنوع الگویی به بسته‌های DNS برای فریب سیستم‌های DPI.',
    descEn: 'DPI-evasion DNS tunnel extension that adds noise and pattern variation to defeat DNS fingerprinting.',
    requiresBinary: 'noizdns',
    supportsSshChain: true,
  },
  {
    id: 'slipstream',
    name: 'Slipstream',
    nameFa: 'اسلیپ‌استریم (QUIC / DNS)',
    transport: 'QUIC / UDP',
    descFa: 'پروتکل پرسرعت مبتنی بر QUIC برای عبور از شبکه‌های محدود با تأخیر کمتر نسبت به DNSTT کلاسیک.',
    descEn: 'High-performance QUIC-based tunneling protocol designed as a faster alternative to classic DNSTT.',
    requiresBinary: 'slipstream-client',
    supportsSshChain: true,
  },
  {
    id: 'vaydns',
    name: 'VayDNS',
    nameFa: 'تونل VayDNS',
    transport: 'DNS / UDP',
    descFa: 'حالت جایگزین تونل DNS در اکوسیستم SlipNet برای سرورهایی که با SlipGate پیکربندی شده‌اند.',
    descEn: 'Alternative DNS tunneling profile compatible with SlipNet and SlipGate deployments.',
    requiresBinary: 'dnstt-client',
    supportsSshChain: true,
  },
  {
    id: 'naiveproxy',
    name: 'NaiveProxy',
    nameFa: 'NaiveProxy (استتار کامل HTTPS)',
    transport: 'HTTPS / HTTP2-3',
    descFa: 'عبور ترافیک دقیقاً شبیه مرورگر Chrome واقعی برای مقاومت حداکثری در برابر شناسایی TLS.',
    descEn: 'Mimics genuine Chromium TLS/HTTP traffic patterns to resist active probing and fingerprinting.',
    requiresBinary: 'naive',
    supportsSshChain: false,
  },
  {
    id: 'ssh-chain',
    name: 'SSH over Tunnel',
    nameFa: 'SSH زنجیره‌شده روی DNSTT / Slipstream',
    transport: 'SSH + DNS/QUIC',
    descFa: 'اجرای تونل رمزنگاری‌شده SSH روی بستر DNSTT یا Slipstream برای امنیت چندلایه و عبور از فیلترینگ IP.',
    descEn: 'Layers SSH tunneling over DNSTT or Slipstream for extra encryption and indirect reachability.',
    requiresBinary: 'dnstt-client',
    supportsSshChain: true,
  },
  {
    id: 'doh',
    name: 'DoH (RFC 8484)',
    nameFa: 'فقط DNS رمزنگاری‌شده (DoH)',
    transport: 'HTTPS / RFC 8484',
    descFa: 'رزولوشن امن و ضدتزریق DNS بدون تونل کردن کل ترافیک — مناسب برای رفع مسمومیت DNS.',
    descEn: 'Encrypted RFC 8484 DNS-over-HTTPS mode without tunneling all traffic — ideal against DNS poisoning.',
    requiresBinary: null,
    supportsSshChain: false,
  },
];

const DEFAULT_PUBLIC_DNS_RESOLVERS = [
  { ip: '1.1.1.1', label: 'Cloudflare' },
  { ip: '1.0.0.1', label: 'Cloudflare Alt' },
  { ip: '8.8.8.8', label: 'Google' },
  { ip: '8.8.4.4', label: 'Google Alt' },
  { ip: '9.9.9.9', label: 'Quad9' },
  { ip: '149.112.112.112', label: 'Quad9 Alt' },
  { ip: '208.67.222.222', label: 'OpenDNS' },
  { ip: '76.76.2.0', label: 'Control D' },
  { ip: '94.140.14.14', label: 'AdGuard' },
  { ip: '178.22.122.100', label: 'Shecan (IR)' },
];

function isValidIpv4(ip) {
  const parts = String(ip || '').trim().split('.');
  if (parts.length !== 4) return false;
  return parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) >= 0 && Number(p) <= 255);
}

function encodeDnsQuery(domain, txId = 0x1234, qtype = 1) {
  const labels = String(domain || '').trim().toLowerCase().replace(/\.$/, '').split('.').filter(Boolean);
  const header = Buffer.alloc(12);
  header.writeUInt16BE(txId & 0xffff, 0);
  header.writeUInt16BE(0x0100, 2); // RD=1 standard query
  header.writeUInt16BE(1, 4); // QDCOUNT=1
  const qParts = [header];
  for (const label of labels) {
    const b = Buffer.from(label, 'ascii');
    if (b.length > 63 || b.length === 0) throw new Error('نام دامنه نامعتبر است');
    qParts.push(Buffer.from([b.length]), b);
  }
  qParts.push(Buffer.from([0])); // root terminator
  const trailer = Buffer.alloc(4);
  trailer.writeUInt16BE(qtype, 0); // A=1, TXT=16
  trailer.writeUInt16BE(1, 2); // IN=1
  qParts.push(trailer);
  return Buffer.concat(qParts);
}

function parseDnsResponseHeader(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  const txId = buf.readUInt16BE(0);
  const flags = buf.readUInt16BE(2);
  const rcode = flags & 0x000f;
  const qr = (flags >> 15) & 1;
  const anCount = buf.readUInt16BE(6);
  // Extract first IPv4 A record if present by scanning after question section
  let ips = [];
  if (qr === 1 && anCount > 0) {
    let off = 12;
    while (off < buf.length && buf[off] !== 0) {
      if ((buf[off] & 0xc0) === 0xc0) { off += 2; break; }
      off += 1 + buf[off];
    }
    if (off < buf.length && buf[off] === 0) off += 1;
    off += 4; // QTYPE + QCLASS
    for (let i = 0; i < anCount && off + 12 <= buf.length; i += 1) {
      if ((buf[off] & 0xc0) === 0xc0) off += 2;
      else {
        while (off < buf.length && buf[off] !== 0) off += 1 + buf[off];
        off += 1;
      }
      if (off + 10 > buf.length) break;
      const type = buf.readUInt16BE(off);
      const rdlen = buf.readUInt16BE(off + 8);
      off += 10;
      if (off + rdlen > buf.length) break;
      if (type === 1 && rdlen === 4) {
        ips.push(`${buf[off]}.${buf[off + 1]}.${buf[off + 2]}.${buf[off + 3]}`);
      }
      off += rdlen;
    }
  }
  return { txId, rcode, qr, anCount, ips };
}

function probeSingleDnsResolver({ ip, port = 53, domain = 'cloudflare.com', timeoutMs = 2000 }) {
  return new Promise((resolve) => {
    if (!isValidIpv4(ip)) {
      return resolve({ ip, port, ok: false, rttMs: null, rcode: null, answers: [], tunnelReady: false, error: 'invalid_ip' });
    }
    const txId = Math.floor(Math.random() * 65535);
    let packet;
    try {
      packet = encodeDnsQuery(domain, txId, 1);
    } catch (err) {
      return resolve({ ip, port, ok: false, rttMs: null, rcode: null, answers: [], tunnelReady: false, error: err.message });
    }
    const sock = dgram.createSocket('udp4');
    const started = Date.now();
    let settled = false;
    const done = (res) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { sock.close(); } catch {}
      resolve(res);
    };
    const timer = setTimeout(() => {
      done({ ip, port, ok: false, rttMs: null, rcode: null, answers: [], tunnelReady: false, error: 'timeout' });
    }, Math.max(400, Math.min(8000, Number(timeoutMs) || 2000)));
    sock.on('error', (err) => {
      done({ ip, port, ok: false, rttMs: null, rcode: null, answers: [], tunnelReady: false, error: err.message });
    });
    sock.on('message', (msg) => {
      const parsed = parseDnsResponseHeader(msg);
      if (!parsed || parsed.txId !== txId) return;
      const rttMs = Math.max(1, Date.now() - started);
      const poisoned = parsed.ips.some((a) => /^10\.10\./.test(a) || /^0\.0\.0\.0$/.test(a) || /^127\./.test(a));
      const ok = parsed.rcode === 0 && parsed.anCount > 0 && !poisoned;
      done({
        ip,
        port,
        ok,
        rttMs,
        rcode: parsed.rcode,
        answers: parsed.ips,
        poisoned,
        tunnelReady: ok && rttMs <= 1200,
        error: poisoned ? 'suspected_dns_poisoning' : (parsed.rcode !== 0 ? `rcode_${parsed.rcode}` : null),
      });
    });
    sock.send(packet, port, ip);
  });
}

async function scanDnsResolvers({ resolvers = null, domain = 'cloudflare.com', timeoutMs = 2000, port = 53 } = {}) {
  const list = Array.isArray(resolvers) && resolvers.length
    ? resolvers.slice(0, 32).map((r) => (typeof r === 'string' ? { ip: r.trim(), label: r.trim() } : r))
    : DEFAULT_PUBLIC_DNS_RESOLVERS;
  const results = await Promise.all(list.map(async (item) => {
    const r = await probeSingleDnsResolver({ ip: item.ip, port: Number(item.port || port), domain, timeoutMs });
    return { ...r, label: item.label || item.ip };
  }));
  results.sort((a, b) => {
    if (a.ok !== b.ok) return a.ok ? -1 : 1;
    if (a.rttMs != null && b.rttMs != null) return a.rttMs - b.rttMs;
    return String(a.ip).localeCompare(String(b.ip));
  });
  return {
    ok: true,
    domain,
    tested: results.length,
    working: results.filter((r) => r.ok).length,
    tunnelReady: results.filter((r) => r.tunnelReady).length,
    results,
  };
}

function parseSlipnetUri(uri) {
  const raw = String(uri || '').trim();
  if (!/^slipnet:\/\//i.test(raw)) {
    throw new Error('لینک باید با slipnet:// شروع شود.');
  }
  const rest = raw.slice('slipnet://'.length);
  const hashIdx = rest.indexOf('#');
  const tag = hashIdx >= 0 ? decodeURIComponent(rest.slice(hashIdx + 1)) : '';
  const body = hashIdx >= 0 ? rest.slice(0, hashIdx) : rest;

  // Support both slipnet://<base64-json> and slipnet://<type>@<host>:<port>?params
  let obj = null;
  if (!body.includes('?') && !body.includes('@') && /^[A-Za-z0-9+/=_-]+$/.test(body)) {
    try {
      const b64 = body.replace(/-/g, '+').replace(/_/g, '/');
      obj = JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));
    } catch {
      obj = null;
    }
  }
  if (obj && typeof obj === 'object') {
    const proto = String(obj.protocol || obj.type || 'dnstt').toLowerCase();
    const host = String(obj.domain || obj.server || obj.host || '').trim();
    const port = Number(obj.port || (proto === 'naiveproxy' || proto === 'doh' ? 443 : 53));
    if (!host) throw new Error('دامنه یا آدرس سرور در لینک SlipNet پیدا نشد.');
    return {
      ok: true,
      node: {
        name: String(obj.name || obj.remarks || tag || `SlipNet ${proto.toUpperCase()} (${host})`).slice(0, 80),
        protocol: proto === 'naiveproxy' ? 'http' : (proto === 'doh' ? 'http' : 'socks'),
        slipnetProtocol: proto,
        host,
        port,
        raw,
        tags: ['slipnet', proto],
        slipnet: {
          protocol: proto,
          resolver: String(obj.resolver || obj.dns || '1.1.1.1:53'),
          pubkey: String(obj.pubkey || obj.publicKey || ''),
          domain: String(obj.domain || host),
          sshUser: String(obj.sshUser || ''),
          sshPort: Number(obj.sshPort || 22),
          chained: Boolean(obj.chained || obj.sshChain),
          noiseProfile: String(obj.noise || ''),
          dohUrl: String(obj.dohUrl || ''),
        },
        outbound: {
          type: 'socks',
          server: '127.0.0.1',
          server_port: Number(obj.localPort || 1088),
        },
      },
    };
  }

  // URL-style slipnet://<proto>@<host>:<port>?resolver=...&pubkey=...#Name
  let u;
  try {
    u = new URL(raw.replace(/^slipnet:\/\//i, 'http://'));
  } catch {
    throw new Error('ساختار لینک slipnet:// نامعتبر است.');
  }
  const proto = String(u.username || u.searchParams.get('type') || 'dnstt').toLowerCase();
  const host = String(u.hostname || '').trim();
  const port = Number(u.port || (proto === 'naiveproxy' || proto === 'doh' ? 443 : 53));
  if (!host) throw new Error('آدرس سرور در لینک slipnet:// مشخص نشده است.');
  const name = tag || decodeURIComponent(u.searchParams.get('name') || '') || `SlipNet ${proto.toUpperCase()} (${host})`;
  return {
    ok: true,
    node: {
      name: name.slice(0, 80),
      protocol: proto === 'naiveproxy' || proto === 'doh' ? 'http' : 'socks',
      slipnetProtocol: proto,
      host,
      port,
      raw,
      tags: ['slipnet', proto],
      slipnet: {
        protocol: proto,
        resolver: u.searchParams.get('resolver') || u.searchParams.get('dns') || '1.1.1.1:53',
        pubkey: u.searchParams.get('pubkey') || u.searchParams.get('key') || '',
        domain: u.searchParams.get('domain') || host,
        sshUser: u.searchParams.get('sshUser') || '',
        sshPort: Number(u.searchParams.get('sshPort') || 22),
        chained: u.searchParams.get('chain') === '1' || u.searchParams.get('sshChain') === '1',
        noiseProfile: u.searchParams.get('noise') || '',
        dohUrl: u.searchParams.get('doh') || '',
      },
      outbound: {
        type: 'socks',
        server: '127.0.0.1',
        server_port: Number(u.searchParams.get('localPort') || 1088),
      },
    },
  };
}

function exportSlipnetUri(node) {
  if (!node || typeof node !== 'object') throw new Error('سرور برای خروجی SlipNet نامعتبر است.');
  const sl = node.slipnet || {};
  const payload = {
    name: node.name || 'Sayeban SlipNet',
    protocol: sl.protocol || node.slipnetProtocol || (node.protocol === 'vless' ? 'vless' : 'dnstt'),
    domain: sl.domain || node.host || '',
    host: node.host || '',
    port: Number(node.port || 53),
    resolver: sl.resolver || '1.1.1.1:53',
    pubkey: sl.pubkey || '',
    sshChain: Boolean(sl.chained),
    sshUser: sl.sshUser || '',
    sshPort: Number(sl.sshPort || 22),
    noise: sl.noiseProfile || '',
    dohUrl: sl.dohUrl || '',
  };
  const b64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `slipnet://${b64}#${encodeURIComponent(payload.name)}`;
}

/* -------------------------------------------------------------------------- */
/*  Comprehensive Rescue Test ("تست همه جانبه" — IP/SNI/DPI Bypass Diagnostics) */
/* -------------------------------------------------------------------------- */

function tcpProbe(host, port, timeoutMs = 2500) {
  return new Promise((resolve) => {
    const start = Date.now();
    const sock = net.createConnection({ host, port: Number(port) });
    let done = false;
    const finish = (res) => {
      if (done) return;
      done = true;
      clearTimeout(t);
      try { sock.destroy(); } catch {}
      resolve(res);
    };
    const t = setTimeout(() => finish({ ok: false, ms: null, error: 'timeout' }), timeoutMs);
    sock.once('connect', () => finish({ ok: true, ms: Math.max(1, Date.now() - start), error: null }));
    sock.once('error', (err) => finish({ ok: false, ms: null, error: err.code || err.message }));
  });
}

function tlsProbe(host, port, servername, timeoutMs = 3000) {
  return new Promise((resolve) => {
    const start = Date.now();
    const sock = tls.connect({ host, port: Number(port), servername: servername || host, rejectUnauthorized: false });
    let done = false;
    const finish = (res) => {
      if (done) return;
      done = true;
      clearTimeout(t);
      try { sock.destroy(); } catch {}
      resolve(res);
    };
    const t = setTimeout(() => finish({ ok: false, ms: null, error: 'tls_timeout' }), timeoutMs);
    sock.once('secureConnect', () => finish({ ok: true, ms: Math.max(1, Date.now() - start), alpn: sock.alpnProtocol || null, error: null }));
    sock.once('error', (err) => finish({ ok: false, ms: null, error: err.code || err.message }));
  });
}

async function runComprehensiveRescueTest(node, {
  installedCores = {},
  preferredCore = 'sing-box',
  hasWarp = false,
  hasTor = false,
  hasPsiphon = false,
  cleanIpCandidates = [],
  probes = {},
} = {}) {
  if (!node || !node.host) {
    throw new Error('کانفیگ معتبر برای تست همه‌جانبه پیدا نشد.');
  }
  const host = String(node.host).trim();
  const port = Number(node.port || 443);
  const ob = node.outbound || {};
  const sni = (ob.tls && ob.tls.server_name) || host;
  const usesTls = Boolean(ob.tls && ob.tls.enabled);
  const isHostIp = isValidIpv4(host);
  const doTcp = typeof probes.tcp === 'function' ? probes.tcp : tcpProbe;
  const doTls = typeof probes.tls === 'function' ? probes.tls : tlsProbe;
  const doDns = typeof probes.dns === 'function' ? probes.dns : probeSingleDnsResolver;

  const steps = [];
  const actions = [];

  // Step 1: Direct TCP reachability
  const tcpRes = await doTcp(host, port, 2500);
  steps.push({
    id: 'tcp_direct',
    labelFa: 'اتصال مستقیم TCP به سرور',
    labelEn: 'Direct TCP Reachability',
    ok: Boolean(tcpRes.ok),
    detail: tcpRes.ok ? `${tcpRes.ms} ms` : (tcpRes.error || 'blocked'),
  });

  // Step 2: TLS/SNI handshake check (if TLS enabled)
  let tlsRes = null;
  if (usesTls && tcpRes.ok) {
    tlsRes = await doTls(host, port, sni, 3000);
    steps.push({
      id: 'tls_sni',
      labelFa: 'دست‌تکانی TLS / SNI مستقیم',
      labelEn: 'Direct TLS / SNI Handshake',
      ok: Boolean(tlsRes.ok),
      detail: tlsRes.ok ? `${tlsRes.ms} ms${tlsRes.alpn ? ` · ${tlsRes.alpn}` : ''}` : (tlsRes.error || 'reset'),
    });
  }

  // Step 3: DNS poisoning check (when host is a domain)
  let dnsRes = null;
  if (!isHostIp) {
    dnsRes = await doDns({ ip: '1.1.1.1', domain: host, timeoutMs: 2000 });
    steps.push({
      id: 'dns_clean',
      labelFa: 'بررسی سلامت DNS (مقابل مسمومیت)',
      labelEn: 'DNS Integrity Check (Anti-Poisoning)',
      ok: Boolean(dnsRes.ok),
      detail: dnsRes.ok ? `${dnsRes.answers.slice(0, 2).join(', ')} (${dnsRes.rttMs} ms)` : (dnsRes.error || 'failed'),
    });
    if (!dnsRes.ok || dnsRes.poisoned) {
      actions.push({
        id: 'enable_doh',
        labelFa: 'فعال‌سازی DoH و DNS بوت‌استرپ امن',
        labelEn: 'Enable DoH & Hardened Bootstrap DNS',
        reasonFa: 'نشانه اختلال یا مسمومیت DNS روی این دامنه دیده شد.',
      });
    }
  }

  // Step 4: Clean IP candidate check (if CDN-style or user supplied)
  const ipPool = Array.isArray(cleanIpCandidates) ? cleanIpCandidates.slice(0, 4).filter((x) => isValidIpv4(x)) : [];
  let workingCleanIp = null;
  if (!tcpRes.ok && ipPool.length) {
    for (const cip of ipPool) {
      const cr = await doTcp(cip, port, 1800);
      if (cr.ok) {
        workingCleanIp = { ip: cip, ms: cr.ms };
        break;
      }
    }
    steps.push({
      id: 'clean_ip',
      labelFa: 'تست آی‌پی‌های تمیز CDN جایگزین',
      labelEn: 'Alternate CDN Clean IP Probe',
      ok: Boolean(workingCleanIp),
      detail: workingCleanIp ? `${workingCleanIp.ip} (${workingCleanIp.ms} ms)` : 'هیچ آی‌پی تمیزی پاسخ نداد',
    });
    if (workingCleanIp) {
      actions.push({
        id: 'apply_clean_ip',
        ip: workingCleanIp.ip,
        labelFa: `جایگزینی آی‌پی سرور با ${workingCleanIp.ip}`,
        labelEn: `Switch Server IP to ${workingCleanIp.ip}`,
        reasonFa: 'آی‌پی اصلی مسدود است اما آی‌پی تمیز CDN روی همین اینترنت پاسخ داد.',
      });
    }
  }

  // Step 5: Core compatibility analysis
  const compat = analyzeConfigCompatibility(node, { installedCores, preferredCore });
  const recCore = compat.recommendedCore || compat.bestCore || preferredCore;
  steps.push({
    id: 'core_compat',
    labelFa: 'سازگاری با هسته‌های نصب‌شده',
    labelEn: 'Installed Core Compatibility',
    ok: Boolean(compat.supported && (compat.compatibleInstalledCores || []).length > 0),
    detail: `پیشنهادی: ${recCore}`,
  });
  if (recCore && recCore !== preferredCore && installedCores[recCore]) {
    actions.push({
      id: 'switch_core',
      core: recCore,
      labelFa: `تغییر هسته به ${recCore}`,
      labelEn: `Switch Core to ${recCore}`,
      reasonFa: `این کانفیگ با هسته ${recCore} سازگاری بهتری دارد.`,
    });
  }

  // Verdict & rescue actions
  let verdict = 'direct_ok';
  let summaryFa = 'اتصال مستقیم TCP/TLS برقرار است. در صورت عدم عبور دیتا، هسته یا تنظیمات ضد-DPI را بررسی کنید.';
  let summaryEn = 'Direct TCP/TLS looks healthy. Check core compatibility or anti-DPI settings if data stalls.';

  if (tcpRes.ok && usesTls && tlsRes && !tlsRes.ok) {
    verdict = 'sni_dpi_blocked';
    summaryFa = 'پورت TCP باز است اما دست‌تکانی TLS/SNI قطع شده است — نشانه قوی فیلترینگ SNI/DPI.';
    summaryEn = 'TCP is open but TLS/SNI handshake failed — strong sign of SNI/DPI filtering.';
    actions.unshift({
      id: 'enable_https_unlock',
      labelFa: 'فعال‌سازی بازکردن HTTPS (Fragment + uTLS + DoH)',
      labelEn: 'Enable Global HTTPS Unlock (Fragment + uTLS + DoH)',
      reasonFa: 'تکه‌تکه‌کردن ClientHello و Record Fragment معمولاً مسدودسازی SNI را دور می‌زند.',
    });
  } else if (!tcpRes.ok) {
    if (dnsRes && dnsRes.poisoned) {
      verdict = 'dns_poisoned';
      summaryFa = 'آدرس دامنه به IP اشتباه/مسموم رزولوشن شده است. استفاده از DoH یا آی‌پی مستقیم پیشنهاد می‌شود.';
      summaryEn = 'Domain DNS appears poisoned. Enable DoH or connect via a clean IP.';
    } else if (workingCleanIp) {
      verdict = 'ip_filtered_cdn_rescued';
      summaryFa = `آی‌پی مستقیم مسدود است، اما با آی‌پی تمیز CDN (${workingCleanIp.ip}) می‌توان اتصال را نجات داد.`;
      summaryEn = `Direct IP is blocked, but CDN clean IP ${workingCleanIp.ip} responded.`;
    } else {
      verdict = 'ip_filtered_needs_relay';
      summaryFa = 'اتصال مستقیم TCP به این آی‌پی/پورت مسدود یا غیرقابل دسترس است (فیلترینگ IP). برای دور زدن نیاز به واسطه/رله است.';
      summaryEn = 'Direct TCP connection is blocked or unreachable (IP filtering). A relay/chain is required.';
      actions.push({
        id: 'scan_clean_ip',
        labelFa: 'اسکن آی‌پی تمیز CDN (اگر سرور پشت Cloudflare است)',
        labelEn: 'Scan CDN Clean IPs (if Cloudflare-fronted)',
        reasonFa: 'در صورت فعال بودن CDN، تعویض IP اتصال را بدون نیاز به سرور جدید برقرار می‌کند.',
      });
      if (hasWarp || hasTor || hasPsiphon) {
        const detour = hasWarp ? 'warp' : (hasPsiphon ? 'psiphon' : 'tor');
        actions.unshift({
          id: 'chain_relay',
          detour,
          labelFa: `زنجیره‌سازی (Chain) روی ${detour.toUpperCase()}`,
          labelEn: `Chain Server Over ${detour.toUpperCase()}`,
          reasonFa: 'ترافیک ابتدا از مسیر در دسترس عبور کرده و سپس به سرور فیلترشده می‌رسد.',
        });
      } else {
        actions.push({
          id: 'open_slipnet',
          labelFa: 'استفاده از SlipNet / DNSTT / WARP به عنوان مسیر واسطه',
          labelEn: 'Use SlipNet / DNSTT / WARP as Relay Path',
          reasonFa: 'وقتی IP سرور مستقیماً فیلتر است، فقط تغییر IP (CDN)، رله/زنجیره‌سازی (WARP/Psiphon/Tor/VPS واسط) یا تونل DNS می‌تواند ارتباط را برقرار کند.',
        });
      }
    }
  }

  return {
    ok: true,
    nodeId: node.id,
    host,
    port,
    verdict,
    summaryFa,
    summaryEn,
    steps,
    actions,
    testedAt: Date.now(),
  };
}

/* -------------------------------------------------------------------------- */
/*  Traffic Flow Monitor & Wireshark-compatible Export (JSON / HAR / CSV / PCAP) */
/* -------------------------------------------------------------------------- */

const dnsResolveCache = new Map();

function normalizeFlow(f) {
  if (!f || typeof f !== 'object') return null;
  const host = String(f.host || f.sniffHost || f.domain || f.destination || '').trim();
  const dstIp = String(f.dstIp || f.destinationIP || f.ip || '').trim();
  const srcIp = String(f.srcIp || f.sourceIP || '').trim();
  const srcPort = Number(f.srcPort || f.sourcePort || 0) || 0;
  const port = Number(f.port || f.dstPort || f.destinationPort || 0) || 0;
  const app = String(f.app || f.process || '').trim();
  const proto = String(f.proto || f.network || 'tcp').trim().toLowerCase();
  const rawRoute = f.route;
  const route = rawRoute && typeof rawRoute === 'object'
    ? String(rawRoute.kind || rawRoute.tag || rawRoute.label || 'proxy').toLowerCase()
    : String(rawRoute || '').trim().toLowerCase();
  const routeLabel = rawRoute && typeof rawRoute === 'object'
    ? String(rawRoute.label || rawRoute.tag || route)
    : route;
  const up = Number(f.up != null ? f.up : (f.upload != null ? f.upload : (f.uploadBytes || 0))) || 0;
  const down = Number(f.down != null ? f.down : (f.download != null ? f.download : (f.downloadBytes || 0))) || 0;
  const ts = Number(f.ts || f.startMs || Date.parse(f.start || f.time || '') || Date.now());
  return {
    id: f.id || '',
    ts,
    host,
    dstIp,
    srcIp,
    srcPort,
    port,
    app,
    proto,
    route,
    routeLabel,
    rule: String(f.rule || f.rulePayload || ''),
    core: String(f.core || ''),
    up,
    down,
    durationMs: Number(f.durationMs || 0) || 0,
    status: String(f.status || 'active').toLowerCase(),
  };
}

async function resolveHostIpv4Cached(host, { lookupFn = null, cacheTtlMs = 300000, timeoutMs = 800 } = {}) {
  const h = String(host || '').trim().toLowerCase();
  if (!h || isValidIpv4(h) || h === 'نامشخص' || h === 'unknown' || !h.includes('.')) return '';
  const now = Date.now();
  const cached = dnsResolveCache.get(h);
  if (cached && cached.expiresAt > now) return cached.ip;
  const fn = typeof lookupFn === 'function'
    ? lookupFn
    : (name) => dns.lookup(name, { family: 4 }).then((r) => (r && r.address) || '');
  let timer;
  try {
    const ip = await Promise.race([
      Promise.resolve(fn(h)),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('dns_timeout')), timeoutMs); }),
    ]);
    const clean = isValidIpv4(ip) ? ip : '';
    if (dnsResolveCache.size > 500) {
      const oldest = dnsResolveCache.keys().next().value;
      dnsResolveCache.delete(oldest);
    }
    dnsResolveCache.set(h, { ip: clean, expiresAt: now + (clean ? cacheTtlMs : 30000) });
    return clean;
  } catch {
    dnsResolveCache.set(h, { ip: '', expiresAt: now + 30000 });
    return '';
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function enrichTrafficFlows(flows = [], { lookupFn = null, maxLookups = 10, cacheTtlMs = 300000, timeoutMs = 800 } = {}) {
  const normalized = (flows || []).map(normalizeFlow).filter(Boolean);
  const toResolve = [];
  const seen = new Set();
  for (const f of normalized) {
    if (!f.dstIp && f.host && !seen.has(f.host.toLowerCase())) {
      if (isValidIpv4(f.host)) {
        f.dstIp = f.host;
      } else if (toResolve.length < maxLookups) {
        seen.add(f.host.toLowerCase());
        toResolve.push(f.host.toLowerCase());
      }
    }
  }
  if (toResolve.length) {
    const resolvedMap = new Map();
    await Promise.all(toResolve.map(async (h) => {
      const ip = await resolveHostIpv4Cached(h, { lookupFn, cacheTtlMs, timeoutMs });
      if (ip) resolvedMap.set(h, ip);
    }));
    for (const f of normalized) {
      if (!f.dstIp && f.host) {
        const ip = resolvedMap.get(f.host.toLowerCase());
        if (ip) f.dstIp = ip;
      }
    }
  }
  return normalized;
}

function filterTrafficFlows(flows = [], filters = {}) {
  const ipQ = String(filters.ip || '').trim().toLowerCase();
  const domainQ = String(filters.domain || '').trim().toLowerCase();
  const appQ = String(filters.app || '').trim().toLowerCase();
  const protoQ = String(filters.proto || '').trim().toLowerCase();
  const routeQ = String(filters.route || '').trim().toLowerCase();
  const statusQ = String(filters.status || '').trim().toLowerCase();
  const q = String(filters.q || '').trim().toLowerCase();

  return (flows || []).map(normalizeFlow).filter((f) => {
    if (!f) return false;
    const host = f.host.toLowerCase();
    const ip = f.dstIp.toLowerCase();
    const srcIp = f.srcIp.toLowerCase();
    const app = f.app.toLowerCase();
    const proto = f.proto;
    const route = f.route;
    const status = f.status;
    if (ipQ && !ip.includes(ipQ) && !srcIp.includes(ipQ) && !host.includes(ipQ)) return false;
    if (domainQ && !host.includes(domainQ)) return false;
    if (appQ && !app.includes(appQ)) return false;
    if (protoQ && proto !== protoQ) return false;
    if (routeQ && route !== routeQ) return false;
    if (statusQ && status !== statusQ) return false;
    if (q) {
      const hay = `${host} ${ip} ${srcIp} ${app} ${proto} ${route} ${f.rule} ${f.core}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function csvCell(v) {
  const s = String(redactSecrets(v == null ? '' : String(v)));
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function exportFlowsAsCsv(flows = []) {
  const header = ['timestamp', 'app', 'destination', 'srcIp', 'srcPort', 'ip', 'port', 'protocol', 'route', 'rule', 'uploadBytes', 'downloadBytes', 'durationMs', 'status'];
  const lines = [header.join(',')];
  for (const raw of flows) {
    const f = normalizeFlow(raw);
    if (!f) continue;
    lines.push([
      new Date(f.ts).toISOString(),
      f.app,
      f.host,
      f.srcIp,
      f.srcPort || '',
      f.dstIp,
      f.port || '',
      f.proto,
      f.route,
      f.rule,
      f.up,
      f.down,
      f.durationMs,
      f.status,
    ].map(csvCell).join(','));
  }
  return lines.join('\r\n');
}

function exportFlowsAsHar(flows = []) {
  const entries = (flows || []).map(normalizeFlow).filter(Boolean).map((f) => {
    const host = String(redactSecrets(f.host || 'unknown'));
    const port = Number(f.port || 443);
    const scheme = port === 80 ? 'http' : 'https';
    const totalMs = Math.max(0, Number(f.durationMs || 0));
    return {
      startedDateTime: new Date(f.ts).toISOString(),
      time: totalMs,
      request: {
        method: 'CONNECT',
        url: `${scheme}://${host}:${port}/`,
        httpVersion: 'HTTP/1.1',
        headers: [
          { name: 'Host', value: `${host}:${port}` },
          { name: 'X-Sayeban-App', value: String(redactSecrets(f.app || 'unknown')) },
          { name: 'X-Sayeban-Route', value: String(f.route || 'proxy') },
        ],
        queryString: [],
        headersSize: -1,
        bodySize: f.up,
      },
      response: {
        status: f.status === 'blocked' ? 403 : 200,
        statusText: String(f.status || 'ok'),
        httpVersion: 'HTTP/1.1',
        headers: [{ name: 'X-Sayeban-Rule', value: String(redactSecrets(f.rule || '')) }],
        content: { size: f.down, mimeType: 'application/octet-stream' },
        redirectURL: '',
        headersSize: -1,
        bodySize: f.down,
      },
      cache: {},
      timings: { send: 0, wait: totalMs, receive: 0 },
      serverIPAddress: String(f.dstIp || ''),
      comment: `src=${f.srcIp}:${f.srcPort} app=${f.app} proto=${f.proto} route=${f.route} rule=${f.rule}`,
    };
  });
  return JSON.stringify({
    log: {
      version: '1.2',
      creator: { name: 'Sayeban Traffic Monitor', version: '3.4.0' },
      comment: 'Proxy flow metadata export (L4/L7 metadata only; TLS payloads remain encrypted).',
      entries,
    },
  }, null, 2);
}

function ipToBytes(ip, fallback) {
  if (isValidIpv4(ip)) return ip.split('.').map((x) => Number(x));
  return fallback;
}

/**
 * Generates a valid libpcap v2.4 binary buffer containing Ethernet + IPv4 + TCP/UDP
 * flow-metadata frames (with UTF-8 redacted annotation payload) so Wireshark can open
 * and filter by IP, port, protocol, and host metadata directly.
 */
function exportFlowsAsPcap(flows = []) {
  const chunks = [];
  // Global header (24 bytes, little-endian magic 0xa1b2c3d4, linktype=1 Ethernet)
  const gh = Buffer.alloc(24);
  gh.writeUInt32LE(0xa1b2c3d4, 0);
  gh.writeUInt16LE(2, 4); // version major
  gh.writeUInt16LE(4, 6); // version minor
  gh.writeInt32LE(0, 8); // thiszone
  gh.writeUInt32LE(0, 12); // sigfigs
  gh.writeUInt32LE(65535, 16); // snaplen
  gh.writeUInt32LE(1, 20); // DLT_EN10MB (Ethernet)
  chunks.push(gh);

  for (const f of flows || []) {
    const tsMs = Number(f.ts || f.time || Date.now());
    const tsSec = Math.floor(tsMs / 1000);
    const tsUsec = (tsMs % 1000) * 1000;
    const isUdp = String(f.proto || f.network || 'tcp').toLowerCase() === 'udp';
    const metaStr = redactSecrets(
      `SAYEBAN host=${f.host || f.domain || f.destination || ''} app=${f.app || f.process || ''} route=${f.route || ''} rule=${f.rule || ''} status=${f.status || ''} up=${Number(f.up || 0)} down=${Number(f.down || 0)}`,
    );
    const payload = Buffer.from(String(metaStr).slice(0, 1200), 'utf8');
    const l4Len = isUdp ? 8 + payload.length : 20 + payload.length;
    const ipLen = 20 + l4Len;
    const frameLen = 14 + ipLen;

    const frame = Buffer.alloc(frameLen);
    // Ethernet header
    frame[12] = 0x08; frame[13] = 0x00; // IPv4

    // IPv4 header (offset 14)
    const ipOff = 14;
    frame[ipOff] = 0x45; // v4, IHL=5
    frame.writeUInt16BE(ipLen, ipOff + 2);
    frame[ipOff + 8] = 64; // TTL
    frame[ipOff + 9] = isUdp ? 17 : 6; // UDP or TCP
    const srcIp = ipToBytes(f.srcIp, [127, 0, 0, 1]);
    const dstIp = ipToBytes(f.dstIp || f.ip, [198, 18, 0, 1]); // RFC2544 benchmark placeholder when unresolved
    for (let i = 0; i < 4; i += 1) {
      frame[ipOff + 12 + i] = srcIp[i];
      frame[ipOff + 16 + i] = dstIp[i];
    }

    // L4 header
    const l4Off = ipOff + 20;
    const srcPort = Math.max(1024, Math.min(65535, Number(f.srcPort || 54321)));
    const dstPort = Math.max(1, Math.min(65535, Number(f.port || f.dstPort || 443)));
    frame.writeUInt16BE(srcPort, l4Off);
    frame.writeUInt16BE(dstPort, l4Off + 2);
    if (isUdp) {
      frame.writeUInt16BE(l4Len, l4Off + 4);
      payload.copy(frame, l4Off + 8);
    } else {
      frame[l4Off + 12] = 0x50; // data offset = 5 (20 bytes)
      frame[l4Off + 13] = 0x18; // PSH+ACK
      frame.writeUInt16BE(64240, l4Off + 14);
      payload.copy(frame, l4Off + 20);
    }

    // Packet record header (16 bytes)
    const ph = Buffer.alloc(16);
    ph.writeUInt32LE(tsSec >>> 0, 0);
    ph.writeUInt32LE(tsUsec >>> 0, 4);
    ph.writeUInt32LE(frameLen, 8);
    ph.writeUInt32LE(frameLen, 12);
    chunks.push(ph, frame);
  }
  return Buffer.concat(chunks);
}

/* -------------------------------------------------------------------------- */
/*  Global HTTPS Anti-DPI Unlock Preset Builder                               */
/* -------------------------------------------------------------------------- */

function applyHttpsUnlockSettings(settings, { enabled, preset = 'balanced' } = {}) {
  const next = settings || {};
  const on = Boolean(enabled);
  const p = ['light', 'balanced', 'aggressive'].includes(preset) ? preset : 'balanced';
  next.httpsUnlock = {
    enabled: on,
    preset: p,
    updatedAt: Date.now(),
  };
  if (on) {
    next.fragmentEnabled = true;
    next.fragmentLength = p === 'aggressive' ? '10-30' : (p === 'light' ? '50-100' : '20-50');
    next.fragmentInterval = p === 'aggressive' ? '10-20' : (p === 'light' ? '20-40' : '15-30');
    next.recordFragment = p !== 'light';
    if (!next.bootstrapDns) next.bootstrapDns = '1.1.1.1';
    if (!next.remoteDns) next.remoteDns = 'https://cloudflare-dns.com/dns-query';
  } else {
    next.fragmentEnabled = false;
    next.recordFragment = false;
  }
  return next.httpsUnlock;
}

module.exports = {
  SLIPNET_PROTOCOLS,
  DEFAULT_PUBLIC_DNS_RESOLVERS,
  isValidIpv4,
  encodeDnsQuery,
  parseDnsResponseHeader,
  probeSingleDnsResolver,
  scanDnsResolvers,
  parseSlipnetUri,
  exportSlipnetUri,
  runComprehensiveRescueTest,
  filterTrafficFlows,
  normalizeFlow,
  enrichTrafficFlows,
  exportFlowsAsCsv,
  exportFlowsAsHar,
  exportFlowsAsPcap,
  applyHttpsUnlockSettings,
};
