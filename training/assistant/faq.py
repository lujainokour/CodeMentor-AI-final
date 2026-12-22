"""Knowledge base (data/my_answers.csv): a nearest-neighbour search over every question phrasing.

Each phrasing is normalised, Arabic programming words get their English twin appended (glossary), and it is turned into
two TF-IDF vectors: word 1-2-grams and character 2-4-grams inside words (char_wb). Character n-grams catch Arabic word
forms that differ by a prefix or suffix (حجز / احجز / حجزي) and English typos. The score of a question against an answer is
the best cosine over that answer's phrasings and its own answer texts, averaged over the two views with weight WORD_WEIGHT.
The C# twin (LocalModels.SearchFaq) reads the vocabularies, idf and vectors from assistant_index.json.
"""
import csv
import json
import random
from pathlib import Path

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer

from textnorm import normalize

TOKENS = r"[^ ]+"
CHAR_RANGE = (2, 4)


def load(path):
    rows = []
    with open(path, encoding="utf-8-sig", newline="") as f:
        for i, r in enumerate(csv.DictReader(f)):
            qs = [q.strip() for q in (r.get("questions") or "").split("|") if q.strip()]
            en, ar = (r.get("answer_en") or "").strip(), (r.get("answer_ar") or "").strip()
            if not qs or not (en or ar):
                continue                      # an empty or half-filled row in Excel is skipped, not an error
            rows.append({"id": i, "questions": qs, "en": en or ar, "ar": ar or en, "topic": (r.get("topic") or "").strip() or "general",
                         "role": (r.get("role") or "all").strip().lower() or "all", "intent": (r.get("intent") or "").strip().lower(),
                         "link": (r.get("link") or "").strip()})
    return rows


def load_synonyms(path):
    """faq_synonyms.json: groups of words with one meaning; every member maps to the group's first word."""
    out = {}
    for g in json.loads(Path(path).read_text(encoding="utf-8"))["groups"]:
        for w in g:
            out[normalize(w)] = normalize(g[0])
    return out


def word_forms(w, glossary):
    """The word, then the word without an Arabic prefix and/or suffix (same order as the C# twin)."""
    out = []
    for cand in [w] + [w[len(p):] for p in glossary["ar_prefixes"] if w.startswith(p) and len(w) - len(p) >= 2]:
        out += [cand] + [cand[:-len(s)] for s in glossary["ar_suffixes"] if cand.endswith(s) and len(cand) - len(s) >= 2]
    return out


def faq_text(q, glossary):
    """Normalised words without stopwords + the English glossary twin of Arabic words + the synonym-group token."""
    words = [w for w in normalize(q).split(" ") if w and w not in glossary["stop"]]
    extra = []
    for w in words:
        forms = word_forms(w, glossary)
        hit = next((glossary["ar_to_en_norm"][f] for f in forms if f in glossary["ar_to_en_norm"]), None)
        if hit:
            extra.append(hit)
        syn = next((glossary["synonyms"][f] for f in forms if f in glossary["synonyms"]), None)
        if syn:
            extra.append(syn)
    return " ".join(words + extra)


class FaqIndex:
    def __init__(self, entries, glossary, word_weight=0.5, pairs=None):
        self.entries, self.glossary, self.word_weight = entries, glossary, word_weight
        self.pairs = pairs if pairs is not None else [(e["id"], q) for e in entries for q in e["questions"]]
        # The answer texts are indexed too (always, also in the held-out evaluation): they hold the content words.
        self.pairs = self.pairs + [(e["id"], t) for e in entries for t in dict.fromkeys([e["en"], e["ar"]])]
        docs = [faq_text(q, glossary) for _, q in self.pairs]
        self.wv = TfidfVectorizer(token_pattern=TOKENS, ngram_range=(1, 2), lowercase=False, sublinear_tf=True, norm="l2")
        self.cv = TfidfVectorizer(analyzer="char_wb", ngram_range=CHAR_RANGE, lowercase=False, sublinear_tf=True, norm="l2")
        self.W = self.wv.fit_transform(docs); self.C = self.cv.fit_transform(docs)
        self.owner = np.array([a for a, _ in self.pairs])

    def scores(self, q):
        t = faq_text(q, self.glossary)
        s = self.word_weight * (self.W @ self.wv.transform([t]).T).toarray().ravel() + (1 - self.word_weight) * (self.C @ self.cv.transform([t]).T).toarray().ravel()
        best = {}
        for a, v in zip(self.owner, s):
            if v > best.get(a, -1):
                best[a] = v
        return sorted(best.items(), key=lambda x: -x[1])

    def export(self):
        def sparse(M):
            out = []
            for i in range(M.shape[0]):
                r = M.getrow(i)
                out.append([[int(j), round(float(w), 6)] for j, w in zip(r.indices, r.data)])
            return out
        by_id = {e["id"]: e for e in self.entries}
        order = sorted(by_id)
        pos = {a: k for k, a in enumerate(order)}
        return {
            "wordWeight": self.word_weight, "charRange": list(CHAR_RANGE),
            "wordVocabulary": {t: int(i) for t, i in self.wv.vocabulary_.items()}, "wordIdf": [round(float(x), 6) for x in self.wv.idf_],
            "charVocabulary": {t: int(i) for t, i in self.cv.vocabulary_.items()}, "charIdf": [round(float(x), 6) for x in self.cv.idf_],
            "answers": [{k: by_id[a][k] for k in ("en", "ar", "topic", "role", "link")} | {"question": by_id[a]["questions"][0]} for a in order],
            "phrasings": [{"answer": pos[a], "word": w, "char": c} for (a, _), w, c in zip(self.pairs, sparse(self.W), sparse(self.C))],
        }


def held_out_eval(entries, glossary, word_weight, folds=5, seed=2026):
    """K-fold over the phrasings: an index built without a phrasing must still find its answer from it.
    Only answers with 3+ phrasings take part, so every answer keeps at least 2 phrasings in the index."""
    pairs = [(e["id"], q) for e in entries for q in e["questions"]]
    rnd = random.Random(seed)
    fold_of = [rnd.randrange(folds) for _ in pairs]
    counts = {e["id"]: len(e["questions"]) for e in entries}
    hit1 = hit3 = n = 0; scores_ok = []; misses = []
    for f in range(folds):
        train = [p for p, k in zip(pairs, fold_of) if k != f]
        left = {a for a, _ in train}
        idx = FaqIndex(entries, glossary, word_weight, pairs=train)
        for (a, q), k in zip(pairs, fold_of):
            if k != f or counts[a] < 3 or a not in left:
                continue
            top = idx.scores(q)[:3]
            ids = [x[0] for x in top]
            n += 1; hit1 += ids[0] == a; hit3 += a in ids
            if ids[0] == a:
                scores_ok.append(top[0][1])
            else:
                misses.append({"question": q, "expected": next(e["questions"][0] for e in entries if e["id"] == a), "got": next(e["questions"][0] for e in entries if e["id"] == ids[0]), "score": round(float(top[0][1]), 3)})
    return {"queries": n, "top1": round(hit1 / n, 4), "top3": round(hit3 / n, 4), "median_score_when_right": round(float(np.median(scores_ok)), 3), "misses": misses}


def false_positive_rate(index, texts, threshold):
    """Share of questions that are NOT knowledge-base questions (lesson concepts, errors, hints) that would still be
    answered from the knowledge base at this threshold."""
    hits = [t for t in texts if index.scores(t)[0][1] >= threshold]
    return round(len(hits) / max(1, len(texts)), 4), hits


# Routing rule shared with the website (LocalModelClient.Chat). kb = best knowledge-base score; lesson_hit = the best-matching
# lesson's title shares a word with the question (then the lesson answer, with its example and link, is preferred).
KB_PLATFORM, KB_OFFTOPIC, KB_STRONG, KB_NO_LESSON, KB_OTHER_TOPIC = 0.45, 0.65, 0.9, 0.5, 0.9


def title_hit(question_words, title_norm):
    """A question word (3+ letters) and a lesson title word start the same way: variable / variables, function / functions."""
    tw = [w for w in title_norm.split(" ") if len(w) >= 3 and w not in ("and", "with", "the")]
    return any(a.startswith(b) or b.startswith(a) for a in question_words if len(a) >= 3 for b in tw)


def route(intent, kb, topic, lesson_hit):
    """True when the knowledge-base answer should be used. Errors and hint requests never come here."""
    if intent in ("platform", "progress"):
        return kb >= KB_PLATFORM
    if intent == "off_topic":
        return kb >= KB_OFFTOPIC
    if intent == "concept":
        if topic != "programming":
            return kb >= KB_OTHER_TOPIC          # a lesson question that happens to share words with "about the site" stays a lesson question
        return kb >= (KB_STRONG if lesson_hit else KB_NO_LESSON)
    return False
