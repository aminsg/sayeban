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
} = require('../diagnostics/network-diagnostics');

/**
 * Collects real OS network context + bounded connectivity probes with confidence & timing.
 */
async function collectNetworkFingerprint({ systemProxyActive = false, fast = false } = {}) {
  const startedAt = Date.now();
  const ifaceInfo = detectInterfaceInfo();
  const gateway = await getDefaultGateway().catch(() => null);
  let dnsServers = [];
  try { dnsServers = dns.getServers() || []; } catch {}

  const primaryIp = (ifaceInfo.interfaces.find((x) => x.family === 'IPv4') || {}).address || 'local';
  const primaryIface = (ifaceInfo.interfaces.find((x) => x.family === 'IPv4') || {}).name || 'default';
  const subnet = primaryIp.includes('.') ? `${primaryIp.split('.').slice(0, 3).join('.')}.0/24` : primaryIp;
  const networkId = `net-${crypto.createHash('sha1').update(`${primaryIface}|${subnet}|${gateway ? gateway.gateway : ''}`).digest('hex').slice(0, 10)}`;

  let probes = {};
  if (!fast) {
    const [dnsProbe, tcp1111, tcp8888, udp53, tlsCf, tlsGoogle] = await Promise.all([
      runDnsWorkbench('www.google.com', { resolvers: ['1.1.1.1', '8.8.8.8'], timeoutMs: 3000 }),
      checkTcpPort('1.1.1.1', 443, 2800),
      checkTcpPort('8.8.8.8', 443, 2800),
      checkUdpDnsProbe('1.1.1.1', 53, 2400),
      inspectTlsEndpoint('1.1.1.1', { port: 443, servername: 'www.cloudflare.com', timeoutMs: 3200 }),
      inspectTlsEndpoint('www.youtube.com', { port: 443, servername: 'www.youtube.com', timeoutMs: 3200 }),
    ]);
    probes = {
      dns: dnsProbe,
      tcpCloudflare: tcp1111,
      tcpGoogle: tcp8888,
      udpDns: udp53,
      tlsCloudflare: tlsCf,
      tlsYoutube: tlsGoogle,
    };
  }

  return {
    networkId,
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
    probes,
  };
}

module.exports = { collectNetworkFingerprint };
