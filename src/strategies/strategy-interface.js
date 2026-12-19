'use strict';

const STRATEGY_STATUS = {
  AVAILABLE: 'available',
  REQUIRES_INSTALL: 'requires_install',
  REQUIRES_INFRA: 'requires_infra',
  REQUIRES_CONFIG: 'requires_config',
  BLOCKED: 'blocked',
  UNAVAILABLE: 'unavailable',
  UNSUPPORTED: 'unsupported',
};

const STRATEGY_STATUS_LABELS = {
  available: { fa: 'آماده استفاده', en: 'Available' },
  requires_install: { fa: 'نیاز به نصب باینری', en: 'Requires Installation' },
  requires_infra: { fa: 'نیاز به زیرساخت/سرور خارجی', en: 'Requires External Infrastructure' },
  requires_config: { fa: 'نیاز به پیکربندی', en: 'Requires Configuration' },
  blocked: { fa: 'مسدود یا غیرقابل دسترس در این شبکه', en: 'Blocked' },
  unavailable: { fa: 'در دسترس نیست', en: 'Unavailable' },
  unsupported: { fa: 'پشتیبانی نمی‌شود', en: 'Unsupported' },
};

function normalizeStrategyDescriptor(def) {
  return {
    id: String(def.id),
    name: String(def.name || def.id),
    nameFa: String(def.nameFa || def.name || def.id),
    category: String(def.category || 'proxy'),
    requirements: Array.isArray(def.requirements) ? def.requirements : [],
    capabilities: Array.isArray(def.capabilities) ? def.capabilities : [],
    supportedPlatforms: Array.isArray(def.supportedPlatforms) ? def.supportedPlatforms : ['win32', 'linux', 'darwin'],
    estimatedCost: Number.isFinite(def.estimatedCost) ? def.estimatedCost : 0.2,
    requiresExternalInfrastructure: Boolean(def.requiresExternalInfrastructure),
    isAvailable: typeof def.isAvailable === 'function' ? def.isAvailable : async () => ({ status: STRATEGY_STATUS.UNAVAILABLE, reason: 'Not implemented' }),
    probe: typeof def.probe === 'function' ? def.probe : async () => ({ ok: false, latencyMs: null, status: STRATEGY_STATUS.UNAVAILABLE }),
    connect: typeof def.connect === 'function' ? def.connect : async () => { throw new Error('Strategy connect not implemented'); },
    disconnect: typeof def.disconnect === 'function' ? def.disconnect : async () => ({ ok: true }),
    getMetrics: typeof def.getMetrics === 'function' ? def.getMetrics : async () => ({ active: false }),
  };
}

module.exports = {
  STRATEGY_STATUS,
  STRATEGY_STATUS_LABELS,
  normalizeStrategyDescriptor,
};
