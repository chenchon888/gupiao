@echo off
setlocal
cd /d "%~dp0.."
title StockAI Server
if not exist "dist\server.js" (
  echo [ERROR] dist\server.js not found. Run scripts\build-win.bat first.
  pause
  exit /b 1
)
if "%PORT%"=="" set PORT=3000
if "%HOSTNAME%"=="" set HOSTNAME=0.0.0.0
set NODE_ENV=production
set COZE_PROJECT_ENV=PROD
echo StockAI is listening on http://localhost:%PORT%
echo Other devices can use this computer's LAN IP. Data files are stored in the project root.
echo Logs: stockai-server.log
node dist\server.js >> stockai-server.log 2>&1
if errorlevel 1 (
  echo Server stopped unexpectedly. See stockai-server.log.
  pause
  exit /b 1
)
