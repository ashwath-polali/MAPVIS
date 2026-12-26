@echo off
title MAPVIS
cd /d "%~dp0"
rem start.cmd quiet doesn't open the browser
set OPEN=--open
if "%1"=="quiet" set OPEN=
rem when it runs already, this only opens the page
curl.exe -s -o nul --max-time 4 http://localhost:5460/version.json && (if defined OPEN start "" http://localhost:5460) && exit /b
where node >nul 2>nul || (echo MAPVIS needs Node. Get it at https://nodejs.org and then open this again. & pause & exit /b)
echo.
echo   MAPVIS starts now, and your browser opens it in a few seconds.
echo   Leave this window open. When you close it, MAPVIS is off.
echo.
node server/run.ts %OPEN%
echo.
echo   MAPVIS is off now.
pause
