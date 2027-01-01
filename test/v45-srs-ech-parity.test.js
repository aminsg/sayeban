'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');

const { normalizeEchConfig, extractEchFromDohJson, lookupEchConfig, applyEchToSingBoxOutbound } = require('../src/ech-helper');
const { buildConfig } = require('../src/config');
const { generateSayebanCloudPanelBundle } = require('../src/sayeban-cloud-panel');
const { NetworkBlackBox } = require('../src/intelligence/network-history');

const SAMPLE_ECH = 'AEX+DQBBuwAgACBfQ2Nsb3VkZmxhcmUgRUNIIFRlc3QgS2V5IDAxMjM0NTY3ODk=';

test('ech-helper normalizes, extracts, looks up DoH type 65 records, and injects into sing-box TLS', async () => {
  assert.equal(normalizeEchConfig(`"${SAMPLE_ECH}"`), SAMPLE_ECH);
  assert.equal(normalizeEchConfig('too-short'), '');

  const parsed = extractEchFromDohJson({
    Answer: [
      { type: 65, data: `1 . alpn="h3,h2" ipv4hint="1.1.1.1" ech="${SAMPLE_ECH}"` },
    ],
  });
  assert.equal(parsed.found, true);
  assert.equal(parsed.echConfig, SAMPLE_ECH);

  const mockFetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ Answer: [{ type: 65, data: `1 . ech=${SAMPLE_ECH}` }] }),
  });
  const res = await lookupEchConfig('cloudflare.com', { fetchFn: mockFetch });
  assert.equal(res.ok, true);
  assert.equal(res.found, true);
  assert.equal(res.echConfig, SAMPLE_ECH);

  const tlsOb = { type: 'vless', tls: { enabled: true, server_name: 'edge.example.com' } };
  assert.equal(applyEchToSingBoxOutbound(tlsOb, SAMPLE_ECH), true);
  assert.equal(tlsOb.tls.ech.enabled, true);
  assert.deepEqual(tlsOb.tls.ech.config, [SAMPLE_ECH]);

  const realityOb = { type: 'vless', tls: { enabled: true, reality: { enabled: true, public_key: 'abc' } } };
  assert.equal(applyEchToSingBoxOutbound(realityOb, SAMPLE_ECH), false);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-v45-ech-'));
  try {
    const cfg = buildConfig({
      routingMode: 'smart',
      nodes: [{
        id: 'ech1',
        name: 'ECH Node',
        protocol: 'vless',
        host: 'edge.example.com',
        port: 443,
        echConfig: SAMPLE_ECH,
        outbound: {
          type: 'vless',
          server: 'edge.example.com',
          server_port: 443,
          uuid: '11111111-1111-4111-8111-111111111111',
          tls: { enabled: true, server_name: 'edge.example.com' },
        },
      }],
      settings: {},
      rules: { iranDirect: false, adBlock: false, directDomains: [], proxyDomains: [], blockDomains: [], appRules: [] },
    }, { runtimeDir: dir, resourcesDir: path.join(__dirname, '..'), mixedPort: 2080, apiPort: 9090, apiSecret: 't', skipRemoteRuleSets: true });
    const out = cfg.outbounds.find((o) => o.tag === 'node-ech1');
    assert.ok(out && out.tls && out.tls.ech && out.tls.ech.enabled === true);
    assert.deepEqual(out.tls.ech.config, [SAMPLE_ECH]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Sayeban Cloud Panel supports multi-relay backupDomains cleanly without legacy branding', () => {
  const bundle = generateSayebanCloudPanelBundle({
    workerHost: 'primary.example.com',
    backupDomains: ['relay1.example.com', 'relay2.example.com'],
    cleanIps: ['104.16.132.229'],
    ports: [443],
    enableVless: true,
    enableTrojan: false,
  });
  assert.ok(bundle.workerScript.includes('relay1.example.com'));
  assert.ok(bundle.workerScript.includes('relay2.example.com'));
  assert.equal(/zeus/i.test(bundle.workerScript), false);
});

test('NetworkBlackBox tracks hourly operator stability and flags peak-hour quarantine', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sayeban-v45-hb-'));
  try {
    const bb = new NetworkBlackBox(dir);
    bb.recordHourlySample('n-peak', { operator: 'irancell', ok: false, hour: 21 });
    bb.recordHourlySample('n-peak', { operator: 'irancell', ok: false, hour: 21 });
    bb.recordHourlySample('n-peak', { operator: 'irancell', ok: false, hour: 21 });
    bb.recordHourlySample('n-peak', { operator: 'irancell', ok: true, latencyMs: 120, hour: 4 });
    const qPeak = bb.shouldQuarantineNode('n-peak', { operator: 'irancell', hour: 21 });
    const qNight = bb.shouldQuarantineNode('n-peak', { operator: 'irancell', hour: 4 });
    assert.equal(qPeak.quarantine, true);
    assert.equal(qNight.quarantine, false);
    const stats = bb.getHourlyOperatorStats('n-peak', 'irancell');
    assert.equal(stats['n-peak'].irancell['4'].avgLatencyMs, 120);
    assert.equal(stats['n-peak'].irancell['21'].successRate, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Android SingBoxConfigBuilder eliminates blocking remote GitHub .srs URLs and stays JVM-isolated', () => {
  const builderPath = path.join(__dirname, '..', 'android/app/src/main/java/ir/sayeban/vpn/config/SingBoxConfigBuilder.kt');
  const srsMgrPath = path.join(__dirname, '..', 'android/app/src/main/java/ir/sayeban/vpn/tools/SrsRuleSetManager.kt');
  const builderSrc = fs.readFileSync(builderPath, 'utf8');
  const srsSrc = fs.readFileSync(srsMgrPath, 'utf8');

  assert.equal(builderSrc.includes('raw.githubusercontent.com'), false, 'SingBoxConfigBuilder must never emit blocking raw.githubusercontent.com rule-sets');
  assert.equal(builderSrc.includes('import android.'), false, 'SingBoxConfigBuilder must remain JVM-isolated');
  assert.ok(builderSrc.includes('"local"'));
  assert.ok(builderSrc.includes('fakeip-dns'));
  assert.ok(builderSrc.includes('ProtocolType.HYSTERIA'));
  assert.ok(builderSrc.includes('ProtocolType.SHADOWTLS'));
  assert.ok(builderSrc.includes('"ech"'));
  assert.ok(srsSrc.includes('cdn.jsdelivr.net'));
  assert.ok(srsSrc.includes('fastly.jsdelivr.net'));
});
