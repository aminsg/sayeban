'use strict';

const crypto = require('crypto');
const https = require('https');
const net = require('net');

const CF_DEFAULT_PUBKEY = 'bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=';
const CF_DEFAULT_ENDPOINT = 'engage.cloudflareclient.com';
const CF_DEFAULT_PORT = 2408;

const WARP_ENDPOINTS = [
  { host: 'engage.cloudflareclient.com', port: 2408 },
  { host: '162.159.192.1', port: 2408 },
  { host: '162.159.193.1', port: 2408 },
  { host: '162.159.195.1', port: 2408 },
  { host: '188.114.96.1', port: 2408 },
  { host: '188.114.97.1', port: 2408 },
  { host: '188.114.98.1', port: 2408 },
  { host: '188.114.99.1', port: 2408 },
  { host: '162.159.192.1', port: 500 },
  { host: '162.159.193.1', port: 1701 },
  { host: '188.114.96.1', port: 4500 },
  { host: '188.114.97.1', port: 894 },
];

/**
 * Generates an X25519 keypair in standard WireGuard 32-byte base64 format
 * using Node.js built-in crypto without external binaries.
 */
function generateWireGuardKeypair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('x25519', {
    publicKeyEncoding: { type: 'spki', format: 'der' },
    privateKeyEncoding: { type: 'pkcs8', format: 'der' },
  });
  // Standard X25519 SPKI DER is 44 bytes (last 32 bytes are raw public key)
  // Standard X25519 PKCS8 DER is 48 bytes (last 32 bytes are raw private key)
  const rawPub = publicKey.subarray(publicKey.length - 32);
  const rawPriv = privateKey.subarray(privateKey.length - 32);
  return {
    privateKey: rawPriv.toString('base64'),
    publicKey: rawPub.toString('base64'),
  };
}

function decodeReserved(clientIdBase64) {
  if (!clientIdBase64) return [];
  try {
    const buf = Buffer.from(String(clientIdBase64), 'base64');
    if (buf.length >= 3) return [buf[0], buf[1], buf[2]];
  } catch {}
  return [];
}

function cfRequest(method, pathname, body, token = '') {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const headers = {
      'User-Agent': 'okhttp/3.12.1',
      'CF-Client-Version': 'a-6.10-2158',
      'Content-Type': 'application/json; charset=UTF-8',
      Accept: 'application/json',
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (payload) headers['Content-Length'] = Buffer.byteLength(payload);
    const req = https.request({
      hostname: 'api.cloudflareclient.com',
      port: 443,
      path: pathname,
      method,
      headers,
      timeout: 15000,
    }, (res) => {
      let raw = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { raw += c; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(raw); } catch {}
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(json || {});
        } else {
          const msg = (json && json.errors && json.errors[0] && json.errors[0].message) || `Cloudflare API HTTP ${res.statusCode}`;
          reject(new Error(msg));
        }
      });
    });
    req.on('timeout', () => req.destroy(new Error('Cloudflare WARP API timeout')));
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function registerWarp({ licenseKey = '', endpoint = CF_DEFAULT_ENDPOINT, port = CF_DEFAULT_PORT } = {}) {
  const keys = generateWireGuardKeypair();
  const installId = crypto.randomBytes(11).toString('hex');
  const tos = new Date().toISOString();
  const regPayload = {
    key: keys.publicKey,
    install_id: installId,
    fcm_token: `${installId}:APA91b${crypto.randomBytes(32).toString('hex')}`,
    tos,
    model: 'PC',
    serial_number: installId,
    locale: 'en_US',
  };
  let data = await cfRequest('POST', '/v0a2158/reg', regPayload);
  const accountId = data.id || '';
  const token = data.token || '';
  let warpPlus = false;

  if (licenseKey && accountId && token) {
    try {
      await cfRequest('PUT', `/v0a2158/reg/${encodeURIComponent(accountId)}/account`, { license: String(licenseKey).trim() }, token);
      const updated = await cfRequest('GET', `/v0a2158/reg/${encodeURIComponent(accountId)}`, null, token);
      if (updated) {
        data = updated;
        warpPlus = Boolean(updated.account && updated.account.warp_plus);
      }
    } catch (err) {
      // License upgrade error should be surfaced if user explicitly provided a license
      throw new Error(`ثبت حساب انجام شد اما کلید WARP+ معتبر نبود: ${err.message}`);
    }
  }

  const iface = (data.config && data.config.interface) || {};
  const addrs = iface.addresses || {};
  const peer = (data.config && Array.isArray(data.config.peers) && data.config.peers[0]) || {};
  const epHost = endpoint || (peer.endpoint && peer.endpoint.host ? String(peer.endpoint.host).split(':')[0] : CF_DEFAULT_ENDPOINT);
  const epPort = Number(port) || CF_DEFAULT_PORT;
  const reserved = decodeReserved(data.config && data.config.client_id);

  return {
    registered: true,
    accountId,
    privateKey: keys.privateKey,
    publicKey: keys.publicKey,
    peerPublicKey: peer.public_key || CF_DEFAULT_PUBKEY,
    endpoint: epHost,
    port: epPort,
    addressV4: addrs.v4 ? `${addrs.v4}/32` : '172.16.0.2/32',
    addressV6: addrs.v6 ? `${addrs.v6}/128` : '',
    reserved,
    mtu: 1280,
    licenseKey: String(licenseKey || '').trim(),
    warpPlus,
  };
}

function buildWarpOutbound(warp, tag = 'warp') {
  if (!warp || !warp.privateKey || !warp.peerPublicKey) return null;
  const localAddr = [warp.addressV4 || '172.16.0.2/32'];
  if (warp.addressV6) localAddr.push(warp.addressV6);
  const out = {
    type: 'wireguard',
    tag,
    server: warp.endpoint || CF_DEFAULT_ENDPOINT,
    server_port: Number(warp.port) || CF_DEFAULT_PORT,
    local_address: localAddr,
    private_key: warp.privateKey,
    peer_public_key: warp.peerPublicKey,
    mtu: Number(warp.mtu) || 1280,
  };
  if (Array.isArray(warp.reserved) && warp.reserved.length === 3) {
    out.reserved = warp.reserved;
  }
  return out;
}

function buildWarpShareLink(warp, name = 'Cloudflare WARP') {
  const host = warp.endpoint || CF_DEFAULT_ENDPOINT;
  const port = Number(warp.port) || CF_DEFAULT_PORT;
  const params = new URLSearchParams();
  params.set('publickey', warp.peerPublicKey || CF_DEFAULT_PUBKEY);
  const addrs = [warp.addressV4 || '172.16.0.2/32'];
  if (warp.addressV6) addrs.push(warp.addressV6);
  params.set('address', addrs.join(','));
  if (warp.mtu) params.set('mtu', String(warp.mtu));
  if (Array.isArray(warp.reserved) && warp.reserved.length === 3) {
    params.set('reserved', warp.reserved.join(','));
  }
  return `wireguard://${encodeURIComponent(warp.privateKey)}@${host}:${port}?${params.toString()}#${encodeURIComponent(name)}`;
}

function tcpProbe(host, port, timeoutMs = 2200) {
  return new Promise((resolve) => {
    const started = Date.now();
    const s = new net.Socket();
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      try { s.destroy(); } catch {}
      resolve({ host, port, ok, ms: ok ? Date.now() - started : null });
    };
    s.setTimeout(timeoutMs);
    s.once('connect', () => finish(true));
    s.once('timeout', () => finish(false));
    s.once('error', () => finish(false));
    try {
      // Probe port 443/80 or target port to check reachability/RTT to Cloudflare Anycast edge
      s.connect(Number(port) === 2408 ? 443 : Number(port), host);
    } catch {
      finish(false);
    }
  });
}

const CLOUDFLARE_CDN_IPS = [
  '104.16.132.229',
  '104.16.133.229',
  '104.17.147.22',
  '104.17.148.22',
  '104.18.2.161',
  '104.18.3.161',
  '104.19.240.1',
  '104.21.16.1',
  '172.64.155.10',
  '172.67.180.50',
  '162.159.135.42',
  '162.159.136.42',
];

async function scanWarpEndpoints() {
  const probes = await Promise.all(WARP_ENDPOINTS.map(async (ep) => {
    const r = await tcpProbe(ep.host, ep.port, 2000);
    return { host: ep.host, port: ep.port, ok: r.ok, ms: r.ms };
  }));
  probes.sort((a, b) => {
    if (a.ok !== b.ok) return a.ok ? -1 : 1;
    return (a.ms || 99999) - (b.ms || 99999);
  });
  return probes;
}

async function scanCleanCloudflareIps({ port = 443, hosts = CLOUDFLARE_CDN_IPS } = {}) {
  const p = Number(port) || 443;
  const list = Array.isArray(hosts) && hosts.length ? hosts : CLOUDFLARE_CDN_IPS;
  const probes = await Promise.all(list.map(async (host) => {
    const r = await tcpProbe(host, p, 2200);
    return { host, port: p, ok: r.ok, ms: r.ms };
  }));
  probes.sort((a, b) => {
    if (a.ok !== b.ok) return a.ok ? -1 : 1;
    return (a.ms || 99999) - (b.ms || 99999);
  });
  return probes;
}

function defaultAmneziaParams(overrides = {}) {
  return {
    jc: Number(overrides.jc) || 4,
    jmin: Number(overrides.jmin) || 40,
    jmax: Number(overrides.jmax) || 70,
    s1: Number(overrides.s1) || 0,
    s2: Number(overrides.s2) || 0,
    h1: Number(overrides.h1) || 1,
    h2: Number(overrides.h2) || 2,
    h3: Number(overrides.h3) || 3,
    h4: Number(overrides.h4) || 4,
  };
}

function buildAmneziaWgConfig(warp, opts = {}) {
  if (!warp || !warp.privateKey) throw new Error('ابتدا کلید WARP یا WireGuard را بسازید');
  const awg = defaultAmneziaParams(opts);
  const addresses = [warp.addressV4 || '172.16.0.2/32'];
  if (warp.addressV6) addresses.push(warp.addressV6);
  const endpointHost = warp.endpoint || CF_DEFAULT_ENDPOINT;
  const endpointPort = Number(warp.port) || 500;
  return [
    '[Interface]',
    `PrivateKey = ${warp.privateKey}`,
    `Address = ${addresses.join(', ')}`,
    'DNS = 1.1.1.1, 1.0.0.1',
    `MTU = ${Number(warp.mtu) || 1280}`,
    `Jc = ${awg.jc}`,
    `Jmin = ${awg.jmin}`,
    `Jmax = ${awg.jmax}`,
    `S1 = ${awg.s1}`,
    `S2 = ${awg.s2}`,
    `H1 = ${awg.h1}`,
    `H2 = ${awg.h2}`,
    `H3 = ${awg.h3}`,
    `H4 = ${awg.h4}`,
    '',
    '[Peer]',
    `PublicKey = ${warp.peerPublicKey || CF_DEFAULT_PUBKEY}`,
    'AllowedIPs = 0.0.0.0/0, ::/0',
    `Endpoint = ${endpointHost}:${endpointPort}`,
    'PersistentKeepalive = 25',
  ].join('\n');
}

function buildWarpInWarpOutbounds(outerWarp, warpInWarp) {
  const outer = buildWarpOutbound(outerWarp, 'warp');
  if (!outer || !warpInWarp || !warpInWarp.innerPrivateKey || !warpInWarp.innerPeerPublicKey) return null;
  const inner = buildWarpOutbound({
    privateKey: warpInWarp.innerPrivateKey,
    peerPublicKey: warpInWarp.innerPeerPublicKey,
    endpoint: warpInWarp.innerEndpoint || CF_DEFAULT_ENDPOINT,
    port: Number(warpInWarp.innerPort) || 500,
    addressV4: warpInWarp.innerAddressV4 || '172.16.0.2/32',
    addressV6: warpInWarp.innerAddressV6 || '',
    reserved: warpInWarp.innerReserved || [],
    mtu: Number(warpInWarp.innerMtu) || 1200,
  }, 'warp2');
  if (!inner) return null;
  inner.detour = 'warp';
  return { outer, inner };
}

module.exports = {
  CF_DEFAULT_PUBKEY,
  CF_DEFAULT_ENDPOINT,
  CF_DEFAULT_PORT,
  WARP_ENDPOINTS,
  CLOUDFLARE_CDN_IPS,
  generateWireGuardKeypair,
  registerWarp,
  buildWarpOutbound,
  buildWarpInWarpOutbounds,
  buildWarpShareLink,
  defaultAmneziaParams,
  buildAmneziaWgConfig,
  scanWarpEndpoints,
  scanCleanCloudflareIps,
};
