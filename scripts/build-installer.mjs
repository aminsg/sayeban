// Builds a Hiddify-style foldered portable package (+ optional Windows Inno Setup installer)
// Structure created inside release/Sayeban-<platform>-<arch>/:
//   Sayeban.exe (or sayeban)
//   Run-Admin-TUN.bat (Windows)
//   Uninstall.bat (Windows)
//   bin/         (core binaries mirrored for easy inspection/manual updates)
//   data/        (portable local data directory)
//   logs/        (runtime logs directory)
//   resources/   (engine binaries, geo rules, seeds)
//   README.md
//   CHANGELOG.md
// Usage: node scripts/build-installer.mjs [win32|linux|darwin] [x64|arm64]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = String(pkg.version || '2.0.0');
const rawArgs = process.argv.slice(2).filter((a) => a !== '--lite');
const cliLite = process.argv.includes('--lite');
const platform = rawArgs[0] || process.platform;
const arch = rawArgs[1] || 'x64';
const platformKey = `${platform}-${arch}`;

const distApp = path.join(root, 'dist', `Sayeban-${platformKey}`);
const releaseRoot = path.join(root, 'release');
const stageDir = path.join(releaseRoot, `Sayeban-v${version}-${platformKey}`);

if (!fs.existsSync(distApp) || cliLite) {
  console.log(`Packaging Electron app first for ${platformKey}${cliLite ? ' (lite)' : ''}...`);
  const pkgArgs = [path.join(root, 'scripts', 'package.mjs'), platform, arch, ...(cliLite ? ['--lite'] : [])];
  execFileSync(process.execPath, pkgArgs, {
    cwd: root,
    stdio: 'inherit',
  });
}

fs.rmSync(stageDir, { recursive: true, force: true });
fs.mkdirSync(stageDir, { recursive: true });
fs.cpSync(distApp, stageDir, { recursive: true });

// Create Hiddify-style clean folder layout
for (const sub of ['bin', 'data', 'logs', 'resources/rules', 'resources/seed']) {
  fs.mkdirSync(path.join(stageDir, sub), { recursive: true });
}

// Avoid duplicating core binaries into bin/ (saves ~80-194 MB per release package).
// Keep bin/ as an empty drop-in inspection folder pointing to resources/bin/<platformKey>.
fs.writeFileSync(
  path.join(stageDir, 'bin', 'README.txt'),
  [
    `Bundled core binaries are stored once in: resources/bin/${platformKey}/`,
    'This avoids duplicating 80-194 MB of engine binaries in the portable release.',
    'To replace or add a core manually, update the files inside resources/bin/' + platformKey + '/.',
    '',
  ].join(platform === 'win32' ? '\r\n' : '\n'),
  'utf8',
);

// Copy docs & changelog
for (const doc of ['README.md', 'CHANGELOG.md', 'THIRD_PARTY_NOTICES.md']) {
  const f = path.join(root, doc);
  if (fs.existsSync(f)) fs.copyFileSync(f, path.join(stageDir, doc));
}

if (platform === 'win32') {
  const tunBat = [
    '@echo off',
    'title Sayeban (Admin TUN Mode)',
    'net session >nul 2>&1',
    'if %errorLevel% neq 0 (',
    '  powershell -NoProfile -Command "Start-Process -FilePath \'%~f0\' -Verb RunAs"',
    '  exit /b',
    ')',
    'cd /d "%~dp0"',
    'start "" "Sayeban.exe"',
    '',
  ].join('\r\n');
  fs.writeFileSync(path.join(stageDir, 'Run-Admin-TUN.bat'), tunBat, 'utf8');

  const uninstBat = [
    '@echo off',
    'title Sayeban Uninstaller',
    'echo Closing Sayeban...',
    'taskkill /IM Sayeban.exe /F >nul 2>&1',
    'taskkill /IM sing-box.exe /F >nul 2>&1',
    'taskkill /IM xray.exe /F >nul 2>&1',
    'taskkill /IM mihomo.exe /F >nul 2>&1',
    'echo Remove this folder manually to complete portable uninstall.',
    'pause',
    '',
  ].join('\r\n');
  fs.writeFileSync(path.join(stageDir, 'Uninstall.bat'), uninstBat, 'utf8');

  const setupInfo = [
    `Sayeban v${version} (${platformKey}) - Foldered Portable Package`,
    'Structure:',
    '  Sayeban.exe         Main desktop app',
    '  Run-Admin-TUN.bat   Launch as Administrator for full-system TUN mode',
    '  bin\\                Bundled proxy core binaries (sing-box / xray / mihomo)',
    '  data\\               Portable user settings, rules, and configs',
    '  logs\\               Runtime diagnostic logs',
    '  resources\\          Geo rules & seed lists',
    '  CHANGELOG.md        Version history',
    '',
  ].join('\r\n');
  fs.writeFileSync(path.join(stageDir, 'INSTALL_INFO.txt'), setupInfo, 'utf8');
} else {
  const launcher = [
    '#!/usr/bin/env bash',
    'DIR="$(cd "$(dirname "$0")" && pwd)"',
    'export SAYEBAN_DATA_DIR="$DIR/data"',
    'exec "$DIR/sayeban" "$@"',
    '',
  ].join('\n');
  const launcherPath = path.join(stageDir, 'run-portable.sh');
  fs.writeFileSync(launcherPath, launcher, 'utf8');
  fs.chmodSync(launcherPath, 0o755);
}

// Archive the structured release folder
const archiveName = platform === 'win32'
  ? `Sayeban-v${version}-${platformKey}-portable.zip`
  : `Sayeban-v${version}-${platformKey}-portable.tar.gz`;
const archivePath = path.join(releaseRoot, archiveName);
if (fs.existsSync(archivePath)) fs.unlinkSync(archivePath);

if (platform === 'win32' && process.platform === 'win32') {
  const q = (s) => s.replace(/'/g, "''");
  spawnSync('powershell.exe', [
    '-NoProfile', '-Command',
    `Compress-Archive -Path '${q(stageDir)}' -DestinationPath '${q(archivePath)}' -Force`,
  ], { stdio: 'inherit' });
} else if (platform === 'win32') {
  const zipCheck = spawnSync('zip', ['-v'], { stdio: 'ignore' });
  if (zipCheck.status === 0) {
    execFileSync('zip', ['-rq', archivePath, path.basename(stageDir)], { cwd: releaseRoot });
  }
} else {
  execFileSync('tar', ['-czf', archivePath, path.basename(stageDir)], { cwd: releaseRoot });
}

// If Inno Setup (ISCC) is available on Windows, compile real Setup.exe installer
const issPath = path.join(root, 'scripts', 'installer-win.iss');
if (platform === 'win32' && process.platform === 'win32' && fs.existsSync(issPath)) {
  const iscc = spawnSync('iscc', ['/Q', `/DMyAppVersion=${version}`, `/DSourceDir=${stageDir}`, `/O${releaseRoot}`, issPath], { stdio: 'inherit' });
  if (iscc.status === 0) {
    console.log(`Windows Setup installer compiled into: ${releaseRoot}`);
  } else {
    console.log('Note: Inno Setup (iscc) not installed; portable folder + ZIP were created.');
  }
}

console.log(`Structured Hiddify-style package ready: ${stageDir}`);
if (fs.existsSync(archivePath)) console.log(`Release archive ready: ${archivePath}`);
