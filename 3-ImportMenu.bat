@echo off
setlocal
chcp 65001 >nul
title Cade - Import Menu
cd /d "%~dp0"

echo.
echo  Import menu from Excel into your organization...
echo  Default file: data\Меню.xlsx (in this repo)
echo  Or Downloads\Меню.xlsx / MENU_XLSX in .env
echo.

if not exist "%~dp0.env" (
  echo  ERROR: run 0-Setup.bat first
  pause
  exit /b 1
)

call "%~dp0"0-Setup.bat /nopause
if errorlevel 1 exit /b 1

call npm run import-menu -w @cade/db
if errorlevel 1 (
  echo  Import failed. Check data\Меню.xlsx and that org exists.
  pause
  exit /b 1
)

echo.
echo  Menu imported. Restart POS to refresh catalog.
pause
