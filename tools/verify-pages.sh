#!/usr/bin/env bash
# Phase 1 check: every original page must be served byte-identical (ignoring CR and BOM) by the MVC app.
# Usage: tools/verify-pages.sh <path to original CodeMentor-AI> [base url]
orig="$1"; base="${2:-http://localhost:5190}"; ok=0; bad=0
cd "$orig" || exit 2
for f in $(find pages -name "*.html") index.html dashboard.html company-dashboard.html teacher-dashboard.html; do
  u="$f"; [ "$f" = index.html ] && u=""
  c=$(curl -s -m10 "$base/$u" -o /tmp/cm-page.html -w "%{http_code}")
  if [ "$c" = 200 ] && cmp -s <(tr -d '\r' < /tmp/cm-page.html | sed 's/^\xEF\xBB\xBF//') <(tr -d '\r' < "$f" | sed 's/^\xEF\xBB\xBF//'); then ok=$((ok+1)); else bad=$((bad+1)); echo "DIFF $f ($c)"; fi
done
echo "identical=$ok different=$bad"; [ "$bad" = 0 ]
