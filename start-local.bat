@echo off
setlocal
cd /d "%~dp0"
echo ==========================================
echo          PROJECTHUB - LOCAL MODE
echo ==========================================
if not exist .env (
  if exist .env.local.example (
    copy .env.local.example .env >nul
    echo Created .env from .env.local.example
    echo Edit .env and add your Neon DATABASE_URL.
    pause
    exit /b 1
  )
)
if not exist node_modules (
  echo Installing dependencies...
  call npm install
  if errorlevel 1 goto failed
)
echo Starting ProjectHub local server...
call npm run dev
goto end
:failed
echo Dependency installation failed. Check Node.js and npm.
pause
:end
endlocal
