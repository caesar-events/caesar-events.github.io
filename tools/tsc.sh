#!/bin/sh
# Type check of every server function (supabase/functions/*), one tools/tsc/tsconfig.<name>.json each.
# Each must stay at 0 errors: CI's "types" job runs this. Types only: nothing is built or deployed.
# tools/tsc/edge-shim.d.ts stands in for the Deno runtime's own types and the remote imports.
# Uses the tsc on PATH, or the pinned TypeScript that CI installs (npm install --no-save typescript@6.0.2).
cd "$(dirname "$0")/.." || exit 1
TSC=tsc
[ -x node_modules/.bin/tsc ] && TSC=node_modules/.bin/tsc
fail=0
for d in supabase/functions/*/; do
  fn=$(basename "$d")
  cfg=tools/tsc/tsconfig.$fn.json
  if [ ! -f "$cfg" ]; then echo "$fn: no $cfg (every server function needs one)"; fail=1; continue; fi
  out=$("$TSC" -p "$cfg" 2>&1); code=$?
  n=$(printf '%s\n' "$out" | grep -c 'error TS')
  if [ "$code" -ne 0 ] || [ "$n" -ne 0 ]; then printf '%s\n' "$out"; echo "$fn type check: $n errors (must be 0)"; fail=1
  else echo "$fn type check: 0 errors"; fi
done
exit $fail
