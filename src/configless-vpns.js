'use strict';

const fs = require('fs');
const net = require('net');
const path = require('path');
const { spawn } = require('child_process');
const { sidecarBinaryPath, resourcesDir: defaultResourcesDir, platformKey } = require('./paths');
const { detectBinaryVersion } = require('./intelligence/core-compatibility');
const { buildNodeFromEditor } = require('./serializer');

const AETHER_TRANSPORTS = ['masque', 'wg', 'gool'];
const AETHER_SCAN_MODES = ['turbo', 'balanced', 'thorough', 'stealth', 'ironclad'];

const DEFAULT_AETHER_SETTINGS = {
  enabled: false,
  transport: 'masque',
  scanMode: 'balanced',
  port: 1819,
  noize: false,
  torInside: false,
  team: '',
  handshakeVia: '',
  autoAddNode: true,
};

const DEFAULT_FIREFOX_VPN_SETTINGS = {
  enabled: false,
  proxyPort: 10810,
  dashboardPort: 10820,
  rotateQuotaPercent: 95,
  preferredLocation: 'auto',
  autoAddNode: true,
};

const OTHER_CONFIGLESS_ALTERNATIVES = [
  {
    id: 'aether',
    nameFa: 'Aether (MASQUE / WARP / Gool)',
    nameEn: 'Aether (MASQUE / WARP / Gool)',
    repo: 'CluvexStudio/Aether',
    protocol: 'MASQUE (H3/H2) · WireGuard · Gool',
    authFa: 'بدون نیاز به اکانت (پشتیبانی از Zero Trust)',
    authEn: 'No account needed (optional Zero Trust)',
    status: 'integrated',
    actionType: 'scroll',
    actionTarget: '#cl-aether-card',
    actionFa: 'استفاده در همین صفحه',
    actionEn: 'Use Here',
    noteFa: 'دور زدن فیلترینگ WireGuard با پوشش HTTPS/MASQUE و اسکن Ironclad',
    noteEn: 'Bypasses WireGuard blocks via HTTPS/MASQUE disguise & Ironclad probe',
  },
  {
    id: 'firefox-vpn',
    nameFa: 'Firefox VPN (Mozilla IP Protection)',
    nameEn: 'Firefox VPN (Mozilla IP Protection)',
    repo: 'Mozilla Fastly Network',
    protocol: 'HTTP/1.1 · HTTP/2 · HTTP/3 (Fastly)',
    authFa: 'اکانت رایگان فایرفاکس / Mozilla (مدیریت داخلی در مودال)',
    authEn: 'Free Firefox / Mozilla account (in-app modal)',
    status: 'integrated',
    actionType: 'firefox-modal',
    actionFa: 'باز کردن مودال Firefox VPN',
    actionEn: 'Open Firefox VPN',
    noteFa: 'افزودن اکانت موزیلا، انتخاب کشور/بهترین سرور و اتصال مستقیم در مودال داخلی سایه‌بان',
    noteEn: 'Add Mozilla account, pick best/country location, and connect in the built-in modal',
  },
  {
    id: 'psiphon',
    nameFa: 'Psiphon Core',
    nameEn: 'Psiphon Core',
    repo: 'Psiphon-Labs/psiphon-tunnel-core-binaries',
    protocol: 'SSH / Obfuscated SSH / Meek / Fronting',
    authFa: 'بدون نیاز به اکانت',
    authEn: 'No account needed',
    status: 'integrated',
    actionType: 'nav',
    actionView: 'extensions',
    actionExtTab: 'sidecars',
    actionTarget: '#psi-start',
    actionFa: 'باز کردن سایفون',
    actionEn: 'Open Psiphon',
    noteFa: 'مناسب اینترنت‌های محدود؛ انتخاب کشور خروجی و اتصال مستقیم',
    noteEn: 'Great on strict networks with exit country selector',
  },
  {
    id: 'warp',
    nameFa: 'Cloudflare WARP / WARP-in-WARP',
    nameEn: 'Cloudflare WARP / WARP-in-WARP',
    repo: 'Cloudflare WARP API',
    protocol: 'WireGuard / AmneziaWG',
    authFa: 'ثبت‌نام خودکار رایگان',
    authEn: 'Automatic free registration',
    status: 'integrated',
    actionType: 'nav',
    actionView: 'extensions',
    actionExtTab: 'warp_tor',
    actionTarget: '#warp-enable',
    actionFa: 'باز کردن WARP',
    actionEn: 'Open WARP',
    noteFa: 'ساخت کلید رایگان WARP، اسکن Endpoint و زنجیره دولایه',
    noteEn: 'Free WARP registration, endpoint scanner & double-hop chain',
  },
  {
    id: 'tor',
    nameFa: 'Tor (obfs4 / Snowflake)',
    nameEn: 'Tor (obfs4 / Snowflake)',
    repo: 'torproject/tor',
    protocol: 'Onion Routing · WebRTC Snowflake',
    authFa: 'بدون نیاز به اکانت',
    authEn: 'No account needed',
    status: 'integrated',
    actionType: 'nav',
    actionView: 'extensions',
    actionExtTab: 'warp_tor',
    actionTarget: '#tor-start-btn',
    actionFa: 'باز کردن Tor',
    actionEn: 'Open Tor',
    noteFa: 'شبکه ناشناس Tor همراه با پل‌های آماده Snowflake و Meek',
    noteEn: 'Anonymous Tor network with built-in Snowflake & Meek bridges',
  },
  {
    id: 'riseupvpn',
    nameFa: 'RiseupVPN (دریافت داخلی)',
    nameEn: 'RiseupVPN (Native Fetch)',
    repo: 'api.black.riseup.net (OpenVPN)',
    protocol: 'OpenVPN (TCP/UDP + گواهی ناشناس زنده)',
    authFa: 'بدون نیاز به اکانت',
    authEn: 'No account needed',
    status: 'integrated',
    actionType: 'riseup-fetch',
    actionFa: 'دریافت مستقیم سرورها',
    actionEn: 'Fetch Servers',
    noteFa: 'دریافت واقعی سرورها و گواهی ناشناس از API رسمی Riseup و افزودن مستقیم به لیست سرورهای سایه‌بان (نیازمند هسته OpenVPN)',
    noteEn: 'Fetches live Riseup gateways and anonymous client certificate directly into Sayeban servers (uses OpenVPN)',
  },
  {
    id: 'vpngate',
    nameFa: 'VPNGate (OpenVPN)',
    nameEn: 'VPNGate (OpenVPN)',
    repo: 'vpngate.net',
    protocol: 'OpenVPN (UDP/TCP)',
    authFa: 'بدون نیاز به اکانت',
    authEn: 'No account needed',
    status: 'integrated',
    actionType: 'nav',
    actionView: 'extensions',
    actionExtTab: 'free',
    actionTarget: '#vpngate-fetch-btn',
    actionFa: 'باز کردن VPNGate',
    actionEn: 'Open VPNGate',
    noteFa: 'دریافت سرورهای داوطلبانه رایگان و ایمپورت مستقیم فایل .ovpn',
    noteEn: 'Live free volunteer relays with direct .ovpn import',
  },
  {
    id: 'free-feeds',
    nameFa: 'منابع رایگان گیت‌هاب (Barry-Far / MahsaNG)',
    nameEn: 'GitHub Free Feeds (Barry-Far / MahsaNG)',
    repo: 'barry-far/V2ray-config · mahsanet',
    protocol: 'VLESS / VMess / Trojan / SS',
    authFa: 'بدون نیاز به اکانت',
    authEn: 'No account needed',
    status: 'integrated',
    actionType: 'nav',
    actionView: 'extensions',
    actionExtTab: 'free',
    actionTarget: '#free-harvest-btn',
    actionFa: 'دریافت کانفیگ رایگان',
    actionEn: 'Fetch Free Configs',
    noteFa: 'اسکن و افزودن خودکار کانفیگ‌های سالم از مخازن عمومی گیت‌هاب',
    noteEn: 'Auto-harvest & TCP-verify public configs from GitHub repositories',
  },
  {
    id: 'protonvpn-free',
    nameFa: 'ProtonVPN (ایمپورت WireGuard .conf)',
    nameEn: 'ProtonVPN (WireGuard .conf Import)',
    repo: 'account.protonvpn.com',
    protocol: 'WireGuard (داخلی در sing-box)',
    authFa: 'اکانت رایگان Proton (برای دریافت فایل .conf)',
    authEn: 'Free Proton account (to download .conf)',
    status: 'integrated',
    actionType: 'wg-modal',
    actionFa: 'ایمپورت WireGuard .conf',
    actionEn: 'Import .conf',
    noteFa: 'پروتکل WireGuard به‌صورت داخلی در سایه‌بان پشتیبانی می‌شود؛ کافی است فایل رایگان .conf را از پنل Proton دانلود و همین‌جا وارد کنید.',
    noteEn: 'WireGuard runs natively in Sayeban; download your free .conf from Proton and import it here.',
  },
  {
    id: 'usque',
    nameFa: 'Usque (پوشش‌داده‌شده با Aether)',
    nameEn: 'Usque (Covered by Aether)',
    repo: 'Diniboy1123/usque',
    protocol: 'MASQUE (HTTP/3)',
    authFa: 'ثبت‌نام رایگان WARP',
    authEn: 'Free WARP registration',
    status: 'reference',
    actionType: 'scroll',
    actionTarget: '#cl-aether-card',
    actionFa: 'استفاده از Aether',
    actionEn: 'Use Aether',
    noteFa: 'قابلیت اصلی Usque (تونل Cloudflare WARP روی MASQUE) هم‌اکنون داخل Aether در همین صفحه فعال است.',
    noteEn: 'Core Usque capability (WARP over MASQUE) is already covered by Aether on this page.',
  },
  {
    id: 'opera-proxy',
    nameFa: 'Opera Proxy (محدودیت پروتکل بسته)',
    nameEn: 'Opera Proxy (Closed Browser API)',
    repo: 'Opera proprietary API',
    protocol: 'HTTPS proxy (توکن‌های اختصاصی مرورگر)',
    authFa: 'بدون نیاز به اکانت (توکن چرخشی بسته)',
    authEn: 'No account (closed rotating browser tokens)',
    status: 'reference',
    actionType: 'external',
    actionUrl: 'https://www.opera.com/features/free-vpn',
    actionFa: 'سایت رسمی Opera',
    actionEn: 'Opera Site',
    noteFa: 'سرویس داخلی مرورگر اپرا از API و توکن‌های اختصاصی بسته استفاده می‌کند و اتصال غیررسمی آن پایدار یا ایمن نیست؛ بنابراین به‌صورت داخلی پیاده‌سازی نشده.',
    noteEn: 'Opera VPN relies on private rotating browser tokens; unofficial wrappers are unstable and therefore not bundled natively.',
  },
  {
    id: 'lantern',
    nameFa: 'Lantern (هسته اختصاصی مستقل)',
    nameEn: 'Lantern (Proprietary Standalone)',
    repo: 'getlantern/lantern',
    protocol: 'Proprietary / HTTPS (سهمیه محدود رایگان)',
    authFa: 'بدون نیاز به اکانت (محدودیت سرعت رایگان)',
    authEn: 'No account (throttled free tier)',
    status: 'reference',
    actionType: 'external',
    actionUrl: 'https://github.com/getlantern/lantern/releases',
    actionFa: 'دریافت نسخه مستقل',
    actionEn: 'Get Releases',
    noteFa: 'لنترن سرورهای خصوصی و پروتکل اختصاصی خودش را دارد و نمی‌توان بدون اجرای کلاینت رسمی‌اش آن را داخلی کرد.',
    noteEn: 'Lantern uses proprietary infrastructure and requires its standalone client; cannot be reimplemented natively without fake proxies.',
  },
];

const FIREFOX_VPN_LOCATIONS = [
  { code: 'auto', nameFa: 'بهترین کشور (انتخاب هوشمند خودکار)', nameEn: 'Best Location (Auto)', flag: '🌐' },
  { code: 'de', nameFa: 'آلمان', nameEn: 'Germany', flag: '🇩🇪' },
  { code: 'nl', nameFa: 'هلند', nameEn: 'Netherlands', flag: '🇳🇱' },
  { code: 'gb', nameFa: 'بریتانیا (انگلستان)', nameEn: 'United Kingdom', flag: '🇬🇧' },
  { code: 'us', nameFa: 'ایالات متحده آمریکا', nameEn: 'United States', flag: '🇺🇸' },
  { code: 'ca', nameFa: 'کانادا', nameEn: 'Canada', flag: '🇨🇦' },
  { code: 'fr', nameFa: 'فرانسه', nameEn: 'France', flag: '🇫🇷' },
  { code: 'ch', nameFa: 'سوئیس', nameEn: 'Switzerland', flag: '🇨🇭' },
  { code: 'se', nameFa: 'سوئد', nameEn: 'Sweden', flag: '🇸🇪' },
  { code: 'no', nameFa: 'نروژ', nameEn: 'Norway', flag: '🇳🇴' },
  { code: 'fi', nameFa: 'فنلاند', nameEn: 'Finland', flag: '🇫🇮' },
  { code: 'dk', nameFa: 'دانمارک', nameEn: 'Denmark', flag: '🇩🇰' },
  { code: 'at', nameFa: 'اتریش', nameEn: 'Austria', flag: '🇦🇹' },
  { code: 'be', nameFa: 'بلژیک', nameEn: 'Belgium', flag: '🇧🇪' },
  { code: 'it', nameFa: 'ایتالیا', nameEn: 'Italy', flag: '🇮🇹' },
  { code: 'es', nameFa: 'اسپانیا', nameEn: 'Spain', flag: '🇪🇸' },
  { code: 'pl', nameFa: 'لهستان', nameEn: 'Poland', flag: '🇵🇱' },
  { code: 'cz', nameFa: 'جمهوری چک', nameEn: 'Czech Republic', flag: '🇨🇿' },
  { code: 'ro', nameFa: 'رومانی', nameEn: 'Romania', flag: '🇷🇴' },
  { code: 'ie', nameFa: 'ایرلند', nameEn: 'Ireland', flag: '🇮🇪' },
  { code: 'sg', nameFa: 'سنگاپور', nameEn: 'Singapore', flag: '🇸🇬' },
  { code: 'jp', nameFa: 'ژاپن', nameEn: 'Japan', flag: '🇯🇵' },
  { code: 'au', nameFa: 'استرالیا', nameEn: 'Australia', flag: '🇦🇺' },
];

const COUNTRY_FLAGS_MAP = new Map(FIREFOX_VPN_LOCATIONS.map((c) => [c.code.toLowerCase(), c]));

const SAFE_PORT = (v, fallback) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1024 || n > 65535) {
    if (v === undefined || v === null || v === '') return fallback;
    throw new Error(`پورت نامعتبر (${v})؛ باید بین 1024 تا 65535 باشد.`);
  }
  return n;
};

const SAFE_TEAM_RE = /^[A-Za-z0-9._-]{0,64}$/;
const SAFE_HOSTPORT_RE = /^[A-Za-z0-9.\-:\[\]\/@_]{0,200}$/;

function normalizeAetherSettings(input = {}, current = DEFAULT_AETHER_SETTINGS) {
  const base = { ...DEFAULT_AETHER_SETTINGS, ...(current || {}) };
  const transport = input.transport !== undefined ? String(input.transport).trim().toLowerCase() : base.transport;
  if (!AETHER_TRANSPORTS.includes(transport)) {
    throw new Error(`پروتکل نامعتبر برای Aether: ${transport}`);
  }
  const scanMode = input.scanMode !== undefined ? String(input.scanMode).trim().toLowerCase() : base.scanMode;
  if (!AETHER_SCAN_MODES.includes(scanMode)) {
    throw new Error(`حالت اسکن نامعتبر برای Aether: ${scanMode}`);
  }
  const team = input.team !== undefined ? String(input.team || '').trim() : String(base.team || '');
  if (!SAFE_TEAM_RE.test(team)) {
    throw new Error('نام تیم Zero Trust فقط می‌تواند شامل حروف انگلیسی، عدد، نقطه، خط تیره و زیرخط باشد.');
  }
  const handshakeVia = input.handshakeVia !== undefined ? String(input.handshakeVia || '').trim() : String(base.handshakeVia || '');
  if (!SAFE_HOSTPORT_RE.test(handshakeVia)) {
    throw new Error('آدرس handshake-via شامل کاراکتر غیرمجاز است.');
  }
  return {
    enabled: input.enabled !== undefined ? Boolean(input.enabled) : Boolean(base.enabled),
    transport,
    scanMode,
    port: SAFE_PORT(input.port !== undefined ? input.port : base.port, DEFAULT_AETHER_SETTINGS.port),
    noize: input.noize !== undefined ? Boolean(input.noize) : Boolean(base.noize),
    torInside: input.torInside !== undefined ? Boolean(input.torInside) : Boolean(base.torInside),
    team,
    handshakeVia,
    autoAddNode: input.autoAddNode !== undefined ? Boolean(input.autoAddNode) : Boolean(base.autoAddNode),
  };
}

function normalizeFirefoxVpnSettings(input = {}, current = DEFAULT_FIREFOX_VPN_SETTINGS) {
  const base = { ...DEFAULT_FIREFOX_VPN_SETTINGS, ...(current || {}) };
  const proxyPort = SAFE_PORT(input.proxyPort !== undefined ? input.proxyPort : base.proxyPort, DEFAULT_FIREFOX_VPN_SETTINGS.proxyPort);
  const dashboardPort = SAFE_PORT(input.dashboardPort !== undefined ? input.dashboardPort : base.dashboardPort, DEFAULT_FIREFOX_VPN_SETTINGS.dashboardPort);
  if (proxyPort === dashboardPort) {
    throw new Error('پورت پروکسی SOCKS5 و پورت داشبورد وب نمی‌توانند یکسان باشند.');
  }
  const rawRot = input.rotateQuotaPercent !== undefined ? Number(input.rotateQuotaPercent) : Number(base.rotateQuotaPercent);
  if (!Number.isFinite(rawRot) || rawRot < 50 || rawRot > 99) {
    throw new Error('آستانه چرخش خودکار اکانت باید بین ۵۰ تا ۹۹ درصد باشد.');
  }
  const pref = input.preferredLocation !== undefined ? String(input.preferredLocation || 'auto').trim() : String(base.preferredLocation || 'auto');
  if (!/^[A-Za-z0-9._-]{1,32}$/.test(pref)) {
    throw new Error('کد منطقه نامعتبر است.');
  }
  return {
    enabled: input.enabled !== undefined ? Boolean(input.enabled) : Boolean(base.enabled),
    proxyPort,
    dashboardPort,
    rotateQuotaPercent: Math.round(rawRot),
    preferredLocation: pref,
    autoAddNode: input.autoAddNode !== undefined ? Boolean(input.autoAddNode) : Boolean(base.autoAddNode),
  };
}

function buildAetherArgs(rawSettings = {}) {
  const cfg = normalizeAetherSettings(rawSettings, DEFAULT_AETHER_SETTINGS);
  const args = [];
  if (cfg.transport === 'wg') args.push('--wg');
  else if (cfg.transport === 'gool') args.push('--gool');
  else args.push('--masque');
  args.push('--scan', cfg.scanMode);
  args.push('--bind', `127.0.0.1:${cfg.port}`);
  if (cfg.noize) args.push('--noize');
  if (cfg.torInside) args.push('--tor');
  if (cfg.team) args.push('--team', cfg.team);
  if (cfg.handshakeVia) args.push('--handshake-via', cfg.handshakeVia);
  return args;
}

function buildFirefoxVpnArgs(_rawSettings = {}) {
  // arman-vpn-core manages its own dashboard (127.0.0.1:10820) and proxy (127.0.0.1:10810)
  // via user-data/config.json; launching headless without -tray avoids duplicate tray icons inside Sayeban.
  return [];
}

function probeLocalPort(port, host = '127.0.0.1', timeoutMs = 450) {
  return new Promise((resolve) => {
    const p = Number(port);
    if (!Number.isInteger(p) || p < 1 || p > 65535) return resolve(false);
    const sock = net.createConnection({ host, port: p });
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      try { sock.destroy(); } catch {}
      resolve(ok);
    };
    sock.setTimeout(timeoutMs);
    sock.once('connect', () => finish(true));
    sock.once('timeout', () => finish(false));
    sock.once('error', () => finish(false));
  });
}

const BINARY_ALIAS_BASES = {
  'arman-vpn': ['arman-vpn-core', 'arman-vpn', 'arman_vpn_core', 'arman-vpn-client', 'firefox-vpn'],
  aether: ['aether', 'aether-core', 'aether-cli'],
};

function probeBinary(id, binBase, options = {}) {
  const customRDir = options && options.resourcesDir ? String(options.resourcesDir) : '';
  const bases = Array.from(new Set([binBase, ...(BINARY_ALIAS_BASES[id] || [])].filter(Boolean)));
  const ext = process.platform === 'win32' ? '.exe' : '';
  const pKey = platformKey();
  const rDirs = Array.from(new Set([customRDir, defaultResourcesDir()].filter(Boolean)));

  let binPath = '';
  for (const rDir of rDirs) {
    for (const base of bases) {
      const candidate = sidecarBinaryPath(base, rDir);
      if (candidate && fs.existsSync(candidate)) {
        try { if (fs.statSync(candidate).isFile()) { binPath = candidate; break; } } catch {}
      }
      const fileName = base.toLowerCase().endsWith('.exe') ? base : `${base}${ext}`;
      const extraCandidates = [
        path.join(rDir, 'cores', id, fileName),
        path.join(rDir, 'cores', base, fileName),
        path.join(rDir, 'bin', pKey, id, fileName),
        path.join(rDir, 'bin', pKey, base, fileName),
        path.join(rDir, 'bin', pKey, fileName),
        path.join(rDir, 'bin', fileName),
      ];
      for (const c of extraCandidates) {
        try {
          if (fs.existsSync(c) && fs.statSync(c).isFile()) { binPath = c; break; }
        } catch {}
      }
      if (binPath) break;
    }
    if (!binPath && (id === 'arman-vpn' || id === 'aether')) {
      const scanDirs = [
        path.join(rDir, 'bin', pKey),
        path.join(rDir, 'bin'),
        path.join(rDir, 'cores', id),
      ];
      const matchRe = id === 'arman-vpn' ? /arman[-_]?vpn/i : /^aether([-_](core|cli|linux|win|darwin))?/i;
      for (const dir of scanDirs) {
        try {
          if (!fs.existsSync(dir)) continue;
          for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
            if (!e.isFile()) continue;
            if (!matchRe.test(e.name)) continue;
            if (/\.(version|bak|json|md|txt|sh|zip|gz|xz|tmp|sha256|dll|so|dylib|png|svg)$/i.test(e.name)) continue;
            binPath = path.join(dir, e.name);
            break;
          }
        } catch {}
        if (binPath) break;
      }
    }
    if (binPath) break;
  }

  const exists = Boolean(binPath && fs.existsSync(binPath));
  let version = '';
  let sizeBytes = 0;
  if (exists) {
    try { sizeBytes = fs.statSync(binPath).size; } catch {}
    try {
      const det = detectBinaryVersion(id, binPath);
      version = det && det.version ? String(det.version) : '';
    } catch {}
    if (!version && fs.existsSync(`${binPath}.version`)) {
      try { version = fs.readFileSync(`${binPath}.version`, 'utf8').trim(); } catch {}
    }
    if (!version) {
      try { version = `installed (${fs.statSync(binPath).mtime.toISOString().slice(0, 10)})`; } catch {}
    }
  }
  return { installed: exists, binaryPath: exists ? binPath : '', sizeBytes, version };
}

async function fetchJsonShort(url, { timeoutMs = 900 } = {}) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

async function probeFirefoxDashboard(dashboardPort) {
  const base = `http://127.0.0.1:${dashboardPort}`;
  const info = { reachable: false, accounts: [], hasAccount: null, currentLocation: '', connected: null };
  for (const ep of ['/api/status', '/api/state']) {
    try {
      const data = await fetchJsonShort(`${base}${ep}`, { timeoutMs: 550 });
      info.reachable = true;
      if (data && typeof data === 'object') {
        if (Array.isArray(data.accounts)) {
          info.accounts = data.accounts.slice(0, 20);
          info.hasAccount = data.accounts.length > 0;
        } else if (typeof data.hasAccount === 'boolean') {
          info.hasAccount = data.hasAccount;
        } else if (typeof data.accountsCount === 'number') {
          info.hasAccount = data.accountsCount > 0;
        }
        if (data.location || data.country || data.selectedLocation) {
          info.currentLocation = String(data.location || data.country || data.selectedLocation);
        }
        if (typeof data.connected === 'boolean') info.connected = data.connected;
      }
      break;
    } catch {}
  }
  if (!info.accounts.length) {
    try {
      const acc = await fetchJsonShort(`${base}/api/accounts`, { timeoutMs: 500 });
      const list = Array.isArray(acc) ? acc : (Array.isArray(acc && acc.accounts) ? acc.accounts : []);
      info.reachable = true;
      info.accounts = list.slice(0, 20);
      info.hasAccount = list.length > 0;
    } catch {}
  }
  return info;
}

async function fetchFirefoxLocations({ dashboardPort = 10820, tryRemote = true } = {}) {
  const base = `http://127.0.0.1:${dashboardPort}`;
  for (const ep of ['/api/servers', '/api/locations', '/api/countries']) {
    try {
      const raw = await fetchJsonShort(`${base}${ep}`, { timeoutMs: 650 });
      const list = Array.isArray(raw) ? raw : (Array.isArray(raw && raw.servers) ? raw.servers : (Array.isArray(raw && raw.locations) ? raw.locations : (Array.isArray(raw && raw.countries) ? raw.countries : [])));
      if (list.length) {
        const mapped = [{ ...FIREFOX_VPN_LOCATIONS[0] }];
        const seen = new Set(['auto']);
        for (const item of list) {
          const code = String(item.code || item.country_code || item.countryCode || item.id || '').trim().toLowerCase();
          if (!code || seen.has(code)) continue;
          seen.add(code);
          const known = COUNTRY_FLAGS_MAP.get(code);
          mapped.push({
            code,
            nameFa: known ? known.nameFa : String(item.name || item.country || code.toUpperCase()),
            nameEn: String(item.name || item.country || (known ? known.nameEn : code.toUpperCase())),
            flag: known ? known.flag : '🏳️',
            latencyMs: Number.isFinite(Number(item.latencyMs || item.ping || item.delay)) ? Number(item.latencyMs || item.ping || item.delay) : null,
          });
        }
        if (mapped.length > 1) return { ok: true, source: 'arman-local', locations: mapped };
      }
    } catch {}
  }
  if (tryRemote) {
    try {
      const remote = await fetchJsonShort('https://firefox.settings.services.mozilla.com/v1/buckets/main/collections/vpn-serverlist/records', { timeoutMs: 3200 });
      const recs = Array.isArray(remote && remote.data) ? remote.data : [];
      if (recs.length) {
        const mapped = [{ ...FIREFOX_VPN_LOCATIONS[0] }];
        const seen = new Set(['auto']);
        for (const r of recs) {
          const code = String(r.code || '').trim().toLowerCase();
          if (!code || seen.has(code)) continue;
          seen.add(code);
          const known = COUNTRY_FLAGS_MAP.get(code);
          mapped.push({
            code,
            nameFa: known ? known.nameFa : String(r.name || code.toUpperCase()),
            nameEn: String(r.name || (known ? known.nameEn : code.toUpperCase())),
            flag: known ? known.flag : '🏳️',
            citiesCount: Array.isArray(r.cities) ? r.cities.length : 0,
          });
        }
        if (mapped.length > 1) return { ok: true, source: 'mozilla-live', locations: mapped };
      }
    } catch {}
  }
  return { ok: true, source: 'builtin-catalog', locations: FIREFOX_VPN_LOCATIONS };
}

async function selectFirefoxLocationOnCore(dashboardPort, locationCode) {
  const base = `http://127.0.0.1:${dashboardPort}`;
  const loc = String(locationCode || 'auto').trim().toLowerCase();
  const attempts = [
    { url: `${base}/api/connect`, body: { location: loc, country: loc, auto: loc === 'auto' } },
    { url: `${base}/api/location`, body: { location: loc, country: loc } },
    { url: `${base}/api/select`, body: { location: loc, country: loc } },
  ];
  for (const a of attempts) {
    try {
      const res = await fetch(a.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(a.body),
        signal: AbortSignal.timeout(800),
      });
      if (res.ok) return { synced: true, endpoint: a.url };
    } catch {}
  }
  return { synced: false, endpoint: '' };
}

function upsertLocalSocksNode(store, { id, name, port, tag = '' }) {
  const p = SAFE_PORT(port, 1080);
  const node = buildNodeFromEditor({
    id,
    name,
    protocol: 'socks',
    host: '127.0.0.1',
    port: p,
    tag: tag || id,
  });
  store.update((st) => {
    st.nodes = Array.isArray(st.nodes) ? st.nodes : [];
    const idx = st.nodes.findIndex((n) => n && n.id === id);
    if (idx >= 0) st.nodes[idx] = { ...st.nodes[idx], ...node, updatedAt: Date.now() };
    else st.nodes.unshift({ ...node, addedAt: Date.now() });
  });
  store.save();
  return node;
}

class ConfiglessVpnManager {
  constructor({ supervisor = null, spawnFn = spawn, resourcesDir = '' } = {}) {
    this.supervisor = supervisor;
    this.spawnFn = spawnFn;
    this.resourcesDir = resourcesDir || '';
    this.procs = { aether: null, firefox: null };
    this.state = {
      aether: { status: 'stopped', pid: null, port: DEFAULT_AETHER_SETTINGS.port, startedAt: null, lastError: '', logs: [] },
      firefox: { status: 'stopped', pid: null, proxyPort: DEFAULT_FIREFOX_VPN_SETTINGS.proxyPort, dashboardPort: DEFAULT_FIREFOX_VPN_SETTINGS.dashboardPort, startedAt: null, lastError: '', logs: [] },
    };
  }

  _pushLog(key, line) {
    const rec = this.state[key];
    if (!rec) return;
    const clean = String(line || '').trim();
    if (!clean) return;
    rec.logs.push(`[${new Date().toISOString().slice(11, 19)}] ${clean.slice(0, 300)}`);
    if (rec.logs.length > 80) rec.logs.splice(0, rec.logs.length - 80);
  }

  _spawnManaged(key, label, binPath, args, meta = {}) {
    if (this.procs[key]) {
      return { ok: true, alreadyRunning: true, ...this.state[key] };
    }
    const rec = this.state[key];
    rec.status = 'starting';
    rec.lastError = '';
    rec.logs = [];
    Object.assign(rec, meta);
    const child = this.spawnFn(binPath, args, {
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    this.procs[key] = child;
    rec.pid = child && child.pid ? child.pid : null;
    rec.startedAt = Date.now();
    rec.status = 'running';
    if (this.supervisor && typeof this.supervisor.attachExternal === 'function' && child && child.pid) {
      try { this.supervisor.attachExternal(`configless-${key}`, child, { label }); } catch {}
    }
    if (child && child.stdout) {
      child.stdout.on('data', (chunk) => {
        for (const l of String(chunk).split(/\r?\n/)) this._pushLog(key, l);
      });
    }
    if (child && child.stderr) {
      child.stderr.on('data', (chunk) => {
        for (const l of String(chunk).split(/\r?\n/)) this._pushLog(key, l);
      });
    }
    if (child && typeof child.on === 'function') {
      child.on('error', (err) => {
        rec.lastError = err.message;
        rec.status = 'error';
        this.procs[key] = null;
        rec.pid = null;
      });
      child.on('exit', (code, signal) => {
        this._pushLog(key, `exited (code=${code}, signal=${signal || 'none'})`);
        this.procs[key] = null;
        rec.pid = null;
        if (rec.status !== 'stopping') {
          rec.status = code === 0 ? 'stopped' : 'error';
          if (code && code !== 0 && !rec.lastError) rec.lastError = `Process exited with code ${code}`;
        } else {
          rec.status = 'stopped';
        }
      });
    }
    return { ok: true, ...rec };
  }

  startAether(settings = {}) {
    const bin = probeBinary('aether', 'aether', { resourcesDir: this.resourcesDir });
    if (!bin.installed) {
      throw new Error('باینری Aether نصب نشده است؛ ابتدا از دکمه «دانلود و نصب» استفاده کنید.');
    }
    const cfg = normalizeAetherSettings(settings, DEFAULT_AETHER_SETTINGS);
    const args = buildAetherArgs(cfg);
    return this._spawnManaged('aether', 'Aether (MASQUE/WARP)', bin.binaryPath, args, { port: cfg.port });
  }

  stopAether() {
    return this._stop('aether');
  }

  startFirefox(settings = {}) {
    const bin = probeBinary('arman-vpn', 'arman-vpn-core', { resourcesDir: this.resourcesDir });
    if (!bin.installed) {
      throw new Error('باینری Arman VPN (Firefox VPN) نصب نشده است؛ ابتدا از دکمه «دانلود و نصب» استفاده کنید.');
    }
    const cfg = normalizeFirefoxVpnSettings(settings, DEFAULT_FIREFOX_VPN_SETTINGS);
    const args = buildFirefoxVpnArgs(cfg);
    return this._spawnManaged('firefox', 'Arman VPN Core (Firefox VPN)', bin.binaryPath, args, {
      proxyPort: cfg.proxyPort,
      dashboardPort: cfg.dashboardPort,
    });
  }

  stopFirefox() {
    return this._stop('firefox');
  }

  _stop(key) {
    const child = this.procs[key];
    const rec = this.state[key];
    if (!child) {
      rec.status = 'stopped';
      rec.pid = null;
      return { ok: true, status: 'stopped' };
    }
    rec.status = 'stopping';
    try { child.kill('SIGTERM'); } catch {}
    this.procs[key] = null;
    rec.pid = null;
    rec.status = 'stopped';
    return { ok: true, status: 'stopped' };
  }

  stopAll() {
    this._stop('aether');
    this._stop('firefox');
  }

  async getStatus(storeSettings = {}) {
    const aetherCfg = normalizeAetherSettings(storeSettings.aether || {}, DEFAULT_AETHER_SETTINGS);
    const firefoxCfg = normalizeFirefoxVpnSettings(storeSettings.firefoxVpn || {}, DEFAULT_FIREFOX_VPN_SETTINGS);
    const aetherBin = probeBinary('aether', 'aether', { resourcesDir: this.resourcesDir });
    const firefoxBin = probeBinary('arman-vpn', 'arman-vpn-core', { resourcesDir: this.resourcesDir });
    const [aetherPortOpen, ffProxyOpen, ffDashOpen] = await Promise.all([
      probeLocalPort(aetherCfg.port),
      probeLocalPort(firefoxCfg.proxyPort),
      probeLocalPort(firefoxCfg.dashboardPort),
    ]);
    const ffDashInfo = ffDashOpen
      ? await probeFirefoxDashboard(firefoxCfg.dashboardPort)
      : { reachable: false, accounts: [], hasAccount: null, currentLocation: '', connected: null };
    return {
      ok: true,
      aether: {
        id: 'aether',
        repo: 'CluvexStudio/Aether',
        guiRepo: 'MatinSenPai/Aether-GUI',
        settings: aetherCfg,
        binary: aetherBin,
        runtime: { ...this.state.aether, portOpen: aetherPortOpen },
        transports: AETHER_TRANSPORTS,
        scanModes: AETHER_SCAN_MODES,
      },
      firefoxVpn: {
        id: 'arman-vpn',
        repo: 'armanlife/arman-vpn-client',
        settings: firefoxCfg,
        binary: firefoxBin,
        locations: FIREFOX_VPN_LOCATIONS,
        dashboardInfo: ffDashInfo,
        runtime: {
          ...this.state.firefox,
          proxyPortOpen: ffProxyOpen,
          dashboardPortOpen: ffDashOpen,
          dashboardUrl: `http://127.0.0.1:${firefoxCfg.dashboardPort}/app/`,
        },
      },
      alternatives: OTHER_CONFIGLESS_ALTERNATIVES,
    };
  }
}

async function addFirefoxAccountOnCore(dashboardPort, payload = {}) {
  const base = `http://127.0.0.1:${SAFE_PORT(dashboardPort, 10820)}`;
  const body = {};
  const email = String(payload.email || '').trim().slice(0, 160);
  const password = String(payload.password || '').slice(0, 256);
  const sessionToken = String(payload.sessionToken || payload.token || '').trim().slice(0, 4096);
  const code = String(payload.code || payload.totp || '').trim().slice(0, 32);
  const captchaToken = String(payload.captchaToken || '').trim().slice(0, 4096);
  const displayName = String(payload.displayName || '').trim().slice(0, 64);

  if (sessionToken) {
    body.token = sessionToken;
    body.sessionToken = sessionToken;
    if (displayName) body.name = displayName;
  } else if (email && password) {
    body.email = email;
    body.password = password;
    if (code) { body.code = code; body.totp = code; }
    if (captchaToken) { body.captcha = captchaToken; body.captchaToken = captchaToken; }
  } else {
    throw new Error('ایمیل و رمز عبور اکانت فایرفاکس یا توکن نشست (Session Token) الزامی است.');
  }

  const attempts = sessionToken
    ? [`${base}/api/accounts/import`, `${base}/api/accounts`, `${base}/api/login`]
    : [`${base}/api/accounts/login`, `${base}/api/login`, `${base}/api/auth/login`, `${base}/api/accounts`];

  let lastStatus = 0;
  let lastData = null;
  let reached = false;
  for (const url of attempts) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(12000),
      });
      reached = true;
      lastStatus = res.status;
      lastData = await res.json().catch(() => ({}));
      if (res.ok) {
        return { ok: true, endpoint: url, data: lastData };
      }
      if (res.status === 401 || res.status === 403 || res.status === 422 || res.status === 400) {
        const msg = String((lastData && (lastData.error || lastData.message)) || '');
        const needsTwoFactor = Boolean(lastData && (lastData.needsTwoFactor || lastData.totpRequired || /2fa|totp|verification code|کد تایید/i.test(msg)));
        const needsCaptcha = Boolean(lastData && (lastData.needsCaptcha || lastData.captchaRequired || /captcha|کپچا/i.test(msg)));
        if (needsTwoFactor || needsCaptcha || msg) {
          return {
            ok: false,
            status: res.status,
            error: msg || `خطای احراز هویت از هسته محلی (HTTP ${res.status})`,
            needsTwoFactor,
            needsCaptcha,
            captchaSiteKey: (lastData && lastData.captchaSiteKey) || '',
          };
        }
      }
    } catch {}
  }

  if (!reached) {
    return {
      ok: false,
      coreOffline: true,
      error: 'هسته محلی Firefox VPN در حال اجرا نیست. ابتدا از همین مودال دکمه «نصب / راه‌اندازی هسته» را بزنید.',
    };
  }
  return {
    ok: false,
    status: lastStatus || 502,
    error: String((lastData && (lastData.error || lastData.message)) || 'افزودن اکانت از طریق هسته محلی انجام نشد.'),
  };
}

async function removeFirefoxAccountOnCore(dashboardPort, accountId) {
  const id = String(accountId || '').trim();
  if (!id || !/^[A-Za-z0-9._:@-]{1,128}$/.test(id)) {
    throw new Error('شناسه اکانت نامعتبر است.');
  }
  const base = `http://127.0.0.1:${SAFE_PORT(dashboardPort, 10820)}`;
  const attempts = [
    { url: `${base}/api/accounts/${encodeURIComponent(id)}`, method: 'DELETE' },
    { url: `${base}/api/accounts/delete`, method: 'POST', body: { id } },
    { url: `${base}/api/accounts/remove`, method: 'POST', body: { id } },
  ];
  for (const a of attempts) {
    try {
      const res = await fetch(a.url, {
        method: a.method,
        headers: a.body ? { 'Content-Type': 'application/json' } : undefined,
        body: a.body ? JSON.stringify(a.body) : undefined,
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) return { ok: true, id };
    } catch {}
  }
  return { ok: false, error: 'حذف اکانت از هسته محلی انجام نشد (ممکن است هسته در حال اجرا نباشد).' };
}

function splitRiseupCertAndKey(rawBundle) {
  const text = String(rawBundle || '');
  const keyMatch = text.match(/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]+?-----END [A-Z0-9 ]*PRIVATE KEY-----/);
  const certMatch = text.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/);
  return {
    key: keyMatch ? keyMatch[0].trim() : '',
    cert: certMatch ? certMatch[0].trim() : '',
  };
}

function buildRiseupOvpnProfiles({ eip, certBundle, caPem, maxNodes = 8 } = {}) {
  if (!eip || typeof eip !== 'object' || !Array.isArray(eip.gateways)) {
    throw new Error('پاسخ API رسمی RiseupVPN نامعتبر است.');
  }
  const { cert, key } = splitRiseupCertAndKey(certBundle);
  const ca = String(caPem || '').trim();
  if (!cert || !key || !ca.includes('BEGIN CERTIFICATE')) {
    throw new Error('دریافت گواهی ناشناس OpenVPN از RiseupVPN ناموفق بود.');
  }

  const ovpnCfg = eip.openvpn_configuration || {};
  const locations = eip.locations || {};
  const safeDirectives = ['client', 'nobind', 'persist-key', 'persist-tun', 'remote-cert-tls server'];
  const dev = String(ovpnCfg.dev || 'tun').replace(/[^a-z0-9]/gi, '') || 'tun';
  safeDirectives.push(`dev ${dev}`);
  for (const k of ['auth', 'cipher', 'data-ciphers', 'tls-cipher', 'tls-version-min', 'key-direction']) {
    const val = ovpnCfg[k];
    if (!val) continue;
    const cleanVal = String(val).replace(/[\r\n;]/g, '').trim();
    if (/^[A-Za-z0-9:._+\-\s]+$/.test(cleanVal)) {
      safeDirectives.push(`${k} ${cleanVal}`);
    }
  }
  if (ovpnCfg.keepalive && /^\d+\s+\d+$/.test(String(ovpnCfg.keepalive).trim())) {
    safeDirectives.push(`keepalive ${String(ovpnCfg.keepalive).trim()}`);
  }
  safeDirectives.push('verb 3');

  const safeIpRe = /^(?:\d{1,3}\.){3}\d{1,3}$|^[A-Za-z0-9.-]{3,120}$/;
  const out = [];
  const seenHosts = new Set();
  const limit = Math.max(1, Math.min(20, Number(maxNodes) || 8));

  for (const gw of eip.gateways) {
    if (out.length >= limit) break;
    const ip = String(gw && gw.ip_address || '').trim();
    if (!ip || !safeIpRe.test(ip) || seenHosts.has(ip)) continue;
    const transports = (gw && gw.capabilities && Array.isArray(gw.capabilities.transport)) ? gw.capabilities.transport : [];
    const ovpnTr = transports.find((t) => t && t.type === 'openvpn' && Array.isArray(t.ports) && t.ports.length);
    if (!ovpnTr) continue;
    const protos = Array.isArray(ovpnTr.protocols) && ovpnTr.protocols.length ? ovpnTr.protocols : ['tcp', 'udp'];
    const proto = protos.includes('tcp') ? 'tcp' : 'udp';
    const portNum = Number(ovpnTr.ports.includes('1194') ? '1194' : ovpnTr.ports[0]);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) continue;

    seenHosts.add(ip);
    const locKey = String(gw.location || '').trim();
    const locMeta = locations[locKey] || {};
    const cc = String(locMeta.country_code || '').trim().toUpperCase();
    const locName = String(locMeta.name || locKey || ip).trim();
    const hostLabel = String(gw.host || ip).split('.')[0] || ip;
    const id = `riseup-${hostLabel.toLowerCase().replace(/[^a-z0-9_-]/g, '')}-${portNum}`;
    const name = `RiseupVPN · ${locName}${cc ? ` (${cc})` : ''} · ${proto.toUpperCase()}:${portNum}`;

    const ovpnConfig = [
      ...safeDirectives,
      `proto ${proto}`,
      `remote ${ip} ${portNum}`,
      '<ca>',
      ca,
      '</ca>',
      '<cert>',
      cert,
      '</cert>',
      '<key>',
      key,
      '</key>',
      '',
    ].join('\n');

    out.push({
      id,
      name,
      protocol: 'openvpn',
      host: ip,
      port: portNum,
      country: cc || '',
      ovpnConfig,
      tags: ['riseupvpn', 'openvpn', 'configless'],
    });
  }

  return out;
}

async function fetchRiseupVpnNodes({ timeoutMs = 9000, maxNodes = 8, fetchFn = fetch } = {}) {
  const [eipRes, certRes, caRes] = await Promise.all([
    fetchFn('https://api.black.riseup.net/3/config/eip-service.json', { signal: AbortSignal.timeout(timeoutMs) }),
    fetchFn('https://api.black.riseup.net/3/cert', { signal: AbortSignal.timeout(timeoutMs) }),
    fetchFn('https://black.riseup.net/ca.crt', { signal: AbortSignal.timeout(timeoutMs) }),
  ]);
  if (!eipRes.ok) throw new Error(`دریافت لیست سرورهای RiseupVPN ناموفق بود (HTTP ${eipRes.status}).`);
  if (!certRes.ok) throw new Error(`دریافت گواهی ناشناس RiseupVPN ناموفق بود (HTTP ${certRes.status}).`);
  if (!caRes.ok) throw new Error(`دریافت CA رسمی RiseupVPN ناموفق بود (HTTP ${caRes.status}).`);

  const [eip, certBundle, caPem] = await Promise.all([
    eipRes.json(),
    certRes.text(),
    caRes.text(),
  ]);
  const profiles = buildRiseupOvpnProfiles({ eip, certBundle, caPem, maxNodes });
  if (!profiles.length) {
    throw new Error('هیچ سرور OpenVPN فعالی در پاسخ RiseupVPN پیدا نشد.');
  }
  return {
    ok: true,
    profiles,
    totalGateways: Array.isArray(eip.gateways) ? eip.gateways.length : profiles.length,
    locations: Object.values(eip.locations || {}).map((l) => ({
      name: String((l && l.name) || ''),
      countryCode: String((l && l.country_code) || '').toUpperCase(),
    })).filter((l) => l.name),
  };
}

module.exports = {
  AETHER_TRANSPORTS,
  AETHER_SCAN_MODES,
  DEFAULT_AETHER_SETTINGS,
  DEFAULT_FIREFOX_VPN_SETTINGS,
  OTHER_CONFIGLESS_ALTERNATIVES,
  FIREFOX_VPN_LOCATIONS,
  normalizeAetherSettings,
  normalizeFirefoxVpnSettings,
  buildAetherArgs,
  buildFirefoxVpnArgs,
  probeLocalPort,
  probeBinary,
  probeFirefoxDashboard,
  fetchFirefoxLocations,
  selectFirefoxLocationOnCore,
  addFirefoxAccountOnCore,
  removeFirefoxAccountOnCore,
  splitRiseupCertAndKey,
  buildRiseupOvpnProfiles,
  fetchRiseupVpnNodes,
  upsertLocalSocksNode,
  ConfiglessVpnManager,
};
