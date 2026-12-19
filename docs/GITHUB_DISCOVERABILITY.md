# GitHub Discoverability & Launch Kit · راهنمای دیده‌شدن در گیت‌هاب

Use this practical checklist after pushing **Sayeban** to your public GitHub repository so developers and users can easily discover, trust, and adopt it.

---

## 1. Repository "About" Section (Settings → General)

**Description (copy-paste):**
```text
Adaptive multi-core proxy/VPN & network intelligence desktop app (sing-box, Xray, Mihomo, Hysteria2, GoST) with censorship diagnostics, anti-DPI, WARP/Tor, encrypted sync, 20 themes & bilingual FA/EN UI.
```

**Topics / Tags (copy-paste individually in GitHub Topics):**
`vpn`, `proxy`, `sing-box`, `xray`, `mihomo`, `clash-meta`, `hysteria2`, `gost`, `vless`, `reality`, `anti-censorship`, `dpi-bypass`, `cloudflare-warp`, `tor`, `psiphon`, `electron`, `persian`, `rtl`, `windows`, `cross-platform`

---

## 2. Social Preview Image (OpenGraph Card)

Go to **Settings → General → Social preview → Edit → Upload an image** and upload:
- `docs/assets/hero-banner.jpg` (16:9, crisp dark glass shield aesthetic — looks great on X/Twitter, Telegram, Reddit, and Discord link previews).

---

## 3. Recommended GitHub Features

- Enable **Issues** (already configured with bilingual forms in `.github/ISSUE_TEMPLATE/`).
- Enable **Discussions** with categories: *Announcements*, *Q&A (Persian/English)*, *Show & Tell (Themes & Configs)*, *Ideas*.
- Enable **Releases** — push a tag like `git tag v3.2.0 && git push origin v3.2.0` to trigger `.github/workflows/release.yml`, which automatically builds **Windows, Linux, macOS (arm64 + x64)** bundles with **`SHA256SUMS.txt`**.
- Pin your repository on your GitHub profile and keep the top README header linking `English | فارسی`.
- Add your real repository sponsor link (optional) in `.github/FUNDING.yml` only if you have an active sponsor account.

---

## 4. First Release Announcement Template (Telegram / Reddit / X / Hacker News)

**Short English Announcement:**
> Just released **Sayeban v3.2.0** (GPL-3.0) — an open-source multi-core proxy/VPN & network intelligence platform built around `sing-box`, `Xray-core`, `Mihomo`, `Hysteria2`, and `GoST`.
> Highlights: ACE AutoPilot with real outbound traffic verification, bootstrap DNS hardening, QUIC/HTTP3 & DPI labs, Rule Conflict Linter, per-site split-tunnel profiles, E2E AES-256-GCM encrypted WebDAV/Gist sync, 5-core benchmark, Google/Gemini 403 checker, 20 distinct themes, and full Persian (RTL) + English UI.
> Checksums (`SHA256SUMS.txt`) and multi-OS builds included on GitHub Releases.

**معرفی کوتاه فارسی (تلگرام / فروم‌ها):**
> نسخه **سایه‌بان ۳.۲.۰** (متن‌باز تحت GPL-3.0) منتشر شد — پلتفرم هوشمند چندموتوره با پشتیبانی از ۵ هسته (`sing-box`، `Xray`، `Mihomo`، `Hysteria2` و `GoST`).
> امکانات مهم: AutoPilot هوشمند با تأیید عبور واقعی دیتا، مقاوم‌سازی DNS بوت‌استرپ، تست QUIC/HTTP3 و آزمایشگاه DPI، تحلیل‌گر تداخل قوانین با اصلاح خودکار، پروفایل اختصاصی برای هر سایت، همگام‌سازی ابری رمزنگاری‌شده (WebDAV / GitHub Gist)، مقایسه ۵ هسته، تست ۴۰۳ گوگل و جمینای، ۲۰ تم کاملاً متفاوت و رابط فارسی/انگلیسی.

---

## 5. Community Visibility Channels

Submit polite, factual entries (following each repo's contribution rules) to relevant open-source directories:
- Awesome lists for `sing-box`, `Xray`, `privacy`, `anti-censorship`, and `electron-apps` (search GitHub for `awesome-sing-box`, `awesome-xray`, `awesome-privacy`).
- Share screenshots from `docs/assets/` alongside a concise problem-solution post on relevant privacy/networking communities and forums.
- Keep `CHANGELOG.md` updated on every tag — clear changelogs and reproducible `SHA256SUMS.txt` build trust quickly.
