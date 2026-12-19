# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in **Sayeban**, please **do not** open a public issue with exploit details.

Instead:
1. Use GitHub's **Private Vulnerability Reporting** (Security tab → *Report a vulnerability*) if enabled on this repository, or
2. Contact the maintainer privately using the email listed on the repository profile.

Please include:
- A clear description of the issue and affected version (`Settings` / sidebar badge).
- Minimal steps to reproduce.
- Any relevant masked Black Box diagnostics (never share real passwords, UUIDs, tokens, or private keys).

## Built-in Safeguards

Sayeban runs locally (`127.0.0.1` by default) and applies:
- `AES-256-GCM` + `scrypt` encryption for the Secret Vault and E2E Cloud Sync bundles.
- Outbound URL validation blocking private/loopback/metadata destinations on user-supplied webhook and WebDAV URLs.
- Origin verification across mutating HTTP routes (`POST` / `PUT` / `PATCH` / `DELETE`) and optional `SAYEBAN_API_TOKEN`.
- `CookieAuthentication 1` on Tor ControlPort.
- Automatic secret redaction in Network Black Box exports.
