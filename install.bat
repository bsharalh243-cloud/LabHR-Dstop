@echo off
setlocal
title LabHR - Quick Install

set "ROOT_DIR=%~dp0"

if exist "%ROOT_DIR%windows-offline\Install-LabHR.bat" (
  call "%ROOT_DIR%windows-offline\Install-LabHR.bat"
  exit /b %errorlevel%
)

echo [ERROR] Missing windows-offline\Install-LabHR.bat.
echo Restore the complete LabHR package, including windows-offline\.
pause
exit /b 1
