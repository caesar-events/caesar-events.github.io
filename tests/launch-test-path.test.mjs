// Run: node tests/launch-test-path.test.mjs
// tools/launch/test-path.mjs: the test version at caesar-events.github.io/new/ (26.12).
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BADGE, KEEP, META, TEST, headScript, patchHtml } from "../tools/launch/test-path.mjs";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let n = 0; const t = (name, f) => { f(); n++; };
t("the copy keeps out the live questionnaire and everything that is not the page", () => {
  for (const f of ["brief.html", "404.html", "tests", "tools", "supabase", "docs", "caesar", ".github", "package.json"]) assert.ok(!KEEP.includes(f), f);
  assert.deepEqual(TEST, { live: "1", api: "api-next", vizfn: "visualize-next", chatfn: "advise-next" });
});
t("index.html: the test script comes before every other script, with noindex and the badge", () => {
  const out = patchHtml("index.html", readFileSync(join(root, "index.html"), "utf8"));
  const s = out.indexOf(headScript());
  assert.ok(s > 0 && s < out.indexOf("<script", s + 10) && out.indexOf("<script") === s, "first script");
  assert.ok(out.includes(META) && out.includes(BADGE));
  assert.ok(out.indexOf(BADGE) > out.indexOf("<body"));
});
t("admin.html also points the desk at admin-next", () => {
  const out = patchHtml("admin.html", readFileSync(join(root, "admin.html"), "utf8"));
  assert.ok(out.includes('"admin":"admin-next"') && out.includes('"api":"api-next"'));
});
t("accessibility.html (no scripts allowed) gets only noindex and the badge", () => {
  const out = patchHtml("accessibility.html", readFileSync(join(root, "accessibility.html"), "utf8"));
  assert.ok(!out.includes(headScript()) && out.includes(META) && out.includes(BADGE));
});
t("the script overwrites the address and prefixes saved keys", () => {
  const store = {}; class Storage { getItem(k) { return store[k] ?? null; } setItem(k, v) { store[k] = String(v); } removeItem(k) { delete store[k]; } }
  let url = "/new/index.html?api=api&x=1";
  const location = { get search() { return url.slice(url.indexOf("?")); }, pathname: "/new/index.html", hash: "" };
  const history = { state: null, replaceState(_s, _t, u) { url = u; } };
  new Function("location", "history", "Storage", headScript().replace(/^<script>|<\/script>$/g, ""))(location, history, Storage);
  const q = new URLSearchParams(location.search);
  assert.equal(q.get("api"), "api-next"); assert.equal(q.get("chatfn"), "advise-next"); assert.equal(q.get("vizfn"), "visualize-next"); assert.equal(q.get("live"), "1"); assert.equal(q.get("x"), "1");
  new Storage().setItem("ks_me", "a"); assert.deepEqual(Object.keys(store), ["new:ks_me"]); assert.equal(new Storage().getItem("ks_me"), "a");
});
console.log(`launch-test-path: ${n} checks passed`);
