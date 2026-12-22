"""Step 5 (LLM): LoRA fine-tuning of the base model on the CodeMentor instruction data (build_sft.py).

  base  : llm/base/  (Qwen/Qwen2.5-1.5B-Instruct, Apache-2.0, downloaded once by download_base.py)
  data  : llm/data/sft_train.jsonl, sft_eval.jsonl
  method: LoRA (rank 16, alpha 32, dropout 0.05) on all attention and MLP projections, bf16, gradient checkpointing.
          The loss is computed on the assistant's answer only (the system prompt, context and question are masked).
  output: llm/out/lora/ (adapter), llm/out/merged/ (base + adapter merged, input of export_llm), reports/llm_loss.png, reports/llm_train.json
"""
import json
import os
os.environ.setdefault("USE_HUB_KERNELS", "0")   # no kernels downloaded from the Hub at run time (Triton is not available on Windows)
import math
import time
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import torch
from peft import LoraConfig, get_peft_model
from torch.utils.data import DataLoader, Dataset
from transformers import AutoModelForCausalLM, AutoTokenizer, get_cosine_schedule_with_warmup

HERE = Path(__file__).parent
BASE, OUT, REPORTS = HERE / "base", HERE / "out", HERE.parent / "reports"
OUT.mkdir(exist_ok=True); REPORTS.mkdir(exist_ok=True)
SEED, MAX_LEN, EPOCHS, LR, ACCUM, EVAL_EVERY = 2026, 1024, 2, 2e-4, 8, 40
torch.manual_seed(SEED)


class Chats(Dataset):
    def __init__(self, path, tok):
        self.items = []
        for line in open(path, encoding="utf-8"):
            msgs = json.loads(line)["messages"]
            prompt = tok.apply_chat_template(msgs[:-1], tokenize=False, add_generation_prompt=True)
            full = prompt + msgs[-1]["content"] + tok.eos_token
            p_ids = tok(prompt, add_special_tokens=False)["input_ids"]
            ids = tok(full, add_special_tokens=False)["input_ids"][:MAX_LEN]
            labels = [-100] * min(len(p_ids), len(ids)) + ids[len(p_ids):]
            if any(l != -100 for l in labels):
                self.items.append((ids, labels[:len(ids)]))

    def __len__(self): return len(self.items)
    def __getitem__(self, i): return self.items[i]


def collate(batch, pad):
    n = max(len(i) for i, _ in batch)
    ids = torch.full((len(batch), n), pad); lab = torch.full((len(batch), n), -100); att = torch.zeros((len(batch), n), dtype=torch.long)
    for k, (i, l) in enumerate(batch):
        ids[k, :len(i)] = torch.tensor(i); lab[k, :len(l)] = torch.tensor(l); att[k, :len(i)] = 1
    return ids, att, lab


@torch.no_grad()
def eval_loss(model, loader, dev):
    model.eval(); tot = n = 0
    for ids, att, lab in loader:
        out = model(input_ids=ids.to(dev), attention_mask=att.to(dev), labels=lab.to(dev))
        k = int((lab[:, 1:] != -100).sum()); tot += float(out.loss) * k; n += k
    model.train(); return tot / max(1, n)


def main():
    assert torch.cuda.is_available(), "CUDA GPU not found: install the CUDA build of PyTorch (train_llm.cmd does this)."
    dev = "cuda"; t0 = time.time()
    tok = AutoTokenizer.from_pretrained(BASE)
    model = AutoModelForCausalLM.from_pretrained(BASE, dtype=torch.bfloat16, use_kernels=False).to(dev)
    model.gradient_checkpointing_enable(); model.enable_input_require_grads(); model.config.use_cache = False
    train, ev = Chats(HERE / "data" / "sft_train.jsonl", tok), Chats(HERE / "data" / "sft_eval.jsonl", tok)
    pad = tok.pad_token_id if tok.pad_token_id is not None else tok.eos_token_id
    tl = DataLoader(train, batch_size=1, shuffle=True, collate_fn=lambda b: collate(b, pad), generator=torch.Generator().manual_seed(SEED))
    el = DataLoader(ev, batch_size=1, collate_fn=lambda b: collate(b, pad))
    base_eval = eval_loss(model, el, dev)
    print(f"train {len(train)}  eval {len(ev)}  base eval loss {base_eval:.4f} (perplexity {math.exp(base_eval):.2f})")
    cfg = LoraConfig(r=16, lora_alpha=32, lora_dropout=0.05, task_type="CAUSAL_LM",
                     target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"])
    model = get_peft_model(model, cfg); model.print_trainable_parameters()
    opt = torch.optim.AdamW([p for p in model.parameters() if p.requires_grad], lr=LR, weight_decay=0.0)
    steps = EPOCHS * math.ceil(len(train) / ACCUM)
    sched = get_cosine_schedule_with_warmup(opt, int(0.05 * steps), steps)
    hist = {"step": [], "train_loss": [], "eval_step": [0], "eval_loss": [base_eval]}
    step = 0; run = []; model.train()
    for epoch in range(EPOCHS):
        for i, (ids, att, lab) in enumerate(tl):
            loss = model(input_ids=ids.to(dev), attention_mask=att.to(dev), labels=lab.to(dev)).loss / ACCUM
            loss.backward(); run.append(float(loss) * ACCUM)
            if (i + 1) % ACCUM == 0 or i + 1 == len(tl):
                torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0); opt.step(); sched.step(); opt.zero_grad(); step += 1
                hist["step"].append(step); hist["train_loss"].append(sum(run) / len(run)); run = []
                if step % EVAL_EVERY == 0 or step == steps:
                    e = eval_loss(model, el, dev); hist["eval_step"].append(step); hist["eval_loss"].append(e)
                    print(f"epoch {epoch + 1} step {step}/{steps}  train {hist['train_loss'][-1]:.4f}  eval {e:.4f}  ({time.time() - t0:.0f}s)")
    model.save_pretrained(OUT / "lora")
    merged = model.merge_and_unload(); merged.config.use_cache = True
    merged.save_pretrained(OUT / "merged", safe_serialization=True); tok.save_pretrained(OUT / "merged")
    fig, ax = plt.subplots(figsize=(8, 4.5))
    ax.plot(hist["step"], hist["train_loss"], label="train loss", alpha=0.6); ax.plot(hist["eval_step"], hist["eval_loss"], "o-", label="eval loss (held-out lessons/answers)")
    ax.set_xlabel("optimizer step"); ax.set_ylabel("cross-entropy (answer tokens)"); ax.set_title("CodeMentor LLM: LoRA fine-tuning of Qwen2.5-1.5B-Instruct"); ax.legend(); fig.tight_layout()
    fig.savefig(REPORTS / "llm_loss.png", dpi=140)
    report = {"base_model": "Qwen/Qwen2.5-1.5B-Instruct", "license": "Apache-2.0", "train_examples": len(train), "eval_examples": len(ev),
              "lora": {"r": 16, "alpha": 32, "dropout": 0.05, "targets": cfg.target_modules and sorted(cfg.target_modules)}, "epochs": EPOCHS, "lr": LR, "grad_accum": ACCUM, "max_len": MAX_LEN,
              "base_eval_loss": round(base_eval, 4), "final_eval_loss": round(hist["eval_loss"][-1], 4),
              "base_eval_perplexity": round(math.exp(base_eval), 2), "final_eval_perplexity": round(math.exp(hist["eval_loss"][-1]), 2),
              "minutes": round((time.time() - t0) / 60, 1), "gpu": torch.cuda.get_device_name(0), "history": hist}
    (REPORTS / "llm_train.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print("done:", {k: v for k, v in report.items() if k != "history"})


if __name__ == "__main__":
    main()
