#!/usr/bin/env bash
# Runs every integration suite against a freshly started app (the in-memory signup limiter resets on start), then restarts the
# server and verifies that the relational data and the sessions survived. Usage: tools/run-all-suites.sh (from the solution folder)
set -u
start() { taskkill //F //IM CodeMentorAI.Mvc.exe >/dev/null 2>&1; sleep 1; (cd src/CodeMentorAI.Mvc; ASPNETCORE_ENVIRONMENT=Development dotnet run --no-build --urls http://localhost:5190 > ../../run.log 2>&1 &); sleep 8; }
summary() { grep -E "passed,|FAIL" | tail -5; }
echo "== auth ==";                 start; node tools/auth-smoke.mjs | summary
echo "== assistant chat ==";       start; node tools/assistant-smoke.mjs | summary
echo "== assistant tools ==";      start; node tools/assistant-tools-smoke.mjs | summary
echo "== student records ==";      start; node tools/student-records-smoke.mjs | summary
echo "== learning ledger ==";      start; out=$(node tools/learning-ledger-smoke.mjs); echo "$out" | summary
py=$(echo "$out" | grep "^VERIFY_ARGS " | cut -d' ' -f2-); js=$(echo "$out" | grep "^VERIFY_ARGS_JS" | cut -d' ' -f2-)
echo "== phase 6: placement, profile, drafts =="; start; out6=$(node tools/phase6-smoke.mjs); echo "$out6" | summary; p6=$(echo "$out6" | grep "^VERIFY_ARGS " | cut -d" " -f2-)
echo "== restart: verify persistence =="; start; node tools/learning-ledger-smoke.mjs verify $py | summary; node tools/phase6-smoke.mjs verify $p6 | summary
echo "== accounts (admin bootstrap, legacy import) =="; start; node tools/accounts-smoke.mjs http://localhost:5190 "${ORIGINAL_DB:-}" | summary
echo "== phase 8: mentoring =="; start; node tools/mentoring-smoke.mjs | summary
echo "== phase 9 (part): virtual internship =="; start; node tools/internship-smoke.mjs | summary
echo "== phase 8: platform sessions =="; start; node tools/platform-smoke.mjs | summary
echo "== phase 9: student services =="; start; node tools/services-smoke.mjs | summary
echo "== phase 10: company portal =="; start; node tools/company-smoke.mjs | summary
echo "== hook =="; node tools/learning-storage-sync.test.cjs | tail -1
