<div align="center">

<img src="docs/assets/hero-banner.jpg" alt="Sayeban — Adaptive Connectivity & Network Intelligence Platform" width="100%" />

# Sayeban · سایه‌بان

**Adaptive Connectivity & Network Intelligence Platform (ACE)**

Multi-core proxy/VPN client, evidence-based censorship diagnostics lab, and resilient circumvention workbench — built with bilingual Persian (RTL) & English UX for Windows, Linux, macOS, and Web/PWA.

[**English**](README.md) · [**فارسی (Persian)**](README.fa.md) · [**Changelog**](CHANGELOG.md) · [**Contributing**](CONTRIBUTING.md) · [**Security**](SECURITY.md) · [**GitHub Launch Kit**](docs/GITHUB_DISCOVERABILITY.md)

![Version](https://img.shields.io/badge/version-4.2.0-2dd4bf?style=flat-square&labelColor=0f172a)
![Node](https://img.shields.io/badge/node-%E2%89%A518-22d3ee?style=flat-square&labelColor=0f172a)
![Engines](https://img.shields.io/badge/cores-5%20engines-818cf8?style=flat-square&labelColor=0f172a)
![Themes](https://img.shields.io/badge/themes-28%20presets%20%2B%20random-f472b6?style=flat-square&labelColor=0f172a)
![Tests](https://img.shields.io/badge/tests-189%20passed%20%7C%202%20skipped-10b981?style=flat-square&labelColor=0f172a)
![License](https://img.shields.io/badge/license-GPL--3.0--or--later-64748b?style=flat-square&labelColor=0f172a)

</div>

---

## Table of Contents

- [Overview](#overview)
- [What's New in v4.1](#whats-new-in-v41)
- [ACE — Adaptive Connectivity Engine](#ace--adaptive-connectivity-engine)
- [Multi-Core Engine Matrix](#multi-core-engine-matrix)
- [Connection & Routing Modes](#connection--routing-modes)
- [Free Access, Sidecars & Anti-DPI Hub](#free-access-sidecars--anti-dpi-hub)
- [Diagnostics, Pro Lab & Network Doctor](#diagnostics-pro-lab--network-doctor)
- [Themes, Global Search & UX Craft](#themes-global-search--ux-craft)
- [Security & Privacy Architecture](#security--privacy-architecture)
- [Quick Start](#quick-start)
- [Command-Line Interface (CLI)](#command-line-interface-cli)
- [Building for Windows & Packaging](#building-for-windows--packaging)
- [Project Architecture](#project-architecture)
- [Testing](#testing)
- [License](#license)

---

## Overview

<img src="docs/assets/dashboard-showcase.jpg" alt="Sayeban Dashboard Concept" width="100%" />

**Sayeban** (`سایه‌بان`, meaning *canopy / shelter*) goes beyond a simple proxy config manager. Instead of assuming one tunnel works everywhere, Sayeban **measures real network conditions**, detects interference patterns, selects among **five interchangeable core engines**, verifies **real outbound traffic** after connecting, and transparently reports what is actually available on your machine.

### Core Principles

- **Evidence over guesswork** — After connecting, Sayeban runs real proxy traffic verification instead of trusting a process exit code or local listening port.
- **Honest strategy availability** — Every circumvention path is marked explicitly (`available`, `requires_install`, `requires_infra`, `requires_config`, `blocked`, `unavailable`, `unsupported`). Missing binaries or unreachable bridges are never masked as "connected".
- **Zero-downtime switching** — Change cores, routing rules, or presets while connected without stranding your OS proxy configuration.
- **Bilingual by design** — First-class Persian (RTL) and English (LTR) interfaces, tooltips (`Full` / `Medium` / `Off`), diagnostics explanations, and changelog.
- **Safe local operation** — Built-in SSRF/DNS-rebinding guards, Origin checks on mutating routes, Tor cookie authentication, AES-256-GCM encrypted vault, and redacted diagnostic exports.

---

## What's New in v4.1

| Area | Highlights |
| --- | --- |
| **Sayeban Cloud Panel Pro (6-Tab Worker Dashboard)** | Upgrades the embedded Cloudflare Worker dashboard to **6 tabs** (*Overview*, *Users & Quotas*, *Subscriptions*, *Fragment / TLS*, *Telegram Bot*, *Backup & Restore*) with all **28 Sayeban themes**, pure-JS **SHA-224** inside the Worker, multi-user hit/expiry quotas via `SAYEBAN_KV`, rotating `ProxyIP` fallback pool, `uTLS`/`ALPN`/`Fragment` presets, **6 subscription formats** (`URI` / `Base64` / `sing-box` / `Clash` / `Fragment` / `WARP`), optional Telegram webhook, live `/health` probe, no-redeploy **Push Live KV**, and 1-click **Use Scanned Clean IPs**. |
| **Android v4.1 Routing, Sync & Diagnostics** | Adds optional remote **GeoIP/GeoSite (`.srs`)** & ad-block rule-sets (`download_detour: "proxy"`), pure-JVM **E2E Encrypted Sync** (`AES-256-GCM` + `PBKDF2-HMAC-SHA256`), **Iran Banks & Local** Split-Tunnel preset, DNS quick presets (`1.1.1.1`, `8.8.8.8`, `9.9.9.9`, Shecan, 403, AliDNS), **Doze battery optimization** shortcut, **Copy Safe Diagnostics** (redacts UUIDs/tokens/URIs), and honest probe logging when Local Mixed Proxy is disabled. |
| **libbox v1.12 & Clean Build** | Upgrades default `sing_box_ref` in Android & Release CI workflows to **`v1.12.0`** (enabling native `TLS Fragment` in `libbox`), resolves Kotlin deprecations (`TileService` API 34+ `PendingIntent` & `AutoMirrored` icons), and syncs complete FA/EN translations and tooltips across Web and Android. |

## What's New in v4.0

| Area | Highlights |
| --- | --- |
| **Sayeban Cloud Panel (1-Click Worker Deploy)** | Replaces the legacy obfuscated Worker snippet with a dedicated, 100% Sayeban-branded serverless panel supporting **1-click Cloudflare Worker deployment** (with optional KV live binding), token verification, `VLESS-WS` (0-RTT) and `Trojan-WS` protocols, multi-port TLS, Clean IP pool, ProxyIP fallback, cover page, dynamic subscriptions (`URI` / `sing-box` / `Clash`), and embedded Sayeban themes. API tokens are never saved locally. |
| **28 Themes & Persistent Structural Layout** | Adds **8 new distinctive themes** (`crimson-ops`, `aurora-jade`, `desert-mirage`, `arctic-frost`, `vapor-sunset`, `graphite-pro`, `forest-sage`, `cobalt-neon` — **28 presets total**) and preserves your selected structural layout (`skin`) across preset switches, custom themes, quick toggle, and random theme generation. |
| **Firefox VPN Windows Fix & Isolated Port** | Excludes setup/installer executables during Windows core download, uses dynamic archive/magic-byte detection with `tar.exe` fallback, and connects Firefox VPN inside the modal on its own **dedicated isolated local SOCKS5 port** (with conflict detection, copy button, and live port probe) without overriding your active proxy. |
| **Full Android v4.0 Parity & Builders** | Adds native `SayebanCloudPanel.kt` with 1-click Cloudflare API deploy, all **28 theme presets** with persistent card/corner/density styling, isolated SOCKS5 endpoint box in Firefox VPN, unit test checks in `release.yml`, and synced FA/EN translations and tooltips across web & Android. |

## What's New in v3.10

| Area | Highlights |
| --- | --- |
| **ACE Intelligence v2** | Local multi-level hierarchical learning (`networkId` → `ISP` → `ASN` → `networkType` → `global`) with opt-out, 7 real usage profiles (`balanced`, `gaming`, `streaming`, `download`, `browsing`, `voip`, `ai_dev`), and Predictive Failover risk estimation before disconnects happen. |
| **Quality & Subscription Intelligence** | Honest 0–100 composite server score computed solely from real measured metrics, dynamic smart server groups (Best, Gaming, Streaming, AI, Low-Ping, Stable, Country, Protocol), subscription diffing (added/changed/removed/recommended), and a local-only Privacy Audit summary. |
| **Foundational Hardening** | Crash-loop circuit breaker, jittered backoff, PID-independent health checks, and stats in `ProcessSupervisor`; calibrated confidence caps, `evidenceFor`/`evidenceAgainst`, and `minSamplesReached` in `CensorshipDetector`. |
| **Android ACE v2 Parity & Lint** | Added `usageProfile`, `batteryAwareAutoPilot`, `PredictiveFailoverReport`, `computeNodeQualityScore`, and `scoreForUsageProfile` on Android, plus recursive repo-wide JS syntax lint (`scripts/lint-all.mjs`) and synced FA/EN translations and tooltips. |

## What's New in v3.8

| Area | Highlights |
| --- | --- |
| **Native Android Tools Hub** | Full 5-tab Tools hub on Android: **Free** (GitHub V2Ray feeds, free SOCKS5/HTTP pools, live VPNGate & RiseupVPN), **WARP / WG** (real Cloudflare registration, pure-Kotlin X25519, AmneziaWG export, endpoint scanner & Serverless builder), **Tor / DNS** (Tor, DNSTT, Slipstream, NaiveProxy & Aether companion/binary runners), **Firefox VPN** (live Mozilla serverlist & local core API), and **Advanced** (TLS SNI DPI probe + fragment tester & cover-text/JSON steganography). |
| **Android Tunnel Stability & Logs** | Fixed connect-button failure paths (preserved errors across stop, unwrapped `InvocationTargetException`, bootstrap DNS & `v1.11` rule actions, Android 14/15 foreground service safety) and added live Logs console. |
| **Windows Smart Builder v3** | Redesigned `build-windows.bat` with ANSI colors, pre-flight environment/cache status table, elapsed timer, 6 build modes (Standard, Multi-Core, Lite, Clean, Refresh, Open Cache), and auto-detected proxy support. |
| **Persistent Windows Binary Cache** | Both `build-windows.bat` and `scripts/fetch-engine.mjs` now cache `sing-box`, `wintun`, `Tor`, Geo rules, `Xray`, and `Mihomo` under `%LOCALAPPDATA%\Sayeban\build-cache` (customizable via `SAYEBAN_CACHE_DIR` or `--cache=DIR`) so future builds reuse them without re-downloading. |

## What's New in v3.7

| Area | Highlights |
| --- | --- |
| **Built-in Firefox VPN Modal** | Manage Mozilla accounts (email/password, 2FA, or session token), install/start the local core, and pick countries directly inside Sayeban without external forms. |
| **Dashboard Quick Shortcuts** | Prominent 1-click cards on the Dashboard for **Firefox VPN**, **Aether (WARP/MASQUE)**, and live **RiseupVPN** server fetching. |
| **Native RiseupVPN & Proton Shortcut** | Fetches live RiseupVPN OpenVPN gateways and anonymous certs straight into Servers; ProtonVPN row opens the built-in WireGuard `.conf` importer. Honest notes explain why closed-API tools (Opera Proxy, Lantern) stay external. |
| **403 Fix & Layout Polish** | Reverse-proxied same-origin requests now pass CSRF checks while cross-site requests stay blocked (403); fixed Psiphon country button overflow and widened the NIC adapter combobox. |
| **Responsive Mobile Web UI** | Full narrow-viewport polish: swipeable subtabs, contained scrollable tables, mobile-friendly modals, compact headers, clean touch targets, and hidden sticky hover tooltips on touch screens. |

## What's New in v3.6

| Area | Highlights |
| --- | --- |
| **Flat Free Access & No-Config Navigation** | Dedicated top-level **Free Access** sidebar group with direct **Free Configs** and **No-Config VPN** entries, quick-launch cards, and an actionable comparison table where every row opens its tool directly. |
| **Firefox VPN (Arman VPN) Fix & Country Picker** | Unified binary detection across `resources/cores/arman-vpn/` and `resources/bin/` with alias support, 4-step account workflow, live dashboard status, country list (local core → Mozilla serverlist → built-in), **Best Location (Auto)**, and direct connect. |
| **Obfuscated Cloudflare Worker Builder** | Runtime base64-decoded script with zero sensitive keywords, `0-RTT (?ed=2048)`, IPv6 support, optional fallback relay (`ProxyIP`), benign landing page, and custom-domain guidance. |
| **Bad-Config Isolation & Faster Connect** | Strict outbound validation/sanitization across `sing-box`, `Xray`, and `Mihomo` plus automatic single-node fallback retry; faster readiness loops, cold-start skip of uncached rule-sets, and non-blocking WS init. |
| **Low-Resource Traffic Monitor** | Traffic Monitor is now **OFF by default** to minimize CPU & RAM usage, with a clean ON/OFF toggle button inside the monitor view. |

## What's New in v3.4

| Area | Highlights |
| --- | --- |
| **SlipNet Suite (Desktop)** | Catalog for `DNSTT`, `NoizDNS`, `Slipstream`, `VayDNS`, `NaiveProxy`, `SSH-chain`, and `DoH`, `slipnet://` URI import/export, and a real built-in UDP DNS resolver scanner with poisoning detection. |
| **Comprehensive Rescue Test** | Diagnoses DNS poisoning, SNI/DPI drops, and IP filtering with 1-click rescue actions (Clean IP, HTTPS Unlock/Fragment, core switch, WARP/Tor/Psiphon relay, SlipNet). |
| **Traffic Monitor & PCAP Export** | Filter active/recent flows by IP, domain, app, protocol, and route, and export `PCAP` (libpcap v2.4 L4/L7 flow metadata), `HAR 1.2`, `CSV`, and `JSON`. |
| **Binary Download Center** | Unified view for all 5 cores, sidecars, SlipNet companions, and Geo files with real versions, disk size, GitHub update checks, and install actions. |
| **HTTPS Unlock & UX Upgrades** | Global Anti-DPI HTTPS Unlock switch, dynamic contextual topbar per tab, 3 compact dropdown menus in Servers, 3 Diagnostics sub-tabs, real ~512 KB speed probe buttons, supervised Psiphon testing, and upgraded Changelog modal. |

## What's New in v3.3

| Area | Highlights |
| --- | --- |
| **Electron Ephemeral API Auth** | Auto-generates a per-launch `SAYEBAN_API_TOKEN` and injects `Authorization: Bearer` strictly for loopback `127.0.0.1:<port>` requests via `session.webRequest.onBeforeSendHeaders`. |
| **Full Process Supervision** | Routes all remaining sidecars (`OpenVPN`, `Psiphon`, `DNSTT`, `I2P`, `ICMP`, `Relay`) and `SSH` jobs through `ProcessSupervisor` (`attachExternal`) for PID tracking, redacted logs, and clean exit. |
| **Optional Real Throughput Probe** | Bounded post-header HTTP download probe (`probeThroughputMbps`, 512 KB cap) for ACE — never estimates Mbps from tiny `generate_204` responses. |
| **Node Secret Masking** | Supports `GET /api/state?masked=1` and `securityLock.maskSensitive`, paired with a dedicated `GET /api/nodes/:id/secrets` endpoint. |
| **Smaller Windows Builds** | Removes duplicate `bin/` binary mirroring in `scripts/build-installer.mjs`, prunes unused Chromium `locales/*.pak`, excludes docs/CI files, and adds `SAYEBAN_LIGHT_BUNDLE=1`. |

## What's New in v3.2

| Area | Highlights |
| --- | --- |
| **Bootstrap DNS Hardening** | Explicit `dns-bootstrap` / `default-nameserver` / `proxy-server-nameserver` routing across `sing-box`, `Xray`, and `Mihomo` eliminates cold-start DNS loops. |
| **Upgraded System Tray** | Quick-switch all 5 cores, run ACE AutoPilot, check & inspect Google/Gemini 403 status, and toggle Kill Switch or Gaming Mode straight from the OS tray. |
| **5-Core Benchmark** | One-click side-by-side comparison measuring config build time, protocol support, and real TCP/TLS handshake latency honestly across installed engines. |
| **Rule Conflict Linter & Auto-Fix** | Flags exact overlaps, subdomain shadowing, duplicate entries, `.ir` conflicts, and conflicting process rules — with 1-click cleanup. |
| **Per-Site Split-Tunnel & QUIC Tester** | Dedicated per-domain action + optional custom DNS across cores, plus a real UDP/443 QUIC/HTTP3 vs TCP/443 probe. |
| **E2E Encrypted Cloud Sync** | Locally encrypt (`AES-256-GCM + scrypt`) your nodes, rules, and themes for file export, WebDAV, or private GitHub Gist sync. |
| **Multi-OS CI/CD & GitHub Kit** | Automated `win32-x64`, `linux-x64`, `darwin-arm64`, and `darwin-x64` release builds with `SHA256SUMS.txt`, bilingual issue forms, PR checklist, `CONTRIBUTING.md`, `SECURITY.md`, and `docs/GITHUB_DISCOVERABILITY.md`. |

See [CHANGELOG.md](CHANGELOG.md) for the full release history from `v1.0.0` to `v4.1.0`.

---

## ACE — Adaptive Connectivity Engine

<img src="docs/assets/ace-architecture.jpg" alt="ACE — Adaptive Connectivity Engine Pipeline" width="100%" />

Introduced in `v3.0`, **ACE** (`src/intelligence/`) turns connection handling into a closed-loop adaptive pipeline:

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

| Module | File | Responsibility |
| --- | --- | --- |
| **Network Fingerprint** | `src/intelligence/network-fingerprint.js` | Captures connection context (local environment, DNS latency, network profile hash). |
| **Censorship Detector** | `src/intelligence/censorship-detector.js` | Multi-evidence classifier covering 14 restriction/interference categories (DNS poisoning, SNI resets, RST injection, throttling, QUIC drops, etc.). |
| **Learning Engine** | `src/intelligence/learning-engine.js` | Contextual bandit scoring with **EWMA** decay and **Thompson Sampling** so strategies adapt over time per network context. |
| **AutoPilot Engine** | `src/intelligence/ace-engine.js` | Orchestrates scan → rank → connect → real traffic verification → automatic failover without manual babysitting. |
| **Network History** | `src/intelligence/network-history.js` | Persistent history of connectivity runs, failures, and latency outcomes. |
| **Network Doctor** | `src/intelligence/network-doctor.js` | Evidence-driven troubleshooting report explaining *why* a path failed and concrete next actions. |

---

## Multi-Core Engine Matrix

Switch between **5 core engines** from the Dashboard or **Settings → Core & Network**. Optional binaries can be fetched directly inside the app via **Engine Manager** (`src/core/engine-manager.js`) backed by a centralized **Process Supervisor** (`src/core/process-supervisor.js`).

| Engine | Default | Protocols & Strengths | Config Generator |
| --- | :---: | --- | --- |
| **sing-box** | Yes | Full **TUN** support, VLESS, VMess, Trojan, Shadowsocks, Hysteria2, TUIC, WireGuard, AnyTLS, WARP / Warp-in-Warp, PattNG parameters | `src/config.js` |
| **Xray-core (XTLS)** | Optional | Full Xray URI compatibility, **xHTTP / SplitHTTP**, **Reality Vision**, **TLS Fragment (`dialerProxy`)**, Native Balancers | `src/xray-config.js` |
| **Mihomo (Clash Meta)** | Optional | Standard Clash YAML export, true `load-balance` (`consistent-hashing` / `round-robin`), Clash controller API, `dialer-proxy` | `src/mihomo-config.js` |
| **Hysteria2 (standalone)** | Optional | Dedicated QUIC/UDP congestion-controlled engine for lossy or throttled links | `src/v22-suite.js` / `src/core/engine-manager.js` |
| **GoST v3** | Optional | Multi-protocol tunneling, reverse TLS relays, flexible chaining & forwarding | `src/v22-suite.js` / `src/core/engine-manager.js` |

> **Offline-safe node testing:** Test TCP/TLS and real proxy latency with an isolated temporary core instance (similar to v2rayN) without disconnecting your active VPN session.

---

## Connection & Routing Modes

### Connection Modes

1. **Full System Tunnel (TUN)** — Routes all system traffic (browsers, CLI tools, games, non-proxy-aware apps). Requires Administrator / root privileges (`Run-Sayeban-Admin-TUN.bat` on Windows).
2. **System Proxy** — Configures OS-level proxy (`WinINET` + `HTTP_PROXY`/`HTTPS_PROXY`/`ALL_PROXY` on Windows; `networksetup` on macOS; `gsettings` on Linux) with automatic cleanup on disconnect or crash.
3. **Local / LAN Proxy** — Exposes HTTP & SOCKS5 on `127.0.0.1:2080` or across your local LAN for phones, smart TVs, and consoles.

### Routing Modes

- **Smart** — Bypass domestic sites, block ads/trackers, apply custom domain/IP/process rules.
- **Global** — Route all traffic through the active outbound (ideal with **Kill Switch**).
- **Direct** — Send all traffic directly (fast baseline checks).
- **Blackout Mode** — Prioritize essential messaging/services while suppressing heavy background domains.
- **Flow-Aware Routing** — Separate interactive flows (chat, VoIP, SSH) from bulk traffic (streaming, downloads).
- **Load Balancer** — Distribute across healthy servers using **Least Ping** or **Round Robin**.
- **Built-in GFW Updater** — One-click refresh of Iran domains, GFWList, and ad-block lists using jsDelivr mirrors — with safe reset if a rule set ever causes regressions.

---

## Free Access, Sidecars & Anti-DPI Hub

Sayeban bundles practical circumvention tools with **honest runtime status checks** (`src/strategies/registry.js`):

- **Direct DPI Unblocker (No-VPN Mode)** — Local DoH-backed proxy (`1.1.1.1` / `8.8.8.8` / `9.9.9.9`) with `TLS ClientHello` and HTTP header fragmentation (`Balanced`, `Aggressive`, `Ultra 1-byte Split`) and a clean **YouTube & Google preset** that avoids conflicting GFW/direct rules.
- **Cloudflare WARP / WARP+ & Reverse Chain** — Free account registration, clean Endpoint scanner, **Warp-in-Warp**, **Reverse Chain** (`Device → Personal Config → WARP → Internet`) with cycle guard, and **AmneziaWG** export (`awg://` / `.conf`).
- **Sidecar Transports** — Managed download & lifecycle for **Tor** (`CookieAuthentication 1`, fail-fast check for `obfs4proxy` / `snowflake-client` pluggable transports), **Psiphon** (searchable country picker modal with install status & dynamic `ClientPlatform`), **DNSTT**, **I2P**, and **ICMP Ping Tunnel**.
- **VPNGate & Free Sources** — Cached mirror fetching, sanitized `.ovpn` import into the server list, and free SOCKS5/HTTP proxy discovery with health monitoring.
- **Sayeban Cloud Panel & Serverless Hub** — 1-click **Cloudflare Workers** panel deployment (VLESS-WS 0-RTT, Trojan-WS, dynamic subscriptions, optional KV binding, Sayeban themes), plus guides for **Deno Deploy** and **HuggingFace Spaces**.
- **Resilient Config Delivery** — DNS TXT Dead-Drop, Telegram Bot Dead-Drop, Offline Emergency Drop (HTML + FSK Audio WAV), PNG Steganography, and P2P Share.
- **PattNG & NapsternetV Compatibility** — Automatic parsing and editing of `fp=unsafe`, `cs=...`, `fm=...`, `ech=...` plus `.npv` / `.npvt` / `.npvs` import & export.
- **Clipboard Auto-Import (`Ctrl+V`)** — Paste any proxy URI, subscription link, or Base64 blob anywhere in the app to import immediately.

---

## Diagnostics, Pro Lab & Network Doctor

<img src="docs/assets/security-lab.jpg" alt="Sayeban Security Vault & Active DPI Diagnostics Lab" width="100%" />

### Forensics & Testing
- **Google / Gemini / AI 403 Checker** — Verifies real usability against Google, Gemini, OpenAI, Claude, and YouTube.
- **Real Leak Auditor** — Simultaneous DNS, IPv6, and WebRTC candidate leak checks.
- **Active DPI Lab** — Compares OS DNS vs DoH to flag DNS poisoning, RST injection, SNI filtering, and throttling.
- **CIDR / CDN IP Sweep** — Concurrent scanning of custom ranges (e.g., `104.16.132.0/24`) with TLS 1.3 handshake timing, packet loss, jitter, and one-click endpoint swap.
- **Live Jitter & Traffic Flow** — Real-time packet stability plots, genuine throughput sparklines, and live connection radar.
- **Network Black Box** — Structured event timeline with automatic secret redaction for bug reports and diagnostics export.

### Engineering & Operations
- **Visual N-Hop Chain Builder** — Drag-and-order `Entry → Relay → Exit` chains with cycle prevention.
- **Route Tracer** — Shows the exact rule and outbound matching any domain, IP, or executable.
- **Final Config Inspector** — Live preview and copy of generated **sing-box JSON**, **Xray JSON**, or **Mihomo YAML**.
- **1-Click VPS Setup & Relay Generator** — Generates Ubuntu/Debian setup scripts (VLESS Reality, VLESS XHTTP, Hysteria2, TUIC v5) and Iran ↔ Foreign relays (GOST Reverse TLS, Rathole, iptables NAT, sing-box Direct Relay).
- **LAN Gateway Monitor & Automation WebHooks** — Inspect connected LAN devices (IP/MAC), block/unblock IPs, and dispatch filtered event WebHooks.
- **Usage Reports & Automation Profiles** — Daily/monthly consumption by server/country/app plus schedule/Wi-Fi triggered profiles.

---

## Themes, Global Search & UX Craft

<img src="docs/assets/themes-showcase.jpg" alt="Sayeban 28 Architectural Theme Presets" width="100%" />

- **28 Distinct Architectural Themes** — Not just palette swaps: layout geometry, borders, glass blur, grid textures, and typography shift across:
  `midnight-teal`, `obsidian-violet`, `emerald-cyber`, `amber-carbon`, `daylight-crisp`, `aero-glass`, `paper-editorial`, `bento-brutal`, `hud-command`, `nordic-soft`, `synthwave-grid`, `matrix-mono`, `swiss-bauhaus`, `royal-obsidian`, `oceanic-depth`, `solarized-warm`, `sakura-mist`, `blueprint-cad`, `clay-neumorph`, `stealth-oled`, `crimson-ops`, `aurora-jade`, `desert-mirage`, `arctic-frost`, `vapor-sunset`, `graphite-pro`, `forest-sage`, `cobalt-neon`. Switching presets preserves your chosen structural layout (`skin`).
- **Custom Theme Studio + Random & Auto-Rotate** — Create/import/export custom JSON themes, generate harmonized random themes with one click, and schedule automatic theme rotation.
- **3-Mode Contextual Tooltips (`؟`)** — Toggle between **Full**, **Medium** (essential guidance only), and **Off** directly from the sidebar footer.
- **Global Search (`Ctrl+K` / `Cmd+K`)** — Fuzzy jump to any tool, settings tab, diagnostic module, or theme.
- **Mobile Portal & PWA (`/mobile`)** — Installable mobile dashboard for sharing configs across devices on your LAN.
- **250+ Country Flags** — Bundled `flag-icons` with bilingual country, city, and datacenter recognition.

---

## Security & Privacy Architecture

| Safeguard | Module | Details |
| --- | --- | --- |
| **Encrypted Secret Vault** | `src/security/secret-vault.js` | `AES-256-GCM` authenticated encryption with `scrypt` key derivation. |
| **SSRF & DNS-Rebinding Guard** | `src/security/url-validator.js` | Blocks private/loopback/metadata targets including hex-normalized IPv4-mapped IPv6 (`::ffff:7f00:1`). |
| **API Origin & Token Protection** | `src/security/api-security.js` | Enforces Origin checks across mutating HTTP methods (`POST`/`PUT`/`PATCH`/`DELETE`) and supports optional `SAYEBAN_API_TOKEN`. |
| **Tor Control Authentication** | `src/tor.js` | Enables `CookieAuthentication 1` and fails fast when required pluggable transport binaries are absent. |
| **Privacy Audit & Panic Mode** | `src/security/privacy-audit.js` | Built-in security posture checks, automatic secret redaction in Black Box exports, and instant **Panic Mode** (`Ctrl+Shift+X`) to drop tunnels, restore system proxy, and wipe logs. |

---

## Quick Start

**Requirements:** Node.js `>= 18`

```bash
git clone <repository-url>
cd sayeban
npm install

# Run web interface on http://127.0.0.1:3000
npm start

# Or launch the Electron desktop app
npm run desktop
```

### Helpful npm Scripts

```bash
npm run dev              # Start web server (node src/web.js)
npm run build            # Syntax check across src/*.js
npm run lint             # Validate JS modules
npm test                 # Run automated test suite (node --test)
npm run engine:fetch     # Download core engine binaries
npm run package:win      # Build portable Windows package
npm run package:linux    # Build portable Linux package
npm run installer:win    # Build Windows installer
npm run installer:linux  # Build Linux installer
```

---

## Command-Line Interface (CLI)

Control Sayeban from scripts, terminals, or task schedulers via `scripts/sayeban-cli.mjs`:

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

---

## Building for Windows & Packaging

Double-click **`build-windows.bat`** (**Smart Builder v3**) on Windows to build a portable bundle with ZIP archive and an elevated TUN launcher (`Run-Sayeban-Admin-TUN.bat`):

- **Persistent Binary Cache** — Stores downloaded `sing-box.exe`, `wintun.dll`, `Tor`, Geo rules, `Xray`, and `Mihomo` in `%LOCALAPPDATA%\Sayeban\build-cache` so subsequent builds check the cache first instead of re-downloading.
- **Pre-flight Status & Timer** — Shows Node.js version, Inno Setup detection, active local proxy (`2080`, `10809`, `10808`, `7890`, `7897`, `1080`), per-binary `READY`/`CACHE`/`MISS` status, cache size in MB, and total elapsed build time.
- **6 Interactive Modes** — Standard Portable + ZIP, Full Multi-Core (+ Xray & Mihomo), Lite Fast Build, Clean Rebuild (keeps cache), Force Refresh Binaries, and Open Binary Cache Folder.

```bat
:: Scripted / CI flags
build-windows.bat /auto
build-windows.bat /auto /all-cores
build-windows.bat /auto /lite
build-windows.bat /auto /proxy=10809 /clean
build-windows.bat /auto /force /cache="D:\SayebanCache"
```

---

## Project Architecture

```text
sayeban/
├── electron/                # Electron desktop shell, tray menu & native notifications
├── public/                  # Bilingual RTL/LTR UI (28 themes, Global Search, PWA)
│   ├── app.js               # Main SPA state, sub-tabs, theme studio & controls
│   ├── ace-ui.js            # ACE Intelligence dashboard & AutoPilot UI
│   ├── sayeban-cloud-ui.js  # Sayeban Cloud Panel v4.0 1-click Cloudflare deploy UI
│   ├── pro-lab.js           # Diagnostics, Forensics & Ops workbench
│   ├── config-editor.js     # Full protocol, TLS/Reality, PattNG & chain editor
│   ├── i18n.js              # Persian (FA) & English (EN) translation dictionaries
│   ├── tooltips.js          # 3-mode contextual tooltips (Full / Medium / Off)
│   └── styles.css           # Architectural theme system & responsive layout
├── scripts/                 # CLI controller, engine fetcher, packager & installers
├── src/
│   ├── core/                # Engine Manager (5 cores), Event Bus, Process Supervisor
│   ├── intelligence/        # ACE Engine, Censorship Detector, Learning Engine, Doctor
│   ├── diagnostics/         # Comprehensive network diagnostics & Black Box
│   ├── security/            # API security, URL validator, Secret Vault, Privacy Audit
│   ├── strategies/          # Honest strategy interface & availability registry
│   ├── server/              # Modular v3 API routes (routes-v3.js)
│   ├── config.js            # sing-box configuration generator
│   ├── xray-config.js       # Xray-core configuration generator
│   ├── mihomo-config.js     # Mihomo (Clash Meta) YAML generator
│   ├── dpi-unblocker.js     # DoH + TLS/HTTP fragmentation proxy
│   ├── forensics.js         # CIDR sweep, Active DPI Lab, leak & jitter analyzers
│   ├── ops-tools.js         # Route tracer, VPS script, relay builder, LAN monitor
│   ├── free-access.js       # VPNGate, free sources, YouTube preset, GFW updater
│   ├── sayeban-cloud-panel.js # Sayeban Cloud Panel generator & Cloudflare API deployer
│   ├── v22-suite.js         # Google 403 checker, NapsternetV, Hysteria2/GoST, reports
│   └── server.js            # Main REST API & live SSE event stream
├── docs/assets/             # README showcase visuals
└── test/                    # Automated Node.js test suites (node --test)
```

---

## Testing

Run the entire automated test suite with zero external test runner dependencies:

```bash
npm test
```

Latest verified suite run: **191 tests total — 189 passed, 0 failed, 2 skipped** covering parsing, multi-core config generation, bootstrap DNS hardening, rule conflict linting, per-site split-tunnel profiles, QUIC/HTTP3 & 5-core benchmarking, E2E encrypted cloud sync, Sayeban Cloud Panel Pro v4.1 (6-tab Worker dashboard, 28 themes, SHA-224, multi-user KV quotas, rotating ProxyIP pool, Telegram webhook, backup/restore, `/health` probe, live KV push, Cloudflare multipart deploy), 28 themes with persistent structural layout, Firefox VPN Windows asset filtering & isolated local SOCKS5 port probing, SlipNet URI/DNS scanner/supervised runners with auto-restart backoff, auto-chain detour cycle guards, SHA-256 binary backup & rollback, GeoIP/GeoSite Loyalsoldier updater, sidecar binary path resolution, multi-source GitHub free feeds with scheduled auto-refresh/prune, 10,000-node bulk filtering, live OS NIC bandwidth monitoring, daily/monthly bandwidth quota rules & auto-disconnect, Windows global hotkeys validation, 1-click IPv6/DNS/WebRTC leak audit endpoint, ISO/IEC 18004 QR code Reed-Solomon & UTF-8 round-trip verification (Versions 1–20), Auto-Healing Watchdog, encrypted portable full-profile bundles, 24-hour stability comparison, traffic flow normalization/DNS enrichment/quick-rules, PattNG, NapsternetV, Google 403 checks, ACE Intelligence v2 (hierarchical learning, 7 usage profiles, predictive failover), honest 0–100 node quality scoring, smart server groups, subscription diffing, privacy audit, calibrated censorship detection, outbound URL guards, secret vault, Tor authentication, hardened process supervision (circuit breaker, jittered backoff, PID-independent health checks), real throughput probing, node secret masking, bilingual FA/EN i18n+tooltip parity, and end-to-end HTTP integration tests.

---

## License

Sayeban is released under the **GPL-3.0-or-later** license. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for upstream core and dependency attributions.
