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
await t("every piece: the site's 972 with the staff's add, the app's own pieces once, a count that matches", async () => {
  await (ctx.loadItems as () => Promise<void>)();
  const all = (ctx.itemsAll as () => { id: string; off?: boolean; lock?: string; keep?: string; target?: string; appOnly?: boolean; name: string }[])();
  // a linked site piece is the row of the first app piece it stands for (the one the customer sees in its place); another app
  // piece it also names (a napkin beside the tablecloth, a fork in a cutlery set) is a piece of its own and keeps its row
  const appIds = new Set(Object.keys(cat.items)), firsts = new Set((Array.isArray(site.items) ? site.items : Object.values(site.items)).map((i: { app_ids?: string[] }) => (i.app_ids || []).find((a) => appIds.has(a))).filter(Boolean));
  assert.equal(all.length, 972 + 1 + (78 - firsts.size), "an app piece a site piece stands for is listed once");
  const targets = all.map((i) => i.target); assert.equal(new Set(targets).size, all.length, "each row writes to its own piece");
  for (const a of appIds) assert.ok(targets.includes(a), `${a} can be changed from some row`);
  assert.equal(new Set(all.map((i) => i.id)).size, all.length);
  assert.ok(all.find((i) => i.id === "site-5533")!.off, "the hidden piece is listed, marked");
  assert.equal(all.find((i) => i.id === "site-10113")!.name, "כיסא שבלי לבן חדש");
  assert.equal(all.filter((i) => i.lock).length, 0, "no piece is locked whole (coordinator 29.12)");
  const rules = JSON.parse(readFileSync("supabase/functions/admin/engine/protect.json", "utf8"));
  assert.equal(new Set(all.filter((i) => i.keep).map((i) => i.target)).size, Object.keys(rules).filter((k) => appIds.has(k)).length, "only the pieces a rule counts can't be hidden");
  assert.equal(all.filter((i) => i.appOnly).length, appIds.size, "the app's pieces take a name and a photo only");
  assert.ok(els.icount.textContent.includes(String(all.length)));
  assert.ok(!/מחיר|price/i.test(els.catalog.innerHTML + els.irows.innerHTML));
});
await t("search, a group, the hidden only", async () => {
  const C = ctx.CG as { q: string; g: string; hid: boolean }, shown = () => (ctx.itemsShown as (a: unknown) => unknown[])((ctx.itemsAll as () => unknown[])());
  C.q = "בר עץ מלא"; assert.equal(shown().length, 1); C.q = "";
  C.g = "tables"; assert.ok(shown().length >= 71); C.g = "";
  C.hid = true; assert.equal(shown().length, 1); C.hid = false;
});
await t("a piece's page: its last change with לבטל; a piece a rule counts can't be taken down, but takes a name", () => {
  (ctx.itemOpen as (id: string) => void)("site-10113");
  assert.ok(els.catalog.innerHTML.includes("שונה על ידי יוסי") && els.catalog.innerHTML.includes("לבטל את השינוי") && els.catalog.innerHTML.includes('name="shown"'));
  const keptId = (ctx.itemsAll as () => { id: string; keep?: string }[])().find((i) => i.keep)!.id;
  (ctx.itemOpen as (id: string) => void)(keptId);
  const h = els.catalog.innerHTML;
  assert.ok(h.includes('class="sw locked"') && !h.includes('name="shown"') && h.includes("idock") && /name="name"[^>]*value="[^"]*"\s*>/.test(h) && /name="group" disabled/.test(h));
  const freeApp = (ctx.itemsAll as () => { id: string; appOnly?: boolean; keep?: string }[])().find((i) => i.appOnly && !i.keep)!.id;
  (ctx.itemOpen as (id: string) => void)(freeApp); assert.ok(els.catalog.innerHTML.includes('name="shown"'), "an app piece no rule counts can be hidden");
});
await t("read-only when the switch is off: no new item, no save", async () => {
  ctx.CATALOG_EDIT = false; vm.runInContext("CATALOG_EDIT=false", ctx);
  (ctx.drawItems as () => void)(); assert.ok(!els.catalog.innerHTML.includes("פריט חדש") && els.catalog.innerHTML.includes("לקריאה בלבד"));
  (ctx.itemOpen as (id: string) => void)("site-10113"); assert.ok(!els.catalog.innerHTML.includes("idock"));
  vm.runInContext("CATALOG_EDIT=true", ctx);
});
await t("a new piece on the real save path (catalog.ts) is in the list, the search and the count straight after; one without a photo is refused before saving", async () => {
  const C = await import("../supabase/functions/admin/catalog.ts");
  const said: [string, string][] = []; ctx.say = (t: string, k: string) => said.push([t, k]);
  const saveForm = (name: string, img: string) => ({ name: { value: name }, group: { value: "decor" }, site_category: { value: "" }, size: { value: "" }, img: { value: img }, thumb: { value: "" }, querySelector: () => null });
  let cur = C.parseOverlay(JSON.stringify(overlay))!, k = 0;
  const ids = new Set(JSON.parse(R("supabase/functions/admin/engine/app-ids.json")));
  ctx.call = async (a: string, b: Record<string, unknown>) => {
    if (a === "catalog_list") return { ok: true, overlay: cur, broken: false, log: [] };
    if (a === "catalog_save") {
      const r = C.applyChanges(cur, b.changes as never, { base: (id) => (site.items as { id: string }[]).find((x) => x.id === id) ?? null, guard: () => null, app: (id) => ids.has(id),
        newId: () => "c-" + String(++k).padStart(8, "a"), used: new Set() }, "דנה", "staff", new Date().toISOString());
      if ("error" in r) throw new Error(r.error);
      cur = r.next; return { ok: true, v: r.next.v, added: r.added };
    }
    return {};
  };
  await (ctx.loadItems as () => Promise<void>)();
  const before = (ctx.itemsAll as () => unknown[])().length;
  (ctx.itemOpen as (id: string) => void)("");
  await (ctx.itemSave as (f: unknown, id: string) => Promise<void>)(saveForm("פנס קש", ""), "");
  assert.equal(said.at(-1)![1], "bad", "no photo: said before saving"); assert.equal(cur.add.length, 1, "nothing was saved");
  await (ctx.itemSave as (f: unknown, id: string) => Promise<void>)(saveForm("פנס קש", pic), "");
  assert.deepEqual(said.at(-1), ["נוסף לקטלוג. הלקוחות יראו אותו תוך דקה.", "ok"]);
  const all = (ctx.itemsAll as () => { id: string; name: string }[])();
  assert.equal(all.length, before + 1, "the count");
  const C2 = ctx.CG as { q: string; g: string; hid: boolean }; C2.q = "פנס קש"; C2.g = ""; C2.hid = false;
  assert.equal((ctx.itemsShown as (a: unknown) => unknown[])(all).length, 1, "the search finds it"); C2.q = "";
  // hiding says what it did
  const newId = all.find((x) => x.name === "פנס קש")!.id;
  const f = { ...saveForm("פנס קש", ""), shown: { checked: false } };
  await (ctx.itemSave as (f: unknown, id: string) => Promise<void>)(f, newId);
  assert.deepEqual(said.at(-1), ["הוסתר. הלקוחות לא יראו אותו.", "ok"]);
  (ctx.itemOpen as (id: string) => void)(newId); assert.ok(els.catalog.innerHTML.includes("<b>מוסתר מהלקוחות</b>"), "the switch's words follow it");
});
console.log(`admin items page: ${n} checks passed`);
