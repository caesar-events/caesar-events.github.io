#!/usr/bin/env node
// Catalog health report: which products have no price (or 0), no picture or one shared with another product,
// no size, no seats per table, or no category, and (with the live export) where the live table's words differ from the app.
// Read-only; it never fails the build (exit 0 unless it crashes).
// CI's "catalog-health" job writes the report to the run summary.
//
// Sources, merged by product id:
//   engine/catalog.json             the app's catalog (group = category, img, pictured, sizes)
//   engine/rules.json               per_table = seats per table
//   supabase/sql/*.sql              rows waiting in "insert into public.products" files (kind, price, sizes, image)
//   --products FILE  (optional)     a JSON export of the live products table (an array of rows). Not in the repo:
//                                   prices stay out of git. Without it, prices come only from the SQL files.
// Run: node tools/catalog-health.mjs [--products rows.json] [--json]
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(ROOT, p), "utf8");

// Groups where a size matters for the layout and the picture; tableware and cloths are counted per guest or table.
export const SIZED = new Set(["tables", "seating", "lounge", "bar", "service", "comfort", "buffet", "table", "chair", "extra"]);
const DIMS = ["width_m", "depth_m", "height_m", "diameter_m"];

// One SQL "values" list into rows of cells: 'text' (with '' inside), numbers, null, true/false.
export function sqlRows(sql) {
  const rows = [];
  const re = /insert\s+into\s+(?:public\.)?products\s*\(([^)]*)\)\s*values([\s\S]*?);/gi;
  for (let m; (m = re.exec(sql));) {
    const cols = m[1].split(",").map((s) => s.trim());
    const body = m[2];
    let i = 0, row = null, cell = "", inStr = false, quoted = false;
    const push = () => { const t = cell.trim(); row.push(quoted ? cell : t === "" || /^null$/i.test(t) ? null : /^(true|false)$/i.test(t) ? /^true$/i.test(t) : isNaN(+t) ? t : +t); cell = ""; quoted = false; };
    for (; i < body.length; i++) {
      const ch = body[i];
      if (inStr) {
        if (ch === "'" && body[i + 1] === "'") { cell += "'"; i++; }
        else if (ch === "'") inStr = false;
        else cell += ch;
      } else if (ch === "'") { inStr = true; quoted = true; cell = ""; }
      else if (ch === "(" && !row) { row = []; cell = ""; }
      else if (ch === "," && row) push();
      else if (ch === ")" && row) { push(); rows.push(Object.fromEntries(cols.map((c, k) => [c, row[k]]))); row = null; }
      else if (row && !quoted) cell += ch;
      if (/^on\s+conflict/i.test(body.slice(i)) && !row) break;
    }
  }
  return rows;
}

export function collect({ catalog, rules, sqlFiles, live }) {
  const by = new Map();
  const get = (id) => { if (!by.has(id)) by.set(id, { id, sources: [] }); return by.get(id); };
  for (const p of Object.values(catalog.items || {})) {
    const r = get(p.id);
    r.sources.push("app");
    Object.assign(r, { name: p.name, group: p.group, img: p.img, pictured: p.pictured, in_app: p.in_app });
    for (const d of DIMS) if (p[d] != null) r[d] = p[d];
  }
  for (const { file, rows } of sqlFiles) for (const s of rows) {
    if (!s.id) continue;
    const r = get(s.id);
    r.sources.push(file);
    r.name ??= s.name; r.kind ??= s.kind;
    if (s.price_ils !== undefined && r.price === undefined) { r.price = s.price_ils; r.price_from = file; }
    r.image_url ??= s.image_url || null;
    for (const d of DIMS) if (r[d] == null && s[d] != null) r[d] = s[d];
  }
  for (const s of live || []) {
    if (!s.id) continue;
    const r = get(s.id);
    r.sources.push("live");
    r.name ??= s.name; r.kind = s.kind ?? r.kind; r.live_name = s.name; r.live_description = s.description ?? null;
    r.price = s.price_ils ?? null; r.price_from = "live";  // the live table wins over a file
    if (s.image_url) r.image_url = s.image_url;
    for (const d of DIMS) if (r[d] == null && s[d] != null) r[d] = s[d];
  }
  const all = [...by.values()];
  const pic = (r) => r.img || r.image_url || "";
  const users = new Map();
  for (const r of all) if (pic(r)) users.set(pic(r), [...(users.get(pic(r)) || []), r.id]);
  const problems = { price: [], picture: [], size: [], seats: [], category: [], words: [] };
  let unchecked = 0;
  for (const r of all) {
    const name = r.name || r.id;
    // Without the live export, an item that is only in the live table has no price or size in the repo at all:
    // that says nothing about the item, so it is counted as not checked instead of listed.
    const known = live || r.sources.some((x) => x !== "app");
    if (!known) unchecked++;
    if (!known) { /* not checked */ }
    else if (r.price === undefined) problems.price.push({ id: r.id, name, why: "אין מחיר בשום מקור" });
    else if (r.price === null || !(r.price > 0)) problems.price.push({ id: r.id, name, why: `מחיר ${r.price ?? "ריק"} (${r.price_from === "live" ? "במערכת החיה" : r.price_from})` });
    const p = pic(r);
    if (!p) problems.picture.push({ id: r.id, name, why: "אין תמונה" });
    else {
      if (!/^https?:\/\//.test(p) && !existsSync(join(ROOT, p))) problems.picture.push({ id: r.id, name, why: `קובץ התמונה חסר: ${p}` });
      const others = (users.get(p) || []).filter((x) => x !== r.id);
      if (others.length) problems.picture.push({ id: r.id, name, why: `אותה תמונה כמו ${others.join(", ")}` });
      if (r.pictured === false && !others.length) problems.picture.push({ id: r.id, name, why: "יש קישור, אבל לא מוצג באפליקציה (pictured=false)" });
    }
    const cat = r.group || r.kind;
    if (!cat) problems.category.push({ id: r.id, name, why: "אין קטגוריה" });
    if (known && SIZED.has(cat) && !DIMS.some((d) => r[d] != null)) problems.size.push({ id: r.id, name, why: "אין מידות" });
    if ((r.group === "tables" || r.kind === "table") && !(rules.per_table || {})[r.id]) problems.seats.push({ id: r.id, name, why: "אין מספר מקומות לשולחן (per_table)" });
    // With ?live=1 the customer page shows the live table's name and description over its own, while the spec, the rep's
    // email and the rep page take engine/catalog.json's name. Where the two differ the customer and the rep read different words.
    if (r.sources.includes("app") && r.sources.includes("live")) {
      if (r.live_name && r.live_name !== r.name) problems.words.push({ id: r.id, name, why: `בטבלה החיה השם "${r.live_name}"` });
      const seats = (rules.per_table || {})[r.id], said = /(\d+)\s*סועדים/.exec(r.live_description || "");
      if (seats && said && +said[1] !== seats) problems.words.push({ id: r.id, name, why: `בתיאור בטבלה החיה ${said[1]} סועדים, והמנוע סופר ${seats}` });
    }
  }
  return { count: all.length, live: !!live, unchecked, problems };
}

const TITLES = { price: "מחיר 0 או חסר", picture: "תמונה חסרה או משותפת", size: "מידות חסרות", seats: "מקומות לשולחן חסרים", category: "קטגוריה חסרה", words: "הטבלה החיה כותבת אחרת מהאפליקציה" };
export function markdown(res) {
  const out = [`# בריאות הקטלוג`, ``, `${res.count} מוצרים נבדקו. ${res.live ? "המחירים והמידות מהמערכת החיה ומקובצי ה-SQL." : `בלי ייצוא של המערכת החיה: ${res.unchecked} מוצרים שנמצאים רק בה לא נבדקו למחיר ולמידות.`}`, ``];
  for (const [k, list] of Object.entries(res.problems)) out.push(`- ${TITLES[k]}: ${list.length}`);
  for (const [k, list] of Object.entries(res.problems)) {
    if (!list.length) continue;
    out.push(``, `## ${TITLES[k]} (${list.length})`, ``, `| מזהה | שם | מה חסר |`, `|---|---|---|`);
    for (const x of list) out.push(`| ${x.id} | ${String(x.name).replace(/\|/g, "/")} | ${x.why.replace(/\|/g, "/")} |`);
  }
  return out.join("\n") + "\n";
}

export function load(livePath) {
  const sqlDir = "supabase/sql";
  const sqlFiles = readdirSync(join(ROOT, sqlDir)).filter((f) => f.endsWith(".sql")).sort()
    .map((f) => ({ file: `${sqlDir}/${f}`, rows: sqlRows(read(`${sqlDir}/${f}`)) })).filter((x) => x.rows.length);
  const live = livePath ? JSON.parse(readFileSync(livePath, "utf8")) : null;
  return { catalog: JSON.parse(read("engine/catalog.json")), rules: JSON.parse(read("engine/rules.json")), sqlFiles, live };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const a = process.argv.slice(2), i = a.indexOf("--products");
  const res = collect(load(i >= 0 ? a[i + 1] : null));
  process.stdout.write(a.includes("--json") ? JSON.stringify(res, null, 2) + "\n" : markdown(res));
}
