// Rep follow-up in the back office (supabase/functions/admin/track.ts) and its migration file.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanTrack, dueOf, missingTable, todayIL, TRACK_COLS, FOLLOW_UPS } from "../supabase/functions/admin/track.ts";

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; };
const today = "2026-12-12";

t("only the fields sent are changed, and empty values clear them", () => {
  assert.deepEqual(cleanTrack({ handler: "  דנה  " }, today), { handler: "דנה" });
  assert.deepEqual(cleanTrack({ handler: "", follow_up: "", callback_on: "", rep_note: "" }, today), { handler: null, follow_up: null, callback_on: null, rep_note: null });
  assert.equal(cleanTrack({}, today), "input");
  assert.equal(cleanTrack({ other: 1 }, today), "input");
});
t("call state is one of the known values", () => {
  for (const v of FOLLOW_UPS) assert.deepEqual(cleanTrack({ follow_up: v }, today), { follow_up: v });
  assert.equal(cleanTrack({ follow_up: "paid" }, today), "follow_up");
  assert.deepEqual(cleanTrack({ follow_up: null }, today), { follow_up: null });
});
t("callback date: a real day, from yesterday to a year ahead", () => {
  assert.deepEqual(cleanTrack({ callback_on: "2026-12-14" }, today), { callback_on: "2026-12-14" });
  assert.deepEqual(cleanTrack({ callback_on: "2026-12-11" }, today), { callback_on: "2026-12-11" });
  assert.equal(cleanTrack({ callback_on: "2026-12-10" }, today), "callback_on");
  assert.equal(cleanTrack({ callback_on: "2028-01-01" }, today), "callback_on");
  assert.equal(cleanTrack({ callback_on: "2026-02-30" }, today), "callback_on");
  assert.equal(cleanTrack({ callback_on: "14.12.2026" }, today), "callback_on");
  assert.equal(cleanTrack({ callback_on: "2026-13-45" }, today), "callback_on");
  assert.equal(cleanTrack({ callback_on: "2026-00-00" }, today), "callback_on");
});
t("names and notes are plain text, capped", () => {
  const r = cleanTrack({ handler: "<b>יוסי</b>\n" + "x".repeat(60), rep_note: "שורה\u0000א<script>" + "y".repeat(400) }, today) as Record<string, string>;
  assert.ok(!/[<>\u0000-\u001f]/.test(r.handler + r.rep_note));
  assert.ok(r.handler.length <= 40 && r.rep_note.length <= 300);
  assert.equal(r.handler.slice(0, 9), "b יוסי /b");
});
t("due: overdue, today, or nothing", () => {
  assert.equal(dueOf("2026-12-11", today), "overdue");
  assert.equal(dueOf("2026-12-12", today), "today");
  assert.equal(dueOf("2026-12-13", today), "");
  assert.equal(dueOf(null, today), "");
  assert.equal(dueOf("soon", today), "");
});
t("a missing table or column switches tracking off; other errors don't", () => {
  assert.ok(missingTable({ code: "42P01", message: 'relation "public.order_followups" does not exist' }));
  assert.ok(missingTable({ code: "PGRST205", message: "Could not find the table 'public.order_followups' in the schema cache" }));
  assert.ok(missingTable({ code: "42703" }));
  assert.ok(!missingTable({ code: "57014", message: "canceling statement due to statement timeout" }));
  assert.ok(!missingTable(null));
});
t("today is the date in Israel", () => {
  assert.equal(todayIL(new Date("2026-12-12T22:30:00Z")), "2026-12-13");
  assert.equal(todayIL(new Date("2026-12-12T21:30:00Z")), "2026-12-12");
});
t("the migration creates exactly the columns the function reads, staff-only", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261212_order_followups.sql", import.meta.url), "utf8");
  for (const c of TRACK_COLS) assert.match(sql, new RegExp(`^\\s+${c} `, "m"), c);
  for (const v of FOLLOW_UPS) assert.ok(sql.includes(`'${v}'`), v);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on public\.order_followups from anon, authenticated/);
  assert.doesNotMatch(sql, /create policy/i);
  assert.doesNotMatch(sql, /alter table public\.orders/i);
});
t("the back office shows the controls only when the server says tracking is on", () => {
  const html = readFileSync(new URL("../admin.html", import.meta.url), "utf8");
  assert.match(html, /TR=!!res\.tracking/);
  assert.match(html, /\$\{TR\?trackForm\(o\):''\}/);
  const fn = readFileSync(new URL("../supabase/functions/admin/index.ts", import.meta.url), "utf8");
  assert.match(fn, /b\.action === "order_track"/);
  assert.match(fn, /error: "not_ready" }, 409/);
});
console.log(`${n} tests passed`);
