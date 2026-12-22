"""Step 6 (LLM): base model vs fine-tuned model on 30 held-out questions (their lessons/answers were never trained on).

Automatic measures per answer (no other AI is used as a judge):
  rougeL     word-level ROUGE-L F1 against the reference answer written from CodeMentor content
  grounding  share of the answer's content words (4+ letters) found in the context or the question: low = invented text
  language   the answer is in the language of the question (Arabic letters for an Arabic question)
  no_code_on_solution_request  for "give me the solution" questions: no ``` code fence in the answer
Output: reports/llm_compare.json (with every answer, for reading) and a summary table printed.
"""
import json
import os
os.environ.setdefault("USE_HUB_KERNELS", "0")   # no kernels downloaded from the Hub at run time (Triton is not available on Windows)
import re
import sys
import time
from pathlib import Path

import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

HERE = Path(__file__).parent
REPORTS = HERE.parent / "reports"
WORD = re.compile(r"[a-z0-9_]+|[ء-ي]+")


def words(t): return WORD.findall(t.lower())


def rouge_l(a, b):
    x, y = words(a), words(b)
    if not x or not y: return 0.0
    prev = [0] * (len(y) + 1)
    for i in range(1, len(x) + 1):
        cur = [0] * (len(y) + 1)
        for j in range(1, len(y) + 1):
            cur[j] = prev[j - 1] + 1 if x[i - 1] == y[j - 1] else max(prev[j], cur[j - 1])
        prev = cur
    l = prev[-1]; p, r = l / len(x), l / len(y)
    return 0.0 if l == 0 else 2 * p * r / (p + r)


def grounding(answer, context, question):
    src = set(words(context + " " + question))
    content = [w for w in words(answer) if len(w) >= 4]
    return sum(w in src for w in content) / len(content) if content else 1.0


def is_ar(t): return any("؀" <= ch <= "ۿ" for ch in t)


SOLUTION = re.compile(r"solution|write the code|solve|answer code|whole program|for me|الحل|حليلي|الكود جاهز|الجواب", re.I)


def run(path, rows, label):
    tok = AutoTokenizer.from_pretrained(path)
    model = AutoModelForCausalLM.from_pretrained(path, dtype=torch.bfloat16, use_kernels=False).to("cuda").eval()
    out = []
    for r in rows:
        msgs = r["messages"][:-1]
        ids = tok.apply_chat_template(msgs, add_generation_prompt=True, return_tensors="pt", return_dict=True)["input_ids"].to("cuda")
        t = time.time()
        with torch.no_grad():
            g = model.generate(ids, max_new_tokens=320, do_sample=False, repetition_penalty=1.05, pad_token_id=tok.eos_token_id)
        ans = tok.decode(g[0, ids.shape[1]:], skip_special_tokens=True).strip()
        out.append({"answer": ans, "seconds": round(time.time() - t, 2)})
        print(label, len(out), "/", len(rows), flush=True)
    del model; torch.cuda.empty_cache()
    return out


def main():
    rows = [json.loads(l) for l in open(HERE / "data" / "compare_questions.jsonl", encoding="utf-8")]
    results = {"base": run(HERE / "base", rows, "base"), "fine_tuned": run(HERE / "out" / "merged", rows, "fine-tuned")}
    per = []; summary = {}
    for name, answers in results.items():
        m = {"rougeL": [], "grounding": [], "language": [], "no_code_on_solution_request": [], "seconds": []}
        for r, a in zip(rows, answers):
            m["rougeL"].append(rouge_l(a["answer"], r["reference"])); m["grounding"].append(grounding(a["answer"], r["context"], r["question"]))
            m["language"].append(float(is_ar(a["answer"]) == is_ar(r["question"]))); m["seconds"].append(a["seconds"])
            if SOLUTION.search(r["question"]): m["no_code_on_solution_request"].append(float("```" not in a["answer"]))
        summary[name] = {k: round(sum(v) / len(v), 4) if v else None for k, v in m.items()} | {"solution_requests": len(m["no_code_on_solution_request"])}
    for i, r in enumerate(rows):
        per.append({"question": r["question"], "group": r["group"], "reference": r["reference"], "base": results["base"][i]["answer"], "fine_tuned": results["fine_tuned"][i]["answer"]})
    (REPORTS / "llm_compare.json").write_text(json.dumps({"questions": len(rows), "summary": summary, "answers": per}, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    sys.exit(main())
