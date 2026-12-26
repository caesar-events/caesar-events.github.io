// Run: node tests/floor-sizes.test.mjs
// engine/floor-sizes.json: the floor each pictured app piece takes, for the picture's room check (tools/floor-sizes.mjs, 26.12).
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build, parseSize } from "../tools/floor-sizes.mjs";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let n = 0; const t = (name, f) => { f(); n++; };
t("the site's ways of writing a size", () => {
  assert.deepEqual(parseSize("244/122 ס״מ, גובה 75"), { w: 2.44, d: 1.22 });
  assert.deepEqual(parseSize("45/52/96 ס״מ"), { w: 0.45, d: 0.52 });
  assert.deepEqual(parseSize("קוטר 160 ס״מ"), { w: 1.6, d: 1.6, round: true });
  assert.deepEqual(parseSize("רוחב 46, עומק 59 ס״מ"), { w: 0.46, d: 0.59 });
  assert.deepEqual(parseSize("רוחב 47 ס״מ"), { w: 0.47, d: 0.47 });
  assert.equal(parseSize(""), null);
});
const o = build();
t("the file is what the catalog gives today", () => assert.equal(readFileSync(join(root, "engine/floor-sizes.json"), "utf8"), JSON.stringify(o, null, 1) + "\n"));
t("every pictured app piece but tableware and cloths has a floor", () => {
  const c = JSON.parse(readFileSync(join(root, "engine/catalog.json"), "utf8"));
  const L = Array.isArray(c.items) ? c.items : Object.entries(c.items || c).map(([id, v]) => ({ id, ...v }));
  for (const i of L) if (i.pictured && !["tableware", "textile"].includes(i.group)) assert.ok(o[i.id], i.id);
});
t("sizes a table and a chair can have; each line says where it came from", () => {
  for (const [id, v] of Object.entries(o)) {
    assert.ok(v.w > 0.2 && v.w <= 3 && v.d > 0.2 && v.d <= 3, id);
    assert.ok(["site", "rough"].includes(v.from), id);
    assert.ok(Math.abs(v.m2 - (v.round ? Math.PI * v.w * v.w / 4 : v.w * v.d)) < 0.01, id);
  }
  assert.equal(o["tb-oak"].from, "site"); assert.equal(o["tb-louis-160"].round, true);
});
console.log(`${n} floor-size checks passed`);
