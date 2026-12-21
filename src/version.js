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
    version: '3.5.0',
    date: '2026-12-21',
    titleFa: 'سایه‌بان ۳.۵ — ۶ پوسته ساختاری AIMP، کارت زنده کارت شبکه، قوانین سقف مصرف، میانبرهای سراسری ویندوز، بررسی یک‌کلیکی نشت و آپدیت GeoIP/GeoSite',
    titleEn: 'Sayeban 3.5 — 6 AIMP Layout Skins, Live NIC Traffic Card, Bandwidth Quotas, Global Hotkeys, 1-Click Leak Audit & GeoDB Updater',
    categories: [
      { key: 'feat', labelFa: 'ویژگی‌های جدید', labelEn: 'New Features' },
      { key: 'sec', labelFa: 'ضدسانسور و امنیت', labelEn: 'Anti-DPI & Security' },
      { key: 'theme', labelFa: 'رابط کاربری', labelEn: 'UI & UX' },
      { key: 'fix', labelFa: 'پایداری و بهبود', labelEn: 'Stability & Fixes' },
    ],
    changesFa: [
      '[theme] افزودن ۶ پوسته ساختاری کاملاً متفاوت (سایدبار کلاسیک، نوار فرمان بالا، داک شناور، مینی‌بار فشرده، کابین تاکتیکی HUD و رک استریو AIMP) سازگار با تمام ۲۰ تم رنگی همراه با چیدمان متقارن ۳×۲.',
      '[feat] بازطراحی کامل کارت «ترافیک لحظه‌ای کارت شبکه» و انتقال آن به بالای کارت اشتراک و اعتبار: نمودار نرم دوگانه، نمایشگر هم‌تراز دانلود/آپلود، حجم کل و بیشینه سرعت.',
      '[feat] افزودن «قوانین سقف مصرف حجم» (روزانه و ماهانه) روی مصرف واقعی کارت شبکه با نوار پیشرفت، هشدار زودهنگام و قطع خودکار اتصال هنگام تکمیل سقف.',
      '[feat] افزودن «کلیدهای میانبر سراسری ویندوز» (`globalShortcut` در نسخه دسکتاپ + میانبر درون‌برنامه‌ای در نسخه وب) برای قطع/وصل، سرور بعدی، حالت بازی، Kill Switch و باز کردن HTTPS.',
      '[sec] افزودن پنجره «بررسی یک‌کلیکی نشت IPv6، DNS و WebRTC» با تست واقعی کشور خروجی، DNS، IPv6 و کاندیدهای WebRTC مرورگر از نوار بالا و تنظیمات.',
      '[feat] افزودن دکمه دانلود و به‌روزرسانی مستقیم برای `geoip.dat` و `geosite.dat` (Loyalsoldier با آینه jsDelivr) در مرکز باینری‌ها همراه با ذخیره نسخه و بازگردانی.',
      '[fix] رفع خطای کاذب «اعتبارسنجی SHA-256 ناموفق بود» هنگام آپدیت باینری‌ها (دیگر هش فایل فشرده سیستم‌عامل‌های دیگر با باینری استخراج‌شده مقایسه نمی‌شود).',
      '[fix] رفع کامل خرابی کدهای QR در v2rayNG و موبایل: اصلاح الگوی هم‌ترازی نسخه‌های ۷ به بالا (لینک‌های بالای ۱۳۴ کاراکتر)، افزایش ظرفیت تا ۸۵۸ بایت (نسخه ۲۰)، حاشیه سفید ۴ واحدی و پیش‌فرض مربعی با کنتراست بالا و بدون لوگو.',
      '[fix] رفع کامل باگ فشرده شدن کارت‌های تاریخچه تغییرات (Changelog) و به‌هم‌ریختگی نوار پایین/بالا در پوسته رک استریو و سایر پوسته‌های افقی.',
    ],
    changesEn: [
      '[theme] Added 6 full structural layout skins (Classic Sidebar, Top Command Deck, Floating Dock, Compact Win-Bar, Tactical HUD Rail, AIMP Stereo Rack) compatible with all 20 color themes.',
      '[feat] Moved and redesigned the Live OS Network Adapter Traffic card above Subscription & Credit with smooth dual gradient area chart, tabular hero download/upload counters, combined total, and peak rate.',
      '[feat] Added Daily & Monthly Bandwidth Quota Rules backed by real NIC deltas with progress bars, warning notifications, and optional auto-disconnect.',
      '[feat] Added Windows Global Hotkeys (`globalShortcut` in Electron desktop + in-app fallback in web preview) with live key capture and duplicate validation.',
      '[sec] Added 1-Click IPv6, DNS & WebRTC Leak Audit modal combining backend forensics and real browser WebRTC ICE probes.',
      '[feat] Added direct Download/Update buttons for `geoip.dat` and `geosite.dat` (`Loyalsoldier/v2ray-rules-dat` + jsDelivr mirror) in Binary Hub.',
      '[fix] Fixed false SHA-256 rollback errors during core binary updates by never matching cross-platform archive digests against extracted executables.',
      '[fix] Fixed unscannable QR codes in v2rayNG/mobile apps by fixing Version >= 7 alignment pattern placement (links > 134 bytes), expanding capacity to Version 20 (858 bytes), enforcing a 4-module quiet zone, and defaulting to sharp high-contrast modules with logo off.',
      '[fix] Fixed collapsed Changelog cards and horizontal nav wrapping/bleed-through across Stereo Rack and all horizontal skins.',
    ],
  },
  {
    version: '3.4.0',
    date: '2026-12-21',
    titleFa: 'سایه‌بان ۳.۴ — مجموعه SlipNet، تست همه‌جانبه نجات اتصال، پایشگر ترافیک PCAP، مرکز دانلود باینری‌ها، کلید HTTPS Unlock و هدر هوشمند',
    titleEn: 'Sayeban 3.4 — SlipNet Suite, Comprehensive Rescue Test, PCAP Traffic Monitor, Binary Hub, HTTPS Unlock & Contextual Header',
    categories: [
      { key: 'feat', labelFa: 'ویژگی‌های جدید', labelEn: 'New Features' },
      { key: 'sec', labelFa: 'ضدسانسور و امنیت', labelEn: 'Anti-DPI & Security' },
      { key: 'theme', labelFa: 'رابط کاربری', labelEn: 'UI & UX' },
      { key: 'fix', labelFa: 'پایداری و بهبود', labelEn: 'Stability & Fixes' },
    ],
    changesFa: [
      '[feat] افزودن مجموعه کامل ابزارهای دسکتاپ SlipNet (کاتالوگ DNSTT، NoizDNS، Slipstream، VayDNS، NaiveProxy، SSH-chain، DoH)، ورود/خروجی لینک `slipnet://` و اسکنر داخلی واقعی UDP DNS Resolver با تشخیص مسمومیت پاسخ.',
      '[feat] افزودن «تست همه‌جانبه و نجات اتصال» (`/api/v3/rescue-test`) برای تشخیص دقیق علت قطع (DNS مسموم، SNI/DPI، فیلتر IP) و پیشنهاد راهکارهای یک‌کلیکه (Clean IP، HTTPS Unlock/Fragment، تغییر هسته، رله WARP/Tor/Psiphon و SlipNet).',
      '[feat] افزودن پایشگر ترافیک سبک Wireshark با فیلتر زنده IP، دامنه، برنامه، پروتکل و مسیر به همراه خروجی `PCAP` (استاندارد libpcap v2.4)، `HAR 1.2`، `CSV` و `JSON`.',
      '[feat] افزودن تب «مرکز دانلود باینری‌ها» برای نمایش نسخه واقعی، حجم فایل، بررسی آپدیت از گیت‌هاب و نصب هسته‌ها، سرویس‌های جانبی، ابزارهای SlipNet و فایل‌های Geo.',
      '[sec] افزودن کلید سراسری «بازکردن ترافیک HTTPS» در سایدبار (Anti-DPI: TLS Fragment + Record Fragment + DoH + Bootstrap DNS) بدون نصب گواهی ریشه یا شنود رمزها.',
      '[fix] انتقال `testSinglePsiphonCountry` و `recommendPsiphonCountries` زیر چتر `ProcessSupervisor` و افزودن دکمه تست واقعی سرعت (~512 KB) در داشبورد، ACE و آزمایشگاه.',
      '[theme] بازطراحی هدر پویای متناسب با هر تب، خلاصه‌سازی نوار ابزار سرورها در ۳ منوی کمبوباکس (`افزودن`، `تست‌ها`، `مدیریت و حذف`)، تب‌بندی صفحه آزمایشگاه سرعت و ارتقای کامل مودال تاریخچه تغییرات.',
    ],
    changesEn: [
      '[feat] Integrated desktop SlipNet toolkit (DNSTT, NoizDNS, Slipstream, VayDNS, NaiveProxy, SSH-chain, DoH catalog), `slipnet://` URI import/export, and a real built-in UDP DNS resolver scanner with poisoning detection.',
      '[feat] Added Comprehensive Rescue Test (`/api/v3/rescue-test`) diagnosing DNS poisoning, SNI/DPI drops, and IP filtering with 1-click actions (Clean IP, HTTPS Unlock/Fragment, core switch, WARP/Tor/Psiphon relay, SlipNet).',
      '[feat] Added Wireshark-style Traffic Monitor view filtering active/recent flows by IP, domain, app, protocol, and route with `PCAP` (libpcap v2.4 flow metadata), `HAR 1.2`, `CSV`, and `JSON` exports.',
      '[feat] Added unified Binary & Core Download Center displaying installed status, real versions, disk sizes, GitHub release update checks, and install actions.',
      '[sec] Added global sidebar HTTPS Unlock toggle (Anti-DPI TLS Fragment + Record Fragment + DoH + Bootstrap DNS) without installing root CAs or decrypting payloads.',
      '[fix] Supervised `testSinglePsiphonCountry` and `recommendPsiphonCountries` via `ProcessSupervisor` and exposed optional real ~512 KB throughput probe buttons in Dashboard, ACE, and Diagnostics.',
      '[theme] Added dynamic contextual topbar per active tab, collapsed Servers toolbar into 3 clean dropdown menus (`Add`, `Tests`, `Manage / Delete`), split Diagnostics into 3 sub-tabs, and upgraded the Changelog modal.',
    ],
  },
  {
    version: '3.3.0',
    date: '2026-12-20',
    titleFa: 'سایه‌بان ۳.۳ — سخت‌سازی امنیتی و توکن داخلی Electron، نظارت کامل پردازش‌ها، تست واقعی سرعت ACE، ماسک اسرار سرور و بهینه‌سازی حجم خروجی ویندوز',
    titleEn: 'Sayeban 3.3 — Electron Ephemeral API Auth, Full Process Supervision, Real ACE Throughput Probe, Secret Masking & Smaller Windows Builds',
    categories: [
      { key: 'sec', labelFa: 'امنیت و کنترل دسترسی', labelEn: 'Security & Access Control' },
      { key: 'fix', labelFa: 'پایداری و رفع باگ', labelEn: 'Stability & Fixes' },
      { key: 'ops', labelFa: 'بسته‌بندی و حجم خروجی', labelEn: 'Packaging & Size' },
    ],
    changesFa: [
      '[sec] تولید خودکار توکن موقت (Ephemeral) `SAYEBAN_API_TOKEN` در هر اجرای Electron و تزریق ایمن هدر `Authorization: Bearer` فقط برای آدرس لوکال `127.0.0.1:<port>` بدون افشای توکن در جاوااسکریپت صفحه.',
      '[sec] افزودن ماسک‌کردن اسرار نودها (`maskNodeSecrets`) در `GET /api/state?masked=1` و هنگام فعال‌بودن `securityLock.maskSensitive` همراه با مسیر اختصاصی `GET /api/nodes/:id/secrets`.',
      '[sec] تکمیل اصلاحات امنیتی و ردیابی SSRF/Redirect، سقف پاسخ و حذف نشت اسرار در لاگ‌ها و `publicState()`.',
      '[fix] انتقال تمام سرویس‌های جانبی (`OpenVPN`، `Psiphon`، `DNSTT`، `I2P`، `ICMP`، `Relay`) و وظایف `SSH` زیر چتر `ProcessSupervisor` برای ردیابی PID، سانسور لاگ و پاک‌سازی کامل هنگام خروج.',
      '[fix] افزودن تست واقعی و اختیاری پهنای باند (`probeThroughputMbps`) با سقف ۵۱۲ کیلوبایت پس از هدر HTTP برای ACE بدون محاسبه جعلی Mbps از پاسخ‌های `generate_204`.',
      '[fix] رفع سرریز دکمه «تست اتصال» در بخش پورت پروکسی محلی و رفع مشکلات ظاهری داشبورد و نوار انتخاب سرورها.',
      '[ops] حذف کپی تکراری باینری‌های هسته از پوشه `bin/` در `scripts/build-installer.mjs` (صرفه‌جویی ~۸۰ تا ۱۹۴ مگابایت)، حذف زبان‌های اضافی Chromium (نگه‌داری فقط `en-US.pak` و `fa.pak` با ~۲۵ تا ۳۰ مگابایت صرفه‌جویی) و افزودن حالت `SAYEBAN_LIGHT_BUNDLE=1`.',
    ],
    changesEn: [
      '[sec] Auto-generate an ephemeral per-launch `SAYEBAN_API_TOKEN` in Electron and inject `Authorization: Bearer` strictly for loopback `127.0.0.1:<port>` without exposing it to renderer JavaScript.',
      '[sec] Added `maskNodeSecrets` support in `GET /api/state?masked=1` and when `securityLock.maskSensitive` is enabled, plus a dedicated `GET /api/nodes/:id/secrets` endpoint.',
      '[sec] Consolidated SSRF/redirect validation, response-size caps, and secret redaction across outbound requests, logs, and `publicState()`.',
      '[fix] Routed all remaining sidecars (`OpenVPN`, `Psiphon`, `DNSTT`, `I2P`, `ICMP`, `Relay`) and `SSH` jobs through `ProcessSupervisor` via `attachExternal` for PID tracking, redacted logs, and clean shutdown.',
      '[fix] Added optional bounded real-payload throughput probing (`probeThroughputMbps`) for ACE without deriving fake Mbps from tiny `generate_204` responses.',
      '[fix] Fixed the Local Proxy Port test-connection button overflow and dashboard UI alignment issues.',
      '[ops] Eliminated duplicate core binary copying into `bin/` during installer staging (~80–194 MB saved), pruned unused Chromium locale packs (keeping `en-US.pak` and `fa.pak`), tightened packager ignore rules, and added `SAYEBAN_LIGHT_BUNDLE=1`.',
    ],
  },
  {
    version: '3.2.0',
    date: '2026-12-19',
    titleFa: 'سایه‌بان ۳.۲ — مقاوم‌سازی DNS، بنچمارک ۵ هسته، تحلیل‌گر تداخل قوانین، QUIC/HTTP3، همگام‌سازی رمزنگاری‌شده و بسته گیت‌هاب',
    titleEn: 'Sayeban 3.2 — Bootstrap DNS Hardening, 5-Core Benchmark, Rule Linter, QUIC/HTTP3, E2E Cloud Sync & GitHub Kit',
    categories: [
      { key: 'feat', labelFa: 'ویژگی‌های جدید', labelEn: 'New Features' },
      { key: 'sec', labelFa: 'امنیت و پایداری', labelEn: 'Security & Stability' },
      { key: 'ops', labelFa: 'گیت‌هاب و انتشار', labelEn: 'GitHub & Release' },
    ],
    changesFa: [
      '[sec] مقاوم‌سازی DNS بوت‌استرپ (dns-bootstrap / default-nameserver) در تمام هسته‌ها برای جلوگیری از حلقه رزولوشن اولیه.',
      '[feat] ارتقای System Tray ویندوز: سوییچ سریع ۵ هسته، اجرای AutoPilot هوشمند، تست و نمایش وضعیت ۴۰۳ گوگل/جمینای، کلید Kill Switch و حالت بازی.',
      '[feat] بنچمارک زنده ۵ هسته (sing-box، Xray، Mihomo، Hysteria2 و GoST) روی یک سرور با نمایش واقعی وضعیت نصب و تأخیر TCP/TLS.',
      '[feat] تحلیل‌گر تداخل قوانین (Rule Conflict Linter) با شناسایی تضادها، سایه‌افکنی زیردامنه‌ها و دکمه‌ی اصلاح خودکار.',
      '[feat] پروفایل مسیریابی اختصاصی برای هر سایت (Per-Site Split-Tunnel) همراه با DNS مجزا روی هر سه موتور اصلی.',
      '[feat] تست واقعی QUIC / HTTP3 روی UDP/443 در کنار بررسی TCP/443 برای تشخیص مسدودسازی UDP.',
      '[sec] همگام‌سازی ابری سرتاسر رمزنگاری‌شده (AES-256-GCM + scrypt) از طریق فایل، WebDAV یا GitHub Gist خصوصی بدون ذخیره کلید در مرورگر.',
      '[ops] پایپ‌لاین انتشار خودکار ۴ پلتفرم (Windows / Linux / macOS arm64 & x64) با SHA256SUMS.txt و مجموعه مستندات و قالب‌های گیت‌هاب.',
    ],
    changesEn: [
      '[sec] Hardened bootstrap DNS resolution (dns-bootstrap / default-nameserver) across cores to prevent cold-start DNS loops.',
      '[feat] Upgraded Electron System Tray with 5-core quick-switch, ACE AutoPilot trigger, Google/Gemini 403 status & check, Kill Switch, and Gaming Mode toggles.',
      '[feat] Side-by-side 5-core benchmark measuring real config compatibility and TCP/TLS handshake latency with honest install statuses.',
      '[feat] Rule Conflict Linter detecting overlaps, subdomain shadowing, duplicates, and app conflicts with 1-click Auto-Fix.',
      '[feat] Per-Site Split-Tunnel Profiles with optional per-domain custom DNS applied across sing-box, Xray, and Mihomo.',
      '[feat] Real QUIC / HTTP3 UDP/443 vs TCP/443 connectivity probe in Engineering Diagnostics.',
      '[sec] End-to-end AES-256-GCM encrypted cloud sync via downloadable envelope, WebDAV, or private GitHub Gist without storing secrets in browser storage.',
      '[ops] Multi-OS release pipeline (win32-x64, linux-x64, darwin-arm64, darwin-x64) with SHA256SUMS.txt, CI workflow, and GitHub community/discoverability kit.',
    ],
  },
  {
    version: '3.1.0',
    date: '2026-12-19',
    titleFa: 'سایه‌بان ۳.۱ — تب‌بندی داخلی ابزارها و تنظیمات، جست‌وجوی سراسری (Ctrl+K)، ساخت تم رندوم و اصلاحات ظاهری',
    titleEn: 'Sayeban 3.1 — Internal Sub-Tabs, Global Search (Ctrl+K), Random Theme Generator & UI Fixes',
    categories: [
      { key: 'feat', labelFa: 'ویژگی‌های جدید', labelEn: 'New Features' },
      { key: 'theme', labelFa: 'ظاهر و تجربه کاربری', labelEn: 'Themes & UX' },
      { key: 'fix', labelFa: 'بهبودها و رفع باگ', labelEn: 'Improvements & Fixes' },
    ],
    changesFa: [
      '[feat] تب‌بندی داخلی بخش «وارپ، تور و ابزارها» (رایگان و VPNGate، وارپ و تور، سایفون و پل‌ها، امنیت، اشتراک و موبایل) دقیقاً مشابه بخش هوشمند ACE.',
      '[feat] تب‌بندی داخلی بخش «تنظیمات پیشرفته» (تم و ظاهر، هسته و شبکه، ضدسانسور، پروفایل و اتوماسیون، پشتیبان و ریست).',
      '[feat] جست‌وجوی سراسری (Ctrl+K / Cmd+K) برای پیدا کردن و پرش فوری به هر ابزار، تب، تم یا تنظیم همراه با برجسته‌سازی.',
      '[theme] سازنده تم رندوم و چرخش خودکار تم (با فیلتر تیره/روشن و بازه زمانی دلخواه).',
      '[fix] اصلاح چیدمان و اندازه دکمه‌های پایین منوی کناری (زبان، تم سریع، حالت فشرده و حالت راهنما) در هر دو حالت عادی و فشرده.',
      '[fix] رفع مشکل دایره بزرگ سیاه کنار گزینه AUTO و هم‌پوشانی نوشته‌ها در مودال انتخاب کشور سایفون روی پنجره‌های کوچک.',
      '[fix] بازنویسی واضح و عملیاتی کارت «راهنمای سریع منابع رایگان داخلی» با دکمه‌های پرش مستقیم.',
      '[fix] تکمیل راهنماهای ابزار (Tooltips) و ترجمه انگلیسی بخش ACE و پیام‌های باقی‌مانده.',
    ],
    changesEn: [
      '[feat] Internal sub-tabs inside WARP, Tor & Tools matching the ACE tab bar.',
      '[feat] Internal sub-tabs inside Advanced Settings (Themes, Core & Network, Anti-DPI, Presets & Automation, Backup & Reset).',
      '[feat] Global Search palette (Ctrl+K / Cmd+K) to jump directly to any tool, sub-tab, theme, or setting with highlight pulse.',
      '[theme] Random Theme Generator and Auto-Rotate scheduler (dark/light mood filter + interval selector).',
      '[fix] Fixed sidebar footer controls sizing and alignment across both expanded and compact sidebar modes.',
      '[fix] Fixed oversized black circle AUTO icon and overlapping button text inside the Psiphon country picker modal.',
      '[fix] Clarified the Built-in Free Sources Guide card with direct quick-jump buttons.',
      '[fix] Completed tooltips and missing English translations (including ACE page titles and toasts).',
    ],
  },
  {
    version: '3.0.0',
    date: '2026-12-19',
    titleFa: 'سایه‌بان ۳.۰ — هسته هوشمند ACE، ریست تنظیمات/GFW، امنیت تقویت‌شده، تشخیص اختلال و جعبه سیاه شبکه',
    titleEn: 'Sayeban 3.0 — ACE Intelligence, Settings/GFW Reset, Hardened Security, Diagnostics & Black Box',
    categories: [
      { key: 'feat', labelFa: 'ویژگی‌های جدید', labelEn: 'New Features' },
      { key: 'theme', labelFa: 'ظاهر و تجربه کاربری', labelEn: 'Themes & UX' },
      { key: 'fix', labelFa: 'بهبودها و رفع باگ', labelEn: 'Improvements & Fixes' },
    ],
    changesFa: [
      '[feat] هسته هوشمند ACE (Adaptive Connectivity Engine) شامل انگشت‌نگاری شبکه، تشخیص چندشاهد اختلال (۱۴ نوع)، یادگیری EWMA + Thompson Sampling و حالت AutoPilot.',
      '[feat] تأیید عبور واقعی دیتا پس از اتصال (رفع مشکل «وصل نشان دادن بدون تبادل اطلاعات» در شبکه‌های ایران).',
      '[feat] گزینه ریست سه‌سطحی در تنظیمات: ریست قوانین GFW (حفظ سرورها)، ریست تنظیمات برنامه و بازنشانی کامل کارخانه با مودال تأیید امن.',
      '[feat] ماتریس واقعی قابلیت‌های ۵ موتور (Engine Capability Registry) و ناظر مرکزی پردازش‌ها (Process Supervisor).',
      '[feat] رجیستری صادقانه استراتژی‌ها (direct، DPI Unblocker، proxy، WARP، Tor، Snowflake، Psiphon، DNSTT) با برچسب واقعی وضعیت نصب و نیاز به زیرساخت.',
      '[feat] مرکز امنیت و حریم خصوصی (Privacy & Security Audit)، صندوقچه کلید AES-256-GCM، محافظت SSRF/DNS-Rebinding و اعتبارسنجی Origin روی همه درخواست‌های تغییردهنده.',
      '[feat] جعبه سیاه شبکه (Network Black Box) با ثبت رخدادها و خروجی ماسک‌شده + دستیار تشخیصی Network Doctor مبتنی بر شواهد واقعی.',
      '[feat] ابزارهای مهندسی شبکه: DNS Workbench، بررسی TCP/UDP، بازرس TLS و بررسی MTU.',
      '[fix] امن‌سازی Tor ControlPort با CookieAuthentication 1 و تشخیص فوری نبود باینری obfs4/snowflake به جای معطلی ۴۵ ثانیه‌ای.',
      '[fix] اصلاح تنظیمات پلتفرم Psiphon، بهبود مودال انتخاب کشور (نمایش وضعیت نصب و دکمه نصب مستقیم).',
      '[fix] ارتقای کامل پروفایل یوتیوب و گوگل (فهرست جامع دامنه‌ها، حذف تداخل با قوانین قبلی GFW/direct، تنظیم Fragment تهاجمی و اتصال به DPI Unblocker).',
    ],
    changesEn: [
      '[feat] ACE (Adaptive Connectivity Engine) with network fingerprinting, 14-type multi-evidence censorship detection, EWMA + Thompson Sampling learning, and AutoPilot.',
      '[feat] Real post-connect proxy traffic verification to catch "Connected with 0 bytes transferred" failures.',
      '[feat] 3-tier Reset Settings panel: Reset GFW Rules (keeps nodes), Reset App Settings, and confirmed Full Factory Reset.',
      '[feat] Real 5-engine Capability Registry and centralized Process Supervisor.',
      '[feat] Honest Strategy Registry (direct, DPI Unblocker, proxy, WARP, Tor, Snowflake, Psiphon, DNSTT) distinguishing available vs requires install/infra/config.',
      '[feat] Privacy & Security Audit, AES-256-GCM Secret Vault, SSRF-safe URL validator, and Origin verification on all mutating routes.',
      '[feat] Network Black Box persistent ledger with masked export + evidence-based Network Doctor.',
      '[feat] Network Engineering Diagnostics: DNS Workbench, TCP/UDP checks, TLS Inspector, and MTU Explorer.',
      '[fix] Hardened Tor ControlPort with CookieAuthentication 1 and fail-fast pluggable transport check for bridges.',
      '[fix] Dynamic OS ClientPlatform for Psiphon and improved country modal with binary status and inline install action.',
      '[fix] Upgraded YouTube & Google Fast Preset with full domains, automatic GFW/direct conflict cleanup, aggressive TLS fragmentation, and DPI Unblocker config.',
    ],
  },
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
