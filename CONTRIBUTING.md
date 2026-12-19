# Contributing to Sayeban · مشارکت در توسعه سایه‌بان

Thank you for helping make **Sayeban** better! Contributions of bug fixes, core improvements, translations, themes, documentation, and diagnostics tools are welcome.

## Development Setup

```bash
git clone <your-fork-url>
cd sayeban
npm install
npm start       # Web UI at http://127.0.0.1:3000
npm run desktop # Electron desktop app
```

## Before Opening a Pull Request

1. Run syntax validation and automated tests:
   ```bash
   npm run lint
   npm test
   ```
2. Keep UI strings bilingual in **Persian (RTL)** and **English (LTR)** (`public/i18n.js`, `public/tooltips.js`).
3. Never commit API keys, tokens, personal configs, or private credentials.
4. Keep strategy statuses honest — never report an uninstalled binary or unreachable relay as "connected".
5. Add or update unit tests in `test/` for new features or bug fixes.

## Commit Style

Use concise conventional-style messages:
- `feat: ...` — new features
- `fix: ...` — bug fixes
- `docs: ...` — documentation updates
- `test: ...` — tests
- `chore: ...` — maintenance

---

## راهنمای سریع مشارکت (فارسی)

1. مخزن را Fork کنید و یک branch جدید بسازید.
2. تغییرات را با پشتیبانی دوزبانه (فارسی و انگلیسی) اعمال کنید.
3. پیش از ارسال Pull Request دستورهای `npm run lint` و `npm test` را اجرا کنید.
4. هیچ کلید، توکن یا کانفیگ شخصی در کد یا گزارش‌ها قرار ندهید.
