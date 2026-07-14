@echo off
setlocal
chcp 65001 >nul
title Cade Admin
cd /d "%~dp0"

echo.
echo  Starting Cade Admin...
echo.

call "%~dp0"1-Infra.bat /nopause
if errorlevel 1 goto fail

call "%~dp0"2-API.bat /nopause
if errorlevel 1 goto fail

if not exist "%~dp0apps\admin\.next\BUILD_ID" (
  echo  Building Admin UI (first time)...
  call npm run build -w @cade/admin
  if errorlevel 1 goto fail
)

curl -s -o nul http://127.0.0.1:3000 2>nul
if errorlevel 1 (
  echo  Starting Admin UI server...
  start "Cade Admin UI" /min cmd /c "cd /d "%~dp0" && npm run start -w @cade/admin"
  set /a n=0
  :waitui
  ping -n 3 127.0.0.1 >nul
  curl -s -o nul http://127.0.0.1:3000 2>nul
  if not errorlevel 1 goto uiok
  set /a n+=1
  if %n% lss 40 goto waitui
  echo  ERROR: Admin UI server failed.
  goto fail
)
:uiok

echo  Opening Admin window...
if exist "%~dp0Cade-Admin.exe" (
  start "" "%~dp0Cade-Admin.exe"
) else (
  start "Cade Admin App" cmd /c "cd /d "%~dp0" && npm run desktop:admin"
)

echo.
echo  Register your cafe or log in as owner.
echo.
if /I "%~1"=="/nopause" exit /b 0
ping -n 4 127.0.0.1 >nul
exit /b 0

:fail
echo  Failed.
pause
exit /b 1
