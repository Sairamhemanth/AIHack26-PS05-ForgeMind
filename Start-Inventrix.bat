@echo off
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
    py -3.12 -m venv .venv || goto failed
)
".venv\Scripts\python.exe" -c "import sklearn, pandas" >nul 2>&1
if errorlevel 1 (
    ".venv\Scripts\python.exe" -m pip install -r requirements.txt || goto failed
)
echo Open http://localhost:3000 in your browser.
".venv\Scripts\python.exe" -m src.server
if errorlevel 1 goto failed
exit /b 0
:failed
echo Setup failed. Check the error above and make sure Python 3.12 is installed.
pause
exit /b 1
