@echo off
setlocal EnableExtensions EnableDelayedExpansion
chcp 65001 >nul
cd /d "%~dp0"

title Sayeban - 1-Click Windows Builder

echo ========================================================
echo   Sayeban Desktop (Windows x64) - 1-Click Builder
echo ========================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js was not found in your PATH.
  echo Please install Node.js LTS from: https://nodejs.org/
  echo After installing, double-click this file again.
  echo.
  pause
  exit /b 1
)

where npm >nul 2>&1
if errorlevel 1 (
  echo [ERROR] npm was not found in your PATH.
  echo Please reinstall Node.js LTS from: https://nodejs.org/
  echo.
  pause
  exit /b 1
)

for /f "tokens=*" %%v in ('node -v') do set "NODE_VER=%%v"
echo [OK] Node.js detected: %NODE_VER%
echo.

if not exist "node_modules\@electron\packager" (
  echo [1/3] Installing project dependencies ^(npm install^)...
  call npm install
  if errorlevel 1 (
    echo.
    echo [ERROR] npm install failed.
    echo If GitHub/npm is slow or blocked, connect a VPN or set:
    echo   set HTTPS_PROXY=http://127.0.0.1:2080
    echo and run this script again.
    echo.
    pause
    exit /b 1
  )
) else (
  echo [1/3] Dependencies already installed. Skipping npm install.
)
echo.

if not exist "resources\bin\win32-x64\sing-box.exe" (
  echo [2/3] Downloading Windows core ^(sing-box, wintun, Tor, Geo rules^)...
  call npm run engine:fetch -- win32 x64
  if errorlevel 1 (
    echo.
    echo [ERROR] Failed to download Windows core binaries.
    echo If GitHub is filtered in your network, connect an active VPN or set:
    echo   set SAYEBAN_PROXY=http://127.0.0.1:2080
    echo before running build-windows.bat.
    echo.
    pause
    exit /b 1
  )
) else (
  echo [2/3] Windows core binaries already present. Skipping download.
)
echo.

echo [3/3] Packaging portable Windows app ^(dist\Sayeban-win32-x64^)...
call npm run package:win
if errorlevel 1 (
  echo.
  echo [ERROR] Windows packaging failed. Check the messages above.
  echo.
  pause
  exit /b 1
)

set "OUT_EXE=%~dp0dist\Sayeban-win32-x64\Sayeban.exe"
if not exist "%OUT_EXE%" (
  echo.
  echo [ERROR] Packaging finished, but Sayeban.exe was not found at:
  echo   %OUT_EXE%
  echo.
  pause
  exit /b 1
)

echo.
echo ========================================================
echo   SUCCESS! Your Windows build is ready:
echo   %OUT_EXE%
echo ========================================================
echo.
start "" explorer.exe "%~dp0dist\Sayeban-win32-x64"
pause
exit /b 0
