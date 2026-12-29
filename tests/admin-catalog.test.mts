// Caesar's staff run the catalog (admin/catalog.ts): checked fields, guard, undo, reset, the photo's bytes. No price anywhere.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyChanges, type Ctx, emptyOverlay, type Item, LOADER, parseOverlay, photoType, resetAll, stripJpeg, undoItem, undoSave, type LogRow } from "../supabase/functions/admin/catalog.ts";
let n = 0; const t = (name: string, f: () => void) => { try { f(); n++; } catch (e) { console.log("FAIL " + name); throw e; } };
const ctx = (): Ctx => { let k = 0; return { base: (id) => (/^site-\d+$/.test(id) ? { id, name: "כיסא", group: "seating" } : null), guard: () => null, newId: () => "c-" + String(++k).padStart(8, "0"), used: new Set() }; };
const now = "2026-12-29T13:00:00Z", pic = "catalog/img/123e4567-e89b-12d3-a456-426614174000.jpg";
t("a new item needs a name, a known group and our own picture; no HTML, no price", () => {
  const add = (f: Record<string, unknown>) => applyChanges(emptyOverlay(), [{ id: "", op: "add", fields: f }], ctx(), "ab", "staff", now) as { error?: string; next?: { add: Item[] } };
  assert.equal(add({ name: "x", group: "bar", img: pic }).error, "name");
  assert.equal(add({ name: "בר עץ", group: "bars", img: pic }).error, "group");
  assert.equal(add({ name: "בר עץ", group: "bar" }).error, "image");
  assert.equal(add({ name: "בר עץ", group: "bar", img: "https://evil.example/x.jpg" }).error, "image");
  assert.equal(add({ name: "בר עץ", group: "bar", img: pic, price_ils: 5 }).error, "price");
  const ok = add({ name: " <b>בר</b>  עץ ", group: "bar", img: pic, size: "2 מ׳" }).next!.add[0];
  assert.equal(ok.name, "בר עץ"); assert.equal(ok.size, "2 מ׳");
  assert.equal(add({ name: "שולחן", group: "tables", img: pic, app_ids: ["tb-oak"] }).error, "seats");
});
t("add, edit, hide, show: one version up each save, logged with who and the code's role", () => {
  const c = ctx(), r = applyChanges(emptyOverlay(), [{ id: "", op: "add", fields: { name: "בר עץ", group: "bar", img: pic } }, { id: "site-10113", op: "edit", fields: { name: "כיסא לבן" } }, { id: "site-5533", op: "hide" }], c, "דנה", "staff", now);
  assert.ok(!("error" in r)); if ("error" in r) return;
  assert.equal(r.next.v, 1); assert.deepEqual(r.added, ["c-00000001"]); assert.equal(r.next.add[0].id, "c-00000001"); assert.equal(r.next.add[0].name, "בר עץ");
  assert.deepEqual(r.next.hide, ["site-5533"]); assert.equal(r.next.edit["site-10113"].name, "כיסא לבן");
  assert.ok(r.log.every((x) => x.by === "דנה" && x.role === "staff" && x.v === 1));
  assert.ok(!JSON.stringify(r.next).includes("דנה"), "the public file names nobody");
});
t("a piece in the calculation can't be hidden; an app piece or an unknown id or op is refused; an empty save does nothing", () => {
  const g: Ctx = { ...ctx(), guard: (id) => (id === "site-5533" ? "ברירת המחדל" : null) };
  assert.deepEqual(applyChanges(emptyOverlay(), [{ id: "site-5533", op: "hide" }], g, "a b", "staff", now), { error: "guard", id: "site-5533" });
  assert.deepEqual(applyChanges(emptyOverlay(), [{ id: "site-5533", op: "edit", fields: { name: "שם אחר" } }], g, "a b", "staff", now), { error: "guard", id: "site-5533" }, "a piece the app shows as its own is not renamed here");
  assert.equal((applyChanges(emptyOverlay(), [{ id: "ch-byron", op: "hide" }], ctx(), "ab", "staff", now) as { error: string }).error, "id");
  assert.equal((applyChanges(emptyOverlay(), [{ id: "<script>", op: "hide" }], ctx(), "ab", "staff", now) as { error: string }).error, "id");
  assert.equal((applyChanges(emptyOverlay(), [{ id: "site-1", op: "drop" as never }], ctx(), "ab", "staff", now) as { error: string }).error, "op");
  assert.equal((applyChanges(emptyOverlay(), [], ctx(), "ab", "staff", now) as { error: string }).error, "changes");
});
t("undo one item, undo the last save, and back to the repo in one step", () => {
  const c = ctx(); const a = applyChanges(emptyOverlay(), [{ id: "site-1", op: "hide" }], c, "ab", "manager", now) as { next: ReturnType<typeof emptyOverlay>; log: LogRow[] };
  const b = applyChanges(a.next, [{ id: "site-2", op: "hide" }, { id: "site-1", op: "edit", fields: { name: "חדש" } }], c, "ab", "manager", now) as typeof a;
  const rows = [...b.log].reverse().concat([...a.log].reverse()); // newest first, as the log reads
  const u1 = undoItem(b.next, "site-1", rows, c, "ab", "manager", now) as typeof a;
  assert.equal(u1.next.v, 3); assert.ok(u1.next.hide.includes("site-1") && !u1.next.edit["site-1"]);
  const u2 = undoSave(b.next, rows, c, "ab", "manager", now) as typeof a;
  assert.deepEqual(u2.next.hide, ["site-1"]); assert.ok(!u2.next.edit["site-1"]);
  const z = resetAll(b.next, "ab", "manager", now);
  assert.deepEqual([z.next.hide, z.next.edit, z.next.add, z.next.v], [[], {}, [], 3]); assert.equal(z.log.length, 2);
});
t("what the back office saves is what engine's loader reads: an added item with its picture, an edit, a hide", () => {
  const site = JSON.parse(readFileSync(new URL("../engine/site-catalog.json", import.meta.url), "utf8"));
  const items = Array.isArray(site.items) ? site.items : Object.values(site.items);
  const base = new Map(items.map((i: Item) => [String(i.id), i]));
  const c: Ctx = { base: (id) => (base.get(id) as Item) ?? null, guard: () => null, newId: () => "c-0000abcd", used: new Set() };
  const r = applyChanges(emptyOverlay(), [{ id: "", op: "add", fields: { name: "בר עץ מלא", group: "bar", img: pic, size: "2 מ׳" } }, { id: "site-10113", op: "edit", fields: { name: "כיסא שבלי לבן חדש" } }, { id: "site-5533", op: "hide" }], c, "ab", "staff", now);
  assert.ok(!("error" in r)); if ("error" in r) return;
  const m = LOADER.merge(items, JSON.parse(JSON.stringify(r.next)));
  assert.deepEqual(m.skipped, []); assert.equal(m.v, 1);
  const got = m.items.find((i) => i.id === "c-0000abcd")!;
  assert.equal(got.name, "בר עץ מלא"); assert.equal(got.img, pic); assert.equal(got.group, "bar");
  assert.equal(m.items.find((i) => i.id === "site-10113")!.name, "כיסא שבלי לבן חדש"); assert.ok(!m.items.some((i) => i.id === "site-5533"));
  assert.equal(m.items.length, items.length); // one added, one hidden
  // the server's read (engine's catalog-live.ts) gives the same: through the slim copy
  const live = LOADER.merge(LOADER.unslim(JSON.parse(readFileSync(new URL("../supabase/functions/admin/engine/site.json", import.meta.url), "utf8"))), r.next);
  assert.deepEqual(live.skipped, []); assert.ok(live.items.some((i) => i.id === "c-0000abcd"));
});
t("the admin's copies of the loader and the base are engine's own", () => {
  assert.equal(readFileSync(new URL("../supabase/functions/admin/engine/catalog-source.js", import.meta.url), "utf8"), readFileSync(new URL("../engine/catalog-source.js", import.meta.url), "utf8"));
  assert.equal(readFileSync(new URL("../supabase/functions/admin/engine/site.json", import.meta.url), "utf8"), readFileSync(new URL("../supabase/functions/api/engine/site.json", import.meta.url), "utf8"));
});
t("a broken file is not read as empty (a save on it would wipe the staff's work)", () => {
  assert.deepEqual(parseOverlay(null), emptyOverlay());
  assert.equal(parseOverlay("{oops"), null); assert.equal(parseOverlay('{"v":-1,"hide":[],"edit":{},"add":[]}'), null);
  assert.equal(parseOverlay('{"v":2,"hide":["site-1",3],"edit":{},"add":[]}')!.hide.length, 1);
  assert.equal(parseOverlay('{"v":2,"hide":[],"edit":{},"add":{}}'), null); // the old shape
});
t("the photo: JPEG by its bytes, at most 5 MB, EXIF and comments cut", () => {
  const app1 = [0xff, 0xe1, 0, 8, 0x45, 0x78, 0x69, 0x66, 0, 0], dqt = [0xff, 0xdb, 0, 4, 1, 2], sos = [0xff, 0xda, 0, 2, 9, 9, 0xff, 0xd9];
  const jpg = Uint8Array.from([0xff, 0xd8, ...app1, ...dqt, ...sos]);
  assert.equal(photoType(jpg), "jpg"); assert.equal(photoType(Uint8Array.from([0x25, 0x50, 0x44, 0x46, 0, 0, 0, 0, 0, 0, 0, 0])), null);
  assert.equal(photoType(new Uint8Array(5 * 1024 * 1024 + 1).fill(0xff)), null);
  assert.deepEqual([...stripJpeg(jpg)], [0xff, 0xd8, ...dqt, ...sos]);
  assert.equal(stripJpeg(Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, 0, 99])).length, 0);
});
const srv = readFileSync(new URL("../supabase/functions/admin/index.ts", import.meta.url), "utf8");
t("the server: version check, create-once version files, private log, daily photo cap, reset for the manager only", () => {
  assert.ok(srv.includes('if (Number(b.v) !== cur.v) return json({ error: "stale", overlay: cur }, 409);'));
  assert.ok(srv.includes("upload(`${versionsOf(test)}/${next.v}.json`, blob, { contentType: \"application/json\", upsert: false })"));
  assert.ok(srv.includes('const fileOf = (test: boolean) => (test ? "catalog/next.json" : "catalog/live.json")'));
  assert.ok(srv.includes('name: "catalog_change"') && srv.includes("PHOTOS_PER_DAY") && srv.includes('photoType(big) !== "jpg"'));
  assert.ok(srv.includes("path = `catalog/img/${name}.jpg`, tpath = `catalog/img/${name}-t.jpg`") && srv.includes("if (!LOADER.isImg(path) || !LOADER.isThumb(tpath))"));
  assert.ok(srv.includes('Math.min(sz.w, sz.h) < 400) return json({ error: "small" }') && srv.includes('> 3 * Math.min(sz.w, sz.h)) return json({ error: "shape" }'));
  assert.ok(LOADER.isImg("catalog/img/123e4567-e89b-12d3-a456-426614174000.jpg") && LOADER.isThumb("catalog/img/123e4567-e89b-12d3-a456-426614174000-t.jpg"));
  assert.equal(readFileSync(new URL("../supabase/functions/admin/engine/catalog-source.js", import.meta.url), "utf8"), readFileSync(new URL("../engine/catalog-source.js", import.meta.url), "utf8"));
  const roles = readFileSync(new URL("../supabase/functions/admin/roles.ts", import.meta.url), "utf8");
  assert.ok(!roles.slice(roles.indexOf("STAFF_ACTIONS"), roles.indexOf("]);", roles.indexOf("STAFF_ACTIONS"))).includes('"catalog_reset"'), "reset is the manager's");
});
t("the app's own pieces (engine's contract 29.12): a name and a photo for all, hiding for those no rule counts; a linked site row writes to the app piece", () => {
  const now = "2026-12-29T16:00:00Z", app = new Set(["ch-tiffany", "tb-oak", "napkin"]);
  const g: Ctx = { ...ctx(), app: (id) => app.has(id), guard: (id) => (id === "tb-oak" ? "שולחן ברירת המחדל" : null),
    base: (id) => (id === "site-8215" ? { id, name: "כיסא טיפאני", group: "seating", app_ids: ["ch-tiffany"] } : /^site-\d+$/.test(id) ? { id, name: "כיסא", group: "seating" } : null) };
  const r = applyChanges(emptyOverlay(), [{ id: "site-8215", op: "edit", fields: { name: "כיסא טיפאני שקוף" } }, { id: "site-8215", op: "hide" },
    { id: "tb-oak", op: "edit", fields: { name: "שולחן אלון", img: "catalog/img/0f8fad5b-d9cb-469f-a165-70867728950e.jpg" } }], g, "דנה", "staff", now);
  assert.ok("next" in r);
  if (!("next" in r)) return;
  assert.deepEqual(r.next.app, { "ch-tiffany": { name: "כיסא טיפאני שקוף", hide: true }, "tb-oak": { name: "שולחן אלון", img: "catalog/img/0f8fad5b-d9cb-469f-a165-70867728950e.jpg" } });
  assert.deepEqual([r.next.hide, r.next.edit], [[], {}], "nothing under the site id");
  assert.deepEqual(r.log.map((x) => x.id), ["ch-tiffany", "ch-tiffany", "tb-oak"]);
  assert.deepEqual(applyChanges(r.next, [{ id: "tb-oak", op: "hide" }], g, "דנה", "staff", now), { error: "guard", id: "tb-oak" }, "a piece a rule counts isn't hidden");
  assert.deepEqual(applyChanges(r.next, [{ id: "napkin", op: "edit", fields: { group: "decor" } }], g, "דנה", "staff", now), { error: "app_field", id: "napkin" });
  assert.deepEqual(applyChanges(r.next, [{ id: "napkin", op: "edit", fields: { img: "assets/products/x.webp" } }], g, "דנה", "staff", now), { error: "image", id: "napkin" }, "only a new photo from our bucket");
  assert.deepEqual(applyChanges(r.next, [{ id: "napkin", op: "edit", fields: { price_ils: 3 } }], g, "דנה", "staff", now), { error: "price", id: "napkin" });
  const shown = applyChanges(r.next, [{ id: "ch-tiffany", op: "show" }], g, "דנה", "staff", now);
  assert.ok("next" in shown && shown.next.app["ch-tiffany"].hide === undefined && shown.next.app["ch-tiffany"].name === "כיסא טיפאני שקוף");
  const u = undoItem(r.next, "tb-oak", [...r.log].reverse(), g, "דנה", "staff", now);
  assert.ok("next" in u && !u.next.app["tb-oak"] && u.next.app["ch-tiffany"], "undo puts the app piece back alone");
  const z = resetAll(r.next, "נועם", "manager", now); assert.deepEqual(z.next.app, {}); assert.deepEqual(z.log.map((x) => x.id).sort(), ["ch-tiffany", "tb-oak"]);
  const back = parseOverlay(JSON.stringify(r.next)); assert.deepEqual(back && back.app, r.next.app);
  assert.deepEqual(parseOverlay(JSON.stringify({ v: 1, hide: [], edit: {}, add: [] }))!.app, {}, "an older file has no app section");
  assert.equal(parseOverlay(JSON.stringify({ v: 1, hide: [], edit: {}, add: [], app: [] })), null);
  // the server's copy of the app's ids is engine/catalog.json's
  assert.deepEqual(JSON.parse(readFileSync(new URL("../supabase/functions/admin/engine/app-ids.json", import.meta.url), "utf8")), Object.keys(JSON.parse(readFileSync(new URL("../engine/catalog.json", import.meta.url), "utf8")).items));
});
console.log(`admin catalog: ${n} checks passed`);
