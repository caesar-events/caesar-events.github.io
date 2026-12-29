#!/bin/sh
# The api function recomputes every order's list with the same quantity engine as the phone (supabase/functions/api/lines.ts),
# so a list the browser sends cannot put words in the system's mouth. A Supabase function deploys only its own folder,
# so it carries a copy of engine/. Run this after any change in engine/, then the tests (tests/lines.test.mts and tests/unknowns.test.js check the copy).
cd "$(dirname "$0")/.." || exit 1
cp engine/engine.js engine/rules.json engine/catalog.json engine/catalog-source.js supabase/functions/api/engine/ && echo "engine copied to supabase/functions/api/engine/"
node tools/site-catalog.mjs --slim # the site's pieces, names and groups only, so a picked one reaches the rep by name
node tools/engine-stamp.mjs --write # the fingerprint the api answers on GET (tools/engine-drift.mjs)
# the back office (supabase/functions/admin) checks a save with the same loader, against the same base ids, and refuses a takedown of
# a piece a rule needs (protect.json = guard(rules, catalog), id → reason). Deployed on its own, so it carries its own copy (spec 29.12).
mkdir -p supabase/functions/admin/engine
cp engine/catalog-source.js supabase/functions/api/engine/site.json supabase/functions/admin/engine/ && node -e '
const C=require("./engine/catalog-source.js"),fs=require("fs");
fs.writeFileSync("supabase/functions/admin/engine/protect.json", JSON.stringify(C.guard(require("./engine/rules.json"), require("./engine/catalog.json")), null, 1) + "\n");
fs.writeFileSync("supabase/functions/admin/engine/app-ids.json", JSON.stringify(Object.keys(require("./engine/catalog.json").items)) + "\n"); // the 78 app ids the back office may change (spec, admin/catalog.ts)
' && echo "loader, site.json, protect.json and app-ids.json copied to supabase/functions/admin/engine/"
