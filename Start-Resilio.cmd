@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1 || goto neednode
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)" || goto neednode
if not exist "backend-ts\node_modules\express\package.json" (
  call npm.cmd --prefix backend-ts ci --no-audit --no-fund || goto failed
)
if not exist "frontend\node_modules\vite\package.json" (
  call npm.cmd --prefix frontend ci --no-audit --no-fund || goto failed
)
if not exist "backend-ts\server.js" (
  call npm.cmd --prefix backend-ts run build || goto failed
)
if not exist "frontend\dist\index.html" (
  call npm.cmd --prefix frontend run build || goto failed
)
echo Opening Resilio City on the available local port.
echo Keep this window open to keep the local server running.
node --expose-gc start-local.mjs --open
if errorlevel 1 goto failed
exit /b 0
:neednode
echo Install Node.js 24 or newer, then run this file again.
:failed
pause
exit /b 1
