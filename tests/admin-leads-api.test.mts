// Leads' data for design's markup (admin/leads.js window.Leads): sort by waiting, counts, handler names; the made-up preview data.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const R = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const win: Record<string, unknown> = { fetch: async () => { throw new Error("a real call"); } };
const ctx: Record<string, unknown> = { window: win, localStorage: { getItem: () => "דנה", setItem() {} }, Intl, Date, Response, JSON, Math, setTimeout, Promise, URL, Blob,
  document: { readyState: "complete", getElementById: () => null, addEventListener() {} }, crypto, Array, Object, Map, Set, String, say() {}, why: (e: Error) => e.message, ROLE: "staff", $: () => null, esc: (s: unknown) => String(s ?? "") };
ctx.addEventListener = () => {}; vm.createContext(ctx);
vm.runInContext(R("admin/demo.js"), ctx); // the made-up answers
ctx.call = async (action: string, body: Record<string, unknown> = {}) => { const r = await (win.fetch as (u: string, o: RequestInit) => Promise<Response>)("https://kizbawgcjjyhyvwvudgg.supabase.co/functions/v1/admin", { method: "POST", body: JSON.stringify({ action, ...body }) }); const d = await r.json(); if (!r.ok) throw Object.assign(new Error(d.error), { status: r.status }); return d; };
vm.runInContext(R("admin/leads.js"), ctx);
const L = win.Leads as Record<string, (...a: unknown[]) => unknown> & { rows: { id: string; idle: number; state: string; crm: string }[] };
await (L.load as () => Promise<void>)();
assert.equal(L.rows.length, 8);
const wait = (L.list as (o: object) => { idle: number; state: string }[])({ sort: "wait" });
assert.ok(wait.slice(0, -2).every((r, i, a) => i === 0 || a[i - 1].idle >= r.idle) && wait.slice(-2).every((r) => r.state === "done"), "longest waiting first, closed last");
assert.equal((L.list as (o: object) => unknown[])({ f: "stuck" }).length, 2); assert.equal((L.list as (o: object) => unknown[])({ f: "in_talk" }).length, 3);
const c = (L.counts as () => { new: number; crm: Record<string, number>; all: number })();
assert.equal(c.new, 2); assert.equal(c.all, 8); assert.equal(c.crm.in_talk, 3); assert.equal(c.crm.won, 1); assert.equal(c.crm.lost, 1);
assert.equal(JSON.stringify(L.handlers()), JSON.stringify(["יוסי", "מירב"]));
const card = await (L.card as (id: string) => Promise<{ links: { tel: string; wa: string }; log: unknown[] }>)(L.rows[2].id);
// the buttons show in the preview (demo.js stops the tap itself, tests/admin-demo)
assert.deepEqual([card.links.tel, card.links.wa], ["tel:0531234567", "https://wa.me/972531234567"]); assert.equal(card.log.length, 3);
// a change stays in the page: saved, and the list shows it (coordinator 29.12)
const saved = await (L.save as (i: unknown[]) => Promise<{ ok: string[] }>)([{ id: L.rows[0].id, crm: "won" }]);
assert.deepEqual(saved.ok, [L.rows.find((r) => r.crm === "won" && r.state === "done" && r.idle === 0)!.id]);
ctx.appCall = (a: string, b: object) => (ctx.call as (a: string, b: object) => Promise<unknown>)(a, b);
assert.ok(((await (L.resend as (id: string) => Promise<{ ok: boolean }>)(L.rows[0].id)) as { ok: boolean }).ok);
console.log("admin leads api: 8 checks passed");
