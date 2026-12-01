@echo off
setlocal
set "LEAN_BIN=%~dp0..\.tools\lean\bin"
if not exist "%LEAN_BIN%\lean.exe" (
  echo Portable Lean 4 not found at "%LEAN_BIN%" 1>&2
  exit /b 1
)
set "PATH=%LEAN_BIN%;%PATH%"
"%LEAN_BIN%\lean.exe" %*
exit /b %ERRORLEVEL%
