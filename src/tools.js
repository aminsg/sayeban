'use strict';

const fs = require('fs');
const path = require('path');
const https = require('https');
const { spawnSync } = require('child_process');
const { resourcesDir, platformKey, engineBinaryPath } = require('./paths');

const CURRENT_VERSION = '1.14.9';

function assetName(version, plat, arch) {
  const v = version.replace(/^v/, '');
  if (plat === 'win32') {
    const a = arch === 'arm64' ? 'arm64' : 'amd64';
    return `sing-box-${v}-windows-${a}.zip`;
  }
  if (plat === 'darwin') {
    const a = arch === 'arm64' ? 'arm64' : 'amd64';
    return `sing-box-${v}-darwin-${a}.tar.gz`;
  }
  // linux
  const a = arch === 'arm64' ? 'arm64' : 'amd64';
  return `sing-box-${v}-linux-${a}.tar.gz`;
}

function binaryName() {
  return process.platform === 'win32' ? 'sing-box.exe' : 'sing-box';
}

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': 'Sayeban' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return fetchJson(res.headers.location).then(resolve, reject);
      }
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
      });
    });
    req.on('error', reject);
    req.setTimeout(15000, () => { req.destroy(new Error('timeout')); });
  });
}

function downloadFile(url, dest) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    const get = (u) => {
      https.get(u, { headers: { 'User-Agent': 'Sayeban' } }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          return get(res.headers.location);
        }
        if (res.statusCode !== 200) {
          file.close();
          try { fs.unlinkSync(dest); } catch {}
          return reject(new Error(`HTTP ${res.statusCode}`));
        }
        res.pipe(file);
        file.on('finish', () => file.close(() => resolve()));
      }).on('error', (e) => {
        file.close();
        try { fs.unlinkSync(dest); } catch {}
        reject(e);
      });
    };
    get(url);
  });
}

async function getLatestRelease() {
  const data = await fetchJson('https://api.github.com/repos/SagerNet/sing-box/releases/latest');
  const tag = data.tag_name || '';
  const version = tag.replace(/^v/, '');
  const plat = process.platform;
  const arch = process.arch;
  const name = assetName(version, plat, arch);
  const asset = (data.assets || []).find((a) => a.name === name);
  const url = asset ? asset.browser_download_url : `https://github.com/SagerNet/sing-box/releases/download/${tag}/${name}`;
  return { tag, version, name, url, htmlUrl: data.html_url || '' };
}

function findBinary(dir) {
  const name = binaryName();
  let found = null;
  function walk(d) {
    if (found) return;
    let entries;
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.name === name) { found = full; return; }
    }
  }
  walk(dir);
  return found;
}

async function installUpdate() {
  const running = false;
  const info = await getLatestRelease();
  if (!info.version) throw new Error('Could not determine latest version');

  const tmpRoot = path.join(require('os').tmpdir(), `sayeban-singbox-${Date.now()}`);
  fs.mkdirSync(tmpRoot, { recursive: true });
  const archivePath = path.join(tmpRoot, info.name);
  const extractDir = path.join(tmpRoot, 'extracted');
  fs.mkdirSync(extractDir, { recursive: true });

  await downloadFile(info.url, archivePath);

  // Extract
  if (info.name.endsWith('.zip')) {
    const r = spawnSync('powershell.exe', ['-NoProfile', '-Command', `Expand-Archive -LiteralPath '${archivePath.replace(/'/g, "''")}' -DestinationPath '${extractDir.replace(/'/g, "''")}' -Force`], { stdio: 'pipe' });
    if (r.status !== 0) throw new Error(`Extract failed: ${(r.stderr || '').toString()}`);
  } else {
    const r = spawnSync('tar', ['-xzf', archivePath, '-C', extractDir], { stdio: 'pipe' });
    if (r.status !== 0) throw new Error(`Extract failed: ${(r.stderr || '').toString()}`);
  }

  const bin = findBinary(extractDir);
  if (!bin) throw new Error('Binary not found in archive');

  const target = engineBinaryPath();
  const targetDir = path.dirname(target);
  fs.mkdirSync(targetDir, { recursive: true });

  // Backup
  try {
    if (fs.existsSync(target + '.bak')) fs.unlinkSync(target + '.bak');
    if (fs.existsSync(target)) fs.renameSync(target, target + '.bak');
  } catch {}

  fs.copyFileSync(bin, target);
  if (process.platform !== 'win32') {
    try { fs.chmodSync(target, 0o755); } catch {}
  }

  // Cleanup
  try { fs.rmSync(tmpRoot, { recursive: true, force: true }); } catch {}

  return { ok: true, version: info.version, tag: info.tag, target };
}

module.exports = { CURRENT_VERSION, getLatestRelease, installUpdate };