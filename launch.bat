@echo off
setlocal
title Gradient Archive
cd /d "%~dp0"

rem Set PORT=4173 in your environment first to serve on a different port.
if not defined PORT set "PORT=4173"
set "URL=http://127.0.0.1:%PORT%/"

rem --- Node.js is the only requirement -------------------------------------
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Gradient Archive needs Node.js to run its tiny local server.
  echo   Install it from https://nodejs.org and then double-click this file again.
  echo.
  pause
  exit /b 1
)

rem --- If the lamp server is already listening, just open the browser ------
netstat -ano -p tcp 2>nul | findstr /r /c:":%PORT% .*LISTENING" >nul 2>nul
if not errorlevel 1 (
  echo Gradient Archive is already running at %URL% - opening it.
  start "" "%URL%"
  exit /b 0
)

echo.
echo   Gradient Archive is opening at %URL%
echo.
echo   Keep this window open while you use the lamps.
echo   Close it, or press Ctrl+C, to stop the server.
echo.

rem --- Wait for the server to bind, then hand the URL to the default browser
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Milliseconds 1400; Start-Process '%URL%'"

node scripts\serve.mjs

rem --- Only reached if the server stopped on its own -----------------------
echo.
echo   The server stopped. If that was unexpected, read the message above.
pause
