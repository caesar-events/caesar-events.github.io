// Two back office codes (Noam 29.12): the manager's (ADMIN_CODE) opens everything, the staff's (STAFF_CODE) never the costs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { allowed, roleOf, STAFF_ACTIONS, staffStats } from "../supabase/functions/admin/roles.ts";
let n = 0; const t = async (name: string, f: () => unknown) => { await f(); n++; };
const digest = async (s: string) => createHash("sha256").update(s).digest("hex");
const M = "manager-code-123", S = "staff-code-4567-abcdefghijk";
await t("each code gets its own role, a wrong one none", async () => {
  assert.equal(await roleOf(M, M, S, digest), "manager");
  assert.equal(await roleOf(S, M, S, digest), "staff");
  assert.equal(await roleOf("nope-nope-nope", M, S, digest), null);
  assert.equal(await roleOf("", M, "", digest), null);
});
await t("no staff code set: only the manager code works, and nothing breaks", async () => {
  assert.equal(await roleOf(M, M, "", digest), "manager");
  assert.equal(await roleOf("", M, "", digest), null);
});
await t("a short staff code, or one equal to the manager's, never opens as staff", async () => {
  assert.equal(await roleOf("short", M, "short", digest), null);
  assert.equal(await roleOf("staff-code-23-character", M, "staff-code-23-character", digest), null); // 23: too short
  assert.equal(await roleOf(M, M, M, digest), "manager");
});
await t("staff: an allow-list; the money, erasing, the sweep, the import, a real delete and restoring a save are the manager's", () => {
  for (const a of ["costs", "costs_days", "customer_forget", "customers_expire", "pictures_sweep", "products_import", "health_report", "product_delete", "catalog_reset", "something_new"]) assert.ok(!allowed("staff", a) && allowed("manager", a), a);
  for (const a of ["orders", "orders_new", "order_status", "order_track", "stats", "products", "products_template", "product_create", "product_update", "catalog_list", "catalog_save", "catalog_undo", "catalog_photo"]) assert.ok(allowed("staff", a), a);
  assert.equal(STAFF_ACTIONS.size, 19); for (const a of ["leads", "leads_set", "lead_act", "lead_log", "leads_xlsx", "lead_xlsx"]) assert.ok(allowed("staff", a), a);
});
await t("a staff stats answer has no order total in it", () => {
  const st = staffStats({ days: 7, orders: 3, revenue: 4200, realistic: 2, by_day: [{ d: "2026-12-29", n: 2, t: 3000 }], top: [{ id: "x", n: 1 }], funnel: { open: 9 } });
  assert.deepEqual(st, { days: 7, orders: 3, realistic: 2, by_day: [{ d: "2026-12-29", n: 2 }], top: [{ id: "x", n: 1 }], funnel: { open: 9 } });
});
const srv = readFileSync(new URL("../supabase/functions/admin/index.ts", import.meta.url), "utf8");
await t("the server refuses manager-only actions to the staff code before any action runs", () => {
  const gate = srv.indexOf('if (!allowed(role, String(b.action))) return json({ error: "manager" }, 403);');
  assert.ok(gate > 0);
  for (const m of srv.matchAll(/b\.action === "([a-z_]+)"/g)) assert.ok(m.index! > gate, m[1]);
  assert.ok(srv.includes('if (role === "staff" && b.action === "catalog_undo" && b.kind !== "item")'));
  assert.ok(srv.includes('stats: role === "manager" ? st : staffStats(st)') && srv.includes("staff_code: !staffCode ||"));
});
const page = readFileSync(new URL("../admin.html", import.meta.url), "utf8");
await t("the page hides the costs tab and the manager-only parts from staff", () => {
  assert.ok(page.includes("roleIs(d.role)") && page.includes("[data-role=staff] [data-mgr]{display:none!important}"));
  for (const k of ['<details class="fg" data-mgr><summary>הלקוח ביקש למחוק את הפרט', '<details class="card fg" data-mgr><summary>מחיקת לקוח', '<details class="card sw" data-mgr>', '<div class="card" id="imp" data-mgr>']) assert.ok(page.includes(k), k);
  assert.ok(page.match(/data-mgr/g)!.length >= 5);
});
console.log(`admin roles: ${n} checks passed`);
