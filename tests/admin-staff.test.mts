// The staff code's back office (coordinator 29.12: walk it as staff, not manager): no costs anywhere (the page, the files, the
// server's answers), no deleting a customer, no old-pictures sweep. The server decides; the page only hides what it refuses.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { allowed, staffStats } from "../supabase/functions/admin/roles.ts";
import { FILE_HEAD, SPEC_HEAD, SUM_HEAD, summaryRows } from "../supabase/functions/admin/leads.ts";
const R = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
let n = 0; const t = (name: string, f: () => void) => { try { f(); n++; } catch (e) { console.log("FAIL " + name); throw e; } };
const idx = R("supabase/functions/admin/index.ts"), page = R("admin.html");
const acts = [...new Set([...idx.matchAll(/b\.action === "([a-z_]+)"/g)].map((m) => m[1]))].sort();
// the manager's alone; any new action is the manager's until it is added to STAFF_ACTIONS on purpose (roles.ts)
const MANAGER = ["catalog_reset", "costs", "costs_days", "customer_forget", "customers_expire", "health_report", "lead_limits_set", "pictures_sweep", "product_delete", "products_import"];
t("the server refuses the staff code every money, delete and sweep action", () => {
  assert.deepEqual(acts.filter((a) => !allowed("staff", a)), MANAGER);
  for (const a of acts) assert.ok(allowed("manager", a), a);
  assert.ok(idx.includes('if (!allowed(role, String(b.action))) return json({ error: "manager" }, 403);'), "the check runs on every call");
  assert.ok(/role === "staff" && b\.action === "catalog_undo" && b\.kind !== "item"/.test(idx), "staff undo one item only");
  assert.ok(/if \(all && role !== "manager"\) return json\(\{ error: "manager" \}, 403\)/.test(idx), "the whole year's file is the manager's");
});
t("the overview the staff get has no money in it", () => {
  const st = staffStats({ orders: 8, revenue: 9000, by_day: [{ d: "2026-12-29", n: 2, total_ils: 50 }], top: [{ id: "x", n: 1, price: 3 }], cost: { usd: 1 } });
  assert.deepEqual(st, { orders: 8, by_day: [{ d: "2026-12-29", n: 2 }], top: [{ id: "x", n: 1 }] });
  assert.ok(idx.includes("stats: manager ? st : staffStats(st)") || /staffStats\(st\)/.test(idx));
});
t("the files have no cost or price column, the summary neither", () => {
  for (const h of [...FILE_HEAD, ...SPEC_HEAD, ...SUM_HEAD]) assert.ok(!/מחיר|עלות|₪|ש"ח|cost|price/i.test(h), h);
  const s = summaryRows([], "2026-12-01", "2026-12-29").map((r) => String(r[0]));
  assert.ok(!s.some((x) => /מחיר|עלות|₪|הכנסה/.test(x)), s.join("|"));
});
t("the page hides from the staff code what the server refuses: costs, overview, delete, sweep, import, catalog reset", () => {
  assert.match(page, /\[data-role=staff\] \[data-mgr\]\{display:none!important\}/);
  assert.match(page, /onclick="show\('costs',this\)"[^>]*data-costs hidden/);
  assert.match(page, /onclick="show\('stats',this\)" data-mgr/);
  for (const k of ["הלקוח ביקש למחוק את הפרטים שלו", "תמונות ישנות באחסון", "עדכון תמונות ושמות מקובץ"]) {
    const i = page.indexOf("<summary>" + k) > 0 ? page.indexOf("<summary>" + k) : page.indexOf(">" + k); assert.ok(i > 0, k); assert.ok(/data-mgr/.test(page.slice(Math.max(0, i - 260), i)), k + " carries data-mgr");
  }
  assert.ok(/<details class="stools" data-mgr>[\s\S]*?catTool\(this,'itemsReset'\)/.test(R("admin.html")), "the catalog's manager tools, in נתונים' closed manager row (29.12)");
  assert.match(page, /function show\(id,btn\)\{if\(\(id==='costs'\|\|id==='stats'\)&&ROLE!=='manager'\)return;/);
  // the page's source carries the code that draws costs, never a figure: the figures come only from the server, to the manager
  assert.ok(!/\b\d+(\.\d+)?\s*₪/.test(page.replace(/<script[\s\S]*?<\/script>/g, "")), "no amount in the page's own markup");
});
t("the preview walks as staff too (?demo&staff), with the same refusals", () => {
  const d = R("admin/demo.js"), m = d.match(/const MANAGER_ONLY = new Set\((\[[^\]]*\])\)/);
  assert.ok(m); assert.deepEqual(JSON.parse(m![1]).sort(), MANAGER);
});
console.log(`admin staff: ${n} checks passed`);
