@echo off
setlocal
reg delete "HKCU\Software\Microsoft\Windows\CurrentVersion\Run" /v "StockAI" /f >nul 2>nul
if errorlevel 1 (
  echo [StockAI] 未找到当前用户的 StockAI 开机启动项，无需移除。
) else (
  echo [StockAI] 已移除开机自启；正在运行的服务不会被强制停止。
)
endlocal
