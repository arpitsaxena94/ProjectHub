@echo off
setlocal
cd /d "%~dp0"
title ProjectHub - Local Server
echo ==========================================
echo          PROJECTHUB - LOCAL MODE
echo ==========================================
if not exist .env (
  copy .env.local.example .env >nul
  echo Created local configuration file: .env
)
findstr /B /C:"LOCAL_MODE=true" .env >nul
if errorlevel 1 (
  echo Local mode is not enabled in .env.
  echo Set LOCAL_MODE=true and VITE_LOCAL_MODE=true.
  pause
  exit /b 1
)
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 20 LTS or newer is required.
  echo Install it from https://nodejs.org/ and run this file again.
  pause
  exit /b 1
)
if not exist node_modules (
  echo Installing ProjectHub dependencies...
  call npm install
  if errorlevel 1 goto failed
)
echo.
echo Local database: ./data/projecthub-db
echo Local API:      http://localhost:8080
echo Local UI:       http://localhost:5173
echo Internet is not needed for local Projects, Tasks and Milestones.
echo Keep this window open while using ProjectHub.
echo.
call npm run dev
goto end
:failed
echo Dependency installation failed. Check Node.js and npm.
pause
:end
endlocal
