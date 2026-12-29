// Two back office codes (Noam 29.12): the manager's (ADMIN_CODE) opens everything, the staff's (STAFF_CODE) never the costs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { MANAGER_ONLY, roleOf } from "../supabase/functions/admin/roles.ts";
let n = 0; const t = async (name: string, f: () => unknown) => { await f(); n++; };
const digest = async (s: string) => createHash("sha256").update(s).digest("hex");
const M = "manager-code-123", S = "staff-code-4567";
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
  assert.equal(await roleOf(M, M, M, digest), "manager");
});
await t("the money, erasing customers, the sweep, the file import and the monitor are manager-only", () => {
  for (const a of ["costs", "costs_days", "customer_forget", "customers_expire", "pictures_sweep", "products_import", "health_report"]) assert.ok(MANAGER_ONLY.has(a), a);
  for (const a of ["orders", "order_status", "products", "product_update", "product_create", "stats"]) assert.ok(!MANAGER_ONLY.has(a), a);
});
const srv = readFileSync(new URL("../supabase/functions/admin/index.ts", import.meta.url), "utf8");
await t("the server refuses manager-only actions to the staff code before any action runs", () => {
  const gate = srv.indexOf('if (role !== "manager" && MANAGER_ONLY.has(String(b.action))) return json({ error: "manager" }, 403);');
  assert.ok(gate > 0);
  for (const a of MANAGER_ONLY) { const at = srv.indexOf(`b.action === "${a}"`); assert.ok(at < 0 || at > gate, a); }
  assert.ok(srv.includes('Deno.env.get("STAFF_CODE")') && srv.includes("json({ ok: true, role, stats:"));
});
const page = readFileSync(new URL("../admin.html", import.meta.url), "utf8");
await t("the page hides the costs tab and the manager-only parts from staff", () => {
  assert.ok(page.includes("roleIs(d.role)") && page.includes("[data-role=staff] [data-mgr]{display:none!important}"));
  for (const k of ['<details class="fg" data-mgr><summary>הלקוח ביקש למחוק את הפרט', '<details class="card fg" data-mgr><summary>מחיקת לקוח', '<details class="card sw" data-mgr>', '<div class="card" id="imp" data-mgr>']) assert.ok(page.includes(k), k);
  assert.ok(page.match(/data-mgr/g)!.length >= 5);
});
console.log(`admin roles: ${n} checks passed`);
