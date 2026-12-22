@echo off
rem Retrains the CodeMentor assistant model in one command (Windows).
rem   1) lessons -> data\lessons.json   2) labelled questions   3) train + evaluate + export ONNX into src\CodeMentorAI.Mvc\AI
rem After it finishes, rebuild/restart the website so the new model files are embedded.
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Creating the Python environment...
  py -3.12 -m venv .venv 2>nul || python -m venv .venv || "%LOCALAPPDATA%\Programs\Python\Python312\python.exe" -m venv .venv || goto :nopython
  ".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -q -r requirements.txt || goto :fail
)
set PYTHONIOENCODING=utf-8
node extract_lessons.cjs || goto :fail
".venv\Scripts\python.exe" build_dataset.py || goto :fail
".venv\Scripts\python.exe" train.py || goto :fail
echo.
echo Done. Metrics: reports\metrics.json  Confusion matrices: reports\*.png
echo Restart the website (Stop, then Ctrl+F5 in Visual Studio) to load the new model.
exit /b 0
:nopython
echo Python 3.12 was not found. Install it from python.org, then run this again.
exit /b 1
:fail
echo Retraining failed. Nothing was replaced if the error happened before the export step.
exit /b 1
