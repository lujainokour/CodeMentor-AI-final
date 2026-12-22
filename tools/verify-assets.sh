#!/usr/bin/env bash
# Every css/js/assets/vendor file in wwwroot must equal the original, except the documented js/learning-storage.js (server persistence hook).
# Usage: tools/verify-assets.sh <path to original CodeMentor-AI>
orig="$1"; www="src/CodeMentorAI.Mvc/wwwroot"; changed=0; checked=0
for d in css js assets vendor; do
  while IFS= read -r f; do
    checked=$((checked+1)); rel="${f#$orig/}"
    if ! cmp -s "$f" "$www/$rel"; then changed=$((changed+1)); echo "DIFFERS: $rel"; fi
  done < <(find "$orig/$d" -type f)
done
echo "checked=$checked differing=$changed"
