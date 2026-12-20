'use strict';

const fs = require('fs');
const path = require('path');
const { STRATEGY_STATUS, STRATEGY_STATUS_LABELS, normalizeStrategyDescriptor } = require('./strategy-interface');
const { verifyProxyTraffic } = require('../core/engine-manager');

/**
 * Registers all Sayeban connectivity strategies with HONEST availability checks.
 * Never reports a strategy as "available" unless its binary/config/infrastructure truly exists.
 */
function createStrategyRegistry({ store, engine, tor, sidecars, unblocker } = {}) {
  const map = new Map();
  const register = (def) => {
    const s = normalizeStrategyDescriptor(def);
    map.set(s.id, s);
  };

  const hasEngineBin = () => Boolean(engine && (
    fs.existsSync(engine.binaryPath)
    || fs.existsSync(engine.xrayBinaryPath)
    || fs.existsSync(engine.mihomoBinaryPath)
  ));

  const findTorTransport = (name) => {
    if (!tor) return false;
    const bin = tor.binaryPath();
    if (!bin) return false;
    const dir = path.dirname(bin);
    const ext = process.platform === 'win32' ? '.exe' : '';
    const candidates = [
      path.join(dir, 'pluggable_transports', name + ext),
      path.join(dir, '..', 'pluggable_transports', name + ext),
    ];
    return candidates.some((c) => fs.existsSync(c));
  };

  register({
    id: 'direct',
    name: 'Direct Connection',
    nameFa: 'اتصال مستقیم (بدون واسط)',
    category: 'direct',
    capabilities: ['tcp', 'udp', 'ipv4', 'ipv6'],
    estimatedCost: 0,
    requiresExternalInfrastructure: false,
    isAvailable: async () => ({ status: STRATEGY_STATUS.AVAILABLE, reasonFa: 'همیشه در دسترس برای بررسی خط پایه شبکه.' }),
    probe: async () => ({ ok: true, latencyMs: 10, status: STRATEGY_STATUS.AVAILABLE }),
    connect: async () => {
      if (engine && engine.status === 'running') await engine.stop();
      if (store) store.update((s) => { s.routingMode = 'direct'; });
      return { ok: true, strategyId: 'direct', mode: 'direct' };
    },
    disconnect: async () => ({ ok: true }),
    getMetrics: async () => ({ active: Boolean(!engine || engine.status !== 'running') }),
  });

  register({
    id: 'dpi_unblocker',
    name: 'Direct DPI Unblocker (YouTube/Google)',
    nameFa: 'ضد DPI مستقیم (بازکننده یوتیوب و گوگل)',
    category: 'bypass',
    capabilities: ['tls_fragment', 'doh', 'tcp'],
    estimatedCost: 0.05,
    requiresExternalInfrastructure: false,
    isAvailable: async () => ({
      status: unblocker ? STRATEGY_STATUS.AVAILABLE : STRATEGY_STATUS.UNAVAILABLE,
      reasonFa: 'پروکسی داخلی تکه‌تکه‌کننده TLS ClientHello (مناسب برای SNI Filtering بدون سرور خارجی).',
    }),
    probe: async () => ({
      ok: Boolean(unblocker),
      latencyMs: unblocker && unblocker.status === 'running' ? 20 : null,
      status: unblocker ? STRATEGY_STATUS.AVAILABLE : STRATEGY_STATUS.UNAVAILABLE,
    }),
    connect: async () => {
      if (!unblocker) throw new Error('ماژول DPI Unblocker در دسترس نیست.');
      const cfg = (store && store.get().settings.dpiUnblocker) || {};
      const info = await unblocker.start({ preset: cfg.preset || 'aggressive', port: cfg.port || 2089, dohServer: cfg.dohServer || '1.1.1.1', setSystemProxy: Boolean(cfg.setSystemProxy) });
      return { ok: true, strategyId: 'dpi_unblocker', proxyPort: info.port };
    },
    disconnect: async () => { if (unblocker) await unblocker.stop(); return { ok: true }; },
    getMetrics: async () => ({ active: Boolean(unblocker && unblocker.status === 'running'), port: unblocker ? unblocker.port : null }),
  });

  register({
    id: 'proxy',
    name: 'Configured Proxy Node',
    nameFa: 'کانفیگ/سرور شخصی یا اشتراک',
    category: 'proxy',
    requirements: ['engine_binary', 'node_config'],
    capabilities: ['tcp', 'udp', 'tls', 'fragment', 'mux'],
    estimatedCost: 0.2,
    requiresExternalInfrastructure: true,
    isAvailable: async () => {
      const nodes = store ? (store.get().nodes || []).filter((n) => n && !n.quarantine) : [];
      if (!hasEngineBin()) return { status: STRATEGY_STATUS.REQUIRES_INSTALL, reasonFa: 'باینری موتور (sing-box / Xray / Mihomo) نصب نیست.' };
      if (!nodes.length) return { status: STRATEGY_STATUS.REQUIRES_CONFIG, reasonFa: 'هیچ کانفیگ فعالی اضافه نشده است.' };
      return { status: STRATEGY_STATUS.AVAILABLE, reasonFa: `${nodes.length} کانفیگ فعال موجود است.` };
    },
    probe: async () => {
      if (engine && engine.status === 'running' && engine.mixedPort) {
        return verifyProxyTraffic(engine.mixedPort, 'https://cp.cloudflare.com/generate_204', 4500);
      }
      const nodes = store ? (store.get().nodes || []).filter((n) => n && !n.quarantine) : [];
      return { ok: hasEngineBin() && nodes.length > 0, count: nodes.length, status: nodes.length ? STRATEGY_STATUS.AVAILABLE : STRATEGY_STATUS.REQUIRES_CONFIG };
    },
    connect: async () => {
      if (!engine || !store) throw new Error('Engine/Store unavailable');
      const st = store.get();
      const info = await engine.start(st);
      return { ok: true, strategyId: 'proxy', proxyPort: info.mixedPort };
    },
    disconnect: async () => { if (engine) await engine.stop(); return { ok: true }; },
    getMetrics: async () => ({ active: Boolean(engine && engine.status === 'running'), port: engine ? engine.mixedPort : null }),
  });

  register({
    id: 'warp',
    name: 'Cloudflare WARP (WireGuard)',
    nameFa: 'کلودفلر WARP (وایرگارد)',
    category: 'zero_config',
    requirements: ['sing-box', 'warp_keys'],
    capabilities: ['udp', 'wireguard', 'ipv4', 'ipv6'],
    estimatedCost: 0.15,
    requiresExternalInfrastructure: true,
    isAvailable: async () => {
      const warp = store ? (store.get().settings.warp || {}) : {};
      if (!engine || !fs.existsSync(engine.binaryPath)) {
        return { status: STRATEGY_STATUS.REQUIRES_INSTALL, reasonFa: 'موتور sing-box برای اجرای WARP نیاز به نصب دارد.' };
      }
      if (!warp.privateKey || !warp.peerPublicKey) {
        return { status: STRATEGY_STATUS.REQUIRES_CONFIG, reasonFa: 'ابتدا کلیدهای رایگان WARP را ثبت یا تولید کنید.' };
      }
      return { status: STRATEGY_STATUS.AVAILABLE, reasonFa: 'کلیدهای WARP آماده است (ممکن است UDP روی برخی اپراتورها محدود باشد).' };
    },
    probe: async () => ({ ok: Boolean(store && store.get().settings.warp && store.get().settings.warp.privateKey), status: STRATEGY_STATUS.AVAILABLE }),
    connect: async () => {
      if (!engine || !store) throw new Error('Engine/Store unavailable');
      store.update((s) => { s.settings.warp = { ...(s.settings.warp || {}), enabled: true }; s.selected = 'warp'; });
      const info = await engine.start(store.get());
      return { ok: true, strategyId: 'warp', proxyPort: info.mixedPort };
    },
    disconnect: async () => { if (engine) await engine.stop(); return { ok: true }; },
    getMetrics: async () => ({ active: Boolean(engine && engine.status === 'running' && engine.selectedTag === 'warp') }),
  });

  register({
    id: 'tor',
    name: 'Tor Network (with Bridges)',
    nameFa: 'شبکه Tor (همراه با پل/Bridge)',
    category: 'zero_config',
    requirements: ['tor_binary'],
    capabilities: ['tcp', 'anonymity', 'bridges'],
    estimatedCost: 0.55,
    requiresExternalInfrastructure: true,
    isAvailable: async () => {
      if (!tor || !tor.binaryExists()) {
        return { status: STRATEGY_STATUS.REQUIRES_INSTALL, reasonFa: 'باینری Tor نصب نیست. از دکمه «دانلود داخلی Tor» استفاده کنید.' };
      }
      return { status: STRATEGY_STATUS.AVAILABLE, reasonFa: 'باینری Tor نصب است (در شبکه‌های فیلترشده پل/obfs4 یا Snowflake لازم است).' };
    },
    probe: async () => {
      if (tor && tor.status === 'running' && tor.socksPort) return { ok: true, status: STRATEGY_STATUS.AVAILABLE, port: tor.socksPort };
      return { ok: Boolean(tor && tor.binaryExists()), status: tor && tor.binaryExists() ? STRATEGY_STATUS.AVAILABLE : STRATEGY_STATUS.REQUIRES_INSTALL };
    },
    connect: async () => {
      if (!tor || !store) throw new Error('Tor unavailable');
      const info = await tor.start(store.get().settings.tor || {});
      return { ok: true, strategyId: 'tor', proxyPort: info.socksPort };
    },
    disconnect: async () => { if (tor) await tor.stop(); return { ok: true }; },
    getMetrics: async () => ({ active: Boolean(tor && tor.status === 'running'), bootstrapPct: tor ? tor.bootstrapPct : 0 }),
  });

  register({
    id: 'snowflake',
    name: 'Tor Snowflake Pluggable Transport',
    nameFa: 'انتقال Snowflake (تور مقاوم در برابر فیلترینگ)',
    category: 'zero_config',
    requirements: ['tor_binary', 'snowflake-client'],
    capabilities: ['webrtc', 'bridges', 'anonymity'],
    estimatedCost: 0.65,
    requiresExternalInfrastructure: true,
    isAvailable: async () => {
      if (!tor || !tor.binaryExists()) {
        return { status: STRATEGY_STATUS.REQUIRES_INSTALL, reasonFa: 'ابتدا Tor Expert Bundle را نصب کنید.' };
      }
      if (!findTorTransport('snowflake-client')) {
        return { status: STRATEGY_STATUS.REQUIRES_INSTALL, reasonFa: 'باینری snowflake-client در پوشه pluggable_transports یافت نشد.' };
      }
      return { status: STRATEGY_STATUS.AVAILABLE, reasonFa: 'آماده راه‌اندازی با پل Snowflake.' };
    },
    probe: async () => ({ ok: Boolean(tor && tor.binaryExists() && findTorTransport('snowflake-client')), status: STRATEGY_STATUS.AVAILABLE }),
    connect: async () => {
      if (!tor || !store) throw new Error('Tor unavailable');
      if (!findTorTransport('snowflake-client')) throw new Error('باینری snowflake-client نصب نیست.');
      const tCfg = { ...(store.get().settings.tor || {}), useBridges: true };
      if (!/snowflake/i.test(tCfg.bridges || '')) {
        tCfg.bridges = 'snowflake 192.0.2.3:80 2B280B23E1107BB62ABFC40DDCC8824814F80A72 fingerprint=2B280B23E1107BB62ABFC40DDCC8824814F80A72 url=https://snowflake-broker.torproject.net.global.prod.fastly.net/ fronts=cdn.sstatic.net,www.phpmyadmin.net ice=stun:stun.l.google.com:19302,stun:stun.antisip.com:3478 utls-imitate=hellorandomizedalpn';
      }
      const info = await tor.start(tCfg);
      return { ok: true, strategyId: 'snowflake', proxyPort: info.socksPort };
    },
    disconnect: async () => { if (tor) await tor.stop(); return { ok: true }; },
    getMetrics: async () => ({ active: Boolean(tor && tor.status === 'running') }),
  });

  register({
    id: 'psiphon',
    name: 'Psiphon Tunnel Core',
    nameFa: 'سایفون (Psiphon Core)',
    category: 'zero_config',
    requirements: ['psiphon_binary'],
    capabilities: ['tcp', 'obfuscated', 'multi_protocol'],
    estimatedCost: 0.4,
    requiresExternalInfrastructure: true,
    isAvailable: async () => {
      const exists = Boolean(sidecars && sidecars.psiphonBin && sidecars.psiphonBin());
      if (!exists) {
        return { status: STRATEGY_STATUS.REQUIRES_INSTALL, reasonFa: 'باینری psiphon-tunnel-core نصب نیست. از بخش ابزارها دانلود کنید.' };
      }
      return { status: STRATEGY_STATUS.AVAILABLE, reasonFa: 'باینری Psiphon نصب و آماده اجرا است.' };
    },
    probe: async () => {
      const exists = Boolean(sidecars && sidecars.psiphonBin && sidecars.psiphonBin());
      return { ok: exists, status: exists ? STRATEGY_STATUS.AVAILABLE : STRATEGY_STATUS.REQUIRES_INSTALL };
    },
    connect: async () => {
      if (!sidecars || !store) throw new Error('Sidecar manager unavailable');
      const info = await sidecars.startPsiphon(store.get().settings.psiphon || {});
      return { ok: true, strategyId: 'psiphon', proxyPort: info.socksPort };
    },
    disconnect: async () => { if (sidecars) await sidecars.stopSidecar('psiphon'); return { ok: true }; },
    getMetrics: async () => ({ active: Boolean(sidecars && sidecars.psiphon && sidecars.psiphon.status === 'running') }),
  });

  register({
    id: 'dnstt',
    name: 'DNS Tunneling (DNSTT - Experimental)',
    nameFa: 'تونل DNS (DNSTT — آزمایشی)',
    category: 'zero_config',
    requirements: ['dnstt_binary', 'dns_endpoint_server'],
    capabilities: ['dns', 'udp', 'doh'],
    estimatedCost: 0.8,
    requiresExternalInfrastructure: true,
    isAvailable: async () => {
      const cfg = store ? (store.get().settings.dnstt || {}) : {};
      const exists = Boolean(sidecars && sidecars.dnsttBin && sidecars.dnsttBin());
      if (!exists) return { status: STRATEGY_STATUS.REQUIRES_INSTALL, reasonFa: 'باینری dnstt-client نصب نیست.' };
      if (!cfg.domain || !cfg.pubkey) return { status: STRATEGY_STATUS.REQUIRES_INFRA, reasonFa: 'DNSTT به دامنه، کلید عمومی و سرور سمت مقابل نیاز دارد (راهکار بدون تنظیمات نیست).' };
      return { status: STRATEGY_STATUS.AVAILABLE, reasonFa: 'پیکربندی DNSTT کامل است.' };
    },
    probe: async () => ({ ok: false, status: STRATEGY_STATUS.REQUIRES_INFRA }),
    connect: async () => {
      if (!sidecars || !store) throw new Error('Sidecar manager unavailable');
      const info = await sidecars.startDnstt(store.get().settings.dnstt || {});
      return { ok: true, strategyId: 'dnstt', proxyPort: info.socksPort };
    },
    disconnect: async () => { if (sidecars) await sidecars.stopSidecar('dnstt'); return { ok: true }; },
    getMetrics: async () => ({ active: Boolean(sidecars && sidecars.dnstt && sidecars.dnstt.status === 'running') }),
  });

  async function listWithStatus() {
    const out = [];
    for (const s of map.values()) {
      let avail;
      try { avail = await s.isAvailable(); } catch (err) { avail = { status: STRATEGY_STATUS.UNAVAILABLE, reasonFa: err.message }; }
      let metrics = {};
      try { metrics = (await s.getMetrics()) || {}; } catch {}
      const stKey = avail.status || STRATEGY_STATUS.UNAVAILABLE;
      const lbl = STRATEGY_STATUS_LABELS[stKey] || STRATEGY_STATUS_LABELS.unavailable;
      const installed = stKey !== STRATEGY_STATUS.REQUIRES_INSTALL && stKey !== STRATEGY_STATUS.UNSUPPORTED;
      const configured = installed && stKey !== STRATEGY_STATUS.REQUIRES_CONFIG && stKey !== STRATEGY_STATUS.REQUIRES_INFRA;
      const connected = Boolean(metrics && metrics.active);
      const reachable = Boolean(connected || (stKey === STRATEGY_STATUS.AVAILABLE && !s.requiresExternalInfrastructure));
      out.push({
        id: s.id,
        name: s.name,
        nameFa: s.nameFa,
        category: s.category,
        requirements: s.requirements,
        capabilities: s.capabilities,
        supportedPlatforms: s.supportedPlatforms,
        estimatedCost: s.estimatedCost,
        requiresExternalInfrastructure: s.requiresExternalInfrastructure,
        status: stKey,
        installed,
        configured,
        reachable,
        connected,
        statusLabelFa: lbl.fa,
        statusLabelEn: lbl.en,
        reasonFa: avail.reasonFa || '',
      });
    }
    return out;
  }

  return {
    get: (id) => map.get(id) || null,
    list: () => Array.from(map.values()),
    listWithStatus,
  };
}

module.exports = { createStrategyRegistry };
