@echo off
setlocal
set "NODE_DIR=%~dp0..\.tools\node"
if not exist "%NODE_DIR%\npm.cmd" (
  echo Portable Node.js not found at "%NODE_DIR%" 1>&2
  exit /b 1
)
set "PATH=%NODE_DIR%;%PATH%"
call "%NODE_DIR%\npm.cmd" %*
exit /b %ERRORLEVEL%
