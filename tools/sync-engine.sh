#!/bin/sh
# The api function recomputes every order's list with the same quantity engine as the phone (supabase/functions/api/lines.ts),
# so a list the browser sends cannot put words in the system's mouth. A Supabase function deploys only its own folder,
# so it carries a copy of engine/ and of chat/lang.js. Run this after any change in engine/ or chat/lang.js, then the tests (tests/lines.test.mts and tests/unknowns.test.js check the copy).
cd "$(dirname "$0")/.." || exit 1
cp engine/engine.js engine/rules.json engine/catalog.json supabase/functions/api/engine/ && echo "engine copied to supabase/functions/api/engine/"
node tools/engine-stamp.mjs --write # the fingerprint the api answers on GET (tools/engine-drift.mjs)
node tools/sync-lang.mjs # the chat's English, Russian and Arabic, for the customer's mail (supabase/functions/api/engine/lang.js)
