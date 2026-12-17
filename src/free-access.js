'use strict';

const fs = require('fs');
const path = require('path');
const net = require('net');
const crypto = require('crypto');
const { EventEmitter } = require('events');
const { spawn, execFile } = require('child_process');

const { resourcesDir, platformKey, ensureDir } = require('./paths');
const { parseAnyContent } = require('./importer');
const { nodeKey } = require('./analyzer');
const { buildNodeFromEditor } = require('./serializer');
const {
  registerWarp,
  scanWarpEndpoints,
  scanCleanCloudflareIps,
  CLOUDFLARE_CDN_IPS,
} = require('./warp');

/* -------------------------------------------------------------------------- */
/* 1. Curated Public Open-Source Free Config Feeds & TCP Verification         */
/* -------------------------------------------------------------------------- */

const PUBLIC_FREE_FEEDS = [
  {
    id: 'barry-far',
    nameFa: 'استخر عمومی V2Ray (Barry-Far)',
    nameEn: 'Public V2Ray Pool (Barry-Far)',
    url: 'https://raw.githubusercontent.com/barry-far/V2ray-Configs/main/Sub1.txt',
  },
  {
    id: 'ebrasha',
    nameFa: 'سرورهای رایگان تست‌شده (Ebrasha)',
    nameEn: 'Tested Free Nodes (Ebrasha)',
    url: 'https://raw.githubusercontent.com/ebrasha/free-v2ray-public-list/main/all_extracted_configs.txt',
  },
  {
    id: 'yebekhe',
    nameFa: 'مخزن ضدسانسور عمومی (Yebekhe)',
    nameEn: 'Anti-Censorship Public Feed (Yebekhe)',
    url: 'https://raw.githubusercontent.com/yebekhe/TVC/main/subscriptions/xray/normal/mix',
  },
];

function quickTcpProbe(host, port, timeoutMs = 2200) {
  return new Promise((resolve) => {
    const started = Date.now();
    const sock = new net.Socket();
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      try { sock.destroy(); } catch {}
      resolve({ ok, ms: ok ? Date.now() - started : null });
    };
    sock.setTimeout(timeoutMs);
    sock.once('connect', () => finish(true));
    sock.once('timeout', () => finish(false));
    sock.once('error', () => finish(false));
    try {
      sock.connect(Number(port), String(host));
    } catch {
      finish(false);
    }
  });
}

async function harvestFreeConfigs(store, {
  feeds = PUBLIC_FREE_FEEDS,
  limit = 10,
  probeTimeoutMs = 2000,
  fetchFn = null,
  probeFn = null,
} = {}) {
  const fetcher = fetchFn || (async (url) => {
    const res = await fetch(url, {
      redirect: 'follow',
      headers: { 'User-Agent': 'Sayeban/1.0' },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  });
  const prober = probeFn || quickTcpProbe;

  const existingKeys = new Set((store.get().nodes || []).map((n) => n.key || nodeKey(n)));
  const candidates = [];
  const seenKeys = new Set();
  const feedResults = [];

  await Promise.all(feeds.map(async (f) => {
    try {
      const text = await fetcher(f.url);
      const parsed = parseAnyContent(text);
      let matched = 0;
      for (const n of parsed.nodes || []) {
        const k = nodeKey(n);
        if (existingKeys.has(k) || seenKeys.has(k)) continue;
        seenKeys.add(k);
        candidates.push({ ...n, key: k, feedId: f.id });
        matched += 1;
        if (candidates.length >= 45) break;
      }
      feedResults.push({ id: f.id, ok: true, parsed: (parsed.nodes || []).length, matched });
    } catch (err) {
      feedResults.push({ id: f.id, ok: false, error: err && err.message ? err.message : 'fetch failed' });
    }
  }));

  // Probe up to 36 unique candidates in batches of 8 for fast verification
  const toProbe = candidates.slice(0, 36);
  const verified = [];
  for (let i = 0; i < toProbe.length; i += 8) {
    const batch = toProbe.slice(i, i + 8);
    const resBatch = await Promise.all(batch.map(async (node) => {
      const r = await prober(node.host, node.port, probeTimeoutMs).catch(() => ({ ok: false, ms: null }));
      return { node, ok: Boolean(r && r.ok), ms: r ? r.ms : null };
    }));
    for (const item of resBatch) {
      if (item.ok) verified.push(item);
    }
  }

  verified.sort((a, b) => (a.ms || 9999) - (b.ms || 9999));
  const picked = verified.slice(0, Math.max(1, Math.min(25, Number(limit) || 10)));

  const addedNodes = [];
  for (const item of picked) {
    const cleanName = item.node.name && item.node.name.length > 2
      ? item.node.name.slice(0, 64)
      : `Free ${String(item.node.protocol || '').toUpperCase()} (${item.ms}ms)`;
    const added = store.addNode({ ...item.node, name: cleanName }, { subscriptionId: 'free-community' });
    added.tags = Array.from(new Set([...(added.tags || []), 'free-auto']));
    const r = store.getResult(added.id);
    r.tcp = item.ms;
    r.tcpAt = Date.now();
    addedNodes.push(added);
  }
  if (addedNodes.length) {
    store.addEvent('free-harvest', `${addedNodes.length} سرور رایگان سالم یافت و اضافه شد`, { ok: true });
    store.save();
  }

  return {
    added: addedNodes.length,
    nodes: addedNodes,
    probed: toProbe.length,
    reachable: verified.length,
    feedResults,
  };
}

/* -------------------------------------------------------------------------- */
/* 2. 1-Click Cloudflare Workers Free Personal VLESS-WS Generator             */
/* -------------------------------------------------------------------------- */

function generateCloudflareWorkerBundle({ workerHost = '', uuid = '', cleanIp = '', wsPath = '' } = {}) {
  const host = String(workerHost || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  const finalUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uuid)
    ? uuid.toLowerCase()
    : crypto.randomUUID();
  const clean = String(cleanIp || '').trim() || CLOUDFLARE_CDN_IPS[0];
  const rawPath = String(wsPath || '').trim() || `/chat-${crypto.randomBytes(4).toString('hex')}`;
  const normalizedPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;

  const workerScript = [
    '// Sayeban Free Personal Cloudflare Worker (VLESS over WebSocket)',
    `const USER_ID = '${finalUuid}';`,
    `const WS_PATH = '${normalizedPath}';`,
    'import { connect } from "cloudflare:sockets";',
    'export default {',
    '  async fetch(request) {',
    '    const url = new URL(request.url);',
    '    if (request.headers.get("Upgrade") !== "websocket" || url.pathname !== WS_PATH) {',
    '      return new Response("OK", { status: 200, headers: { "Content-Type": "text/plain" } });',
    '    }',
    '    const [client, server] = Object.values(new WebSocketPair());',
    '    server.accept();',
    '    let remoteSocket = null;',
    '    let isHeaderParsed = false;',
    '    server.addEventListener("message", async ({ data }) => {',
    '      const chunk = new Uint8Array(data);',
    '      if (remoteSocket && isHeaderParsed) {',
    '        const w = remoteSocket.writable.getWriter();',
    '        await w.write(chunk); w.releaseLock(); return;',
    '      }',
    '      if (chunk.byteLength < 24) { server.close(); return; }',
    '      const hex = [...chunk.slice(1, 17)].map(b => b.toString(16).padStart(2, "0")).join("");',
    '      const parsedUuid = `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;',
    '      if (parsedUuid !== USER_ID) { server.close(); return; }',
    '      const optLen = chunk[17];',
    '      const cmd = chunk[18 + optLen];',
    '      if (cmd !== 1) { server.close(); return; }',
    '      const portIdx = 19 + optLen;',
    '      const port = (chunk[portIdx] << 8) | chunk[portIdx + 1];',
    '      let addrIdx = portIdx + 2; const addrType = chunk[addrIdx++];',
    '      let hostname = "";',
    '      if (addrType === 1) { hostname = chunk.slice(addrIdx, addrIdx + 4).join("."); addrIdx += 4; }',
    '      else if (addrType === 2) { const len = chunk[addrIdx++]; hostname = new TextDecoder().decode(chunk.slice(addrIdx, addrIdx + len)); addrIdx += len; }',
    '      else { server.close(); return; }',
    '      server.send(new Uint8Array([chunk[0], 0]));',
    '      isHeaderParsed = true;',
    '      remoteSocket = connect({ hostname, port });',
    '      const w = remoteSocket.writable.getWriter();',
    '      if (chunk.byteLength > addrIdx) await w.write(chunk.slice(addrIdx));',
    '      w.releaseLock();',
    '      remoteSocket.readable.pipeTo(new WritableStream({ write(v) { server.send(v); }, close() { server.close(); } })).catch(() => server.close());',
    '    });',
    '    return new Response(null, { status: 101, webSocket: client });',
    '  }',
    '};',
  ].join('\n');

  let shareLink = '';
  let nodeBuilt = null;
  if (host) {
    nodeBuilt = buildNodeFromEditor({
      name: `CF Worker (${host})`,
      protocol: 'vless',
      host: clean,
      port: 443,
      fragment: { enabled: true, fallbackDelay: '200ms', recordFragment: false },
      outbound: {
        type: 'vless',
        server: clean,
        server_port: 443,
        uuid: finalUuid,
        transport: {
          type: 'ws',
          path: normalizedPath,
          headers: { Host: host },
        },
        tls: {
          enabled: true,
          server_name: host,
          alpn: ['http/1.1'],
          utls: { enabled: true, fingerprint: 'chrome' },
        },
      },
    });
    shareLink = nodeBuilt.raw;
  }

  return {
    provider: 'cloudflare',
    uuid: finalUuid,
    workerHost: host || 'my-sayeban-worker.your-name.workers.dev',
    cleanIp: clean,
    wsPath: normalizedPath,
    workerScript,
    shareLink,
    node: nodeBuilt,
  };
}

function generateCloudServerlessBundle({ provider = 'cloudflare', workerHost = '', uuid = '', cleanIp = '', wsPath = '' } = {}) {
  const prov = ['deno', 'huggingface'].includes(String(provider || '').toLowerCase())
    ? String(provider).toLowerCase()
    : 'cloudflare';
  if (prov === 'cloudflare') {
    return generateCloudflareWorkerBundle({ workerHost, uuid, cleanIp, wsPath });
  }

  const host = String(workerHost || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  const finalUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uuid)
    ? uuid.toLowerCase()
    : crypto.randomUUID();
  const rawPath = String(wsPath || '').trim() || `/ws-${crypto.randomBytes(4).toString('hex')}`;
  const normalizedPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  const defaultDomain = prov === 'deno' ? 'my-sayeban.deno.dev' : 'youruser-sayeban.hf.space';
  const targetDomain = host || defaultDomain;
  const connectIp = String(cleanIp || '').trim() || targetDomain;

  let workerScript = '';
  let guideFa = '';
  let guideEn = '';

  if (prov === 'deno') {
    workerScript = [
      '// Sayeban Free Deno Deploy VLESS-WS Server (main.ts)',
      `const USER_ID = '${finalUuid}';`,
      `const WS_PATH = '${normalizedPath}';`,
      'Deno.serve(async (req) => {',
      '  const url = new URL(req.url);',
      '  if (req.headers.get("upgrade") !== "websocket" || url.pathname !== WS_PATH) {',
      '    return new Response("Sayeban Deno Edge OK", { status: 200 });',
      '  }',
      '  const { socket, response } = Deno.upgradeWebSocket(req);',
      '  let conn: Deno.TcpConn | null = null;',
      '  let parsed = false;',
      '  socket.onmessage = async (ev) => {',
      '    const chunk = new Uint8Array(ev.data as ArrayBuffer);',
      '    if (conn && parsed) { await conn.write(chunk); return; }',
      '    if (chunk.byteLength < 24) { socket.close(); return; }',
      '    const hex = [...chunk.slice(1, 17)].map(b => b.toString(16).padStart(2, "0")).join("");',
      '    const id = `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;',
      '    if (id !== USER_ID) { socket.close(); return; }',
      '    const optLen = chunk[17]; const cmd = chunk[18 + optLen];',
      '    if (cmd !== 1) { socket.close(); return; }',
      '    const pIdx = 19 + optLen; const port = (chunk[pIdx] << 8) | chunk[pIdx + 1];',
      '    let aIdx = pIdx + 2; const aType = chunk[aIdx++]; let hostname = "";',
      '    if (aType === 1) { hostname = chunk.slice(aIdx, aIdx + 4).join("."); aIdx += 4; }',
      '    else if (aType === 2) { const len = chunk[aIdx++]; hostname = new TextDecoder().decode(chunk.slice(aIdx, aIdx + len)); aIdx += len; }',
      '    else { socket.close(); return; }',
      '    socket.send(new Uint8Array([chunk[0], 0])); parsed = true;',
      '    conn = await Deno.connect({ hostname, port });',
      '    if (chunk.byteLength > aIdx) await conn.write(chunk.slice(aIdx));',
      '    (async () => { const buf = new Uint8Array(32768); try { while (true) { const n = await conn!.read(buf); if (n === null) break; socket.send(buf.slice(0, n)); } } catch {} finally { try { socket.close(); } catch {} } })();',
      '  };',
      '  socket.onclose = () => { try { conn?.close(); } catch {} };',
      '  return response;',
      '});',
    ].join('\n');
    guideFa = 'در سایت dash.deno.com یک Playground بسازید، این کد main.ts را جای‌گذاری کنید و دامنه *.deno.dev را بالا وارد کنید.';
    guideEn = 'Create a free Playground on dash.deno.com, paste main.ts, and enter your *.deno.dev hostname above.';
  } else {
    workerScript = [
      '# Sayeban Free HuggingFace Spaces Docker VLESS-WS (Dockerfile)',
      'FROM ghcr.io/sagernet/sing-box:v1.11.4',
      'RUN apk add --no-cache ca-certificates',
      `ENV UUID=${finalUuid} WS_PATH=${normalizedPath}`,
      'RUN printf \'{"log":{"level":"warn"},"inbounds":[{"type":"vless","listen":"::","listen_port":7860,"users":[{"uuid":"\'$UUID\'"}],"transport":{"type":"ws","path":"\'$WS_PATH\'"}}],"outbounds":[{"type":"direct"}]}\' > /etc/sing-box/config.json',
      'EXPOSE 7860',
      'ENTRYPOINT ["sing-box", "run", "-c", "/etc/sing-box/config.json"]',
    ].join('\n');
    guideFa = 'در huggingface.co/spaces یک Space از نوع Docker (Blank) بسازید، این Dockerfile را قرار دهید و دامنه *.hf.space را بالا وارد کنید.';
    guideEn = 'Create a free Blank Docker Space on huggingface.co/spaces, add this Dockerfile, and enter your *.hf.space domain above.';
  }

  let shareLink = '';
  let nodeBuilt = null;
  if (host) {
    nodeBuilt = buildNodeFromEditor({
      name: `${prov === 'deno' ? 'Deno Deploy' : 'HF Space'} (${host})`,
      protocol: 'vless',
      host: connectIp,
      port: 443,
      fragment: { enabled: true, fallbackDelay: '200ms', recordFragment: false },
      outbound: {
        type: 'vless',
        server: connectIp,
        server_port: 443,
        uuid: finalUuid,
        transport: {
          type: 'ws',
          path: normalizedPath,
          headers: { Host: host },
        },
        tls: {
          enabled: true,
          server_name: host,
          alpn: ['http/1.1'],
          utls: { enabled: true, fingerprint: 'chrome' },
        },
      },
    });
    shareLink = nodeBuilt.raw;
  }

  return {
    provider: prov,
    uuid: finalUuid,
    workerHost: targetDomain,
    cleanIp: connectIp === targetDomain ? '' : connectIp,
    wsPath: normalizedPath,
    workerScript,
    shareLink,
    node: nodeBuilt,
    guideFa,
    guideEn,
  };
}

/* -------------------------------------------------------------------------- */
/* 2b. VPNGate Live Public Volunteer Relay Harvester                          */
/* -------------------------------------------------------------------------- */

function parseVpnGateCsv(csvText) {
  const lines = String(csvText || '').split(/\r?\n/);
  const relays = [];
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('*') || line.startsWith('#HostName')) continue;
    const cols = line.split(',');
    if (cols.length < 15) continue;
    const ovpnB64 = cols[14];
    if (!ovpnB64 || ovpnB64.length < 40) continue;
    let ovpnConfig = '';
    try {
      ovpnConfig = Buffer.from(ovpnB64, 'base64').toString('utf8');
    } catch {
      continue;
    }
    const remoteMatch = ovpnConfig.match(/^\s*remote\s+([^\s]+)\s+(\d+)/m);
    const protoMatch = ovpnConfig.match(/^\s*proto\s+(tcp|udp)/mi);
    const ip = String(cols[1] || (remoteMatch && remoteMatch[1]) || '').trim();
    const port = Number((remoteMatch && remoteMatch[2]) || 443);
    const proto = protoMatch ? protoMatch[1].toLowerCase() : 'tcp';
    if (!ip || !port) continue;
    relays.push({
      hostName: String(cols[0] || ip).trim(),
      ip,
      port,
      proto,
      score: Number(cols[2]) || 0,
      pingMs: Number(cols[3]) || null,
      speedMbps: Math.round(((Number(cols[4]) || 0) / 1000000) * 10) / 10,
      countryLong: String(cols[5] || '').trim(),
      countryShort: String(cols[6] || 'XX').trim().toUpperCase(),
      sessions: Number(cols[7]) || 0,
      ovpnConfig,
    });
  }
  return relays;
}

async function fetchVpnGateRelays({
  limit = 12,
  probeTcp = true,
  fetchFn = null,
  probeFn = quickTcpProbe,
} = {}) {
  const urls = ['https://www.vpngate.net/api/iphone/', 'http://www.vpngate.net/api/iphone/'];
  const fetcher = fetchFn || (async (u) => {
    const res = await fetch(u, { redirect: 'follow', headers: { 'User-Agent': 'Sayeban/1.0' }, signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  });

  let csv = '';
  let usedUrl = '';
  let lastErr = null;
  for (const u of urls) {
    try {
      const txt = await fetcher(u);
      if (txt && txt.includes(',')) {
        csv = txt;
        usedUrl = u;
        break;
      }
    } catch (err) {
      lastErr = err;
    }
  }
  if (!csv) throw new Error(`دریافت فهرست VPNGate ناموفق بود: ${lastErr ? lastErr.message : 'network error'}`);

  const parsed = parseVpnGateCsv(csv);
  parsed.sort((a, b) => (b.score || 0) - (a.score || 0));
  const candidates = parsed.slice(0, Math.min(parsed.length, 24));

  const enriched = [];
  for (let i = 0; i < candidates.length; i += 6) {
    const batch = candidates.slice(i, i + 6);
    const probed = await Promise.all(batch.map(async (r) => {
      if (!probeTcp || r.proto !== 'tcp') return { ...r, tcpOk: null, tcpMs: null };
      const pr = await probeFn(r.ip, r.port, 1800).catch(() => ({ ok: false, ms: null }));
      return { ...r, tcpOk: Boolean(pr && pr.ok), tcpMs: pr ? pr.ms : null };
    }));
    enriched.push(...probed);
  }

  enriched.sort((a, b) => {
    const rankA = a.tcpOk ? 2 : (a.tcpOk === null ? 1 : 0);
    const rankB = b.tcpOk ? 2 : (b.tcpOk === null ? 1 : 0);
    if (rankA !== rankB) return rankB - rankA;
    if (a.tcpMs != null && b.tcpMs != null) return a.tcpMs - b.tcpMs;
    return (b.score || 0) - (a.score || 0);
  });

  return {
    source: usedUrl,
    totalParsed: parsed.length,
    relays: enriched.slice(0, Math.max(1, Math.min(30, Number(limit) || 12))),
  };
}

/* -------------------------------------------------------------------------- */
/* 3. Zero-Search Tor Bridges & Psiphon/Conduit + DNSTT Sidecars              */
/* -------------------------------------------------------------------------- */

const TOR_BRIDGE_PRESETS = {
  snowflake: {
    id: 'snowflake',
    nameFa: 'Snowflake (مبتنی بر WebRTC داوطلبان — رایگان)',
    nameEn: 'Snowflake (WebRTC Peer Volunteers)',
    lines: [
      'snowflake 192.0.2.3:80 2B280B23E1107BB62ABFC40DDCC8824814F80A72 fingerprint=2B280B23E1107BB62ABFC40DDCC8824814F80A72 url=https://1098762253.rsc.cdn77.org/ fronts=www.cdn77.com,www.phpmyadmin.net ice=stun:stun.l.google.com:19302,stun:stun.antisip.com:3478,stun:stun.bluesip.net:3478,stun:stun.dus.net:3478,stun:stun.epygi.com:3478 utls-imitate=hellorandomizedalpn',
      'snowflake 192.0.2.4:80 8838024498816A039FCBBAB14E6F40A0843051FA fingerprint=8838024498816A039FCBBAB14E6F40A0843051FA url=https://1098762253.rsc.cdn77.org/ fronts=www.cdn77.org,www.phpmyadmin.net ice=stun:stun.l.google.com:19302,stun:stun.voipgate.com:3478 utls-imitate=hellorandomizedalpn',
    ].join('\n'),
  },
  webrtc_turn: {
    id: 'webrtc_turn',
    nameFa: 'WebRTC STUN/TURN چندمسیره (عبور از فایروال تماس صوتی)',
    nameEn: 'WebRTC Multi-STUN Voice/UDP Bypass',
    lines: 'snowflake 192.0.2.5:80 2B280B23E1107BB62ABFC40DDCC8824814F80A72 fingerprint=2B280B23E1107BB62ABFC40DDCC8824814F80A72 url=https://1098762253.rsc.cdn77.org/ fronts=www.cdn77.com ice=stun:stun1.l.google.com:19302,stun:stun2.l.google.com:19302,stun:stun3.l.google.com:19302,stun:stun4.l.google.com:19302,stun:global.stun.twilio.com:3478 utls-imitate=hellorandomizedalpn',
  },
  meek: {
    id: 'meek',
    nameFa: 'Meek / Domain Fronting (عبور مخفی روی CDN)',
    nameEn: 'Meek-Azure (CDN Domain Fronting)',
    lines: 'meek_lite 192.0.2.18:80 BE776A53492E1E044A26F17306E1BC46A55A1625 url=https://meek.azureedge.net/ front=ajax.aspnetcdn.com',
  },
};

function findSidecarBinary(names = []) {
  const ext = process.platform === 'win32' ? '.exe' : '';
  const rDir = resourcesDir();
  const pKey = platformKey();
  const candidates = [];
  for (const base of names) {
    candidates.push(path.join(rDir, 'bin', pKey, base + ext));
    candidates.push(path.join(rDir, 'bin', base + ext));
  }
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  const pathDirs = String(process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const d of pathDirs) {
    for (const base of names) {
      const p = path.join(d, base + ext);
      try {
        if (fs.existsSync(p)) return p;
      } catch {}
    }
  }
  return null;
}

function findFreeLocalPort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

class FreeSidecarManager extends EventEmitter {
  constructor(opts = {}) {
    super();
    this.dataDir = opts.dataDir;
    this.psiphon = { status: 'stopped', socksPort: null, pid: null, error: null, child: null };
    this.dnstt = { status: 'stopped', socksPort: null, pid: null, error: null, child: null };
    this.i2p = { status: 'stopped', socksPort: null, pid: null, error: null, child: null };
    this.icmp = { status: 'stopped', socksPort: null, pid: null, error: null, child: null };
    this.relay = { status: 'stopped', method: null, publicUrl: null, localPort: null, pid: null, error: null, child: null };
  }

  psiphonBin() {
    return process.env.PSIPHON_BIN && fs.existsSync(process.env.PSIPHON_BIN)
      ? process.env.PSIPHON_BIN
      : findSidecarBinary(['psiphon-tunnel-core', 'psiphon']);
  }

  dnsttBin() {
    return process.env.DNSTT_BIN && fs.existsSync(process.env.DNSTT_BIN)
      ? process.env.DNSTT_BIN
      : findSidecarBinary(['dnstt-client', 'dnstt']);
  }

  i2pBin() {
    return process.env.I2P_BIN && fs.existsSync(process.env.I2P_BIN)
      ? process.env.I2P_BIN
      : findSidecarBinary(['i2pd', 'i2p']);
  }

  icmpBin() {
    return process.env.ICMP_BIN && fs.existsSync(process.env.ICMP_BIN)
      ? process.env.ICMP_BIN
      : findSidecarBinary(['ptunnel-ng', 'hans', 'icmp-tunnel']);
  }

  cloudflaredBin() {
    return process.env.CLOUDFLARED_BIN && fs.existsSync(process.env.CLOUDFLARED_BIN)
      ? process.env.CLOUDFLARED_BIN
      : findSidecarBinary(['cloudflared']);
  }

  boreBin() {
    return process.env.BORE_BIN && fs.existsSync(process.env.BORE_BIN)
      ? process.env.BORE_BIN
      : findSidecarBinary(['bore']);
  }

  statusInfo() {
    const pBin = this.psiphonBin();
    const dBin = this.dnsttBin();
    const i2Bin = this.i2pBin();
    const icBin = this.icmpBin();
    const cfBin = this.cloudflaredBin();
    const boreB = this.boreBin();
    return {
      psiphon: {
        status: this.psiphon.status,
        socksPort: this.psiphon.socksPort,
        error: this.psiphon.error,
        binaryExists: Boolean(pBin),
        binaryPath: pBin,
        guideUrl: 'https://github.com/Psiphon-Inc/psiphon-tunnel-core/releases',
      },
      dnstt: {
        status: this.dnstt.status,
        socksPort: this.dnstt.socksPort,
        error: this.dnstt.error,
        binaryExists: Boolean(dBin),
        binaryPath: dBin,
        guideUrl: 'https://www.bamsoftware.com/software/dnstt/',
      },
      i2p: {
        status: this.i2p.status,
        socksPort: this.i2p.socksPort,
        error: this.i2p.error,
        binaryExists: Boolean(i2Bin),
        binaryPath: i2Bin,
        guideUrl: 'https://github.com/PurpleI2P/i2pd/releases',
      },
      icmp: {
        status: this.icmp.status,
        socksPort: this.icmp.socksPort,
        error: this.icmp.error,
        binaryExists: Boolean(icBin),
        binaryPath: icBin,
        guideUrl: 'https://github.com/lnslbrty/ptunnel-ng/releases',
      },
      relay: {
        status: this.relay.status,
        method: this.relay.method,
        publicUrl: this.relay.publicUrl,
        localPort: this.relay.localPort,
        error: this.relay.error,
        cloudflaredExists: Boolean(cfBin),
        boreExists: Boolean(boreB),
      },
    };
  }

  async startPsiphon(cfg = {}) {
    if (this.psiphon.status === 'running') return this.statusInfo().psiphon;
    const bin = this.psiphonBin();
    if (!bin) {
      throw new Error('باینری psiphon-tunnel-core نصب نیست. فایل اجرایی را در مسیر resources/bin قرار دهید یا از WARP/Tor/سرورهای رایگان داخلی استفاده کنید.');
    }
    const socksPort = await findFreeLocalPort();
    const workDir = ensureDir(path.join(this.dataDir, 'psiphon'));
    const cfgPath = path.join(workDir, 'psiphon.config');
    fs.writeFileSync(cfgPath, JSON.stringify({
      ClientPlatform: 'Linux_Sayeban',
      ClientVersion: '1',
      LocalSocksProxyPort: socksPort,
      EgressRegion: String(cfg.region || '').trim() || undefined,
      PropagationChannelId: 'FFFFFFFFFFFFFFFF',
      SponsorId: 'FFFFFFFFFFFFFFFF',
    }, null, 2), 'utf8');

    const child = spawn(bin, ['-config', cfgPath, '-dataRootDirectory', workDir], {
      cwd: workDir,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    this.psiphon = { status: 'running', socksPort, pid: child.pid || null, error: null, child };
    child.once('exit', (code) => {
      this.psiphon = { status: code === 0 ? 'stopped' : 'error', socksPort: null, pid: null, error: code ? `Exited ${code}` : null, child: null };
      this.emit('state', this.statusInfo());
    });
    this.emit('state', this.statusInfo());
    return this.statusInfo().psiphon;
  }

  async startDnstt({ resolver = '1.1.1.1:53', pubkey = '', domain = '', dohUrl = '' } = {}) {
    if (this.dnstt.status === 'running') return this.statusInfo().dnstt;
    const bin = this.dnsttBin();
    if (!bin) {
      throw new Error('باینری dnstt-client نصب نیست. فایل اجرایی را در resources/bin قرار دهید.');
    }
    if (!pubkey || !domain) {
      throw new Error('کلید عمومی سرور (Pubkey) و دامنه NS تونل DNSTT الزامی است.');
    }
    const socksPort = await findFreeLocalPort();
    const args = [];
    if (dohUrl) {
      args.push('-doh', String(dohUrl).trim());
    } else {
      args.push('-udp', String(resolver || '1.1.1.1:53').trim());
    }
    args.push('-pubkey', String(pubkey).trim(), String(domain).trim(), `127.0.0.1:${socksPort}`);
    const child = spawn(bin, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    this.dnstt = { status: 'running', socksPort, pid: child.pid || null, error: null, child };
    child.once('exit', (code) => {
      this.dnstt = { status: code === 0 ? 'stopped' : 'error', socksPort: null, pid: null, error: code ? `Exited ${code}` : null, child: null };
      this.emit('state', this.statusInfo());
    });
    this.emit('state', this.statusInfo());
    return this.statusInfo().dnstt;
  }

  async startI2p({ socksPort = null } = {}) {
    if (this.i2p.status === 'running') return this.statusInfo().i2p;
    const port = Number(socksPort) || 4447;
    const probe = await quickTcpProbe('127.0.0.1', port, 450);
    if (probe.ok) {
      this.i2p = { status: 'running', socksPort: port, pid: null, error: null, child: null };
      this.emit('state', this.statusInfo());
      return this.statusInfo().i2p;
    }
    const bin = this.i2pBin();
    if (!bin) {
      throw new Error('روتر I2P/i2pd نصب یا در حال اجرا نیست. باینری i2pd را در resources/bin بگذارید یا برنامه I2Pd را روشن کنید.');
    }
    const freePort = await findFreeLocalPort();
    const workDir = ensureDir(path.join(this.dataDir, 'i2p'));
    const child = spawn(bin, [`--datadir=${workDir}`, '--socksproxy.enabled=true', '--socksproxy.address=127.0.0.1', `--socksproxy.port=${freePort}`], {
      cwd: workDir,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    this.i2p = { status: 'running', socksPort: freePort, pid: child.pid || null, error: null, child };
    child.once('exit', (code) => {
      this.i2p = { status: code === 0 ? 'stopped' : 'error', socksPort: null, pid: null, error: code ? `Exited ${code}` : null, child: null };
      this.emit('state', this.statusInfo());
    });
    this.emit('state', this.statusInfo());
    return this.statusInfo().i2p;
  }

  async startIcmpTunnel({ server = '', password = '' } = {}) {
    if (this.icmp.status === 'running') return this.statusInfo().icmp;
    const bin = this.icmpBin();
    if (!bin) {
      throw new Error('باینری ICMP Tunnel (ptunnel-ng / hans) نصب نیست. فایل اجرایی را در resources/bin قرار دهید.');
    }
    if (!server) throw new Error('آدرس سرور تونل ICMP الزامی است.');
    const socksPort = await findFreeLocalPort();
    const args = ['-p', String(server).trim(), `-l${socksPort}`, '-s', '-d5'];
    if (password) args.push('-x', String(password));
    const child = spawn(bin, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    this.icmp = { status: 'running', socksPort, pid: child.pid || null, error: null, child };
    child.once('exit', (code) => {
      this.icmp = { status: code === 0 ? 'stopped' : 'error', socksPort: null, pid: null, error: code ? `Exited ${code}` : null, child: null };
      this.emit('state', this.statusInfo());
    });
    this.emit('state', this.statusInfo());
    return this.statusInfo().icmp;
  }

  async startVolunteerRelay({ method = 'cloudflared', localPort = 2080 } = {}) {
    if (this.relay.status === 'running') return this.statusInfo().relay;
    const m = method === 'bore' ? 'bore' : 'cloudflared';
    const bin = m === 'bore' ? this.boreBin() : this.cloudflaredBin();
    if (!bin) {
      throw new Error(`باینری ${m} نصب نیست. برای تبدیل سیستم به میزبان موقت رایگان، فایل اجرایی ${m} را در مسیر resources/bin یا PATH قرار دهید.`);
    }
    const targetPort = Number(localPort) || 2080;
    const args = m === 'bore'
      ? ['local', String(targetPort), '--to', 'bore.pub']
      : ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${targetPort}`];
    const child = spawn(bin, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    this.relay = { status: 'starting', method: m, publicUrl: null, localPort: targetPort, pid: child.pid || null, error: null, child };

    const parseOutput = (chunk) => {
      const txt = chunk.toString('utf8');
      const cfMatch = txt.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
      const boreMatch = txt.match(/bore\.pub:(\d+)/i);
      if (cfMatch) {
        this.relay.publicUrl = cfMatch[0];
        this.relay.status = 'running';
        this.emit('state', this.statusInfo());
      } else if (boreMatch) {
        this.relay.publicUrl = boreMatch[0];
        this.relay.status = 'running';
        this.emit('state', this.statusInfo());
      }
    };
    if (child.stdout) child.stdout.on('data', parseOutput);
    if (child.stderr) child.stderr.on('data', parseOutput);
    child.once('exit', (code) => {
      this.relay = { status: 'stopped', method: null, publicUrl: null, localPort: null, pid: null, error: code ? `Exited ${code}` : null, child: null };
      this.emit('state', this.statusInfo());
    });
    await new Promise((resolve) => {
      const t = setTimeout(resolve, 1000);
      if (t.unref) t.unref();
    });
    if (this.relay.status === 'starting') this.relay.status = 'running';
    this.emit('state', this.statusInfo());
    return this.statusInfo().relay;
  }

  async stopSidecar(kind) {
    const slot = ['dnstt', 'i2p', 'icmp', 'relay'].includes(kind) ? this[kind] : this.psiphon;
    const child = slot.child;
    if (child && child.exitCode === null) {
      try { child.kill('SIGTERM'); } catch {}
      await new Promise((r) => setTimeout(r, 200));
      try { if (child.exitCode === null) child.kill('SIGKILL'); } catch {}
    }
    if (kind === 'relay') {
      this.relay = { status: 'stopped', method: null, publicUrl: null, localPort: null, pid: null, error: null, child: null };
    } else if (['dnstt', 'i2p', 'icmp'].includes(kind)) {
      this[kind] = { status: 'stopped', socksPort: null, pid: null, error: null, child: null };
    } else {
      this.psiphon = { status: 'stopped', socksPort: null, pid: null, error: null, child: null };
    }
    this.emit('state', this.statusInfo());
  }

  async stopAll() {
    await Promise.all([
      this.stopSidecar('psiphon'),
      this.stopSidecar('dnstt'),
      this.stopSidecar('i2p'),
      this.stopSidecar('icmp'),
      this.stopSidecar('relay'),
    ]);
  }
}

/* -------------------------------------------------------------------------- */
/* 4. One-Click Magic Free Connect Orchestrator (Beginner Zero-Config Flow)   */
/* -------------------------------------------------------------------------- */

async function runMagicFreeConnect({
  store,
  engine = null,
  tor = null,
  harvestFn = harvestFreeConfigs,
  registerWarpFn = registerWarp,
  scanWarpFn = scanWarpEndpoints,
  probeFn = quickTcpProbe,
  connectEngine = true,
} = {}) {
  const st = store.get();
  const steps = [];
  let chosenTarget = null;
  let method = 'existing';

  // Ensure beginner-friendly anti-censorship protection defaults are active
  st.settings.fragmentEnabled = true;
  if (!st.settings.fragmentFallbackDelay) st.settings.fragmentFallbackDelay = '200ms';
  st.settings.dnsLeakProtection = true;
  st.settings.autoFailover = true;
  st.settings.microFailover = true;

  // Step 1: check existing non-quarantined nodes
  const existingHealthy = (st.nodes || []).filter((n) => !n.quarantine);
  if (existingHealthy.length) {
    const checked = await Promise.all(existingHealthy.slice(0, 8).map(async (n) => {
      const r = await probeFn(n.host, n.port, 1600).catch(() => ({ ok: false, ms: null }));
      return { node: n, ok: Boolean(r && r.ok), ms: r ? r.ms : null };
    }));
    const reachable = checked.filter((x) => x.ok).sort((a, b) => (a.ms || 9999) - (b.ms || 9999));
    if (reachable.length) {
      chosenTarget = reachable[0].node.id;
      method = 'existing-node';
      steps.push(`سرور سالم موجود انتخاب شد: ${reachable[0].node.name} (${reachable[0].ms}ms)`);
    }
  }

  // Step 2: if no reachable node, try harvesting free community nodes AND setting up WARP in parallel
  let harvestedCount = 0;
  let warpReady = Boolean(st.settings.warp && st.settings.warp.registered && st.settings.warp.privateKey);
  if (!chosenTarget) {
    const [harvestRes, warpRes] = await Promise.all([
      harvestFn(store, { limit: 8 }).catch((e) => ({ added: 0, nodes: [], error: e.message })),
      (async () => {
        if (warpReady) {
          st.settings.warp.enabled = true;
          return { ok: true, already: true };
        }
        try {
          const eps = await scanWarpFn().catch(() => []);
          const bestEp = eps.find((e) => e.ok) || eps[0];
          const w = await registerWarpFn({
            endpoint: bestEp ? bestEp.host : undefined,
            port: bestEp ? bestEp.port : undefined,
          });
          st.settings.warp = { ...st.settings.warp, ...w, enabled: true };
          return { ok: true, freshlyRegistered: true };
        } catch (err) {
          return { ok: false, error: err.message };
        }
      })(),
    ]);

    harvestedCount = (harvestRes && harvestRes.added) || 0;
    if (harvestedCount > 0 && harvestRes.nodes && harvestRes.nodes[0]) {
      chosenTarget = harvestRes.nodes[0].id;
      method = 'free-pool';
      steps.push(`${harvestedCount} سرور رایگان سالم یافت و انتخاب شد`);
    }
    if (warpRes && warpRes.ok) {
      warpReady = true;
      steps.push('Cloudflare WARP رایگان با موفقیت آماده و فعال شد');
      if (!chosenTarget) {
        chosenTarget = 'warp';
        method = 'warp';
      }
    }
  }

  // Step 3: fallback to Tor if available
  if (!chosenTarget && tor && tor.status === 'running') {
    chosenTarget = 'tor';
    method = 'tor';
    steps.push('شبکه Tor داخلی به‌عنوان مسیر آزاد انتخاب شد');
  }

  if (!chosenTarget) {
    store.save();
    throw new Error('متاسفانه در شبکه فعلی مسیر رایگان فوری پاسخ نداد؛ می‌توانید یک بار دیگر تلاش کنید یا کد Cloudflare Worker بسازید.');
  }

  st.selected = chosenTarget;
  store.addEvent('magic-free', `اتصال رایگان هوشمند (${method}) آماده شد`, { ok: true });
  store.save();

  let engineWarning = null;
  if (connectEngine && engine) {
    try {
      if (engine.status === 'running') {
        await engine.restart(store.get());
      } else {
        await engine.start(store.get());
      }
    } catch (err) {
      engineWarning = err.userMessage || err.message;
    }
  }

  return {
    ok: true,
    method,
    selected: chosenTarget,
    harvestedCount,
    warpReady,
    steps,
    engineWarning,
  };
}

module.exports = {
  PUBLIC_FREE_FEEDS,
  TOR_BRIDGE_PRESETS,
  quickTcpProbe,
  harvestFreeConfigs,
  generateCloudflareWorkerBundle,
  generateCloudServerlessBundle,
  parseVpnGateCsv,
  fetchVpnGateRelays,
  FreeSidecarManager,
  runMagicFreeConnect,
};
