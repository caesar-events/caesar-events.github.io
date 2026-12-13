// The two one-line changes the go-live runbook makes on the launch commit, so nobody edits code by hand:
//   node tools/launch-prep.mjs hour 2027-01-01T10:00:00+02:00   LEGACY_BEFORE = the go-live hour, in api and admin
//   node tools/launch-prep.mjs tickets old                      the live api hands out old-format tickets (step 2)
//   node tools/launch-prep.mjs tickets v2                       back to expiring tickets (step 4b)
// Then: sh tools/test.sh, commit, and deploy as the runbook says. It only edits files in this checkout.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const edit = (file, re, line) => {
  const p = join(ROOT, file), src = readFileSync(p, "utf8");
  if ([...src.matchAll(new RegExp(re.source, "gm"))].length !== 1) { console.log(`stop: expected exactly one match in ${file}; nothing changed`); process.exit(1); }
  writeFileSync(p, src.replace(re, line));
  console.log(`${file}: ${line.trim()}`);
};
const [what, value] = process.argv.slice(2);
if (what === "hour" && value && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(Z|[+-]\d\d:\d\d)$/.test(value) && !Number.isNaN(Date.parse(value))) {
  edit("supabase/functions/api/index.ts", /^const LEGACY_BEFORE = "[^"]*";/m, `const LEGACY_BEFORE = "${value}";`);
  edit("supabase/functions/admin/viz.ts", /^export const LEGACY_BEFORE = "[^"]*";/m, `export const LEGACY_BEFORE = "${value}";`);
} else if (what === "tickets" && (value === "old" || value === "v2")) {
  edit("supabase/functions/api/ticket.ts", /^export const ISSUE_V2 = (true|false);/m, `export const ISSUE_V2 = ${value === "v2"};`);
} else {
  console.log("usage: node tools/launch-prep.mjs hour <YYYY-MM-DDTHH:MM:SS+02:00> | tickets old|v2"); process.exit(2);
}
