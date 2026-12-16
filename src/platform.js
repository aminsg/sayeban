'use strict';

const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

let adminCache = null;

function hasCommand(name) {
  const dirs = String(process.env.PATH || '').split(path.delimiter).filter(Boolean);
  const exts = process.platform === 'win32'
    ? String(process.env.PATHEXT || '.EXE;.CMD;.BAT').split(';').filter(Boolean)
    : [''];
  for (const dir of dirs) {
    for (const ext of exts) {
      try {
        if (fs.existsSync(path.join(dir, name + ext))) return true;
      } catch {
        // ignore unreadable PATH entries
      }
    }
  }
  return false;
}

function capabilities() {
  const platform = process.platform;
  let systemProxy = false;
  let systemProxyReason = '';
  if (platform === 'win32') {
    systemProxy = true;
  } else if (platform === 'darwin') {
    systemProxy = true;
  } else if (platform === 'linux') {
    systemProxy = hasCommand('gsettings');
    if (!systemProxy) systemProxyReason = 'gsettings روی این سیستم پیدا نشد (محیط گرافیکی GNOME لازم است).';
  } else {
    systemProxyReason = 'این سیستم‌عامل پشتیبانی نمی‌شود.';
  }
  return {
    platform,
    arch: process.arch,
    systemProxy,
    systemProxyReason,
    tun: true,
    lines: 1,
  };
}

function defaultMode() {
  return capabilities().systemProxy ? 'system' : 'local';
}

function isAdmin() {
  if (adminCache !== null) return Promise.resolve(adminCache);
  if (process.platform === 'win32') {
    return new Promise((resolve) => {
      execFile('net', ['session'], { timeout: 4000, windowsHide: true }, (err) => {
        adminCache = !err;
        resolve(adminCache);
      });
    });
  }
  adminCache = typeof process.getuid === 'function' && process.getuid() === 0;
  return Promise.resolve(adminCache);
}

module.exports = { capabilities, defaultMode, isAdmin, hasCommand };
