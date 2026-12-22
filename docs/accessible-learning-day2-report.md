# Accessible AI Learning — Day 2 report

Date: 2026-12-15 (Asia/Amman). Scope expanded to Python and C#.

## Implemented

- One accessible voice/tutor module for both programming languages, with English/Arabic interaction settings. Reuses the existing authenticated assistant, model configuration, curriculum, placement and learning records. No new student role, backend migration, separate learning account or duplicate language-specific AI model.
- Optional language-matched browser narration for lessons, code with symbol names, output/errors and tutor responses. Visible text and keyboard controls remain available. No autoplay. Missing installed voices produce an explicit message.
- Explicit consent for external speech processing; optional server transcription, disclosed browser-recognition fallback, editable transcript and a separate confirmed-command action. Supported commands navigate to a line, describe it, insert an approved symbol or invoke Run. Voice commands do not silently replace selected code. Recording startup is locked before asynchronous work; streams are released on failure/cancel, and stale recorder callbacks cannot release a newer recording.
- Shared tutor context contains programming language, interaction language, current editable exercise/workspace source and current errors. Lesson panel sits outside the explanation so its own controls/transcript do not contaminate lesson context. Uses the same existing assistant endpoint. Tutor cannot execute code or award progress.
- Server speech endpoints require student session + CSRF, explicit consent, supported language/format and bounded audio. Validates file signatures, limits decoded audio to 2 MiB, requests to 3 MB, provider time to 45 seconds, user quota to 10/15 minutes and deployment quota to 100/hour. No audio is written to disk or database. Recording UI caps capture at 30 seconds; server enforces byte size rather than decoded duration.
- Existing Python curriculum and assessment are reused. Pyodide now runs inside a disposable worker within an opaque-origin sandboxed frame, without same-origin privileges. Frame/worker CSP limits network access to public Pyodide assets. Application API access is denied even through Python's JavaScript bridge. Execution is limited to five seconds and output to 20,000 characters. This protects application-origin credentials; browser memory exhaustion is not a hard-capped server sandbox.
- C# adds three real coding exercises across the existing three levels, including a task-manager project, with eight SQL test cases. Existing 12 lesson IDs and quizzes remain. Insert-only seeding adds missing tasks and refuses to rewrite mismatched published content.
- Remote-only C# runner adapter uses a configured HTTPS Judge0-compatible service. Pins the language/runtime marker before transmitting source, disables redirects, requests network-off and CPU/wall/memory/file/process limits, and bounds polling/output/concurrency. No application-host or simulated execution fallback.
- C# Run gives no credit. Submit evaluates SQL test cases and stores server-origin submissions/results in existing tables. Hidden test input/expected/output stays out of responses. Canonical owner-scoped progress reconstruction restores trusted submitted code and task results. Browser claims cannot mint C# completion.
- Existing editor, file download, project, path and progress integrations support .cs as well as Python. New scoped styles reuse existing burgundy tokens and buttons; global CSS/design framework unchanged.

## Validation

- Baseline: 226 .NET tests passed.
- Final full .NET suite: **240 passed, 0 failed, 0 skipped**. Includes speech validation/auth/CSRF and remote adapter/SQL integration. Remote tests use fake HTTP responses, never a live executor. Real disposable SQL integration tests exercise trusted results, forged-credit rejection, hidden-data protection, exact built-in canonical record roundtrip and stable task IDs under repeated seeding.
- Final production build succeeded with zero errors; existing CS0675, CS8321 and CS8602 warnings remain.
- JavaScript checks cover curriculum reuse, bilingual placement, editor navigation, command validation, sandbox policy, speech startup cleanup, duplicate activation, lesson draft context and stale-recorder ownership. Existing 11 storage-sync scenarios pass. Final combined Node run: 19 passing test entries (including the storage-sync script with its 11 passing scenarios), zero failures.
- Real browser: Python print ran; sandbox origin was `null`; Python/JavaScript-bridge fetch to the authenticated application API was blocked; infinite loop stopped after five seconds and controls recovered. Existing Python student-profile submission passed and displayed account completion.
- Real browser: same test account switched to C#; .cs editor, new task and shared Arabic controls appeared. Workspace execution was disabled with truthful configuration message. Lesson mini-exercise Run returned execution-unavailable through the remote adapter. Shared tutor returned an English C# response and an Arabic response with mixed English teaching material. Panel direction/language were RTL/ar and the panel was outside lesson explanation.
- Local development SQL currently has 372 users (371 prior + one dedicated QA student), 3 C# tasks and 12 C# lessons. No Day 2 schema migration. QA attempts/preferences/drafts/progress belong to the dedicated test student. No existing accounts were used for browser tests.
- Local app rebuilt and restarted at http://localhost:5198. Standard build initially hit the running development app's file lock; isolated artifact build/test passed, then only the verified agent-started process was stopped for normal rebuild.

## Configuration and external blockers

Set configuration through server environment/secrets, never committed browser JavaScript:

| Key | Purpose |
| --- | --- |
| Speech__ApiKey | Transcription provider credential; OPENAI_API_KEY is the existing fallback |
| Speech__TranscriptionModel | Optional override; default gpt-transcribe |
| Execution__CSharp__BaseUrl | Trusted separately deployed HTTPS Judge0-compatible endpoint |
| Execution__CSharp__ApiKey | Optional X-Auth-Token credential |
| Execution__CSharp__LanguageId | Exact service-specific C# language id |
| Execution__CSharp__RuntimeMarker | Exact compatible runtime name substring, e.g. .NET 8.0 |
| Execution__CSharp__RemoteIsolationConfirmed | true only after operator verifies real isolation/resource enforcement |

The runtime name check verifies API compatibility, not container isolation. Before enabling the flag, verify an independently isolated patched executor with no application credentials, mounted application data or unrestricted network, resource enforcement, and compatibility with modern top-level C#. Do not point this at the MVC host. No runtime endpoint/credentials were available in this environment; live C# execution is therefore blocked and correctly unavailable. Existing progress and editing remain usable.

No server transcription credential was configured or live provider request tested. Physical microphone capture, actual audible output and NVDA were not tested. Browser recognition depends on browser support/vendor service and permissions; narration depends on an installed voice. One shared transcription model is used for both programming languages. Current provider model guidance: [OpenAI file transcription](https://developers.openai.com/api/docs/guides/speech-to-text).

## Remaining work and limits

- Provision/verify remote C# executor and speech credential, then run live compile/runtime/timeout/hidden-case/audio end-to-end tests. No mock availability is presented as successful execution.
- Arabic control strings and interaction requests work; existing curriculum remains largely English and the reused local tutor can produce mixed Arabic/English. Fully localized pedagogical content and measured Arabic answer quality remain work.
- Placement and recommendations reuse existing tests/rules, not newly trained adaptive models. Python browser-reported grading retains its existing trust limitations; C# grading is server-owned.
- Perform NVDA and keyboard-only user journeys, voice roundtrip checks on supported browsers, axe/contrast/zoom/responsive checks and blind-user usability testing. WCAG 2.2 AA is the target, **not verified platform-wide conformance**.
- Projects reuse current task/project records. Durable public portfolio publishing, expanded career flows, dedicated embeddings/RAG enhancements and formal bilingual tutor/ASR evaluation remain future work.
- Existing five unrelated seeded-content differences remain: TypeScript conditions check1; C input-output check1; C level1 quiz questions3/4; PHP input-output check1. Startup reports these rather than overwriting prior content.

## Files and scope

Complete Day 2 authored source/test/document manifest: [accessible-learning-day2-files.txt](accessible-learning-day2-files.txt). Build bin/obj outputs excluded. Screenshots are under docs/screenshots/accessible-learning-day2-*.jpg.

No dependencies installed, backup directories modified, commits created or remote pushes made. This exported project has no .git; the separate Git repository was not touched.
