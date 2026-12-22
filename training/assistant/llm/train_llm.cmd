@echo off
rem Fine-tunes the CodeMentor LLM (LoRA on Qwen2.5-1.5B-Instruct) on this PC's NVIDIA GPU, then compares base vs fine-tuned.
setlocal
cd /d "%~dp0"
set PYTHONIOENCODING=utf-8
if not exist .venv\Scripts\python.exe (
  echo Creating the LLM Python environment ^(one time, about 3.5 GB^)...
  "%LOCALAPPDATA%\Programs\Python\Python312\python.exe" -m venv .venv || goto :fail
  .venv\Scripts\python.exe -m pip install --upgrade pip || goto :fail
  .venv\Scripts\python.exe -m pip install torch==2.7.1 --index-url https://download.pytorch.org/whl/cu118 || goto :fail
  .venv\Scripts\python.exe -m pip install -r requirements-llm.txt || goto :fail
)
if not exist base\model.safetensors ( .venv\Scripts\python.exe download_base.py || goto :fail )
"..\.venv\Scripts\python.exe" build_sft.py || goto :fail
.venv\Scripts\python.exe finetune.py || goto :fail
.venv\Scripts\python.exe evaluate.py || goto :fail
echo.
echo Done. Loss curve: ..eports\llm_loss.png  Comparison: ..eports\llm_compare.json
echo Next: export_llm.cmd
exit /b 0
:fail
echo Training stopped with an error (see above).
exit /b 1
