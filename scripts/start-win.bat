@echo off
setlocal
cd /d "%~dp0.."
title StockAI Server Supervisor
if not exist "dist\server.js" (
  echo [ERROR] dist\server.js not found. Run scripts\build-win.bat first.
  pause
  exit /b 1
)
if "%PORT%"=="" set PORT=3000
if "%HOSTNAME%"=="" set HOSTNAME=0.0.0.0
set NODE_ENV=production
set COZE_PROJECT_ENV=PROD
if not exist "logs" mkdir "logs"
echo StockAI is listening on http://localhost:%PORT%
echo Other devices can use this computer's LAN IP. Data files are stored in the project root.
echo Daily logs: logs\app-YYYY-MM-DD.log. Logs older than 7 days are removed.
echo Actual app command: node dist\server.js
:supervise
node scripts\windows-supervisor.cjs
echo [WARN] Supervisor exited unexpectedly. Restarting in 5 seconds...
timeout /t 5 /nobreak >nul
goto supervise
