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
  accountLabels: {},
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
  const rawLabels = (input.accountLabels !== undefined && input.accountLabels && typeof input.accountLabels === 'object' && !Array.isArray(input.accountLabels))
    ? input.accountLabels
    : ((base.accountLabels && typeof base.accountLabels === 'object' && !Array.isArray(base.accountLabels)) ? base.accountLabels : {});
  const accountLabels = {};
  for (const [k, v] of Object.entries(rawLabels).slice(0, 50)) {
    const key = String(k || '').trim();
    const val = String(v || '').trim().slice(0, 64);
    if (key && /^[A-Za-z0-9._:@-]{1,128}$/.test(key) && val) {
      accountLabels[key] = val;
    }
  }
  return {
    enabled: input.enabled !== undefined ? Boolean(input.enabled) : Boolean(base.enabled),
    proxyPort,
    dashboardPort,
    rotateQuotaPercent: Math.round(rawRot),
    preferredLocation: pref,
    autoAddNode: input.autoAddNode !== undefined ? Boolean(input.autoAddNode) : Boolean(base.autoAddNode),
    accountLabels,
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

function buildFirefoxVpnArgs(rawSettings = {}, { dataDir = '' } = {}) {
  // arman-vpn-core uses -plain (log lines instead of terminal UI) and -data-dir to keep
  // config.json, accounts, and local-api.token inside a known folder managed by Sayeban.
  void rawSettings;
  const args = ['-plain'];
  if (dataDir) args.push('-data-dir', String(dataDir));
  return args;
}

function isInsideDir(targetPath, rootDir) {
  const root = path.resolve(rootDir);
  const target = path.resolve(targetPath);
  return target === root || target.startsWith(root + path.sep);
}

function resolveFirefoxDataDirs(resourcesDir = '') {
  const dirs = [];
  const pKey = platformKey();
  const explicit = Boolean(resourcesDir && String(resourcesDir).trim());
  const roots = explicit ? [String(resourcesDir).trim()] : [defaultResourcesDir()];
  const bin = probeBinary('arman-vpn', 'arman-vpn-core', { resourcesDir });
  if (bin.installed && bin.binaryPath) {
    const binDataDir = path.join(path.dirname(bin.binaryPath), 'user-data');
    if (!explicit || isInsideDir(binDataDir, roots[0])) {
      dirs.push(binDataDir);
    }
  }
  for (const r of roots) {
    dirs.push(path.join(r, 'bin', pKey, 'user-data'));
    dirs.push(path.join(r, 'cores', 'arman-vpn', 'user-data'));
    dirs.push(path.join(r, 'bin', 'user-data'));
  }
  return Array.from(new Set(dirs.filter(Boolean)));
}

function readFirefoxLocalToken(resourcesDir = '') {
  for (const dir of resolveFirefoxDataDirs(resourcesDir)) {
    const tokenPath = path.join(dir, 'local-api.token');
    try {
      if (fs.existsSync(tokenPath) && fs.statSync(tokenPath).isFile()) {
        const tok = fs.readFileSync(tokenPath, 'utf8').trim();
        if (tok && tok.length >= 16) return tok;
      }
    } catch {}
  }
  return '';
}

function getFirefoxDataDir(resourcesDir = '') {
  const explicit = Boolean(resourcesDir && String(resourcesDir).trim());
  const bin = probeBinary('arman-vpn', 'arman-vpn-core', { resourcesDir });
  if (bin.installed && bin.binaryPath) {
    const binDataDir = path.join(path.dirname(bin.binaryPath), 'user-data');
    if (!explicit || isInsideDir(binDataDir, String(resourcesDir).trim())) {
      return binDataDir;
    }
  }
  const existing = resolveFirefoxDataDirs(resourcesDir).find((d) => {
    try { return fs.existsSync(d); } catch { return false; }
  });
  return existing || path.join(explicit ? String(resourcesDir).trim() : defaultResourcesDir(), 'bin', platformKey(), 'user-data');
}

function mapLocationToArmanCountry(locationCode) {
  const loc = String(locationCode || 'auto').trim().toLowerCase();
  if (!loc || loc === 'auto' || loc === 'recommended') return '';
  if (loc === 'fastest') return 'fastest';
  return loc.toUpperCase();
}

function syncFirefoxCoreConfig(settings = {}, { resourcesDir = '' } = {}) {
  const cfg = normalizeFirefoxVpnSettings(settings, DEFAULT_FIREFOX_VPN_SETTINGS);
  const dataDir = getFirefoxDataDir(resourcesDir);
  const cfgPath = path.join(dataDir, 'config.json');
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    let existing = {};
    if (fs.existsSync(cfgPath)) {
      try { existing = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) || {}; } catch { existing = {}; }
    }
    const next = {
      ...existing,
      version: Number(existing.version) >= 2 ? Number(existing.version) : 2,
      proxy: {
        ...(existing.proxy && typeof existing.proxy === 'object' ? existing.proxy : {}),
        listen: `127.0.0.1:${cfg.proxyPort}`,
        country: mapLocationToArmanCountry(cfg.preferredLocation),
      },
      dashboard: {
        ...(existing.dashboard && typeof existing.dashboard === 'object' ? existing.dashboard : {}),
        enabled: true,
        listen: `127.0.0.1:${cfg.dashboardPort}`,
      },
      accounts: {
        ...(existing.accounts && typeof existing.accounts === 'object' ? existing.accounts : {}),
        switch_threshold_percent: cfg.rotateQuotaPercent,
      },
    };
    const tmp = `${cfgPath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(next, null, 2), 'utf8');
    fs.renameSync(tmp, cfgPath);
    return { ok: true, dataDir, configPath: cfgPath };
  } catch (err) {
    return { ok: false, dataDir, configPath: cfgPath, error: err.message };
  }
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

async function armanCoreRequest(dashboardPort, method, apiPath, body = undefined, { resourcesDir = '', timeoutMs = 8000 } = {}) {
  const port = SAFE_PORT(dashboardPort, 10820);
  const upperMethod = String(method || 'GET').toUpperCase();
  const headers = {};
  const token = readFirefoxLocalToken(resourcesDir);
  if (token) headers['X-Local-Token'] = token;

  const opts = {
    method: upperMethod,
    headers,
    signal: AbortSignal.timeout(timeoutMs),
  };
  // arman-vpn-core's dashboard guard strictly requires Content-Type: application/json
  // on EVERY non-GET/HEAD request (including DELETE /api/accounts/{id} and POST actions).
  if (upperMethod !== 'GET' && upperMethod !== 'HEAD') {
    headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body !== undefined ? body : {});
  }

  const url = `http://127.0.0.1:${port}${apiPath}`;
  try {
    const res = await fetch(url, opts);
    const data = await res.json().catch(() => ({}));
    return {
      ok: res.ok,
      reached: true,
      status: res.status,
      data,
      error: res.ok ? '' : String((data && (data.error || data.message)) || `HTTP ${res.status}`),
    };
  } catch (err) {
    return {
      ok: false,
      reached: false,
      status: 0,
      data: null,
      error: err && err.message ? err.message : 'هسته محلی Firefox VPN در دسترس نیست.',
    };
  }
}

async function fetchJsonShort(url, { timeoutMs = 900, resourcesDir = '' } = {}) {
  const headers = {};
  if (/^http:\/\/127\.0\.0\.1:/i.test(String(url || ''))) {
    const tok = readFirefoxLocalToken(resourcesDir);
    if (tok) headers['X-Local-Token'] = tok;
  }
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

function normalizeArmanAccount(raw, labels = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || raw.uid || raw.email || '').trim();
  if (!id) return null;
  const email = String(raw.email || '').trim();
  const coreName = String(raw.name || raw.displayName || email || id).trim();
  const customLabel = labels && typeof labels === 'object' ? String(labels[id] || '').trim() : '';
  const usage = (raw.usage && typeof raw.usage === 'object') ? raw.usage : null;
  const usedPctRaw = raw.used_percent !== undefined ? raw.used_percent : (raw.usedPercent !== undefined ? raw.usedPercent : raw.quotaPercent);
  const usedPercent = Number.isFinite(Number(usedPctRaw)) ? Math.max(0, Math.min(100, Number(usedPctRaw))) : null;
  return {
    id,
    name: customLabel || coreName,
    coreName,
    customLabel,
    email,
    position: Number.isFinite(Number(raw.position)) ? Number(raw.position) : 0,
    enabled: raw.enabled !== undefined ? Boolean(raw.enabled) : true,
    active: Boolean(raw.active),
    status: String(raw.status || (raw.enabled === false ? 'disabled' : 'ready')),
    reason: String(raw.reason || ''),
    reasonCode: String(raw.reason_code || raw.reasonCode || ''),
    reasonDetail: String(raw.reason_detail || raw.reasonDetail || ''),
    retryAt: raw.retry_at || raw.retryAt || '',
    addedAt: raw.added_at || raw.addedAt || '',
    hasPassword: Boolean(raw.has_password || raw.hasPassword),
    deviceRegistered: Boolean(raw.device_registered || raw.deviceRegistered),
    usage,
    usedPercent,
  };
}

function safeText(v, fallback = '') {
  if (v === null || v === undefined) return fallback;
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return fallback;
}

function extractArmanState(rawState, rawData = {}) {
  let state = 'stopped';
  let stateDetail = '';
  let stateRaw = null;
  let powerOn = null;
  let connected = null;

  if (typeof rawState === 'string' && rawState.trim()) {
    state = rawState.trim();
  } else if (rawState && typeof rawState === 'object') {
    stateRaw = rawState;
    const candidate = safeText(rawState.status)
      || safeText(rawState.state)
      || safeText(rawState.phase)
      || safeText(rawState.label)
      || safeText(rawState.name)
      || safeText(rawState.value)
      || safeText(rawState.mode);
    stateDetail = safeText(rawState.detail)
      || safeText(rawState.message)
      || safeText(rawState.reason)
      || safeText(rawState.error);

    if (typeof rawState.connected === 'boolean') connected = rawState.connected;
    if (typeof rawState.on === 'boolean') powerOn = rawState.on;
    else if (typeof rawState.power === 'boolean') powerOn = rawState.power;
    else if (typeof rawState.enabled === 'boolean') powerOn = rawState.enabled;
    else if (typeof rawState.running === 'boolean') powerOn = rawState.running;

    if (candidate) {
      state = candidate;
    } else if (connected === true || rawState.ready === true) {
      state = 'connected';
    } else if (powerOn === true || rawState.active === true) {
      state = 'running';
    } else if (powerOn === false || connected === false) {
      state = 'stopped';
    }
  }

  if (typeof rawData.connected === 'boolean' && connected === null) connected = rawData.connected;
  if (typeof rawData.power === 'boolean' && powerOn === null) powerOn = rawData.power;
  if (typeof rawData.on === 'boolean' && powerOn === null) powerOn = rawData.on;

  const lower = state.toLowerCase();
  if (connected === null) {
    if (['connected', 'ready', 'running', 'on'].includes(lower)) connected = true;
    else if (['stopped', 'off', 'disconnected', 'idle'].includes(lower)) connected = false;
  }
  if (powerOn === null) {
    if (['on', 'connected', 'ready', 'running', 'connecting', 'starting', 'sleeping'].includes(lower)) powerOn = true;
    else if (['off', 'stopped', 'disconnected'].includes(lower)) powerOn = false;
  }
  if (rawData.exit && typeof rawData.exit === 'object' && (rawData.exit.ipv4 || rawData.exit.ipv6)) {
    if (connected === null) connected = true;
    if (powerOn === null) powerOn = true;
  }
  return { state, stateDetail, stateRaw, powerOn, connected };
}

async function probeFirefoxDashboard(dashboardPort, options = {}) {
  const resourcesDir = (options && options.resourcesDir) || '';
  const accountLabels = (options && options.accountLabels) || {};
  const info = {
    reachable: false,
    authRequired: false,
    hasLocalToken: Boolean(readFirefoxLocalToken(resourcesDir)),
    state: 'stopped',
    stateDetail: '',
    stateRaw: null,
    powerOn: null,
    connected: null,
    currentLocation: '',
    currentLocationName: '',
    activeAccount: null,
    exit: null,
    traffic: null,
    version: '',
    connectFailure: '',
    switchThresholdPercent: 95,
    accountsCountMap: null,
    accounts: [],
    hasAccount: null,
    lastTest: null,
    warp: null,
  };

  const statusRes = await armanCoreRequest(dashboardPort, 'GET', '/api/status', undefined, { resourcesDir, timeoutMs: 800 });
  if (statusRes.reached) {
    info.reachable = true;
    if (statusRes.status === 401) {
      info.authRequired = true;
    } else if (statusRes.ok && statusRes.data && typeof statusRes.data === 'object') {
      const d = statusRes.data;
      const parsedState = extractArmanState(d.state, d);
      info.state = parsedState.state;
      info.stateDetail = parsedState.stateDetail;
      info.stateRaw = parsedState.stateRaw;
      info.powerOn = parsedState.powerOn;
      info.connected = parsedState.connected;
      if (d.selection !== undefined && d.selection !== null) {
        const sel = typeof d.selection === 'object'
          ? (safeText(d.selection.code) || safeText(d.selection.country) || safeText(d.selection.id))
          : safeText(d.selection);
        info.currentLocation = sel === '' ? 'auto' : sel.toLowerCase();
      } else if (d.location || d.country) {
        info.currentLocation = safeText(d.location || d.country).toLowerCase();
      }
      info.currentLocationName = safeText(d.selection_name) || (d.selection && typeof d.selection === 'object' ? safeText(d.selection.name) : '');
      info.exit = d.exit || null;
      info.traffic = d.traffic || null;
      info.version = safeText(d.version);
      info.connectFailure = typeof d.connect_failure === 'object' && d.connect_failure
        ? (safeText(d.connect_failure.message) || safeText(d.connect_failure.error) || safeText(d.connect_failure.reason) || safeText(d.connect_failure.code))
        : safeText(d.connect_failure);
      info.lastTest = d.last_test || null;
      info.warp = d.warp || null;
      if (Number.isFinite(Number(d.switch_threshold_percent))) {
        info.switchThresholdPercent = Number(d.switch_threshold_percent);
      }
      if (d.active_account && typeof d.active_account === 'object') {
        info.activeAccount = normalizeArmanAccount(d.active_account, accountLabels);
      }
      if (d.accounts && typeof d.accounts === 'object' && !Array.isArray(d.accounts)) {
        info.accountsCountMap = d.accounts;
        const total = Number(d.accounts.total);
        if (Number.isFinite(total)) info.hasAccount = total > 0;
      } else if (Array.isArray(d.accounts)) {
        info.accounts = d.accounts.slice(0, 30).map((a) => normalizeArmanAccount(a, accountLabels)).filter(Boolean);
        info.hasAccount = info.accounts.length > 0;
      }
    }
  }

  if (!info.accounts.length && (!info.authRequired)) {
    const accRes = await armanCoreRequest(dashboardPort, 'GET', '/api/accounts', undefined, { resourcesDir, timeoutMs: 800 });
    if (accRes.reached) {
      info.reachable = true;
      if (accRes.status === 401) {
        info.authRequired = true;
      } else if (accRes.ok) {
        const raw = accRes.data;
        const list = Array.isArray(raw) ? raw : (Array.isArray(raw && raw.accounts) ? raw.accounts : []);
        info.accounts = list.slice(0, 30).map((a) => normalizeArmanAccount(a, accountLabels)).filter(Boolean);
        info.hasAccount = info.accounts.length > 0;
        if (raw && Number.isFinite(Number(raw.switch_threshold_percent))) {
          info.switchThresholdPercent = Number(raw.switch_threshold_percent);
        }
        if (!info.activeAccount) {
          info.activeAccount = info.accounts.find((a) => a.active) || null;
        }
      }
    }
  }

  return info;
}

async function fetchFirefoxLocations({ dashboardPort = 10820, tryRemote = true, resourcesDir = '' } = {}) {
  const coreRes = await armanCoreRequest(dashboardPort, 'GET', '/api/locations', undefined, { resourcesDir, timeoutMs: 1200 });
  if (coreRes.ok && coreRes.data) {
    const raw = coreRes.data;
    const list = Array.isArray(raw) ? raw : (Array.isArray(raw.locations) ? raw.locations : (Array.isArray(raw.servers) ? raw.servers : []));
    if (list.length) {
      const mapped = [
        { ...FIREFOX_VPN_LOCATIONS[0] },
        { code: 'fastest', nameFa: 'سریع‌ترین کشور (کمترین پینگ)', nameEn: 'Fastest Location', flag: '⚡', latencyMs: null },
      ];
      const seen = new Set(['auto', 'fastest']);
      for (const item of list) {
        const code = String(item.code || item.country_code || item.countryCode || item.id || '').trim().toLowerCase();
        if (!code || seen.has(code)) continue;
        seen.add(code);
        const known = COUNTRY_FLAGS_MAP.get(code);
        const pingVal = item.ping_ms !== undefined ? item.ping_ms : (item.latencyMs !== undefined ? item.latencyMs : item.ping);
        const latencyMs = (pingVal !== null && pingVal !== undefined && Number.isFinite(Number(pingVal)) && Number(pingVal) > 0) ? Number(pingVal) : null;
        mapped.push({
          code,
          nameFa: known ? known.nameFa : String(item.name || item.country || code.toUpperCase()),
          nameEn: String(item.name || item.country || (known ? known.nameEn : code.toUpperCase())),
          city: String(item.city || ''),
          flag: known ? known.flag : '🏳️',
          recommended: Boolean(item.recommended),
          latencyMs,
          pingError: String(item.ping_error || ''),
        });
      }
      if (mapped.length > 2) return { ok: true, source: 'arman-local', locations: mapped, pingedAt: raw.pinged_at || '' };
    }
  }
  if (tryRemote) {
    try {
      const remote = await fetchJsonShort('https://firefox.settings.services.mozilla.com/v1/buckets/main/collections/vpn-serverlist/records', { timeoutMs: 3200 });
      const recs = Array.isArray(remote && remote.data) ? remote.data : [];
      if (recs.length) {
        const mapped = [
          { ...FIREFOX_VPN_LOCATIONS[0] },
          { code: 'fastest', nameFa: 'سریع‌ترین کشور (کمترین پینگ)', nameEn: 'Fastest Location', flag: '⚡', latencyMs: null },
        ];
        const seen = new Set(['auto', 'fastest']);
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
        if (mapped.length > 2) return { ok: true, source: 'mozilla-live', locations: mapped };
      }
    } catch {}
  }
  return {
    ok: true,
    source: 'builtin-catalog',
    locations: [
      { ...FIREFOX_VPN_LOCATIONS[0] },
      { code: 'fastest', nameFa: 'سریع‌ترین کشور (کمترین پینگ)', nameEn: 'Fastest Location', flag: '⚡', latencyMs: null },
      ...FIREFOX_VPN_LOCATIONS.slice(1),
    ],
  };
}

async function pingFirefoxLocationsOnCore(dashboardPort, codes = [], { resourcesDir = '', fresh = true } = {}) {
  const cleanCodes = Array.isArray(codes)
    ? codes.map((c) => String(c || '').trim().toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c))
    : [];
  const res = await armanCoreRequest(
    dashboardPort,
    'POST',
    '/api/locations/ping',
    { codes: cleanCodes, fresh: Boolean(fresh), stream: false },
    { resourcesDir, timeoutMs: 25000 }
  );
  if (!res.reached) {
    return { ok: false, coreOffline: true, error: 'هسته محلی Firefox VPN در حال اجرا نیست.' };
  }
  if (!res.ok) return { ok: false, status: res.status, error: res.error };
  return { ok: true, ...(res.data || {}) };
}

async function selectFirefoxLocationOnCore(dashboardPort, locationCode, { resourcesDir = '' } = {}) {
  const country = mapLocationToArmanCountry(locationCode);
  const res = await armanCoreRequest(dashboardPort, 'POST', '/api/location', { country }, { resourcesDir, timeoutMs: 3000 });
  if (res.ok) return { synced: true, endpoint: `http://127.0.0.1:${SAFE_PORT(dashboardPort, 10820)}/api/location`, country };
  return { synced: false, endpoint: '', country, error: res.error, status: res.status, reached: res.reached };
}

async function setFirefoxPowerOnCore(dashboardPort, on, { resourcesDir = '' } = {}) {
  const res = await armanCoreRequest(dashboardPort, 'POST', '/api/power', { on: Boolean(on) }, { resourcesDir, timeoutMs: 5000 });
  if (!res.reached) return { ok: false, coreOffline: true, error: 'هسته محلی Firefox VPN در حال اجرا نیست.' };
  if (!res.ok) return { ok: false, status: res.status, error: res.error };
  return { ok: true, on: Boolean(on), data: res.data };
}

async function testFirefoxConnectionOnCore(dashboardPort, { resourcesDir = '' } = {}) {
  const res = await armanCoreRequest(dashboardPort, 'POST', '/api/test', {}, { resourcesDir, timeoutMs: 22000 });
  if (!res.reached) return { ok: false, coreOffline: true, error: 'هسته محلی Firefox VPN در حال اجرا نیست.' };
  if (!res.ok) return { ok: false, status: res.status, error: res.error };
  return { ok: true, result: res.data };
}

async function retryFirefoxConnectionOnCore(dashboardPort, { resourcesDir = '' } = {}) {
  const res = await armanCoreRequest(dashboardPort, 'POST', '/api/retry', {}, { resourcesDir, timeoutMs: 5000 });
  if (!res.reached) return { ok: false, coreOffline: true, error: 'هسته محلی Firefox VPN در حال اجرا نیست.' };
  if (!res.ok) return { ok: false, status: res.status, error: res.error };
  return { ok: true, data: res.data };
}

function upsertLocalSocksNode(store, { id, name, port, tag = '' }) {
  const safeId = String(id || '').trim() || `local-socks-${SAFE_PORT(port, 1080)}`;
  const p = SAFE_PORT(port, 1080);
  const built = buildNodeFromEditor({
    name,
    protocol: 'socks',
    host: '127.0.0.1',
    port: p,
  });
  const baseTags = Array.from(new Set([String(tag || safeId).trim(), 'configless'].filter(Boolean)));
  let savedNode = null;
  store.update((st) => {
    st.nodes = Array.isArray(st.nodes) ? st.nodes : [];
    const now = Date.now();
    // Match either by exact id OR heal legacy ID-less ghost nodes created before v3.7 fix
    const isGhostMatch = (n) => n && !n.id && n.protocol === 'socks' && n.host === '127.0.0.1' && Number(n.port) === p
      && ((safeId === 'configless-firefox-vpn' && /firefox\s*vpn/i.test(String(n.name || '')))
        || (safeId === 'configless-aether' && /^aether\b/i.test(String(n.name || ''))));

    const idx = st.nodes.findIndex((n) => n && n.id === safeId);
    const ghostIdx = idx < 0 ? st.nodes.findIndex(isGhostMatch) : -1;
    const targetIdx = idx >= 0 ? idx : ghostIdx;

    if (targetIdx >= 0) {
      const prev = st.nodes[targetIdx] || {};
      const mergedTags = Array.from(new Set([...(Array.isArray(prev.tags) ? prev.tags : []), ...baseTags]));
      savedNode = {
        ...prev,
        ...built,
        id: safeId,
        tags: mergedTags,
        favorite: Boolean(prev.favorite),
        pinned: Boolean(prev.pinned),
        note: typeof prev.note === 'string' ? prev.note : '',
        quarantine: Boolean(prev.quarantine),
        subscriptionId: prev.subscriptionId || null,
        spa: prev.spa === undefined ? null : prev.spa,
        createdAt: prev.createdAt || now,
        updatedAt: now,
      };
      st.nodes[targetIdx] = savedNode;
    } else {
      savedNode = {
        ...built,
        id: safeId,
        tags: baseTags,
        favorite: false,
        pinned: false,
        note: '',
        quarantine: false,
        subscriptionId: null,
        spa: null,
        createdAt: now,
        addedAt: now,
      };
      st.nodes.unshift(savedNode);
    }

    // Remove any extra duplicate ID-less ghost nodes matching the same local service
    st.nodes = st.nodes.filter((n) => !isGhostMatch(n));
  });
  store.save();
  return savedNode;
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
      throw new Error('باینری Arman VPN (Firefox VPN) نصب نشده است؛ ابتدا از دکمه «نصب هسته» استفاده کنید.');
    }
    const cfg = normalizeFirefoxVpnSettings(settings, DEFAULT_FIREFOX_VPN_SETTINGS);
    const syncInfo = syncFirefoxCoreConfig(cfg, { resourcesDir: this.resourcesDir });
    const args = buildFirefoxVpnArgs(cfg, { dataDir: syncInfo.dataDir });
    return this._spawnManaged('firefox', 'Arman VPN Core (Firefox VPN)', bin.binaryPath, args, {
      proxyPort: cfg.proxyPort,
      dashboardPort: cfg.dashboardPort,
      dataDir: syncInfo.dataDir,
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
      ? await probeFirefoxDashboard(firefoxCfg.dashboardPort, { resourcesDir: this.resourcesDir, accountLabels: firefoxCfg.accountLabels })
      : {
        reachable: false,
        authRequired: false,
        hasLocalToken: Boolean(readFirefoxLocalToken(this.resourcesDir)),
        state: 'stopped',
        stateDetail: '',
        stateRaw: null,
        powerOn: false,
        connected: null,
        currentLocation: '',
        currentLocationName: '',
        activeAccount: null,
        exit: null,
        traffic: null,
        version: '',
        connectFailure: '',
        switchThresholdPercent: firefoxCfg.rotateQuotaPercent,
        accountsCountMap: null,
        accounts: [],
        hasAccount: null,
      };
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

const SAFE_ACCOUNT_ID_RE = /^[A-Za-z0-9._:@-]{1,128}$/;
const SAFE_SIGNIN_ID_RE = /^[a-f0-9]{16,64}$/i;
const SESSION_TOKEN_HEX_RE = /^[0-9a-f]{64}$/;

async function startFirefoxSignIn(dashboardPort, payload = {}, { resourcesDir = '' } = {}) {
  const accountId = String(payload.accountId || payload.account_id || '').trim();
  const email = String(payload.email || '').trim().slice(0, 160);
  const password = String(payload.password || '').slice(0, 256);
  const sessionToken = String(payload.sessionToken || payload.session_token || payload.token || '').trim().toLowerCase();

  let apiPath = '/api/signin';
  let body;
  if (accountId) {
    if (!SAFE_ACCOUNT_ID_RE.test(accountId)) throw new Error('شناسه اکانت نامعتبر است.');
    body = { account_id: accountId };
  } else if (sessionToken) {
    if (!email) throw new Error('برای ورود با توکن نشست، ایمیل اکانت فایرفاکس نیز لازم است.');
    if (!SESSION_TOKEN_HEX_RE.test(sessionToken)) {
      throw new Error('توکن نشست فایرفاکس (Session Token) باید دقیقاً ۶۴ کاراکتر هگزادسیمال (0-9 و a-f) باشد.');
    }
    apiPath = '/api/signin/browser';
    body = { email, session_token: sessionToken };
  } else if (email && password) {
    body = { email, password };
  } else {
    throw new Error('ایمیل و رمز عبور اکانت فایرفاکس (یا ایمیل + توکن نشست ۶۴ کاراکتری) الزامی است.');
  }

  const res = await armanCoreRequest(dashboardPort, 'POST', apiPath, body, { resourcesDir, timeoutMs: 12000 });
  if (!res.reached) {
    return {
      ok: false,
      coreOffline: true,
      error: 'هسته محلی Firefox VPN در حال اجرا نیست. ابتدا از بالای همین مودال روی «راه‌اندازی هسته» بزنید.',
    };
  }
  if (!res.ok) {
    return {
      ok: false,
      status: res.status || 400,
      error: res.error || 'شروع ورود با هسته محلی انجام نشد.',
    };
  }
  return { ok: true, session: res.data };
}

async function pollFirefoxSignIn(dashboardPort, sessionId, { resourcesDir = '' } = {}) {
  const id = String(sessionId || '').trim();
  if (!SAFE_SIGNIN_ID_RE.test(id)) throw new Error('شناسه نشست ورود نامعتبر است.');
  const res = await armanCoreRequest(dashboardPort, 'GET', `/api/signin/${encodeURIComponent(id)}`, undefined, { resourcesDir, timeoutMs: 6000 });
  if (!res.reached) return { ok: false, coreOffline: true, error: 'هسته محلی در حال اجرا نیست.' };
  if (!res.ok) return { ok: false, status: res.status, error: res.error };
  return { ok: true, session: res.data };
}

async function answerFirefoxSignIn(dashboardPort, sessionId, value, { resourcesDir = '' } = {}) {
  const id = String(sessionId || '').trim();
  if (!SAFE_SIGNIN_ID_RE.test(id)) throw new Error('شناسه نشست ورود نامعتبر است.');
  const val = String(value || '').trim().slice(0, 512);
  if (!val) throw new Error('کد یا پاسخ تایید نباید خالی باشد.');
  const res = await armanCoreRequest(dashboardPort, 'POST', `/api/signin/${encodeURIComponent(id)}`, { value: val }, { resourcesDir, timeoutMs: 8000 });
  if (!res.reached) return { ok: false, coreOffline: true, error: 'هسته محلی در حال اجرا نیست.' };
  if (!res.ok) return { ok: false, status: res.status, error: res.error };
  return { ok: true, session: res.data };
}

async function cancelFirefoxSignIn(dashboardPort, sessionId, { resourcesDir = '' } = {}) {
  const id = String(sessionId || '').trim();
  if (!SAFE_SIGNIN_ID_RE.test(id)) throw new Error('شناسه نشست ورود نامعتبر است.');
  const res = await armanCoreRequest(dashboardPort, 'DELETE', `/api/signin/${encodeURIComponent(id)}`, {}, { resourcesDir, timeoutMs: 5000 });
  if (!res.reached) return { ok: false, coreOffline: true, error: 'هسته محلی در حال اجرا نیست.' };
  return { ok: res.ok, status: res.status, error: res.error };
}

// Backwards-compatible wrapper that uses arman-vpn-core's real /api/signin endpoints.
async function addFirefoxAccountOnCore(dashboardPort, payload = {}, options = {}) {
  const out = await startFirefoxSignIn(dashboardPort, payload, options);
  if (!out.ok) return out;
  return { ok: true, endpoint: '/api/signin', session: out.session, data: out.session };
}

async function activateFirefoxAccount(dashboardPort, accountId, { resourcesDir = '', powerOn = true } = {}) {
  const id = String(accountId || '').trim();
  if (!SAFE_ACCOUNT_ID_RE.test(id)) throw new Error('شناسه اکانت نامعتبر است.');
  const res = await armanCoreRequest(dashboardPort, 'POST', `/api/accounts/${encodeURIComponent(id)}/activate`, {}, { resourcesDir, timeoutMs: 8000 });
  if (!res.reached) return { ok: false, coreOffline: true, error: 'هسته محلی Firefox VPN در حال اجرا نیست.' };
  if (!res.ok) return { ok: false, status: res.status, error: res.error };
  let powered = false;
  if (powerOn) {
    const p = await setFirefoxPowerOnCore(dashboardPort, true, { resourcesDir });
    powered = p.ok;
  }
  return { ok: true, id, powered, data: res.data };
}

async function setFirefoxAccountEnabled(dashboardPort, accountId, enabled, { resourcesDir = '' } = {}) {
  const id = String(accountId || '').trim();
  if (!SAFE_ACCOUNT_ID_RE.test(id)) throw new Error('شناسه اکانت نامعتبر است.');
  const res = await armanCoreRequest(dashboardPort, 'POST', `/api/accounts/${encodeURIComponent(id)}/enabled`, { enabled: Boolean(enabled) }, { resourcesDir, timeoutMs: 6000 });
  if (!res.reached) return { ok: false, coreOffline: true, error: 'هسته محلی Firefox VPN در حال اجرا نیست.' };
  if (!res.ok) return { ok: false, status: res.status, error: res.error };
  return { ok: true, id, enabled: Boolean(enabled), data: res.data };
}

async function refreshFirefoxAccount(dashboardPort, accountId, { resourcesDir = '' } = {}) {
  const id = String(accountId || '').trim();
  if (!SAFE_ACCOUNT_ID_RE.test(id)) throw new Error('شناسه اکانت نامعتبر است.');
  const res = await armanCoreRequest(dashboardPort, 'POST', `/api/accounts/${encodeURIComponent(id)}/refresh`, {}, { resourcesDir, timeoutMs: 15000 });
  if (!res.reached) return { ok: false, coreOffline: true, error: 'هسته محلی Firefox VPN در حال اجرا نیست.' };
  if (!res.ok) return { ok: false, status: res.status, error: res.error };
  return { ok: true, id, data: res.data };
}

async function reorderFirefoxAccounts(dashboardPort, ids, { resourcesDir = '' } = {}) {
  if (!Array.isArray(ids) || !ids.length) throw new Error('لیست ترتیب اکانت‌ها نامعتبر است.');
  const clean = ids.map((x) => String(x || '').trim()).filter((x) => SAFE_ACCOUNT_ID_RE.test(x));
  if (clean.length !== ids.length) throw new Error('شناسه یکی از اکانت‌ها نامعتبر است.');
  const res = await armanCoreRequest(dashboardPort, 'POST', '/api/accounts/order', { ids: clean }, { resourcesDir, timeoutMs: 6000 });
  if (!res.reached) return { ok: false, coreOffline: true, error: 'هسته محلی Firefox VPN در حال اجرا نیست.' };
  if (!res.ok) return { ok: false, status: res.status, error: res.error };
  return { ok: true, ids: clean, data: res.data };
}

async function removeFirefoxAccountOnCore(dashboardPort, accountId, { resourcesDir = '' } = {}) {
  const id = String(accountId || '').trim();
  if (!SAFE_ACCOUNT_ID_RE.test(id)) {
    throw new Error('شناسه اکانت نامعتبر است.');
  }
  const res = await armanCoreRequest(dashboardPort, 'DELETE', `/api/accounts/${encodeURIComponent(id)}`, {}, { resourcesDir, timeoutMs: 8000 });
  if (!res.reached) {
    return { ok: false, coreOffline: true, error: 'هسته محلی Firefox VPN در حال اجرا نیست.' };
  }
  if (!res.ok) {
    return { ok: false, status: res.status, error: res.error || 'حذف اکانت از هسته محلی انجام نشد.' };
  }
  return { ok: true, id };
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
  resolveFirefoxDataDirs,
  readFirefoxLocalToken,
  getFirefoxDataDir,
  mapLocationToArmanCountry,
  syncFirefoxCoreConfig,
  armanCoreRequest,
  normalizeArmanAccount,
  probeLocalPort,
  probeBinary,
  probeFirefoxDashboard,
  fetchFirefoxLocations,
  pingFirefoxLocationsOnCore,
  selectFirefoxLocationOnCore,
  setFirefoxPowerOnCore,
  testFirefoxConnectionOnCore,
  retryFirefoxConnectionOnCore,
  startFirefoxSignIn,
  pollFirefoxSignIn,
  answerFirefoxSignIn,
  cancelFirefoxSignIn,
  addFirefoxAccountOnCore,
  activateFirefoxAccount,
  setFirefoxAccountEnabled,
  refreshFirefoxAccount,
  reorderFirefoxAccounts,
  removeFirefoxAccountOnCore,
  splitRiseupCertAndKey,
  buildRiseupOvpnProfiles,
  fetchRiseupVpnNodes,
  upsertLocalSocksNode,
  ConfiglessVpnManager,
};
