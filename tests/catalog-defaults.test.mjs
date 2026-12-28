// Run: node tests/catalog-defaults.test.mjs   (no dependencies)
// The catalog side of caesar/assumptions-if-no-answer.md (items 10, 11, 13, 17), pinned like tests/engine-defaults.test.js:
// what the app ships with while Caesar hasn't answered. When a price, a picture or a size arrives, the test for that
// item fails on purpose; update it and the doc line together. Read from tools/catalog-health.mjs (repo files only,
// no live export), so it checks the waiting catalog SQL and engine/catalog.json, never the live table.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { collect, load } from "../tools/catalog-health.mjs";

const res = collect(load(null));
const ids = (k) => res.problems[k].map((x) => x.id).sort();
const items = JSON.parse(readFileSync(new URL("../engine/catalog.json", import.meta.url))).items;
const page = readFileSync(new URL("../index.html", import.meta.url), "utf8");
let n = 0; const t = (name, f) => { f(); n++; console.log("ok", name); };

t("#10 the 52 back-office products wait at price 0, and the customer reads that the rep gives the price", () => {
  assert.equal(res.problems.price.length, 52, "prices arrived? update this count and item 10");
  assert.ok(page.includes("const NO_PRICE='את המחיר ייתן לכם הנציג'"));
  assert.match(page, /const priceOf=\(\)=>0;/, "no price is in the page, so nothing is added to a total (release 10)");
});

t("#11 cotton napkin and cotton tablecloth share one picture", () => {
  assert.ok(items.napkin.img && items.napkin.img === items.tablecloth.img);
  assert.ok(res.problems.picture.some((x) => x.id === "tablecloth"));
});

t("#13 bar models with no picture in the site files show the rustic bar's picture", () => {
  assert.equal(items.bar.in_app, true); assert.match(items.bar.img, /^assets\/products\//);
  for (const id of ["bar-white", "bar-greek", "bar-black", "bar-rustic-steel"]) assert.ok(!items[id].in_app, id + " now has a picture in the app: update item 13");
  assert.match(page, /isDrinksBar\(l\.id\)\?src\(P\.bar\.q\):''/, "the fallback to the app's own bar picture");
});

t("#17 nine products have no sizes", () => {
  assert.deepEqual(ids("size"), ["barstool-caesar", "barstool-caesar-white", "barstool-gaston", "bin-plastic-black", "fan-cooler", "fan-retro", "heater", "heater-flame", "heater-lamp"]);
});

console.log(n + " catalog default tests passed");
