@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js is required. Install Node.js and run this launcher again.
  pause
  exit /b 1
)
node serve.mjs 8868 --open-drift
if errorlevel 1 pause
