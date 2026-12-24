@echo off
setlocal
title LabHR - Offline Access Launcher

set "SCRIPT_DIR=%~dp0"
set "WEBAPP_INDEX=%SCRIPT_DIR%web-app\index.html"
set "DIST_INDEX=%SCRIPT_DIR%..\dist\index.html"
set "ALT_DIST_INDEX=%SCRIPT_DIR%dist\index.html"

if not exist "%WEBAPP_INDEX%" (
  if not exist "%DIST_INDEX%" (
    if not exist "%ALT_DIST_INDEX%" (
      echo.
      echo [ERROR] Could not find web-app\index.html or dist\index.html.
      echo Please make sure the complete "windows-offline" folder is copied.
      echo.
      pause
      exit /b 1
    )
  )
)

rem Auto-detect matching PowerShell bitness (64-bit vs 32-bit) for ACE OLEDB (Access)
set "PS_EXE=powershell.exe"
set "PS_64=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
set "PS_32=%SystemRoot%\SysWOW64\WindowsPowerShell\v1.0\powershell.exe"

if exist "%PS_64%" (
  "%PS_64%" -NoProfile -ExecutionPolicy Bypass -Command "$e = New-Object System.Data.OleDb.OleDbEnumerator; $r = $e.GetElements() | Where-Object { $_.SOURCES_NAME -like 'Microsoft.ACE.OLEDB.*' }; if ($r) { exit 0 } else { exit 1 }" >nul 2>&1
  if not errorlevel 1 (
    set "PS_EXE=%PS_64%"
  ) else (
    if exist "%PS_32%" (
      "%PS_32%" -NoProfile -ExecutionPolicy Bypass -Command "$e = New-Object System.Data.OleDb.OleDbEnumerator; $r = $e.GetElements() | Where-Object { $_.SOURCES_NAME -like 'Microsoft.ACE.OLEDB.*' }; if ($r) { exit 0 } else { exit 1 }" >nul 2>&1
      if not errorlevel 1 (
        echo [INFO] Detected 32-bit Microsoft Access Engine - using 32-bit PowerShell bridge.
        set "PS_EXE=%PS_32%"
      )
    )
  )
)

"%PS_EXE%" -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT_DIR%start-offline.ps1"
if errorlevel 1 (
  echo.
  echo [ERROR] Local Access server exited with an error. Press any key to close.
  pause
)
