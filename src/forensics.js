'use strict';

const dns = require('dns');
const https = require('https');
const net = require('net');
const tls = require('tls');

function ipToInt(ip) {
  const parts = String(ip).trim().split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return (((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3]) >>> 0;
}

function intToIp(num) {
  return [(num >>> 24) & 255, (num >>> 16) & 255, (num >>> 8) & 255, num & 255].join('.');
}

function expandCidrCandidates(cidrInput, maxCount = 64) {
  const raw = String(cidrInput || '').trim();
  if (!raw) return [];
  if (!raw.includes('/')) {
    return ipToInt(raw) !== null ? [raw] : [];
  }
  const [ipPart, maskPart] = raw.split('/');
  const base = ipToInt(ipPart);
  const mask = Number(maskPart);
  if (base === null || !Number.isInteger(mask) || mask < 16 || mask > 32) return [];
  if (mask === 32) return [intToIp(base)];
  const hostBits = 32 - mask;
  const total = Math.pow(2, hostBits);
  const netmask = mask === 0 ? 0 : ((0xffffffff << hostBits) >>> 0);
  const network = (base & netmask) >>> 0;
  const start = total > 2 ? 1 : 0;
  const end = total > 2 ? total - 1 : total;
  const available = Math.max(0, end - start);
  const count = Math.min(maxCount, available);
  if (count <= 0) return [];
  const step = available > count ? available / count : 1;
  const out = [];
  const seen = new Set();
  for (let i = 0; i < count; i++) {
    const offset = start + Math.min(available - 1, Math.floor(i * step));
    const ip = intToIp((network + offset) >>> 0);
    if (!seen.has(ip)) {
      seen.add(ip);
      out.push(ip);
    }
  }
  return out;
}

function probeSingleTcpTls(ip, port = 443, sni = 'www.cloudflare.com', timeoutMs = 1800) {
  return new Promise((resolve) => {
    const start = Date.now();
    let tcpMs = null;
    let done = false;
    let sock = null;
    let tlsSock = null;
    const finish = (res) => {
      if (done) return;
      done = true;
      try { if (tlsSock) tlsSock.destroy(); } catch {}
      try { if (sock) sock.destroy(); } catch {}
      resolve({ ip, port, ...res });
    };
    const timer = setTimeout(() => finish({ ok: false, tcpMs, tlsMs: null, tlsVersion: null, error: 'timeout' }), timeoutMs);
    sock = net.connect({ host: ip, port: Number(port) || 443 });
    sock.setTimeout(timeoutMs);
    sock.once('error', (err) => {
      clearTimeout(timer);
      finish({ ok: false, tcpMs, tlsMs: null, tlsVersion: null, error: err.code || err.message });
    });
    sock.once('connect', () => {
      tcpMs = Date.now() - start;
      if (Number(port) === 80) {
        clearTimeout(timer);
        finish({ ok: true, tcpMs, tlsMs: null, tlsVersion: null, tls13: false });
        return;
      }
      const tlsStart = Date.now();
      tlsSock = tls.connect({
        socket: sock,
        servername: sni || 'www.cloudflare.com',
        rejectUnauthorized: false,
        ALPNProtocols: ['h2', 'http/1.1'],
      });
      tlsSock.once('secureConnect', () => {
        clearTimeout(timer);
        const proto = tlsSock.getProtocol ? tlsSock.getProtocol() : '';
        finish({
          ok: true,
          tcpMs,
          tlsMs: Date.now() - tlsStart,
          tlsVersion: proto || 'TLS',
          tls13: proto === 'TLSv1.3',
          alpn: tlsSock.alpnProtocol || '',
        });
      });
      tlsSock.once('error', (err) => {
        clearTimeout(timer);
        finish({ ok: false, tcpMs, tlsMs: null, tlsVersion: null, error: err.code || err.message });
      });
    });
  });
}

async function runCidrSweep({
  cidrs = ['104.16.132.0/24'],
  port = 443,
  sni = 'www.cloudflare.com',
  maxPerCidr = 24,
  concurrency = 12,
  timeoutMs = 1800,
  rounds = 2,
  probeFn = null,
} = {}) {
  const rawList = Array.isArray(cidrs) ? cidrs : String(cidrs || '').split(/[\r\n,;]+/).map((x) => x.trim()).filter(Boolean);
  const candidateSet = new Set();
  for (const c of rawList.slice(0, 12)) {
    for (const ip of expandCidrCandidates(c, Math.max(1, Math.min(64, Number(maxPerCidr) || 24)))) {
      candidateSet.add(ip);
      if (candidateSet.size >= 160) break;
    }
    if (candidateSet.size >= 160) break;
  }
  const ips = Array.from(candidateSet);
  const probe = probeFn || ((ip) => probeSingleTcpTls(ip, port, sni, timeoutMs));
  const results = [];
  let cursor = 0;
  const workers = Array.from({ length: Math.min(Math.max(1, Number(concurrency) || 12), Math.max(1, ips.length)) }, async () => {
    while (cursor < ips.length) {
      const idx = cursor++;
      const ip = ips[idx];
      const samples = [];
      let okCount = 0;
      let lastInfo = {};
      const rCount = Math.max(1, Math.min(4, Number(rounds) || 2));
      for (let r = 0; r < rCount; r++) {
        const res = await probe(ip);
        lastInfo = res;
        if (res.ok) {
          okCount += 1;
          samples.push((res.tcpMs || 0) + (res.tlsMs || 0));
        }
      }
      const lossPct = Math.round(((rCount - okCount) / rCount) * 100);
      const avgMs = samples.length ? Math.round(samples.reduce((a, b) => a + b, 0) / samples.length) : null;
      const jitterMs = samples.length > 1
        ? Math.round(Math.max(...samples) - Math.min(...samples))
        : 0;
      results.push({
        ip,
        port: Number(port) || 443,
        ok: okCount > 0,
        tcpMs: lastInfo.tcpMs ?? null,
        tlsMs: lastInfo.tlsMs ?? null,
        avgMs,
        jitterMs,
        lossPct,
        tlsVersion: lastInfo.tlsVersion || null,
        tls13: Boolean(lastInfo.tls13),
        alpn: lastInfo.alpn || '',
        score: okCount > 0 ? Math.max(1, 1000 - (avgMs || 999) - lossPct * 5 - jitterMs + (lastInfo.tls13 ? 40 : 0)) : 0,
        error: okCount === 0 ? (lastInfo.error || 'unreachable') : null,
      });
    }
  });
  await Promise.all(workers);
  results.sort((a, b) => b.score - a.score);
  return {
    totalScanned: ips.length,
    reachable: results.filter((r) => r.ok).length,
    best: results.find((r) => r.ok) || null,
    results: results.slice(0, 80),
  };
}

function dohQueryJson(domain, dohHost = '1.1.1.1', servername = 'cloudflare-dns.com', pathName = '/dns-query', timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const req = https.request({
      host: dohHost,
      port: 443,
      path: `${pathName}?name=${encodeURIComponent(domain)}&type=A`,
      method: 'GET',
      servername,
      headers: { Accept: 'application/dns-json', Host: servername },
      timeout: timeoutMs,
    }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { body += c; if (body.length > 65536) req.destroy(); });
      res.on('end', () => {
        try {
          const json = JSON.parse(body);
          const ips = (json.Answer || []).filter((a) => a && a.type === 1 && net.isIP(a.data) === 4).map((a) => a.data);
          resolve(ips);
        } catch (err) {
          reject(err);
        }
      });
    });
    req.on('timeout', () => req.destroy(new Error('doh-timeout')));
    req.on('error', reject);
    req.end();
  });
}

function isPoisonedPrivateIp(ip) {
  if (!ip) return false;
  return /^(10\.|127\.|0\.0\.0\.0|192\.168\.|169\.254\.)/.test(ip);
}

async function runActiveDpiLab({
  domain = 'www.youtube.com',
  port = 443,
  timeoutMs = 3000,
  sysResolveFn = null,
  dohResolveFn = null,
  tlsProbeFn = null,
} = {}) {
  const cleanDomain = String(domain || 'www.youtube.com').trim().replace(/^https?:\/\//i, '').split('/')[0].split(':')[0];
  if (!cleanDomain || !/^[a-zA-Z0-9.-]+$/.test(cleanDomain)) {
    throw new Error('دامنه نامعتبر است');
  }

  const sysResolve = sysResolveFn || ((d) => new Promise((resolve) => {
    dns.resolve4(d, (err, addrs) => resolve(err ? [] : addrs));
  }));
  const dohResolve = dohResolveFn || ((d) => dohQueryJson(d, '1.1.1.1', 'cloudflare-dns.com', '/dns-query', timeoutMs).catch(() => []));
  const probeTls = tlsProbeFn || ((host, p, sni) => probeSingleTcpTls(host, p, sni, timeoutMs));

  const [sysIps, dohIps] = await Promise.all([sysResolve(cleanDomain), dohResolve(cleanDomain)]);
  const sysFirst = sysIps[0] || '';
  const dohFirst = dohIps[0] || '';
  const dnsPoisoned = Boolean(
    (sysIps.length && sysIps.some(isPoisonedPrivateIp))
    || (sysFirst && dohIps.length && !dohIps.includes(sysFirst) && isPoisonedPrivateIp(sysFirst))
  );
  const dnsMismatch = Boolean(sysFirst && dohFirst && !dohIps.some((x) => x.split('.').slice(0, 2).join('.') === sysFirst.split('.').slice(0, 2).join('.')));

  const targetIp = dohFirst || sysFirst || cleanDomain;
  const directTls = await probeTls(targetIp, Number(port) || 443, cleanDomain);
  const controlTls = await probeTls(targetIp, Number(port) || 443, 'www.cloudflare.com');

  let sniBlocked = false;
  let rstDetected = false;
  let verdict = 'clear';
  const findings = [];

  if (dnsPoisoned) {
    findings.push('تزریق/مسموم‌سازی DNS (DNS Poisoning) شناسایی شد — استفاده از DoH یا تونل ضروری است.');
  } else if (dnsMismatch) {
    findings.push('اختلاف آدرس بین DNS سیستم و DoH مشاهده شد (ممکن است CDN متفاوت یا فیلترینگ DNS باشد).');
  }

  if (!directTls.ok) {
    const errText = String(directTls.error || '');
    if (/ECONNRESET|reset/i.test(errText)) {
      rstDetected = true;
      findings.push('بسته RST Injection در مرحله Handshake مشاهده شد — تکه‌تکه‌کردن TLS (Fragment) توصیه می‌شود.');
    } else if (/timeout/i.test(errText)) {
      findings.push('پاسخی در بازه زمانی دریافت نشد (احتمال Packet Drop / سیاه‌چاله IP یا SNI).');
    } else {
      findings.push(`اتصال TLS مستقیم با خطای ${errText || 'نامشخص'} متوقف شد.`);
    }
    if (controlTls.ok) {
      sniBlocked = true;
      findings.push('با SNI خنثی، سرور پاسخ داد اما با SNI هدف مسدود شد؛ فیلتر مبتنی بر SNI فعال است.');
    }
  } else if (directTls.tlsMs != null && directTls.tlsMs > 1200) {
    findings.push('تأخیر بسیار بالای TLS Handshake — احتمال Throttling یا DPI سنگین.');
  }

  if (dnsPoisoned) verdict = 'dns_poisoning';
  else if (sniBlocked) verdict = 'sni_filter';
  else if (rstDetected) verdict = 'rst_injection';
  else if (!directTls.ok) verdict = 'blocked_or_dropped';
  else if (directTls.tlsMs != null && directTls.tlsMs > 1200) verdict = 'throttled';

  if (!findings.length) {
    findings.push('هیچ نشانه قطعی از مسدودسازی مستقیم روی این دامنه دیده نشد.');
  }

  return {
    domain: cleanDomain,
    port: Number(port) || 443,
    testedAt: Date.now(),
    verdict,
    dns: {
      systemIps: sysIps.slice(0, 6),
      dohIps: dohIps.slice(0, 6),
      poisoned: dnsPoisoned,
      mismatch: dnsMismatch,
    },
    tls: {
      targetIp,
      direct: directTls,
      neutralSniControl: controlTls,
      sniBlocked,
      rstDetected,
    },
    findings,
  };
}

async function runFullLeakAudit({ engine, store, ipv6CheckFn = null } = {}) {
  const st = store ? store.get() : {};
  const dnsLeak = engine && typeof engine.checkDnsLeak === 'function'
    ? await engine.checkDnsLeak(st).catch((err) => ({ ok: false, error: err.message }))
    : { ok: false, skipped: true };

  let ipInfo = null;
  if (engine && engine.status === 'running' && typeof engine.checkIp === 'function') {
    ipInfo = await engine.checkIp().catch((err) => ({ error: err.message }));
  }

  const checkV6 = ipv6CheckFn || (() => new Promise((resolve) => {
    const req = https.request({
      host: 'api64.ipify.org',
      path: '/?format=json',
      method: 'GET',
      timeout: 3000,
    }, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => {
        try {
          const j = JSON.parse(body);
          resolve({ ip: j.ip || null, isIpv6: Boolean(j.ip && String(j.ip).includes(':')) });
        } catch {
          resolve({ ip: null, isIpv6: false });
        }
      });
    });
    req.on('timeout', () => { req.destroy(); resolve({ ip: null, isIpv6: false }); });
    req.on('error', () => resolve({ ip: null, isIpv6: false }));
    req.end();
  }));

  const ipv6Probe = await checkV6();
  const dnsSafe = Boolean(dnsLeak && dnsLeak.ok !== false && !dnsLeak.leaked);
  const ipv6LeakRisk = Boolean(ipv6Probe && ipv6Probe.isIpv6 && st.settings && st.settings.ipv6 === false);
  const verdict = !dnsSafe ? 'dns_risk' : (ipv6LeakRisk ? 'ipv6_risk' : 'safe');

  return {
    checkedAt: Date.now(),
    verdict,
    engineRunning: Boolean(engine && engine.status === 'running'),
    dns: dnsLeak,
    tunnelIp: ipInfo,
    ipv6: {
      ...ipv6Probe,
      leakRisk: ipv6LeakRisk,
      note: ipv6Probe.isIpv6
        ? 'اتصال IPv6 فعال است؛ مطمئن شوید ترافیک IPv6 درون تونل قرار دارد.'
        : 'نشت IPv6 مشاهده نشد.',
    },
    webrtcNote: 'بررسی WebRTC به‌صورت هم‌زمان درون مرورگر انجام می‌شود تا IP واقعی شبکه محلی/عمومی سنجیده شود.',
  };
}

function summarizeJitterSamples(samples = []) {
  const clean = (Array.isArray(samples) ? samples : []).slice(-60);
  const okValues = clean.filter((s) => s && s.ok && typeof s.ms === 'number').map((s) => s.ms);
  const lossPct = clean.length ? Math.round(((clean.length - okValues.length) / clean.length) * 100) : 0;
  const avgMs = okValues.length ? Math.round(okValues.reduce((a, b) => a + b, 0) / okValues.length) : null;
  const minMs = okValues.length ? Math.min(...okValues) : null;
  const maxMs = okValues.length ? Math.max(...okValues) : null;
  let jitterMs = 0;
  if (okValues.length > 1) {
    let diffSum = 0;
    for (let i = 1; i < okValues.length; i++) diffSum += Math.abs(okValues[i] - okValues[i - 1]);
    jitterMs = Math.round(diffSum / (okValues.length - 1));
  }
  return { count: clean.length, okCount: okValues.length, lossPct, avgMs, minMs, maxMs, jitterMs, samples: clean };
}

module.exports = {
  expandCidrCandidates,
  probeSingleTcpTls,
  runCidrSweep,
  runActiveDpiLab,
  runFullLeakAudit,
  summarizeJitterSamples,
};
