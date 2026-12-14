#!/bin/sh
# How much of the server functions and the engine the tests run, line by line: sh tools/coverage.sh
# Runs every test in tests/ (like tools/test.sh) with Node's own coverage switched on, then prints a table per file.
# The table needs c8 (a coverage reader); npx fetches it the first time, so this one needs the internet, unlike test.sh.
cd "$(dirname "$0")/.." || exit 1
dir=$(mktemp -d)
fail=0
for t in tests/*; do
  case "$t" in *.md) continue ;; esac
  NODE_V8_COVERAGE="$dir" node --experimental-strip-types --no-warnings "$t" index.html >/dev/null 2>&1 || { echo "FAIL $t"; fail=1; }
done
npx -y c8@10.1.3 report --temp-directory "$dir" --reporter=text --include 'supabase/functions/**' --include 'engine/**' --exclude 'supabase/functions/api/engine/**'
rm -rf "$dir"
exit $fail
