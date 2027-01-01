'use strict';

const fs = require('fs');
const path = require('path');
const { parseDomainEntries, cleanPort, resolveBootstrapIp, normalizeSiteProfiles } = require('./config');
const { pickRotatedFingerprint } = require('./anti-dpi-v43');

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

function hasGeoAsset(fileName, assetDirs = []) {
  for (const dir of assetDirs) {
    if (!dir) continue;
    try {
      const p = path.join(dir, fileName);
      const st = fs.statSync(p);
      if (st.isFile() && st.size > 64) return true;
    } catch {}
  }
  return false;
}

function toXrayDomainEntries(domains = []) {
  return domains.map((d) => `domain:${d}`);
}

function buildXrayStreamSettings(ob, pattng, settings, detourTag) {
  const netType = (ob.transport && ob.transport.type) || 'tcp';
  const network = netType === 'splithttp' ? 'xhttp' : netType;
  const stream = { network };

  const tls = ob.tls && ob.tls.enabled ? ob.tls : null;
  if (tls && tls.reality && tls.reality.enabled) {
    stream.security = 'reality';
    const baseFp = (tls.utls && tls.utls.fingerprint && tls.utls.fingerprint !== 'unsafe' && !(pattng && pattng.unsafeFingerprint))
      ? tls.utls.fingerprint
      : 'chrome';
    const fp = (settings && settings.utlsRotation && !(pattng && pattng.unsafeFingerprint))
      ? pickRotatedFingerprint(ob.server || '', baseFp)
      : baseFp;
    stream.realitySettings = {
      serverName: tls.server_name || ob.server,
      publicKey: tls.reality.public_key || '',
      shortId: tls.reality.short_id || '',
      fingerprint: fp,
    };
  } else if (tls) {
    stream.security = 'tls';
    const tlsSet = {
      serverName: tls.server_name || ob.server,
      allowInsecure: Boolean(tls.insecure),
    };
    if (Array.isArray(tls.alpn) && tls.alpn.length) {
      tlsSet.alpn = tls.alpn.slice();
    }
    const rawFp = tls.utls && tls.utls.fingerprint;
    const fp = (settings && settings.utlsRotation && rawFp !== 'unsafe' && !(pattng && pattng.unsafeFingerprint))
      ? pickRotatedFingerprint(ob.server || '', rawFp || 'chrome')
      : rawFp;
    if (fp && fp !== 'unsafe' && !(pattng && pattng.unsafeFingerprint)) {
      tlsSet.fingerprint = fp;
    }
    if (pattng && Array.isArray(pattng.cipherSuites) && pattng.cipherSuites.length) {
      tlsSet.cipherSuites = pattng.cipherSuites.join(':');
    }
    stream.tlsSettings = tlsSet;
  } else {
    stream.security = 'none';
  }

  const tr = ob.transport || {};
  if (network === 'ws') {
    stream.wsSettings = {
      path: tr.path || '/',
      ...(tr.headers && Object.keys(tr.headers).length ? { headers: tr.headers } : {}),
    };
  } else if (network === 'grpc') {
    stream.grpcSettings = {
      serviceName: tr.service_name || tr.path || '',
    };
  } else if (network === 'httpupgrade') {
    stream.httpupgradeSettings = {
      path: tr.path || '/',
      ...(tr.headers && tr.headers.Host ? { host: tr.headers.Host } : {}),
    };
  } else if (network === 'xhttp') {
    stream.xhttpSettings = {
      path: tr.path || '/',
      ...(tr.headers && tr.headers.Host ? { host: tr.headers.Host } : {}),
      ...(tr.mode ? { mode: tr.mode } : {}),
    };
  } else if (network === 'http') {
    stream.httpSettings = {
      path: tr.path || '/',
      ...(tr.host ? { host: Array.isArray(tr.host) ? tr.host : [tr.host] } : {}),
    };
  }

  const useFrag = Boolean((settings && settings.fragmentEnabled) || (pattng && pattng.finalMask));
  if (detourTag) {
    stream.sockopt = { dialerProxy: detourTag };
  } else if (useFrag && tls) {
    stream.sockopt = { dialerProxy: 'frag' };
  }

  return stream;
}

function convertNodeToXrayOutbound(node, tag, settings, detourTag) {
  const ob = node.outbound || {};
  const type = String(ob.type || node.protocol || '').toLowerCase();
  const server = String(ob.server || '').trim();
  const port = Number(ob.server_port);
  if (!server || /\s/.test(server) || !Number.isInteger(port) || port < 1 || port > 65535) return null;
  if (ob.tls && ob.tls.reality && ob.tls.reality.enabled && !String(ob.tls.reality.public_key || '').trim()) return null;
  const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if ((type === 'vless' || type === 'vmess') && !uuidRe.test(String(ob.uuid || '').trim())) return null;
  if (type === 'trojan' && !String(ob.password || '').trim()) return null;
  if (type === 'shadowsocks' && (!String(ob.password || '').trim() || !String(ob.method || '').trim())) return null;
  if (type === 'wireguard' && (String(ob.private_key || '').trim().length < 32 || String(ob.peer_public_key || '').trim().length < 32)) return null;
  const pattng = node.pattng && typeof node.pattng === 'object' ? node.pattng : null;
  const nodeUseFrag = Boolean((node.fragment && node.fragment.enabled) || (settings && settings.fragmentEnabled) || (pattng && pattng.finalMask));
  const mergedSettings = { ...(settings || {}), fragmentEnabled: nodeUseFrag };

  if (type === 'vless') {
    const streamSettings = buildXrayStreamSettings(ob, pattng, mergedSettings, detourTag);
    const isPlainTcp = (streamSettings.network === 'tcp' || !streamSettings.network);
    return {
      tag,
      protocol: 'vless',
      settings: {
        vnext: [{
          address: server,
          port,
          users: [{
            id: String(ob.uuid).trim(),
            encryption: 'none',
            ...(ob.flow && isPlainTcp ? { flow: ob.flow } : {}),
          }],
        }],
      },
      streamSettings,
    };
  }

  if (type === 'vmess') {
    return {
      tag,
      protocol: 'vmess',
      settings: {
        vnext: [{
          address: ob.server,
          port: Number(ob.server_port) || 443,
          users: [{
            id: ob.uuid || '',
            security: ob.security || 'auto',
            alterId: Number(ob.alter_id || 0),
          }],
        }],
      },
      streamSettings: buildXrayStreamSettings(ob, pattng, mergedSettings, detourTag),
    };
  }

  if (type === 'trojan') {
    return {
      tag,
      protocol: 'trojan',
      settings: {
        servers: [{
          address: ob.server,
          port: Number(ob.server_port) || 443,
          password: ob.password || '',
        }],
      },
      streamSettings: buildXrayStreamSettings(ob, pattng, mergedSettings, detourTag),
    };
  }

  if (type === 'shadowsocks') {
    const out = {
      tag,
      protocol: 'shadowsocks',
      settings: {
        servers: [{
          address: ob.server,
          port: Number(ob.server_port) || 8388,
          method: ob.method || 'aes-256-gcm',
          password: ob.password || '',
        }],
      },
    };
    if (detourTag) out.streamSettings = { network: 'tcp', sockopt: { dialerProxy: detourTag } };
    return out;
  }

  if (type === 'socks' || type === 'http') {
    const serverObj = {
      address: ob.server,
      port: Number(ob.server_port) || 1080,
    };
    if (ob.username || ob.password) {
      serverObj.users = [{ user: ob.username || '', pass: ob.password || '' }];
    }
    const out = {
      tag,
      protocol: type,
      settings: { servers: [serverObj] },
    };
    if (detourTag) out.streamSettings = { network: 'tcp', sockopt: { dialerProxy: detourTag } };
    return out;
  }

  if (type === 'wireguard') {
    return convertWireguardToXrayOutbound(ob, tag, detourTag);
  }

  return null;
}

function convertWireguardToXrayOutbound(ob, tag, detourTag = '') {
  const addr = Array.isArray(ob.local_address) && ob.local_address.length
    ? ob.local_address
    : [ob.local_address || '172.16.0.2/32'];
  const peer = {
    publicKey: ob.peer_public_key,
    endpoint: `${ob.server}:${Number(ob.server_port) || 2408}`,
    allowedIPs: ['0.0.0.0/0', '::/0'],
  };
  if (Array.isArray(ob.reserved) && ob.reserved.length === 3) {
    peer.reserved = ob.reserved;
  }
  const out = {
    tag,
    protocol: 'wireguard',
    settings: {
      secretKey: ob.private_key,
      address: addr,
      peers: [peer],
      mtu: Number(ob.mtu || 1280),
    },
  };
  const effectiveDetour = detourTag || ob.detour || '';
  if (effectiveDetour) {
    out.streamSettings = { sockopt: { dialerProxy: effectiveDetour } };
  }
  return out;
}

function pickAutoNodeTag(state, nodeTags, supportedTagsSet) {
  const available = nodeTags.filter((t) => supportedTagsSet.has(t));
  if (!available.length) return null;
  const results = state.results || {};
  let bestTag = available[0];
  let bestScore = Infinity;
  for (const tag of available) {
    const id = tag.slice(5);
    const r = results[id] || {};
    const lat = r.realDelay != null ? Number(r.realDelay) : (r.tcp != null ? Number(r.tcp) + 50 : 9000);
    if (r.ok === false && r.tcp == null) continue;
    if (lat < bestScore) {
      bestScore = lat;
      bestTag = tag;
    }
  }
  return bestTag;
}

function buildXrayConfig(state, opts = {}) {
  const {
    resourcesDir = '',
    assetDirs = [],
    mixedPort = 2080,
    socksPort = null,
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
  const listenIp = settings.allowLan ? '0.0.0.0' : '127.0.0.1';
  const hasAuth = Boolean(settings.authEnabled && settings.authUser && settings.authPass);
  const authAccounts = hasAuth ? [{ user: String(settings.authUser), pass: String(settings.authPass) }] : [];

  const inbounds = [
    {
      tag: 'http-in',
      listen: listenIp,
      port: Number(mixedPort),
      protocol: 'http',
      settings: hasAuth ? { accounts: authAccounts } : {},
      sniffing: { enabled: true, destOverride: ['http', 'tls', 'quic'] },
    },
  ];
  if (Number.isInteger(Number(socksPort)) && Number(socksPort) > 0 && Number(socksPort) !== Number(mixedPort)) {
    inbounds.push({
      tag: 'socks-in',
      listen: listenIp,
      port: cleanPort(socksPort, Number(mixedPort) + 1),
      protocol: 'socks',
      settings: {
        auth: hasAuth ? 'password' : 'noauth',
        ...(hasAuth ? { accounts: authAccounts } : {}),
        udp: true,
      },
      sniffing: { enabled: true, destOverride: ['http', 'tls', 'quic'] },
    });
  }

  const hasWarp = Boolean(warpOutbound && warpOutbound.private_key && warpOutbound.peer_public_key);
  const hasWarp2 = Boolean(hasWarp && warp2Outbound && warp2Outbound.private_key && warp2Outbound.peer_public_key);
  const hasTor = Number.isInteger(Number(torPort)) && Number(torPort) > 0;
  const hasPsiphon = Number.isInteger(Number(psiphonPort)) && Number(psiphonPort) > 0;
  const hasDnstt = Number.isInteger(Number(dnsttPort)) && Number(dnsttPort) > 0;
  const hasI2p = Number.isInteger(Number(i2pPort)) && Number(i2pPort) > 0;
  const hasIcmp = Number.isInteger(Number(icmpPort)) && Number(icmpPort) > 0;

  const validNodeIds = new Set((state.nodes || []).filter((n) => n && n.outbound).map((n) => n.id));
  const outbounds = [];
  const supportedNodeTags = [];
  const unsupportedProtocols = [];

  const rawWarpDetour = hasWarp && settings.warp && typeof settings.warp.detourNodeId === 'string'
    ? String(settings.warp.detourNodeId).trim()
    : '';
  const reverseWarpTargetId = rawWarpDetour && validNodeIds.has(rawWarpDetour) ? rawWarpDetour : '';

  for (const node of (state.nodes || [])) {
    if (!node || !node.outbound) continue;
    const tag = `node-${node.id}`;
    const detour = String(node.detourNodeId || '').trim();
    const createsWarpCycle = reverseWarpTargetId === node.id && (detour === 'warp' || detour === 'warp2');
    let detourTag = '';
    if (createsWarpCycle) detourTag = '';
    else if (detour === 'warp2' && hasWarp2) detourTag = 'warp2';
    else if (detour === 'warp' && hasWarp) detourTag = 'warp';
    else if (detour === 'tor' && hasTor) detourTag = 'tor';
    else if (detour === 'psiphon' && hasPsiphon) detourTag = 'psiphon';
    else if (detour === 'dnstt' && hasDnstt) detourTag = 'dnstt';
    else if (detour === 'i2p' && hasI2p) detourTag = 'i2p';
    else if (detour === 'icmp' && hasIcmp) detourTag = 'icmp';
    else if (detour && detour !== node.id && validNodeIds.has(detour)) detourTag = `node-${detour}`;

    const converted = convertNodeToXrayOutbound(node, tag, settings, detourTag);
    if (converted) {
      outbounds.push(converted);
      supportedNodeTags.push(tag);
    } else {
      unsupportedProtocols.push({ id: node.id, name: node.name, protocol: node.outbound.type || node.protocol });
    }
  }

  if (hasWarp) {
    const warpDetour = reverseWarpTargetId ? `node-${reverseWarpTargetId}` : '';
    outbounds.push(convertWireguardToXrayOutbound(warpOutbound, 'warp', warpDetour));
  }
  if (hasWarp2) outbounds.push(convertWireguardToXrayOutbound(warp2Outbound, 'warp2'));

  const addSocksSidecar = (tag, port) => {
    outbounds.push({
      tag,
      protocol: 'socks',
      settings: { servers: [{ address: '127.0.0.1', port: Number(port) }] },
    });
  };
  if (hasTor) addSocksSidecar('tor', torPort);
  if (hasPsiphon) addSocksSidecar('psiphon', psiphonPort);
  if (hasDnstt) addSocksSidecar('dnstt', dnsttPort);
  if (hasI2p) addSocksSidecar('i2p', i2pPort);
  if (hasIcmp) addSocksSidecar('icmp', icmpPort);

  const fragPackets = ['tlshello', '1-3', '1-5', '1-1'].includes(String(settings.fragmentPackets || '').trim())
    ? String(settings.fragmentPackets).trim()
    : 'tlshello';
  const fragRangeRe = /^\d{1,4}(?:-\d{1,4})?$/;
  const fragLength = fragRangeRe.test(String(settings.fragmentLength || '').trim())
    ? String(settings.fragmentLength).trim()
    : '10-20';
  const fragInterval = fragRangeRe.test(String(settings.fragmentInterval || '').trim())
    ? String(settings.fragmentInterval).trim()
    : '10-20';

  outbounds.push({
    tag: 'frag',
    protocol: 'freedom',
    settings: {
      fragment: { packets: fragPackets, length: fragLength, interval: fragInterval },
    },
  });
  outbounds.push({ tag: 'direct', protocol: 'freedom', settings: { domainStrategy: 'UseIPv4' } });
  outbounds.push({ tag: 'block', protocol: 'blackhole', settings: {} });

  const supportedTagsSet = new Set(outbounds.map((o) => o.tag));
  let proxyTargetTag = selectedTag;
  if (!proxyTargetTag || proxyTargetTag === 'auto' || !supportedTagsSet.has(proxyTargetTag)) {
    const autoPicked = pickAutoNodeTag(state, supportedNodeTags, supportedTagsSet);
    if (autoPicked) proxyTargetTag = autoPicked;
    else if (supportedTagsSet.has('warp2')) proxyTargetTag = 'warp2';
    else if (supportedTagsSet.has('warp')) proxyTargetTag = 'warp';
    else if (supportedTagsSet.has('tor')) proxyTargetTag = 'tor';
    else if (supportedTagsSet.has('psiphon')) proxyTargetTag = 'psiphon';
    else if (supportedTagsSet.has('dnstt')) proxyTargetTag = 'dnstt';
    else if (supportedTagsSet.has('i2p')) proxyTargetTag = 'i2p';
    else if (supportedTagsSet.has('icmp')) proxyTargetTag = 'icmp';
    else proxyTargetTag = 'direct';
  }

  // Put the active outbound first in Xray outbounds array as Xray uses first outbound as fallback default
  const firstIdx = outbounds.findIndex((o) => o.tag === proxyTargetTag);
  if (firstIdx > 0) {
    const [picked] = outbounds.splice(firstIdx, 1);
    outbounds.unshift(picked);
  }

  const dirs = [
    ...(Array.isArray(assetDirs) ? assetDirs : []),
    resourcesDir ? path.join(resourcesDir, 'rules') : '',
  ].filter(Boolean);
  const geositeExists = hasGeoAsset('geosite.dat', dirs);
  const geoipExists = hasGeoAsset('geoip.dat', dirs);

  const directParsed = parseDomainEntries(rulesCfg.directDomains);
  const proxyParsed = parseDomainEntries(rulesCfg.proxyDomains);
  const blockParsed = parseDomainEntries(rulesCfg.blockDomains);
  const iranSeed = readSeedDomains(resourcesDir, 'iran-domains.txt', FALLBACK_IRAN).filter((d) => d !== 'ir');
  const adsSeed = readSeedDomains(resourcesDir, 'ads-domains.txt', FALLBACK_ADS);

  const routeRules = [];
  if (settings.blockQuic) {
    // Reject UDP/443 so browsers fall back to TCP+TLS where fragment/padding anti-DPI works cleanly.
    routeRules.push({ type: 'field', network: 'udp', port: '443', outboundTag: 'block' });
  }
  const blockedLan = Array.isArray(settings.blockedLanIps) ? settings.blockedLanIps : [];
  const blockedLanCidrs = blockedLan
    .map((ip) => String(ip || '').trim())
    .filter((ip) => ip && /^[0-9a-fA-F.:/]+$/.test(ip))
    .map((ip) => (ip.includes('/') ? ip : `${ip}/32`));
  if (blockedLanCidrs.length) {
    routeRules.push({ type: 'field', source: blockedLanCidrs, outboundTag: 'block' });
  }
  if (geoipExists) {
    routeRules.push({ type: 'field', ip: ['geoip:private'], outboundTag: 'direct' });
  } else {
    routeRules.push({
      type: 'field',
      ip: ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '127.0.0.0/8', '::1/128'],
      outboundTag: 'direct',
    });
  }

  if (blockParsed.domains.length) {
    routeRules.push({ type: 'field', domain: toXrayDomainEntries(blockParsed.domains), outboundTag: 'block' });
  }
  if (blockParsed.cidrs.length) {
    routeRules.push({ type: 'field', ip: blockParsed.cidrs, outboundTag: 'block' });
  }
  const siteProfiles = normalizeSiteProfiles(settings);
  for (const sp of siteProfiles) {
    if (sp.action === 'block') {
      routeRules.push({ type: 'field', domain: [`domain:${sp.domain}`], outboundTag: 'block' });
    } else if (sp.action === 'warp' && supportedTagsSet.has('warp')) {
      routeRules.push({ type: 'field', domain: [`domain:${sp.domain}`], outboundTag: 'warp' });
    } else {
      routeRules.push({ type: 'field', domain: [`domain:${sp.domain}`], outboundTag: sp.action === 'direct' ? 'direct' : proxyTargetTag });
    }
  }
  const bootstrapIp = resolveBootstrapIp(settings);
  if (bootstrapIp && !settings.killSwitch) {
    const cidr = bootstrapIp.includes(':') ? `${bootstrapIp}/128` : `${bootstrapIp}/32`;
    routeRules.push({ type: 'field', ip: [cidr], outboundTag: 'direct' });
  }

  const lb = settings.loadBalance && typeof settings.loadBalance === 'object' ? settings.loadBalance : null;
  const lbSelectors = lb && lb.enabled && Array.isArray(lb.nodeIds)
    ? lb.nodeIds.map((id) => `node-${id}`).filter((t) => supportedTagsSet.has(t))
    : [];
  const useBalancer = Boolean(lb && lb.enabled && lbSelectors.length >= 2);
  const balancers = useBalancer ? [{
    tag: 'sayeban-lb',
    selector: lbSelectors,
    strategy: { type: lb.strategy === 'round_robin' ? 'roundRobin' : 'random' },
  }] : [];

  if (routingMode === 'smart') {
    if (rulesCfg.adBlock !== false) {
      const adDomains = [...toXrayDomainEntries(adsSeed)];
      if (geositeExists) adDomains.unshift('geosite:category-ads-all');
      routeRules.push({ type: 'field', domain: adDomains, outboundTag: 'block' });
    }
    if (proxyParsed.domains.length) {
      routeRules.push({ type: 'field', domain: toXrayDomainEntries(proxyParsed.domains), ...(useBalancer && selectedTag === 'auto' ? { balancerTag: 'sayeban-lb' } : { outboundTag: proxyTargetTag }) });
    }
    if (proxyParsed.cidrs.length) {
      routeRules.push({ type: 'field', ip: proxyParsed.cidrs, ...(useBalancer && selectedTag === 'auto' ? { balancerTag: 'sayeban-lb' } : { outboundTag: proxyTargetTag }) });
    }
    if (directParsed.domains.length) {
      routeRules.push({ type: 'field', domain: toXrayDomainEntries(directParsed.domains), outboundTag: 'direct' });
    }
    if (directParsed.cidrs.length) {
      routeRules.push({ type: 'field', ip: directParsed.cidrs, outboundTag: 'direct' });
    }
    if (rulesCfg.iranDirect !== false && !settings.killSwitch) {
      const iranDomains = [...toXrayDomainEntries(iranSeed), 'regexp:.*\\.ir$'];
      if (geositeExists) iranDomains.unshift('geosite:ir');
      routeRules.push({ type: 'field', domain: iranDomains, outboundTag: 'direct' });
      if (geoipExists) {
        routeRules.push({ type: 'field', ip: ['geoip:ir'], outboundTag: 'direct' });
      }
    }
  }

  const finalOutbound = (routingMode === 'direct' && !settings.killSwitch) ? 'direct' : proxyTargetTag;
  if (useBalancer && finalOutbound !== 'direct' && selectedTag === 'auto') {
    routeRules.push({ type: 'field', port: '0-65535', balancerTag: 'sayeban-lb' });
  } else {
    routeRules.push({ type: 'field', port: '0-65535', outboundTag: finalOutbound });
  }

  const remoteDns = String(settings.remoteDns || '1.1.1.1').trim() || '1.1.1.1';
  const splitDns = settings.splitDns && typeof settings.splitDns === 'object' ? settings.splitDns : null;
  const dnsServers = [];
  if (splitDns && splitDns.enabled) {
    if (splitDns.domesticDns) {
      dnsServers.push({ address: splitDns.domesticDns, domains: ['regexp:.*\\.ir$', ...toXrayDomainEntries(iranSeed)] });
    }
    if (splitDns.aiDns) {
      dnsServers.push({ address: splitDns.aiDns, domains: ['domain:openai.com', 'domain:chatgpt.com', 'domain:claude.ai', 'domain:anthropic.com'] });
    }
    if (splitDns.streamingDns) {
      dnsServers.push({ address: splitDns.streamingDns, domains: ['domain:youtube.com', 'domain:googlevideo.com', 'domain:netflix.com', 'domain:spotify.com'] });
    }
    if (splitDns.workDns && Array.isArray(splitDns.workDomains) && splitDns.workDomains.length) {
      dnsServers.push({ address: splitDns.workDns, domains: toXrayDomainEntries(splitDns.workDomains) });
    }
    dnsServers.push(splitDns.defaultDns || remoteDns, 'localhost');
  } else {
    dnsServers.push(remoteDns, 'localhost');
  }

  for (const sp of siteProfiles) {
    if (sp.dns) {
      dnsServers.unshift({ address: sp.dns, domains: [`domain:${sp.domain}`] });
    }
  }
  if (bootstrapIp) {
    dnsServers.push({ address: bootstrapIp, domains: [] });
  }

  return {
    config: {
      log: { loglevel: 'info' },
      dns: {
        servers: dnsServers,
        queryStrategy: settings.ipv6 === false ? 'UseIPv4' : 'UseIP',
        ...(splitDns && splitDns.cacheEnabled === false ? { disableCache: true } : {}),
      },
      inbounds,
      outbounds,
      routing: {
        domainStrategy: 'IPIfNonMatch',
        ...(balancers.length ? { balancers } : {}),
        rules: routeRules,
      },
    },
    proxyTargetTag,
    unsupportedProtocols,
  };
}

module.exports = {
  buildXrayConfig,
  convertNodeToXrayOutbound,
  convertWireguardToXrayOutbound,
};
