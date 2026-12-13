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
assert.deepEqual(steps, ["old-tickets", "signup", "secrets", "api-old", "viz-pano", "advise", "api-v2", "admin", "followups", "site", "monitoring", "backup", "cleanup"]);
// every live step: the ⛔ line in Hebrew, its rollback, and the yes question
const blocks = out.split(/^== Step /m).slice(1);
for (const b of blocks.slice(1)) {
  assert.match(b, /^⛔ [֐-׿]/m, "no Hebrew ⛔ line in:\n" + b.slice(0, 200));
  assert.match(b, /ביטול הצעד: \S/, "no rollback in:\n" + b.slice(0, 200));
  assert.match(b, /here it asks: כדי להמשיך כתבו yes/, "no yes question in:\n" + b.slice(0, 200));
}
assert.match(blocks[3], /api-old[\s\S]*rollback api\b/);
assert.match(blocks[6], /rollback api-old/);
assert.match(blocks[2], /digests of MAIL_FROM, REP_EMAIL and ADMIN_CODE \(never the values\)/);
for (const fn of ["api", "visualize", "pano", "advise", "admin"]) assert.match(out, new RegExp(`would read ${fn} back`), `no read-back for ${fn}`);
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
const r3 = go(["rollback", "secrets", "--dry-run", "--log-dir", logs]);
assert.match(r3.stdout, /would delete MAIL_FROM[\s\S]*checking it against the saved digest/);
assert.ok(!existsSync(calls));
console.log(`launch script: dry run walks ${steps.length} steps, asks before each live one with its rollback, and touches nothing`);
