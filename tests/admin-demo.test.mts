// The back office preview with made-up customers (admin/demo.js): only on a preview address with ?demo, never on the live site;
// nothing in it reaches a server, asks for a code, saves or sends.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
let n = 0; const t = async (name: string, f: () => unknown) => { try { await f(); n++; } catch (e) { console.log("FAIL " + name); throw e; } };
const page = readFileSync(new URL("../admin.html", import.meta.url), "utf8"), demo = readFileSync(new URL("../admin/demo.js", import.meta.url), "utf8");
await t("the page loads it only on a preview address with ?demo", () => {
  const m = page.match(/<script>\/\* pictures with made-up customers[\s\S]*?<\/script>/);
  assert.ok(m, "the loader"); const code = m![0].replace(/^<script>|<\/script>$/g, "");
  for (const [host, search, want] of [["caesar-events.github.io", "?demo", false], ["caesarevents.co.il", "?demo", false], ["raw.githack.com", "", false], ["raw.githack.com", "?demo", true], ["rawcdn.githack.com", "?demo", true], ["rawcdn.githack.com", "", false], ["localhost", "?x=1&demo", true], ["raw.githack.com.evil.example", "?demo", false]] as const) {
    let added = false; const ctx = { location: { hostname: host, search }, document: { createElement: () => ({}), head: { appendChild: () => { added = true; } } } };
    vm.runInNewContext(code, ctx); assert.equal(added, want, host + search);
  }
});
const boot = () => {
  const seen: string[] = [], clicks: ((e: unknown) => void)[] = [], said: string[] = [];
  const win: Record<string, unknown> = { fetch: async (u: string) => { seen.push(String(u)); return new Response("{}"); }, open: () => "opened" };
  const ctx: Record<string, unknown> = { window: win, say: (t: string) => said.push(t), Response, crypto, document: { readyState: "complete", getElementById: () => null, addEventListener: (k: string, f: (e: unknown) => void) => { if (k === "click") clicks.push(f); } },
    localStorage: { getItem: () => "x", setItem() {} }, setTimeout, Intl, Date, JSON, Math, String, Promise, Array, Object, Map, Set };
  vm.runInNewContext(demo, ctx);
  const f = win.fetch as (u: string, o?: RequestInit) => Promise<Response>, A = "https://kizbawgcjjyhyvwvudgg.supabase.co/functions/v1/admin";
  const ask = async (action: string, body: Record<string, unknown> = {}) => { const r = await f(A, { method: "POST", body: JSON.stringify({ action, ...body }) }); return { s: r.status, b: await r.json() }; };
  return { win, seen, clicks, said, ask };
};
await t("every call is answered here; changes stay in the page until a reload (coordinator 29.12); files and deletes say it's a preview; no real fetch", async () => {
  const { win, seen, ask } = boot();
  const leads = (await ask("leads")).b; assert.equal(leads.leads.length, 8);
  const id = leads.leads[0].id;
  const s = (await ask("leads_set", { by: "נועם", items: [{ id, seen: "", crm: "in_talk", fields: { handler: "יוסי", rep_note: "סיבה: אחר. x" } }] })).b;
  assert.equal(s.results[0].code, 200);
  const after = (await ask("leads")).b.leads.find((l: { id: string }) => l.id === id);
  assert.deepEqual([after.crm, after.handler, after.state, after.note], ["in_talk", "יוסי", "open", "סיבה: אחר. x"]);
  assert.equal((await ask("lead_act", { id, act: "call", by: "נועם" })).s, 200);
  assert.equal((await ask("lead_log", { id })).b.log[0].act, "call", "the log shows the press");
  const sv = (await ask("catalog_save", { by: "נועם", changes: [{ id: "site-10113", op: "hide" }, { id: "ch-tiffany", op: "edit", fields: { name: "כיסא טיפאני שקוף" } }, { op: "add", fields: { name: "כיסא חדש", group: "seating" } }] })).b;
  assert.ok(sv.ok && sv.added.length === 1);
  let list = (await ask("catalog_list")).b;
  assert.deepEqual([list.overlay.hide, list.overlay.app["ch-tiffany"].name, list.overlay.add.length, list.log.length], [["site-10113"], "כיסא טיפאני שקוף", 1, 3]);
  await ask("catalog_undo", { kind: "item", id: "site-10113", by: "נועם" }); list = (await ask("catalog_list")).b;
  assert.deepEqual(list.overlay.hide, [], "undo in the page");
  const ph = (await ask("catalog_photo", { photo: "AAAA", thumb: "BBBB" })).b; assert.match(ph.img, /^catalog\/img\/[0-9a-f-]{36}\.jpg$/);
  for (const a of ["leads_xlsx", "lead_xlsx", "customer_forget", "product_delete", "pictures_sweep"]) assert.deepEqual(await ask(a), { s: 400, b: { error: "demo" } }, a);
  assert.ok((await ask("costs_days")).b.costs.days.length >= 7, "made-up days for the costs' day list");
  const cs = (await ask("costs_days")).b.costs;
  assert.equal(cs.today.total_ils, cs.days[0].total_ils, "today is the first day"); assert.equal(cs.yesterday.pictures, cs.days[1].pictures);
  assert.ok(Math.abs(cs.today.total_ils - cs.today.ils - cs.today.chat_ils) < 0.02, "the total is its two parts");
  // the overview's numbers agree (coordinator 29.12: 8 specs at the top, and 0 in the funnel)
  const st = (await ask("stats")).b.stats, f = st.funnel, sum = (o: Record<string, number>) => Object.values(o).reduce((x, y) => x + y, 0);
  assert.equal(f.screen_done, st.orders); assert.equal(sum(st.from), st.orders); assert.equal(st.by_day.reduce((x: number, d: { n: number }) => x + d.n, 0), st.orders);
  const steps = ["screen_photo", "screen_guests", "screen_join", "screen_result", "screen_checkout", "screen_done"].map((k) => f[k]);
  assert.ok(steps.every((v, k) => k === 0 || v <= steps[k - 1]) && steps[0] <= st.sessions && st.joins <= st.sessions && st.realistic <= st.orders);
  const bf = st.by_from, fs = ["open", "join", "photo", "list", "sent"].map((k) => sum(bf[k]));
  assert.deepEqual(bf.sent, st.from, "the drop-off ends at the same specs sent"); assert.ok(fs.every((v, k) => k === 0 || v <= fs[k - 1]) && fs[0] <= st.sessions && sum(bf.qs_done) <= sum(bf.qs));
  const names = new Set((await ask("products")).b.products.map((x: { id: string }) => x.id));
  assert.ok(st.top.every((x: { id: string; n: number }) => names.has(x.id) && x.n <= st.orders), "each top piece has its name");
  assert.equal(win.CAESAR_DEMO, true); assert.deepEqual(seen, [], "no call left the page");
});
await t("made-up people only: example.com mails; the call, WhatsApp and mail buttons show and a tap opens nothing", async () => {
  assert.ok(!/@(?!example\.com)[\w-]+\.[a-z]/i.test(demo.replace(/\/\/[^\n]*/g, "")), "a mail that isn't example.com");
  const leadsJs = readFileSync(new URL("../admin/leads.js", import.meta.url), "utf8");
  assert.ok(!leadsJs.includes("if(window.CAESAR_DEMO)return''"), "the links show in the preview");
  const { win, clicks, said } = boot();
  for (const h of ["tel:0500000001", "https://wa.me/972500000001", "mailto:test0@example.com"]) {
    let stopped = false; const a = { getAttribute: () => h };
    clicks[0]({ target: { closest: () => a }, preventDefault: () => { stopped = true; }, stopPropagation() {} });
    assert.ok(stopped, h);
    assert.equal((win.open as (u: string) => unknown)(h), null, "window.open " + h);
  }
  assert.ok(said.length >= 6 && /לא מתקשרים/.test(said[0]));
  const nums = [...demo.matchAll(/phone: "050000000" \+ \(i \+ 1\)/g)]; assert.equal(nums.length, 1, "made-up phones are 050-000-000N, never a real-format number");
  assert.ok(!/1234567/.test(demo), "no real-format made-up number left");
});
console.log(`admin demo: ${n} checks passed`);
