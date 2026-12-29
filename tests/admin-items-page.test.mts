// The items screen of the back office (admin/catalog.js): every piece, as the loader merges it, the app's own locked.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
let n = 0; const t = async (name: string, f: () => unknown) => { try { await f(); n++; } catch (e) { console.log("FAIL " + name); throw e; } };
const R = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const els: Record<string, { innerHTML: string; textContent: string }> = {};
const ctx: Record<string, unknown> = { console, window: {}, globalThis: {}, ROLE: "staff", WHO: "דנה", whoOk: () => true, say() {}, why: (e: Error) => e.message,
  esc: (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`), $: (k: string) => (els[k] ??= { innerHTML: "", textContent: "" }) };
ctx.globalThis = ctx; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(R("engine/catalog-source.js"), ctx);
const site = JSON.parse(R("engine/site-catalog.json")), cat = JSON.parse(R("engine/catalog.json")), rules = JSON.parse(R("engine/rules.json"));
ctx.fetch = async (u: string) => ({ json: async () => (u.includes("site-catalog") ? site : u.includes("rules") ? rules : cat) });
const pic = "catalog/img/123e4567-e89b-12d3-a456-426614174000.jpg";
let overlay = { v: 3, at: "", hide: ["site-5533"], edit: { "site-10113": { name: "כיסא שבלי לבן חדש" } }, add: [{ id: "c-0000abcd", name: "בר עץ מלא", group: "bar", img: pic }] };
ctx.call = async (a: string) => (a === "catalog_list" ? { ok: true, overlay, broken: false, log: [{ id: "site-10113", by: "יוסי", role: "staff", at: "2026-12-29T10:00:00Z", v: 3 }] } : {});
vm.runInContext(R("admin/catalog.js").replace("const CATALOG_EDIT", "var CATALOG_EDIT").replace("const CG =", "var CG ="), ctx);
await t("every piece: the site's 972 with the staff's add, the app's own 78 locked, a count that matches", async () => {
  await (ctx.loadItems as () => Promise<void>)();
  const all = (ctx.itemsAll as () => { id: string; off?: boolean; lock?: string; name: string }[])();
  const appIds = new Set(Object.keys(cat.items)), covered = new Set((Array.isArray(site.items) ? site.items : Object.values(site.items)).flatMap((i: { app_ids?: string[] }) => (i.app_ids || []).filter((a) => appIds.has(a))));
  assert.equal(all.length, 972 + 1 + (78 - covered.size), "an app piece a site piece stands for is listed once");
  assert.equal(new Set(all.map((i) => i.id)).size, all.length);
  assert.ok(all.find((i) => i.id === "site-5533")!.off, "the hidden piece is listed, marked");
  assert.equal(all.find((i) => i.id === "site-10113")!.name, "כיסא שבלי לבן חדש");
  assert.ok(all.filter((i) => i.lock).length >= 75);
  assert.ok(els.icount.textContent.includes(String(all.length)));
  assert.ok(!/מחיר|price/i.test(els.catalog.innerHTML + els.irows.innerHTML));
});
await t("search, a group, the hidden only", async () => {
  const C = ctx.CG as { q: string; g: string; hid: boolean }, shown = () => (ctx.itemsShown as (a: unknown) => unknown[])((ctx.itemsAll as () => unknown[])());
  C.q = "בר עץ מלא"; assert.equal(shown().length, 1); C.q = "";
  C.g = "tables"; assert.ok(shown().length >= 71); C.g = "";
  C.hid = true; assert.equal(shown().length, 1); C.hid = false;
});
await t("a piece's page: its last change with לבטל; an app piece can't be taken down", () => {
  (ctx.itemOpen as (id: string) => void)("site-10113");
  assert.ok(els.catalog.innerHTML.includes("שונה על ידי יוסי") && els.catalog.innerHTML.includes("לבטל את השינוי") && els.catalog.innerHTML.includes('name="shown"'));
  const lockedId = (ctx.itemsAll as () => { id: string; lock?: string }[])().find((i) => i.lock)!.id;
  (ctx.itemOpen as (id: string) => void)(lockedId);
  assert.ok(els.catalog.innerHTML.includes('class="sw locked"') && !els.catalog.innerHTML.includes('name="shown"') && !els.catalog.innerHTML.includes("idock"));
});
await t("read-only when the switch is off: no new item, no save", async () => {
  ctx.CATALOG_EDIT = false; vm.runInContext("CATALOG_EDIT=false", ctx);
  (ctx.drawItems as () => void)(); assert.ok(!els.catalog.innerHTML.includes("פריט חדש") && els.catalog.innerHTML.includes("לקריאה בלבד"));
  (ctx.itemOpen as (id: string) => void)("site-10113"); assert.ok(!els.catalog.innerHTML.includes("idock"));
  vm.runInContext("CATALOG_EDIT=true", ctx);
});
console.log(`admin items page: ${n} checks passed`);
