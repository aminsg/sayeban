'use strict';

const fs = require('fs');
const net = require('net');
const path = require('path');
const { execFile } = require('child_process');

const RULE_PREFIX = 'SayebanKillSwitch';

function runPs(script, env = {}) {
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], {
      timeout: 18000,
      windowsHide: true,
      env: { ...process.env, ...env },
    }, (err, stdout, stderr) => {
      resolve({
        ok: !err,
        stdout: String(stdout || ''),
        stderr: String(stderr || ''),
        error: err ? err.message : '',
      });
    });
  });
}

function runNetsh(args) {
  return new Promise((resolve) => {
    execFile('netsh', args, { timeout: 12000, windowsHide: true }, (err, stdout, stderr) => {
      resolve({
        ok: !err,
        stdout: String(stdout || ''),
        stderr: String(stderr || ''),
        error: err ? err.message : '',
      });
    });
  });
}

function markerPath(runtimeDir) {
  return path.join(runtimeDir, 'killswitch-active.json');
}

function extractLiteralIps(hosts = []) {
  const ips = [];
  const seen = new Set();
  for (const h of hosts) {
    const clean = String(h || '').trim().replace(/^\[|\]$/g, '');
    if (net.isIP(clean) && !seen.has(clean)) {
      seen.add(clean);
      ips.push(clean);
    }
  }
  return ips;
}

function buildKillSwitchPlan({ remoteHosts = [], binaryPath = '', tunInterface = 'Sayeban' } = {}) {
  const remoteIps = extractLiteralIps(remoteHosts);
  const rules = [
    {
      name: `${RULE_PREFIX}-AllowLoopback`,
      type: 'remoteip',
      addresses: ['127.0.0.0/8', '::1'],
    },
    {
      name: `${RULE_PREFIX}-AllowLAN`,
      type: 'remoteip',
      addresses: ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '169.254.0.0/16', 'fe80::/10', 'fc00::/7'],
    },
  ];
  if (binaryPath) {
    rules.push({
      name: `${RULE_PREFIX}-AllowSingBox`,
      type: 'program',
      program: binaryPath,
    });
  }
  if (tunInterface) {
    rules.push({
      name: `${RULE_PREFIX}-AllowTun`,
      type: 'interface',
      interfaceAlias: tunInterface,
    });
  }
  if (remoteIps.length) {
    rules.push({
      name: `${RULE_PREFIX}-AllowRemotes`,
      type: 'remoteip',
      addresses: remoteIps,
    });
  }
  return {
    prefix: RULE_PREFIX,
    rules,
    blockLeakDefaultOutbound: true,
    tunInterface,
    remoteIps,
  };
}

const WIN_ENABLE_SCRIPT = `
$ErrorActionPreference = 'Stop'
$marker = $env:SAYE_KS_MARKER
$planJson = $env:SAYE_KS_PLAN | ConvertFrom-Json
$profiles = @('Domain', 'Private', 'Public')
$prev = @{}
foreach ($p in $profiles) {
  try {
    $prof = Get-NetFirewallProfile -Name $p
    $prev[$p] = [string]$prof.DefaultOutboundAction
  } catch {
    $prev[$p] = 'Allow'
  }
}
$backup = @{
  enabledAt = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
  previousOutbound = $prev
}
$backup | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $marker -Encoding UTF8

Get-NetFirewallRule -DisplayName "$($planJson.prefix)-*" -ErrorAction SilentlyContinue | Remove-NetFirewallRule -ErrorAction SilentlyContinue

foreach ($r in $planJson.rules) {
  if ($r.type -eq 'remoteip') {
    New-NetFirewallRule -DisplayName $r.name -Direction Outbound -Action Allow -RemoteAddress $r.addresses -Profile Any -Enabled True | Out-Null
  } elseif ($r.type -eq 'program' -and $r.program -and (Test-Path -LiteralPath $r.program)) {
    New-NetFirewallRule -DisplayName $r.name -Direction Outbound -Action Allow -Program $r.program -Profile Any -Enabled True | Out-Null
  } elseif ($r.type -eq 'interface' -and $r.interfaceAlias) {
    New-NetFirewallRule -DisplayName $r.name -Direction Outbound -Action Allow -InterfaceAlias $r.interfaceAlias -Profile Any -Enabled True -ErrorAction SilentlyContinue | Out-Null
  }
}
Set-NetFirewallProfile -Profile Domain,Private,Public -DefaultOutboundAction Block
Write-Output 'SAYEBAN_KS_OK'
`;

const WIN_DISABLE_SCRIPT = `
$ErrorActionPreference = 'SilentlyContinue'
$marker = $env:SAYE_KS_MARKER
$prefix = $env:SAYE_KS_PREFIX
if (Test-Path -LiteralPath $marker) {
  try {
    $raw = (Get-Content -LiteralPath $marker -Raw).TrimStart([char]0xFEFF) | ConvertFrom-Json
    if ($raw.previousOutbound) {
      foreach ($p in @('Domain', 'Private', 'Public')) {
        $act = $raw.previousOutbound.$p
        if ($act -eq 'Allow' -or $act -eq 'Block' -or $act -eq 'NotConfigured') {
          Set-NetFirewallProfile -Name $p -DefaultOutboundAction $act
        } else {
          Set-NetFirewallProfile -Name $p -DefaultOutboundAction Allow
        }
      }
    } else {
      Set-NetFirewallProfile -Profile Domain,Private,Public -DefaultOutboundAction Allow
    }
  } catch {
    Set-NetFirewallProfile -Profile Domain,Private,Public -DefaultOutboundAction Allow
  }
} else {
  Set-NetFirewallProfile -Profile Domain,Private,Public -DefaultOutboundAction Allow
}
Get-NetFirewallRule -DisplayName "$prefix-*" | Remove-NetFirewallRule
Write-Output 'SAYEBAN_KS_OFF'
`;

async function enableOsKillSwitch(runtimeDir, remoteHosts = [], opts = {}) {
  if (process.platform !== 'win32') {
    return { ok: true, applied: false, message: 'Kill Switch routed strictly inside sing-box.' };
  }
  const mFile = markerPath(runtimeDir);
  fs.mkdirSync(runtimeDir, { recursive: true });
  const plan = buildKillSwitchPlan({
    remoteHosts,
    binaryPath: opts.binaryPath || '',
    tunInterface: opts.tunInterface || 'Sayeban',
  });
  const res = await runPs(WIN_ENABLE_SCRIPT, {
    SAYE_KS_MARKER: mFile,
    SAYE_KS_PLAN: JSON.stringify(plan),
  });
  if (!res.ok || !res.stdout.includes('SAYEBAN_KS_OK')) {
    await disableOsKillSwitch(runtimeDir).catch(() => {});
    return {
      ok: false,
      applied: false,
      message: res.stderr || res.error || 'Windows Firewall access denied',
    };
  }
  return { ok: true, applied: true, blockLeak: true, message: 'Windows Firewall Kill Switch (with BlockLeak) active.' };
}

async function disableOsKillSwitch(runtimeDir) {
  const mFile = markerPath(runtimeDir);
  if (process.platform !== 'win32') {
    try { if (fs.existsSync(mFile)) fs.unlinkSync(mFile); } catch {}
    return { ok: true };
  }
  await runPs(WIN_DISABLE_SCRIPT, {
    SAYE_KS_MARKER: mFile,
    SAYE_KS_PREFIX: RULE_PREFIX,
  });
  // Legacy cleanup just in case old netsh rules existed
  for (const suffix of ['AllowLoopback', 'AllowLAN', 'AllowSingBox', 'AllowTun', 'AllowRemotes', 'BlockLeak']) {
    await runNetsh(['advfirewall', 'firewall', 'delete', 'rule', `name=${RULE_PREFIX}-${suffix}`]);
  }
  try { if (fs.existsSync(mFile)) fs.unlinkSync(mFile); } catch {}
  return { ok: true };
}

async function recoverOsKillSwitch(runtimeDir) {
  const mFile = markerPath(runtimeDir);
  if (!fs.existsSync(mFile)) return false;
  await disableOsKillSwitch(runtimeDir).catch(() => {});
  return true;
}

module.exports = {
  RULE_PREFIX,
  extractLiteralIps,
  buildKillSwitchPlan,
  enableOsKillSwitch,
  disableOsKillSwitch,
  recoverOsKillSwitch,
};
