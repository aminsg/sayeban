// Downloads the official sing-box release binaries into resources/bin/<platform>-<arch>.
//   node scripts/fetch-engine.mjs [platform] [arch]
// Defaults to the current platform/arch. Supports linux, darwin and win32 on x64/arm64.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const VERSION = '1.14.9';
const WINTUN_VERSION = '0.14.1';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const platform = process.argv[2] || process.platform;
const arch = process.argv[3] || process.arch;
const key = `${platform}-${arch}`;
const outDir = path.join(root, 'resources', 'bin', key);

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

async function download(target, source) {
  console.log(`Downloading ${source}`);
  const res = await fetch(source, { redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${source}`);
  fs.writeFileSync(target, Buffer.from(await res.arrayBuffer()));
}

function extract(archive, dest) {
  fs.mkdirSync(dest, { recursive: true });
  if (archive.endsWith('.zip')) {
    try {
      execFileSync('unzip', ['-o', '-q', archive, '-d', dest], { stdio: 'inherit' });
    } catch {
      execFileSync('python3', ['-m', 'zipfile', '-e', archive, dest], { stdio: 'inherit' });
    }
  } else {
    execFileSync('tar', ['-xzf', archive, '-C', dest], { stdio: 'inherit' });
  }
}

try {
  const archive = path.join(tmp, asset);
  await download(archive, url);
  const extractDir = path.join(tmp, 'sing-box');
  extract(archive, extractDir);

  // The archive contains one top-level folder with the binary, LICENSE and optional shared libraries.
  const top = fs.readdirSync(extractDir, { withFileTypes: true }).find((d) => d.isDirectory());
  const srcDir = top ? path.join(extractDir, top.name) : extractDir;
  const wanted = platform === 'win32' ? ['sing-box.exe', 'LICENSE'] : ['sing-box', 'LICENSE'];
  const optional = platform === 'win32' ? ['libcronet.dll'] : ['libcronet.so'];

  fs.mkdirSync(outDir, { recursive: true });
  for (const name of [...wanted, ...optional]) {
    const src = path.join(srcDir, name);
    if (!fs.existsSync(src)) {
      if (optional.includes(name)) continue;
      throw new Error(`Missing ${name} in release archive`);
    }
    fs.copyFileSync(src, path.join(outDir, name));
    if (!name.startsWith('LICENSE')) fs.chmodSync(path.join(outDir, name), 0o755);
    console.log(`  -> resources/bin/${key}/${name}`);
  }

  if (platform === 'win32') {
    const zip = path.join(tmp, `wintun-${WINTUN_VERSION}.zip`);
    await download(zip, `https://www.wintun.net/builds/wintun-${WINTUN_VERSION}.zip`);
    extract(zip, path.join(tmp, 'wintun'));
    const wintunArch = arch === 'ia32' ? 'x86' : arch === 'arm64' ? 'arm64' : 'amd64';
    fs.copyFileSync(path.join(tmp, 'wintun', 'wintun', 'bin', wintunArch, 'wintun.dll'), path.join(outDir, 'wintun.dll'));
    const wintunLicense = path.join(tmp, 'wintun', 'LICENSE.txt');
    if (fs.existsSync(wintunLicense)) fs.copyFileSync(wintunLicense, path.join(outDir, 'wintun-LICENSE.txt'));
    console.log(`  -> resources/bin/${key}/wintun.dll (${WINTUN_VERSION}, ${wintunArch})`);
  }
  console.log(`sing-box ${VERSION} is ready in resources/bin/${key}`);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
