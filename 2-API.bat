@echo off
setlocal
chcp 65001 >nul
title Cade - API
cd /d "%~dp0"

echo.
echo ========================================
echo  Cade API  http://127.0.0.1:3001
echo ========================================
echo.

if not exist "%~dp0.env" (
  echo  ERROR: .env missing. Run 0-Setup.bat first.
  pause
  exit /b 1
)

sc query postgresql-X64-17 2>nul | find "RUNNING" >nul
if errorlevel 1 (
  echo  Postgres is down - running 1-Infra.bat ...
  call "%~dp0"1-Infra.bat /nopause
  if errorlevel 1 exit /b 1
)

curl -s -o nul http://127.0.0.1:3001/api/v1/health 2>nul
if not errorlevel 1 (
  echo  API already running on :3001
  if /I "%~1"=="/nopause" exit /b 0
  pause
  exit /b 0
)

call "%~dp0"0-Setup.bat /nopause
if errorlevel 1 exit /b 1

if not exist "%~dp0apps\api\dist\main.js" (
  echo  Building API...
  call npm run build -w @cade/api
  if errorlevel 1 (
    echo  ERROR: api build failed
    pause
    exit /b 1
  )
)

echo  Starting API window...
start "Cade API" cmd /k "cd /d "%~dp0apps\api" && node --env-file=../../.env dist/main.js"

echo  Waiting for health...
set /a n=0
:wait
ping -n 2 127.0.0.1 >nul
curl -s -o nul http://127.0.0.1:3001/api/v1/health 2>nul
if not errorlevel 1 goto ready
set /a n+=1
if %n% lss 30 goto wait
echo  ERROR: API did not respond. See "Cade API" window.
pause
exit /b 1

:ready
echo  OK  http://127.0.0.1:3001/api/docs
if /I "%~1"=="/nopause" exit /b 0
pause
exit /b 0
