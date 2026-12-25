// tools/launch/next.mjs, the redeploy of the five test copies (engine team, 25.12). A dry run walks the plan's order
// with each copy's own file list, saves each copy as it runs before deploying it, the test address stays out of git and goes into the staged api copy only, a wrong
// address or anything but "yes" stops it before any step, and no live function name is ever deployed.
// No network, no Supabase CLI. Run: node tests/launch-next.test.mjs
import assert from "node:assert/strict"; import { execFileSync, spawnSync } from "node:child_process"; import { readFileSync } from "node:fs";
const run = (input, ...a) => spawnSync("node", ["tools/launch/next.mjs", "--dry-run", ...a], { input, encoding: "utf8" });
const files = (fn) => execFileSync("node", ["tools/deploy-files.mjs", fn], { encoding: "utf8" }).trim().split(" ");
let n = 0;
const r = run("someone@example.com\nyes\n");
assert.equal(r.status, 0, r.stdout + r.stderr);
const order = [...r.stdout.matchAll(/^(\w+)-next: (\d+) files$/gm)].map((m) => [m[1], +m[2]]);
assert.deepEqual(order.map((o) => o[0]), ["api", "admin", "advise", "visualize", "pano"], "the plan's order"); n++;
for (const [fn, k] of order) assert.equal(k, files(fn).length, fn + " file list"); n++;
for (const m of r.stdout.matchAll(/functions deploy (\S+)/g)) assert.match(m[1], /^(api|admin|advise|visualize|pano)-next$/, "only test copies"); n++;
assert.ok(!/someone@example\.com/.test(readFileSync("supabase/functions/api/index.ts", "utf8")), "the address never reaches git");
assert.equal(readFileSync("supabase/functions/api/index.ts", "utf8").split('const TEST_FALLBACK = "";').length - 1, 1, "one test-address line to fill"); n++;
assert.equal(run("not an address\n").status, 1); n++;
const no = run("someone@example.com\nno\n"); assert.equal(no.status, 1); assert.ok(!/functions deploy/.test(no.stdout), "no yes, no step"); n++;
const one = run("yes\n", "--only", "advise"); assert.equal(one.status, 0); assert.ok(!/test address/.test(one.stdout), "only api asks for the address"); n++;
assert.equal(run("", "--only", "brief").status, 1, "an unknown copy stops"); n++;
assert.equal((r.stdout.match(/would save (\S+) as it runs now/g) || []).length, 5, "each copy is saved before its deploy");
assert.ok(r.stdout.indexOf("would save api-next") < r.stdout.indexOf("functions deploy api-next"), "saved first"); n++;
assert.equal(spawnSync("node", ["tools/launch/next.mjs", "rollback", "api", "--backup-dir", "/nonexistent", "--caesar-dir", "/nonexistent"], { input: "", encoding: "utf8" }).status, 1, "no backup and no saved copy: nothing deployed"); n++;
assert.ok(/type yes to roll \$\{slug\} back/.test(readFileSync("tools/launch/next.mjs", "utf8")), "rollback asks yes too"); n++;
console.log(`ok launch next (${n} checks: five test copies in order, rollback asks yes, a backup before each, address only in the staged copy, stops without yes)`);
