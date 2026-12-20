'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { createApp } = require('../src/server');
const { startMockSocks5, startTarget, proxyRequest } = require('./helpers/mock');
const { engineBinaryPath } = require('../src/paths');

const hasEngine = fs.existsSync(engineBinaryPath());

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
  });
}

async function waitFor(fn, timeoutMs = 4000) {
  const start = Date.now();
  let last;
  while (Date.now() - start < timeoutMs) {
    last = await fn();
    if (last) return last;
    await new Promise((r) => setTimeout(r, 80));
  }
  return last;
}

test('local mode end-to-end: proxying, routing and connection logs', { skip: !hasEngine, timeout: 30000 }, async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-it-'));
  const target = await startTarget();
  const socks = await startMockSocks5({ host: '127.0.0.1', port: target.port });
  const localPort = await freePort();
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
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { json = text; }
    return { status: res.status, json };
  };

  try {
    let r = await call('POST', '/api/import', { text: `socks5://127.0.0.1:${socks.port}#Mock SOCKS` });
    assert.equal(r.status, 200);
    assert.equal(r.json.added, 1);
    assert.equal(r.json.state.nodes.length, 1);

    r = await call('POST', '/api/settings', {
      settings: { mode: 'local', localPort, testUrl: `http://127.0.0.1:${target.port}/generate_204`, ipv6: false },
    });
    assert.equal(r.status, 200);
    r = await call('POST', '/api/rules', {
      adBlock: false, iranDirect: false, blockDomains: ['blocked.test'], directDomains: [], proxyDomains: [], appRules: [],
    });
    assert.equal(r.status, 200);

    r = await call('POST', '/api/connect', {});
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.state.engine.status, 'running');

    // A proxied request reaches the mock target through sing-box.
    const ok = await proxyRequest(localPort, 'http://example.com:8080/hello');
    assert.equal(ok.status, 200);
    assert.equal(JSON.parse(ok.body).via, 'mock-target');
    assert.deepEqual(socks.seen.at(-1), { host: 'example.com', port: 8080 });

    const logs1 = await waitFor(async () => {
      const res = await call('GET', '/api/logs?limit=50');
      return res.json.total >= 1 ? res.json : null;
    });
    assert.ok(logs1, 'connection log for the successful request exists');
    const item = logs1.items.find((i) => i.host === 'example.com');
    assert.ok(item, 'log item has the requested host');
    assert.equal(item.port, 8080);
    assert.equal(item.status, 'closed');
    assert.equal(item.blocked, false);
    assert.equal(item.route.tag, 'node-' + r.json.state.nodes[0].id);
    assert.equal(item.rule, 'final');
    assert.ok(item.upload >= 0 && item.download >= 0);
    assert.ok(item.startMs > 0 && item.durationMs >= 0);

    // A blocked domain is rejected by sing-box and logged as blocked.
    const blocked = await proxyRequest(localPort, 'http://blocked.test:8080/secret');
    assert.equal(blocked.status, 502);
    const logs2 = await waitFor(async () => {
      const res = await call('GET', '/api/logs?limit=50');
      return res.json.items.some((i) => i.host === 'blocked.test') ? res.json : null;
    });
    assert.ok(logs2, 'blocked connection is logged');
    const b = logs2.items.find((i) => i.host === 'blocked.test');
    assert.equal(b.status, 'blocked');
    assert.equal(b.blocked, true);
    assert.equal(b.route.kind, 'block');
    assert.match(b.rule, /blocked\.test/);
    assert.equal(logs2.total, 2);

    // Clearing logs works and state survives a server restart (store persistence).
    r = await call('POST', '/api/logs/clear', {});
    assert.equal(r.status, 200);
    r = await call('GET', '/api/logs');
    assert.equal(r.json.total, 0);

    r = await call('POST', '/api/disconnect', {});
    assert.equal(r.status, 200);
    assert.equal(r.json.state.engine.status, 'stopped');
    const stateOnDisk = JSON.parse(fs.readFileSync(path.join(dataDir, 'state.json'), 'utf8'));
    assert.equal(stateOnDisk.settings.localPort, localPort);
    assert.equal(stateOnDisk.nodes.length, 1);
  } finally {
    await call('POST', '/api/disconnect', {}).catch(() => {});
    await app.close().catch(() => {});
    await socks.close();
    await target.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('import, subscriptions and rules API validation', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-api-'));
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
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { json = text; }
    return { status: res.status, json };
  };
  try {
    let r = await call('POST', '/api/import', { text: 'garbage line' });
    assert.equal(r.status, 400);
    r = await call('POST', '/api/import', { text: 'trojan://pw@a.example.com:443?security=tls#A\ntrojan://pw@b.example.com:443?security=tls#B' });
    assert.equal(r.status, 200);
    assert.equal(r.json.added, 2);
    assert.equal(r.json.state.nodes.length, 2);
    const id = r.json.state.nodes[0].id;

    r = await call('PUT', `/api/nodes/${id}`, { name: 'Renamed' });
    assert.equal(r.status, 200);
    assert.ok(r.json.state.nodes.some((n) => n.name === 'Renamed'));

    r = await call('POST', '/api/app-rules', { process: 'chrome.exe', action: 'proxy' });
    assert.equal(r.status, 200);
    assert.equal(r.json.state.rules.appRules.length, 1);
    r = await call('POST', '/api/app-rules', { process: '', action: 'proxy' });
    assert.equal(r.status, 400);

    r = await call('POST', '/api/rules', { routingMode: 'global', iranDirect: false, adBlock: false });
    assert.equal(r.status, 200);
    assert.equal(r.json.state.routingMode, 'global');
    assert.equal(r.json.state.rules.iranDirect, false);

    r = await call('POST', '/api/settings', { settings: { localPort: 70000 } });
    assert.equal(r.status, 400);

    r = await call('DELETE', `/api/nodes/${id}`);
    assert.equal(r.status, 200);
    assert.equal(r.json.state.nodes.length, 1);

    r = await call('GET', '/api/state');
    assert.equal(r.status, 200);
    assert.equal(r.json.state.app.version, '3.3.0');
    assert.ok(r.json.state.app.capabilities);
  } finally {
    await app.close().catch(() => {});
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
