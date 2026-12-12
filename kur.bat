@echo off
chcp 65001 >nul
title Chat Overlay kurulum
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js kurulu degil. https://nodejs.org adresinden kurup tekrar calistir.
  pause
  exit /b 1
)

node scripts/kur.js
if errorlevel 1 (
  echo.
  echo Kurulum hata verdi. Yukaridaki kirmizi satirlara bak.
  pause
  exit /b 1
)

echo.
echo Overlay baslatiliyor...
call npm start
