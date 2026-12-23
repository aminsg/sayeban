@echo off
setlocal EnableExtensions EnableDelayedExpansion
chcp 65001 >nul
cd /d "%~dp0"

:: =====================================================================
:: Sayeban Desktop (Windows x64) - Smart Builder v3 (Persistent Cache)
:: =====================================================================
:: Interactive double-click menu OR silent CLI flags:
::   build-windows.bat /auto                  -> standard build (uses cache)
::   build-windows.bat /auto /all-cores       -> sing-box + Xray + Mihomo
::   build-windows.bat /auto /lite            -> minimal sing-box + wintun
::   build-windows.bat /auto /clean           -> wipe dist/release (keeps cache)
::   build-windows.bat /auto /force           -> re-download latest & refresh cache
::   build-windows.bat /auto /no-tor          -> skip Tor Expert Bundle
::   build-windows.bat /proxy=10809           -> force local HTTP/SOCKS proxy port
::   build-windows.bat /cache="D:\Sayeban"    -> custom persistent cache path
::   build-windows.bat /nopause               -> exit without waiting for key
:: =====================================================================

:: ---- Enable ANSI colors on Windows 10/11 ----
for /f %%E in ('echo prompt $E^| cmd') do set "ESC=%%E"
set "C_RST=%ESC%[0m"
set "C_BOLD=%ESC%[1m"
set "C_DIM=%ESC%[90m"
set "C_TEAL=%ESC%[96m"
set "C_BLUE=%ESC%[94m"
set "C_GREEN=%ESC%[92m"
set "C_YELLOW=%ESC%[93m"
set "C_RED=%ESC%[91m"
set "C_WHITE=%ESC%[97m"

:: ---- Defaults & CLI flag parsing ----
set "AUTO_MODE=0"
set "ALL_CORES=0"
set "LITE_MODE=0"
set "CLEAN_BUILD=0"
set "FORCE_DL=0"
set "NO_TOR=0"
set "PROXY_ARG="
set "SKIP_PAUSE=0"
set "CACHE_ARG="

for %%A in (%*) do (
  set "ARG=%%~A"
  if /I "!ARG!"=="/auto" set "AUTO_MODE=1"
  if /I "!ARG!"=="/all-cores" set "ALL_CORES=1"
  if /I "!ARG!"=="/lite" set "LITE_MODE=1"
  if /I "!ARG!"=="/clean" set "CLEAN_BUILD=1"
  if /I "!ARG!"=="/force" set "FORCE_DL=1"
  if /I "!ARG!"=="/no-tor" set "NO_TOR=1"
  if /I "!ARG!"=="/nopause" set "SKIP_PAUSE=1"
  if /I "!ARG:~0,7!"=="/proxy=" set "PROXY_ARG=!ARG:~7!"
  if /I "!ARG:~0,7!"=="/cache=" set "CACHE_ARG=!ARG:~7!"
)

:: ---- Resolve persistent Windows binary cache folder ----
if not "!CACHE_ARG!"=="" (
  set "CACHE_DIR=!CACHE_ARG!"
) else if not "!SAYEBAN_CACHE_DIR!"=="" (
  set "CACHE_DIR=!SAYEBAN_CACHE_DIR!"
) else if not "!LOCALAPPDATA!"=="" (
  set "CACHE_DIR=!LOCALAPPDATA!\Sayeban\build-cache"
) else (
  set "CACHE_DIR=%USERPROFILE%\.sayeban-build-cache"
)
set "SAYEBAN_CACHE_DIR=!CACHE_DIR!"
set "CACHE_BIN=!CACHE_DIR!\bin\win32-x64"
set "CACHE_RULES=!CACHE_DIR!\rules"
set "RES_BIN=%~dp0resources\bin\win32-x64"
set "RES_RULES=%~dp0resources\rules"

:: ---- Read app version from package.json ----
set "APP_VER=3.x"
where node >nul 2>&1
if not errorlevel 1 (
  for /f "tokens=*" %%v in ('node -p "try{require('./package.json').version}catch(e){'3.x'}" 2^>nul') do set "APP_VER=%%v"
)

title Sayeban v!APP_VER! - Windows Smart Builder

:: ---- Capture start time ----
for /f "tokens=*" %%t in ('powershell -NoProfile -Command "[int][double]::Parse((Get-Date -UFormat %%s))" 2^>nul') do set "START_EPOCH=%%t"

:: ---- Draw Header Banner ----
cls
echo.
echo %C_TEAL%  ====================================================================%C_RST%
echo %C_TEAL%  %C_BOLD%   ____    _  __   _______ ____    _    _   _%C_RST%
echo %C_TEAL%  %C_BOLD%  / ___^|  / \ \ \ / / ____^| __ ^)  / \  ^| \ ^| ^|%C_RST%
echo %C_TEAL%  %C_BOLD%  \___ \ / _ \ \ V /^|  _^| ^|  _ \ / _ \ ^|  \^| ^|%C_RST%
echo %C_TEAL%  %C_BOLD%   ___^) / ___ \ ^| ^| ^| ^|___^| ^|_^) / ___ \^| ^|\  ^|%C_RST%
echo %C_TEAL%  %C_BOLD%  ^|____/_/   \_\^|_^| ^|_____^|____/_/   \_\_^| \_^|%C_RST%
echo %C_WHITE%           Sayeban Desktop Builder  %C_DIM%^|%C_WHITE%  v!APP_VER!  %C_DIM%^|%C_WHITE%  Windows x64%C_RST%
echo %C_TEAL%  ====================================================================%C_RST%
echo.

:: ---- 1. Verify Node.js & npm ----
where node >nul 2>&1
if errorlevel 1 (
  echo   %C_RED%[ERROR]%C_RST% Node.js was not found in PATH.
  echo   Download Node.js LTS from: %C_TEAL%https://nodejs.org/%C_RST%
  echo   Install it, reopen this file, and try again.
  goto :fail
)
where npm >nul 2>&1
if errorlevel 1 (
  echo   %C_RED%[ERROR]%C_RST% npm was not found. Please reinstall Node.js LTS.
  goto :fail
)
for /f "tokens=*" %%v in ('node -v') do set "NODE_VER=%%v"
for /f "tokens=1 delims=." %%m in ("!NODE_VER:v=!") do set "NODE_MAJOR=%%m"
if !NODE_MAJOR! LSS 18 (
  echo   %C_RED%[ERROR]%C_RST% Node.js 18 or newer is required. Found: !NODE_VER!
  goto :fail
)

:: ---- Check optional Inno Setup ----
set "HAS_ISCC=%C_DIM%Not installed (ZIP only)%C_RST%"
where iscc >nul 2>&1
if not errorlevel 1 set "HAS_ISCC=%C_GREEN%Installed (Setup.exe enabled)%C_RST%"

:: ---- 2. Auto-detect local proxy if not set ----
if "!PROXY_ARG!"=="" (
  if not "!SAYEBAN_PROXY!"=="" (
    set "PROXY_ARG=!SAYEBAN_PROXY!"
  ) else if not "!HTTPS_PROXY!"=="" (
    set "PROXY_ARG=!HTTPS_PROXY!"
  ) else (
    for %%P in (2080 10809 10808 7890 7897 1080) do (
      if "!PROXY_ARG!"=="" (
        powershell -NoProfile -Command "try { $c = New-Object Net.Sockets.TcpClient('127.0.0.1', %%P); $c.Close(); exit 0 } catch { exit 1 }" >nul 2>&1
        if !errorlevel! equ 0 set "PROXY_ARG=%%P"
      )
    )
  )
)
if not "!PROXY_ARG!"=="" (
  set "SAYEBAN_PROXY=!PROXY_ARG!"
  set "PROXY_LABEL=%C_GREEN%127.0.0.1:!PROXY_ARG!%C_RST%"
) else (
  set "PROXY_LABEL=%C_DIM%Direct (no local proxy detected)%C_RST%"
)

:: ---- Prepare cache folders & measure cache status ----
if not exist "!CACHE_BIN!" mkdir "!CACHE_BIN!" >nul 2>&1
if not exist "!CACHE_RULES!" mkdir "!CACHE_RULES!" >nul 2>&1

call :check_status "sing-box.exe" "!RES_BIN!\sing-box.exe" "!CACHE_BIN!\sing-box.exe" ST_SB
call :check_status "wintun.dll"   "!RES_BIN!\wintun.dll"   "!CACHE_BIN!\wintun.dll"   ST_WT
call :check_status "tor.exe"      "!RES_BIN!\tor\tor.exe"  "!CACHE_BIN!\tor\tor.exe"  ST_TOR
call :check_status "xray.exe"     "!RES_BIN!\xray.exe"     "!CACHE_BIN!\xray.exe"     ST_XR
call :check_status "mihomo.exe"   "!RES_BIN!\mihomo.exe"   "!CACHE_BIN!\mihomo.exe"   ST_MH
call :check_status "geoip-ir.srs" "!RES_RULES!\geoip-ir.srs" "!CACHE_RULES!\geoip-ir.srs" ST_RL

set "CACHE_MB=0.0"
for /f "tokens=*" %%s in ('powershell -NoProfile -Command "$d='!CACHE_DIR!'; if(Test-Path $d){$b=(Get-ChildItem $d -Recurse -File -EA SilentlyContinue | Measure-Object Length -Sum).Sum; if(-not $b){$b=0}; '{0:N1}' -f ($b/1MB)}else{'0.0'}" 2^>nul') do set "CACHE_MB=%%s"

:: ---- Pre-flight System & Cache Summary ----
:menu
echo   %C_BOLD%Environment Summary%C_RST%
echo   %C_DIM%--------------------------------------------------------------------%C_RST%
echo     Node.js      : %C_GREEN%!NODE_VER!%C_RST%
echo     Inno Setup   : !HAS_ISCC!
echo     Proxy        : !PROXY_LABEL!
echo     Cache Folder : %C_BLUE%!CACHE_DIR!%C_RST% %C_DIM%(!CACHE_MB! MB)%C_RST%
echo.
echo   %C_BOLD%Binary Cache Status%C_RST%
echo   %C_DIM%--------------------------------------------------------------------%C_RST%
echo     sing-box.exe : !ST_SB!     wintun.dll   : !ST_WT!
echo     tor.exe      : !ST_TOR!     xray.exe     : !ST_XR!
echo     mihomo.exe   : !ST_MH!     geo rules    : !ST_RL!
echo   %C_DIM%--------------------------------------------------------------------%C_RST%
echo.

:: ---- 3. Interactive Menu ----
if "!AUTO_MODE!"=="0" (
  echo   %C_BOLD%Select Build Mode%C_RST% %C_DIM%^(Press Enter for Standard^):%C_RST%
  echo     %C_TEAL%[1]%C_RST% Standard Portable + ZIP  %C_DIM%^(sing-box + wintun + Tor + Geo rules^)%C_RST%
  echo     %C_TEAL%[2]%C_RST% Full Multi-Core + ZIP    %C_DIM%^(adds Xray-core + Mihomo Clash Meta^)%C_RST%
  echo     %C_TEAL%[3]%C_RST% Lite Fast Build + ZIP    %C_DIM%^(sing-box + wintun only, smallest size^)%C_RST%
  echo     %C_TEAL%[4]%C_RST% Clean Rebuild            %C_DIM%^(clears dist/release, keeps cache!^)%C_RST%
  echo     %C_YELLOW%[5]%C_RST% Refresh Binaries         %C_DIM%^(force re-download latest into cache^)%C_RST%
  echo     %C_BLUE%[6]%C_RST% Open Binary Cache Folder %C_DIM%^(inspect or drop files manually^)%C_RST%
  echo.
  set "CHOICE=1"
  set /p "CHOICE=  Choose [1-6] (default 1): "
  if "!CHOICE!"=="2" set "ALL_CORES=1"
  if "!CHOICE!"=="3" (
    set "LITE_MODE=1"
    set "NO_TOR=1"
  )
  if "!CHOICE!"=="4" set "CLEAN_BUILD=1"
  if "!CHOICE!"=="5" (
    set "FORCE_DL=1"
    set "ALL_CORES=1"
  )
  if "!CHOICE!"=="6" (
    start "" explorer.exe "!CACHE_DIR!"
    echo.
    goto :menu
  )
)

echo.
if "!LITE_MODE!"=="1" (
  set "SAYEBAN_LIGHT_BUNDLE=1"
  set "NO_TOR=1"
)

:: ---- Step 1: Optional clean of dist\ and release\ (cache is preserved!) ----
if "!CLEAN_BUILD!"=="1" (
  echo   %C_YELLOW%[1/5]%C_RST% Cleaning previous dist\ and release\ folders ^(cache kept^)...
  if exist "dist\Sayeban-win32-x64" rmdir /s /q "dist\Sayeban-win32-x64"
  if exist "release\Sayeban-v!APP_VER!-win32-x64" rmdir /s /q "release\Sayeban-v!APP_VER!-win32-x64"
) else (
  echo   %C_TEAL%[1/5]%C_RST% Build workspace ready ^(cache preserved^).
)

:: ---- Step 2: Dependencies ----
if not exist "node_modules\@electron\packager" (
  echo   %C_TEAL%[2/5]%C_RST% Installing npm dependencies...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo   %C_RED%[ERROR]%C_RST% npm install failed. Check internet/proxy and retry.
    goto :fail
  )
) else (
  echo   %C_TEAL%[2/5]%C_RST% Dependencies already installed. %C_GREEN%[OK]%C_RST%
)

:: ---- Step 3: Restore from cache / download missing binaries ----
set "FETCH_FLAGS=win32 x64"
if "!ALL_CORES!"=="1" set "FETCH_FLAGS=!FETCH_FLAGS! --all-cores"
if "!NO_TOR!"=="1" set "FETCH_FLAGS=!FETCH_FLAGS! --no-tor"
if "!FORCE_DL!"=="1" set "FETCH_FLAGS=!FETCH_FLAGS! --force"
if not "!PROXY_ARG!"=="" set "FETCH_FLAGS=!FETCH_FLAGS! --proxy=!PROXY_ARG!"

set "NEED_FETCH=0"
if "!FORCE_DL!"=="1" set "NEED_FETCH=1"
if not exist "!RES_BIN!\sing-box.exe" set "NEED_FETCH=1"
if not exist "!RES_BIN!\wintun.dll" set "NEED_FETCH=1"
if "!NO_TOR!"=="0" (
  if not exist "!RES_BIN!\tor\tor.exe" set "NEED_FETCH=1"
)
if not exist "!RES_RULES!\geoip-ir.srs" set "NEED_FETCH=1"
if not exist "!RES_RULES!\geosite-ir.srs" set "NEED_FETCH=1"
if "!ALL_CORES!"=="1" (
  if not exist "!RES_BIN!\xray.exe" set "NEED_FETCH=1"
  if not exist "!RES_BIN!\mihomo.exe" set "NEED_FETCH=1"
)

:: Even if resources/ already exists, mirror them into cache so future clones skip downloads
if "!FORCE_DL!"=="0" (
  call :sync_cache_pair "!RES_BIN!\sing-box.exe" "!CACHE_BIN!\sing-box.exe"
  call :sync_cache_pair "!RES_BIN!\libcronet.dll" "!CACHE_BIN!\libcronet.dll"
  call :sync_cache_pair "!RES_BIN!\wintun.dll"   "!CACHE_BIN!\wintun.dll"
  call :sync_cache_pair "!RES_BIN!\xray.exe"     "!CACHE_BIN!\xray.exe"
  call :sync_cache_pair "!RES_BIN!\mihomo.exe"   "!CACHE_BIN!\mihomo.exe"
  call :sync_cache_pair "!RES_RULES!\geoip-ir.srs"   "!CACHE_RULES!\geoip-ir.srs"
  call :sync_cache_pair "!RES_RULES!\geosite-ir.srs" "!CACHE_RULES!\geosite-ir.srs"
  call :sync_cache_pair "!RES_RULES!\geosite-category-ads-all.srs" "!CACHE_RULES!\geosite-category-ads-all.srs"
  if exist "!RES_BIN!\tor\tor.exe" if not exist "!CACHE_BIN!\tor\tor.exe" xcopy /E /I /Y "!RES_BIN!\tor" "!CACHE_BIN!\tor" >nul 2>&1
)

if "!NEED_FETCH!"=="1" (
  echo   %C_TEAL%[3/5]%C_RST% Preparing Windows core binaries ^(cache checked first^)...
  call node scripts\fetch-engine.mjs !FETCH_FLAGS!
  if errorlevel 1 (
    echo.
    echo   %C_RED%[ERROR]%C_RST% Failed to fetch core binaries.
    echo   Tip: Start a VPN/proxy or pass %C_YELLOW%/proxy=PORT%C_RST%, e.g.:
    echo        build-windows.bat /proxy=10809
    echo   Or drop downloaded binaries directly into:
    echo        !CACHE_BIN!
    goto :fail
  )
) else (
  echo   %C_TEAL%[3/5]%C_RST% All required core binaries ready from disk/cache. %C_GREEN%[SKIP DOWNLOAD]%C_RST%
)

:: ---- Step 4: Package Electron app ----
echo   %C_TEAL%[4/5]%C_RST% Packaging portable Electron app ^(dist\Sayeban-win32-x64^)...
if "!LITE_MODE!"=="1" (
  call npm run package:win:lite
) else (
  call npm run package:win
)
if errorlevel 1 (
  echo   %C_RED%[ERROR]%C_RST% Packaging failed. Review errors above.
  goto :fail
)

set "OUT_DIR=%~dp0dist\Sayeban-win32-x64"
set "OUT_EXE=%OUT_DIR%\Sayeban.exe"
if not exist "%OUT_EXE%" (
  echo   %C_RED%[ERROR]%C_RST% Sayeban.exe was not found after packaging.
  goto :fail
)

:: ---- Step 5: Build structured release folder + ZIP (+ optional Setup.exe) ----
echo   %C_TEAL%[5/5]%C_RST% Building structured release package ^(release\Sayeban-v!APP_VER!-win32-x64^)...
if "!LITE_MODE!"=="1" (
  call node scripts\build-installer.mjs win32 x64 --lite
) else (
  call node scripts\build-installer.mjs win32 x64
)
if errorlevel 1 (
  echo   %C_YELLOW%[WARN]%C_RST% Installer step reported a warning; dist\ folder is ready.
)

:: ---- Final Summary ----
set "REL_DIR=%~dp0release"
set "ZIP_PATH=%REL_DIR%\Sayeban-v!APP_VER!-win32-x64-portable.zip"
set "ZIP_SIZE=N/A"
if exist "%ZIP_PATH%" (
  for /f "tokens=*" %%z in ('powershell -NoProfile -Command "'{0:N1} MB' -f ((Get-Item '%ZIP_PATH%').Length/1MB)" 2^>nul') do set "ZIP_SIZE=%%z"
)

set "ELAPSED_TXT="
if defined START_EPOCH (
  for /f "tokens=*" %%e in ('powershell -NoProfile -Command "$e=[int][double]::Parse((Get-Date -UFormat %%s)) - !START_EPOCH!; if($e -lt 0){$e=0}; $m=[int][math]::Floor($e/60); $s=$e%%60; '{0}m {1}s' -f $m, $s" 2^>nul') do set "ELAPSED_TXT=%%e"
)

echo.
echo %C_GREEN%  ====================================================================%C_RST%
echo %C_GREEN%  %C_BOLD%   BUILD COMPLETED SUCCESSFULLY!%C_RST%
echo %C_GREEN%  ====================================================================%C_RST%
echo     Version        : %C_WHITE%v!APP_VER!%C_RST%
if not "!ELAPSED_TXT!"=="" echo     Build Time     : %C_WHITE%!ELAPSED_TXT!%C_RST%
echo     App Folder     : %C_TEAL%%OUT_DIR%%C_RST%
echo     Release Folder : %C_TEAL%%REL_DIR%%C_RST%
if exist "%ZIP_PATH%" echo     Portable ZIP   : %C_WHITE%Sayeban-v!APP_VER!-win32-x64-portable.zip ^(!ZIP_SIZE!^)%C_RST%
echo     Binary Cache   : %C_BLUE%!CACHE_DIR!%C_RST%
echo.
echo   %C_DIM%Tip: Run Run-Admin-TUN.bat inside the release folder for full TUN%C_RST%
echo   %C_DIM%     mode, or Sayeban.exe directly for System Proxy mode.%C_RST%
echo %C_GREEN%  ====================================================================%C_RST%
echo.

if "!AUTO_MODE!"=="0" (
  set "OPEN_REL=Y"
  set /p "OPEN_REL=  Open release folder in Explorer? [Y/n]: "
  if /I not "!OPEN_REL!"=="N" (
    if exist "%REL_DIR%" (
      start "" explorer.exe "%REL_DIR%"
    ) else (
      start "" explorer.exe "%OUT_DIR%"
    )
  )
)
if "!SKIP_PAUSE!"=="0" pause
exit /b 0

:: ---- Helper: Check file status (READY / CACHE / MISS) ----
:check_status
set "_res=%~2"
set "_cch=%~3"
if exist "%_res%" (
  set "%~4=%C_GREEN%READY%C_RST%"
) else if exist "%_cch%" (
  set "%~4=%C_TEAL%CACHE%C_RST%"
) else (
  set "%~4=%C_YELLOW%MISS %C_RST%"
)
exit /b 0

:: ---- Helper: Mirror file between project resources and persistent cache ----
:sync_cache_pair
set "_p_res=%~1"
set "_p_cch=%~2"
if exist "%_p_res%" (
  if not exist "%_p_cch%" copy /Y "%_p_res%" "%_p_cch%" >nul 2>&1
)
exit /b 0

:fail
echo.
echo %C_RED%  ====================================================================%C_RST%
echo %C_RED%  %C_BOLD%   BUILD FAILED - Please review the error message above.%C_RST%
echo %C_RED%  ====================================================================%C_RST%
echo.
if "!SKIP_PAUSE!"=="0" pause
exit /b 1
