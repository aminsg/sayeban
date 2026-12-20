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
const { randomId } = require('../store');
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
}) {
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

    return httpError(res, 404, 'مسیر v3 یافت نشد.');
  };
}

module.exports = { createV3Router };
