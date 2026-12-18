# Sayeban | سایه‌بان

کلاینت حرفه‌ای و چندموتوره پروکسی/VPN و ابزار مهندسی عبور از فیلترینگ با رابط کاربری فارسی (RTL) و انگلیسی، مناسب ویندوز، لینوکس، مک و وب/موبایل (PWA).

---

## هسته‌های سه‌گانه داخلی (Multi-Core Engine)

می‌توانید در داشبورد یا بخش **تنظیمات ← هسته اتصال** با یک کلیک بین ۳ هسته جابه‌جا شوید و هسته‌های اختیاری را مستقیماً از داخل برنامه دانلود و نصب کنید:

- **sing-box (پیش‌فرض):** پشتیبانی کامل از تونل **TUN**، پروتکل‌های **VLESS / VMess / Trojan / Shadowsocks / Hysteria2 / TUIC / WireGuard / AnyTLS**، **WARP / Warp-in-Warp** و بهینه‌سازی‌های **PattNG**.
- **Xray-core (XTLS):** سازگاری کامل با لینک‌های Xray، **xHTTP / SplitHTTP**، **Reality Vision**، **TLS Fragment (dialerProxy)** و **Native Balancers** (توزیع بار بومی).
- **Mihomo (Clash Meta):** خروجی YAML استاندارد کلش، گروه **load-balance** واقعی (`consistent-hashing` / `round-robin`)، سازگاری با API کلش برای مانیتور زنده و پشتیبانی از `dialer-proxy`.

> تغییر هسته، مسیرها و تنظیمات هنگام اتصال به‌صورت هوشمند و با حفظ پروکسی سیستم انجام می‌شود تا ارتباط قطع نشود.

---

## حالت‌های اتصال (Connection Modes)

1. **تونل کامل (TUN):** تمام ترافیک سیستم (مرورگر، ترمینال، بازی‌ها و برنامه‌هایی که از پروکسی سیستم پیروی نمی‌کنند) از تونل عبور می‌کند. روی ویندوز نیاز به اجرای برنامه با دسترسی مدیر دارد (`Run-Sayeban-Admin-TUN.bat`).
2. **پروکسی سیستم (System Proxy):** تنظیم خودکار پروکسی سیستم‌عامل (در ویندوز WinINET و متغیرهای `HTTP_PROXY` / `HTTPS_PROXY` / `ALL_PROXY` برای CMD/PowerShell/Git/Python؛ در مک `networksetup`؛ در لینوکس `gsettings`) همراه با بازگردانی خودکار هنگام قطع اتصال یا کرش.
3. **پروکسی محلی (Local / LAN Proxy):** ارائه پورت HTTP/SOCKS5 روی `127.0.0.1:2080` یا تمام شبکه محلی (LAN) برای مرورگر، گوشی، تلویزیون یا کنسول.

---

## حالت‌های مسیریابی (Routing Modes)

- **هوشمند (Smart):** بایپس خودکار سایت‌های ایرانی، مسدودسازی تبلیغات (AdBlock)، پشتیبانی از لیست دامنه‌ها/IPهای مستقیم، پروکسی و مسدود و قوانین مخصوص هر برنامه.
- **جهانی (Global):** عبور تمام ترافیک از سرور فعال (مناسب همراه با Kill Switch).
- **مستقیم (Direct):** ارسال مستقیم تمام ترافیک بدون عبور از تونل (مناسب تست سریع).
- **حالت قطعی اینترنت (Blackout Mode):** اولویت‌دهی به پیام‌رسان‌ها و سرویس‌های ضروری و مسدودسازی دامنه‌های پرمصرف/ردیاب.
- **مسیریابی هوشمند جریان (Flow-Aware Routing):** جداسازی ترافیک تعاملی (چت، تماس، SSH) از ترافیک سنگین (ویدیو و دانلود).
- **توزیع بار چندسروره (Load Balancer):** پخش ترافیک بین چند سرور سالم با الگوریتم **کمترین پینگ (Least Ping)** یا **چرخشی (Round Robin)**.

---

## ابزارهای رایگان و عبور از سانسور بدون نیاز به سرور خریداری‌شده

- **بازکننده مستقیم بدون VPN (GreenTunnel / GoodbyeDPI / gfw_resist_tls_proxy):** پروکسی محلی مبتنی بر **DoH** (`1.1.1.1` / `8.8.8.8` / `9.9.9.9`) با تکه‌تکه‌کردن بسته‌های اولیه `TLS ClientHello` و هدرهای HTTP در سه سطح: **متعادل**، **تهاجمی** و **۱ بایتی (Ultra Split)**.
- **اتصال جادویی رایگان (Magic Free Connect) و Autopilot:** جستجو و تست خودکار سرورهای رایگان، راه‌اندازی WARP و فعال‌سازی پله‌ای مکانیزم‌های ضدسانسور هنگام اختلال.
- **WARP، Warp-in-Warp و WARP معکوس (Reverse Chain):**
  - ثبت خودکار اکانت رایگان **Cloudflare WARP / WARP+** و اسکن Endpoint تمیز.
  - امکان قرار دادن **WARP / WARP+ روی کانفیگ شخصی شما** (`دستگاه ← کانفیگ شخصی ← WARP ← اینترنت`) همراه با محافظت خودکار در برابر حلقه (Cycle Guard).
  - خروجی سازگار با **AmneziaWG** (`awg://` و فایل `.conf`).
- **ابزارهای جانبی (Sidecars) با دانلود داخلی:** **Tor** (همراه با پل‌های آماده Snowflake / WebRTC TURN)، **Psiphon**، **DNSTT** (تانل DNS)، **I2P** و **ICMP Ping Tunnel**.
- **بستر ابری رایگان (Free Serverless Hub):** تولید آماده کد و راهنمای قدم‌به‌قدم فارسی و انگلیسی برای **Cloudflare Workers**، **Deno Deploy** و **HuggingFace Spaces**.
- **دورزدن اختلال اشتراک‌ها:** آینه‌های **Dead-Drop (DNS TXT)**، **Telegram Bot Dead-Drop**، **Offline Emergency Drop (HTML + WAV صوتی FSK)**، **Steganography (مخفی‌سازی در PNG)** و **P2P Share**.
- **پشتیبانی کامل از PattNG:**
  - شناسایی و اعمال خودکار پارامترهای `fp=unsafe`، `cs=...` (Cipher Suites)، `fm=...` (FinalMask JSON / Fragment) و `ech=...` در لینک‌های اشتراک.
  - ویرایش مستقیم این موارد در تب‌های **امنیت و TLS / Reality** و **زنجیره و ضدسانسور** ویرایشگر کانفیگ.

---

## آزمایشگاه مهندسی و عملیات پیشرفته (Diagnostics ← Pro Lab)

### ۱. آزمایشگاه شبکه و کشف فیلترینگ (Forensics)
- **ممیز نشت واقعی (DNS / WebRTC / IPv6):** تست هم‌زمان DNS تونل، ریسک IPv6 و کاندیدهای واقعی WebRTC مرورگر.
- **تحلیل‌گر نوع سانسور (Active DPI Lab):** مقایسه DNS سیستم با DoH، تشخیص **DNS Poisoning**، **RST Injection**، **فیلتر SNI** و **Throttling**.
- **اسکنر رنج IP و CDN Sweep سفارشی (CIDR):** اسکن هم‌زمان رنج دلخواه (مثلاً `104.16.132.0/24`) با تست **TLS 1.3**، درصد **Packet Loss**، **Jitter** و جایگزینی خودکار بهترین IP روی سرور انتخابی.
- **مانیتور زنده Jitter و پایداری:** رسم نمودار لحظه‌ای تأخیر، Jitter و افت بسته (ویژه ترید، بازی و SSH).

### ۲. مسیریابی حرفه‌ای و بازرسی هسته (Engineering)
- **توزیع بار چندسروره (Load Balancer)** روی هسته‌های sing-box، Xray و Mihomo.
- **زنجیره‌سازی چندلایه بصری (N-Hop Chain Builder):** چیدمان دلخواه چند گام (`ورود ← میانی ← خروج`) با بررسی جلوگیری از حلقه.
- **دیباگر زنده مسیریابی (Route Tracer):** نشان می‌دهد یک دامنه، IP یا برنامه دقیقاً با کدام قانون از کدام مسیر خارج می‌شود.
- **بازرس کانفیگ نهایی:** نمایش و کپی دقیق خروجی **JSON (sing-box / Xray)** و **YAML (Mihomo)**.

### ۳. عملیات سرور، امنیت و اتوماسیون (Ops)
- **نصب خودکار سرور شخصی روی VPS (1-Click Script):** تولید اسکریپت آماده Ubuntu/Debian برای **VLESS Reality**، **VLESS XHTTP**، **Hysteria2** و **TUIC v5**.
- **سازنده تانل دوطرفه ایران ↔ خارج (Relay Generator):** تولید آماده پیکربندی **GOST Reverse TLS**، **Rathole**، **iptables NAT** و **sing-box Direct Relay**.
- **گیت‌وی شبکه محلی و دستگاه‌های متصل (LAN Monitor):** نمایش جدول IP/MAC و اتصالات فعال دستگاه‌های خانه و امکان مسدودسازی/آزادسازی لحظه‌ای هر IP.
- **گاوصندوق رمزنگاری‌شده (AES-256-GCM Vault):** قفل و رمزنگاری لیست سرورها، اشتراک‌ها و قوانین با رمز عبور (`scrypt`).
- **دکمه اضطراری (Panic Mode — میانبر `Ctrl+Shift+X`):** قطع آنی تمام تونل‌ها و ابزارهای جانبی، پاک‌سازی پروکسی سیستم و تخلیه فوری لاگ‌ها.
- **WebHook اتوماسیون:** ارسال اعلان رویدادها به سرویس خارجی (با مسدودسازی خودکار آدرس‌های شبکه داخلی/لوپ‌بک).

---

## ابزار خط فرمان (CLI)

برای کنترل و اتوماسیون سایه‌بان از ترمینال یا اسکریپت‌ها:

```bash
node scripts/sayeban-cli.mjs status
node scripts/sayeban-cli.mjs connect
node scripts/sayeban-cli.mjs disconnect
node scripts/sayeban-cli.mjs select auto
node scripts/sayeban-cli.mjs trace openai.com chrome.exe
node scripts/sayeban-cli.mjs leak-test
node scripts/sayeban-cli.mjs config mihomo
node scripts/sayeban-cli.mjs panic
```

---

## شخصی‌سازی ظاهر، پرچم‌ها و موبایل (PWA)

- **۵ پوسته آماده + رنگ دلخواه:** شامل `midnight-teal`، `obsidian-violet`، `emerald-cyber`، `amber-carbon` و تم روشن `daylight-crisp`، به‌همراه تنظیم گردی گوشه‌ها، اندازه فونت و دکمه تغییر سریع تم روشن/تیره.
- **پوشش کامل پرچم کشورها:** تشخیص بیش از ۲۵۰ کشور، شهر و اصطلاح دیتاسنتر (فارسی/انگلیسی)، ایموجی پرچم و پسوند دامنه.
- **پورتال موبایل و PWA:** قابل نصب روی گوشی از مسیر `/mobile` با اشتراک اشتراک/کانفیگ سازگار با اپ‌های موبایل.

---

## ساخت نسخه ویندوز (به‌صورت یک‌کلیک یا خودکار)

فایل `build-windows.bat` در ریشه پروژه ارتقا داده شده و فقط با دوبار کلیک نسخه قابل‌حمل ویندوز همراه با **فایل ZIP** و میانبر اجرای مدیر (`Run-Sayeban-Admin-TUN.bat`) را می‌سازد:

- **تشخیص خودکار پروکسی محلی** (`2080`، `10809`، `10808`، `7890`، `7897`) برای دانلود بدون مشکل هسته‌ها.
- **بررسی نسخه Node.js (حداقل نسخه ۱۸)** پیش از شروع.
- **منوی تعاملی ۳ حالته:**
  1. نسخه استاندارد (`sing-box + wintun + Tor + Geo rules + ZIP`)
  2. نسخه کامل سه‌هسته‌ای (`sing-box + Xray-core + Mihomo + ZIP`)
  3. بازسازی تمیز (`Clean rebuild`)

### اجرا با پارامتر (مناسب اسکریپت یا CI)
```bat
build-windows.bat /auto
build-windows.bat /auto /all-cores /zip
build-windows.bat /auto /proxy=10809 /clean
```

---

## اجرا در حالت توسعه و تست‌ها

```bash
npm install
npm run web        # اجرای نسخه وب روی http://127.0.0.1:3000
npm start          # اجرای نسخه وب/سرور محلی
npm run desktop    # اجرای نسخه دسکتاپ (Electron)
npm test           # اجرای مجموعه کامل تست‌های خودکار
```

## ساختار پروژه

- `src/server.js` — REST API و استریم زنده (SSE)
- `src/engine.js` — مدیریت هسته‌های `sing-box`، `Xray-core` و `Mihomo`
- `src/config.js` / `src/xray-config.js` / `src/mihomo-config.js` — تولیدکننده‌های پیکربندی هر سه هسته
- `src/dpi-unblocker.js` — بازکننده مستقیم بدون VPN (تکه‌تکه‌کردن TLS/HTTP + DoH)
- `src/forensics.js` — اسکنر CIDR، آزمایشگاه DPI، تست نشت و خلاصه Jitter
- `src/ops-tools.js` — ردیاب مسیر، نصب VPS، تانل رله، مانیتور LAN، گاوصندوق رمزنگاری‌شده و WebHook
- `public/pro-lab.js` — رابط گرافیکی آزمایشگاه مهندسی و عملیات پیشرفته
- `scripts/sayeban-cli.mjs` — ابزار خط فرمان اتوماسیون
- `build-windows.bat` — اسکریپت هوشمند ساخت یک‌کلیک نسخه ویندوز + ZIP

## مجوز

کد برنامه تحت **GPL-3.0-or-later** منتشر شده است. جزئیات مجوزهای شخص ثالث در `THIRD_PARTY_NOTICES.md` قرار دارد.
