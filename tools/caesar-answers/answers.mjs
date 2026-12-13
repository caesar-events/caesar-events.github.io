#!/usr/bin/env node
// Load Caesar's answers to the price questions (ceo-questions 10, 23 and 24) in minutes, and run nothing live.
//
// In:  the filled price file (price-request-52.csv from the project files, saved from Excel as CSV), or a table pasted
//      from Excel (tab-separated), or "-" for stdin. Columns are found by their header: מוצר (or מזהה / id), מחיר,
//      and optionally יחידה and הערה. The group column is ignored.
//      Two extra rows may be added for question 24: "סט כיבוד קל" and "סט בלי אוכל" (price per guest).
// Checks: every row names a known product (by name or id), at most once; the price is a whole, non-negative number of
//      shekels; the unit, if given, is per unit for one event (question 23). Errors stop it; warnings are listed.
// Out (into --out DIR, default /tmp/caesar-answers):
//      diff.md               plain-Hebrew list of what changes, for Noam to read
//      products-prices.sql   the live products update with its rollback, FOR APPROVAL. Written only with --products
//                            (a fresh read-only export of the live table: select * from public.products), because the
//                            rollback needs today's live prices.
//      rules.json            only when the question-24 rows are filled: engine/rules.json with "set_price". With
//                            --write it goes straight to engine/rules.json (a repo change, reviewed like any PR).
// Prices are not kept in catalog.json: the app and the rep page read them from the live products table
// (catalog-health.mjs says the same), so the 52 prices only go through the SQL.
// Run: node tools/caesar-answers/answers.mjs filled.csv --products live-products.json [--out DIR] [--write] [--json]
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sqlRows } from "../catalog-health.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p) => readFileSync(join(ROOT, p), "utf8");

// Question 24: the two tableware sets that have no product row of their own. Key = rules.json tableware_set value.
export const SETS = { light: ["סט כיבוד קל", "סט כלים לכיבוד קל"], none: ["סט בלי אוכל", "כוסות ומפיות", "סט לאירוע בלי אוכל"] };
// Units that mean "one unit, one event" (question 23). Anything else (לזוג, ליום, לחבילה, ל-10) needs a person to look.
const UNIT_OK = /^(?:ל?יחידה|ל?אירוע|ל?יחידה ל?אירוע|ל?יחידה אחת|ל?סועד|ל?אורח|ל?סט)$/;

// One CSV or TSV text into rows of cells. Handles the Excel BOM, quoted cells with commas, "" inside quotes and CRLF.
export function parseTable(text) {
  text = String(text).replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  const first = text.split("\n", 1)[0];
  const sep = first.includes("\t") ? "\t" : ",";
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"' && cell === "") q = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

// The same name written two ways: Hebrew geresh and gershayim or plain quotes, extra spaces, the "מ'" in sizes.
export const norm = (s) => String(s ?? "").replace(/[״“”]/g, '"').replace(/[׳‘’`]/g, "'").replace(/\s+/g, " ").trim();

// "1,200 ₪" → 1200; "" → null (no answer); words → NaN
export function parsePrice(s) {
  const t = String(s ?? "").replace(/[₪\s]/g, "").replace(/ש"ח|ש״ח|שח/g, "");
  if (t === "") return null;
  if (!/^-?\d{1,3}(?:,\d{3})*(?:\.\d+)?$|^-?\d+(?:\.\d+)?$/.test(t)) return NaN;
  return Number(t.replace(/,/g, ""));
}

const COLS = { name: /^(?:מוצר|שם|שם המוצר|פריט)$/, id: /^(?:מזהה|id|קוד)$/i, price: /מחיר/, unit: /^(?:יחידה|יחידת מחיר|ליחידה של)$/, note: /^(?:הערה|הערות)$/ };

export function check(table, { catalog, live = null, catalogSql = [] }) {
  const errors = [], warnings = [], changes = [], sets = {}, unanswered = [];
  const [head, ...body] = table;
  if (!head) return { errors: ["הקובץ ריק."], warnings, changes, sets, unanswered };
  const col = {}; head.forEach((h, i) => { for (const [k, re] of Object.entries(COLS)) if (col[k] === undefined && re.test(norm(h))) col[k] = i; });
  if (col.price === undefined) errors.push('לא נמצאה עמודת מחיר (כותרת עם המילה "מחיר").');
  if (col.name === undefined && col.id === undefined) errors.push('לא נמצאה עמודת מוצר (כותרת "מוצר" או "מזהה").');
  if (errors.length) return { errors, warnings, changes, sets, unanswered };
  const items = catalog.items || catalog;
  const byName = new Map();
  for (const p of Object.values(items)) { const k = norm(p.name); byName.set(k, [...(byName.get(k) || []), p.id]); }
  const liveBy = live ? new Map(live.map((r) => [r.id, r])) : null;
  const sqlBy = new Map(catalogSql.map((r) => [r.id, r]));
  const seen = new Map();
  body.forEach((r, i) => {
    const line = i + 2, name = norm(r[col.name]), idc = norm(r[col.id]), note = norm(r[col.note]), unit = norm(r[col.unit]);
    const where = `שורה ${line}${name ? ` (${name})` : idc ? ` (${idc})` : ""}`;
    const price = parsePrice(r[col.price]);
    const set = Object.keys(SETS).find((k) => SETS[k].some((n) => norm(n) === name) || idc === `set:${k}`);
    let id = null;
    if (!set) {
      if (idc) { if (items[idc]) id = idc; else { errors.push(`${where}: אין מוצר עם המזהה "${idc}".`); return; } }
      else if (name) {
        const ids = byName.get(name) || [];
        if (ids.length === 1) id = ids[0];
        else if (ids.length > 1) { errors.push(`${where}: יש ${ids.length} מוצרים בשם הזה (${ids.join(", ")}). כתבו את המזהה בעמודה "מזהה".`); return; }
        else { const near = nearest(name, [...byName.keys()]); errors.push(`${where}: אין מוצר בשם הזה בקטלוג${near ? `. אולי "${near}"?` : "."}`); return; }
      } else { errors.push(`${where}: אין שם מוצר ואין מזהה.`); return; }
      if (idc && name && !(byName.get(name) || []).includes(idc)) warnings.push(`${where}: השם והמזהה לא תואמים. נלקח המזהה ${idc} (${items[idc].name}).`);
    }
    const key = set ? `set:${set}` : id;
    if (seen.has(key)) { errors.push(`${where}: המוצר כבר מופיע בשורה ${seen.get(key)}. כל מוצר פעם אחת.`); return; }
    seen.set(key, line);
    if (note) warnings.push(`${where}: הערה מקיסר: "${note}". כדאי שמישהו יקרא לפני שמאשרים.`);
    if (price === null) { unanswered.push(set ? SETS[set][0] : items[id].name); return; }
    if (Number.isNaN(price)) { warnings.push(`${where}: במקום מחיר כתוב "${norm(r[col.price])}". המוצר נשאר בלי מחיר, והנציג נותן מחיר.`); unanswered.push(set ? SETS[set][0] : items[id].name); return; }
    if (price < 0) { errors.push(`${where}: מחיר שלילי (${price}).`); return; }
    if (!Number.isInteger(price)) { errors.push(`${where}: המחיר ${price} לא בשקלים שלמים. במערכת המחיר נשמר בשקלים שלמים, אז צריך לברר עם קיסר.`); return; }
    if (unit && !UNIT_OK.test(unit)) { errors.push(`${where}: המחיר הוא "${unit}". צריך מחיר ליחידה אחת לאירוע אחד (שאלה 23).`); return; }
    if (price === 0) warnings.push(`${where}: המחיר 0. במערכת 0 פירושו "אין מחיר", והנציג נותן מחיר.`);
    if (price > 20000) warnings.push(`${where}: ${price} ₪ ליחידה זה הרבה. כדאי לוודא שזה לא מחיר לכמה יחידות.`);
    if (set) { sets[set] = price; return; }
    const lv = liveBy ? liveBy.get(id) : null, sq = sqlBy.get(id);
    // the live price goes into the SQL as a number, so the export must give a whole number (the column is integer not null)
    const before = lv ? lv.price_ils : sq ? (sq.price_ils ?? 0) : 0;
    if (!Number.isInteger(before)) { errors.push(`${where}: בקובץ הטבלה החיה המחיר של ${items[id].name} הוא "${before}" ולא מספר שלם. כדאי לייצא את הטבלה שוב.`); return; }
    changes.push({ id, name: items[id].name, before, after: price, inLive: liveBy ? !!lv : null, row: lv ? null : sq || null });
  });
  if (liveBy) for (const c of changes) if (!c.inLive && !c.row) errors.push(`${c.name} (${c.id}): המוצר לא נמצא בטבלה החיה וגם לא ב-supabase/sql, אז אין ממה ליצור לו שורה.`);
  return { errors, warnings, changes, sets, unanswered };
}

// the closest catalog name by letter pairs (Dice), so "כיסא קיסר שחור" suggests "כיסא קיסר"
function nearest(name, names) {
  const pairs = (x) => { const o = []; for (let i = 0; i < x.length - 1; i++) o.push(x.slice(i, i + 2)); return o; };
  const a = pairs(name); let best = null, score = 0;
  for (const n of names) {
    const b = pairs(n), left = [...b]; let hit = 0;
    for (const p of a) { const k = left.indexOf(p); if (k >= 0) { hit++; left.splice(k, 1); } }
    const s = (2 * hit) / (a.length + b.length || 1);
    if (s > score) { score = s; best = n; }
  }
  return score >= 0.6 ? best : null;
}

const sq = (v) => v === null || v === undefined ? "null" : typeof v === "number" ? String(v) : typeof v === "boolean" ? String(v) : `'${String(v).replace(/'/g, "''")}'`;
const INSERT_COLS = ["id", "kind", "name", "price_ils", "width_m", "depth_m", "height_m", "image_url", "source_url", "active", "sort"];

// The live update and its rollback. Rows already in the live table get a price update; rows that are not there yet are
// inserted from supabase/sql (switched off, as there) with the new price, and the rollback deletes only those new rows.
export function buildSql(res, { date = new Date().toISOString().slice(0, 10) } = {}) {
  const upd = res.changes.filter((c) => c.inLive && c.before !== c.after), add = res.changes.filter((c) => !c.inLive);
  const all = [...upd, ...add];
  if (!all.length) return null;
  const guard = (pairs, what) => `do $$ declare n int; begin select count(*) into n from public.products where (id, price_ils) in (values ${pairs.map((c) => `(${sq(c.id)}, ${c[what]})`).join(", ")}); if n <> ${pairs.length} then raise exception 'expected ${pairs.length} rows, got %', n; end if; end $$;`;
  const apply = ["begin;"];
  for (const c of upd) apply.push(`update public.products set price_ils=${c.after}, updated_at=now() where id=${sq(c.id)} and price_ils is not distinct from ${c.before};`);
  if (add.length) {
    apply.push(`-- ${add.length} products not in the live table yet: added switched off (active=false), as in supabase/sql`);
    apply.push(`insert into public.products (${INSERT_COLS.join(", ")}) values`);
    apply.push(add.map((c) => `(${INSERT_COLS.map((k) => k === "price_ils" ? c.after : sq(c.row[k])).join(",")})`).join(",\n") + "\non conflict (id) do nothing;");
  }
  apply.push(`-- every row must now hold its new price; otherwise the whole thing rolls back`, guard(all, "after"), "commit;");
  const back = ["begin;"];
  for (const c of upd) back.push(`update public.products set price_ils=${c.before}, updated_at=now() where id=${sq(c.id)} and price_ils=${c.after};`);
  if (add.length) back.push(`-- removes only the rows the apply step added, and only while they still hold the loaded price`,
    `delete from public.products where active=false and (id, price_ils) in (values ${add.map((c) => `(${sq(c.id)}, ${c.after})`).join(", ")});`);
  back.push("commit;");
  return [
    `# Live products table: Caesar's prices (FOR APPROVAL, NOT APPLIED)`, ``,
    `Written by tools/caesar-answers/answers.mjs on ${date}. Nothing below has been run.`, ``,
    `## What it changes`,
    `- Project kizbawgcjjyhyvwvudgg, table \`public.products\`: ${upd.length} price updates, ${add.length} new rows (switched off).`,
    `- Same price as today: ${res.changes.length - all.length}. Not answered yet: ${res.unanswered.length}.`,
    `- Run it with Noam's yes, in the same step as the go-live merge or after it. The rep page and the app (?live=1) show these prices.`, ``,
    `## Apply`, "```sql", ...apply, "```", ``, `## Rollback`, "```sql", ...back, "```", ``,
  ].join("\n");
}

const ils = (n) => n > 0 ? `${n.toLocaleString("en-US")} ₪` : "אין מחיר";
export function renderDiff(res) {
  const out = [`# תשובות קיסר על המחירים: מה משתנה`, ``];
  if (res.errors.length) out.push(`## יש ${res.errors.length} בעיות, ולכן לא נכתב כלום`, ``, ...res.errors.map((e) => `- ${e}`), ``);
  const ch = res.changes.filter((c) => c.before !== c.after), same = res.changes.length - ch.length;
  out.push(`- מחיר חדש או שונה: ${ch.length}`, `- אותו מחיר כמו היום: ${same}`, `- עוד בלי תשובה: ${res.unanswered.length}`);
  if (res.changes.some((c) => c.inLive === null)) out.push(`- בלי ייצוא של הטבלה החיה: המחיר "לפני" נלקח מקבצי ה-SQL במאגר, ולא נכתב SQL.`);
  if (ch.length) out.push(``, `## מחירים`, ``, ...ch.map((c) => `- ${c.name}: ${ils(c.before)} ← ${ils(c.after)} ליחידה לאירוע${c.inLive === false ? " (שורה חדשה, כבויה עד שמדליקים)" : ""}`));
  if (Object.keys(res.sets).length) out.push(``, `## סטים של כלים (שאלה 24)`, ``, ...Object.entries(res.sets).map(([k, v]) => `- ${SETS[k][0]}: ${ils(v)} לסועד, במקום חלק יחסי מהסט המלא`));
  if (res.warnings.length) out.push(``, `## לבדוק בעין`, ``, ...res.warnings.map((w) => `- ${w}`));
  if (res.unanswered.length) out.push(``, `## עוד בלי מחיר (הנציג נותן מחיר)`, ``, res.unanswered.join(", "));
  return out.join("\n") + "\n";
}

// rules.json text with the question-24 set prices, or null when they were not answered. Edits only the "set_price"
// line (added after "tableware_none" the first time), so the rest of the file stays byte for byte as it was.
export function rulesWithSets(text, sets) {
  if (!Object.keys(sets).length) return null;
  const now = JSON.parse(text).set_price || {};
  const line = `"set_price": ${JSON.stringify({ ...now, ...sets })}`;
  if (/"set_price":\s*\{[^}]*\}/.test(text)) return text.replace(/"set_price":\s*\{[^}]*\}/, line);
  const m = /"tableware_none":\s*\{[^}]*\}/.exec(text);
  if (!m) throw new Error('rules.json: no "tableware_none" to put "set_price" after');
  const out = text.slice(0, m.index + m[0].length) + ",\n  " + line + text.slice(m.index + m[0].length);
  JSON.parse(out);
  return out;
}

export function loadRepo() {
  const catalogSql = readdirSync(join(ROOT, "supabase/sql")).filter((f) => f.endsWith(".sql")).flatMap((f) => sqlRows(read(`supabase/sql/${f}`)));
  return { catalog: JSON.parse(read("engine/catalog.json")), rulesText: read("engine/rules.json"), catalogSql };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const a = process.argv.slice(2), opt = (k) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : null; };
  const file = a.find((x, i) => !x.startsWith("--") && !["--products", "--out"].includes(a[i - 1]));
  if (!file) { console.error("usage: node tools/caesar-answers/answers.mjs filled.csv [--products live.json] [--out DIR] [--write] [--json]"); process.exit(2); }
  const repo = loadRepo(), live = opt("--products") ? JSON.parse(readFileSync(opt("--products"), "utf8")) : null;
  const res = check(parseTable(readFileSync(file === "-" ? 0 : file, "utf8")), { ...repo, live });
  const out = opt("--out") || "/tmp/caesar-answers";
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "diff.md"), renderDiff(res));
  const wrote = [join(out, "diff.md")];
  if (!res.errors.length) {
    const sql = live ? buildSql(res) : null;
    if (sql) { writeFileSync(join(out, "products-prices.sql"), sql); wrote.push(join(out, "products-prices.sql")); }
    const rules = rulesWithSets(repo.rulesText, res.sets);
    if (rules) { const p = a.includes("--write") ? join(ROOT, "engine/rules.json") : join(out, "rules.json"); writeFileSync(p, rules); wrote.push(p); }
  }
  if (a.includes("--json")) process.stdout.write(JSON.stringify({ ...res, wrote }, null, 2) + "\n");
  else { process.stdout.write(renderDiff(res)); console.error(`\nwrote: ${wrote.join(", ")}${live ? "" : "\n(no --products: no SQL written; the rollback needs a fresh export of the live table)"}`); }
  process.exit(res.errors.length ? 1 : 0);
}
