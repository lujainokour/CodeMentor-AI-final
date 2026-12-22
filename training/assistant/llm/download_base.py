"""Downloads the base model once into llm/base/: Qwen/Qwen2.5-1.5B-Instruct (Apache-2.0) from huggingface.co, about 3.1 GB."""
from pathlib import Path
from huggingface_hub import snapshot_download

MODEL_ID = "Qwen/Qwen2.5-1.5B-Instruct"
base = Path(__file__).parent / "base"
snapshot_download(MODEL_ID, local_dir=base, allow_patterns=["*.json", "*.safetensors", "merges.txt", "vocab.json", "LICENSE", "README.md"])
print("base model ready in", base)
