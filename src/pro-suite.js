'use strict';

const crypto = require('crypto');
const net = require('net');
const tls = require('tls');
const https = require('https');
const { spawn } = require('child_process');
const { APP_VERSION, CHANGELOG, compareSemver } = require('./version');

/* --------------------- 1. Categorized Rule Presets ------------------------ */

const RULE_PRESETS = {
  ai: {
    id: 'ai',
    nameFa: 'هوش مصنوعی (AI)',
    nameEn: 'AI Services',
    action: 'proxy',
    domains: [
      'openai.com', 'chatgpt.com', 'oaistatic.com', 'oaiusercontent.com',
      'anthropic.com', 'claude.ai', 'gemini.google.com', 'aistudio.google.com',
      'perplexity.ai', 'copilot.microsoft.com', 'huggingface.co', 'midjourney.com',
      'cursor.sh', 'groq.com', 'mistral.ai', 'deepseek.com',
    ],
  },
  streaming: {
    id: 'streaming',
    nameFa: 'استریم و ویدیو',
    nameEn: 'Streaming & Media',
    action: 'proxy',
    domains: [
      'youtube.com', 'googlevideo.com', 'ytimg.com', 'youtu.be',
      'netflix.com', 'nflxvideo.net', 'spotify.com', 'scdn.co',
      'twitch.tv', 'ttvnw.net', 'disneyplus.com', 'soundcloud.com',
    ],
  },
  social: {
    id: 'social',
    nameFa: 'شبکه‌های اجتماعی',
    nameEn: 'Social Media',
    action: 'proxy',
    domains: [
      'instagram.com', 'cdninstagram.com', 'facebook.com', 'fbcdn.net',
      'twitter.com', 'x.com', 'twimg.com', 't.me', 'telegram.org',
      'whatsapp.com', 'tiktok.com', 'reddit.com', 'discord.com', 'discordapp.com',
    ],
  },
  gaming: {
    id: 'gaming',
    nameFa: 'گیم و استورهای بازی',
    nameEn: 'Gaming & Stores',
    action: 'proxy',
    domains: [
      'steampowered.com', 'steamcommunity.com', 'steamstatic.com',
      'epicgames.com', 'riotgames.com', 'valorant.com', 'ea.com',
      'battle.net', 'ubisoft.com', 'playstation.net', 'xboxlive.com',
    ],
  },
  dev: {
    id: 'dev',
    nameFa: 'توسعه و برنامه‌نویسی',
    nameEn: 'Developer Tools',
    action: 'proxy',
    domains: [
      'github.com', 'githubusercontent.com', 'gitlab.com', 'npmjs.org',
      'pypi.org', 'docker.io', 'docker.com', 'stackoverflow.com',
      'vercel.app', 'cloudflare.com', 'npmjs.com', 'jetbrains.com',
    ],
  },
  crypto: {
    id: 'crypto',
    nameFa: 'ارز دیجیتال و صرافی‌ها',
    nameEn: 'Crypto & Exchanges',
    action: 'proxy',
    domains: [
      'binance.com', 'bybit.com', 'okx.com', 'coinbase.com', 'kraken.com',
      'kucoin.com', 'coinmarketcap.com', 'coingecko.com', 'tradingview.com',
    ],
  },
  banking: {
    id: 'banking',
    nameFa: 'بانک‌ها و خدمات ایران (مستقیم)',
    nameEn: 'Iran Banking & Services (Direct)',
    action: 'direct',
    domains: [
      'shaparak.ir', 'bmi.ir', 'mellatbank.ir', 'bankmellat.ir', 'tejaratbank.ir',
      'saderat.ir', 'bsi.ir', 'parsian-bank.ir', 'pasargadbank.ir', 'bpi.ir',
      'blubank.com', 'snapp.ir', 'digikala.com', 'divar.ir', 'aparat.com',
    ],
  },
};

/* ------------------------- 2. Split-DNS Profiles -------------------------- */

function defaultSplitDns() {
  return {
    enabled: true,
    cacheEnabled: true,
    prefetch: false,
    domesticDns: '223.5.5.5',
    defaultDns: '1.1.1.1',
    aiDns: '1.1.1.1',
    streamingDns: '8.8.8.8',
    workDns: '9.9.9.9',
    workDomains: ['github.com', 'gitlab.com', 'slack.com', 'zoom.us', 'notion.so'],
  };
}

function normalizeSplitDns(input = {}, fallback = defaultSplitDns()) {
  const cleanHost = (v, def) => {
    const s = String(v || '').trim();
    if (!s || /\s/.test(s) || s.length > 180) return def;
    return s;
  };
  const cleanDomains = (arr, def) => {
    const list = Array.isArray(arr)
      ? arr
      : (typeof arr === 'string' ? arr.split(/[\r\n,]+/) : def);
    return Array.from(new Set(
      list.map((d) => String(d || '').trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0])
        .filter((d) => d && /^[a-z0-9.-]+$/.test(d))
    )).slice(0, 120);
  };
  return {
    enabled: input.enabled !== undefined ? Boolean(input.enabled) : Boolean(fallback.enabled),
    cacheEnabled: input.cacheEnabled !== undefined ? Boolean(input.cacheEnabled) : Boolean(fallback.cacheEnabled),
    prefetch: input.prefetch !== undefined ? Boolean(input.prefetch) : Boolean(fallback.prefetch),
    domesticDns: cleanHost(input.domesticDns, fallback.domesticDns || '223.5.5.5'),
    defaultDns: cleanHost(input.defaultDns, fallback.defaultDns || '1.1.1.1'),
    aiDns: cleanHost(input.aiDns, fallback.aiDns || '1.1.1.1'),
    streamingDns: cleanHost(input.streamingDns, fallback.streamingDns || '8.8.8.8'),
    workDns: cleanHost(input.workDns, fallback.workDns || '9.9.9.9'),
    workDomains: cleanDomains(input.workDomains, fallback.workDomains || []),
  };
}

/* --------------------- 3. ISP Network Profiles Catalog -------------------- */

const ISP_NETWORK_PRESETS = [
  {
    id: 'mci',
    nameFa: 'همراه اول (MCI)',
    nameEn: 'MCI Mobile',
    badge: '4G / 5G',
    summaryFa: 'قطعه‌بندی TLS استاندارد + MTU ۱۲۸۰ + هسته Xray برای پایداری روی دکل همراه اول.',
    summaryEn: 'Standard TLS fragment + MTU 1280 + Xray core tuned for MCI mobile.',
    settings: {
      coreType: 'xray',
      fragmentEnabled: true,
      fragmentPreset: 'aggressive',
      fragmentFallbackDelay: '150ms',
      recordFragment: true,
      remoteDns: '1.1.1.1',
      tunStack: 'gvisor',
      warp: { mtu: 1280 },
    },
    routingMode: 'smart',
  },
  {
    id: 'irancell',
    nameFa: 'ایرانسل (MTN Irancell)',
    nameEn: 'Irancell Mobile',
    badge: 'LTE / TD',
    summaryFa: 'هسته sing-box + Fragment متعادل + Split-DNS ضدنشت برای ایرانسل.',
    summaryEn: 'sing-box + balanced fragment + Split-DNS tuned for Irancell.',
    settings: {
      coreType: 'sing-box',
      fragmentEnabled: true,
      fragmentPreset: 'standard',
      fragmentFallbackDelay: '200ms',
      recordFragment: false,
      remoteDns: '8.8.8.8',
      tunStack: 'mixed',
      warp: { mtu: 1280 },
    },
    routingMode: 'smart',
  },
  {
    id: 'shatel',
    nameFa: 'شاتل / آسیاتک (ADSL/VDSL)',
    nameEn: 'Shatel / Asiatech',
    badge: 'Fixed Line',
    summaryFa: 'پشته system + سرعت بالا روی Mihomo با Load-Balance و کمترین سربار.',
    summaryEn: 'System stack + high-speed Mihomo routing with minimal overhead.',
    settings: {
      coreType: 'mihomo',
      fragmentEnabled: false,
      recordFragment: false,
      remoteDns: '1.1.1.1',
      tunStack: 'system',
      muxEnabled: false,
      warp: { mtu: 1400 },
    },
    routingMode: 'smart',
  },
  {
    id: 'mokhaberat',
    nameFa: 'مخابرات ایران (TCI)',
    nameEn: 'TCI Telecom',
    badge: 'ADSL / FTTH',
    summaryFa: 'قطعه‌بندی رکورد TLS + Mux فعال + DNS رمزنگاری‌شده برای عبور از محدودیت مخابرات.',
    summaryEn: 'TLS record fragmentation + Mux + encrypted DNS for TCI lines.',
    settings: {
      coreType: 'sing-box',
      fragmentEnabled: true,
      fragmentPreset: 'aggressive',
      fragmentFallbackDelay: '120ms',
      recordFragment: true,
      muxEnabled: true,
      muxProtocol: 'h2mux',
      remoteDns: '9.9.9.9',
      tunStack: 'mixed',
      warp: { mtu: 1240 },
    },
    routingMode: 'smart',
  },
  {
    id: 'rightel',
    nameFa: 'رایتل / مبین‌نت',
    nameEn: 'Rightel / Mobinnet',
    badge: 'Mobile / TD',
    summaryFa: 'تأخیر پایین با پروفایل گیمینگ + MTU ۱۳۲۰ روی هسته Xray.',
    summaryEn: 'Low-latency gaming profile + MTU 1320 on Xray core.',
    settings: {
      coreType: 'xray',
      fragmentEnabled: true,
      fragmentPreset: 'standard',
      fragmentFallbackDelay: '180ms',
      recordFragment: false,
      gamingMode: true,
      remoteDns: '1.1.1.1',
      tunStack: 'gvisor',
      warp: { mtu: 1320 },
    },
    routingMode: 'smart',
  },
];

/* --------------------- 4. ASN / BGP Clean IP Pool ------------------------- */

const ASN_IP_POOLS = [
  {
    asn: 'AS13335',
    provider: 'Cloudflare CDN',
    region: 'Anycast',
    ips: ['104.16.132.229', '104.16.133.229', '104.17.147.22', '104.18.2.161', '172.64.155.10', '162.159.135.42'],
  },
  {
    asn: 'AS209242',
    provider: 'Cloudflare Enterprise',
    region: 'EU / ME',
    ips: ['104.19.240.1', '104.21.16.1', '172.67.180.50', '162.159.136.42', '104.24.10.20', '104.26.4.80'],
  },
  {
    asn: 'AS54113',
    provider: 'Fastly Edge',
    region: 'Anycast',
    ips: ['151.101.1.195', '151.101.65.195', '151.101.129.195', '151.101.193.195'],
  },
  {
    asn: 'AS199524',
    provider: 'Gcore Labs',
    region: 'EU / Asia',
    ips: ['92.223.96.1', '92.223.97.1', '95.85.94.1', '5.188.10.1'],
  },
  {
    asn: 'AS15169',
    provider: 'Google Edge',
    region: 'Global',
    ips: ['142.250.185.78', '142.250.180.46', '172.217.16.14', '216.58.208.14'],
  },
];

function probeTlsIp(ip, { port = 443, sni = 'www.cloudflare.com', timeoutMs = 2000 } = {}) {
  return new Promise((resolve) => {
    const start = Date.now();
    let done = false;
    let sock;
    let tlsSock;
    const finish = (res) => {
      if (done) return;
      done = true;
      try { if (tlsSock) tlsSock.destroy(); } catch {}
      try { if (sock) sock.destroy(); } catch {}
      resolve(res);
    };
    sock = net.connect(Number(port) || 443, ip);
    sock.setTimeout(timeoutMs);
    sock.once('error', (err) => finish({ ip, ok: false, ms: null, tls13: false, error: err.code || err.message }));
    sock.once('timeout', () => finish({ ip, ok: false, ms: null, tls13: false, error: 'timeout' }));
    sock.once('connect', () => {
      const tcpMs = Date.now() - start;
      tlsSock = tls.connect({ socket: sock, servername: sni, rejectUnauthorized: false });
      tlsSock.setTimeout(timeoutMs);
      tlsSock.once('secureConnect', () => {
        const proto = tlsSock.getProtocol ? tlsSock.getProtocol() : '';
        finish({ ip, ok: true, tcpMs, ms: Date.now() - start, tlsVersion: proto || 'TLS', tls13: proto === 'TLSv1.3' });
      });
      tlsSock.once('error', () => finish({ ip, ok: true, tcpMs, ms: tcpMs, tlsVersion: 'TCP-only', tls13: false }));
      tlsSock.once('timeout', () => finish({ ip, ok: true, tcpMs, ms: tcpMs, tlsVersion: 'TCP-only', tls13: false }));
    });
  });
}

async function scanAsnIpPool({ asn = 'ALL', sni = 'www.cloudflare.com', port = 443, customIps = [], probeFn = null } = {}) {
  const probe = probeFn || ((ip) => probeTlsIp(ip, { port, sni }));
  const pools = asn && asn !== 'ALL' ? ASN_IP_POOLS.filter((p) => p.asn === asn) : ASN_IP_POOLS;
  const targets = [];
  for (const p of pools) {
    for (const ip of p.ips) targets.push({ ip, asn: p.asn, provider: p.provider, region: p.region });
  }
  for (const raw of (Array.isArray(customIps) ? customIps : [])) {
    const ip = String(raw || '').trim();
    if (ip && net.isIP(ip) !== 0 && !targets.some((t) => t.ip === ip)) {
      targets.push({ ip, asn: 'CUSTOM', provider: 'Custom IP', region: 'User' });
    }
  }
  const results = [];
  for (let i = 0; i < targets.length; i += 6) {
    const batch = targets.slice(i, i + 6);
    const probed = await Promise.all(batch.map(async (t) => {
      const r = await probe(t.ip);
      return { ...t, ...r };
    }));
    results.push(...probed);
  }
  results.sort((a, b) => {
    if (a.ok !== b.ok) return a.ok ? -1 : 1;
    if (a.tls13 !== b.tls13) return a.tls13 ? -1 : 1;
    return (a.ms || 99999) - (b.ms || 99999);
  });
  return {
    scanned: results.length,
    reachable: results.filter((r) => r.ok).length,
    best: results.find((r) => r.ok) || null,
    results,
  };
}

/* --------------------- 5. Safe SSH Live Runner ---------------------------- */

function validateSshTarget({ host, user = 'root', port = 22 } = {}) {
  const h = String(host || '').trim();
  const u = String(user || 'root').trim();
  const p = Number(port) || 22;
  if (!h || h.length > 253 || !/^[a-zA-Z0-9._:-]+$/.test(h) || h.startsWith('-')) {
    throw new Error('آدرس هاست یا IP سرور SSH نامعتبر است');
  }
  if (!u || u.length > 64 || !/^[a-zA-Z0-9._-]+$/.test(u) || u.startsWith('-')) {
    throw new Error('نام کاربری SSH نامعتبر است');
  }
  if (!Number.isInteger(p) || p < 1 || p > 65535) {
    throw new Error('پورت SSH باید بین ۱ تا ۶۵۵۳۵ باشد');
  }
  return { host: h, user: u, port: p };
}

function extractShareLinksFromText(text) {
  const matches = String(text || '').match(/(?:vless|vmess|trojan|ss|hysteria2|hy2|tuic|wireguard):\/\/[^\s"'<>]+/gi) || [];
  return Array.from(new Set(matches.map((m) => m.trim())));
}

class SshLiveRunner {
  constructor({ supervisor = null } = {}) {
    this.jobs = new Map();
    this.supervisor = supervisor || null;
  }

  listJobs() {
    return Array.from(this.jobs.values())
      .sort((a, b) => b.startedAt - a.startedAt)
      .slice(0, 10)
      .map((j) => this.getJob(j.id));
  }

  getJob(id) {
    const j = this.jobs.get(id);
    if (!j) return null;
    return {
      id: j.id,
      host: j.host,
      user: j.user,
      port: j.port,
      status: j.status,
      exitCode: j.exitCode,
      startedAt: j.startedAt,
      finishedAt: j.finishedAt,
      output: j.output,
      extractedLinks: j.extractedLinks,
      error: j.error,
    };
  }

  startJob({ host, user = 'root', port = 22, keyPath = '', command = '' }) {
    const safe = validateSshTarget({ host, user, port });
    const cmd = String(command || '').trim();
    if (!cmd) throw new Error('دستور یا اسکریپت SSH خالی است');
    if (cmd.length > 16000) throw new Error('طول اسکریپت بیش از حد مجاز است');

    const id = crypto.randomBytes(6).toString('hex');
    const job = {
      id,
      host: safe.host,
      user: safe.user,
      port: safe.port,
      status: 'running',
      exitCode: null,
      startedAt: Date.now(),
      finishedAt: null,
      output: '',
      extractedLinks: [],
      error: null,
      child: null,
    };
    this.jobs.set(id, job);

    const args = [
      '-T',
      '-o', 'BatchMode=yes',
      '-o', 'StrictHostKeyChecking=accept-new',
      '-o', 'ConnectTimeout=12',
      '-p', String(safe.port),
    ];
    if (keyPath && typeof keyPath === 'string' && !keyPath.startsWith('-')) {
      args.push('-i', keyPath.trim());
    }
    args.push(`${safe.user}@${safe.host}`, 'bash -s');

    try {
      const child = spawn('ssh', args, { shell: false, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
      job.child = child;
      if (this.supervisor && typeof this.supervisor.attachExternal === 'function') {
        this.supervisor.attachExternal(`ssh:${id}`, child, { group: 'ssh', engineId: 'ssh', binaryPath: 'ssh', args: [] });
      }
      const append = (chunk) => {
        job.output = (job.output + chunk.toString('utf8')).slice(-64000);
        job.extractedLinks = extractShareLinksFromText(job.output);
      };
      child.stdout.on('data', append);
      child.stderr.on('data', append);
      child.on('error', (err) => {
        job.status = 'error';
        job.error = err.code === 'ENOENT' ? 'کلاینت OpenSSH (دستور ssh) روی این سیستم نصب نیست' : err.message;
        job.finishedAt = Date.now();
        job.child = null;
      });
      child.on('close', (code) => {
        if (job.status === 'running') {
          job.status = code === 0 ? 'completed' : 'failed';
        }
        job.exitCode = code;
        job.finishedAt = Date.now();
        job.child = null;
      });
      child.stdin.write(cmd + '\n');
      child.stdin.end();
    } catch (err) {
      job.status = 'error';
      job.error = err.message;
      job.finishedAt = Date.now();
    }

    // Prune older jobs
    if (this.jobs.size > 20) {
      const keys = Array.from(this.jobs.keys());
      this.jobs.delete(keys[0]);
    }
    return this.getJob(id);
  }

  stopJob(id) {
    const j = this.jobs.get(id);
    if (!j || !j.child) return false;
    if (this.supervisor) {
      this.supervisor.stop(`ssh:${id}`, 1000).catch(() => {});
    } else {
      try { j.child.kill('SIGTERM'); } catch {}
    }
    j.status = 'canceled';
    j.finishedAt = Date.now();
    j.child = null;
    return true;
  }
}

/* --------------------- 6. App Update Checker ------------------------------ */

function fetchJsonHttps(url, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {
      timeout: timeoutMs,
      headers: { 'User-Agent': `Sayeban/${APP_VERSION}`, Accept: 'application/vnd.github+json' },
    }, (res) => {
      if (res.statusCode < 200 || res.statusCode >= 300) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode}`));
      }
      let raw = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { raw += c; if (raw.length > 512000) req.destroy(); });
      res.on('end', () => {
        try { resolve(JSON.parse(raw)); } catch (e) { reject(e); }
      });
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

async function checkForAppUpdate({ repo = process.env.SAYEBAN_UPDATE_REPO || '', fetchFn = null } = {}) {
  const current = APP_VERSION;
  const cleanedRepo = String(repo || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '');
  if (!cleanedRepo || !/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(cleanedRepo)) {
    return {
      ok: true,
      currentVersion: current,
      latestVersion: current,
      updateAvailable: false,
      source: 'local',
      message: 'نسخه فعلی بررسی شد. برای بررسی آنلاین گیت‌هاب، شناسه مخزن را در متغیر SAYEBAN_UPDATE_REPO تنظیم کنید.',
      changelog: CHANGELOG,
    };
  }
  const url = `https://api.github.com/repos/${cleanedRepo}/releases/latest`;
  try {
    const data = fetchFn ? await fetchFn(url) : await fetchJsonHttps(url);
    const latestTag = String(data.tag_name || current);
    const latestVersion = latestTag.replace(/^v/i, '');
    const updateAvailable = compareSemver(latestVersion, current) > 0;
    return {
      ok: true,
      currentVersion: current,
      latestVersion,
      latestTag,
      updateAvailable,
      releaseUrl: data.html_url || '',
      notes: String(data.body || '').slice(0, 4000),
      source: 'github',
      message: updateAvailable
        ? `نسخه جدید ${latestVersion} موجود است!`
        : `شما از آخرین نسخه (${current}) استفاده می‌کنید.`,
      changelog: CHANGELOG,
    };
  } catch (err) {
    return {
      ok: true,
      currentVersion: current,
      latestVersion: current,
      updateAvailable: false,
      source: 'offline',
      error: err.message,
      message: `بررسی آنلاین ممکن نشد (${err.message})؛ نسخه فعلی: ${current}`,
      changelog: CHANGELOG,
    };
  }
}

module.exports = {
  RULE_PRESETS,
  defaultSplitDns,
  normalizeSplitDns,
  ISP_NETWORK_PRESETS,
  ASN_IP_POOLS,
  scanAsnIpPool,
  probeTlsIp,
  validateSshTarget,
  extractShareLinksFromText,
  SshLiveRunner,
  checkForAppUpdate,
};
