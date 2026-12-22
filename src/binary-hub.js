'use strict';

const fs = require('fs');
const path = require('path');
const {
  engineBinaryPath,
  xrayBinaryPath,
  mihomoBinaryPath,
  hysteriaBinaryPath,
  gostBinaryPath,
  torBinaryPath,
  sidecarBinaryPath,
  platformKey,
} = require('./paths');
const { detectBinaryVersion } = require('./intelligence/core-compatibility');
const { safeFetch } = require('./security/url-validator');

const BINARY_CATALOG = [
  // Primary cores
  { id: 'sing-box', category: 'core', label: 'sing-box', labelFa: 'موتور اصلی sing-box', repo: 'SagerNet/sing-box', binPathFn: () => engineBinaryPath(), installer: 'engine', descFa: 'پشتیبانی کامل VLESS/VMess/Trojan/TUIC/Hysteria2/WireGuard/TUN' },
  { id: 'xray', category: 'core', label: 'Xray-core', labelFa: 'هسته Xray-core (XTLS)', repo: 'XTLS/Xray-core', binPathFn: () => xrayBinaryPath(), installer: 'xray', descFa: 'بهترین سازگاری با XTLS Vision، Reality، XHTTP و SplitHTTP' },
  { id: 'mihomo', category: 'core', label: 'Mihomo (Clash Meta)', labelFa: 'هسته Mihomo (Clash Meta)', repo: 'MetaCubeX/mihomo', binPathFn: () => mihomoBinaryPath(), installer: 'mihomo', descFa: 'پشتیبانی حرفه‌ای از قوانین Clash، گروه‌های Load-Balance و Fallback' },
  { id: 'hysteria', category: 'core', label: 'Hysteria2', labelFa: 'هسته مستقل Hysteria2', repo: 'apernet/hysteria', binPathFn: () => hysteriaBinaryPath(), installer: 'sidecar:hysteria', descFa: 'موتور اختصاصی QUIC/Brutal برای اینترنت‌های دارای افت سرعت' },
  { id: 'gost', category: 'core', label: 'GoST v3', labelFa: 'هسته GoST v3', repo: 'go-gost/gost', binPathFn: () => gostBinaryPath(), installer: 'sidecar:gost', descFa: 'موتور سبک تونل‌زنی و فورواردینگ چندپروتکله' },

  // Sidecars & anti-censorship
  { id: 'tor', category: 'sidecar', label: 'Tor Expert Bundle', labelFa: 'شبکه Tor داخلی', repo: 'torproject/tor', binPathFn: () => torBinaryPath(), installer: 'tor', descFa: 'اتصال پیازی Tor با پشتیبانی از پل‌های obfs4 و Snowflake' },
  { id: 'psiphon', category: 'sidecar', label: 'Psiphon Core', labelFa: 'موتور سایفون (Psiphon)', repo: 'Psiphon-Labs/psiphon-tunnel-core-binaries', binPathFn: () => sidecarBinaryPath('psiphon-tunnel-core'), installer: 'sidecar:psiphon', descFa: 'اتصال رایگان ضدسانسور با انتخاب کشور خروجی' },
  { id: 'i2p', category: 'sidecar', label: 'I2Pd Router', labelFa: 'روتر ناشناس I2Pd', repo: 'PurpleI2P/i2pd', binPathFn: () => sidecarBinaryPath('i2pd'), installer: 'sidecar:i2p', descFa: 'شبکه ناشناس غیرمتمرکز I2P' },
  { id: 'icmp', category: 'sidecar', label: 'ptunnel-ng (ICMP)', labelFa: 'تونل پینگ ICMP', repo: 'utoni/ptunnel-ng', binPathFn: () => sidecarBinaryPath('ptunnel-ng'), installer: 'sidecar:icmp', descFa: 'عبور ترافیک از بسته‌های ICMP در شرایط فیلترینگ شدید TCP/UDP' },
  { id: 'cloudflared', category: 'sidecar', label: 'cloudflared', labelFa: 'رله سریع Cloudflare', repo: 'cloudflare/cloudflared', binPathFn: () => sidecarBinaryPath('cloudflared'), installer: 'sidecar:cloudflared', descFa: 'ساخت تونل موقت و رله سریع روی شبکه Cloudflare' },
  { id: 'openvpn', category: 'sidecar', label: 'OpenVPN Client', labelFa: 'کلاینت OpenVPN (VPNGate)', repo: 'OpenVPN/openvpn', binPathFn: () => sidecarBinaryPath('openvpn'), installer: 'sidecar:openvpn', descFa: 'اتصال به سرورهای رایگان VPNGate از طریق فایل ovpn' },

  // SlipNet companion binaries
  { id: 'dnstt', category: 'slipnet', label: 'DNSTT / VayDNS', labelFa: 'کلاینت DNSTT (SlipNet)', repo: 'bugfloyd/dnstt-client-builds', binPathFn: () => sidecarBinaryPath('dnstt-client'), installer: 'sidecar:dnstt', descFa: 'تونل DNS مقاوم برای عبور از قطعی و محدودیت شدید' },
  { id: 'slipstream', category: 'slipnet', label: 'Slipstream', labelFa: 'کلاینت Slipstream (QUIC)', repo: 'Mygod/slipstream-rust', binPathFn: () => sidecarBinaryPath('slipstream-client'), installer: 'extended:slipstream', descFa: 'تونل پرسرعت مبتنی بر QUIC در اکوسیستم SlipNet' },
  { id: 'naive', category: 'slipnet', label: 'NaiveProxy', labelFa: 'کلاینت NaiveProxy', repo: 'klzgrad/naiveproxy', binPathFn: () => sidecarBinaryPath('naive'), installer: 'extended:naive', descFa: 'استتار کامل HTTPS مشابه مرورگر Chrome' },
  { id: 'amneziawg', category: 'slipnet', label: 'AmneziaWG', labelFa: 'کلاینت AmneziaWG', repo: process.platform === 'win32' ? 'amnezia-vpn/amneziawg-windows-client' : 'amnezia-vpn/amneziawg-go', binPathFn: () => sidecarBinaryPath('amneziawg-go'), installer: 'sidecar:amneziawg', descFa: 'WireGuard مقاوم در برابر DPI با هدرهای مبهم‌سازی‌شده' },

  // Config-free VPN cores (Aether MASQUE/WARP & Arman Firefox VPN)
  { id: 'aether', category: 'configless', label: 'Aether (MASQUE/WARP)', labelFa: 'هسته Aether (MASQUE/Gool)', repo: 'CluvexStudio/Aether', binPathFn: () => require('./configless-vpns').probeBinary('aether', 'aether').binaryPath || sidecarBinaryPath('aether'), installer: 'sidecar:aether', descFa: 'تونل Cloudflare WARP روی MASQUE (H3/H2)، WireGuard و Gool با اسکن Ironclad' },
  { id: 'arman-vpn', category: 'configless', label: 'Arman VPN (Firefox VPN)', labelFa: 'هسته Arman VPN (Firefox VPN)', repo: 'armanlife/arman-vpn-client', binPathFn: () => require('./configless-vpns').probeBinary('arman-vpn', 'arman-vpn-core').binaryPath || sidecarBinaryPath('arman-vpn-core'), installer: 'sidecar:arman-vpn', descFa: 'کلاینت غیررسمی Mozilla IP Protection روی شبکه Fastly با انتخاب کشور و چرخش خودکار اکانت' },

  // Geo databases (Loyalsoldier .dat format compatible with Xray-core & Binary Hub)
  { id: 'geoip', category: 'geo', label: 'geoip.dat', labelFa: 'پایگاه داده GeoIP', repo: 'Loyalsoldier/v2ray-rules-dat', binPathFn: () => path.join(path.dirname(engineBinaryPath()), 'geoip.dat'), installer: 'geo', descFa: 'تشخیص کشور IPها برای بایپس خودکار ایران' },
  { id: 'geosite', category: 'geo', label: 'geosite.dat', labelFa: 'پایگاه داده GeoSite', repo: 'Loyalsoldier/v2ray-rules-dat', binPathFn: () => path.join(path.dirname(engineBinaryPath()), 'geosite.dat'), installer: 'geo', descFa: 'دسته‌بندی دامنه‌های ایران، تبلیغات و سرویس‌های جهانی' },
];

const crypto = require('crypto');

const releaseCache = new Map();
const RELEASE_CACHE_TTL_MS = 30 * 60 * 1000;

const SAFE_REPO_RE = /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/;

async function fetchLatestTagFromRedirect(repo) {
  if (!SAFE_REPO_RE.test(String(repo || ''))) return null;
  try {
    const res = await safeFetch(`https://github.com/${repo}/releases/latest`, {
      method: 'HEAD',
      timeoutMs: 5500,
      maxBytes: 16 * 1024,
      headers: { 'User-Agent': 'Sayeban-BinaryHub/3.5' },
    });
    const finalUrl = String((res && res.url) || '');
    const m = finalUrl.match(/\/releases\/tag\/([^/?#]+)/i);
    if (m && m[1]) {
      const tag = decodeURIComponent(m[1]);
      return {
        latestTag: tag,
        releaseUrl: `https://github.com/${repo}/releases/tag/${encodeURIComponent(tag)}`,
        publishedAt: null,
        assets: [],
        error: null,
        source: 'github-redirect',
      };
    }
  } catch {}
  return null;
}

async function fetchLatestTag(repo, { force = false, cacheTtlMs = RELEASE_CACHE_TTL_MS } = {}) {
  const now = Date.now();
  const cached = releaseCache.get(repo);
  if (!force && cached && cached.expiresAt > now) {
    return cached.value;
  }
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Sayeban-BinaryHub/3.5',
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  try {
    const res = await safeFetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      timeoutMs: 6500,
      maxBytes: 256 * 1024,
      headers,
    });
    if (!res.ok) {
      if (res.status === 403 || res.status === 429) {
        const fb = await fetchLatestTagFromRedirect(repo);
        if (fb) {
          releaseCache.set(repo, { value: fb, expiresAt: now + cacheTtlMs });
          return fb;
        }
        const rateErr = {
          latestTag: '',
          releaseUrl: `https://github.com/${repo}/releases`,
          assets: [],
          error: 'محدودیت موقت GitHub API (HTTP 403) — از لینک انتشار یا کش استفاده می‌شود',
        };
        releaseCache.set(repo, { value: rateErr, expiresAt: now + 2 * 60 * 1000 });
        return rateErr;
      }
      return { latestTag: '', releaseUrl: `https://github.com/${repo}/releases`, error: `HTTP ${res.status}`, assets: [] };
    }
    const data = await res.json();
    const assets = Array.isArray(data.assets) ? data.assets.map((a) => ({
      name: String(a.name || ''),
      url: String(a.browser_download_url || ''),
      size: Number(a.size || 0),
      digest: String(a.digest || ''),
    })) : [];
    const value = {
      latestTag: String(data.tag_name || '').trim(),
      releaseUrl: String(data.html_url || `https://github.com/${repo}/releases`),
      publishedAt: data.published_at || null,
      assets,
      error: null,
      source: 'github-api',
    };
    releaseCache.set(repo, { value, expiresAt: now + cacheTtlMs });
    return value;
  } catch (err) {
    const fb = await fetchLatestTagFromRedirect(repo);
    if (fb) {
      releaseCache.set(repo, { value: fb, expiresAt: now + cacheTtlMs });
      return fb;
    }
    return { latestTag: '', releaseUrl: `https://github.com/${repo}/releases`, assets: [], error: err.message };
  }
}

async function mapWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let idx = 0;
  const run = async () => {
    while (idx < items.length) {
      const i = idx;
      idx += 1;
      results[i] = await worker(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, Math.max(1, items.length)) }, run));
  return results;
}

function normalizeVer(v) {
  return String(v || '').trim().replace(/^v/i, '').split(/\s+/)[0] || '';
}

function backupPathFor(filePath) {
  return `${filePath}.sayeban.bak`;
}

function backupMetaPathFor(filePath) {
  return `${filePath}.sayeban.bak.json`;
}

function sha256File(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return '';
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function verifySha256File(filePath, expectedHex) {
  const clean = String(expectedHex || '').trim().toLowerCase().replace(/^sha256:/, '');
  if (!clean || !/^[a-f0-9]{64}$/.test(clean)) return { verified: false, skipped: true, actual: sha256File(filePath) };
  const actual = sha256File(filePath);
  return { verified: actual === clean, skipped: false, actual, expected: clean };
}

function readBackupMeta(filePath) {
  const metaFile = backupMetaPathFor(filePath);
  if (!fs.existsSync(backupPathFor(filePath))) return null;
  let meta = {};
  if (fs.existsSync(metaFile)) {
    try { meta = JSON.parse(fs.readFileSync(metaFile, 'utf8')); } catch {}
  }
  let sizeBytes = 0;
  try { sizeBytes = fs.statSync(backupPathFor(filePath)).size; } catch {}
  return {
    backupPath: backupPathFor(filePath),
    version: meta.version || '',
    sha256: meta.sha256 || '',
    savedAt: meta.savedAt || null,
    sizeBytes,
  };
}

function createBinaryBackup(filePath, { version = '' } = {}) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  const bak = backupPathFor(filePath);
  const tmpBak = `${bak}.tmp`;
  fs.copyFileSync(filePath, tmpBak);
  fs.renameSync(tmpBak, bak);
  const meta = {
    version: String(version || ''),
    sha256: sha256File(filePath),
    savedAt: new Date().toISOString(),
  };
  fs.writeFileSync(backupMetaPathFor(filePath), JSON.stringify(meta, null, 2), 'utf8');
  return { backupPath: bak, ...meta };
}

function restoreBinaryBackup(filePath) {
  const bak = backupPathFor(filePath);
  if (!filePath || !fs.existsSync(bak)) {
    throw new Error('نسخه پشتیبان قبلی برای بازگردانی وجود ندارد.');
  }
  const tmp = `${filePath}.restore.tmp`;
  fs.copyFileSync(bak, tmp);
  if (process.platform !== 'win32') {
    try { fs.chmodSync(tmp, 0o755); } catch {}
  }
  fs.renameSync(tmp, filePath);
  const restoredHash = sha256File(filePath);
  return { ok: true, restoredPath: filePath, sha256: restoredHash, backupMeta: readBackupMeta(filePath) };
}

function resolveCatalogEntry(binId, resourcesDir = '') {
  const entry = BINARY_CATALOG.find((x) => x.id === String(binId || '').trim().toLowerCase());
  if (!entry) return null;
  let binPath = '';
  try { binPath = entry.binPathFn(); } catch {}
  let altPath = '';
  if (resourcesDir && (!binPath || !fs.existsSync(binPath))) {
    const exeExt = process.platform === 'win32' && entry.category !== 'geo' ? '.exe' : '';
    const base = path.basename(binPath || entry.id);
    const cand = path.join(resourcesDir, 'cores', entry.id, base.endsWith('.exe') || !exeExt ? base : base + exeExt);
    if (fs.existsSync(cand)) altPath = cand;
  }
  const finalPath = altPath || binPath;
  return { entry, finalPath };
}

async function runVerifiedBinaryInstall(binId, installFn, { resourcesDir = '', expectedSha256 = '' } = {}) {
  const resolved = resolveCatalogEntry(binId, resourcesDir);
  if (!resolved) throw new Error(`باینری '${binId}' در کاتالوگ پیدا نشد.`);
  const { entry, finalPath } = resolved;
  let hadPrevious = Boolean(finalPath && fs.existsSync(finalPath));
  let backup = null;
  if (hadPrevious) {
    const prevVer = entry.category === 'core' ? (detectBinaryVersion(entry.id, finalPath).version || '') : '';
    backup = createBinaryBackup(finalPath, { version: prevVer });
  }
  try {
    const result = await installFn();
    const afterPath = resolveCatalogEntry(binId, resourcesDir)?.finalPath || finalPath;
    let verification = { verified: false, skipped: true, actual: sha256File(afterPath) };
    if (afterPath && fs.existsSync(afterPath) && expectedSha256) {
      verification = verifySha256File(afterPath, expectedSha256);
      if (!verification.verified) {
        if (hadPrevious && backup) restoreBinaryBackup(afterPath);
        throw new Error('اعتبارسنجی SHA-256 ناموفق بود؛ نسخه قبلی به‌طور خودکار بازگردانی شد.');
      }
    }
    return {
      ok: true,
      id: binId,
      result,
      backupCreated: Boolean(backup),
      sha256: verification.actual,
      sha256Verified: verification.verified,
    };
  } catch (err) {
    if (hadPrevious && backup && finalPath && fs.existsSync(backupPathFor(finalPath))) {
      try { restoreBinaryBackup(finalPath); } catch {}
    }
    throw err;
  }
}

async function installGeoDatabase(binId, { resourcesDir = '', proxyPort = null } = {}) {
  const id = String(binId || '').trim().toLowerCase();
  if (id !== 'geoip' && id !== 'geosite') {
    throw new Error(`فایل Geo '${binId}' معتبر نیست.`);
  }
  const fileName = `${id}.dat`;
  const targetDir = path.dirname(engineBinaryPath());
  fs.mkdirSync(targetDir, { recursive: true });
  const targetPath = path.join(targetDir, fileName);
  const urls = [
    `https://github.com/Loyalsoldier/v2ray-rules-dat/releases/latest/download/${fileName}`,
    `https://cdn.jsdelivr.net/gh/Loyalsoldier/v2ray-rules-dat@release/${fileName}`,
  ];
  let lastErr = null;
  let downloadedBuf = null;
  let usedUrl = '';
  for (const url of urls) {
    try {
      const res = await safeFetch(url, {
        timeoutMs: 30000,
        maxBytes: 40 * 1024 * 1024,
        headers: { 'User-Agent': 'Sayeban-BinaryHub/3.5' },
        proxyPort,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 100 * 1024) {
        throw new Error(`حجم فایل دریافتی (${buf.length} بایت) غیرعادی است.`);
      }
      downloadedBuf = buf;
      usedUrl = url;
      break;
    } catch (err) {
      lastErr = err;
    }
  }
  if (!downloadedBuf) {
    throw new Error(`دانلود ${fileName} ناموفق بود: ${(lastErr && lastErr.message) || 'خطای شبکه'}`);
  }
  const tmpPath = `${targetPath}.tmp`;
  fs.writeFileSync(tmpPath, downloadedBuf);
  fs.renameSync(tmpPath, targetPath);
  const dateTag = new Date().toISOString().slice(0, 10);
  try { fs.writeFileSync(`${targetPath}.version`, dateTag, 'utf8'); } catch {}
  return { ok: true, id, fileName, targetPath, sizeBytes: downloadedBuf.length, version: dateTag, sourceUrl: usedUrl, resourcesDir };
}

function rollbackBinary(binId, { resourcesDir = '' } = {}) {
  const resolved = resolveCatalogEntry(binId, resourcesDir);
  if (!resolved) throw new Error(`باینری '${binId}' پیدا نشد.`);
  const restored = restoreBinaryBackup(resolved.finalPath);
  return { ok: true, id: binId, ...restored };
}

async function listBinariesStatus({ checkUpdates = false, resourcesDir = '' } = {}) {
  const pk = platformKey();
  const items = await mapWithConcurrency(BINARY_CATALOG, 3, async (entry) => {
    const resolved = resolveCatalogEntry(entry.id, resourcesDir);
    const finalPath = resolved ? resolved.finalPath : '';
    const exists = Boolean(finalPath && fs.existsSync(finalPath));
    let sizeBytes = 0;
    let mtime = null;
    let sha256 = '';
    if (exists) {
      try {
        const st = fs.statSync(finalPath);
        sizeBytes = st.size;
        mtime = st.mtime.toISOString();
        if (st.size <= 160 * 1024 * 1024) sha256 = sha256File(finalPath).slice(0, 16);
      } catch {}
    }
    const backupMeta = finalPath ? readBackupMeta(finalPath) : null;

    let version = null;
    let versionSource = exists ? 'file_only' : 'missing';
    if (exists && entry.category === 'core') {
      const det = detectBinaryVersion(entry.id, finalPath);
      version = det.version;
      versionSource = det.source;
    } else if (exists && entry.category === 'geo') {
      version = mtime ? mtime.slice(0, 10) : 'present';
      versionSource = 'mtime';
    }
    if (exists && !version) {
      const verFile = `${finalPath}.version`;
      if (fs.existsSync(verFile)) {
        try {
          const vtxt = fs.readFileSync(verFile, 'utf8').trim();
          if (vtxt) { version = vtxt; versionSource = 'marker'; }
        } catch {}
      }
      if (!version && mtime) {
        version = `installed (${mtime.slice(0, 10)})`;
        versionSource = 'mtime';
      }
    }

    let latestTag = '';
    let releaseUrl = `https://github.com/${entry.repo}/releases`;
    let updateAvailable = false;
    let checkError = null;
    let latestAssetSha256 = '';
    if (checkUpdates && entry.repo) {
      const info = await fetchLatestTag(entry.repo);
      latestTag = info.latestTag;
      releaseUrl = info.releaseUrl;
      checkError = info.error;
      // Only attach latestAssetSha256 when an asset is a raw single binary matching the exact
      // target file (never a compressed archive or another OS/arch's asset — comparing an archive
      // digest against an extracted executable causes false SHA-256 rollback errors).
      const rawExpectedName = entry.category === 'geo' ? `${entry.id}.dat` : '';
      const dig = rawExpectedName
        ? (info.assets || []).find((a) => a.name.toLowerCase() === rawExpectedName && a.digest && a.digest.startsWith('sha256:'))
        : null;
      if (dig) latestAssetSha256 = dig.digest;
      const cur = normalizeVer(version);
      const lat = normalizeVer(latestTag);
      if (exists && cur && lat && cur !== lat && !cur.startsWith('installed')) {
        updateAvailable = true;
      }
    }

    return {
      id: entry.id,
      category: entry.category,
      label: entry.label,
      labelFa: entry.labelFa,
      descFa: entry.descFa,
      repo: entry.repo,
      installer: entry.installer,
      platform: pk,
      installed: exists,
      binaryPath: exists ? finalPath : '',
      sizeBytes,
      sha256,
      hasBackup: Boolean(backupMeta),
      backupVersion: backupMeta ? backupMeta.version : '',
      backupAt: backupMeta ? backupMeta.savedAt : null,
      backupSizeBytes: backupMeta ? backupMeta.sizeBytes : 0,
      version,
      versionSource,
      mtime,
      latestTag,
      latestAssetSha256,
      releaseUrl,
      updateAvailable,
      checkError,
    };
  });

  const installedCount = items.filter((i) => i.installed).length;
  const totalBytes = items.reduce((s, i) => s + (i.sizeBytes || 0), 0);
  const updatesCount = items.filter((i) => i.updateAvailable).length;
  return {
    ok: true,
    platform: pk,
    checkedUpdates: Boolean(checkUpdates),
    total: items.length,
    installedCount,
    updatesCount,
    totalBytes,
    items,
  };
}

module.exports = {
  BINARY_CATALOG,
  fetchLatestTag,
  sha256File,
  verifySha256File,
  createBinaryBackup,
  restoreBinaryBackup,
  readBackupMeta,
  runVerifiedBinaryInstall,
  installGeoDatabase,
  rollbackBinary,
  listBinariesStatus,
};

