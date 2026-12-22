"""Step 7 (LLM): export the merged fine-tuned model to ONNX (int4, CPU) with the onnxruntime-genai model builder,
then copy it to src/CodeMentorAI.Mvc/AI/llm/ where the website loads it (LocalLlm.cs). A short generation checks the export."""
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).parent
MERGED, BUILD = HERE / "out" / "merged", HERE / "out" / "onnx"
SITE = HERE.parent.parent.parent / "src" / "CodeMentorAI.Mvc" / "AI" / "llm"
subprocess.run([sys.executable, "-m", "onnxruntime_genai.models.builder", "-i", str(MERGED), "-o", str(BUILD), "-p", "int4", "-e", "cpu",
                "-c", str(HERE / "out" / "cache")], check=True, env={**os.environ, "USE_HUB_KERNELS": "0"})   # no Hub kernels (Triton is not available on Windows)
import onnxruntime_genai as og
model = og.Model(str(BUILD)); tok = og.Tokenizer(model)
system = (HERE / "data" / "system_prompt.txt").read_text(encoding="utf-8")
prompt = tok.apply_chat_template(json.dumps([{"role": "system", "content": system}, {"role": "user", "content": "Account: student\nContext:\n(no matching CodeMentor content)\n\nQuestion: what is a variable?"}]), add_generation_prompt=True)
params = og.GeneratorParams(model); params.set_search_options(max_length=600)
gen = og.Generator(model, params); gen.append_tokens(tok.encode(prompt)); t = time.time(); n = 0
while not gen.is_done() and n < 120:
    gen.generate_next_token(); n += 1
text = tok.decode(gen.get_sequence(0)[len(tok.encode(prompt)):])
print(f"ONNX check: {n} tokens in {time.time() - t:.1f}s ({n / (time.time() - t):.1f} tokens/s)\n{text[:400]}")
if SITE.exists():
    shutil.rmtree(SITE)
shutil.copytree(BUILD, SITE)
(SITE / "system_prompt.txt").write_text(system, encoding="utf-8")
(SITE / "model_info.json").write_text(json.dumps({"base": "Qwen/Qwen2.5-1.5B-Instruct", "license": "Apache-2.0", "fine_tuned": "LoRA on CodeMentor data (training/assistant/llm)",
                                                   "precision": "int4", "provider": "cpu", "exported": time.strftime("%Y-%m-%d %H:%M")}, indent=2), encoding="utf-8")
print("copied to", SITE)
