@echo off
if not exist "venv\Scripts\activate.bat" (
    echo [ERROR] venv not found. Create it first with: python -m venv venv
    exit /b 1
)

call "venv\Scripts\activate.bat"

if not "%~1"=="" (
    %*
)