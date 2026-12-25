// tools/launch/launch.mjs (the guided launch-day script): a dry run walks every runbook step in the fixed order, asks
// before every live change with its rollback beside it, and touches nothing: no supabase, gh or curl command runs, no
// git worktree or file appears, and a real run with a failed check stops before any step.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";

const git = (...a) => execFileSync("git", a, { encoding: "utf8" }).trim();
try { git("rev-parse", "HEAD"); } catch { console.log("launch script: not a git checkout, skipped"); process.exit(0); }

const tmp = mkdtempSync(join(tmpdir(), "launch-test-"));
const bin = join(tmp, "bin"), calls = join(tmp, "calls.txt"), caesar = join(tmp, "caesar"), logs = join(tmp, "logs");
mkdirSync(bin);
for (const c of ["supabase", "gh", "curl", "psql"]) { // any call is recorded, so the test can prove none happened
  writeFileSync(join(bin, c), `#!/bin/sh\necho "${c} $*" >> "${calls}"\n`); chmodSync(join(bin, c), 0o755);
}
for (const f of ["rollback/api-v7", "rollback/advise-v8", "rollback/admin-v5", "live-limit-15/visualize", "live-limit-15/pano"]) {
  mkdirSync(join(caesar, f), { recursive: true }); writeFileSync(join(caesar, f, "index.ts"), "// sample, not the real copy\n");
}
const ids = ["tb-oak", "tb-x", "tb-knight", "tb-oval", "tb-round", "ch-rio"];
const upd = (id) => `update public.products set seats=1 where id='${id}';`;
writeFileSync(join(caesar, "products.md"), `# sample\n## Apply\n\`\`\`sql\nbegin;\n${ids.map(upd).join("\n")}\nselect 1;\ncommit;\n\`\`\`\n## Rollback\n\`\`\`sql\nbegin;\n${ids.map(upd).join("\n")}\ncommit;\n\`\`\`\n## Added 13.12\n\`\`\`sql\n${upd("crew")}\n-- rollback: ${upd("crew")}\n\`\`\`\n`);

const hour = readFileSync("supabase/functions/api/index.ts", "utf8").match(/LEGACY_BEFORE = "([^"]*)"/)[1];
const env = { ...process.env, PATH: bin + delimiter + process.env.PATH, SUPABASE_ACCESS_TOKEN: "sample-not-a-token", HOME: tmp };
const go = (args, input = "") => spawnSync("node", ["tools/launch/launch.mjs", ...args], { env, input, encoding: "utf8" });
const common = ["--commit", "HEAD", "--hour", hour, "--caesar-dir", caesar, "--products", join(caesar, "products.md"), "--log-dir", logs];
const trees = git("worktree", "list"), status = git("status", "--porcelain");

// 1. the dry run
const r = go(["--dry-run", ...common]);
const out = r.stdout + r.stderr;
const fails = out.split("\n").filter((l) => l.startsWith("FAIL"));
// the only expected failures: the sample rollback copies (not the real files) and a developer's own uncommitted work
assert.ok(fails.every((l) => /rollback copy|uncommitted changes/.test(l)), "unexpected failures:\n" + fails.join("\n"));
assert.ok(fails.some((l) => /rollback copy rollback\/api-v7/.test(l)), "the rollback copies' sha256 must be checked");
assert.match(out, /ok {3}products SQL: 7 rows/);
const steps = [...out.matchAll(/^== Step \d+\/\d+: ([a-z0-9-]+)/gm)].map((m) => m[1]);
assert.deepEqual(steps, ["old-tickets", "signup", "secrets", "api-old", "viz-pano", "photo-check", "pano-index", "model", "advise", "api-v2", "deletion-log", "admin", "followups", "site", "first-spec", "price-column", "monitoring", "backup", "cleanup"]);
// every live step: the ⛔ line in Hebrew, its rollback, and the yes question
const blocks = out.split(/^== Step /m).slice(1);
const block = (id) => blocks.find((x) => x.split("\n")[0].endsWith(": " + id)) || "";
for (const b of blocks.slice(1)) {
  assert.match(b, /^⛔ [֐-׿]/m, "no Hebrew ⛔ line in:\n" + b.slice(0, 200));
  assert.match(b, /ביטול הצעד: \S/, "no rollback in:\n" + b.slice(0, 200));
  assert.match(b, /here it asks: כדי להמשיך כתבו yes|here it asks once for these \d+ steps|covered by the group's yes above|360 view is off in the launch commit/, "no yes question in:\n" + b.slice(0, 200));
}
// fewer questions on the day (25.12): the optional steps are decided once, before step 1, each with its own line and rollback
const head = out.split(/^== Step /m)[0];
assert.match(head, /== לפני שמתחילים: 4 החלטות/);
for (const id of ["model", "followups", "price-column", "backup"]) assert.match(head, new RegExp(`decisions: .*${id}=yes`), "no up-front decision for " + id);
assert.match(head, /20261224|עמודת המחירים[\s\S]*או skip/, "the price column is decided with a skip");
// the steps that reach customers or can't be undone keep a question of their own
for (const id of ["signup", "secrets", "site", "first-spec", "cleanup"]) assert.match(block(id), /here it asks: כדי להמשיך כתבו yes/, id + " must ask on its own");
// the servers and the after-launch switches each share one yes that lists every step and its rollback first
assert.match(block("api-old"), /here it asks once for these \d+ steps[\s\S]*/);
assert.match(block("api-old"), /\d\. מעלים את השרת הראשי החדש[\s\S]*ביטול הצעד: [\s\S]*\d\. מעלים את שרת דף הנציגים/);
assert.match(block("price-column"), /here it asks once for these 3 steps/);
// the photo check goes on at launch (25.12): right after the new visualize, in the servers' yes, with its own rollback and hand checks
assert.ok(steps.indexOf("photo-check") === steps.indexOf("viz-pano") + 1, "photo-check comes right after viz-pano");
assert.match(block("photo-check"), /FLOOR_CHECK=on[\s\S]*rollback photo-check|rollback photo-check[\s\S]*FLOOR_CHECK=on/);
assert.match(block("photo-check"), /pictures-left count does not go down[\s\S]*here it waits for: done/);
assert.match(go(["rollback", "photo-check", "--dry-run", "--log-dir", logs]).stdout, /FLOOR_CHECK=off/);
for (const id of ["viz-pano", "photo-check", "advise", "api-v2", "deletion-log", "admin", "monitoring", "backup"]) assert.match(block(id), /covered by the group's yes above/, id);
const asks = (out.match(/here it asks/g) || []).length;
if (process.env.SHOW_ASKS) console.log("questions on the day: " + asks);
assert.ok(asks <= 12, `the day asks ${asks} questions; the grouped launch should ask 12 at most`);
assert.match(block("api-old"), /rollback api\b/);
assert.match(block("api-v2"), /rollback api-old/);
// right after the secrets the live api is still the old v7, which has no rep or verify_email: a full smoke would fail
// there, after the secrets were set, so only "it answers, with mail on" is checked (launch rehearsal 13.12)
assert.match(block("secrets"), /would GET \S+\/api and check: ok and mail on/);
assert.doesNotMatch(block("secrets"), /smoke\.mjs live --only api/);
// the runbook's checks by hand wait for "done" after every deploy and after the site
for (const id of ["api-old", "viz-pano", "advise", "api-v2", "admin", "model", "first-spec"]) assert.match(block(id), /here it waits for: done/, "no hand checks in " + id);
assert.match(block("pano-index"), /rollback pano-index/);
// #724: the price column closes only after the site and the first spec, may be skipped, and has its own rollback;
// rollback site gives the column back first, because the old site reads the price with the public key
assert.match(block("price-column"), /20261224_products_no_public_price\.sql/);
assert.match(block("price-column"), /rollback price-column/);
assert.match(head, /סוגרים לציבור את עמודת המחירים[\s\S]*או skip/);
assert.ok(steps.indexOf("price-column") > steps.indexOf("first-spec"), "price-column comes after the site and the first spec");
// the deletion log table comes before the admin deploy that writes it (code review 14.12), with its own rollback
assert.match(block("deletion-log"), /20261214_deletion_log\.sql[\s\S]*/);
assert.match(block("deletion-log"), /rollback deletion-log/);
assert.ok(steps.indexOf("deletion-log") === steps.indexOf("admin") - 1, "deletion-log comes right before admin");
// step 0's judging runs on made-up answers in a dry run, and nothing the launch makes itself stops it
assert.match(out, /ok {3}step 0 on made-up answers \(launch morning as planned, nothing live read\): \d+ present, \d+ notes, 0 would stop the launch/);
assert.match(block("pano-index"), /valid \(pg_index\.indisvalid\)/, "the pano-index step must check the index is valid, not only listed");
// the pano gate opens on the handling code only, never on a comment that mentions 23505
{
  const src = readFileSync("tools/launch/launch.mjs", "utf8").match(/const panoHandles23505 = (\(src\) => .*);$/m)[1];
  const handles = (0, eval)(src);
  assert.equal(handles('if (ins.error?.code === "23505") {'), true);
  assert.equal(handles("if (error.code == '23505') return"), true);
  assert.equal(handles('// TODO: treat 23505 as pending (error?.code === "23505")'), false);
  assert.equal(handles("const x = 1; /* nothing */"), false);
  assert.equal(handles(readFileSync("supabase/functions/pano/index.ts", "utf8")), true, "the pano on this commit handles 23505");
}
assert.match(block("model"), /rollback model[\s\S]*GEMINI_IMAGE_MODEL/);
assert.match(block("first-spec"), /או skip/, "the real spec to the real rep can be skipped");
assert.match(blocks[2], /digests of MAIL_FROM, REP_EMAIL and ADMIN_CODE \(never the values\)/);
// the 360 view is off since 22.12 (index.html PANO_ON = false): then pano is not deployed, the step says so, and pano-index is skip
const panoOn = /const PANO_ON\s*=\s*true\b/.test(readFileSync("index.html", "utf8"));
for (const fn of ["api", "visualize", ...(panoOn ? ["pano"] : []), "advise", "admin"]) assert.match(out, new RegExp(`would read ${fn} back`), `no read-back for ${fn}`);
if (!panoOn) {
  assert.doesNotMatch(out, /would read pano back/, "with the 360 off, pano is not deployed");
  assert.match(block("viz-pano"), /pano is not deployed/); assert.doesNotMatch(block("viz-pano"), /open its 360/);
  assert.match(block("pano-index"), /360 view is off in the launch commit[\s\S]*passed by/);
}
// no prices since 22.12, and the site catalog since 23.12: the by-hand checks say so
assert.match(block("admin"), /no עלויות tab and no price column/);
assert.match(block("site"), /no ₪ and no price anywhere/);
// step 0 (tools/launch/preflight.sh): the names the launch needs, listed in a dry run with nothing read
assert.match(out, /step 0, tools\/launch\/preflight\.sh[\s\S]*would check each of these is present or missing, printing names only/);
assert.match(out, /MONITOR_ADMIN_CODE: made by step monitoring/);
assert.ok(out.indexOf("step 0, tools/launch/preflight.sh") < out.indexOf("== Step 1/"), "step 0 comes before step 1");
assert.ok(!existsSync(calls), "a dry run ran: " + (existsSync(calls) ? readFileSync(calls, "utf8") : ""));
assert.ok(!existsSync(logs), "a dry run wrote the log folder");
assert.equal(git("worktree", "list"), trees, "a dry run added a git worktree");
assert.equal(git("status", "--porcelain"), status, "a dry run changed files");

// 2. a real run whose checks fail stops before step 1 and changes nothing
const goPiped = (args, input = "") => spawnSync("node", ["tools/launch/launch.mjs", ...args], { env: { ...env, CAESAR_LAUNCH_TEST_PIPED_ANSWERS: "1" }, input, encoding: "utf8" });
const r2 = goPiped(["--commit", "0000000", "--caesar-dir", caesar, "--products", join(caesar, "products.md"), "--log-dir", logs]);
assert.equal(r2.status, 1);
assert.match(r2.stdout, /check\(s\) failed: nothing was changed/);
assert.doesNotMatch(r2.stdout, /== Step/);
assert.ok(!existsSync(calls), "a stopped run ran: " + (existsSync(calls) ? readFileSync(calls, "utf8") : ""));

// 1b. going on from the middle of a group: only the decisions still ahead are asked, and the group asks once for what's left
{
  const rf = go(["--dry-run", ...common, "--from", "advise"]);
  const of = rf.stdout + rf.stderr, hf = of.split(/^== Step /m)[0], bf = of.split(/^== Step /m).slice(1);
  assert.match(hf, /3 החלטות/); assert.doesNotMatch(hf, /model=/);
  assert.match(bf[0], /^\d+\/\d+: advise[\s\S]*here it asks once for these 5 steps/, "from advise: one yes for advise, api-v2, deletion-log, admin, followups");
}
// 2b. a real run with answers piped in (`yes | launch.sh`) is refused before any check or step, and so is a real rollback
const yeses = "yes\n".repeat(50), logs2 = join(tmp, "logs-piped");
for (const args of [[...common.slice(0, -1), logs2], ["rollback", "secrets", "--log-dir", logs2]]) {
  const r = go(args, yeses);
  assert.equal(r.status, 1, args.join(" "));
  assert.match(r.stdout, /answers here are piped in\. Nothing was changed\.[\s\S]*שום דבר לא השתנה/);
  assert.doesNotMatch(r.stdout, /== Step|ok   /);
  assert.ok(!existsSync(calls) && !existsSync(logs2), "a refused run touched something");
}

// 3. rollbacks: the list, and a dry rollback that touches nothing
assert.equal(go(["rollback", "help"]).status, 0);
const rm = go(["rollback", "model", "--dry-run", "--log-dir", logs]);
assert.match(rm.stdout + rm.stderr, /cost per picture back to the old model's price/, "the model rollback must say to set the back-office cost back");
const r3 = go(["rollback", "secrets", "--dry-run", "--log-dir", logs]);
assert.match(r3.stdout, /would delete MAIL_FROM[\s\S]*checking it against the saved digest/);
// engine review 14.12: deletion_log is dropped only while empty (its rows are what a restore needs to delete customers again)
const r4 = go(["rollback", "deletion-log", "--dry-run", "--log-dir", logs]);
assert.equal(r4.status, 0);
assert.match(r4.stdout, /keep the table if it has any[\s\S]*lock table public\.deletion_log[\s\S]*if exists \(select 1 from public\.deletion_log\) then raise exception[\s\S]*drop table public\.deletion_log/);
// #602's send-again claim table rides on the deletion-log step's yes, with its own rollback (spec, 20.12)
assert.match(block("deletion-log"), /20261214_spec_resends\.sql/); assert.match(block("deletion-log"), /rollback spec-resends/);
const r5 = go(["rollback", "spec-resends", "--dry-run", "--log-dir", logs]);
assert.equal(r5.status, 0); assert.match(r5.stdout, /drop table if exists public\.spec_resends/);
const r6 = go(["rollback", "price-column", "--dry-run", "--log-dir", logs]);
assert.equal(r6.status, 0); assert.match(r6.stdout, /grant select on public\.products to anon, authenticated/);
const r7 = go(["rollback", "site", "abc1234", "--dry-run", "--log-dir", logs]);
assert.match(r7.stdout, /reads products\.price_ils[\s\S]*give it back first/, "rollback site gives the price column back first (#724)");
const src = readFileSync(new URL("../tools/launch/launch.mjs", import.meta.url), "utf8");
assert.ok(!/drop table if exists public\.deletion_log/.test(src), "no unconditional drop of deletion_log");
// rehearsal 24.12: a second try of the secrets step keeps the first try's digests, or rollback secrets would check the old
// code against the new code's digest
assert.match(src, /if \(existsSync\(saved\(\)\)\) note\(`kept the digests saved by the first try/);
// and a second try of the site step doesn't stop on "0 rows changed" when the first try already changed them
assert.match(src, /products-applied\.txt/); assert.match(src, /if \(again && changed === 0\)/);
assert.ok(!existsSync(calls));
console.log(`launch script: dry run walks ${steps.length} steps, asks before each live one with its rollback, and touches nothing`);
