'use strict';

const os = require('os');
const tls = require('tls');
const net = require('net');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { nodeKey } = require('./analyzer');
const { safeFetch } = require('./security/url-validator');

const BACKUP_FORMAT = 'sayeban-backup-v1';

function buildBackupPayload(state) {
  const s = state || {};
  const cleanSettings = JSON.parse(JSON.stringify(s.settings || {}));
  // Never export host-specific PIN hashes
  delete cleanSettings.securityLock;
  return {
    format: BACKUP_FORMAT,
    exportedAt: new Date().toISOString(),
    selected: s.selected || 'auto',
    routingMode: s.routingMode || 'smart',
    nodes: JSON.parse(JSON.stringify(s.nodes || [])),
    subscriptions: JSON.parse(JSON.stringify(s.subscriptions || [])),
    rules: JSON.parse(JSON.stringify(s.rules || {})),
    profiles: JSON.parse(JSON.stringify(s.profiles || [])),
    settings: cleanSettings,
  };
}

function createBackupEnvelope(state, password = '') {
  const payload = buildBackupPayload(state);
  const pass = String(password || '');
  if (!pass) {
    return {
      format: BACKUP_FORMAT,
      encrypted: false,
      data: payload,
    };
  }
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(pass, salt, 32);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    format: BACKUP_FORMAT,
    encrypted: true,
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    payload: encrypted.toString('base64'),
  };
}

function parseBackupEnvelope(input, password = '') {
  let obj = input;
  if (typeof input === 'string') {
    try { obj = JSON.parse(input); } catch { throw new Error('فایل پشتیبان JSON معتبر نیست'); }
  }
  if (!obj || typeof obj !== 'object') {
    throw new Error('ساختار فایل پشتیبان نامعتبر است');
  }
  if (obj.encrypted) {
    const pass = String(password || '');
    if (!pass) throw new Error('این فایل پشتیبان رمزنگاری شده است؛ رمز عبور را وارد کنید');
    try {
      const salt = Buffer.from(obj.salt, 'base64');
      const iv = Buffer.from(obj.iv, 'base64');
      const tag = Buffer.from(obj.tag, 'base64');
      const key = crypto.scryptSync(pass, salt, 32);
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      const decrypted = Buffer.concat([decipher.update(Buffer.from(obj.payload, 'base64')), decipher.final()]);
      obj = JSON.parse(decrypted.toString('utf8'));
    } catch {
      throw new Error('رمز عبور فایل پشتیبان اشتباه است یا فایل آسیب دیده است');
    }
  } else if (obj.format === BACKUP_FORMAT && obj.data) {
    obj = obj.data;
  }

  if (!obj || !Array.isArray(obj.nodes)) {
    throw new Error('فایل پشتیبان فاقد ساختار معتبر سایه‌بان است');
  }
  return obj;
}

function restoreBackupIntoStore(store, data, { merge = false } = {}) {
  const s = store.get();
  if (merge) {
    const existingKeys = new Set((s.nodes || []).map((n) => n.key || nodeKey(n)));
    const existingIds = new Set((s.nodes || []).map((n) => String(n.id || '')));
    for (const n of (data.nodes || [])) {
      const k = n.key || nodeKey(n);
      if (!existingKeys.has(k)) {
        let safeId = typeof n.id === 'string' ? n.id.trim() : '';
        if (!safeId || !/^[A-Za-z0-9._-]+$/.test(safeId) || existingIds.has(safeId)) {
          safeId = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
        }
        s.nodes.push({ ...n, id: safeId, key: k });
        existingKeys.add(k);
        existingIds.add(safeId);
      }
    }
    const existingSubs = new Set((s.subscriptions || []).map((x) => x.url));
    for (const sub of (data.subscriptions || [])) {
      if (!existingSubs.has(sub.url)) s.subscriptions.push(sub);
    }
    if (Array.isArray(data.profiles)) {
      const pNames = new Set((s.profiles || []).map((p) => p.name));
      for (const pr of data.profiles) {
        if (pr && pr.name && !pNames.has(pr.name)) s.profiles.push(pr);
      }
    }
  } else {
    s.nodes = Array.isArray(data.nodes) ? data.nodes : [];
    s.subscriptions = Array.isArray(data.subscriptions) ? data.subscriptions : [];
    if (data.rules && typeof data.rules === 'object') s.rules = { ...s.rules, ...data.rules };
    if (Array.isArray(data.profiles)) s.profiles = data.profiles;
    if (data.routingMode && ['smart', 'global', 'direct'].includes(data.routingMode)) s.routingMode = data.routingMode;
    if (data.selected) s.selected = data.selected;
    if (data.settings && typeof data.settings === 'object') {
      const keepLock = s.settings.securityLock;
      s.settings = { ...s.settings, ...data.settings, securityLock: keepLock };
    }
  }
  store._migrate();
  store.save();
  return store.get();
}

function getLanInfo(port = 2080, allowLan = false, auth = null) {
  const ifaces = os.networkInterfaces();
  const addresses = [];
  for (const [name, list] of Object.entries(ifaces)) {
    for (const item of list || []) {
      if (item.family === 'IPv4' && !item.internal) {
        addresses.push({ iface: name, ip: item.address });
      }
    }
  }
  // Prefer private RFC1918 LAN addresses first (192.168.x.x, 10.x.x.x, 172.16-31.x.x)
  addresses.sort((a, b) => {
    const score = (ip) => (/^192\.168\./.test(ip) ? 0 : /^10\./.test(ip) ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 2 : 3);
    return score(a.ip) - score(b.ip);
  });
  const primaryIp = addresses[0] ? addresses[0].ip : '127.0.0.1';
  const authPrefix = auth && auth.enabled && auth.user ? `${encodeURIComponent(auth.user)}:${encodeURIComponent(auth.pass || '')}@` : '';
  return {
    allowLan: Boolean(allowLan),
    port: Number(port) || 2080,
    primaryIp,
    addresses,
    httpUrl: `http://${authPrefix}${primaryIp}:${Number(port) || 2080}`,
    socksUrl: `socks5://${authPrefix}${primaryIp}:${Number(port) || 2080}`,
  };
}

function checkPortAvailable(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.unref();
    srv.once('error', (err) => resolve({ port: Number(port), free: false, error: err.code || err.message }));
    srv.listen(Number(port), host, () => srv.close(() => resolve({ port: Number(port), free: true })));
  });
}

function allowWindowsFirewallPort(port) {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') {
      return resolve({ ok: false, unsupported: true, message: 'این ابزار مخصوص فایروال ویندوز (Windows Defender Firewall) است.' });
    }
    const p = Number(port) || 2080;
    const ruleName = `Sayeban LAN Proxy (${p})`;
    execFile('netsh', [
      'advfirewall', 'firewall', 'add', 'rule',
      `name=${ruleName}`, 'dir=in', 'action=allow', 'protocol=TCP', `localport=${p}`,
    ], { windowsHide: true, timeout: 6000 }, (err, stdout, stderr) => {
      if (err) {
        const msg = String(stderr || stdout || err.message).trim();
        return resolve({ ok: false, message: `نیاز به اجرای برنامه با دسترسی Administrator است: ${msg}` });
      }
      resolve({ ok: true, message: `قانون فایروال ویندوز برای پورت ${p} اضافه شد.` });
    });
  });
}

const DEFAULT_SNI_CANDIDATES = [
  'www.microsoft.com',
  'speed.cloudflare.com',
  'cdn.jsdelivr.net',
  'fonts.googleapis.com',
  'www.apple.com',
];

function testSniHandshake(host, port = 443, sni, timeoutMs = 4000) {
  return new Promise((resolve) => {
    const started = Date.now();
    let done = false;
    let sock = null;
    const finish = (ok, extra = {}) => {
      if (done) return;
      done = true;
      try { if (sock) sock.destroy(); } catch {}
      resolve({ sni, host, port: Number(port), ok, ms: ok ? Date.now() - started : null, ...extra });
    };
    try {
      sock = tls.connect({
        host,
        port: Number(port) || 443,
        servername: sni || host,
        rejectUnauthorized: false,
        timeout: timeoutMs,
      }, () => {
        finish(true, { protocol: sock.getProtocol ? sock.getProtocol() : 'TLS' });
      });
      sock.setTimeout(timeoutMs, () => finish(false, { error: 'timeout' }));
      sock.once('error', (err) => finish(false, { error: err.code || err.message }));
    } catch (err) {
      finish(false, { error: err.message });
    }
  });
}

async function scanSniCandidates({ host = '104.16.132.229', port = 443, candidates = DEFAULT_SNI_CANDIDATES } = {}) {
  const list = Array.isArray(candidates) && candidates.length ? candidates : DEFAULT_SNI_CANDIDATES;
  const results = await Promise.all(list.map((sni) => testSniHandshake(host, port, sni, 3800)));
  results.sort((a, b) => {
    if (a.ok !== b.ok) return a.ok ? -1 : 1;
    return (a.ms || 99999) - (b.ms || 99999);
  });
  return results;
}

const http = require('http');
const https = require('https');
const { URL } = require('url');

const ELEVATED_TASK_NAME = 'SayebanElevatedTunnel';

function runExec(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    execFile(cmd, args, { windowsHide: true, timeout: opts.timeout || 15000 }, (err, stdout, stderr) => {
      resolve({
        ok: !err,
        stdout: String(stdout || ''),
        stderr: String(stderr || ''),
        error: err ? err.message : '',
      });
    });
  });
}

async function getElevatedTaskStatus(isAdminNow = false) {
  if (process.platform !== 'win32') {
    return { supported: false, installed: false, isAdmin: Boolean(isAdminNow), taskName: ELEVATED_TASK_NAME };
  }
  const res = await runExec('schtasks', ['/Query', '/TN', ELEVATED_TASK_NAME]);
  return {
    supported: true,
    installed: Boolean(res.ok),
    isAdmin: Boolean(isAdminNow),
    taskName: ELEVATED_TASK_NAME,
  };
}

async function installElevatedTask(exePath, args = []) {
  if (process.platform !== 'win32') {
    return { ok: false, unsupported: true, message: 'این قابلیت مخصوص ویندوز است.' };
  }
  const target = String(exePath || process.execPath || '').trim();
  if (!target) return { ok: false, message: 'مسیر اجرایی برنامه مشخص نیست.' };
  const argLine = (Array.isArray(args) ? args : []).filter(Boolean).map((a) => `"${String(a).replace(/"/g, '')}"`).join(' ');
  const taskRun = argLine ? `"${target}" ${argLine}` : `"${target}"`;
  // Try directly first (succeeds immediately if already running as admin)
  const direct = await runExec('schtasks', ['/Create', '/TN', ELEVATED_TASK_NAME, '/TR', taskRun, '/SC', 'ONCE', '/ST', '00:00', '/RL', 'HIGHEST', '/F']);
  if (direct.ok) {
    return { ok: true, installed: true, message: 'دسترسی خودکار TUN (بدون پاپ‌آپ UAC بعدی) با موفقیت ثبت شد.' };
  }
  // Request single UAC elevation via PowerShell Start-Process -Verb RunAs
  const escapedArgs = ['/Create', '/TN', ELEVATED_TASK_NAME, '/TR', taskRun, '/SC', 'ONCE', '/ST', '00:00', '/RL', 'HIGHEST', '/F']
    .map((x) => `'${String(x).replace(/'/g, "''")}'`)
    .join(',');
  const psScript = `Start-Process -FilePath 'schtasks.exe' -ArgumentList @(${escapedArgs}) -Verb RunAs -Wait -WindowStyle Hidden`;
  const uac = await runExec('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], { timeout: 45000 });
  const verify = await runExec('schtasks', ['/Query', '/TN', ELEVATED_TASK_NAME]);
  if (verify.ok) {
    return { ok: true, installed: true, message: 'تسک اجرای با دسترسی مدیر ثبت شد؛ دفعات بعد TUN بدون UAC اجرا می‌شود.' };
  }
  return {
    ok: false,
    message: uac.stderr || uac.error || direct.stderr || direct.error || 'ثبت تسک با دسترسی مدیر توسط کاربر لغو یا رد شد.',
  };
}

async function runElevatedTask() {
  if (process.platform !== 'win32') return { ok: false, message: 'این قابلیت مخصوص ویندوز است.' };
  const res = await runExec('schtasks', ['/Run', '/TN', ELEVATED_TASK_NAME]);
  if (!res.ok) return { ok: false, message: res.stderr || res.error || 'اجرای تسک مدیر ناموفق بود.' };
  return { ok: true, message: 'درخواست اجرای مجدد با دسترسی مدیر ارسال شد.' };
}

async function removeElevatedTask() {
  if (process.platform !== 'win32') return { ok: false, message: 'این قابلیت مخصوص ویندوز است.' };
  const direct = await runExec('schtasks', ['/Delete', '/TN', ELEVATED_TASK_NAME, '/F']);
  if (direct.ok) return { ok: true, installed: false, message: 'تسک اجرای خودکار مدیر حذف شد.' };
  const psScript = `Start-Process -FilePath 'schtasks.exe' -ArgumentList @('/Delete','/TN','${ELEVATED_TASK_NAME}','/F') -Verb RunAs -Wait -WindowStyle Hidden`;
  await runExec('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], { timeout: 30000 });
  const verify = await runExec('schtasks', ['/Query', '/TN', ELEVATED_TASK_NAME]);
  return verify.ok
    ? { ok: false, message: 'حذف تسک مدیر ناموفق بود.' }
    : { ok: true, installed: false, message: 'تسک اجرای خودکار مدیر حذف شد.' };
}

function normalizeBenchmarkUrl(raw) {
  let s = String(raw || '').trim();
  if (!s) return 'https://cp.cloudflare.com/generate_204';
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  const u = new URL(s);
  if (!['http:', 'https:'].includes(u.protocol)) throw new Error('آدرس باید http یا https باشد');
  return u.toString();
}

async function socks5Request(socksHost, socksPort, targetUrl, timeoutMs = 7000) {
  const u = new URL(targetUrl);
  const isHttps = u.protocol === 'https:';
  const targetHost = u.hostname;
  const targetPort = Number(u.port) || (isHttps ? 443 : 80);
  const pathStr = u.pathname + u.search;
  const started = Date.now();

  const socket = net.connect(Number(socksPort), socksHost);
  socket.setTimeout(timeoutMs);

  let pending = Buffer.alloc(0);
  const readBytes = (sock, minBytes) => new Promise((resolve, reject) => {
    if (pending.length >= minBytes) {
      const out = pending.subarray(0, minBytes);
      pending = pending.subarray(minBytes);
      return resolve(out);
    }
    const onData = (c) => {
      pending = Buffer.concat([pending, c]);
      if (pending.length >= minBytes) {
        cleanup();
        const out = pending.subarray(0, minBytes);
        pending = pending.subarray(minBytes);
        resolve(out);
      }
    };
    const onErr = (e) => { cleanup(); reject(e); };
    const onTimeout = () => { cleanup(); reject(new Error('SOCKS5 timeout')); };
    const cleanup = () => {
      sock.off('data', onData);
      sock.off('error', onErr);
      sock.off('timeout', onTimeout);
    };
    sock.on('data', onData);
    sock.once('error', onErr);
    sock.once('timeout', onTimeout);
  });

  try {
    await new Promise((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('error', reject);
      socket.once('timeout', () => reject(new Error('SOCKS5 connect timeout')));
    });
    socket.write(Buffer.from([0x05, 0x01, 0x00]));
    const greet = await readBytes(socket, 2);
    if (greet[0] !== 0x05 || greet[1] !== 0x00) throw new Error('SOCKS5 auth failed');

    const hostBuf = Buffer.from(targetHost, 'utf8');
    const reqBuf = Buffer.alloc(4 + 1 + hostBuf.length + 2);
    reqBuf[0] = 0x05;
    reqBuf[1] = 0x01;
    reqBuf[2] = 0x00;
    reqBuf[3] = 0x03; // domain
    reqBuf[4] = hostBuf.length;
    hostBuf.copy(reqBuf, 5);
    reqBuf.writeUInt16BE(targetPort, 5 + hostBuf.length);
    socket.write(reqBuf);

    const rep = await readBytes(socket, 4);
    if (rep[1] !== 0x00) throw new Error(`SOCKS5 connect rejected (${rep[1]})`);
    if (rep[3] === 0x01) {
      await readBytes(socket, 6);
    } else if (rep[3] === 0x04) {
      await readBytes(socket, 18);
    } else if (rep[3] === 0x03) {
      const lenBuf = await readBytes(socket, 1);
      await readBytes(socket, lenBuf[0] + 2);
    }
    if (pending.length) {
      socket.unshift(pending);
      pending = Buffer.alloc(0);
    }
    let connSock = socket;
    if (isHttps) {
      connSock = tls.connect({ socket, servername: targetHost, rejectUnauthorized: false });
      await new Promise((resolve, reject) => {
        connSock.once('secureConnect', resolve);
        connSock.once('error', reject);
        connSock.setTimeout(timeoutMs, () => reject(new Error('TLS timeout')));
      });
    }
    const mod = isHttps ? https : http;
    const status = await new Promise((resolve, reject) => {
      const r = mod.request({
        host: targetHost,
        port: targetPort,
        path: pathStr,
        method: 'GET',
        headers: { Host: targetHost, 'User-Agent': 'Sayeban/1.0' },
        createConnection: () => connSock,
        agent: false,
        timeout: timeoutMs,
      }, (res) => {
        res.resume();
        res.on('end', () => resolve(res.statusCode));
        res.on('error', reject);
      });
      r.on('timeout', () => r.destroy(new Error('HTTP timeout')));
      r.on('error', reject);
      r.end();
    });
    return { ok: status >= 200 && status < 400, status, ms: Date.now() - started };
  } finally {
    try { socket.destroy(); } catch {}
  }
}

async function runRouteBenchmark({ url, activeNode = null, warpOutbound = null, torPort = null, tester = null, timeoutMs = 6500 } = {}) {
  const targetUrl = normalizeBenchmarkUrl(url);
  const routes = [];

  const testDirect = async () => {
    const started = Date.now();
    try {
      const res = await safeFetch(targetUrl, { method: 'GET' }, { maxRedirects: 0, timeoutMs, maxBytes: 1024 * 1024 });
      return { id: 'direct', label: 'Direct', ok: res.status >= 200 && res.status < 400, status: res.status, ms: Date.now() - started };
    } catch (err) {
      return { id: 'direct', label: 'Direct', ok: false, status: null, ms: null, error: err.message };
    }
  };

  const testActive = async () => {
    if (!activeNode) {
      return { id: 'active', label: 'Active Node', available: false, ok: false, status: null, ms: null, error: 'کانفیگی انتخاب نشده است' };
    }
    if (!tester) {
      return { id: 'active', label: activeNode.name, available: false, ok: false, status: null, ms: null, error: 'تستر آماده نیست' };
    }
    try {
      const res = await tester.realDelayTest(activeNode, targetUrl, timeoutMs);
      return { id: 'active', label: activeNode.name, available: true, ok: Boolean(res.ok), status: res.status, ms: res.ms, error: res.error };
    } catch (err) {
      return { id: 'active', label: activeNode.name, available: true, ok: false, status: null, ms: null, error: err.message };
    }
  };

  const testWarp = async () => {
    if (!warpOutbound || !warpOutbound.private_key) {
      return { id: 'warp', label: 'Cloudflare WARP', available: false, ok: false, status: null, ms: null, error: 'WARP ثبت نشده است' };
    }
    if (!tester) {
      return { id: 'warp', label: 'Cloudflare WARP', available: false, ok: false, status: null, ms: null, error: 'تستر آماده نیست' };
    }
    try {
      const fakeNode = { id: 'warp-bench', name: 'WARP', outbound: warpOutbound };
      const res = await tester.realDelayTest(fakeNode, targetUrl, timeoutMs);
      return { id: 'warp', label: 'Cloudflare WARP', available: true, ok: Boolean(res.ok), status: res.status, ms: res.ms, error: res.error };
    } catch (err) {
      return { id: 'warp', label: 'Cloudflare WARP', available: true, ok: false, status: null, ms: null, error: err.message };
    }
  };

  const testTor = async () => {
    if (!torPort) {
      return { id: 'tor', label: 'Tor Network', available: false, ok: false, status: null, ms: null, error: 'Tor روشن نیست' };
    }
    try {
      const res = await socks5Request('127.0.0.1', torPort, targetUrl, Math.max(timeoutMs, 10000));
      return { id: 'tor', label: 'Tor Network', available: true, ok: res.ok, status: res.status, ms: res.ms, error: res.ok ? null : `HTTP ${res.status}` };
    } catch (err) {
      return { id: 'tor', label: 'Tor Network', available: true, ok: false, status: null, ms: null, error: err.message };
    }
  };

  const results = await Promise.all([testDirect(), testActive(), testWarp(), testTor()]);
  for (const r of results) routes.push({ available: true, ...r });
  return { url: targetUrl, routes };
}

module.exports = {
  BACKUP_FORMAT,
  ELEVATED_TASK_NAME,
  DEFAULT_SNI_CANDIDATES,
  buildBackupPayload,
  createBackupEnvelope,
  parseBackupEnvelope,
  restoreBackupIntoStore,
  getLanInfo,
  checkPortAvailable,
  allowWindowsFirewallPort,
  testSniHandshake,
  scanSniCandidates,
  getElevatedTaskStatus,
  installElevatedTask,
  runElevatedTask,
  removeElevatedTask,
  normalizeBenchmarkUrl,
  runRouteBenchmark,
};
