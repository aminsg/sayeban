'use strict';

const path = require('path');
const fs = require('fs');

function projectRoot() {
  return path.resolve(__dirname, '..');
}

function resourcesDir() {
  return process.env.SAYEBAN_RESOURCES || path.join(projectRoot(), 'resources');
}

function dataDir() {
  return process.env.SAYEBAN_DATA_DIR || path.join(projectRoot(), 'data');
}

function publicDir() {
  return path.join(projectRoot(), 'public');
}

function runtimeDir() {
  return path.join(dataDir(), 'runtime');
}

function platformKey() {
  const arch = process.arch === 'ia32' ? 'ia32' : process.arch;
  return `${process.platform}-${arch}`;
}

function binaryName() {
  return process.platform === 'win32' ? 'sing-box.exe' : 'sing-box';
}

function torBinaryName() {
  return process.platform === 'win32' ? 'tor.exe' : 'tor';
}

function xrayBinaryName() {
  return process.platform === 'win32' ? 'xray.exe' : 'xray';
}

function mihomoBinaryName() {
  return process.platform === 'win32' ? 'mihomo.exe' : 'mihomo';
}

function engineBinaryPath() {
  if (process.env.SING_BOX_BIN) return process.env.SING_BOX_BIN;
  const candidates = [
    path.join(resourcesDir(), 'bin', platformKey(), binaryName()),
    path.join(resourcesDir(), 'bin', `${process.platform}-${process.arch}`, binaryName()),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return candidates[0];
}

function xrayBinaryPath() {
  if (process.env.XRAY_BIN) return process.env.XRAY_BIN;
  const name = xrayBinaryName();
  const candidates = [
    path.join(resourcesDir(), 'bin', platformKey(), name),
    path.join(resourcesDir(), 'bin', `${process.platform}-${process.arch}`, name),
    path.join(resourcesDir(), 'bin', platformKey(), 'xray', name),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  const pathDirs = String(process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const dir of pathDirs) {
    const p = path.join(dir, name);
    try {
      if (fs.existsSync(p)) return p;
    } catch {}
  }
  return candidates[0];
}

function mihomoBinaryPath() {
  if (process.env.MIHOMO_BIN) return process.env.MIHOMO_BIN;
  const name = mihomoBinaryName();
  const candidates = [
    path.join(resourcesDir(), 'bin', platformKey(), name),
    path.join(resourcesDir(), 'bin', `${process.platform}-${process.arch}`, name),
    path.join(resourcesDir(), 'bin', platformKey(), 'mihomo', name),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  const pathDirs = String(process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const dir of pathDirs) {
    const p = path.join(dir, name);
    try {
      if (fs.existsSync(p)) return p;
    } catch {}
  }
  return candidates[0];
}

function torBinaryPath() {
  if (process.env.TOR_BIN && fs.existsSync(process.env.TOR_BIN)) return process.env.TOR_BIN;
  const name = torBinaryName();
  const candidates = [
    path.join(resourcesDir(), 'bin', platformKey(), 'tor', name),
    path.join(resourcesDir(), 'bin', platformKey(), name),
    path.join(resourcesDir(), 'bin', `${process.platform}-${process.arch}`, 'tor', name),
    path.join(resourcesDir(), 'bin', `${process.platform}-${process.arch}`, name),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  const pathDirs = String(process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const dir of pathDirs) {
    const p = path.join(dir, name);
    try {
      if (fs.existsSync(p)) return p;
    } catch {}
  }
  return candidates[0];
}

function hysteriaBinaryPath() {
  if (process.env.HYSTERIA_BIN) return process.env.HYSTERIA_BIN;
  const name = process.platform === 'win32' ? 'hysteria.exe' : 'hysteria';
  const candidates = [
    path.join(resourcesDir(), 'bin', platformKey(), name),
    path.join(resourcesDir(), 'bin', `${process.platform}-${process.arch}`, name),
  ];
  for (const c of candidates) if (fs.existsSync(c)) return c;
  return candidates[0];
}

function gostBinaryPath() {
  if (process.env.GOST_BIN) return process.env.GOST_BIN;
  const name = process.platform === 'win32' ? 'gost.exe' : 'gost';
  const candidates = [
    path.join(resourcesDir(), 'bin', platformKey(), name),
    path.join(resourcesDir(), 'bin', `${process.platform}-${process.arch}`, name),
  ];
  for (const c of candidates) if (fs.existsSync(c)) return c;
  return candidates[0];
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

module.exports = {
  projectRoot,
  resourcesDir,
  dataDir,
  publicDir,
  runtimeDir,
  platformKey,
  engineBinaryPath,
  xrayBinaryPath,
  xrayBinaryName,
  mihomoBinaryPath,
  mihomoBinaryName,
  hysteriaBinaryPath,
  gostBinaryPath,
  torBinaryPath,
  ensureDir,
};
