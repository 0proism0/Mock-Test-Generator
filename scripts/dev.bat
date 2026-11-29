@echo off
rem Hot reload + auto build for local development.
rem   scripts\dev.bat              reload backend on .py changes, rebuild frontend on src changes
rem   scripts\dev.bat --no-build   backend only
rem   scripts\dev.bat --no-reload  frontend only
rem   scripts\dev.bat --port 8030  use another port
setlocal
cd /d "%~dp0.."
set "PYEXE=python"
if exist "%~dp0..\.venv\Scripts\python.exe" set "PYEXE=%~dp0..\.venv\Scripts\python.exe"
"%PYEXE%" scripts\dev.py %*
endlocal