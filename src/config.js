'use strict';

const fs = require('fs');
const path = require('path');
const { domainToASCII } = require('url');
const { ensureDir } = require('./paths');

const FALLBACK_IRAN = ['aparat.com', 'digikala.com', 'divar.ir', 'filimo.com', 'namava.ir', 'varzesh3.com', 'snapp.ir', 'alibaba.ir', 'cafebazaar.ir'];
const FALLBACK_ADS = ['doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'adnxs.com', 'criteo.com', 'taboola.com', 'outbrain.com', 'yektanet.com'];

function readSeed(resourcesDir, name, fallback) {
  try {
    const file = path.join(resourcesDir, 'seed', name);
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).map((l) => l.trim().toLowerCase());
    const list = lines.filter((l) => l && !l.startsWith('#') && /^[a-z0-9.-]+$/.test(l));
    return list.length ? Array.from(new Set(list)) : fallback;
  } catch {
    return fallback;
  }
}

function normalizeDomain(input) {
  let s = String(input || '').trim().toLowerCase();
  if (!s || s.startsWith('#')) return '';
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
  s = s.split('/')[0].split('?')[0].split('#')[0];
  if (s.includes('@')) s = s.split('@').pop();
  if (s.startsWith('[')) return '';
  s = s.replace(/:\d+$/, '');
  s = s.replace(/^\*\./, '').replace(/^\.+/, '').replace(/\.+$/, '');
  if (!s || /\s/.test(s)) return '';
  if (s.includes('..')) return '';
  const ascii = domainToASCII(s);
  return (ascii || s).toLowerCase();
}

function isIpCidr(raw) {
  let s = String(raw || '').trim();
  if (!s || s.startsWith('#')) return null;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(s)) s += '/32';
  const v4 = s.match(/^(\d{1,3}(?:\.\d{1,3}){3})\/(\d{1,2})$/);
  if (v4) {
    const parts = v4[1].split('.').map(Number);
    if (parts.some((p) => p < 0 || p > 255) || Number(v4[2]) > 32) return null;
    return s;
  }
  if (/^[0-9a-fA-F:]+(\/\d{1,3})?$/.test(s) && s.includes(':')) {
    if (!s.includes('/')) s += '/128';
    const prefix = Number(s.split('/')[1]);
    if (prefix < 0 || prefix > 128) return null;
    return s.toLowerCase();
  }
  return null;
}

/** Split user input (array or newline text) into domains and IP/CIDR entries. */
function parseDomainEntries(input) {
  const lines = Array.isArray(input) ? input : String(input || '').split(/\r?\n/);
  const domains = [];
  const cidrs = [];
  const seen = new Set();
  for (const line of lines) {
    const raw = String(line || '').trim();
    if (!raw || raw.startsWith('#')) continue;
    const cidr = isIpCidr(raw);
    if (cidr) {
      if (!seen.has(`ip:${cidr}`)) {
        seen.add(`ip:${cidr}`);
        cidrs.push(cidr);
      }
      continue;
    }
    const domain = normalizeDomain(raw);
    if (domain && !seen.has(`d:${domain}`)) {
      seen.add(`d:${domain}`);
      domains.push(domain);
    }
  }
  return { domains, cidrs };
}

function domainRuleFields(domains, cidrs, extra = {}) {
  const rule = { ...extra };
  if (domains.length) {
    rule.domain = domains;
    rule.domain_suffix = domains.map((d) => `.${d}`);
  }
  if (cidrs.length) rule.ip_cidr = cidrs;
  return rule;
}

function writeRuleSets(runtimeDir, state, resourcesDir) {
  const rulesDir = ensureDir(path.join(runtimeDir, 'rules'));
  const iran = readSeed(resourcesDir, 'iran-domains.txt', FALLBACK_IRAN).filter((d) => d !== 'ir');
  const ads = readSeed(resourcesDir, 'ads-domains.txt', FALLBACK_ADS);
  const iranFile = path.join(rulesDir, 'iran-domains.json');
  const adsFile = path.join(rulesDir, 'ads-domains.json');
  fs.writeFileSync(iranFile, JSON.stringify({
    version: 5,
    rules: [{
      domain: iran,
      domain_suffix: ['.ir', ...iran.map((d) => `.${d}`)],
    }],
  }));
  fs.writeFileSync(adsFile, JSON.stringify({
    version: 5,
    rules: [{
      domain: ads,
      domain_suffix: ads.map((d) => `.${d}`),
    }],
  }));
  return { iranFile, adsFile };
}

function cleanPort(value, fallback, min = 1024, max = 65535) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) return fallback;
  return n;
}

function appRuleToRoute(rule) {
  const raw = String(rule.process || '').trim();
  if (!raw) return null;
  const action = ['direct', 'proxy', 'block'].includes(rule.action) ? rule.action : 'proxy';
  const isPath = /[\\/]/.test(raw);
  const matchFields = {};
  if (isPath) {
    matchFields.process_path = raw;
  } else {
    const names = [raw];
    if (process.platform === 'win32' && !/\.exe$/i.test(raw)) names.push(`${raw}.exe`);
    matchFields.process_name = names;
  }
  if (action === 'block') return { ...matchFields, action: 'reject' };
  return { ...matchFields, action: 'route', outbound: action === 'direct' ? 'direct' : 'proxy' };
}

function normalizeStateForConfig(state) {
  const rules = state.rules || {};
  return {
    direct: parseDomainEntries(rules.directDomains),
    proxy: parseDomainEntries(rules.proxyDomains),
    block: parseDomainEntries(rules.blockDomains),
    appRules: Array.isArray(rules.appRules) ? rules.appRules.filter((r) => r && String(r.process || '').trim()) : [],
    iranDirect: rules.iranDirect !== false,
    adBlock: rules.adBlock !== false,
  };
}

function buildConfig(state, opts) {
  const { runtimeDir, resourcesDir, mixedPort, apiPort, apiSecret, nodeTags = [], selectedTag = 'auto' } = opts;
  const settings = state.settings || {};
  const mode = settings.mode || 'system';
  const routingMode = ['smart', 'global', 'direct'].includes(state.routingMode) ? state.routingMode : 'smart';
  const rules = normalizeStateForConfig(state);
  const { iranFile, adsFile } = writeRuleSets(runtimeDir, state, resourcesDir);

  const inbounds = [{
    type: 'mixed',
    tag: 'mixed-in',
    listen: settings.allowLan ? '0.0.0.0' : '127.0.0.1',
    listen_port: mixedPort,
  }];
  if (settings.authEnabled && settings.authUser && settings.authPass) {
    inbounds[0].users = [{ username: String(settings.authUser), password: String(settings.authPass) }];
  }
  if (mode === 'tun') {
    inbounds.push({
      type: 'tun',
      tag: 'tun-in',
      interface_name: process.platform === 'darwin' ? 'utun233' : 'Sayeban',
      address: settings.ipv6 === false
        ? ['172.19.0.1/30']
        : ['172.19.0.1/30', 'fdfe:dcba:9876::1/126'],
      mtu: 9000,
      auto_route: true,
      strict_route: true,
      stack: ['system', 'gvisor', 'mixed'].includes(settings.tunStack) ? settings.tunStack : 'mixed',
    });
  }

  const outbounds = [
    {
      type: 'selector',
      tag: 'proxy',
      outbounds: ['auto', ...nodeTags],
      default: selectedTag,
    },
    {
      type: 'urltest',
      tag: 'auto',
      outbounds: nodeTags,
      url: settings.testUrl || 'https://cp.cloudflare.com/generate_204',
      interval: '10m',
      tolerance: 50,
    },
  ];
  for (const node of (state.nodes || [])) {
    if (!node.outbound) continue;
    outbounds.push({ ...node.outbound, tag: `node-${node.id}` });
  }
  outbounds.push({ type: 'direct', tag: 'direct' });

  const routeRules = [{ action: 'sniff' }];
  if (mode === 'tun') {
    routeRules.push({ protocol: 'dns', action: 'hijack-dns' });
  }
  if (routingMode === 'smart' && rules.adBlock) {
    routeRules.push({ rule_set: 'geosite-category-ads-all', action: 'reject' });
  }
  if (rules.block.domains.length || rules.block.cidrs.length) {
    routeRules.push(domainRuleFields(rules.block.domains, rules.block.cidrs, { action: 'reject' }));
  }
  for (const appRule of rules.appRules) {
    const rr = appRuleToRoute(appRule);
    if (rr) routeRules.push(rr);
  }
  if (routingMode === 'smart') {
    if (rules.proxy.domains.length || rules.proxy.cidrs.length) {
      routeRules.push(domainRuleFields(rules.proxy.domains, rules.proxy.cidrs, { action: 'route', outbound: 'proxy' }));
    }
    if (rules.direct.domains.length || rules.direct.cidrs.length) {
      routeRules.push(domainRuleFields(rules.direct.domains, rules.direct.cidrs, { action: 'route', outbound: 'direct' }));
    }
    if (rules.iranDirect) {
      routeRules.push({ rule_set: ['geosite-ir', 'geoip-ir'], action: 'route', outbound: 'direct' });
    }
  }
  routeRules.push({ ip_is_private: true, action: 'route', outbound: 'direct' });

  const remoteDns = String(settings.remoteDns || '1.1.1.1').trim() || '1.1.1.1';
  const dnsRules = [];
  if (routingMode === 'smart') {
    if (rules.direct.domains.length) {
      dnsRules.push({ domain: rules.direct.domains, domain_suffix: rules.direct.domains.map((d) => `.${d}`), action: 'route', server: 'dns-local' });
    }
    if (rules.iranDirect) {
      dnsRules.push({ rule_set: ['geosite-ir', 'geoip-ir'], action: 'route', server: 'dns-local' });
    }
  }

  const config = {
    log: { level: 'debug', timestamp: true },
    experimental: {
      clash_api: {
        external_controller: `127.0.0.1:${apiPort}`,
        secret: apiSecret,
      },
    },
    dns: {
      servers: [
        { type: 'local', tag: 'dns-local' },
        {
          type: 'https',
          tag: 'dns-remote',
          server: remoteDns,
          detour: routingMode === 'direct' ? 'direct' : 'proxy',
          domain_resolver: 'dns-local',
        },
      ],
      rules: dnsRules,
      final: routingMode === 'direct' ? 'dns-local' : 'dns-remote',
      strategy: settings.ipv6 === false ? 'ipv4_only' : 'prefer_ipv4',
    },
    inbounds,
    outbounds,
    route: {
      auto_detect_interface: true,
      default_domain_resolver: 'dns-local',
      rule_set: [
        { type: 'local', format: 'source', tag: 'iran-domains', path: iranFile },
        { type: 'local', format: 'source', tag: 'ads-domains', path: adsFile },
        ...(rules.iranDirect ? [
          { type: 'remote', format: 'binary', tag: 'geosite-ir', url: 'https://raw.githubusercontent.com/Chocolate4U/Iran-sing-box-rules/rule-set/geosite-ir.srs' },
          { type: 'remote', format: 'binary', tag: 'geoip-ir', url: 'https://raw.githubusercontent.com/Chocolate4U/Iran-sing-box-rules/rule-set/geoip-ir.srs' },
        ] : []),
        ...(rules.adBlock && routingMode === 'smart' ? [
          { type: 'remote', format: 'binary', tag: 'geosite-category-ads-all', url: 'https://raw.githubusercontent.com/Chocolate4U/Iran-sing-box-rules/rule-set/geosite-category-ads-all.srs' },
        ] : []),
      ],
      rules: routeRules,
      final: routingMode === 'direct' ? 'direct' : 'proxy',
    },
  };
  config.experimental = { ...(config.experimental || {}), cache_file: { enabled: true } };

  return config;
}

module.exports = {
  buildConfig,
  writeRuleSets,
  normalizeDomain,
  parseDomainEntries,
  cleanPort,
  appRuleToRoute,
};
