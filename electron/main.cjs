'use strict';

const path = require('path');
const crypto = require('crypto');
const { app, BrowserWindow, Menu, shell, dialog, Tray, nativeImage, Notification, clipboard, globalShortcut } = require('electron');
const { createApp } = require('../src/server');
const { DEFAULT_GLOBAL_HOTKEYS } = require('../src/v35-suite');

// Ephemeral per-launch API token so local loopback endpoints stay protected even without user env config.
const APP_API_TOKEN = process.env.SAYEBAN_API_TOKEN || crypto.randomBytes(24).toString('hex');
process.env.SAYEBAN_API_TOKEN = APP_API_TOKEN;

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

let lastHotkeysSig = '';

async function handleGlobalHotkeyAction(action) {
  if (!appServer || !appServer.port) return;
  const st = appServer.publicState();
  const settings = st.settings || {};
  const isFa = settings.language !== 'en';
  try {
    if (action === 'toggleWindow') {
      if (!mainWindow) return;
      if (mainWindow.isVisible() && mainWindow.isFocused()) mainWindow.hide();
      else { mainWindow.show(); mainWindow.focus(); }
      return;
    }
    if (action === 'toggleConnect') {
      const isUp = (st.engine && st.engine.status) === 'running';
      await trayApi(isUp ? '/api/disconnect' : '/api/connect', {}, isFa ? 'سایه‌بان' : 'Sayeban');
      return;
    }
    if (action === 'nextServer') {
      const nodes = Array.isArray(st.nodes) ? st.nodes : [];
      if (!nodes.length) return;
      const curIdx = nodes.findIndex((n) => n.id === st.selected);
      const nextNode = nodes[(curIdx + 1) % nodes.length];
      if (nextNode) {
        await trayApi('/api/select', { id: nextNode.id }, isFa ? `سرور فعال: ${nextNode.name}` : `Server: ${nextNode.name}`);
      }
      return;
    }
    if (action === 'toggleGaming') {
      const next = !Boolean(settings.gamingMode);
      await trayApi('/api/settings', { settings: { gamingMode: next } }, isFa ? `حالت بازی: ${next ? 'روشن' : 'خاموش'}` : `Gaming Mode: ${next ? 'ON' : 'OFF'}`);
      return;
    }
    if (action === 'toggleKillSwitch') {
      const next = !Boolean(settings.killSwitch);
      await trayApi('/api/settings', { settings: { killSwitch: next } }, isFa ? `Kill Switch: ${next ? 'روشن' : 'خاموش'}` : `Kill Switch: ${next ? 'ON' : 'OFF'}`);
      return;
    }
    if (action === 'toggleHttpsUnlock') {
      const next = !Boolean(settings.httpsUnlock && settings.httpsUnlock.enabled);
      await trayApi('/api/v3/https-unlock', { enabled: next }, isFa ? `باز کردن HTTPS: ${next ? 'روشن' : 'خاموش'}` : `HTTPS Unlock: ${next ? 'ON' : 'OFF'}`);
    }
  } catch {}
}

function syncGlobalHotkeys(settings, force = false) {
  if (!globalShortcut || typeof globalShortcut.register !== 'function') return;
  const raw = (settings && settings.globalHotkeys) || DEFAULT_GLOBAL_HOTKEYS;
  const cfg = {
    enabled: raw.enabled !== false,
    shortcuts: { ...DEFAULT_GLOBAL_HOTKEYS.shortcuts, ...(raw.shortcuts || {}) },
  };
  const sig = JSON.stringify(cfg);
  if (!force && sig === lastHotkeysSig) return;
  lastHotkeysSig = sig;
  try { globalShortcut.unregisterAll(); } catch {}
  if (!cfg.enabled) return;
  for (const [action, accelerator] of Object.entries(cfg.shortcuts)) {
    const acc = String(accelerator || '').trim();
    if (!acc) continue;
    try {
      globalShortcut.register(acc, () => { handleGlobalHotkeyAction(action); });
    } catch {}
  }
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
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${APP_API_TOKEN}`,
        },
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
    onSettingsChanged: (s) => { syncLoginItem(s); syncGlobalHotkeys(s); },
    onStateChanged: () => {
      rebuildTrayMenu();
      if (appServer && appServer.store) syncGlobalHotkeys(appServer.store.get().settings);
    },
    onNotify: showDesktopNotification,
    onRelaunch: () => {
      quitting = true;
      setTimeout(() => app.quit(), 250);
    },
  });
  syncLoginItem(appServer.store.get().settings);
  const info = await appServer.listen();
  syncGlobalHotkeys(appServer.store.get().settings, true);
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
  const origin = new URL(url).origin;
  const authFilter = { urls: [`${origin}/*`] };
  mainWindow.webContents.session.webRequest.onBeforeSendHeaders(authFilter, (details, callback) => {
    const reqHeaders = { ...details.requestHeaders };
    if (details.url === origin || details.url.startsWith(`${origin}/`)) {
      for (const k of Object.keys(reqHeaders)) {
        if (k.toLowerCase() === 'authorization') delete reqHeaders[k];
      }
      reqHeaders.Authorization = `Bearer ${APP_API_TOKEN}`;
    }
    callback({ requestHeaders: reqHeaders });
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

async function trayApi(endpoint, body, notifyLabel) {
  if (!appServer || !appServer.port) return null;
  try {
    const res = await fetch(`http://127.0.0.1:${appServer.port}${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${APP_API_TOKEN}`,
      },
      body: JSON.stringify(body || {}),
    });
    const data = await res.json().catch(() => null);
    if (notifyLabel && data) {
      const msg = (data.report && data.report.summaryFa)
        || (data.ace && data.ace.lastReasonFa)
        || (data.ok ? 'انجام شد' : (data.error || 'ناموفق'));
      showDesktopNotification({ title: notifyLabel, body: msg });
    }
    rebuildTrayMenu();
    return data;
  } catch {
    rebuildTrayMenu();
    return null;
  }
}

function rebuildTrayMenu() {
  if (!tray || !appServer) return;
  const st = appServer.publicState();
  const eng = st.engine || {};
  const settings = st.settings || {};
  const isFa = settings.language !== 'en';
  const isUp = eng.status === 'running';
  const isBusy = eng.status === 'starting';
  const activeCore = settings.coreType || 'sing-box';
  const acePhase = (st.v3 && st.v3.ace && st.v3.ace.phase) || 'idle';

  const statusText = isUp
    ? (isFa ? `● متصل و ایمن (${activeCore})` : `● Connected (${activeCore})`)
    : isBusy
      ? (isFa ? '◐ در حال اتصال…' : '◐ Connecting…')
      : (isFa ? '○ آماده اتصال' : '○ Disconnected');

  const activeNodeResult = st.selected && st.results ? st.results[st.selected] : null;
  const googleCheck = activeNodeResult && activeNodeResult.googleCheck ? activeNodeResult.googleCheck : null;
  const googleStatusLabel = googleCheck
    ? (isFa ? `وضعیت گوگل/جمینای: ${googleCheck.okCount}/${googleCheck.total}` : `Google/Gemini: ${googleCheck.okCount}/${googleCheck.total}`)
    : (isFa ? 'بررسی 403 گوگل / جمینای' : 'Check Google / Gemini 403');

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

  const coreItems = [
    ['sing-box', 'sing-box'],
    ['xray', 'Xray-core (XTLS)'],
    ['mihomo', 'Mihomo (Clash Meta)'],
    ['hysteria', 'Hysteria2'],
    ['gost', 'GoST v3'],
  ].map(([id, label]) => ({
    label,
    type: 'radio',
    checked: activeCore === id,
    click: () => trayApi('/api/settings', { settings: { coreType: id } }, isFa ? `هسته: ${label}` : `Core: ${label}`),
  }));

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
    {
      label: isFa ? `🤖 اجرای AutoPilot هوشمند (${acePhase})` : `🤖 Run ACE AutoPilot (${acePhase})`,
      click: () => trayApi('/api/v3/ace/autopilot', { allowConnect: true }, isFa ? 'سایه‌بان ACE' : 'Sayeban ACE'),
    },
    {
      label: `🔍 ${googleStatusLabel}`,
      click: () => trayApi('/api/nodes/check-google', {}, isFa ? 'بررسی گوگل / جمینای' : 'Google / Gemini Check'),
    },
    { type: 'separator' },
    { label: isFa ? 'سرور فعال' : 'Active Server', submenu: serverItems },
    { label: isFa ? 'هسته اتصال (۵ موتور)' : 'Core Engine (5 Cores)', submenu: coreItems },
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
    {
      label: isFa ? 'سوئیچ قطع اضطراری (Kill Switch)' : 'Kill Switch',
      type: 'checkbox',
      checked: Boolean(settings.killSwitch),
      click: (item) => trayApi('/api/settings', { settings: { killSwitch: item.checked } }),
    },
    {
      label: isFa ? 'حالت بازی (کاهش پینگ)' : 'Gaming Mode',
      type: 'checkbox',
      checked: Boolean(settings.gamingMode),
      click: (item) => trayApi('/api/settings', { settings: { gamingMode: item.checked } }),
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
    try { globalShortcut.unregisterAll(); } catch {}
    if (quitting || !appServer) return;
    event.preventDefault();
    quitting = true;
    appServer.close().catch(() => {}).finally(() => {
      appServer = null;
      app.exit(0);
    });
  });
}
