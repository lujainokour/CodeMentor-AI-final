# AI features: how they work

CodeMentor AI uses three kinds of "AI", each where it fits:

| Feature | Technique | Runs where |
|---|---|---|
| Needs-attention flag (risk) | Logistic regression, exported to ONNX | Server, ONNX Runtime (no internet, no key) |
| Student level and topic mastery | Bayesian Knowledge Tracing (BKT) | Server, plain C# |
| Study plan | Rules over real study time, next lessons, weak topics and tasks | Server, plain C# |
| Summaries, coach notes, chat, screenshots | Large language model (Gemini by default) | Through the server; the key never reaches the browser |

Everything except the LLM text works without an API key. Without a key the AI buttons say so and the rest of the
page works normally.

## 1. Risk model (needs attention)

- File: `src/CodeMentorAI.Mvc/AI/codementor_risk.onnx`, embedded in the build. On start the server checks its
  SHA-256 (`7bc9929d…c171e`) and refuses a different file.
- Pipeline: `Scaler` (standardisation) → `LinearClassifier` (logistic). Input `X` is `float[N,14]`; output
  `probabilities[:,1]` is the risk.
- Version `risk-lr-2026-12-pilot-c3`, threshold **0.3793** (risk ≥ threshold → "needs attention").
- Test AUC **0.676**. This is a pilot model trained on simulated learning data. It is a prompt for an admin to look,
  never a grade or an automatic decision, and students never see the word "risk".

### Features (model order, last 14 days unless stated)

| # | Feature | Source in the database |
|---|---|---|
| 1 | active_days | days with any learning event, or ≥ 60 s of tracked study time (max 14) |
| 2 | events | lessons + check answers + quizzes + code runs + assistant questions |
| 3 | lessons_completed | `LessonCompletions` |
| 4 | check_attempts | answers in lesson checks (`AttemptAnswers` of `LessonCheck` assessments) |
| 5 | check_accuracy | correct / attempted (training mean if none) |
| 6 | first_try_rate | share of questions answered right the first time ever |
| 7 | code_submissions | `CodeSubmissions` |
| 8 | code_pass_rate | submissions whose tests all passed |
| 9 | quiz_attempts | level quiz attempts |
| 10 | best_quiz_score | best level quiz score, 0–100 |
| 11 | hints_used | hints revealed in task workspaces |
| 12 | days_since_last | days since the last event (max 30; sign-up date if none) |
| 13 | activity_trend | events in the last 7 days − events in the 7 days before |
| 14 | experience | the student's self-reported experience from the profile |

Missing rates use the training mean so a student is not punished for data that does not exist yet. Each input is
clipped to ±3 standard deviations of the training data, so one extreme number cannot dominate.

### Explanations

For a linear model the effect of each feature is exact: `coef × (x − mean) / sd`. The admin drawer shows the three
strongest effects in the direction of the result in plain words (▲ raises, ▼ lowers the risk) and the full input
table. The C# test suite checks that ONNX Runtime and this manual formula give the same probability.

## 2. Level and mastery (BKT)

Each answered question belongs to a topic ("Python · Loops"). For every topic the answers are replayed in time order:

```
P(known) starts at 0.25; slip 0.10; guess 0.20; learn 0.15
after a correct answer:  P = P(1−slip) / (P(1−slip) + (1−P)guess)
after a wrong answer:    P = P·slip / (P·slip + (1−P)(1−guess))
then:                    P = P + (1−P)·learn
```

Overall mastery is the answer-weighted average. Level: < 40 Beginner, < 60 Developing, < 80 Proficient, otherwise
Advanced. Advanced needs at least 10 answers (otherwise Proficient). With fewer than 3 answers the level is
Beginner, or "New" if the student has no answers and no completed lessons yet.

## 3. Study time and the 7-day plan

- `js/study-heartbeat.js` sends a beat every 30 s, only while the tab is visible and the student used the mouse or
  keyboard in the last minute. The server credits at most 30 s per beat, ignores beats closer than 25 s and caps a day
  at 16 h, so the number cannot be inflated by opening many tabs.
- Plan minutes: the number the student chose, otherwise their real average (rounded to 5), otherwise 30.
- Each day fills the budget with the next lessons in order; every third day starts with a 15-minute review of the
  weakest topic; a practice task is added when 15+ minutes remain; day 7 is a weekly review plus the level quiz when the
  level is nearly finished.
- An optional AI coach note is added on request; if the model is unavailable a rule-based note is used.

## 4. Assistant: page context and screenshots

- The chat sends what the student is looking at: page kind (lesson, task, editor, assessment, progress, plan),
  lesson or task id, heading, up to 2,500 characters of visible text, their own code and the last error. Hidden
  elements, solutions, inputs and the assistant panel are never read. The server clips every field again and tells the
  model that page text is untrusted data; on assessment pages it never gives the answer.
- Screenshots: 📎 upload, 📸 capture the screen, or paste. The browser shrinks them to a JPEG ≤ 1600 px. The server
  accepts ≤ 2 MB, decodes the base64 and checks the real file type from its first bytes (PNG, JPEG or WebP only;
  SVG and anything else is refused). Images are sent to the model and not stored.

## Architecture

```
Browser ──fetch──> Api*Controller ──> InsightsService ──> FeatureExtractor ─┐
                                       │                Mastery (BKT)      │
                                       │                RiskModel (ONNX) <─┘
                                       └─> StudentInsights (snapshot table)
InsightsRefresher (background, every 6 h) ──> InsightsService.RefreshAsync
StudyService ──> StudyActivity, StudyPlans
AssistantService ──> ModelClient (Gemini / OpenAI) — key from user-secrets only
```

## Endpoints

| Method | Path | Who |
|---|---|---|
| GET | `/api/admin/insights?includeTest=` | admin |
| GET | `/api/admin/insights/model` | admin |
| POST | `/api/admin/insights/recompute` | admin (CSRF, rate-limited) |
| GET / POST | `/api/admin/insights/{id}`, `/{id}/recompute`, `/{id}/summary` | admin |
| GET | `/api/student/insights` | student (own data only) |
| POST | `/api/study/heartbeat` | student (CSRF, 12/min) |
| GET / POST | `/api/student/study-plan` | student |
| PUT | `/api/student/study-plan/{planId}/days/{day}` | student |
| POST | `/api/assistant/chat` (with `page`, `image`) | signed-in users |

## Tables (migration `StudyInsights`, additive only)

- `StudentInsights` — one snapshot per student: risk, flag, level, mastery, features, reasons, AI summary.
- `StudyActivity` — one row per student per day: active seconds, beats, pages.
- `StudyPlans` — generated plans (JSON days), minutes source, coach note, done days (bit mask).

## Limitations

- The risk model is a pilot trained on simulated data (AUC 0.676). Retrain on real platform data once enough students
  have used it, then replace the `.onnx` file and its SHA-256 and version.
- With no activity in the last 14 days every student looks inactive, so on a quiet database most students are flagged.
- BKT parameters are standard textbook values, not fitted per topic.

## Tests

`tests/CodeMentorAI.Mvc.Tests/InsightsTests.cs` (model parameters, ONNX = manual formula, clipping, flagging, BKT,
features, plans) and `AssistantContextTests.cs` (page context clipping, image validation).
