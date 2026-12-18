'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const { buildMihomoConfig } = require('../src/mihomo-config');
const { buildMihomoDownloadSpec } = require('../src/tools');
const {
  expandCidrCandidates,
  runCidrSweep,
  runActiveDpiLab,
  runFullLeakAudit,
  summarizeJitterSamples,
} = require('../src/forensics');
const {
  traceRouteForTarget,
  generateVpsProvisionScript,
  generateRelayScripts,
  parseArpTable,
  getVaultStatus,
  lockVault,
  unlockVault,
  isBlockedWebhookHost,
  sendWebhookNotification,
} = require('../src/ops-tools');
const { Store } = require('../src/store');
const { createApp } = require('../src/server');
const { generateWireGuardKeypair, buildWarpOutbound } = require('../src/warp');

test('buildMihomoConfig emits valid YAML with load-balance, reverse WARP cycle guard, and LAN client blocks', () => {
  const k1 = generateWireGuardKeypair();
  const outer = buildWarpOutbound({
    enabled: true,
    registered: true,
    privateKey: k1.privateKey,
    peerPublicKey: 'bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=',
    endpoint: '162.159.192.1',
    port: 2408,
    addressV4: '172.16.0.2/32',
    mtu: 1280,
  }, 'warp');

  const built = buildMihomoConfig({
    routingMode: 'smart',
    settings: {
      mode: 'local',
      localPort: 2080,
      blockedLanIps: ['192.168.1.99'],
      warp: { enabled: true, detourNodeId: 'n1' },
      loadBalance: { enabled: true, strategy: 'round_robin', nodeIds: ['n1', 'n2'] },
    },
    rules: { iranDirect: true, adBlock: true, directDomains: ['bank.ir'], proxyDomains: ['openai.com'], blockDomains: ['ads.bad'], appRules: [{ app: 'chrome.exe', action: 'proxy' }] },
    nodes: [
      {
        id: 'n1',
        name: 'DE Node',
        protocol: 'vless',
        detourNodeId: 'warp', // Cycle attempt must be ignored
        outbound: {
          type: 'vless',
          server: '198.51.100.1',
          server_port: 443,
          uuid: '11111111-2222-3333-4444-555555555501',
          tls: { enabled: true, server_name: 'cdn.example.com', reality: { enabled: true, public_key: 'pk', short_id: 'ab' } },
        },
      },
      {
        id: 'n2',
        name: 'NL HY2',
        protocol: 'hysteria2',
        outbound: { type: 'hysteria2', server: '198.51.100.2', server_port: 443, password: 'pw', tls: { enabled: true, server_name: 'hy.example.com' } },
      },
    ],
  }, {
    resourcesDir: path.resolve(__dirname, '..', 'resources'),
    mixedPort: 2080,
    apiPort: 9095,
    apiSecret: 's3cr3t',
    selectedTag: 'auto',
    warpOutbound: outer,
  });

  assert.equal(built.unsupportedProtocols.length, 0);
  const n1 = built.config.proxies.find((p) => p.name === 'node-n1');
  const warp = built.config.proxies.find((p) => p.name === 'warp');
  const lbGroup = built.config['proxy-groups'].find((g) => g.name === 'balance');
  assert.equal(n1['dialer-proxy'], undefined);
  assert.equal(warp['dialer-proxy'], 'node-n1');
  assert.ok(lbGroup && lbGroup.type === 'load-balance' && lbGroup.strategy === 'round-robin');
  assert.ok(built.config.rules.includes('SRC-IP-CIDR,192.168.1.99/32,REJECT'));
  assert.ok(built.config.rules.includes('DOMAIN-SUFFIX,openai.com,proxy'));
  assert.ok(built.yaml.includes('mixed-port: 2080'));
  assert.ok(built.yaml.includes('type: load-balance'));
});

test('buildMihomoDownloadSpec maps platforms and architectures accurately', () => {
  const win64 = buildMihomoDownloadSpec('win32', 'x64');
  assert.equal(win64.binName, 'mihomo.exe');
  assert.equal(win64.ext, 'zip');
  assert.equal(win64.osPart, 'windows');
  assert.equal(win64.archPart, 'amd64');

  const linuxArm = buildMihomoDownloadSpec('linux', 'arm64');
  assert.equal(linuxArm.binName, 'mihomo');
  assert.equal(linuxArm.ext, 'gz');
  assert.equal(linuxArm.osPart, 'linux');
  assert.equal(linuxArm.archPart, 'arm64');
});

test('forensics module expands CIDR ranges, sweeps with loss/jitter scoring, and detects DPI modes', async () => {
  const ips = expandCidrCandidates('104.16.132.0/24', 10);
  assert.equal(ips.length, 10);
  assert.ok(ips.every((ip) => ip.startsWith('104.16.132.')));

  const sweep = await runCidrSweep({
    cidrs: ['104.16.132.0/29'],
    maxPerCidr: 4,
    rounds: 2,
    probeFn: async (ip) => {
      if (ip.endsWith('.1')) return { ok: true, tcpMs: 18, tlsMs: 22, tlsVersion: 'TLSv1.3', tls13: true };
      if (ip.endsWith('.2')) return { ok: true, tcpMs: 80, tlsMs: 100, tlsVersion: 'TLSv1.2', tls13: false };
      return { ok: false, tcpMs: null, tlsMs: null, error: 'timeout' };
    },
  });
  assert.equal(sweep.reachable, 2);
  assert.ok(sweep.best && sweep.best.ip.endsWith('.1'));

  const poisoned = await runActiveDpiLab({
    domain: 'blocked.example.com',
    sysResolveFn: async () => ['10.10.34.35'],
    dohResolveFn: async () => ['142.250.180.46'],
    tlsProbeFn: async (_h, _p, sni) => (sni === 'www.cloudflare.com'
      ? { ok: true, tcpMs: 20, tlsMs: 30 }
      : { ok: false, error: 'ECONNRESET' }),
  });
  assert.equal(poisoned.verdict, 'dns_poisoning');
  assert.equal(poisoned.dns.poisoned, true);
  assert.equal(poisoned.tls.sniBlocked, true);
  assert.equal(poisoned.tls.rstDetected, true);

  const leak = await runFullLeakAudit({
    engine: { status: 'stopped', checkDnsLeak: async () => ({ ok: true, leaked: false }) },
    store: { get: () => ({ settings: { ipv6: true } }) },
    ipv6CheckFn: async () => ({ ip: '203.0.113.10', isIpv6: false }),
  });
  assert.equal(leak.verdict, 'safe');

  const jitter = summarizeJitterSamples([
    { ok: true, ms: 20 },
    { ok: true, ms: 40 },
    { ok: false, ms: null },
    { ok: true, ms: 30 },
  ]);
  assert.equal(jitter.lossPct, 25);
  assert.equal(jitter.avgMs, 30);
  assert.equal(jitter.jitterMs, 15);
});

test('ops-tools covers route trace, VPS script, relay generator, ARP parsing, Vault round-trip, and webhook SSRF guard', async () => {
  const trace = traceRouteForTarget({
    routingMode: 'smart',
    selected: 'node1',
    rules: { iranDirect: true, adBlock: true, directDomains: ['mybank.com'], proxyDomains: ['claude.ai'], blockDomains: ['bad.local'], appRules: [] },
    settings: {},
  }, { target: 'https://api.claude.ai/v1' });
  assert.equal(trace.outbound, 'node1');
  assert.equal(trace.ruleType, 'proxy_list');

  const vps = generateVpsProvisionScript({ protocol: 'vless-reality', serverIp: '198.51.100.55', port: 443, sni: 'www.microsoft.com' });
  assert.ok(vps.script.includes('reality-keypair'));
  assert.ok(vps.shareLink.startsWith('vless://'));

  const relay = generateRelayScripts({ tool: 'rathole', iranIp: '1.2.3.4', foreignIp: '5.6.7.8', listenPort: 443, targetPort: 8443 });
  assert.ok(relay.iranScript.includes('[server.services.sayeban]'));
  assert.ok(relay.foreignScript.includes('1.2.3.4'));

  const arp = parseArpTable('192.168.1.12 dev eth0 lladdr aa:bb:cc:dd:ee:ff REACHABLE\n192.168.1.20 11-22-33-44-55-66 dynamic');
  assert.equal(arp.length, 2);
  assert.equal(arp[1].mac, '11:22:33:44:55:66');

  // Vault AES-256-GCM lock/unlock + wrong password check
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-vault-'));
  try {
    const store = new Store(dir);
    store.addNode({
      name: 'Secret Node',
      protocol: 'vless',
      host: '198.51.100.9',
      port: 443,
      outbound: { type: 'vless', server: '198.51.100.9', server_port: 443, uuid: crypto.randomUUID() },
    });
    store.save();
    assert.equal(getVaultStatus(dir).locked, false);
    lockVault(dir, store, 'my-strong-pw');
    assert.equal(getVaultStatus(dir).locked, true);
    assert.equal(store.get().nodes.length, 0);
    assert.throws(() => unlockVault(dir, store, 'wrong-pw'));
    unlockVault(dir, store, 'my-strong-pw');
    assert.equal(getVaultStatus(dir).locked, false);
    assert.equal(store.get().nodes.length, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }

  // Webhook SSRF protection
  assert.equal(isBlockedWebhookHost('127.0.0.1'), true);
  assert.equal(isBlockedWebhookHost('169.254.169.254'), true);
  assert.equal(isBlockedWebhookHost('192.168.1.1'), true);
  assert.equal(isBlockedWebhookHost('hooks.slack.com'), false);
  await assert.rejects(() => sendWebhookNotification('http://127.0.0.1:9999/hook', { event: 'test' }));

  const srv = http.createServer((req, res) => {
    req.resume();
    res.writeHead(200);
    res.end('ok');
  });
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  try {
    const whRes = await sendWebhookNotification(`http://127.0.0.1:${srv.address().port}/hook`, { event: 'test' }, { allowLocalTest: true });
    assert.equal(whRes.ok, true);
  } finally {
    await new Promise((resolve) => srv.close(resolve));
  }
});

test('server API integrates Mihomo core switch, engineering preview/trace/LB/chain, forensics, vault, and panic mode', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-proapi-'));
  const app = createApp({
    dataDir,
    resourcesDir: path.resolve(__dirname, '..', 'resources'),
    publicDir: path.resolve(__dirname, '..', 'public'),
    host: '127.0.0.1',
    port: 0,
  });
  const info = await app.listen();
  const call = async (method, p, body) => {
    const res = await fetch(info.url + p, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, json: await res.json() };
  };

  try {
    const n1 = (await call('POST', '/api/nodes', {
      name: 'Node A', protocol: 'vless', host: '198.51.100.1', port: 443,
      outbound: { type: 'vless', server: '198.51.100.1', server_port: 443, uuid: crypto.randomUUID() },
    })).json.node.id;
    const n2 = (await call('POST', '/api/nodes', {
      name: 'Node B', protocol: 'vless', host: '198.51.100.2', port: 443,
      outbound: { type: 'vless', server: '198.51.100.2', server_port: 443, uuid: crypto.randomUUID() },
    })).json.node.id;

    let r = await call('POST', '/api/settings', { settings: { coreType: 'mihomo' } });
    assert.equal(r.status, 200);
    assert.equal(r.json.state.settings.coreType, 'mihomo');

    r = await call('POST', '/api/engineering/load-balance', { enabled: true, strategy: 'round_robin', nodeIds: [n1, n2] });
    assert.equal(r.status, 200);
    assert.equal(r.json.loadBalance.enabled, true);

    r = await call('GET', '/api/engineering/config-preview?core=mihomo');
    assert.equal(r.status, 200);
    assert.equal(r.json.format, 'yaml');
    assert.ok(r.json.content.includes('type: load-balance'));

    r = await call('POST', '/api/engineering/chain-apply', { hops: [n1, n2] });
    assert.equal(r.status, 200);
    assert.equal(r.json.selected, n1);

    r = await call('POST', '/api/engineering/route-trace', { target: 'digikala.ir' });
    assert.equal(r.status, 200);
    assert.equal(r.json.outbound, 'direct');

    r = await call('POST', '/api/ops/provision-script', { protocol: 'hysteria2', serverIp: '203.0.113.5' });
    assert.equal(r.status, 200);
    assert.ok(r.json.shareLink.startsWith('hysteria2://'));

    r = await call('POST', '/api/ops/relay-script', { tool: 'gost', iranIp: '1.1.1.1', foreignIp: '2.2.2.2' });
    assert.equal(r.status, 200);
    assert.ok(r.json.iranScript.includes('gost'));

    r = await call('POST', '/api/ops/lan-block', { ip: '192.168.1.55', blocked: true });
    assert.equal(r.status, 200);
    assert.ok(r.json.blockedLanIps.includes('192.168.1.55'));

    r = await call('POST', '/api/ops/vault/lock', { password: 'vault-pass' });
    assert.equal(r.status, 200);
    assert.equal(r.json.locked, true);

    r = await call('POST', '/api/ops/vault/unlock', { password: 'vault-pass' });
    assert.equal(r.status, 200);
    assert.equal(r.json.unlocked, true);

    r = await call('POST', '/api/ops/panic', {});
    assert.equal(r.status, 200);
    assert.equal(r.json.state.timelineCount, 0);

    // Webhook SSRF rejected by default
    r = await call('POST', '/api/ops/webhook/test', { url: 'http://127.0.0.1:8080/hook' });
    assert.equal(r.status, 400);
  } finally {
    await app.close().catch(() => {});
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
