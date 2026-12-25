(function () {
  'use strict';

  const TIPS = {
    fa: {
      // Navigation & Chrome
      '#brand-ver': 'نسخه فعلی برنامه سایه‌بان — برای مشاهده تاریخچه تغییرات (Changelog) کلیک کنید.',
      '.nav-item[data-nav="dashboard"]': 'داشبورد اصلی: اتصال سریع، انتخاب هسته، نمودار سرعت و رادار زنده ترافیک.',
      '.nav-item[data-nav="configs"]': 'مدیریت کامل کانفیگ‌ها، تست بدون VPN، پین کردن، زنجیره WARP و اسکن IP تمیز.',
      '.nav-item[data-nav="subscriptions"]': 'افزودن، به‌روزرسانی خودکار و مدیریت لینک‌های اشتراک (Subscription).',
      '.nav-item[data-nav="rules"]': 'قوانین مسیریابی، قالب‌های آماده (AI/استریم/بانکی)، Split-DNS و تفکیک اپلیکیشن‌ها.',
      '.nav-item[data-nav="diagnostics"]': 'آزمایشگاه عیب‌یابی، تست DPI، اسکن CIDR، جیتر زنده، پروفایل اپراتورها و SSH.',
      '.nav-item[data-nav="logs"]': 'گزارش لحظه‌ای تمام اتصالات، دامنه‌ها، برنامه‌ها و وضعیت پروکسی/مستقیم/مسدود.',
      '.nav-item[data-nav="extensions"]': 'ابزارهای رایگان: کشف سرور آزاد، VPNGate، کلودفلیر ورکر، WARP، Tor، Psiphon و DNSTT.',
      '.nav-item[data-nav="settings"]': 'تنظیمات تم، زبان، هسته پیش‌فرض، پورت محلی، ضدسانسور، بکاپ رمزنگاری‌شده و آپدیت.',
      '#lang-btn-fa': 'تغییر زبان رابط کاربری به فارسی (راست‌به‌چپ).',
      '#lang-btn-en': 'تغییر زبان رابط کاربری به انگلیسی (چپ‌به‌راست).',
      '#sidebar-killswitch': 'سوئیچ قطع اضطراری: در صورت قطع شدن تونل، تمام ترافیک خارج از VPN و نشت DNS را مسدود می‌کند.',
      '#sidebar-gaming': 'حالت بازی: کاهش MTU، اولویت‌دهی UDP و انتخاب سریع‌تر سرور برای کمترین پینگ و جیتر.',
      '#sidebar-blackout': 'حالت بقای قطعی: مسدودسازی سرویس‌های پرمصرف و تمرکز پهنای باند روی سرویس‌های ضروری.',
      '#compact-btn': 'تغییر عرض منوی کناری به حالت فشرده برای فضای کاری بیشتر.',
      '#theme-quick-btn': 'جابه‌جایی سریع بین تم تیره و تم روشن.',
      '#top-dns-btn': 'بررسی فوری نشت DNS و اطمینان از عبور درخواست‌های نام‌دامنه از داخل تونل.',
      '#top-ping-btn': 'اجرای تست پینگ پیشرفته (چند مرحله‌ای با محاسبه جیتر و پکت‌لاس).',
      '#top-ip-btn': 'استعلام آی‌پی عمومی و کشور خروجی اتصال فعلی.',
      '#top-live-btn': 'توقف موقت یا ادامه ثبت زنده لاگ اتصالات.',
      '#top-lock-btn': 'قفل فوری رابط برنامه با کد پین امنیتی.',
      '#pwa-install-btn': 'نصب نسخه وب‌اپلیکیشن (PWA) روی گوشی یا دسکتاپ.',

      // Dashboard
      '#hero-power-btn': 'شروع یا توقف اتصال هسته فعال (sing-box / Xray / Mihomo).',
      '.power-core': 'شروع یا توقف اتصال VPN روی هسته انتخاب‌شده.',
      '[data-core-switch="sing-box"]': 'هسته اصلی sing-box: سریع، مدرن، پشتیبانی کامل از TUN، WireGuard، Hysteria2، TUIC و Split-DNS.',
      '[data-core-switch="xray"]': 'هسته Xray-core: بهترین انتخاب برای VLESS Reality، XHTTP و Fragment ضدسانسور پیشرفته.',
      '[data-core-switch="mihomo"]': 'هسته Mihomo (Clash Meta): مسیریابی پیشرفته YAML، بالانسر بومی، fake-ip و پشتیبانی کامل از قوانین.',
      '#hero-server-select': 'انتخاب سریع سرور فعال، حالت خودکار یا زنجیره WARP / Tor / Psiphon.',
      '[data-mode="tun"]': 'حالت TUN: عبور کل ترافیک سیستم‌عامل (اپ‌ها، بازی‌ها و مرورگر) از تونل (نیاز به دسترسی ادمین).',
      '[data-mode="system"]': 'حالت پروکسی سیستم: تنظیم خودکار پروکسی مرورگرها و سیستم‌عامل بدون نیاز به دسترسی ادمین.',
      '[data-mode="local"]': 'حالت محلی: فقط پورت HTTP/SOCKS5 لوکال برای اتصال دستی برنامه‌ها و ابزارها.',
      '[data-routing="smart"]': 'مسیریابی هوشمند: سایت‌های ایران مستقیم، تبلیغات مسدود و باقی ترافیک از VPN عبور می‌کند.',
      '[data-routing="global"]': 'مسیریابی سراسری: تمام ترافیک بدون استثنا از داخل VPN عبور می‌کند.',
      '[data-routing="direct"]': 'حالت مستقیم: عبور تمام ترافیک بدون پروکسی (برای بررسی یا قطعی موقت).',
      '#dash-view-logs': 'مشاهده جدول کامل اتصالات، فیلتر بر اساس برنامه و خروجی CSV.',
      '#dash-add-sub': 'رفتن به بخش اشتراک‌ها برای افزودن لینک Subscription جدید.',
      '#dash-magic-free': 'اتصال هوشمند تک‌کلیکی به بهترین مسیر رایگان در دسترس (سرور سالم، WARP یا Tor).',
      '#dash-race-btn': 'مسابقه اتصال موازی: تست هم‌زمان چند سرور و اتصال فوری به سریع‌ترین آن‌ها.',
      '.radar-wrap': 'رادار زنده ترافیک: فقط هنگام اتصال فعال می‌چرخد و نقاط روی آن مقصدهای واقعی اتصالات شما هستند.',
      '.flow-graph-wrap': 'نمودار زنده جریان ترافیک: مسیر واقعی برنامه‌ها ← هسته ← سرور/مستقیم/مسدود ← مقصد را با ضخامت متناسب با حجم داده نمایش می‌دهد.',

      // Configs
      '#cfg-new-btn': 'ساخت دستی کانفیگ جدید با ویرایشگر کامل شبیه v2rayN.',
      '#cfg-paste-btn': 'افزودن لینک کانفیگ یا اشتراک (همچنین در هر صفحه با Ctrl+V خودکار اضافه می‌شود).',
      '#cfg-test-tcp': 'تست سریع پینگ TCP روی همه سرورهای لیست بدون نیاز به اتصال VPN.',
      '#cfg-test-offline': 'تست مستقل v2rayN-مانند (TCP + TLS + تأخیر واقعی با هسته ایزوله) بدون قطع اتصال فعلی.',
      '#cfg-cdn-scan': 'اسکن سریع آی‌پی‌های تمیز CDN برای بهبود سرعت و دور زدن اختلال.',
      '#cfg-rotate-ip': 'جایگزینی خودکار آی‌پی سرورهای CDN با بهترین آی‌پی سالم از استخر.',
      '#cfg-dedupe': 'حذف خودکار سرورهای تکراری با حفظ موارد پین‌شده و محبوب.',
      '#cfg-prune-dead': 'حذف یا قرنطینه سرورهایی که در آخرین تست پاسخ نداده‌اند.',
      '#cfg-export': 'خروجی گرفتن از همه کانفیگ‌ها به‌صورت لینک استاندارد یا Base64.',
      '#cfg-search': 'جست‌وجوی سریع در نام، آدرس IP، دامنه یا پروتکل سرورها.',
      '#cfg-proto': 'فیلتر کردن سرورها بر اساس پروتکل (VLESS، VMess، Trojan، SS، HY2، OpenVPN و ...).',
      '#cfg-sort': 'مرتب‌سازی لیست سرورها بر اساس پین‌شده، کمترین پینگ، بیشترین سرعت دانلود (Mbps) یا نام.',
      '#cfg-qr-scan-btn': 'اسکن تصویر یا اسکرین‌شات کد QR و افزودن خودکار کانفیگ یا بسته .syb.',
      '#subgrp-test-speed': 'اجرای تست سرعت واقعی دانلود (Mbps) فقط روی سرورهای همین دسته یا اشتراک.',
      '.node-more-btn': 'منوی ابزارهای تکمیلی این سرور: تست‌ها، ویرایش پیشرفته، TLS، QR، بسته .syb و حذف.',
      '#cfg-pinned-only': 'نمایش فقط سرورهایی که پین (سنجاق) کرده‌اید.',
      '#bulk-pin': 'پین کردن همه سرورهای انتخاب‌شده.',
      '#bulk-unpin': 'برداشتن پین از همه سرورهای انتخاب‌شده.',
      '#bulk-del': 'حذف یکجای سرورهای انتخاب‌شده.',
      '#bulk-clear': 'لغو انتخاب تمام چک‌باکس‌ها.',
      '[data-act="select"]': 'انتخاب این سرور به‌عنوان مقصد فعال اتصال (در سرور OpenVPN از سایدکار OpenVPN استفاده می‌شود).',
      '[data-act="offline-test"]': 'تست این سرور بدون اتصال به VPN (TCP + TLS + تأخیر واقعی).',
      '[data-act="warp-over"]': 'زنجیره‌سازی معکوس: عبور Cloudflare WARP از روی همین سرور شخصی.',
      '[data-act="pin"]': 'پین کردن سرور در بالای لیست برای دسترسی سریع و جلوگیری از حذف خودکار.',
      '[data-act="fp-audit"]': 'بررسی انحراف اثرانگشت TLS/JA3 این سرور برای اطمینان از ضدسانسور بودن.',
      '[data-act="adapt-tls"]': 'تنظیم هوشمند SNI، Fragment و پارامترهای TLS متناسب با شرایط شبکه شما.',
      '[data-act="spa"]': 'تنظیم Port Knocking / SPA برای سرورهای محافظت‌شده.',
      '[data-act="edit"]': 'ویرایش جزئیات کامل سرور، SNI، Transport، TLS و Fragment.',
      '[data-act="cdn"]': 'اسکن و جایگزینی آی‌پی تمیز CDN روی همین سرور.',
      '[data-act="qr"]': 'نمایش کد QR برای انتقال سریع به گوشی یا دستگاه دیگر.',
      '[data-act="copy"]': 'کپی لینک اشتراک‌گذاری این کانفیگ در کلیپ‌بورد.',
      '[data-act="ping"]': 'تست سریع تأخیر TCP این سرور.',
      '[data-act="del"]': 'حذف دائمی این سرور از لیست.',
      '[data-act="reset-circuit"]': 'بازنشانی مدار قطع خودکار (Circuit Breaker) برای استفاده مجدد از سرور.',
      '[data-act="unquarantine"]': 'خارج کردن سرور از قرنطینه و بازگرداندن به چرخه انتخاب خودکار.',

      // Rules
      '#rl-iran': 'عبور مستقیم سایت‌های ایرانی (.ir و دامنه‌های داخلی) بدون مصرف حجم VPN.',
      '#rl-ads': 'مسدودسازی دامنه‌های تبلیغاتی و ردیاب‌ها برای سرعت و امنیت بیشتر.',
      '#rl-direct': 'دامنه‌ها یا رنج IPهایی که همیشه مستقیم (بدون VPN) باز می‌شوند.',
      '#rl-proxy': 'دامنه‌ها یا رنج IPهایی که همیشه از داخل تونل عبور می‌کنند.',
      '#rl-block': 'دامنه‌ها یا رنج IPهایی که به‌طور کامل مسدود می‌شوند.',
      '#rl-save': 'ذخیره قوانین دامنه و اعمال خودکار روی هسته فعال.',
      '#rl-upd-sets': 'به‌روزرسانی فایل‌های باینری GeoSite/GeoIP برای دقت بالاتر تفکیک ترافیک.',
      '#rl-export-json': 'دانلود نسخه پشتیبان JSON از تمام قوانین و تنظیمات Split-DNS.',
      '#rl-import-json': 'وارد کردن قوانین و Split-DNS از یک فایل JSON.',
      '[data-rl-preset]': 'افزودن فوری مجموعه دامنه‌های آماده این دسته به قوانین مسیریابی شما.',
      '#sdns-enabled': 'فعال‌سازی تفکیک سرورهای DNS بر اساس نوع دامنه (ایران، AI، استریم و کار).',
      '#sdns-cache': 'نگهداری موقت پاسخ‌های DNS برای افزایش سرعت باز شدن سایت‌ها.',
      '#sdns-domestic': 'DNS مخصوص دامنه‌های داخلی و ایرانی (مثلاً 178.22.122.100 یا 185.51.200.2).',
      '#sdns-default': 'DNS پیش‌فرض برای سایت‌های خارجی که از داخل تونل حل می‌شوند.',
      '#sdns-ai': 'DNS اختصاصی برای سرویس‌های هوش مصنوعی مانند OpenAI، Claude و Gemini.',
      '#sdns-streaming': 'DNS اختصاصی برای سرویس‌های ویدیو و موسیقی مانند YouTube و Spotify.',
      '#sdns-work': 'DNS اختصاصی برای دامنه‌های کاری و سازمانی تعریف‌شده.',
      '#sdns-work-domains': 'لیست دامنه‌های کاری جداشده با کاما یا خط جدید.',
      '#sdns-save': 'ذخیره و اعمال سرورهای DNS تفکیک‌شده روی هر سه هسته (sing-box / Xray / Mihomo).',
      '#app-pick-btn': 'نمایش لیست برنامه‌های در حال اجرا و رایج سیستم برای انتخاب سریع.',
      '#app-proc': 'نام فایل اجرایی برنامه (مثلاً chrome.exe یا telegram).',
      '#app-action': 'تعیین مسیر این برنامه: پروکسی، مستقیم یا مسدود.',
      '#app-add': 'ثبت قانون مسیریابی اختصاصی برای برنامه واردشده.',
      '#sim-host': 'دامنه یا IP مورد نظر برای شبیه‌سازی مسیر.',
      '#sim-proc': 'نام برنامه (اختیاری) برای بررسی قوانین اپلیکیشن.',
      '#sim-run': 'آزمایش اینکه ترافیک واردشده طبق قوانین فعلی از چه مسیری عبور می‌کند.',
      '#flow-enable': 'جداسازی هوشمند مسیر ترافیک تعاملی (بازی/تماس) از دانلود سنگین.',
      '#flow-save': 'ذخیره تنظیمات مسیریابی بر اساس نوع جریان ترافیک.',

      // Extensions (Free Hub, VPNGate, Cloud, WARP, Tor, Psiphon, DNSTT)
      '#ext-magic-free': 'اتصال هوشمند تک‌کلیکی: بررسی سرورهای موجود، کشف سرور رایگان، WARP یا Tor.',
      '#free-harvest-btn': 'دریافت و تست TCP از ۶ مخزن عمومی آزاد (با آینه‌های jsDelivr) و افزودن سریع‌ترین سرورها.',
      '#free-proxy-btn': 'دریافت و تست TCP پروکسی‌های رایگان عمومی SOCKS5 و HTTP از منابع جایگزین (مناسب زمان اختلال مخازن V2Ray).',
      '#free-health-run': 'اجرای فوری پایش سلامت سرورهای رایگان و VPNGate (بدون دست زدن به سرورهای پین‌شده یا سرور فعال).',
      '#fm-enabled': 'فعال‌سازی بررسی دوره‌ای خودکار سرورهای رایگان و VPNGate در پس‌زمینه.',
      '#fm-interval': 'فاصله زمانی اجرای خودکار پایش سلامت سرورهای رایگان.',
      '#fm-action': 'انتخاب رفتار با سرورهای ناسالم: قرنطینه موقت یا حذف دائمی.',
      '#fm-save-btn': 'ذخیره تنظیمات پایش سلامت خودکار.',
      '#free-harvest-unprobed': 'اگر شبکه شما تست TCP مستقیم را مسدود می‌کند، ۱۰ سرور استخراج‌شده را بدون تست اولیه اضافه می‌کند.',
      '#vpngate-fetch-btn': 'دریافت زنده فهرست رله‌های داوطلبانه VPNGate با آینه‌های جایگزین و کش خودکار برای جلوگیری از خطای 502.',
      '[data-install-sidecar="openvpn"]': 'تلاش برای دانلود و نصب خودکار کلاینت OpenVPN داخلی برای اتصال مستقیم به رله‌های VPNGate.',
      '[data-imp-vg]': 'افزودن امن این رله VPNGate به لیست سرورهای برنامه (همراه با پاک‌سازی دستورات خطرناک .ovpn).',
      '[data-dl-ovpn]': 'دانلود فایل استاندارد .ovpn برای استفاده در OpenVPN Connect یا کلاینت‌های دیگر.',
      '#ssconf-url-in': 'آدرس کلید رایگان Outline با فرمت ssconf:// یا https://.',
      '#ssconf-imp-btn': 'دریافت و افزودن کلید Outline به لیست سرورها.',
      '#worker-provider': 'انتخاب بستر رایگان ابری برای ساخت سرور شخصی: Cloudflare Workers، Deno Deploy یا HuggingFace.',
      '#worker-host-in': 'نام دامنه ورکر/پروژه ساخته‌شده توسط شما (مثلاً my-vpn.name.workers.dev).',
      '#worker-clean-in': 'آی‌پی تمیز CDN دلخواه برای سرعت و پایداری بیشتر روی اینترنت شما.',
      '#worker-relay-in': 'رله کمکی (ProxyIP) برای اتصال خودکار در مواقعی که اتصال مستقیم Worker به مقصد با خطا روبه‌رو می‌شود.',
      '#worker-gen-btn': 'تولید کد مبهم‌شده سرور (بدون کلیدواژه حساس + 0-RTT) و افزودن خودکار کانفیگ به لیست سرورها.',
      '#worker-copy-js': 'کپی کد مبهم‌شده برای قرار دادن در پنل Cloudflare Workers/Pages، Deno یا HuggingFace.',
      '#worker-copy-link': 'کپی لینک استاندارد VLESS (?ed=2048) برای استفاده در موبایل یا دستگاه دیگر.',
      '#warp-enable': 'فعال‌سازی تونل رایگان Cloudflare WARP درون هسته سایه‌بان.',
      '#warp-ep': 'آدرس یا IP تمیز اندپوینت Cloudflare WARP.',
      '#warp-port': 'پورت اتصال WireGuard برای WARP (پیش‌فرض: 2408).',
      '#warp-lic': 'کلید لایسنس WARP+ (اختیاری) برای ترافیک/عملکرد ویژه.',
      '#warp-detour-node': 'زنجیره معکوس: انتخاب یک سرور شخصی برای عبور ترافیک WARP از روی آن.',
      '#warp-reg-btn': 'ثبت‌نام رایگان و تولید کلید جدید Cloudflare WARP.',
      '#warp-in-warp-btn': 'راه‌اندازی زنجیره دولایه WARP-in-WARP برای تغییر آی‌پی خروجی و پایداری بیشتر.',
      '#warp-add-node': 'افزودن اکانت WARP فعلی به‌عنوان یک کانفیگ مستقل در لیست سرورها.',
      '#warp-scan-btn': 'اسکن سریع اندپوینت‌های Cloudflare WARP و یافتن کم‌ترین پینگ.',
      '#warp-amnezia-btn': 'تولید فایل پیکربندی AmneziaWG ضدسانسور از کلید WARP فعلی.',
      '#tor-install-btn': 'دانلود و نصب خودکار باینری Tor داخلی در مسیر برنامه.',
      '[data-tor-preset]': 'اعمال سریع پل‌های ضدسانسور آماده Tor (Snowflake / WebRTC / Meek).',
      '#tor-use-bridges': 'استفاده از پل‌ها (Bridges) برای عبور Tor از شبکه‌های محدودشده.',
      '#tor-exits': 'محدود کردن کشور خروجی Tor با کد دوحرفی (مثلاً de,nl,ch).',
      '#tor-bridges': 'وارد کردن دستی خطوط پل obfs4 / snowflake / meek.',
      '#tor-start-btn': 'راه‌اندازی سرویس Tor داخلی و اتصال از طریق SOCKS5 محلی.',
      '#tor-stop-btn': 'متوقف کردن سرویس Tor داخلی.',
      '#tor-newnym-btn': 'درخواست مدار جدید Tor برای تغییر آی‌پی خروجی.',
      '#psi-country-btn': 'باز کردن پنجره انتخاب کشور خروجی سایفون همراه با پرچم، جست‌وجو و تست همه کشورها.',
      '#psi-rec-btn': 'تست واقعی تأخیر TCP نقاط مرجع هر کشور و پیشنهاد سریع‌ترین گزینه برای سایفون.',
      '#psi-start': 'راه‌اندازی هسته داخلی Psiphon با کشور خروجی انتخاب‌شده.',
      '#psi-stop': 'متوقف کردن هسته Psiphon.',
      '#dnstt-res': 'آدرس DNS Resolver برای تونل DNS (مثلاً 1.1.1.1:53 یا 8.8.8.8:53).',
      '#dnstt-dom': 'دامنه NS اختصاصی سرور DNSTT شما.',
      '#dnstt-key': 'کلید عمومی Hex سرور DNSTT.',
      '#dnstt-start': 'شروع تونل DNS (مناسب شرایط محدودیت شدید).',
      '#dnstt-stop': 'توقف تونل DNSTT.',
      '[data-install-sidecar]': 'دانلود و نصب خودکار باینری این ابزار در پوشه resources/bin برنامه.',

      // Logs
      '#log-search': 'جست‌وجو در دامنه، برنامه، IP یا قانون ثبت‌شده.',
      '#log-app': 'فیلتر گزارش اتصالات بر اساس یک برنامه خاص.',
      '#log-status': 'فیلتر بر اساس وضعیت اتصال (فعال، پایان‌یافته، مسدود).',
      '#log-route': 'فیلتر بر اساس مسیر انتخاب‌شده (پروکسی، مستقیم، مسدود).',
      '#log-group': 'گروه‌بندی اتصالات هم‌نام بر اساس اپلیکیشن.',
      '#log-pause': 'توقف موقت به‌روزرسانی جدول لاگ برای بررسی دقیق‌تر.',
      '#log-export': 'دانلود گزارش اتصالات فعلی با فرمت CSV.',
      '#log-clear': 'پاک‌سازی کامل تاریخچه لاگ‌های نشست فعلی.',
      '#log-more': 'نمایش تعداد بیشتری از اتصالات قبلی.',

      // Settings
      '#set-theme-reset': 'بازگردانی تم، رنگ، شعاع گوشه‌ها و اندازه فونت به حالت پیش‌فرض.',
      '[data-theme-preset]': 'اعمال این تم رنگی روی کل رابط برنامه و ذخیره خودکار.',
      '#set-theme-accent': 'انتخاب رنگ تأکید (Accent) دلخواه برای دکمه‌ها و نشانگرهای فعال.',
      '[data-theme-radius]': 'تنظیم میزان گردی گوشه‌های کارت‌ها و دکمه‌ها.',
      '[data-theme-scale]': 'تنظیم اندازه فونت و تراکم نوشته‌ها.',
      '[data-theme-surface]': 'تغییر جنس و ظاهر کارت‌ها: شیشه‌ای (Glass)، توپُر (Solid)، قاب‌دار (Bordered) یا تخت (Flat).',
      '[data-theme-bgfx]': 'انتخاب بافت پس‌زمینه: ملایم، شبکه مهندسی (Grid)، شفق نورانی (Aurora) یا ساده.',
      '[data-theme-density]': 'تنظیم فضای تنفس و فاصله کارت‌ها: فشرده، متعادل یا باز.',
      '[data-theme-sidebar]': 'تغییر ساختار منوی کناری: ثابت (Dock)، شناور (Floating) یا مینیمال.',
      '#set-lang': 'تغییر زبان رابط کاربری بین فارسی (RTL) و انگلیسی (LTR).',
      '#set-core-type': 'انتخاب هسته پیش‌فرض اجرای اتصال (sing-box، Xray-core یا Mihomo).',
      '#set-install-xray': 'دانلود و نصب داخلی باینری Xray-core.',
      '#set-install-mihomo': 'دانلود و نصب داخلی باینری Mihomo (Clash Meta).',
      '#set-port': 'پورت محلی Mixed (HTTP/SOCKS5) برای اتصال مرورگر و برنامه‌ها.',
      '#set-check-port': 'بررسی آزاد یا اشغال بودن پورت محلی انتخاب‌شده.',
      '#set-stack': 'پشته شبکه حالت TUN: mixed (متعادل)، gvisor (پایدارتر)، system (سریع‌ترین).',
      '#set-port-fallback': 'انتخاب خودکار پورت جایگزین اگر پورت پیش‌فرض توسط برنامه دیگری اشغال باشد.',
      '#set-dns': 'آدرس DNS راه دور برای حل نام دامنه‌ها از داخل تونل.',
      '#set-testurl': 'آدرس سبک برای تست تأخیر واقعی سرورها (مثل generate_204).',
      '#set-ipv6': 'فعال‌سازی پشتیبانی از IPv6 (در صورت پشتیبانی شبکه شما).',
      '#set-lan': 'اشتراک‌گذاری اتصال VPN با گوشی و سایر دستگاه‌های هم‌شبکه (Wi-Fi / LAN).',
      '#set-lan-btn': 'نمایش کد QR، آدرس پروکسی LAN و پورتال نصب موبایل.',
      '#set-auth': 'فعال‌سازی نام کاربری و رمز عبور روی پورت محلی/LAN.',
      '#set-frag': 'قطعه‌قطعه کردن بسته‌های TLS برای عبور از فیلترینگ SNI.',
      '#set-frag-preset': 'انتخاب الگوی آماده Fragment متناسب با اپراتور شما.',
      '#set-frag-delay': 'فاصله زمانی بین ارسال قطعات بسته (مثلاً 200ms).',
      '#set-rec-frag': 'قطعه‌قطعه کردن رکورد TLS در کنار Fragment برای شبکه‌های سخت‌گیرتر.',
      '#set-ts': 'شکل‌دهی ترافیک و ارسال نویز کنترل‌شده برای کاهش الگوی قابل‌تشخیص.',
      '#set-stealth-sched': 'زمان‌بندی خودکار حالت مخفی‌سازی ترافیک (مثلاً ساعات اوج محدودیت).',
      '#set-blackout': 'فعال‌سازی حالت بقای قطعی در شرایط محدودیت شدید پهنای باند.',
      '#set-mux': 'تجمیع چند درخواست در یک اتصال برای کاهش تأخیر ایجاد نشست جدید.',
      '#set-dns-prot': 'جلوگیری از نشت درخواست‌های DNS به خارج از تونل امن.',
      '#set-failover': 'تغییر خودکار سرور فعال در صورت قطع یا خطای مداوم.',
      '#set-micro-fo': 'سوئیچ سریع موازی روی بهترین سرور جایگزین با کمترین وقفه.',
      '#set-cb-en': 'قطع موقت ارسال درخواست به سرورهای خراب برای جلوگیری از کندی کل سیستم.',
      '#set-clean-rot': 'چرخش خودکار آی‌پی تمیز CDN در صورت افت کیفیت سرور.',
      '#set-op-switch': 'تغییر هوشمند تنظیمات هنگام جابه‌جایی بین شبکه‌های مختلف (مثلاً Wi-Fi به موبایل).',
      '#set-geo-isp': 'تشخیص خودکار اپراتور و پیشنهاد پروفایل بهینه.',
      '#set-autostart': 'اجرای خودکار سایه‌بان هنگام روشن شدن سیستم.',
      '#set-autoconn': 'اتصال خودکار به آخرین سرور سالم هنگام باز شدن برنامه.',
      '#set-notify': 'نمایش اعلان‌های سیستمی برای تغییر وضعیت اتصال و هشدارها.',
      '#set-clipmon': 'پایش اختیاری کلیپ‌بورد برای شناسایی خودکار لینک‌های جدید.',
      '#set-fo-th': 'تعداد خطاهای متوالی قبل از جابه‌جایی خودکار به سرور بعدی.',
      '#set-save': 'ذخیره تمام تنظیمات و اعمال خودکار روی هسته در حال اجرا.',
      '#set-cleanup': 'پاک‌سازی کامل پروکسی سیستم‌عامل در صورت باقی ماندن تنظیمات قبلی.',
      '#set-core-upd': 'به‌روزرسانی هسته داخلی و فایل‌های مورد نیاز.',
      '#set-check-update': 'بررسی نسخه جدید برنامه و مقایسه با نسخه نصب‌شده فعلی.',
      '#set-open-changelog': 'نمایش لیست کامل تغییرات هر نسخه در پنجره Changelog.',
      '#bak-export': 'ذخیره نسخه پشتیبان رمزنگاری‌شده از سرورها، قوانین و تنظیمات.',
      '#bak-file': 'بازیابی اطلاعات از فایل پشتیبان قبلی.',
      '#bak-merge': 'ادغام فایل پشتیبان با لیست فعلی به جای جایگزینی کامل.',

      // Pro Lab
      '#pl-leak-btn': 'آزمایش هم‌زمان نشت DNS، نشت آی‌پی IPv6 و کاندیدهای واقعی WebRTC در مرورگر.',
      '#pl-dpi-btn': 'تشخیص نوع محدودیت شبکه: مسموم‌سازی DNS، تزریق RST، فیلتر SNI یا افت سرعت.',
      '#pl-cidr-btn': 'اسکن یک رنج کامل CIDR با بررسی واقعی TLS 1.3، جیتر و درصد از دست رفتن بسته.',
      '#pl-jitter-toggle': 'پایش لحظه‌ای جیتر و نوسان پینگ با نمودار زنده (مناسب بازی، ترید و SSH).',
      '#pl-lb-save': 'پخش خودکار اتصالات بین چند سرور انتخابی (کمترین پینگ یا چرخشی).',
      '#pl-chain-apply': 'عبور ترافیک از چند لایه سرور به ترتیب دلخواه با بررسی جلوگیری از حلقه.',
      '#pl-trace-btn': 'شبیه‌سازی مسیر یک دامنه/IP/برنامه و نمایش دقیق دلیل تصمیم‌گیری روتر.',
      '#pl-prev-btn': 'نمایش خروجی واقعی پیکربندی تولیدشده (JSON/YAML) برای هسته انتخابی.',
      '#pl-vps-btn': 'ساخت اسکریپت تک‌کلیکی نصب سرور شخصی (VLESS Reality، XHTTP، Hysteria2، TUIC).',
      '#pl-rel-btn': 'ساخت اسکریپت تانل ایران ↔ خارج با gost، rathole، iptables یا sing-box.',
      '#pl-lan-refresh': 'اسکن دستگاه‌های متصل به شبکه محلی (ARP) و شمارش اتصالات فعال هر دستگاه.',
      '#pl-vault-lock': 'رمزنگاری کامل لیست سرورها با AES-256-GCM و قفل‌گذاری با رمز دلخواه.',
      '#pl-panic-btn': 'قطع فوری تمام اتصال‌ها، پاک‌سازی پروکسی سیستم و تخلیه لاگ‌های نشست.',
      '#pl-asn-scan-btn': 'تست و رتبه‌بندی آی‌پی‌های تمیز از استخر ASN/CDNهای مختلف و اعمال بهترین آی‌پی.',
      '#pl-bench-run': 'اجرای فوری بنچمارک سلامت روی سرورهای فعال و ثبت نتیجه.',
      '#pl-ssh-run': 'اجرای ایمن اسکریپت روی VPS از طریق OpenSSH محلی با نمایش زنده خروجی.',
      '#pl-ssh-stop': 'متوقف کردن اجرای زنده فرمان SSH.',
      '#pl-ssh-import': 'افزودن خودکار لینک‌های استخراج‌شده از خروجی SSH به لیست سرورها.',
      '#pl-upd-check': 'بررسی انتشار نسخه جدید سایه‌بان.',
      '#pl-upd-changelog': 'مشاهده تاریخچه تغییرات نسخه‌های سایه‌بان.',
    },
    en: {
      '#brand-ver': 'Current Sayeban version — click to open the Changelog.',
      '.nav-item[data-nav="dashboard"]': 'Main dashboard: quick connect, core switch, speed chart, and live traffic radar.',
      '.nav-item[data-nav="configs"]': 'Manage configs, run VPN-free tests, pin servers, chain WARP, and scan clean IPs.',
      '.nav-item[data-nav="subscriptions"]': 'Add, auto-update, and manage subscription URLs.',
      '.nav-item[data-nav="rules"]': 'Routing rules, quick presets, Split-DNS profiles, and per-app routing.',
      '.nav-item[data-nav="diagnostics"]': 'Diagnostics lab: DPI probe, CIDR sweep, jitter monitor, ISP presets, and SSH runner.',
      '.nav-item[data-nav="logs"]': 'Live connection logs with domain, process, route, and volume details.',
      '.nav-item[data-nav="extensions"]': 'Free tools: config harvester, VPNGate, Cloudflare Workers, WARP, Tor, Psiphon & DNSTT.',
      '.nav-item[data-nav="settings"]': 'Theme, language, default core, local port, anti-censorship, backup & updates.',
      '#sidebar-killswitch': 'Emergency Kill Switch: blocks all non-tunnel traffic and DNS leaks if VPN drops.',
      '#sidebar-gaming': 'Gaming Mode: lower MTU, UDP priority, and faster switching for minimal latency/jitter.',
      '#sidebar-blackout': 'Blackout Survival Mode: restricts heavy background traffic during severe outages.',
      '#hero-power-btn': 'Start or stop the active proxy engine (sing-box / Xray / Mihomo).',
      '[data-core-switch="sing-box"]': 'sing-box core: fast universal proxy with TUN, WireGuard, Hysteria2, TUIC & Split-DNS.',
      '[data-core-switch="xray"]': 'Xray-core: ideal for VLESS Reality, XHTTP, and advanced TLS fragmentation.',
      '[data-core-switch="mihomo"]': 'Mihomo (Clash Meta): YAML routing, native load-balancing, fake-ip & rich rule sets.',
      '.radar-wrap': 'Live traffic radar: spins only while connected and plots real active/recent destinations.',
      '.flow-graph-wrap': 'Live traffic flow diagram visualizing real App → Core → Route/Server → Destination paths.',
      '#cfg-test-offline': 'Run v2rayN-style independent test (TCP + TLS + isolated real delay) without connecting VPN.',
      '[data-act="offline-test"]': 'Test this node independently without connecting VPN (TCP + TLS + real delay).',
      '#free-harvest-btn': 'Fetch and TCP-verify free servers across 6 public pools with jsDelivr mirrors.',
      '#free-proxy-btn': 'Fetch and TCP-verify free public SOCKS5 & HTTP proxies from maintained pools.',
      '#free-health-run': 'Run an immediate health sweep on free and VPNGate servers (skips pinned & active).',
      '[data-install-sidecar="openvpn"]': 'Install OpenVPN binary inside Sayeban to connect directly to VPNGate relays.',
      '#vpngate-fetch-btn': 'Fetch live VPNGate relays with mirror retry and disk cache fallback.',
      '[data-imp-vg]': 'Import this sanitized VPNGate OpenVPN relay into your server list.',
      '#psi-country-btn': 'Open Psiphon country picker with flags, search, and Test All & Recommend.',
      '#psi-rec-btn': 'Probe regional anchors and recommend the lowest-latency exit country.',
      '#rl-iran': 'Bypass Iran domains (.ir & domestic sites) directly without using VPN bandwidth.',
      '#rl-ads': 'Block advertising and tracker domains for faster and cleaner browsing.',
      '#rl-export-json': 'Export routing rules and Split-DNS as JSON.',
      '#rl-import-json': 'Import routing rules and Split-DNS from a JSON file.',
      '#set-check-update': 'Check if a newer version of Sayeban is available.',
      '#set-open-changelog': 'View the full release history inside the app.',
      '#tooltip-mode-btn': 'Tooltip mode: Full (all items), Medium (important controls), or Off.',
      '#top-notif-btn': 'Notification Center: view alerts for 403 blocks, failover, updates, and health checks.',
      '[data-core-switch="hysteria"]': 'Hysteria2 standalone core: ultra-fast QUIC/UDP tunnel ideal for high-loss links.',
      '[data-core-switch="gost"]': 'GoST v3 core: versatile multi-hop tunnel and relay engine.',
      '#cfg-check-google': 'Test Google, Gemini, ChatGPT, Claude & YouTube for HTTP 403, captcha, or geo-blocks.',
      '[data-act="check-google"]': 'Check whether this node triggers Google/Gemini 403, captcha, or geo-blocks.',
      '#cfg-npv-btn': 'Import or export NapsternetV (.npv / .npvt / .npvs) configs and Sayeban encrypted vaults.',
      '#cfg-qr-scan-btn': 'Scan a QR code screenshot (PNG/JPG/WebP) to import configs or Sayeban .syb packs.',
      '#subgrp-test-speed': 'Run a real download speed test (Mbps) on servers in the active subscription group.',
      '.node-more-btn': 'Open grouped actions for this server: diagnostics, edit, TLS/SPA, QR Studio, .syb lock & delete.',
      '#gfw-update-btn': 'Auto-update Iran direct domains, GFWList proxy domains, and Ads blocklist with mirrors.',
      '#yt-preset-btn': 'One-click YouTube & Google Fast Preset: enables Fragment, Split-DNS, and optimized routing.',
      '#free-catalog-refresh': 'Built-in free config catalog: quick access to all maintained anti-censorship sources.',
      '#theme-custom-save': 'Save your current appearance, accent, surface, and sidebar setup as a reusable custom theme.',
      '#auto-rule-add': 'Create an automation rule triggered by time window or Wi-Fi/network name.',
      '.nav-item[data-nav="ace"]': 'ACE Intelligence: AutoPilot, multi-evidence censorship detection, Black Box, Network Doctor & Security Center.',
      '#top-search-btn': 'Global Search (Ctrl+K): jump directly to any tool, tab, theme, or setting.',
      '#theme-rand-btn': 'Generate and apply a harmonious random theme palette immediately.',
      '#theme-rand-mood': 'Choose whether random themes pick any mood, dark only, or light only.',
      '#theme-autorotate-sel': 'Automatically rotate to a fresh random theme on launch or on a timed interval.',
      '#gfw-reset-btn': 'Clear bloated GFW/routing rules while keeping all your servers intact.',
      '#yt-direct-dpi-btn': 'Apply YouTube/Google preset and launch the direct Anti-DPI local helper.',
      '#set-reset-gfw': 'Reset GFW, routing domains, and Split-DNS overrides without deleting servers.',
      '#set-reset-settings': 'Restore all app settings to clean defaults while keeping servers and subscriptions.',
      '#set-reset-factory': 'Stop all engines and erase all saved data (requires confirmation).',
      '[data-ext-tab="free"]': 'Free config scanners, SOCKS5/HTTP pools, VPNGate, YouTube preset & Cloud Worker.',
      '[data-ext-tab="warp_tor"]': 'Cloudflare WARP, WARP-in-WARP chaining, and built-in Tor with bridges.',
      '[data-ext-tab="sidecars"]': 'Psiphon, DNSTT, I2P, ICMP, relay tunnels, and Domain Fronting scanner.',
      '[data-ext-tab="security"]': 'App PIN lock, steganography, traffic chaffing, and survival escalation.',
      '[data-ext-tab="share"]': 'LAN guest share, P2P invites, Friend Pack, Telegram drop, and mobile QR.',
      '[data-set-tab="themes"]': '20 built-in themes, random theme generator, auto-rotate, and custom theme JSON.',
      '[data-set-tab="core"]': 'Default core engine (5 cores), language, local port, DNS, and LAN sharing.',
      '[data-set-tab="advanced"]': 'Fragment, Mux, DNS leak guard, failover, circuit breaker, and system options.',
      '[data-set-tab="presets"]': 'Network optimization presets, saved profiles, and automation rules.',
      '[data-set-tab="backup"]': 'Encrypted backup/restore, traffic usage report, and 3-tier settings reset.',
      // ACE Intelligence Center & v3.2
      '[data-v3-tab="overview"]': 'ACE Overview: live censorship verdict, recommended strategy, and AutoPilot status.',
      '[data-v3-tab="diagnostics"]': 'Active network diagnostics: DNS, TCP, UDP/53, QUIC/HTTP3, TLS Inspector, and MTU Explorer.',
      '[data-v3-tab="benchmark"]': '5-Core Benchmark: compare sing-box, Xray, Mihomo, Hysteria2 & GoST availability and protocol readiness.',
      '[data-v3-tab="rules"]': 'Rule Conflict Linter, Auto-Fixer, and Per-Site Split-Tunnel profiles (Custom DNS / Proxy / Direct / Block).',
      '[data-v3-tab="sync"]': 'E2E AES-256-GCM Encrypted Cloud Sync via JSON file, WebDAV, or private GitHub Gist.',
      '[data-v3-tab="blackbox"]': 'Black Box Recorder: masked chronological trace of connection events and failures for debugging.',
      '[data-v3-tab="doctor"]': 'Network Doctor: scan your setup and apply safe one-click fixes for common connectivity issues.',
      '[data-v3-tab="security"]': 'Security Center: secret scrubbing status, permission posture, and audit recommendations.',
      '#v3-ace-auto': 'Run AutoPilot: analyze censorship, select the best transport/core strategy, and verify real traffic.',
      '#v3-ace-scan': 'Run multi-evidence network analysis without restarting your active connection.',
      '#v3-verify-btn': 'Verify real end-to-end HTTP/HTTPS data transfer through the active tunnel.',
      '#v3-ace-cancel': 'Cancel the currently running AutoPilot or diagnostic scan.',
      '#v3-diag-target': 'Target hostname or IP address to probe with DNS, TCP, UDP, QUIC, TLS, or MTU tools.',
      '#v3-diag-port': 'Destination TCP/UDP port used by TCP, TLS, and QUIC probes (default 443).',
      '[data-v3-diag="dns"]': 'DNS Workbench: compare multiple resolvers to detect DNS poisoning or hijacking.',
      '[data-v3-diag="tcp"]': 'TCP Check: measure TCP connect reachability and handshake latency to the target.',
      '[data-v3-diag="udp"]': 'UDP/53 Check: verify whether raw UDP DNS packets are allowed or throttled.',
      '[data-v3-diag="quic"]': 'QUIC / HTTP3 Probe: test real UDP/443 reachability to check Hysteria2 and TUIC readiness.',
      '[data-v3-diag="tls"]': 'TLS Inspector: inspect TLS handshake, SNI response, certificate, and potential DPI reset.',
      '[data-v3-diag="mtu"]': 'MTU Explorer: discover the largest unfragmented packet size on your network path.',
      '#v32-bench-run': 'Run the 5-Core Benchmark to check binary readiness, speed, and protocol support.',
      '#v32-lint-refresh': 'Re-scan routing rules, Iran/GFW domains, and Split-DNS entries for conflicts or duplicates.',
      '#v32-lint-fix': 'Automatically fix detected rule conflicts, duplicates, and unsafe overrides.',
      '#v32-sp-domain': 'Domain name for per-site split tunneling (e.g. youtube.com, openai.com, bank.ir).',
      '#v32-sp-action': 'Choose whether traffic to this domain goes Direct, Proxy, or Blocked.',
      '#v32-sp-dns': 'Optional custom DNS server IP used exclusively when resolving this domain.',
      '#v32-sp-add': 'Add this per-site split-tunnel profile to your active routing rules.',
      '[data-v32-sp-del]': 'Delete this per-site split-tunnel rule.',
      '#v32-sync-pass': 'Passphrase (min 8 chars) used locally for AES-256-GCM encryption/decryption. Never leaves your device.',
      '#v32-sync-export': 'Encrypt your config & settings into a portable JSON envelope.',
      '#v32-sync-import': 'Decrypt and restore settings from the encrypted JSON pasted below.',
      '#v32-sync-json': 'Encrypted sync envelope JSON payload for export preview or restore.',
      '#v32-wd-url': 'Full WebDAV HTTPS file URL (e.g. Nextcloud, OwnCloud, or custom WebDAV server).',
      '#v32-wd-user': 'WebDAV username (optional if URL uses token auth).',
      '#v32-wd-pass': 'WebDAV password or app-specific password.',
      '#v32-wd-push': 'Encrypt locally and upload your backup envelope to WebDAV.',
      '#v32-wd-pull': 'Download and locally decrypt your backup envelope from WebDAV.',
      '#v32-gist-tok': 'GitHub Personal Access Token with gist scope only.',
      '#v32-gist-id': 'Existing private Gist ID to update/pull (leave blank to create a new private Gist).',
      '#v32-gist-push': 'Encrypt locally and push your backup to a private GitHub Gist.',
      '#v32-gist-pull': 'Pull and locally decrypt your backup from the private GitHub Gist.',
      '#v3-bb-export': 'Export the masked Black Box event log as JSON for sharing or troubleshooting.',
      '#v3-bb-clear': 'Clear all recorded Black Box diagnostic events.',
      '#v3-doc-run': 'Run Network Doctor to detect broken DNS, dead nodes, or core misconfigurations.',
      '[data-v3-doc-act]': 'Apply this recommended one-click repair action.',
      // Subscriptions grouping & MahsaNG
      '#cfg-mahsang-btn': 'Import healthy free configs directly from MahsaNG (mahsanet/MahsaFreeConfig) into their own subscription group.',
      '#ext-mahsang-btn': 'Fetch, TCP-test, and import MahsaNG free configs (App, MCI, MTN) with jsDelivr mirror fallback.',
      '#sub-mahsang-btn': 'Add MahsaNG Free as a refreshable subscription group.',
      '#subgrp-update': 'Update only this subscription group from its URL and mirrors.',
      '#subgrp-test-tcp': 'Run TCP ping test on all servers inside this subscription group only.',
      '#subgrp-test-offline': 'Run isolated offline v2rayN-style test on servers in this group without connecting VPN.',
      '#subgrp-select-all': 'Select or deselect all visible servers in this subscription group.',
      '#subgrp-prune': 'Delete dead/failed servers inside this subscription group only.',
      '#subgrp-del': 'Delete this subscription and its servers.',
      '#cfg-wg-btn': 'WireGuard / AmneziaWG (.conf) Studio: import or export standard INI .conf files and tune anti-DPI obfuscation.',
      '#cfg-syb-btn': 'Sayeban Exclusive Pack (.syb / sayeban://): create or open AES-256-GCM encrypted, locked, expiring config packs.',
      '#cfg-ext-cores-btn': 'View 4 optional helper cores (AmneziaWG-go, NaïveProxy, WireProxy, Juicity) alongside the 5 main switchable dashboard cores.',
      // v3.6.0 controls (EN)
      '.nav-item[data-nav-ext="free"]': 'One-click Free Configs Hub: auto-harvest, MahsaNG, SOCKS5/HTTP proxies, VPNGate, and obfuscated Cloud Worker builder.',
      '.nav-item[data-nav-ext="configless"]': 'No-Config VPN Hub: Aether (MASQUE/WARP/Gool), Firefox VPN (Mozilla account + country picker), and direct-launch comparison table.',
      '#mon-toggle-power': 'Turn Traffic Monitor ON or OFF. Kept OFF by default to reduce CPU & RAM usage.',
      '#worker-relay-in': 'Optional fallback relay / ProxyIP used when the Worker cannot reach a destination directly.',
      '#cl-ae-transport': 'Tunnel transport: MASQUE disguises WARP as HTTPS/QUIC; WireGuard uses raw UDP; Gool nests WG inside MASQUE.',
      '#cl-ae-scan': 'Endpoint scan strategy. Ironclad performs real tunnel + HTTP checks before picking an endpoint.',
      '#cl-ae-port': 'Local SOCKS5 port where Aether exposes its tunnel for Sayeban.',
      '#cl-ae-team': 'Optional Cloudflare Zero Trust team name.',
      '#cl-ae-handoff': 'Optional upstream proxy used during initial handshake (--handshake-via).',
      '#cl-ae-noize': 'Enable packet obfuscation (--noize) to help bypass DPI.',
      '#cl-ae-tor': 'Route Tor inside the Aether tunnel (--tor).',
      '#cl-ae-start': 'Launch the local Aether core binary and register its SOCKS5 node.',
      '#cl-ff-open-modal': 'Open the built-in Firefox VPN modal to link your Mozilla account, pick a country, and connect.',
      '#cl-riseup-quick': 'Fetch live RiseupVPN OpenVPN gateways and anonymous certificate directly into your server list.',
      '#dash-firefox-vpn-btn': 'Open the built-in Firefox VPN modal to add your Mozilla account and choose a country.',
      '#dash-aether-btn': 'Jump directly to Aether (account-free Cloudflare WARP over HTTPS/MASQUE).',
      '#dash-riseup-btn': 'Fetch live RiseupVPN OpenVPN servers directly into Sayeban.',
      '#cl-ff-stop': 'Stop the Firefox VPN core engine.',
      '#ffm-install-btn': 'Download and install the local Firefox VPN core binary inside Sayeban.',
      '#ffm-start-btn': 'Start the local Firefox VPN core so you can sign in and connect.',
      '#ffm-stop-btn': 'Stop the running Firefox VPN core.',
      '#ffm-refresh-btn': 'Refresh core, account, and port status.',
      '#ffm-reload-locs': 'Fetch the live Mozilla server country list.',
      '#ffm-loc-search': 'Filter available countries by name or ISO code.',
      '#ffm-acc-submit': 'Send sign-in details strictly to the local core (never saved by Sayeban).',
      '#ffm-save-ports': 'Save local SOCKS5, control, and account rotation quota settings.',
      '#ffm-connect-btn': 'Apply the selected country on the local core and add/connect its node.',
      '#ffm-addnode-btn': 'Register the local Firefox VPN SOCKS5 node in Servers without connecting.',
      '[data-ffm-authtab]': 'Switch between email/password sign-in (supports 2FA) and session token import.',
      '[data-cl-alt-idx]': 'Launch this free method inside Sayeban or open its official page.',
      // v3.10.0 ACE Intelligence v2 & Quality Controls (EN)
      '#ace-usage-profile': 'Choose your workload profile (Gaming, Streaming, Download, Browsing, VoIP, AI & Dev, or Balanced) so AutoPilot weights latency, jitter, loss, throughput, and stability accordingly.',
      '#ace-hierarchical-toggle': 'Enable local multi-level learning priors (ISP, ASN, network type) to recommend better starting strategies on newly seen networks. Strictly local — nothing is uploaded.',
      '#ace-predictive-failover': 'Monitor rising latency, jitter spikes, packet loss, throughput drops, and TLS failure streaks to prepare a fallback before a disconnect occurs.',
      '#cfg-quality-score': 'Composite 0–100 server score calculated solely from real measured metrics (success rate, avg/P95 latency, jitter, loss, throughput, stability).',
      '#cfg-smart-groups': 'Dynamic server groups sorted by profile: Best Overall, Gaming, Streaming, AI Ready, Lowest Ping, Most Stable, Country, and Protocol.',
      '#sub-diff-badge': 'Subscription Intelligence: highlights added, changed, removed, and high-potential configs after each update.',
      '#privacy-dashboard-btn': 'Inspect every category of data stored locally by Sayeban (fingerprint, priors, Black Box, traffic history, sync) and toggle or clear it.',
      '#android-battery-autopilot': 'When two strategies perform similarly on Android, prefer the lower-power option to preserve battery life.',
      // v4.0.0 Sayeban Cloud Panel & Isolated Firefox VPN (EN)
      '#scp-worker-name': 'RFC-1035 lowercase Worker script name on Cloudflare (letters, digits, hyphens).',
      '#scp-worker-host': 'Optional custom domain mapped to this Worker. Leave blank to auto-use <name>.<subdomain>.workers.dev.',
      '#scp-theme': 'Choose the Sayeban color theme embedded inside your deployed Cloudflare web management panel.',
      '#scp-clean-ips': 'Optional comma-separated Clean Cloudflare IPs to generate multi-endpoint subscription links.',
      '#scp-proxy-ip': 'Optional fallback ProxyIP used when Cloudflare cannot dial a target directly.',
      '#scp-vless': 'Enable VLESS over WebSocket with 0-RTT early data (?ed=2048).',
      '#scp-trojan': 'Enable Trojan over WebSocket (SHA-224 authenticated).',
      '#scp-cover': 'Serve a neutral gateway status page at / to keep the admin panel path discreet.',
      '#scp-frag': 'Include TLS Fragment / uTLS Chrome fingerprint hints on imported nodes.',
      '#scp-import': 'Automatically add the generated VLESS and Trojan nodes to your Sayeban server list.',
      '#scp-account-id': 'Your 32-char Cloudflare Account ID from the Workers dashboard sidebar.',
      '#scp-api-token': 'Cloudflare API Token with Workers Scripts: Edit permission (never stored locally).',
      '#scp-kv': 'Automatically create and bind a SAYEBAN_KV namespace so live edits persist in the web panel.',
      '#scp-verify-btn': 'Validate your Cloudflare Account ID and API Token before deploying.',
      '#scp-deploy-btn': 'Deploy your dedicated Sayeban Cloud Panel directly to Cloudflare in one click.',
      '#scp-gen-btn': 'Generate the full ES Module script locally without calling Cloudflare API.',
      '#ffm-isolated-url': 'Dedicated local SOCKS5 address for Firefox VPN — isolated from your main Sayeban proxy port.',
      '#ffm-copy-isolated': 'Copy the isolated socks5://127.0.0.1:<port> address for any app or browser.',
      '#ffm-test-isolated': 'Test TCP & SOCKS5 handshake reachability directly on the isolated Firefox VPN port.',
      // v4.1.0 Sayeban Cloud Panel Pro (EN)
      '#scp-use-scanned-btn': 'Auto-fill clean IPs from your latest Cloudflare Clean IP scanner results.',
      '#scp-utls-fp': 'Choose the uTLS ClientHello fingerprint used in generated links and subscriptions.',
      '#scp-alpn': 'Select ALPN negotiation order for TLS connections (http/1.1, h2+http/1.1, or h3).',
      '#scp-egress-label': 'Optional prefix added to generated node remarks (e.g. Frankfurt Edge).',
      '#scp-frag-preset': 'Apply a tuned TLS Fragment preset (balanced, aggressive, or stealth) for DPI bypass.',
      '#scp-frag-packets': 'Packet selector for TLS Fragment (e.g. tlshello or 1-3).',
      '#scp-frag-length': 'Chunk byte length range for TLS Fragment (e.g. 100-200).',
      '#scp-frag-interval': 'Delay interval in milliseconds between fragmented packets (e.g. 10-20).',
      '#scp-health-btn': 'Probe the deployed Worker /health endpoint to verify latency, KV binding, and user count.',
      '#scp-push-kv-btn': 'Push updated Clean IPs, ProxyIPs, uTLS, ALPN, and Fragment settings live to SAYEBAN_KV without redeploying.',
    },
  };

  // Extra FA tips for v2.2 / v3.0 / v3.1 controls
  Object.assign(TIPS.fa, {
    '#tooltip-mode-btn': 'حالت راهنمای ابزار (Tooltip): کامل (همه گزینه‌ها)، متوسط (موارد مهم) یا غیرفعال.',
    '#top-notif-btn': 'مرکز اعلان‌ها: نمایش هشدارهای 403 گوگل، قطع/وصل، آپدیت لیست GFW و سلامت سرورها.',
    '[data-core-switch="hysteria"]': 'هسته مستقل Hysteria2: تونل فوق‌سریع مبتنی بر QUIC/UDP، عالی برای اینترنت‌های پراختلال.',
    '[data-core-switch="gost"]': 'هسته GoST v3: موتور چندمنظوره تونل‌زنی و رله چندلایه (Chain).',
    '#cfg-check-google': 'بررسی سرورها برای خطای 403 گوگل، محدودیت کشور جمینای، کپچا و دسترسی به ChatGPT/Claude/YouTube.',
    '[data-act="check-google"]': 'تست دسترسی این سرور به گوگل و جمینای (تشخیص خطای 403 و کپچا).',
    '#cfg-npv-btn': 'ورود و خروجی فایل‌های NapsternetV (.npv / .npvt / .npvs) و تبدیل به کانفیگ‌های سایه‌بان.',
    '#gfw-update-btn': 'به‌روزرسانی خودکار دامنه‌های مستقیم ایران، لیست GFW و مسدودسازی تبلیغات از آینه‌های پایدار.',
    '#yt-preset-btn': 'اعمال یک‌کلیکه پروفایل یوتیوب و گوگل: فعال‌سازی Fragment، Split-DNS و مسیریابی بهینه.',
    '#theme-custom-save': 'ذخیره ظاهر فعلی (رنگ، بافت، فونت، سایدبار) به‌عنوان یک تم سفارشی قابل خروجی‌گرفتن.',
    '#auto-rule-add': 'افزودن پروفایل اتوماسیون بر اساس ساعت شبانه‌روز یا نام شبکه/Wi-Fi.',
    '.nav-item[data-nav="ace"]': 'مرکز هوشمند ACE: اتصال خودکار AutoPilot، تشخیص اختلال چندشاهد، جعبه سیاه، دکتر شبکه و مرکز امنیت.',
    '#top-search-btn': 'جست‌وجوی سراسری (Ctrl+K): پیدا کردن و پرش فوری به هر ابزار، تب، تم یا تنظیم.',
    '#theme-rand-btn': 'ساخت و اعمال فوری یک تم رندوم هماهنگ و خوانا با رنگ و ظاهر جدید.',
    '#theme-rand-mood': 'تعیین سبک تم‌های رندوم: همه سبک‌ها، فقط تیره یا فقط روشن.',
    '#theme-autorotate-sel': 'چرخش خودکار به یک تم تصادفی جدید هنگام باز شدن برنامه یا در بازه زمانی دلخواه.',
    '#gfw-reset-btn': 'پاکسازی قوانین حجیم GFW و مسیریابی برای رفع مشکل وصل شدن بدون عبور دیتا (سرورها حفظ می‌شوند).',
    '#yt-direct-dpi-btn': 'اعمال پروفایل یوتیوب و گوگل و اجرای کمک‌کننده مستقیم ضد DPI.',
    '#set-reset-gfw': 'بازنشانی قوانین GFW، دامنه‌های دستی و Split-DNS بدون حذف سرورها.',
    '#set-reset-settings': 'بازگرداندن تمام تنظیمات برنامه به پیش‌فرض با حفظ سرورها و اشتراک‌ها.',
    '#set-reset-factory': 'توقف همه موتورها و پاک کردن کامل اطلاعات ذخیره‌شده (همراه با تأیید).',
    '[data-ext-tab="free"]': 'مرکز کانفیگ رایگان، پروکسی SOCKS5/HTTP، VPNGate، پروفایل یوتیوب و سرور ابری رایگان.',
    '[data-ext-tab="warp_tor"]': 'تنظیمات Cloudflare WARP، زنجیره WARP-in-WARP و سرویس Tor داخلی با پل‌ها.',
    '[data-ext-tab="sidecars"]': 'سایفون، تونل DNSTT، I2P، ICMP، رله‌ها و اسکنر Domain Fronting.',
    '[data-ext-tab="security"]': 'قفل امنیتی پین، مخفی‌سازی در تصویر، نویز ترافیک و حالت بقای خودکار.',
    '[data-ext-tab="share"]': 'اشتراک مهمان روی LAN، دعوت P2P، بسته دوست، تلگرام و QR موبایل.',
    '[data-set-tab="themes"]': '۲۰ تم آماده، ساخت تم رندوم، چرخش خودکار و ذخیره/خروجی تم سفارشی.',
    '[data-set-tab="core"]': 'انتخاب یکی از ۵ هسته، زبان، پورت محلی، DNS و اشتراک LAN.',
    '[data-set-tab="advanced"]': 'تنظیمات Fragment، Mux، محافظت نشت DNS، Failover و سیستم‌عامل.',
    '[data-set-tab="presets"]': 'پروفایل‌های آماده شبکه، پروفایل‌های شخصی و اتوماسیون زمانی/شبکه‌ای.',
    '[data-set-tab="backup"]': 'پشتیبان‌گیری رمزنگاری‌شده، گزارش مصرف ترافیک و ریست سه‌سطحی تنظیمات.',
    // مرکز هوشمند ACE و امکانات نسخه 3.2
    '[data-v3-tab="overview"]': 'نمای کلی ACE: وضعیت لحظه‌ای اختلال شبکه، استراتژی پیشنهادی و وضعیت AutoPilot.',
    '[data-v3-tab="diagnostics"]': 'عیب‌یابی فعال شبکه: تست DNS، TCP، UDP/53، QUIC/HTTP3، بررسی TLS و کشف MTU.',
    '[data-v3-tab="benchmark"]': 'بنچمارک ۵ هسته: مقایسه آمادگی، سرعت و پشتیبانی پروتکل در sing-box، Xray، Mihomo، Hysteria2 و GoST.',
    '[data-v3-tab="rules"]': 'بررسی و اصلاح خودکار تداخل قوانین و پروفایل مسیریابی جداگانه برای هر سایت (Per-Site Split-Tunnel).',
    '[data-v3-tab="sync"]': 'همگام‌سازی ابری رمزنگاری‌شده سرتاسری (AES-256-GCM) از طریق فایل JSON، WebDAV یا GitHub Gist خصوصی.',
    '[data-v3-tab="blackbox"]': 'جعبه سیاه (Black Box): ثبت زمان‌بندی‌شده و ماسک‌شده رویدادها و خطاهای اتصال برای عیب‌یابی.',
    '[data-v3-tab="doctor"]': 'دکتر شبکه: اسکن خودکار تنظیمات و ارائه راه‌حل‌های تک‌کلیکی و ایمن برای رفع مشکلات اتصال.',
    '[data-v3-tab="security"]': 'مرکز امنیت: بررسی محافظت از اطلاعات حساس، سطح دسترسی و پیشنهادهای امنیتی.',
    '#v3-ace-auto': 'اجرای AutoPilot: تحلیل هوشمند اختلال، انتخاب بهترین هسته/پروتکل و تأیید عبور واقعی دیتا.',
    '#v3-ace-scan': 'تحلیل چندشاهد وضعیت شبکه و نوع محدودیت بدون قطع اتصال فعلی.',
    '#v3-verify-btn': 'تست واقعی عبور ترافیک HTTP/HTTPS از داخل تونل فعال برای اطمینان از کارکرد واقعی.',
    '#v3-ace-cancel': 'لغو فوری عملیات در حال اجرای AutoPilot یا اسکن شبکه.',
    '#v3-diag-target': 'نام دامنه یا آی‌پی مقصد برای اجرای تست‌های DNS، TCP، UDP، QUIC، TLS و MTU.',
    '#v3-diag-port': 'پورت مقصد برای تست‌های TCP، TLS و QUIC (پیش‌فرض ۴۴۳).',
    '[data-v3-diag="dns"]': 'آزمایشگاه DNS: مقایسه چندین ریزالور برای تشخیص دستکاری یا مسمومیت DNS.',
    '[data-v3-diag="tcp"]': 'تست TCP: بررسی امکان برقراری اتصال و اندازه‌گیری تأخیر تا سرور مقصد.',
    '[data-v3-diag="udp"]': 'تست UDP/53: بررسی باز بودن یا اختلال در پکت‌های خام UDP DNS.',
    '[data-v3-diag="quic"]': 'تست QUIC / HTTP3: بررسی واقعی دسترسی UDP/443 برای سنجش کارکرد Hysteria2 و TUIC.',
    '[data-v3-diag="tls"]': 'بررسی TLS: آنالیز هندشیک TLS، پاسخ SNI، گواهی و تشخیص ریست توسط DPI.',
    '[data-v3-diag="mtu"]': 'کشف MTU: پیدا کردن بیشترین اندازه بسته بدون تکه‌تکه شدن در مسیر اینترنت شما.',
    '#v32-bench-run': 'اجرای بنچمارک ۵ هسته برای بررسی آمادگی باینری‌ها، سرعت و پروتکل‌ها.',
    '#v32-lint-refresh': 'بررسی مجدد تمام قوانین مسیریابی، لیست ایران/GFW و Split-DNS برای یافتن تداخل یا تکرار.',
    '#v32-lint-fix': 'اصلاح خودکار تداخل‌ها، موارد تکراری و تنظیمات ناسازگار در قوانین مسیریابی.',
    '#v32-sp-domain': 'نام دامنه برای پروفایل اختصاصی (مثلاً youtube.com، openai.com یا bank.ir).',
    '#v32-sp-action': 'انتخاب مسیر عبور برای این دامنه: مستقیم، از طریق پروکسی یا مسدود.',
    '#v32-sp-dns': 'آی‌پی DNS اختصاصی (اختیاری) فقط برای تبدیل نام همین دامنه.',
    '#v32-sp-add': 'افزودن این پروفایل اختصاصی به قوانین فعال مسیریابی.',
    '[data-v32-sp-del]': 'حذف این قانون اختصاصی دامنه.',
    '#v32-sync-pass': 'رمز عبور (حداقل ۸ کاراکتر) برای رمزنگاری/رمزگشایی محلی AES-256-GCM. این رمز ارسال نمی‌شود.',
    '#v32-sync-export': 'رمزنگاری تنظیمات و سرورها در قالب یک بسته JSON امن و قابل انتقال.',
    '#v32-sync-import': 'رمزگشایی و بازیابی تنظیمات از متن JSON قرار داده‌شده در کادر پایین.',
    '#v32-sync-json': 'متن بسته JSON رمزنگاری‌شده برای مشاهده خروجی یا بازیابی.',
    '#v32-wd-url': 'آدرس کامل فایل روی WebDAV (مثل Nextcloud یا OwnCloud).',
    '#v32-wd-user': 'نام کاربری WebDAV (اختیاری).',
    '#v32-wd-pass': 'رمز عبور یا رمز اختصاصی برنامه در WebDAV.',
    '#v32-wd-push': 'رمزنگاری در دستگاه و ارسال نسخه پشتیبان به WebDAV.',
    '#v32-wd-pull': 'دریافت و رمزگشایی محلی نسخه پشتیبان از WebDAV.',
    '#v32-gist-tok': 'توکن دسترسی گیت‌هاب فقط با دسترسی gist.',
    '#v32-gist-id': 'شناسه Gist خصوصی قبلی (برای ساخت Gist جدید خالی بگذارید).',
    '#v32-gist-push': 'رمزنگاری محلی و ذخیره پشتیبان در یک GitHub Gist خصوصی.',
    '#v32-gist-pull': 'دریافت و رمزگشایی محلی پشتیبان از GitHub Gist خصوصی.',
    '#v3-bb-export': 'خروجی JSON ماسک‌شده از گزارش جعبه سیاه برای ارسال یا بررسی خطا.',
    '#v3-bb-clear': 'پاک کردن همه رویدادهای ثبت‌شده در جعبه سیاه.',
    '#v3-doc-run': 'اسکن هوشمند تنظیمات توسط دکتر شبکه برای یافتن علت مشکل اتصال.',
    '[data-v3-doc-act]': 'اجرای این راه‌حل پیشنهادی به‌صورت تک‌کلیکی.',
    // گروه‌بندی اشتراک‌ها و MahsaNG
    '#cfg-mahsang-btn': 'دریافت مستقیم کانفیگ‌های رایگان و تست‌شده MahsaNG در یک دسته/اشتراک اختصاصی.',
    '#ext-mahsang-btn': 'اسکن، تست TCP و افزودن کانفیگ‌های رایگان MahsaNG (App / MCI / MTN) با آینه‌های jsDelivr.',
    '#sub-mahsang-btn': 'افزودن منبع MahsaNG به‌عنوان یک اشتراک قابل به‌روزرسانی.',
    '#subgrp-update': 'به‌روزرسانی فقط همین اشتراک از لینک اصلی و آینه‌های آن.',
    '#subgrp-test-tcp': 'تست پینگ TCP فقط برای سرورهای موجود در همین دسته اشتراک.',
    '#subgrp-test-offline': 'تست مستقل بدون VPN (شبیه v2rayN) فقط روی سرورهای همین دسته.',
    '#subgrp-select-all': 'انتخاب یا لغو انتخاب همه سرورهای قابل مشاهده در این دسته.',
    '#subgrp-prune': 'حذف سرورهای خراب و بی‌پاسخ فقط از همین اشتراک.',
    '#subgrp-del': 'حذف کامل این اشتراک به همراه سرورهای آن.',
    '#cfg-wg-btn': 'استودیوی WireGuard / AmneziaWG: ورود و خروجی فایل .conf و اعمال پروفایل ضدDPI.',
    '#cfg-syb-btn': 'بسته‌های انحصاری سایه‌بان (.syb / sayeban://): ساخت و ورود بسته‌های رمزنگاری‌شده، قفل‌شده و دارای تاریخ انقضا.',
    '#cfg-ext-cores-btn': 'مشاهده ۴ هسته تخصصی کمکی (AmneziaWG-go، NaïveProxy، WireProxy و Juicity) در کنار ۵ هسته اصلی قابل سوییچ در داشبورد.',
    // قابلیت‌های نسخه 3.6.0
    '.nav-item[data-nav-ext="free"]': 'دسترسی مستقیم به مرکز کانفیگ رایگان: دریافت خودکار، MahsaNG، پروکسی SOCKS5/HTTP، VPNGate و ورکر مبهم‌شده.',
    '.nav-item[data-nav-ext="configless"]': 'دسترسی مستقیم به VPN بدون کانفیگ: Aether (کلودفلر MASQUE/Gool)، Firefox VPN (اکانت موزیلا + انتخاب کشور) و جدول اجرای مستقیم.',
    '[data-ext-tab="configless"]': 'اتصال بدون نیاز به کانفیگ با Aether و Firefox VPN به همراه جدول قابل‌اجرای سایر روش‌ها.',
    '#mon-toggle-power': 'روشن یا خاموش کردن پایشگر ترافیک. برای کاهش مصرف پردازنده و حافظه به‌صورت پیش‌فرض خاموش است.',
    '#cl-refresh-all': 'به‌روزرسانی وضعیت نصب، پورت‌ها و اکانت فایرفاکس در Aether و Arman VPN.',
    '#cl-ae-transport': 'انتخاب نوع تونل: MASQUE (استتار HTTPS/QUIC)، WireGuard مستقیم یا Gool (دولایه درون MASQUE).',
    '#cl-ae-scan': 'روش اسکن IP سالم. حالت Ironclad پیش از انتخاب هر مسیر یک تونل واقعی و درخواست HTTP آزمایش می‌کند.',
    '#cl-ae-port': 'پورت محلی SOCKS5 که Aether روی آن گوش می‌دهد.',
    '#cl-ae-team': 'نام تیم Cloudflare Zero Trust (اختیاری).',
    '#cl-ae-handoff': 'پروکسی کمکی فقط برای مرحله دست‌تکانی اولیه (--handshake-via).',
    '#cl-ae-noize': 'مبهم‌سازی بسته‌ها (--noize) برای عبور بهتر از DPI.',
    '#cl-ae-tor': 'عبور شبکه Tor از داخل تونل Aether (--tor).',
    '#cl-ae-save': 'ذخیره تنظیمات Aether بدون شروع مجدد.',
    '#cl-ae-install': 'دانلود و نصب خودکار باینری هسته Aether.',
    '#cl-ae-start': 'اجرای هسته Aether و افزودن خودکار سرور محلی آن به لیست سرورها.',
    '#cl-ae-stop': 'متوقف کردن اجرای هسته Aether.',
    '#cl-ae-addnode': 'افزودن یا به‌روزرسانی نود SOCKS5 محلی Aether در لیست سرورها.',
    '#cl-ff-open-modal': 'باز کردن مودال داخلی Firefox VPN برای افزودن اکانت فایرفاکس، انتخاب کشور و اتصال مستقیم.',
    '#cl-riseup-quick': 'دریافت واقعی سرورها و گواهی ناشناس OpenVPN از API رسمی RiseupVPN و افزودن به لیست سرورها.',
    '#dash-firefox-vpn-btn': 'باز کردن مودال داخلی Firefox VPN برای ورود به اکانت موزیلا و انتخاب کشور.',
    '#dash-aether-btn': 'رفتن مستقیم به بخش Aether (Cloudflare WARP روی HTTPS/MASQUE بدون نیاز به اکانت).',
    '#dash-riseup-btn': 'دریافت زنده سرورهای رایگان RiseupVPN (OpenVPN) و افزودن مستقیم به لیست سرورها.',
    '#cl-ff-stop': 'متوقف کردن هسته Firefox VPN.',
    '#ffm-install-btn': 'دانلود و نصب باینری هسته محلی Firefox VPN داخل سایه‌بان.',
    '#ffm-start-btn': 'راه‌اندازی هسته محلی Firefox VPN برای افزودن اکانت و اتصال.',
    '#ffm-stop-btn': 'متوقف کردن اجرای هسته Firefox VPN.',
    '#ffm-refresh-btn': 'به‌روزرسانی وضعیت هسته، اکانت‌ها و پورت محلی.',
    '#ffm-reload-locs': 'دریافت جدیدترین لیست کشورهای رسمی موزیلا.',
    '#ffm-loc-search': 'فیلتر سریع کشورها با نام فارسی، انگلیسی یا کد کشور.',
    '#ffm-acc-submit': 'ارسال اطلاعات ورود فقط به هسته محلی روی دستگاه خودتان (در سایه‌بان ذخیره نمی‌شود).',
    '#ffm-save-ports': 'ذخیره پورت محلی SOCKS5، پورت کنترل و آستانه چرخش سهمیه اکانت.',
    '#ffm-connect-btn': 'اعمال کشور انتخاب‌شده در هسته، افزودن سرور محلی و آماده‌سازی اتصال.',
    '#ffm-addnode-btn': 'افزودن نود محلی Firefox VPN به لیست سرورها بدون اتصال فوری.',
    '[data-ffm-authtab]': 'جابه‌جایی بین ورود با ایمیل و رمز عبور (با پشتیبانی 2FA) یا توکن نشست.',
    '[data-cl-alt-idx]': 'اجرای مستقیم این روش داخل سایه‌بان یا باز کردن صفحه رسمی آن.',
    // قابلیت‌های نسخه 3.10.0 (ACE v2 و هوشمندی سرورها)
    '#ace-usage-profile': 'انتخاب پروفایل استفاده (بازی، استریم، دانلود، وب‌گردی، تماس VoIP، هوش مصنوعی/برنامه‌نویسی یا متعادل) تا AutoPilot بر اساس همان معیارها سرور و استراتژی را رتبه‌بندی کند.',
    '#ace-hierarchical-toggle': 'فعال‌سازی یادگیری چندسطحی محلی (بر اساس اپراتور، ASN و نوع شبکه) برای پیشنهاد اولیه هوشمند در شبکه‌های جدید. کاملاً محلی است و هیچ داده‌ای آپلود نمی‌شود.',
    '#ace-predictive-failover': 'پایش روند افزایش تأخیر، جیتر، Packet Loss، افت سرعت و شکست‌های متوالی TLS جهت آماده‌سازی مسیر جایگزین پیش از قطع کامل اتصال.',
    '#cfg-quality-score': 'امتیاز ترکیبی ۰ تا ۱۰۰ سرور بر اساس داده‌های واقعی اندازه‌گیری‌شده (نرخ موفقیت، میانگین/P95 پینگ، جیتر، پکت‌لاس، سرعت و پایداری).',
    '#cfg-smart-groups': 'گروه‌های هوشمند خودکار سرور: بهترین‌ها، مخصوص بازی، استریم، هوش مصنوعی، کمترین پینگ، پایدارترین، بر اساس کشور و پروتکل.',
    '#sub-diff-badge': 'هوشمندی اشتراک: نمایش تعداد کانفیگ‌های جدید، تغییریافته، حذف‌شده و پرپتانسیل پس از هر به‌روزرسانی.',
    '#privacy-dashboard-btn': 'مشاهده دقیق همه اطلاعات ذخیره‌شده محلی در سایه‌بان (اثرانگشت شبکه، یادگیری، جعبه سیاه، تاریخچه ترافیک و سینک) با امکان غیرفعال‌سازی.',
    '#android-battery-autopilot': 'در اندروید اگر دو استراتژی کیفیت مشابهی داشته باشند، گزینه کم‌مصرف‌تر برای حفظ باتری انتخاب می‌شود.',
    // قابلیت‌های نسخه 4.0.0 (پنل ابری اختصاصی سایه‌بان و پورت مجزای Firefox VPN)
    '#scp-worker-name': 'نام Worker در کلودفلیر (فقط حروف کوچک انگلیسی، عدد و خط تیره).',
    '#scp-worker-host': 'دامنه اختصاصی اختیاری متصل به این Worker؛ در صورت خالی بودن از workers.dev استفاده می‌شود.',
    '#scp-theme': 'انتخاب تم رنگی اختصاصی سایه‌بان برای پنل وب مستقرشده روی کلودفلیر.',
    '#scp-clean-ips': 'لیست IPهای تمیز کلودفلیر (جدا با کاما) برای ساخت لینک‌های اشتراک چندمسیره.',
    '#scp-proxy-ip': 'آدرس ProxyIP کمکی (اختیاری) برای مواقعی که اتصال مستقیم کلودفلیر مسدود است.',
    '#scp-vless': 'فعال‌سازی پروتکل VLESS روی WebSocket با پشتیبانی 0-RTT (?ed=2048).',
    '#scp-trojan': 'فعال‌سازی پروتکل Trojan روی WebSocket (احراز هویت SHA-224).',
    '#scp-cover': 'نمایش یک صفحه استتار خنثی در مسیر ریشه / برای مخفی ماندن مسیر پنل مدیریت.',
    '#scp-frag': 'اعمال پیشنهاد TLS Fragment و اثرانگشت Chrome uTLS روی نودهای اضافه‌شده.',
    '#scp-import': 'افزودن خودکار نودهای VLESS و Trojan تولیدشده به لیست سرورهای سایه‌بان.',
    '#scp-account-id': 'شناسه ۳۲ کاراکتری Account ID کلودفلیر از ستون کناری داشبورد Workers.',
    '#scp-api-token': 'توکن Cloudflare API با دسترسی Workers Scripts: Edit (هرگز روی سیستم ذخیره نمی‌شود).',
    '#scp-kv': 'ساخت و اتصال خودکار فضای SAYEBAN_KV برای ذخیره زنده تنظیمات داخل پنل وب.',
    '#scp-verify-btn': 'بررسی صحت Account ID و API Token پیش از استقرار.',
    '#scp-deploy-btn': 'استقرار مستقیم و تک‌کلیک پنل ابری اختصاصی سایه‌بان روی کلودفلیر.',
    '#scp-gen-btn': 'تولید کامل اسکریپت ES Module به‌صورت آفلاین و بدون نیاز به توکن.',
    '#ffm-isolated-url': 'آدرس اختصاصی SOCKS5 برای Firefox VPN — کاملاً مجزا از پورت پروکسی اصلی سایه‌بان.',
    '#ffm-copy-isolated': 'کپی سریع آدرس socks5://127.0.0.1:<port> برای استفاده در مرورگر یا برنامه‌های دیگر.',
    '#ffm-test-isolated': 'تست زنده اتصال TCP و هندشیک SOCKS5 روی پورت مجزای Firefox VPN.',
    // قابلیت‌های نسخه 4.1.0 (پنل ابری حرفه‌ای سایه‌بان پرو)
    '#scp-use-scanned-btn': 'درج خودکار بهترین IPهای تمیز از آخرین نتیجه اسکنر کلودفلیر.',
    '#scp-utls-fp': 'انتخاب اثرانگشت uTLS برای شبیه‌سازی هندشیک مرورگر در لینک‌های اشتراک.',
    '#scp-alpn': 'انتخاب ترتیب پروتکل ALPN برای اتصالات TLS (مانند http/1.1 یا h2).',
    '#scp-egress-label': 'برچسب اختیاری برای ابتدای نام نودهای تولیدشده (مثلاً لبه فرانکفورت).',
    '#scp-frag-preset': 'اعمال سریع پیش‌تنظیم‌های آماده TLS Fragment (متعادل، تهاجمی یا مخفی) برای عبور از DPI.',
    '#scp-frag-packets': 'بازه بسته‌های TLS Fragment (مثلاً tlshello یا 1-3).',
    '#scp-frag-length': 'بازه طول قطعات Fragment بر حسب بایت (مثلاً 100-200).',
    '#scp-frag-interval': 'فاصله زمانی بین ارسال قطعات Fragment بر حسب میلی‌ثانیه.',
    '#scp-health-btn': 'بررسی زنده مسیر /health روی Worker مستقرشده (تست پینگ، وضعیت KV و تعداد کاربران).',
    '#scp-push-kv-btn': 'ارسال فوری تغییرات (IPهای تمیز، ProxyIP، uTLS و Fragment) به SAYEBAN_KV بدون نیاز به Deploy مجدد.',
  });

  const MEDIUM_SELECTORS = [
    '#sidebar-killswitch', '#sidebar-gaming', '#sidebar-blackout',
    '#hero-power-btn', '[data-core-switch]', '#tooltip-mode-btn',
    '#top-search-btn', '#theme-rand-btn', '#gfw-reset-btn',
    '#set-reset-gfw', '#set-reset-factory', '#yt-direct-dpi-btn',
    '#cfg-test-offline', '[data-act="offline-test"]',
    '#cfg-check-google', '[data-act="check-google"]',
    '#cfg-npv-btn', '#gfw-update-btn', '#yt-preset-btn',
    '#free-harvest-btn', '#free-proxy-btn', '#free-health-run',
    '[data-install-sidecar]', '#vpngate-fetch-btn', '[data-imp-vg]',
    '#psi-country-btn', '#psi-rec-btn',
    '#rl-iran', '#rl-ads', '#rl-export-json', '#rl-import-json',
    '#set-check-update', '#theme-custom-save', '#auto-rule-add',
    '#top-dns-btn', '#top-ping-btn', '#top-ip-btn',
    '.radar-wrap', '.flow-graph-wrap',
    '#v3-ace-auto', '#v3-ace-scan', '#v3-verify-btn',
    '[data-v3-diag="quic"]', '#v32-bench-run', '#v32-lint-fix',
    '#v32-sync-export', '#v32-wd-push', '#v32-gist-push',
    '#v3-doc-run', '#cfg-mahsang-btn', '#ext-mahsang-btn', '#sub-mahsang-btn',
    '#cfg-wg-btn', '#cfg-syb-btn', '#cfg-ext-cores-btn',
    '#mon-toggle-power', '#cl-ff-open-modal', '#cl-riseup-quick', '#cl-ae-start', '#worker-relay-in',
    '#dash-firefox-vpn-btn', '#dash-aether-btn', '#dash-riseup-btn',
    '#ace-usage-profile', '#ace-predictive-failover', '#cfg-smart-groups', '#privacy-dashboard-btn',
    '#scp-deploy-btn', '#scp-verify-btn', '#scp-gen-btn', '#scp-proxy-ip', '#scp-clean-ips',
    '#scp-use-scanned-btn', '#scp-health-btn', '#scp-push-kv-btn', '#scp-frag-preset',
    '#ffm-test-isolated', '#ffm-copy-isolated',
  ];

  const LANDMARK_TAGS = new Set(['ASIDE', 'NAV', 'MAIN', 'HEADER', 'FOOTER', 'SECTION', 'ARTICLE', 'FORM', 'UL', 'OL', 'BODY', 'HTML']);
  const GENERIC_LANDMARK_LABELS = new Set(['main navigation', 'navigation', 'primary navigation', 'sidebar', 'main']);
  const STORAGE_KEY = 'sayeban_tooltip_mode';

  function normalizeMode(m) {
    return (m === 'medium' || m === 'off') ? m : 'full';
  }

  let tipMode = 'full';
  try { tipMode = normalizeMode(localStorage.getItem(STORAGE_KEY)); } catch {}


  let tipEl = null;
  let activeTarget = null;
  let hideTimer = null;

  function ensureTipEl() {
    if (tipEl) return tipEl;
    tipEl = document.createElement('div');
    tipEl.id = 'sb-tooltip';
    tipEl.className = 'sb-tooltip';
    tipEl.setAttribute('role', 'tooltip');
    tipEl.hidden = true;
    document.body.appendChild(tipEl);
    return tipEl;
  }

  function getLang() {
    return (document.documentElement.lang || 'fa').toLowerCase().startsWith('en') ? 'en' : 'fa';
  }

  function isMediumTarget(el) {
    if (!el || !el.matches) return false;
    for (const sel of MEDIUM_SELECTORS) {
      try { if (el.matches(sel)) return true; } catch {}
    }
    return false;
  }

  function resolveText(el) {
    if (!el || el.nodeType !== 1) return '';
    if (tipMode === 'off') return '';
    // Never show tooltips on structural landmark containers (fixes "Main navigation" unwanted tip)
    if (LANDMARK_TAGS.has(el.tagName)) return '';

    const explicit = el.getAttribute('data-tip');
    if (explicit) {
      if (tipMode === 'medium' && !isMediumTarget(el) && el.getAttribute('data-tip-level') !== 'important') return '';
      return explicit;
    }
    const nativeTitle = el.getAttribute('title');
    if (nativeTitle) {
      el.setAttribute('data-tip', nativeTitle);
      el.removeAttribute('title');
      if (tipMode === 'medium' && !isMediumTarget(el) && el.getAttribute('data-tip-level') !== 'important') return '';
      return nativeTitle;
    }
    const lang = getLang();
    const map = TIPS[lang] || TIPS.fa;
    const fallback = TIPS.fa;
    for (const [sel, txt] of Object.entries(map)) {
      if (el.matches && el.matches(sel)) {
        if (tipMode === 'medium' && !isMediumTarget(el)) return '';
        return txt;
      }
    }
    if (lang !== 'fa') {
      for (const [sel, txt] of Object.entries(fallback)) {
        if (el.matches && el.matches(sel)) {
          if (tipMode === 'medium' && !isMediumTarget(el)) return '';
          return txt;
        }
      }
    }
    // Check inner input/select/textarea inside label.check-row or label.field
    if (el.matches && (el.matches('label.check-row') || el.matches('label.field'))) {
      const ctrl = el.querySelector('input[id], select[id], textarea[id]');
      if (ctrl) {
        const innerTip = resolveText(ctrl);
        if (innerTip) return innerTip;
      }
    }
    if (tipMode === 'medium') return '';
    // Clean contextual fallback ONLY for interactive controls with meaningful aria-label or placeholder
    if (el.matches && el.matches('button, a, input, select, textarea, [role="button"], [role="tab"]')) {
      const aria = (el.getAttribute('aria-label') || '').trim();
      if (aria && aria.length > 3 && !GENERIC_LANDMARK_LABELS.has(aria.toLowerCase())) return aria;
    }
    if (el.matches && el.matches('input[placeholder], textarea[placeholder]')) {
      const ph = (el.getAttribute('placeholder') || '').trim();
      if (ph && ph.length > 3) return ph;
    }
    return '';
  }

  function positionTip(el, tip) {
    const rect = el.getBoundingClientRect();
    tip.hidden = false;
    tip.style.left = '0px';
    tip.style.top = '0px';
    const tw = tip.offsetWidth;
    const th = tip.offsetHeight;
    const pad = 10;
    let top = rect.top - th - 8;
    if (top < pad) top = rect.bottom + 8;
    let left = rect.left + (rect.width - tw) / 2;
    if (left < pad) left = pad;
    if (left + tw > window.innerWidth - pad) left = window.innerWidth - tw - pad;
    if (top + th > window.innerHeight - pad) top = window.innerHeight - th - pad;
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
    tip.classList.add('is-visible');
  }

  function showFor(el) {
    if (tipMode === 'off') return;
    const text = resolveText(el);
    if (!text) return;
    clearTimeout(hideTimer);
    activeTarget = el;
    const tip = ensureTipEl();
    tip.textContent = text;
    positionTip(el, tip);
  }

  function hideTip() {
    if (!tipEl) return;
    tipEl.classList.remove('is-visible');
    hideTimer = setTimeout(() => {
      if (tipEl && !tipEl.classList.contains('is-visible')) tipEl.hidden = true;
    }, 120);
    activeTarget = null;
  }

  function getMode() { return tipMode; }
  function setMode(mode) {
    tipMode = normalizeMode(mode);
    try { localStorage.setItem(STORAGE_KEY, tipMode); } catch {}
    document.documentElement.setAttribute('data-tooltip-mode', tipMode);
    if (tipMode === 'off') hideTip();
    return tipMode;
  }
  function cycleMode() {
    const order = ['full', 'medium', 'off'];
    return setMode(order[(order.indexOf(tipMode) + 1) % order.length]);
  }
  document.documentElement.setAttribute('data-tooltip-mode', tipMode);

  function findTipHost(node) {
    let cur = node;
    let depth = 0;
    while (cur && cur.nodeType === 1 && depth < 5) {
      if (LANDMARK_TAGS.has(cur.tagName)) break;
      if (resolveText(cur)) return cur;
      cur = cur.parentElement;
      depth += 1;
    }
    return null;
  }

  document.addEventListener('mouseover', (e) => {
    if (tipMode === 'off') { hideTip(); return; }
    const host = findTipHost(e.target);
    if (host && host !== activeTarget) showFor(host);
    else if (!host && activeTarget) hideTip();
  }, true);

  document.addEventListener('focusin', (e) => {
    if (tipMode === 'off') return;
    const host = findTipHost(e.target);
    if (host) showFor(host);
  }, true);

  document.addEventListener('mouseout', (e) => {
    if (!activeTarget) return;
    if (e.relatedTarget && activeTarget.contains(e.relatedTarget)) return;
    hideTip();
  }, true);

  document.addEventListener('focusout', hideTip, true);
  window.addEventListener('scroll', hideTip, true);
  window.addEventListener('resize', hideTip);

  window.SayebanTooltips = { TIPS, showFor, hideTip, getMode, setMode, cycleMode };
})();
