// tools/smoke.mjs checks the deployed site; this checks the same list here, before anything is deployed:
// every file index.html loads (scripts, styles, icons, product pictures, 3D models) exists in the repo,
// and the smoke check expects the same daily picture limits that visualize and pano enforce.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { catalogOutside, catalogRefs, FUNCTION_CHECKS, LATER_FILES, localRefs, manifestRefs, modelRefs, PICTURES_PER_DAY } from "../tools/smoke.mjs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const here = (p) => existsSync(new URL("../" + p, import.meta.url));

const html = read("index.html");
const refs = localRefs(html);
for (const must of ["ui/ui.css", "engine/engine.js", "spec/spec.js", "viz/viz.js", "chat/chat.js", "chat/words.js", "chat/questions.js"]) assert.ok(refs.includes(must), `smoke list misses ${must}`);
assert.ok(!refs.some((p) => /^https?:/.test(p)), "no outside addresses in the list");

assert.ok(LATER_FILES.includes("chat/lang.js") && read("chat/chat.js").includes("'chat/lang.js'"), "chat.js loads chat/lang.js and the smoke check knows it");
for (const f of ["ui/catalog.css", "engine/site-catalog.json"]) assert.ok(LATER_FILES.includes(f) && read("ui/catalog.js").includes(`'${f}'`), `ui/catalog.js loads ${f} and the smoke check knows it`);
const files = new Set([...refs, ...LATER_FILES, "engine/rules.json", "engine/catalog.json", ...manifestRefs(JSON.parse(read("manifest.webmanifest"))), ...catalogRefs(JSON.parse(read("engine/catalog.json"))), ...modelRefs()]);
const missing = [...files].filter((p) => !here(p));
assert.deepEqual(missing, [], "files the page loads but the repo does not have");
assert.ok(modelRefs().length > 0, "no 3D models found");
assert.ok(catalogRefs(JSON.parse(read("engine/catalog.json"))).length > 15, "product pictures not found in catalog.json");

assert.ok(catalogOutside(JSON.parse(read("engine/catalog.json"))).every((u) => u.startsWith("https://caesarevents.com/")), "outside product pictures come only from caesarevents.com");

// The limits the smoke check expects are the ones in the code.
for (const fn of ["visualize", "pano"]) {
  const src = read(`supabase/functions/${fn}/index.ts`);
  assert.equal(Number(/\bPER_PERSON_PER_DAY = (\d+)/.exec(src)?.[1]), PICTURES_PER_DAY.live, `${fn} live limit`);
  assert.equal(Number(/\bTEST_PER_PERSON_PER_DAY = (\d+)/.exec(src)?.[1]), PICTURES_PER_DAY.next, `${fn} test limit`);
}
// A live api that shows the test block, or a test api without one, fails.
const fails = (name, t, d) => FUNCTION_CHECKS[name](t).map((c) => c(d)).filter(Boolean).length > 0;
assert.ok(fails("api", "live", { ok: true, verify_email: true, mail: true, rep: true, next: { rep: 1 } }));
assert.ok(!fails("api", "live", { ok: true, verify_email: true, mail: true, rep: true }));
assert.ok(fails("api", "next", { ok: true, verify_email: true }));
assert.ok(!fails("api", "next", { ok: true, verify_email: true, next: { rep: 1, test_list: 1 } }));
assert.ok(fails("visualize", "live", { verified_only: true, per_person_per_day: 30, provider: "gemini" }));

console.log(`smoke list ok: ${files.size} files exist, limits ${PICTURES_PER_DAY.live}/${PICTURES_PER_DAY.next} match the code`);
