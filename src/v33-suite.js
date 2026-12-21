'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/* -------------------------------------------------------------------------- */
/* 1. WireGuard / AmneziaWG (.conf INI) Parser, Exporter & DPI Presets        */
/* -------------------------------------------------------------------------- */

const AMNEZIA_PRESETS = [
  {
    id: 'balanced',
    labelFa: 'متعادل (پیشنهادی)',
    labelEn: 'Balanced (Recommended)',
    Jc: 4, Jmin: 40, Jmax: 70, S1: 30, S2: 60,
    H1: 11223344, H2: 22334455, H3: 33445566, H4: 44556677,
  },
  {
    id: 'iran-dpi',
    labelFa: 'ضد DPI سنگین (ایران)',
    labelEn: 'Heavy Anti-DPI',
    Jc: 6, Jmin: 50, Jmax: 120, S1: 48, S2: 96,
    H1: 1842910421, H2: 917362041, H3: 1528394012, H4: 618293045,
  },
  {
    id: 'mobile-lite',
    labelFa: 'سبک (موبایل و پینگ پایین)',
    labelEn: 'Mobile Lite (Low Latency)',
    Jc: 3, Jmin: 20, Jmax: 50, S1: 18, S2: 32,
    H1: 10020030, H2: 20030040, H3: 30040050, H4: 40050060,
  },
];

function splitEndpoint(endpoint) {
  const raw = String(endpoint || '').trim();
  if (!raw) return { host: '', port: 51820 };
  if (raw.startsWith('[')) {
    const idx = raw.lastIndexOf(']:');
    if (idx > 0) {
      return { host: raw.slice(1, idx).trim(), port: Number(raw.slice(idx + 2)) || 51820 };
    }
    return { host: raw.replace(/^\[|\]$/g, '').trim(), port: 51820 };
  }
  const idx = raw.lastIndexOf(':');
  if (idx > 0) {
    return { host: raw.slice(0, idx).trim(), port: Number(raw.slice(idx + 1)) || 51820 };
  }
  return { host: raw, port: 51820 };
}

function buildWireGuardShareLink(node) {
  const ob = (node && node.outbound) || {};
  const host = String(node.host || ob.server || '').trim();
  const port = Number(node.port || ob.server_port || 51820);
  const amz = (node && node.amnezia) || (ob && ob.amnezia) || null;
  const scheme = amz && Object.keys(amz).length ? 'awg' : 'wireguard';
  const params = new URLSearchParams();
  if (ob.peer_public_key) params.set('publickey', ob.peer_public_key);
  if (ob.pre_shared_key) params.set('presharedkey', ob.pre_shared_key);
  if (Array.isArray(ob.local_address) && ob.local_address.length) params.set('address', ob.local_address.join(','));
  if (ob.mtu) params.set('mtu', String(ob.mtu));
  if (Array.isArray(ob.reserved) && ob.reserved.length === 3) params.set('reserved', ob.reserved.join(','));
  if (amz && typeof amz === 'object') {
    for (const k of ['Jc', 'Jmin', 'Jmax', 'S1', 'S2', 'H1', 'H2', 'H3', 'H4']) {
      if (amz[k] != null && amz[k] !== '') params.set(k.toLowerCase(), String(amz[k]));
    }
  }
  const hostPart = host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;
  const frag = encodeURIComponent(String(node.name || 'WireGuard'));
  return `${scheme}://${encodeURIComponent(String(ob.private_key || ''))}@${hostPart}:${port}?${params.toString()}#${frag}`;
}

function parseWireGuardConf(text, nameHint = '') {
  const src = String(text || '').replace(/^\uFEFF/, '');
  if (!/\[Interface\]/i.test(src) || !/\[Peer\]/i.test(src)) {
    return { nodes: [], errors: ['ساختار فایل WireGuard ([Interface] / [Peer]) پیدا نشد'] };
  }
  let section = '';
  const iface = {};
  const peers = [];
  let curPeer = null;

  for (const rawLine of src.split(/\r?\n/)) {
    const line = rawLine.replace(/[#;].*$/, '').trim();
    if (!line) continue;
    const secMatch = line.match(/^\[([A-Za-z0-9_]+)\]$/);
    if (secMatch) {
      section = secMatch[1].toLowerCase();
      if (section === 'peer') {
        curPeer = {};
        peers.push(curPeer);
      }
      continue;
    }
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim().toLowerCase();
    const val = line.slice(eq + 1).trim();
    if (section === 'interface') {
      iface[key] = val;
    } else if (section === 'peer' && curPeer) {
      curPeer[key] = val;
    }
  }

  const privateKey = iface.privatekey || '';
  if (!privateKey) {
    return { nodes: [], errors: ['کلید PrivateKey در بخش [Interface] وارد نشده است'] };
  }
  const addresses = String(iface.address || '172.16.0.2/32')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  const mtu = iface.mtu ? Math.max(576, Math.min(9000, Number(iface.mtu) || 1280)) : 1280;
  const dns = String(iface.dns || '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

  const amnezia = {};
  for (const k of ['jc', 'jmin', 'jmax', 's1', 's2', 'h1', 'h2', 'h3', 'h4']) {
    if (iface[k] !== undefined && iface[k] !== '') {
      const n = Number(iface[k]);
      if (Number.isFinite(n)) amnezia[k.charAt(0).toUpperCase() + k.slice(1)] = n;
    }
  }
  const hasAwg = Object.keys(amnezia).length > 0;

  const nodes = [];
  const errors = [];
  peers.forEach((p, idx) => {
    const pubKey = p.publickey || '';
    const ep = splitEndpoint(p.endpoint || '');
    if (!pubKey || !ep.host) {
      errors.push(`Peer #${idx + 1} فاقد PublicKey یا Endpoint معتبر است`);
      return;
    }
    const baseName = String(nameHint || '').trim() || (hasAwg ? `AmneziaWG ${ep.host}` : `WireGuard ${ep.host}`);
    const name = peers.length > 1 ? `${baseName} #${idx + 1}` : baseName;
    const outbound = {
      type: 'wireguard',
      server: ep.host,
      server_port: ep.port,
      local_address: addresses,
      private_key: privateKey,
      peer_public_key: pubKey,
      mtu,
    };
    if (p.presharedkey) outbound.pre_shared_key = p.presharedkey;
    if (hasAwg) outbound.amnezia = amnezia;
    const allowedIps = String(p.allowedips || '0.0.0.0/0, ::/0')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
    const keepalive = p.persistentkeepalive ? Number(p.persistentkeepalive) || 25 : 25;
    const node = {
      protocol: 'wireguard',
      name,
      host: ep.host,
      port: ep.port,
      outbound,
      ...(dns.length ? { wgDns: dns } : {}),
      wgAllowedIps: allowedIps,
      wgKeepalive: keepalive,
      ...(hasAwg ? { amnezia } : {}),
    };
    node.raw = buildWireGuardShareLink(node);
    nodes.push(node);
  });

  if (!nodes.length && !errors.length) {
    errors.push('هیچ Peer معتبری در فایل WireGuard پیدا نشد');
  }
  return { nodes, errors };
}

function exportNodeToWireGuardConf(node, options = {}) {
  const ob = (node && node.outbound) || {};
  if (!node || (node.protocol !== 'wireguard' && ob.type !== 'wireguard')) {
    throw new Error('این سرور یک کانفیگ WireGuard / AmneziaWG نیست');
  }
  const host = String(node.host || ob.server || '').trim();
  const port = Number(node.port || ob.server_port || 51820);
  const endpoint = host.includes(':') && !host.startsWith('[') ? `[${host}]:${port}` : `${host}:${port}`;
  const addrs = Array.isArray(ob.local_address) && ob.local_address.length
    ? ob.local_address.join(', ')
    : '172.16.0.2/32';
  const dns = Array.isArray(options.dns || node.wgDns) && (options.dns || node.wgDns).length
    ? (options.dns || node.wgDns).join(', ')
    : '1.1.1.1, 8.8.8.8';
  const mtu = Number(options.mtu || ob.mtu || 1280);
  const allowed = Array.isArray(options.allowedIps || node.wgAllowedIps) && (options.allowedIps || node.wgAllowedIps).length
    ? (options.allowedIps || node.wgAllowedIps).join(', ')
    : '0.0.0.0/0, ::/0';
  const keepalive = Number(options.keepalive || node.wgKeepalive || 25);
  const amz = options.amnezia || node.amnezia || ob.amnezia || null;

  const lines = [
    `# Exported by Sayeban — ${String(node.name || 'WireGuard').replace(/[\r\n]+/g, ' ')}`,
    '[Interface]',
    `PrivateKey = ${ob.private_key || ''}`,
    `Address = ${addrs}`,
    `DNS = ${dns}`,
    `MTU = ${mtu}`,
  ];
  if (amz && typeof amz === 'object') {
    for (const k of ['Jc', 'Jmin', 'Jmax', 'S1', 'S2', 'H1', 'H2', 'H3', 'H4']) {
      if (amz[k] != null && amz[k] !== '') lines.push(`${k} = ${amz[k]}`);
    }
  }
  lines.push('', '[Peer]', `PublicKey = ${ob.peer_public_key || ''}`);
  if (ob.pre_shared_key) lines.push(`PresharedKey = ${ob.pre_shared_key}`);
  lines.push(
    `Endpoint = ${endpoint}`,
    `AllowedIPs = ${allowed}`,
    `PersistentKeepalive = ${keepalive}`,
    '',
  );
  return lines.join('\n');
}

/* -------------------------------------------------------------------------- */
/* 2. Extended Anti-Censorship Cores (4 New Cores -> 9 Total)                 */
/* -------------------------------------------------------------------------- */

const EXTENDED_CORES = [
  {
    id: 'amneziawg',
    name: 'AmneziaWG-go',
    roleFa: 'وایرگارد ضدDPI واقعی (پدینگ و هدر تصادفی)',
    roleEn: 'Obfuscated WireGuard (junk packets & custom headers)',
    configFormat: 'ini',
    repo: 'amnezia-vpn/amneziawg-go',
    protocols: ['wireguard'],
    needsAdminForTun: true,
  },
  {
    id: 'naiveproxy',
    name: 'NaïveProxy',
    roleFa: 'تونل هم‌شکل کامل مرورگر Chrome (مقاوم‌ترین در برابر DPI)',
    roleEn: 'Chromium network-stack HTTPS tunneling (DPI-resistant)',
    configFormat: 'json',
    repo: 'klzgrad/naiveproxy',
    protocols: ['https', 'http', 'socks'],
    needsAdminForTun: false,
  },
  {
    id: 'wireproxy',
    name: 'WireProxy',
    roleFa: 'اجرای WireGuard فقط روی SOCKS5/HTTP بدون نیاز به ادمین',
    roleEn: 'Userspace WireGuard exposed as local SOCKS5/HTTP',
    configFormat: 'ini',
    repo: 'windtf/wireproxy',
    protocols: ['wireguard'],
    needsAdminForTun: false,
  },
  {
    id: 'juicity',
    name: 'Juicity',
    roleFa: 'پروتکل سبک و سریع QUIC ضدسانسور',
    roleEn: 'Lightweight QUIC anti-censorship client',
    configFormat: 'json',
    repo: 'juicity/juicity',
    protocols: ['juicity', 'quic', 'tuic'],
    needsAdminForTun: false,
  },
];

function buildAmneziaWgConf(node, options = {}) {
  const base = exportNodeToWireGuardConf(node, {
    ...options,
    amnezia: options.amnezia || (node && node.amnezia) || (node && node.outbound && node.outbound.amnezia) || AMNEZIA_PRESETS[0],
  });
  return base;
}

function buildWireProxyConf(node, { socksPort = 10808, httpPort = 10809 } = {}) {
  const wgIni = exportNodeToWireGuardConf(node);
  return `${wgIni}[Socks5]\nBindAddress = 127.0.0.1:${Number(socksPort) || 10808}\n\n[http]\nBindAddress = 127.0.0.1:${Number(httpPort) || 10809}\n`;
}

function buildNaiveProxyConfigJson(node, { localPort = 10808 } = {}) {
  const ob = (node && node.outbound) || {};
  const host = String(node.host || ob.server || 'example.com').trim();
  const port = Number(node.port || ob.server_port || 443);
  const user = encodeURIComponent(String(ob.username || ob.user || 'user'));
  const pass = encodeURIComponent(String(ob.password || ob.pass || 'pass'));
  const scheme = ob.protocol === 'quic' ? 'quic' : 'https';
  return {
    listen: `socks://127.0.0.1:${Number(localPort) || 10808}`,
    proxy: `${scheme}://${user}:${pass}@${host}:${port}`,
    'log-level': 'warning',
  };
}

function buildJuicityConfigJson(node, { localPort = 10808 } = {}) {
  const ob = (node && node.outbound) || {};
  const host = String(node.host || ob.server || 'example.com').trim();
  const port = Number(node.port || ob.server_port || 443);
  return {
    listen: `127.0.0.1:${Number(localPort) || 10808}`,
    server: `${host}:${port}`,
    uuid: ob.uuid || '00000000-0000-0000-0000-000000000000',
    password: ob.password || '',
    sni: (ob.tls && ob.tls.server_name) || host,
    allow_insecure: Boolean(ob.tls && ob.tls.insecure),
    congestion_control: ob.congestion_control || 'bbr',
    log_level: 'info',
  };
}

function buildExtendedCoreDownloadSpec(coreId, platform = process.platform, arch = process.arch) {
  const raw = String(coreId || '').toLowerCase();
  const id = raw === 'naive' ? 'naiveproxy' : raw;
  const ext = platform === 'win32' ? '.exe' : '';
  const amzRepo = platform === 'win32' ? 'amnezia-vpn/amneziawg-windows-client' : 'amnezia-vpn/amneziawg-go';
  const specs = {
    amneziawg: {
      id: 'amneziawg',
      repo: amzRepo,
      binName: `amneziawg-go${ext}`,
      releasesUrl: `https://github.com/${amzRepo}/releases/latest`,
      assetHint: `${platform}-${arch}`,
      isArchive: platform !== 'win32',
      windowsInstallerOnly: platform === 'win32',
    },
    naiveproxy: {
      id: 'naiveproxy',
      repo: 'klzgrad/naiveproxy',
      binName: `naive${ext}`,
      releasesUrl: 'https://github.com/klzgrad/naiveproxy/releases/latest',
      assetHint: `${platform}-${arch}`,
      isArchive: true,
    },
    slipstream: {
      id: 'slipstream',
      repo: 'Mygod/slipstream-rust',
      binName: `slipstream-client${ext}`,
      releasesUrl: 'https://github.com/Mygod/slipstream-rust/releases/latest',
      assetHint: `${platform}-${arch}`,
      isArchive: true,
    },
    wireproxy: {
      id: 'wireproxy',
      repo: 'windtf/wireproxy',
      binName: `wireproxy${ext}`,
      releasesUrl: 'https://github.com/windtf/wireproxy/releases/latest',
      assetHint: `${platform}-${arch}`,
      isArchive: true,
    },
    juicity: {
      id: 'juicity',
      repo: 'juicity/juicity',
      binName: `juicity-client${ext}`,
      releasesUrl: 'https://github.com/juicity/juicity/releases/latest',
      assetHint: `${platform}-${arch}`,
      isArchive: true,
    },
  };
  return specs[id] || null;
}

function probeExtendedCoreInstalled(coreId, resourcesDirPath, platform = process.platform) {
  if (!resourcesDirPath) return { installed: false, binaryPath: '' };
  const ext = platform === 'win32' ? '.exe' : '';
  const names = {
    amneziawg: `amneziawg-go${ext}`,
    naiveproxy: `naive${ext}`,
    naive: `naive${ext}`,
    slipstream: `slipstream-client${ext}`,
    wireproxy: `wireproxy${ext}`,
    juicity: `juicity-client${ext}`,
  };
  const fname = names[coreId];
  if (!fname) return { installed: false, binaryPath: '' };
  const pKey = `${platform}-${process.arch}`;
  const candidates = [
    path.join(resourcesDirPath, 'bin', pKey, fname),
    path.join(resourcesDirPath, 'bin', fname),
    path.join(resourcesDirPath, fname),
    path.join(resourcesDirPath, 'cores', coreId, fname),
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p) && fs.statSync(p).isFile()) return { installed: true, binaryPath: p };
    } catch {}
  }
  return { installed: false, binaryPath: '' };
}

function runExtendedCoresStatus({ resourcesDirPath = '', platform = process.platform, arch = process.arch } = {}) {
  const sampleWg = {
    name: 'Bench-WG',
    protocol: 'wireguard',
    host: '162.159.192.1',
    port: 2408,
    outbound: {
      type: 'wireguard',
      server: '162.159.192.1',
      server_port: 2408,
      local_address: ['172.16.0.2/32'],
      private_key: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
      peer_public_key: 'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB=',
      mtu: 1280,
    },
  };
  const items = EXTENDED_CORES.map((c) => {
    const inst = probeExtendedCoreInstalled(c.id, resourcesDirPath, platform);
    const start = Date.now();
    let configOk = false;
    let error = null;
    try {
      if (c.id === 'amneziawg') configOk = buildAmneziaWgConf(sampleWg).includes('Jc =');
      else if (c.id === 'wireproxy') configOk = buildWireProxyConf(sampleWg).includes('[Socks5]');
      else if (c.id === 'naiveproxy') configOk = Boolean(buildNaiveProxyConfigJson({ host: 'proxy.example.com', port: 443, outbound: { username: 'u', password: 'p' } }).proxy);
      else if (c.id === 'juicity') configOk = Boolean(buildJuicityConfigJson({ host: 'j.example.com', port: 443, outbound: { uuid: '11111111-1111-1111-1111-111111111111', password: 'p' } }).server);
    } catch (e) {
      error = e.message;
    }
    return {
      ...c,
      installed: inst.installed,
      binaryPath: inst.binaryPath,
      configBuildOk: configOk,
      buildMs: Date.now() - start,
      downloadSpec: buildExtendedCoreDownloadSpec(c.id, platform, arch),
      error,
    };
  });
  return items;
}

/* -------------------------------------------------------------------------- */
/* 3. Exclusive Sayeban Proprietary Pack Format (.syb / sayeban://)           */
/* -------------------------------------------------------------------------- */

const SYB_FORMAT = 'sayeban-pack';
const SYB_VERSION = 1;

function deriveSybKey(passphrase, salt) {
  return crypto.scryptSync(String(passphrase), salt, 32);
}

function hashDeviceId(deviceId) {
  const clean = String(deviceId || '').trim().toLowerCase();
  if (!clean) return '';
  return crypto.createHash('sha256').update(`sayeban-device:${clean}`).digest('hex');
}

function buildMobileWireGuardPreset(kind, warpSettings = null) {
  const k = String(kind || '').trim().toLowerCase();
  if (k === 'warp-mobile' || k === 'warp') {
    if (!warpSettings || !warpSettings.privateKey) {
      throw new Error('ابتدا کلید Cloudflare WARP را در بخش «وارپ، تور و ابزارها» ثبت کنید.');
    }
    const addrs = [warpSettings.addressV4 || '172.16.0.2/32'];
    if (warpSettings.addressV6) addrs.push(warpSettings.addressV6);
    const endpoint = warpSettings.endpoint || 'engage.cloudflareclient.com';
    const port = Number(warpSettings.port) || 2408;
    const mtu = Number(warpSettings.mtu) || 1280;
    const peerPub = warpSettings.peerPublicKey || 'bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=';
    const conf = [
      '# Sayeban — Cloudflare WARP Mobile Preset',
      '[Interface]',
      `PrivateKey = ${warpSettings.privateKey}`,
      `Address = ${addrs.join(', ')}`,
      'DNS = 1.1.1.1, 1.0.0.1',
      `MTU = ${mtu}`,
      '',
      '[Peer]',
      `PublicKey = ${peerPub}`,
      `Endpoint = ${endpoint}:${port}`,
      'AllowedIPs = 0.0.0.0/0, ::/0',
      'PersistentKeepalive = 25',
      '',
    ].join('\n');
    return {
      ok: true,
      kind: 'warp-mobile',
      fileName: 'sayeban-warp-mobile.conf',
      content: conf,
    };
  }
  if (k === 'amnezia-dpi' || k === 'amnezia') {
    const p = AMNEZIA_PRESETS.find((x) => x.id === 'iran-dpi') || AMNEZIA_PRESETS[0];
    const conf = [
      '# Sayeban — AmneziaWG Mobile Anti-DPI Template (replace keys & Endpoint)',
      '[Interface]',
      'PrivateKey = YOUR_CLIENT_PRIVATE_KEY_HERE=',
      'Address = 10.66.66.2/32, fd42:42:42::2/128',
      'DNS = 1.1.1.1, 8.8.8.8',
      'MTU = 1280',
      `Jc = ${p.Jc}`,
      `Jmin = ${p.Jmin}`,
      `Jmax = ${p.Jmax}`,
      `S1 = ${p.S1}`,
      `S2 = ${p.S2}`,
      `H1 = ${p.H1}`,
      `H2 = ${p.H2}`,
      `H3 = ${p.H3}`,
      `H4 = ${p.H4}`,
      '',
      '[Peer]',
      'PublicKey = YOUR_SERVER_PUBLIC_KEY_HERE=',
      'Endpoint = YOUR_SERVER_IP:51820',
      'AllowedIPs = 0.0.0.0/0, ::/0',
      'PersistentKeepalive = 25',
      '',
    ].join('\n');
    return {
      ok: true,
      kind: 'amnezia-dpi',
      fileName: 'sayeban-amneziawg-mobile.conf',
      content: conf,
    };
  }
  throw new Error('پریست WireGuard انتخاب‌شده معتبر نیست.');
}

function matchReleaseAsset(assets, platform, arch) {
  if (!Array.isArray(assets) || !assets.length) return null;
  const osTokens = platform === 'win32'
    ? ['windows', 'win64', 'win32', 'win']
    : platform === 'darwin'
      ? ['darwin', 'macos', 'osx', 'mac']
      : ['linux'];
  const archTokens = arch === 'arm64'
    ? ['arm64', 'aarch64']
    : arch === 'ia32'
      ? ['386', 'x86', 'i686']
      : ['amd64', 'x86_64', 'x64'];
  const badExt = /\.(sha256|sha512|md5|sig|asc|txt|deb|rpm|apk)$/i;

  const scored = assets
    .filter((a) => a && a.name && a.browser_download_url && !badExt.test(a.name))
    .map((a) => {
      const name = String(a.name).toLowerCase();
      let score = 0;
      if (osTokens.some((t) => name.includes(t))) score += 10;
      if (archTokens.some((t) => name.includes(t))) score += 6;
      if (platform === 'win32' && /\.zip$|\.exe$/i.test(name)) score += 3;
      if (platform !== 'win32' && /\.tar\.gz$|\.tgz$|\.zip$/i.test(name)) score += 2;
      if (/debug|src|source|symbols/i.test(name)) score -= 8;
      return { asset: a, score };
    })
    .filter((x) => x.score >= 10)
    .sort((a, b) => b.score - a.score);

  return scored.length ? scored[0].asset : null;
}

async function resolveExtendedCoreRelease(coreId, { platform = process.platform, arch = process.arch, resourcesDirPath = '', fetchImpl = global.fetch } = {}) {
  const spec = buildExtendedCoreDownloadSpec(coreId, platform, arch);
  if (!spec) {
    throw new Error('هسته انتخاب‌شده معتبر نیست.');
  }
  const inst = probeExtendedCoreInstalled(spec.id, resourcesDirPath, platform);
  const apiUrl = `https://api.github.com/repos/${spec.repo}/releases/latest`;
  let releaseData = null;
  let networkError = null;
  if (typeof fetchImpl === 'function') {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 7000);
    try {
      const res = await fetchImpl(apiUrl, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'Sayeban-Core-Installer/3.3',
        },
        signal: ac.signal,
      });
      if (res.ok) {
        releaseData = await res.json();
      } else {
        networkError = `GitHub API HTTP ${res.status}`;
      }
    } catch (err) {
      networkError = err && err.name === 'AbortError' ? 'زمان دریافت از GitHub به پایان رسید' : (err.message || 'خطای شبکه');
    } finally {
      clearTimeout(timer);
    }
  } else {
    networkError = 'fetch در دسترس نیست';
  }

  const matched = releaseData ? matchReleaseAsset(releaseData.assets, platform, arch) : null;
  const installDir = resourcesDirPath ? path.join(resourcesDirPath, 'cores', spec.id) : '';
  return {
    ok: true,
    id: spec.id,
    repo: spec.repo,
    binName: spec.binName,
    platform,
    arch,
    installed: inst.installed,
    binaryPath: inst.binaryPath,
    installDir,
    latestTag: releaseData ? (releaseData.tag_name || '') : '',
    releaseUrl: (releaseData && releaseData.html_url) || spec.releasesUrl,
    assetName: matched ? matched.name : '',
    downloadUrl: matched ? matched.browser_download_url : '',
    sizeBytes: matched ? Number(matched.size || 0) : 0,
    resolved: Boolean(releaseData),
    networkError,
  };
}

function createSayebanPack({
  nodes = [],
  settings = null,
  rules = null,
  packName = 'Sayeban Pack',
  author = '',
  note = '',
  passphrase = '',
  expiresAt = null,
  locked = true,
  includeProfile = false,
  deviceId = '',
} = {}) {
  if (!Array.isArray(nodes) || !nodes.length) {
    throw new Error('حداقل یک سرور برای ساخت بسته انحصاری سایه‌بان لازم است.');
  }
  const pass = String(passphrase || '');
  if (pass.length < 4) {
    throw new Error('رمز عبور بسته سایه‌بان باید حداقل ۴ کاراکتر باشد.');
  }

  const cleanExpires = expiresAt && Number.isFinite(Number(expiresAt)) && Number(expiresAt) > 0
    ? Number(expiresAt)
    : null;
  const deviceHash = hashDeviceId(deviceId);

  const payload = {
    nodes: nodes.map((n) => ({
      name: String(n.name || 'Server').slice(0, 80),
      protocol: n.protocol || (n.outbound && n.outbound.type) || 'vless',
      host: n.host || (n.outbound && n.outbound.server) || '',
      port: Number(n.port || (n.outbound && n.outbound.server_port) || 443),
      raw: n.raw || '',
      outbound: n.outbound || null,
      amnezia: n.amnezia || null,
      wgDns: n.wgDns || null,
      wgAllowedIps: n.wgAllowedIps || null,
      wgKeepalive: n.wgKeepalive || null,
      tags: Array.isArray(n.tags) ? n.tags : [],
    })),
    profile: includeProfile ? {
      fragmentEnabled: Boolean(settings && settings.fragmentEnabled),
      fragmentLength: settings && settings.fragmentLength,
      fragmentInterval: settings && settings.fragmentInterval,
      bootstrapDns: settings && settings.bootstrapDns,
      splitDns: settings && settings.splitDns ? { ...settings.splitDns } : null,
      siteProfiles: settings && Array.isArray(settings.siteProfiles) ? settings.siteProfiles : [],
      iranDirect: rules ? Boolean(rules.iranDirect) : true,
    } : null,
  };

  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const sha256 = crypto.createHash('sha256').update(plaintext).digest('hex');
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = deriveSybKey(pass, salt);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();

  const meta = {
    packName: String(packName || 'Sayeban Pack').trim().slice(0, 64),
    author: String(author || '').trim().slice(0, 48),
    note: String(note || '').trim().slice(0, 240),
    createdAt: Date.now(),
    expiresAt: cleanExpires,
    locked: Boolean(locked),
    deviceBound: Boolean(deviceHash),
    includeProfile: Boolean(includeProfile),
    nodeCount: payload.nodes.length,
    protocols: Array.from(new Set(payload.nodes.map((n) => n.protocol).filter(Boolean))),
  };

  const envelope = {
    format: SYB_FORMAT,
    version: SYB_VERSION,
    cipher: 'aes-256-gcm',
    kdf: 'scrypt',
    meta,
    ...(deviceHash ? { deviceHash } : {}),
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    digest: sha256,
    data: ciphertext.toString('base64'),
  };

  const jsonContent = JSON.stringify(envelope, null, 2);
  const compactB64 = Buffer.from(JSON.stringify(envelope), 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
  const safeSlug = meta.packName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'sayeban-pack';

  return {
    ok: true,
    format: SYB_FORMAT,
    fileName: `${safeSlug}.syb`,
    content: jsonContent,
    uri: `sayeban://pack?d=${compactB64}`,
    meta,
    envelope,
  };
}

function parseSybEnvelope(input) {
  let raw = String(input || '').trim();
  if (!raw) throw new Error('محتوای بسته سایه‌بان خالی است.');
  if (/^sayeban:\/\/pack\?/i.test(raw)) {
    const qIdx = raw.indexOf('?');
    const params = new URLSearchParams(raw.slice(qIdx + 1));
    const d = params.get('d') || '';
    if (!d) throw new Error('لینک sayeban:// نامعتبر است.');
    const b64 = d.replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    raw = Buffer.from(pad, 'base64').toString('utf8');
  }
  let env;
  try {
    env = JSON.parse(raw);
  } catch {
    throw new Error('فرمت فایل .syb یا لینک sayeban:// معتبر نیست.');
  }
  if (!env || env.format !== SYB_FORMAT || env.cipher !== 'aes-256-gcm' || !env.data || !env.salt || !env.iv || !env.tag) {
    throw new Error('ساختار بسته انحصاری سایه‌بان نامعتبر است.');
  }
  return env;
}

function inspectSayebanPack(input) {
  const env = parseSybEnvelope(input);
  const meta = env.meta || {};
  const expired = Boolean(meta.expiresAt && Number(meta.expiresAt) > 0 && Date.now() > Number(meta.expiresAt));
  return {
    ok: true,
    format: env.format,
    version: env.version || 1,
    meta: {
      ...meta,
      deviceBound: Boolean(meta.deviceBound || env.deviceHash),
    },
    expired,
  };
}

function openSayebanPack(input, passphrase, options = {}) {
  const env = parseSybEnvelope(input);
  const meta = env.meta || {};
  if (meta.expiresAt && Number(meta.expiresAt) > 0 && Date.now() > Number(meta.expiresAt)) {
    throw new Error('تاریخ انقضای این بسته انحصاری سایه‌بان به پایان رسیده است.');
  }
  if ((meta.deviceBound || env.deviceHash) && env.deviceHash) {
    const providedHash = hashDeviceId(options && options.deviceId);
    if (!providedHash || providedHash !== env.deviceHash) {
      throw new Error('این بسته سایه‌بان فقط برای یک شناسه دستگاه (Device ID) خاص قفل شده است.');
    }
  }
  const pass = String(passphrase || '');
  if (!pass) {
    throw new Error('برای باز کردن این بسته سایه‌بان، وارد کردن رمز عبور الزامی است.');
  }
  let plaintext;
  try {
    const key = deriveSybKey(pass, Buffer.from(env.salt, 'base64'));
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(env.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(env.tag, 'base64'));
    plaintext = Buffer.concat([decipher.update(Buffer.from(env.data, 'base64')), decipher.final()]);
  } catch {
    throw new Error('رمز عبور نادرست است یا بسته سایه‌بان دستکاری شده است.');
  }
  if (env.digest) {
    const check = crypto.createHash('sha256').update(plaintext).digest('hex');
    if (check !== env.digest) {
      throw new Error('بررسی یکپارچگی (SHA-256) بسته سایه‌بان ناموفق بود.');
    }
  }
  const payload = JSON.parse(plaintext.toString('utf8'));
  const nodes = (payload.nodes || []).map((n) => ({
    ...n,
    ...(meta.locked ? { sybLocked: true, sybAuthor: meta.author || '', sybPack: meta.packName || '' } : {}),
    tags: Array.from(new Set([...(n.tags || []), 'sayeban-pack', ...(meta.locked ? ['locked'] : [])])),
  }));
  return {
    ok: true,
    meta,
    nodes,
    profile: payload.profile || null,
  };
}

module.exports = {
  AMNEZIA_PRESETS,
  parseWireGuardConf,
  exportNodeToWireGuardConf,
  buildWireGuardShareLink,
  buildMobileWireGuardPreset,
  EXTENDED_CORES,
  buildAmneziaWgConf,
  buildWireProxyConf,
  buildNaiveProxyConfigJson,
  buildJuicityConfigJson,
  buildExtendedCoreDownloadSpec,
  probeExtendedCoreInstalled,
  resolveExtendedCoreRelease,
  runExtendedCoresStatus,
  hashDeviceId,
  createSayebanPack,
  inspectSayebanPack,
  openSayebanPack,
};
