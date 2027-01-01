'use strict';

const fs = require('fs');
const path = require('path');
const { parseDomainEntries, cleanPort, resolveBootstrapIp, normalizeSiteProfiles } = require('./config');
const { pickRotatedFingerprint, normalizeHopPorts, normalizeHopInterval } = require('./anti-dpi-v43');

const FALLBACK_IRAN = ['aparat.com', 'digikala.com', 'divar.ir', 'filimo.com', 'namava.ir', 'varzesh3.com', 'snapp.ir', 'alibaba.ir', 'cafebazaar.ir'];
const FALLBACK_ADS = ['doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'adnxs.com', 'criteo.com', 'taboola.com', 'outbrain.com', 'yektanet.com'];

function readSeedDomains(resourcesDir, name, fallback) {
  try {
    const file = path.join(resourcesDir, 'seed', name);
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).map((l) => l.trim().toLowerCase());
    const list = lines.filter((l) => l && !l.startsWith('#') && /^[a-z0-9.-]+$/.test(l));
    return list.length ? Array.from(new Set(list)) : fallback;
  } catch {
    return fallback;
  }
}

function yamlScalar(val) {
  if (val === null || val === undefined) return 'null';
  if (typeof val === 'boolean' || typeof val === 'number') return String(val);
  const s = String(val);
  if (/^[a-zA-Z0-9._:/+-]+$/.test(s) && !/^(true|false|null|yes|no|on|off|~)$/i.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) {
    return s;
  }
  return JSON.stringify(s);
}

function toYaml(value, indent = 0) {
  const pad = '  '.repeat(indent);
  if (value === null || value === undefined) return 'null';
  if (typeof value !== 'object') return yamlScalar(value);
  if (Array.isArray(value)) {
    if (!value.length) return '[]';
    return value.map((item) => {
      if (item !== null && typeof item === 'object') {
        const inner = toYaml(item, indent + 1);
        const lines = inner.split('\n');
        return `${pad}- ${lines[0].trimStart()}\n${lines.slice(1).join('\n')}`.trimEnd();
      }
      return `${pad}- ${yamlScalar(item)}`;
    }).join('\n');
  }
  const entries = Object.entries(value).filter(([, v]) => v !== undefined);
  if (!entries.length) return '{}';
  return entries.map(([k, v]) => {
    const key = /^[a-zA-Z0-9_-]+$/.test(k) ? k : JSON.stringify(k);
    if (v !== null && typeof v === 'object') {
      if (Array.isArray(v) && !v.length) return `${pad}${key}: []`;
      if (!Array.isArray(v) && !Object.keys(v).filter((ck) => v[ck] !== undefined).length) return `${pad}${key}: {}`;
      return `${pad}${key}:\n${toYaml(v, indent + 1)}`;
    }
    return `${pad}${key}: ${yamlScalar(v)}`;
  }).join('\n');
}

function convertNodeToMihomoProxy(node, name, detourName = '', settings = null) {
  const ob = node.outbound || {};
  const type = String(ob.type || node.protocol || '').toLowerCase();
  const server = String(ob.server || '').trim();
  const port = Number(ob.server_port);
  if (!server || /\s/.test(server) || !Number.isInteger(port) || port < 1 || port > 65535) return null;
  if (ob.tls && ob.tls.reality && ob.tls.reality.enabled && !String(ob.tls.reality.public_key || '').trim()) return null;
  const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if ((type === 'vless' || type === 'vmess' || type === 'tuic') && !uuidRe.test(String(ob.uuid || '').trim())) return null;
  if ((type === 'trojan' || type === 'hysteria2' || type === 'anytls') && !String(ob.password || '').trim()) return null;
  if (type === 'shadowsocks' && (!String(ob.password || '').trim() || !String(ob.method || '').trim())) return null;
  if (type === 'wireguard' && (String(ob.private_key || '').trim().length < 32 || String(ob.peer_public_key || '').trim().length < 32)) return null;
  const tls = ob.tls && ob.tls.enabled ? ob.tls : null;
  const tr = ob.transport || {};
  const pattng = node.pattng && typeof node.pattng === 'object' ? node.pattng : null;
  const base = {
    name,
    server,
    port,
    udp: true,
  };
  if (detourName) base['dialer-proxy'] = detourName;

  const applyTls = (target) => {
    if (!tls) return;
    target.tls = true;
    if (tls.server_name) target.servername = tls.server_name;
    if (tls.insecure) target['skip-cert-verify'] = true;
    if (Array.isArray(tls.alpn) && tls.alpn.length) target.alpn = tls.alpn.slice();
    const rawFp = tls.utls && tls.utls.fingerprint;
    const fp = (settings && settings.utlsRotation && rawFp !== 'unsafe' && !(pattng && pattng.unsafeFingerprint))
      ? pickRotatedFingerprint(server || name || '', rawFp || 'chrome')
      : rawFp;
    if (fp && fp !== 'unsafe' && !(pattng && pattng.unsafeFingerprint)) {
      target['client-fingerprint'] = fp;
    }
    if (tls.reality && tls.reality.enabled) {
      target['reality-opts'] = {
        'public-key': tls.reality.public_key || '',
        'short-id': tls.reality.short_id || '',
      };
    }
  };

  const applyTransport = (target) => {
    const netType = String(tr.type || 'tcp').toLowerCase();
    if (netType === 'ws') {
      target.network = 'ws';
      target['ws-opts'] = {
        path: tr.path || '/',
        ...(tr.headers && Object.keys(tr.headers).length ? { headers: tr.headers } : {}),
      };
    } else if (netType === 'grpc') {
      target.network = 'grpc';
      target['grpc-opts'] = { 'grpc-service-name': tr.service_name || tr.path || '' };
    } else if (netType === 'http') {
      target.network = 'http';
      target['http-opts'] = {
        path: [tr.path || '/'],
        ...(tr.host ? { headers: { Host: Array.isArray(tr.host) ? tr.host : [tr.host] } } : {}),
      };
    }
  };

  if (type === 'vless') {
    const p = { ...base, type: 'vless', uuid: ob.uuid || '' };
    if (ob.flow) p.flow = ob.flow;
    applyTls(p);
    applyTransport(p);
    return p;
  }
  if (type === 'vmess') {
    const p = { ...base, type: 'vmess', uuid: ob.uuid || '', alterId: Number(ob.alter_id || 0), cipher: ob.security || 'auto' };
    applyTls(p);
    applyTransport(p);
    return p;
  }
  if (type === 'trojan') {
    const p = { ...base, type: 'trojan', password: ob.password || '' };
    if (tls && tls.server_name) p.sni = tls.server_name;
    applyTls(p);
    applyTransport(p);
    return p;
  }
  if (type === 'shadowsocks') {
    return {
      ...base,
      type: 'ss',
      cipher: ob.method || 'aes-256-gcm',
      password: ob.password || '',
    };
  }
  if (type === 'hysteria2') {
    const p = { ...base, type: 'hysteria2', password: ob.password || '' };
    if (tls && tls.server_name) p.sni = tls.server_name;
    if (tls && tls.insecure) p['skip-cert-verify'] = true;
    if (ob.server_ports || node.hopPorts) {
      const hop = normalizeHopPorts(ob.server_ports || node.hopPorts);
      if (hop.mihomo) {
        p.ports = hop.mihomo;
        p['hop-interval'] = parseInt(normalizeHopInterval(ob.hop_interval || node.hopInterval || '30s'), 10) || 30;
      }
    }
    return p;
  }
  if (type === 'tuic') {
    const p = {
      ...base,
      type: 'tuic',
      uuid: ob.uuid || '',
      password: ob.password || '',
      'congestion-controller': ob.congestion_control || 'bbr',
    };
    if (tls && tls.server_name) p.sni = tls.server_name;
    if (tls && tls.insecure) p['skip-cert-verify'] = true;
    return p;
  }
  if (type === 'anytls') {
    const p = {
      ...base,
      type: 'anytls',
      password: ob.password || '',
    };
    if (tls && tls.server_name) p.sni = tls.server_name;
    if (tls && tls.insecure) p['skip-cert-verify'] = true;
    if (tls && Array.isArray(tls.alpn) && tls.alpn.length) p.alpn = tls.alpn;
    if (tls && tls.utls && tls.utls.fingerprint) p['client-fingerprint'] = tls.utls.fingerprint;
    return p;
  }
  if (type === 'socks' || type === 'http') {
    const p = { ...base, type: type === 'socks' ? 'socks5' : 'http' };
    if (ob.username) p.username = ob.username;
    if (ob.password) p.password = ob.password;
    return p;
  }
  if (type === 'wireguard') {
    return convertWireguardToMihomoProxy(ob, name, detourName);
  }
  return null;
}

function convertWireguardToMihomoProxy(ob, name, detourName = '') {
  const addrList = Array.isArray(ob.local_address) ? ob.local_address : [ob.local_address || '172.16.0.2/32'];
  const v4 = addrList.find((a) => !String(a).includes(':')) || '172.16.0.2/32';
  const v6 = addrList.find((a) => String(a).includes(':'));
  const p = {
    name,
    type: 'wireguard',
    server: ob.server,
    port: Number(ob.server_port) || 2408,
    ip: String(v4).split('/')[0],
    ...(v6 ? { ipv6: String(v6).split('/')[0] } : {}),
    'public-key': ob.peer_public_key,
    'private-key': ob.private_key,
    udp: true,
    mtu: Number(ob.mtu || 1280),
  };
  if (Array.isArray(ob.reserved) && ob.reserved.length === 3) p.reserved = ob.reserved;
  const eff = detourName || ob.detour || '';
  if (eff) p['dialer-proxy'] = eff;
  return p;
}

function buildMihomoConfig(state, opts = {}) {
  const {
    resourcesDir = '',
    mixedPort = 2080,
    apiPort = 9090,
    apiSecret = '',
    selectedTag = 'auto',
    warpOutbound = null,
    warp2Outbound = null,
    torPort = null,
    psiphonPort = null,
    dnsttPort = null,
    i2pPort = null,
    icmpPort = null,
  } = opts;

  const settings = state.settings || {};
  const routingMode = ['smart', 'global', 'direct'].includes(state.routingMode) ? state.routingMode : 'smart';
  const rulesCfg = state.rules || {};
  const testUrl = settings.testUrl || 'https://cp.cloudflare.com/generate_204';
  const hasAuth = Boolean(settings.authEnabled && settings.authUser && settings.authPass);

  const hasWarp = Boolean(warpOutbound && warpOutbound.private_key && warpOutbound.peer_public_key);
  const hasWarp2 = Boolean(hasWarp && warp2Outbound && warp2Outbound.private_key && warp2Outbound.peer_public_key);
  const hasTor = Number.isInteger(Number(torPort)) && Number(torPort) > 0;
  const hasPsiphon = Number.isInteger(Number(psiphonPort)) && Number(psiphonPort) > 0;
  const hasDnstt = Number.isInteger(Number(dnsttPort)) && Number(dnsttPort) > 0;
  const hasI2p = Number.isInteger(Number(i2pPort)) && Number(i2pPort) > 0;
  const hasIcmp = Number.isInteger(Number(icmpPort)) && Number(icmpPort) > 0;

  const validNodeIds = new Set((state.nodes || []).filter((n) => n && n.outbound).map((n) => n.id));
  const rawWarpDetour = hasWarp && settings.warp && typeof settings.warp.detourNodeId === 'string'
    ? String(settings.warp.detourNodeId).trim()
    : '';
  const reverseWarpTargetId = rawWarpDetour && validNodeIds.has(rawWarpDetour) ? rawWarpDetour : '';

  const proxies = [];
  const supportedNodeNames = [];
  const unsupportedProtocols = [];

  for (const node of (state.nodes || [])) {
    if (!node || !node.outbound) continue;
    const tag = `node-${node.id}`;
    const detour = String(node.detourNodeId || '').trim();
    const createsWarpCycle = reverseWarpTargetId === node.id && (detour === 'warp' || detour === 'warp2');
    let detourName = '';
    if (createsWarpCycle) detourName = '';
    else if (detour === 'warp2' && hasWarp2) detourName = 'warp2';
    else if (detour === 'warp' && hasWarp) detourName = 'warp';
    else if (detour === 'tor' && hasTor) detourName = 'tor';
    else if (detour === 'psiphon' && hasPsiphon) detourName = 'psiphon';
    else if (detour === 'dnstt' && hasDnstt) detourName = 'dnstt';
    else if (detour === 'i2p' && hasI2p) detourName = 'i2p';
    else if (detour === 'icmp' && hasIcmp) detourName = 'icmp';
    else if (detour && detour !== node.id && validNodeIds.has(detour)) detourName = `node-${detour}`;

    const converted = convertNodeToMihomoProxy(node, tag, detourName, settings);
    if (converted) {
      proxies.push(converted);
      supportedNodeNames.push(tag);
    } else {
      unsupportedProtocols.push({ id: node.id, name: node.name, protocol: node.outbound.type || node.protocol });
    }
  }

  const specialNames = [];
  if (hasWarp) {
    proxies.push(convertWireguardToMihomoProxy(warpOutbound, 'warp', reverseWarpTargetId ? `node-${reverseWarpTargetId}` : ''));
    specialNames.push('warp');
  }
  if (hasWarp2) {
    proxies.push(convertWireguardToMihomoProxy(warp2Outbound, 'warp2'));
    specialNames.push('warp2');
  }
  const addSocks = (name, port) => {
    proxies.push({ name, type: 'socks5', server: '127.0.0.1', port: Number(port), udp: true });
    specialNames.push(name);
  };
  if (hasTor) addSocks('tor', torPort);
  if (hasPsiphon) addSocks('psiphon', psiphonPort);
  if (hasDnstt) addSocks('dnstt', dnsttPort);
  if (hasI2p) addSocks('i2p', i2pPort);
  if (hasIcmp) addSocks('icmp', icmpPort);

  const proxyGroups = [];
  const lb = settings.loadBalance && typeof settings.loadBalance === 'object' ? settings.loadBalance : null;
  const lbNodes = lb && Array.isArray(lb.nodeIds) && lb.nodeIds.length
    ? lb.nodeIds.map((id) => `node-${id}`).filter((t) => supportedNodeNames.includes(t))
    : supportedNodeNames;

  const autoCandidates = supportedNodeNames.length ? supportedNodeNames : (specialNames.length ? specialNames : ['DIRECT']);
  proxyGroups.push({
    name: 'auto',
    type: 'url-test',
    url: testUrl,
    interval: settings.gamingMode ? 120 : 600,
    tolerance: settings.gamingMode ? 20 : 50,
    proxies: autoCandidates,
  });

  if (lb && lb.enabled && lbNodes.length >= 2) {
    proxyGroups.push({
      name: 'balance',
      type: 'load-balance',
      url: testUrl,
      interval: 300,
      strategy: lb.strategy === 'round_robin' ? 'round-robin' : 'consistent-hashing',
      proxies: lbNodes,
    });
  }

  const selectorMembers = Array.from(new Set([
    'auto',
    ...(lb && lb.enabled && lbNodes.length >= 2 ? ['balance'] : []),
    ...supportedNodeNames,
    ...specialNames,
    'DIRECT',
  ]));

  // Keep user-selected node first if it exists
  const validProxyTarget = selectorMembers.includes(selectedTag) ? selectedTag : 'auto';
  const orderedMembers = [validProxyTarget, ...selectorMembers.filter((m) => m !== validProxyTarget)];
  proxyGroups.unshift({
    name: 'proxy',
    type: 'select',
    proxies: orderedMembers,
  });

  const directParsed = parseDomainEntries(rulesCfg.directDomains);
  const proxyParsed = parseDomainEntries(rulesCfg.proxyDomains);
  const blockParsed = parseDomainEntries(rulesCfg.blockDomains);
  const iranSeed = readSeedDomains(resourcesDir, 'iran-domains.txt', FALLBACK_IRAN).filter((d) => d !== 'ir');
  const adsSeed = readSeedDomains(resourcesDir, 'ads-domains.txt', FALLBACK_ADS);

  const rules = [];
  if (settings.blockQuic) {
    // Reject UDP/443 so browsers fall back to TCP+TLS where fragment/padding anti-DPI works cleanly.
    rules.push('AND,((NETWORK,UDP),(DST-PORT,443)),REJECT');
  }
  const blockedLan = Array.isArray(settings.blockedLanIps) ? settings.blockedLanIps : [];
  for (const ip of blockedLan) {
    const clean = String(ip || '').trim();
    if (clean) rules.push(`SRC-IP-CIDR,${clean.includes('/') ? clean : `${clean}/32`},REJECT`);
  }

  rules.push('IP-CIDR,127.0.0.0/8,DIRECT,no-resolve');
  rules.push('IP-CIDR,10.0.0.0/8,DIRECT,no-resolve');
  rules.push('IP-CIDR,172.16.0.0/12,DIRECT,no-resolve');
  rules.push('IP-CIDR,192.168.0.0/16,DIRECT,no-resolve');

  for (const d of blockParsed.domains) rules.push(`DOMAIN-SUFFIX,${d},REJECT`);
  for (const c of blockParsed.cidrs) rules.push(`IP-CIDR,${c},REJECT,no-resolve`);
  const siteProfiles = normalizeSiteProfiles(settings);
  for (const sp of siteProfiles) {
    const tgt = sp.action === 'block' ? 'REJECT' : (sp.action === 'direct' ? 'DIRECT' : (sp.action === 'warp' && hasWarp ? 'warp' : 'proxy'));
    rules.push(`DOMAIN-SUFFIX,${sp.domain},${tgt}`);
  }
  const bootstrapIp = resolveBootstrapIp(settings);
  if (bootstrapIp && !settings.killSwitch) {
    rules.push(`IP-CIDR,${bootstrapIp.includes(':') ? `${bootstrapIp}/128` : `${bootstrapIp}/32`},DIRECT,no-resolve`);
  }

  if (Array.isArray(rulesCfg.appRules)) {
    for (const ar of rulesCfg.appRules) {
      const app = String(ar.app || ar.process || '').trim();
      if (!app) continue;
      const target = ar.action === 'direct' ? 'DIRECT' : (ar.action === 'block' ? 'REJECT' : 'proxy');
      rules.push(`PROCESS-NAME,${app},${target}`);
    }
  }

  if (routingMode === 'smart') {
    if (rulesCfg.adBlock !== false) {
      for (const d of adsSeed) rules.push(`DOMAIN-SUFFIX,${d},REJECT`);
    }
    for (const d of proxyParsed.domains) rules.push(`DOMAIN-SUFFIX,${d},proxy`);
    for (const c of proxyParsed.cidrs) rules.push(`IP-CIDR,${c},proxy,no-resolve`);
    for (const d of directParsed.domains) rules.push(`DOMAIN-SUFFIX,${d},DIRECT`);
    for (const c of directParsed.cidrs) rules.push(`IP-CIDR,${c},DIRECT,no-resolve`);
    if (rulesCfg.iranDirect !== false && !settings.killSwitch) {
      rules.push('DOMAIN-SUFFIX,ir,DIRECT');
      for (const d of iranSeed) rules.push(`DOMAIN-SUFFIX,${d},DIRECT`);
    }
  }

  const finalTarget = (routingMode === 'direct' && !settings.killSwitch)
    ? 'DIRECT'
    : (lb && lb.enabled && lbNodes.length >= 2 && selectedTag === 'auto' ? 'balance' : 'proxy');
  rules.push(`MATCH,${finalTarget}`);

  const cfgObj = {
    'mixed-port': cleanPort(mixedPort, 2080),
    'allow-lan': Boolean(settings.allowLan),
    'bind-address': settings.allowLan ? '*' : '127.0.0.1',
    mode: routingMode === 'global' ? 'global' : (routingMode === 'direct' ? 'direct' : 'rule'),
    'log-level': 'info',
    ipv6: Boolean(settings.ipv6 !== false),
    'external-controller': `127.0.0.1:${cleanPort(apiPort, 9090)}`,
    ...(apiSecret ? { secret: String(apiSecret) } : {}),
    ...(hasAuth ? { authentication: [`${settings.authUser}:${settings.authPass}`] } : {}),
    dns: (() => {
      const sd = settings.splitDns && typeof settings.splitDns === 'object' ? settings.splitDns : null;
      const toDoh = (v, fb) => {
        const s = String(v || fb || '').trim();
        if (!s) return fb;
        return /^https?:\/\//i.test(s) ? s : `https://${s}/dns-query`;
      };
      const bootList = Array.from(new Set([bootstrapIp || '1.1.1.1', '223.5.5.5']));
      const baseDns = {
        enable: true,
        ipv6: Boolean(settings.ipv6 !== false),
        'enhanced-mode': 'fake-ip',
        'default-nameserver': bootList,
        'proxy-server-nameserver': bootList,
        nameserver: [toDoh((sd && sd.enabled && sd.defaultDns) || settings.remoteDns, 'https://1.1.1.1/dns-query'), 'https://8.8.8.8/dns-query'],
        fallback: ['https://1.0.0.1/dns-query', 'https://dns.google/dns-query'],
      };
      const policy = {};
      for (const sp of siteProfiles) {
        if (sp.dns) policy[`+.${sp.domain}`] = toDoh(sp.dns, 'https://1.1.1.1/dns-query');
      }
      if (sd && sd.enabled) {
        if (sd.domesticDns) policy['+.ir'] = String(sd.domesticDns).includes('://') ? sd.domesticDns : `${sd.domesticDns}`;
        if (sd.aiDns) policy['+.openai.com,+.chatgpt.com,+.claude.ai,+.anthropic.com'] = toDoh(sd.aiDns, 'https://1.1.1.1/dns-query');
        if (sd.streamingDns) policy['+.youtube.com,+.googlevideo.com,+.netflix.com,+.spotify.com'] = toDoh(sd.streamingDns, 'https://8.8.8.8/dns-query');
        if (sd.workDns && Array.isArray(sd.workDomains) && sd.workDomains.length) {
          policy[sd.workDomains.map((d) => `+.${d}`).join(',')] = toDoh(sd.workDns, 'https://9.9.9.9/dns-query');
        }
      }
      if (Object.keys(policy).length) baseDns['nameserver-policy'] = policy;
      return baseDns;
    })(),
    ...(settings.mode === 'tun' ? {
      tun: {
        enable: true,
        stack: ['system', 'gvisor', 'mixed'].includes(settings.tunStack) ? settings.tunStack : 'mixed',
        'auto-route': true,
        'auto-detect-interface': true,
      },
    } : {}),
    proxies,
    'proxy-groups': proxyGroups,
    rules,
  };

  return {
    config: cfgObj,
    yaml: toYaml(cfgObj) + '\n',
    proxyTargetTag: validProxyTarget,
    unsupportedProtocols,
  };
}

module.exports = {
  buildMihomoConfig,
  convertNodeToMihomoProxy,
  convertWireguardToMihomoProxy,
  toYaml,
};
