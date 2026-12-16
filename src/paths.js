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
  ensureDir,
};
