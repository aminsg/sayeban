'use strict';

const { cleanObject } = require('./parser');
const { analyzeNode, nodeKey } = require('./analyzer');

const VALID_PROTOCOLS = new Set([
  'vless', 'vmess', 'trojan', 'shadowsocks', 'hysteria2', 'tuic', 'anytls', 'wireguard', 'socks', 'http',
]);

function outboundToShareLink(node) {
  if (!node || !node.outbound) return node && node.raw ? node.raw : '';
  const ob = node.outbound;
  const type = String(ob.type || node.protocol || '').toLowerCase();
  const name = node.name || `${type.toUpperCase()} ${ob.server}:${ob.server_port}`;
  const hash = `#${encodeURIComponent(name)}`;
  const host = ob.server && ob.server.includes(':') && !ob.server.startsWith('[') ? `[${ob.server}]` : ob.server;
  const port = ob.server_port;

  const appendCommonParams = (params) => {
    if (ob.transport) {
      const t = ob.transport;
      params.set('type', t.type === 'http' ? 'h2' : t.type);
      if (t.type === 'ws') {
        if (t.path) params.set('path', t.path);
        if (t.headers && t.headers.Host) params.set('host', t.headers.Host);
      } else if (t.type === 'grpc') {
        if (t.service_name) params.set('serviceName', t.service_name);
      } else if (t.type === 'httpupgrade') {
        if (t.path) params.set('path', t.path);
        if (t.host) params.set('host', t.host);
      } else if (t.type === 'http') {
        if (t.path) params.set('path', t.path);
        if (Array.isArray(t.host) && t.host.length) params.set('host', t.host.join(','));
      }
    } else if (['vless', 'trojan'].includes(type)) {
      params.set('type', 'tcp');
    }
    if (ob.tls && ob.tls.enabled) {
      const isReality = ob.tls.reality && ob.tls.reality.enabled;
      params.set('security', isReality ? 'reality' : 'tls');
      if (ob.tls.server_name) params.set('sni', ob.tls.server_name);
      if (ob.tls.insecure) params.set('allowInsecure', '1');
      if (Array.isArray(ob.tls.alpn) && ob.tls.alpn.length) params.set('alpn', ob.tls.alpn.join(','));
      if (ob.tls.utls && ob.tls.utls.fingerprint) {
        if (ob.tls.utls.fingerprint === 'unsafe' || ob.tls.utls.enabled) {
          params.set('fp', ob.tls.utls.fingerprint);
        }
      } else if (node.pattng && node.pattng.unsafeFingerprint) {
        params.set('fp', 'unsafe');
      }
      if (isReality) {
        if (ob.tls.reality.public_key) params.set('pbk', ob.tls.reality.public_key);
        if (ob.tls.reality.short_id) params.set('sid', ob.tls.reality.short_id);
      }
    }
    if (node.pattng && typeof node.pattng === 'object') {
      if (Array.isArray(node.pattng.cipherSuites) && node.pattng.cipherSuites.length) {
        params.set('cs', node.pattng.cipherSuites.join(':'));
      }
      if (node.pattng.finalMask) {
        params.set('fm', typeof node.pattng.finalMask === 'string'
          ? node.pattng.finalMask
          : JSON.stringify(node.pattng.finalMask));
      }
      if (node.pattng.echConfig) {
        params.set('ech', String(node.pattng.echConfig));
      }
    }
  };

  if (type === 'vless') {
    const params = new URLSearchParams();
    params.set('encryption', 'none');
    if (ob.flow) params.set('flow', ob.flow);
    if (ob.packet_encoding) params.set('packetEncoding', ob.packet_encoding);
    appendCommonParams(params);
    return `vless://${encodeURIComponent(ob.uuid || '')}@${host}:${port}?${params.toString()}${hash}`;
  }

  if (type === 'vmess') {
    const tr = ob.transport || {};
    const vmessObj = {
      v: '2',
      ps: name,
      add: ob.server,
      port: String(port),
      id: ob.uuid || '',
      aid: String(ob.alter_id || 0),
      scy: ob.security || 'auto',
      net: tr.type === 'http' ? 'h2' : (tr.type || 'tcp'),
      type: 'none',
      host: (tr.headers && tr.headers.Host) || (Array.isArray(tr.host) ? tr.host[0] : tr.host) || '',
      path: tr.path || tr.service_name || '',
      tls: ob.tls && ob.tls.enabled ? 'tls' : '',
      sni: ob.tls && ob.tls.server_name ? ob.tls.server_name : '',
      alpn: ob.tls && Array.isArray(ob.tls.alpn) ? ob.tls.alpn.join(',') : '',
      fp: ob.tls && ob.tls.utls && ob.tls.utls.fingerprint ? ob.tls.utls.fingerprint : '',
    };
    return `vmess://${Buffer.from(JSON.stringify(vmessObj), 'utf8').toString('base64')}`;
  }

  if (type === 'trojan') {
    const params = new URLSearchParams();
    appendCommonParams(params);
    return `trojan://${encodeURIComponent(ob.password || '')}@${host}:${port}?${params.toString()}${hash}`;
  }

  if (type === 'shadowsocks') {
    const userinfo = Buffer.from(`${ob.method || 'aes-256-gcm'}:${ob.password || ''}`, 'utf8').toString('base64url');
    const q = new URLSearchParams();
    if (ob.plugin) {
      q.set('plugin', ob.plugin_opts ? `${ob.plugin};${ob.plugin_opts}` : ob.plugin);
    }
    const qs = q.toString();
    return `ss://${userinfo}@${host}:${port}${qs ? `?${qs}` : ''}${hash}`;
  }

  if (type === 'hysteria2') {
    const params = new URLSearchParams();
    if (ob.obfs && ob.obfs.type) {
      params.set('obfs', ob.obfs.type);
      if (ob.obfs.password) params.set('obfs-password', ob.obfs.password);
    }
    appendCommonParams(params);
    return `hysteria2://${encodeURIComponent(ob.password || '')}@${host}:${port}?${params.toString()}${hash}`;
  }

  if (type === 'tuic') {
    const params = new URLSearchParams();
    if (ob.congestion_control) params.set('congestion_control', ob.congestion_control);
    if (ob.udp_relay_mode) params.set('udp_relay_mode', ob.udp_relay_mode);
    appendCommonParams(params);
    return `tuic://${encodeURIComponent(ob.uuid || '')}:${encodeURIComponent(ob.password || '')}@${host}:${port}?${params.toString()}${hash}`;
  }

  if (type === 'anytls') {
    const params = new URLSearchParams();
    appendCommonParams(params);
    return `anytls://${encodeURIComponent(ob.password || '')}@${host}:${port}?${params.toString()}${hash}`;
  }

  if (type === 'wireguard') {
    const params = new URLSearchParams();
    params.set('publickey', ob.peer_public_key || '');
    if (Array.isArray(ob.local_address) && ob.local_address.length) {
      params.set('address', ob.local_address.join(','));
    }
    if (ob.pre_shared_key) params.set('presharedkey', ob.pre_shared_key);
    if (ob.mtu) params.set('mtu', String(ob.mtu));
    if (Array.isArray(ob.reserved) && ob.reserved.length) params.set('reserved', ob.reserved.join(','));
    return `wireguard://${encodeURIComponent(ob.private_key || '')}@${host}:${port}?${params.toString()}${hash}`;
  }

  if (type === 'socks' || type === 'http') {
    const scheme = type === 'socks' ? 'socks5' : (ob.tls && ob.tls.enabled ? 'https' : 'http');
    const auth = ob.username
      ? `${encodeURIComponent(ob.username)}${ob.password ? `:${encodeURIComponent(ob.password)}` : ''}@`
      : '';
    return `${scheme}://${auth}${host}:${port}${hash}`;
  }

  return node.raw || JSON.stringify(ob);
}

function buildNodeFromEditor(payload) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('اطلاعات کانفیگ معتبر نیست');
  }
  const outbound = payload.outbound && typeof payload.outbound === 'object' ? { ...payload.outbound } : {};
  const protocol = String(payload.protocol || outbound.type || '').toLowerCase();
  if (!VALID_PROTOCOLS.has(protocol)) {
    throw new Error(`پروتکل «${protocol || '?'}» پشتیبانی نمی‌شود`);
  }
  const server = String(payload.host || outbound.server || '').trim();
  const port = Number(payload.port || outbound.server_port);
  if (!server) throw new Error('آدرس سرور الزامی است');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('پورت سرور باید بین ۱ تا ۶۵۵۳۵ باشد');

  outbound.type = protocol;
  outbound.server = server;
  outbound.server_port = port;
  delete outbound.tag;

  const cleanedOutbound = cleanObject(outbound);
  const name = String(payload.name || '').trim().slice(0, 80) || `${protocol.toUpperCase()} ${server}:${port}`;
  const candidate = {
    protocol,
    name,
    host: server,
    port,
    outbound: cleanedOutbound,
    detourNodeId: String(payload.detourNodeId || '').trim(),
    fragment: payload.fragment && typeof payload.fragment === 'object' ? payload.fragment : null,
    mux: payload.mux && typeof payload.mux === 'object' ? payload.mux : null,
    ...(payload.pattng && typeof payload.pattng === 'object' ? { pattng: cleanObject(payload.pattng) } : {}),
  };
  const analysis = analyzeNode(candidate);
  const fatal = analysis.issues.find((i) => i.level === 'error');
  if (fatal) {
    throw new Error(fatal.message);
  }
  candidate.raw = outboundToShareLink(candidate);
  candidate.key = nodeKey(candidate);
  return candidate;
}

module.exports = {
  outboundToShareLink,
  buildNodeFromEditor,
};
