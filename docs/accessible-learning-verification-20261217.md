# Accessible Learning — verification 2026-12-17

## Completed
- Reused current services and models. Added Arabic titles, explanations and key points for all 24 Python/C# chunks in the existing retrieval index; search vectors, executable examples and English explanations are preserved. Loaded optional translations in LocalModels and used them in Arabic concept replies. This covers the existing retrieval index, not every English page or every generative answer.
- Fixed browser speech fallback's missing status: waiting, listening, empty capture and failure are explicit; an empty result retains the typed question and is not presented as a successful transcription. Guarded session-check failure in recognition callbacks.
- Localized C# runtime status and common execution errors, including preference changes. Fixed enabled Run/Submit after failed status checking; availability changes cannot accidentally re-enable an in-flight execution.
- Real browser: logged in using the existing dedicated QA student; editor Tab moves to line control, settings open with Enter and close with Escape, restoring focus. Switched Standard/Accessible modes and C#/Python on the same account. Previous passing Python code and completion were restored; a fresh Python submission passed and survived reload. No existing student account was used.
- Real browser: Arabic Python and C# tutor replies now contain Arabic explanation/key points plus unchanged code examples. C# availability message appears in Arabic with Run/Submit disabled until a verified remote runtime exists.

- Fixed missing question-mark/remainder-symbol pronunciation discovered in C# line feedback; regression covers ?? and %.

## Tests
- New translation tests first failed because English lesson body was returned; fixed tests and existing LocalAssistantTests passed (39 tests at the targeted run). Full final .NET suite: **243 passed, zero failed/skipped**.
- Full Node regression suite: **36 passing entries**, zero failures; includes the existing script's 11 storage-sync scenarios. New tests cover fallback recording status and C# localization/status races. JavaScript syntax checks passed.
- Normal project build succeeded with no errors. Temporary file-lock retries during rebuild were resolved by stopping only the verified test app on port 5198 and restarting it. Existing compiler warnings and five unrelated curriculum mismatch warnings remain.

## Blockers / unsuccessful live checks
- Checked project settings, the project's user-secrets store and inherited environment without printing secrets. No Speech:ApiKey or OPENAI_API_KEY, and no configured remote C# endpoint/language/runtime/isolation confirmation were found. Authenticated live status endpoints returned transcriptionAvailable=false and available=false. Live STT and live C# execution cannot be verified until those real services are supplied; nothing was enabled by inventing credentials or claiming isolation.
- Browser microphone fallback was attempted and stopped. It returned no recognized speech. This does not prove physical microphone/audio transport works. A real spoken utterance on a supported browser remains required.
- TTS Read/Stop controls were exercised, but system-audio capture was rejected by the testing tool because the current model does not support audio input. Audible TTS output remains unverified; no system volume was changed.
- NVDA was not found on PATH or in standard Program Files locations and was not available in the app inventory. No NVDA verification or platform-wide WCAG conformance is claimed.
- A direct API probe without Origin was correctly blocked; supplying the legitimate test origin and session/CSRF succeeded. No security policy was weakened.

## Files
- src/CodeMentorAI.Mvc/AI/assistant_index.json
- src/CodeMentorAI.Mvc/Assistant/LocalAssistant.cs
- src/CodeMentorAI.Mvc/wwwroot/js/speech-learning.js
- src/CodeMentorAI.Mvc/wwwroot/js/csharp-runner.js
- tests/CodeMentorAI.Mvc.Tests/LocalAssistantTests.cs
- src/CodeMentorAI.Mvc/wwwroot/js/accessible-editor.js
- tools/accessible-learning.test.cjs
- tools/speech-learning.test.cjs
- tools/csharp-runner.test.cjs
- this report and docs/screenshots/accessible-learning-*-20261217.jpg

No dependency installation, model downloads/training, host execution of student code, role/schema changes, global CSS/design changes, backup edits or remote pushes. Configuration keys for real STT/C# infrastructure remain documented in accessible-learning-day2-report.md. Local app: http://localhost:5198.
