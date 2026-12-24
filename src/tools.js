'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const https = require('https');
const tls = require('tls');
const { spawnSync } = require('child_process');
const { resourcesDir, platformKey, engineBinaryPath, xrayBinaryPath, xrayBinaryName, mihomoBinaryPath, mihomoBinaryName } = require('./paths');

const CURRENT_VERSION = '1.14.9';
const XRAY_FALLBACK_VERSION = '25.1.30';
const MIHOMO_FALLBACK_VERSION = '1.19.3';
const WINTUN_VERSION = '0.14.1';
const TOR_FALLBACK_VERSION = '14.5.3';

/* ----------------------------- HTTP helpers ------------------------------ */

// GET with redirects. When `proxyPort` is given the request is tunnelled through
// the local Sayeban proxy (HTTP CONNECT) - needed when GitHub / torproject.org are
// blocked and the VPN is already connected.
function httpGetBuffer(url, { proxyPort = null, timeout = 30000, onProgress = null, maxRedirects = 6, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    let u;
    try { u = new URL(url); } catch (e) { return reject(e); }
    const reqHeaders = { 'User-Agent': 'Sayeban', ...headers };

    const handle = (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        if (maxRedirects <= 0) return reject(new Error('Too many redirects'));
        const next = new URL(res.headers.location, url).toString();
        return httpGetBuffer(next, { proxyPort, timeout, onProgress, maxRedirects: maxRedirects - 1, headers }).then(resolve, reject);
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode} (${u.hostname})`));
      }
      const total = Number(res.headers['content-length']) || 0;
      let got = 0;
      const chunks = [];
      res.on('data', (c) => {
        chunks.push(c);
        got += c.length;
        if (onProgress) onProgress(got, total);
      });
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', reject);
    };

    if (proxyPort) {
      const creq = http.request({
        host: '127.0.0.1', port: proxyPort, method: 'CONNECT',
        path: `${u.hostname}:${u.port || 443}`, timeout,
      });
      creq.on('timeout', () => creq.destroy(new Error('proxy timeout')));
      creq.on('error', reject);
      creq.on('connect', (cres, socket) => {
        if (cres.statusCode !== 200) { socket.destroy(); return reject(new Error(`Proxy CONNECT failed (${cres.statusCode})`)); }
        const tlsSock = tls.connect({ socket, servername: u.hostname });
        const req = https.request({
          createConnection: () => tlsSock, host: u.hostname, path: u.pathname + u.search,
          method: 'GET', headers: reqHeaders, timeout,
        }, handle);
        req.on('timeout', () => req.destroy(new Error('timeout')));
        req.on('error', reject);
        req.end();
      });
      creq.end();
      return;
    }

    const req = https.get(url, { headers: reqHeaders, timeout }, handle);
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

// Try a list of URLs in order (direct first, then through the proxy when available).
async function downloadAny(urls, opts = {}) {
  const errors = [];
  const modes = opts.proxyPort ? [opts.proxyPort, null] : [null];
  for (const url of urls) {
    for (const proxyPort of modes) {
      try {
        return { buffer: await httpGetBuffer(url, { ...opts, proxyPort, timeout: 40000 }), url };
      } catch (err) {
        errors.push(`${new URL(url).hostname}${proxyPort ? ' (via proxy)' : ''}: ${err.message}`);
      }
    }
  }
  throw new Error(`دانلود ناموفق بود. ${errors.slice(-3).join(' | ')}`);
}

function extractArchive(archivePath, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  if (archivePath.endsWith('.zip')) {
    if (process.platform === 'win32') {
      const q = (p) => p.replace(/'/g, "''");
      const r = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command',
        `Expand-Archive -LiteralPath '${q(archivePath)}' -DestinationPath '${q(destDir)}' -Force`], { stdio: 'pipe' });
      if (r.status !== 0) {
        // Fallback to built-in bsdtar (tar.exe) on Windows 10/11 when PowerShell Expand-Archive fails
        const rTar = spawnSync('tar.exe', ['-xf', archivePath, '-C', destDir], { stdio: 'pipe' });
        if (rTar.status !== 0) {
          throw new Error(`Extract failed: ${(r.stderr || '').toString()} | ${(rTar.stderr || '').toString()}`);
        }
      }
    } else {
      const r = spawnSync('unzip', ['-o', '-q', archivePath, '-d', destDir], { stdio: 'pipe' });
      if (r.status !== 0) throw new Error(`Extract failed: ${(r.stderr || '').toString() || 'unzip not found'}`);
    }
    return;
  }
  // tar is bundled with Windows 10+, macOS and Linux
  const r = spawnSync('tar', ['-xzf', archivePath, '-C', destDir], { stdio: 'pipe' });
  if (r.status !== 0) throw new Error(`Extract failed: ${(r.stderr || '').toString() || 'tar not found'}`);
}

function findFile(dir, name) {
  let found = null;
  (function walk(d) {
    if (found) return;
    let entries;
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.name === name || e.name.toLowerCase() === String(name).toLowerCase()) { found = full; return; }
    }
  })(dir);
  return found;
}

function tmpWorkDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

/* ------------------------------ sing-box core ---------------------------- */

function assetName(version, plat, arch) {
  const v = version.replace(/^v/, '');
  const a = arch === 'arm64' ? 'arm64' : 'amd64';
  if (plat === 'win32') return `sing-box-${v}-windows-${a}.zip`;
  if (plat === 'darwin') return `sing-box-${v}-darwin-${a}.tar.gz`;
  return `sing-box-${v}-linux-${a}.tar.gz`;
}

function binaryName() {
  return process.platform === 'win32' ? 'sing-box.exe' : 'sing-box';
}

async function getLatestRelease(opts = {}) {
  const buf = await httpGetBuffer('https://api.github.com/repos/SagerNet/sing-box/releases/latest', { timeout: 15000, ...opts });
  const data = JSON.parse(buf.toString('utf8'));
  const tag = data.tag_name || '';
  const version = tag.replace(/^v/, '');
  const name = assetName(version, process.platform, process.arch);
  const asset = (data.assets || []).find((a) => a.name === name);
  const url = asset ? asset.browser_download_url : `https://github.com/SagerNet/sing-box/releases/download/${tag}/${name}`;
  return { tag, version, name, url, htmlUrl: data.html_url || '' };
}

/**
 * Install / update the sing-box core.
 *  - mode 'pinned' (default when the binary is missing): installs CURRENT_VERSION, the version
 *    this app's generated config was tested with.
 *  - mode 'latest': installs the newest GitHub release.
 */
async function installEngine({ mode = 'pinned', proxyPort = null, onStatus = () => {} } = {}) {
  let version = CURRENT_VERSION;
  let tag = `v${CURRENT_VERSION}`;
  let name = assetName(version, process.platform, process.arch);
  const urls = [];
  if (mode === 'latest') {
    onStatus('در حال بررسی آخرین نسخه...');
    try {
      const info = await getLatestRelease({ proxyPort });
      version = info.version; tag = info.tag; name = info.name; urls.push(info.url);
    } catch {
      // GitHub API is often blocked - fall back to the pinned version
    }
  }
  const base = `https://github.com/SagerNet/sing-box/releases/download/${tag}/${name}`;
  if (!urls.includes(base)) urls.push(base);

  onStatus(`در حال دانلود sing-box ${version}...`);
  const { buffer } = await downloadAny(urls, {
    proxyPort,
    onProgress: (got, total) => total && onStatus(`دانلود sing-box ${version}: ${Math.round((got / total) * 100)}%`),
  });

  const tmpRoot = tmpWorkDir('sayeban-singbox-');
  try {
    const archivePath = path.join(tmpRoot, name);
    fs.writeFileSync(archivePath, buffer);
    const extractDir = path.join(tmpRoot, 'extracted');
    onStatus('در حال استخراج...');
    extractArchive(archivePath, extractDir);

    const bin = findFile(extractDir, binaryName());
    if (!bin) throw new Error('فایل sing-box داخل آرشیو پیدا نشد');

    const target = engineBinaryPath();
    const targetDir = path.dirname(target);
    fs.mkdirSync(targetDir, { recursive: true });
    try {
      if (fs.existsSync(target + '.bak')) fs.unlinkSync(target + '.bak');
      if (fs.existsSync(target)) fs.renameSync(target, target + '.bak');
    } catch {}
    fs.copyFileSync(bin, target);
    if (process.platform !== 'win32') { try { fs.chmodSync(target, 0o755); } catch {} }

    // companion libraries that ship next to the binary
    const srcDir = path.dirname(bin);
    for (const lib of (process.platform === 'win32' ? ['libcronet.dll'] : ['libcronet.so'])) {
      const src = path.join(srcDir, lib);
      if (fs.existsSync(src)) { try { fs.copyFileSync(src, path.join(targetDir, lib)); } catch {} }
    }

    // wintun.dll is required for TUN mode on Windows
    if (process.platform === 'win32' && !fs.existsSync(path.join(targetDir, 'wintun.dll'))) {
      try {
        onStatus('در حال دانلود wintun.dll...');
        const w = await downloadAny([`https://www.wintun.net/builds/wintun-${WINTUN_VERSION}.zip`], { proxyPort });
        const wzip = path.join(tmpRoot, 'wintun.zip');
        fs.writeFileSync(wzip, w.buffer);
        const wdir = path.join(tmpRoot, 'wintun');
        extractArchive(wzip, wdir);
        const wa = process.arch === 'ia32' ? 'x86' : process.arch === 'arm64' ? 'arm64' : 'amd64';
        const dll = path.join(wdir, 'wintun', 'bin', wa, 'wintun.dll');
        if (fs.existsSync(dll)) fs.copyFileSync(dll, path.join(targetDir, 'wintun.dll'));
      } catch {
        // non-fatal: only needed for TUN mode
      }
    }
    return { ok: true, version, tag, target };
  } finally {
    try { fs.rmSync(tmpRoot, { recursive: true, force: true }); } catch {}
  }
}

// Backwards compatible name used by the "update core" action.
async function installUpdate(opts = {}) {
  return installEngine({ mode: 'latest', ...opts });
}

/* --------------------------------- Tor ----------------------------------- */

async function resolveTorVersion(proxyPort) {
  try {
    const buf = await httpGetBuffer('https://aus1.torproject.org/torbrowser/update_3/release/downloads.json', { proxyPort, timeout: 10000 });
    const json = JSON.parse(buf.toString('utf8'));
    if (json && json.version) return String(json.version).trim();
  } catch {}
  return TOR_FALLBACK_VERSION;
}

/** Downloads the Tor Expert Bundle into resources/bin/<platform>-<arch>/tor */
async function installTor({ proxyPort = null, onStatus = () => {} } = {}) {
  const torOs = { linux: 'linux', darwin: 'macos', win32: 'windows' }[process.platform];
  const torArch = { x64: 'x86_64', arm64: 'aarch64', ia32: 'i686' }[process.arch];
  if (!torOs || !torArch) throw new Error('این سیستم‌عامل/معماری برای Tor داخلی پشتیبانی نمی‌شود.');

  onStatus('در حال بررسی نسخه Tor...');
  const ver = await resolveTorVersion(proxyPort);
  const file = `tor-expert-bundle-${torOs}-${torArch}-${ver}.tar.gz`;
  const urls = [
    `https://archive.torproject.org/tor-package-archive/torbrowser/${ver}/${file}`,
    `https://dist.torproject.org/torbrowser/${ver}/${file}`,
  ];
  onStatus(`در حال دانلود Tor ${ver}...`);
  const { buffer } = await downloadAny(urls, {
    proxyPort,
    onProgress: (got, total) => total && onStatus(`دانلود Tor ${ver}: ${Math.round((got / total) * 100)}%`),
  });

  const tmpRoot = tmpWorkDir('sayeban-tor-');
  try {
    const archive = path.join(tmpRoot, file);
    fs.writeFileSync(archive, buffer);
    const extractDir = path.join(tmpRoot, 'x');
    onStatus('در حال استخراج Tor...');
    extractArchive(archive, extractDir);

    const torSrc = fs.existsSync(path.join(extractDir, 'tor')) ? path.join(extractDir, 'tor') : extractDir;
    const dest = path.join(resourcesDir(), 'bin', platformKey(), 'tor');
    fs.mkdirSync(dest, { recursive: true });
    fs.cpSync(torSrc, dest, { recursive: true });
    // GeoIP databases (needed for the "exit countries" option) live in ../data in the bundle
    const dataSrc = path.join(extractDir, 'data');
    if (fs.existsSync(dataSrc)) fs.cpSync(dataSrc, path.join(dest, 'data'), { recursive: true });

    const exe = path.join(dest, process.platform === 'win32' ? 'tor.exe' : 'tor');
    if (!fs.existsSync(exe)) throw new Error('فایل tor داخل آرشیو پیدا نشد');
    if (process.platform !== 'win32') {
      try { fs.chmodSync(exe, 0o755); } catch {}
      const pt = path.join(dest, 'pluggable_transports');
      if (fs.existsSync(pt)) for (const f of fs.readdirSync(pt)) { try { fs.chmodSync(path.join(pt, f), 0o755); } catch {} }
    }
    return { ok: true, version: ver, target: exe };
  } finally {
    try { fs.rmSync(tmpRoot, { recursive: true, force: true }); } catch {}
  }
}

/* ----------------------------- Free Sidecars ----------------------------- */

const SIDECAR_INSTALLERS = {
  psiphon: {
    id: 'psiphon',
    label: 'Psiphon Tunnel Core',
    binBase: 'psiphon-tunnel-core',
    repo: 'Psiphon-Labs/psiphon-tunnel-core-binaries',
  },
  dnstt: {
    id: 'dnstt',
    label: 'DNSTT DNS Tunnel Client',
    binBase: 'dnstt-client',
    repo: 'bugfloyd/dnstt-client-builds',
  },
  i2p: {
    id: 'i2p',
    label: 'I2Pd Anonymous Router',
    binBase: 'i2pd',
    repo: 'PurpleI2P/i2pd',
  },
  icmp: {
    id: 'icmp',
    label: 'ICMP Tunnel (ptunnel-ng)',
    binBase: 'ptunnel-ng',
    repo: 'utoni/ptunnel-ng',
  },
  cloudflared: {
    id: 'cloudflared',
    label: 'Cloudflare Quick Relay (cloudflared)',
    binBase: 'cloudflared',
    repo: 'cloudflare/cloudflared',
  },
  openvpn: {
    id: 'openvpn',
    label: 'OpenVPN Client (VPNGate)',
    binBase: 'openvpn',
    repo: 'OpenVPN/openvpn',
  },
  hysteria: {
    id: 'hysteria',
    label: 'Hysteria2 Standalone Core',
    binBase: 'hysteria',
    repo: 'apernet/hysteria',
  },
  gost: {
    id: 'gost',
    label: 'GoST v3 Tunnel Core',
    binBase: 'gost',
    repo: 'go-gost/gost',
  },
  slipstream: {
    id: 'slipstream',
    label: 'Slipstream QUIC Client',
    binBase: 'slipstream-client',
    repo: 'Mygod/slipstream-rust',
  },
  naive: {
    id: 'naive',
    label: 'NaiveProxy Client',
    binBase: 'naive',
    repo: 'klzgrad/naiveproxy',
  },
  amneziawg: {
    id: 'amneziawg',
    label: 'AmneziaWG Client',
    binBase: 'amneziawg-go',
    repo: 'amnezia-vpn/amneziawg-windows-client',
  },
  aether: {
    id: 'aether',
    label: 'Aether (MASQUE/WARP)',
    binBase: 'aether',
    repo: 'CluvexStudio/Aether',
  },
  'arman-vpn': {
    id: 'arman-vpn',
    label: 'Arman VPN Core (Firefox VPN)',
    binBase: 'arman-vpn-core',
    repo: 'armanlife/arman-vpn-client',
  },
};

function selectReleaseAsset(assets = [], patterns = [], excludePattern = null) {
  for (const pat of patterns) {
    const found = (assets || []).find((a) => a && a.name && pat.test(a.name) && (!excludePattern || !excludePattern.test(a.name)));
    if (found) return found;
  }
  return null;
}

function buildSidecarDownloadSpec(kind, plat = process.platform, arch = process.arch) {
  const isWin = plat === 'win32';
  const isMac = plat === 'darwin';
  const isArm64 = arch === 'arm64';
  const goArch = isArm64 ? 'arm64' : (arch === 'ia32' ? '386' : 'amd64');
  const ext = isWin ? '.exe' : '';

  if (kind === 'psiphon') {
    const urls = isWin
      ? [
          `https://github.com/Psiphon-Labs/psiphon-tunnel-core-binaries/raw/master/windows/psiphon-tunnel-core-${isArm64 ? 'arm64' : 'x86_64'}.exe`,
          'https://github.com/Psiphon-Labs/psiphon-tunnel-core-binaries/raw/master/windows/psiphon-tunnel-core-i686.exe',
        ]
      : isMac
        ? ['https://github.com/Psiphon-Labs/psiphon-tunnel-core-binaries/raw/master/macos/psiphon-tunnel-core']
        : [`https://github.com/Psiphon-Labs/psiphon-tunnel-core-binaries/raw/master/linux/psiphon-tunnel-core-${isArm64 ? 'arm64' : 'x86_64'}`];
    return { binName: `psiphon-tunnel-core${ext}`, directUrls: urls, isArchive: false };
  }

  if (kind === 'cloudflared') {
    const osName = isWin ? 'windows' : isMac ? 'darwin' : 'linux';
    const file = isMac
      ? `cloudflared-darwin-${goArch}.tgz`
      : `cloudflared-${osName}-${goArch}${ext}`;
    return {
      binName: `cloudflared${ext}`,
      directUrls: [`https://github.com/cloudflare/cloudflared/releases/latest/download/${file}`],
      isArchive: isMac,
    };
  }

  if (kind === 'i2p') {
    const patterns = isWin
      ? [isArm64 ? /i2pd.*win.*arm64.*\.zip$/i : /i2pd.*win64.*\.zip$/i, /win.*\.zip$/i]
      : isMac
        ? [/osx.*\.tar\.gz$/i, /darwin.*\.(tar\.gz|zip)$/i]
        : [isArm64 ? /linux.*arm64.*\.(tar\.gz|zip)$/i : /linux.*(amd64|x86_64).*\.(tar\.gz|zip)$/i];
    return {
      binName: `i2pd${ext}`,
      releaseApi: 'https://api.github.com/repos/PurpleI2P/i2pd/releases/latest',
      assetPatterns: patterns,
      isArchive: true,
    };
  }

  if (kind === 'icmp') {
    const patterns = isWin
      ? [/win.*\.(zip|exe)$/i, /mingw.*\.zip$/i]
      : isMac
        ? [/darwin|macos/i]
        : [isArm64 ? /linux.*(arm64|aarch64).*\.(tar\.gz|zip)$/i : /linux.*(x86_64|amd64).*\.(tar\.gz|zip)$/i];
    return {
      binName: `ptunnel-ng${ext}`,
      releaseApi: 'https://api.github.com/repos/utoni/ptunnel-ng/releases/latest',
      assetPatterns: patterns,
      isArchive: true,
    };
  }

  if (kind === 'dnstt') {
    const osName = isWin ? 'windows' : isMac ? 'darwin' : 'linux';
    return {
      binName: `dnstt-client${ext}`,
      directUrls: [
        `https://dnstt.network/dnstt-client-${osName}-${goArch}${ext}`,
        `https://github.com/Mygod/dnstt/releases/latest/download/dnstt-client-${osName}-${goArch}${ext}`,
      ],
      isArchive: false,
    };
  }

  if (kind === 'openvpn') {
    const patterns = isWin
      ? [isArm64 ? /openvpn.*(arm64|aarch64).*\.(zip|tar\.gz)$/i : /openvpn.*(amd64|x86_64|win64).*\.(zip|tar\.gz)$/i, /openvpn.*win.*\.(zip)$/i]
      : isMac
        ? [/openvpn.*(darwin|macos).*\.(tar\.gz|tgz|zip)$/i]
        : [isArm64 ? /openvpn.*linux.*(arm64|aarch64).*\.(tar\.gz|tgz|zip)$/i : /openvpn.*linux.*(amd64|x86_64).*\.(tar\.gz|tgz|zip)$/i];
    const installHint = isWin
      ? 'winget install OpenVPNTechnologies.OpenVPNConnect'
      : isMac
        ? 'brew install openvpn'
        : 'sudo apt install -y openvpn';
    return {
      binName: `openvpn${ext}`,
      releaseApi: 'https://api.github.com/repos/OpenVPN/openvpn/releases/latest',
      assetPatterns: patterns,
      isArchive: true,
      installHint,
    };
  }

  if (kind === 'slipstream') {
    const patterns = isWin
      ? [isArm64 ? /win(dows)?[-_]?arm64.*\.(zip|exe)$/i : /win(dows)?[-_]?(x86_64|amd64|x64).*\.(zip|exe)$/i, /win.*\.(zip|exe)$/i]
      : isMac
        ? [isArm64 ? /(darwin|macos).*(arm64|aarch64).*\.(tar\.gz|tgz|zip)$/i : /(darwin|macos).*(x86_64|amd64|x64).*\.(tar\.gz|tgz|zip)$/i]
        : [isArm64 ? /linux.*(arm64|aarch64).*\.(tar\.gz|tgz|zip)$/i : /linux.*(x86_64|amd64|x64).*\.(tar\.gz|tgz|zip)$/i];
    return {
      binName: `slipstream-client${ext}`,
      releaseApi: 'https://api.github.com/repos/Mygod/slipstream-rust/releases/latest',
      assetPatterns: patterns,
      isArchive: true,
    };
  }

  if (kind === 'naive' || kind === 'naiveproxy') {
    const patterns = isWin
      ? [isArm64 ? /naiveproxy.*win-arm64\.zip$/i : (arch === 'ia32' ? /naiveproxy.*win-x86\.zip$/i : /naiveproxy.*win-x64\.zip$/i)]
      : isMac
        ? [isArm64 ? /naiveproxy.*mac-arm64\.tar\.xz$/i : /naiveproxy.*mac-x64\.tar\.xz$/i]
        : [isArm64 ? /naiveproxy.*linux-arm64\.tar\.xz$/i : /naiveproxy.*linux-x64\.tar\.xz$/i];
    return {
      binName: `naive${ext}`,
      releaseApi: 'https://api.github.com/repos/klzgrad/naiveproxy/releases/latest',
      assetPatterns: patterns,
      isArchive: true,
    };
  }

  if (kind === 'amneziawg') {
    const patterns = isWin
      ? [isArm64 ? /amneziawg.*arm64.*\.(zip|msi|exe)$/i : /amneziawg.*(amd64|x64).*\.(zip|msi|exe)$/i, /amneziawg.*\.(zip|exe)$/i]
      : [/amneziawg.*linux.*(amd64|x86_64|arm64).*\.(tar\.gz|zip)$/i];
    return {
      binName: `amneziawg-go${ext}`,
      releaseApi: isWin
        ? 'https://api.github.com/repos/amnezia-vpn/amneziawg-windows-client/releases/latest'
        : 'https://api.github.com/repos/amnezia-vpn/amneziawg-go/releases/latest',
      assetPatterns: patterns,
      isArchive: true,
      installHint: isWin
        ? 'https://github.com/amnezia-vpn/amneziawg-windows-client/releases/latest'
        : 'go install github.com/amnezia-vpn/amneziawg-go@latest',
    };
  }

  if (kind === 'aether') {
    const patterns = isWin
      ? [isArm64 ? /aether.*win(dows)?.*(arm64|aarch64).*\.zip$/i : /aether.*win(dows)?.*(x86_64|amd64|x64).*\.zip$/i, /aether.*win.*\.zip$/i]
      : isMac
        ? [isArm64 ? /aether.*(darwin|macos).*(arm64|aarch64).*\.(tar\.gz|zip)$/i : /aether.*(darwin|macos).*(x86_64|amd64|x64).*\.(tar\.gz|zip)$/i]
        : [isArm64 ? /aether.*linux.*(arm64|aarch64)\.tar\.gz$/i : /aether.*linux.*x86_64\.tar\.gz$/i, /aether.*linux.*musl\.tar\.gz$/i];
    return {
      binName: `aether${ext}`,
      releaseApi: 'https://api.github.com/repos/CluvexStudio/Aether/releases/latest',
      assetPatterns: patterns,
      isArchive: true,
      installHint: 'https://github.com/CluvexStudio/Aether/releases/latest',
    };
  }

  if (kind === 'arman-vpn') {
    const patterns = isWin
      ? [
          isArm64 ? /arman-vpn-core.*win(dows)?.*(arm64|aarch64).*\.zip$/i : /arman-vpn-core.*win(dows)?.*(amd64|x64|x86_64).*\.zip$/i,
          isArm64 ? /arman-vpn.*portable.*(arm64|aarch64).*\.zip$/i : /arman-vpn.*portable.*(x64|amd64|x86_64|win).*\.zip$/i,
          isArm64 ? /arman-vpn.*win(dows)?.*(arm64|aarch64).*\.zip$/i : /arman-vpn.*win(dows)?.*(x64|amd64|x86_64).*\.zip$/i,
          /arman-vpn.*win(dows)?.*\.zip$/i,
          isArm64 ? /arman-vpn-core.*win(dows)?.*(arm64|aarch64).*\.exe$/i : /arman-vpn-core.*win(dows)?.*(amd64|x64|x86_64).*\.exe$/i,
          /arman-vpn-core.*\.exe$/i,
        ]
      : isMac
        ? [
            isArm64 ? /arman-vpn-core.*(darwin|macos).*arm64.*\.(tar\.gz|zip)$/i : /arman-vpn-core.*(darwin|macos).*(amd64|x86_64|x64).*\.(tar\.gz|zip)$/i,
            /arman-vpn.*(macos|darwin).*\.(tar\.gz|zip)$/i,
          ]
        : [
            isArm64 ? /arman-vpn-core.*linux.*(arm64|aarch64)\.tar\.gz$/i : /arman-vpn-core.*linux.*(amd64|x86_64)\.tar\.gz$/i,
            isArm64 ? /arman-vpn.*linux.*(arm64|aarch64)\.tar\.gz$/i : /arman-vpn.*linux.*(amd64|x86_64)\.tar\.gz$/i,
          ];
    return {
      binName: `arman-vpn-core${ext}`,
      releaseApi: 'https://api.github.com/repos/armanlife/arman-vpn-client/releases/latest',
      assetPatterns: patterns,
      excludePattern: /(setup|installer|uninstall|\.msi$|\.blockmap$|\.sha256)/i,
      isArchive: false,
      installHint: 'https://github.com/armanlife/arman-vpn-client/releases/latest',
    };
  }

  if (kind === 'hysteria' || kind === 'gost') {
    const { buildExtraCoreDownloadSpec } = require('./v22-suite');
    return buildExtraCoreDownloadSpec(kind, plat, arch);
  }

  throw new Error(`نوع باینری «${kind}» پشتیبانی نمی‌شود`);
}

async function installSidecar(kind, {
  proxyPort = null,
  onStatus = () => {},
  downloadFn = null,
  httpGetFn = null,
} = {}) {
  const meta = SIDECAR_INSTALLERS[kind];
  if (!meta) throw new Error(`ابزار «${kind}» برای نصب خودکار شناخته شده نیست.`);

  const spec = buildSidecarDownloadSpec(kind);
  const fetcher = httpGetFn || httpGetBuffer;
  const downloader = downloadFn || downloadAny;
  const urls = [...(spec.directUrls || [])];
  let version = 'latest';
  let chosenAssetName = spec.binName;

  if (spec.releaseApi) {
    onStatus(`در حال بررسی آخرین نسخه ${meta.label}...`);
    try {
      const apiBuf = await fetcher(spec.releaseApi, { proxyPort, timeout: 15000 });
      const data = JSON.parse(apiBuf.toString('utf8'));
      if (data && data.tag_name) version = String(data.tag_name).replace(/^v/, '');
      const asset = selectReleaseAsset(data.assets || [], spec.assetPatterns || [], spec.excludePattern || null);
      if (asset && asset.browser_download_url) {
        urls.unshift(asset.browser_download_url);
        chosenAssetName = asset.name;
      }
    } catch {
      // fall through to url list check
    }
  }

  if (!urls.length) {
    const hintMsg = spec.installHint ? ` یا با دستور «${spec.installHint}» نصب کنید.` : '';
    throw new Error(`آرشیو قابل استخراج آماده برای ${meta.label} روی این سیستم‌عامل (${platformKey()}) یافت نشد؛ لطفاً فایل ${spec.binName} را دستی در مسیر resources/bin/${platformKey()}/ قرار دهید${hintMsg}`);
  }

  onStatus(`در حال دانلود ${meta.label}...`);
  const { buffer, url: downloadedUrl } = await downloader(urls, {
    proxyPort,
    onProgress: (got, total) => total && onStatus(`دانلود ${meta.label}: ${Math.round((got / total) * 100)}%`),
  });

  if (kind === 'arman-vpn' && /(setup|installer|uninstall)/i.test(chosenAssetName)) {
    throw new Error(`فایل پیدا شده (${chosenAssetName}) نصاب سیستمی است و نسخه Portable نیست. لطفاً فایل Portable (.zip) را از ${spec.installHint} دانلود و در resources/bin/${platformKey()}/ قرار دهید.`);
  }

  const destDir = path.join(resourcesDir(), 'bin', platformKey());
  fs.mkdirSync(destDir, { recursive: true });
  const targetExe = path.join(destDir, spec.binName);

  // Detect real archive format by magic bytes first, then by filename/extension
  const isZipMagic = buffer && buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && (buffer[2] === 0x03 || buffer[2] === 0x05);
  const isGzMagic = buffer && buffer.length >= 2 && buffer[0] === 0x1f && buffer[1] === 0x8b;
  const isPeMagic = buffer && buffer.length >= 2 && buffer[0] === 0x4d && buffer[1] === 0x5a;
  const looksArchive = isZipMagic || isGzMagic || (!isPeMagic && (spec.isArchive || /\.(zip|tar\.gz|tgz)$/i.test(chosenAssetName) || /\.(zip|tar\.gz|tgz)$/i.test(downloadedUrl || '')));
  if (!looksArchive) {
    try { if (fs.existsSync(targetExe)) fs.unlinkSync(targetExe); } catch {}
    fs.writeFileSync(targetExe, buffer);
    if (process.platform !== 'win32') {
      try { fs.chmodSync(targetExe, 0o755); } catch {}
    }
    try { fs.writeFileSync(`${targetExe}.version`, String(version || 'installed'), 'utf8'); } catch {}
    return { ok: true, kind, version, target: targetExe };
  }

  const tmpRoot = tmpWorkDir(`sayeban-${kind}-`);
  try {
    const extArchive = (isZipMagic || /\.zip$/i.test(chosenAssetName) || /\.zip$/i.test(downloadedUrl || ''))
      ? '.zip'
      : (/\.tar\.xz$/i.test(chosenAssetName) ? '.tar.xz' : '.tar.gz');
    const archivePath = path.join(tmpRoot, `${kind}${extArchive}`);
    fs.writeFileSync(archivePath, buffer);
    const extractDir = path.join(tmpRoot, 'extracted');
    onStatus(`در حال استخراج ${meta.label}...`);
    extractArchive(archivePath, extractDir);

    let bin = findFile(extractDir, spec.binName) || findFile(extractDir, meta.binBase);
    if (!bin && kind === 'arman-vpn') {
      const altNames = ['arman-vpn-core.exe', 'arman-vpn-core', 'arman-vpn.exe', 'arman-vpn', 'arman_vpn_core.exe', 'arman_vpn_core', 'arman-vpn-client.exe', 'arman-vpn-client'];
      for (const alt of altNames) {
        bin = findFile(extractDir, alt);
        if (bin) break;
      }
      if (!bin) {
        const walkMatch = (d) => {
          let entries = [];
          try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return null; }
          for (const e of entries) {
            const full = path.join(d, e.name);
            if (e.isDirectory()) {
              const inner = walkMatch(full);
              if (inner) return inner;
            } else if (/arman.*vpn/i.test(e.name) && !/(setup|installer|uninstall)/i.test(e.name) && !/\.(sh|txt|md|json|yaml|yml|dll|so|dylib|png|svg|ico|pdb)$/i.test(e.name)) {
              return full;
            }
          }
          return null;
        };
        bin = walkMatch(extractDir);
      }
    }
    if (!bin && kind === 'aether') {
      for (const alt of ['aether.exe', 'aether', 'aether-core.exe', 'aether-core', 'aether-cli.exe', 'aether-cli']) {
        bin = findFile(extractDir, alt);
        if (bin) break;
      }
    }
    if (!bin) throw new Error(`فایل اجرایی ${spec.binName} داخل آرشیو دانلودشده پیدا نشد`);
    try { if (fs.existsSync(targetExe)) fs.unlinkSync(targetExe); } catch {}
    fs.copyFileSync(bin, targetExe);
    if (kind === 'arman-vpn') {
      const binDir = path.dirname(bin);
      const companionRe = /^(lib)?(cronet|wintun|wireguard|arman).*\.(dll|so(\.\d+)*|dylib)$/i;
      try {
        for (const e of fs.readdirSync(binDir, { withFileTypes: true })) {
          if (!e.isFile() || !companionRe.test(e.name)) continue;
          const srcLib = path.join(binDir, e.name);
          const dstLib = path.join(destDir, e.name);
          if (path.resolve(srcLib) === path.resolve(dstLib)) continue;
          try { fs.copyFileSync(srcLib, dstLib); } catch {}
        }
      } catch {}
    }
    if (process.platform !== 'win32') {
      try { fs.chmodSync(targetExe, 0o755); } catch {}
    }
    try { fs.writeFileSync(`${targetExe}.version`, String(version || 'installed'), 'utf8'); } catch {}
    return { ok: true, kind, version, target: targetExe };
  } finally {
    try { fs.rmSync(tmpRoot, { recursive: true, force: true }); } catch {}
  }
}

/* ------------------------------- Xray Core -------------------------------- */

function buildXrayDownloadSpec(plat = process.platform, arch = process.arch) {
  const osPart = plat === 'win32' ? 'windows' : (plat === 'darwin' ? 'macos' : 'linux');
  let archPart = '64';
  if (arch === 'arm64') archPart = 'arm64-v8a';
  else if (arch === 'ia32') archPart = '32';
  const asset = `Xray-${osPart}-${archPart}.zip`;
  return {
    asset,
    binName: plat === 'win32' ? 'xray.exe' : 'xray',
    releaseApi: 'https://api.github.com/repos/XTLS/Xray-core/releases/latest',
    latestUrl: `https://github.com/XTLS/Xray-core/releases/latest/download/${asset}`,
    fallbackUrl: `https://github.com/XTLS/Xray-core/releases/download/v${XRAY_FALLBACK_VERSION}/${asset}`,
  };
}

async function installXray({ proxyPort = null, onStatus = () => {} } = {}) {
  const spec = buildXrayDownloadSpec();
  let version = 'latest';
  const urls = [spec.latestUrl, spec.fallbackUrl];

  onStatus('در حال بررسی آخرین نسخه Xray-core...');
  try {
    const apiBuf = await httpGetBuffer(spec.releaseApi, { proxyPort, timeout: 12000 });
    const data = JSON.parse(apiBuf.toString('utf8'));
    if (data && data.tag_name) version = String(data.tag_name).replace(/^v/, '');
    const asset = (data.assets || []).find((a) => a && a.name === spec.asset);
    if (asset && asset.browser_download_url) urls.unshift(asset.browser_download_url);
  } catch {
    // fallback to latest direct redirect
  }

  onStatus(`در حال دانلود Xray-core (${version})...`);
  const { buffer } = await downloadAny(urls, {
    proxyPort,
    onProgress: (got, total) => total && onStatus(`دانلود Xray-core: ${Math.round((got / total) * 100)}%`),
  });

  const tmpRoot = tmpWorkDir('sayeban-xray-');
  try {
    const archivePath = path.join(tmpRoot, spec.asset);
    fs.writeFileSync(archivePath, buffer);
    const extractDir = path.join(tmpRoot, 'extracted');
    onStatus('در حال استخراج Xray-core...');
    extractArchive(archivePath, extractDir);

    const bin = findFile(extractDir, xrayBinaryName());
    if (!bin) throw new Error('فایل اجرایی xray داخل آرشیو پیدا نشد');

    const target = xrayBinaryPath();
    const targetDir = path.dirname(target);
    fs.mkdirSync(targetDir, { recursive: true });
    try {
      if (fs.existsSync(target + '.bak')) fs.unlinkSync(target + '.bak');
      if (fs.existsSync(target)) fs.renameSync(target, target + '.bak');
    } catch {}
    fs.copyFileSync(bin, target);
    if (process.platform !== 'win32') { try { fs.chmodSync(target, 0o755); } catch {} }

    for (const dat of ['geoip.dat', 'geosite.dat']) {
      const foundDat = findFile(extractDir, dat);
      if (foundDat) {
        try { fs.copyFileSync(foundDat, path.join(targetDir, dat)); } catch {}
      }
    }
    return { ok: true, version, target };
  } finally {
    try { fs.rmSync(tmpRoot, { recursive: true, force: true }); } catch {}
  }
}

/* ------------------------------ Mihomo Core ------------------------------- */

function buildMihomoDownloadSpec(plat = process.platform, arch = process.arch) {
  const osPart = plat === 'win32' ? 'windows' : (plat === 'darwin' ? 'darwin' : 'linux');
  let archPart = 'amd64';
  if (arch === 'arm64') archPart = 'arm64';
  else if (arch === 'ia32') archPart = '386';
  const ext = plat === 'win32' ? 'zip' : 'gz';
  const asset = `mihomo-${osPart}-${archPart}-v${MIHOMO_FALLBACK_VERSION}.${ext}`;
  return {
    osPart,
    archPart,
    ext,
    asset,
    binName: plat === 'win32' ? 'mihomo.exe' : 'mihomo',
    releaseApi: 'https://api.github.com/repos/MetaCubeX/mihomo/releases/latest',
    fallbackUrl: `https://github.com/MetaCubeX/mihomo/releases/download/v${MIHOMO_FALLBACK_VERSION}/${asset}`,
  };
}

async function installMihomo({ proxyPort = null, onStatus = () => {} } = {}) {
  const spec = buildMihomoDownloadSpec();
  let version = MIHOMO_FALLBACK_VERSION;
  const urls = [spec.fallbackUrl];

  onStatus('در حال بررسی آخرین نسخه Mihomo (Clash Meta)...');
  try {
    const apiBuf = await httpGetBuffer(spec.releaseApi, { proxyPort, timeout: 12000 });
    const data = JSON.parse(apiBuf.toString('utf8'));
    if (data && data.tag_name) version = String(data.tag_name).replace(/^v/, '');
    const prefix = `mihomo-${spec.osPart}-${spec.archPart}-`;
    const asset = (data.assets || []).find((a) => a && a.name && a.name.startsWith(prefix) && a.name.endsWith(`.${spec.ext}`) && !/compatible|go1|alpha/i.test(a.name))
      || (data.assets || []).find((a) => a && a.name && a.name.startsWith(prefix) && a.name.endsWith(`.${spec.ext}`));
    if (asset && asset.browser_download_url) urls.unshift(asset.browser_download_url);
  } catch {
    // fallback to known release URL
  }

  onStatus(`در حال دانلود Mihomo (${version})...`);
  const { buffer, url: usedUrl } = await downloadAny(urls, {
    proxyPort,
    onProgress: (got, total) => total && onStatus(`دانلود Mihomo: ${Math.round((got / total) * 100)}%`),
  });

  const target = mihomoBinaryPath();
  const targetDir = path.dirname(target);
  fs.mkdirSync(targetDir, { recursive: true });
  const tmpRoot = tmpWorkDir('sayeban-mihomo-');
  try {
    const usedName = path.basename(String(usedUrl || spec.asset).split('?')[0]);
    const archivePath = path.join(tmpRoot, usedName || spec.asset);
    fs.writeFileSync(archivePath, buffer);
    let binSrc = archivePath;
    if (archivePath.endsWith('.gz') && !archivePath.endsWith('.tar.gz')) {
      const zlib = require('zlib');
      binSrc = path.join(tmpRoot, mihomoBinaryName());
      fs.writeFileSync(binSrc, zlib.gunzipSync(buffer));
    } else {
      const extractDir = path.join(tmpRoot, 'extracted');
      onStatus('در حال استخراج Mihomo...');
      extractArchive(archivePath, extractDir);
      const found = findFile(extractDir, mihomoBinaryName())
        || fs.readdirSync(extractDir).map((f) => path.join(extractDir, f)).find((p) => /mihomo/i.test(path.basename(p)) && fs.statSync(p).isFile());
      if (!found) throw new Error('فایل اجرایی mihomo داخل آرشیو پیدا نشد');
      binSrc = found;
    }
    try {
      if (fs.existsSync(target + '.bak')) fs.unlinkSync(target + '.bak');
      if (fs.existsSync(target)) fs.renameSync(target, target + '.bak');
    } catch {}
    fs.copyFileSync(binSrc, target);
    if (process.platform !== 'win32') { try { fs.chmodSync(target, 0o755); } catch {} }
    return { ok: true, version, target };
  } finally {
    try { fs.rmSync(tmpRoot, { recursive: true, force: true }); } catch {}
  }
}

module.exports = {
  CURRENT_VERSION,
  XRAY_FALLBACK_VERSION,
  MIHOMO_FALLBACK_VERSION,
  SIDECAR_INSTALLERS,
  getLatestRelease,
  installUpdate,
  installEngine,
  installXray,
  buildXrayDownloadSpec,
  installMihomo,
  buildMihomoDownloadSpec,
  installTor,
  buildSidecarDownloadSpec,
  selectReleaseAsset,
  installSidecar,
  httpGetBuffer,
};
