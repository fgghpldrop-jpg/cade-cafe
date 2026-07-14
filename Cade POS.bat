@echo off
setlocal
chcp 65001 >nul
title Cade POS
cd /d "%~dp0"

echo.
echo  Starting Cade POS...
echo.

call "%~dp0"1-Infra.bat /nopause
if errorlevel 1 goto fail

call "%~dp0"2-API.bat /nopause
if errorlevel 1 goto fail

echo  Opening POS window...
if exist "%~dp0Cade-POS.exe" (
  start "" "%~dp0Cade-POS.exe"
) else (
  start "Cade POS App" cmd /k "cd /d "%~dp0" && npm run start -w @cade/pos-desktop"
)

echo.
echo  Log in with cashier email. Org code optional if one cafe.
echo.
if /I "%~1"=="/nopause" exit /b 0
ping -n 4 127.0.0.1 >nul
exit /b 0

:fail
echo  Failed.
pause
exit /b 1
