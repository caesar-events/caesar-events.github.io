// Caesar's staff run the catalog (admin/catalog.ts): checked fields, guard, undo, reset, the photo's bytes. No price anywhere.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyChanges, cleanItem, type Ctx, emptyOverlay, parseOverlay, photoType, resetAll, stripJpeg, undoItem, undoSave, type LogRow } from "../supabase/functions/admin/catalog.ts";
let n = 0; const t = (name: string, f: () => void) => { try { f(); n++; } catch (e) { console.log("FAIL " + name); throw e; } };
let k = 0; const ctx = (): Ctx => ({ known: (id) => /^site-\d+$|^[a-z]{2}-/.test(id), guard: (id) => (id === "ch-byron" ? "ברירת המחדל לכיסא" : null), newId: () => "c-" + String(++k).padStart(8, "0"), used: new Set() });
const now = "2026-12-29T13:00:00Z", pic = "catalog/img/123e4567-e89b-12d3-a456-426614174000.jpg";
t("a new item needs a name, a known group and our own picture; no HTML, no price", () => {
  assert.equal(cleanItem({ name: "x", group: "bar", img: pic }, true), "name");
  assert.equal(cleanItem({ name: "בר עץ", group: "bars", img: pic }, true), "group");
  assert.equal(cleanItem({ name: "בר עץ", group: "bar" }, true), "image");
  assert.equal(cleanItem({ name: "בר עץ", group: "bar", img: "https://evil.example/x.jpg" }, true), "image");
  assert.equal(cleanItem({ name: "בר עץ", group: "bar", img: pic, price_ils: 5 }, true), "price");
  const ok = cleanItem({ name: " <b>בר</b>  עץ ", group: "bar", img: pic, size: "2 מ׳" }, true) as Record<string, unknown>;
  assert.equal(ok.name, "בר עץ"); assert.equal(ok.size, "2 מ׳");
  assert.equal(cleanItem({ name: "שולחן", group: "tables", img: pic, model_of: "tb-oak" }, true), "seats");
  assert.equal(cleanItem({ name: "שולחן", group: "tables", img: pic, model_of: "tb-oak", per_table: 1.5 }, true), "seats");
});
t("add, edit, hide, show: one version up each save, logged with who and the code's role", () => {
  const c = ctx(), r = applyChanges(emptyOverlay(), [{ id: "", op: "add", fields: { name: "בר עץ", group: "bar", img: pic } }, { id: "site-10113", op: "edit", fields: { name: "כיסא לבן" } }, { id: "site-5533", op: "hide" }], c, "דנה", "staff", now);
  assert.ok(!("error" in r)); if ("error" in r) return;
  assert.equal(r.next.v, 1); assert.deepEqual(r.added, ["c-00000001"]); assert.equal(r.next.add["c-00000001"].name, "בר עץ");
  assert.deepEqual(r.next.hide, ["site-5533"]); assert.equal(r.next.edit["site-10113"].name, "כיסא לבן");
  assert.ok(r.log.every((x) => x.by === "דנה" && x.role === "staff" && x.v === 1));
  assert.ok(!JSON.stringify(r.next).includes("דנה"), "the public file names nobody");
});
t("a piece in the calculation can't be hidden; an unknown id or op is refused; an empty save does nothing", () => {
  assert.deepEqual(applyChanges(emptyOverlay(), [{ id: "ch-byron", op: "hide" }], ctx(), "a b", "staff", now), { error: "guard", id: "ch-byron" });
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
  assert.deepEqual([z.next.hide, z.next.edit, z.next.add, z.next.v], [[], {}, {}, 3]); assert.equal(z.log.length, 2);
});
t("a broken file is not read as empty (a save on it would wipe the staff's work)", () => {
  assert.deepEqual(parseOverlay(null), emptyOverlay());
  assert.equal(parseOverlay("{oops"), null); assert.equal(parseOverlay('{"v":-1,"hide":[],"edit":{},"add":{}}'), null);
  assert.equal(parseOverlay('{"v":2,"hide":["site-1",3],"edit":{},"add":{}}')!.hide.length, 1);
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
  assert.ok(srv.includes("upload(`catalog/v/${next.v}.json`, blob, { contentType: \"application/json\", upsert: false })"));
  assert.ok(srv.includes('name: "catalog_change"') && srv.includes("PHOTOS_PER_DAY") && srv.includes('photoType(big) !== "jpg"'));
  const roles = readFileSync(new URL("../supabase/functions/admin/roles.ts", import.meta.url), "utf8");
  assert.ok(!roles.slice(roles.indexOf("STAFF_ACTIONS"), roles.indexOf("]);", roles.indexOf("STAFF_ACTIONS"))).includes('"catalog_reset"'), "reset is the manager's");
});
console.log(`admin catalog: ${n} checks passed`);
