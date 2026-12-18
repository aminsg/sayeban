#!/usr/bin/env node
// Sayeban CLI — control and inspect a running local Sayeban instance from any terminal/script.
// Usage:
//   node scripts/sayeban-cli.mjs status [--url=http://127.0.0.1:3000]
//   node scripts/sayeban-cli.mjs connect | disconnect | panic | leak-test
//   node scripts/sayeban-cli.mjs select <nodeId|auto|warp|tor>
//   node scripts/sayeban-cli.mjs trace <domain-or-ip> [appName]
//   node scripts/sayeban-cli.mjs config [sing-box|xray|mihomo]
//   node scripts/sayeban-cli.mjs test [tcp|real|speed|full]

const rawArgs = process.argv.slice(2);
const urlFlag = rawArgs.find((a) => a.startsWith('--url='));
const baseUrl = ((urlFlag && urlFlag.slice(6)) || process.env.SAYEBAN_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const args = rawArgs.filter((a) => !a.startsWith('--'));
const cmd = args[0] || 'help';

async function api(method, pathname, body) {
  const res = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data;
}

async function main() {
  switch (cmd) {
    case 'status': {
      const { state } = await api('GET', '/api/state');
      console.log(JSON.stringify({
        status: state.engine.status,
        coreType: state.engine.coreType,
        mode: state.engine.mode,
        mixedPort: state.engine.mixedPort,
        selected: state.selected,
        nodesCount: (state.nodes || []).length,
        routingMode: state.routingMode,
        unblocker: state.unblocker ? state.unblocker.status : 'stopped',
        vaultLocked: Boolean(state.vault && state.vault.locked),
      }, null, 2));
      break;
    }
    case 'connect':
      console.log(JSON.stringify(await api('POST', '/api/connect', {}), null, 2));
      break;
    case 'disconnect':
      console.log(JSON.stringify(await api('POST', '/api/disconnect', {}), null, 2));
      break;
    case 'panic':
      console.log(JSON.stringify(await api('POST', '/api/ops/panic', {}), null, 2));
      break;
    case 'select':
      if (!args[1]) throw new Error('Specify a node ID, "auto", "warp", or "tor"');
      console.log(JSON.stringify(await api('POST', '/api/select', { id: args[1] }), null, 2));
      break;
    case 'leak-test':
      console.log(JSON.stringify(await api('GET', '/api/forensics/leak-test'), null, 2));
      break;
    case 'trace':
      if (!args[1]) throw new Error('Specify a domain or IP to trace');
      console.log(JSON.stringify(await api('POST', '/api/engineering/route-trace', { target: args[1], app: args[2] || '' }), null, 2));
      break;
    case 'config': {
      const core = args[1] ? `?core=${encodeURIComponent(args[1])}` : '';
      const data = await api('GET', `/api/engineering/config-preview${core}`);
      console.log(data.content);
      break;
    }
    case 'test': {
      const mode = ['tcp', 'real', 'speed', 'full'].includes(args[1]) ? args[1] : 'tcp';
      console.log(JSON.stringify(await api('POST', `/api/test/${mode}`, {}), null, 2));
      break;
    }
    default:
      console.log([
        'Sayeban CLI',
        'Commands:',
        '  status                         Show engine/core/node status',
        '  connect                        Connect tunnel',
        '  disconnect                     Disconnect tunnel',
        '  select <id|auto|warp|tor>      Switch active server',
        '  test [tcp|real|speed|full]     Start batch test',
        '  trace <domain|ip> [app]        Trace routing decision',
        '  leak-test                      Run DNS & IPv6 leak audit',
        '  config [sing-box|xray|mihomo]  Print generated core config',
        '  panic                          Execute emergency Panic Mode',
        'Options:',
        '  --url=http://127.0.0.1:3000    Target Sayeban API URL',
      ].join('\n'));
  }
}

main().catch((err) => {
  console.error(`[sayeban-cli] Error: ${err.message}`);
  process.exit(1);
});
