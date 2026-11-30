@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1" %*
set "launchExit=%errorlevel%"
if "%~1"=="" pause
exit /b %launchExit%
