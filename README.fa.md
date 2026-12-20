<div dir="rtl" align="right">

<div align="center">

<img src="docs/assets/hero-banner.jpg" alt="سایه‌بان — پلتفرم هوشمند مدیریت اتصال و تحلیل شبکه" width="100%" />

# سایه‌بان · Sayeban

**پلتفرم هوشمند مدیریت اتصال، تحلیل شبکه و تشخیص اختلال (ACE)**

کلاینت حرفه‌ای و چندموتوره پروکسی/VPN با ۵ هسته انتخابی، آزمایشگاه تشخیص سانسور، ۲۰ پوسته گرافیکی کاملاً متفاوت و رابط کاربری دوزبانه فارسی (RTL) و انگلیسی برای ویندوز، لینوکس، مک و وب/موبایل (PWA).

[**فارسی (Persian)**](README.fa.md) · [**English**](README.md) · [**تاریخچه تغییرات**](CHANGELOG.md) · [**مشارکت**](CONTRIBUTING.md) · [**امنیت**](SECURITY.md) · [**راهنمای گیت‌هاب**](docs/GITHUB_DISCOVERABILITY.md)

![Version](https://img.shields.io/badge/version-3.3.0-2dd4bf?style=flat-square&labelColor=0f172a)
![Node](https://img.shields.io/badge/node-%E2%89%A518-22d3ee?style=flat-square&labelColor=0f172a)
![Engines](https://img.shields.io/badge/cores-5%20engines-818cf8?style=flat-square&labelColor=0f172a)
![Themes](https://img.shields.io/badge/themes-20%20presets%20%2B%20random-f472b6?style=flat-square&labelColor=0f172a)
![Tests](https://img.shields.io/badge/tests-141%20passing-10b981?style=flat-square&labelColor=0f172a)
![License](https://img.shields.io/badge/license-GPL--3.0--or--later-64748b?style=flat-square&labelColor=0f172a)

</div>

---

## فهرست مطالب

- [معرفی کلی](#معرفی-کلی)
- [تغییرات کلیدی نسخه ۳.۱](#تغییرات-کلیدی-نسخه-۳۱)
- [هسته هوشمند ACE](#هسته-هوشمند-ace)
- [ماتریس ۵ هسته اتصال](#ماتریس-۵-هسته-اتصال)
- [حالت‌های اتصال و مسیریابی](#حالت‌های-اتصال-و-مسیریابی)
- [دسترسی رایگان، ابزارهای جانبی و ضدسانسور](#دسترسی-رایگان-ابزارهای-جانبی-و-ضدسانسور)
- [آزمایشگاه تشخیص، Pro Lab و Network Doctor](#آزمایشگاه-تشخیص-pro-lab-و-network-doctor)
- [۲۰ تم معماری، جست‌وجوی سراسری و تجربه کاربری](#۲۰-تم-معماری-جست‌وجوی-سراسری-و-تجربه-کاربری)
- [امنیت و حریم خصوصی](#امنیت-و-حریم-خصوصی)
- [شروع سریع](#شروع-سریع)
- [ابزار خط فرمان (CLI)](#ابزار-خط-فرمان-cli)
- [ساخت نسخه ویندوز و بسته‌بندی](#ساخت-نسخه-ویندوز-و-بسته‌بندی)
- [ساختار پروژه](#ساختار-پروژه)
- [تست‌های خودکار](#تست‌های-خودکار)
- [نقشه راه (Roadmap)](#نقشه-راه-roadmap)
- [مجوز انتشار](#مجوز-انتشار)

---

## معرفی کلی

<img src="docs/assets/dashboard-showcase.jpg" alt="نمای مفهومی داشبورد سایه‌بان" width="100%" />

**سایه‌بان** فقط یک مدیر ساده کانفیگ پروکسی نیست. به‌جای اینکه فرض کند یک روش اتصال همیشه جواب می‌دهد، سایه‌بان ابتدا **وضعیت واقعی شبکه را تحلیل می‌کند**، نوع اختلال را تشخیص می‌دهد، از بین **۵ هسته انتخابی** بهترین مسیر را برمی‌گزیند، پس از اتصال **عبور واقعی دیتا** را تأیید می‌کند و وضعیت واقعی هر ابزار را بدون پنهان‌کاری نمایش می‌دهد.

### اصول اصلی طراحی

- **تصمیم بر اساس شواهد واقعی:** پس از برقراری اتصال، عبور واقعی ترافیک از پروکسی تست می‌شود تا مشکل «وصل است ولی دیتایی رد و بدل نمی‌شود» بلافاصله شناسایی شود.
- **صداقت در وضعیت ابزارها:** هر استراتژی وضعیت دقیق خودش را نشان می‌دهد (`available`، `requires_install`، `requires_infra`، `requires_config`، `blocked`، `unavailable`، `unsupported`). ابزار نصب‌نشده یا پل غیرقابل‌دسترس هرگز به‌صورت کاذب «متصل» نمایش داده نمی‌شود.
- **تغییر بدون قطعی:** سوییچ بین هسته‌ها، قوانین و پروفایل‌ها هنگام اتصال با حفظ تنظیمات پروکسی سیستم انجام می‌شود.
- **دوزبانه واقعی (فارسی RTL و انگلیسی LTR):** رابط کاربری، راهنمای شناور سه‌حالته (`کامل` / `متوسط` / `غیرفعال`)، گزارش‌های عیب‌یابی و تاریخچه تغییرات در هر دو زبان.
- **امنیت داخلی:** محافظت SSRF/DNS-Rebinding، اعتبارسنجی Origin، احراز هویت کوکی Tor، صندوقچه رمزنگاری‌شده AES-256-GCM و حذف خودکار اطلاعات حساس از خروجی‌های گزارش خطا.

---

## تغییرات کلیدی نسخه ۳.۳

- **توکن امنیتی موقت Electron (`SAYEBAN_API_TOKEN`)**: تولید خودکار در هر اجرا و تزریق ایمن هدر `Authorization: Bearer` فقط برای آدرس لوکال `127.0.0.1:<port>`.
- **نظارت کامل `ProcessSupervisor`**: انتقال تمام سرویس‌های جانبی (`OpenVPN`، `Psiphon`، `DNSTT`، `I2P`، `ICMP`، `Relay`) و `SSH` به ناظر مرکزی پردازش‌ها.
- **تست اختیاری سرعت واقعی در ACE (`probeThroughputMbps`)**: محاسبه پهنای باند واقعی با سقف ۵۱۲ کیلوبایت پس از هدر HTTP بدون عددسازی از `generate_204`.
- **ماسک‌کردن اسرار نودها**: پشتیبانی از `GET /api/state?masked=1` و `securityLock.maskSensitive` به همراه مسیر اختصاصی `GET /api/nodes/:id/secrets`.
- **کاهش چشم‌گیر حجم خروجی ویندوز**: حذف کپی تکراری `bin/`، حذف فایل‌های زبان اضافی Chromium (نگه‌داری فقط `en-US.pak` و `fa.pak`)، حذف فایل‌های غیرلازم از بسته و افزودن گزینه `SAYEBAN_LIGHT_BUNDLE=1`.

## تغییرات کلیدی نسخه ۳.۲

| بخش | قابلیت‌های جدید و بهبودها |
| --- | --- |
| **مقاوم‌سازی DNS بوت‌استرپ** | مسیریابی صریح `dns-bootstrap` / `default-nameserver` / `proxy-server-nameserver` در `sing-box`، `Xray` و `Mihomo` برای حذف حلقه‌های DNS هنگام اتصال اولیه. |
| **ارتقای System Tray ویندوز** | سوییچ سریع بین ۵ هسته، اجرای AutoPilot هوشمند، بررسی و نمایش وضعیت ۴۰۳ گوگل/جمینای، کلید Kill Switch و حالت بازی مستقیماً از نوار وظیفه. |
| **بنچمارک ۵ هسته** | مقایسه یک‌کلیکه سازگاری پروتکل و تأخیر واقعی TCP/TLS روی یک سرور بین تمام هسته‌ها (با نمایش صادقانه وضعیت نصب). |
| **تحلیل‌گر تداخل قوانین** | شناسایی تضادهای مستقیم/پروکسی/مسدود، سایه‌افکنی زیردامنه‌ها، تکراری‌ها و قوانین متناقض برنامه‌ها همراه با دکمه اصلاح خودکار. |
| **پروفایل اختصاصی هر سایت و تست QUIC** | استثنا و DNS اختصاصی برای هر دامنه در همه هسته‌ها، به همراه تست واقعی `UDP/443 (QUIC / HTTP3)`. |
| **همگام‌سازی ابری رمزنگاری‌شده** | رمزنگاری محلی (`AES-256-GCM + scrypt`) برای ذخیره و بازیابی از طریق فایل، WebDAV یا GitHub Gist خصوصی. |
| **پایپ‌لاین انتشار چندسیستمی و کیت گیت‌هاب** | ساخت خودکار برای Windows، Linux و macOS (`arm64` و `x64`) با فایل `SHA256SUMS.txt`، قالب‌های Issue/PR، `CONTRIBUTING.md`، `SECURITY.md` و `docs/GITHUB_DISCOVERABILITY.md`. |

فهرست کامل تغییرات تمام نسخه‌ها در [CHANGELOG.md](CHANGELOG.md) ثبت شده است.

---

## هسته هوشمند ACE

<img src="docs/assets/ace-architecture.jpg" alt="معماری هسته هوشمند ACE در سایه‌بان" width="100%" />

**ACE (Adaptive Connectivity Engine)** از نسخه `۳.۰` فرآیند اتصال را به یک چرخه هوشمند و خودتنظیم تبدیل کرده است:

<div dir="ltr">

```mermaid
flowchart LR
    A["1. Fingerprint<br/>ISP / ASN / IPv6 / DNS"] --> B["2. Detect<br/>14 Interference Classes"]
    B --> C["3. Rank & Learn<br/>EWMA + Thompson Sampling"]
    C --> D["4. Connect<br/>Engine + Strategy"]
    D --> E["5. Verify<br/>Real Outbound Traffic"]
    E -->|Healthy| F["Record Success<br/>& Monitor"]
    E -->|Failed| G["Failover & Escalate<br/>Next Viable Strategy"]
    G --> D
    F --> C
```

</div>

| ماژول | مسیر فایل | نقش در چرخه هوشمند |
| --- | --- | --- |
| **انگشت‌نگاری شبکه** | `src/intelligence/network-fingerprint.js` | ثبت مشخصات محیط شبکه، تأخیر DNS و شناسه پروفایل شبکه فعلی. |
| **تشخیص‌دهنده اختلال** | `src/intelligence/censorship-detector.js` | طبقه‌بندی چندشاهد در **۱۴ دسته محدودیت** (مسمومیت DNS، تزریق RST، فیلتر SNI، افت سرعت، انسداد QUIC و غیره). |
| **موتور یادگیری** | `src/intelligence/learning-engine.js` | امتیازدهی تطبیقی با الگوریتم **EWMA** و **Thompson Sampling** برای یادگیری عملکرد واقعی هر روش در طول زمان. |
| **حالت AutoPilot** | `src/intelligence/ace-engine.js` | اجرای خودکار مراحل اسکن ← رتبه‌بندی ← اتصال ← تأیید واقعی دیتا ← جابه‌جایی خودکار هنگام شکست. |
| **تاریخچه شبکه** | `src/intelligence/network-history.js` | ذخیره روند اتصالات، خطاها و تأخیرها برای تحلیل دقیق‌تر. |
| **پزشک شبکه (Network Doctor)** | `src/intelligence/network-doctor.js` | گزارش عیب‌یابی مبتنی بر شواهد همراه با علت دقیق خطا و پیشنهاد اقدام بعدی. |

---

## ماتریس ۵ هسته اتصال

از داشبورد یا مسیر **تنظیمات ← هسته و شبکه** می‌توانید با یک کلیک بین **۵ هسته** جابه‌جا شوید. مدیریت باینری‌ها توسط **Engine Manager** (`src/core/engine-manager.js`) و ناظر مرکزی پردازش‌ها (**Process Supervisor**) انجام می‌شود:

| هسته | وضعیت | پروتکل‌ها و ویژگی‌های کلیدی | تولیدکننده پیکربندی |
| --- | :---: | --- | --- |
| **sing-box** | پیش‌فرض | تونل کامل **TUN**، پشتیبانی از VLESS، VMess، Trojan، Shadowsocks، Hysteria2، TUIC، WireGuard، AnyTLS، WARP / Warp-in-Warp و پارامترهای PattNG | `src/config.js` |
| **Xray-core (XTLS)** | اختیاری | سازگاری کامل با لینک‌های Xray، **xHTTP / SplitHTTP**، **Reality Vision**، **TLS Fragment (`dialerProxy`)** و Native Balancers | `src/xray-config.js` |
| **Mihomo (Clash Meta)** | اختیاری | خروجی YAML استاندارد کلش، توزیع بار واقعی (`consistent-hashing` / `round-robin`)، سازگاری با API کلش و `dialer-proxy` | `src/mihomo-config.js` |
| **Hysteria2 (مستقل)** | اختیاری | موتور اختصاصی QUIC/UDP با کنترل ازدحام مناسب خطوط پرنویز یا دارای محدودیت | `src/v22-suite.js` |
| **GoST v3** | اختیاری | تانل چندپروتکلی، رله معکوس TLS و زنجیره‌سازی انعطاف‌پذیر | `src/v22-suite.js` |

> **تست سرور بدون اتصال به VPN:** مشابه v2rayN می‌توانید تأخیر TCP/TLS و تست واقعی با هسته موقت ایزوله را بدون قطع کردن اتصال فعلی اجرا کنید.

---

## حالت‌های اتصال و مسیریابی

### حالت‌های اتصال

1. **تونل کامل (TUN):** هدایت تمام ترافیک سیستم (مرورگر، ترمینال، بازی‌ها و نرم‌افزارهای بدون پشتیبانی پروکسی). روی ویندوز نیازمند اجرای برنامه با دسترسی مدیر (`Run-Sayeban-Admin-TUN.bat`) است.
2. **پروکسی سیستم (System Proxy):** تنظیم خودکار پروکسی سیستم‌عامل (`WinINET` و متغیرهای ترمینال در ویندوز؛ `networksetup` در مک؛ `gsettings` در لینوکس) همراه با بازگردانی خودکار پس از قطع اتصال یا کرش.
3. **پروکسی محلی / شبکه خانگی (Local / LAN Proxy):** ارائه پورت HTTP و SOCKS5 روی `127.0.0.1:2080` یا کل شبکه محلی برای گوشی، تلویزیون و کنسول.

### حالت‌های مسیریابی

- **هوشمند (Smart):** بایپس خودکار سایت‌های ایرانی، مسدودسازی تبلیغات (AdBlock) و اعمال قوانین دلخواه دامنه/IP/برنامه.
- **جهانی (Global):** عبور تمام ترافیک از سرور فعال (ایده‌آل همراه با **Kill Switch**).
- **مستقیم (Direct):** عبور بدون تونل برای تست سریع شبکه خام.
- **حالت قطعی اینترنت (Blackout Mode):** اولویت‌دهی به پیام‌رسان‌ها و سرویس‌های ضروری و مهار دامنه‌های پرمصرف.
- **مسیریابی هوشمند جریان (Flow-Aware):** تفکیک ترافیک تعاملی (چت، تماس، SSH) از ترافیک سنگین (ویدیو و دانلود).
- **توزیع بار چندسروره (Load Balancer):** پخش ترافیک روی چند سرور سالم با روش **کمترین پینگ** یا **چرخشی (Round Robin)**.
- **GFW Updater داخلی:** به‌روزرسانی یک‌کلیکه فهرست دامنه‌های ایران، GFWList و مسدودسازی تبلیغات با آینه‌های jsDelivr (با امکان بازنشانی سریع در صورت تداخل).

---

## دسترسی رایگان، ابزارهای جانبی و ضدسانسور

تمامی ابزارها دارای بررسی واقعی وضعیت نصب و دسترس‌پذیری در `src/strategies/registry.js` هستند:

- **بازکننده مستقیم بدون VPN (Anti-DPI):** پروکسی محلی مبتنی بر **DoH** (`1.1.1.1` / `8.8.8.8` / `9.9.9.9`) با تکه‌تکه‌کردن بسته‌های `TLS ClientHello` و هدرهای HTTP در سه سطح `متعادل`، `تهاجمی` و `۱ بایتی`، به‌همراه **پروفایل بهینه یوتیوب و گوگل** با پاک‌سازی قوانین متداخل قبلی.
- **Cloudflare WARP / WARP+ و زنجیره معکوس:** ثبت اکانت رایگان، اسکنر Endpoint تمیز، **Warp-in-Warp**، **زنجیره معکوس** (`دستگاه ← کانفیگ شخصی ← WARP ← اینترنت`) با محافظت جلوگیری از حلقه و خروجی **AmneziaWG** (`awg://` و `.conf`).
- **ابزارهای جانبی (Sidecars):** **Tor** (ایمن‌شده با `CookieAuthentication 1` و بررسی فوری باینری `obfs4proxy`/`snowflake-client` هنگام انتخاب Bridge)، **Psiphon** (مودال انتخاب کشور با جست‌وجو، وضعیت نصب و اصلاح `ClientPlatform`)، **DNSTT**، **I2P** و **ICMP Ping Tunnel**.
- **VPNGate و کشف منابع رایگان:** دریافت لیست با آینه و کش محلی، درون‌ریزی ایمن فایل `.ovpn` به لیست سرورها و کشف پروکسی‌های رایگان SOCKS5/HTTP همراه با پایش سلامت.
- **بستر ابری رایگان (Free Serverless Hub):** قالب آماده و راهنمای قدم‌به‌قدم فارسی و انگلیسی برای **Cloudflare Workers**، **Deno Deploy** و **HuggingFace Spaces**.
- **دورزدن اختلال اشتراک‌ها:** Dead-Drop (DNS TXT)، ربات تلگرام، بسته اضطراری آفلاین (HTML + صوت WAV FSK)، استگانوگرافی PNG و اشتراک P2P.
- **پشتیبانی PattNG و NapsternetV:** شناسایی و ویرایش مستقیم `fp=unsafe`، `cs=...`، `fm=...` و `ech=...` به‌علاوه درون‌ریزی و تبدیل `.npv` / `.npvt` / `.npvs`.
- **افزودن خودکار با `Ctrl+V`:** با زدن `Ctrl+V` در هر جای برنامه، لینک پروکسی، اشتراک یا Base64 به‌صورت هوشمند شناسایی و اضافه می‌شود.

---

## آزمایشگاه تشخیص، Pro Lab و Network Doctor

<img src="docs/assets/security-lab.jpg" alt="گاوصندوق امنیتی و آزمایشگاه تشخیص DPI سایه‌بان" width="100%" />

### آزمایشگاه شبکه و کشف اختلال
- **بررسی خطای ۴۰۳ گوگل / جمینای / هوش مصنوعی:** تست واقعی دسترسی به Google، Gemini، OpenAI، Claude و YouTube پیش از انتخاب سرور.
- **ممیز نشت واقعی:** تست هم‌زمان نشت DNS، ریسک IPv6 و کاندیدهای واقعی WebRTC مرورگر.
- **آزمایشگاه Active DPI:** مقایسه DNS سیستم با DoH جهت تشخیص مسمومیت DNS، تزریق RST، فیلتر SNI و افت سرعت عمدی.
- **اسکنر رنج IP و CDN Sweep (CIDR):** اسکن هم‌زمان رنج دلخواه با تست TLS 1.3، درصد افت بسته، Jitter و جایگزینی آنی بهترین IP.
- **نمودار زنده Jitter و جریان ترافیک:** نمایش واقعی پایداری، نمودار مصرف لحظه‌ای و رادار اتصالات فعال.
- **جعبه سیاه شبکه (Network Black Box):** ثبت رخدادهای فنی با حذف خودکار اطلاعات حساس برای خروجی و عیب‌یابی.

### مهندسی و عملیات سرور
- **سازنده زنجیره چندلایه (N-Hop Chain Builder):** چیدمان بصری `ورود ← میانی ← خروج` با بررسی عدم ایجاد حلقه.
- **ردیاب مسیر (Route Tracer):** نمایش دقیق قانون و خروجی منطبق با هر دامنه، IP یا برنامه.
- **بازرس کانفیگ نهایی:** مشاهده و کپی خروجی واقعی **JSON (sing-box / Xray)** و **YAML (Mihomo)**.
- **اسکریپت نصب VPS و سازنده رله ایران ↔ خارج:** تولید خودکار اسکریپت‌های VLESS Reality، VLESS XHTTP، Hysteria2، TUIC v5 و تانل‌های GOST Reverse TLS، Rathole، iptables NAT و sing-box Direct Relay.
- **مانیتور شبکه خانگی (LAN) و WebHook:** نمایش دستگاه‌های متصل (IP/MAC)، مسدود/آزادسازی لحظه‌ای و ارسال اعلان رویدادها.
- **گزارش مصرف و اتوماسیون پروفایل‌ها:** تفکیک حجم مصرف روزانه/ماهانه بر اساس سرور، کشور و برنامه، به‌همراه اعمال خودکار تم/حالت بازی بر اساس ساعت یا شبکه Wi-Fi.

---

## ۲۰ تم معماری، جست‌وجوی سراسری و تجربه کاربری

<img src="docs/assets/themes-showcase.jpg" alt="نمایش ۲۰ تم معماری متفاوت سایه‌بان" width="100%" />

- **۲۰ تم کاملاً متفاوت:** تفاوت فقط در رنگ‌بندی نیست؛ ساختار کارت‌ها، لبه‌ها، افکت شیشه‌ای، شبکه پس‌زمینه و حس بصری برنامه تغییر می‌کند:
  `midnight-teal`، `obsidian-violet`، `emerald-cyber`، `amber-carbon`، `daylight-crisp`، `aero-glass`، `paper-editorial`، `bento-brutal`، `hud-command`، `nordic-soft`، `synthwave-grid`، `matrix-mono`، `swiss-bauhaus`، `royal-obsidian`، `oceanic-depth`، `solarized-warm`، `sakura-mist`، `blueprint-cad`، `clay-neumorph`، `stealth-oled`.
- **استودیو تم + سازنده تم رندوم و چرخش خودکار:** ساخت تم اختصاصی با خروجی/ورودی JSON، تولید یک‌کلیکه تم هماهنگ تصادفی و زمان‌بندی چرخش خودکار.
- **کنترل سه‌حالته راهنما (`؟`):** انتخاب سریع بین حالت **کامل**، **متوسط** (فقط گزینه‌های مهم) و **غیرفعال** در پایین نوار کناری.
- **جست‌وجوی سراسری (`Ctrl+K` / `Cmd+K`):** دسترسی سریع به تمام ابزارها، تنظیمات، تب‌ها و تم‌ها.
- **پورتال موبایل و PWA (`/mobile`):** قابل نصب روی گوشی برای اشتراک و استفاده راحت در شبکه محلی.
- **بیش از ۲۵۰ پرچم کشور:** تشخیص فارسی و انگلیسی کشور، شهر و دیتاسنتر همراه با `flag-icons`.

---

## امنیت و حریم خصوصی

| لایه محافظتی | ماژول | توضیح |
| --- | --- | --- |
| **صندوقچه رمزنگاری‌شده** | `src/security/secret-vault.js` | رمزنگاری داده‌های حساس با **AES-256-GCM** و مشتق‌سازی کلید **scrypt**. |
| **محافظت SSRF و DNS-Rebinding** | `src/security/url-validator.js` | مسدودسازی آدرس‌های داخلی، لوپ‌بک و متادیتا از جمله IPv4-mapped IPv6 (`::ffff:7f00:1`). |
| **امنیت API و اعتبارسنجی Origin** | `src/security/api-security.js` | کنترل Origin روی تمام متدهای تغییردهنده (`POST` / `PUT` / `PATCH` / `DELETE`) و پشتیبانی اختیاری از `SAYEBAN_API_TOKEN`. |
| **احراز هویت Tor ControlPort** | `src/tor.js` | فعال‌سازی `CookieAuthentication 1` و بررسی فوری وجود باینری‌های Pluggable Transport. |
| **ممیزی حریم خصوصی و Panic Mode** | `src/security/privacy-audit.js` | ارزیابی تنظیمات امنیتی، ماسک‌کردن اسرار در گزارش‌های جعبه سیاه و میانبر اضطراری **`Ctrl+Shift+X`** برای قطع آنی تونل‌ها و پاک‌سازی لاگ‌ها. |

---

## شروع سریع

**پیش‌نیاز:** نسخه **Node.js `>= 18`**

<div dir="ltr">

```bash
git clone <repository-url>
cd sayeban
npm install

# اجرای رابط وب روی http://127.0.0.1:3000
npm start

# یا اجرای نسخه دسکتاپ (Electron)
npm run desktop
```

### اسکریپت‌های کاربردی npm

```bash
npm run dev              # اجرای سرور وب (node src/web.js)
npm run build            # بررسی نحوی فایل‌های src/*.js
npm run lint             # اعتبارسنجی ماژول‌های JavaScript
npm test                 # اجرای مجموعه تست‌های خودکار (node --test)
npm run engine:fetch     # دانلود باینری هسته‌های اتصال
npm run package:win      # ساخت بسته قابل‌حمل ویندوز
npm run package:linux    # ساخت بسته قابل‌حمل لینوکس
npm run installer:win    # ساخت نصاب ویندوز
npm run installer:linux  # ساخت نصاب لینوکس
```

</div>

---

## ابزار خط فرمان (CLI)

برای کنترل و اتوماسیون سایه‌بان از ترمینال یا اسکریپت‌ها:

<div dir="ltr">

```bash
node scripts/sayeban-cli.mjs status
node scripts/sayeban-cli.mjs connect
node scripts/sayeban-cli.mjs disconnect
node scripts/sayeban-cli.mjs select auto
node scripts/sayeban-cli.mjs test
node scripts/sayeban-cli.mjs trace openai.com chrome.exe
node scripts/sayeban-cli.mjs leak-test
node scripts/sayeban-cli.mjs config mihomo
node scripts/sayeban-cli.mjs panic
```

</div>

---

## ساخت نسخه ویندوز و بسته‌بندی

فقط با دوبار کلیک روی فایل **`build-windows.bat`** در ویندوز، نسخه قابل‌حمل همراه با **فایل ZIP** و میانبر اجرای مدیر (`Run-Sayeban-Admin-TUN.bat`) ساخته می‌شود:

- **تشخیص خودکار پروکسی محلی** (`2080`، `10809`، `10808`، `7890`، `7897`) برای دانلود پایدار هسته‌ها.
- **بررسی نسخه Node.js (حداقل ۱۸)** پیش از شروع فرآیند ساخت.
- **منوی تعاملی ۳ حالته:** استاندارد (`sing-box + wintun + Tor + Geo rules + ZIP`)، چندموتوره (`+ Xray-core + Mihomo + ZIP`) و بازسازی تمیز (`Clean rebuild`).

<div dir="ltr">

```bat
:: اجرا با پارامتر (مناسب اسکریپت و CI)
build-windows.bat /auto
build-windows.bat /auto /all-cores /zip
build-windows.bat /auto /proxy=10809 /clean
```

</div>

---

## ساختار پروژه

<div dir="ltr">

```text
sayeban/
├── electron/                # پوسته دسکتاپ Electron، منوی Tray و اعلان‌های بومی
├── public/                  # رابط وب دوزبانه (۲۰ تم، جست‌وجوی سراسری، PWA)
│   ├── app.js               # مدیریت وضعیت SPA، تب‌های داخلی و استودیو تم
│   ├── ace-ui.js            # رابط گرافیکی هسته هوشمند ACE و AutoPilot
│   ├── pro-lab.js           # آزمایشگاه تشخیص، مهندسی و عملیات پیشرفته
│   ├── config-editor.js     # ویرایشگر کامل پروتکل‌ها، Reality، PattNG و زنجیره
│   ├── i18n.js              # ترجمه‌های فارسی (FA) و انگلیسی (EN)
│   ├── tooltips.js          # راهنمای شناور سه‌حالته (کامل / متوسط / غیرفعال)
│   └── styles.css           # سیستم تم‌های معماری و چیدمان واکنش‌گرا
├── scripts/                 # CLI، دریافت هسته‌ها، بسته‌بندی و ساخت نصاب
├── src/
│   ├── core/                # Engine Manager (۵ هسته)، Event Bus، Process Supervisor
│   ├── intelligence/        # ACE Engine، تشخیص اختلال، موتور یادگیری و Network Doctor
│   ├── diagnostics/         # ابزارهای تشخیص شبکه و جعبه سیاه
│   ├── security/            # امنیت API، اعتبارسنجی URL، Secret Vault و ممیزی حریم خصوصی
│   ├── strategies/          # رجیستری صادقانه وضعیت استراتژی‌های اتصال
│   ├── server/              # مسیرهای ماژولار API نسخه ۳ (routes-v3.js)
│   ├── config.js            # تولیدکننده پیکربندی sing-box
│   ├── xray-config.js       # تولیدکننده پیکربندی Xray-core
│   ├── mihomo-config.js     # تولیدکننده YAML هسته Mihomo
│   ├── dpi-unblocker.js     # پروکسی مستقیم ضد DPI (DoH + تکه‌تکه‌کردن TLS/HTTP)
│   ├── forensics.js         # اسکنر CIDR، آزمایشگاه Active DPI و تحلیل‌گر نشت/Jitter
│   ├── ops-tools.js         # ردیاب مسیر، نصب VPS، سازنده رله و مانیتور LAN
│   ├── free-access.js       # VPNGate، منابع رایگان، پروفایل یوتیوب و GFW Updater
│   ├── v22-suite.js         # تست ۴۰۳ گوگل، NapsternetV، Hysteria2/GoST و گزارش مصرف
│   └── server.js            # سرور REST API و استریم زنده رویدادها (SSE)
├── docs/assets/             # تصاویر معرفی و مستندات گیت‌هاب
└── test/                    # مجموعه تست‌های خودکار Node.js (node --test)
```

</div>

---

## تست‌های خودکار

برای اجرای کامل مجموعه تست‌ها (بدون نیاز به فریم‌ورک تست خارجی):

<div dir="ltr">

```bash
npm test
```

</div>

آخرین اجرای تأییدشده: **۱۱۳ تست — ۱۱۱ موفق، ۰ شکست، ۲ ردشده (Skipped)** شامل تست‌های پارسر، تولید پیکربندی ۵ هسته، مقاوم‌سازی DNS بوت‌استرپ، تحلیل‌گر تداخل قوانین، پروفایل اختصاصی هر سایت، بنچمارک ۵ هسته، همگام‌سازی ابری رمزنگاری‌شده، PattNG، NapsternetV، بررسی ۴۰۳ گوگل، هوشمندی ACE، تشخیص اختلال، صندوقچه رمزنگاری‌شده، احراز هویت Tor و تست‌های یکپارچه HTTP.

---

## نقشه راه (Roadmap)

پیشنهادهای فنی اولویت‌دار برای نسخه‌های **۳.۲ و بالاتر**:

- **مقاوم‌سازی DNS بوت‌استرپ (`dns-local`):** تعریف صریح Resolver داخلی برای جلوگیری از حلقه‌های رزولوشن در زمان اتصال اولیه.
- **ارتقای منوی System Tray ویندوز:** سوییچ سریع سرور و هسته، کلید AutoPilot و وضعیت تست ۴۰۳ گوگل مستقیماً از نوار وظیفه.
- **نمودار مقایسه زنده هسته‌ها (Core Benchmark):** مقایسه هم‌زمان تأخیر، سرعت و پایداری روی `sing-box`، `Xray`، `Mihomo`، `Hysteria2` و `GoST`.
- **همگام‌سازی ابری رمزنگاری‌شده:** ذخیره و بازیابی سرتاسر رمزنگاری‌شده پروفایل‌ها و سرورها روی WebDAV یا Gist خصوصی.
- **تحلیل‌گر تداخل قوانین (Rule Conflict Linter):** نمایش بصری قوانین هم‌پوشان یا متناقض پیش از اعمال تغییرات.
- **پایپ‌لاین انتشار خودکار چندسیستمی:** ساخت ماتریسی برای ویندوز، لینوکس و مک همراه با Checksum `SHA-256`.

---

## مجوز انتشار

کد منبع سایه‌بان تحت مجوز **GPL-3.0-or-later** منتشر شده است. جزئیات مجوزهای هسته‌ها و وابستگی‌های شخص ثالث در فایل [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) قرار دارد.

</div>
