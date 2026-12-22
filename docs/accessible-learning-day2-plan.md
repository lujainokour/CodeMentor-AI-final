# Accessible AI Learning — Day 2: Python and C#

Scope: shared Arabic/English voice learning and tutoring across Python and C#, accessible editing, exercises/projects and existing progress. Keep MVC, SQL Server, roles and burgundy components. Never execute student code on the application host.

## Tasks and gates
- [x] Baseline regression suite (Day1:226 tests).
- [x] Python isolation: retain Pyodide and disposable five-second worker, move worker into an opaque-origin sandbox frame. Restrict frame/worker network to public runtime assets only. Test real Python, cancellation, output limit, origin isolation and denied API access.
- [x] Shared speech/tutor UI: one module for both languages, explicit consent/recording, editable transcript, confirmed commands, optional language-matched narration; reuse existing assistant endpoint and models. Unsupported providers/voices show real unavailability.
- [x] Speech backend: bounded JSON audio uploads, validation, existing auth/CSRF, rate limits, configured pretrained transcription provider; no new model downloads or audio retention.
- [x] C# curriculum: add three exercises (including one project) into existing three levels, preserving existing lesson/quiz IDs. Extend insert-only seeding for missing tasks without rewriting existing content.
- [x] C# execution: HTTPS remote Judge0-compatible adapter with pinned runtime and resource/network limits. Verify runtime before sending code. Reuse existing submissions/results and ledger; no client claims can award C# credit. Live runtime requires a separately deployed safe service.
- [x] Integrate runners, project link, live debugging context and progress overlays, run targeted tests then full regression and browser checks.

## Review focus
Cross-account async responses; microphone teardown and privacy; selection-preserving edits; Python JS-bridge access to application APIs; unsafe/older C# runtimes; hidden-test disclosure; forged client completion; cancellation/duplicate submission; unchanged prior Python progress and C# lesson IDs.

## Decisions
Speech and tutor services are shared and take programming-language and interaction-language parameters. Browser speech is an explicitly disclosed fallback; it is not assumed offline. No separate Python/C# AI models. Python browser results remain browser-reported evidence; trusted C# results come only from the configured runner and server evaluation.

Parallel work follows the dispatching-parallel-agents skill: speech UI and remote C# backend have separate file ownership. Root handles Python isolation, speech backend, curriculum and integration. Review/testing follows integration. No commits, pushes or backup edits.

## Gate outcome
Implementation and available automated/browser checks passed. Live remote C# execution and server speech remain blocked on configured infrastructure/credentials. Physical microphone, NVDA, full-platform WCAG and complete localization are not certified; see Day 2 report. Python output-limit/cancel paths are implemented but were not separately exercised in the final browser pass.
