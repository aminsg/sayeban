'use strict';

const crypto = require('crypto');
const dns = require('dns');
const {
  runDnsWorkbench,
  checkTcpPort,
  checkUdpDnsProbe,
  inspectTlsEndpoint,
  detectInterfaceInfo,
  getDefaultGateway,
  probeMtuSummary,
} = require('../diagnostics/network-diagnostics');
const { runQuicHttp3Test } = require('../v32-suite');

function withTimeout(promise, ms, fallback = { ok: false, status: 'failed', error: 'timeout' }) {
  let timer;
  return Promise.race([
    promise.catch((err) => ({ ok: false, status: 'failed', error: err.message || 'probe_error' })),
    new Promise((resolve) => {
      timer = setTimeout(() => resolve(fallback), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

async function runWithConcurrency(tasks, limit = 4, signal = null) {
  const results = new Array(tasks.length);
  let cursor = 0;
  const worker = async () => {
    while (cursor < tasks.length) {
      if (signal && signal.aborted) break;
      const idx = cursor;
      cursor += 1;
      results[idx] = await tasks[idx]();
    }
  };
  const count = Math.max(1, Math.min(limit, tasks.length));
  await Promise.all(Array.from({ length: count }, () => worker()));
  return results;
}

function computeJitterAndLoss(samples) {
  const arr = Array.isArray(samples) ? samples : [];
  const valid = arr.filter((s) => s && Number.isFinite(s.elapsedMs));
  const okSamples = valid.filter((s) => s.ok);
  if (!arr.length) {
    return {
      avgLatencyMs: null,
      jitterMs: null,
      packetLossPct: null,
      sampleCount: 0,
      okCount: 0,
    };
  }
  const packetLossPct = Number((((arr.length - okSamples.length) / arr.length) * 100).toFixed(1));
  if (okSamples.length < 2) {
    return {
      avgLatencyMs: okSamples.length ? Math.round(okSamples[0].elapsedMs) : null,
      jitterMs: null,
      packetLossPct,
      sampleCount: arr.length,
      okCount: okSamples.length,
    };
  }
  const vals = okSamples.map((s) => s.elapsedMs);
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  let diffSum = 0;
  for (let i = 1; i < vals.length; i += 1) diffSum += Math.abs(vals[i] - vals[i - 1]);
  return {
    avgLatencyMs: Math.round(avg),
    jitterMs: Math.round(diffSum / (vals.length - 1)),
    packetLossPct,
    sampleCount: arr.length,
    okCount: okSamples.length,
  };
}

function detectNetworkChange(prevFingerprint, nextFingerprint) {
  if (!prevFingerprint || !nextFingerprint) {
    return { changed: false, reasons: [] };
  }
  const reasons = [];
  if (prevFingerprint.networkId !== nextFingerprint.networkId) reasons.push('network_id_changed');
  if (prevFingerprint.primaryIface !== nextFingerprint.primaryIface) reasons.push('interface_changed');
  if (prevFingerprint.subnet !== nextFingerprint.subnet) reasons.push('subnet_changed');
  if (prevFingerprint.gateway !== nextFingerprint.gateway) reasons.push('gateway_changed');
  if (prevFingerprint.ipv4Available !== nextFingerprint.ipv4Available) reasons.push('ipv4_state_changed');
  if (prevFingerprint.ipv6Available !== nextFingerprint.ipv6Available) reasons.push('ipv6_state_changed');
  return { changed: reasons.length > 0, reasons };
}

/**
 * Collects real OS network context + bounded connectivity probes with profiles
 * (fast vs deep), cancellation support, concurrency limit, controlled same-IP SNI
 * comparison, QUIC/HTTP3/HTTP2 check, optional MTU/PMTU probe, jitter & packet loss.
 */
async function collectNetworkFingerprint({
  systemProxyActive = false,
  fast = false,
  profile = null,
  signal = null,
  concurrency = 4,
} = {}) {
  const resolvedProfile = profile || (fast ? 'fast' : 'deep');
  const startedAt = Date.now();
  const ifaceInfo = detectInterfaceInfo();
  const gateway = await getDefaultGateway().catch(() => null);
  let dnsServers = [];
  try { dnsServers = dns.getServers() || []; } catch {}

  const ipv4Iface = ifaceInfo.interfaces.find((x) => x.family === 'IPv4') || null;
  const ipv6Iface = ifaceInfo.interfaces.find((x) => x.family === 'IPv6') || null;
  const primaryIp = (ipv4Iface && ipv4Iface.address) || (ipv6Iface && ipv6Iface.address) || 'local';
  const primaryIface = (ipv4Iface && ipv4Iface.name) || (ipv6Iface && ipv6Iface.name) || 'default';
  const subnet = primaryIp.includes('.') ? `${primaryIp.split('.').slice(0, 3).join('.')}.0/24` : primaryIp;
  const networkId = `net-${crypto.createHash('sha1').update(`${primaryIface}|${subnet}|${gateway ? gateway.gateway : ''}`).digest('hex').slice(0, 10)}`;

  let probes = {};
  let summaryMetrics = {
    avgLatencyMs: null,
    jitterMs: null,
    packetLossPct: null,
    throughputMbps: null,
    measurementStatus: 'unprobed',
    sampleCount: 0,
    okCount: 0,
    methodology: null,
  };

  if (resolvedProfile !== 'fast' && !(signal && signal.aborted)) {
    const tasks = [
      () => withTimeout(runDnsWorkbench('www.google.com', { resolvers: ['1.1.1.1', '8.8.8.8'], timeoutMs: 3000 }), 3600),
      () => withTimeout(checkTcpPort('1.1.1.1', 443, 2500), 3000),
      () => withTimeout(checkTcpPort('8.8.8.8', 443, 2500), 3000),
      () => withTimeout(checkUdpDnsProbe('1.1.1.1', 53, 2400), 2800),
      // Controlled same-IP SNI comparison: Cloudflare IP 1.1.1.1 with benign vs filtered SNI
      () => withTimeout(inspectTlsEndpoint('1.1.1.1', { port: 443, servername: 'www.cloudflare.com', timeoutMs: 3000 }), 3500),
      () => withTimeout(inspectTlsEndpoint('1.1.1.1', { port: 443, servername: 'www.youtube.com', timeoutMs: 3000 }), 3500),
      () => withTimeout(inspectTlsEndpoint('www.youtube.com', { port: 443, servername: 'www.youtube.com', timeoutMs: 3000 }), 3500),
      () => withTimeout(runQuicHttp3Test({ host: '1.1.1.1', timeoutMs: 2200 }), 3000),
      () => (resolvedProfile === 'deep'
        ? withTimeout(probeMtuSummary('1.1.1.1'), 4500, { ok: false, status: 'inconclusive', error: 'mtu_timeout' })
        : Promise.resolve(null)),
    ];

    const [
      dnsProbe,
      tcpCf,
      tcpG,
      udpDns,
      tlsCfBenign,
      tlsSameIpProbe,
      tlsYt,
      quicProbe,
      mtuProbe,
    ] = await runWithConcurrency(tasks, concurrency, signal);

    const sameIpSni = (tlsCfBenign && tlsSameIpProbe)
      ? {
        ip: '1.1.1.1',
        controlSni: 'www.cloudflare.com',
        testSni: 'www.youtube.com',
        controlOk: Boolean(tlsCfBenign.ok),
        testOk: Boolean(tlsSameIpProbe.ok),
        testStage: tlsSameIpProbe.stage || null,
        sameIpMismatch: Boolean(tlsCfBenign.ok && !tlsSameIpProbe.ok),
        alpn: tlsCfBenign.alpn || '',
      }
      : null;

    const tcpSamples = [tcpCf, tcpG].filter(Boolean);
    const stats = computeJitterAndLoss(tcpSamples);
    summaryMetrics = {
      ...stats,
      throughputMbps: null,
      measurementStatus: tcpSamples.length ? 'measured' : 'unprobed',
      methodology: tcpSamples.length ? 'tcp_handshake_sample' : null,
    };

    probes = {
      dns: dnsProbe || null,
      tcpCloudflare: tcpCf || null,
      tcpGoogle: tcpG || null,
      udpDns: udpDns || null,
      tlsCloudflare: tlsCfBenign || null,
      tlsYoutube: tlsYt || null,
      sameIpSni,
      http2Supported: Boolean(tlsCfBenign && tlsCfBenign.alpn === 'h2'),
      quic: quicProbe || null,
      mtu: mtuProbe || null,
    };
  }

  return {
    networkId,
    profile: resolvedProfile,
    aborted: Boolean(signal && signal.aborted),
    timestamp: Date.now(),
    durationMs: Date.now() - startedAt,
    connectionType: /wi-?fi|wlan|wl/i.test(primaryIface)
      ? 'wifi'
      : (/eth|en|lan/i.test(primaryIface) ? 'ethernet' : (/rmnet|wwan|cell|tun/i.test(primaryIface) ? 'mobile' : 'unknown')),
    primaryIface,
    subnet,
    gateway: gateway ? gateway.gateway : null,
    dnsServers,
    ipv4Available: ifaceInfo.hasIpv4,
    ipv6Available: ifaceInfo.hasIpv6,
    interfaceCount: ifaceInfo.interfaces.length,
    systemProxyActive: Boolean(systemProxyActive),
    summaryMetrics,
    probes,
  };
}

module.exports = {
  collectNetworkFingerprint,
  detectNetworkChange,
  computeJitterAndLoss,
};
