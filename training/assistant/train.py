"""Step 3: train, evaluate and export the CodeMentor assistant models.

  intent model : question -> concept | error | hint | progress | off_topic | platform
  error model  : error text -> one of 10 error types (error_types.json)
  retrieval    : TF-IDF index over the lesson chunks (cosine similarity), with an Arabic->English glossary
  knowledge    : nearest-neighbour search over the questions and answers in data/my_answers.csv (faq.py)

Model selection: 5-fold stratified cross-validation (macro F1) on the training split only.
Evaluation    : held-out 20 % test split + the hand-written test set (data/handwritten_test.csv).
Export        : models refitted on all data, converted to ONNX (skl2onnx) and checked against scikit-learn (parity).
Outputs go to ../../src/CodeMentorAI.Mvc/AI (models + index) and reports/ (metrics.json, confusion matrices).
"""
import json
import math
import time
from collections import Counter
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import onnxruntime as ort
import pandas as pd
from skl2onnx import convert_sklearn
from skl2onnx.common.data_types import StringTensorType
from sklearn.calibration import CalibratedClassifierCV
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (ConfusionMatrixDisplay, accuracy_score, classification_report, confusion_matrix, f1_score)
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC

import faq
from textnorm import normalize

HERE = Path(__file__).parent
DATA, REPORTS = HERE / "data", HERE / "reports"
OUT = HERE.parent.parent / "src" / "CodeMentorAI.Mvc" / "AI"
REPORTS.mkdir(exist_ok=True)
SEED = 42
FAQ_WORD_WEIGHT = 0.5    # word view vs character view, chosen on the held-out phrasings
TOKENS = r"[^ ]+"          # text is already normalised: tokens are separated by single spaces


def vectorizer():
    return TfidfVectorizer(token_pattern=TOKENS, ngram_range=(1, 2), min_df=1, sublinear_tf=True, lowercase=False)


CANDIDATES = {
    "tfidf+logreg C=1": lambda: Pipeline([("tfidf", vectorizer()), ("clf", LogisticRegression(C=1, max_iter=3000))]),
    "tfidf+logreg C=10": lambda: Pipeline([("tfidf", vectorizer()), ("clf", LogisticRegression(C=10, max_iter=3000))]),
    "tfidf+linearsvc C=1 (calibrated)": lambda: Pipeline([("tfidf", vectorizer()), ("clf", CalibratedClassifierCV(LinearSVC(C=1), cv=3))]),
}


def select_and_train(name, X, y, labels):
    Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.2, random_state=SEED, stratify=y)
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=SEED)
    scores = {}
    for cand, make in CANDIDATES.items():
        s = cross_val_score(make(), Xtr, ytr, cv=cv, scoring="f1_macro")
        scores[cand] = {"mean": round(float(s.mean()), 4), "std": round(float(s.std()), 4)}
        print(f"  [{name}] {cand:36s} CV macro-F1 {s.mean():.4f} ± {s.std():.4f}")
    best = max(scores, key=lambda k: scores[k]["mean"])
    model = CANDIDATES[best]().fit(Xtr, ytr)
    pred = model.predict(Xte)
    cm = confusion_matrix(yte, pred, labels=labels)
    fig, ax = plt.subplots(figsize=(1.2 * len(labels) + 3, 1.0 * len(labels) + 2.5))
    ConfusionMatrixDisplay(cm, display_labels=labels).plot(ax=ax, cmap="Blues", colorbar=False, xticks_rotation=45)
    ax.set_title(f"{name} model, test split (n={len(yte)})")
    fig.tight_layout(); fig.savefig(REPORTS / f"confusion_matrix_{name}.png", dpi=140); plt.close(fig)
    report = {
        "selected": best, "cv_macro_f1": scores, "train_size": len(Xtr), "test_size": len(Xte),
        "test_accuracy": round(accuracy_score(yte, pred), 4), "test_macro_f1": round(f1_score(yte, pred, average="macro"), 4),
        "per_class": {k: {m: round(v, 4) for m, v in d.items()} for k, d in classification_report(yte, pred, output_dict=True, zero_division=0).items() if k in labels},
    }
    final = CANDIDATES[best]().fit(X, y)          # exported model: same configuration, refitted on all data
    return final, model, report


def export_onnx(model, path):
    onx = convert_sklearn(model, initial_types=[("text", StringTensorType([None, 1]))],
                          options={id(model.named_steps["tfidf"]): {"separators": [" "]}, id(model.named_steps["clf"]): {"zipmap": False}},
                          target_opset=17)
    path.write_bytes(onx.SerializeToString())
    return ort.InferenceSession(str(path), providers=["CPUExecutionProvider"])


def parity(model, session, texts):
    """Share of texts where ONNX and scikit-learn agree on the label (must be 100 %)."""
    sk = model.predict(texts)
    ox = session.run(None, {"text": np.array(texts, dtype=object).reshape(-1, 1)})[0]
    return float(np.mean([a == b for a, b in zip(sk, ox)]))


# ---------------- retrieval ----------------
def expand(question_norm, glossary):
    """Adds English lesson words for Arabic words (with light prefix/suffix stripping), like the C# twin."""
    words = [w for w in question_norm.split(" ") if w and w not in glossary["stop"]]
    extra = []
    for w in words:
        for cand in [w] + [w[len(p):] for p in glossary["ar_prefixes"] if w.startswith(p) and len(w) - len(p) >= 2]:
            forms = [cand] + [cand[:-len(s)] for s in glossary["ar_suffixes"] if cand.endswith(s) and len(cand) - len(s) >= 2]
            hit = next((glossary["ar_to_en_norm"][f] for f in forms if f in glossary["ar_to_en_norm"]), None)
            if hit:
                extra.append(hit); break
    return " ".join(words + extra)


def chunk_document(c):
    parts = [c["title"]] * 3 + [c["language"]] * 2 + [c.get("goal", ""), " ".join(c["keyPoints"]), c["text"]]
    parts += [m["title"] + " " + m["why"] for m in c["mistakes"]]
    return normalize(" ".join(parts))


def build_index(chunks, glossary):
    vec = TfidfVectorizer(token_pattern=TOKENS, ngram_range=(1, 2), lowercase=False, sublinear_tf=False, norm="l2")
    M = vec.fit_transform([chunk_document(c) for c in chunks])
    vocab = {t: int(i) for t, i in vec.vocabulary_.items()}
    return vec, M, vocab


def search(vec, M, chunks, q, glossary, language=None, k=3):
    v = vec.transform([expand(normalize(q), glossary)])
    sims = (M @ v.T).toarray().ravel()
    if sims.max(initial=0) < 0.1:          # same minimum similarity as the website: below it, "not in the lessons"
        return []
    if language:
        sims = sims + np.array([0.15 if c["language"] == language else 0.0 for c in chunks])
    order = np.argsort(-sims)[:k]
    return [(chunks[i], float(sims[i])) for i in order]


def eval_retrieval(vec, M, chunks, glossary):
    """Queries written from each lesson's own title (English) and from the glossary (Arabic). Hit = right lesson in top-k."""
    ar_for = {}
    for ar, en in glossary["ar_to_en"].items():
        for w in en.split():
            ar_for.setdefault(w, ar)
    rows = []
    for c in chunks:
        t = c["title"].lower()
        rows.append((f"what is {t}", c, c["language"]))
        rows.append((f"explain {t} in {c['language']}", c, c["language"]))
        ar = next((ar_for[w] for w in normalize(t).split() if w in ar_for), None)
        if ar:
            rows.append((f"شو يعني {ar}", c, c["language"]))
    hits1 = hits3 = 0
    for q, c, lang in rows:
        top = search(vec, M, chunks, q, glossary, language=lang, k=3)
        ids = [x[0]["lessonId"] for x in top] or [None]
        hits1 += ids[0] == c["lessonId"]; hits3 += c["lessonId"] in ids
    return {"queries": len(rows), "recall_at_1": round(hits1 / len(rows), 4), "recall_at_3": round(hits3 / len(rows), 4)}


def main():
    t0 = time.time()
    glossary = json.loads((HERE / "glossary.json").read_text(encoding="utf-8"))
    glossary["ar_to_en_norm"] = {normalize(k): v for k, v in glossary["ar_to_en"].items()}
    glossary["stop"] = {normalize(w) for w in glossary["stopwords"]}
    error_types = json.loads((HERE / "error_types.json").read_text(encoding="utf-8"))
    chunks = json.loads((DATA / "lessons.json").read_text(encoding="utf-8"))
    intents = pd.read_csv(DATA / "intents.csv"); errors = pd.read_csv(DATA / "errors.csv")
    hand = pd.read_csv(DATA / "handwritten_test.csv")
    for df in (intents, errors, hand):
        df["norm"] = df["text"].astype(str).map(normalize)

    intent_labels = ["concept", "error", "hint", "progress", "off_topic", "platform"]
    error_labels = list(error_types.keys())
    print("Training intent model on", len(intents), "rows")
    intent_model, intent_eval_model, intent_report = select_and_train("intent", intents["norm"].tolist(), intents["intent"].tolist(), intent_labels)
    print("Training error model on", len(errors), "rows")
    error_model, error_eval_model, error_report = select_and_train("error", errors["norm"].tolist(), errors["error_type"].tolist(), error_labels)

    # Hand-written questions: never seen in training, written in a different style. This is the honest score.
    hp = intent_model.predict(hand["norm"].tolist())
    he = hand[hand["error_type"].notna()]
    hep = error_model.predict(he["norm"].tolist())
    handwritten = {
        "rows": len(hand), "intent_accuracy": round(accuracy_score(hand["intent"], hp), 4), "intent_macro_f1": round(f1_score(hand["intent"], hp, average="macro", labels=sorted(set(hand["intent"]))), 4),
        "error_rows": len(he), "error_accuracy": round(accuracy_score(he["error_type"], hep), 4),
        "mistakes": [{"text": t, "expected": e, "predicted": p} for t, e, p in zip(hand["text"], hand["intent"], hp) if e != p],
        "error_mistakes": [{"text": t, "expected": e, "predicted": p} for t, e, p in zip(he["text"], he["error_type"], hep) if e != p],
    }
    cm = confusion_matrix(hand["intent"], hp, labels=intent_labels)
    fig, ax = plt.subplots(figsize=(9, 7.5))
    ConfusionMatrixDisplay(cm, display_labels=intent_labels).plot(ax=ax, cmap="Greens", colorbar=False, xticks_rotation=45)
    ax.set_title(f"intent model, hand-written questions (n={len(hand)})"); fig.tight_layout(); fig.savefig(REPORTS / "confusion_matrix_handwritten.png", dpi=140); plt.close(fig)

    vec, M, vocab = build_index(chunks, glossary)
    retrieval = eval_retrieval(vec, M, chunks, glossary)

    # Knowledge base: held-out phrasings (5-fold), hand-written questions, and wrong answers on non-knowledge questions.
    glossary["synonyms"] = faq.load_synonyms(HERE / "faq_synonyms.json")
    kb_entries = faq.load(DATA / "my_answers.csv")
    kb = faq.FaqIndex(kb_entries, glossary, FAQ_WORD_WEIGHT)
    kb_heldout = faq.held_out_eval(kb_entries, glossary, FAQ_WORD_WEIGHT)
    first_q = {e["id"]: e["questions"][0].lower() for e in kb_entries}
    kbt = pd.read_csv(DATA / "kb_test.csv")
    kb_rows = []
    for t, exp in zip(kbt["text"], kbt["expected"]):
        top = kb.scores(t)[:3]
        kb_rows.append({"text": t, "expected": exp, "got": first_q[top[0][0]], "score": round(float(top[0][1]), 3), "top3": exp.lower() in [first_q[a] for a, _ in top]})
    ok = [r for r in kb_rows if r["got"] == r["expected"].lower()]
    topic_of = {e["id"]: e["topic"] for e in kb_entries}

    def lesson_hit(t):
        words = expand(normalize(t), glossary)
        sims = (M @ vec.transform([words]).T).toarray().ravel()
        return sims.max(initial=0) >= 0.1 and faq.title_hit(words.split(" "), normalize(chunks[int(sims.argmax())]["title"]))

    def routed(t):
        """The website's decision for one question: intent model + routing rule (faq.route)."""
        n = normalize(t)
        intent = str(intent_model.predict([n])[0])
        a, sc = kb.scores(t)[0]
        return intent in ("platform", "progress", "off_topic", "concept") and faq.route(intent, sc, topic_of[a], lesson_hit(t)), a
    for r in kb_rows:
        use, a = routed(r["text"])
        r["end_to_end"] = "right" if use and first_q[a] == r["expected"].lower() else "wrong" if use else "not answered from the knowledge base"
    answered = [r for r in kb_rows if r["end_to_end"] != "not answered from the knowledge base"]
    # Questions that are NOT for the knowledge base: hand-written error messages and hint requests. How many would the website
    # still answer from the knowledge base? (Error words and solution requests are routed before the model, so this is an upper bound.)
    neg = hand[hand["intent"].isin(["error", "hint"])]
    leaked = [t for t in neg["text"] if routed(t)[0]]
    knowledge = {
        "answers": len(kb_entries), "question_phrasings": sum(len(e["questions"]) for e in kb_entries), "word_weight": FAQ_WORD_WEIGHT,
        "routing": {"platform_progress": faq.KB_PLATFORM, "off_topic": faq.KB_OFFTOPIC, "concept_strong": faq.KB_STRONG, "concept_no_lesson": faq.KB_NO_LESSON, "concept_other_topic": faq.KB_OTHER_TOPIC},
        "heldout_phrasings": {k: kb_heldout[k] for k in ("queries", "top1", "top3", "median_score_when_right")},
        "handwritten": {"rows": len(kb_rows), "top1": round(len(ok) / len(kb_rows), 4), "top3": round(sum(r["top3"] for r in kb_rows) / len(kb_rows), 4),
                        "end_to_end_answered": round(len(answered) / len(kb_rows), 4),
                        "end_to_end_right_when_answered": round(sum(r["end_to_end"] == "right" for r in answered) / max(1, len(answered)), 4),
                        "misses": [r for r in kb_rows if r not in ok]},
        "non_kb_questions_answered_from_kb": {"rows": len(neg), "rate": round(len(leaked) / max(1, len(neg)), 4), "texts": leaked},
        "heldout_misses_sample": kb_heldout["misses"][:30],
    }

    OUT.mkdir(exist_ok=True)
    s_int = export_onnx(intent_model, OUT / "assistant_intent.onnx")
    s_err = export_onnx(error_model, OUT / "assistant_error.onnx")
    par = {"intent": parity(intent_model, s_int, intents["norm"].tolist() + hand["norm"].tolist()),
           "error": parity(error_model, s_err, errors["norm"].tolist() + he["norm"].tolist())}

    rows = []
    for i, c in enumerate(chunks):
        r = M.getrow(i)
        rows.append({
            "id": c["id"], "language": c["language"], "lessonId": c["lessonId"], "title": c["title"], "url": c["url"], "text": c["text"][:900],   # text: context for the LLM
            "summary": ". ".join(c["text"].split(". ")[:2]).strip().rstrip(".")[:600] + ".", "keyPoints": c["keyPoints"][:4],
            "mistakes": [{"title": m["title"], "why": m["why"]} for m in c["mistakes"][:4]],
            "example": c["example"], "vector": [[int(j), round(float(w), 6)] for j, w in zip(r.indices, r.data)],
        })
    index = {
        "version": time.strftime("%Y-%m-%d %H:%M"), "vocabulary": vocab, "idf": [round(float(x), 6) for x in vec.idf_],
        "glossary": {"ar_to_en": glossary["ar_to_en_norm"], "stopwords": sorted(glossary["stop"]), "ar_prefixes": glossary["ar_prefixes"], "ar_suffixes": glossary["ar_suffixes"]},
        "errorTypes": error_types, "chunks": rows,
        "faq": kb.export() | {"synonyms": glossary["synonyms"], "routing": {"platformProgress": faq.KB_PLATFORM, "offTopic": faq.KB_OFFTOPIC, "conceptStrong": faq.KB_STRONG, "conceptNoLesson": faq.KB_NO_LESSON, "conceptOtherTopic": faq.KB_OTHER_TOPIC}},
        "labels": {"intent": [str(x) for x in intent_model.classes_], "error": [str(x) for x in error_model.classes_]},
    }
    (OUT / "assistant_index.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    metrics = {"created": time.strftime("%Y-%m-%d %H:%M"), "seconds": round(time.time() - t0, 1), "data": {
        "lesson_chunks": len(chunks), "intent_rows": len(intents), "error_rows": len(errors), "intent_classes": dict(Counter(intents["intent"])),
        "error_classes": dict(Counter(errors["error_type"]))},
        "intent": intent_report, "error": error_report, "handwritten": handwritten, "retrieval": retrieval, "knowledge": knowledge, "onnx_parity": par}
    (REPORTS / "metrics.json").write_text(json.dumps(metrics, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({k: metrics[k] for k in ("data",)}, ensure_ascii=False))
    print("intent test: acc", intent_report["test_accuracy"], "macro-F1", intent_report["test_macro_f1"], "selected", intent_report["selected"])
    print("error  test: acc", error_report["test_accuracy"], "macro-F1", error_report["test_macro_f1"], "selected", error_report["selected"])
    print("hand-written: intent acc", handwritten["intent_accuracy"], "F1", handwritten["intent_macro_f1"], "| error acc", handwritten["error_accuracy"], f"({len(he)} rows)")
    print("retrieval:", retrieval, "| ONNX parity:", par)
    print("knowledge base:", knowledge["answers"], "answers,", knowledge["question_phrasings"], "phrasings | held-out top1", knowledge["heldout_phrasings"]["top1"], "top3", knowledge["heldout_phrasings"]["top3"],
          "| hand-written top1", knowledge["handwritten"]["top1"], "top3", knowledge["handwritten"]["top3"], "| end-to-end answered", knowledge["handwritten"]["end_to_end_answered"], "right", knowledge["handwritten"]["end_to_end_right_when_answered"], "| error/hint leak", knowledge["non_kb_questions_answered_from_kb"]["rate"])
    for m in handwritten["mistakes"] + handwritten["error_mistakes"]:
        print("  miss:", m)


if __name__ == "__main__":
    main()
