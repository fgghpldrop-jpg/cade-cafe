@echo off

setlocal

chcp 65001 >nul

title Cade - START

cd /d "%~dp0"



echo.

echo ========================================

echo  CADE - launch cafe apps

echo ========================================

echo.

echo  First time? Run 0-Setup.bat once before this.

echo.



call "%~dp0"0-Setup.bat /nopause

if errorlevel 1 goto fail



call "%~dp0Cade Admin.bat" /nopause

if errorlevel 1 goto fail



call "%~dp0Cade POS.bat" /nopause

if errorlevel 1 goto fail



echo.

echo  Ready. Admin + POS windows should be open.

echo  See KAFE-TODAY.md for first-day checklist.

echo.

pause

exit /b 0



:fail

echo  Failed.

pause

exit /b 1

