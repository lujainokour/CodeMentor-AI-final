#!/usr/bin/env bash
# Starts the app fresh (resets the in-memory signup limiter), runs the records suite, restarts the server and verifies persistence.
# Usage: tools/run-records-suite.sh   (from the solution folder; loads GEMINI_API_KEY from the original .env only if present)
set -u
start() { taskkill //F //IM CodeMentorAI.Mvc.exe >/dev/null 2>&1; sleep 1; (cd src/CodeMentorAI.Mvc; ASPNETCORE_ENVIRONMENT=Development dotnet run --no-build --urls http://localhost:5190 > ../../run.log 2>&1 &); sleep 7; }
start
out=$(node tools/student-records-smoke.mjs); echo "$out" | tail -4
args=$(echo "$out" | grep VERIFY_ARGS | cut -d' ' -f2-)
echo "--- restarting the server ---"; start
node tools/student-records-smoke.mjs verify $args
