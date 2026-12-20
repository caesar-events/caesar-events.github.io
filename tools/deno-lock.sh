#!/bin/sh
# The server functions' outside code, held to deno.lock (tools/deno-lock/README.md).
#   sh tools/deno-lock.sh           check: fails if any jsr:/npm: import, or anything beneath it, differs from the lock (--frozen)
#   sh tools/deno-lock.sh --update  after changing a version in supabase/functions and in tools/deno-lock/deps.ts: rewrite the lock
# Uses the Deno from package-lock.json (npm ci --ignore-scripts), or deno on PATH. Needs jsr.io and registry.npmjs.org.
cd "$(dirname "$0")/.." || exit 1
DENO=deno
[ -x node_modules/.bin/deno ] && DENO="$PWD/node_modules/.bin/deno"
command -v "$DENO" >/dev/null 2>&1 || { echo "deno-lock: no deno (run npm ci --ignore-scripts)"; exit 1; }
cd tools/deno-lock || exit 1
export DENO_NO_PACKAGE_JSON=1 # the repo's own package.json (CI tools) is not part of the functions' code
if [ "$1" = "--update" ]; then
  rm -f deno.lock
  "$DENO" cache --quiet --node-modules-dir=none --lock=deno.lock deps.ts || exit 1
  echo "deno-lock: deno.lock rewritten; commit it with the version change"
else
  "$DENO" cache --quiet --node-modules-dir=none --lock=deno.lock --frozen deps.ts || { echo "deno-lock: the server functions' outside code differs from tools/deno-lock/deno.lock"; exit 1; }
  echo "deno-lock: every jsr:/npm: import matches the lock"
fi
