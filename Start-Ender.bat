@echo off
cd /d "%~dp0"
if not exist .venv\Scripts\python.exe (
  py -3.13 -m venv .venv
  if errorlevel 1 goto failed
)
.venv\Scripts\python.exe -m pip install -r requirements.txt
if errorlevel 1 goto failed
.venv\Scripts\python.exe setup_voice.py
if errorlevel 1 goto failed
.venv\Scripts\python.exe launch.py
pause
exit /b
:failed
echo Setup failed. Install Python 3.13 and try again. Rerunning will repair incomplete setup.
pause
