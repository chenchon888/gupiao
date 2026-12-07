@echo off
setlocal
cd /d "%~dp0.."
reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Run" /v "StockAI" /t REG_SZ /d "wscript.exe \"%~dp0start-hidden.vbs\"" /f
if errorlevel 1 (
  echo [StockAI] 注册开机自启失败，请检查当前用户注册表权限。
  exit /b 1
)
echo [StockAI] 已为当前用户注册开机自启：%~dp0start-hidden.vbs
echo [StockAI] 下次登录 Windows 后自动隐藏启动自定义服务与后台调度器。
endlocal
