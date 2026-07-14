@echo off
setlocal
chcp 65001 >nul
title Cade - Infra
cd /d "%~dp0"

set "STACK=D:\CadeStack"
set "REDIS=%STACK%\redis\Redis-8.8.0-Windows-x64-cygwin-with-Service"
set "MINIO=%STACK%\minio\minio.exe"
set "MINIO_DATA=%STACK%\minio-data"

echo.
echo ========================================
echo  Cade Infra  (D:\CadeStack)
echo ========================================
echo.

if not exist "%STACK%" (
  echo  ERROR: folder not found: %STACK%
  pause
  exit /b 1
)

sc query postgresql-X64-17 2>nul | find "RUNNING" >nul
if errorlevel 1 (
  echo  [1/3] Postgres... starting service
  net start postgresql-X64-17
  if errorlevel 1 (
    echo  ERROR: cannot start postgresql-X64-17
    pause
    exit /b 1
  )
) else (
  echo  [1/3] Postgres... OK
)

"%REDIS%\redis-cli.exe" ping 2>nul | find "PONG" >nul
if errorlevel 1 (
  echo  [2/3] Redis... starting
  start "Cade Redis" /min cmd /c "cd /d "%REDIS%" && redis-server.exe redis.conf"
  ping -n 3 127.0.0.1 >nul
) else (
  echo  [2/3] Redis... OK
)
"%REDIS%\redis-cli.exe" ping 2>nul | find "PONG" >nul
if errorlevel 1 (
  echo  ERROR: Redis not responding on 6379
  pause
  exit /b 1
)

curl -s http://127.0.0.1:9000/minio/health/live >nul 2>&1
if errorlevel 1 (
  echo  [3/3] MinIO... starting
  start "Cade MinIO" /min cmd /c "set MINIO_ROOT_USER=cade_minio&& set MINIO_ROOT_PASSWORD=cade_minio_secret&& "%MINIO%" server "%MINIO_DATA%" --address :9000 --console-address :9001"
  ping -n 3 127.0.0.1 >nul
) else (
  echo  [3/3] MinIO... OK
)

echo.
echo  Ready:
echo    Postgres  127.0.0.1:5432
echo    Redis     127.0.0.1:6379
echo    MinIO     http://127.0.0.1:9000
echo.
if /I "%~1"=="/nopause" exit /b 0
pause
exit /b 0
