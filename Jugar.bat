@echo off
chcp 65001 >nul
title Contrarreloj
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Falta instalar Node.js: https://nodejs.org
  pause
  exit /b 1
)
node servidor.mjs --abrir
pause
