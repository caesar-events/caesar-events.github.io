#!/bin/sh
# Every test in tests/, in one command. Run it before every push: sh tools/test.sh  (or: npm test)
# Needs Node 22.6 or newer (the .mts tests run with --experimental-strip-types).
cd "$(dirname "$0")/.." || exit 1
fail=0
for t in tests/*; do
  case "$t" in *.md) continue ;; esac # tests/README.md
  if out=$(node --experimental-strip-types --no-warnings "$t" index.html 2>&1); then
    echo "ok   $t: $(printf '%s\n' "$out" | tail -n 1)"
  else
    echo "FAIL $t"; printf '%s\n' "$out" | tail -n 15; fail=1
  fi
done
# the server functions' outside code against tools/deno-lock/deno.lock, when Deno is installed (npm ci --ignore-scripts); CI's deno-lock job always runs it
if [ -x node_modules/.bin/deno ] || command -v deno >/dev/null 2>&1; then
  if out=$(sh tools/deno-lock.sh 2>&1); then echo "ok   tools/deno-lock.sh: $(printf '%s\n' "$out" | tail -n 1)"; else echo "FAIL tools/deno-lock.sh"; printf '%s\n' "$out" | tail -n 15; fail=1; fi
else echo "skip tools/deno-lock.sh: no deno here (CI checks it)"; fi
[ "$fail" = 0 ] && echo "all tests passed" || { echo "some tests failed: do not push"; exit 1; }
