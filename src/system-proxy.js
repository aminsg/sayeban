'use strict';

/**
 * Operating-system proxy integration.
 *  - Windows: WinINET registry settings (browsers / Electron / Edge / Chrome) plus
 *    per-user HTTP_PROXY / HTTPS_PROXY / ALL_PROXY environment variables so new
 *    CMD, PowerShell, curl.exe, Python, Node and Git sessions use the proxy.
 *  - macOS: networksetup for every enabled network service.
 *  - Linux: GNOME gsettings (manual proxy).
 * A backup of the previous configuration is written before changing anything and
 * restored on disconnect or on the next start after a crash.
 */

const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const WIN_OVERRIDE = '<local>;localhost;127.*;10.*;172.16.*;172.17.*;172.18.*;172.19.*;172.20.*;172.21.*;172.22.*;172.23.*;172.24.*;172.25.*;172.26.*;172.27.*;172.28.*;172.29.*;172.30.*;172.31.*;192.168.*';

function run(file, args, opts = {}) {
  return new Promise((resolve) => {
    execFile(file, args, {
      timeout: opts.timeout || 20000,
      windowsHide: true,
      maxBuffer: 2 * 1024 * 1024,
      env: { ...process.env, ...(opts.env || {}) },
    }, (err, stdout, stderr) => {
      resolve({
        ok: !err,
        code: err ? (typeof err.code === 'number' ? err.code : 1) : 0,
        stdout: String(stdout || ''),
        stderr: String(stderr || ''),
        error: err ? err.message : '',
      });
    });
  });
}

function writeBackup(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

function removeBackup(file) {
  try {
    if (fs.existsSync(file)) fs.unlinkSync(file);
  } catch {
    // ignore
  }
}

function errorSummary(result) {
  const text = `${result.stderr || ''} ${result.stdout || ''} ${result.error || ''}`.trim();
  return text.split(/\r?\n/).filter(Boolean).slice(-3).join(' | ').slice(0, 400);
}

/* ------------------------------------------------------------------ Windows */

const WIN_ENABLE_SCRIPT = `
$ErrorActionPreference = 'Stop'
$key = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'
$backup = $env:SAYE_PROXY_BACKUP
if (-not (Test-Path -LiteralPath $backup)) {
  $p = Get-ItemProperty -LiteralPath $key
  $envBackup = @{
    HTTP_PROXY  = [Environment]::GetEnvironmentVariable('HTTP_PROXY','User')
    HTTPS_PROXY = [Environment]::GetEnvironmentVariable('HTTPS_PROXY','User')
    ALL_PROXY   = [Environment]::GetEnvironmentVariable('ALL_PROXY','User')
    NO_PROXY    = [Environment]::GetEnvironmentVariable('NO_PROXY','User')
  }
  $data = @{
    proxyEnable   = [int]$p.ProxyEnable
    proxyServer   = [string]$p.ProxyServer
    proxyOverride = [string]$p.ProxyOverride
    autoConfigURL = [string]$p.AutoConfigURL
    env           = $envBackup
  }
  $parent = Split-Path -Parent $backup
  if ($parent -and -not (Test-Path -LiteralPath $parent)) { New-Item -ItemType Directory -Path $parent -Force | Out-Null }
  $data | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $backup -Encoding UTF8
}
$port = $env:SAYE_PROXY_PORT
$server = "http=127.0.0.1:$port;https=127.0.0.1:$port;socks=127.0.0.1:$port"
Set-ItemProperty -LiteralPath $key -Name ProxyEnable -Value 1 -Type DWord
Set-ItemProperty -LiteralPath $key -Name ProxyServer -Value $server -Type String
Set-ItemProperty -LiteralPath $key -Name ProxyOverride -Value '${WIN_OVERRIDE}' -Type String
Remove-ItemProperty -LiteralPath $key -Name AutoConfigURL -ErrorAction SilentlyContinue
Add-Type -Namespace SayebanWinInet -Name Native -MemberDefinition '[DllImport("wininet.dll", SetLastError=true)] public static extern bool InternetSetOption(IntPtr hInternet, int dwOption, IntPtr lpBuffer, int dwBufferLength);'
[SayebanWinInet.Native]::InternetSetOption([IntPtr]::Zero, 39, [IntPtr]::Zero, 0) | Out-Null
[SayebanWinInet.Native]::InternetSetOption([IntPtr]::Zero, 37, [IntPtr]::Zero, 0) | Out-Null
[Environment]::SetEnvironmentVariable('HTTP_PROXY', "http://127.0.0.1:$port", 'User')
[Environment]::SetEnvironmentVariable('HTTPS_PROXY', "http://127.0.0.1:$port", 'User')
[Environment]::SetEnvironmentVariable('ALL_PROXY', "socks5h://127.0.0.1:$port", 'User')
[Environment]::SetEnvironmentVariable('NO_PROXY', 'localhost,127.0.0.1,::1', 'User')
Write-Output 'SAYEBAN_OK'
`;

const WIN_DISABLE_SCRIPT = `
$ErrorActionPreference = 'Stop'
$key = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'
$backup = $env:SAYE_PROXY_BACKUP
if (Test-Path -LiteralPath $backup) {
  $raw = (Get-Content -LiteralPath $backup -Raw).TrimStart([char]0xFEFF)
  $b = $raw | ConvertFrom-Json
  if ([int]$b.proxyEnable -eq 1) {
    Set-ItemProperty -LiteralPath $key -Name ProxyEnable -Value 1 -Type DWord
  } else {
    Set-ItemProperty -LiteralPath $key -Name ProxyEnable -Value 0 -Type DWord
  }
  if ($b.proxyServer) { Set-ItemProperty -LiteralPath $key -Name ProxyServer -Value ([string]$b.proxyServer) -Type String }
  else { Remove-ItemProperty -LiteralPath $key -Name ProxyServer -ErrorAction SilentlyContinue }
  if ($b.proxyOverride) { Set-ItemProperty -LiteralPath $key -Name ProxyOverride -Value ([string]$b.proxyOverride) -Type String }
  else { Remove-ItemProperty -LiteralPath $key -Name ProxyOverride -ErrorAction SilentlyContinue }
  if ($b.autoConfigURL) { Set-ItemProperty -LiteralPath $key -Name AutoConfigURL -Value ([string]$b.autoConfigURL) -Type String }
  else { Remove-ItemProperty -LiteralPath $key -Name AutoConfigURL -ErrorAction SilentlyContinue }
  foreach ($n in @('HTTP_PROXY','HTTPS_PROXY','ALL_PROXY','NO_PROXY')) {
    $v = $null
    if ($b.env -and ($b.env.PSObject.Properties.Name -contains $n)) { $v = $b.env.PSObject.Properties[$n].Value }
    if ($v) { [Environment]::SetEnvironmentVariable($n, [string]$v, 'User') }
    else { [Environment]::SetEnvironmentVariable($n, $null, 'User') }
  }
} else {
  Set-ItemProperty -LiteralPath $key -Name ProxyEnable -Value 0 -Type DWord
  foreach ($n in @('HTTP_PROXY','HTTPS_PROXY','ALL_PROXY')) {
    $v = [Environment]::GetEnvironmentVariable($n,'User')
    if ($v -and $v -match '^https?://127\\.0\\.0\\.1:\\d+$' -or $v -and $v -match '^socks5h://127\\.0\\.0\\.1:\\d+$') {
      [Environment]::SetEnvironmentVariable($n, $null, 'User')
    }
  }
}
Add-Type -Namespace SayebanWinInet -Name Native -MemberDefinition '[DllImport("wininet.dll", SetLastError=true)] public static extern bool InternetSetOption(IntPtr hInternet, int dwOption, IntPtr lpBuffer, int dwBufferLength);'
[SayebanWinInet.Native]::InternetSetOption([IntPtr]::Zero, 39, [IntPtr]::Zero, 0) | Out-Null
[SayebanWinInet.Native]::InternetSetOption([IntPtr]::Zero, 37, [IntPtr]::Zero, 0) | Out-Null
Write-Output 'SAYEBAN_OK'
`;

function powershell(script, backupFile, port) {
  return run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], {
    env: { SAYE_PROXY_BACKUP: backupFile, SAYE_PROXY_PORT: String(port || '') },
    timeout: 25000,
  });
}

async function enableWindows(port, backupFile) {
  const res = await powershell(WIN_ENABLE_SCRIPT, backupFile, port);
  if (!res.ok || !res.stdout.includes('SAYEBAN_OK')) {
    return { ok: false, message: `تنظیم پروکسی ویندوز ناموفق بود: ${errorSummary(res)}` };
  }
  return { ok: true, message: 'پروکسی سیستم‌عامل (WinINET) و متغیرهای محیطی CMD فعال شد.' };
}

async function disableWindows(backupFile, force) {
  if (!force && !fs.existsSync(backupFile)) {
    return { ok: true, message: 'پروکسی سیستمی برای بازگردانی وجود ندارد.' };
  }
  const res = await powershell(WIN_DISABLE_SCRIPT, backupFile, '');
  if (!res.ok) return { ok: false, message: `بازگردانی پروکسی ویندوز ناموفق بود: ${errorSummary(res)}` };
  removeBackup(backupFile);
  return { ok: true, message: 'تنظیمات پروکسی سیستم بازگردانی شد.' };
}

/* -------------------------------------------------------------------- macOS */

async function macServices() {
  const res = await run('networksetup', ['-listallnetworkservices']);
  if (!res.ok) return [];
  return res.stdout.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('*') && !l.startsWith('An asterisk'));
}

function parseMacProxy(text) {
  const state = { enabled: false, server: '', port: 0 };
  for (const line of String(text || '').split(/\r?\n/)) {
    const [k, ...rest] = line.split(':');
    const value = rest.join(':').trim();
    if (/^Enabled$/i.test(k.trim())) state.enabled = value === '1';
    if (/^Server$/i.test(k.trim())) state.server = value;
    if (/^Port$/i.test(k.trim())) state.port = Number(value) || 0;
  }
  return state;
}

async function macGetState(service) {
  const out = {};
  for (const [key, flag] of [['web', '-getwebproxy'], ['secure', '-getsecurewebproxy'], ['socks', '-getsocksfirewallproxy']]) {
    const res = await run('networksetup', [flag, service]);
    out[key] = res.ok ? parseMacProxy(res.stdout) : { enabled: false, server: '', port: 0 };
  }
  return out;
}

async function enableMac(port, backupFile) {
  const services = await macServices();
  if (!services.length) return { ok: false, message: 'هیچ سرویس شبکه‌ای در مک پیدا نشد.' };
  if (!fs.existsSync(backupFile)) {
    const backup = { services: {} };
    for (const svc of services) backup.services[svc] = await macGetState(svc);
    writeBackup(backupFile, backup);
  }
  const failures = [];
  for (const svc of services) {
    const steps = [
      ['-setwebproxy', svc, '127.0.0.1', String(port)],
      ['-setsecurewebproxy', svc, '127.0.0.1', String(port)],
      ['-setsocksfirewallproxy', svc, '127.0.0.1', String(port)],
      ['-setwebproxystate', svc, 'on'],
      ['-setsecurewebproxystate', svc, 'on'],
      ['-setsocksfirewallproxystate', svc, 'on'],
    ];
    for (const args of steps) {
      const res = await run('networksetup', args);
      if (!res.ok) failures.push(errorSummary(res));
    }
  }
  if (failures.length) {
    await disableMac(backupFile, true).catch(() => {});
    return {
      ok: false,
      message: `تنظیم پروکسی سیستم مک ناموفق بود (برای networksetup به دسترسی مدیر نیاز است): ${failures[0]}`,
    };
  }
  return { ok: true, message: 'پروکسی سیستم‌عامل مک فعال شد.' };
}

async function disableMac(backupFile, force) {
  if (!fs.existsSync(backupFile)) {
    if (!force) return { ok: true, message: 'پروکسی سیستمی برای بازگردانی وجود ندارد.' };
    return { ok: true, message: 'بازگردانی انجام شد.' };
  }
  let backup;
  try {
    backup = JSON.parse(fs.readFileSync(backupFile, 'utf8'));
  } catch {
    removeBackup(backupFile);
    return { ok: false, message: 'فایل پشتیبان پروکسی مک خوانده نشد.' };
  }
  const failures = [];
  for (const [svc, state] of Object.entries(backup.services || {})) {
    for (const [key, prefix] of [['web', 'web'], ['secure', 'secureweb'], ['socks', 'socksfirewall']]) {
      const s = state[key] || { enabled: false, server: '', port: 0 };
      if (s.enabled && s.server) {
        const setter = key === 'web' ? '-setwebproxy' : key === 'secure' ? '-setsecurewebproxy' : '-setsocksfirewallproxy';
        const onOff = key === 'web' ? '-setwebproxystate' : key === 'secure' ? '-setsecurewebproxystate' : '-setsocksfirewallproxystate';
        let res = await run('networksetup', [setter, svc, s.server, String(s.port || 0)]);
        if (!res.ok) failures.push(errorSummary(res));
        res = await run('networksetup', [onOff, svc, 'on']);
        if (!res.ok) failures.push(errorSummary(res));
      } else {
        const off = key === 'web' ? '-setwebproxystate' : key === 'secure' ? '-setsecurewebproxystate' : '-setsocksfirewallproxystate';
        const res = await run('networksetup', [off, svc, 'off']);
        if (!res.ok) failures.push(errorSummary(res));
      }
    }
  }
  removeBackup(backupFile);
  if (failures.length) return { ok: false, message: `بازگردانی پروکسی مک ناموفق بود: ${failures[0]}` };
  return { ok: true, message: 'تنظیمات پروکسی مک بازگردانی شد.' };
}

/* -------------------------------------------------------------------- Linux */

const LINUX_KEYS = [
  ['mode', 'org.gnome.system.proxy', 'mode'],
  ['httpHost', 'org.gnome.system.proxy.http', 'host'],
  ['httpPort', 'org.gnome.system.proxy.http', 'port'],
  ['httpsHost', 'org.gnome.system.proxy.https', 'host'],
  ['httpsPort', 'org.gnome.system.proxy.https', 'port'],
  ['socksHost', 'org.gnome.system.proxy.socks', 'host'],
  ['socksPort', 'org.gnome.system.proxy.socks', 'port'],
  ['ignoreHosts', 'org.gnome.system.proxy', 'ignore-hosts'],
];

async function linuxGet(backupFile) {
  const backup = {};
  for (const [key, schema, prop] of LINUX_KEYS) {
    const res = await run('gsettings', ['get', schema, prop]);
    backup[key] = res.ok ? res.stdout.trim() : '';
  }
  writeBackup(backupFile, backup);
  return backup;
}

async function gset(schema, prop, value) {
  return run('gsettings', ['set', schema, prop, value]);
}

async function enableLinux(port, backupFile) {
  const test = await run('gsettings', ['get', 'org.gnome.system.proxy', 'mode']);
  if (!test.ok) {
    return {
      ok: false,
      message: 'پروکسی سیستم‌عامل روی این سیستم پشتیبانی نمی‌شود (gsettings / محیط گرافیکی GNOME پیدا نشد). حالت «فقط پروکسی محلی» یا «تونل کامل» را انتخاب کنید.',
    };
  }
  if (!fs.existsSync(backupFile)) await linuxGet(backupFile);
  const steps = [
    ['org.gnome.system.proxy', 'mode', 'manual'],
    ['org.gnome.system.proxy.http', 'host', '127.0.0.1'],
    ['org.gnome.system.proxy.http', 'port', String(port)],
    ['org.gnome.system.proxy.https', 'host', '127.0.0.1'],
    ['org.gnome.system.proxy.https', 'port', String(port)],
    ['org.gnome.system.proxy.socks', 'host', '127.0.0.1'],
    ['org.gnome.system.proxy.socks', 'port', String(port)],
    ['org.gnome.system.proxy', 'ignore-hosts', "['localhost','127.0.0.0/8','::1']"],
  ];
  for (const [schema, prop, value] of steps) {
    const res = await gset(schema, prop, value);
    if (!res.ok) {
      return { ok: false, message: `تنظیم پروکسی GNOME ناموفق بود: ${errorSummary(res)}` };
    }
  }
  return { ok: true, message: 'پروکسی سیستم‌عامل (GNOME) فعال شد.' };
}

async function disableLinux(backupFile, force) {
  if (!fs.existsSync(backupFile)) {
    if (!force) return { ok: true, message: 'پروکسی سیستمی برای بازگردانی وجود ندارد.' };
    await gset('org.gnome.system.proxy', 'mode', 'none');
    return { ok: true, message: 'پروکسی GNOME خاموش شد.' };
  }
  let backup;
  try {
    backup = JSON.parse(fs.readFileSync(backupFile, 'utf8'));
  } catch {
    removeBackup(backupFile);
    return { ok: false, message: 'فایل پشتیبان پروکسی GNOME خوانده نشد.' };
  }
  let failed = false;
  for (const [key, schema, prop] of LINUX_KEYS) {
    const value = backup[key];
    if (!value) continue;
    const res = await gset(schema, prop, value);
    if (!res.ok) failed = true;
  }
  if (failed) {
    const res = await gset('org.gnome.system.proxy', 'mode', 'none');
    if (!res.ok) {
      removeBackup(backupFile);
      return { ok: false, message: `بازگردانی پروکسی GNOME ناموفق بود: ${errorSummary(res)}` };
    }
  }
  removeBackup(backupFile);
  return { ok: true, message: 'تنظیمات پروکسی GNOME بازگردانی شد.' };
}

/* ------------------------------------------------------------------ exports */

async function enableSystemProxy(platform, port, backupFile) {
  if (platform === 'win32') return enableWindows(port, backupFile);
  if (platform === 'darwin') return enableMac(port, backupFile);
  if (platform === 'linux') return enableLinux(port, backupFile);
  return { ok: false, message: `پروکسی سیستم‌عامل برای ${platform} پشتیبانی نمی‌شود.` };
}

async function disableSystemProxy(platform, backupFile, opts = {}) {
  const force = Boolean(opts.force);
  if (platform === 'win32') return disableWindows(backupFile, force);
  if (platform === 'darwin') return disableMac(backupFile, force);
  if (platform === 'linux') return disableLinux(backupFile, force);
  return { ok: true, message: 'موردی برای بازگردانی نیست.' };
}

/** Restore leftovers from a previous crash. Returns true if a backup was restored. */
async function recoverSystemProxy(platform, backupFile) {
  if (!fs.existsSync(backupFile)) return false;
  try {
    const res = await disableSystemProxy(platform, backupFile, { force: true });
    return Boolean(res.ok);
  } catch {
    return false;
  }
}

module.exports = {
  enableSystemProxy,
  disableSystemProxy,
  recoverSystemProxy,
  WIN_OVERRIDE,
};
