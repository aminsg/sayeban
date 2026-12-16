'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const { URL } = require('url');
const { Store, randomId } = require('./store');
const { EngineManager } = require('./engine');
const { parseLinksText, parseSubscriptionContent, decodeBase64 } = require('./parser');
const { parseAnyContent } = require('./importer');
const { analyzeNode, nodeKey } = require('./analyzer');
const { Tester } = require('./tester');
const { capabilities, isAdmin } = require('./platform');
const { enableSystemProxy, disableSystemProxy } = require('./system-proxy');
const { engineBinaryPath, ensureDir } = require('./paths');
const { getLatestRelease, installUpdate, CURRENT_VERSION } = require('./tools');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};

function cleanLines(input, max = 3000) {
  const arr = Array.isArray(input) ? input : String(input || '').split(/\r?\n/);
  const seen = new Set();
  const out = [];
  for (const raw of arr) {
    const value = String(raw == null ? '' : raw).trim();
    if (!value || value.length > 512 || seen.has(value)) continue;
    seen.add(value);
    out.push(value);
    if (out.length >= max) break;
  }
  return out;
}

function validHttpUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function createApp(options = {}) {
  const dataDir = ensureDir(options.dataDir);
  const resourcesDir = options.resourcesDir;
  const publicDir = options.publicDir;
  const host = options.host || '127.0.0.1';
  let port = options.port == null ? 3000 : options.port;

  const store = new Store(dataDir);
  store.ensureDefaults();
  store.save();

  const engine = new EngineManager({
    dataDir,
    resourcesDir,
    binaryPath: engineBinaryPath(),
  });

  const tester = new Tester({ dataDir, resourcesDir, binaryPath: engineBinaryPath(), store, engine });
  tester.on('job', (job) => { if (closed) return; broadcast('job', job, 0); if (job && job.running === false) broadcastState(); });

  let failoverFailures = 0;
  function pickBestNode(state, exclude = []) {
    const nodes = (state.nodes || []).filter((n) => !n.quarantine && !exclude.includes(n.id));
    if (!nodes.length) return null;
    const mode = state.settings.autoSelectMode || 'balanced';
    const w = state.settings.rankingWeights || {};
    const scored = nodes.map((n) => {
      const r = state.results[n.id] || {};
      const delay = (engine.delays && engine.delays[n.id]) || r.realDelay || r.tcp || 9999;
      const down = r.download || 0;
      const up = r.upload || 0;
      const jitter = r.jitter || 0;
      const loss = r.loss || 0;
      const tcpOk = r.tcp != null;
      const realOk = r.ok !== false && r.realDelay != null;
      let score = 0;
      if (mode === 'fastest') score = down;
      else if (mode === 'lowest_latency') score = 1e9 / Math.max(1, delay);
      else if (mode === 'most_stable') score = (100 - Math.min(100, jitter)) + (100 - Math.min(100, loss * 10));
      else if (mode === 'gaming') score = 1e9 / Math.max(1, delay) - jitter * 5;
      else if (mode === 'streaming') score = down;
      else {
        const latScore = Math.max(0, 100 - delay / 10);
        const downScore = Math.min(100, down / 50000);
        const upScore = Math.min(100, up / 50000);
        const jitScore = Math.max(0, 100 - jitter);
        const lossScore = Math.max(0, 100 - loss * 10);
        score = latScore * (w.latency || 30) / 100 + downScore * (w.download || 25) / 100 + upScore * (w.upload || 10) / 100 + jitScore * (w.jitter || 15) / 100 + lossScore * (w.loss || 20) / 100;
      }
      const availability = (tcpOk ? 0.5 : 0) + (realOk ? 0.5 : 0);
      score = score * Math.max(0.1, availability);
      return { node: n, score };
    });
    scored.sort((a, b) => b.score - a.score);
    return scored[0].node;
  }

  const failoverTimer = setInterval(async () => {
    if (closed || engine.status !== 'running') { failoverFailures = 0; return; }
    const st = store.get();
    if (!st.settings.autoFailover || st.selected === 'auto') { failoverFailures = 0; return; }
    const node = st.nodes.find((n) => n.id === st.selected);
    if (!node) return;
    try {
      const res = await engine.ping(st, node.id);
      const d = res && res[node.id];
      if (typeof d === 'number' && d > 0) { failoverFailures = 0; return; }
      failoverFailures += 1;
      if (failoverFailures >= (st.settings.failoverThreshold || 3)) {
        failoverFailures = 0;
        const best = pickBestNode(st, [node.id]);
        if (best) {
          st.selected = best.id;
          store.save();
          await engine.selectNode(st, best.id).catch(() => {});
          store.addEvent('failover', `تعویض خودکار از ${node.name} به ${best.name}`, { ok: true });
          store.save();
          broadcastState();
        }
      }
    } catch { /* ignore */ }
  }, 15000);
  if (failoverTimer.unref) failoverTimer.unref();

  const autoUpdateTimer = setInterval(async () => {
    if (closed) return;
    const st = store.get();
    const now = Date.now();
    for (const sub of [...(st.subscriptions || [])]) {
      if (!sub.autoUpdateMin || sub.autoUpdateMin <= 0) continue;
      if (sub.updatedAt && now - sub.updatedAt < sub.autoUpdateMin * 60 * 1000) continue;
      try {
        const fetched = await fetchSubscription(sub.url);
        const result = upsertSubscription({ existingId: sub.id, url: sub.url, content: fetched.text, headers: fetched.headers });
        const warning = await restartIfRunning();
        broadcastState();
        store.addEvent('subscription', `اشتراک «${result.sub.name}» به‌صورت خودکار بروزرسانی شد`, { ok: true });
        store.save();
        if (warning) store.addEvent('subscription', warning, { ok: false });
      } catch (err) {
        sub.lastError = err.message;
        sub.lastStatus = 'error';
        store.save();
        broadcastState();
      }
    }
  }, 60000);
  if (autoUpdateTimer.unref) autoUpdateTimer.unref();

  let admin = false;
  let recoveredFromCrash = false;
  let closed = false;

  isAdmin().then((v) => {
    admin = v;
  }).catch(() => {});

  /* ----------------------------- public state ----------------------------- */

  function publicState() {
    return {
      nodes: store.get().nodes,
      subscriptions: store.get().subscriptions,
      selected: store.get().selected,
      routingMode: store.get().routingMode,
      settings: store.get().settings,
      rules: store.get().rules,
      results: store.get().results,
      profiles: store.get().profiles || [],
      timelineCount: (store.get().timeline || []).length,
      engine: engine.statusInfo(),
      app: {
        name: 'Sayeban',
        version: options.version || '1.0.0',
        platform: process.platform,
        arch: process.arch,
        capabilities: capabilities(),
        isAdmin: admin,
        recoveredFromCrash,
        dataDir,
      },
    };
  }

  /* ------------------------------- SSE clients ---------------------------- */

  const sseClients = new Set();
  const debounceTimers = new Map();

  function sseWrite(res, event, data) {
    try {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    } catch {
      // client gone
    }
  }

  function sendToAll(event, data) {
    for (const res of sseClients) sseWrite(res, event, data);
  }

  function broadcast(event, data, delay = 0) {
    if (closed) return;
    if (!delay) {
      sendToAll(event, data);
      return;
    }
    if (debounceTimers.has(event)) return;
    debounceTimers.set(event, setTimeout(() => {
      debounceTimers.delete(event);
      if (!closed) sendToAll(event, data);
    }, delay));
  }

  function broadcastState() {
    broadcast('state', publicState(), 60);
  }

  engine.on('state', () => broadcastState());
  engine.on('connections', () => broadcast('connections', { active: engine.activeList() }, 40));
  engine.on('traffic', (data) => broadcast('traffic', data, 40));
  engine.on('history', (item) => broadcast('history:add', item));
  engine.on('history-cleared', () => broadcast('history-cleared', {}));

  const heartbeat = setInterval(() => {
    for (const res of sseClients) {
      try {
        res.write(': ping\n\n');
      } catch {
        // ignore
      }
    }
  }, 20000);
  if (heartbeat.unref) heartbeat.unref();

  /* ------------------------------- helpers -------------------------------- */

  function sendJson(res, status, payload) {
    const body = JSON.stringify(payload);
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(body),
      'Cache-Control': 'no-store',
    });
    res.end(body);
  }

  function readBody(req, limit = 3 * 1024 * 1024) {
    return new Promise((resolve, reject) => {
      let size = 0;
      const chunks = [];
      req.on('data', (chunk) => {
        size += chunk.length;
        if (size > limit) {
          reject(new Error('حجم درخواست بیش از حد مجاز است'));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        if (!chunks.length) {
          resolve({});
          return;
        }
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        } catch {
          reject(new Error('بدنه درخواست JSON معتبر نیست'));
        }
      });
      req.on('error', reject);
    });
  }

  function httpError(res, status, message) {
    sendJson(res, status, { ok: false, error: message });
  }

  async function restartIfRunning() {
    if (engine.status !== 'running' && engine.status !== 'starting') return null;
    try {
      await engine.restart(store.get());
      return null;
    } catch (err) {
      return err.userMessage || err.message;
    }
  }

  async function fetchSubscription(url) {
    if (!validHttpUrl(url)) throw new Error('آدرس اشتراک باید با http:// یا https:// شروع شود');
    let res;
    try {
      res = await fetch(url, {
        redirect: 'follow',
        headers: {
          'User-Agent': 'v2rayNG/1.9.0',
          Accept: '*/*',
        },
        signal: AbortSignal.timeout(20000),
      });
    } catch (err) {
      throw new Error(`دریافت اشتراک ناموفق بود: ${err.message}`);
    }
    if (!res.ok) throw new Error(`سرور اشتراک پاسخ ${res.status} داد`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 5 * 1024 * 1024) throw new Error('حجم اشتراک بیش از ۵ مگابایت است');
    const titleHeader = res.headers.get('profile-title') || '';
    let title = '';
    if (titleHeader) {
      title = titleHeader.toLowerCase().startsWith('base64:') ? decodeBase64(titleHeader.slice(7)) : titleHeader;
    }
    return { text: buf.toString('utf8'), title: title.trim(), headers: res.headers };
  }

  function parseSubscriptionUsage(headers) {
    const raw = headers && typeof headers.get === 'function' ? (headers.get('subscription-userinfo') || '') : (headers && headers['subscription-userinfo']) || '';
    if (!raw) return null;
    const out = {};
    for (const part of String(raw).split(';')) {
      const [k, v] = part.trim().split('=');
      if (!k) continue;
      const n = Number(v);
      if (Number.isFinite(n)) out[k.trim()] = n;
    }
    return Object.keys(out).length ? out : null;
  }

  function upsertSubscription({ existingId, url, name, content, title, headers }) {
    const state = store.get();
    const parsed = parseSubscriptionContent(content);
    if (!parsed.nodes.length) {
      throw new Error(parsed.errors[0] || 'در این اشتراک هیچ کانفیگ معتبری پیدا نشد');
    }
    let sub = existingId ? state.subscriptions.find((s) => s.id === existingId) : null;
    if (!sub && existingId) throw new Error('اشتراک پیدا نشد');
    let oldSnapshot = [];
    if (sub) {
      oldSnapshot = state.nodes.filter((n) => n.subscriptionId === sub.id).map((n) => ({ id: n.id, name: n.name, key: n.key }));
      const oldIds = new Set(oldSnapshot.map((n) => n.id));
      for (const id of oldIds) {
        if (state.selected === id) state.selected = 'auto';
      }
      state.nodes = state.nodes.filter((n) => n.subscriptionId !== sub.id);
      sub.url = url || sub.url;
      sub.name = String(name || title || sub.name || 'اشتراک').slice(0, 80) || 'اشتراک';
    } else {
      sub = {
        id: require('crypto').randomUUID().replace(/-/g, '').slice(0, 10),
        name: String(name || title || (url ? new URL(url).hostname : 'اشتراک')).slice(0, 80) || 'اشتراک',
        url: url || '',
        nodeIds: [],
        count: 0,
        updatedAt: null,
        lastError: null,
      };
      state.subscriptions.push(sub);
    }
    const added = store.addNodes(parsed.nodes, { subscriptionId: sub.id });
    sub.nodeIds = added.map((n) => n.id);
    sub.count = added.length;
    sub.updatedAt = Date.now();
    sub.lastError = null;
    sub.lastStatus = 'ok';
    const newKeys = new Set(added.map((n) => n.key));
    const oldKeySet = new Set(oldSnapshot.map((n) => n.key));
    const addedItems = added.filter((n) => !oldKeySet.has(n.key)).map((n) => ({ id: n.id, name: n.name }));
    const removedItems = oldSnapshot.filter((n) => !newKeys.has(n.key)).map((n) => ({ name: n.name }));
    const changedItems = [];
    const usedNew = new Set();
    for (const o of oldSnapshot) {
      if (newKeys.has(o.key)) continue;
      const cand = added.find((n) => !usedNew.has(n.id) && !newKeys.has(o.key) && n.name === o.name && !oldKeySet.has(n.key));
      if (cand) {
        changedItems.push({ name: o.name, from: o.key, to: cand.key });
        usedNew.add(cand.id);
      }
    }
    sub.lastDiff = {
      at: Date.now(),
      added: addedItems,
      removed: removedItems,
      changed: changedItems,
      unchanged: added.length - addedItems.length - changedItems.length,
    };
    sub.snapshot = added.map((n) => ({ name: n.name, key: n.key }));
    const usage = parseSubscriptionUsage(headers);
    if (usage) sub.usage = usage;
    const auto = store.get().settings;
    if ((auto.autoTestAfterImport || auto.autoTestAfterUpdate) && added.length) {
      tester.startJob({ type: 'tcp', ids: added.map((n) => n.id), options: {} }).catch(() => {});
    }
    store.save();
    return { sub, count: added.length, errors: parsed.errors };
  }

  /* -------------------------------- routes -------------------------------- */

  async function handleApi(req, res, url, segments) {
    const method = req.method || 'GET';
    const [, resource, ...rest] = segments;

    if (resource === 'state' && method === 'GET') {
      sendJson(res, 200, { ok: true, state: publicState() });
      return;
    }

    if (resource === 'logs' && method === 'GET') {
      const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 500, 1), 1500);
      const offset = Math.max(Number(url.searchParams.get('offset')) || 0, 0);
      sendJson(res, 200, {
        ok: true,
        items: engine.history.slice(offset, offset + limit),
        total: engine.history.length,
        active: engine.activeList(),
      });
      return;
    }

    if (resource === 'logs' && rest[0] === 'clear' && method === 'POST') {
      engine.clearHistory();
      sendJson(res, 200, { ok: true });
      return;
    }

    if (resource === 'connect' && method === 'POST') {
      const body = await readBody(req);
      if (body.mode) {
        if (!['tun', 'system', 'local'].includes(body.mode)) return httpError(res, 400, 'حالت اتصال نامعتبر است');
        if (body.mode === 'system' && !capabilities().systemProxy) {
          return httpError(res, 400, capabilities().systemProxyReason || 'پروکسی سیستم‌عامل روی این سیستم پشتیبانی نمی‌شود.');
        }
        store.update((s) => { s.settings.mode = body.mode; });
        broadcastState();
      }
      try {
        await engine.start(store.get());
        broadcastState();
        sendJson(res, 200, { ok: true, state: publicState() });
      } catch (err) {
        broadcastState();
        httpError(res, 400, err.userMessage || err.message || 'اتصال ناموفق بود');
      }
      return;
    }

    if (resource === 'disconnect' && method === 'POST') {
      const info = await engine.stop();
      broadcastState();
      sendJson(res, 200, { ok: true, state: publicState(), warning: info.warning || null });
      return;
    }

    if (resource === 'select' && method === 'POST') {
      const body = await readBody(req);
      const id = String(body.id || 'auto');
      const state = store.get();
      if (id !== 'auto' && !state.nodes.some((n) => n.id === id)) return httpError(res, 404, 'کانفیگ پیدا نشد');
      state.selected = id;
      store.save();
      try {
        await engine.selectNode(state, id);
      } catch (err) {
        return httpError(res, 400, `تغییر کانفیگ فعال ناموفق بود: ${err.message}`);
      }
      broadcastState();
      sendJson(res, 200, { ok: true, state: publicState() });
      return;
    }

    if (resource === 'import' && rest[0] === 'preview' && method === 'POST') {
      const body = await readBody(req);
      const text = String(body.text || body.content || '');
      const parsed = parseAnyContent(text);
      const existingKeys = new Set((store.get().nodes || []).map((n) => n.key || nodeKey(n)));
      const candidates = parsed.nodes.map((n) => {
        const k = nodeKey(n);
        return { node: n, key: k, duplicate: existingKeys.has(k) };
      });
      sendJson(res, 200, {
        ok: true,
        kind: parsed.kind,
        candidates,
        invalid: parsed.errors.length,
        errors: parsed.errors.slice(0, 20),
        total: parsed.nodes.length,
      });
      return;
    }

    if (resource === 'import' && method === 'POST') {
      const body = await readBody(req);
      const text = String(body.text || body.content || '');
      const parsed = parseAnyContent(text);
      if (!parsed.nodes.length) {
        return httpError(res, 400, parsed.errors[0] || 'هیچ لینک معتبری پیدا نشد');
      }
      let toAdd = parsed.nodes;
      if (body.skipDuplicates !== false) {
        const existingKeys = new Set((store.get().nodes || []).map((n) => n.key || nodeKey(n)));
        toAdd = parsed.nodes.filter((n) => !existingKeys.has(nodeKey(n)));
      }
      if (body.ids && Array.isArray(body.ids)) {
        const set = new Set(body.ids);
        toAdd = parsed.nodes.filter((_, i) => set.has(i));
      }
      if (!toAdd.length) {
        return sendJson(res, 200, { ok: true, added: 0, skipped: parsed.nodes.length, errors: parsed.errors.slice(0, 10), state: publicState() });
      }
      const added = store.addNodes(toAdd, {});
      store.save();
      store.addEvent('import', `${added.length} کانفیگ اضافه شد`, { ok: true });
      if (store.get().settings.autoTestAfterImport) {
        tester.startJob({ type: 'tcp', ids: added.map((n) => n.id), options: {} }).catch(() => {});
      }
      const warning = await restartIfRunning();
      broadcastState();
      sendJson(res, 200, {
        ok: true,
        added: added.length,
        skipped: parsed.nodes.length - toAdd.length,
        errors: parsed.errors.slice(0, 10),
        warning,
        state: publicState(),
      });
      return;
    }

    if (resource === 'nodes' && method === 'PUT' && rest[0]) {
      const body = await readBody(req);
      const node = store.findNode(rest[0]);
      if (!node) return httpError(res, 404, 'کانفیگ پیدا نشد');
      const name = String(body.name || '').trim().slice(0, 80);
      if (!name) return httpError(res, 400, 'نام کانفیگ نمی‌تواند خالی باشد');
      node.name = name;
      store.save();
      const warning = await restartIfRunning();
      broadcastState();
      sendJson(res, 200, { ok: true, state: publicState(), warning });
      return;
    }

    if (resource === 'nodes' && method === 'DELETE' && rest[0]) {
      if (!store.removeNode(rest[0])) return httpError(res, 404, 'کانفیگ پیدا نشد');
      store.save();
      const warning = await restartIfRunning();
      broadcastState();
      sendJson(res, 200, { ok: true, state: publicState(), warning });
      return;
    }

    if (resource === 'nodes' && rest[0] === 'bulk' && method === 'POST') {
      const body = await readBody(req);
      const ids = Array.isArray(body.ids) ? body.ids : [];
      const action = String(body.action || '');
      const state = store.get();
      if (!ids.length) return httpError(res, 400, 'هیچ کانفیگی انتخاب نشده است');
      if (action === 'delete') {
        const removed = store.removeNodes(ids);
        store.save();
        const warning = await restartIfRunning();
        store.addEvent('config', `${removed} کانفیگ حذف شد`, { ok: true });
        broadcastState();
        return sendJson(res, 200, { ok: true, removed, state: publicState(), warning });
      }
      if (action === 'favorite') {
        const on = body.value !== false;
        for (const id of ids) {
          const n = store.findNode(id);
          if (n) n.favorite = Boolean(on);
        }
        store.save();
        broadcastState();
        return sendJson(res, 200, { ok: true, state: publicState() });
      }
      if (action === 'pin') {
        const on = body.value !== false;
        for (const id of ids) {
          const n = store.findNode(id);
          if (n) n.pinned = Boolean(on);
        }
        store.save();
        broadcastState();
        return sendJson(res, 200, { ok: true, state: publicState() });
      }
      if (action === 'tag') {
        const tag = String(body.tag || '').trim().slice(0, 32);
        if (!tag) return httpError(res, 400, 'برچسب خالی است');
        for (const id of ids) {
          const n = store.findNode(id);
          if (n && !n.tags.includes(tag)) n.tags.push(tag);
        }
        store.save();
        broadcastState();
        return sendJson(res, 200, { ok: true, state: publicState() });
      }
      if (action === 'untag') {
        const tag = String(body.tag || '').trim();
        for (const id of ids) {
          const n = store.findNode(id);
          if (n) n.tags = (n.tags || []).filter((t) => t !== tag);
        }
        store.save();
        broadcastState();
        return sendJson(res, 200, { ok: true, state: publicState() });
      }
      if (action === 'note') {
        const note = String(body.note || '').slice(0, 500);
        for (const id of ids) {
          const n = store.findNode(id);
          if (n) n.note = note;
        }
        store.save();
        broadcastState();
        return sendJson(res, 200, { ok: true, state: publicState() });
      }
      if (action === 'quarantine') {
        const on = body.value !== false;
        for (const id of ids) {
          const n = store.findNode(id);
          if (n) n.quarantine = Boolean(on);
        }
        store.save();
        broadcastState();
        return sendJson(res, 200, { ok: true, state: publicState() });
      }
      if (action === 'move-subscription') {
        const subId = body.subscriptionId === null ? null : String(body.subscriptionId || '');
        for (const id of ids) {
          const n = store.findNode(id);
          if (n) n.subscriptionId = subId;
        }
        store.save();
        broadcastState();
        return sendJson(res, 200, { ok: true, state: publicState() });
      }
      if (action === 'copy') {
        const copies = [];
        for (const id of ids) {
          const n = store.findNode(id);
          if (!n) continue;
          const copy = store.addNode({ name: `${n.name} (کپی)`, protocol: n.protocol, host: n.host, port: n.port, raw: n.raw, outbound: JSON.parse(JSON.stringify(n.outbound)) }, { subscriptionId: n.subscriptionId });
          copy.tags = [...(n.tags || [])];
          copy.favorite = n.favorite;
          copy.note = n.note;
          copies.push(copy);
        }
        store.save();
        broadcastState();
        return sendJson(res, 200, { ok: true, copied: copies.length, state: publicState() });
      }
      return httpError(res, 400, 'عملیات گروهی نامعتبر است');
    }

    if (resource === 'nodes' && rest[0] === 'dedupe' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const state = store.get();
      const groups = new Map();
      for (const n of state.nodes) {
        const k = n.key || nodeKey(n);
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(n);
      }
      const toRemove = [];
      for (const list of groups.values()) {
        if (list.length < 2) continue;
        list.sort((a, b) => (b.favorite - a.favorite) || (b.pinned - a.pinned) || (a.createdAt - b.createdAt));
        for (let i = 1; i < list.length; i++) toRemove.push(list[i].id);
      }
      const removed = store.removeNodes(toRemove);
      store.save();
      const warning = await restartIfRunning();
      broadcastState();
      return sendJson(res, 200, { ok: true, removed, state: publicState(), warning });
    }

    if (resource === 'nodes' && rest[0] === 'clear' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const state = store.get();
      let ids = state.nodes.map((n) => n.id);
      if (body.quarantinedOnly) ids = state.nodes.filter((n) => n.quarantine).map((n) => n.id);
      if (body.invalidOnly) {
        ids = state.nodes.filter((n) => {
          const a = analyzeNode(n);
          return a.status === 'invalid' || a.status === 'unsupported';
        }).map((n) => n.id);
      }
      const removed = store.removeNodes(ids);
      store.save();
      const warning = await restartIfRunning();
      broadcastState();
      return sendJson(res, 200, { ok: true, removed, state: publicState(), warning });
    }

    if (resource === 'nodes' && rest[0] && rest[1] === 'meta' && method === 'PUT') {
      const node = store.findNode(rest[0]);
      if (!node) return httpError(res, 404, 'کانفیگ پیدا نشد');
      const body = await readBody(req);
      if (body.name !== undefined) node.name = String(body.name || '').trim().slice(0, 80) || node.name;
      if (body.note !== undefined) node.note = String(body.note || '').slice(0, 500);
      if (body.tags !== undefined && Array.isArray(body.tags)) node.tags = body.tags.map((t) => String(t).trim().slice(0, 32)).filter(Boolean).slice(0, 20);
      if (body.favorite !== undefined) node.favorite = Boolean(body.favorite);
      if (body.pinned !== undefined) node.pinned = Boolean(body.pinned);
      if (body.quarantine !== undefined) node.quarantine = Boolean(body.quarantine);
      if (body.outbound && typeof body.outbound === 'object') node.outbound = body.outbound;
      node.key = nodeKey(node);
      store.save();
      const warning = await restartIfRunning();
      broadcastState();
      return sendJson(res, 200, { ok: true, node, state: publicState(), warning });
    }

    if (resource === 'nodes' && rest[0] && rest[1] === 'analysis' && method === 'GET') {
      const node = store.findNode(rest[0]);
      if (!node) return httpError(res, 404, 'کانفیگ پیدا نشد');
      return sendJson(res, 200, { ok: true, analysis: analyzeNode(node) });
    }

    if (resource === 'export' && method === 'GET') {
      const idsParam = url.searchParams.get('ids');
      const format = url.searchParams.get('format') || 'links';
      const state = store.get();
      const ids = idsParam ? idsParam.split(',').filter(Boolean) : state.nodes.map((n) => n.id);
      const nodes = ids.map((id) => state.nodes.find((n) => n.id === id)).filter(Boolean);
      if (format === 'json') {
        const out = nodes.map((n) => ({ id: n.id, name: n.name, protocol: n.protocol, host: n.host, port: n.port, outbound: n.outbound }));
        return sendJson(res, 200, { ok: true, content: JSON.stringify(out, null, 2), count: nodes.length });
      }
      if (format === 'base64') {
        const links = nodes.map((n) => n.raw || '').filter(Boolean).join('\n');
        return sendJson(res, 200, { ok: true, content: Buffer.from(links, 'utf8').toString('base64'), count: nodes.length });
      }
      const content = nodes.map((n) => n.raw || '').filter(Boolean).join('\n');
      return sendJson(res, 200, { ok: true, content, count: nodes.length });
    }

    if (resource === 'nodes' && rest[0] && rest[1] === 'ping' && method === 'POST') {
      try {
        const results = await engine.ping(store.get(), rest[0]);
        sendJson(res, 200, { ok: true, results, engine: engine.statusInfo() });
      } catch (err) {
        httpError(res, 409, err.userMessage || err.message);
      }
      return;
    }

    if (resource === 'ping' && method === 'POST') {
      const body = await readBody(req);
      try {
        const results = await engine.ping(store.get(), body.id || null);
        sendJson(res, 200, { ok: true, results, engine: engine.statusInfo() });
      } catch (err) {
        httpError(res, 409, err.userMessage || err.message);
      }
      return;
    }

    if (resource === 'test' && ['tcp', 'real', 'speed', 'full', 'all'].includes(rest[0]) && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const ids = Array.isArray(body.ids) && body.ids.length ? body.ids : store.get().nodes.filter((n) => !n.quarantine).map((n) => n.id);
      if (!ids.length) return httpError(res, 400, 'کانفیگی برای تست وجود ندارد');
      try {
        const job = await tester.startJob({ type: rest[0] === 'all' ? 'full' : rest[0], ids, options: body.options || {} });
        sendJson(res, 200, { ok: true, job: tester._jobSnapshot(), state: publicState() });
      } catch (err) {
        httpError(res, 409, err.message);
      }
      return;
    }

    if (resource === 'test' && rest[0] === 'cancel' && method === 'POST') {
      tester.cancelJob();
      sendJson(res, 200, { ok: true, job: tester._jobSnapshot() });
      return;
    }

    if (resource === 'test' && rest[0] === 'status' && method === 'GET') {
      sendJson(res, 200, { ok: true, job: tester._jobSnapshot(), results: store.get().results });
      return;
    }

    if (resource === 'network' && rest[0] === 'check' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const host = String(body.host || '1.1.1.1');
      const port = Number(body.port || 443);
      const tcp = await tester.tcpTest(host, port, 5000);
      let dnsOk = false;
      let dnsV6Ok = false;
      let ipv6Ok = false;
      try {
        await new Promise((resolve, reject) => {
          require('dns').resolve4('example.com', (err) => (err ? reject(err) : resolve()));
        });
        dnsOk = true;
      } catch { dnsOk = false; }
      try {
        await new Promise((resolve, reject) => {
          require('dns').resolve6('example.com', (err, addrs) => (err || !addrs || !addrs.length ? reject(err || new Error('no ipv6')) : resolve()));
        });
        dnsV6Ok = true;
      } catch { dnsV6Ok = false; }
      try {
        const r = await tester.tcpTest('2001:4860:4860::8888', 53, 4000);
        ipv6Ok = !!r.ok;
      } catch { ipv6Ok = false; }
      sendJson(res, 200, { ok: true, tcp, dns: dnsOk, dnsV6: dnsV6Ok, ipv4: true, ipv6: ipv6Ok });
      return;
    }

    if (resource === 'timeline' && method === 'GET') {
      const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 200, 1), 500);
      const items = (store.get().timeline || []).slice(-limit).reverse();
      sendJson(res, 200, { ok: true, items, total: (store.get().timeline || []).length });
      return;
    }

    if (resource === 'timeline' && rest[0] === 'clear' && method === 'POST') {
      store.get().timeline = [];
      store.save();
      sendJson(res, 200, { ok: true });
      return;
    }

    if (resource === 'ip' && method === 'GET') {
      try {
        const info = await engine.checkIp();
        sendJson(res, 200, { ok: true, ...info });
      } catch (err) {
        httpError(res, 409, err.message);
      }
      return;
    }

    if (resource === 'subscriptions' && method === 'GET') {
      sendJson(res, 200, { ok: true, subscriptions: store.get().subscriptions });
      return;
    }

    if (resource === 'subscriptions' && method === 'POST' && rest.length === 0) {
      const body = await readBody(req);
      const url = String(body.url || '').trim();
      const contentInput = String(body.content || '').trim();
      let content = contentInput;
      let title = '';
      if (!content) {
        try {
          const fetched = await fetchSubscription(url);
          content = fetched.text;
          title = fetched.title;
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      const existing = url ? store.get().subscriptions.find((s) => s.url === url) : null;
      try {
        const result = upsertSubscription({ existingId: existing ? existing.id : null, url, name: body.name, content, title, headers: (typeof fetched !== 'undefined' ? fetched.headers : null) });
        const warning = await restartIfRunning();
        broadcastState();
        sendJson(res, 200, { ok: true, subscription: result.sub, added: result.count, errors: result.errors.slice(0, 8), warning, state: publicState() });
      } catch (err) {
        return httpError(res, 400, err.message);
      }
      return;
    }

    if (resource === 'subscriptions' && rest[0] && rest[1] === 'update' && method === 'POST') {
      const sub = store.get().subscriptions.find((s) => s.id === rest[0]);
      if (!sub) return httpError(res, 404, 'اشتراک پیدا نشد');
      const body = await readBody(req);
      let content = String(body.content || '').trim();
      if (!content) {
        try {
          const fetched = await fetchSubscription(sub.url);
          content = fetched.text;
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      try {
        const result = upsertSubscription({ existingId: sub.id, url: sub.url, content, headers: (typeof fetched !== 'undefined' ? fetched.headers : null) });
        const warning = await restartIfRunning();
        broadcastState();
        sendJson(res, 200, { ok: true, subscription: result.sub, added: result.count, errors: result.errors.slice(0, 8), warning, state: publicState() });
      } catch (err) {
        return httpError(res, 400, err.message);
      }
      return;
    }

    if (resource === 'subscriptions' && rest[0] && rest[1] === 'diff' && method === 'GET') {
      const sub = store.get().subscriptions.find((s) => s.id === rest[0]);
      if (!sub) return httpError(res, 404, 'اشتراک پیدا نشد');
      sendJson(res, 200, { ok: true, diff: sub.lastDiff || null });
      return;
    }

    if (resource === 'subscriptions' && rest[0] && rest[1] === 'auto' && method === 'POST') {
      const sub = store.get().subscriptions.find((s) => s.id === rest[0]);
      if (!sub) return httpError(res, 404, 'اشتراک پیدا نشد');
      const body = await readBody(req);
      const minutes = Number(body.minutes);
      if (!Number.isInteger(minutes) || minutes < 0 || minutes > 10080) return httpError(res, 400, 'فاصله بروزرسانی نامعتبر است');
      sub.autoUpdateMin = minutes;
      store.save();
      broadcastState();
      return sendJson(res, 200, { ok: true, state: publicState() });
    }

    if (resource === 'subscriptions' && rest[0] === 'bulk' && rest[1] === 'delete' && method === 'POST') {
      const body = await readBody(req);
      const ids = Array.isArray(body.ids) ? body.ids : [];
      if (!ids.length) return httpError(res, 400, 'هیچ اشتراکی انتخاب نشده است');
      const state = store.get();
      let removedNodes = 0;
      for (const id of ids) {
        const idx = state.subscriptions.findIndex((s) => s.id === id);
        if (idx < 0) continue;
        const removeIds = new Set(state.nodes.filter((n) => n.subscriptionId === id).map((n) => n.id));
        state.nodes = state.nodes.filter((n) => n.subscriptionId !== id);
        removedNodes += removeIds.size;
        if (removeIds.has(state.selected)) state.selected = 'auto';
        state.subscriptions.splice(idx, 1);
      }
      store.save();
      const warning = await restartIfRunning();
      broadcastState();
      return sendJson(res, 200, { ok: true, removed: ids.length, removedNodes, state: publicState(), warning });
    }

    if (resource === 'subscriptions' && method === 'DELETE' && rest[0]) {
      const state = store.get();
      const idx = state.subscriptions.findIndex((s) => s.id === rest[0]);
      if (idx < 0) return httpError(res, 404, 'اشتراک پیدا نشد');
      const removeIds = new Set(state.nodes.filter((n) => n.subscriptionId === rest[0]).map((n) => n.id));
      state.nodes = state.nodes.filter((n) => n.subscriptionId !== rest[0]);
      if (removeIds.has(state.selected)) state.selected = 'auto';
      state.subscriptions.splice(idx, 1);
      store.save();
      const warning = await restartIfRunning();
      broadcastState();
      sendJson(res, 200, { ok: true, state: publicState(), warning });
      return;
    }

    if (resource === 'settings' && method === 'POST') {
      const body = await readBody(req);
      const patch = body.settings && typeof body.settings === 'object' ? body.settings : body;
      const next = { ...store.get().settings };
      if (patch.mode !== undefined) {
        if (!['tun', 'system', 'local'].includes(patch.mode)) return httpError(res, 400, 'حالت اتصال نامعتبر است');
        if (patch.mode === 'system' && !capabilities().systemProxy) {
          return httpError(res, 400, capabilities().systemProxyReason || 'پروکسی سیستم‌عامل پشتیبانی نمی‌شود');
        }
        next.mode = patch.mode;
      }
      if (patch.localPort !== undefined) {
        const p = Number(patch.localPort);
        if (!Number.isInteger(p) || p < 1024 || p > 65535) return httpError(res, 400, 'شماره پورت باید بین ۱۰۲۴ تا ۶۵۵۳۵ باشد');
        next.localPort = p;
      }
      if (patch.allowLan !== undefined) next.allowLan = Boolean(patch.allowLan);
      if (patch.authEnabled !== undefined) next.authEnabled = Boolean(patch.authEnabled);
      if (patch.authUser !== undefined) next.authUser = String(patch.authUser || '').trim().slice(0, 64);
      if (patch.authPass !== undefined) next.authPass = String(patch.authPass || '').slice(0, 128);
      if (next.authEnabled && (!next.authUser || !next.authPass)) {
        return httpError(res, 400, 'برای فعال‌سازی احراز هویت، نام کاربری و رمز عبور را وارد کنید');
      }
      if (next.allowLan && !next.authEnabled) {
        return httpError(res, 400, 'برای اشتراک‌گذاری پروکسی در شبکه محلی، ابتدا احراز هویت را فعال کنید');
      }
      if (patch.testUrl !== undefined) {
        const u = String(patch.testUrl || '').trim();
        if (!validHttpUrl(u)) return httpError(res, 400, 'آدرس تست پینگ باید یک URL معتبر http/https باشد');
        next.testUrl = u;
      }
      if (patch.remoteDns !== undefined) {
        const d = String(patch.remoteDns || '').trim();
        if (!d || /\s/.test(d) || d.includes('://')) return httpError(res, 400, 'آدرس DNS راه دور معتبر نیست (مثلاً 1.1.1.1)');
        next.remoteDns = d;
      }
      if (patch.testWorkers !== undefined) {
        const w = Number(patch.testWorkers);
        if (!Number.isInteger(w) || w < 1 || w > 16) return httpError(res, 400, 'تعداد Worker باید بین ۱ تا ۱۶ باشد');
        next.testWorkers = w;
      }
      if (patch.testTimeoutMs !== undefined) {
        const t = Number(patch.testTimeoutMs);
        if (!Number.isInteger(t) || t < 1000 || t > 60000) return httpError(res, 400, 'Timeout باید بین ۱۰۰۰ تا ۶۰۰۰۰ میلی‌ثانیه باشد');
        next.testTimeoutMs = t;
      }
      if (patch.speedBytes !== undefined) {
        const b = Number(patch.speedBytes);
        if (!Number.isInteger(b) || b < 100000 || b > 50000000) return httpError(res, 400, 'حجم تست سرعت نامعتبر است');
        next.speedBytes = b;
      }
      if (patch.speedUrl !== undefined) next.speedUrl = String(patch.speedUrl || '').trim();
      if (patch.uploadUrl !== undefined) next.uploadUrl = String(patch.uploadUrl || '').trim();
      if (patch.autoTestAfterImport !== undefined) next.autoTestAfterImport = Boolean(patch.autoTestAfterImport);
      if (patch.autoTestAfterUpdate !== undefined) next.autoTestAfterUpdate = Boolean(patch.autoTestAfterUpdate);
      if (patch.autoSelectMode !== undefined) {
        if (!['fastest', 'lowest_latency', 'most_stable', 'gaming', 'streaming', 'balanced', 'custom'].includes(patch.autoSelectMode)) return httpError(res, 400, 'حالت انتخاب خودکار نامعتبر است');
        next.autoSelectMode = patch.autoSelectMode;
      }
      if (patch.rankingWeights !== undefined && typeof patch.rankingWeights === 'object') {
        next.rankingWeights = { ...next.rankingWeights, ...patch.rankingWeights };
      }
      if (patch.autoFailover !== undefined) next.autoFailover = Boolean(patch.autoFailover);
      if (patch.failoverThreshold !== undefined) {
        const n = Number(patch.failoverThreshold);
        if (!Number.isInteger(n) || n < 1 || n > 10) return httpError(res, 400, 'آستانه Failover نامعتبر است');
        next.failoverThreshold = n;
      }
      if (patch.failoverIntervalSec !== undefined) {
        const n = Number(patch.failoverIntervalSec);
        if (!Number.isInteger(n) || n < 10 || n > 600) return httpError(res, 400, 'فاصله Failover نامعتبر است');
        next.failoverIntervalSec = n;
      }
      if (patch.ipv6 !== undefined) next.ipv6 = Boolean(patch.ipv6);
      if (patch.language !== undefined) { if (!['fa', 'en'].includes(patch.language)) return httpError(res, 400, 'زبان نامعتبر است'); next.language = patch.language; }
      if (patch.tunStack !== undefined) {
        if (!['mixed', 'gvisor', 'system'].includes(patch.tunStack)) return httpError(res, 400, 'نوع پشته TUN نامعتبر است');
        next.tunStack = patch.tunStack;
      }
      store.update((s) => { s.settings = next; });
      const warning = await restartIfRunning();
      broadcastState();
      sendJson(res, 200, { ok: true, state: publicState(), warning });
      return;
    }

    if (resource === 'rules' && rest[0] === 'simulate' && method === 'POST') {
      const body = await readBody(req);
      const host = String(body.host || '').trim().toLowerCase();
      const processName = String(body.process || '').trim().toLowerCase();
      const st = store.get();
      const rules = st.rules || {};
      let route = 'proxy';
      let reason = 'هیچ قانون خاصی اعمال نشد؛ مسیر پیش‌فرض پروکسی است.';
      // app rules
      if (processName) {
        const appRule = (rules.appRules || []).find((r) => String(r.process || '').toLowerCase() === processName);
        if (appRule) {
          if (appRule.action === 'direct') { route = 'direct'; reason = `قانون برنامه «${appRule.process}»: مستقیم`; }
          else if (appRule.action === 'block') { route = 'block'; reason = `قانون برنامه «${appRule.process}»: مسدود`; }
          else if (appRule.action === 'proxy') { route = 'proxy'; reason = `قانون برنامه «${appRule.process}»: پروکسی`; }
        }
      }
      // domain rules
      if (route === 'proxy' || route === 'direct') {
        const domain = host;
        if (rules.blockDomains && rules.blockDomains.some((d) => domain.includes(String(d).toLowerCase()))) { route = 'block'; reason = 'دامنه در لیست مسدودسازی است.'; }
        else if (rules.directDomains && rules.directDomains.some((d) => domain.includes(String(d).toLowerCase()))) { route = 'direct'; reason = 'دامنه در لیست مستقیم است.'; }
        else if (rules.proxyDomains && rules.proxyDomains.some((d) => domain.includes(String(d).toLowerCase()))) { route = 'proxy'; reason = 'دامنه در لیست پروکسی است.'; }
      }
      // iran direct heuristic
      if (route === 'proxy' && rules.iranDirect && /\.ir$/.test(host)) { route = 'direct'; reason = 'دامنه .ir با قانون «عبور مستقیم ایران» مستقیم شد.'; }
      return sendJson(res, 200, { ok: true, host, process: processName, route, reason });
    }

    if (resource === 'profiles' && method === 'GET') {
      return sendJson(res, 200, { ok: true, profiles: store.get().profiles || [] });
    }

    if (resource === 'profiles' && method === 'POST') {
      const body = await readBody(req);
      const action = String(body.action || 'save').trim();
      if (action === 'save') {
        const name = String(body.name || '').trim().slice(0, 60);
        if (!name) return httpError(res, 400, 'نام پروفایل الزامی است');
        const profile = { id: randomId(10), name, settings: JSON.parse(JSON.stringify(store.get().settings)), createdAt: Date.now() };
        store.update((s) => { if (!Array.isArray(s.profiles)) s.profiles = []; s.profiles.push(profile); });
        broadcastState();
        return sendJson(res, 200, { ok: true, profile, state: publicState() });
      }
      if (action === 'apply') {
        const id = String(body.id || '');
        const p = (store.get().profiles || []).find((x) => x.id === id);
        if (!p) return httpError(res, 404, 'پروفایل پیدا نشد');
        store.update((s) => { s.settings = JSON.parse(JSON.stringify(p.settings)); });
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, state: publicState(), warning });
      }
      if (action === 'delete') {
        const id = String(body.id || '');
        store.update((s) => { s.profiles = (s.profiles || []).filter((x) => x.id !== id); });
        broadcastState();
        return sendJson(res, 200, { ok: true, state: publicState() });
      }
      return httpError(res, 400, 'عملیات پروفایل نامعتبر است');
    }

    if (resource === 'rules' && method === 'POST') {
      const body = await readBody(req);
      const state = store.get();
      const next = { ...state.rules };
      if (body.routingMode !== undefined) {
        if (!['smart', 'global', 'direct'].includes(body.routingMode)) return httpError(res, 400, 'حالت مسیریابی نامعتبر است');
        state.routingMode = body.routingMode;
      }
      if (body.iranDirect !== undefined) next.iranDirect = Boolean(body.iranDirect);
      if (body.adBlock !== undefined) next.adBlock = Boolean(body.adBlock);
      if (body.directDomains !== undefined) next.directDomains = cleanLines(body.directDomains, 4000);
      if (body.proxyDomains !== undefined) next.proxyDomains = cleanLines(body.proxyDomains, 4000);
      if (body.blockDomains !== undefined) next.blockDomains = cleanLines(body.blockDomains, 4000);
      state.rules = next;
      store.save();
      const warning = await restartIfRunning();
      broadcastState();
      sendJson(res, 200, { ok: true, state: publicState(), warning });
      return;
    }

    if (resource === 'app-rules' && method === 'POST' && rest.length === 0) {
      const body = await readBody(req);
      const processName = String(body.process || '').trim().slice(0, 260);
      const action = String(body.action || '');
      if (!processName) return httpError(res, 400, 'نام برنامه را وارد کنید (مثلاً telegram.exe)');
      if (!['direct', 'proxy', 'block'].includes(action)) return httpError(res, 400, 'عملکرد قانون برنامه نامعتبر است');
      const state = store.get();
      const rule = { id: require('crypto').randomUUID().replace(/-/g, '').slice(0, 10), process: processName, action };
      state.rules.appRules.push(rule);
      store.save();
      const warning = await restartIfRunning();
      broadcastState();
      sendJson(res, 200, { ok: true, rule, state: publicState(), warning });
      return;
    }

    if (resource === 'app-rules' && method === 'DELETE' && rest[0]) {
      const state = store.get();
      const before = state.rules.appRules.length;
      state.rules.appRules = state.rules.appRules.filter((r) => r.id !== rest[0]);
      if (state.rules.appRules.length === before) return httpError(res, 404, 'قانون برنامه پیدا نشد');
      store.save();
      const warning = await restartIfRunning();
      broadcastState();
      sendJson(res, 200, { ok: true, state: publicState(), warning });
      return;
    }

    if (resource === 'system-proxy' && rest[0] === 'cleanup' && method === 'POST') {
      if (!capabilities().systemProxy) {
        return httpError(res, 400, 'پروکسی سیستم‌عامل روی این سیستم پشتیبانی نمی‌شود');
      }
      if (engine.status === 'running') return httpError(res, 409, 'ابتدا اتصال را قطع کنید');
      const result = await disableSystemProxy(process.platform, engine.backupFile, { force: true });
      broadcastState();
      sendJson(res, result.ok ? 200 : 400, { ok: result.ok, message: result.message, error: result.ok ? undefined : result.message, state: publicState() });
      return;
    }

    if (resource === 'diagnostics' && method === 'GET') {
      sendJson(res, 200, { ok: true, diagnostics: engine.diagnostics(), app: publicState().app });
      return;
    }

    if (resource === 'tools' && method === 'GET') {
      const current = `sing-box ${CURRENT_VERSION}`;
      let latest = null;
      let assetUrl = null;
      try {
        const info = await getLatestRelease();
        latest = { tag: info.tag, version: info.version, url: info.htmlUrl, assetUrl: info.url, publishedAt: '' };
        assetUrl = info.url;
      } catch {}
      sendJson(res, 200, { ok: true, current, currentVersion: CURRENT_VERSION, latest, assetUrl, canUpdate: true });
      return;
    }

    if (resource === 'tools' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const action = body && body.action ? body.action : 'update';
      if (action !== 'update') return httpError(res, 400, 'عملیات نامعتبر');
      if (store.get().engine && store.get().engine.status === 'running') {
        return httpError(res, 400, 'ابتدا اتصال را قطع کنید، سپس به‌روزرسانی را اجرا کنید.');
      }
      try {
        const result = await installUpdate();
        broadcastState();
        sendJson(res, 200, { ok: true, message: `sing-box به نسخه ${result.version} به‌روزرسانی شد.`, ...result });
      } catch (err) {
        httpError(res, 500, err.message || 'به‌روزرسانی ناموفق بود');
      }
      return;
    }

    httpError(res, 404, 'مسیر API پیدا نشد');
  }

  function serveStatic(req, res, url) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed');
      return;
    }
    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      res.writeHead(400);
      res.end('Bad Request');
      return;
    }
    if (pathname === '/') pathname = '/index.html';
    const filePath = path.resolve(publicDir, `.${pathname}`);
    if (!filePath.startsWith(path.resolve(publicDir) + path.sep)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    fs.stat(filePath, (err, stat) => {
      if (err || !stat.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Content-Length': stat.size,
        'Cache-Control': ext === '.woff2' ? 'public, max-age=2592000' : 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      fs.createReadStream(filePath).pipe(res);
    });
  }

  const server = http.createServer(async (req, res) => {
    let url;
    try {
      url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    } catch {
      res.writeHead(400);
      res.end('Bad Request');
      return;
    }
    const pathname = url.pathname;

    if (pathname === '/api/events' && req.method === 'GET') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      res.write('retry: 1500\n\n');
      sseClients.add(res);
      sseWrite(res, 'state', publicState());
      sseWrite(res, 'connections', { active: engine.activeList() });
      sseWrite(res, 'history-cleared', { initial: true });
      req.on('close', () => sseClients.delete(res));
      req.on('error', () => sseClients.delete(res));
      return;
    }

    if (pathname === '/healthz') {
      sendJson(res, 200, { ok: true, status: engine.status });
      return;
    }

    if (pathname.startsWith('/api/')) {
      if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
        const origin = req.headers.origin;
        if (origin) {
          let ok = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin);
          if (!ok) {
            try {
              const o = new URL(origin);
              const host = String(req.headers.host || '').toLowerCase();
              const originHost = o.hostname.toLowerCase();
              if (host && o.host.toLowerCase() === host) ok = true;
              else if (originHost.endsWith('.freebuff.site') || originHost.endsWith('.freebuff.com')) ok = true;
            } catch { /* ignore */ }
          }
          if (!ok) {
            httpError(res, 403, 'درخواست از مبدأ غیرمجاز رد شد');
            return;
          }
        }
      }
      const segments = pathname.split('/').filter(Boolean).map((s) => {
        try {
          return decodeURIComponent(s);
        } catch {
          return s;
        }
      });
      try {
        await handleApi(req, res, url, segments);
      } catch (err) {
        if (!res.headersSent) httpError(res, 500, err.message || 'خطای داخلی سرور');
        else res.end();
      }
      return;
    }

    serveStatic(req, res, url);
  });

  async function listen() {
    if (fs.existsSync(engine.backupFile)) {
      try {
        await engine.recoverFromCrash();
        recoveredFromCrash = true;
      } catch {
        // ignore recovery errors
      }
    }
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, host, () => resolve());
    });
    const addr = server.address();
    port = addr && typeof addr === 'object' ? addr.port : port;
    return { host, port, url: `http://${host === '0.0.0.0' ? '127.0.0.1' : host}:${port}` };
  }

  async function close() {
    closed = true;
    clearInterval(failoverTimer);
    clearInterval(autoUpdateTimer);
    clearInterval(heartbeat);
    for (const timer of debounceTimers.values()) clearTimeout(timer);
    debounceTimers.clear();
    for (const res of sseClients) {
      try {
        res.end();
      } catch {
        // ignore
      }
    }
    sseClients.clear();
    try {
      await engine.stop();
    } catch {
      // ignore
    }
    await new Promise((resolve) => server.close(() => resolve()));
  }

  return { server, engine, store, listen, close, publicState, get port() { return port; } };
}

module.exports = { createApp };
