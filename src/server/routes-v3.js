'use strict';

const { defaultState } = require('../store');
const {
  runDnsWorkbench,
  checkTcpPort,
  checkUdpDnsProbe,
  inspectTlsEndpoint,
  probeMtuSummary,
  runHttpCheck,
} = require('../diagnostics/network-diagnostics');
const { analyzeWithNetworkDoctor } = require('../intelligence/network-doctor');
const { runPrivacySecurityAudit } = require('../security/privacy-audit');
const path = require('path');
const net = require('net');
const { randomId } = require('../store');
const { buildEncryptedQrFrames, decodeEncryptedQrPayload, computeStabilityScore } = require('../crypto-qr-sync');
const { runNodeAudit, repairNodeAudit } = require('../intelligence/node-audit');
const { lookupEchConfig } = require('../ech-helper');
const {
  PADDING_PROFILES,
  DEFAULT_DNS_POOL,
  buildXhttpFallbackNode,
  validateRelayChain,
} = require('../anti-dpi-v43');
const { parseAnyContent } = require('../importer');
const { buildConfig, normalizeDomain } = require('../config');
const { buildXrayConfig } = require('../xray-config');
const { buildMihomoConfig } = require('../mihomo-config');
const { buildHysteriaConfigYaml, buildGostConfigJson } = require('../v22-suite');
const {
  lintRoutingRules,
  applyRuleConflictFixes,
  runQuicHttp3Test,
  runCoreBenchmark,
  encryptSyncBundle,
  decryptSyncBundle,
  pushSyncToWebDav,
  pullSyncFromWebDav,
  pushSyncToGist,
  pullSyncFromGist,
  applySyncPayloadToStore,
} = require('../v32-suite');
const {
  AMNEZIA_PRESETS,
  parseWireGuardConf,
  exportNodeToWireGuardConf,
  buildWireGuardShareLink,
  buildMobileWireGuardPreset,
  resolveExtendedCoreRelease,
  runExtendedCoresStatus,
  createSayebanPack,
  inspectSayebanPack,
  openSayebanPack,
} = require('../v33-suite');
const { analyzeConfigCompatibility, annotateNodeCoreMeta } = require('../intelligence/core-compatibility');
const { USAGE_PROFILES } = require('../intelligence/learning-engine');
const { evaluatePredictiveFailover } = require('../intelligence/ace-engine');
const {
  computeNodeQualityScore,
  buildSmartServerGroups,
  diffSubscriptionNodes,
  buildPrivacyAuditSummary,
} = require('../intelligence/quality-intelligence');
const {
  SLIPNET_PROTOCOLS,
  scanDnsResolvers,
  parseSlipnetUri,
  exportSlipnetUri,
  runComprehensiveRescueTest,
  filterTrafficFlows,
  enrichTrafficFlows,
  exportFlowsAsCsv,
  exportFlowsAsHar,
  exportFlowsAsPcap,
  applyHttpsUnlockSettings,
} = require('../v34-suite');
const { listBinariesStatus, runVerifiedBinaryInstall, installGeoDatabase, rollbackBinary } = require('../binary-hub');
const { PUBLIC_FREE_FEEDS, harvestFreeConfigs } = require('../free-access');
const { validateExternalUrl } = require('../security/url-validator');
const {
  DEFAULT_FREE_FEED_SCHEDULE,
  DEFAULT_WATCHDOG,
  DEFAULT_DATA_QUOTA,
  getDataQuotaStatus,
  updateDataQuotaCounters,
  DEFAULT_GLOBAL_HOTKEYS,
  normalizeGlobalHotkeys,
  SystemNicMonitor,
  buildHourlyComparison,
  applyTopNKeepFilter,
  exportFullProfileBundle,
  importFullProfileBundle,
} = require('../v35-suite');
const {
  DEFAULT_AETHER_SETTINGS,
  DEFAULT_FIREFOX_VPN_SETTINGS,
  FIREFOX_VPN_LOCATIONS,
  normalizeAetherSettings,
  normalizeFirefoxVpnSettings,
  syncFirefoxCoreConfig,
  probeFirefoxDashboard,
  fetchFirefoxLocations,
  pingFirefoxLocationsOnCore,
  selectFirefoxLocationOnCore,
  setFirefoxPowerOnCore,
  testFirefoxConnectionOnCore,
  retryFirefoxConnectionOnCore,
  startFirefoxSignIn,
  pollFirefoxSignIn,
  answerFirefoxSignIn,
  cancelFirefoxSignIn,
  addFirefoxAccountOnCore,
  activateFirefoxAccount,
  setFirefoxAccountEnabled,
  refreshFirefoxAccount,
  reorderFirefoxAccounts,
  removeFirefoxAccountOnCore,
  fetchRiseupVpnNodes,
  upsertLocalSocksNode,
  ConfiglessVpnManager,
} = require('../configless-vpns');
const {
  CLOUDFLARE_TLS_PORTS,
  UTLS_FINGERPRINTS,
  ALPN_OPTIONS,
  FRAGMENT_PRESETS,
  THEME_ACCENTS,
  generateSayebanCloudPanelBundle,
  verifyCloudflareCredentials,
  deployWorkerToCloudflare,
  probeWorkerHealth,
  pushWorkerLiveSettings,
} = require('../sayeban-cloud-panel');

function probeSocks5Port(port, hostAddr = '127.0.0.1', timeoutMs = 2500) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const sock = net.connect({ host: hostAddr, port: Number(port) });
    let done = false;
    let socks5Ready = false;
    const finish = (ok, err = '') => {
      if (done) return;
      done = true;
      try { sock.destroy(); } catch {}
      resolve({ ok, socks5Ready, latencyMs: Date.now() - t0, error: err || undefined });
    };
    sock.setTimeout(timeoutMs);
    sock.once('connect', () => {
      try { sock.write(Buffer.from([0x05, 0x01, 0x00])); } catch { finish(true); }
    });
    sock.once('data', (chunk) => {
      socks5Ready = Boolean(chunk && chunk.length >= 2 && chunk[0] === 0x05);
      finish(true);
    });
    sock.once('timeout', () => finish(false, 'timeout'));
    sock.once('error', (e) => finish(false, e.message || 'unreachable'));
  });
}

/**
 * Modular HTTP route handler for Sayeban 3.0 features & Settings Reset.
 * Keeps src/server.js lean and all legacy APIs backward compatible.
 */
function createV3Router({
  store,
  engine,
  tor,
  sidecars,
  unblocker,
  ace,
  registry,
  capabilities,
  blackBox,
  vault,
  tester,
  resourcesDir,
  dataDir,
  host,
  sendJson,
  httpError,
  readBody,
  broadcastState,
  restartIfRunning,
  publicState,
  pushNotification,
  installers = {},
  slipnetRunners = null,
  nicMonitor = null,
  runFreeFeedMaintenance = null,
  runWatchdogCheck = null,
}) {
  const localNicMonitor = nicMonitor || new SystemNicMonitor();
  const localConfigless = new ConfiglessVpnManager({
    supervisor: sidecars && sidecars.supervisor ? sidecars.supervisor : null,
    resourcesDir: resourcesDir || '',
  });
  return async function handleV3(req, res, url, segments) {
    const method = req.method;
    const resource = segments[1];
    const rest = segments.slice(2);

    // Settings / GFW / Factory Reset (fixes broken configs caused by GFW rule bloat)
    if (resource === 'settings' && rest[0] === 'reset' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const scope = ['gfw', 'settings', 'factory'].includes(body.scope) ? body.scope : 'gfw';
      const fresh = defaultState();

      if (scope === 'gfw') {
        store.update((s) => {
          s.rules = {
            ...fresh.rules,
            iranDirect: true,
            adBlock: false,
            directDomains: [],
            proxyDomains: [],
            blockDomains: [],
            appRules: [],
          };
          s.settings.gfwRulesMeta = null;
          s.settings.fragmentEnabled = false;
          s.settings.recordFragment = false;
          if (s.settings.splitDns) {
            s.settings.splitDns = { ...s.settings.splitDns, enabled: false };
          }
        });
        if (blackBox) {
          blackBox.record('settings_reset_gfw', {
            severity: 'info',
            summaryFa: 'قوانین GFW و مسیریابی به حالت تمیز بازنشانی شد (کانفیگ‌ها حفظ شدند).',
          });
        }
        if (pushNotification) pushNotification('بازنشانی قوانین GFW', 'تمام قوانین GFW و Split-DNS پاک‌سازی شدند؛ سرورهای شما دست‌نخورده ماندند.', 'ok');
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, scope, warning, state: publicState() });
      }

      if (scope === 'settings') {
        const currentLang = (store.get().settings && store.get().settings.language) || 'fa';
        store.update((s) => {
          const keepCustomThemes = Array.isArray(s.settings && s.settings.customThemes) ? s.settings.customThemes : [];
          s.routingMode = fresh.routingMode;
          s.rules = fresh.rules;
          s.settings = {
            ...fresh.settings,
            language: currentLang,
            customThemes: keepCustomThemes,
          };
        });
        if (blackBox) {
          blackBox.record('settings_reset_default', {
            severity: 'warning',
            summaryFa: 'تمام تنظیمات برنامه به پیش‌فرض کارخانه بازنشانی شد (سرورها و اشتراک‌ها حفظ شدند).',
          });
        }
        if (pushNotification) pushNotification('بازنشانی تنظیمات', 'تمام تنظیمات به پیش‌فرض بازگشت؛ سرورها و اشتراک‌ها حفظ شدند.', 'ok');
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, scope, warning, state: publicState() });
      }

      // Full Factory Reset
      if (!body.confirmFactory) {
        return httpError(res, 400, 'برای ریست کامل کارخانه تأیید صریح لازم است.');
      }
      try { if (engine) await engine.stop(); } catch {}
      try { if (tor) await tor.stop(); } catch {}
      try { if (sidecars) await sidecars.stopAll(); } catch {}
      try { if (unblocker) await unblocker.stop(); } catch {}
      store.update((s) => {
        Object.keys(s).forEach((k) => delete s[k]);
        Object.assign(s, fresh);
      });
      if (blackBox) {
        blackBox.clear();
        blackBox.record('factory_reset', { severity: 'warning', summaryFa: 'بازنشانی کامل کارخانه انجام شد.' });
      }
      broadcastState();
      return sendJson(res, 200, { ok: true, scope, state: publicState() });
    }

    if (resource !== 'v3') return false;

    const sub = rest[0] || '';
    const sub2 = rest[1] || '';

    if (sub === 'capabilities' && method === 'GET') {
      return sendJson(res, 200, {
        ok: true,
        engines: capabilities ? capabilities.listCapabilities() : [],
        activeCore: (store.get().settings && store.get().settings.coreType) || 'sing-box',
      });
    }

    if (sub === 'compatibility') {
      const capsList = capabilities ? capabilities.listCapabilities() : [];
      const installedCores = {};
      capsList.forEach((c) => { installedCores[c.id] = Boolean(c.installed); });
      const st = store.get();
      const preferredCore = (st.settings && st.settings.coreType) || 'sing-box';
      const mode = (st.settings && st.settings.mode) || 'system';

      if (method === 'GET') {
        const items = (st.nodes || []).map((n) => analyzeConfigCompatibility(n, {
          installedCores,
          preferredCore,
          mode,
        }));
        return sendJson(res, 200, { ok: true, items, total: items.length });
      }
      if (sub2 === 'analyze' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const node = body.nodeId ? store.findNode(body.nodeId) : body.node;
        if (!node) return httpError(res, 404, 'کانفیگ پیدا نشد');
        const analysis = body.persist
          ? annotateNodeCoreMeta(node, { installedCores, preferredCore, mode })
          : analyzeConfigCompatibility(node, { installedCores, preferredCore, mode });
        if (body.persist) store.save();
        return sendJson(res, 200, { ok: true, analysis });
      }
    }

    if (sub === 'strategies' && method === 'GET') {
      const items = registry ? await registry.listWithStatus() : [];
      return sendJson(res, 200, { ok: true, items });
    }

    if (sub === 'verify-traffic' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const targetUrl = String(body.url || 'https://cp.cloudflare.com/generate_204');
      const result = await ace.verifyActiveTraffic(
        targetUrl,
        Math.max(2500, Math.min(12000, Number(body.timeoutMs) || 6000)),
        {
          measureThroughput: Boolean(body.measureThroughput),
          throughputUrl: typeof body.throughputUrl === 'string' && body.throughputUrl ? body.throughputUrl : undefined,
        },
      );
      return sendJson(res, 200, { ok: true, result });
    }

    if (sub === 'ace') {
      if (sub2 === 'status' && method === 'GET') {
        return sendJson(res, 200, { ok: true, ace: ace.statusInfo() });
      }
      if (sub2 === 'analyze' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const profile = ['fast', 'standard', 'deep'].includes(body.profile)
          ? body.profile
          : (body.fast ? 'fast' : 'deep');
        const status = await ace.analyze({ fast: profile === 'fast', profile });
        broadcastState();
        return sendJson(res, 200, { ok: true, ace: status });
      }
      if (sub2 === 'autopilot' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const profile = ['fast', 'standard', 'deep'].includes(body.profile)
          ? body.profile
          : (body.fast ? 'fast' : 'deep');
        const status = await ace.runAutoPilot({
          allowConnect: body.allowConnect !== false,
          profile,
          measureThroughput: Boolean(body.measureThroughput),
        });
        broadcastState();
        return sendJson(res, 200, { ok: true, ace: status, state: publicState() });
      }
      if (sub2 === 'cancel' && method === 'POST') {
        return sendJson(res, 200, { ok: true, ace: ace.cancel() });
      }
    }

    if (sub === 'diagnostics') {
      const body = await readBody(req).catch(() => ({}));
      if (sub2 === 'dns' && method === 'POST') {
        const r = await runDnsWorkbench(body.domain || 'www.google.com', { recordType: body.recordType || 'A' });
        return sendJson(res, 200, r);
      }
      if (sub2 === 'tcp' && method === 'POST') {
        const r = await checkTcpPort(body.host || '1.1.1.1', body.port || 443, body.timeoutMs || 3500);
        return sendJson(res, 200, r);
      }
      if (sub2 === 'udp' && method === 'POST') {
        const r = await checkUdpDnsProbe(body.server || '1.1.1.1', body.port || 53, body.timeoutMs || 2500);
        return sendJson(res, 200, r);
      }
      if (sub2 === 'tls' && method === 'POST') {
        const r = await inspectTlsEndpoint(body.host || 'www.cloudflare.com', { port: body.port || 443, servername: body.servername || '' });
        return sendJson(res, 200, r);
      }
      if (sub2 === 'mtu' && method === 'POST') {
        const r = await probeMtuSummary(body.target || '1.1.1.1');
        return sendJson(res, 200, r);
      }
      if (sub2 === 'http' && method === 'POST') {
        const r = await runHttpCheck(body.url || 'https://cp.cloudflare.com/generate_204');
        return sendJson(res, 200, r);
      }
    }

    if (sub === 'blackbox') {
      if (sub2 === 'clear' && method === 'POST') {
        return sendJson(res, 200, blackBox.clear());
      }
      if (sub2 === 'export' && method === 'GET') {
        return sendJson(res, 200, blackBox.exportMaskedReport({
          acePhase: ace.phase,
          detection: ace.lastDetection,
        }));
      }
      if (method === 'GET') {
        const severity = url.searchParams.get('severity') || '';
        const limit = Number(url.searchParams.get('limit')) || 80;
        return sendJson(res, 200, { ok: true, events: blackBox.list({ severity, limit }) });
      }
    }

    if (sub === 'doctor' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      if (body.runScan) {
        await ace.analyze({ fast: false });
      }
      const verifyResult = engine && engine.status === 'running'
        ? await ace.verifyActiveTraffic('https://cp.cloudflare.com/generate_204', 4500)
        : ace.lastVerify;
      const report = analyzeWithNetworkDoctor({
        fingerprint: ace.lastFingerprint,
        detection: ace.lastDetection,
        verifyResult,
        store,
        engine,
        tor,
        sidecars,
      });
      return sendJson(res, 200, report);
    }

    if (sub === 'security' && sub2 === 'audit' && method === 'GET') {
      return sendJson(res, 200, runPrivacySecurityAudit({ store, engine, tor, vault, host }));
    }

    if (sub === 'vault' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      try {
        const action = String(body.action || 'status');
        if (action === 'status') return sendJson(res, 200, { ok: true, vault: vault.status() });
        if (action === 'unlock' || action === 'init') return sendJson(res, 200, { ...vault.initOrUnlock(body.passphrase), vault: vault.status() });
        if (action === 'lock') return sendJson(res, 200, { ...vault.lock(), vault: vault.status() });
        if (action === 'set') return sendJson(res, 200, { ...vault.set(body.name, body.value), vault: vault.status() });
        return httpError(res, 400, 'عملیات Vault نامعتبر است.');
      } catch (err) {
        return httpError(res, 400, err.message);
      }
    }

    /* ---------------------- v3.2 Suite Endpoints ---------------------- */

    if (sub === 'rules' && sub2 === 'lint' && method === 'GET') {
      return sendJson(res, 200, lintRoutingRules(store.get()));
    }

    if (sub === 'rules' && sub2 === 'lint-fix' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const mode = ['smart', 'prefer_proxy', 'prefer_direct'].includes(body.mode) ? body.mode : 'smart';
      store.update((s) => {
        s.rules = applyRuleConflictFixes(s.rules, (s.settings && s.settings.siteProfiles) || [], mode);
      });
      if (blackBox) {
        blackBox.record('rules_lint_fixed', { severity: 'info', summaryFa: 'تداخل‌های قوانین مسیریابی به‌صورت خودکار اصلاح شدند.' });
      }
      const warning = await restartIfRunning();
      broadcastState();
      return sendJson(res, 200, { ok: true, warning, lint: lintRoutingRules(store.get()), state: publicState() });
    }

    if (sub === 'site-profiles') {
      if (!sub2 && method === 'GET') {
        const items = ((store.get().settings || {}).siteProfiles) || [];
        return sendJson(res, 200, { ok: true, items });
      }
      if (!sub2 && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const domain = normalizeDomain(body.domain);
        if (!domain) return httpError(res, 400, 'دامنه معتبر نیست (مثلاً youtube.com).');
        const action = ['proxy', 'direct', 'block', 'warp'].includes(body.action) ? body.action : 'proxy';
        const dnsVal = String(body.dns || '').trim();
        const note = String(body.note || '').trim().slice(0, 120);
        let saved;
        store.update((s) => {
          const list = Array.isArray(s.settings.siteProfiles) ? [...s.settings.siteProfiles] : [];
          const existingIdx = list.findIndex((p) => p && normalizeDomain(p.domain) === domain);
          saved = {
            id: existingIdx >= 0 ? list[existingIdx].id : `sp_${randomId(8)}`,
            domain,
            action,
            dns: dnsVal,
            note,
            enabled: body.enabled !== false,
            updatedAt: Date.now(),
          };
          if (existingIdx >= 0) list[existingIdx] = saved;
          else list.unshift(saved);
          s.settings.siteProfiles = list.slice(0, 200);
        });
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, item: saved, items: store.get().settings.siteProfiles, warning, state: publicState() });
      }
      if (sub2 && method === 'DELETE') {
        store.update((s) => {
          const list = Array.isArray(s.settings.siteProfiles) ? s.settings.siteProfiles : [];
          s.settings.siteProfiles = list.filter((p) => p && p.id !== sub2);
        });
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, items: store.get().settings.siteProfiles, warning, state: publicState() });
      }
    }

    if (sub === 'diagnostics' && sub2 === 'quic' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const r = await runQuicHttp3Test({ host: body.host || 'cloudflare.com', timeoutMs: body.timeoutMs || 2500 });
      return sendJson(res, 200, r);
    }

    if (sub === 'benchmark' && sub2 === 'cores' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const st = store.get();
      const targetId = String(body.nodeId || st.selected || '').trim();
      const node = (st.nodes || []).find((n) => n.id === targetId) || (st.nodes || [])[0] || null;
      const report = await runCoreBenchmark({
        node,
        state: st,
        capabilities: capabilities ? capabilities.listCapabilities() : [],
        tester,
        buildConfig,
        buildXrayConfig,
        buildMihomoConfig,
        buildHysteriaConfigYaml,
        buildGostConfigJson,
        resourcesDir: resourcesDir || '',
        runtimeDir: dataDir ? path.join(dataDir, 'runtime') : '',
        timeoutMs: Math.max(1500, Math.min(8000, Number(body.timeoutMs) || 3500)),
      });
      return sendJson(res, 200, report);
    }

    if (sub === 'sync') {
      const body = await readBody(req).catch(() => ({}));
      const sub3 = rest[2] || '';
      try {
        if (sub2 === 'export' && method === 'POST') {
          const envelope = encryptSyncBundle(store.get(), body.passphrase);
          return sendJson(res, 200, { ok: true, envelope });
        }
        if (sub2 === 'import' && method === 'POST') {
          const data = decryptSyncBundle(body.envelope, body.passphrase);
          applySyncPayloadToStore(store, data);
          if (blackBox) blackBox.record('sync_imported', { severity: 'info', summaryFa: 'پروفایل رمزنگاری‌شده بازیابی شد.' });
          const warning = await restartIfRunning();
          broadcastState();
          return sendJson(res, 200, { ok: true, nodesCount: (data.nodes || []).length, warning, state: publicState() });
        }
        if (sub2 === 'webdav' && sub3 === 'push' && method === 'POST') {
          const out = await pushSyncToWebDav({
            url: body.url,
            username: body.username,
            password: body.password,
            state: store.get(),
            passphrase: body.passphrase,
          });
          if (blackBox) blackBox.record('sync_webdav_push', { severity: 'info', summaryFa: 'بکاپ رمزنگاری‌شده در WebDAV ارسال شد.' });
          return sendJson(res, 200, out);
        }
        if (sub2 === 'webdav' && sub3 === 'pull' && method === 'POST') {
          const out = await pullSyncFromWebDav({
            url: body.url,
            username: body.username,
            password: body.password,
            passphrase: body.passphrase,
          });
          applySyncPayloadToStore(store, out.data);
          const warning = await restartIfRunning();
          broadcastState();
          return sendJson(res, 200, { ok: true, nodesCount: (out.data.nodes || []).length, exportedAt: out.exportedAt, warning, state: publicState() });
        }
        if (sub2 === 'gist' && sub3 === 'push' && method === 'POST') {
          const out = await pushSyncToGist({
            token: body.token,
            gistId: body.gistId,
            state: store.get(),
            passphrase: body.passphrase,
          });
          if (blackBox) blackBox.record('sync_gist_push', { severity: 'info', summaryFa: 'بکاپ رمزنگاری‌شده در GitHub Gist خصوصی ارسال شد.' });
          return sendJson(res, 200, out);
        }
        if (sub2 === 'gist' && sub3 === 'pull' && method === 'POST') {
          const out = await pullSyncFromGist({
            token: body.token,
            gistId: body.gistId,
            passphrase: body.passphrase,
          });
          applySyncPayloadToStore(store, out.data);
          const warning = await restartIfRunning();
          broadcastState();
          return sendJson(res, 200, { ok: true, nodesCount: (out.data.nodes || []).length, exportedAt: out.exportedAt, warning, state: publicState() });
        }
      } catch (err) {
        return httpError(res, 400, err.message);
      }
    }

    // ---------- v3.3 WireGuard / AmneziaWG .conf Studio ----------
    if (sub === 'wireguard') {
      if (sub2 === 'presets' && method === 'GET') {
        return sendJson(res, 200, { ok: true, presets: AMNEZIA_PRESETS });
      }
      if (sub2 === 'parse' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const parsed = parseWireGuardConf(body.content || '', body.name || '');
        if (!parsed.nodes.length) {
          return httpError(res, 400, (parsed.errors && parsed.errors[0]) || 'فایل WireGuard معتبر نیست');
        }
        if (body.save) {
          const added = store.addNodes(parsed.nodes, {});
          added.forEach((n, i) => {
            const src = parsed.nodes[i] || {};
            if (src.amnezia) n.amnezia = src.amnezia;
            if (src.wgDns) n.wgDns = src.wgDns;
            if (src.wgAllowedIps) n.wgAllowedIps = src.wgAllowedIps;
            if (src.wgKeepalive) n.wgKeepalive = src.wgKeepalive;
          });
          store.save();
          const warning = await restartIfRunning();
          broadcastState();
          return sendJson(res, 200, { ok: true, added: added.length, nodes: added, errors: parsed.errors, warning, state: publicState() });
        }
        return sendJson(res, 200, { ok: true, nodes: parsed.nodes, errors: parsed.errors });
      }
      if (sub2 === 'export' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const node = body.nodeId ? store.findNode(body.nodeId) : body.node;
        if (!node) return httpError(res, 404, 'سرور پیدا نشد');
        try {
          const conf = exportNodeToWireGuardConf(node, body.options || {});
          const link = buildWireGuardShareLink(node);
          const slug = String(node.name || 'wireguard').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'wireguard';
          return sendJson(res, 200, { ok: true, fileName: `${slug}.conf`, content: conf, link });
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      if (sub2 === 'mobile-preset' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        try {
          const warpSet = (store.get().settings && store.get().settings.warp) || null;
          const out = buildMobileWireGuardPreset(body.kind || 'amnezia-dpi', warpSet);
          return sendJson(res, 200, out);
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
    }

    // ---------- v3.3 Extended Anti-Censorship Cores (4 new -> 9 total) ----------
    if (sub === 'extended-cores' && !sub2 && method === 'GET') {
      const items = runExtendedCoresStatus({ resourcesDirPath: resourcesDir || '' });
      return sendJson(res, 200, {
        ok: true,
        items,
        totalCores: 5 + items.length,
      });
    }
    if (sub === 'extended-cores' && sub2 === 'install' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const coreId = String(body.coreId || '').trim().toLowerCase();
      if (!coreId) return httpError(res, 400, 'شناسه هسته (coreId) ارسال نشده است.');
      try {
        const info = await resolveExtendedCoreRelease(coreId, {
          resourcesDirPath: resourcesDir || '',
        });
        return sendJson(res, 200, info);
      } catch (err) {
        return httpError(res, 400, err.message);
      }
    }

    // ---------- v3.3 Exclusive Sayeban Proprietary Pack (.syb / sayeban://) ----------
    if (sub === 'sayeban-pack') {
      try {
        const body = await readBody(req).catch(() => ({}));
        if (sub2 === 'create' && method === 'POST') {
          const st = store.get();
          const ids = Array.isArray(body.nodeIds) && body.nodeIds.length ? new Set(body.nodeIds) : null;
          const nodes = (st.nodes || []).filter((n) => (ids ? ids.has(n.id) : true));
          const pack = createSayebanPack({
            nodes,
            settings: st.settings,
            rules: st.rules,
            packName: body.packName || 'Sayeban Pack',
            author: body.author || '',
            note: body.note || '',
            passphrase: body.passphrase || '',
            expiresAt: body.expiresAt || null,
            locked: body.locked !== false,
            includeProfile: Boolean(body.includeProfile),
            deviceId: body.deviceId || body.deviceBinding || '',
          });
          if (blackBox) {
            blackBox.record('sayeban_pack_created', {
              severity: 'info',
              summaryFa: `بسته انحصاری سایه‌بان «${pack.meta.packName}» (${pack.meta.nodeCount} سرور) ساخته شد.`,
            });
          }
          return sendJson(res, 200, pack);
        }
        if (sub2 === 'inspect' && method === 'POST') {
          const info = inspectSayebanPack(body.content || body.uri || '');
          return sendJson(res, 200, info);
        }
        if (sub2 === 'import' && method === 'POST') {
          const opened = openSayebanPack(body.content || body.uri || '', body.passphrase || '', {
            deviceId: body.deviceId || '',
          });
          const added = store.addNodes(opened.nodes, {});
          added.forEach((n, i) => {
            const src = opened.nodes[i] || {};
            if (src.sybLocked) { n.sybLocked = true; n.sybAuthor = src.sybAuthor || ''; n.sybPack = src.sybPack || ''; }
            if (src.amnezia) n.amnezia = src.amnezia;
            if (src.wgDns) n.wgDns = src.wgDns;
          });
          if (body.applyProfile && opened.profile) {
            store.update((s) => {
              const p = opened.profile;
              if (p.fragmentEnabled !== undefined) s.settings.fragmentEnabled = Boolean(p.fragmentEnabled);
              if (p.fragmentLength) s.settings.fragmentLength = p.fragmentLength;
              if (p.fragmentInterval) s.settings.fragmentInterval = p.fragmentInterval;
              if (p.bootstrapDns) s.settings.bootstrapDns = p.bootstrapDns;
              if (p.splitDns) s.settings.splitDns = { ...(s.settings.splitDns || {}), ...p.splitDns };
              if (Array.isArray(p.siteProfiles) && p.siteProfiles.length) {
                s.settings.siteProfiles = p.siteProfiles;
              }
              if (p.iranDirect !== undefined && s.rules) s.rules.iranDirect = Boolean(p.iranDirect);
            });
          }
          store.save();
          if (pushNotification) pushNotification('بسته انحصاری سایه‌بان', `${added.length} سرور از «${opened.meta.packName}» وارد شد.`, 'ok');
          const warning = await restartIfRunning();
          broadcastState();
          return sendJson(res, 200, {
            ok: true,
            meta: opened.meta,
            added: added.length,
            profileApplied: Boolean(body.applyProfile && opened.profile),
            warning,
            state: publicState(),
          });
        }
      } catch (err) {
        return httpError(res, 400, err.message);
      }
    }

    // ---------- v3.4 Comprehensive Rescue Test ("تست همه جانبه") ----------
    if (sub === 'rescue-test' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const st = store.get();
      const nodeId = String(body.nodeId || st.selected || '').trim();
      const node = (st.nodes || []).find((n) => n.id === nodeId) || (st.nodes || [])[0];
      if (!node) return httpError(res, 404, 'سروری برای تست همه‌جانبه انتخاب نشده است.');
      const capsList = capabilities ? capabilities.listCapabilities() : [];
      const installedCores = {};
      capsList.forEach((c) => { installedCores[c.id] = Boolean(c.installed); });
      const cleanPool = st.cleanIpPool && Array.isArray(st.cleanIpPool.cloudflare)
        ? st.cleanIpPool.cloudflare.map((x) => (typeof x === 'string' ? x : x && x.ip)).filter(Boolean)
        : [];
      try {
        const report = await runComprehensiveRescueTest(node, {
          installedCores,
          preferredCore: (st.settings && st.settings.coreType) || 'sing-box',
          hasWarp: Boolean(st.settings && st.settings.warp && st.settings.warp.enabled && st.settings.warp.privateKey),
          hasTor: Boolean(tor && tor.status === 'running'),
          hasPsiphon: Boolean(sidecars && sidecars.statusInfo && sidecars.statusInfo().psiphon && sidecars.statusInfo().psiphon.status === 'running'),
          cleanIpCandidates: Array.isArray(body.cleanIpCandidates) && body.cleanIpCandidates.length ? body.cleanIpCandidates : cleanPool,
        });
        if (blackBox) {
          blackBox.record('rescue_test', {
            severity: report.verdict === 'direct_ok' ? 'info' : 'warning',
            summaryFa: `تست همه‌جانبه ${node.name}: ${report.verdict}`,
          });
        }
        return sendJson(res, 200, report);
      } catch (err) {
        return httpError(res, 400, err.message);
      }
    }

    // ---------- v3.4+ Auto-Chain Builder (Real detour outbound across sing-box/Xray/Mihomo) ----------
    if (sub === 'auto-chain' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const st = store.get();
      const nodeId = String(body.nodeId || st.selected || '').trim();
      const detour = String(body.detour ?? '').trim();
      const node = (st.nodes || []).find((n) => n.id === nodeId);
      if (!node) return httpError(res, 404, 'سرور مقصد برای زنجیره‌سازی پیدا نشد.');
      const specialDetours = new Set(['warp', 'warp2', 'tor', 'psiphon', 'dnstt', 'i2p', 'icmp']);
      if (detour && detour !== nodeId && !specialDetours.has(detour)) {
        const relayNode = (st.nodes || []).find((n) => n.id === detour);
        if (!relayNode) return httpError(res, 400, 'سرور یا رله واسط انتخاب‌شده معتبر نیست.');
        if (relayNode.detourNodeId === nodeId) {
          return httpError(res, 400, 'حلقه زنجیره‌سازی (A → B → A) مجاز نیست.');
        }
      }
      if (detour === nodeId) {
        return httpError(res, 400, 'یک سرور نمی‌تواند روی خودش زنجیره شود.');
      }

      let cycleCleared = false;
      store.update((s) => {
        const target = (s.nodes || []).find((n) => n.id === nodeId);
        if (!target) return;
        target.detourNodeId = detour;
        if (detour === 'warp' || detour === 'warp2') {
          if (s.settings && s.settings.warp && s.settings.warp.detourNodeId === nodeId) {
            s.settings.warp.detourNodeId = '';
            cycleCleared = true;
          }
          if (s.settings && s.settings.warp && s.settings.warp.privateKey) {
            s.settings.warp.enabled = true;
          }
        }
        if (body.select !== false) s.selected = nodeId;
      });
      store.save();
      if (blackBox) {
        blackBox.record('auto_chain_updated', {
          severity: 'info',
          summaryFa: detour ? `زنجیره‌سازی خودکار فعال شد: ${node.name} ← ${detour}` : `زنجیره‌سازی سرور ${node.name} برداشته شد.`,
        });
      }
      const warning = await restartIfRunning();
      broadcastState();
      return sendJson(res, 200, {
        ok: true,
        nodeId,
        detour,
        cycleCleared,
        chainPreview: detour ? `${node.name} → ${detour.toUpperCase()}` : `${node.name} (مستقیم)`,
        supportedCores: ['sing-box', 'xray', 'mihomo'],
        warning,
        state: publicState(),
      });
    }

    // ---------- v3.4 SlipNet Protocols, URI Import/Export & Built-in DNS Scanner ----------
    if (sub === 'slipnet') {
      if (sub2 === 'catalog' && method === 'GET') {
        return sendJson(res, 200, { ok: true, protocols: SLIPNET_PROTOCOLS });
      }
      if (sub2 === 'import' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        try {
          const parsed = parseSlipnetUri(body.uri || body.content || '');
          if (body.save) {
            const added = store.addNodes([parsed.node], {});
            if (added[0] && parsed.node.slipnet) added[0].slipnet = parsed.node.slipnet;
            if (added[0] && parsed.node.slipnetProtocol) added[0].slipnetProtocol = parsed.node.slipnetProtocol;
            store.save();
            const warning = await restartIfRunning();
            broadcastState();
            return sendJson(res, 200, { ok: true, added: added.length, node: added[0], warning, state: publicState() });
          }
          return sendJson(res, 200, parsed);
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      if (sub2 === 'export' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const node = body.nodeId ? store.findNode(body.nodeId) : body.node;
        if (!node) return httpError(res, 404, 'سرور پیدا نشد.');
        try {
          const uri = exportSlipnetUri(node);
          return sendJson(res, 200, { ok: true, uri });
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      if (sub2 === 'dns-scan' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        try {
          const resolvers = Array.isArray(body.resolvers) && body.resolvers.length
            ? body.resolvers
            : (typeof body.resolvers === 'string' && body.resolvers.trim()
              ? body.resolvers.split(/[\s,;]+/).filter(Boolean)
              : null);
          const scan = await scanDnsResolvers({
            resolvers,
            domain: String(body.domain || 'cloudflare.com').trim(),
            timeoutMs: Math.max(500, Math.min(5000, Number(body.timeoutMs) || 1800)),
            port: Number(body.port) || 53,
          });
          return sendJson(res, 200, scan);
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      if (sub2 === 'runners' && !rest[2] && method === 'GET') {
        if (!slipnetRunners) return sendJson(res, 200, { ok: true, runners: {} });
        return sendJson(res, 200, { ok: true, runners: slipnetRunners.statusInfo() });
      }
      if (sub2 === 'runners' && rest[2] && rest[3] === 'start' && method === 'POST') {
        if (!slipnetRunners) return httpError(res, 503, 'مدیر رانرهای SlipNet فعال نیست.');
        const body = await readBody(req).catch(() => ({}));
        const kind = String(rest[2]).trim().toLowerCase();
        try {
          const info = await slipnetRunners.start(kind, body);
          let wiredNodeId = null;
          if (body.autoWire !== false && info.socksPort) {
            wiredNodeId = `slipnet-local-${kind}`;
            store.update((s) => {
              const existingIdx = (s.nodes || []).findIndex((n) => n && n.id === wiredNodeId);
              const nodeObj = {
                id: wiredNodeId,
                name: `SlipNet ${info.label} (Local)`,
                protocol: 'socks',
                host: '127.0.0.1',
                port: Number(info.socksPort),
                raw: `socks://127.0.0.1:${Number(info.socksPort)}#${encodeURIComponent(`SlipNet ${info.label}`)}`,
                outbound: { type: 'socks', server: '127.0.0.1', server_port: Number(info.socksPort) },
                key: `socks:127.0.0.1:${Number(info.socksPort)}:slipnet-${kind}`,
                subscriptionId: null,
                favorite: false,
                pinned: false,
                tags: ['slipnet', 'local-runner', kind],
                note: 'ساخته‌شده به‌صورت خودکار توسط رانر زنده SlipNet',
                quarantine: false,
                detourNodeId: '',
                fragment: null,
                mux: null,
                spa: null,
                createdAt: Date.now(),
              };
              if (existingIdx >= 0) s.nodes[existingIdx] = { ...s.nodes[existingIdx], ...nodeObj };
              else s.nodes.unshift(nodeObj);
              if (body.selectWired) s.selected = wiredNodeId;
            });
            broadcastState();
          }
          if (blackBox) blackBox.record('slipnet_runner_started', { severity: 'info', summaryFa: `رانر SlipNet ${kind} روی پورت ${info.socksPort} اجرا شد.` });
          return sendJson(res, 200, { ok: true, runner: info, wiredNodeId, runners: slipnetRunners.statusInfo(), state: publicState() });
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      if (sub2 === 'runners' && rest[2] && rest[3] === 'stop' && method === 'POST') {
        if (!slipnetRunners) return httpError(res, 503, 'مدیر رانرهای SlipNet فعال نیست.');
        const kind = String(rest[2]).trim().toLowerCase();
        try {
          const info = await slipnetRunners.stop(kind);
          const wiredNodeId = `slipnet-local-${kind}`;
          const hadWired = Boolean(store.findNode(wiredNodeId));
          if (hadWired) {
            store.removeNode(wiredNodeId);
            store.save();
            broadcastState();
          }
          return sendJson(res, 200, { ok: true, runner: info, removedWired: hadWired, runners: slipnetRunners.statusInfo(), state: publicState() });
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
    }

    // ---------- v3.4 Global HTTPS Anti-DPI Unlock Switch ----------
    if (sub === 'https-unlock' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      let updated;
      store.update((s) => {
        updated = applyHttpsUnlockSettings(s.settings, {
          enabled: body.enabled,
          preset: body.preset || (s.settings.httpsUnlock && s.settings.httpsUnlock.preset) || 'balanced',
        });
      });
      if (blackBox) {
        blackBox.record('https_unlock_toggled', {
          severity: 'info',
          summaryFa: updated.enabled ? `بازکردن ترافیک HTTPS فعال شد (${updated.preset}).` : 'بازکردن ترافیک HTTPS غیرفعال شد.',
        });
      }
      const warning = await restartIfRunning();
      broadcastState();
      return sendJson(res, 200, { ok: true, httpsUnlock: updated, warning, state: publicState() });
    }

    // ---------- v3.4 Traffic Flow Monitor & Wireshark-style Export ----------
    if (sub === 'traffic') {
      const getAllFlows = () => {
        const active = engine && typeof engine.activeList === 'function' ? engine.activeList() : [];
        const hist = engine && Array.isArray(engine.history) ? engine.history : [];
        return [...active, ...hist];
      };
      const readFilters = (sp) => ({
        ip: sp.get('ip') || '',
        domain: sp.get('domain') || '',
        app: sp.get('app') || '',
        proto: sp.get('proto') || '',
        route: sp.get('route') || '',
        status: sp.get('status') || '',
        q: sp.get('q') || '',
      });
      if (sub2 === 'toggle' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const enabled = Boolean(body.enabled);
        store.update((s) => {
          if (!s.settings) s.settings = {};
          s.settings.trafficMonitorEnabled = enabled;
        });
        store.save();
        if (engine) {
          engine.trafficMonitorEnabled = enabled;
          engine.historyLimit = enabled ? 1500 : 120;
        }
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, enabled, warning });
      }
      if (sub2 === 'flows' && method === 'GET') {
        const enabled = Boolean((store.get().settings || {}).trafficMonitorEnabled);
        if (!enabled) {
          return sendJson(res, 200, {
            ok: true,
            enabled: false,
            total: 0,
            matched: 0,
            apps: [],
            items: [],
          });
        }
        const limit = Math.max(10, Math.min(1000, Number(url.searchParams.get('limit')) || 250));
        const all = getAllFlows();
        const filtered = filterTrafficFlows(all, readFilters(url.searchParams));
        const enriched = await enrichTrafficFlows(filtered.slice(0, limit), { maxLookups: 10 });
        const apps = Array.from(new Set(all.map((f) => f && (f.app || f.process)).filter(Boolean))).sort();
        return sendJson(res, 200, {
          ok: true,
          enabled: true,
          total: all.length,
          matched: filtered.length,
          apps,
          items: enriched,
        });
      }
      if (sub2 === 'quick-rule' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const targetType = body.targetType === 'app' ? 'app' : 'domain';
        const action = ['proxy', 'direct', 'block'].includes(body.action) ? body.action : 'proxy';
        const rawVal = String(body.value || '').trim();
        if (!rawVal) return httpError(res, 400, 'دامنه یا نام برنامه وارد نشده است.');

        let savedValue = rawVal;
        store.update((s) => {
          if (!s.settings) s.settings = {};
          if (!s.rules) s.rules = {};
          if (targetType === 'domain') {
            const dom = normalizeDomain(rawVal);
            if (!dom) throw new Error('دامنه معتبر نیست.');
            savedValue = dom;
            const profiles = Array.isArray(s.settings.siteProfiles) ? s.settings.siteProfiles : [];
            const next = profiles.filter((p) => normalizeDomain(p && p.domain) !== dom);
            next.unshift({ domain: dom, action, dns: '' });
            s.settings.siteProfiles = next.slice(0, 200);
          } else {
            const proc = rawVal.slice(0, 120);
            savedValue = proc;
            const appRules = Array.isArray(s.rules.appRules) ? s.rules.appRules : [];
            const next = appRules.filter((r) => String((r && (r.process || r.app)) || '').toLowerCase() !== proc.toLowerCase());
            next.unshift({ process: proc, action });
            s.rules.appRules = next.slice(0, 200);
          }
        });
        store.save();
        if (blackBox) {
          blackBox.record('traffic_quick_rule', {
            severity: 'info',
            summaryFa: `قانون سریع ${targetType === 'app' ? 'برنامه' : 'دامنه'} «${savedValue}» ← ${action}`,
          });
        }
        let killed = 0;
        if ((action === 'block' || action === 'direct') && engine && typeof engine.closeConnectionsMatching === 'function') {
          try {
            const kr = await engine.closeConnectionsMatching(targetType === 'app' ? { app: savedValue } : { host: savedValue });
            killed = kr.closed || 0;
          } catch {}
        }
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, targetType, value: savedValue, action, killed, warning });
      }
      if (sub2 === 'kill' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        if (!engine) return httpError(res, 503, 'موتور فعال نیست.');
        try {
          if (body.id && typeof engine.closeConnection === 'function') {
            const out = await engine.closeConnection(body.id);
            return sendJson(res, 200, { ok: true, ...out });
          }
          if ((body.host || body.app) && typeof engine.closeConnectionsMatching === 'function') {
            const out = await engine.closeConnectionsMatching({ host: body.host, app: body.app });
            return sendJson(res, 200, { ok: true, ...out });
          }
          return httpError(res, 400, 'شناسه اتصال یا نام دامنه/برنامه مشخص نشده است.');
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      if (sub2 === 'export' && method === 'GET') {
        const format = String(url.searchParams.get('format') || 'json').toLowerCase();
        const filtered = filterTrafficFlows(getAllFlows(), readFilters(url.searchParams));
        const enriched = await enrichTrafficFlows(filtered.slice(0, 1000), { maxLookups: 20 });
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        res.setHeader('Cache-Control', 'no-store');
        if (format === 'pcap') {
          const buf = exportFlowsAsPcap(enriched);
          res.writeHead(200, {
            'Content-Type': 'application/vnd.tcpdump.pcap',
            'Content-Disposition': `attachment; filename="sayeban-flows-${stamp}.pcap"`,
            'Content-Length': buf.length,
          });
          res.end(buf);
          return true;
        }
        if (format === 'har') {
          const text = exportFlowsAsHar(enriched);
          res.writeHead(200, {
            'Content-Type': 'application/json; charset=utf-8',
            'Content-Disposition': `attachment; filename="sayeban-flows-${stamp}.har"`,
          });
          res.end(text);
          return true;
        }
        if (format === 'csv') {
          const text = exportFlowsAsCsv(enriched);
          res.writeHead(200, {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': `attachment; filename="sayeban-flows-${stamp}.csv"`,
          });
          res.end(text);
          return true;
        }
        const text = JSON.stringify({ exportedAt: new Date().toISOString(), count: enriched.length, flows: enriched }, null, 2);
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="sayeban-flows-${stamp}.json"`,
        });
        res.end(text);
        return true;
      }
      if (sub2 === 'clear' && method === 'POST') {
        if (engine && typeof engine.clearHistory === 'function') engine.clearHistory();
        return sendJson(res, 200, { ok: true });
      }
    }

    // ---------- v3.4 Unified Binary Download & Update Hub ----------
    if (sub === 'binaries') {
      if (!sub2 && method === 'GET') {
        const checkUpdates = url.searchParams.get('checkUpdates') === '1' || url.searchParams.get('checkUpdates') === 'true';
        const report = await listBinariesStatus({ checkUpdates, resourcesDir: resourcesDir || '' });
        return sendJson(res, 200, report);
      }
      if (sub2 && rest[2] === 'install' && method === 'POST') {
        const binId = String(sub2).trim().toLowerCase();
        const body = await readBody(req).catch(() => ({}));
        const expectedSha256 = String(body.expectedSha256 || '').trim();
        const proxyPort = engine && engine.status === 'running' ? engine.mixedPort : null;
        try {
          let installFn = null;
          if (binId === 'sing-box' && installers.installEngine) installFn = () => installers.installEngine({ mode: 'pinned', proxyPort });
          else if (binId === 'xray' && installers.installXray) installFn = () => installers.installXray({ proxyPort });
          else if (binId === 'mihomo' && installers.installMihomo) installFn = () => installers.installMihomo({ proxyPort });
          else if (binId === 'tor' && installers.installTor) installFn = () => installers.installTor({ proxyPort });
          else if (['psiphon', 'dnstt', 'i2p', 'icmp', 'cloudflared', 'openvpn', 'hysteria', 'gost', 'slipstream', 'naive', 'amneziawg', 'aether', 'arman-vpn'].includes(binId) && installers.installSidecar) {
            installFn = () => installers.installSidecar(binId, { proxyPort });
          } else if (binId === 'geoip' || binId === 'geosite') {
            installFn = () => installGeoDatabase(binId, { resourcesDir: resourcesDir || '', proxyPort });
          }
          if (installFn) {
            const out = await runVerifiedBinaryInstall(binId, installFn, { resourcesDir: resourcesDir || '', expectedSha256 });
            broadcastState();
            return sendJson(res, 200, out);
          }
          return httpError(res, 404, `باینری '${binId}' برای نصب خودکار شناخته نشد.`);
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      if (sub2 && rest[2] === 'rollback' && method === 'POST') {
        const binId = String(sub2).trim().toLowerCase();
        try {
          const out = rollbackBinary(binId, { resourcesDir: resourcesDir || '' });
          broadcastState();
          return sendJson(res, 200, out);
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
    }

    // ---------- Multi-Source GitHub Free Config Feeds Manager ----------
    if (sub === 'free-feeds') {
      const getAllFeeds = () => {
        const st = store.get();
        const custom = Array.isArray(st.settings && st.settings.customFreeFeeds) ? st.settings.customFreeFeeds : [];
        return [
          ...PUBLIC_FREE_FEEDS.map((f) => ({ ...f, custom: false })),
          ...custom.map((f) => ({ ...f, custom: true })),
        ];
      };
      if (!sub2 && method === 'GET') {
        const st = store.get();
        const nodes = st.nodes || [];
        const feeds = getAllFeeds().map((f) => {
          const subId = f.provider === 'mahsang' ? 'mahsang-free' : `free-${f.provider || f.id}`;
          const count = nodes.filter((n) => n && (n.subscriptionId === subId || (Array.isArray(n.tags) && n.tags.includes(f.id)))).length;
          return { ...f, subscriptionId: subId, nodeCount: count };
        });
        return sendJson(res, 200, { ok: true, feeds });
      }
      if (sub2 === 'custom' && !rest[2] && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        let rawUrl = String(body.url || '').trim();
        const name = String(body.name || '').trim().slice(0, 80);
        if (!rawUrl) return httpError(res, 400, 'آدرس مخزن یا لینک خام اشتراک وارد نشده است.');
        // Auto-convert GitHub blob URL to raw URL for user convenience
        const ghBlob = rawUrl.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/i);
        if (ghBlob) {
          rawUrl = `https://raw.githubusercontent.com/${ghBlob[1]}/${ghBlob[2]}/${ghBlob[3]}/${ghBlob[4]}`;
        }
        const check = await validateExternalUrl(rawUrl, { skipDns: true });
        if (!check.ok) return httpError(res, 400, check.error || 'آدرس منبع معتبر نیست.');
        const id = `custom-${randomId(8)}`;
        const entry = {
          id,
          provider: id,
          nameFa: name || check.url.hostname,
          nameEn: name || check.url.hostname,
          url: rawUrl,
          mirrors: [],
          addedAt: Date.now(),
        };
        store.update((s) => {
          const list = Array.isArray(s.settings.customFreeFeeds) ? [...s.settings.customFreeFeeds] : [];
          list.push(entry);
          s.settings.customFreeFeeds = list.slice(-50);
        });
        broadcastState();
        return sendJson(res, 200, { ok: true, feed: { ...entry, custom: true } });
      }
      if (sub2 === 'custom' && rest[2] && method === 'DELETE') {
        const id = String(rest[2]).trim();
        store.update((s) => {
          const list = Array.isArray(s.settings.customFreeFeeds) ? s.settings.customFreeFeeds : [];
          s.settings.customFreeFeeds = list.filter((f) => f && f.id !== id);
        });
        broadcastState();
        return sendJson(res, 200, { ok: true });
      }
      if (sub2 === 'fetch' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const feedIds = Array.isArray(body.feedIds) ? body.feedIds.map(String) : [];
        const all = getAllFeeds();
        const selected = feedIds.length ? all.filter((f) => feedIds.includes(f.id)) : all.slice(0, 3);
        if (!selected.length) return httpError(res, 400, 'هیچ منبع معتبری انتخاب نشده است.');
        const limit = Math.max(1, Math.min(200, Number(body.limit) || 20));
        const allowUnprobedFallback = body.allowUnprobedFallback !== false;
        let totalAdded = 0;
        const summary = [];
        for (const f of selected) {
          const subId = f.provider === 'mahsang' ? 'mahsang-free' : `free-${f.provider || f.id}`;
          try {
            const out = await harvestFreeConfigs(store, {
              feeds: [f],
              limit,
              allowUnprobedFallback,
              subscriptionId: subId,
              tag: f.provider || f.id,
            });
            totalAdded += Number(out.added || 0);
            store.update((s) => {
              const cnt = (s.nodes || []).filter((n) => n.subscriptionId === subId).length;
              if (cnt > 0 && !(s.subscriptions || []).some((subItem) => subItem.id === subId)) {
                s.subscriptions.push({
                  id: subId,
                  name: f.provider === 'mahsang' ? 'MahsaNG رایگان' : (f.nameFa || f.provider || f.id),
                  url: f.url,
                  enabled: true,
                  updatedAt: Date.now(),
                  tags: ['free-feed', f.provider || f.id],
                });
              }
            });
            summary.push({ id: f.id, name: f.nameFa, ok: true, added: out.added || 0, fetched: out.fetched || 0 });
          } catch (err) {
            summary.push({ id: f.id, name: f.nameFa, ok: false, error: err.message });
          }
        }
        store.save();
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, totalAdded, summary, warning, state: publicState() });
      }
      if (sub2 === 'remove-nodes' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const subId = String(body.subscriptionId || '').trim();
        const tag = String(body.tag || '').trim();
        if (!subId && !tag) return httpError(res, 400, 'شناسه منبع برای حذف مشخص نشده است.');
        const removed = store.removeNodesByFilter({
          scope: subId ? 'subscription' : 'tag',
          subscriptionId: subId,
          tag,
        });
        if (subId) {
          store.update((s) => {
            s.subscriptions = (s.subscriptions || []).filter((x) => x.id !== subId);
          });
        } else {
          store.save();
        }
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, removed, warning, state: publicState() });
      }
      if (sub2 === 'schedule' && !rest[2] && method === 'GET') {
        const cur = { ...DEFAULT_FREE_FEED_SCHEDULE, ...((store.get().settings || {}).freeFeedSchedule || {}) };
        return sendJson(res, 200, { ok: true, schedule: cur });
      }
      if (sub2 === 'schedule' && !rest[2] && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const cur = { ...DEFAULT_FREE_FEED_SCHEDULE, ...((store.get().settings || {}).freeFeedSchedule || {}) };
        const next = {
          ...cur,
          enabled: body.enabled !== undefined ? Boolean(body.enabled) : cur.enabled,
          intervalMin: body.intervalMin !== undefined ? Math.max(15, Math.min(10080, Number(body.intervalMin) || 360)) : cur.intervalMin,
          feedIds: Array.isArray(body.feedIds) ? body.feedIds.map(String).slice(0, 20) : cur.feedIds,
          limitPerFeed: body.limitPerFeed !== undefined ? Math.max(5, Math.min(200, Number(body.limitPerFeed) || 30)) : cur.limitPerFeed,
          dedupe: body.dedupe !== undefined ? Boolean(body.dedupe) : cur.dedupe,
          pruneDead: body.pruneDead !== undefined ? Boolean(body.pruneDead) : cur.pruneDead,
          keepTopN: body.keepTopN !== undefined ? Math.max(0, Math.min(5000, Number(body.keepTopN) || 0)) : cur.keepTopN,
        };
        store.update((s) => { s.settings.freeFeedSchedule = next; });
        store.save();
        broadcastState();
        return sendJson(res, 200, { ok: true, schedule: next });
      }
      if (sub2 === 'schedule' && rest[2] === 'run' && method === 'POST') {
        if (typeof runFreeFeedMaintenance === 'function') {
          const out = await runFreeFeedMaintenance(true);
          return sendJson(res, 200, { ok: true, ...(out || {}), state: publicState() });
        }
        // Fallback inline maintenance if server didn't inject runner
        const sched = { ...DEFAULT_FREE_FEED_SCHEDULE, ...((store.get().settings || {}).freeFeedSchedule || {}) };
        const removedDup = sched.dedupe ? store.removeNodesByFilter({ scope: 'duplicates' }) : 0;
        const removedDead = sched.pruneDead ? store.removeNodesByFilter({ scope: 'dead' }) : 0;
        const removedTopN = sched.keepTopN > 0 ? applyTopNKeepFilter(store, sched.keepTopN) : 0;
        const summary = { at: Date.now(), added: 0, removedDup, removedDead, removedTopN };
        store.update((s) => { s.settings.freeFeedSchedule = { ...sched, lastRunAt: Date.now(), lastSummary: summary }; });
        store.save();
        broadcastState();
        return sendJson(res, 200, { ok: true, summary, state: publicState() });
      }
    }

    // Real OS Network Interface Card (NIC) live bandwidth monitor
    if (resource === 'v3' && rest[0] === 'nic-stats' && method === 'GET') {
      const adapter = url.searchParams.get('adapter') || 'auto';
      try {
        const snap = await localNicMonitor.sample(adapter);
        let quotaStatus = getDataQuotaStatus(store.get());
        if (snap.available && adapter === 'auto') {
          const qRes = updateDataQuotaCounters(store.get(), { rxBytes: snap.rxBytes, txBytes: snap.txBytes });
          quotaStatus = qRes.status;
          if (qRes.shouldDisconnect && qRes.eventReason) {
            if (typeof pushNotification === 'function') {
              pushNotification({ kind: 'quota', title: 'هشدار سقف مصرف حجم', body: `${qRes.eventReason} — اتصال متوقف شد`, level: 'warn' });
            }
            if (engine && engine.status === 'running' && typeof engine.stop === 'function') {
              engine.stop().catch(() => {});
            }
            store.addEvent('quota', `${qRes.eventReason} — قطع خودکار اتصال`, { ok: false });
            store.save();
            broadcastState();
          } else if (qRes.shouldWarn && qRes.eventReason) {
            if (typeof pushNotification === 'function') {
              pushNotification({ kind: 'quota', title: 'هشدار سقف مصرف حجم', body: qRes.eventReason, level: 'warn' });
            }
            store.addEvent('quota', qRes.eventReason, { ok: false });
            store.save();
          }
        }
        return sendJson(res, 200, { ...snap, quota: quotaStatus });
      } catch (err) {
        return sendJson(res, 200, {
          ok: true,
          available: false,
          source: 'unavailable',
          adapter,
          adapters: [],
          rxBytes: 0,
          txBytes: 0,
          rxBps: 0,
          txBps: 0,
          error: err.message,
          history: [],
        });
      }
    }

    // Auto-Healing Watchdog
    if (resource === 'v3' && rest[0] === 'watchdog') {
      const sub2 = rest[1] || '';
      if (!sub2 && method === 'GET') {
        const wd = { ...DEFAULT_WATCHDOG, ...((store.get().settings || {}).watchdog || {}) };
        return sendJson(res, 200, { ok: true, watchdog: wd });
      }
      if (!sub2 && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const cur = { ...DEFAULT_WATCHDOG, ...((store.get().settings || {}).watchdog || {}) };
        const next = {
          ...cur,
          enabled: body.enabled !== undefined ? Boolean(body.enabled) : cur.enabled,
          intervalSec: body.intervalSec !== undefined ? Math.max(10, Math.min(600, Number(body.intervalSec) || 30)) : cur.intervalSec,
          latencyThresholdMs: body.latencyThresholdMs !== undefined ? Math.max(250, Math.min(10000, Number(body.latencyThresholdMs) || 1800)) : cur.latencyThresholdMs,
          failureThreshold: body.failureThreshold !== undefined ? Math.max(1, Math.min(10, Number(body.failureThreshold) || 2)) : cur.failureThreshold,
          autoSwitch: body.autoSwitch !== undefined ? Boolean(body.autoSwitch) : cur.autoSwitch,
        };
        store.update((s) => { s.settings.watchdog = next; });
        store.save();
        broadcastState();
        return sendJson(res, 200, { ok: true, watchdog: next });
      }
      if (sub2 === 'check' && method === 'POST') {
        if (typeof runWatchdogCheck === 'function') {
          const result = await runWatchdogCheck(true);
          return sendJson(res, 200, { ok: true, result, watchdog: { ...DEFAULT_WATCHDOG, ...((store.get().settings || {}).watchdog || {}) } });
        }
        return sendJson(res, 200, { ok: true, result: { status: 'unavailable' }, watchdog: { ...DEFAULT_WATCHDOG, ...((store.get().settings || {}).watchdog || {}) } });
      }
    }

    // Full Portable Encrypted Profile Bundle Export / Import
    if (resource === 'v3' && rest[0] === 'profile-bundle') {
      const sub2 = rest[1] || '';
      if (sub2 === 'export' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const password = String(body.password || '');
        const includeSecrets = Boolean(body.includeSecrets);
        const bundle = exportFullProfileBundle(store.get(), password, { includeSecrets });
        return sendJson(res, 200, { ok: true, bundle });
      }
      if (sub2 === 'import' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const password = String(body.password || '');
        const merge = body.merge !== false;
        const inspectOnly = Boolean(body.inspectOnly);
        if (!body.bundle) return httpError(res, 400, 'فایل پروفایل ارسال نشده است.');
        try {
          const result = importFullProfileBundle(store, body.bundle, password, { merge, inspectOnly });
          if (!inspectOnly) {
            const warning = await restartIfRunning();
            broadcastState();
            return sendJson(res, 200, { ...result, warning, state: publicState() });
          }
          return sendJson(res, 200, result);
        } catch (err) {
          return httpError(res, 400, err.message || 'خطا در خواندن فایل پروفایل.');
        }
      }
    }

    // 24-Hour Node Speed & Stability History Comparison
    if (resource === 'v3' && rest[0] === 'hourly-history' && method === 'GET') {
      const rawIds = String(url.searchParams.get('nodeIds') || '').trim();
      const nodeIds = rawIds ? rawIds.split(',').map((s) => s.trim()).filter(Boolean) : [];
      const cmp = buildHourlyComparison(store.get(), nodeIds);
      return sendJson(res, 200, cmp);
    }

    // Daily & Monthly Bandwidth Quota Rules
    if (resource === 'v3' && rest[0] === 'data-quota') {
      const sub2 = rest[1] || '';
      if (!sub2 && method === 'GET') {
        return sendJson(res, 200, { ok: true, quota: getDataQuotaStatus(store.get()) });
      }
      if (!sub2 && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const cur = { ...DEFAULT_DATA_QUOTA, ...((store.get().settings || {}).dataQuota || {}) };
        const next = {
          ...cur,
          enabled: body.enabled !== undefined ? Boolean(body.enabled) : cur.enabled,
          dailyLimitGb: body.dailyLimitGb !== undefined ? Math.max(0, Math.min(100000, Number(body.dailyLimitGb) || 0)) : cur.dailyLimitGb,
          monthlyLimitGb: body.monthlyLimitGb !== undefined ? Math.max(0, Math.min(1000000, Number(body.monthlyLimitGb) || 0)) : cur.monthlyLimitGb,
          warnPercent: body.warnPercent !== undefined ? Math.max(50, Math.min(99, Number(body.warnPercent) || 80)) : cur.warnPercent,
          actionOnExceed: body.actionOnExceed === 'disconnect' ? 'disconnect' : (body.actionOnExceed === 'warn' ? 'warn' : cur.actionOnExceed),
          warnedDay: false,
          warnedMonth: false,
          exceededDay: false,
          exceededMonth: false,
        };
        store.update((s) => { s.settings.dataQuota = next; });
        store.save();
        broadcastState();
        return sendJson(res, 200, { ok: true, quota: getDataQuotaStatus(store.get()) });
      }
      if (sub2 === 'reset' && method === 'POST') {
        const body = await readBody(req).catch(() => ({}));
        const scope = ['day', 'month', 'both'].includes(body.scope) ? body.scope : 'both';
        store.update((s) => {
          const cur = { ...DEFAULT_DATA_QUOTA, ...((s.settings && s.settings.dataQuota) || {}) };
          if (scope === 'day' || scope === 'both') {
            cur.dailyBytes = 0;
            cur.warnedDay = false;
            cur.exceededDay = false;
          }
          if (scope === 'month' || scope === 'both') {
            cur.monthlyBytes = 0;
            cur.warnedMonth = false;
            cur.exceededMonth = false;
          }
          s.settings.dataQuota = cur;
        });
        store.save();
        broadcastState();
        return sendJson(res, 200, { ok: true, quota: getDataQuotaStatus(store.get()) });
      }
    }

    // Global Hotkeys (Windows Electron globalShortcut + in-app fallback)
    if (resource === 'v3' && rest[0] === 'hotkeys') {
      if (method === 'GET') {
        const cur = normalizeGlobalHotkeys((store.get().settings || {}).globalHotkeys || DEFAULT_GLOBAL_HOTKEYS, DEFAULT_GLOBAL_HOTKEYS);
        return sendJson(res, 200, { ok: true, hotkeys: cur, defaults: DEFAULT_GLOBAL_HOTKEYS });
      }
      if (method === 'POST') {
        try {
          const body = await readBody(req).catch(() => ({}));
          if (body.reset) {
            const resetCfg = {
              enabled: DEFAULT_GLOBAL_HOTKEYS.enabled,
              shortcuts: { ...DEFAULT_GLOBAL_HOTKEYS.shortcuts },
            };
            store.update((s) => { s.settings.globalHotkeys = resetCfg; });
            store.save();
            broadcastState();
            return sendJson(res, 200, { ok: true, hotkeys: resetCfg, defaults: DEFAULT_GLOBAL_HOTKEYS });
          }
          const cur = (store.get().settings || {}).globalHotkeys || DEFAULT_GLOBAL_HOTKEYS;
          const next = normalizeGlobalHotkeys(body, cur);
          store.update((s) => { s.settings.globalHotkeys = next; });
          store.save();
          broadcastState();
          return sendJson(res, 200, { ok: true, hotkeys: next, defaults: DEFAULT_GLOBAL_HOTKEYS });
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
    }

    // Config-Free VPNs: Aether (MASQUE/WARP/Gool) & Arman VPN (Firefox VPN / Mozilla IP Protection)
    if (resource === 'v3' && rest[0] === 'configless') {
      const target = rest[1] || '';
      const action = rest[2] || '';
      if (target === 'status' && method === 'GET') {
        const st = store.get() || {};
        const status = await localConfigless.getStatus(st.settings || {});
        const mainMixedPort = Number((engine && engine.mixedPort) || ((st.settings || {}).mixedPort) || 10808);
        const ffPort = Number((status.firefoxVpn && status.firefoxVpn.settings && status.firefoxVpn.settings.proxyPort) || 10810);
        const portConflict = ffPort === mainMixedPort;
        return sendJson(res, 200, {
          ...status,
          mainMixedPort,
          portConflict,
          isolatedProxyUrl: `socks5://127.0.0.1:${ffPort}`,
        });
      }
      if (target === 'aether' && method === 'POST') {
        try {
          const body = await readBody(req).catch(() => ({}));
          if (action === 'config') {
            const cur = ((store.get().settings || {}).aether) || DEFAULT_AETHER_SETTINGS;
            const next = normalizeAetherSettings(body, cur);
            store.update((s) => { s.settings.aether = next; });
            store.save();
            broadcastState();
            return sendJson(res, 200, { ok: true, aether: next });
          }
          if (action === 'install') {
            if (!installers.installSidecar) return httpError(res, 501, 'نصب‌کننده داخلی در دسترس نیست.');
            const proxyPort = engine && engine.status === 'running' ? engine.mixedPort : null;
            const out = await runVerifiedBinaryInstall('aether', () => installers.installSidecar('aether', { proxyPort }), { resourcesDir: resourcesDir || '' });
            broadcastState();
            return sendJson(res, 200, out);
          }
          if (action === 'start') {
            const cfg = ((store.get().settings || {}).aether) || DEFAULT_AETHER_SETTINGS;
            const merged = Object.keys(body || {}).length ? normalizeAetherSettings(body, cfg) : cfg;
            store.update((s) => { s.settings.aether = merged; });
            store.save();
            const run = localConfigless.startAether(merged);
            if (merged.autoAddNode !== false) {
              upsertLocalSocksNode(store, { id: 'configless-aether', name: `Aether (${merged.transport.toUpperCase()})`, port: merged.port, tag: 'aether' });
            }
            broadcastState();
            return sendJson(res, 200, { ok: true, runtime: run, state: publicState() });
          }
          if (action === 'stop') {
            const run = localConfigless.stopAether();
            broadcastState();
            return sendJson(res, 200, { ok: true, runtime: run });
          }
          if (action === 'add-node') {
            const cfg = ((store.get().settings || {}).aether) || DEFAULT_AETHER_SETTINGS;
            const port = body.port !== undefined ? body.port : cfg.port;
            const node = upsertLocalSocksNode(store, { id: 'configless-aether', name: `Aether (${String(cfg.transport || 'masque').toUpperCase()})`, port, tag: 'aether' });
            broadcastState();
            return sendJson(res, 200, { ok: true, node, state: publicState() });
          }
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      if (target === 'firefox' && action === 'locations' && method === 'GET') {
        try {
          const cfg = ((store.get().settings || {}).firefoxVpn) || DEFAULT_FIREFOX_VPN_SETTINGS;
          const out = await fetchFirefoxLocations({ dashboardPort: cfg.dashboardPort || 10820, resourcesDir: resourcesDir || '' });
          return sendJson(res, 200, out);
        } catch {
          return sendJson(res, 200, { ok: true, source: 'builtin-catalog', locations: FIREFOX_VPN_LOCATIONS });
        }
      }
      if (target === 'firefox' && action === 'signin' && rest[3]) {
        const sessionId = rest[3];
        const cfg = ((store.get().settings || {}).firefoxVpn) || DEFAULT_FIREFOX_VPN_SETTINGS;
        try {
          if (method === 'GET') {
            const out = await pollFirefoxSignIn(cfg.dashboardPort || 10820, sessionId, { resourcesDir: resourcesDir || '' });
            return sendJson(res, out.ok ? 200 : (out.coreOffline ? 409 : (out.status || 400)), out);
          }
          if (method === 'POST') {
            const body = await readBody(req).catch(() => ({}));
            const out = await answerFirefoxSignIn(cfg.dashboardPort || 10820, sessionId, body.value || body.code || '', { resourcesDir: resourcesDir || '' });
            return sendJson(res, out.ok ? 200 : (out.coreOffline ? 409 : (out.status || 400)), out);
          }
          if (method === 'DELETE') {
            const out = await cancelFirefoxSignIn(cfg.dashboardPort || 10820, sessionId, { resourcesDir: resourcesDir || '' });
            return sendJson(res, out.ok ? 200 : (out.coreOffline ? 409 : (out.status || 400)), out);
          }
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      if (target === 'firefox' && method === 'POST') {
        try {
          const body = await readBody(req).catch(() => ({}));
          const ffOpts = { resourcesDir: resourcesDir || '' };
          if (action === 'config') {
            const cur = ((store.get().settings || {}).firefoxVpn) || DEFAULT_FIREFOX_VPN_SETTINGS;
            const next = normalizeFirefoxVpnSettings(body, cur);
            store.update((s) => { s.settings.firefoxVpn = next; });
            store.save();
            syncFirefoxCoreConfig(next, ffOpts);
            broadcastState();
            return sendJson(res, 200, { ok: true, firefoxVpn: next });
          }
          if (action === 'install') {
            if (!installers.installSidecar) return httpError(res, 501, 'نصب‌کننده داخلی در دسترس نیست.');
            const proxyPort = engine && engine.status === 'running' ? engine.mixedPort : null;
            const out = await runVerifiedBinaryInstall('arman-vpn', () => installers.installSidecar('arman-vpn', { proxyPort }), ffOpts);
            broadcastState();
            return sendJson(res, 200, out);
          }
          if (action === 'start') {
            const cfg = ((store.get().settings || {}).firefoxVpn) || DEFAULT_FIREFOX_VPN_SETTINGS;
            const merged = Object.keys(body || {}).length ? normalizeFirefoxVpnSettings(body, cfg) : cfg;
            store.update((s) => { s.settings.firefoxVpn = merged; });
            store.save();
            const run = localConfigless.startFirefox(merged);
            if (merged.autoAddNode !== false) {
              const locLabel = merged.preferredLocation && merged.preferredLocation !== 'auto' ? ` · ${merged.preferredLocation.toUpperCase()}` : ' · Auto';
              upsertLocalSocksNode(store, { id: 'configless-firefox-vpn', name: `Firefox VPN${locLabel}`, port: merged.proxyPort, tag: 'firefox-vpn' });
            }
            broadcastState();
            return sendJson(res, 200, { ok: true, runtime: run, state: publicState() });
          }
          if (action === 'power') {
            const cfg = ((store.get().settings || {}).firefoxVpn) || DEFAULT_FIREFOX_VPN_SETTINGS;
            const out = await setFirefoxPowerOnCore(cfg.dashboardPort || 10820, Boolean(body.on), ffOpts);
            return sendJson(res, out.ok ? 200 : (out.coreOffline ? 409 : (out.status || 400)), out);
          }
          if (action === 'test') {
            const cfg = ((store.get().settings || {}).firefoxVpn) || DEFAULT_FIREFOX_VPN_SETTINGS;
            const out = await testFirefoxConnectionOnCore(cfg.dashboardPort || 10820, ffOpts);
            return sendJson(res, out.ok ? 200 : (out.coreOffline ? 409 : (out.status || 400)), out);
          }
          if (action === 'retry') {
            const cfg = ((store.get().settings || {}).firefoxVpn) || DEFAULT_FIREFOX_VPN_SETTINGS;
            const out = await retryFirefoxConnectionOnCore(cfg.dashboardPort || 10820, ffOpts);
            return sendJson(res, out.ok ? 200 : (out.coreOffline ? 409 : (out.status || 400)), out);
          }
          if (action === 'locations' && rest[3] === 'ping') {
            const cfg = ((store.get().settings || {}).firefoxVpn) || DEFAULT_FIREFOX_VPN_SETTINGS;
            const out = await pingFirefoxLocationsOnCore(cfg.dashboardPort || 10820, body.codes || [], { ...ffOpts, fresh: body.fresh !== false });
            return sendJson(res, out.ok ? 200 : (out.coreOffline ? 409 : (out.status || 400)), out);
          }
          if (action === 'test-isolated') {
            const cfg = ((store.get().settings || {}).firefoxVpn) || DEFAULT_FIREFOX_VPN_SETTINGS;
            const mainMixedPort = Number((engine && engine.mixedPort) || ((store.get().settings || {}).mixedPort) || 10808);
            const port = Number(body.port || cfg.proxyPort || 10810);
            const probe = await probeSocks5Port(port, '127.0.0.1', 3000);
            return sendJson(res, 200, {
              ...probe,
              host: '127.0.0.1',
              port,
              proxyUrl: `socks5://127.0.0.1:${port}`,
              mainMixedPort,
              portConflict: port === mainMixedPort,
            });
          }
          if (action === 'connect') {
            const st = store.get() || {};
            const mainMixedPort = Number((engine && engine.mixedPort) || ((st.settings || {}).mixedPort) || 10808);
            const cur = ((st.settings || {}).firefoxVpn) || DEFAULT_FIREFOX_VPN_SETTINGS;
            const isolated = body.isolated !== false;
            let targetProxyPort = Number(body.proxyPort || cur.proxyPort || 10810);
            let portBumped = false;
            if (isolated && targetProxyPort === mainMixedPort) {
              targetProxyPort = targetProxyPort + 9 <= 65535 ? targetProxyPort + 9 : 10819;
              portBumped = true;
            }
            const merged = normalizeFirefoxVpnSettings({
              preferredLocation: body.location || body.preferredLocation || cur.preferredLocation || 'auto',
              proxyPort: targetProxyPort,
            }, cur);
            store.update((s) => { s.settings.firefoxVpn = merged; });
            store.save();
            syncFirefoxCoreConfig(merged, ffOpts);
            const coreSynced = await selectFirefoxLocationOnCore(merged.dashboardPort, merged.preferredLocation, ffOpts);
            if (coreSynced.synced) {
              await setFirefoxPowerOnCore(merged.dashboardPort, true, ffOpts);
            }
            let started = false;
            if (!localConfigless.procs.firefox) {
              try {
                localConfigless.startFirefox(merged);
                started = true;
              } catch {}
            }
            const locObj = FIREFOX_VPN_LOCATIONS.find((l) => l.code === merged.preferredLocation);
            const locLabel = merged.preferredLocation === 'fastest'
              ? ' · Fastest'
              : (merged.preferredLocation && merged.preferredLocation !== 'auto'
                ? ` · ${locObj ? locObj.nameEn : merged.preferredLocation.toUpperCase()}`
                : ' · Auto');
            let node = null;
            if (body.addNode === true || body.isolated !== true) {
              node = upsertLocalSocksNode(store, {
                id: 'configless-firefox-vpn',
                name: `Firefox VPN${locLabel}`,
                port: merged.proxyPort,
                tag: 'firefox-vpn',
              });
            }
            broadcastState();
            return sendJson(res, 200, {
              ok: true,
              isolated,
              portBumped,
              proxyPort: merged.proxyPort,
              mainMixedPort,
              portConflict: merged.proxyPort === mainMixedPort,
              isolatedProxyUrl: `socks5://127.0.0.1:${merged.proxyPort}`,
              location: merged.preferredLocation,
              coreSynced: coreSynced.synced,
              started,
              node,
              dashboardUrl: `http://127.0.0.1:${merged.dashboardPort}/app/`,
              state: publicState(),
            });
          }
          if (action === 'stop') {
            const run = localConfigless.stopFirefox();
            broadcastState();
            return sendJson(res, 200, { ok: true, runtime: run });
          }
          if (action === 'add-node') {
            const cfg = ((store.get().settings || {}).firefoxVpn) || DEFAULT_FIREFOX_VPN_SETTINGS;
            const port = body.port !== undefined ? body.port : cfg.proxyPort;
            const locLabel = cfg.preferredLocation && cfg.preferredLocation !== 'auto' ? ` · ${cfg.preferredLocation.toUpperCase()}` : ' · Auto';
            const node = upsertLocalSocksNode(store, { id: 'configless-firefox-vpn', name: `Firefox VPN${locLabel}`, port, tag: 'firefox-vpn' });
            broadcastState();
            return sendJson(res, 200, { ok: true, node, state: publicState() });
          }
          if (action === 'signin' && (!rest[3] || rest[3] === 'start')) {
            const cfg = ((store.get().settings || {}).firefoxVpn) || DEFAULT_FIREFOX_VPN_SETTINGS;
            const out = await startFirefoxSignIn(cfg.dashboardPort || 10820, body, ffOpts);
            return sendJson(res, out.ok ? 202 : (out.coreOffline ? 409 : (out.status || 400)), out);
          }
          if (action === 'account') {
            const subAction = rest[3] || '';
            const cfg = ((store.get().settings || {}).firefoxVpn) || DEFAULT_FIREFOX_VPN_SETTINGS;
            const port = cfg.dashboardPort || 10820;
            const accId = body.id || body.accountId || '';
            if (subAction === 'add') {
              const out = await addFirefoxAccountOnCore(port, body, ffOpts);
              return sendJson(res, out.ok ? 200 : (out.coreOffline ? 409 : (out.status || 400)), out);
            }
            if (subAction === 'activate') {
              const out = await activateFirefoxAccount(port, accId, { ...ffOpts, powerOn: body.powerOn !== false });
              if (out.ok && cfg.autoAddNode !== false) {
                const locLabel = cfg.preferredLocation && cfg.preferredLocation !== 'auto' ? ` · ${cfg.preferredLocation.toUpperCase()}` : ' · Auto';
                upsertLocalSocksNode(store, { id: 'configless-firefox-vpn', name: `Firefox VPN${locLabel}`, port: cfg.proxyPort, tag: 'firefox-vpn' });
                broadcastState();
              }
              return sendJson(res, out.ok ? 200 : (out.coreOffline ? 409 : (out.status || 400)), out);
            }
            if (subAction === 'enabled') {
              const out = await setFirefoxAccountEnabled(port, accId, Boolean(body.enabled), ffOpts);
              return sendJson(res, out.ok ? 200 : (out.coreOffline ? 409 : (out.status || 400)), out);
            }
            if (subAction === 'refresh') {
              const out = await refreshFirefoxAccount(port, accId, ffOpts);
              return sendJson(res, out.ok ? 200 : (out.coreOffline ? 409 : (out.status || 400)), out);
            }
            if (subAction === 'reorder') {
              const out = await reorderFirefoxAccounts(port, body.ids || [], ffOpts);
              return sendJson(res, out.ok ? 200 : (out.coreOffline ? 409 : (out.status || 400)), out);
            }
            if (subAction === 'label') {
              const idStr = String(accId || '').trim();
              if (!idStr || !/^[A-Za-z0-9._:@-]{1,128}$/.test(idStr)) {
                return httpError(res, 400, 'شناسه اکانت نامعتبر است.');
              }
              const label = String(body.label || '').trim().slice(0, 64);
              const nextLabels = { ...((cfg.accountLabels && typeof cfg.accountLabels === 'object') ? cfg.accountLabels : {}) };
              if (label) nextLabels[idStr] = label;
              else delete nextLabels[idStr];
              const next = normalizeFirefoxVpnSettings({ accountLabels: nextLabels }, cfg);
              store.update((s) => { s.settings.firefoxVpn = next; });
              store.save();
              broadcastState();
              return sendJson(res, 200, { ok: true, id: idStr, label, accountLabels: next.accountLabels });
            }
            if (subAction === 'remove') {
              const out = await removeFirefoxAccountOnCore(port, accId, ffOpts);
              if (out.ok && cfg.accountLabels && cfg.accountLabels[accId]) {
                const nextLabels = { ...cfg.accountLabels };
                delete nextLabels[accId];
                store.update((s) => {
                  s.settings.firefoxVpn = normalizeFirefoxVpnSettings({ accountLabels: nextLabels }, cfg);
                });
                store.save();
                broadcastState();
              }
              return sendJson(res, out.ok ? 200 : (out.coreOffline ? 409 : (out.status || 400)), out);
            }
          }
        } catch (err) {
          return httpError(res, 400, err.message);
        }
      }
      if (target === 'firefox' && action === 'accounts' && method === 'GET') {
        try {
          const cfg = ((store.get().settings || {}).firefoxVpn) || DEFAULT_FIREFOX_VPN_SETTINGS;
          const info = await probeFirefoxDashboard(cfg.dashboardPort || 10820, { resourcesDir: resourcesDir || '', accountLabels: cfg.accountLabels });
          return sendJson(res, 200, { ok: true, ...info });
        } catch (err) {
          return sendJson(res, 200, { ok: true, reachable: false, accounts: [], hasAccount: false, error: err.message });
        }
      }
      if (target === 'riseup' && action === 'fetch' && method === 'POST') {
        try {
          const body = await readBody(req).catch(() => ({}));
          const maxNodes = Math.max(1, Math.min(12, Number(body.maxNodes || 6)));
          const fetched = await fetchRiseupVpnNodes({ maxNodes });
          let added = 0;
          store.update((st) => {
            st.nodes = Array.isArray(st.nodes) ? st.nodes : [];
            for (const prof of fetched.profiles) {
              const idx = st.nodes.findIndex((n) => n && n.id === prof.id);
              const entry = {
                ...prof,
                outbound: null,
                addedAt: Date.now(),
              };
              if (idx >= 0) st.nodes[idx] = { ...st.nodes[idx], ...entry, updatedAt: Date.now() };
              else { st.nodes.unshift(entry); added += 1; }
            }
          });
          store.save();
          broadcastState();
          return sendJson(res, 200, {
            ok: true,
            added,
            totalFetched: fetched.profiles.length,
            totalGateways: fetched.totalGateways,
            locations: fetched.locations,
            nodes: fetched.profiles.map((p) => ({ id: p.id, name: p.name, host: p.host, port: p.port, country: p.country })),
            state: publicState(),
          });
        } catch (err) {
          return httpError(res, 502, err.message || 'دریافت سرورهای RiseupVPN ناموفق بود.');
        }
      }
    }

    // ---------- v3.10 ACE Intelligence v2, Quality Score, Smart Groups, Subscription Diff & Privacy Audit ----------
    if (sub === 'usage-profiles' && method === 'GET') {
      const current = (ace && ace.usageProfile) || ((store.get().settings || {}).aceUsageProfile) || 'balanced';
      return sendJson(res, 200, { ok: true, current, profiles: Object.values(USAGE_PROFILES) });
    }
    if (sub === 'ace-profile' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const profileId = String(body.profile || 'balanced').trim().toLowerCase();
      if (!USAGE_PROFILES[profileId]) return httpError(res, 400, 'پروفایل استفاده نامعتبر است.');
      const next = ace && typeof ace.setUsageProfile === 'function' ? ace.setUsageProfile(profileId) : profileId;
      store.update((s) => {
        if (!s.settings) s.settings = {};
        s.settings.aceUsageProfile = next;
        if (typeof body.allowHierarchicalPriors === 'boolean') {
          s.settings.aceAllowHierarchicalPriors = body.allowHierarchicalPriors;
        }
      });
      store.save();
      broadcastState();
      return sendJson(res, 200, { ok: true, profile: next, meta: USAGE_PROFILES[next] });
    }
    if (sub === 'predict-failover' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const samples = Array.isArray(body.samples) ? body.samples : [];
      const report = ace && typeof ace.predictFailover === 'function'
        ? ace.predictFailover(samples)
        : evaluatePredictiveFailover(samples);
      return sendJson(res, 200, { ok: true, ...report });
    }
    if (sub === 'smart-groups' && method === 'GET') {
      const st = store.get();
      const groups = buildSmartServerGroups(st.nodes || [], bodyOrEmpty(st.telemetryById));
      const scores = {};
      for (const n of (st.nodes || [])) {
        if (n && n.id) scores[n.id] = computeNodeQualityScore(n, (st.telemetryById && st.telemetryById[n.id]) || {});
      }
      return sendJson(res, 200, { ok: true, groups, scores });
    }
    if (sub === 'subscription-diff' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const diff = diffSubscriptionNodes(body.prevNodes || [], body.nextNodes || []);
      return sendJson(res, 200, { ok: true, ...diff });
    }
    if (sub === 'privacy-audit' && method === 'GET') {
      const st = store.get();
      const learningStats = (st.settings && st.settings.aceLearningStats) || {};
      const counts = {
        fingerprints: Object.keys(learningStats).filter((k) => !/^(isp|asn|type):/.test(k) && k !== 'global').length,
        learningContexts: Object.keys(learningStats).length,
        blackBoxEvents: blackBox && Array.isArray(blackBox.events) ? blackBox.events.length : 0,
        trafficFlows: engine && Array.isArray(engine.history) ? engine.history.length : 0,
        syncProfiles: 0,
      };
      return sendJson(res, 200, { ok: true, ...buildPrivacyAuditSummary(st.settings || {}, counts) });
    }

    // ---------- v4.1 Sayeban Cloud Panel Pro (1-Click Cloudflare Worker Serverless Suite) ----------
    if (resource === 'v3' && rest[0] === 'cloud-panel') {
      const action = rest[1] || '';
      if (action === 'meta' && method === 'GET') {
        return sendJson(res, 200, {
          ok: true,
          version: '4.3.0',
          brand: 'Sayeban Cloud Panel',
          ports: CLOUDFLARE_TLS_PORTS,
          utlsFingerprints: UTLS_FINGERPRINTS,
          alpnOptions: ALPN_OPTIONS,
          fragmentPresets: FRAGMENT_PRESETS,
          themes: Object.keys(THEME_ACCENTS),
          themePalettes: THEME_ACCENTS,
        });
      }
      if (action === 'generate' && method === 'POST') {
        try {
          const body = await readBody(req).catch(() => ({}));
          const bundle = generateSayebanCloudPanelBundle(body || {});
          let importedNodes = [];
          if (body && body.importNode) {
            store.update((s) => {
              if (!Array.isArray(s.nodes)) s.nodes = [];
              if (bundle.node) {
                s.nodes.unshift(bundle.node);
                importedNodes.push(bundle.node.id);
              }
              if (bundle.trojanNode) {
                s.nodes.unshift(bundle.trojanNode);
                importedNodes.push(bundle.trojanNode.id);
              }
            });
            store.save();
            broadcastState();
          }
          return sendJson(res, 200, { ok: true, ...bundle, importedNodes, state: body && body.importNode ? publicState() : undefined });
        } catch (err) {
          return httpError(res, 400, err.message || 'تولید پنل ابری سایه‌بان ناموفق بود.');
        }
      }
      if (action === 'verify' && method === 'POST') {
        try {
          const body = await readBody(req).catch(() => ({}));
          const out = await verifyCloudflareCredentials({
            accountId: body.accountId,
            apiToken: body.apiToken,
          });
          return sendJson(res, 200, out);
        } catch (err) {
          return httpError(res, 400, err.message || 'تایید دسترسی کلودفلیر ناموفق بود.');
        }
      }
      if (action === 'health' && method === 'POST') {
        try {
          const body = await readBody(req).catch(() => ({}));
          const out = await probeWorkerHealth({
            healthUrl: body.healthUrl,
          });
          return sendJson(res, 200, out);
        } catch (err) {
          return httpError(res, 400, err.message || 'بررسی سلامت Worker ناموفق بود.');
        }
      }
      if (action === 'push-kv' && method === 'POST') {
        try {
          const body = await readBody(req).catch(() => ({}));
          const out = await pushWorkerLiveSettings({
            panelUrl: body.panelUrl,
            adminToken: body.adminToken,
            settings: body.settings && typeof body.settings === 'object' ? body.settings : {},
          });
          return sendJson(res, 200, out);
        } catch (err) {
          return httpError(res, 400, err.message || 'ارسال تنظیمات زنده به KV ناموفق بود.');
        }
      }
      if (action === 'deploy' && method === 'POST') {
        try {
          const body = await readBody(req).catch(() => ({}));
          const out = await deployWorkerToCloudflare({
            accountId: body.accountId,
            apiToken: body.apiToken,
            workerName: body.workerName || 'sayeban-cloud-edge',
            enableKv: body.enableKv !== false,
            enableWorkersDev: body.enableWorkersDev !== false,
            bundleOpts: {
              workerHost: body.workerHost || '',
              uuid: body.uuid || '',
              trojanPassword: body.trojanPassword || '',
              adminToken: body.adminToken || '',
              panelPath: body.panelPath || '',
              wsPath: body.wsPath || '',
              trojanPath: body.trojanPath || '',
              subPath: body.subPath || '',
              cleanIps: body.cleanIps || (body.cleanIp ? [body.cleanIp] : []),
              proxyIp: body.proxyIp || body.relayHost || '',
              proxyIps: Array.isArray(body.proxyIps) ? body.proxyIps : (body.proxyIp ? String(body.proxyIp).split(/[\s,;]+/).filter(Boolean) : []),
              themeId: body.themeId || 'midnight-teal',
              enableVless: body.enableVless !== false,
              enableTrojan: body.enableTrojan !== false,
              enableCoverPage: body.enableCoverPage !== false,
              defaultLang: body.defaultLang || 'fa',
              ports: Array.isArray(body.ports) ? body.ports : [443],
              fragmentHint: body.fragmentHint !== false,
              fragment: body.fragment && typeof body.fragment === 'object' ? body.fragment : null,
              utlsFp: body.utlsFp || 'chrome',
              alpn: body.alpn || 'http/1.1',
              egressLabel: body.egressLabel || '',
              panelTitle: body.panelTitle || 'Sayeban Cloud Panel',
            },
          });
          let importedNodes = [];
          if (body && body.importNode !== false) {
            store.update((s) => {
              if (!Array.isArray(s.nodes)) s.nodes = [];
              if (out.node) {
                s.nodes.unshift(out.node);
                importedNodes.push(out.node.id);
              }
              if (out.trojanNode) {
                s.nodes.unshift(out.trojanNode);
                importedNodes.push(out.trojanNode.id);
              }
            });
            store.save();
            broadcastState();
          }
          return sendJson(res, 200, { ...out, importedNodes, state: publicState() });
        } catch (err) {
          return httpError(res, 400, err.message || 'استقرار روی کلودفلیر ناموفق بود.');
        }
      }
    }

    // Encrypted multi-frame QR transfer (SYBQR1: compatible with Android CryptoSync.kt)
    if (sub === 'sync' && sub2 === 'qr-export' && method === 'POST') {
      try {
        const body = await readBody(req).catch(() => ({}));
        const password = String(body.password || '');
        if (password.length < 6) {
          return httpError(res, 400, 'رمز عبور باید حداقل ۶ کاراکتر باشد.');
        }
        const rawText = String(body.text || '').trim();
        let plainPayload = rawText;
        if (!plainPayload) {
          const ids = Array.isArray(body.nodeIds) ? body.nodeIds.map(String) : [];
          const allNodes = store.get().nodes || [];
          const picked = ids.length ? allNodes.filter((n) => n && ids.includes(String(n.id))) : allNodes.slice(0, 20);
          if (!picked.length) return httpError(res, 400, 'کانفیگی برای انتقال انتخاب نشده است.');
          const lines = picked.map((n) => n.raw || '').filter(Boolean);
          plainPayload = lines.length ? lines.join('\n') : JSON.stringify({
            app: 'sayeban-desktop',
            version: 1,
            nodes: picked.map((n) => ({
              name: n.name,
              protocol: n.protocol,
              host: n.host,
              port: n.port,
              outbound: n.outbound,
              raw: n.raw || '',
            })),
          });
        }
        const chunkSize = Math.max(80, Math.min(220, Number(body.chunkSize) || 180));
        const { envelope, frames } = buildEncryptedQrFrames(plainPayload, password, chunkSize);
        return sendJson(res, 200, { ok: true, envelope, frames, totalFrames: frames.length, chunkSize });
      } catch (err) {
        return httpError(res, 400, err.message || 'ساخت کد QR رمزنگاری‌شده ناموفق بود.');
      }
    }

    if (sub === 'sync' && sub2 === 'qr-import' && method === 'POST') {
      try {
        const body = await readBody(req).catch(() => ({}));
        const password = String(body.password || '');
        if (password.length < 6) {
          return httpError(res, 400, 'رمز عبور باید حداقل ۶ کاراکتر باشد.');
        }
        const payload = Array.isArray(body.frames) && body.frames.length ? body.frames : String(body.payload || body.envelope || '').trim();
        if (!payload || (Array.isArray(payload) && !payload.length)) {
          return httpError(res, 400, 'بسته یا فریم‌های رمزنگاری‌شده وارد نشده‌اند.');
        }
        const decoded = decodeEncryptedQrPayload(payload, password);
        let parsedNodes = [];
        const trimmed = String(decoded || '').trim();
        if (trimmed.startsWith('{')) {
          const obj = JSON.parse(trimmed);
          const candidateText = Array.isArray(obj.nodes)
            ? obj.nodes.map((n) => n && (n.rawUri || n.raw)).filter(Boolean).join('\n')
            : '';
          if (candidateText) {
            parsedNodes = parseAnyContent(candidateText).nodes || [];
          } else if (Array.isArray(obj.nodes)) {
            parsedNodes = obj.nodes.filter((n) => n && n.protocol && n.outbound);
          }
        } else {
          parsedNodes = parseAnyContent(trimmed).nodes || [];
        }
        if (!parsedNodes.length) {
          return sendJson(res, 200, { ok: true, added: 0, text: trimmed, state: publicState() });
        }
        const added = store.addNodes(parsedNodes, {});
        store.save();
        if (typeof store._migrate === 'function') store._migrate();
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, added: added.length, nodes: added, warning, state: publicState() });
      } catch (err) {
        return httpError(res, 400, err.message || 'رمزگشایی یا ایمپورت QR ناموفق بود.');
      }
    }

    if (sub === 'nodes' && sub2 === 'stability-scores' && method === 'GET') {
      const s = store.get();
      const results = s.results || {};
      const scores = {};
      for (const n of (s.nodes || [])) {
        if (!n || !n.id) continue;
        const sc = computeStabilityScore(results[n.id]);
        scores[n.id] = Number.isFinite(sc) ? sc : null;
      }
      return sendJson(res, 200, { ok: true, scores });
    }

    if (sub === 'node-audit' && !sub2 && method === 'GET') {
      return sendJson(res, 200, runNodeAudit(store.get()));
    }

    if (sub === 'node-audit' && sub2 === 'fix' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const result = repairNodeAudit(store, {
        dedupe: body.dedupe !== false,
        removeBroken: Boolean(body.removeBroken),
      });
      const warning = result.removedTotal > 0 ? await restartIfRunning() : null;
      broadcastState();
      return sendJson(res, 200, { ...result, warning, state: publicState() });
    }

    if (sub === 'ech' && sub2 === 'lookup' && method === 'GET') {
      const domain = String(url.searchParams.get('domain') || '').trim();
      if (!domain) return httpError(res, 400, 'نام دامنه وارد نشده است.');
      const ech = await lookupEchConfig(domain);
      return sendJson(res, ech.ok ? 200 : 400, ech);
    }

    if (sub === 'cloud-panel' && sub2 === 'qr-export' && method === 'POST') {
      try {
        const body = await readBody(req).catch(() => ({}));
        const password = String(body.password || '');
        if (password.length < 6) {
          return httpError(res, 400, 'رمز عبور باید حداقل ۶ کاراکتر باشد.');
        }
        const rawLinks = Array.isArray(body.links)
          ? body.links.map((l) => String(l || '').trim()).filter(Boolean)
          : String(body.text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        if (!rawLinks.length) {
          return httpError(res, 400, 'لینکی برای تولید QR رمزنگاری‌شده وجود ندارد.');
        }
        const chunkSize = Math.max(80, Math.min(220, Number(body.chunkSize) || 180));
        const { envelope, frames } = buildEncryptedQrFrames(rawLinks.join('\n'), password, chunkSize);
        return sendJson(res, 200, { ok: true, envelope, frames, totalFrames: frames.length, chunkSize });
      } catch (err) {
        return httpError(res, 400, err.message || 'تولید QR رمزنگاری‌شده ناموفق بود.');
      }
    }

    if (sub === 'stability' && sub2 === 'hourly' && method === 'GET') {
      const nodeId = String(url.searchParams.get('nodeId') || '').trim();
      const operator = String(url.searchParams.get('operator') || '').trim();
      const hourRaw = url.searchParams.get('hour');
      const hour = hourRaw !== null && hourRaw !== '' ? Number(hourRaw) : new Date().getHours();
      const stats = blackBox && typeof blackBox.getHourlyOperatorStats === 'function'
        ? blackBox.getHourlyOperatorStats(nodeId, operator)
        : {};
      const quarantine = {};
      if (blackBox && typeof blackBox.shouldQuarantineNode === 'function') {
        for (const n of (store.get().nodes || [])) {
          if (n && n.id) {
            quarantine[n.id] = blackBox.shouldQuarantineNode(n.id, { operator: operator || 'default', hour });
          }
        }
      }
      return sendJson(res, 200, { ok: true, hour, operator: operator || 'default', stats, quarantine });
    }

    if (sub === 'stability' && sub2 === 'record' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const nodeId = String(body.nodeId || '').trim();
      if (!nodeId) return httpError(res, 400, 'شناسه سرور الزامی است.');
      const entry = blackBox && typeof blackBox.recordHourlySample === 'function'
        ? blackBox.recordHourlySample(nodeId, {
          operator: body.operator || 'default',
          ok: Boolean(body.ok),
          latencyMs: body.latencyMs,
          hour: body.hour !== undefined ? Number(body.hour) : undefined,
        })
        : null;
      return sendJson(res, 200, { ok: true, entry });
    }

    if (sub === 'scenario-preset' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const presetId = String(body.preset || body.id || '').trim().toLowerCase();
      const PRESETS = {
        balanced: {
          labelFa: 'متعادل',
          labelEn: 'Balanced',
          usageProfile: 'balanced',
          blockQuic: false,
          fragmentEnabled: false,
          recordFragment: false,
          dnsLeakProtection: true,
          routingMode: 'bypass-ir',
          remoteDns: 'https://1.1.1.1/dns-query',
        },
        gaming: {
          labelFa: 'گیمینگ',
          labelEn: 'Gaming',
          usageProfile: 'gaming',
          blockQuic: false,
          fragmentEnabled: false,
          recordFragment: false,
          dnsLeakProtection: true,
          routingMode: 'bypass-ir',
          remoteDns: 'udp://1.1.1.1',
        },
        ai_dev: {
          labelFa: 'هوش مصنوعی',
          labelEn: 'AI & Dev',
          usageProfile: 'ai_dev',
          blockQuic: true,
          fragmentEnabled: true,
          recordFragment: false,
          dnsLeakProtection: true,
          routingMode: 'bypass-ir',
          remoteDns: 'https://1.1.1.1/dns-query',
        },
        streaming: {
          labelFa: 'استریم',
          labelEn: 'Streaming',
          usageProfile: 'streaming',
          blockQuic: false,
          fragmentEnabled: false,
          recordFragment: false,
          dnsLeakProtection: true,
          routingMode: 'bypass-ir',
          remoteDns: 'https://8.8.8.8/dns-query',
        },
        antidpi: {
          labelFa: 'ضد DPI',
          labelEn: 'Anti-DPI',
          usageProfile: 'antidpi',
          blockQuic: true,
          fragmentEnabled: true,
          recordFragment: true,
          dnsLeakProtection: true,
          routingMode: 'bypass-ir',
          remoteDns: 'https://1.1.1.1/dns-query',
        },
      };
      const chosen = PRESETS[presetId];
      if (!chosen) {
        return httpError(res, 400, 'پریست نامعتبر است.');
      }
      const st = store.get();
      if (!st.settings || typeof st.settings !== 'object') st.settings = {};
      st.settings.usageProfile = chosen.usageProfile;
      st.settings.blockQuic = chosen.blockQuic;
      st.settings.fragmentEnabled = chosen.fragmentEnabled;
      st.settings.recordFragment = chosen.recordFragment;
      st.settings.dnsLeakProtection = chosen.dnsLeakProtection;
      st.settings.routingMode = chosen.routingMode;
      st.settings.remoteDns = chosen.remoteDns;
      store.save();
      const warning = await restartIfRunning();
      broadcastState();
      return sendJson(res, 200, {
        ok: true,
        preset: presetId,
        applied: chosen,
        warning: warning || null,
        state: publicState(),
      });
    }

    if (sub === 'ab-test' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const st = store.get();
      const nodes = Array.isArray(st.nodes) ? st.nodes : [];
      const selectedNode = (body.nodeId && nodes.find((n) => n.id === body.nodeId))
        || nodes.find((n) => n.id === st.selected)
        || nodes[0]
        || null;
      const targetHost = String(body.host || (selectedNode && selectedNode.host) || 'www.cloudflare.com').trim();
      const targetPort = Math.max(1, Math.min(65535, Number(body.port || (selectedNode && selectedNode.port) || 443)));
      const servername = String(body.servername || (selectedNode && selectedNode.outbound && selectedNode.outbound.tls && selectedNode.outbound.tls.server_name) || targetHost).trim();
      const samplesCount = Math.max(2, Math.min(4, Number(body.samples) || 3));
      const runBatch = async () => {
        const latencies = [];
        let okCount = 0;
        let lastErr = '';
        for (let i = 0; i < samplesCount; i += 1) {
          const r = await checkTcpPort(targetHost, targetPort, 3000).catch((err) => ({ ok: false, error: err && err.message }));
          if (r && r.ok) {
            okCount += 1;
            const ms = Number(r.elapsedMs ?? r.ms ?? r.latencyMs ?? r.rttMs);
            if (Number.isFinite(ms) && ms >= 0) latencies.push(ms);
          } else {
            lastErr = (r && r.error) ? String(r.error) : 'timeout';
          }
        }
        const avgMs = latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : null;
        let jitterMs = null;
        if (latencies.length >= 2) {
          let diffSum = 0;
          for (let i = 1; i < latencies.length; i += 1) diffSum += Math.abs(latencies[i] - latencies[i - 1]);
          jitterMs = Math.round(diffSum / (latencies.length - 1));
        }
        const tls = await inspectTlsEndpoint(targetHost, { port: targetPort, servername, timeoutMs: 3500 }).catch((err) => ({ ok: false, error: err && err.message }));
        return {
          samples: samplesCount,
          okCount,
          passRate: Number((okCount / samplesCount).toFixed(2)),
          avgMs,
          jitterMs,
          tlsOk: Boolean(tls && tls.ok),
          tlsVersion: (tls && (tls.protocol || tls.tlsVersion)) || null,
          lastError: lastErr || (tls && !tls.ok ? String(tls.error || '') : ''),
        };
      };
      const baseline = await runBatch();
      const candidate = await runBatch();
      const settingsNow = st.settings || {};
      const activeTactics = [];
      if (settingsNow.fragmentEnabled) activeTactics.push('Fragment');
      if (settingsNow.recordFragment) activeTactics.push('Record Fragment');
      if (settingsNow.blockQuic) activeTactics.push('Block QUIC');
      if (settingsNow.echEnabled) activeTactics.push('ECH');
      const deltaMs = (baseline.avgMs !== null && candidate.avgMs !== null) ? (candidate.avgMs - baseline.avgMs) : null;
      const passDelta = Number((candidate.passRate - baseline.passRate).toFixed(2));
      const recommendationFa = !baseline.tlsOk && !candidate.tlsOk
        ? 'در دسترس نبودن TLS روی این مقصد؛ فعال‌سازی Fragment + Block QUIC و تست سرور جایگزین پیشنهاد می‌شود.'
        : (activeTactics.length === 0
          ? 'تست پایه انجام شد. برای مقایسه واقعی زیر فیلترینگ DPI، پریست «ضد DPI» را فعال کرده و دوباره اجرا کنید.'
          : `تست با تاکتیک‌های فعال (${activeTactics.join('، ')}) انجام شد. نتیجه واقعی بر اساس ${samplesCount} نمونه TCP و یک هندشیک TLS ثبت گردید.`);
      const recommendationEn = !baseline.tlsOk && !candidate.tlsOk
        ? 'TLS probe failed on this target. Enable Fragment + Block QUIC or try a backup node.'
        : (activeTactics.length === 0
          ? 'Baseline measured. Enable the Anti-DPI preset and re-run to compare under DPI conditions.'
          : `Measured with active tactics (${activeTactics.join(', ')}) using ${samplesCount} TCP probes and a TLS handshake.`);
      return sendJson(res, 200, {
        ok: true,
        target: { host: targetHost, port: targetPort, servername, nodeId: selectedNode ? selectedNode.id : null, nodeName: selectedNode ? selectedNode.name : targetHost },
        activeTactics,
        baseline,
        candidate,
        deltaMs,
        passDelta,
        note: 'Both rounds execute real TCP/TLS probes against the live target; sing-box Fragment/QUIC rules apply inside the active tunnel rather than raw Node.js sockets.',
        recommendationFa,
        recommendationEn,
        measuredAt: new Date().toISOString(),
      });
    }

    if (sub === 'anti-dpi' && sub2 === 'options' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const st = store.get();
      if (!st.settings || typeof st.settings !== 'object') st.settings = {};
      if (body.utlsRotation !== undefined) st.settings.utlsRotation = Boolean(body.utlsRotation);
      if (body.dnsPoolEnabled !== undefined) st.settings.dnsPoolEnabled = Boolean(body.dnsPoolEnabled);
      if (body.blockDnsLeakUdp53 !== undefined) st.settings.blockDnsLeakUdp53 = Boolean(body.blockDnsLeakUdp53);
      if (body.paddingProfile !== undefined) {
        const key = String(body.paddingProfile || 'balanced').trim().toLowerCase();
        st.settings.paddingProfile = PADDING_PROFILES[key] ? key : 'balanced';
      }
      if (Array.isArray(body.dnsPool)) {
        const cleaned = body.dnsPool.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 8);
        st.settings.dnsPool = cleaned.length ? cleaned : DEFAULT_DNS_POOL.slice();
      }
      store.save();
      const warning = await restartIfRunning();
      broadcastState();
      return sendJson(res, 200, {
        ok: true,
        options: {
          utlsRotation: Boolean(st.settings.utlsRotation),
          paddingProfile: st.settings.paddingProfile || 'balanced',
          dnsPoolEnabled: Boolean(st.settings.dnsPoolEnabled),
          blockDnsLeakUdp53: Boolean(st.settings.blockDnsLeakUdp53),
          dnsPool: Array.isArray(st.settings.dnsPool) && st.settings.dnsPool.length ? st.settings.dnsPool : DEFAULT_DNS_POOL,
        },
        warning: warning || null,
        state: publicState(),
      });
    }

    if (sub === 'xhttp-fallback' && method === 'POST') {
      try {
        const body = await readBody(req).catch(() => ({}));
        const st = store.get();
        const nodes = Array.isArray(st.nodes) ? st.nodes : [];
        const srcNode = (body.nodeId && nodes.find((n) => n && n.id === body.nodeId))
          || nodes.find((n) => n && n.id === st.selected)
          || null;
        if (!srcNode) return httpError(res, 404, 'سرور مبدأ یافت نشد.');
        const created = buildXhttpFallbackNode(srcNode, {
          host: body.host,
          port: body.port,
          sni: body.sni,
          path: body.path || '/xhttp',
          mode: body.mode || 'auto',
        });
        st.nodes.unshift(created);
        store.save();
        if (typeof store._migrate === 'function') store._migrate();
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, node: created, warning: warning || null, state: publicState() });
      } catch (err) {
        return httpError(res, 400, err.message || 'ساخت مسیر پشتیبان XHTTP ناموفق بود.');
      }
    }

    if (sub === 'relay-chain' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const st = store.get();
      const nodes = Array.isArray(st.nodes) ? st.nodes : [];
      if (body.clear) {
        const target = nodes.find((n) => n && n.id === body.exitNodeId);
        if (!target) return httpError(res, 404, 'سرور خروجی یافت نشد.');
        delete target.detourNodeId;
        store.save();
        const warning = await restartIfRunning();
        broadcastState();
        return sendJson(res, 200, { ok: true, cleared: true, exitNodeId: target.id, warning: warning || null, state: publicState() });
      }
      const check = validateRelayChain(nodes, body.entryNodeId, body.exitNodeId);
      if (!check.ok) return httpError(res, 400, check.error);
      check.exitNode.detourNodeId = check.entryNode.id;
      st.selected = check.exitNode.id;
      store.save();
      const warning = await restartIfRunning();
      broadcastState();
      return sendJson(res, 200, {
        ok: true,
        entryNodeId: check.entryNode.id,
        exitNodeId: check.exitNode.id,
        entryName: check.entryNode.name,
        exitName: check.exitNode.name,
        warning: warning || null,
        state: publicState(),
      });
    }

    return httpError(res, 404, 'مسیر v3 یافت نشد.');
  };
}

function bodyOrEmpty(obj) {
  return obj && typeof obj === 'object' ? obj : {};
}

module.exports = { createV3Router };
