@echo off
if exist "%~dp0..\..\.tools\node\node.exe" (
  "%~dp0..\..\.tools\node\node.exe" "%~dp0guard.ts"
) else (
  node "%~dp0guard.ts"
)
exit /b %ERRORLEVEL%
