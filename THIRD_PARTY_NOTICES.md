# Third-party notices

Sayeban bundles and/or depends on the following third-party components.

## sing-box 1.14.9

- Project: https://github.com/SagerNet/sing-box
- License: GNU General Public License v3.0 or later (GPL-3.0-or-later)
- Files bundled: `resources/bin/<platform>-<arch>/sing-box` (or `sing-box.exe`), `libcronet.so` / `libcronet.dll`, `LICENSE`.
- Source code for sing-box is available at the project URL above. Because Sayeban distributes the sing-box binary, the complete corresponding source of sing-box 1.14.9 is available from the upstream release page:
  https://github.com/SagerNet/sing-box/releases/tag/v1.14.9

## Wintun 0.14.1 (Windows only)

- Project: https://www.wintun.net/
- Copyright (c) 2018-2021 WireGuard LLC. All Rights Reserved.
- License: see `resources/bin/win32-x64/wintun-LICENSE.txt` (prebuilt binaries are distributed under the GPLv2 / WireGuard project terms; the DLL itself is provided by wintun.net).
- File bundled: `resources/bin/win32-x64/wintun.dll`.

## Electron

- Project: https://www.electronjs.org/
- License: MIT
- Used as the desktop application shell (devDependency; packaged by `@electron/packager`).

## @electron/packager

- Project: https://github.com/electron/packager
- License: BSD-2-Clause
- Build-time tool only.

## Vazirmatn font

- Project: https://github.com/rastikerdar/vazirmatn
- License: SIL Open Font License 1.1
- Files: `public/fonts/vazirmatn-*.woff2`.

## Seed domain lists

- `resources/seed/iran-domains.txt` and `resources/seed/ads-domains.txt` are project-maintained seed lists. Review and update them as needed before redistribution.
