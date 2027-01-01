'use strict';

const dns = require('dns');
const net = require('net');
const os = require('os');
const tls = require('tls');
const dgram = require('dgram');
const { execFile } = require('child_process');
const { validateExternalUrl, safeFetch } = require('../security/url-validator');

function isValidHostOrIp(target) {
  const s = String(target || '').trim();
  if (!s || s.length > 253) return false;
  if (net.isIP(s)) return true;
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i.test(s);
}

/* ----------------------------- DNS Workbench ----------------------------- */

async function runDnsWorkbench(domain = 'www.google.com', { recordType = 'A', resolvers = ['1.1.1.1', '8.8.8.8', '9.9.9.9'], timeoutMs = 4000 } = {}) {
  const host = String(domain || '').trim().toLowerCase();
  if (!isValidHostOrIp(host)) {
    return { ok: false, status: 'failed', error: 'نام دامنه نامعتبر است.' };
  }
  const type = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'SOA'].includes(String(recordType).toUpperCase())
    ? String(recordType).toUpperCase()
    : 'A';

  const systemStart = Date.now();
  let systemRecords = [];
  let systemError = null;
  try {
    const resObj = new dns.promises.Resolver({ timeout: timeoutMs, tries: 1 });
    systemRecords = await resObj.resolve(host, type);
  } catch (err) {
    systemError = err.code || err.message;
  }
  const systemMs = Date.now() - systemStart;

  const compare = [];
  for (const srv of resolvers.slice(0, 4)) {
    if (!net.isIP(srv)) continue;
    const t0 = Date.now();
    try {
      const r = new dns.promises.Resolver({ timeout: timeoutMs, tries: 1 });
      r.setServers([srv]);
      const recs = await r.resolve4(host);
      compare.push({ resolver: srv, ok: true, latencyMs: Date.now() - t0, answers: recs.slice(0, 6) });
    } catch (err) {
      compare.push({ resolver: srv, ok: false, latencyMs: Date.now() - t0, error: err.code || err.message, answers: [] });
    }
  }

  // Detect anomalous discrepancy (e.g. Iranian sinkhole 10.10.34.x or private IP returned for public domain)
  const allSysIps = Array.isArray(systemRecords) ? systemRecords.filter((x) => typeof x === 'string' && net.isIPv4(x)) : [];
  const sinkholeMatch = allSysIps.some((ip) => ip.startsWith('10.10.34.') || ip === '127.0.0.1' || ip === '0.0.0.0');
  const validExt = compare.filter((c) => c.ok && c.answers.length);
  const mismatch = Boolean(
    allSysIps.length && validExt.length && validExt.every((c) => !c.answers.some((a) => allSysIps.includes(a)))
  );

  return {
    ok: !systemError || validExt.length > 0,
    status: sinkholeMatch ? 'failed' : (mismatch ? 'inconclusive' : (systemError ? 'failed' : 'passed')),
    domain: host,
    recordType: type,
    system: { ok: !systemError, latencyMs: systemMs, records: systemRecords, error: systemError },
    resolvers: compare,
    signals: {
      possibleSinkhole: sinkholeMatch,
      resolverMismatch: mismatch,
      noteFa: sinkholeMatch
        ? 'پاسخ DNS سیستم شبیه آدرس مسدودسازی/sinkhole است (مثلاً 10.10.34.x).'
        : (mismatch ? 'تفاوت پاسخ DNS سیستم با Resolverهای مستقل مشاهده شد (ممکن است GeoDNS/CDN یا مداخله DNS باشد).' : 'پاسخ DNS سازگار است.'),
    },
    checkedAt: Date.now(),
  };
}

/* ----------------------------- TCP / UDP Check --------------------------- */

function checkTcpPort(host, port = 443, timeoutMs = 3500) {
  return new Promise((resolve) => {
    const cleanHost = String(host || '').trim();
    const p = Number(port);
    if (!isValidHostOrIp(cleanHost) || !Number.isInteger(p) || p < 1 || p > 65535) {
      return resolve({ ok: false, status: 'failed', error: 'میزبان یا پورت نامعتبر است.' });
    }
    const started = Date.now();
    const sock = new net.Socket();
    let done = false;
    const finish = (res) => {
      if (done) return;
      done = true;
      try { sock.destroy(); } catch {}
      resolve({ ...res, host: cleanHost, port: p, elapsedMs: Date.now() - started });
    };
    sock.setTimeout(timeoutMs);
    sock.once('connect', () => finish({ ok: true, status: 'passed', resetDetected: false }));
    sock.once('timeout', () => finish({ ok: false, status: 'failed', error: 'timeout', resetDetected: false }));
    sock.once('error', (err) => finish({
      ok: false,
      status: 'failed',
      error: err.code || err.message,
      resetDetected: err && err.code === 'ECONNRESET',
    }));
    sock.connect(p, cleanHost);
  });
}

function checkUdpDnsProbe(server = '1.1.1.1', port = 53, timeoutMs = 2500) {
  return new Promise((resolve) => {
    if (!net.isIP(server)) {
      return resolve({ ok: false, status: 'failed', error: 'Invalid IP' });
    }
    const started = Date.now();
    const family = net.isIPv6(server) ? 'udp6' : 'udp4';
    const sock = dgram.createSocket(family);
    // Minimal DNS query for example.com A
    const query = Buffer.from([
      0x12, 0x34, 0x01, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
      0x07, 0x65, 0x78, 0x61, 0x6d, 0x70, 0x6c, 0x65, 0x03, 0x63, 0x6f, 0x6d, 0x00,
      0x00, 0x01, 0x00, 0x01,
    ]);
    let done = false;
    const timer = setTimeout(() => finish({ ok: false, status: 'failed', error: 'UDP timeout' }), timeoutMs);
    const finish = (res) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { sock.close(); } catch {}
      resolve({ ...res, server, port, elapsedMs: Date.now() - started });
    };
    sock.once('message', (msg) => finish({ ok: msg.length >= 12, status: msg.length >= 12 ? 'passed' : 'inconclusive', bytes: msg.length }));
    sock.once('error', (err) => finish({ ok: false, status: 'failed', error: err.code || err.message }));
    sock.send(query, port, server, (err) => {
      if (err) finish({ ok: false, status: 'failed', error: err.code || err.message });
    });
  });
}

/* ----------------------------- TLS Inspector ----------------------------- */

function inspectTlsEndpoint(host, { port = 443, servername = '', timeoutMs = 4500 } = {}) {
  return new Promise((resolve) => {
    const cleanHost = String(host || '').trim();
    const sni = String(servername || cleanHost).trim();
    const p = Number(port) || 443;
    if (!isValidHostOrIp(cleanHost) || !Number.isInteger(p) || p < 1 || p > 65535) {
      return resolve({ ok: false, status: 'failed', error: 'آدرس نامعتبر است.' });
    }
    const started = Date.now();
    let done = false;
    const finish = (res) => {
      if (done) return;
      done = true;
      resolve({ ...res, host: cleanHost, port: p, sni, elapsedMs: Date.now() - started });
    };
    const sock = tls.connect({
      host: cleanHost,
      port: p,
      servername: net.isIP(sni) ? undefined : sni,
      ALPNProtocols: ['h2', 'http/1.1'],
      rejectUnauthorized: false,
      timeout: timeoutMs,
    });
    sock.once('timeout', () => { sock.destroy(); finish({ ok: false, status: 'failed', stage: 'tls_timeout', error: 'TLS Handshake timeout' }); });
    sock.once('error', (err) => {
      finish({ ok: false, status: 'failed', stage: err.code === 'ECONNRESET' ? 'tcp_reset' : 'tls_error', error: err.code || err.message });
    });
    sock.once('close', () => {
      finish({ ok: false, status: 'failed', stage: 'tls_closed', error: 'Connection closed during TLS handshake' });
    });
    sock.once('secureConnect', () => {
      const cert = sock.getPeerCertificate(false) || {};
      const cipher = sock.getCipher() || {};
      const authorized = sock.authorized;
      const protocol = sock.getProtocol() || '';
      const alpn = sock.alpnProtocol || '';
      const validTo = cert.valid_to ? new Date(cert.valid_to).getTime() : null;
      const daysRemaining = validTo ? Math.floor((validTo - Date.now()) / 86400000) : null;
      sock.end();
      finish({
        ok: true,
        status: authorized ? 'passed' : 'inconclusive',
        authorized,
        authError: authorized ? null : (sock.authorizationError || 'untrusted'),
        protocol,
        alpn,
        cipher: cipher.name || '',
        cert: {
          subject: cert.subject ? (cert.subject.CN || '') : '',
          issuer: cert.issuer ? (cert.issuer.O || cert.issuer.CN || '') : '',
          validFrom: cert.valid_from || '',
          validTo: cert.valid_to || '',
          daysRemaining,
        },
      });
    });
  });
}

/* ----------------------------- MTU & Route ------------------------------- */

function detectInterfaceInfo() {
  const ifaces = os.networkInterfaces() || {};
  const list = [];
  let hasIpv4 = false;
  let hasIpv6 = false;
  for (const [name, addrs] of Object.entries(ifaces)) {
    if (!Array.isArray(addrs)) continue;
    for (const a of addrs) {
      if (!a || a.internal) continue;
      if (a.family === 'IPv4') hasIpv4 = true;
      if (a.family === 'IPv6') hasIpv6 = true;
      list.push({ name, family: a.family, address: a.address, netmask: a.netmask, cidr: a.cidr });
    }
  }
  return { interfaces: list, hasIpv4, hasIpv6 };
}

function getDefaultGateway() {
  return new Promise((resolve) => {
    if (process.platform === 'linux') {
      execFile('ip', ['route', 'show', 'default'], { timeout: 2000 }, (err, out) => {
        if (err || !out) return resolve(null);
        const m = String(out).match(/default\s+via\s+(\S+)(?:\s+dev\s+(\S+))?/);
        resolve(m ? { gateway: m[1], iface: m[2] || null } : null);
      });
      return;
    }
    if (process.platform === 'win32') {
      execFile('route', ['print', '0.0.0.0'], { timeout: 2500, windowsHide: true }, (err, out) => {
        if (err || !out) return resolve(null);
        const m = String(out).match(/0\.0\.0\.0\s+0\.0\.0\.0\s+(\d+\.\d+\.\d+\.\d+)\s+(\d+\.\d+\.\d+\.\d+)/);
        resolve(m ? { gateway: m[1], ifaceIp: m[2] } : null);
      });
      return;
    }
    resolve(null);
  });
}

function probeMtuSummary(target = '1.1.1.1') {
  return new Promise((resolve) => {
    if (!isValidHostOrIp(target)) {
      return resolve({ ok: false, status: 'failed', error: 'آدرس هدف نامعتبر است.' });
    }
    const sizes = [1472, 1400, 1280];
    const results = [];
    const runNext = (idx) => {
      if (idx >= sizes.length) {
        const best = results.find((r) => r.ok);
        return resolve({
          ok: Boolean(best),
          status: best ? 'passed' : 'inconclusive',
          target,
          results,
          suggestedMtu: best ? best.payloadBytes + 28 : 1280,
          noteFa: best
            ? `بزرگ‌ترین بسته موفق بدون Fragment: ${best.payloadBytes} بایت (MTU پیشنهادی: ${best.payloadBytes + 28}).`
            : 'تست ICMP DF در این محیط پاسخ نداد (ممکن است ICMP مسدود باشد؛ MTU امن پیش‌فرض ۱۲۸۰ است).',
        });
      }
      const size = sizes[idx];
      const args = process.platform === 'win32'
        ? ['-n', '1', '-f', '-l', String(size), '-w', '1500', target]
        : ['-c', '1', '-M', 'do', '-s', String(size), '-W', '2', target];
      execFile('ping', args, { timeout: 2500, windowsHide: true }, (err) => {
        results.push({ payloadBytes: size, mtuBytes: size + 28, ok: !err });
        runNext(idx + 1);
      });
    };
    runNext(0);
  });
}

async function runHttpCheck(rawUrl) {
  const valid = await validateExternalUrl(rawUrl, { resolveDns: true });
  if (!valid.ok) return { ok: false, status: 'failed', error: valid.error };
  const t0 = Date.now();
  try {
    const res = await safeFetch(valid.url.toString(), {
      method: 'HEAD',
    }, {
      maxRedirects: 0,
      timeoutMs: 4500,
      maxBytes: 256 * 1024,
    });
    return {
      ok: res.status >= 200 && res.status < 400,
      status: res.status >= 200 && res.status < 400 ? 'passed' : 'inconclusive',
      httpStatus: res.status,
      elapsedMs: Date.now() - t0,
    };
  } catch (err) {
    return { ok: false, status: 'failed', error: err.message, elapsedMs: Date.now() - t0 };
  }
}

module.exports = {
  isValidHostOrIp,
  runDnsWorkbench,
  checkTcpPort,
  checkUdpDnsProbe,
  inspectTlsEndpoint,
  detectInterfaceInfo,
  getDefaultGateway,
  probeMtuSummary,
  runHttpCheck,
};
