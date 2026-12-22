'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { validateOutboundForSingBox, filterValidSingBoxNodes, buildConfig } = require('../src/config');
const { Store } = require('../src/store');
const { generateCloudServerlessBundle } = require('../src/free-access');
const { probeBinary, OTHER_CONFIGLESS_ALTERNATIVES, FIREFOX_VPN_LOCATIONS, buildRiseupOvpnProfiles } = require('../src/configless-vpns');
const { isOriginAllowed, validateApiRequest } = require('../src/security/api-security');
const { createV3Router } = require('../src/server/routes-v3');
const { Readable } = require('node:stream');

function mockReq(method, url, body) {
  const payload = body !== undefined ? JSON.stringify(body) : '';
  const stream = Readable.from(payload ? [Buffer.from(payload, 'utf8')] : []);
  stream.method = method;
  stream.url = url;
  stream.headers = { 'content-type': 'application/json', host: '127.0.0.1:0' };
  return stream;
}

function mockRes() {
  let statusCode = 200;
  let body = '';
  const headers = {};
  return {
    writeHead(code, hdrs) {
      statusCode = code;
      Object.assign(headers, hdrs || {});
    },
    end(chunk) {
      if (chunk) body += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk);
    },
    get status() { return statusCode; },
    get headers() { return headers; },
    json() { return JSON.parse(body || '{}'); },
  };
}

test('v3.6: validateOutboundForSingBox isolates invalid configs and sanitizes valid ones', () => {
  const goodVless = {
    id: 'n1',
    name: 'Good VLESS WS',
    protocol: 'vless',
    outbound: {
      type: 'vless',
      server: 'example.com',
      server_port: 443,
      uuid: '123e4567-e89b-12d3-a456-426614174000',
      encryption: 'none',
      flow: 'xtls-rprx-vision',
      transport: { type: 'ws', path: '/ws' },
    },
  };
  const badXhttp = {
    id: 'n2',
    name: 'Unsupported xhttp',
    protocol: 'vless',
    outbound: {
      type: 'vless',
      server: 'example.com',
      server_port: 443,
      uuid: '123e4567-e89b-12d3-a456-426614174000',
      transport: { type: 'xhttp', path: '/xh' },
    },
  };
  const badUuid = {
    id: 'n3',
    name: 'Bad UUID',
    protocol: 'vless',
    outbound: {
      type: 'vless',
      server: 'example.com',
      server_port: 443,
      uuid: 'not-a-uuid',
    },
  };
  const badReality = {
    id: 'n4',
    name: 'Missing Reality Key',
    protocol: 'vless',
    outbound: {
      type: 'vless',
      server: 'example.com',
      server_port: 443,
      uuid: '123e4567-e89b-12d3-a456-426614174000',
      tls: { enabled: true, reality: { enabled: true, public_key: '' } },
    },
  };

  const single = validateOutboundForSingBox(goodVless);
  assert.equal(single.ok, true);

  const filtered = filterValidSingBoxNodes([goodVless, badXhttp, badUuid, badReality]);
  assert.equal(filtered.valid.length, 1);
  assert.equal(filtered.valid[0].id, 'n1');
  assert.equal(filtered.skipped.length, 3);

  const cfg = buildConfig({
    nodes: [goodVless, badXhttp, badUuid, badReality],
    selected: 'n2',
    settings: { trafficMonitorEnabled: false },
  }, { runtimeDir: os.tmpdir(), resourcesDir: path.resolve(__dirname, '..', 'resources') });
  assert.equal(cfg.log.level, 'debug');
  const tags = (cfg.outbounds || []).map((o) => o.tag);
  const kept = (cfg.outbounds || []).find((o) => o.type === 'vless');
  assert.ok(kept, 'valid vless outbound should be kept');
  assert.equal(kept.encryption, undefined, 'encryption should be stripped for sing-box');
  assert.equal(kept.flow, undefined, 'flow should be stripped on ws transport');
  assert.ok(tags.some((t) => String(t).includes('n1')));
  assert.ok(!tags.some((t) => String(t).includes('Unsupported xhttp')));
});

test('v3.6: Store defaults trafficMonitorEnabled to false', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-v36-store-'));
  try {
    const store = new Store(path.join(dir, 'state.json'));
    assert.equal(store.get().settings.trafficMonitorEnabled, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('v3.6: generateCloudServerlessBundle forwards relayHost and obfuscates output', () => {
  const bundle = generateCloudServerlessBundle({
    provider: 'cloudflare',
    workerHost: 'edge.example.org',
    cleanIp: '104.16.132.229',
    wsPath: '/api-stream',
    relayHost: 'relay.example.net',
  });
  assert.equal(bundle.relayHost, 'relay.example.net');
  const encRelay = Buffer.from('relay.example.net', 'utf8').toString('base64');
  assert.ok(bundle.workerScript.includes(encRelay));
  assert.ok(!/Sayeban|VLESS|edgetunnel|proxyip/i.test(bundle.workerScript));
});

test('v3.6: probeBinary detects arman-vpn inside resources/cores/arman-vpn with alias binary name', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-v36-bin-'));
  try {
    const coreDir = path.join(dir, 'cores', 'arman-vpn');
    fs.mkdirSync(coreDir, { recursive: true });
    const binName = process.platform === 'win32' ? 'arman-vpn-core.exe' : 'arman-vpn-core';
    const binFile = path.join(coreDir, binName);
    fs.writeFileSync(binFile, '#!/bin/sh\necho ok\n', { mode: 0o755 });

    const info = probeBinary('arman-vpn', 'arman-vpn-core', { resourcesDir: dir });
    assert.equal(info.installed, true);
    assert.equal(info.binaryPath, binFile);
    assert.ok(info.sizeBytes > 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('v3.6: OTHER_CONFIGLESS_ALTERNATIVES entries all include actionable metadata', () => {
  assert.ok(OTHER_CONFIGLESS_ALTERNATIVES.length >= 10);
  for (const item of OTHER_CONFIGLESS_ALTERNATIVES) {
    assert.ok(['scroll', 'nav', 'external', 'firefox-modal', 'riseup-fetch', 'wg-modal'].includes(item.actionType), `${item.id} invalid actionType: ${item.actionType}`);
    assert.ok(item.actionFa && item.actionEn, `${item.id} missing action labels`);
    if (item.actionType === 'external') {
      assert.ok(/^https:\/\//.test(item.actionUrl), `${item.id} invalid actionUrl`);
    } else if (item.actionType === 'scroll' || item.actionType === 'nav') {
      assert.ok(item.actionTarget, `${item.id} missing actionTarget`);
    }
  }
  assert.ok(OTHER_CONFIGLESS_ALTERNATIVES.some((a) => a.id === 'firefox-vpn' && a.actionType === 'firefox-modal'));
  assert.ok(OTHER_CONFIGLESS_ALTERNATIVES.some((a) => a.id === 'riseupvpn' && a.actionType === 'riseup-fetch' && a.status === 'integrated'));
  assert.ok(OTHER_CONFIGLESS_ALTERNATIVES.some((a) => a.id === 'protonvpn-free' && a.actionType === 'wg-modal' && a.status === 'integrated'));
  assert.ok(FIREFOX_VPN_LOCATIONS.some((l) => l.code === 'auto'));
  assert.ok(FIREFOX_VPN_LOCATIONS.length >= 15);
});

test('v3.6: api-security allows Sec-Fetch-Site: same-origin reverse-proxied requests while blocking cross-site', () => {
  assert.equal(isOriginAllowed({
    headers: {
      host: '127.0.0.1:3000',
      origin: 'https://preview.example.run.app',
      'sec-fetch-site': 'same-origin',
      referer: 'https://preview.example.run.app/',
    },
  }), true);
  assert.equal(isOriginAllowed({
    headers: {
      host: '127.0.0.1:3000',
      origin: 'https://evil.example.run.app',
      'sec-fetch-site': 'cross-site',
    },
  }), false);
  assert.equal(validateApiRequest({
    method: 'POST',
    url: '/api/v3/configless/firefox/connect',
    headers: {
      host: '127.0.0.1:3000',
      origin: 'https://preview.example.run.app',
      'sec-fetch-site': 'same-origin',
    },
  }).ok, true);
  assert.equal(validateApiRequest({
    method: 'POST',
    url: '/api/v3/configless/firefox/connect',
    headers: {
      host: '127.0.0.1:3000',
      origin: 'https://attacker.example.com',
      'sec-fetch-site': 'same-origin',
      referer: 'https://other.example.com/',
    },
  }).status, 403);
});

test('v3.6: buildRiseupOvpnProfiles produces valid safe OpenVPN nodes', () => {
  const profiles = buildRiseupOvpnProfiles({
    eip: {
      locations: { amsterdam: { name: 'Amsterdam', country_code: 'NL' } },
      openvpn_configuration: {
        dev: 'tun',
        auth: 'SHA512',
        cipher: 'AES-256-GCM',
        keepalive: '10 30',
        up: '/bin/evil.sh',
      },
      gateways: [{
        host: 'vpn01.riseup.net',
        ip_address: '198.252.153.1',
        location: 'amsterdam',
        capabilities: { transport: [{ type: 'openvpn', ports: ['1194', '80'], protocols: ['tcp', 'udp'] }] },
      }],
    },
    certBundle: '-----BEGIN RSA PRIVATE KEY-----\nTESTKEY\n-----END RSA PRIVATE KEY-----\n-----BEGIN CERTIFICATE-----\nTESTCERT\n-----END CERTIFICATE-----',
    caPem: '-----BEGIN CERTIFICATE-----\nTESTCA\n-----END CERTIFICATE-----',
    maxNodes: 4,
  });
  assert.equal(profiles.length, 1);
  assert.equal(profiles[0].protocol, 'openvpn');
  assert.equal(profiles[0].country, 'NL');
  assert.ok(profiles[0].ovpnConfig.includes('remote 198.252.153.1 1194'));
  assert.ok(profiles[0].ovpnConfig.includes('<ca>'));
  assert.ok(profiles[0].ovpnConfig.includes('<cert>'));
  assert.ok(profiles[0].ovpnConfig.includes('<key>'));
  assert.ok(!profiles[0].ovpnConfig.includes('evil.sh'));
});

test('v3.6: HTTP API supports traffic toggle, firefox locations & firefox connect', async () => {
  const { createApp } = require('../src/server');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-v36-r3-'));
  const app = createApp({
    dataDir: dir,
    resourcesDir: dir,
    publicDir: path.resolve(__dirname, '..', 'public'),
    host: '127.0.0.1',
    port: 0,
  });
  const info = await app.listen();
  const call = async (method, p, body) => {
    const res = await fetch(info.url + p, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, json: await res.json().catch(() => ({})) };
  };
  try {
    // Traffic monitor starts OFF
    const fRes1 = await call('GET', '/api/v3/traffic/flows');
    assert.equal(fRes1.status, 200);
    assert.equal(fRes1.json.enabled, false);

    // Toggle ON
    const tRes = await call('POST', '/api/v3/traffic/toggle', { enabled: true });
    assert.equal(tRes.status, 200);
    assert.equal(tRes.json.enabled, true);
    const fResOn = await call('GET', '/api/v3/traffic/flows');
    assert.equal(fResOn.status, 200);
    assert.equal(fResOn.json.enabled, true);

    // Toggle OFF
    const tRes2 = await call('POST', '/api/v3/traffic/toggle', { enabled: false });
    assert.equal(tRes2.status, 200);
    assert.equal(tRes2.json.enabled, false);

    // Firefox locations (offline/fallback allowed)
    const locRes = await call('GET', '/api/v3/configless/firefox/locations');
    assert.equal(locRes.status, 200);
    assert.ok(Array.isArray(locRes.json.locations));
    assert.ok(locRes.json.locations.some((l) => l.code === 'auto'));

    // Firefox accounts endpoint responds honestly when core is offline
    const accList = await call('GET', '/api/v3/configless/firefox/accounts');
    assert.equal(accList.status, 200);
    assert.equal(accList.json.reachable, false);
    const accAdd = await call('POST', '/api/v3/configless/firefox/account/add', { email: 'user@example.com', password: 'secret' });
    assert.equal(accAdd.status, 409);
    assert.equal(accAdd.json.coreOffline, true);

    // Firefox connect saves preferredLocation & upserts node
    const connRes = await call('POST', '/api/v3/configless/firefox/connect', { location: 'de' });
    assert.equal(connRes.status, 200);
    assert.equal(connRes.json.location, 'de');
    assert.equal(connRes.json.state.settings.firefoxVpn.preferredLocation, 'de');
    const ffNode = connRes.json.node || connRes.json.state.nodes.find((n) => Array.isArray(n.tags) && n.tags.includes('firefox-vpn'));
    assert.ok(ffNode);
    assert.ok(ffNode.name.includes('Germany'));
    assert.ok(connRes.json.state.nodes.some((n) => n.id === ffNode.id));
  } finally {
    await call('POST', '/api/v3/configless/firefox/stop').catch(() => {});
    await app.close().catch(() => {});
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
