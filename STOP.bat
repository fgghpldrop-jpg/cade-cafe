@echo off
setlocal
chcp 65001 >nul
title Cade - STOP
cd /d "%~dp0"

echo.
echo  Stopping Cade apps and servers...
echo.

taskkill /FI "WINDOWTITLE eq Cade API*" /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq Cade Admin*" /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq Cade POS*" /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq Cade Redis*" /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq Cade MinIO*" /F >nul 2>&1

taskkill /IM electron.exe /F >nul 2>&1
taskkill /IM redis-server.exe /F >nul 2>&1
taskkill /IM minio.exe /F >nul 2>&1

for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":3001.*LISTENING"') do taskkill /PID %%P /F >nul 2>&1
for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":3000.*LISTENING"') do taskkill /PID %%P /F >nul 2>&1
for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":5173.*LISTENING"') do taskkill /PID %%P /F >nul 2>&1

echo  Done.
if /I "%~1"=="/nopause" exit /b 0
pause
