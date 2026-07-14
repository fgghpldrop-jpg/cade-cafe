@echo off
setlocal
chcp 65001 >nul
title Cade - Setup (first run)
cd /d "%~dp0"

echo.
echo ========================================
echo  CADE SETUP - prepare database
echo ========================================
echo.

if not exist "%~dp0.env" (
  echo  Copying .env from .env.example ...
  copy /Y "%~dp0.env.example" "%~dp0.env" >nul
  echo  IMPORTANT: edit .env and set JWT secrets before production!
)

where node >nul 2>&1
if errorlevel 1 (
  echo  ERROR: Node.js 20+ not found. Install from https://nodejs.org
  pause
  exit /b 1
)

if not exist "%~dp0node_modules" (
  echo  Installing dependencies - first run may take several minutes...
  call npm install
  if errorlevel 1 (
    echo  ERROR: npm install failed
    pause
    exit /b 1
  )
)

echo  [1/4] Prisma generate...
call npm run db:generate
if errorlevel 1 goto fail

echo  [2/4] Database migrations...
call npm run db:migrate:deploy
if errorlevel 1 goto fail

echo  [3/4] Bootstrap permissions...
call npm run bootstrap -w @cade/db
if errorlevel 1 goto fail

echo  [4/4] Build shared packages...
call npm run build -w @cade/shared
if errorlevel 1 goto fail
call npm run build -w @cade/db
if errorlevel 1 goto fail

echo.
echo  Setup complete.
echo  Next: run START.bat or register your cafe in Admin.
echo.
if /I "%~1"=="/nopause" exit /b 0
pause
exit /b 0

:fail
echo  Setup failed.
pause
exit /b 1
