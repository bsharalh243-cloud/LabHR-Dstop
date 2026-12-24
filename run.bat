@echo off
setlocal
title LabHR - Microsoft Access Offline Launcher

set "ROOT_DIR=%~dp0"

rem The official Windows launcher always uses the Microsoft Access bridge.
rem Never route the installed system to the JSON-only Python preview server.
if exist "%ROOT_DIR%windows-offline\Start-LabHR-Offline.bat" (
  call "%ROOT_DIR%windows-offline\Start-LabHR-Offline.bat"
  exit /b %errorlevel%
)

echo [ERROR] Missing windows-offline\Start-LabHR-Offline.bat.
echo Please restore the complete LabHR installation folder.
pause
exit /b 1
