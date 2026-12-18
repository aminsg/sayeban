@echo off
setlocal EnableExtensions EnableDelayedExpansion
chcp 65001 >nul
cd /d "%~dp0"

title Sayeban - Smart Windows Builder v2

:: =====================================================================
:: Sayeban Desktop (Windows x64) - Enhanced 1-Click Builder
:: Supports double-click interactive mode OR silent flags:
::   build-windows.bat /auto                 -> standard fast build
::   build-windows.bat /auto /all-cores /zip -> include Xray+Mihomo + ZIP
::   build-windows.bat /proxy=2080           -> force local proxy port
::   build-windows.bat /clean                -> clean previous dist folder
:: =====================================================================

set "AUTO_MODE=0"
set "ALL_CORES=0"
set "MAKE_ZIP=1"
set "CLEAN_BUILD=0"
set "PROXY_ARG="
set "SKIP_PAUSE=0"

for %%A in (%*) do (
  set "ARG=%%~A"
  if /I "!ARG!"=="/auto" set "AUTO_MODE=1"
  if /I "!ARG!"=="/all-cores" set "ALL_CORES=1"
  if /I "!ARG!"=="/no-zip" set "MAKE_ZIP=0"
  if /I "!ARG!"=="/zip" set "MAKE_ZIP=1"
  if /I "!ARG!"=="/clean" set "CLEAN_BUILD=1"
  if /I "!ARG!"=="/nopause" set "SKIP_PAUSE=1"
  if /I "!ARG:~0,7!"=="/proxy=" set "PROXY_ARG=!ARG:~7!"
)

echo.
echo ============================================================
echo   Sayeban Desktop (Windows x64) - Smart Builder v2
echo ============================================================
echo.

:: ---- 1. Check Node.js & npm ----
where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js not found.
  echo Download Node.js LTS from: https://nodejs.org/
  echo Install it, then double-click build-windows.bat again.
  goto :fail
)
where npm >nul 2>&1
if errorlevel 1 (
  echo [ERROR] npm not found. Please reinstall Node.js LTS.
  goto :fail
)

for /f "tokens=*" %%v in ('node -v') do set "NODE_VER=%%v"
for /f "tokens=1 delims=." %%m in ("!NODE_VER:v=!") do set "NODE_MAJOR=%%m"
echo [OK] Node.js: !NODE_VER!
if !NODE_MAJOR! LSS 18 (
  echo [ERROR] Node.js 18 or newer is required. Found: !NODE_VER!
  goto :fail
)

:: ---- 2. Auto-detect running local proxy if none provided ----
if "!PROXY_ARG!"=="" (
  if not "!SAYEBAN_PROXY!"=="" (
    set "PROXY_ARG=!SAYEBAN_PROXY!"
  ) else if not "!HTTPS_PROXY!"=="" (
    set "PROXY_ARG=!HTTPS_PROXY!"
  ) else (
    for %%P in (2080 10809 10808 7890 7897) do (
      if "!PROXY_ARG!"=="" (
        powershell -NoProfile -Command "try { $c = New-Object Net.Sockets.TcpClient('127.0.0.1', %%P); $c.Close(); exit 0 } catch { exit 1 }" >nul 2>&1
        if !errorlevel! equ 0 (
          set "PROXY_ARG=%%P"
          echo [INFO] Detected active local proxy on port %%P
        )
      )
    )
  )
)
if not "!PROXY_ARG!"=="" (
  set "SAYEBAN_PROXY=!PROXY_ARG!"
  echo [INFO] Using proxy setting: !PROXY_ARG!
)

:: ---- 3. Quick Interactive Choice Menu (skipped with /auto) ----
if "!AUTO_MODE!"=="0" (
  echo.
  echo Choose build preset ^(press Enter for option 1^):
  echo   [1] Standard portable build ^(sing-box + wintun + Tor + Geo rules + ZIP^)
  echo   [2] Full multi-core build ^(adds Xray-core + Mihomo Clash Meta + ZIP^)
  echo   [3] Clean rebuild ^(deletes old dist\ first, then Standard build^)
  echo.
  set "CHOICE=1"
  set /p "CHOICE=Enter 1, 2, or 3 [1]: "
  if "!CHOICE!"=="2" set "ALL_CORES=1"
  if "!CHOICE!"=="3" set "CLEAN_BUILD=1"
)

echo.
if "!CLEAN_BUILD!"=="1" (
  if exist "dist\Sayeban-win32-x64" (
    echo [0/4] Cleaning previous dist\Sayeban-win32-x64...
    rmdir /s /q "dist\Sayeban-win32-x64"
  )
)

:: ---- 4. Install dependencies if missing ----
if not exist "node_modules\@electron\packager" (
  echo [1/4] Installing dependencies ^(npm install^)...
  call npm install
  if errorlevel 1 (
    echo [ERROR] npm install failed. Check internet/proxy and retry.
    goto :fail
  )
) else (
  echo [1/4] Dependencies already installed.
)

:: ---- 5. Download required Windows engine binaries ----
set "FETCH_FLAGS=win32 x64"
if "!ALL_CORES!"=="1" set "FETCH_FLAGS=!FETCH_FLAGS! --all-cores"
if not "!PROXY_ARG!"=="" set "FETCH_FLAGS=!FETCH_FLAGS! --proxy=!PROXY_ARG!"

set "NEED_FETCH=0"
if not exist "resources\bin\win32-x64\sing-box.exe" set "NEED_FETCH=1"
if "!ALL_CORES!"=="1" (
  if not exist "resources\bin\win32-x64\xray.exe" set "NEED_FETCH=1"
  if not exist "resources\bin\win32-x64\mihomo.exe" set "NEED_FETCH=1"
)

if "!NEED_FETCH!"=="1" (
  echo [2/4] Downloading Windows core binaries ^(!FETCH_FLAGS!^)...
  call node scripts\fetch-engine.mjs !FETCH_FLAGS!
  if errorlevel 1 (
    echo [ERROR] Failed to download core binaries.
    echo Tip: Connect a VPN or pass /proxy=PORT, e.g.:
    echo   build-windows.bat /proxy=10809
    goto :fail
  )
) else (
  echo [2/4] Windows core binaries already ready.
)

:: ---- 6. Package portable Windows app ----
echo [3/4] Building portable Windows executable ^(dist\Sayeban-win32-x64^)...
call npm run package:win
if errorlevel 1 (
  echo [ERROR] Packaging failed. See errors above.
  goto :fail
)

set "OUT_DIR=%~dp0dist\Sayeban-win32-x64"
set "OUT_EXE=%OUT_DIR%\Sayeban.exe"
if not exist "%OUT_EXE%" (
  echo [ERROR] Sayeban.exe not found after packaging: %OUT_EXE%
  goto :fail
)

:: ---- 7. Build Hiddify-style structured package (+ ZIP & optional Setup.exe) ----
echo [4/4] Creating structured foldered package ^(release\Sayeban-v*-win32-x64^)...
call node scripts\build-installer.mjs win32 x64
if errorlevel 1 (
  echo [WARN] Structured installer step returned a warning; dist\ folder is ready.
)

set "REL_DIR=%~dp0release"
echo.
echo ============================================================
echo   BUILD SUCCEEDED!
echo   App Folder    : %OUT_DIR%
echo   Executable    : %OUT_EXE%
echo   Release Folder: %REL_DIR%
echo   Tip: Use Run-Admin-TUN.bat inside the release folder for
echo        Full-System TUN mode, or Sayeban.exe for System Proxy.
echo ============================================================
echo.

if "!AUTO_MODE!"=="0" (
  if exist "%REL_DIR%" (
    start "" explorer.exe "%REL_DIR%"
  ) else (
    start "" explorer.exe "%OUT_DIR%"
  )
)
if "!SKIP_PAUSE!"=="0" pause
exit /b 0

:fail
echo.
if "!SKIP_PAUSE!"=="0" pause
exit /b 1
