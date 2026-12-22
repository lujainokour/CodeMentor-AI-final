# Ask CodeMentor: the CodeMentor assistant model

Ask CodeMentor is the chat assistant on the student, company and admin pages. It is answered by **our own trained model**,
which runs on the CodeMentor server with ONNX Runtime. It needs no internet connection, no API key and no external AI provider,
and no student text leaves the server.

| | |
|---|---|
| Training code | `training/assistant/` (Python 3.12, scikit-learn 1.9, skl2onnx 1.20) |
| Model files | `src/CodeMentorAI.Mvc/AI/assistant_intent.onnx`, `assistant_error.onnx`, `assistant_index.json` (embedded in the build) |
| Server code | `src/CodeMentorAI.Mvc/Assistant/LocalAssistant.cs` (`TextNorm`, `LocalModels`, `LocalModelClient`) |
| Tests | `tests/CodeMentorAI.Mvc.Tests/LocalAssistantTests.cs` |
| Knowledge base | `training/assistant/data/my_answers.csv` (open in Excel, add rows, retrain) |
| Retrain | `training\assistant\retrain.cmd` (one command) |
| Generative model | `training/assistant/llm/` → `src/CodeMentorAI.Mvc/AI/llm/` (section 10) |

## 1. Problem

A student asks a question in English, Arabic or Jordanian Arabic. The assistant has to:

1. Understand **what kind of question** it is: a concept, an error message, a request for a hint, a question about progress, or something off topic.
2. For an error, recognise **which kind of error** it is (10 types) and explain it.
3. Find the **right lesson** in CodeMentor's own content and answer from it.
4. Never hand out a full solution to an exercise. Give steps and hints instead.
5. Answer questions **about CodeMentor itself** (who built it, how booking, payment, jobs and notifications work for each account type)
   and general programming topics that are not in the lessons (OOP, recursion, Big-O, Git, SQL, HTTP, debugging), from a
   knowledge base that the site owner edits in Excel.

## 2. Data

All data is built from the platform's own content by scripts, with fixed random seeds, so it can be rebuilt exactly.

| Step | Script | Output |
|---|---|---|
| Lesson content | `extract_lessons.cjs` runs the site's lesson files (`wwwroot/js/curricula`, `lesson-depth`) in a sandbox | `data/lessons.json`: 68 lesson chunks in 9 languages, 68 common mistakes |
| Labelled questions | `build_dataset.py` fills question templates (English, Arabic, Jordanian) with real lesson titles, key points and mistakes | `data/intents.csv`: 2,081 rows, 5 balanced classes |
| Error messages | real error formats from Python, JavaScript, Java and C#, wrapped in student phrasings, plus the lessons' own mistakes | `data/errors.csv`: 1,360 rows, 10 classes |
| Honest test set | **99 questions written by hand** in a different style, never used for training | `data/handwritten_test.csv` (you can edit or extend it) |
| Knowledge base | written by hand: 119 answers (English + Jordanian Arabic), each with 3 to 10 ways to ask | `data/my_answers.csv`: 631 question phrasings |
| Knowledge-base test | 44 questions written in other words than the knowledge base | `data/kb_test.csv` |

Intent classes: `concept`, `error`, `hint`, `progress`, `off_topic`, `platform` (questions about the site itself; its examples are the
knowledge-base questions marked `platform`).
Error types (`training/assistant/error_types.json`): syntax, indentation, name, type, index, zero_division, null_reference, value_format, import_module, logic.
Practice **solutions are never copied** into the data or the model files. A test checks this.

### Text normalisation (Arabic and English)

`textnorm.py` and its C# twin `TextNorm.Normalize` turn text into tokens the same way. A test checks that both give identical output.
- Lower case. `C#` → `csharp`, `C++` → `cpp`.
- Arabic letter forms unified (أ إ آ → ا, ة → ه, ى → ي), diacritics and tatweel removed.
- Punctuation removed, tokens separated by single spaces.

An Arabic → English glossary (`glossary.json`, 90 programming words such as متغير → variable, حلقة → loop) lets an Arabic question find
the English lesson. It uses light prefix and suffix stripping (ال، بال، ات …).

## 3. Models

| Model | Features | Classifier | Selected by |
|---|---|---|---|
| Intent | TF-IDF, word 1–2-grams, sublinear tf | Logistic regression (C = 10) | 5-fold stratified CV, macro-F1 |
| Error type | TF-IDF, word 1–2-grams, sublinear tf | Linear SVM (C = 1), probability-calibrated (3-fold) | 5-fold stratified CV, macro-F1 |
| Lesson search | TF-IDF, word 1–2-grams, L2 norm | Cosine similarity, minimum 0.10, glossary expansion | Recall@k on lesson queries |
| Knowledge base | TF-IDF word 1–2-grams **and** character 2–4-grams inside words, glossary + synonym groups | Nearest neighbour over all phrasings and answer texts (mean of the two cosines) | Top-1 on held-out phrasings |

Candidates compared with cross-validation (macro-F1 on the training split):

| Candidate | Intent | Error type |
|---|---|---|
| TF-IDF + logistic regression, C = 1 | 0.933 ± 0.011 | 0.928 ± 0.019 |
| TF-IDF + logistic regression, C = 10 | **0.955 ± 0.009** | 0.946 ± 0.013 |
| TF-IDF + linear SVM, C = 1 (calibrated) | 0.949 ± 0.009 | **0.950 ± 0.011** |

## 4. Results

### Held-out test split (20 %, stratified, seed 42)

| Model | Accuracy | Macro-F1 | Test rows |
|---|---|---|---|
| Intent (6 classes) | 96.6 % | 0.966 | 501 |
| Error type | 95.6 % | 0.955 | 272 |

Confusion matrices: `training/assistant/reports/confusion_matrix_intent.png`, `confusion_matrix_error.png`.
The weakest error classes are `type` (F1 0.90) and `null_reference` (F1 0.90). Messages such as "'NoneType' object is not subscriptable"
are both a type problem and an empty-value problem.

### Hand-written questions (the honest score)

The test split comes from the same templates as the training data, so it is optimistic. The 99 hand-written questions are the realistic measure.

| Version | Intent accuracy | Intent macro-F1 | Error-type accuracy (30 rows) |
|---|---|---|---|
| v1, first training | 87.9 % | 0.874 | 83.3 % |
| v2, lessons only | 91.9 % | 0.909 | 96.7 % |
| **v3, current (+ platform class, knowledge base)** | **89.9 %** | **0.918** | **96.7 %** |

v3 adds the sixth class *platform*. Its macro-F1 is computed over the five classes the hand-written set contains. Accuracy fell by
two questions: "اشرحيلي الحلقات" and "what is the == operator" are now read as questions about the site. A *platform* question without
a knowledge-base match goes to the lesson search, so the first still gets the loops lesson; the second gets "I don't have a sure answer yet".

Between v1 and v2 I added generic templates ("what's a …", "any tip?") and bare error names ("IndentationError").
These were general phrasings, not the test sentences. Because I looked at the v1 mistakes first, the hand-written set acted partly as a
development set. A new set of questions written by someone else would be the fully independent test. The v1 report is kept in
`reports/metrics_v1_before_tuning.json`.
Confusion matrix: `reports/confusion_matrix_handwritten.png`. The remaining mistakes are listed in `reports/metrics.json`.

### Lesson search

197 queries (English titles, "explain … in <language>", and Arabic glossary questions): **Recall@1 = 97.0 %, Recall@3 = 100 %**.

### Knowledge base

Each phrasing is normalised, stopwords are removed, and each word adds its English glossary twin and its **synonym-group** token
(`training/assistant/faq_synonyms.json`, for example صمم / made / built / developer → one token; دفع / pay / CliQ → one token).
Character n-grams catch Arabic word forms with a different prefix or suffix (حجز / احجز / حجوزات). The answer texts are indexed too.

| Test | Questions | Top-1 | Top-3 |
|---|---|---|---|
| Held-out phrasings (5-fold: each phrasing is removed from the index and asked) | 624 | 62.0 % | 80.0 % |
| Hand-written questions (`kb_test.csv`) | 44 | **75.0 %** | **93.2 %** |

Through the whole website rule (intent model + routing below), 70 % of the hand-written questions are answered from the knowledge
base and 74 % of those answers are the expected one; the others get the normal intent answer. Of the hand-written error messages
and hint requests, 2 % would reach the knowledge base. Honesty note: I added synonyms after looking at the first misses of
`kb_test.csv` (top-1 went from 61 % to 75 %), so that set partly acted as a development set. The evaluation ignores account
types; on the site a student never gets a company or admin answer, which removes some of the wrong answers.

Word weight (0.5) was chosen on the held-out phrasings: word-only 35 % top-1, character-only 49 %, the mix with synonyms 62 %.

### ONNX export

Both pipelines (TF-IDF + classifier) are exported whole with skl2onnx, so the website does not re-implement the features.
ONNX Runtime and scikit-learn give the **same label for 100 %** of all training and test texts (checked by `train.py` on every run).

## 5. How an answer is built (`LocalModelClient.Chat`)

1. Normalise the question. Greetings and thanks get a short reply.
2. **Intent model**. Error words (`…Error`, `Exception`, `CS1002`, ايرور) or the page's last error route to *error*. A request for the solution routes to *hint*.
   **Knowledge base**: the best answer for this account type (`role` = all, student, company or admin) is used when
   - the intent is *platform* or *progress* and the similarity is at least 0.45,
   - the intent is *off_topic* and the similarity is at least 0.65,
   - the intent is *concept*: a programming answer needs 0.5, or 0.9 when a lesson title matches the question (the lesson,
     with its example and link, is better); an answer about the site needs 0.9.
   Errors and hint requests never use it. The reply is the Arabic or English answer, plus the row's page link.
3. Then, depending on the intent:
   - **concept**: lesson search (the student's language is preferred, Python by default) → lesson summary, key points, the lesson's example with its output, a "try it" prompt and a link to the lesson. Below the minimum similarity it says the topic is not in the lessons yet. It does not guess.
   - **error**: error model → what the error means (English or Arabic), the line the message points to (and the student's own line when the editor sends it), a matching *common mistake* from the lessons, and a guiding question. No corrected code.
   - **hint**: four problem-solving steps, a reminder of the key points of the current lesson, and a pointer to the approved instructor hints. A request for the solution is answered with: "I won't write the full solution …".
   - **progress**: links to My progress and the Learning path (Applications or Insights for company and admin accounts).
   - **off_topic**: a polite explanation of what the assistant can help with.
   - **platform** without a knowledge-base answer: the lesson search, then "I don't have a sure answer yet" with the main pages of the account type.
4. **Screenshots**: the model works on text only. It says so and asks for the error text. Adding OCR would need an extra engine (for example Tesseract).

The writing tools also run on the server without an external model:
- **CV review**: strengths are exact CV lines with achievement verbs; improvements are rule checks (numbers, HTTPS link, skills the job asks for); the cover letter is a template from CV facts.
- **Job post and proposal**: structured templates from the form fields.
- **Check my answer**: rubric phrases with the exact quoted sentence as evidence.
- **Coaching**: the instructor's cue chosen by keywords.

## 6. Limits (said openly)

- Without the generative model (section 10), the assistant **selects and adapts** lesson content and does not write new text. With it, the text is written by the fine-tuned model from the same retrieved content.
- It only knows what is in the CodeMentor lessons (68 chunks) and the knowledge base (119 answers). A topic in neither gets "not in the lessons yet".
- The knowledge base answers with the text written in the CSV. It cannot combine two answers or answer a follow-up about an answer.
- The training questions are generated from templates. Real student questions should be collected (with consent) and labelled to improve it.
- The hand-written test set is small (99 rows, 30 with errors).
- Lesson links open the lesson id in the student's current language path.

## 7. Settings

`appsettings.json` → `Assistant:Provider`:
- `local-llm` (default) uses the CodeMentor classifiers and retrieval, and the fine-tuned generative model writes the chat answer (section 10).
  If `AI/llm/` is missing, it behaves exactly like `local`.
- `local` uses the CodeMentor model only (retrieval answers, no generative model).
- `gemini` uses Google Gemini instead, kept only for comparison. It needs `Gemini:ApiKey` in user secrets and the consent box comes back.

At startup the server logs `Ask CodeMentor is ON: CodeMentor model (local ONNX, version …)`.

## 8. Adding your own answers

1. Open `training/assistant/data/my_answers.csv` in Excel (it is saved as UTF-8 with BOM, so Arabic shows correctly; keep that format when saving: *CSV UTF-8*).
2. Add a row:

| Column | What to write |
|---|---|
| `questions` | several ways to ask, separated by ` \| `, in English and Arabic. More ways = better matching. |
| `answer_en`, `answer_ar` | the answer in each language (one may be empty: the other is used) |
| `topic` | `about`, `platform`, `programming`, `smalltalk` or your own word. `programming` answers compete with the lessons. |
| `role` | `all`, `student`, `company` or `admin`: who gets this answer |
| `intent` | `platform`, `concept`, `progress` or `off_topic`: the questions also train the intent model |
| `link` | optional page, for example `pages/student/study-plan.html` |

3. If people use a word the knowledge base does not know, add it to a group in `training/assistant/faq_synonyms.json`.
4. Run `training\assistant\retrain.cmd`, then restart the site.

`kb_seed.py` wrote the starter set. It refuses to overwrite `my_answers.csv` once it exists (unless `--force`), so your edits are safe.

## 9. Retraining

```
training\assistant\retrain.cmd
```

It rebuilds the lesson data, the labelled questions, trains, evaluates, exports the ONNX files into `src/CodeMentorAI.Mvc/AI`
and writes `reports/metrics.json`. Then restart the site (Stop, Ctrl+F5) so the new files are embedded.
Python 3.12 is installed per user and the packages live in `training/assistant/.venv` (see `requirements.txt`).

## 10. The generative model (fine-tuned LLM)

The classifiers and the search above decide **what** the answer is about and find the CodeMentor content for it.
A small language model, fine-tuned by us on CodeMentor data, then **writes** the answer from that content
(retrieval-augmented generation). It runs inside the ASP.NET server with ONNX Runtime GenAI: no Ollama, no external
process, no API key, and no text leaves the server.

```
question ──► TextNorm ──► intent model (ONNX) ──► route ──┬─► greeting / thanks / screenshot only ──► fixed reply
                         error model (ONNX)               │
                                                          └─► context: error type, lesson chunks, knowledge-base answer
                                                                     │
                                                                     ▼
                                          prompt = "Account: <role> / Context: [1] … / Question: …"
                                                                     │
                                                                     ▼
                                fine-tuned Qwen2.5-1.5B (ONNX int4, CPU, LocalLlm.cs) ──► answer
                                                                     │
                                         safety checks: no code for solution requests,
                                         grounding ≥ 0.6 for explanations, 40 s time limit
                                                                     │
                                          passes ──► generated answer   fails ──► retrieval answer (sections 5–9)
```

| | |
|---|---|
| Base model | `Qwen/Qwen2.5-1.5B-Instruct` (Apache-2.0 licence, 1.5 B parameters), downloaded once by `download_base.py` |
| Method | LoRA, rank 16, alpha 32, dropout 0.05, on all attention and MLP projections (18.5 M trainable parameters, 1.2 %); bf16; 2 epochs; lr 2e-4; loss on the answer tokens only |
| Data | `llm/build_sft.py`: 1,399 training and 148 evaluation conversations, built from the lessons (concept questions in English and Arabic, common mistakes, refusals of full solutions), the knowledge base phrasings, error explanations and off-topic replies. Each example has a distractor context, so the model learns to use only the relevant part. Evaluation lessons and answers are held out as whole groups. |
| Training | 28 minutes on an RTX 3070 Laptop GPU (8 GB) |
| Export | merged model → ONNX **int4** for CPU with the `onnxruntime-genai` model builder (`llm/export_onnx.py`), about 1 GB, into `src/CodeMentorAI.Mvc/AI/llm/` |
| Server code | `Assistant/LocalLlm.cs` (loads once on the first question, one generation at a time, 380 new tokens max, 40 s limit), `LocalModelClient.Generate` in `LocalAssistant.cs` |
| Speed | about 27 tokens/s on the i7-11800H CPU: a typical answer takes 3–8 s; the first question also loads the model (about 2 s) |

### Results

Training curve: `training/assistant/reports/llm_loss.png`. Evaluation loss on the held-out conversations went from **0.916** (base model)
to **0.039** at its best and **0.052** at the end (perplexity 2.50 → 1.05). The small rise in the second epoch is mild overfitting.

Base model vs fine-tuned model on 30 held-out questions (`reports/llm_compare.json`, every answer included for reading):

| | Base | Fine-tuned |
|---|---|---|
| ROUGE-L against the reference answer | 0.238 | **0.967** |
| Grounding (answer words found in the context or question) | 0.38 | **0.87** |
| Answers in the language of the question | 0.93 | **1.00** |
| No code when the full solution is asked for (3 questions) | 0.67 | **1.00** |
| Seconds per answer (GPU, bf16) | 6.4 | 3.7 |

Said openly: the very high ROUGE-L comes partly from the model learning to **reuse the given context** in the CodeMentor style.
The held-out lessons were never trained on, but their text is in the prompt. The scores show that the model follows the context and
the rules; they do not show that it knows programming beyond that context.

### Safety and fallback

- **Hints, not solutions**: a solution request that gets a code block from the model is replaced by the retrieval hint.
- **Grounding check** (`LocalModelClient.Grounding`, the same measure as `evaluate.py`): for explanations, if fewer than 60 % of the
  answer's content words are in the context or the question, the answer is likely invented and the retrieval answer is shown instead.
  In the browser check, an invented company answer (grounding 0.27) was blocked this way.
- Model files missing, loading failure, busy for more than 20 s, or no answer in 40 s → the retrieval answer.
- Greetings, thanks and screenshot-only messages keep their fixed replies.

### Limits

- It can still be wrong in fluent language inside the 60 % threshold. The sources under each answer are the lessons it used.
- It runs on the CPU, one question at a time; several users at once wait in turn (up to 20 s, then the retrieval answer).
- Answers are not streamed yet: the reply appears when it is complete.
- Retrieval can pick a near-miss lesson (for example *C# · List&lt;T&gt;* for a Python list question); the model then answers from what it was given.

### Rebuilding it

```
training\assistant\llm\train_llm.cmd     (creates llm\.venv, downloads the base model, builds the data, fine-tunes, compares)
training\assistant\llm\export_llm.cmd    (ONNX int4 export, copies to src\CodeMentorAI.Mvc\AI\llm)
```

Then restart the site. The base model, the training outputs and `AI/llm/` are large and are **not in git** (`.gitignore`);
after cloning, run both scripts or copy the `AI/llm` folder. Without it the site works with the retrieval answers.

Screenshots: `docs/screenshots/ai-llm-student.png`, `ai-llm-company.png`, `ai-llm-admin.png`.

## 11. Live answers from the database

Questions about the account's own data ("خبرني عن عدد الطلاب الي بحاجه ل اهتمام؟", "how am I doing?", "how many applicants do I have?")
are answered with numbers read from SQL Server at that moment (`Assistant/LiveData.cs`, `AssistantLiveData`).

1. `AssistantLiveData.Detect(role, question)` matches the normalised question (Arabic, Jordanian Arabic and English words) to a data topic
   for that role. A how-to question ("how do I book a session") is left to the knowledge base, and a student's question must be about
   their own records ("my", "عندي", "حجوزاتي"…).
2. Read-only EF Core queries build the answer. The user id and role come from the signed-in session, never from the request.
3. The numbers are shown **exactly as read**, in the language of the question, with a link to the page that has the details.
   They are not rewritten by the generative model: in the browser check it copied the numbers but added invented follow-up text and
   mixed languages, so numbers go straight to the user.

| Role | Topics | Scope |
|---|---|---|
| Admin | students who need attention (risk model), activity today / 7 days, accounts by role, average mastery and weakest topics, bookings, payments, jobs and applications | platform totals only; names are on the linked admin page. Test accounts (`@example.test`) are left out, as on the admin pages, unless there are no real students yet (the answer then says so). |
| Student | my level, mastery, strongest and weak topics, lessons completed, study minutes; my bookings; my job applications; my payments | own records only |
| Company | my opportunities and applicants; submissions waiting for review; messages | own records only |

Tests: `LiveDataTests.cs` (47 phrasings by role, the ones that must not match, and API tests showing that a student never gets admin
numbers and a new account sees only its own empty records). Browser check on the test instance: 32 data questions as admin, student
and company, all answered in under a second, and a how-to question still answered by the knowledge base.
Screenshots: `docs/screenshots/ai-data-admin.png`, `ai-data-student.png`, `ai-data-company.png`.

## 12. Screenshots and images (local OCR)

Images sent with 📎 Add image, 📸 Capture screen or Ctrl+V are **read on the server** with the OCR engine built into Windows
(`Windows.Media.Ocr`, English and Arabic). Nothing is downloaded and nothing leaves the server.

| | |
|---|---|
| Code | `Assistant/ImageText.cs`, `AI/windows-ocr.ps1` (run with the built-in Windows PowerShell; at most 2 at a time, 20 s limit) |
| Speed | about 0.4–0.5 s for a screenshot of code or an error, about 1.3 s for a full page |
| Preparation | screenshots narrower than 700 px are enlarged 3×, others up to 2× (small code fonts are read much better) |
| Arabic | both engines run; the Arabic engine returns RTL words in visual order, so Arabic lines are put back in reading order |

What happens with the text:
- It is answered like a typed message: error model, lessons, knowledge base, live data, generative model. The reply shows a
  collapsed **“📸 I read this from your image”** box, so the user can check what was understood.
- A question typed with the image is answered together with the image text.
- **Code with a misspelled name** (typed or in a screenshot): `LocalModelClient.Typo` finds a name used once that is one letter away
  from a name the code assigns (`totl` / `total`) and points to it with a guiding question.
- **A whole page** (many short lines, no question): the reply names the page (the biggest text on it) and asks what to explain.
- **No text** (a photo or drawing): the reply says so and asks the user to describe what they want, instead of refusing.

Tested with real screenshots (`tests/CodeMentorAI.Mvc.Tests/ocr/*.png`, `ImageTextTests.cs`): a Python traceback, a C# compiler error,
code with a typo, an Arabic question, a photo without text and a full admin page. Screenshots: `docs/screenshots/ai-ocr-*.png`.

Limits: OCR can misread small or stylised fonts (for example `range(S)` for `range(5)`); the preview shows this. It reads text only:
it does not understand diagrams or photos. A next step would be a small local vision-language model (for example Qwen2-VL-2B, which
fits the RTX 3070 for inference); it is not installed. On a server without Windows OCR, images get the text-only message.

## 13. Understanding, not memorising: follow-ups, relevant context and honest checks

A fair question about an offline model is whether it only recalls stored answers. It does not look answers up by question: the
fine-tuned model writes each answer from the context that retrieval found. Its weakness was different: it was trained on answers
that mostly copy that context (section 10), so a wrong context gave a wrong answer, and follow-up questions were not understood.
Changes (`Assistant/LocalAssistant.cs`, `Assistant/LocalLlm.cs`):

| Change | What it does |
|---|---|
| Follow-ups | The last turns of the conversation are in the prompt ("Earlier conversation"). A short follow-up ("and in Java?", "طيب ليش؟", "مثال ثاني") is searched together with the questions before it, and written out in full for the model ("what is a dictionary in Java?"). |
| Language named = that language only | "dictionary in python" no longer gets the C# Dictionary lesson. |
| Context must be about the question | Most topic words of the question must be in a lesson or knowledge-base answer, and both sides of a comparison ("list or set", "let and const"). Otherwise it is not used. |
| General knowledge, said openly | With no CodeMentor context, a programming question is answered from the model's own knowledge and the answer says so ("ℹ️ general answer, not from a CodeMentor lesson"). Questions about the site are never answered this way. |
| Checks on every generated answer | Paraphrase allowed: 45% of the content words must come from the context, question or conversation (was 60%, error help is now checked too). Rejected: wrong language, Chinese characters, the prompt echoed back, repeated sentences, a follow-up that repeats the previous answer, and code in a hint when the student asked not to get the solution (the code is removed; the steps stay). |
| Greedy decoding | Same question, same answer. Sampling (temperature 0.7) gave a different and sometimes wrong answer on each run. |

**Evaluation on 20 new questions** (not in any training file; 3 are follow-ups), judged by hand:
`training/assistant/reports/llm_novel_eval_judged.md`.

| | Pass | Partial | Fail | Score |
|---|---|---|---|---|
| Before | 5 | 5 | 10 | 38% |
| After | 8 | 7 | 5 | 58% |

Time per answer on CPU: about 4 to 10 seconds. Screenshot: `docs/screenshots/ai-reason-student.png`.

**Honest limits.** Follow-ups that need reasoning ("why not use if instead?", "another example", "and in Java?") still fail:
the model repeats the earlier answer, and the checks now catch that and show the lesson or "not found" instead of a wrong answer.
This is the limit of a 1.5B model trained on single, copy-style answers, not of the retrieval.

**What would help next (not done; needs downloads, so it waits for approval):**
- GPU: the RTX 3070 Laptop (8 GB, driver 528.92) can run the model with DirectML (`Microsoft.ML.OnnxRuntimeGenAI.DirectML`,
  about 100 to 200 MB, plus a DirectML export of the same weights, done locally). Expected about 1 to 2 seconds per answer instead of 4 to 10.
  CUDA would also need the CUDA 12 and cuDNN 9 runtimes (several GB). The CPU path stays as the fallback.
- Better training data matters as much as size: answers that explain in their own words instead of copying, multi-turn examples
  (follow-up → full answer), "why" and comparison questions, and examples with no context.
- Qwen2.5-3B-Instruct with QLoRA fits the 8 GB GPU (batch 1, gradient checkpointing). Download about 6 GB, training about 1 to 1.5 hours
  (the 1.5B LoRA took 28 minutes), int4 ONNX about 2 GB. It is clearly better at following instructions, Arabic and multi-step answers,
  but on CPU it is about half as fast (8 to 20 seconds per answer), so it should come with the GPU change.
