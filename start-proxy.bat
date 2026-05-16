@echo off
title Teams Caption Translation Proxy
color 0A
echo.
echo  ==========================================
echo   Teams Caption Translation Proxy
echo   JA -^> VI  ^|  http://localhost:3001
echo  ==========================================
echo.
cd /d "%~dp0Translation-System\proxy-server"

:: Check if node_modules exists
if not exist "node_modules" (
    echo  Installing dependencies...
    npm install
    echo.
)

:: Check if .env has a real API key
node -e "require('dotenv').config(); if(!process.env.GOOGLE_API_KEY || process.env.GOOGLE_API_KEY==='YOUR_GOOGLE_API_KEY_HERE'){console.error(' ERROR: GOOGLE_API_KEY not set in .env');process.exit(1);}"
if %errorlevel% neq 0 (
    echo.
    echo  Please edit Translation-System\proxy-server\.env
    echo  and replace YOUR_GOOGLE_API_KEY_HERE with your real key.
    echo.
    pause
    exit /b 1
)

echo  Starting proxy server...
echo  Press Ctrl+C to stop.
echo.
node server.js
pause
