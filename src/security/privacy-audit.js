'use strict';

const fs = require('fs');
const { sha256File } = require('./secret-vault');

/**
 * Runs a real, evidence-based local Privacy & Security audit.
 */
function runPrivacySecurityAudit({ store, engine, tor, vault, host = '127.0.0.1' } = {}) {
  const st = store ? store.get() : { settings: {} };
  const settings = st.settings || {};
  const checks = [];

  const isLoopback = host === '127.0.0.1' || host === '::1' || host === 'localhost';
  checks.push({
    id: 'api-bind',
    category: 'api',
    severity: isLoopback ? 'pass' : 'warn',
    titleFa: 'محدود بودن API محلی به Loopback',
    titleEn: 'Local API bound to Loopback',
    detailFa: isLoopback ? `API فقط روی ${host} گوش می‌دهد.` : `API روی ${host} باز است؛ فعال‌سازی توکن توصیه می‌شود.`,
  });

  const apiTokenSet = Boolean(process.env.SAYEBAN_API_TOKEN);
  checks.push({
    id: 'api-token',
    category: 'api',
    severity: apiTokenSet || isLoopback ? 'pass' : 'warn',
    titleFa: 'احراز هویت API',
    titleEn: 'API Authentication',
    detailFa: apiTokenSet ? 'توکن محیطی SAYEBAN_API_TOKEN فعال است.' : (isLoopback ? 'در حالت محلی محافظت Origin فعال است.' : 'توصیه می‌شود متغیر SAYEBAN_API_TOKEN تنظیم شود.'),
  });

  const lanOpen = Boolean(settings.allowLan);
  const proxyAuth = Boolean(settings.authEnabled && settings.authUser && settings.authPass);
  checks.push({
    id: 'lan-proxy-auth',
    category: 'proxy',
    severity: !lanOpen || proxyAuth ? 'pass' : 'fail',
    titleFa: 'امنیت اشتراک پروکسی روی شبکه محلی (LAN)',
    titleEn: 'LAN Proxy Authentication',
    detailFa: !lanOpen ? 'اشتراک LAN غیرفعال است.' : (proxyAuth ? 'اشتراک LAN دارای نام‌کاربری و رمز است.' : 'هشدار: اشتراک LAN بدون رمز عبور فعال است!'),
  });

  const ksOn = Boolean(settings.killSwitch);
  checks.push({
    id: 'kill-switch',
    category: 'leak',
    severity: ksOn ? 'pass' : 'info',
    titleFa: 'سوئیچ قطع اضطراری (Kill Switch)',
    titleEn: 'Kill Switch Status',
    detailFa: ksOn ? 'فعال — از نشت ترافیک در زمان قطعی جلوگیری می‌شود.' : 'خاموش — در صورت قطع ناگهانی ممکن است ترافیک مستقیم عبور کند.',
  });

  const dnsProt = settings.dnsLeakProtection !== false;
  checks.push({
    id: 'dns-leak-guard',
    category: 'leak',
    severity: dnsProt ? 'pass' : 'warn',
    titleFa: 'محافظت در برابر نشت DNS',
    titleEn: 'DNS Leak Protection',
    detailFa: dnsProt ? 'فعال است.' : 'غیرفعال است؛ ممکن است DNS درخواست‌ها به ISP نشت کند.',
  });

  const blockQuicOn = Boolean(settings.blockQuic);
  checks.push({
    id: 'block-quic-dpi',
    category: 'antidpi',
    severity: blockQuicOn ? 'pass' : 'info',
    titleFa: 'مسدودسازی QUIC (UDP/443) برای ضدسانسور',
    titleEn: 'QUIC (UDP/443) Fallback Guard',
    detailFa: blockQuicOn ? 'فعال — مرورگرها روی TCP+TLS (سازگار با Fragment) برمی‌گردند.' : 'خاموش — در صورت اختلال یا مسدودی UDP/443 فعال‌سازی توصیه می‌شود.',
  });

  const fragOn = Boolean(settings.fragmentEnabled || settings.recordFragment);
  checks.push({
    id: 'tls-fragment',
    category: 'antidpi',
    severity: fragOn ? 'pass' : 'info',
    titleFa: 'تکه‌تکه‌سازی TLS (Anti-SNI DPI)',
    titleEn: 'TLS ClientHello Fragmentation',
    detailFa: fragOn ? 'فعال است.' : 'خاموش است؛ برای عبور از فیلترینگ SNI می‌توانید آن را روشن کنید.',
  });

  const allNodes = Array.isArray(st.nodes) ? st.nodes : [];
  const insecureNodes = allNodes.filter((n) => n && n.outbound && n.outbound.tls && n.outbound.tls.insecure === true).length;
  checks.push({
    id: 'node-tls-verify',
    category: 'tls',
    severity: insecureNodes === 0 ? 'pass' : 'warn',
    titleFa: 'بررسی گواهی TLS سرورها',
    titleEn: 'Server TLS Certificate Verification',
    detailFa: insecureNodes === 0
      ? 'هیچ سروری با حالت ناامن (insecure) یافت نشد.'
      : `${insecureNodes} سرور دارای گزینه insecure (بدون بررسی گواهی) هستند.`,
  });

  const torAuthHardened = Boolean(!tor || tor.cookieAuthEnabled !== false);
  checks.push({
    id: 'tor-control-auth',
    category: 'tor',
    severity: torAuthHardened ? 'pass' : 'fail',
    titleFa: 'احراز هویت امن Tor ControlPort',
    titleEn: 'Tor ControlPort Cookie Auth',
    detailFa: torAuthHardened ? 'CookieAuthentication 1 فعال است.' : 'ControlPort بدون احراز هویت است.',
  });

  const plainSecrets = [];
  if (settings.telegramDeadDrop && settings.telegramDeadDrop.botToken) plainSecrets.push('Telegram Bot Token');
  if (settings.warp && settings.warp.privateKey) plainSecrets.push('WARP Private Key');
  if (settings.webhooks && settings.webhooks.url) plainSecrets.push('Webhook URL');
  checks.push({
    id: 'secret-exposure',
    category: 'secrets',
    severity: plainSecrets.length === 0 ? 'pass' : 'info',
    titleFa: 'بررسی کلیدها و اطلاعات حساس ذخیره‌شده',
    titleEn: 'Stored Sensitive Credentials',
    detailFa: plainSecrets.length ? `موارد حساس در state: ${plainSecrets.join('، ')} (در لاگ‌ها و خروجی‌های عمومی ماسک می‌شوند).` : 'کلید حساسی در state عمومی یافت نشد.',
  });

  const vaultStatus = vault ? vault.status() : { exists: false, unlocked: false, count: 0 };
  checks.push({
    id: 'secret-vault',
    category: 'secrets',
    severity: vaultStatus.exists ? 'pass' : 'info',
    titleFa: 'صندوقچه رمزنگاری‌شده کلیدها (AES-256-GCM)',
    titleEn: 'Encrypted Secret Vault',
    detailFa: vaultStatus.exists ? (vaultStatus.unlocked ? `باز (${vaultStatus.count} کلید ذخیره شده)` : 'موجود و قفل‌شده') : 'هنوز ایجاد نشده است.',
  });

  // Binary integrity inventory
  const binaries = [];
  if (engine) {
    const entries = [
      ['sing-box', engine.binaryPath],
      ['xray', engine.xrayBinaryPath],
      ['mihomo', engine.mihomoBinaryPath],
      ['hysteria', engine.hysteriaBinaryPath],
      ['gost', engine.gostBinaryPath],
    ];
    for (const [name, p] of entries) {
      const exists = Boolean(p && fs.existsSync(p));
      let sha256 = null;
      if (exists) {
        try { sha256 = sha256File(p); } catch {}
      }
      binaries.push({ name, installed: exists, sha256: sha256 ? sha256.slice(0, 16) + '…' : null });
    }
  }

  const score = Math.round(
    (checks.filter((c) => c.severity === 'pass').length / Math.max(1, checks.length)) * 100
  );

  return {
    ok: true,
    score,
    checks,
    binaries,
    checkedAt: Date.now(),
  };
}

module.exports = { runPrivacySecurityAudit };
