@echo off
:: ============================================================
:: test-proxy.bat  -  Test proxy server is alive and translating
:: ============================================================
title Test Translation Proxy
color 0B
echo.
echo  Testing proxy at http://localhost:3001 ...
echo.

:: Test health endpoint
curl -s http://localhost:3001/health > nul 2>&1
if %errorlevel% neq 0 (
    echo  [FAIL] Proxy server is NOT running.
    echo         Please run start-proxy.bat first.
    echo.
    pause
    exit /b 1
)

echo  [OK] Server is running.
echo.

:: Test translation endpoint
curl -s -X POST http://localhost:3001/translate ^
  -H "Content-Type: application/json" ^
  -d "{\"text\":\"こんにちは\",\"sourceLang\":\"ja\",\"targetLang\":\"vi\"}"

echo.
echo.
echo  Expected output: {"translatedText":"Xin chào",...}
echo.
pause
