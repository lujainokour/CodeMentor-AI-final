# FINAL HANDOFF (project frozen)

**Verified at freeze:** `dotnet build CodeMentorAI.Mvc.sln` = 0 warnings, 0 errors. EF: 12 migrations applied to `CodeMentorAI_Mvc_Dev` (InitialCreate ... CompanyPortal), no pending model changes. Last full regression: 0 failures (see "Final regression run").

## Completed features
Original 84 pages byte-identical (only hooked JS copies differ); authentication (scrypt, sessions, CSRF, roles, admin CLI); Gemini assistant (server-side key); curriculum, learning ledger with server grading/unlocks, placement, onboarding, drafts; Student Tutor workflow (a Student with teaching permissions) with Admin oversight; platform sessions/bookings; Virtual Internship; student services; Company portal (profile, opportunities, applications, interviews, training review, messages).

## Incomplete features
Portfolio publishing / Talent Directory (company talent pool always empty); Community; 6 Teacher pages; remaining Admin pages and Admin company directory (Suspended only settable in DB); passkeys (no authenticator to verify); company-originated service requests; Company flow not re-checked in a real browser. These still run browser-local as in the original.

## Database status
SQL Server LocalDB `(localdb)MSSQLLocalDB`, database `CodeMentorAI_Mvc_Dev`, all migrations applied, none destructive. `StudentRecords` kept as backup. Original project/databases untouched; no legacy accounts imported. Test accounts created by the suites remain in the dev DB (`*@example.test`). Nothing committed or pushed.

## Visual Studio startup
1. Open `CodeMentorAI.Mvc.sln` (VS 2022 17.14+/2026 with .NET 10 SDK); startup project `CodeMentorAI.Mvc`.
2. Package Manager Console (default project CodeMentorAI.Mvc): `Update-Database` (or `dotnet ef database update` in src/CodeMentorAI.Mvc).
3. Optional Gemini key: `dotnet user-secrets set "Gemini:ApiKey" "<key>"` or env `GEMINI_API_KEY`.
4. Optional admin: `dotnet run -- --create-admin` (see AccountTools usage).
5. F5 (the http/https launch profiles on ports 5183/7296 are in the allowed-origins list `Auth:Origins` in appsettings.Development.json; any other port must be added there or sign-in/saves fail with "This request was blocked. Reload the page and try again."), or `dotnet run --urls http://localhost:5190` (Development environment seeds the curriculum on startup).

## Final test results
auth 25, assistant chat 5, assistant tools 26, student records 35, learning ledger 38, phase 6 38, restart 3+4, accounts 26, mentoring 71, internship 23, platform 45, services 26, company 52, hook all pass. 0 failed.

---
# CodeMentor AI → ASP.NET Core MVC (.NET 10): migration status

Solution: `CodeMentorAI.Mvc.sln` (open in Visual Studio 2022/2026). Project: `src/CodeMentorAI.Mvc`.
The original project (`..\CodeMentor-AI`) and its databases are read-only inputs and were not modified.

## Phase 1 (done): foundation, database, all pages as Razor views
| Item | State |
|---|---|
| ASP.NET Core MVC, net10.0, EF Core 10 (SqlServer), `ApplicationDbContext` | Done, builds with 0 warnings |
| Entities | Reverse-engineered once from the 23-table reference schema (`CodeMentorAI_SchemaRef`, a scratch LocalDB copy of `database/schema.sql`), 20 table entities + 3 keyless view entities |
| Migrations | `InitialCreate` (tables, PKs, uniques, FKs, indexes, defaults) and `BusinessRules` (51 CHECK constraints, 3 views, 2 functions, 3 procedures, 20 triggers, taken unchanged from the schema via `tools/extract-business-rules.cjs`) |
| Dev database | NEW `CodeMentorAI_Mvc_Dev` on `(localdb)\MSSQLLocalDB`. Verified: 23 tables, 37 FKs, 51 checks, 3 views, 2 functions, 3 procs, 20 triggers (same counts as the reference). EF adds extra FK indexes, so total index count is higher than the reference |
| Static assets | `css`, `js`, `assets`, `vendor`, `manifest.json` copied unchanged into `wwwroot` |
| Pages | 84 of 84 original pages (80 under `pages/`, 4 root) are Razor views behind 8 controllers at the SAME URLs. Verified byte-identical output with `tools/verify-pages.sh` (only `@` is escaped for Razor); Razor tag helpers are removed so markup is not rewritten |
| Visual check | Login page rendered at desktop width in the in-app browser, all assets 200. Full desktop + mobile comparison of every page is NOT yet done |

Regenerate views after editing an original page: `node tools/generate-views.cjs <original> src/CodeMentorAI.Mvc`.

## Phase 2 (done): authentication
| Item | State |
|---|---|
| Endpoints | `GET /api/health`, `GET /api/auth/status`, `POST /api/auth/signup|login|logout|reauth|change-password`: same JSON contract as the Node server, so `js/server-auth.js` and the login/signup pages work unchanged |
| Storage | New tables `UserCredentials`, `UserSessions`, `AuthAudit` (migration `AuthTables`) hanging off `Users`. Reference tables untouched, except `CK_Users_1` which now also allows `Company` (deliberate, in the migration) |
| Passwords | scrypt in the Node format (`scrypt$N$r$p$salt$hash`, NFKC), so hashes from the original database can be imported later. Min 12, max 256 characters |
| Sessions | Random token in an HttpOnly, SameSite=Strict cookie (Secure outside Development); only its SHA-256 is stored; idle 120 min, absolute 12 h; new session on every login/signup/password change (fixation defence); other devices signed out on password change |
| Protection | Origin allow-list (`Auth:Origins`) + JSON-only for state-changing API calls, per-session CSRF header, rate limits (signup, login by IP and email, reauth, change-password), identical error for wrong password and wrong role, audit log without secrets, security headers |
| Authorization | `[RequireSession("student", ...)]` and `[RequireCsrf]` filters ready for every later API |
| Tests | `node tools/auth-smoke.mjs` (app running): 25 of 25 pass, including foreign origin, missing CSRF, no session, fixation, rate limit. Login through the real login page verified in the browser |
| Not done | Passkeys (status reports `passkeys:false`, endpoints return 501); admin account creation (admins cannot self sign up; needs a CLI/seed step); page-level server guards (the original also guarded pages only in the browser) |

Dev database now holds disposable smoke-test accounts (`smoke-*@example.test`).

## Phase 3 (done): Gemini AI Assistant chat
| Item | State |
|---|---|
| Endpoints | `GET /api/assistant/status`, `POST /api/assistant/chat` (same contract as Node: `{text, sources, conversationId, mode}`); `POST /api/assistant/tool` returns 501 |
| Rules kept | Signed-in session required, role and owner from the session (never the body), CSRF, consent flag required, 2,000-character limit, 30 messages per session per 15 min, 1 s between messages, one request at a time per conversation, 5 in flight, conversations in memory for 30 minutes and private to their owner, reply validated (non-empty, at most 8,000 characters, sourceIds array), reference notes and the same system instructions |
| Provider key | Server configuration only: environment variable `GEMINI_API_KEY` (+ optional `GEMINI_MODEL`, default `gemini-3.1-flash-lite`) or `OPENAI_API_KEY` + `OPENAI_MODEL`. For Visual Studio use user-secrets: `dotnet user-secrets init` then `dotnet user-secrets set Gemini:ApiKey <key>` in `src/CodeMentorAI.Mvc`. Nothing is stored in the repository or sent to the browser |
| Tests | `node tools/assistant-smoke.mjs`: 11 of 11 pass with a REAL Gemini reply and a follow-up; no-session, no-CSRF, no-consent, empty, too-long, unknown and foreign conversations are rejected. The floating "Ask CodeMentor" button on a student page sent a question and received a real reply in the browser |

### Phase 3b (done): assistant role tools
| Item | State |
|---|---|
| Tools | All 11 from `server/assistant-tools.mjs`: My progress, Practice hint, Exercise coaching, Check my answer, CV review, Application preview, Portfolio entry, Freelance proposal (student), Job post draft (company), Learning insights (admin), Attempt help (hidden, student). The server decides which role sees which tool; rubrics and answer keys stay on the server |
| Storage | New table `AssistantAttempts` (migration `AssistantAttempts`; CHECKs on source and score, unique per user + attempt key, FK to `Users` with cascade). Only task, counts and a category are stored, never answers, code, CVs or chats |
| Tests | `node tools/assistant-tools-smoke.mjs`: 29 of 29 pass, including REAL Gemini calls (rubric check with quoted evidence, proposal draft, CV review with strengths verified as exact excerpts), consent rules, role separation (student/company), CSRF, duplicate attempt ids, HTTPS-only portfolio link. In the browser the Tools button lists the tools and "Practice hint" returned the approved hint |
| NOT TESTED | The admin "Learning insights" tool (admin accounts cannot be created yet) and the Arabic replies |
| Run the suites | Restart the app between suites: signup is limited to 10 per hour per IP in memory |

## Phase 4 (done, with a documented limit): student learning data in SQL Server
| Item | State |
|---|---|
| API | `GET /api/student/records`, `PUT /api/student/records/{key}`, `DELETE /api/student/records/{key}`. Student role only (company/admin get 403), CSRF required, owner always the session user |
| Table | `StudentRecords` (migration `StudentRecords`): PK (UserId, StoreKey), JSON value, revision, cascade delete with the user. It holds the same keys the browser already uses: onboarding, language, placement (+ choice, recommendation), learning progress per language (lessons, tasks, checks, quiz scores and attempt history, task results), code drafts, subscription demo |
| Integrity | The server refuses: wrong shape or version, duplicate or unknown lesson / task / level ids (per language, from the real curricula via `tools/extract-curriculum-ids.cjs`), scores outside 0..100 or non-numeric, a last score above the best score, a revision that goes backwards (409), keys outside an allow-list, records over 256 KB. Nothing is created for a student who has not done the work |
| Frontend | The only JS change is `wwwroot/js/learning-storage.js` (the original is untouched): when the browser profile matches the signed-in SERVER student it merges the server records into localStorage before any page script reads them, uploads local-only records, saves a backup (`codementor-sync-backup:*`) before replacing a differing local copy, then writes every save/removal through to the server. No server or a different account means no sync and the old behaviour. localStorage is never cleared |
| Rules unchanged | Scoring, the 70% pass mark, unlock rules and the progress/report calculations still run in the browser from the original, untouched domain files. `tools/verify-assets.sh`: 164 css/js/asset files, only `js/learning-storage.js` differs; `tools/verify-pages.sh`: 84 of 84 pages identical |
| Tests | `tools/run-records-suite.sh`: 35 API checks (authorization, isolation between students, score and id integrity, revisions, size, logout/login) + 2 after a server restart; `node tools/learning-storage-sync.test.cjs`: 10 hook checks; original domain/repository/report/path tests still pass (learning-domain, learning-repository, placement-store, learning-report, learning-path-page, progress-page) |
| Real browser journey | Sign-up, onboarding (python / beginner / foundations), placement test and result, level-1 override, four lessons with checks, level-1 quiz failed at 50% (Level 2 stayed locked) then passed at 100% (Level 1 completed, Level 2 current), learning report showing best/last scores and 2 attempts. Then: browser storage wiped + logout + login again restored everything from SQL Server; server restart kept the session and the data |
| Limits (blockers) | (1) Quiz and task scoring still happen in the browser, so the server cannot recompute a score from answers; it only bounds and cross-checks what is saved. Server-side grading needs the curriculum (questions, answer keys, tests) seeded into the relational tables. (2) The 23 relational learning tables (Enrollments, LessonCompletions, AssessmentAttempts, CodeSubmissions...) are NOT populated: the schema only seeds a 3-level Python subset and the app has 6 Python and 3 JavaScript levels. Moving from `StudentRecords` to those tables is the next data phase. (3) Writes are synchronous requests on purpose (so nothing is lost when a page navigates); a slow server slows saves. (4) Coding-task runs happen in the browser (Pyodide); only their saved results are stored. (5) The JavaScript track and coding-task attempts were covered by API tests but not walked in a real browser. |

## Phase 5 (done, with the limits below): complete curriculum and relational learning backend
### Curriculum seed
| Item | Result |
|---|---|
| Source | `tools/extract-curriculum-seed.cjs` reads the original project's own curriculum files (read-only) into `Data/Sql/curriculum-seed.json`. It stops with an error instead of guessing when something does not fit the schema (it did not) |
| Seeded (insert-only, repeatable) | 13 languages, 2 courses (`python-core`, `javascript-core`), 9 levels (6 Python + 3 JavaScript), 36 topics, 36 lessons, 36 level objectives, 45 assessments (9 level quizzes at 70% + 36 lesson checks at 100%), 72 questions, 216 options with the answer keys, 18 coding tasks, 63 test cases, 36 hints. Order, titles, texts, keys, tests and the 70% mark come straight from the original files |
| How | `Data/CurriculumSeeder.cs`: runs at startup in Development (`Curriculum:SeedOnStartup`) or with `dotnet run -- --seed-curriculum`. Existing courses are never modified: they are compared with the seed (titles, order, every prompt, option and key, tests, publication) and any difference is reported. Verified: the first run created both courses, the second run reported "0 created, 2 compared, 0 mismatches"; SQL check: every question has exactly one correct option and everything is Published |

### Schema / application mismatches found (reported; none was resolved by guessing data)
1. **Task codes**: `CodingTasks` is unique on (TaskCode, VersionNo) for the whole database, but Python and JavaScript share 6 task ids (student-profile, receipt, grade-checker, sum-numbers, list-summary, task-manager). Resolution: non-Python task codes are prefixed with the language (`javascript:student-profile`), the same convention the browser storage keys already use. Schema unchanged.
2. **Learning goal**: onboarding offers "Solve problems" (`problem-solving`) but `CK_StudentProfiles_2` only allows Foundations, Projects, Career. Resolution: migration `AllowProblemSolvingGoal` adds `ProblemSolving` (reversible; the application is the source of truth). Experience is mapped by its three labels: Just starting = Beginner, Know the basics = SomeExperience, Have some practice = Experienced. **Confirmed by the project owner on 2026-11-22.**
3. **Passed output**: the application accepts a case after normalising line endings and trailing whitespace; the database trigger requires an exactly equal output for a passed case. Resolution: a case the browser reports as passed stores the expected output as ActualOutput (equal after that normalisation); failed cases store the real output. The browser's raw result stays in StudentRecords.
4. **Lesson checks** have no attempt history in the browser (only the latest answer per lesson). Correct checks become LessonCheck attempts plus completions; wrong checks are not stored relationally (the latest one stays in StudentRecords).
5. **Placement** (bank, attempts, result) was not migrated: the placement bank is a separate content set that the seed does not cover. Placement, onboarding, the placement choice, code drafts and the subscription demo stay in `StudentRecords`.
6. **Display-only curriculum fields** (level stage/goal/progression, lesson objectives and exercise, sources, guides) have no column and are not duplicated in SQL; the static curriculum files remain the source for what the pages show.
7. **Answer keys in the browser**: the existing frontend grades locally and therefore still ships the keys inside the static curriculum JavaScript (unchanged, as required). The new APIs never return keys; the server re-grades with its own copy. Removing the keys from the browser would need frontend changes (not done).
8. Technical: `AssessmentAttempts.StartedAtUtc` has a DEFAULT that stamps imports with the import time and then breaks the schema's own check; the model now always sends the value (null for imports).

### Server-authoritative ledger (`Student/LearningLedger.cs`)
| Item | State |
|---|---|
| Mapping | StudentRecords learning record -> StudentProfiles, Enrollments, LessonCompletions (+ LessonCheck attempts for correct checks), AssessmentAttempts + AttemptAnswers (level quizzes), CodeSubmissions + SubmissionTestResults (browser-reported runs, EvidenceOrigin `browser-import`, because the server cannot execute code) |
| Grading | Quiz and lesson-check answers are re-graded with the keys in SQL Server; a claimed score that differs is refused (`score_mismatch`); the database view `vAssessmentScores` is a second check. Task cases are re-checked (input, expected output, normalised comparison, passed count) |
| Unlocks | The same rules as `js/domain/learning.js` run on the server: lessons before quiz, level completed = all lessons + best score >= 70, availability from the previous levels or from the placement choice. New behaviour: the server REFUSES lessons, quizzes and task results of a locked level (`level_locked`), which the browser alone never enforced for direct links |
| Append-only | Nothing is deleted or rewritten; the database triggers (lessons before quiz, immutable attempts, append-only completions) back this up |
| API | Same endpoints as Phase 4 (`/api/student/records`). A learning record is validated, re-graded and stored in ONE transaction with the record. GET returns the browser's own record with the relational facts laid over it (lessons, tasks, scores, attempt history), so the frontend contract is unchanged. New: `GET /api/student/learning/{language}/progress` (the server's decision per level: completed, available, placed out, quiz unlocked, best/last/attempts; no keys) |
| Import | `dotnet run -- --import-student-records` (insert-only, `browser-import`, re-graded; unprovable claims are skipped and listed). `tools/verify-ledger.sql` compares claims with held facts. `tools/run-all-suites.sh` runs every suite and the restart check |

### Results (run on 2026-11-22 against the new dev database)
| Check | Result |
|---|---|
| `tools/learning-ledger-smoke.mjs` (HTTP, Python and JavaScript cycles) | **41 of 41**: failed attempts (50% / 25%) stored, inflated score refused, locked level and quiz-before-lessons refused, retry passes, history of 2 attempts, next level unlocked, placement choice 3, tampered record refused, task result tampering refused, failed task run stored, JavaScript 3 levels completed, isolation between students, logout/login |
| Persistence after a server restart | **3 of 3** (`verify` mode: server decisions and rebuilt record identical) |
| Other suites on fresh servers | auth **25/25**; student records **35/35** (updated to the stricter rules); assistant chat **5/5** and tools **26/26** run without a Gemini key (live-model steps skipped; with a key they were 11/11 and 29/29 earlier); sync hook **10/10**; original domain, repository, report, path and progress tests pass |
| Page and asset fidelity | `verify-pages.sh`: 84 of 84 pages byte-identical; `verify-assets.sh`: 164 files, only `js/learning-storage.js` differs (the Phase 4 hook). No UI, CSS or colour change in Phase 5 |
| Data consistency (`verify-ledger.sql`) | 18 learning records, 12 profiles, 16 enrollments, 57 lesson completions, 18 quiz attempts, 30 lesson-check attempts, 8 code submissions. Per student and language, completions, attempts and passed tasks are **identical** to the record for 11 of 13 entries. The other 2 hold 0 of 2 lessons because those accounts never saved onboarding (skipped and listed). 8 integrity checks all return 0 (no duplicate completions, no unanswered submissions, no completion without enrollment, no quiz before its lessons, no passed output mismatch...) |
| Import run | 10 records: the real-browser account (4 lessons, 2 quiz attempts) imported fully. 4 summary-only scores (a score with no answers behind it, from Phase 4 smoke accounts) were NOT imported because they cannot be verified. 2 accounts skipped for missing onboarding. The StudentRecords checksum before and after the import is identical |
| Real browser, Python | sign-up, onboarding (goal "Solve problems"), a wrong lesson check (not completed) then a correct one, 4 lessons, quiz failed at 50% (level 2 stayed locked) then 100% (level 1 completed, level 2 available, level 3 locked), a real Pyodide task run accepted as passed. Browser storage wiped + logout + login + **server restart**: learning path and report (best 100%, last 100%, 2 attempts, 1 task, 4 lessons) restored from SQL Server |
| Real browser, JavaScript | language switch, 4 lessons with checks, quiz failed at 25% then 100%, level 2 unlocked, a real JavaScript task run accepted; the Python task with the same id stayed independent |

### Is StudentRecords obsolete? No, keep it
It still holds placement, onboarding, the placement choice, drafts, the subscription demo and the display extras of the learning record (wrong lesson checks, task run details, support data). The learning FACTS are duplicated and verified, but it must stay until placement and those extras have a relational home.

### Limitations / not tested
* Not tested: the Final Project flow, placement in a relational form (not built), multi-tab concurrent saves, the Arabic UI, a student who removes progress in the browser (the server keeps its copy), load or large data.
* A claim the server refuses (for example tampered scores) stays in that browser's local copy until its next page load and is never stored on the server.
* Task evidence is browser-reported: the server checks the cases it is sent but cannot run the code.
* Writes are synchronous requests (Phase 4 choice).

## Phase 6 (done, with the limits below): placement, onboarding and drafts in relational tables
### Audit of the remaining StudentRecords dependencies
| Key | Now | Where |
|---|---|---|
| `codementor-demo-onboarding` | **relational** | `StudentProfiles` (language, experience, goal); reads come back from the profile table |
| `codementor-demo-placement` (attempt, retakes) | **relational** | `AssessmentAttempts` (Kind Placement) + `AttemptAnswers` (unsure supported) + `PlacementAttemptRefs`; graded by the server |
| `codementor-demo-placement-choice` | **relational, server-validated** | `PlacementChoices`; a choice is accepted only if it equals the server's own recommendation (or Level 1 for an override) |
| `codementor-demo-placement-recommendation` | derived | the previous attempt snapshot the browser keeps; the server recomputes recommendations from attempts |
| `codementor-demo-code-<task>` | **relational** | `TaskWorkspaceState` (code, input, time) |
| `codementor-demo-learning` | relational (Phase 5) | ledger tables |
| `codementor-demo-language`, `-language-notifications`, `-onboarding-draft`, `-subscription` | **still StudentRecords** | no relational home in the schema; the subscription is a demo and the others are UI preferences/drafts |
`StudentRecords` is retained as the legacy backup and is still written on every save; nothing was deleted.

### New behaviour and security fix
* The starting level used for unlocks now comes only from `PlacementChoices`. Before this phase a student could write `startLevel: 3` directly and skip levels; now a choice without a saved, submitted attempt, or with a level the placement policy does not recommend, is refused (`choice_mismatch`). The policy is a port of `js/placement-engine.js`: 75% per topic on a level, at most 2 levels skipped. The placement bank (Python 10 questions, JavaScript 12) is seeded from `js/placement-banks.js` with its keys (`tools/extract-placement-seed.cjs`, `Data/PlacementSeeder.cs`).
* Placement and drafts need an existing profile (onboarding first); a submitted placement attempt can never be rewritten (`attempt_immutable`); another student cannot use or take over an attempt id.
* Bug fixed (introduced in Phase 4): the browser sync hook never matched `codementor-demo-code-<task>` keys, so drafts were not synced. Fixed, with a regression check; the browser saves drafts as JSON `{version, taskId, code, input, updatedAt}` and the server now stores and rebuilds exactly that.

### Schema notes (new mismatches, resolved without guessing data)
9. `Questions` has no level column, but placement scores per (level, topic). Each placement question gets a topic row whose code encodes the level (`placement-<lang>-l<level>-<slug>`), which is exactly the grouping the policy uses.
10. The reference schema has no table for a placement choice or for the browser's attempt id: migration `PlacementTables` adds `PlacementChoices` and `PlacementAttemptRefs` (create-only; script reviewed before applying, no drops or alters).

### Results (2026-11-22)
| Check | Result |
|---|---|
| `tools/phase6-smoke.mjs` | **38 of 38** (and 4 of 4 after a server restart): onboarding validation and read-back from the profile table, in-progress attempt with an unsure answer resumes, submission with unanswered questions refused, graded on the server, immutable once submitted, choice without an attempt refused, forged level 3 for a weak attempt refused (server recommends 1), genuine level 3 accepted, override rules, another student blocked, level 3 lessons accepted and level 4 refused, drafts saved/updated/rebuilt/refused for unknown task or wrong format, JavaScript placement and isolation from Python |
| Other suites on fresh servers | auth 25/25, assistant chat 5/5 and tools 26/26 (no Gemini key in this run), student records 35/35, learning ledger 38/38 (its placement-choice checks moved to the Phase 6 suite), restart verification 3/3 + 4/4, sync hook 11/11 |
| Import (`--import-student-records`, extended) | onboarding of every account to profiles; placement attempts and choices re-validated: the real-browser journey account's attempt and choice imported; 2 choices written directly by old test accounts (no attempt behind them) were refused; StudentRecords checksum unchanged (47 rows) |
| Data parity (`verify-ledger.sql`) | 34 of 34 onboarding records equal their profile row; 11 placement attempts in SQL (8 records: the browser only keeps the latest attempt per student, the rest are earlier retakes); 8 validated choices of 10 records (the 2 refused ones above); integrity checks 0 |
| Real browser | sign-up, onboarding (Have some practice / Build projects), real placement test (levels 1-2 right, level 3 wrong): result "start at level 3", "Start here" accepted by the server; learning path shows placed-out, placed-out, current, locked and the server's own progress agrees; workspace draft with input saved; storage wiped + logout + login + **server restart**: draft loaded ("Saved draft loaded" with the code and input), placement recommendation, choice 3 and onboarding restored from SQL Server |

### Limits
* `language`, notification preferences, the onboarding draft and the subscription demo remain in StudentRecords only.
* Wrong lesson checks, task run details and support data still live in the StudentRecords JSON (Phase 5 note).
* Draft saves are synchronous requests; a draft is overwritten by the server copy when the server copy is newer.
* Not tested in a browser: the JavaScript placement through the UI (API only), retaking placement through the UI.

## Phase 7 (partly done): authentication, admin bootstrap, legacy accounts
| Item | State |
|---|---|
| Initial Admin | **Done.** `dotnet run --project src/CodeMentorAI.Mvc -- --create-admin --email you@domain --name "Your Name"` (password from `CM_ADMIN_PASSWORD` or a hidden prompt). Command line only, no web endpoint. Refuses reserved sample emails, passwords under 14 characters, an email that already has an account, and a second admin unless `--allow-additional`. The password is stored only as a scrypt hash; the output masks the email and never prints the password; an audit row is written. Nobody can become admin through sign-up (`invalid_role`) |
| Legacy accounts | **Done as a safe tool, NOT run for real.** `dotnet run -- --import-legacy-accounts <path to the original data/codementor.db>` is a **dry run** (counts and masked emails, nothing written). Writing needs `--apply --confirm-personal-data`; legacy admins are held back unless `--include-admins`. The original file is never opened: a private temp copy is read. Existing emails are never overwritten, unusable hashes are skipped, password hashes are copied unchanged (so passwords do not change), suspended accounts stay suspended, passkeys and sessions are not imported, the run is repeatable. A dry run on the real original database found 2 student accounts (importable 2); they were **not** imported because that needs your explicit consent |
| Roles and ownership | Enforced on the server for every API that exists: Student records and learning (student only, owner = session user), assistant tools (role decided by the server), auth (CSRF, origin, rate limits). An admin or company account gets 403 on student APIs. Admin, company and teaching APIs do not exist yet (Phases 8-9), so there is nothing there to authorise |
| Passkeys | **Not implemented, deliberately.** WebAuthn registration and sign-in are security-critical and cannot be verified here without a real or virtual authenticator, which this environment does not provide. `/api/auth/status` keeps reporting `passkeys: false` and `/api/passkeys/*` returns 501, so the UI does not offer them. Needed: Fido2NetLib (or equivalent), challenge and credential tables, and a test with a virtual authenticator |
| Page-level guards | **Not added.** The original never guarded pages on the server (access-guard.js does it in the browser, and the admin and company demo pages have no server session yet). Adding redirects now would change the approved behaviour; guards belong with Phases 8-9 when those pages get real APIs |

### Results (2026-11-22)
`node tools/accounts-smoke.mjs <base> <original codementor.db>`: **27 of 27**. Covers: reserved email and short password refused; admin created (or refused because an admin already exists, in this run an additional admin with `--allow-additional`); output free of the password and the full email; second creation refused; the admin signs in as admin only (as student it looks like a bad password); no sign-up as admin; an admin gets 403 on student records (read and write); legacy dry run (6 accounts: 3 importable, 1 admin held back, 1 clash, 1 bad hash), masked emails, no account created; `--apply` alone refused; apply with consent imports 3; imported student and company sign in with the **same** passwords; the suspended account stays suspended; the legacy admin, the clashing account and the bad-hash account were not imported; a second run finds nothing to import; the synthetic legacy file and the real original database are byte-identical afterwards.
Note: the development database now contains the admin and legacy test accounts created by this test (`p7-admin-*@example.test`, `legacy-*@example.test`); they are disposable.

## Phase 8 (PARTIAL): Student Tutor workflow in SQL Server. Platform sessions/bookings and analytics NOT done
### What was built
| Item | State |
|---|---|
| Scope | **Student Tutor ("peer mentoring")**: tutor applications, tutor sessions with appointments, bookings, reviews, and the Admin oversight over them. Student Tutor is not a role: it is a Student whose application an Admin approved |
| Tables (migration `MentoringTables`, create-only, script reviewed before applying) | `MentorApplications`, `MentorSessions`, `MentorSlots`, `MentorBookings`, `MentorReviews` with CHECK constraints (statuses, duration 30/45/60, price 0-250, learner is not the mentor, rating 1-5), unique client ids, one application per student, one review per booking |
| API | `GET/PUT /api/mentoring/state` (Student and Admin only; Company gets 403). The JSON is the browser store's own shape, so the existing pages are unchanged |
| Server-side authority | Each account receives only its VIEW: a student sees their own application, the published sessions of approved tutors, their own bookings (as learner or tutor) and, for other people's bookings, only a redacted "this appointment is taken" entry (pseudonymous learner, no notes or meeting link); the tutor's application text is redacted for other students; an Admin sees everything. A change is accepted only if it is a transition that account may perform; ownership always comes from the session, never from the JSON; revisions must advance by exactly one (409 otherwise); the server never deletes by omission; time, duration and price of a booking come from the session |
| Browser hook | `wwwroot/js/peer-mentoring-store.js` (the original is untouched): when a server session of a student with the same profile, or of an Admin, exists, the store pulls its view before each change and pushes the change before saving it locally; a refusal surfaces as the store's normal error message and nothing is saved. SAMPLE records (`sample: true`) stay in the browser, are never sent, and are merged back; the server rejects them (`sample_not_stored`), so they can never reach real data or statistics |

### Workflow rules: approved decision vs what the application already does (existing behaviour kept)
| Workflow | Approved | Existing application (kept) |
|---|---|---|
| Tutor application | Pending -> Approved / Rejected | Pending -> Approved / **Changes requested** / Rejected; Approved -> Changes requested; the student can resubmit from Changes requested or Rejected (back to Pending). The extra status is kept |
| Tutor booking | Pending -> Confirmed / Declined; Confirmed -> Completed / Cancelled | the initial status is named **Requested** (not Pending); Requested -> Confirmed / Declined (tutor) / Cancelled (either party or an Admin); Confirmed -> Completed (after the scheduled end) / Cancelled (before it starts); a Confirmed booking cannot be Declined |
| Opportunity application | Submitted -> Under Review -> Accepted / Rejected / Withdrawn | not touched yet (Phase 9) |

### Results (2026-11-22, development database)
| Check | Result |
|---|---|
| `node tools/mentoring-smoke.mjs` (real authenticated accounts: tutor, learner, another student, company, and an Admin created with the real command-line tool) | **71 of 71**, and **3 of 3** after a server restart (`verify` mode). Covers: company 403 and signed-out 401; no sample or foreign data in a new student's view; application validation (Approved at creation, another account's application, short text, HTTP link, sample records refused); a student cannot approve their own application; stale revision 409; review note rules; every application transition (Pending -> Changes requested -> resubmit -> Rejected -> resubmit -> Approved; Rejected -> Approved refused); session rules (approval and language required, price cap, future appointments, overlaps, publish needs an appointment, a published session cannot be edited, others cannot change it); booking rules (own session, tampered price, short notes, taken appointment 409, redacted view for others, only the tutor confirms, HTTPS link, cannot complete before the end); Admin pause with a reason and the tutor's inability to publish under a hold, release, cancel with a reason, Admin cannot create sessions; completion after the scheduled end (the appointment is moved into the past with a database fixture, because the rule needs real time to pass), review by the learner only and once; the real browser store validates every account's view; an empty store deletes nothing |
| Real browser, three real accounts | Student tutor signs up and applies; the Admin signs in through the admin login (server) and approves it with the real admin screen ("Review saved", status Approved, revision 2 in SQL Server); the student, after browser storage was wiped and a fresh login, receives the approval from the server, creates a session, adds an appointment and publishes it; a second real learner account books it; the tutor sees the request (learner name and notes) and confirms with an HTTPS link; after logout, storage wipe, **server restart** and login the application, the published session and the confirmed booking are all still there |
| Database after the runs | applications Approved 3 / Changes requested 1 / Pending 1; sessions Published 4; bookings Cancelled 3, Completed 1, Confirmed 2, Requested 1; reviews 1 (test data of this suite) |

### Not done in Phase 8 (stated plainly)
* **Admin-managed platform sessions, schedule, bookings and enrolled students (`admin-sessions-store.js`)**: not connected. It stores `codementor-teacher-store-v1` with demo fixtures; its Admin rules (Pending -> Confirmed / Declined, Confirmed -> Completed / Declined, student cancel) are known and documented above but there are no tables or API for them yet.
* **Teacher pages (6) and admin dashboards/analytics (18 admin pages)**: they still read the browser-local stores. Analytics were NOT switched to SQL Server, so nothing was added to real statistics; no demo data was merged into real data.
* **Admin accounts and "platform users" management** pages are not connected.
* Tutor application and session UI forms were exercised through the store functions the pages call (and the real admin review screen), not by clicking every form; the Student pages' own forms were not clicked.


## Phase 9 (PARTIAL): only the Virtual Internship is in SQL Server. Company, portfolio, community: NOT done
| Item | State |
|---|---|
| Virtual Internship | **Done.** Tables `VirtualInternships` and `VirtualInternshipTasks` (migration `VirtualInternships`, create-only, script reviewed; CHECKs: task state in To Do / In Progress / Done, a project can be shown in the portfolio only with a saved repository). Reads and writes go through `/api/student/records` with key `codementor-demo-virtual-internship`; a student reads and writes only their own row (another owner's record is refused, 403); the GitHub rule is a port of `githubUrl()` of the original store (https://github.com/owner/repository, no credentials, port, query or fragment; a trailing slash is normalised). The server returns only a record it holds, so nothing is invented |
| Behaviour change to note | In the original the internship was kept in the browser **tab** (sessionStorage, because the key was not in the persistent list). It is now durable per student, in `wwwroot/js/learning-storage.js` (one more key in the persistent list and in the sync allow-list); the original file is untouched |
| Not done | **Company profiles, opportunities and applications** (Submitted -> Under Review -> Accepted / Rejected / Withdrawn is documented as the approved rule but the existing `company-store.js` workflow and its status names were not yet compared or connected), **portfolio publication (Showcase / Talent Directory)**, **community**, student services (requests/drafts/bookings), admin companies, and the Admin-managed platform sessions of `admin-sessions-store.js`. They run in the browser exactly as in the original |

### Results (2026-11-22)
| Check | Result |
|---|---|
| `node tools/internship-smoke.mjs` | **23 of 23**: signed out 401, company 403, nothing invented for a new student, own record saved and read back, another account's record refused, invalid state / unknown project / portfolio without repository refused, 6 kinds of non-repository link refused (http, other host, no repo, credentials, query, port), notes over 3000 refused, valid link normalised, one record per student, isolation between students, logout/login |
| Real browser | a student signed up, saved task states, a GitHub repository and the portfolio choice through the internship page's own store; storage wiped + logout + login + **server restart**: the same tasks, repository and portfolio choice were loaded from SQL Server |


## Phase 8b/9b (final push): platform sessions, real analytics, student services in SQL Server
| Item | State |
|---|---|
| Admin platform sessions, weekly schedule, booking requests, student list and notes | **Done.** Tables `PlatformSessions`, `PlatformSchedules`, `PlatformBookings`, `PlatformStudentNotes` (migration `PlatformSessions`, create-only). `GET/PUT /api/platform/state` for students and admins (company 403). Rules ported from `admin-sessions-store.js`: admin-only sessions (visibility Active/Paused only), schedule validation (platform, no overlapping windows), student booking request for an Active session slot inside the weekly schedule (no double booking), booking transitions Pending -> Confirmed / Declined, Confirmed -> Completed (after the scheduled end) / Declined, student cancel of Pending/Confirmed before the start, HTTPS meeting link, decline reason, a session with an active booking cannot be removed. Students never receive the student list or other students' names/notes. The student list is derived from real bookings, so demo records cannot appear in it. Browser hook in `wwwroot/js/admin-sessions-store.js` (original untouched) |
| Real SQL analytics | **API done**: `GET /api/admin/analytics` (admin only) returns counts from SQL Server only (`includesSampleData: false`). The existing admin analytics page still reads its browser stores and was NOT rewired (that would change the page's behaviour) |
| Student services (listings, requests, booking simulations) | **Done.** Table `ServiceRecords` (migration `ServiceRecords`, ownership, recipient and status as typed columns, browser record as payload). `GET/PUT /api/services/{draft\|request\|booking}` (students only). Rules ported from `student-services-store.js`: owner-only listings (draft <-> published, nothing else editable), published listings visible to all students, a request visible to its owner and its recipient, request workflow New -> In discussion -> Accepted / Declined -> Completed decided only by the recipient, duplicate demo slot refused, sample records refused. Hook in `wwwroot/js/learning-storage.js` (shared keys) |
| Status names | Platform booking: Pending / Confirmed / Declined / Completed / Cancelled (existing names kept); service request: New / In discussion / Accepted / Declined / Completed (existing names kept) |

### NOT done (blocked, documented)
* **Company workflow** (`company-store.js`, 608 lines): profiles, opportunities, applications, talent pool, messages, training review, and the admin company directory with verification (Unverified / Under review / Verified / Suspended). Its application statuses already differ from the approved ones (it has "Interview Scheduled" and "Declined", plus a separate training review), it is tied to `platform-store.js` (published student profiles) and to admin suspension rules. A faithful port needs its own schema and a decision on status mapping, so it was not started rather than guessed. Companies keep working in the browser as before; a company account gets 403 on every new student/admin API.
* **Student portfolio publishing / Showcase / Talent Directory** (`platform-store.js`, `portfolio-publishing.js`) and **community** (`community-store.js`, 762 lines): not started, same reason. They stay browser-local.
* Requests whose requester is a **company demo session** are not synced (only student sessions are).
* Teacher pages (6), the other admin pages, and the admin analytics page remain browser-local; `/api/admin/analytics` is ready for them.
* Passkeys (no authenticator to verify with).

### Results (focused tests, 2026-11-22)
| Check | Result |
|---|---|
| `tools/platform-smoke.mjs` (real admin created with the command-line tool, two students, a company) | **45 of 45**: access (401/403), sample refused, session create/pause/reactivate/edit refused, schedule rules, booking rules (outside schedule, as someone else, no notes, double booking 409, redacted view for others), transitions (invalid ones 409, HTTPS link, reason), completion after the end (appointment moved into the past with a database fixture), derived student list, progress notes admin-only, decline and cancel, the real browser store accepts each view, analytics admin-only and sample-free |
| `tools/services-smoke.mjs` | **26 of 26**: company 403, sample/foreign-owner/invalid listing refused, publish visibility, owner-only status change, request workflow decided only by the recipient (all transitions and the refused ones), duplicate slot 409, privacy between students, logout/login |
| Real browser | a student saved and published a service listing through the services page's own store (stored in SQL, visible to other students); an admin signed in through the admin login created a platform session through the admin page's store (stored in SQL Server, no sample data, analytics from SQL) |

## Phases 8 and 9 audit (written before the approval; Phase 8 mentoring is now partly built, see above)
These phases were **not implemented**. Nothing in them is claimed. They are stopped on purpose, not forgotten: each one needs schema and business-rule decisions that cannot be inferred from the code without guessing, and the existing logic is large.

### What exists today (audit of the original browser-local stores, unchanged and still working in the browser)
| Store (original JS) | Lines | Browser keys | Pages that use it | What would be needed on the server |
|---|---|---|---|---|
| `platform-store.js` | 96 | `codementor-platform-v1`, profile, demo session | student profile, Showcase, Talent Directory, admin students | student public profiles and publication (a table for published profiles and skills) |
| `company-store.js` | 608 | `codementor-company-store-v1`, `-directory-v1`, sessions | 6 company pages, 6 services pages, admin companies | company profiles and approval, opportunities, applications, training submissions and reviews, messages |
| `community-store.js` | 762 | `codementor-community-v1` | community, admin community | groups, members, posts, moderation, reports |
| `admin-sessions-store.js` | 467 | `codementor-teacher-store-v1`, `codementor-instructor-bookings`, admin session | 18 admin pages, 6 teacher pages | teacher accounts, platform sessions, schedules, bookings, approvals, status transitions |
| `peer-mentoring-store.js` | 290 | `codementor-peer-mentoring-v1` | peer mentoring, mentoring details, admin peer mentoring | student-tutor requests, offers, bookings and their status transitions |
| `student-services-store.js` | 108 | service requests, drafts, peer bookings | freelance services, service pages | service requests and drafts |
| `virtual-internship-store.js` | 65 | `codementor-demo-virtual-internship` | virtual internship, portfolio | internship board, submission, portfolio inclusion |
| `course-content-store.js` | 62 | admin course content and drafts | admin course/level/content pages | admin-managed course content (the curriculum seeded in Phase 5 is read-only and comes from the original files) |
| `subscription-store.js` | 66 | `codementor-demo-subscription` | subscription | a demo (no payments) |
Roughly 2,500 lines of rules across about 40 pages, none of which exist as tables or APIs yet. The reference schema covers only the learning core (users, languages, courses, levels, lessons, assessments, tasks, attempts, submissions), so Admin, Teaching, Company, Portfolio, Community and Internship need new tables by reviewed, non-destructive migrations.

### Decisions needed before building (the blockers)
1. **Who owns shared data.** In the browser all demo accounts share one localStorage, so a student, an admin and a company see each other's records by construction. On the server every read needs an explicit rule (for example: an admin sees every student, a company sees only published profiles). These rules are not written down anywhere and must come from you, not from a guess.
2. **Status workflows** (teaching application, booking, approval, training review) exist as code in the stores; each needs a confirmed list of states, transitions and who may perform them before it becomes a server rule.
3. **Teacher role.** The reference schema and the server only know Student, Admin and Company. Teaching pages use a Teacher identity; a Teacher role (or an Admin sub-role) has to be defined.
4. **Pages that mix real and demo data** (admin analytics, demo tour) need a decision on what is real after the switch.
Suggested order once decided: platform profiles and Showcase, then company directory/opportunities/applications, then teacher/admin sessions and bookings, then community, then virtual internship and portfolio projects.

## Phase 10 (final integration and QA): PARTIAL
| Check | Result |
|---|---|
| Automated suites (`tools/run-all-suites.sh`, fresh server per suite) | auth 25/25; assistant chat 5/5 and tools 26/26 without a Gemini key in that run (live steps skipped; with a key: 11/11 and 29/29, last run before Phase 6); student records 35/35; learning ledger 38/38; Phase 6 38/38; restart verification 3/3 and 4/4; accounts 28/28 (27/27 in the suite run: one test assumed an empty admin table, now fixed); sync hook 11/11 |
| Page fidelity | `verify-pages.sh`: 84 of 84 pages byte-identical to the originals; `verify-assets.sh`: 164 css/js/asset files, only `js/learning-storage.js` differs (the server-sync hook) |
| Visual comparison, desktop 1440 and mobile 390 | Measured scroll width, scroll height and element count of the original and the MVC pages in the same browser. Signed out, desktop: login 1440x900/72, signup 1440x900/166, company-signup 1440x900/51, languages 1425x2194/139, demo 1425x1387/94, home 1425x5646/371 are **identical**. Mobile: languages 390x4474/139 identical. Mobile login and signup are 156 px and 258 px shorter on MVC because the original frontend hides its "Demo only" card when a server is present; the ORIGINAL Node server renders the same height (1314 vs 1313, rounding), so this is the approved behaviour, not a regression. Pixel-level screenshots were not compared; only 6 public/auth pages were measured, **student, admin, company and teacher pages were not** (they need sessions on both sides) |
| Gemini AI Assistant | real replies verified in Phases 3 and 3b (API and floating button); **not re-run with a key in this final pass** |
| Role isolation, CSRF, validation | covered by the suites above for student, assistant, auth and account tools (admin and company get 403 on student APIs). Not testable for Admin/Teaching/Company workflows because those APIs do not exist |
| Not run | passkeys (not implemented), the original `.ps1` browser suites, any Admin/Teaching/Company/Community/Internship workflow, retaking placement through the UI, load tests |

## FINAL REPORT (PASS / FAIL)
| Area | Verdict |
|---|---|
| Solution builds and runs in Visual Studio (net10.0, EF Core 10, SQL Server) | **PASS** (build 0 errors; run with `dotnet ef database update`, then F5 or `dotnet run --urls http://localhost:5190`) |
| All 84 pages served from Razor views with unchanged markup and assets | **PASS** (byte-identical; one JS file with the sync hook) |
| Authentication (sign-up, login, sessions, CSRF, roles), admin bootstrap, legacy import tool | **PASS** (legacy accounts not imported without your consent) |
| Passkeys | **FAIL / not implemented** (cannot be verified without an authenticator) |
| Student learning data in SQL Server: curriculum, lessons, quizzes, tasks, placement, onboarding, drafts, server-side grading and unlocks | **PASS** (limits listed in Phases 5 and 6; StudentRecords kept as backup and for subscription/preferences) |
| Gemini AI Assistant (chat and tools) | **PASS** as of Phases 3-3b with real replies; not re-run in the final pass |
| Student Tutor workflow (applications, approvals, sessions, bookings, reviews, Admin oversight) | **PASS** (API 71/71 with separate real accounts, plus a real-browser run Student -> Admin -> Student Tutor -> learner and a server restart) |
| Admin dashboards, platform sessions/bookings/students, teacher pages, analytics | **FAIL / not done** (still browser-local) |
| Virtual internship | **PASS** (API 23/23 and real browser with restart) |
| Company profiles, opportunities, applications, interviews, training review, messages (migration `CompanyPortal`, `/api/company/state`, hooked `company-store.js` copy) | **PASS at API level** (52/52 with separate real company/student accounts; not yet re-checked in a real browser) |
| Student services (Phase 9) | **PASS** (26/26) |
| Portfolio publication / Talent Directory, Community, Teacher pages, remaining Admin pages, Admin company directory (verification/suspension) | **FAIL / not done** (still browser-local; company talent pool therefore always empty; Suspended can only be set in the DB) |
| Visual comparison of all pages desktop and mobile | **PARTIAL** (6 public/auth pages measured, identical) |
| **Is the application fully functional on SQL Server?** | **No.** Student learning, placement, authentication, the assistant, the Student Tutor workflow and the Virtual Internship are. Admin analytics/other admin pages, teacher pages, Portfolio publication and Community still run only in the browser exactly as in the original. |

## Final regression run (single full pass, app restarted per suite)
auth 25, assistant chat 5, assistant tools 26, student records 35, learning ledger 38, phase 6 38, restart 3+4, accounts 26 (legacy dry run skipped: ORIGINAL_DB unset), mentoring 71, internship 23, platform 45, services 26, company 52, hook all PASS. **0 failures.** Total 416+ checks.

## Known gaps (not migrated yet)
* The reference schema has only the learning core (Users with roles Student/Admin, no Company/Teacher/community/portfolio/internship/auth-credential/session/passkey/subscription tables). New entities and migrations are needed for those.
* Student/Admin/Company data is still browser-local, as in the original.
* Authentication (passwords, sessions, passkeys, CSRF) and the Gemini assistant still have to be ported (ASP.NET Core Identity or equivalent; Gemini key via user-secrets or environment, never in the browser).
* The `BusinessRules` migration has no `Down`.

## Next phases
2. (done) Authentication. Remaining from it: passkeys, admin account creation, import of existing accounts.
3. (done) Assistant chat and role tools.
4. (done) Learning records in SQL Server via StudentRecords.
5. (done, see limits) Curriculum seeded; relational ledger with server-side grading and unlock decisions. Placement, onboarding and drafts moved in Phase 6.
5. Portfolio, internship, company, admin, community.
6. Desktop and mobile visual regression for every page; workflow and authorization tests.

## Run
```
cd src/CodeMentorAI.Mvc
dotnet ef database update      # creates CodeMentorAI_Mvc_Dev (new database only)
dotnet run --urls http://localhost:5190
```
