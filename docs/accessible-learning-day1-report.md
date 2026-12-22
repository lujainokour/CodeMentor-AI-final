# Accessible AI Learning — Day 1 report

Date: 2026-12-15 (Asia/Amman).

## Implemented

- Core Standard/Accessible AI learning-mode preferences within existing Student accounts; no new roles, no duplicate progress stores and no preview gate.
- Additive AccessibilityPreferences SQL table with validated values, optimistic revision concurrency and one row per existing account. GET and PUT require the current session's CSRF token, binding reads as well as writes to the account checked by the client.
- Shared existing-brand settings dialog and onboarding entry. English/Arabic controls use language/direction attributes; code remains English/LTR. Existing typography, buttons, sidebar icons, burgundy and glass tokens are reused.
- Shared include in 89 standalone Razor views and the shared layout; this makes the component available without migrating layouts. It does not certify the pages' accessibility.
- C# placement bank: nine questions, three existing levels, English/Arabic question presentation and unchanged grading indices. Existing deterministic placement policy, server ledger, SQL seeder and storage namespace are reused. The existing twelve C# lessons remain available without changing their IDs.
- Accessible textarea navigation: native Tab until Standard Mode is confirmed, go to line, describe line/indentation, deterministic English/Arabic symbol reading and source-preserving indentation. Edits use existing draft input/save events.
- Focus outlines for Accessible Mode, white focus outlines on burgundy sidebars and forced-colors support. Existing low-contrast placeholder color now uses the existing --text-secondary token; no palette redesign.

## Verification performed

1. Baseline: `dotnet test CodeMentorAI.sln --no-restore --verbosity minimal`: 210 passed, zero failures.
2. Preference tests first failed against missing endpoint (nine expected failures), then passed after implementation.
3. C# placement Node test first failed against missing bank, then passed. Source navigation and symbol reading tests were also introduced before their implementation.
4. Read-session binding regression first failed (expected403, actual200), then passed after CSRF was required for GET. Source-preserving indentation regression was added before the reviewed fix.
5. Final .NET suite: 226 passed, zero failures, zero skipped. Includes private preferences, login persistence, unchanged learning records/role, stale and concurrent writers, CSRF reads/writes, validation, role restrictions, C# server grading and repeatable placement seeding in disposable test databases.
6. `node --test tools/accessible-learning.test.cjs`: seven passed. Covers C# policy/seed parity, previous bank counts, CRLF/invalid line navigation, bilingual symbol descriptions, preserving selected source during indentation and bootstrap failure recovery.
7. `node tools/learning-storage-sync.test.cjs`: eleven existing synchronization checks passed.
8. Browser: documented local test account, settings save/reload, Arabic selected mode, native Tab leaves editor without modifying code, line guidance, dialog Escape/Close focus restoration, mobile drawer focus restoration and390px dialog overflow check. Browser console contained no errors in the final observed workspace.
9. Test account restored to Standard Mode/English after checks. Its ordered StudentRecords SHA-256 digest before and after was identical: `39442046E6ACB8A087A1C2FD4316EF731EC307D16939CC3F0C478DAD776EE63E`.

Screenshots: `screenshots/accessible-learning-day1-ar.jpg` and `screenshots/accessible-learning-day1-mobile-ar.jpg`.

## Database changes and preservation

Reviewed migration SQL is saved in accessible-learning-migration.sql. Applied only the new additive table migration to SQL Server `CodeMentorAI_Mvc_Dev`; no existing tables were dropped or rewritten. Before/after migration counts were identical: Users371, StudentRecords242, Enrollments81, AssessmentAttempts262, CodeSubmissions38. Normal browser sign-in/activity checks also use existing session/audit/study tracking.

The existing Development startup seeder inserted the missing C# placement bank. No existing placement bank was replaced. Production deployment still requires the normal explicit curriculum seeding step.

## Fresh review and fixes

An independent read-only reviewer identified seven issues. Fixed in the same review pass:

- Session-bind preference GET; clear stale form values and disable account-invalid controls explicitly.
- Retain retryable launchers after network failures; use native editor Tab until preferences are confirmed.
- Preserve selected source when adding indentation.
- Keep the mobile drawer open while a modal handles its own clicks/Escape; restore focus to a visible opener or navigation toggle.
- Rebuild placement controls only on actual locale changes and retain equivalent focused answer/navigation/Edit controls.
- Disable editable settings while saving to avoid discarding changes made during the request.
- Mark Arabic editor guidance correctly and isolate raw code in an English/LTR span.

The reviewer did not rerun tests or re-review the fixes. The implementer ran the final passing suites and browser checks after the fixes. No review findings were deliberately deferred.

## Existing findings left unchanged

Application startup reports five curriculum/database differences outside C#: typescript-core/conditions check1; c-core/input-output check1; c-core level1 quiz questions3 and4; php-core/input-output check1. No attempt was made to rewrite those existing questions or answer keys.

Existing C# compiler warnings: CS0675 StudyService, CS8321 PlatformService, CS8602 AssistantTools. Existing xUnit1031 warnings remain in LocalAssistantTests and PaymentsTests. EF CLI10.0.14 warns that runtime10.0.15 is newer; the generated migration contains only the reviewed new table/history insertion.

## Not yet implemented or verified

- No Speech-to-Text or Text-to-Speech integration is claimed for Day1; no recording controls or fake successful speech responses were added.
- No C# execution or C# coding-task/project completion is claimed. C# remains lessons/placement/quizzes until the isolated runner integration is implemented. No untrusted student code was run on the application host.
- Existing AI tutor remains unchanged. Accessible programming-specific grounding/voice orchestration belongs to Day2.
- NVDA, actual speech recognition/narration, automated axe/pa11y, full-platform WCAG2.2AA conformance, 200–400% zoom, complete forced-colors behavior and every legacy page have not been verified.
- Durable public portfolio publication, career integration and embedding search remain later work as described in the approved assessment.

## Next implementation phase and dependencies

Day2: add bounded consent-based speech adapters, optional narration with symbol pronunciation, grounded bilingual tutoring and a separate authenticated C# execution provider. A deployed, isolated runner supporting the chosen C#/.NET runtime and configured speech credentials are prerequisites for live end-to-end verification. Keep run/submit unavailable when no safe runner is configured; never fall back to host execution.

No dependencies were installed, no backup folders modified, and no commits or remote pushes were made. The checkout is the authorized exported working directory; the user's separate Git repository was not touched.

## Files

See accessible-learning-day1-files.txt for the complete active-project change manifest, including the small shared-include edits in90 existing views. Report/manifest files describe changes made in this session; generated bin/obj build artifacts are excluded.
