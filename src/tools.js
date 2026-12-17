'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const https = require('https');
const tls = require('tls');
const { spawnSync } = require('child_process');
const { resourcesDir, platformKey, engineBinaryPath } = require('./paths');

const CURRENT_VERSION = '1.14.9';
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
      const r = spawnSync('powershell.exe', ['-NoProfile', '-Command',
        `Expand-Archive -LiteralPath '${q(archivePath)}' -DestinationPath '${q(destDir)}' -Force`], { stdio: 'pipe' });
      if (r.status !== 0) throw new Error(`Extract failed: ${(r.stderr || '').toString()}`);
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
      else if (e.name === name) { found = full; return; }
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

module.exports = { CURRENT_VERSION, getLatestRelease, installUpdate, installEngine, installTor, httpGetBuffer };
