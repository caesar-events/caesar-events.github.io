// Leads for Caesar's customer relations (leads.ts, xlsx.ts): the state of a lead, the date range, the file. Made-up customers only.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module"; const require = createRequire(import.meta.url);
import { LOST_REASONS, reasonOf, SUM_HEAD, summaryRows, withStuck, cleanLimits, counts, repFailed, crmOf, LIMITS, stuck, crmTo, idleDays, fileRows, leadRow, leadState, range, specRows, staffMayExport, FILE_HEAD } from "../supabase/functions/admin/leads.ts";
import { book, crc32, risky, sheetXml, workbook } from "../supabase/functions/admin/xlsx.ts";
let n = 0; const t = (name: string, f: () => void) => { try { f(); n++; } catch (e) { console.log("FAIL " + name); throw e; } };
const today = "2026-12-29";
t("a lead's state comes from what is stored: closed, late, today, in handling, new", () => {
  assert.equal(leadState("confirmed", null, today), "done"); assert.equal(leadState("cancelled", { callback_on: "2026-12-01" }, today), "done");
  assert.equal(leadState("new", { callback_on: "2026-12-28" }, today), "late"); assert.equal(leadState("new", { callback_on: today }, today), "today");
  assert.equal(leadState("new", { handler: "דנה" }, today), "open"); assert.equal(leadState("new", { follow_up: "no_answer" }, today), "open");
  assert.equal(leadState(null, null, today), "new"); assert.equal(leadState("new", { callback_on: "2027-01-05" }, today), "new");
  assert.deepEqual(counts(["new", "new", "late", "done"], [0, 3, 2, 9]), { new: 2, today: 0, late: 1, open: 0, done: 1, idle: 1 });
  assert.ok(stuck("new", 1, LIMITS) && !stuck("new", 0, LIMITS) && stuck("open", 3, LIMITS) && !stuck("open", 2, LIMITS) && !stuck("done", 99, LIMITS));
  assert.deepEqual(cleanLimits({ new_days: 2, open_days: 5 }), { new_days: 2, open_days: 5 });
  assert.equal(cleanLimits({ new_days: 0, open_days: 5 }), null); assert.equal(cleanLimits({ new_days: 1.5, open_days: 5 }), null);
});
t("five statuses on what is stored, so old rows read right; setting one writes the two fields", () => {
  assert.equal(crmOf("new", null), "new"); assert.equal(crmOf("new", "in_talk"), "in_talk"); assert.equal(crmOf(null, "no_answer"), "no_answer");
  assert.equal(crmOf("confirmed", "in_talk"), "won"); assert.equal(crmOf("paid", null), "won"); assert.equal(crmOf("cancelled", null), "lost");
  assert.deepEqual(crmTo("won", "paid"), { status: "paid", follow_up: null }); assert.deepEqual(crmTo("won", "new"), { status: "confirmed", follow_up: null });
  assert.deepEqual(crmTo("lost", "new"), { status: "cancelled", follow_up: null }); assert.deepEqual(crmTo("no_answer", "confirmed"), { status: "new", follow_up: "no_answer" });
  assert.deepEqual(crmTo("new", "new"), { status: "new", follow_up: null });
});
t("days without handling: from when it came in, or from its last follow-up change, by Israel days", () => {
  assert.equal(idleDays("2026-12-26T10:00:00Z", null, today), 3);
  assert.equal(idleDays("2026-12-20T10:00:00Z", "2026-12-28T22:30:00Z", today), 0); // 00:30 on the 29th in Israel
  assert.equal(idleDays("2026-12-29T08:00:00Z", null, today), 0);
});
t("a date range: Israel days, never after today, at most N days, the last 30 by default", () => {
  assert.deepEqual(range(undefined, undefined, today, 90), { from: "2026-11-30", to: today });
  assert.deepEqual(range("2026-12-01", "2027-02-01", today, 90), { from: "2026-12-01", to: today });
  assert.equal(range("2026-01-01", today, today, 90), null); assert.equal(range("2026-12-20", "2026-12-10", today, 90), null);
  assert.deepEqual(range("bad", "2026-12-10", today, 90), { from: "2026-11-11", to: "2026-12-10" });
});
const o = { id: "123e4567-e89b-12d3-a456-426614174000", created_at: "2026-12-29T08:00:00Z", status: "new", guests: 120, area: "center", event_date: "2027-03-14",
  name: "=HYPERLINK(\"http://evil.example\",\"x\")", phone: "0501234567", email: "dana@example.com", kind: "חתונה", track: { handler: "יוסי", callback_on: today, rep_note: "+972 לחזור" } };
t("a list line has what a rep needs and no price", () => {
  const r = leadRow(o, today);
  assert.equal(r.state, "today"); assert.equal(r.handler, "יוסי"); assert.equal(r.phone, "0501234567");
  assert.ok(!Object.keys(r).some((k) => /price|cost|total|ils/i.test(k)));
});
t("the file: Hebrew headers, phone as text with its 0, real dates, formulas never run", () => {
  const rows = fileRows([leadRow(o, today)]);
  assert.equal(rows[0][3], "0501234567"); assert.ok(rows[0][1] instanceof Date && rows[0][6] instanceof Date);
  const x = sheetXml(FILE_HEAD, rows);
  assert.ok(x.includes('rightToLeft="1"') && x.includes('state="frozen"') && x.includes("<autoFilter"));
  assert.ok(!/<f>/.test(x), "no formula element"); assert.ok(x.includes('t="inlineStr" s="3"'), "a risky text is quote-prefixed");
  for (const s of ["=1+1", "+972", "-5", "@x", "\tx", "\rx"]) assert.ok(risky(s), s);
  assert.ok(!risky("דנה") && !risky("050"));
});
t("a real .xlsx that LibreOffice opens, with the formula kept as text", () => {
  const f = workbook("לידים", FILE_HEAD, fileRows([leadRow(o, today)]));
  assert.equal(f[0], 0x50); assert.equal(f[1], 0x4b); assert.equal(crc32(new TextEncoder().encode("abc")), 0x352441c2);
  let soffice = ""; try { soffice = execFileSync("sh", ["-c", "command -v soffice || true"]).toString().trim(); } catch { /* none */ }
  if (!soffice) return; // the check needs LibreOffice; the shape checks above still run
  const dir = execFileSync("mktemp", ["-d"]).toString().trim();
  require("node:fs").writeFileSync(dir + "/l.xlsx", f);
  execFileSync(soffice, ["--headless", "--convert-to", "csv", "--outdir", dir, dir + "/l.xlsx"], { stdio: "ignore", timeout: 120000 });
  const csv = readFileSync(dir + "/l.csv", "utf8");
  assert.ok(csv.startsWith("מספר פנייה,נכנס,שם,טלפון")); assert.ok(csv.includes(",0501234567,")); assert.ok(csv.includes('"=HYPERLINK(""http://evil.example"",""x"")"'));
});
t("a spec file: name, count and reason per line, never a price", () => {
  assert.deepEqual(specRows([{ id: "ch", name: "כיסא", qty: 100, reason: "100 אורחים", price_ils: 9 }]), [["כיסא", 100, "100 אורחים"]]);
  assert.deepEqual(specRows(null), []);
});
t("the staff's files have one switch, on unless it says off", () => {
  assert.ok(staffMayExport(undefined) && staffMayExport("on")); assert.ok(!staffMayExport("off") && !staffMayExport(" OFF ") && !staffMayExport("0"));
});
const srv = readFileSync(new URL("../supabase/functions/admin/index.ts", import.meta.url), "utf8");
t("the server: switch, 10 files a day, 90 days and 500 rows, everything for the manager, a log line with no customer detail", () => {
  const a = srv.indexOf('if (b.action === "leads_xlsx" || b.action === "lead_xlsx")'), body = srv.slice(a, srv.indexOf('if (b.action === "catalog_list")', a));
  assert.ok(body.includes("staffMayExport(") && body.includes("FILES_PER_DAY") && body.includes("FILE_DAYS") && body.includes('if (all && role !== "manager")'));
  const log = body.slice(body.indexOf('name: "leads_export"'), body.indexOf('name: "leads_export"') + 200);
  assert.ok(!/phone|email|name:\s*r|address/.test(log.replace('name: "leads_export"', "")));
  assert.ok(srv.includes('if (seen !== null && seen !== String(cur?.updated_at ?? "")) return { code: 409, body: { error: "stale", track: cur ?? {}, status: status0 } };'));
  assert.ok(srv.includes('saveLead(String(b.id ?? ""), b.fields, "seen" in b ? String(b.seen ?? "") : null'));
  assert.ok(srv.includes('name: "lead_change"'));
});
t("the nightly cleanup keeps a lead's log while its spec exists, and the catalog's log", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261213_retention.sql", import.meta.url), "utf8");
  assert.ok(/e\.name = 'lead_change'\s+and exists \(select 1 from public\.orders o where o\.id::text = e\.props->>'order'\)/.test(sql));
  assert.ok(sql.includes("and e.name not in ('catalog_change', 'lead_limits');"));
});
t("a spec the rep never got by mail is flagged; a later good try or a no-fault failure is not", () => {
  const at = "2026-12-29T08:00:00Z", now = Date.parse("2026-12-29T09:00:00Z");
  assert.equal(repFailed("o1", at, [{ order_id: "o1", channel: "rep_mail", ok: false, detail: "500" }], now), true);
  assert.equal(repFailed("o1", at, [{ order_id: "o1", channel: "rep_mail", ok: false, detail: "500" }, { order_id: "o1", channel: "rep_mail", ok: true }], now), false);
  assert.equal(repFailed("o1", at, [{ order_id: "o1", channel: "rep_mail", ok: false, detail: "no customer email" }], now), false);
  assert.equal(repFailed("o1", at, [], now), true); assert.equal(repFailed("o1", at, [], Date.parse(at) + 5 * 60e3), false);
  assert.equal(repFailed("o1", at, [{ order_id: "o2", channel: "rep_mail", ok: true }], now), true);
});
t("a lost lead's reason is the start of its note, the same five words on the page and in the file", () => {
  assert.equal(reasonOf("סיבה: תאריך תפוס. ביקשו בשבוע אחר"), "תאריך תפוס"); assert.equal(reasonOf("סיבה: אחר"), "אחר");
  assert.equal(reasonOf("סיבה: משהו אחר. x"), ""); assert.equal(reasonOf("ביקשו סיבה: אחר"), "");
  const page = readFileSync("admin/leads.js", "utf8");
  assert.ok(page.includes(`const LOST_REASONS=${JSON.stringify(LOST_REASONS).replace(/"/g, "'")}`), "same list in admin/leads.js");
  const head = FILE_HEAD.indexOf("סיבה (אם לא נסגר)"); assert.ok(head > 0);
  const base = leadRow({ id: "00000000-1", created_at: "2026-12-20T10:00:00Z", status: "cancelled", track: { rep_note: "סיבה: הזמינו במקום אחר. " } } as never, "2026-12-29");
  assert.equal(fileRows([base])[0][head], "הזמינו במקום אחר");
  const won = leadRow({ id: "00000000-2", created_at: "2026-12-20T10:00:00Z", status: "paid", track: { rep_note: "סיבה: אחר" } } as never, "2026-12-29");
  assert.equal(fileRows([won])[0][head], "", "only a lost lead shows a reason");
  assert.equal(fileRows([base])[0].length, FILE_HEAD.length);
});
t("the leads file opens on a one-look summary (coordinator 29.12): counts by status, handler, kind and lost reason, real dates", () => {
  const mk = (id: string, status: string, track: unknown) => withStuck(leadRow({ id, created_at: "2026-12-20T10:00:00Z", status, guests: 100, area: "מרכז", event_date: null, name: "x", phone: "050", email: "", kind: "חתונה", track } as never, "2026-12-29"), LIMITS);
  const rows = [mk("00000000-1", "new", null), mk("00000000-2", "paid", { handler: "יוסי" }), mk("00000000-3", "cancelled", { handler: "יוסי", rep_note: "סיבה: תאריך תפוס. " }), mk("00000000-4", "new", { handler: "מירב", follow_up: "in_talk" })];
  const sum = summaryRows(rows, "2026-12-01", "2026-12-29"), get = (k: string) => sum.find((r) => r[0] === k)?.[1];
  assert.ok(get("מתאריך") instanceof Date && get("עד תאריך") instanceof Date);
  assert.deepEqual([get("פניות"), get("חדש"), get("בטיפול"), get("נסגר"), get("לא נסגר"), get("אחוז שנסגרו מתוך מה שהוכרע")], [4, 1, 1, 1, 1, "50%"]);
  assert.equal(get("  יוסי"), undefined, "no line by handler (Noam 30.12)"); assert.equal(get("  תאריך תפוס"), 1); assert.equal(get("  חתונה"), 4);
  assert.ok(!FILE_HEAD.some((h) => /מטפל|לחזור|הערה|ימים בלי/.test(h)), "no handler, call-back, note or days-waiting column");
  assert.equal(fileRows([{ ...rows[0], area: "sharon" }])[0][8], "השרון וקיסריה", "the area in Hebrew, also on an old lead");
  assert.ok(!sum.flat().some((v) => typeof v === "string" && /₪|מחיר|050/.test(v)), "no price and no customer's details in the summary");
  const f = book([{ name: "סיכום", head: SUM_HEAD, rows: sum, filter: false }, { name: "לידים", head: FILE_HEAD, rows: fileRows(rows) }]);
  const txt = new TextDecoder("latin1").decode(f);
  assert.ok(txt.includes("xl/worksheets/sheet2.xml") && txt.includes('localSheetId="1"') && !txt.includes('localSheetId="0" hidden'), "the list sheet has the filter, the summary none");
  assert.ok(txt.includes('fitToWidth="1"') && txt.includes("_xlnm.Print_Titles"), "printed: one page wide, the header on each page");
});
console.log(`admin leads: ${n} checks passed`);
