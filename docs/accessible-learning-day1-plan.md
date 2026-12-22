# Accessible AI Learning — Day 1 implementation plan

Approved scope: integrate accessible learning into the existing Student Cycle. Keep MVC, SQL Server, existing roles, brand tokens and learning identities. Work in this authorized directory; do not alter backups, commit or push.

## Delivery tasks
- [x] Baseline: existing .NET and browser-storage checks, current design patterns and database availability.
- [x] Preferences: authenticated, CSRF-protected GET/PUT /api/accessibility/preferences; one SQL row per existing user, revision conflict protection. Modes standard/accessible; languages en/ar. No learning-record writes.
- [x] Integration: shared accessibility assets, existing-brand native settings dialog and onboarding entry, bilingual controls, no reload or progress reset when switching mode.
- [x] C# placement: reviewed version-1 bank using existing placement engine, seeder, ledger and language namespace. Preserve previous banks.
- [x] Editor: keyboard-first Tab behavior in Accessible Mode, line navigation/readable line and indentation status, existing textarea/draft pipeline.
- [x] Verification: ownership, CSRF, stale revisions, malformed values, persistence, placement parity, progress preservation, browser keyboard/responsive checks; record NVDA limitations honestly.

## Boundaries and review focus
Client data and preference values are untrusted. Identity comes only from the existing server session. Concurrent updates must not overwrite silently. Account changes must not expose another user's settings. Code stays LTR; Arabic controls carry lang/dir. Mode changes must not touch language, assessment, portfolio, certificate or progress stores. All additions use existing brand CSS variables and native controls. No untrusted code execution is added on Day 1.

## Verification sequence
First write API and placement tests and observe missing-feature failures; implement and run focused checks; then run existing regressions. The existing integration host uses disposable SQL databases, never the application database. Apply only the new additive preference migration to the current application after inspecting its SQL. Verify existing row counts remain unchanged.

## Next phases
Day 2: bounded speech upload/transcription, optional narration, grounded tutoring and isolated C# execution. Day 3: full cycle verification, NVDA testing, evaluation and remediation. Execution requires a separate trusted runner endpoint; never fall back to the host.

## Execution record
Implementation proceeds directly under the user's explicit approval. No worktree or commit workflow is needed in this exported directory. Baseline started with dotnet test --no-restore; SQL Server application database is reachable. Existing build warnings: CS0675 StudyService, CS8321 PlatformService, CS8602 AssistantTools.

Day 1 completed with 226 .NET tests, 7 feature Node tests and 11 existing synchronization checks passing. See accessible-learning-day1-report.md for evidence, review fixes and remaining work. Preferences are a core feature, outside preview gates. Speech and isolated execution are not implemented on Day 1.
