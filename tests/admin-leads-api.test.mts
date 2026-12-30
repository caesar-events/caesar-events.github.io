// Leads' data for design's markup (admin/leads.js window.Leads): sort by waiting, counts, handler names; the made-up preview data.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const R = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const win: Record<string, unknown> = { fetch: async () => { throw new Error("a real call"); } };
const ctx: Record<string, unknown> = { window: win, localStorage: { getItem: () => "דנה", setItem() {} }, Intl, Date, Response, JSON, Math, setTimeout, clearTimeout, Promise, URL, Blob,
  document: { readyState: "complete", getElementById: () => null, addEventListener() {} }, crypto, Array, Object, Map, Set, String, say() {}, why: (e: Error) => e.message, ROLE: "staff", $: () => null, esc: (s: unknown) => String(s ?? "") };
ctx.addEventListener = () => {}; vm.createContext(ctx);
vm.runInContext(R("admin/demo.js"), ctx); // the made-up answers
ctx.call = async (action: string, body: Record<string, unknown> = {}) => { const r = await (win.fetch as (u: string, o: RequestInit) => Promise<Response>)("https://kizbawgcjjyhyvwvudgg.supabase.co/functions/v1/admin", { method: "POST", body: JSON.stringify({ action, ...body }) }); const d = await r.json(); if (!r.ok) throw Object.assign(new Error(d.error), { status: r.status }); return d; };
vm.runInContext(R("admin/leads.js"), ctx);
const L = win.Leads as Record<string, (...a: unknown[]) => unknown> & { rows: { id: string; idle: number; state: string; crm: string }[] };
await (L.load as () => Promise<void>)();
assert.equal(L.rows.length, 8);
const wait = (L.list as (o: object) => { idle: number; state: string }[])({ sort: "wait" });
assert.ok(wait.slice(-2).every((r) => r.state === "done") && (wait[0] as unknown as { crm: string }).crm === "new", "new ones nobody took first, closed last (the full order is checked below)");
assert.equal((L.list as (o: object) => unknown[])({ f: "stuck" }).length, 2); assert.equal((L.list as (o: object) => unknown[])({ f: "in_talk" }).length, 3);
const c = (L.counts as () => { new: number; crm: Record<string, number>; all: number })();
assert.equal(c.new, 2); assert.equal(c.all, 8); assert.equal(c.crm.in_talk, 3); assert.equal(c.crm.won, 1); assert.equal(c.crm.lost, 1);
assert.equal(JSON.stringify(L.handlers()), JSON.stringify(["יוסי", "מירב"]));
{ // one press takes a new lead: "בטיפול" with the one who pressed as its handler (coordinator 29.12)
  const nw = L.rows.find((r) => r.crm === "new" && !(r as unknown as { handler: string }).handler)!;
  await (vm.runInContext("takeLead", ctx) as (id: string) => Promise<unknown>)(nw.id); await (L.load as () => Promise<void>)();
  const got = L.rows.find((r) => r.id === nw.id) as unknown as { crm: string; handler: string };
  assert.equal(got.crm, "in_talk"); assert.equal(got.handler, "דנה");
  assert.ok(!R("admin/leads.js").includes(">לקחת לטיפול</button>"), "no 'take it' button on the card (Noam 30.12: no handler)");
  await (vm.runInContext("rowSave", ctx) as (id: string, c: object) => Promise<unknown>)(nw.id, { crm: "new", fields: { handler: "" } }); await (L.load as () => Promise<void>)();
}
const card = await (L.card as (id: string) => Promise<{ links: { tel: string; wa: string }; log: unknown[] }>)(L.rows[2].id);
// the buttons show in the preview (demo.js stops the tap itself, tests/admin-demo)
assert.deepEqual([card.links.tel, card.links.wa], ["tel:0500000003", "https://wa.me/972500000003"]); assert.equal(card.log.length, 3);
{ // "לבטל" in the "נשמר" line takes back the last change (coordinator 29.12); "לא נסגר" asks why in one step, and it can be skipped
  const fn = (k: string) => vm.runInContext(k, ctx) as (...a: unknown[]) => Promise<unknown>, row = (id: string) => L.rows.find((r) => r.id === id) as unknown as { crm: string; handler: string; note: string };
  const nw = L.rows.find((r) => r.crm === "new" && !(r as unknown as { handler: string }).handler)!;
  await fn("takeLead")(nw.id); await (L.load as () => Promise<void>)(); assert.equal(row(nw.id).crm, "in_talk");
  await fn("undoNow")(nw.id); await (L.load as () => Promise<void>)();
  assert.equal(row(nw.id).crm, "new", "undone: new again"); assert.equal(row(nw.id).handler, "", "and nobody handles it");
  const leadsJs = R("admin/leads.js");
  assert.ok(leadsJs.includes("else if(items.length===1)sayUndo('נשמר.',items[0].id)") && !/class="[^"]*\bundo\b[^"]*"[^>]*>לבטל<\/button>`\}?\s*<\/div>/.test(leadsJs.split("function cardHtml")[1] || ""), "the offer sits in the message line, not on the card");
  const id = L.rows.find((r) => r.crm === "in_talk")!.id;
  await fn("crmPick")(id, "lost"); await (L.load as () => Promise<void>)(); assert.equal(row(id).crm, "lost", "a status saves on change, no reason step (Noam 30.12)");
  await fn("undoNow")(id); await (L.load as () => Promise<void>)(); assert.equal(row(id).crm, "in_talk", "and the undo line still takes it back");

}
{ // the preview's specs fit their guests: a seat at a table for each guest (Noam 29.12), tables for 10, heaters by the CEO's ratio
  for (const r of L.rows) {
    const o = (await (ctx.call as (a: string, b: object) => Promise<{ orders: { guests: number; lines: { name: string; q: number }[] }[] }>)("orders", { id: r.id })).orders[0];
    const q = (w: string) => o.lines.find((x) => x.name.includes(w))!.q;
    assert.equal(o.guests, (r as unknown as { guests: number }).guests); assert.ok(o.guests <= 100, "the app is for up to 100 guests (Noam 29.12)"); assert.equal(q("כיסא"), o.guests); assert.ok(q("שולחן") * 10 >= o.guests); assert.equal(q("חימום"), Math.round(o.guests / 5));
  }
}
// a change stays in the page: saved, and the list shows it (coordinator 29.12)
const saved = await (L.save as (i: unknown[]) => Promise<{ ok: string[] }>)([{ id: L.rows[0].id, crm: "won" }]);
assert.deepEqual(saved.ok, [L.rows.find((r) => r.crm === "won" && r.state === "done" && r.idle === 0)!.id]);
ctx.appCall = (a: string, b: object) => (ctx.call as (a: string, b: object) => Promise<unknown>)(a, b);
assert.ok(((await (L.resend as (id: string) => Promise<{ ok: boolean }>)(L.rows[0].id)) as { ok: boolean }).ok);
// the order of "מי מחכה" (coordinator 29.12): new and nobody's first (oldest first), then a late call-back, then stuck in
// handling, then a call-back today, then the rest by waiting, closed last
{
  const now = Date.now(), ago = (h: number) => new Date(now - h * 36e5).toISOString(), T = (ctx.window as { Leads: { today: string } }).Leads.today;
  const yest = new Date(Date.parse(T + "T12:00:00Z") - 864e5).toISOString().slice(0, 10);
  const R = (id: string, o: Record<string, unknown>) => ({ id, at: ago(48), v: "", crm: "in_talk", handler: "יוסי", callback_on: "", stuck: false, idle: 0, state: "open", phone: "", name: id, ...o });
  L.rows.splice(0, L.rows.length,
    R("rest-old", { v: ago(30) }), R("closed", { crm: "won", state: "done" }), R("today", { callback_on: T }), R("new-young", { crm: "new", handler: "", at: ago(2) }),
    R("stuck", { stuck: true, idle: 4 }), R("late", { callback_on: yest }), R("new-old", { crm: "new", handler: "", at: ago(10) }), R("rest-new", { v: ago(1) }));
  const order = (L.list as (o: object) => { id: string }[])({ sort: "wait" }).map((r) => r.id);
  assert.deepEqual(order, ["new-old", "new-young", "late", "stuck", "today", "rest-old", "rest-new", "closed"], order.join(" "));
  assert.ok(String(L.ORDER_LINE).length < 120 && /חדשות בלי מטפל/.test(String(L.ORDER_LINE)), "the line above the list says it");
  // a phone found as +972, 972 or 0, with or without dashes
  L.rows.push(R("phone", { phone: "0561234567" }));
  for (const q of ["+972 56-123-4567", "972561234567", "056-123-4567", "0561234567", "4567"]) assert.deepEqual((L.list as (o: object) => { id: string }[])({ q }).map((r) => r.id), ["phone"], q);
}
// "לא ענו" with the call-back in one press: one save, both fields
{
  const sent: unknown[] = []; const call0 = ctx.call;
  ctx.call = async (action: string, body: Record<string, unknown>) => { if (action === "leads_set") { sent.push(body.items); return { results: [{ id: "x", code: 200 }] }; } return { leads: [], counts: {}, limits: {}, today: "2026-12-29" }; };
  vm.runInContext("LS.today='2026-12-29'", ctx);
  await (L.noAnswer as (id: string, w?: string) => Promise<unknown>)("x");
  assert.deepEqual(JSON.parse(JSON.stringify(sent[0])), [{ id: "x", seen: "", crm: "no_answer", fields: { callback_on: "2026-12-30" } }]);
  ctx.call = call0;
}
// the card's history (UX's walk 29.12): the arrival line stays under the log, the old status is read from both stored fields, one word
{
  const src = R("admin/leads.js");
  assert.ok(!src.includes('class="lpane lnotes"') && !src.includes('השם שלך<input'), "no notes and history block, no name box (Noam 30.12)");
  const li = (ctx.window as { Leads: { logText: (x: unknown) => string } }).Leads.logText({ at: new Date().toISOString(), by: "יוסי", before: { status: "new", follow_up: "in_talk" }, after: { status: "new", follow_up: "no_answer" } });
  assert.ok(li.includes("מצב: בטיפול ← לא ענו"), li);
}
// two people on one lead, and a dropped connection mid-note (coordinator 29.12): nothing typed is lost quietly
{
  const said: [string, string][] = []; ctx.say = (t: string, k: string) => said.push([t, k]);
  const form = { crm: { value: "in_talk" }, handler: { value: "דנה" }, cb: { value: "2026-12-31" }, note: { value: "ביקשו הצעה עם פטריות" }, querySelector: () => null };
  const fresh = { crm: { value: "" }, handler: { value: "" }, cb: { value: "" }, note: { value: "של יוסי" } };
  (ctx.document as Record<string, unknown>).querySelectorAll = () => [fresh];
  vm.runInContext("openLead=async()=>{};loadLeads=async()=>{}", ctx);
  L.rows.splice(0, L.rows.length, { id: "lead-1", v: "v1", crm: "new", handler: "", callback_on: "", note: "", at: new Date().toISOString(), idle: 0, state: "new", stuck: false } as never);
  ctx.call = async (a: string) => { if (a === "leads_set") return { ok: true, results: [{ id: "lead-1", code: 409, error: "stale", track: { handler: "יוסי", rep_note: "של יוסי" } }] }; return {}; };
  (ctx.cardSave as (f: unknown, id: string) => void)(form, "lead-1"); await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual([fresh.crm.value, fresh.handler.value, fresh.cb.value, fresh.note.value], ["in_talk", "דנה", "2026-12-31", "ביקשו הצעה עם פטריות"], "what she typed is back in the form");
  assert.ok(/יוסי עדכן/.test(said.at(-1)![0]) && said.at(-1)![1] === "bad");
  // the connection drops: the note stays in its field (no redraw) and the page says so
  ctx.call = async () => { throw new TypeError("Failed to fetch"); };
  await (ctx.leadAct as (id: string, a: string, r: boolean, t: string) => Promise<void>)("lead-1", "note", true, "x");
  assert.deepEqual(said.at(-1), ["ההערה לא נשמרה. היא נשארה בשדה, ואפשר לשמור שוב.", "bad"]);
  await (ctx.leadAct as (id: string, a: string, r: boolean) => Promise<void>)("lead-1", "call", false);
  assert.ok(/התקשרתי" לא נרשם/.test(said.at(-1)![0]), "a call that wasn't logged says so too");
  said.length = 0; (ctx.cardSave as (f: unknown, id: string) => void)(form, "lead-1"); await new Promise((r) => setTimeout(r, 20));
  assert.equal(said.at(-1)![1], "bad", "a save that didn't go out says so"); assert.equal(form.note.value, "ביקשו הצעה עם פטריות", "and the form keeps the text");
}
// the simpler page's data (admin-simpler.md 29.12)
{
  vm.runInContext("LS.today='2026-12-29';ROLE='staff'", ctx); ctx.ROLE = "staff";
  const R2 = (id: string, o: Record<string, unknown>) => ({ id, at: new Date().toISOString(), v: "", crm: "in_talk", handler: "יוסי", callback_on: "", stuck: false, idle: 0, state: "open", phone: "", name: id, ...o });
  L.rows.splice(0, L.rows.length, R2("a", { crm: "new", handler: "" }), R2("b", { callback_on: "2026-12-28" }), R2("c", {}), R2("d", { crm: "won", state: "done" }), R2("e", { crm: "lost", state: "done" }));
  assert.equal(JSON.stringify((L.FILTERS as unknown as string[][]).map((x) => x[0])), JSON.stringify(["todo", "new", "due", "closed"]));
  assert.deepEqual(JSON.parse(JSON.stringify((L.filterCounts as () => unknown)())), { todo: 3, new: 1, due: 1, closed: 2 });
  for (const [f, ids] of [["todo", "abc"], ["new", "a"], ["due", "b"], ["closed", "de"]] as const) assert.equal((L.list as (o: object) => { id: string }[])({ f }).map((r) => r.id).sort().join(""), ids, f);
  const ranges = (L.fileRanges as () => { k: string; from?: string; to?: string }[])();
  assert.equal(ranges.map((r) => r.k).join(), "week,month,90", "staff: no whole-year file");
  assert.deepEqual([ranges[0].from, ranges[0].to, ranges[1].from], ["2026-12-23", "2026-12-29", "2026-12-01"]);
  vm.runInContext("ROLE='manager'", ctx); assert.equal((L.fileRanges as () => { k: string }[])().at(-1)!.k, "all");
  // "להתקשר" asks: answered is one log line; not answered is a log line and "לא ענו" with the call-back, one press
  const calls: [string, unknown][] = [];
  ctx.call = async (a: string, b: Record<string, unknown>) => { calls.push([a, JSON.parse(JSON.stringify(b))]); return a === "leads_set" ? { results: [{ id: "c", code: 200, track: {}, status: "new" }] } : a === "leads" ? { leads: L.rows, counts: {}, limits: {}, today: "2026-12-29" } : { ok: true }; };
  vm.runInContext("loadLeads=async()=>{}", ctx);
  await (L.called as (id: string, a: boolean) => Promise<unknown>)("c", true);
  assert.deepEqual(calls.map((x) => x[0]), ["lead_act"]); assert.equal((calls[0][1] as { act: string }).act, "call_yes");
  calls.length = 0; await (L.called as (id: string, a: boolean, w: string) => Promise<unknown>)("c", false, "week");
  assert.equal(JSON.stringify(calls.map((x) => [x[0], (x[1] as { act?: string }).act ?? (x[1] as { items: { crm: string; fields: { callback_on: string } }[] }).items[0].fields.callback_on])), JSON.stringify([["lead_act", "call_no"], ["leads_set", "2027-01-05"]]));
  // a wrong press can be taken back, by the same person within the hour; the log then reads as if it wasn't there
  const now = new Date().toISOString(), log = [{ at: now, act: "wa", by: "דנה" }, { at: "2026-12-29T08:00:00Z", act: "call_yes", by: "יוסי" }];
  vm.runInContext("WHO='דנה'", ctx);
  calls.length = 0; await (L.undoLast as (id: string, l: unknown) => Promise<unknown>)("c", log);
  assert.deepEqual(calls[0], ["lead_act", { by: "דנה", id: "c", act: "undo", ref: now }]);
  assert.equal((L.visibleLog as unknown as (l: unknown) => { act: string }[])([{ at: "u", act: "undo", ref: now }, ...log]).map((x) => x.act).join(), "call_yes");
  // a status change taken back puts the old values back
  calls.length = 0; await (L.undoLast as (id: string, l: unknown) => Promise<unknown>)("c", [{ at: now, by: "דנה", before: { status: "new", follow_up: "in_talk", handler: "יוסי", callback_on: null }, after: { follow_up: "no_answer" } }]);
  assert.deepEqual((calls[0][1] as { items: unknown[] }).items[0], { id: "c", seen: "", crm: "in_talk", fields: { handler: "יוסי", callback_on: null } });
  await assert.rejects((L.undoLast as (id: string, l: unknown) => Promise<unknown>)("c", [{ at: "2026-12-29T01:00:00Z", act: "wa", by: "דנה" }]), /too_late/, "only within the hour");
  // deleting a customer from the card is the manager's
  vm.runInContext("ROLE='staff'", ctx);
  await assert.rejects((L.forget as (id: string, e: string) => Promise<unknown>)("c", "x@example.com"), /manager/);
  vm.runInContext("ROLE='manager'", ctx); calls.length = 0;
  await (L.forget as (id: string, e: string) => Promise<unknown>)("c", "x@example.com"); assert.deepEqual(calls[0], ["customer_forget", { id: "c", email: "x@example.com" }]);
}
{ // "פניות קודמות" is off the card (Noam 30.12: "מיותר"); "לקוח חוזר" on the row and in the rep's mail stays
  const js = R("admin/leads.js"); assert.ok(!js.includes("פניות קודמות:") && !js.includes("call('orders',{user:r.user})"), "no block, no extra call");
}
{ // Noam 30.12: "הכי פשוט מקום לעדכון סטטוס ליד וזהו בלי מי מטפל": no name, handler, call-back or days-waiting on the page; copy-all
  const js = R("admin/leads.js"), card = js.split("function cardHtml")[1].split("\nfunction ")[0], row = js.split("function rowHtml")[1].split("\nfunction ")[0];
  for (const w of ["handlerSel", "cbMenu", "takeLead", "lhow", "nextLine", "lnotes"]) assert.ok(!card.includes(w), "card: " + w);
  for (const w of ["handlerSel", "cbMenu", "waitText", "type=\"checkbox\""]) assert.ok(!row.includes(w), "row: " + w);
  assert.ok(!card.includes('class="lpic"') && card.includes("<b>הדמיה</b>") && card.includes('<img class="lprint"') && card.includes("dlPic(event,this)"), "the picture is a file row to open or download; print keeps it (Noam 30.12)");
  assert.ok(card.includes(">להעתיק את כל הפרטים</button>") && card.includes("copyPhone(this,'${esc(r.email)}')"), "copy-all, and the mail has its own copy");
  assert.equal(JSON.stringify((vm.runInContext("TABS", ctx) as string[][]).map((x) => x[0])), JSON.stringify(["all", "new", "in_talk", "no_answer", "won", "lost"]));
  vm.runInContext("AREA={sharon:'השרון וקיסריה'}", ctx);
  const t = (vm.runInContext("allText", ctx) as (r: object, s: object) => string)({ name: "דנה כהן", phone: "0500000001", email: "d@example.com", kind: "", event_date: "2027-03-04", guests: 40, area: "sharon" }, { no: "K-00001", details: "ליד הים", lines: [{ name: "כיסא לבן", q: 40 }] });
  assert.equal(t, "שם: דנה כהן\nטלפון: 0500000001\nמייל: d@example.com\nתאריך: 4.3.2027\nאורחים: 40\nאזור: השרון וקיסריה\nבקשה: ליד הים\nמספר בקשה: K-00001\nרשימה:\n- כיסא לבן × 40", t);
  assert.equal((vm.runInContext("dots", ctx) as (a: unknown[]) => string)([" ", "4.3", "", 40]), "4.3 · 40", "an empty event kind leaves no two dots");
  vm.runInContext("WHO='';ROLE='staff'", ctx); assert.equal((vm.runInContext("byWho", ctx) as () => string)(), "צוות", "a save with no typed name carries the code's role");
}
console.log("admin leads api: 40 checks passed");
