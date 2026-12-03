@echo off
setlocal
cd /d "%~dp0.."
title StockAI Build
where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js was not found. Install Node.js 20 or later first.
  pause
  exit /b 1
)
where pnpm >nul 2>nul
if errorlevel 1 (
  echo [ERROR] pnpm was not found. Run: corepack enable ^&^& corepack prepare pnpm@9.0.0 --activate
  pause
  exit /b 1
)
echo [1/3] Installing dependencies with pnpm...
call pnpm install --frozen-lockfile
if errorlevel 1 goto :failed
echo [2/3] Building Next.js...
call pnpm next build
if errorlevel 1 goto :failed
echo [3/3] Bundling local server...
call pnpm tsup src/server.ts --format cjs --platform node --target node20 --outDir dist --no-splitting --no-minify
if errorlevel 1 goto :failed
echo Build completed. You can now double-click scripts\start-win.bat.
pause
exit /b 0
:failed
echo Build failed. Review the error above; no demo data was substituted.
pause
exit /b 1
