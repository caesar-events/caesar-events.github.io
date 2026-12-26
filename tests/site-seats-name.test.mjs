// Run: node tests/site-seats-name.test.mjs
// (26.12, UX's picky walk, finding 3) a site table's own name never contradicts how many the app seats at it (per_table):
// where the name gives the diners ("8-10 מבוגרים", "עד 6 אנשים"), per_table is inside that range. per_table decides how many
// tables a customer gets, so a contradiction is a wrong count, not a wording. Where Caesar's own site contradicts itself
// (the name and the product page give two counts), the app keeps the page's number and the table is asked about in
// Caesar's catalog questions (caesar/catalog-questions-for-caesar.md, outside the repo); those few are listed here by id, each with what the site says.
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const c = JSON.parse(readFileSync(join(root, "engine/site-catalog.json"), "utf8"));
const items = Array.isArray(c.items) ? c.items : Object.values(c.items);
// the site itself gives two counts: kept at the page's, asked of Caesar (26.12)
const SITE_SAYS_TWO = { "site-1110": "the name says 11-12 adults, its page 8-10" };
let n = 0; const t = (name, f) => { f(); n++; };
const range = (name) => {
  let m = String(name).match(/(\d{1,2})\s*[-–]\s*(\d{1,2})\s*(?:מבוגרים|אנשים|סועדים|איש)/);
  if (m) return [+m[1], +m[2]];
  m = String(name).match(/עד\s*(\d{1,2})\s*(?:מבוגרים|אנשים|סועדים|איש)/);
  return m ? [1, +m[1]] : null;
};
t("the name's own diners and per_table agree", () => {
  let seen = 0;
  for (const i of items) {
    const r = range(i.site_name || i.name);
    if (!r || !i.per_table) continue;
    seen++;
    if (SITE_SAYS_TWO[i.id]) { assert.ok(i.per_table < r[0] || i.per_table > r[1], `${i.id} agrees now: take it off SITE_SAYS_TWO`); continue; }
    assert.ok(i.per_table >= r[0] && i.per_table <= r[1], `${i.id} "${i.name}": per_table ${i.per_table}, the name says ${r[0]}-${r[1]}`);
  }
  assert.ok(seen >= 3, "the check found the site's named tables");
});
t("a page's count is read at its low end, so a list never has too few tables", () => {
  for (const i of items) if (i.per_table_from === "page" && /^(\d{1,2})/.test(i.seats || "")) assert.equal(i.per_table, +i.seats.match(/^(\d{1,2})/)[1], i.id);
});
console.log(`${n} seats-and-name checks passed`);
