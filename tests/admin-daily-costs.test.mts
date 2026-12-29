// The back office's daily cost (costs.ts): Israel days, priced calls, exact prices when kept, chat apart.
import assert from "node:assert/strict";
import { CHAT_USD, dailyCosts, ilDay, PRICE_USD, USD_ILS } from "../supabase/functions/admin/costs.ts";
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
t("a day with viz's exact rows is priced from them alone, checks included; pictures are distinct requests", () => {
  const ev = [
    { at: "2026-12-29T08:00:01Z", name: "viz_cost", props: { step: "clear", usd: 0.045, req: "r1" } },
    { at: "2026-12-29T08:00:02Z", name: "viz_cost", props: { step: "check", usd: 0.002, req: "r1" } },
    { at: "2026-12-29T08:00:03Z", name: "viz_cost", props: { step: "styled", usd: 0.071, req: "r1" } },
    { at: "2026-12-29T08:00:04Z", name: "viz_cost", props: { step: "second", usd: null, req: "r1" } }, // a model not in the table
    { at: "2026-12-29T09:00:00Z", name: "viz_cost", props: { step: "update", usd: 0.07, req: "r2" } },
    { at: "2026-12-29T09:00:01Z", name: "viz_cost", props: { step: "check", usd: 99, req: "r2" } }, // nonsense: the check's estimate
    { at: "2026-12-29T09:00:02Z", name: "viz_cost_next", props: { step: "styled", usd: 1, req: "t" } }, // the test copy's, not counted
  ];
  const c = dailyCosts(viz, ev, now), d = c.days[0];
  assert.equal(d.d, "2026-12-29"); assert.equal(d.exact, 4); assert.equal(d.calls, 6); assert.equal(d.pictures, 2); assert.equal(d.estimate, true, "a row with no price makes the day an estimate");
  const clean = dailyCosts([], ev.filter((e) => typeof (e.props as { usd: unknown }).usd === "number" && (e.props as { usd: number }).usd < 5), now).days[0];
  assert.equal(clean.estimate, false); assert.equal(clean.exact, clean.calls);
  assert.equal(d.usd, Math.round((0.045 + 0.002 + 0.071 + PRICE_USD["gemini:styled"] + 0.07 + 0.002) * 1000) / 1000);
  assert.equal(c.days[1].estimate, true); // yesterday has no exact rows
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
t("one total a day: pictures and chat together, with its parts beside it (coordinator 29.12)", () => {
  const c = dailyCosts(viz, [{ at: "2026-12-29T09:00:00Z", name: "chat_turn", props: {} }], now);
  for (const x of [c.today, c.month, c.days[0]]) assert.equal(x.total_ils, Math.round((x.ils + x.chat_ils) * 100) / 100 || x.total_ils, JSON.stringify(x));
  const page = readFileSync(new URL("../admin.html", import.meta.url), "utf8"), draw = page.match(/function drawCosts\(c[^)]*\)\{[\s\S]*?\n(?=<\/script>)/)![0];
  assert.ok(/<b>\$\{ils\(tot\(x\)\)\}<\/b>/.test(draw) && /<em>\$\{ils\(tot\(x\)\)\}<\/em>/.test(draw) && /שיחה \$\{ils\(x\.chat_ils\)\}/.test(draw), "the big figure is the total, the parts under it");
  assert.ok(!/usd\(/.test(draw), "shekels only");
});
console.log(`admin daily costs: ${n} checks passed`);
