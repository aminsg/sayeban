'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const { DpiUnblocker, DPI_PRESETS, DOH_ENDPOINTS, sliceBufferWithPlan } = require('../src/dpi-unblocker');
const { buildXrayConfig, convertNodeToXrayOutbound } = require('../src/xray-config');
const { buildConfig } = require('../src/config');
const { buildXrayDownloadSpec } = require('../src/tools');
const { EngineManager } = require('../src/engine');
const { buildWarpInWarpOutbounds, generateWireGuardKeypair } = require('../src/warp');
const { createApp } = require('../src/server');

async function getFreeTcpPort() {
  const srv = net.createServer();
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const port = srv.address().port;
  await new Promise((resolve) => srv.close(resolve));
  return port;
}

test('sliceBufferWithPlan fragments initial bytes and preserves exact payload integrity', () => {
  const payload = Buffer.concat([
    Buffer.from([0x16, 0x03, 0x01, 0x00, 0x40]),
    Buffer.alloc(600, 0x41),
  ]);
  const parts = sliceBufferWithPlan(payload, { firstSplit: 2, chunkSize: 5 });
  assert.ok(parts.length > 20);
  assert.equal(parts[0].length, 2);
  assert.equal(parts[1].length, 5);
  assert.deepEqual(Buffer.concat(parts), payload);
});

test('DpiUnblocker handles CONNECT TLS ClientHello chunking and HTTP proxy forwarding cleanly', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-dpi-'));
  const freePort = await getFreeTcpPort();

  // Echo TCP server simulating a TLS origin that expects fragmented ClientHello (0x16...)
  const tlsMockChunks = [];
  const tlsMockSrv = net.createServer((sock) => {
    sock.on('data', (chunk) => {
      tlsMockChunks.push(chunk);
      if (Buffer.concat(tlsMockChunks).length >= 37) {
        sock.write(Buffer.from('TLS-OK-RESPONSE'));
      }
    });
  });
  await new Promise((resolve) => tlsMockSrv.listen(0, '127.0.0.1', resolve));
  const tlsMockPort = tlsMockSrv.address().port;

  // Plain HTTP origin server
  const httpOriginSrv = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain', 'X-Host-Seen': req.headers.host || '' });
    res.end(`HTTP-OK:${req.url}`);
  });
  await new Promise((resolve) => httpOriginSrv.listen(0, '127.0.0.1', resolve));
  const httpOriginPort = httpOriginSrv.address().port;

  const ub = new DpiUnblocker({
    dataDir,
    resolveFn: async () => '127.0.0.1',
  });

  try {
    const info = await ub.start({
      port: freePort,
      preset: 'aggressive',
      dohServer: '1.1.1.1',
      setSystemProxy: false,
    });
    assert.equal(info.status, 'running');
    assert.equal(info.port, freePort);
    assert.equal(info.preset, 'aggressive');
    assert.ok(DPI_PRESETS[info.preset]);
    assert.ok(DOH_ENDPOINTS['8.8.8.8']);

    // 1. Test CONNECT tunnel with 0x16 TLS ClientHello first packet
    const connectResp = await new Promise((resolve, reject) => {
      const sock = net.connect({ host: '127.0.0.1', port: freePort }, () => {
        sock.write(`CONNECT blocked.example:${tlsMockPort} HTTP/1.1\r\nHost: blocked.example:${tlsMockPort}\r\n\r\n`);
      });
      let established = false;
      let buf = Buffer.alloc(0);
      sock.on('data', (d) => {
        buf = Buffer.concat([buf, d]);
        if (!established && buf.toString('latin1').includes('\r\n\r\n')) {
          established = true;
          buf = Buffer.alloc(0);
          // Send simulated TLS ClientHello starting with 0x16
          const fakeHello = Buffer.concat([Buffer.from([0x16, 0x03, 0x01, 0x00, 0x20]), Buffer.alloc(32, 0x42)]);
          sock.write(fakeHello);
          return;
        }
        if (established && buf.toString('utf8').includes('TLS-OK-RESPONSE')) {
          sock.end();
          resolve(buf.toString('utf8'));
        }
      });
      sock.on('error', reject);
      setTimeout(() => reject(new Error('CONNECT timeout')), 4000);
    });
    assert.equal(connectResp, 'TLS-OK-RESPONSE');
    assert.equal(Buffer.concat(tlsMockChunks).length, 37);
    assert.ok(tlsMockChunks.length > 1);

    // 2. Test plain HTTP proxy forwarding through DpiUnblocker
    const httpBody = await new Promise((resolve, reject) => {
      const req = http.request({
        host: '127.0.0.1',
        port: freePort,
        method: 'GET',
        path: `http://plain.example:${httpOriginPort}/ping?ok=1`,
        headers: { Host: `plain.example:${httpOriginPort}` },
      }, (res) => {
        let out = '';
        res.on('data', (c) => { out += c; });
        res.on('end', () => resolve({ status: res.statusCode, hostSeen: res.headers['x-host-seen'], body: out }));
      });
      req.on('error', reject);
      req.end();
    });
    assert.equal(httpBody.status, 200);
    assert.equal(httpBody.hostSeen, `plain.example:${httpOriginPort}`);
    assert.equal(httpBody.body, 'HTTP-OK:/ping?ok=1');

    const st = ub.statusInfo();
    assert.ok(st.connectionsTotal >= 2);
    assert.ok(st.bytesTransferred > 0);
    assert.ok(st.lastHosts.includes('blocked.example'));
    assert.ok(st.lastHosts.includes('plain.example'));

    const stopped = await ub.stop();
    assert.equal(stopped.status, 'stopped');
  } finally {
    await ub.stop().catch(() => {});
    await new Promise((resolve) => tlsMockSrv.close(resolve));
    await new Promise((resolve) => httpOriginSrv.close(resolve));
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('buildXrayConfig supports PattNG tweaks, fallback routing without geo DAT files, and reverse WARP chain with cycle guard', () => {
  const runtimeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-xray-'));
  try {
    const k1 = generateWireGuardKeypair();
    const k2 = generateWireGuardKeypair();
    const { outer, inner } = buildWarpInWarpOutbounds(
      {
        enabled: true,
        registered: true,
        privateKey: k1.privateKey,
        peerPublicKey: 'bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=',
        endpoint: '162.159.192.1',
        port: 2408,
        addressV4: '172.16.0.2/32',
        mtu: 1280,
      },
      {
        enabled: true,
        registered: true,
        innerPrivateKey: k2.privateKey,
        innerPeerPublicKey: 'bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=',
        innerEndpoint: '162.159.195.1',
        innerPort: 500,
        innerAddressV4: '172.16.0.3/32',
        innerMtu: 1200,
      },
    );

    const vlessPattngNode = {
      id: 'png',
      name: 'PattNG VLESS WS',
      protocol: 'vless',
      detourNodeId: 'warp', // Intentional cycle attempt when warp.detourNodeId === 'png'
      pattng: {
        unsafeFingerprint: true,
        cipherSuites: ['TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256', 'TLS_ECDHE_RSA_WITH_CHACHA20_POLY1305_SHA256'],
        finalMask: { type: 'fragment', packets: 'tlshello' },
      },
      outbound: {
        type: 'vless',
        server: '104.16.132.229',
        server_port: 443,
        uuid: '11111111-2222-3333-4444-555555555501',
        tls: { enabled: true, server_name: 'edge.example.com', utls: { enabled: true, fingerprint: 'chrome' } },
        transport: { type: 'ws', path: '/ws', headers: { Host: 'edge.example.com' } },
      },
    };

    const hy2Node = {
      id: 'hy',
      name: 'HY2 Unsupported In Xray',
      protocol: 'hysteria2',
      outbound: { type: 'hysteria2', server: '1.2.3.4', server_port: 443, password: 'pw' },
    };

    const built = buildXrayConfig({
      routingMode: 'smart',
      settings: {
        mode: 'system',
        localPort: 2080,
        remoteDns: '1.1.1.1',
        warp: { enabled: true, detourNodeId: 'png' },
      },
      rules: { iranDirect: true, adBlock: true, directDomains: ['my.direct.ir'], proxyDomains: ['openai.com'], blockDomains: ['bad.example'], appRules: [] },
      nodes: [vlessPattngNode, hy2Node],
    }, {
      resourcesDir: runtimeDir, // Empty dir: ensures no geosite.dat/geoip.dat crash
      mixedPort: 2080,
      socksPort: 2081,
      selectedTag: 'warp2',
      warpOutbound: outer,
      warp2Outbound: inner,
    });

    assert.equal(built.proxyTargetTag, 'warp2');
    assert.equal(built.unsupportedProtocols.length, 1);
    assert.equal(built.unsupportedProtocols[0].protocol, 'hysteria2');

    const { config } = built;
    // Active selected outbound is unshifted to index 0
    assert.equal(config.outbounds[0].tag, 'warp2');
    assert.equal(config.outbounds[0].streamSettings.sockopt.dialerProxy, 'warp');

    const warpOb = config.outbounds.find((o) => o.tag === 'warp');
    assert.ok(warpOb);
    assert.equal(warpOb.streamSettings.sockopt.dialerProxy, 'node-png');

    const pngOb = config.outbounds.find((o) => o.tag === 'node-png');
    assert.ok(pngOb);
    // Cycle guard prevented node-png from pointing back to warp; finalMask triggered frag dialerProxy
    assert.equal(pngOb.streamSettings.sockopt.dialerProxy, 'frag');
    // unsafeFingerprint omitted fingerprint
    assert.equal(pngOb.streamSettings.tlsSettings.fingerprint, undefined);
    assert.equal(pngOb.streamSettings.tlsSettings.cipherSuites, 'TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256:TLS_ECDHE_RSA_WITH_CHACHA20_POLY1305_SHA256');

    // Routing must NOT contain geosite: / geoip: prefixes when .dat files do not exist
    const serializedRules = JSON.stringify(config.routing.rules);
    assert.equal(serializedRules.includes('geosite:'), false);
    assert.equal(serializedRules.includes('geoip:'), false);
    assert.ok(config.routing.rules.some((r) => Array.isArray(r.domain) && r.domain.includes('domain:openai.com') && r.outboundTag === 'warp2'));
    assert.ok(config.routing.rules.some((r) => Array.isArray(r.domain) && r.domain.includes('domain:bad.example') && r.outboundTag === 'block'));

    // Standalone Reality outbound conversion check
    const realityOut = convertNodeToXrayOutbound({
      id: 'r1',
      protocol: 'vless',
      outbound: {
        type: 'vless',
        server: '203.0.113.5',
        server_port: 443,
        uuid: '11111111-2222-3333-4444-555555555509',
        flow: 'xtls-rprx-vision',
        tls: {
          enabled: true,
          server_name: 'www.microsoft.com',
          utls: { enabled: true, fingerprint: 'chrome' },
          reality: { enabled: true, public_key: 'pubkey123', short_id: 'ab12' },
        },
      },
    }, 'node-r1', {}, '');
    assert.equal(realityOut.streamSettings.security, 'reality');
    assert.equal(realityOut.streamSettings.realitySettings.publicKey, 'pubkey123');
    assert.equal(realityOut.streamSettings.realitySettings.shortId, 'ab12');
    assert.equal(realityOut.settings.vnext[0].users[0].flow, 'xtls-rprx-vision');
  } finally {
    fs.rmSync(runtimeDir, { recursive: true, force: true });
  }
});

test('buildConfig supports reverse WARP chain on top of personal node with cycle protection', () => {
  const runtimeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-revwarp-'));
  try {
    const k1 = generateWireGuardKeypair();
    const k2 = generateWireGuardKeypair();
    const { outer, inner } = buildWarpInWarpOutbounds(
      {
        enabled: true,
        registered: true,
        privateKey: k1.privateKey,
        peerPublicKey: 'bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=',
        endpoint: '162.159.192.1',
        port: 2408,
        addressV4: '172.16.0.2/32',
        mtu: 1280,
      },
      {
        enabled: true,
        registered: true,
        innerPrivateKey: k2.privateKey,
        innerPeerPublicKey: 'bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=',
        innerEndpoint: '162.159.195.1',
        innerPort: 500,
        innerAddressV4: '172.16.0.3/32',
        innerMtu: 1200,
      },
    );

    const cfg = buildConfig({
      routingMode: 'smart',
      settings: {
        mode: 'local',
        localPort: 2080,
        warp: { enabled: true, detourNodeId: 'n1' },
      },
      rules: { iranDirect: false, adBlock: false, directDomains: [], proxyDomains: [], blockDomains: [], appRules: [] },
      nodes: [
        {
          id: 'n1',
          protocol: 'vless',
          detourNodeId: 'warp', // Cycle attempt must be ignored
          outbound: {
            type: 'vless',
            server: '198.51.100.1',
            server_port: 443,
            uuid: '11111111-2222-3333-4444-555555555501',
          },
        },
      ],
    }, {
      runtimeDir,
      resourcesDir: path.resolve(__dirname, '..', 'resources'),
      mixedPort: 2080,
      apiPort: 19099,
      apiSecret: 'sec',
      nodeTags: ['node-n1'],
      selectedTag: 'warp2',
      warpOutbound: outer,
      warp2Outbound: inner,
    });

    const nodeOb = cfg.outbounds.find((o) => o.tag === 'node-n1');
    const epWarp = cfg.endpoints.find((e) => e.tag === 'warp');
    const epWarp2 = cfg.endpoints.find((e) => e.tag === 'warp2');
    assert.equal(nodeOb.detour, undefined);
    assert.equal(epWarp.detour, 'node-n1');
    assert.equal(epWarp2.detour, 'warp');
  } finally {
    fs.rmSync(runtimeDir, { recursive: true, force: true });
  }
});

test('buildXrayDownloadSpec maps Windows, macOS, and Linux architectures cleanly', () => {
  const win64 = buildXrayDownloadSpec('win32', 'x64');
  assert.equal(win64.asset, 'Xray-windows-64.zip');
  assert.equal(win64.binName, 'xray.exe');

  const win32 = buildXrayDownloadSpec('win32', 'ia32');
  assert.equal(win32.asset, 'Xray-windows-32.zip');
  assert.equal(win32.binName, 'xray.exe');

  const macArm = buildXrayDownloadSpec('darwin', 'arm64');
  assert.equal(macArm.asset, 'Xray-macos-arm64-v8a.zip');
  assert.equal(macArm.binName, 'xray');

  const linux64 = buildXrayDownloadSpec('linux', 'x64');
  assert.equal(linux64.asset, 'Xray-linux-64.zip');
  assert.equal(linux64.binName, 'xray');
});

test('EngineManager restart serializes overlapping calls and preserves keepSystemProxy seamlessly', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-eng-'));
  try {
    const engine = new EngineManager({ dataDir, resourcesDir: path.resolve(__dirname, '..', 'resources') });
    fs.mkdirSync(engine.runtimeDir, { recursive: true });
    fs.writeFileSync(engine.backupFile, JSON.stringify({ platform: process.platform }));

    const trace = [];
    const seenStates = [];
    engine.on('state', () => {
      seenStates.push({ status: engine.status, restarting: engine.restarting });
    });

    engine.status = 'running';
    engine.mode = 'system';
    engine.stop = async (opts) => {
      trace.push(['stop', Boolean(opts && opts.keepSystemProxy)]);
      await new Promise((r) => setTimeout(r, 20));
      engine.status = 'stopped';
      return engine.statusInfo();
    };
    engine.start = async (state, runOpts) => {
      trace.push(['start', Boolean(runOpts && runOpts.keepExistingSystemProxy), state.tag]);
      await new Promise((r) => setTimeout(r, 20));
      engine.status = 'running';
      engine.mode = 'system';
      return engine.statusInfo();
    };

    const p1 = engine.restart({ tag: 'first', settings: { mode: 'system', coreType: 'sing-box' } });
    const p2 = engine.restart({ tag: 'second', settings: { mode: 'system', coreType: 'sing-box' } });
    const [r1, r2] = await Promise.all([p1, p2]);
    assert.equal(r1, true);
    assert.equal(r2, true);
    assert.equal(engine.restarting, false);
    assert.deepEqual(trace, [
      ['stop', true],
      ['start', true, 'first'],
      ['stop', true],
      ['start', true, 'second'],
    ]);
    assert.ok(seenStates.some((s) => s.restarting === true));
    assert.equal(seenStates[seenStates.length - 1].restarting, false);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('server API supports theme studio, coreType switch, reverse /api/warp/chain with cycle guard, and /api/unblocker lifecycle', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-nfapi-'));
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
    // 1. Add personal node + seed WARP credentials
    const addRes = await call('POST', '/api/nodes', {
      name: 'Iran Clean Edge',
      protocol: 'vless',
      host: '198.51.100.44',
      port: 443,
      outbound: { type: 'vless', server: '198.51.100.44', server_port: 443, uuid: crypto.randomUUID() },
    });
    assert.equal(addRes.status, 200);
    const nodeId = addRes.json.node.id;

    // 2. Theme + CoreType persistence via /api/settings
    let r = await call('POST', '/api/settings', {
      settings: {
        coreType: 'xray',
        theme: {
          preset: 'daylight-crisp',
          accent: '#0d9488',
          radius: 'soft',
          fontScale: 'comfortable',
        },
      },
    });
    assert.equal(r.status, 200);
    assert.equal(r.json.state.settings.coreType, 'xray');
    assert.equal(r.json.state.settings.theme.preset, 'daylight-crisp');
    assert.equal(r.json.state.settings.theme.accent, '#0d9488');
    assert.equal(r.json.state.settings.theme.radius, 'soft');
    assert.equal(r.json.state.settings.theme.fontScale, 'comfortable');

    // 3. Reverse WARP chain API (/api/warp/chain) + cycle protection
    r = await call('POST', '/api/warp/chain', { nodeId: 'non-existent-id' });
    assert.equal(r.status, 404);

    r = await call('POST', '/api/warp/chain', { nodeId });
    assert.equal(r.status, 200);
    assert.equal(r.json.warp.detourNodeId, nodeId);
    assert.equal(r.json.warp.enabled, true);

    // Attempting to detour the host node back through WARP must return HTTP 400
    r = await call('PUT', `/api/nodes/${nodeId}/meta`, { detourNodeId: 'warp' });
    assert.equal(r.status, 400);

    // Clearing reverse WARP chain succeeds cleanly, then setting node->warp works,
    // and then trying to set reverse warp->node returns HTTP 400
    r = await call('POST', '/api/warp/chain', { nodeId: '' });
    assert.equal(r.status, 200);
    assert.equal(r.json.warp.detourNodeId, '');

    r = await call('PUT', `/api/nodes/${nodeId}/meta`, { detourNodeId: 'warp' });
    assert.equal(r.status, 200);
    r = await call('POST', '/api/settings', { settings: { warp: { detourNodeId: nodeId } } });
    assert.equal(r.status, 400);

    // 4. DPI Unblocker start / status / stop lifecycle
    r = await call('POST', '/api/unblocker/start', { port: 80 });
    assert.equal(r.status, 400);

    const ubPort = await getFreeTcpPort();
    r = await call('POST', '/api/unblocker/start', {
      port: ubPort,
      preset: 'ultra_split',
      dohServer: '8.8.8.8',
      setSystemProxy: false,
    });
    assert.equal(r.status, 200);
    assert.equal(r.json.unblocker.status, 'running');
    assert.equal(r.json.unblocker.port, ubPort);
    assert.equal(r.json.unblocker.preset, 'ultra_split');
    assert.equal(r.json.unblocker.dohServer, '8.8.8.8');

    r = await call('GET', '/api/unblocker/status');
    assert.equal(r.status, 200);
    assert.equal(r.json.unblocker.status, 'running');

    r = await call('POST', '/api/unblocker/stop', {});
    assert.equal(r.status, 200);
    assert.equal(r.json.unblocker.status, 'stopped');
  } finally {
    await app.close().catch(() => {});
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
