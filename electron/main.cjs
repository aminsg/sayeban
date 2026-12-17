'use strict';

const path = require('path');
const { app, BrowserWindow, Menu, shell, dialog, Tray, nativeImage, Notification, clipboard } = require('electron');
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

function syncLoginItem(settings) {
  if (!app.isPackaged || !['win32', 'darwin'].includes(process.platform)) return;
  try {
    app.setLoginItemSettings({
      openAtLogin: Boolean(settings && settings.autoStart),
      args: ['--hidden'],
    });
  } catch {}
}

let lastClipboardText = '';
let clipboardTimer = null;

function showDesktopNotification(n) {
  try {
    if (!Notification.isSupported()) return;
    const note = new Notification({
      title: String(n.title || 'Sayeban'),
      body: String(n.body || ''),
      icon: path.join(ROOT, 'public', 'icons', 'icon.png'),
      silent: false,
    });
    note.on('click', () => {
      if (mainWindow) { mainWindow.show(); mainWindow.focus(); }
    });
    note.show();
  } catch {}
}

function startClipboardWatcher() {
  if (clipboardTimer) clearInterval(clipboardTimer);
  clipboardTimer = setInterval(async () => {
    if (!appServer || !appServer.port || quitting) return;
    try {
      const settings = appServer.store.get().settings || {};
      if (!settings.clipboardMonitor) return;
      const text = String(clipboard.readText() || '').trim();
      if (!text || text === lastClipboardText || text.length > 100000) return;
      lastClipboardText = text;
      if (!/(vless|vmess|trojan|ss|ssr|hysteria2?|tuic|wireguard|wg|warp):\/\//i.test(text)) return;
      await fetch(`http://127.0.0.1:${appServer.port}/api/clipboard/detected`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
    } catch {}
  }, 2000);
  if (clipboardTimer.unref) clipboardTimer.unref();
}

async function startBackend() {
  appServer = createApp({
    dataDir: process.env.SAYEBAN_DATA_DIR,
    resourcesDir: process.env.SAYEBAN_RESOURCES,
    publicDir: path.join(ROOT, 'public'),
    host: '127.0.0.1',
    port: 0,
    version: app.getVersion(),
    exePath: app.getPath('exe'),
    relaunchArgs: isDev ? [ROOT] : [],
    onSettingsChanged: syncLoginItem,
    onStateChanged: () => rebuildTrayMenu(),
    onNotify: showDesktopNotification,
    onRelaunch: () => {
      quitting = true;
      setTimeout(() => app.quit(), 250);
    },
  });
  syncLoginItem(appServer.store.get().settings);
  const info = await appServer.listen();
  startClipboardWatcher();
  return info;
}

function createWindow(url) {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#050810',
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
  const startHidden = process.argv.includes('--hidden');
  mainWindow.once('ready-to-show', () => {
    if (!startHidden) mainWindow.show();
  });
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

async function trayApi(endpoint, body) {
  if (!appServer || !appServer.port) return;
  try {
    await fetch(`http://127.0.0.1:${appServer.port}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {}),
    });
  } catch {}
  rebuildTrayMenu();
}

function rebuildTrayMenu() {
  if (!tray || !appServer) return;
  const st = appServer.publicState();
  const eng = st.engine || {};
  const settings = st.settings || {};
  const isFa = settings.language !== 'en';
  const isUp = eng.status === 'running';
  const isBusy = eng.status === 'starting';

  const statusText = isUp
    ? (isFa ? '● متصل و ایمن' : '● Connected')
    : isBusy
      ? (isFa ? '◐ در حال اتصال…' : '◐ Connecting…')
      : (isFa ? '○ آماده اتصال' : '○ Disconnected');

  const nodes = [...(st.nodes || [])].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
  const serverItems = [
    {
      label: isFa ? '⚡ انتخاب خودکار' : '⚡ Auto Select',
      type: 'radio',
      checked: st.selected === 'auto',
      click: () => trayApi('/api/select', { id: 'auto' }),
    },
    ...(settings.warp && settings.warp.enabled && settings.warp.privateKey ? [{
      label: '☁ Cloudflare WARP',
      type: 'radio',
      checked: st.selected === 'warp',
      click: () => trayApi('/api/select', { id: 'warp' }),
    }] : []),
    ...(st.tor && st.tor.status === 'running' ? [{
      label: '🧅 Tor Network',
      type: 'radio',
      checked: st.selected === 'tor',
      click: () => trayApi('/api/select', { id: 'tor' }),
    }] : []),
    ...nodes.slice(0, 12).map((n) => ({
      label: `${n.pinned ? '📌 ' : ''}${n.name}`,
      type: 'radio',
      checked: st.selected === n.id,
      click: () => trayApi('/api/select', { id: n.id }),
    })),
  ];

  const mode = settings.mode || 'system';
  const routing = st.routingMode || 'smart';

  tray.setToolTip(`Sayeban — ${statusText}`);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: statusText, enabled: false },
    {
      label: isUp ? (isFa ? 'قطع اتصال' : 'Disconnect') : (isFa ? 'روشن کردن اتصال' : 'Connect Tunnel'),
      enabled: !isBusy,
      click: () => trayApi(isUp ? '/api/disconnect' : '/api/connect', {}),
    },
    { type: 'separator' },
    { label: isFa ? 'سرور فعال' : 'Active Server', submenu: serverItems },
    {
      label: isFa ? 'حالت اتصال' : 'Connection Mode',
      submenu: [
        { label: isFa ? 'تونل کامل (TUN)' : 'Full Tunnel (TUN)', type: 'radio', checked: mode === 'tun', click: () => trayApi('/api/settings', { settings: { mode: 'tun' } }) },
        { label: isFa ? 'پروکسی سیستم' : 'System Proxy', type: 'radio', checked: mode === 'system', click: () => trayApi('/api/settings', { settings: { mode: 'system' } }) },
        { label: isFa ? 'پروکسی محلی (LAN)' : 'Local Proxy (LAN)', type: 'radio', checked: mode === 'local', click: () => trayApi('/api/settings', { settings: { mode: 'local' } }) },
      ],
    },
    {
      label: isFa ? 'مسیریابی هوشمند' : 'Smart Routing',
      submenu: [
        { label: isFa ? 'هوشمند / بایپس ایران' : 'Smart / Rules', type: 'radio', checked: routing === 'smart', click: () => trayApi('/api/rules', { routingMode: 'smart' }) },
        { label: isFa ? 'تونل سراسری' : 'Global Tunnel', type: 'radio', checked: routing === 'global', click: () => trayApi('/api/rules', { routingMode: 'global' }) },
        { label: isFa ? 'مستقیم' : 'Direct', type: 'radio', checked: routing === 'direct', click: () => trayApi('/api/rules', { routingMode: 'direct' }) },
      ],
    },
    { type: 'separator' },
    { label: isFa ? 'نمایش پنجره سایه‌بان' : 'Show Sayeban', click: () => { if (mainWindow) { mainWindow.show(); mainWindow.focus(); } } },
    { label: isFa ? 'خروج کامل' : 'Exit', click: () => { quitting = true; app.quit(); } },
  ]));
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
  rebuildTrayMenu();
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
    if (clipboardTimer) { clearInterval(clipboardTimer); clipboardTimer = null; }
    if (quitting || !appServer) return;
    event.preventDefault();
    quitting = true;
    appServer.close().catch(() => {}).finally(() => {
      appServer = null;
      app.exit(0);
    });
  });
}
