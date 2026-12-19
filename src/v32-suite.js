'use strict';

/**
 * Sayeban 3.2 Suite:
 * - Rule Conflict Linter & Auto-Fixer
 * - Per-Site Split-Tunnel Profile validator
 * - Real QUIC / HTTP3 UDP-443 connectivity probe
 * - Side-by-Side 5-Core Benchmark (honest binary & protocol reporting)
 * - End-to-End Encrypted Cloud Sync (AES-256-GCM + scrypt) via WebDAV or private GitHub Gist
 */

const crypto = require('crypto');
const dgram = require('dgram');
const dns = require('dns').promises;
const net = require('net');
const tls = require('tls');
const { normalizeDomain, parseDomainEntries } = require('./config');
const { assertSafeExternalUrl } = require('./security/url-validator');
const { APP_VERSION } = require('./version');

/* ------------------------ Rule Conflict Linter ------------------------ */

function isSubdomainOrSame(sub, parent) {
  if (!sub || !parent) return false;
  return sub === parent || sub.endsWith(`.${parent}`);
}

function lintRoutingRules(state = {}) {
  const rules = state.rules || {};
  const settings = state.settings || {};
  const directRaw = Array.isArray(rules.directDomains) ? rules.directDomains : [];
  const proxyRaw = Array.isArray(rules.proxyDomains) ? rules.proxyDomains : [];
  const blockRaw = Array.isArray(rules.blockDomains) ? rules.blockDomains : [];
  const appRules = Array.isArray(rules.appRules) ? rules.appRules : [];
  const siteProfiles = Array.isArray(settings.siteProfiles) ? settings.siteProfiles.filter((p) => p && p.enabled !== false) : [];

  const direct = parseDomainEntries(directRaw);
  const proxy = parseDomainEntries(proxyRaw);
  const block = parseDomainEntries(blockRaw);

  const issues = [];
  const pushIssue = (severity, kind, target, messageFa, messageEn, fixAction = '') => {
    issues.push({
      id: `${kind}:${target}`,
      severity, // critical | warning | info
      kind,
      target,
      messageFa,
      messageEn,
      fixAction,
    });
  };

  const directSet = new Set(direct.domains);
  const proxySet = new Set(proxy.domains);
  const blockSet = new Set(block.domains);

  // 1. Exact overlaps
  for (const d of directSet) {
    if (blockSet.has(d)) {
      pushIssue(
        'critical',
        'direct_vs_block',
        d,
        `دامنه ${d} هم در لیست مستقیم و هم در لیست مسدود است (قانون مسدود همیشه اولویت می‌گیرد).`,
        `${d} appears in both Direct and Block lists (Block always wins).`,
        'prefer_block'
      );
    } else if (proxySet.has(d)) {
      pushIssue(
        'critical',
        'direct_vs_proxy',
        d,
        `دامنه ${d} هم در لیست مستقیم و هم در لیست پروکسی است (قانون پروکسی اولویت می‌گیرد).`,
        `${d} appears in both Direct and Proxy lists (Proxy wins in Smart mode).`,
        'prefer_proxy'
      );
    }
  }
  for (const d of proxySet) {
    if (blockSet.has(d)) {
      pushIssue(
        'critical',
        'proxy_vs_block',
        d,
        `دامنه ${d} هم در لیست پروکسی و هم در لیست مسدود است (قانون مسدود اولویت می‌گیرد).`,
        `${d} appears in both Proxy and Block lists (Block always wins).`,
        'prefer_block'
      );
    }
  }

  // 2. Subdomain / Parent shadowing
  for (const p of proxy.domains) {
    for (const d of direct.domains) {
      if (p !== d && isSubdomainOrSame(d, p)) {
        pushIssue(
          'warning',
          'shadow_proxy_over_direct',
          `${p}>${d}`,
          `قانون پروکسی برای ${p} ممکن است زیردامنه مستقیم ${d} را بپوشاند.`,
          `Proxy rule for ${p} may shadow direct subdomain ${d}.`,
          ''
        );
      } else if (p !== d && isSubdomainOrSame(p, d)) {
        pushIssue(
          'info',
          'override_direct_with_proxy',
          `${d}>${p}`,
          `زیردامنه ${p} روی پروکسی است در حالی که دامنه اصلی ${d} مستقیم تنظیم شده است.`,
          `Subdomain ${p} uses Proxy while parent ${d} is set to Direct.`,
          ''
        );
      }
    }
  }

  // 3. .ir conflicts with iranDirect or killSwitch
  for (const d of proxy.domains) {
    if (rules.iranDirect !== false && (d === 'ir' || d.endsWith('.ir'))) {
      pushIssue(
        'warning',
        'ir_in_proxy',
        d,
        `دامنه ایرانی ${d} در لیست پروکسی قرار دارد؛ از آنجا که «بایپس ایران» فعال است ممکن است این قانون رفتار غیرمنتظره داشته باشد.`,
        `Iranian domain ${d} is in Proxy list while Iran Direct bypass is enabled.`,
        ''
      );
    }
  }
  if (settings.killSwitch && (rules.iranDirect !== false || direct.domains.length > 0)) {
    pushIssue(
      'info',
      'killswitch_vs_direct',
      'killSwitch',
      'سوئیچ قطع اضطراری (Kill Switch) فعال است؛ عبور مستقیم دامنه‌های ایرانی موقتاً متوقف می‌شود.',
      'Kill Switch is active; direct bypass rules are paused for leak protection.',
      ''
    );
  }

  // 4. Duplicate raw entries inside a single list
  const countDupes = (arr, labelFa, labelEn, kind) => {
    const seen = new Set();
    let dupes = 0;
    for (const raw of arr) {
      const norm = normalizeDomain(raw) || String(raw || '').trim().toLowerCase();
      if (!norm) continue;
      if (seen.has(norm)) dupes++;
      else seen.add(norm);
    }
    if (dupes > 0) {
      pushIssue(
        'warning',
        kind,
        kind,
        `${dupes} مورد تکراری در لیست ${labelFa} پیدا شد.`,
        `Found ${dupes} duplicate entries in ${labelEn}.`,
        'dedupe'
      );
    }
  };
  countDupes(directRaw, 'مستقیم', 'Direct', 'dup_direct');
  countDupes(proxyRaw, 'پروکسی', 'Proxy', 'dup_proxy');
  countDupes(blockRaw, 'مسدود', 'Block', 'dup_block');

  // 5. App rule conflicts
  const appMap = new Map();
  for (const r of appRules) {
    if (!r) continue;
    const proc = String(r.process || r.app || '').trim().toLowerCase();
    if (!proc) continue;
    const act = String(r.action || 'proxy').toLowerCase();
    if (appMap.has(proc) && appMap.get(proc) !== act) {
      pushIssue(
        'critical',
        'app_conflict',
        proc,
        `برنامه ${proc} چند قانون متناقض دارد (${appMap.get(proc)} و ${act}).`,
        `Process ${proc} has conflicting actions (${appMap.get(proc)} vs ${act}).`,
        'dedupe'
      );
    }
    appMap.set(proc, act);
  }

  // 6. Per-site profile conflict vs legacy lists
  for (const sp of siteProfiles) {
    const dom = normalizeDomain(sp.domain);
    if (!dom) continue;
    if (sp.action === 'direct' && proxySet.has(dom)) {
      pushIssue(
        'warning',
        'site_profile_vs_proxy',
        dom,
        `پروفایل اختصاصی ${dom} روی «مستقیم» است اما همین دامنه در لیست پروکسی هم وجود دارد (پروفایل اختصاصی اولویت می‌گیرد).`,
        `Site profile for ${dom} is Direct, overriding legacy Proxy list entry.`,
        'dedupe'
      );
    } else if (sp.action === 'proxy' && directSet.has(dom)) {
      pushIssue(
        'warning',
        'site_profile_vs_direct',
        dom,
        `پروفایل اختصاصی ${dom} روی «پروکسی» است اما همین دامنه در لیست مستقیم هم وجود دارد (پروفایل اختصاصی اولویت می‌گیرد).`,
        `Site profile for ${dom} is Proxy, overriding legacy Direct list entry.`,
        'dedupe'
      );
    }
  }

  // 7. GFW list bloat hint
  if (direct.domains.length + proxy.domains.length + block.domains.length > 1500) {
    pushIssue(
      'info',
      'rule_bloat',
      'total',
      'تعداد قوانین دستی زیاد است؛ اگر در اتصال اختلال دیدید از «ریست قوانین GFW» در تنظیمات استفاده کنید.',
      'Large custom rule set detected; use Reset GFW Rules if routing slows or breaks.',
      ''
    );
  }

  const critical = issues.filter((i) => i.severity === 'critical').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;
  const infos = issues.filter((i) => i.severity === 'info').length;

  return {
    ok: true,
    totalIssues: issues.length,
    critical,
    warnings,
    infos,
    issues: issues.slice(0, 60),
    summaryFa: issues.length === 0
      ? 'هیچ تداخل یا تضادی در قوانین مسیریابی یافت نشد.'
      : `${critical} تداخل بحرانی، ${warnings} هشدار و ${infos} نکته در قوانین شناسایی شد.`,
    summaryEn: issues.length === 0
      ? 'No routing rule conflicts detected.'
      : `Found ${critical} critical, ${warnings} warning, and ${infos} info rule checks.`,
  };
}

function applyRuleConflictFixes(rules = {}, siteProfiles = [], mode = 'smart') {
  const dedupeList = (arr) => {
    const out = [];
    const seen = new Set();
    for (const raw of (Array.isArray(arr) ? arr : [])) {
      const s = String(raw || '').trim();
      if (!s) continue;
      const key = normalizeDomain(s) || s.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(s);
    }
    return out;
  };

  let direct = dedupeList(rules.directDomains);
  let proxy = dedupeList(rules.proxyDomains);
  let block = dedupeList(rules.blockDomains);

  const blockSet = new Set(block.map((x) => normalizeDomain(x) || x.toLowerCase()));
  // Block always wins over direct & proxy
  direct = direct.filter((x) => !blockSet.has(normalizeDomain(x) || x.toLowerCase()));
  proxy = proxy.filter((x) => !blockSet.has(normalizeDomain(x) || x.toLowerCase()));

  if (mode === 'prefer_proxy' || mode === 'smart') {
    const proxySet = new Set(proxy.map((x) => normalizeDomain(x) || x.toLowerCase()));
    direct = direct.filter((x) => !proxySet.has(normalizeDomain(x) || x.toLowerCase()));
  } else if (mode === 'prefer_direct') {
    const directSet = new Set(direct.map((x) => normalizeDomain(x) || x.toLowerCase()));
    proxy = proxy.filter((x) => !directSet.has(normalizeDomain(x) || x.toLowerCase()));
  }

  // Dedupe appRules keeping last entry
  const appByProc = new Map();
  for (const r of (Array.isArray(rules.appRules) ? rules.appRules : [])) {
    if (!r) continue;
    const proc = String(r.process || r.app || '').trim().toLowerCase();
    if (!proc) continue;
    appByProc.set(proc, r);
  }

  // Respect active per-site profiles by removing conflicting legacy direct/proxy entries
  const spDirect = new Set();
  const spProxy = new Set();
  for (const sp of (Array.isArray(siteProfiles) ? siteProfiles : [])) {
    if (!sp || sp.enabled === false) continue;
    const d = normalizeDomain(sp.domain);
    if (!d) continue;
    if (sp.action === 'direct') spDirect.add(d);
    if (sp.action === 'proxy') spProxy.add(d);
  }
  proxy = proxy.filter((x) => !spDirect.has(normalizeDomain(x) || x.toLowerCase()));
  direct = direct.filter((x) => !spProxy.has(normalizeDomain(x) || x.toLowerCase()));

  return {
    ...rules,
    directDomains: direct,
    proxyDomains: proxy,
    blockDomains: block,
    appRules: Array.from(appByProc.values()),
  };
}

/* --------------------- QUIC / HTTP3 Connectivity Probe --------------------- */

function buildQuicVersionProbePacket() {
  // Minimal RFC 9000 long-header packet with reserved version 0x0a0a0a0a (forces Version Negotiation reply)
  // 1 byte flags (0xc0 = long header, fixed bit) + 4 bytes version + 1 byte DCID len (8) + 8 bytes DCID + 1 byte SCID len (0)
  const buf = Buffer.alloc(1200, 0);
  buf[0] = 0xc3;
  buf.writeUInt32BE(0x0a0a0a0a, 1);
  buf[5] = 8;
  crypto.randomBytes(8).copy(buf, 6);
  buf[14] = 0;
  return buf;
}

function tcpProbe443(host, timeoutMs = 2500) {
  return new Promise((resolve) => {
    const start = Date.now();
    const sock = net.createConnection({ host, port: 443 });
    let done = false;
    const finish = (ok, err = '') => {
      if (done) return;
      done = true;
      sock.destroy();
      resolve({ ok, ms: ok ? Date.now() - start : null, error: err || undefined });
    };
    sock.setTimeout(timeoutMs, () => finish(false, 'timeout'));
    sock.on('connect', () => finish(true));
    sock.on('error', (e) => finish(false, e.code || e.message));
  });
}

function udpQuicProbe443(ip, timeoutMs = 2200) {
  return new Promise((resolve) => {
    const start = Date.now();
    const isV6 = net.isIP(ip) === 6;
    const socket = dgram.createSocket(isV6 ? 'udp6' : 'udp4');
    let done = false;
    let timer = null;
    const finish = (res) => {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      try { socket.close(); } catch {}
      resolve(res);
    };
    timer = setTimeout(() => finish({ ok: false, ms: null, error: 'udp_timeout' }), timeoutMs);
    socket.on('error', (e) => finish({ ok: false, ms: null, error: e.code || e.message }));
    socket.on('message', (msg) => {
      const ms = Date.now() - start;
      const isVersionNeg = msg.length >= 6 && (msg[0] & 0x80) !== 0 && msg.readUInt32BE(1) === 0;
      const versions = [];
      if (isVersionNeg) {
        const dcidLen = msg[5] || 0;
        const scidLenIdx = 6 + dcidLen;
        const scidLen = msg[scidLenIdx] || 0;
        let offset = scidLenIdx + 1 + scidLen;
        while (offset + 4 <= msg.length && versions.length < 8) {
          versions.push(`0x${msg.readUInt32BE(offset).toString(16).padStart(8, '0')}`);
          offset += 4;
        }
      }
      finish({ ok: true, ms, bytes: msg.length, versionNegotiation: isVersionNeg, versions });
    });
    const packet = buildQuicVersionProbePacket();
    socket.send(packet, 443, ip, (err) => {
      if (err) finish({ ok: false, ms: null, error: err.code || err.message });
    });
  });
}

async function runQuicHttp3Test(opts = {}) {
  const hostRaw = String(opts.host || 'cloudflare.com').trim();
  const host = normalizeDomain(hostRaw) || (net.isIP(hostRaw) ? hostRaw : 'cloudflare.com');
  const timeoutMs = Math.max(1200, Math.min(6000, Number(opts.timeoutMs) || 2500));

  let ip = net.isIP(host) ? host : '';
  if (!ip) {
    try {
      const res = await dns.lookup(host, { family: 4 });
      ip = res.address;
    } catch (e) {
      return {
        ok: true,
        host,
        ip: null,
        verdict: 'dns_failed',
        summaryFa: `نام دامنه ${host} حل نشد.`,
        summaryEn: `DNS lookup failed for ${host}.`,
        tcp: { ok: false, ms: null, error: e.code || e.message },
        quic: { ok: false, ms: null, error: 'dns_failed' },
      };
    }
  }

  const [tcp, quic] = await Promise.all([
    tcpProbe443(ip, timeoutMs),
    udpQuicProbe443(ip, timeoutMs),
  ]);

  let verdict = 'offline';
  let summaryFa = 'نه TCP/443 و نه UDP/443 (QUIC) پاسخ ندادند.';
  let summaryEn = 'Neither TCP/443 nor UDP/443 (QUIC) responded.';

  if (quic.ok && tcp.ok) {
    verdict = 'quic_supported';
    summaryFa = `پروتکل QUIC / HTTP3 باز و فعال است (UDP: ${quic.ms}ms در برابر TCP: ${tcp.ms}ms).`;
    summaryEn = `QUIC / HTTP3 is reachable (UDP: ${quic.ms}ms vs TCP: ${tcp.ms}ms).`;
  } else if (!quic.ok && tcp.ok) {
    verdict = 'quic_filtered';
    summaryFa = `ترافیک TCP/443 باز است (${tcp.ms}ms) ولی UDP/443 (QUIC/Hysteria2) مسدود یا فیلتر شده است.`;
    summaryEn = `TCP/443 works (${tcp.ms}ms) but UDP/443 (QUIC/HTTP3) timed out or is filtered.`;
  } else if (quic.ok && !tcp.ok) {
    verdict = 'quic_only';
    summaryFa = `فقط UDP/443 پاسخ داد (${quic.ms}ms) و TCP/443 برقرار نشد.`;
    summaryEn = `Only UDP/443 responded (${quic.ms}ms); TCP/443 failed.`;
  }

  return {
    ok: true,
    host,
    ip,
    verdict,
    tcp,
    quic,
    summaryFa,
    summaryEn,
    checkedAt: Date.now(),
  };
}

/* --------------------- Side-by-Side 5-Core Benchmark --------------------- */

function tlsHandshakeProbe(host, port, servername, timeoutMs = 3000) {
  return new Promise((resolve) => {
    const start = Date.now();
    let done = false;
    const sock = tls.connect({
      host,
      port: Number(port) || 443,
      servername: servername || host,
      rejectUnauthorized: false,
      timeout: timeoutMs,
    });
    const finish = (ok, extra = {}) => {
      if (done) return;
      done = true;
      sock.destroy();
      resolve({ ok, ms: ok ? Date.now() - start : null, ...extra });
    };
    sock.on('secureConnect', () => finish(true, { protocol: sock.getProtocol() || 'TLS' }));
    sock.on('timeout', () => finish(false, { error: 'timeout' }));
    sock.on('error', (e) => finish(false, { error: e.code || e.message }));
  });
}

async function runCoreBenchmark({
  node = null,
  state = {},
  capabilities = [],
  tester = null,
  buildConfig = null,
  buildXrayConfig = null,
  buildMihomoConfig = null,
  buildHysteriaConfigYaml = null,
  buildGostConfigJson = null,
  resourcesDir = '',
  runtimeDir = '',
  timeoutMs = 3500,
}) {
  const capList = Array.isArray(capabilities) ? capabilities : [];
  const targetNode = node || (state.nodes || [])[0] || null;
  const proto = targetNode ? String((targetNode.outbound && targetNode.outbound.type) || targetNode.protocol || '').toLowerCase() : '';
  const hasTls = Boolean(targetNode && targetNode.outbound && targetNode.outbound.tls && targetNode.outbound.tls.enabled);
  const sni = hasTls ? (targetNode.outbound.tls.server_name || targetNode.host) : (targetNode ? targetNode.host : '');

  let tcpMs = null;
  let tlsRes = null;
  if (targetNode && targetNode.host && targetNode.port) {
    if (tester && typeof tester.tcpPing === 'function') {
      tcpMs = await tester.tcpPing(targetNode.host, targetNode.port, timeoutMs).catch(() => null);
    } else {
      const p = await tcpProbe443(targetNode.host, timeoutMs);
      tcpMs = p.ms;
    }
    if (hasTls) {
      tlsRes = await tlsHandshakeProbe(targetNode.host, targetNode.port, sni, timeoutMs);
    }
  }

  const singleState = targetNode
    ? { ...state, nodes: [targetNode], selected: targetNode.id }
    : state;

  const coreIds = ['sing-box', 'xray', 'mihomo', 'hysteria', 'gost'];
  const results = [];

  for (const id of coreIds) {
    const cap = capList.find((c) => c.id === id) || { id, name: id, installed: false, features: {} };
    const t0 = Date.now();
    let supported = true;
    let unsupportedReason = '';
    let configSize = 0;

    try {
      if (!targetNode) {
        supported = true;
      } else if (id === 'sing-box' && buildConfig) {
        const cfg = buildConfig(singleState, {
          runtimeDir,
          resourcesDir,
          mixedPort: 2080,
          apiPort: 9090,
          apiSecret: 'bench',
          nodeTags: [`node-${targetNode.id}`],
          selectedTag: `node-${targetNode.id}`,
          skipRemoteRuleSets: true,
        });
        configSize = JSON.stringify(cfg).length;
      } else if (id === 'xray' && buildXrayConfig) {
        const built = buildXrayConfig(singleState, { resourcesDir, mixedPort: 2080, selectedTag: `node-${targetNode.id}` });
        configSize = JSON.stringify(built.config).length;
        if (built.unsupportedProtocols && built.unsupportedProtocols.length) {
          supported = false;
          unsupportedReason = `پروتکل ${proto} در هسته Xray پشتیبانی نمی‌شود.`;
        }
      } else if (id === 'mihomo' && buildMihomoConfig) {
        const built = buildMihomoConfig(singleState, { resourcesDir, mixedPort: 2080, selectedTag: `node-${targetNode.id}` });
        configSize = (built.yaml || '').length;
        if (built.unsupportedProtocols && built.unsupportedProtocols.length) {
          supported = false;
          unsupportedReason = `پروتکل ${proto} در هسته Mihomo پشتیبانی نمی‌شود.`;
        }
      } else if (id === 'hysteria') {
        if (!['hysteria', 'hysteria2'].includes(proto)) {
          supported = false;
          unsupportedReason = 'هسته مستقل Hysteria2 فقط برای سرورهای Hysteria2 کاربرد دارد.';
        } else if (buildHysteriaConfigYaml) {
          configSize = buildHysteriaConfigYaml(targetNode, state.settings || {}).length;
        }
      } else if (id === 'gost' && buildGostConfigJson) {
        const g = buildGostConfigJson(targetNode, state.settings || {});
        configSize = JSON.stringify(g).length;
      }
    } catch (e) {
      supported = false;
      unsupportedReason = e.message;
    }

    const configBuildMs = Date.now() - t0;
    const status = !supported
      ? 'unsupported'
      : (!cap.installed ? 'requires_install' : (typeof tcpMs === 'number' ? 'benchmarked' : 'unreachable'));

    const score = (status === 'benchmarked')
      ? Math.max(10, Math.min(100, Math.round(100 - Math.min(70, (tlsRes && tlsRes.ms ? tlsRes.ms : tcpMs) / 15) + (cap.features && cap.features.fragment ? 6 : 0) + (cap.features && cap.features.tun ? 5 : 0))))
      : (supported ? 0 : -1);

    results.push({
      id,
      name: cap.name || id,
      installed: Boolean(cap.installed),
      supported,
      status,
      configBuildMs,
      configBytes: configSize,
      tcpMs: supported ? tcpMs : null,
      tlsMs: supported && tlsRes ? tlsRes.ms : null,
      tlsProtocol: supported && tlsRes ? (tlsRes.protocol || null) : null,
      score: Math.max(0, score),
      noteFa: !supported
        ? unsupportedReason
        : !cap.installed
          ? 'باینری نصب نشده — برای تست واقعی ابتدا نصب کنید.'
          : (typeof tcpMs === 'number' ? 'پیکربندی معتبر و تست شبکه انجام شد.' : 'ارتباط TCP با سرور برقرار نشد.'),
      noteEn: !supported
        ? `Unsupported protocol (${proto}) for ${cap.name || id}.`
        : !cap.installed
          ? 'Binary not installed — install engine for live execution.'
          : (typeof tcpMs === 'number' ? 'Config built & live TCP/TLS handshake measured.' : 'TCP connection failed.'),
    });
  }

  return {
    ok: true,
    node: targetNode ? { id: targetNode.id, name: targetNode.name, host: targetNode.host, port: targetNode.port, protocol: proto } : null,
    results: results.sort((a, b) => (b.installed === a.installed ? b.score - a.score : (b.installed ? 1 : -1))),
    checkedAt: Date.now(),
  };
}

/* ---------------- End-to-End Encrypted Cloud Sync ---------------- */

function deriveSyncKey(passphrase, salt) {
  const pw = String(passphrase || '');
  if (pw.length < 8) {
    throw new Error('رمز عبور همگام‌سازی باید حداقل ۸ کاراکتر باشد.');
  }
  return crypto.scryptSync(pw, salt, 32, { N: 16384, r: 8, p: 1 });
}

function buildSyncPayload(state) {
  const s = state || {};
  return {
    exportedAt: Date.now(),
    appVersion: APP_VERSION,
    nodes: Array.isArray(s.nodes) ? s.nodes : [],
    subscriptions: Array.isArray(s.subscriptions) ? s.subscriptions : [],
    routingMode: s.routingMode || 'smart',
    rules: s.rules || {},
    settings: {
      theme: (s.settings && s.settings.theme) || {},
      customThemes: (s.settings && s.settings.customThemes) || [],
      remoteDns: (s.settings && s.settings.remoteDns) || '1.1.1.1',
      bootstrapDns: (s.settings && s.settings.bootstrapDns) || '1.1.1.1',
      splitDns: (s.settings && s.settings.splitDns) || {},
      siteProfiles: (s.settings && s.settings.siteProfiles) || [],
      fragmentEnabled: Boolean(s.settings && s.settings.fragmentEnabled),
      fragmentPreset: (s.settings && s.settings.fragmentPreset) || 'standard',
      coreType: (s.settings && s.settings.coreType) || 'sing-box',
    },
  };
}

function encryptSyncBundle(state, passphrase) {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = deriveSyncKey(passphrase, salt);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(buildSyncPayload(state)), 'utf8');
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    format: 'sayeban-e2e-sync',
    version: 1,
    kdf: 'scrypt',
    cipher: 'aes-256-gcm',
    appVersion: APP_VERSION,
    exportedAt: Date.now(),
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    payload: ciphertext.toString('base64'),
  };
}

function decryptSyncBundle(envelope, passphrase) {
  if (!envelope || typeof envelope !== 'object' || envelope.format !== 'sayeban-e2e-sync' || envelope.cipher !== 'aes-256-gcm') {
    throw new Error('فرمت فایل همگام‌سازی رمزنگاری‌شده نامعتبر است.');
  }
  const salt = Buffer.from(String(envelope.salt || ''), 'base64');
  const iv = Buffer.from(String(envelope.iv || ''), 'base64');
  const tag = Buffer.from(String(envelope.tag || ''), 'base64');
  const ciphertext = Buffer.from(String(envelope.payload || ''), 'base64');
  if (salt.length < 8 || iv.length !== 12 || tag.length !== 16 || !ciphertext.length) {
    throw new Error('داده رمزنگاری‌شده ناقص یا آسیب‌دیده است.');
  }
  const key = deriveSyncKey(passphrase, salt);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  let raw;
  try {
    raw = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch {
    throw new Error('رمز عبور اشتباه است یا فایل دستکاری شده است.');
  }
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('محتوای بازیابی‌شده معتبر نیست.');
  }
  return parsed;
}

function basicAuthHeader(user, pass) {
  if (!user && !pass) return undefined;
  return `Basic ${Buffer.from(`${user || ''}:${pass || ''}`, 'utf8').toString('base64')}`;
}

async function pushSyncToWebDav({ url, username = '', password = '', state, passphrase }) {
  const safeUrl = await assertSafeExternalUrl(url);
  const envelope = encryptSyncBundle(state, passphrase);
  const headers = { 'Content-Type': 'application/json; charset=utf-8' };
  const auth = basicAuthHeader(username, password);
  if (auth) headers.Authorization = auth;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(safeUrl.href, {
      method: 'PUT',
      headers,
      body: JSON.stringify(envelope),
      redirect: 'error',
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`WebDAV HTTP ${res.status}`);
    return { ok: true, status: res.status, exportedAt: envelope.exportedAt, bytes: JSON.stringify(envelope).length };
  } finally {
    clearTimeout(timer);
  }
}

async function pullSyncFromWebDav({ url, username = '', password = '', passphrase }) {
  const safeUrl = await assertSafeExternalUrl(url);
  const headers = {};
  const auth = basicAuthHeader(username, password);
  if (auth) headers.Authorization = auth;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(safeUrl.href, { method: 'GET', headers, redirect: 'error', signal: ctrl.signal });
    if (!res.ok) throw new Error(`WebDAV HTTP ${res.status}`);
    const envelope = await res.json();
    const data = decryptSyncBundle(envelope, passphrase);
    return { ok: true, data, exportedAt: envelope.exportedAt };
  } finally {
    clearTimeout(timer);
  }
}

async function pushSyncToGist({ token, gistId = '', state, passphrase }) {
  const tok = String(token || '').trim();
  if (!tok) throw new Error('توکن دسترسی GitHub (با دسترسی gist) الزامی است.');
  const cleanId = String(gistId || '').trim();
  if (cleanId && !/^[a-f0-9]{16,64}$/i.test(cleanId)) {
    throw new Error('شناسه Gist نامعتبر است.');
  }
  const envelope = encryptSyncBundle(state, passphrase);
  const endpoint = cleanId ? `https://api.github.com/gists/${cleanId}` : 'https://api.github.com/gists';
  const method = cleanId ? 'PATCH' : 'POST';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(endpoint, {
      method,
      headers: {
        Authorization: `Bearer ${tok}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'User-Agent': `Sayeban/${APP_VERSION}`,
      },
      body: JSON.stringify({
        description: 'Sayeban Encrypted Backup (AES-256-GCM)',
        public: false,
        files: {
          'sayeban-sync.enc.json': { content: JSON.stringify(envelope) },
        },
      }),
      signal: ctrl.signal,
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(out.message || `GitHub Gist HTTP ${res.status}`);
    return { ok: true, gistId: out.id, htmlUrl: out.html_url || '', exportedAt: envelope.exportedAt };
  } finally {
    clearTimeout(timer);
  }
}

async function pullSyncFromGist({ token, gistId, passphrase }) {
  const tok = String(token || '').trim();
  const cleanId = String(gistId || '').trim();
  if (!/^[a-f0-9]{16,64}$/i.test(cleanId)) throw new Error('شناسه Gist نامعتبر است.');
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': `Sayeban/${APP_VERSION}`,
  };
  if (tok) headers.Authorization = `Bearer ${tok}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(`https://api.github.com/gists/${cleanId}`, { method: 'GET', headers, signal: ctrl.signal });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(out.message || `GitHub Gist HTTP ${res.status}`);
    const file = out.files && out.files['sayeban-sync.enc.json'];
    if (!file || !file.content) throw new Error('فایل sayeban-sync.enc.json در این Gist یافت نشد.');
    const envelope = JSON.parse(file.content);
    const data = decryptSyncBundle(envelope, passphrase);
    return { ok: true, data, exportedAt: envelope.exportedAt };
  } finally {
    clearTimeout(timer);
  }
}

function applySyncPayloadToStore(store, payload) {
  store.update((s) => {
    if (Array.isArray(payload.nodes)) {
      s.nodes = payload.nodes.filter((n) => n && typeof n === 'object').slice(0, 2000);
    }
    if (Array.isArray(payload.subscriptions)) {
      s.subscriptions = payload.subscriptions.filter((sub) => sub && typeof sub === 'object').slice(0, 100);
    }
    if (['smart', 'global', 'direct'].includes(payload.routingMode)) s.routingMode = payload.routingMode;
    if (payload.rules && typeof payload.rules === 'object' && !Array.isArray(payload.rules)) {
      s.rules = { ...s.rules, ...payload.rules };
    }
    if (payload.settings && typeof payload.settings === 'object' && !Array.isArray(payload.settings)) {
      const ps = payload.settings;
      if (ps.theme && typeof ps.theme === 'object' && !Array.isArray(ps.theme)) s.settings.theme = { ...s.settings.theme, ...ps.theme };
      if (Array.isArray(ps.customThemes)) s.settings.customThemes = ps.customThemes.slice(0, 50);
      if (typeof ps.remoteDns === 'string' && ps.remoteDns.trim() && !/\s|:\/\//.test(ps.remoteDns.trim())) {
        s.settings.remoteDns = ps.remoteDns.trim();
      }
      if (typeof ps.bootstrapDns === 'string' && (ps.bootstrapDns === '' || ps.bootstrapDns === 'local' || net.isIP(ps.bootstrapDns.trim()))) {
        s.settings.bootstrapDns = ps.bootstrapDns.trim();
      }
      if (ps.splitDns && typeof ps.splitDns === 'object' && !Array.isArray(ps.splitDns)) s.settings.splitDns = { ...s.settings.splitDns, ...ps.splitDns };
      if (Array.isArray(ps.siteProfiles)) s.settings.siteProfiles = ps.siteProfiles.filter((p) => p && typeof p === 'object' && p.domain).slice(0, 200);
      if (typeof ps.fragmentEnabled === 'boolean') s.settings.fragmentEnabled = ps.fragmentEnabled;
      if (typeof ps.fragmentPreset === 'string') s.settings.fragmentPreset = ps.fragmentPreset;
      if (['sing-box', 'xray', 'mihomo', 'hysteria', 'gost'].includes(ps.coreType)) s.settings.coreType = ps.coreType;
    }
  });
}

module.exports = {
  lintRoutingRules,
  applyRuleConflictFixes,
  runQuicHttp3Test,
  runCoreBenchmark,
  encryptSyncBundle,
  decryptSyncBundle,
  pushSyncToWebDav,
  pullSyncFromWebDav,
  pushSyncToGist,
  pullSyncFromGist,
  applySyncPayloadToStore,
};
