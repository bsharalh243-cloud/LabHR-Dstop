@echo off
setlocal
title LabHR - Complete One-Click Windows Setup

set "SCRIPT_DIR=%~dp0"
set "WEBAPP_INDEX=%SCRIPT_DIR%web-app\index.html"
set "PS_ICON=%SCRIPT_DIR%Create-Desktop-Icon.ps1"
set "PS_START=%SCRIPT_DIR%start-offline.ps1"
set "VBS_LAUNCH=%SCRIPT_DIR%launch-hidden.vbs"

echo ================================================================
echo   LabHR System - One-Click Windows Browser Setup (Offline)
echo ================================================================
echo.

if not exist "%WEBAPP_INDEX%" (
  echo [ERROR] Missing web-app\index.html!
  echo Please copy the ENTIRE "windows-offline" folder first.
  echo.
  pause
  exit /b 1
)

if not exist "%PS_START%" (
  echo [ERROR] Missing start-offline.ps1!
  pause
  exit /b 1
)

echo [1/3] Creating native launcher (LabHR.exe) and Desktop icon...
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%PS_ICON%"
if errorlevel 1 (
  echo [WARN] Desktop icon step reported an issue. You can still launch directly.
)

echo.
echo [2/3] Checking installed browser (Chrome / Edge)...
set "FOUND_BROWSER=0"
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "FOUND_BROWSER=1"
if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" set "FOUND_BROWSER=1"
if exist "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe" set "FOUND_BROWSER=1"
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "FOUND_BROWSER=1"
if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "FOUND_BROWSER=1"
if "%FOUND_BROWSER%"=="1" (
  echo [OK] Supported browser detected.
) else (
  echo [INFO] Chrome/Edge not found in default paths - will use system default browser.
)

echo.
echo [3/3] Starting local server and opening LabHR in your browser...
if exist "%VBS_LAUNCH%" (
  wscript.exe "%VBS_LAUNCH%"
) else (
  start "" "%SCRIPT_DIR%Start-LabHR-Offline.bat"
)

echo.
echo [DONE] LabHR is launching in your browser now!
echo Next time, just double-click the Desktop icon.
echo Do NOT open web-app\index.html directly by double-clicking it.
echo.
timeout /t 4 >nul
