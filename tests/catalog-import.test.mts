// Prices and pictures from a file in the back office (supabase/functions/admin/import.ts): reading the file,
// the dry run's checks, and the template. Run: node --experimental-strip-types tests/catalog-import.test.mts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseCsv, readPrice, pictureOk, planImport, templateCsv, IMPORT_MAX_ROWS, type Product } from "../supabase/functions/admin/import.ts";

let n = 0;
const t = (name: string, fn: () => void) => { try { fn(); n++; } catch (e) { console.error("FAIL: " + name); throw e; } };
const HOST = "kizbawgcjjyhyvwvudgg.supabase.co";
const P: Product[] = [
  { id: "bar-white", name: "בר משקאות לבן", price_ils: 0, image_url: "https://caesarevents.com/a.jpg" },
  { id: "plate", name: "צלחת לבנה", price_ils: 4, image_url: null },
  { id: "c-1234abcd", name: "שולחן חדש", price_ils: null, image_url: `https://${HOST}/storage/v1/object/public/products/c-1234abcd.jpg` },
];
const plan = (csv: string) => { const r = planImport(csv, P, HOST); assert.ok(!("error" in r), JSON.stringify(r)); return r as Exclude<typeof r, { error: string }>; };

t("reads quotes, CRLF, a BOM, and ; or tab between cells", () => {
  assert.deepEqual(parseCsv('﻿מזהה,שם\r\nplate,"צלחת, לבנה ""גדולה"""\r\n'), [["מזהה", "שם"], ["plate", 'צלחת, לבנה "גדולה"']]);
  assert.deepEqual(parseCsv("id;price\nplate;3\n\n"), [["id", "price"], ["plate", "3"]]);
  assert.deepEqual(parseCsv("id\tprice\nplate\t3"), [["id", "price"], ["plate", "3"]]);
});
t("reads prices as people type them", () => {
  assert.equal(readPrice("₪1,200"), 1200); assert.equal(readPrice("1200.50"), 1200.5); assert.equal(readPrice('120 ש"ח'), 120);
  assert.equal(readPrice(""), null); assert.ok(Number.isNaN(readPrice("12,5"))); assert.ok(Number.isNaN(readPrice("כמה")));
});
t("pictures only from Caesar's site or the app's own store, over https", () => {
  assert.ok(pictureOk("https://caesarevents.com/wp-content/uploads/x.jpg", HOST));
  assert.ok(pictureOk(`https://${HOST}/storage/v1/object/public/products/x.jpg`, HOST));
  for (const bad of ["http://caesarevents.com/x.jpg", "https://evil.example/x.jpg", "https://caesarevents.com.evil.example/x.jpg",
    "https://u:p@caesarevents.com/x.jpg", `https://${HOST}/rest/v1/orders`, "javascript:alert(1)", "קישור"]) assert.ok(!pictureOk(bad, HOST), bad);
});
t("the dry run lists each change, with what it is today", () => {
  const r = plan('מזהה,שם,מחיר,תמונה\nbar-white,בר משקאות לבן,"₪1,450",\nplate,צלחת לבנה,4,https://caesarevents.com/p.jpg\nc-1234abcd,,,\n');
  assert.equal(r.rows, 3); assert.equal(r.unchanged, 1); assert.deepEqual(r.problems, []);
  assert.deepEqual(r.changes.map((c) => [c.id, c.field, c.from, c.to]), [["bar-white", "price_ils", 0, 1450], ["plate", "image_url", "", "https://caesarevents.com/p.jpg"]]);
  assert.deepEqual(r.updates, { "bar-white": { price_ils: 1450 }, plate: { image_url: "https://caesarevents.com/p.jpg" } });
});
t("English headings in any order, and a name change", () => {
  const r = plan("price,id,name\n0,c-1234abcd,שולחן אלון חדש\n");
  assert.deepEqual(r.updates["c-1234abcd"], { name: "שולחן אלון חדש", short_name: "שולחן אלון" });
  assert.equal(r.unchanged, 0, "price 0 against null: no change, the name is");
  assert.equal(r.changes.length, 1);
});
t("every problem row is named, with its line, and nothing from it is planned", () => {
  const r = plan("מזהה,מחיר,תמונה\nnope,5,\nplate,-3,\nbar-white,abc,\nc-1234abcd,5,https://evil.example/x.jpg\n,5,\n");
  assert.deepEqual(r.problems.map((p) => p.line), [2, 3, 4, 5, 6]);
  assert.match(r.problems[0].reason, /אין מוצר/); assert.match(r.problems[3].reason, /כתובת התמונה/); assert.match(r.problems[4].reason, /חסר מזהה/);
  assert.deepEqual(r.updates, {});
  const r2 = plan("מזהה,מחיר\nbar-white,200000\nplate,6\nplate,5\n");
  assert.deepEqual(r2.problems.map((p) => p.line), [2, 4]);
  assert.match(r2.problems[0].reason, /בין 0 ל-/); assert.match(r2.problems[1].reason, /יותר מפעם אחת/);
  assert.deepEqual(r2.updates, { plate: { price_ils: 6 } }, "the dry run still shows the good rows; the server writes none while a problem stands");
});
t("part shekels are a problem row, never rounded: the live column is whole shekels", () => {
  const r = plan('מזהה,מחיר\nbar-white,"1,200.50"\nplate,12.4\n');
  assert.deepEqual(r.problems.map((p) => p.line), [2, 3]);
  assert.match(r.problems[0].reason, /כולל אגורות.*שקלים שלמים.*1200 או 1201/);
  assert.match(r.problems[1].reason, /12 או 13/);
  assert.deepEqual(r.updates, {});
});
t("a file the import can't use says why", () => {
  assert.deepEqual(planImport("", P, HOST), { error: "empty" });
  assert.deepEqual(planImport("מזהה,מחיר\n", P, HOST), { error: "empty" });
  assert.deepEqual(planImport("שם,מחיר\nx,1\n", P, HOST), { error: "no id column" });
  assert.deepEqual(planImport("מזהה,צבע\nplate,לבן\n", P, HOST), { error: "no columns" });
  assert.deepEqual(planImport("מזהה,מחיר\n" + "plate,1\n".repeat(IMPORT_MAX_ROWS + 1), P, HOST), { error: "too many rows" });
  assert.deepEqual(planImport("x".repeat(200_001), P, HOST), { error: "too big" });
});
t("the template is today's catalog and reads back with no change", () => {
  const csv = templateCsv(P);
  assert.ok(csv.startsWith("﻿מזהה,שם,מחיר,תמונה\r\n"));
  const r = plan(csv);
  assert.equal(r.unchanged, 3); assert.deepEqual(r.changes, []); assert.deepEqual(r.problems, []);
});
t("a name that Excel would run as a formula goes out with a leading ' and comes back unchanged", () => {
  const F: Product[] = [{ id: "x-1", name: "=HYPERLINK(\"https://evil.example\")", price_ils: 5, image_url: null }, { id: "x-2", name: "@SUM(1)", price_ils: 0, image_url: null }];
  const csv = templateCsv(F);
  assert.ok(csv.includes(`"'=HYPERLINK(""https://evil.example"")"`) && csv.includes("'@SUM(1)"), csv);
  const r = planImport(csv, F, HOST) as Exclude<ReturnType<typeof planImport>, { error: string }>;
  assert.equal(r.unchanged, 2); assert.deepEqual(r.changes, []);
  assert.ok(templateCsv([{ id: "y", name: "שולחן - אלון", price_ils: 0, image_url: null }]).includes(",שולחן - אלון,"), "a dash inside a name is left alone");
});
t("the server writes only after a dry run with no problem, and the screen sends the same file", () => {
  const s = readFileSync(new URL("../supabase/functions/admin/index.ts", import.meta.url), "utf8");
  assert.match(s, /if \(b\.dry_run !== false \|\| plan\.problems\.length\) return json\(\{ ok: true, dry_run: true, \.\.\.report \}\);/);
  assert.match(s, /const COLS = "[^"]*,price_ils";/);
  assert.match(s, /if \(!\(v >= 0 && v <= PRICE_MAX\)\) return "price";/);
  const h = readFileSync(new URL("../admin.html", import.meta.url), "utf8");
  assert.match(h, /call\('products_import',\{csv:IMP,dry_run:true\}\)/);
  assert.match(h, /call\('products_import',\{csv:IMP,dry_run:false\}\)/);
  assert.match(h, /\$\{!bad&&n\?`<p><button onclick="importApply\(this\)">/);
});
console.log(n, "tests passed");
