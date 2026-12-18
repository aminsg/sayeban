'use strict';

const fs = require('fs');
const path = require('path');

function readPackageVersion() {
  try {
    const pkgPath = path.resolve(__dirname, '..', 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    return String(pkg.version || '2.0.0');
  } catch {
    return '2.0.0';
  }
}

const APP_VERSION = readPackageVersion();

const CHANGELOG = [
  {
    version: '2.2.0',
    date: '2026-12-18',
    titleFa: 'نسخه جامع ۲.۲ — تست 403 گوگل/جمینای، ۵ هسته، نپسترنت، GFW Updater، ۲۰ تم و مصرف روزانه',
    titleEn: 'Ultimate Edition 2.2 — Google/AI 403 Check, 5 Cores, NapsternetV, GFW Updater, 20 Themes & Usage',
    categories: [
      { key: 'feat', labelFa: 'ویژگی‌های جدید', labelEn: 'New Features' },
      { key: 'theme', labelFa: 'ظاهر و تجربه کاربری', labelEn: 'Themes & UX' },
      { key: 'fix', labelFa: 'بهبودها و رفع باگ', labelEn: 'Improvements & Fixes' },
    ],
    changesFa: [
      '[feat] بررسی هوشمند خطای 403 و محدودیت جغرافیایی گوگل، جمینای (Gemini)، ChatGPT، Claude و یوتیوب برای هر کانفیگ.',
      '[feat] پشتیبانی از کانفیگ‌های NapsternetV (.npv / .npvt / .npvs) شامل درون‌ریزی Base64/Gzip/JSON، رمزگشایی .npvs سایه‌بان و تبدیل/خروجی کانفیگ‌های فعلی.',
      '[feat] افزودن دو هسته جدید Hysteria2 (مستقل) و GoST v3 در کنار sing-box، Xray و Mihomo (مجموعاً ۵ هسته قابل سوییچ).',
      '[feat] به‌روزرسان خودکار فهرست‌های GFWList، دامنه‌های مستقیم ایران و مسدودسازی تبلیغات (با آینه jsDelivr).',
      '[feat] پروفایل تک‌کلیکی «یوتیوب و گوگل سریع» (Fragment + Split-DNS) و کاتالوگ منابع رایگان داخلی.',
      '[feat] اتوماسیون پروفایل‌ها بر اساس ساعت یا شبکه Wi-Fi، گزارش مصرف روزانه/ماهانه/برنامه/کشور، مرکز اعلان‌ها و نمودار روند پایداری ۲۴ ساعته سرورها.',
      '[feat] اتصال هوشمند ترکیبی سرورهای OpenVPN (VPNGate) و V2Ray در کنار هم.',
      '[theme] افزودن ۱۰ تم کاملاً متفاوت جدید (مجموعاً ۲۰ تم با تغییر کلی بافت، ساختار، سایه و چیدمان) به همراه سازنده تم شخصی و خروجی/ورودی JSON.',
      '[theme] دکمه سه‌حالته تولتیپ (؟) کنار حالت فشرده: کامل، متوسط (فقط گزینه‌های مهم) و غیرفعال.',
      '[fix] حذف تولتیپ مزاحم «Main navigation» در نوار کناری.',
      '[fix] ارتقای حرفه‌ای System Tray و اعلان‌های بومی ویندوز (سرعت/وضعیت زنده، سوییچ سریع Kill Switch، حالت بازی و بررسی 403 گوگل).',
      '[fix] بازطراحی Changelog با جست‌وجو، دسته‌بندی رنگی و همگام‌سازی خودکار نسخه.',
    ],
    changesEn: [
      '[feat] Google, Gemini, OpenAI, Claude & YouTube HTTP 403 / geo-block / captcha checker per config.',
      '[feat] NapsternetV (.npv / .npvt / .npvs) importer & exporter (Base64/Gzip/JSON + encrypted Sayeban .npvs vault).',
      '[feat] Added Hysteria2 standalone and GoST v3 cores alongside sing-box, Xray, and Mihomo (5 selectable cores).',
      '[feat] Built-in Auto GFW / Iran / Ads rule list updater with jsDelivr mirror fallback.',
      '[feat] One-click YouTube & Google Fast Preset (Fragment + Split-DNS) and curated built-in free source catalog.',
      '[feat] Time/network Automation Profiles, Daily/Monthly/App/Country usage report, Notification Center & 24h stability sparklines.',
      '[feat] Unified OpenVPN (VPNGate) + V2Ray smart free connect awareness.',
      '[theme] Added 10 more radically distinct full-appearance themes (20 total) plus Custom Theme Creator with JSON export/import.',
      '[theme] Added 3-mode tooltip toggle (?) beside Compact Mode: Full, Medium (important only), and Off.',
      '[fix] Removed the unwanted "Main navigation" tooltip triggered by sidebar aria-label.',
      '[fix] Upgraded Windows System Tray & native notifications with live status, Kill Switch, Gaming Mode, and Google 403 check trigger.',
      '[fix] Redesigned Changelog modal with search, category badges, and automatic version bump.',
    ],
  },
  {
    version: '2.1.0',
    date: '2026-12-18',
    titleFa: 'نصب OpenVPN، پروکسی SOCKS5/HTTP، پایش سلامت رایگان و ۱۰ تم کامل',
    titleEn: 'OpenVPN Installer, Free Proxy Pools, Auto Health Monitor & 10 Full Themes',
    changesFa: [
      'افزودن دکمه نصب داخلی OpenVPN برای اتصال مستقیم به رله‌های VPNGate.',
      'افزودن کشف و تست پروکسی‌های رایگان SOCKS5 و HTTP.',
      'افزودن پایشگر سلامت خودکار سرورهای رایگان و VPNGate (قرنطینه یا حذف).',
      'افزودن نمودار زنده جریان ترافیک در داشبورد و تست واقعی تونل سایفون.',
      'ارتقا به ۱۰ تم کامل با کنترل‌های سبک کارت، بافت پس‌زمینه، تراکم و منوی کناری.',
    ],
    changesEn: [
      'Added built-in OpenVPN installer button for VPNGate relays.',
      'Added public free SOCKS5 & HTTP proxy harvester.',
      'Added automatic free & VPNGate health monitor (quarantine or delete dead).',
      'Added live SVG traffic flow graph and real isolated Psiphon tunnel country test.',
      'Upgraded to 10 full-appearance themes with surface, bgFx, density, and sidebar controls.',
    ],
  },
  {
    version: '2.0.0',
    date: '2026-12-18',
    titleFa: 'نسخه مهندسی ۲.۰ — Split-DNS، اجرای مستقیم SSH، تست بدون VPN و بسته نصب پوشه‌ای',
    titleEn: 'Engineering Edition 2.0 — Split-DNS, SSH Runner, Offline Testing & Foldered Installer',
    changesFa: [
      'رفع باگ انتخاب هسته Mihomo در داشبورد و تنظیمات (نمایش و سوییچ پایدار بین sing-box / Xray / Mihomo).',
      'افزودن تست سرور بدون نیاز به اتصال VPN (TCP + TLS + تأخیر واقعی با هسته موقت ایزوله مشابه v2rayN).',
      'افزودن پروفایل‌های DNS تفکیک‌شده (Split-DNS) برای ایران، هوش مصنوعی، استریم، کاری و پیش‌فرض.',
      'افزودن چرخه‌سازی هوشمند استخر آی‌پی بر اساس ASN/BGP و تست دوره‌ای سلامت با اعلان وب‌هوک.',
      'افزودن اجرای مستقیم SSH روی VPS با نمایش زنده خروجی و استخراج خودکار لینک کانفیگ.',
      'افزودن پروفایل‌های آماده و قابل مقایسه برای اپراتورهای همراه اول، ایرانسل، شاتل، مخابرات و رایتل.',
      'ارتقای بخش قوانین و مسیریابی با دسته‌بندی آماده (AI، استریم، گیم، شبکه‌های اجتماعی، توسعه، بانک، کریپتو) و درون/برون‌بری قوانین.',
      'افزودن تولتیپ کامل و راهنمای شناور فارسی و انگلیسی روی همه گزینه‌ها و ابزارها.',
      'افزودن افزودن خودکار کانفیگ با Ctrl+V در تمام صفحات برنامه.',
      'افزودن بررسی بروزرسانی (Check for Update)، نمایش زنده نسخه واقعی برنامه و بخش تاریخچه تغییرات (Changelog).',
      'افزودن پایپ‌لاین انتشار خودکار GitHub Actions و سازنده بسته نصب پوشه‌بندی‌شده مشابه Hiddify.',
    ],
    changesEn: [
      'Fixed Mihomo core selection bug across Dashboard and Settings.',
      'Added v2rayN-style offline server testing (TCP/TLS & isolated real-delay core) without connecting VPN.',
      'Added Split-DNS profiles for Iran, AI, Streaming, Work, and Default domains.',
      'Added ASN/BGP smart IP pool rotation and scheduled health benchmarking with webhook alerts.',
      'Added safe SSH live runner with streaming output and automatic share-link extraction.',
      'Added ISP Network Profiles & comparison (MCI, Irancell, Shatel, Mokhaberat, Rightel, Custom).',
      'Upgraded Rules & Routing with one-click category presets, search/filter, and JSON import/export.',
      'Added rich floating hover tooltips (FA/EN) across all controls and tools.',
      'Added global Ctrl+V auto-import for proxy share links and subscriptions.',
      'Added Check for Update, dynamic version syncing from package.json, and in-app Changelog viewer.',
      'Added GitHub Actions release workflow and Hiddify-style foldered portable/installer packager.',
    ],
  },
  {
    version: '1.9.0',
    date: '2026-12-18',
    titleFa: 'آزمایشگاه مهندسی، هسته سوم Mihomo و ابزارهای عملیات سرور',
    titleEn: 'Engineering Lab, Mihomo Core & Server Ops Suite',
    changesFa: [
      'افزودن هسته سوم Mihomo (Clash Meta) با تبدیل YAML و دانلود تک‌کلیکی.',
      'افزودن توزیع بار چندسروره (Load Balancing)، زنجیره‌سازی چندلایه (N-Hop) و ردیاب مسیر.',
      'افزودن آزمایشگاه نشت DNS/WebRTC/IPv6، اسکنر CIDR با TLS 1.3، Active DPI Lab و مانیتور Jitter.',
      'افزودن مولد اسکریپت VPS و رله ایران ↔ خارج، مانیتور LAN، گاوصندوق رمزنگاری‌شده و Panic Mode.',
      'افزودن ابزار خط فرمان (CLI) و ارتقای اسکریپت ساخت نسخه ویندوز.',
    ],
    changesEn: [
      'Added Mihomo (Clash Meta) third core with YAML generator and 1-click installer.',
      'Added multi-core Load Balancing, N-Hop visual chain builder, and Route Tracer.',
      'Added DNS/WebRTC/IPv6 leak auditor, CIDR+TLS 1.3 sweep, Active DPI Lab, and live Jitter chart.',
      'Added VPS 1-click script & Iran↔Foreign relay generator, LAN monitor, encrypted Vault, and Panic Mode.',
      'Added CLI control tool and upgraded Windows smart builder.',
    ],
  },
  {
    version: '1.8.0',
    date: '2026-12-10',
    titleFa: 'دوهسته‌ای sing-box + Xray، استودیو تم و رفع محدودیت بدون VPN',
    titleEn: 'Dual Core sing-box + Xray, Theme Studio & VPN-free DPI Unblocker',
    changesFa: [
      'افزودن هسته دوم Xray-core با پشتیبانی کامل XHTTP و جابه‌جایی بدون قطعی.',
      'افزودن استودیو تم با ۵ تم (شامل تم روشن) و شخصی‌سازی رنگ، گردی و اندازه فونت.',
      'افزودن پوشش کامل پرچم بیش از ۲۵۰ کشور و ابزار باز کردن سایت‌های فیلتر بدون VPN.',
      'افزودن زنجیره‌سازی معکوس WARP روی کانفیگ شخصی.',
    ],
    changesEn: [
      'Added Xray-core second engine with XHTTP support and zero-drop restarts.',
      'Added Theme Studio with 5 presets (including light theme), custom accent, radius, and font scale.',
      'Added 250+ country flags and VPN-free DPI unblocker.',
      'Added reverse WARP chaining over custom user configs.',
    ],
  },
  {
    version: '1.0.0',
    date: '2026-11-20',
    titleFa: 'انتشار اولیه سایه‌بان',
    titleEn: 'Initial Sayeban Release',
    changesFa: [
      'هسته sing-box، مدیریت کانفیگ‌ها و اشتراک‌ها، قوانین هوشمند، Cloudflare WARP و Tor داخلی.',
    ],
    changesEn: [
      'Core sing-box engine, config & subscription management, smart routing, Cloudflare WARP, and built-in Tor.',
    ],
  },
];

function compareSemver(a, b) {
  const pa = String(a || '0.0.0').replace(/^v/i, '').split(/[.+-]/).map((x) => Number(x) || 0);
  const pb = String(b || '0.0.0').replace(/^v/i, '').split(/[.+-]/).map((x) => Number(x) || 0);
  for (let i = 0; i < 3; i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

module.exports = {
  APP_VERSION,
  readPackageVersion,
  CHANGELOG,
  compareSemver,
};
