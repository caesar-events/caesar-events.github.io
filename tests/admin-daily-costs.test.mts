// The back office's daily cost (costs.ts): Israel days, priced calls, exact prices when kept, chat apart.
import assert from "node:assert/strict";
import { CHAT_USD, costsModeOf, dailyCosts, ilDay, PRICE_USD, USD_ILS } from "../supabase/functions/admin/costs.ts";
let n = 0; const t = (name: string, f: () => void) => { f(); n++; };
const now = Date.parse("2026-12-29T10:00:00Z"); // 12:00 in Israel
t("days are cut by Israel time, not the database's clock", () => {
  assert.equal(ilDay("2026-12-28T22:30:00Z"), "2026-12-29"); // 00:30 in Israel
  assert.equal(ilDay("2026-12-28T21:59:00Z"), "2026-12-28");
});
const viz = [
  { at: "2026-12-28T22:30:00Z", provider: "gemini:styled", ok: true },
  { at: "2026-12-29T08:00:00Z", provider: "gemini:clear", ok: true },
  { at: "2026-12-29T08:00:30Z", provider: "gemini:styled", ok: true, ms: 0 }, // a second try: paid, not a picture of its own
  { at: "2026-12-29T08:01:00Z", provider: "gemini:styled", ok: false }, // failed before drawing: free
  { at: "2026-12-29T08:02:00Z", provider: "gemini:floor", ok: false },
  { at: "2026-12-28T09:00:00Z", provider: "gemini:styled", ok: true },
  { at: "2026-11-30T09:00:00Z", provider: "gemini:styled", ok: true },
];
t("today, yesterday and this month count pictures and price them", () => {
  const c = dailyCosts(viz, [], now);
  assert.equal(c.today.pictures, 1); assert.equal(c.yesterday.pictures, 1); assert.equal(c.month.pictures, 2);
  const P = PRICE_USD; assert.equal(c.today.usd, Math.round((2 * P["gemini:styled"] + P["gemini:clear"] + P["gemini:floor"]) * 1000) / 1000);
  assert.equal(c.days[0].calls, 4); // styled, second try, clear, floor; the refused styled call is free
  assert.equal(c.today.ils, Math.round(c.today.usd * USD_ILS * 100) / 100);
  assert.deepEqual(c.days.map((x) => x.d), ["2026-12-29", "2026-12-28", "2026-11-30"]);
  assert.ok(c.days.every((x) => x.estimate));
});
t("an exact price kept by visualize replaces the estimate for that day", () => {
  const c = dailyCosts(viz, [{ at: "2026-12-29T08:00:05Z", name: "viz_cost", props: { usd: 0.05 } }, { at: "2026-12-29T08:00:06Z", name: "viz_cost", props: { usd: 0.06 } }], now);
  const d = c.days[0];
  assert.equal(d.exact, 2); assert.equal(d.estimate, true); // 2 of its 4 calls exact
  assert.equal(d.usd, Math.round((0.11 + PRICE_USD["gemini:styled"] + PRICE_USD["gemini:floor"]) * 1000) / 1000);
});
t("a nonsense exact price is ignored", () => {
  const c = dailyCosts(viz, [{ at: "2026-12-29T08:00:05Z", name: "viz_cost", props: { usd: 99 } }, { at: "2026-12-29T08:00:05Z", name: "viz_cost", props: null }], now);
  assert.equal(c.days[0].exact, 0);
});
t("chat calls are counted apart and stay out of the picture's cost", () => {
  const c = dailyCosts(viz, [{ at: "2026-12-29T09:00:00Z", name: "advise" }], now);
  assert.equal(c.days[0].chats, 1); assert.equal(c.days[0].chat_usd, CHAT_USD);
  assert.equal(c.today.usd, dailyCosts(viz, [], now).today.usd);
});
t("no pictures gives no average and empty days", () => {
  const c = dailyCosts([], [], now);
  assert.equal(c.avg_ils, null); assert.equal(c.days.length, 0); assert.equal(c.today.pictures, 0);
});
import { readFileSync } from "node:fs";
t("page wiring", () => {
  const page = readFileSync(new URL("../admin.html", import.meta.url), "utf8");
  assert.ok(page.includes("call('costs_days')")); assert.ok(page.includes("const SHOW_COSTS=true"));
  
  const srv = readFileSync(new URL("../supabase/functions/admin/index.ts", import.meta.url), "utf8");
  assert.ok(srv.includes('b.action === "costs_days"'));
});
t("who sees the costs: all, owner with a code of 8 or more, else nobody", () => {
  assert.equal(costsModeOf("all", ""), "all"); assert.equal(costsModeOf(" ALL ", undefined), "all");
  assert.equal(costsModeOf(undefined, "12345678"), "owner"); assert.equal(costsModeOf("owner", "12345678"), "owner");
  assert.equal(costsModeOf(undefined, "short"), "off"); assert.equal(costsModeOf("", undefined), "off");
});
t("the server checks the owner code before it reads anything, and counts a wrong one", () => {
  const srv = readFileSync(new URL("../supabase/functions/admin/index.ts", import.meta.url), "utf8");
  const a = srv.indexOf('b.action === "costs_days"'), body = srv.slice(a, srv.indexOf("db.from(\"visualizations\")", a));
  assert.ok(body.includes('mode === "off"') && body.includes('x-owner-code') && body.includes('name: "admin_fail"'));
  assert.ok(srv.includes("x-admin-code, x-owner-code"));
  const page = readFileSync(new URL("../admin.html", import.meta.url), "utf8");
  assert.ok(page.includes("costsTab(d.costs_mode)") && /name="oc" type="password" autocomplete="off"/.test(page));
});
console.log(`admin daily costs: ${n} checks passed`);
