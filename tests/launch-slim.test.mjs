// Run: node tests/launch-slim.test.mjs   (no network; the --check fetch is not run here)
// tools/launch/slim.mjs: a small deploy of a function, index.ts alone with its "./" imports pinned to one commit (26.12).
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { rawBase, slimIndex, RAW } from "../tools/launch/slim.mjs";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let n = 0; const t = (name, f) => { f(); n++; };
const sha = "0123456789abcdef0123456789abcdef01234567";
t("the address is the repo at a full commit, only", () => {
  assert.equal(rawBase("api", sha), `${RAW}/${sha}/supabase/functions/api/`);
  assert.throws(() => rawBase("api", "main")); assert.throws(() => rawBase("api", sha.slice(0, 12))); assert.throws(() => rawBase("../x", sha));
});
t("every relative import is pinned, nothing else changes", () => {
  const src = readFileSync(join(root, "supabase/functions/api/index.ts"), "utf8"), base = rawBase("api", sha);
  const { text, count } = slimIndex(src, base);
  assert.ok(count >= 15, "api's index.ts pins all its imports: " + count);
  assert.ok(!/(?:from|import)\s*\(?\s*["']\.\.?\//.test(text), "no relative import left");
  assert.ok(text.includes(`from "${base}deliver.ts"`) && text.includes(`import "${base}engine/engine.js"`));
  assert.ok(text.includes(`import SITE from "${base}engine/site.json" with { type: "json" }`), "JSON imports keep their attribute");
  assert.ok(text.includes('import { createClient } from "jsr:@supabase/supabase-js@2.120.0"'), "jsr imports untouched");
  assert.ok(text.includes('const TEST_FALLBACK = "";'), "the test-address line stays for next.mjs");
  assert.equal(text.replace(new RegExp(base.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&"), "g"), "./"), src, "the only change is the import addresses");
  assert.throws(() => slimIndex('import x from "../../etc/y.ts";', base));
});
t("every function's index.ts can be pinned the same way (live api at launch too)", () => {
  for (const fn of ["api", "admin", "advise", "visualize", "pano"]) slimIndex(readFileSync(join(root, `supabase/functions/${fn}/index.ts`), "utf8"), rawBase(fn, sha));
});
t("the tool refuses a commit this checkout does not have", () => {
  let failed = false;
  try { execFileSync(process.execPath, [join(root, "tools/launch/slim.mjs"), "api", "--commit", "f".repeat(40), "--out", "/tmp/slim-test-none"], { stdio: "pipe" }); } catch { failed = true; }
  assert.ok(failed);
});
console.log(`launch-slim: ${n} checks passed`);
