'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');

const { Store } = require('../src/store');
const { buildXrayConfig } = require('../src/xray-config');
const { buildMihomoConfig } = require('../src/mihomo-config');
const { runNodeAudit, repairNodeAudit } = require('../src/intelligence/node-audit');
const { runPrivacySecurityAudit } = require('../src/security/privacy-audit');

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-v44-'));
}

test('Xray and Mihomo builders emit blockQuic UDP/443 rule and Xray tunes fragment bounds safely', () => {
  const node = {
    id: 'n1',
    name: 'Edge-1',
    protocol: 'vless',
    host: 'edge.example.com',
    port: 443,
    outbound: {
      type: 'vless',
      server: 'edge.example.com',
      server_port: 443,
      uuid: '11111111-1111-4111-8111-111111111111',
      tls: { enabled: true, server_name: 'edge.example.com' },
    },
  };
  const state = {
    routingMode: 'smart',
    nodes: [node],
    settings: {
      blockQuic: true,
      fragmentEnabled: true,
      fragmentPackets: '1-3',
      fragmentLength: '20-50',
      fragmentInterval: '5-15',
    },
    rules: { iranDirect: false, adBlock: false, directDomains: [], proxyDomains: [], blockDomains: [], appRules: [] },
  };
  const xray = buildXrayConfig(state, { selectedTag: 'node-n1', mixedPort: 2080, apiPort: 9090, resourcesDir: path.join(__dirname, '..') });
  assert.ok(xray.config.routing.rules.some((r) => r.network === 'udp' && String(r.port) === '443' && r.outboundTag === 'block'));
  const fragOut = xray.config.outbounds.find((o) => o.tag === 'frag');
  assert.ok(fragOut);
  assert.equal(fragOut.settings.fragment.packets, '1-3');
  assert.equal(fragOut.settings.fragment.length, '20-50');
  assert.equal(fragOut.settings.fragment.interval, '5-15');

  // Invalid values fall back safely
  const xraySafe = buildXrayConfig({
    ...state,
    settings: { blockQuic: false, fragmentPackets: 'bad', fragmentLength: 'evil!', fragmentInterval: '999999' },
  }, { selectedTag: 'node-n1', mixedPort: 2080, apiPort: 9090, resourcesDir: path.join(__dirname, '..') });
  const fragSafe = xraySafe.config.outbounds.find((o) => o.tag === 'frag');
  assert.equal(fragSafe.settings.fragment.packets, 'tlshello');
  assert.equal(fragSafe.settings.fragment.length, '10-20');
  assert.equal(fragSafe.settings.fragment.interval, '10-20');

  const mihomo = buildMihomoConfig(state, { selectedTag: 'node-n1', mixedPort: 2080, apiPort: 9090, resourcesDir: path.join(__dirname, '..') });
  assert.ok(Array.isArray(mihomo.config.rules));
  assert.ok(mihomo.config.rules.includes('AND,((NETWORK,UDP),(DST-PORT,443)),REJECT'));
});

test('runNodeAudit detects compatibility, duplicates, warnings, and repairNodeAudit remaps selected safely', () => {
  const dir = makeTempDir();
  try {
    const store = new Store(dir);
    const n1 = store.addNode({
      name: 'Dup-Slow',
      protocol: 'vless',
      host: '1.2.3.4',
      port: 443,
      outbound: {
        type: 'vless',
        server: '1.2.3.4',
        server_port: 443,
        uuid: '11111111-1111-4111-8111-111111111111',
        tls: { enabled: true, insecure: true },
      },
    });
    const n2 = store.addNode({
      name: 'Dup-Fast',
      protocol: 'vless',
      host: '1.2.3.4',
      port: 443,
      outbound: {
        type: 'vless',
        server: '1.2.3.4',
        server_port: 443,
        uuid: '11111111-1111-4111-8111-111111111111',
        tls: { enabled: true, insecure: true },
      },
    });
    const broken = store.addNode({
      name: 'Broken-AnyTLS',
      protocol: 'anytls',
      host: 'bad.example.com',
      port: 443,
      outbound: {
        type: 'anytls',
        server: 'bad.example.com',
        server_port: 443,
      },
    });
    const st = store.get();
    st.selected = n1.id;
    st.results[n1.id] = { ok: true, tcp: 420, history: [{ ok: true, tcp: 420 }, { ok: true, tcp: 430 }] };
    st.results[n2.id] = { ok: true, tcp: 85, history: [{ ok: true, tcp: 82 }, { ok: true, tcp: 88 }] };
    store.save();

    const audit = runNodeAudit(store.get());
    assert.equal(audit.summary.total, 3);
    assert.equal(audit.summary.duplicateGroupCount, 1);
    assert.equal(audit.summary.duplicateNodeCount, 1);
    assert.equal(audit.summary.brokenCount, 1);
    assert.equal(audit.summary.insecureCount, 2);
    assert.equal(audit.summary.missingUtlsCount, 2);
    assert.equal(audit.duplicateGroups[0].keepId, n2.id);

    const n1Info = audit.nodes.find((x) => x.id === n1.id);
    assert.ok(n1Info.warnings.some((w) => w.code === 'ip_without_sni'));
    assert.ok(n1Info.warnings.some((w) => w.code === 'insecure_tls'));

    const fixed = repairNodeAudit(store, { dedupe: true, removeBroken: true });
    assert.equal(fixed.removedDuplicates, 1);
    assert.equal(fixed.removedBroken, 1);
    assert.equal(fixed.remaining, 1);
    assert.equal(fixed.selected, n2.id);
    assert.equal(store.get().nodes.some((n) => n.id === broken.id), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('runPrivacySecurityAudit includes anti-DPI blockQuic, fragment, and insecure TLS checks', () => {
  const dir = makeTempDir();
  try {
    const store = new Store(dir);
    store.get().settings = { ...(store.get().settings || {}), blockQuic: true, fragmentEnabled: true };
    store.save();
    store.addNode({
      name: 'Insecure-Node',
      protocol: 'vless',
      host: 'a.example.com',
      port: 443,
      outbound: {
        type: 'vless',
        server: 'a.example.com',
        server_port: 443,
        uuid: '11111111-1111-4111-8111-111111111111',
        tls: { enabled: true, insecure: true },
      },
    });
    const report = runPrivacySecurityAudit({ store });
    const byId = Object.fromEntries(report.checks.map((c) => [c.id, c]));
    assert.equal(byId['block-quic-dpi'].severity, 'pass');
    assert.equal(byId['tls-fragment'].severity, 'pass');
    assert.equal(byId['node-tls-verify'].severity, 'warn');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
