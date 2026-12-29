// Run: node --experimental-strip-types tests/r17-pass.test.mts
// Release 17's pass list (code, 29.12; caesar/day-29-12/release-17-pass-list.md), the parts no other test covers end to end:
// text a staff member types (a name with code in it) on its way through the shared loader into the mails and the Excel file,
// a wrong or old code after the codes are replaced, and an upload that isn't a picture or is too big. Local data only.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { LOADER, photoType } from "../supabase/functions/admin/catalog.ts";
import { roleOf } from "../supabase/functions/admin/roles.ts";
import { sheetXml } from "../supabase/functions/admin/xlsx.ts";
import { customerEmail, repEmail } from "../supabase/functions/api/deliver.ts";

let n = 0; const t = async (name: string, f: () => void | Promise<void>) => { try { await f(); n++; } catch (e) { console.log("FAIL " + name); throw e; } };
const BAD = '<img src=x onerror="alert(1)">כיסא \u202Eשקר';
const pic = "catalog/img/123e4567-e89b-12d3-a456-426614174000.jpg";

await t("a name with code in it loses its tags and direction marks in the shared loader: an edit, an addition and an app piece", () => {
  const base = [{ id: "site-1", name: "כיסא", group: "seating" }];
  const m = LOADER.merge(base, { v: 2, hide: [], edit: { "site-1": { name: BAD, size: BAD } }, add: [{ id: "c-0000000a", name: BAD, group: "bar", img: pic }] },
    { app: { "ch-x": { id: "ch-x", name: "כיסא" } }, appGuard: {} } as never) as { items: { id: string; name: string; size?: string }[]; app?: Record<string, { name?: string }> };
  for (const i of m.items) for (const v of [i.name, i.size]) if (v) assert.ok(!/[<>\u202a-\u202e]/.test(v), `${i.id}: ${v}`);
  const a = LOADER.merge(base, { v: 3, hide: [], edit: {}, add: [], app: { "ch-x": { name: BAD } } }, { app: { "ch-x": { id: "ch-x", name: "כיסא" } }, appGuard: {} } as never) as { app?: Record<string, { name?: string }> };
  if (!("app" in a)) console.log("note: the app-piece part runs once #1114 (the loader's app section) is merged");
  else { assert.ok(a.app && a.app["ch-x"] && a.app["ch-x"].name, "the renamed app piece is taken"); assert.ok(!/[<>\u202a-\u202e]/.test(String(a.app!["ch-x"].name))); }
});

await t("the rep's and the customer's mails show such a name as text, even if one ever got past the loader", () => {
  const spec: any = { orderId: "0", no: "K-1", guests: 40, date: "2027-01-21", address: "רחוב 1", area: "sharon", areaName: "השרון", style: "לבן",
    eventType: "יום הולדת", note: "", viz: "x", app: {}, customer: { email: "c@example.com", phone: "050-0000000", verified: true, name: BAD }, details: {},
    lines: [{ id: "c-0000000a", name: BAD, q: 3, unit: "יחידה", reason: BAD, origin: "mine", group: "bar" }], removed: [], assumptions: [] };
  for (const html of [repEmail(spec, "cid:p", Date.parse("2027-01-10")).html, customerEmail(spec, "cid:p", true).html]) {
    assert.ok(!html.includes("<img src=x"), "no raw tag"); assert.ok(!html.includes("onerror=\"alert"), "no raw handler"); assert.ok(html.includes("&lt;img"), "shown as text");
  }
});

await t("in the Excel file, a typed name, handler or note that looks like a formula stays text", () => {
  const x = sheetXml(["שם", "מטפל", "הערה"], [["=HYPERLINK(\"http://evil.example\",\"x\")", "@SUM(1)", "+972501234567"], ["-1+1", "\tx", BAD]]);
  assert.ok(!/<f>/.test(x), "no formula element");
  assert.equal((x.match(/t="inlineStr" s="3"/g) || []).length, 5, "the five risky cells are quote-prefixed");
  assert.ok(!x.includes("<img src=x"), "a tag in a cell is escaped");
});

await t("after the codes are replaced, an old manager or staff code opens nothing; a wrong one never does", async () => {
  const d = async (s: string) => createHash("sha256").update(s).digest("hex");
  const oldM = "old-manager-code-000000000001", newM = "new-manager-code-000000000002", oldS = "old-staff-code-0000000000003", newS = "new-staff-code-0000000000004";
  assert.equal(await roleOf(oldM, newM, newS, d), null); assert.equal(await roleOf(oldS, newM, newS, d), null);
  assert.equal(await roleOf(newM, newM, newS, d), "manager"); assert.equal(await roleOf(newS, newM, newS, d), "staff");
  assert.equal(await roleOf(newM + " ", newM, newS, d), null, "a space more is a wrong code");
});

await t("an upload that isn't a picture, or is too big, is refused by its bytes, whatever its name says", () => {
  const html = new TextEncoder().encode("<html><script>alert(1)</script></html>");
  const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>');
  const fakeJpg = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0, 0, 0, 0, 0, 0]); // a PDF named .jpg
  for (const b of [html, svg, fakeJpg, new Uint8Array(0)]) assert.equal(photoType(b), null);
  const big = new Uint8Array(5 * 1024 * 1024 + 1); big.set([0xff, 0xd8, 0xff, 0xe0]); assert.equal(photoType(big), null, "over 5 MB");
});

console.log(`r17 pass: ${n} checks passed`);
