@echo off
setlocal
title LabHR - Create Desktop Icon (One-Time Setup)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Create-Desktop-Icon.ps1"
echo.
pause
