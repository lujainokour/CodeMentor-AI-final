@echo off
rem Exports the fine-tuned CodeMentor LLM to ONNX int4 and copies it to src\CodeMentorAI.Mvc\AI\llm (then restart the site).
setlocal
cd /d "%~dp0"
set PYTHONIOENCODING=utf-8
.venv\Scripts\python.exe export_onnx.py || (echo Export failed. & exit /b 1)
echo Restart the website (Stop, then Ctrl+F5 in Visual Studio) to load the new model.
