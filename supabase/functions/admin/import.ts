// Price and picture updates from a file (CSV, as Excel or Google Sheets save it), for Caesar's staff with no developer.
// The back office sends the file's text; the server reads it here, checks every row against the catalog, and first
// answers with a dry run: what would change, what stays the same, and which rows have a problem. Only a second call,
// with the same file and dry_run false, writes, and only when no row has a problem.
// Columns (Hebrew or English headings, any order; only the id and one more column are needed):
//   מזהה / id          the product's id, as in the back office's template file
//   מחיר / price       in whole shekels, before VAT; "₪1,200" reads; "1200.50" reads but is a problem row (part shekels); empty = leave as it is
//   תמונה / image      an https address of the picture on caesarevents.com or in the app's own picture store; empty = leave
//   שם / name          optional; 2 to 80 characters; empty = leave

export const IMPORT_MAX_ROWS = 500;
export const IMPORT_MAX_CHARS = 200_000;
export const PRICE_MAX = 100_000;

export type Product = { id: string; name: string; price_ils: number | null; image_url: string | null };
export type Change = { id: string; name: string; field: "price_ils" | "image_url" | "name"; from: unknown; to: unknown };
export type Problem = { line: number; id: string; reason: string };
export type Plan = { changes: Change[]; problems: Problem[]; unchanged: number; rows: number; updates: Record<string, Record<string, unknown>> };

const HEAD: Record<string, "id" | "price" | "image" | "name"> = {
  "id": "id", "מזהה": "id", "מזהה מוצר": "id", "product_id": "id",
  "price": "price", "price_ils": "price", "מחיר": "price", "מחיר בש\"ח": "price", "מחיר בשח": "price",
  "image": "image", "image_url": "image", "picture": "image", "תמונה": "image", "קישור לתמונה": "image",
  "name": "name", "שם": "name", "שם מוצר": "name",
};

// One CSV text into rows of cells. Handles quotes ("a, b" and "" inside quotes), CRLF, a leading BOM,
// and a file saved with ; or tab between cells (Excel in some languages).
export function parseCsv(text: string): string[][] {
  const s = String(text || "").replace(/^﻿/, "");
  const first = s.split(/\r?\n/, 1)[0] || "";
  const count = (c: string) => first.split(c).length - 1;
  const sep = [",", ";", "\t"].sort((a, b) => count(b) - count(a))[0];
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c;
    } else if (c === '"' && cell === "") q = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ""));
}

// A price as people type it: "₪1,200", "1200", "1,200.50", "120 ש"ח". Returns null for empty, NaN for unreadable.
export function readPrice(v: string): number | null {
  const s = String(v || "").replace(/[₪\s]|ש"ח|שח|ILS|NIS/gi, "").replace(/,(?=\d{3}(\D|$))/g, "");
  if (!s) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return NaN;
  return Math.round(Number(s) * 100) / 100;
}

// Where a picture may come from: Caesar's own site or the app's own picture store.
export function pictureOk(url: string, storeHost: string): boolean {
  let u: URL;
  try { u = new URL(url); } catch { return false; }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return false;
  if (u.hostname === "caesarevents.com" || u.hostname === "www.caesarevents.com") return true;
  return !!storeHost && u.hostname === storeHost && u.pathname.startsWith("/storage/v1/object/public/products/");
}

// The dry run: every row checked, nothing written.
export function planImport(text: string, products: Product[], storeHost: string): Plan | { error: string } {
  if (typeof text !== "string" || !text.trim()) return { error: "empty" };
  if (text.length > IMPORT_MAX_CHARS) return { error: "too big" };
  const rows = parseCsv(text);
  if (rows.length < 2) return { error: "empty" };
  const cols = rows[0].map((h) => HEAD[h.trim().toLowerCase().replace(/\s+/g, " ")] || null);
  if (!cols.includes("id")) return { error: "no id column" };
  if (!cols.some((c) => c && c !== "id")) return { error: "no columns" };
  if (rows.length - 1 > IMPORT_MAX_ROWS) return { error: "too many rows" };
  const byId = new Map(products.map((p) => [p.id, p]));
  const plan: Plan = { changes: [], problems: [], unchanged: 0, rows: rows.length - 1, updates: {} };
  const seen = new Set<string>();
  rows.slice(1).forEach((r, k) => {
    const line = k + 2, cell = (c: string) => { const i = cols.indexOf(c as never); return i < 0 ? "" : String(r[i] ?? "").trim(); };
    const id = cell("id");
    const bad = (reason: string) => plan.problems.push({ line, id, reason });
    if (!id) return bad("חסר מזהה מוצר");
    const p = byId.get(id);
    if (!p) return bad("אין מוצר עם המזהה הזה בקטלוג");
    if (seen.has(id)) return bad("המוצר מופיע בקובץ יותר מפעם אחת");
    seen.add(id);
    const set: Record<string, unknown> = {}, mine: Change[] = [];
    const price = readPrice(cell("price"));
    if (Number.isNaN(price)) return bad(`המחיר "${cell("price").slice(0, 20)}" לא נקרא. כתבו מספר, למשל 120 או 1,200`);
    if (price !== null) {
      if (price < 0 || price > PRICE_MAX) return bad(`המחיר צריך להיות בין 0 ל-${PRICE_MAX.toLocaleString("he-IL")} ש"ח`);
      // whole shekels only, as the live column (products.price_ils integer) and the back office box; never rounded quietly
      if (!Number.isInteger(price)) return bad(`המחיר ${price} כולל אגורות. המחירים נשמרים בשקלים שלמים, אז כתבו מספר שלם, למשל ${Math.floor(price)} או ${Math.ceil(price)}`);
      if (Number(p.price_ils || 0) !== price) { set.price_ils = price; mine.push({ id, name: p.name, field: "price_ils", from: p.price_ils ?? 0, to: price }); }
    }
    const img = cell("image");
    if (img) {
      if (!pictureOk(img, storeHost)) return bad("כתובת התמונה צריכה להתחיל ב-https ולהיות באתר של קיסר או במאגר התמונות של האפליקציה");
      if (p.image_url !== img) { set.image_url = img; mine.push({ id, name: p.name, field: "image_url", from: p.image_url || "", to: img }); }
    }
    const name = cell("name").replace(/^'(?=[=+\-@])/, "");
    if (name) {
      if (name.length < 2 || name.length > 80) return bad("שם מוצר צריך להיות בין 2 ל-80 תווים");
      if (p.name !== name) { set.name = name; set.short_name = name.split(" ").slice(0, 2).join(" "); mine.push({ id, name: p.name, field: "name", from: p.name, to: name }); }
    }
    if (!mine.length) { plan.unchanged++; return; }
    plan.changes.push(...mine);
    plan.updates[id] = set;
  });
  return plan;
}

// The template file: today's catalog, one row per product, ready to fill in Excel.
// A text cell that starts with = + - @ (or a tab or CR) would run as a formula when Excel opens the file, so it gets a leading ';
// planImport drops that ' again when the file comes back.
const FORMULA = /^[=+\-@\t\r]/;
export function templateCsv(products: Product[]): string {
  const q = (v: unknown) => { let s = v == null ? "" : String(v); if (typeof v === "string" && FORMULA.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return "﻿" + ["מזהה,שם,מחיר,תמונה", ...products.map((p) => [p.id, p.name, p.price_ils ?? 0, p.image_url || ""].map(q).join(","))].join("\r\n") + "\r\n";
}
