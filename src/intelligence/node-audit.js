'use strict';

const { validateOutboundForSingBox } = require('../config');
const { convertNodeToXrayOutbound } = require('../xray-config');
const { convertNodeToMihomoProxy } = require('../mihomo-config');
const { computeStabilityScore } = require('../crypto-qr-sync');

const IPV4_RE = /^(?:\d{1,3}\.){3}\d{1,3}$/;

function isIpLiteral(host) {
  const h = String(host || '').trim().replace(/^\[|\]$/g, '');
  if (!h) return false;
  if (IPV4_RE.test(h)) return true;
  return h.includes(':');
}

function canonicalNodeFingerprint(node) {
  if (!node || typeof node !== 'object') return '';
  const ob = node.outbound || {};
  const proto = String(ob.type || node.protocol || '').trim().toLowerCase();
  const host = String(ob.server || node.host || '').trim().toLowerCase();
  const port = Number(ob.server_port || node.port || 0);
  const cred = String(ob.uuid || ob.password || ob.auth_str || ob.private_key || '').trim();
  const tr = ob.transport || {};
  const net = String(tr.type || '').trim().toLowerCase();
  const trPath = String(tr.path || tr.service_name || '').trim();
  const sni = String((ob.tls && ob.tls.server_name) || '').trim().toLowerCase();
  return `${proto}|${host}|${port}|${cred}|${net}|${trPath}|${sni}`;
}

function inspectNode(node, result, settings = {}) {
  const ob = (node && node.outbound) || {};
  const proto = String(ob.type || (node && node.protocol) || 'unknown').trim().toLowerCase();
  const host = String(ob.server || (node && node.host) || '').trim();
  const sbCheck = validateOutboundForSingBox(node);
  const xrayOk = Boolean(node && node.outbound && convertNodeToXrayOutbound(node, `node-${node.id}`, settings, ''));
  const mihomoOk = Boolean(node && node.outbound && convertNodeToMihomoProxy(node, `node-${node.id}`, ''));

  const warnings = [];
  if (ob.tls && ob.tls.enabled) {
    if (ob.tls.insecure === true) {
      warnings.push({
        code: 'insecure_tls',
        severity: 'warn',
        messageFa: 'گواهی TLS بدون بررسی اعتبار (insecure) پذیرفته می‌شود.',
        messageEn: 'TLS certificate verification is disabled (insecure).',
      });
    }
    const isReality = Boolean(ob.tls.reality && ob.tls.reality.enabled);
    if (!isReality && (!ob.tls.utls || !ob.tls.utls.fingerprint)) {
      warnings.push({
        code: 'missing_utls',
        severity: 'info',
        messageFa: 'اثر انگشت uTLS تنظیم نشده است (ممکن است در برابر DPI آسیب‌پذیرتر باشد).',
        messageEn: 'uTLS fingerprint is not set (may be more distinguishable to DPI).',
      });
    }
    if (isIpLiteral(host) && !String(ob.tls.server_name || '').trim()) {
      warnings.push({
        code: 'ip_without_sni',
        severity: 'warn',
        messageFa: 'آدرس سرور IP است ولی SNI تنظیم نشده است.',
        messageEn: 'Server host is an IP literal without an explicit SNI.',
      });
    }
  } else if (['vless', 'vmess', 'trojan'].includes(proto) && !(ob.transport && ob.transport.type === 'grpc')) {
    warnings.push({
      code: 'no_tls',
      severity: 'info',
      messageFa: 'اتصال بدون لایه TLS است.',
      messageEn: 'Connection has no TLS layer.',
    });
  }

  const score = computeStabilityScore(result);
  return {
    id: String((node && node.id) || ''),
    name: String((node && node.name) || host || 'Unnamed'),
    protocol: proto,
    host,
    port: Number(ob.server_port || (node && node.port) || 0),
    compatibility: {
      singBox: Boolean(sbCheck && sbCheck.ok),
      singBoxReason: sbCheck && !sbCheck.ok ? String(sbCheck.reason || 'invalid') : null,
      xray: xrayOk,
      mihomo: mihomoOk,
    },
    broken: !sbCheck.ok && !xrayOk && !mihomoOk,
    warnings,
    stabilityScore: Number.isFinite(score) ? score : null,
    fingerprint: canonicalNodeFingerprint(node),
  };
}

function runNodeAudit(state = {}) {
  const nodes = Array.isArray(state.nodes) ? state.nodes.filter(Boolean) : [];
  const results = state.results || {};
  const settings = state.settings || {};
  const selectedId = String(state.selected || '');

  const items = nodes.map((n) => inspectNode(n, results[n.id], settings));
  const groupsMap = new Map();
  for (const item of items) {
    if (!item.fingerprint) continue;
    if (!groupsMap.has(item.fingerprint)) groupsMap.set(item.fingerprint, []);
    groupsMap.get(item.fingerprint).push(item);
  }

  const duplicateGroups = [];
  let duplicateNodeCount = 0;
  for (const [fp, list] of groupsMap.entries()) {
    if (list.length <= 1) continue;
    // Choose best copy to keep: prefer selected node if healthy, else lowest stability score
    const sorted = [...list].sort((a, b) => {
      if (a.broken !== b.broken) return a.broken ? 1 : -1;
      const sa = a.stabilityScore ?? Number.POSITIVE_INFINITY;
      const sb = b.stabilityScore ?? Number.POSITIVE_INFINITY;
      if (sa !== sb) return sa - sb;
      if (a.id === selectedId) return -1;
      if (b.id === selectedId) return 1;
      return 0;
    });
    const keep = sorted[0];
    const remove = sorted.slice(1);
    duplicateNodeCount += remove.length;
    duplicateGroups.push({
      fingerprint: fp,
      keepId: keep.id,
      keepName: keep.name,
      removeIds: remove.map((r) => r.id),
      count: list.length,
    });
  }

  const singBoxCompatible = items.filter((i) => i.compatibility.singBox).length;
  const xrayCompatible = items.filter((i) => i.compatibility.xray).length;
  const mihomoCompatible = items.filter((i) => i.compatibility.mihomo).length;
  const brokenItems = items.filter((i) => i.broken);
  const insecureCount = items.filter((i) => i.warnings.some((w) => w.code === 'insecure_tls')).length;
  const missingUtlsCount = items.filter((i) => i.warnings.some((w) => w.code === 'missing_utls')).length;

  return {
    ok: true,
    checkedAt: Date.now(),
    summary: {
      total: items.length,
      singBoxCompatible,
      xrayCompatible,
      mihomoCompatible,
      brokenCount: brokenItems.length,
      duplicateGroupCount: duplicateGroups.length,
      duplicateNodeCount,
      insecureCount,
      missingUtlsCount,
    },
    duplicateGroups,
    brokenNodes: brokenItems.map((b) => ({
      id: b.id,
      name: b.name,
      protocol: b.protocol,
      reason: b.compatibility.singBoxReason || 'invalid outbound',
    })),
    nodes: items,
  };
}

/**
 * Applies deduplication and optional removal of broken nodes directly on a Store instance.
 * Preserves or safely remaps `selected` so the user never ends up with a dangling selection.
 */
function repairNodeAudit(store, options = {}) {
  const dedupe = options.dedupe !== false;
  const removeBroken = Boolean(options.removeBroken);
  const state = store.get();
  const audit = runNodeAudit(state);
  const toRemove = new Set();
  const remapSelected = new Map();

  if (dedupe) {
    for (const grp of audit.duplicateGroups) {
      for (const rid of grp.removeIds) {
        toRemove.add(String(rid));
        remapSelected.set(String(rid), String(grp.keepId));
      }
    }
  }
  if (removeBroken) {
    for (const b of audit.brokenNodes) {
      toRemove.add(String(b.id));
    }
  }

  let removedDuplicates = 0;
  let removedBroken = 0;
  const brokenSet = new Set(audit.brokenNodes.map((b) => String(b.id)));
  const prevSelected = String(state.selected || '');
  const nextNodes = [];

  for (const n of (state.nodes || [])) {
    const id = String((n && n.id) || '');
    if (toRemove.has(id)) {
      if (brokenSet.has(id) && removeBroken) removedBroken += 1;
      else removedDuplicates += 1;
      if (state.results && id in state.results) delete state.results[id];
      continue;
    }
    nextNodes.push(n);
  }

  state.nodes = nextNodes;
  if (prevSelected && toRemove.has(prevSelected)) {
    const remapped = remapSelected.get(prevSelected);
    if (remapped && nextNodes.some((n) => String(n.id) === remapped)) {
      state.selected = remapped;
    } else {
      state.selected = nextNodes.length ? String(nextNodes[0].id) : '';
    }
  }
  store.save();

  return {
    ok: true,
    removedDuplicates,
    removedBroken,
    removedTotal: toRemove.size,
    remaining: nextNodes.length,
    selected: state.selected,
    audit: runNodeAudit(store.get()),
  };
}

module.exports = {
  canonicalNodeFingerprint,
  runNodeAudit,
  repairNodeAudit,
};
