#!/bin/sh
# Type check of the api server function (supabase/functions/api). It must stay at 0 errors: CI's "types" job runs this.
# Types only: nothing is built or deployed. tools/tsc/edge-shim.d.ts stands in for the Deno runtime's own types.
# Uses the tsc on PATH, or the pinned TypeScript that CI installs (npm install --no-save typescript@6.0.2).
cd "$(dirname "$0")/.." || exit 1
TSC=tsc
[ -x node_modules/.bin/tsc ] && TSC=node_modules/.bin/tsc
out=$("$TSC" -p tools/tsc/tsconfig.api.json 2>&1); code=$?
n=$(printf '%s\n' "$out" | grep -c 'error TS')
if [ "$code" -ne 0 ] || [ "$n" -ne 0 ]; then
  printf '%s\n' "$out"
  echo "api type check: $n errors (must be 0)"
  exit 1
fi
echo "api type check: 0 errors"
