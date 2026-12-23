// Downloads the official sing-box release binaries into resources/bin/<platform>-<arch>.
//   node scripts/fetch-engine.mjs [platform] [arch]
// Defaults to the current platform/arch. Supports linux, darwin and win32 on x64/arm64.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { httpGetBuffer } = require('../src/tools.js');

const VERSION = '1.14.9';
const WINTUN_VERSION = '0.14.1';
const TOR_FALLBACK_VERSION = '14.5.3';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rawArgs = process.argv.slice(2);
const skipTor = rawArgs.includes('--no-tor');
const forceDownload = rawArgs.includes('--force');
const cacheArg = rawArgs.find((a) => a.startsWith('--cache='));
const cacheRootRaw = (cacheArg && cacheArg.slice(8)) || process.env.SAYEBAN_CACHE_DIR || '';
const posArgs = rawArgs.filter((a) => !a.startsWith('-'));
const platform = posArgs[0] || process.platform;
const arch = posArgs[1] || process.arch;
const key = `${platform}-${arch}`;
const outDir = path.join(root, 'resources', 'bin', key);
const rulesDir = path.join(root, 'resources', 'rules');
const cacheBinDir = cacheRootRaw ? path.join(cacheRootRaw, 'bin', key) : '';
const cacheRulesDir = cacheRootRaw ? path.join(cacheRootRaw, 'rules') : '';

const osName = { linux: 'linux', darwin: 'darwin', win32: 'windows' }[platform];
const archName = { x64: 'amd64', arm64: 'arm64', ia32: '386' }[arch];
if (!osName || !archName) {
  console.error(`Unsupported platform/arch: ${platform}/${arch}`);
  process.exit(1);
}

const ext = platform === 'win32' ? 'zip' : 'tar.gz';
const asset = `sing-box-${VERSION}-${osName}-${archName}.${ext}`;
const url = `https://github.com/SagerNet/sing-box/releases/download/v${VERSION}/${asset}`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-engine-'));

function hasFile(filePath, minBytes = 1) {
  try {
    return fs.statSync(filePath).size >= minBytes;
  } catch {
    return false;
  }
}

function saveToCache(srcPath, destPath) {
  if (!cacheRootRaw || !hasFile(srcPath)) return;
  try {
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.copyFileSync(srcPath, destPath);
  } catch (err) {
    console.warn(`Warning: Failed to update cache at ${destPath} (${err.message})`);
  }
}

function saveDirToCache(srcDir, destDir) {
  if (!cacheRootRaw || !fs.existsSync(srcDir)) return;
  try {
    fs.mkdirSync(destDir, { recursive: true });
    fs.cpSync(srcDir, destDir, { recursive: true });
  } catch (err) {
    console.warn(`Warning: Failed to update cache folder at ${destDir} (${err.message})`);
  }
}

function restoreFromCache(cachePath, destPath, minBytes = 1) {
  if (forceDownload || !cacheRootRaw || !hasFile(cachePath, minBytes)) return false;
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.copyFileSync(cachePath, destPath);
  return true;
}

function restoreDirFromCache(cacheDir, destDir, markerName, minBytes = 1024) {
  if (forceDownload || !cacheRootRaw || !hasFile(path.join(cacheDir, markerName), minBytes)) return false;
  fs.mkdirSync(destDir, { recursive: true });
  fs.cpSync(cacheDir, destDir, { recursive: true });
  return true;
}

// github.com / torproject.org are blocked in some countries and Node's fetch ignores system proxies.
// Order of attempts: explicit proxy (--proxy=PORT or SAYEBAN_PROXY / HTTPS_PROXY env) -> direct ->
// common local proxy ports (Sayeban itself is 2080) -> clear error with manual instructions.
function proxyPortFromEnv() {
  const arg = rawArgs.find((a) => a.startsWith('--proxy='));
  const raw = (arg && arg.slice(8)) || process.env.SAYEBAN_PROXY || process.env.HTTPS_PROXY || process.env.https_proxy
    || process.env.ALL_PROXY || process.env.all_proxy || '';
  const m = String(raw).match(/(?:127\.0\.0\.1|localhost):(\d{2,5})/i) || String(raw).match(/^(\d{2,5})$/);
  return m ? Number(m[1]) : null;
}
const explicitProxy = proxyPortFromEnv();
const FALLBACK_PORTS = [2080, 10809, 10808, 7890, 7897, 1080];
let workingProxy = explicitProxy;

async function download(target, source) {
  console.log(`Downloading ${source}`);
  const attempts = [];
  if (workingProxy) attempts.push(workingProxy);
  attempts.push(null);
  for (const p of FALLBACK_PORTS) if (!attempts.includes(p)) attempts.push(p);
  let lastErr = null;
  for (const proxyPort of attempts) {
    try {
      const buf = await httpGetBuffer(source, { proxyPort, timeout: proxyPort ? 60000 : 15000 });
      if (proxyPort) { workingProxy = proxyPort; console.log(`  (via local proxy 127.0.0.1:${proxyPort})`); }
      else workingProxy = null;
      fs.writeFileSync(target, buf);
      return;
    } catch (err) {
      lastErr = err;
    }
  }
  throw new Error(`${lastErr ? lastErr.message : 'download failed'} for ${source}\n` +
    '  -> Access to this host looks blocked. Connect a VPN/proxy and rerun with its port, e.g.:\n' +
    '       npm run engine:fetch -- win32 x64 --proxy=2080\n' +
    '     or download the file in a browser and extract it manually into resources/bin/' + key);
}

function extract(archive, dest) {
  fs.mkdirSync(dest, { recursive: true });
  const attempts = archive.endsWith('.zip')
    ? [
      ['tar', ['-xf', archive, '-C', dest]],
      ['unzip', ['-o', '-q', archive, '-d', dest]],
      ['powershell.exe', ['-NoProfile', '-Command', `Expand-Archive -LiteralPath '${archive.replace(/'/g, "''")}' -DestinationPath '${dest.replace(/'/g, "''")}' -Force`]],
      ['python3', ['-m', 'zipfile', '-e', archive, dest]],
    ]
    : [['tar', ['-xzf', archive, '-C', dest]]];
  let lastErr = null;
  for (const [cmd, args] of attempts) {
    try { execFileSync(cmd, args, { stdio: 'pipe' }); return; } catch (err) { lastErr = err; }
  }
  throw new Error(`Could not extract ${path.basename(archive)}: ${lastErr && lastErr.message}`);
}

async function resolveTorUrl() {
  const torOs = { linux: 'linux', darwin: 'macos', win32: 'windows' }[platform];
  const torArch = { x64: 'x86_64', arm64: 'aarch64', ia32: 'i686' }[arch];
  if (!torOs || !torArch) return null;
  let ver = TOR_FALLBACK_VERSION;
  try {
    const buf = await httpGetBuffer('https://aus1.torproject.org/torbrowser/update_3/release/downloads.json', { proxyPort: workingProxy, timeout: 10000 });
    const json = JSON.parse(buf.toString('utf8'));
    if (json && json.version) ver = String(json.version).trim();
  } catch {}
  return {
    version: ver,
    url: `https://archive.torproject.org/tor-package-archive/torbrowser/${ver}/tor-expert-bundle-${torOs}-${torArch}-${ver}.tar.gz`,
  };
}

try {
  fs.mkdirSync(outDir, { recursive: true });
  if (cacheRootRaw) {
    fs.mkdirSync(cacheBinDir, { recursive: true });
    fs.mkdirSync(cacheRulesDir, { recursive: true });
    console.log(`Binary cache: ${cacheRootRaw}${forceDownload ? ' (force refresh)' : ''}`);
  }

  // 1. sing-box
  const sbExeName = platform === 'win32' ? 'sing-box.exe' : 'sing-box';
  const wanted = [sbExeName, 'LICENSE'];
  const optional = platform === 'win32' ? ['libcronet.dll'] : ['libcronet.so'];
  const sbOutPath = path.join(outDir, sbExeName);
  const sbCachedPath = cacheBinDir ? path.join(cacheBinDir, sbExeName) : '';
  const sbVersionTag = path.join(cacheBinDir || outDir, '.sing-box-version');
  const cachedMatchesVersion = !cacheRootRaw || (fs.existsSync(sbVersionTag) && fs.readFileSync(sbVersionTag, 'utf8').trim() === VERSION);

  if (!forceDownload && hasFile(sbOutPath, 1024 * 1024)) {
    console.log(`  [READY] resources/bin/${key}/${sbExeName}`);
    if (cacheRootRaw) {
      for (const name of [...wanted, ...optional]) {
        saveToCache(path.join(outDir, name), path.join(cacheBinDir, name));
      }
      fs.writeFileSync(sbVersionTag, VERSION, 'utf8');
    }
  } else if (!forceDownload && cachedMatchesVersion && restoreFromCache(sbCachedPath, sbOutPath, 1024 * 1024)) {
    if (platform !== 'win32') fs.chmodSync(sbOutPath, 0o755);
    for (const name of [...wanted.slice(1), ...optional]) {
      restoreFromCache(path.join(cacheBinDir, name), path.join(outDir, name));
    }
    console.log(`  [CACHE] resources/bin/${key}/${sbExeName} (${VERSION})`);
  } else {
    const archive = path.join(tmp, asset);
    await download(archive, url);
    const extractDir = path.join(tmp, 'sing-box');
    extract(archive, extractDir);

    const top = fs.readdirSync(extractDir, { withFileTypes: true }).find((d) => d.isDirectory());
    const srcDir = top ? path.join(extractDir, top.name) : extractDir;
    for (const name of [...wanted, ...optional]) {
      const src = path.join(srcDir, name);
      if (!fs.existsSync(src)) {
        if (optional.includes(name)) continue;
        throw new Error(`Missing ${name} in release archive`);
      }
      const dest = path.join(outDir, name);
      fs.copyFileSync(src, dest);
      if (!name.startsWith('LICENSE')) fs.chmodSync(dest, 0o755);
      saveToCache(dest, path.join(cacheBinDir, name));
      console.log(`  -> resources/bin/${key}/${name}`);
    }
    if (cacheRootRaw) fs.writeFileSync(sbVersionTag, VERSION, 'utf8');
  }

  // 2. wintun.dll (Windows)
  if (platform === 'win32') {
    const wintunOut = path.join(outDir, 'wintun.dll');
    const wintunLicOut = path.join(outDir, 'wintun-LICENSE.txt');
    if (!forceDownload && hasFile(wintunOut, 100 * 1024)) {
      console.log(`  [READY] resources/bin/${key}/wintun.dll`);
      saveToCache(wintunOut, path.join(cacheBinDir, 'wintun.dll'));
      saveToCache(wintunLicOut, path.join(cacheBinDir, 'wintun-LICENSE.txt'));
    } else if (!forceDownload && restoreFromCache(path.join(cacheBinDir, 'wintun.dll'), wintunOut, 100 * 1024)) {
      restoreFromCache(path.join(cacheBinDir, 'wintun-LICENSE.txt'), wintunLicOut);
      console.log(`  [CACHE] resources/bin/${key}/wintun.dll`);
    } else {
      const zip = path.join(tmp, `wintun-${WINTUN_VERSION}.zip`);
      await download(zip, `https://www.wintun.net/builds/wintun-${WINTUN_VERSION}.zip`);
      extract(zip, path.join(tmp, 'wintun'));
      const wintunArch = arch === 'ia32' ? 'x86' : arch === 'arm64' ? 'arm64' : 'amd64';
      fs.copyFileSync(path.join(tmp, 'wintun', 'wintun', 'bin', wintunArch, 'wintun.dll'), wintunOut);
      saveToCache(wintunOut, path.join(cacheBinDir, 'wintun.dll'));
      const wintunLicense = path.join(tmp, 'wintun', 'LICENSE.txt');
      if (fs.existsSync(wintunLicense)) {
        fs.copyFileSync(wintunLicense, wintunLicOut);
        saveToCache(wintunLicOut, path.join(cacheBinDir, 'wintun-LICENSE.txt'));
      }
      console.log(`  -> resources/bin/${key}/wintun.dll (${WINTUN_VERSION}, ${wintunArch})`);
    }
  }

  // 3. Tor Expert Bundle
  if (!skipTor) {
    const torDest = path.join(outDir, 'tor');
    const torExeName = platform === 'win32' ? 'tor.exe' : 'tor';
    const torExePath = path.join(torDest, torExeName);
    if (!forceDownload && hasFile(torExePath, 500 * 1024)) {
      console.log(`  [READY] resources/bin/${key}/tor/${torExeName}`);
      saveDirToCache(torDest, path.join(cacheBinDir, 'tor'));
    } else if (!forceDownload && restoreDirFromCache(path.join(cacheBinDir, 'tor'), torDest, torExeName, 500 * 1024)) {
      if (platform !== 'win32' && fs.existsSync(torExePath)) fs.chmodSync(torExePath, 0o755);
      console.log(`  [CACHE] resources/bin/${key}/tor/${torExeName}`);
    } else {
      try {
        const torInfo = await resolveTorUrl();
        if (torInfo) {
          const torArchive = path.join(tmp, 'tor-expert-bundle.tar.gz');
          await download(torArchive, torInfo.url);
          const torExtract = path.join(tmp, 'tor-extract');
          extract(torArchive, torExtract);
          const torSrc = fs.existsSync(path.join(torExtract, 'tor')) ? path.join(torExtract, 'tor') : torExtract;
          fs.mkdirSync(torDest, { recursive: true });
          fs.cpSync(torSrc, torDest, { recursive: true });
          if (fs.existsSync(torExePath)) fs.chmodSync(torExePath, 0o755);
          saveDirToCache(torDest, path.join(cacheBinDir, 'tor'));
          console.log(`  -> resources/bin/${key}/tor (${torInfo.version})`);
        }
      } catch (err) {
        console.warn(`Warning: Could not download optional Tor Expert Bundle (${err.message}). Built-in Tor can still use a system tor binary or be added later.`);
      }
    }
  }

  // 4. Pre-cache offline .srs rule-sets so sing-box starts reliably even when GitHub is blocked
  fs.mkdirSync(rulesDir, { recursive: true });
  const ruleSets = {
    'geosite-ir.srs': 'https://raw.githubusercontent.com/Chocolate4U/Iran-sing-box-rules/rule-set/geosite-ir.srs',
    'geoip-ir.srs': 'https://raw.githubusercontent.com/Chocolate4U/Iran-sing-box-rules/rule-set/geoip-ir.srs',
    'geosite-category-ads-all.srs': 'https://raw.githubusercontent.com/Chocolate4U/Iran-sing-box-rules/rule-set/geosite-category-ads-all.srs',
  };
  for (const [name, src] of Object.entries(ruleSets)) {
    const dest = path.join(rulesDir, name);
    const cached = path.join(cacheRulesDir, name);
    if (!forceDownload && hasFile(dest, 1024)) {
      console.log(`  [READY] resources/rules/${name}`);
      saveToCache(dest, cached);
    } else if (!forceDownload && restoreFromCache(cached, dest, 1024)) {
      console.log(`  [CACHE] resources/rules/${name}`);
    } else {
      try {
        await download(dest, src);
        saveToCache(dest, cached);
        console.log(`  -> resources/rules/${name}`);
      } catch (err) {
        console.warn(`Warning: Could not pre-cache ${name} (${err.message}).`);
      }
    }
  }

  const wantAllCores = rawArgs.includes('--all-cores');
  const wantXray = wantAllCores || rawArgs.includes('--xray');
  const wantMihomo = wantAllCores || rawArgs.includes('--mihomo');

  // 5. Optional Xray-core
  if (wantXray) {
    const xrayName = platform === 'win32' ? 'xray.exe' : 'xray';
    const xrayOut = path.join(outDir, xrayName);
    if (!forceDownload && hasFile(xrayOut, 1024 * 1024)) {
      console.log(`  [READY] resources/bin/${key}/${xrayName}`);
      saveToCache(xrayOut, path.join(cacheBinDir, xrayName));
      for (const dat of ['geoip.dat', 'geosite.dat']) saveToCache(path.join(outDir, dat), path.join(cacheBinDir, dat));
    } else if (!forceDownload && restoreFromCache(path.join(cacheBinDir, xrayName), xrayOut, 1024 * 1024)) {
      if (platform !== 'win32') fs.chmodSync(xrayOut, 0o755);
      for (const dat of ['geoip.dat', 'geosite.dat']) restoreFromCache(path.join(cacheBinDir, dat), path.join(outDir, dat), 1024);
      console.log(`  [CACHE] resources/bin/${key}/${xrayName}`);
    } else {
      try {
        const { installXray } = require('../src/tools.js');
        process.env.SAYEBAN_RESOURCES = path.join(root, 'resources');
        console.log('Downloading optional Xray-core...');
        await installXray({ proxyPort: workingProxy, onStatus: (m) => console.log(`  ${m}`) });
        saveToCache(xrayOut, path.join(cacheBinDir, xrayName));
        for (const dat of ['geoip.dat', 'geosite.dat']) saveToCache(path.join(outDir, dat), path.join(cacheBinDir, dat));
      } catch (err) {
        console.warn(`Warning: Could not download optional Xray-core (${err.message}).`);
      }
    }
  }

  // 6. Optional Mihomo (Clash Meta)
  if (wantMihomo) {
    const mihomoName = platform === 'win32' ? 'mihomo.exe' : 'mihomo';
    const mihomoOut = path.join(outDir, mihomoName);
    if (!forceDownload && hasFile(mihomoOut, 1024 * 1024)) {
      console.log(`  [READY] resources/bin/${key}/${mihomoName}`);
      saveToCache(mihomoOut, path.join(cacheBinDir, mihomoName));
    } else if (!forceDownload && restoreFromCache(path.join(cacheBinDir, mihomoName), mihomoOut, 1024 * 1024)) {
      if (platform !== 'win32') fs.chmodSync(mihomoOut, 0o755);
      console.log(`  [CACHE] resources/bin/${key}/${mihomoName}`);
    } else {
      try {
        const { installMihomo } = require('../src/tools.js');
        process.env.SAYEBAN_RESOURCES = path.join(root, 'resources');
        console.log('Downloading optional Mihomo (Clash Meta)...');
        await installMihomo({ proxyPort: workingProxy, onStatus: (m) => console.log(`  ${m}`) });
        saveToCache(mihomoOut, path.join(cacheBinDir, mihomoName));
      } catch (err) {
        console.warn(`Warning: Could not download optional Mihomo (${err.message}).`);
      }
    }
  }

  console.log(`sing-box ${VERSION} is ready in resources/bin/${key}`);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
