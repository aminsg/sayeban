'use strict';

const path = require('path');
const { app, BrowserWindow, Menu, shell, dialog, Tray, nativeImage } = require('electron');
const { createApp } = require('../src/server');

const ROOT = path.resolve(__dirname, '..');
const isDev = !app.isPackaged;
const EXE_DIR = path.dirname(app.getPath('exe'));

if (isDev) {
  process.env.SAYEBAN_RESOURCES = path.join(ROOT, 'resources');
} else {
  // resources/bin/... is placed next to app.asar via extraResource (or copied by scripts/package.mjs)
  const candidates = [
    process.resourcesPath,
    path.join(process.resourcesPath, 'app.asar.unpacked'),
    path.join(EXE_DIR, 'resources'),
  ];
  const fs = require('fs');
  const found = candidates.find((dir) => fs.existsSync(path.join(dir, 'bin')));
  process.env.SAYEBAN_RESOURCES = found || process.resourcesPath;
}
process.env.SAYEBAN_DATA_DIR = process.env.SAYEBAN_DATA_DIR || path.join(app.getPath('userData'), 'data');

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

let appServer = null;
let mainWindow = null;
let tray = null;
let quitting = false;

async function startBackend() {
  appServer = createApp({
    dataDir: process.env.SAYEBAN_DATA_DIR,
    resourcesDir: process.env.SAYEBAN_RESOURCES,
    publicDir: path.join(ROOT, 'public'),
    host: '127.0.0.1',
    port: 0,
    version: app.getVersion(),
  });
  return appServer.listen();
}

function createWindow(url) {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#080c16',
    title: 'Sayeban',
    icon: path.join(ROOT, 'public', 'icons', 'icon.png'),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.webContents.setWindowOpenHandler(({ url: target }) => {
    if (/^https?:\/\//i.test(target)) shell.openExternal(target);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, target) => {
    if (!target.startsWith(url)) event.preventDefault();
  });
  mainWindow.loadURL(url);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
  mainWindow.on('close', (event) => {
    if (quitting) return;
    event.preventDefault();
    mainWindow.hide();
  });
}

function createTray() {
  if (tray) return;
  let icon;
  try {
    icon = nativeImage.createFromPath(path.join(ROOT, 'public', 'icons', 'icon.png'));
  } catch (e) {
    icon = nativeImage.createEmpty();
  }
  tray = new Tray(icon);
  tray.setToolTip('Sayeban');
  const contextMenu = Menu.buildFromTemplate([
    { label: 'Show', click: () => { if (mainWindow) { mainWindow.show(); mainWindow.focus(); } } },
    { type: 'separator' },
    { label: 'Exit', click: () => { quitting = true; app.quit(); } },
  ]);
  tray.setContextMenu(contextMenu);
  tray.on('double-click', () => { if (mainWindow) { mainWindow.show(); mainWindow.focus(); } });
}

if (gotLock) {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    try {
      const info = await startBackend();
      createWindow(info.url);
      createTray();
    } catch (err) {
      dialog.showErrorBox('Sayeban', `راه‌اندازی برنامه ناموفق بود:\n${err.message}`);
      app.quit();
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && appServer) createWindow(`http://127.0.0.1:${appServer.port}`);
  });

  app.on('window-all-closed', () => {
    // Keep running in tray on Windows; do not quit.
    if (process.platform === 'win32') return;
    app.quit();
  });

  app.on('before-quit', (event) => {
    if (quitting || !appServer) return;
    event.preventDefault();
    quitting = true;
    appServer.close().catch(() => {}).finally(() => {
      appServer = null;
      app.exit(0);
    });
  });
}
