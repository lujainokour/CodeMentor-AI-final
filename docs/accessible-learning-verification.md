# Accessible Learning acceptance and evaluation gates

Use a dedicated non-production QA student. Preserve saved Python and C# records when switching learning modes or languages. Record browser/version, OS, assistive technology/version, language, task, observed outcome and defect rather than marking a whole platform accessible from automated checks.

## Manual accessibility — pending

1. Using keyboard only, traverse onboarding, placement, path, lesson, workspace, output, progress and project. Verify Tab/Shift+Tab order, visible focus and Enter/Space activation. Open accessibility settings, cycle controls, close with Escape and verify focus returns to its trigger. Accessible code-editor Tab must leave the editor; use the existing indentation action instead.
2. In NVDA with a supported Windows browser, navigate headings/landmarks/forms; confirm editor/help/line labels and dynamic errors/status are announced. Test both English and Arabic interaction. Do not infer NVDA support from a DOM snapshot.
3. In a lesson with topic and depth editors, edit/focus each in turn. Read code/output, ask the tutor and confirm Run targets that editor. Change source/target after recognizing a command: Apply must refuse it. Test Arabic line command اذهب إلى السطر ٣. Confirm symbols and indentation are understandable without viewing the page.
4. Switch Standard/Accessible mode and English/Arabic controls with drafts/selection in place. Reload and verify account preferences, prior placement, both language records and earned achievements remain intact.
5. At mobile widths and 200–400% zoom, check text/control reflow, sidebar/content overlap, horizontal code scrolling and focus visibility. Check text contrast (4.5:1 ordinary text), non-text focus/control contrast (3:1), high-contrast mode and reduced motion. Preserve brand tokens while fixing verified failures.
6. Run pinned axe/pa11y through approved available tooling on authenticated key pages. Keep raw results/version, triage false positives, fix real violations and rerun. These tools do not replace steps 1–5.

## Live provider/runtime — pending configuration

- Use Day 2 configuration keys through server secrets. Verify C# executor is separate, patched, network-isolated and cannot access application credentials, SQL or host files. Runtime marker is compatibility checking, not proof of isolation.
- For Python and C#, exercise valid code, compile/syntax/runtime errors, infinite loops, excessive output and cancel. C# Run must award no progress; Submit must grade SQL tests, protect hidden input/output and restore trusted progress after reload. Never test untrusted source on the application host.
- Record and review English/Arabic audio only with consent; stop/cancel/revoke permission, leave the tab, switch account/mode/language and provoke provider failures. Verify recording indicator and track shutdown, editable transcript, language-matched narration, and typing fallback. Browser recognition may use vendor services.

## Measurable evaluation protocol — no fabricated results

| Capability | Dataset and split | Measure |
| --- | --- | --- |
| Speech transcription | Consented English/Arabic clips including code symbols, identifiers, accents and quiet/noisy conditions; hold out speakers | WER/CER, identifier/symbol error rate by language, p50/p95 latency, failed requests and provider cost |
| Command intent | Exact supported commands plus unsupported/destructive/ambiguous phrases, including Arabic digits; hold out variants | Precision/recall, false command activation, confirmed action targeting/cancel success |
| Tutor | Reviewed Python/C# lesson and error questions in both interaction languages; hold out questions and tasks | Correctness, groundedness, code relevance, language adherence, unsafe advice, human rubric, p50/p95 latency and request cost |
| Execution | Published exercise SQL cases plus operator-controlled timeout/output/resource probes | Test-case correctness, timeout/cancel enforcement, hidden-data leakage, no-credit Run, forged-credit rejection |
| Accessibility | Keyboard and named browser/NVDA pair with blind/low-vision users where feasible | Task completion, keyboard traps, focus losses, announced errors, time/help required; document individual failures |

Current automated command/editor regressions are deterministic acceptance checks, not an ASR benchmark or a measure of general model intelligence. Do not train a new model or duplicate per-language models merely to run this evaluation. Use the existing tutor/curriculum and one configured speech adapter. Public-dataset use requires checking license, language suitability and held-out contamination.
