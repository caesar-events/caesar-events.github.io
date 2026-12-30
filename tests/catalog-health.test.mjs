// The catalog health report (tools/catalog-health.mjs): it reads the SQL rows right, finds the known gaps, never fails.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { collect, load, markdown, sqlRows } from "../tools/catalog-health.mjs";
let n = 0;
const t = (name, f) => { f(); n++; };

t("SQL rows: quotes with '' inside, numbers, null, booleans", () => {
  const r = sqlRows("insert into public.products (id, name, price_ils, width_m, active) values\n('a','it''s',0,1.5,false),\n('b','x, y',12,null,true)\non conflict (id) do nothing;");
  assert.deepEqual(r, [{ id: "a", name: "it's", price_ils: 0, width_m: 1.5, active: false }, { id: "b", name: "x, y", price_ils: 12, width_m: null, active: true }]);
});

const data = load(null);
const res = collect(data);
const ids = (k) => res.problems[k].map((x) => x.id);
t("the waiting catalog file has its 52 rows", () => assert.equal(data.sqlFiles.reduce((s, f) => s + f.rows.length, 0), 52));
t("every app product is counted, and items only in the live table are not checked without its export", () => {
  assert.equal(res.count, Object.keys(data.catalog.items).length);
  assert.ok(res.unchecked > 0 && !ids("price").includes("tb-oak") && !ids("size").includes("tb-oak"));
});
t("known gaps: price 0 in the file, shared pictures, heaters without sizes", () => {
  assert.ok(ids("price").includes("tb-louis-160"));
  assert.ok(ids("picture").includes("napkin") && ids("picture").includes("tablecloth"));
  assert.ok(ids("size").includes("heater"));
  assert.ok(!ids("size").includes("plate"), "tableware needs no size");
});
t("every table has seats per table", () => assert.deepEqual(ids("seats"), []));
t("a live export: its price wins, and a 0 there is listed", () => {
  const r = collect({ ...data, live: [{ id: "tb-oak", kind: "table", price_ils: 0, width_m: 2.2 }] });
  assert.ok(r.problems.price.some((x) => x.id === "tb-oak" && /החיה/.test(x.why)));
  assert.ok(!r.problems.size.some((x) => x.id === "tb-oak"));
});
t("a live export: a name or a seat count that differs from the app is listed, and only then", () => {
  const r = collect({ ...data, live: [
    { id: "ch-rio", kind: "chair", name: "כיסא RIO בית קפה", price_ils: 22 },
    { id: "tb-oak", kind: "table", name: data.catalog.items["tb-oak"].name, description: "עץ אלון מלא, עד 8 סועדים", price_ils: 1 },
    { id: "tb-round", kind: "table", name: data.catalog.items["tb-round"].name, description: "קוטר 1.6 מ׳, 10 סועדים", price_ils: 1 },
  ] });
  const w = r.problems.words;
  assert.ok(w.some((x) => x.id === "ch-rio" && /RIO/.test(x.why)));
  assert.ok(w.some((x) => x.id === "tb-oak" && /8 סועדים, והמנוע סופר 10/.test(x.why)));
  assert.ok(!w.some((x) => x.id === "tb-round"), "10 seats is what the engine counts for the round table (30.12, 10 a table)");
  assert.deepEqual(res.problems.words, [], "nothing to compare without the export");
});
t("the report prints and the script exits 0", () => {
  assert.match(markdown(res), /^# בריאות הקטלוג/);
  const out = execFileSync(process.execPath, [new URL("../tools/catalog-health.mjs", import.meta.url).pathname], { encoding: "utf8" });
  assert.match(out, /מחיר 0 או חסר: \d+/);
});
console.log(`catalog-health: ${n} passed`);
