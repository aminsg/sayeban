'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');

const { safeFetch, assertSafeExternalUrl } = require('../src/security/url-validator');
const { redactSecrets } = require('../src/security/secret-vault');
const { validateApiRequest, createSseTicket, consumeSseTicket } = require('../src/security/api-security');
const { Store } = require('../src/store');
const { EngineManager } = require('../src/engine');
const { ProcessSupervisor } = require('../src/core/process-supervisor');
const { probeThroughputMbps } = require('../src/core/engine-manager');
const { detectBinaryVersion } = require('../src/intelligence/core-compatibility');
const { collectNetworkFingerprint, computeJitterAndLoss } = require('../src/intelligence/network-fingerprint');
const { AceEngine } = require('../src/intelligence/ace-engine');
const { LearningEngine } = require('../src/intelligence/learning-engine');
const { engineBinaryPath } = require('../src/paths');
const { createApp } = require('../src/server');

const resourcesDir = path.resolve(__dirname, '..', 'resources');
const publicDir = path.resolve(__dirname, '..', 'public');

test('assertSafeExternalUrl rejects private/loopback/metadata hosts with URL_BLOCKED', async () => {
  await assert.rejects(
    () => assertSafeExternalUrl('http://127.0.0.1:8080/x'),
    (err) => err && err.code === 'URL_BLOCKED',
  );
  await assert.rejects(
    () => assertSafeExternalUrl('http://169.254.169.254/latest/meta-data/'),
    (err) => err && err.code === 'URL_BLOCKED',
  );
  await assert.rejects(
    () => assertSafeExternalUrl('file:///etc/passwd'),
    (err) => err && err.code === 'URL_BLOCKED',
  );
});

test('safeFetch handles 302 POST->GET, 307 method/body preservation, cross-origin credential stripping, and RESPONSE_TOO_LARGE', async () => {
  let receivedTarget = null;
  const targetSrv = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      receivedTarget = {
        method: req.method,
        url: req.url,
        auth: req.headers.authorization || null,
        cookie: req.headers.cookie || null,
        sayebanToken: req.headers['x-sayeban-token'] || null,
        contentType: req.headers['content-type'] || null,
        body: Buffer.concat(chunks).toString('utf8'),
      };
      if (req.url === '/big-stream') {
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        res.end('A'.repeat(2048));
        return;
      }
      if (req.url === '/big-header') {
        const payload = 'B'.repeat(2048);
        res.writeHead(200, { 'Content-Type': 'text/plain', 'Content-Length': String(payload.length) });
        res.end(payload);
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
  });

  await new Promise((r) => targetSrv.listen(0, '127.0.0.1', r));
  const targetPort = targetSrv.address().port;

  const redirSrv = http.createServer((req, res) => {
    if (req.url === '/r302-cross') {
      res.writeHead(302, { Location: `http://127.0.0.1:${targetPort}/final-302` });
      res.end();
      return;
    }
    if (req.url === '/r307-cross') {
      res.writeHead(307, { Location: `http://127.0.0.1:${targetPort}/final-307` });
      res.end();
      return;
    }
    if (req.url === '/r302-same') {
      res.writeHead(302, { Location: '/same-dest' });
      res.end();
      return;
    }
    if (req.url === '/same-dest') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        auth: req.headers.authorization || null,
        cookie: req.headers.cookie || null,
      }));
      return;
    }
    if (req.url === '/loop') {
      res.writeHead(302, { Location: '/loop' });
      res.end();
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((r) => redirSrv.listen(0, '127.0.0.1', r));
  const redirPort = redirSrv.address().port;

  try {
    // 1. 302 cross-origin: POST -> GET, body & content-type dropped, credentials stripped
    const r302 = await safeFetch(`http://127.0.0.1:${redirPort}/r302-cross`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer super-secret',
        Cookie: 'sid=secret-cookie',
        'X-Sayeban-Token': 'tok-secret',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ hello: 'world' }),
    }, { allowPrivate: true, maxRedirects: 3 });
    assert.equal(r302.status, 200);
    assert.equal(receivedTarget.method, 'GET');
    assert.equal(receivedTarget.body, '');
    assert.equal(receivedTarget.contentType, null);
    assert.equal(receivedTarget.auth, null);
    assert.equal(receivedTarget.cookie, null);
    assert.equal(receivedTarget.sayebanToken, null);

    // 2. 307 cross-origin: preserves POST & body, still strips credentials
    const r307 = await safeFetch(`http://127.0.0.1:${redirPort}/r307-cross`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer super-secret',
        Cookie: 'sid=secret-cookie',
        'Content-Type': 'application/json',
      },
      body: '{"keep":true}',
    }, { allowPrivate: true, maxRedirects: 3 });
    assert.equal(r307.status, 200);
    assert.equal(receivedTarget.method, 'POST');
    assert.equal(receivedTarget.body, '{"keep":true}');
    assert.equal(receivedTarget.auth, null);
    assert.equal(receivedTarget.cookie, null);

    // 3. Same-origin redirect keeps Authorization & Cookie
    const rSame = await safeFetch(`http://127.0.0.1:${redirPort}/r302-same`, {
      method: 'GET',
      headers: { Authorization: 'Bearer same-origin-ok', Cookie: 'sid=ok' },
    }, { allowPrivate: true, maxRedirects: 3 });
    const sameBody = JSON.parse((await rSame.text()));
    assert.equal(sameBody.auth, 'Bearer same-origin-ok');
    assert.equal(sameBody.cookie, 'sid=ok');

    // 4. Too many redirects
    await assert.rejects(
      () => safeFetch(`http://127.0.0.1:${redirPort}/loop`, {}, { allowPrivate: true, maxRedirects: 2 }),
      (err) => err && err.code === 'TOO_MANY_REDIRECTS',
    );

    // 5. RESPONSE_TOO_LARGE on both Content-Length and streamed body
    await assert.rejects(
      () => safeFetch(`http://127.0.0.1:${targetPort}/big-header`, {}, { allowPrivate: true, maxBytes: 512 }),
      (err) => err && err.code === 'RESPONSE_TOO_LARGE',
    );
    await assert.rejects(
      () => safeFetch(`http://127.0.0.1:${targetPort}/big-stream`, {}, { allowPrivate: true, maxBytes: 512 }),
      (err) => err && err.code === 'RESPONSE_TOO_LARGE',
    );
  } finally {
    await new Promise((r) => redirSrv.close(r));
    await new Promise((r) => targetSrv.close(r));
  }
});

test('secret redaction scrubs engineLogs, store events, publicState, and guards blank warpInWarp key saves', async () => {
  const s = redactSecrets('GET https://user:pw123@example.com/sub?token=tok_abc999&api_key=key_xyz Bearer eyJhbGciOiJIUzI1NiJ9 bot123456:AAH_SECRET');
  assert.ok(!s.includes('pw123'));
  assert.ok(!s.includes('tok_abc999'));
  assert.ok(!s.includes('key_xyz'));
  assert.ok(!s.includes('eyJhbGciOiJIUzI1NiJ9'));
  assert.ok(!s.includes('AAH_SECRET'));

  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-sec-reg-'));
  const app = createApp({ dataDir, resourcesDir, publicDir, host: '127.0.0.1', port: 0 });
  const info = await app.listen();
  try {
    // engine._onLogLine redacts secrets
    app.engine._onLogLine('connecting with Bearer log_secret_token password=log_secret_pw', false);
    const lastLog = app.engine.engineLogs[app.engine.engineLogs.length - 1];
    assert.ok(!lastLog.includes('log_secret_token'));
    assert.ok(!lastLog.includes('log_secret_pw'));

    // store.addEvent redacts message & extra
    app.store.addEvent('test', 'failed https://sub.example.com/?token=ev_tok_1', { password: 'ev_pw_1' });
    const ev = app.store.get().timeline[0];
    assert.ok(!JSON.stringify(ev).includes('ev_tok_1'));
    assert.ok(!JSON.stringify(ev).includes('ev_pw_1'));

    // publicState masks warpInWarp.innerPrivateKey and subscription secret URLs
    app.store.update((st) => {
      st.settings.warpInWarp = { enabled: true, innerPrivateKey: 'INNER_PRIV_KEY_SECRET' };
      st.subscriptions.push({ id: 'sub1', name: 'SecretSub', url: 'https://sub.example.com/list?token=sub_url_secret_9' });
    });
    const pub = app.publicState();
    assert.equal(pub.settings.warpInWarp.innerPrivateKey, '');
    assert.equal(pub.settings.warpInWarp.hasInnerPrivateKey, true);
    assert.ok(!pub.subscriptions[0].url.includes('sub_url_secret_9'));
    assert.equal(pub.subscriptions[0].hasSecretUrl, true);

    // Blank innerPrivateKey save does NOT erase stored key
    const saveBlank = await fetch(`${info.url}/api/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ settings: { warpInWarp: { enabled: true, innerPrivateKey: '' } } }),
    });
    assert.equal(saveBlank.status, 200);
    assert.equal(app.store.get().settings.warpInWarp.innerPrivateKey, 'INNER_PRIV_KEY_SECRET');

    // Explicit clearInnerPrivateKey: true DOES erase stored key
    const saveClear = await fetch(`${info.url}/api/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ settings: { warpInWarp: { enabled: false, clearInnerPrivateKey: true } } }),
    });
    assert.equal(saveClear.status, 200);
    assert.equal(app.store.get().settings.warpInWarp.innerPrivateKey, '');
  } finally {
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('SSE rejects permanent tokens in URL and supports single-use short-lived tickets', async () => {
  const prev = process.env.SAYEBAN_API_TOKEN;
  process.env.SAYEBAN_API_TOKEN = 'perm-api-secret-xyz';
  try {
    // Reject ?token=, ?api_token=, ?apiKey=
    for (const q of ['token', 'api_token', 'apiKey']) {
      const r = validateApiRequest({
        method: 'GET',
        url: `/api/events?${q}=perm-api-secret-xyz`,
        headers: { host: '127.0.0.1:3000' },
      });
      assert.equal(r.ok, false);
      assert.equal(r.status, 401);
    }

    // Ticket is strictly single-use
    const ticket = createSseTicket(5000);
    const first = validateApiRequest({
      method: 'GET',
      url: `/api/events?ticket=${encodeURIComponent(ticket)}`,
      headers: { host: '127.0.0.1:3000' },
    });
    assert.equal(first.ok, true);
    const second = validateApiRequest({
      method: 'GET',
      url: `/api/events?ticket=${encodeURIComponent(ticket)}`,
      headers: { host: '127.0.0.1:3000' },
    });
    assert.equal(second.ok, false);
    assert.equal(second.status, 401);
    assert.equal(consumeSseTicket('nonexistent'), false);

    // Header Authorization: Bearer works on /api/events
    const hdr = validateApiRequest({
      method: 'GET',
      url: '/api/events',
      headers: { host: '127.0.0.1:3000', authorization: 'Bearer perm-api-secret-xyz' },
    });
    assert.equal(hdr.ok, true);

    // HTTP endpoint /api/events/session issues a real ticket
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-sse-reg-'));
    const app = createApp({ dataDir, resourcesDir, publicDir, host: '127.0.0.1', port: 0 });
    const info = await app.listen();
    try {
      const unauth = await fetch(`${info.url}/api/events/session`, { method: 'POST' });
      assert.equal(unauth.status, 401);
      const issued = await fetch(`${info.url}/api/events/session`, {
        method: 'POST',
        headers: { Authorization: 'Bearer perm-api-secret-xyz' },
      });
      assert.equal(issued.status, 200);
      const j = await issued.json();
      assert.ok(j.ticket && j.ticket.length >= 16);
      const sseCheck = validateApiRequest({
        method: 'GET',
        url: `/api/events?ticket=${encodeURIComponent(j.ticket)}`,
        headers: { host: '127.0.0.1:3000' },
      });
      assert.equal(sseCheck.ok, true);
    } finally {
      await app.close();
      fs.rmSync(dataDir, { recursive: true, force: true });
    }
  } finally {
    if (prev === undefined) delete process.env.SAYEBAN_API_TOKEN;
    else process.env.SAYEBAN_API_TOKEN = prev;
  }
});

test('detectBinaryVersion reports real binary version or missing/error honestly', () => {
  const missing = detectBinaryVersion('xray', path.join(os.tmpdir(), 'does-not-exist-xray-bin'));
  assert.equal(missing.version, null);
  assert.equal(missing.source, 'missing');

  const sbBin = engineBinaryPath();
  if (fs.existsSync(sbBin)) {
    const det = detectBinaryVersion('sing-box', sbBin);
    assert.equal(det.source, 'detected');
    assert.match(String(det.version), /^\d+\.\d+/);
  }
});

test('connectWithCorePipeline stops failed verifyProxyTraffic core, never marks lastSuccessfulCore, and preserves preferredCore', async () => {
  const sbBin = engineBinaryPath();
  if (!fs.existsSync(sbBin)) return;

  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-pipe-reg-'));
  let verifyCalls = 0;
  const app = createApp({
    dataDir,
    resourcesDir,
    publicDir,
    host: '127.0.0.1',
    port: 0,
    verifyTrafficFn: async () => {
      verifyCalls += 1;
      return { ok: false, stage: 'tls_timeout', error: 'simulated dead tunnel' };
    },
  });
  const info = await app.listen();
  try {
    app.store.update((s) => {
      s.settings.mode = 'local';
      s.settings.coreSelectionMode = 'auto';
      s.settings.coreType = 'xray';
      s.nodes.push({
        id: 'n-tuic-1',
        name: 'TUIC Test',
        protocol: 'tuic',
        host: '127.0.0.1',
        port: 1,
        outbound: {
          type: 'tuic',
          server: '127.0.0.1',
          server_port: 1,
          uuid: '11111111-1111-4111-8111-111111111111',
          password: 'test-tuic-password',
          tls: { enabled: true, server_name: 'example.com' },
        },
      });
      s.selected = 'n-tuic-1';
    });

    const connRes = await fetch(`${info.url}/api/connect`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(connRes.status, 400);
    assert.ok(verifyCalls >= 1, 'verifyProxyTraffic must run after start');
    assert.equal(app.engine.status, 'stopped', 'failed verification must stop the engine');
    assert.equal(app.store.get().settings.coreType, 'xray', 'auto mode must not overwrite preferredCore');
    const node = app.store.findNode('n-tuic-1');
    assert.equal(node.coreMeta.lastSuccessfulCore || null, null, 'lastSuccessfulCore must not be set on failed verification');
    assert.match(String(node.coreMeta.lastTestResult || ''), /traffic_verify_failed/);
  } finally {
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('ProcessSupervisor manages real child process lifecycle, duplicate group replacement, crash detection, and stopAll', async () => {
  const sup = new ProcessSupervisor();
  const crashes = [];
  sup.on('crash', (ev) => crashes.push(ev));

  const first = await sup.start('eng-a', process.execPath, ['-e', 'setInterval(()=>{},1000)'], {
    group: 'core-engine',
    engineId: 'sing-box',
  });
  assert.equal(first.status, 'running');
  assert.equal(first.engineId, 'sing-box');
  assert.ok(first.pid > 0);

  // Starting another process in the same exclusive group stops the first
  const second = await sup.start('eng-b', process.execPath, ['-e', 'setInterval(()=>{},1000)'], {
    group: 'core-engine',
    engineId: 'xray',
  });
  assert.equal(sup.get('eng-a').status, 'stopped');
  assert.equal(second.status, 'running');
  assert.equal(second.engineId, 'xray');

  // Crash detection emits crash event with exit code
  await sup.start('crash-proc', process.execPath, ['-e', 'setTimeout(()=>process.exit(7),40)'], {
    group: 'crash-group',
  });
  await new Promise((r) => setTimeout(r, 250));
  assert.ok(crashes.some((c) => c.id === 'crash-proc' && c.code === 7));
  assert.equal(sup.get('crash-proc').status, 'crashed');

  await sup.stopAll();
  assert.equal(sup.get('eng-b').status, 'stopped');
});

test('ACE measurement integrity: unprobed fast fingerprint uses null, no fake generate_204 throughput, LearningEngine ignores null metrics', async () => {
  const emptyStats = computeJitterAndLoss([]);
  assert.equal(emptyStats.packetLossPct, null);
  assert.equal(emptyStats.jitterMs, null);
  assert.equal(emptyStats.avgLatencyMs, null);

  const singleStats = computeJitterAndLoss([{ ok: true, elapsedMs: 42 }]);
  assert.equal(singleStats.avgLatencyMs, 42);
  assert.equal(singleStats.jitterMs, null, 'single probe cannot measure jitter');
  assert.equal(singleStats.packetLossPct, 0);

  const fp = await collectNetworkFingerprint({ profile: 'fast' });
  assert.equal(fp.summaryMetrics.packetLossPct, null);
  assert.equal(fp.summaryMetrics.jitterMs, null);
  assert.equal(fp.summaryMetrics.measurementStatus, 'unprobed');

  const ace = new AceEngine();
  assert.equal(ace._extractMeasuredThroughputMbps({ ok: true, bytes: 180, elapsedMs: 120 }), null);
  assert.equal(ace._extractMeasuredThroughputMbps({ ok: true, throughputMbps: 12.3456 }), 12.346);

  const le = new LearningEngine();
  const rec = le.recordOutcome('net-x', 's1', { ok: true, latencyMs: 120, jitterMs: null, packetLossPct: null, throughputMbps: null, stability: null });
  assert.equal(rec.ewmaLatencyMs, 120);
  assert.equal(rec.ewmaJitterMs, null);
  assert.equal(rec.ewmaLossPct, null);
  assert.equal(rec.ewmaThroughputMbps, null);
  assert.ok(Number.isFinite(rec.stabilityScore));
  assert.notEqual(rec.stabilityScore, 0.9, 'must not hardcode 0.9 stability');
});

test('connectWithCorePipeline enforces ask-mode 409 contract and never overrides manual core selection', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-ask-reg-'));
  const app = createApp({
    dataDir,
    resourcesDir,
    publicDir,
    host: '127.0.0.1',
    port: 0,
    verifyTrafficFn: async () => ({ ok: true, statusCode: 204, bytes: 120, elapsedMs: 10 }),
  });
  const info = await app.listen();
  try {
    app.store.update((s) => {
      s.settings.mode = 'local';
      s.settings.coreSelectionMode = 'ask';
      s.settings.coreType = 'xray';
      s.nodes.push({
        id: 'n-tuic-ask',
        name: 'TUIC Ask',
        protocol: 'tuic',
        host: '127.0.0.1',
        port: 1,
        outbound: {
          type: 'tuic',
          server: '127.0.0.1',
          server_port: 1,
          uuid: '11111111-1111-4111-8111-111111111111',
          password: 'pw',
          tls: { enabled: true, server_name: 'example.com' },
        },
      });
      s.selected = 'n-tuic-ask';
    });

    const askRes = await fetch(`${info.url}/api/connect`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(askRes.status, 409);
    const askJson = await askRes.json();
    assert.equal(askJson.needsCoreSwitchConfirmation, true);
    assert.equal(askJson.currentCore, 'xray');
    assert.equal(askJson.recommendedCore, 'sing-box');
    assert.ok(askJson.reason && askJson.reason.length > 0);
    assert.ok(askJson.compatibilityStatus);
    assert.equal(typeof askJson.recommendedInstalled, 'boolean');

    // Manual mode must NOT silently switch away from xray (even though xray is not installed / incompatible)
    app.store.update((s) => { s.settings.coreSelectionMode = 'manual'; });
    const manRes = await fetch(`${info.url}/api/connect`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(manRes.status, 400);
    assert.equal(app.store.get().settings.coreType, 'xray');
    assert.notEqual(app.engine.status, 'running');
  } finally {
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('ProcessSupervisor.attachExternal tracks PID, redacts logs, and terminates on stopAll', async () => {
  const sup = new ProcessSupervisor();
  const child = spawn(process.execPath, ['-e', 'console.log("token=supersecretvalue12345"); setInterval(()=>{}, 1000);'], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    const info = sup.attachExternal('ssh:test-job', child, { group: 'ssh', engineId: 'ssh' });
    assert.equal(info.status, 'running');
    assert.ok(info.pid > 0);
    await new Promise((r) => setTimeout(r, 150));
    const tracked = sup.get('ssh:test-job');
    assert.ok(tracked);
    const logs = (tracked.logs || []).join('\n');
    assert.ok(logs.includes('[REDACTED]'), 'supervisor must redact secret tokens in external logs');
    assert.ok(!logs.includes('supersecretvalue12345'), 'supervisor must not retain raw secret tokens');
  } finally {
    await sup.stopAll();
  }
  assert.equal(sup.get('ssh:test-job').status, 'stopped');
});

test('probeThroughputMbps measures real payload through HTTP proxy tunnel and rejects tiny responses', async () => {
  const proxyServer = http.createServer();
  const upstream = http.createServer((req, res) => {
    if (req.url === '/big') {
      const payload = Buffer.alloc(65536, 0x61);
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': payload.length });
      res.end(payload);
    } else {
      res.writeHead(204);
      res.end();
    }
  });
  proxyServer.on('connect', (_req, clientSocket, head) => {
    const upAddr = upstream.address();
    const serverSocket = net.connect(upAddr.port, '127.0.0.1', () => {
      clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (head && head.length) serverSocket.write(head);
      serverSocket.pipe(clientSocket);
      clientSocket.pipe(serverSocket);
    });
    serverSocket.on('error', () => clientSocket.destroy());
    clientSocket.on('error', () => serverSocket.destroy());
  });
  await new Promise((r) => upstream.listen(0, '127.0.0.1', r));
  await new Promise((r) => proxyServer.listen(0, '127.0.0.1', r));
  try {
    const proxyPort = proxyServer.address().port;
    const upPort = upstream.address().port;
    const bigRes = await probeThroughputMbps(proxyPort, {
      targetUrl: `http://127.0.0.1:${upPort}/big`,
      maxBytes: 131072,
      minBytesForRate: 16384,
      timeoutMs: 3000,
    });
    assert.equal(bigRes.ok, true);
    assert.ok(bigRes.bytes >= 65536);
    assert.ok(Number.isFinite(bigRes.throughputMbps) && bigRes.throughputMbps > 0);

    const tinyRes = await probeThroughputMbps(proxyPort, {
      targetUrl: `http://127.0.0.1:${upPort}/tiny`,
      minBytesForRate: 16384,
      timeoutMs: 3000,
    });
    assert.equal(tinyRes.ok, false);
    assert.equal(tinyRes.throughputMbps, null);
  } finally {
    proxyServer.close();
    upstream.close();
  }
});

test('GET /api/state?masked=1 and securityLock.maskSensitive hide node secrets while GET /api/nodes/:id/secrets returns them', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-mask-reg-'));
  const app = createApp({ dataDir, resourcesDir, publicDir, host: '127.0.0.1', port: 0 });
  const info = await app.listen();
  try {
    app.store.update((s) => {
      s.nodes.push({
        id: 'n-secret-1',
        name: 'Secret Node',
        protocol: 'vless',
        host: 'example.com',
        port: 443,
        raw: 'vless://11111111-2222-3333-4444-555555555555@example.com:443#Secret',
        outbound: {
          type: 'vless',
          server: 'example.com',
          server_port: 443,
          uuid: '11111111-2222-3333-4444-555555555555',
          tls: { enabled: true, server_name: 'example.com', reality: { enabled: true, short_id: 'abcd1234' } },
        },
      });
    });

    // Explicit ?masked=1 masks secrets
    const maskedRes = await fetch(`${info.url}/api/state?masked=1`);
    assert.equal(maskedRes.status, 200);
    const maskedJson = await maskedRes.json();
    const mn = maskedJson.state.nodes.find((n) => n.id === 'n-secret-1');
    assert.equal(mn.raw, '');
    assert.equal(mn.outbound.uuid, '');
    assert.equal(mn.outbound.tls.reality.short_id, '');
    assert.equal(mn.hasSecret, true);
    assert.equal(mn.secretMasked, true);

    // Default remains backward-compatible until maskSensitive is enabled
    const rawRes = await fetch(`${info.url}/api/state`);
    const rawJson = await rawRes.json();
    const rn = rawJson.state.nodes.find((n) => n.id === 'n-secret-1');
    assert.equal(rn.outbound.uuid, '11111111-2222-3333-4444-555555555555');

    // Dedicated secrets endpoint returns full node secrets with no-store header
    const secRes = await fetch(`${info.url}/api/nodes/n-secret-1/secrets`);
    assert.equal(secRes.status, 200);
    assert.equal(secRes.headers.get('cache-control'), 'no-store');
    const secJson = await secRes.json();
    assert.equal(secJson.ok, true);
    assert.equal(secJson.outbound.uuid, '11111111-2222-3333-4444-555555555555');
    assert.match(secJson.raw, /^vless:\/\//);

    // Enabling securityLock.maskSensitive masks default GET /api/state automatically
    app.store.update((s) => { s.settings.securityLock.maskSensitive = true; });
    const lockMaskedRes = await fetch(`${info.url}/api/state`);
    const lockMaskedJson = await lockMaskedRes.json();
    const lmn = lockMaskedJson.state.nodes.find((n) => n.id === 'n-secret-1');
    assert.equal(lmn.raw, '');
    assert.equal(lmn.outbound.uuid, '');
    assert.equal(lmn.secretMasked, true);
  } finally {
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
