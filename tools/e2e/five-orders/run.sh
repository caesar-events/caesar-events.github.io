#!/bin/sh
# Five whole orders, offline (spec 28.12): a birthday for 20 at home, a wedding of 250, a company event for 80, a family meal
# whose bar was added and then taken off, and a birthday in Arabic. Each goes chat (rules chat, no model) -> engine -> the spec
# and its saved file -> the picture plan -> the real api in memory (tools/e2e/five-server.mts), and compare.js checks that every
# item, count, date and request agrees in all of them, with no price anywhere. Nothing is sent and nothing is paid.
# Run from the repo root: sh tools/e2e/five-orders/run.sh   (outputs in $FIVE_OUT, default /tmp/five/)
set -e
D=$(dirname "$0"); OUT=${FIVE_OUT:-/tmp/five/}; mkdir -p "$OUT"
node "$D/build.js" >/dev/null && node "$D/ar.js" >/dev/null
node -e "const b=require('$OUT'+'built.json');require('fs').writeFileSync('$OUT'+'bodies.json',JSON.stringify(b.map(x=>x.body)))"
node --experimental-strip-types --no-warnings tools/e2e/five-server.mts < "$OUT/bodies.json" > "$OUT/mails.json"
node "$D/compare.js"
