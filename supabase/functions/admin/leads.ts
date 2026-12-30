// Leads for Caesar's customer relations (Noam 29.12: "שהקשרי לקוחות שלהם ידעו להיכנס ולטפל בליד כמו שצריך"). A lead is a
// spec a customer sent (one orders row); someone who only signed up is not one. Its state is worked out from what is already
// stored, with no database change: the order's status and its follow-up row (order_followups: handler, follow_up, callback_on,
// rep_note, updated_at). Code's conditions 16 to 23 (caesar/day-29-12/catalog-admin-conditions.md).
import type { Cell } from "./xlsx.ts";

export type LeadState = "new" | "today" | "late" | "open" | "done";
export const STATE_HE: Record<LeadState, string> = { new: "חדש", today: "לחזור היום", late: "לחזור, עבר המועד", open: "בטיפול", done: "סגור" };
export const ORDER_HE: Record<string, string> = { new: "פתוח", confirmed: "אושר", paid: "שולם", cancelled: "בוטל" };
export const FOLLOW_HE: Record<string, string> = { in_talk: "בשיחה", no_answer: "לא ענה" };
export type Track = { handler?: string | null; follow_up?: string | null; callback_on?: string | null; rep_note?: string | null; updated_at?: string | null };

// closed when the order was confirmed, paid or cancelled; a call-back date decides today or late; anyone handling it, or a
// follow-up mark, is "in handling"; otherwise it is new
export function leadState(status: string | null | undefined, t: Track | null | undefined, today: string): LeadState {
  if (status && status !== "new") return "done";
  const cb = t?.callback_on || "";
  if (cb && cb < today) return "late";
  if (cb && cb === today) return "today";
  if (t?.handler || t?.follow_up) return "open";
  return "new";
}
export function counts(states: LeadState[], idle: number[] = [], lim: Limits = LIMITS) {
  const c: Record<LeadState | "idle", number> = { new: 0, today: 0, late: 0, open: 0, done: 0, idle: 0 };
  states.forEach((s, i) => { c[s]++; if (stuck(s, idle[i] ?? 0, lim)) c.idle++; });
  return c;
}
// when a lead counts as stuck (the CRM sketch, Noam 29.12): a new one after new_days, one in handling after open_days without an
// update; the manager changes both (lead_limits_set), kept as the newest "lead_limits" row in events, no database change
export type Limits = { new_days: number; open_days: number };
export const LIMITS: Limits = { new_days: 1, open_days: 3 };
export function cleanLimits(v: unknown): Limits | null {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>, a = Number(o.new_days), b = Number(o.open_days);
  return Number.isInteger(a) && Number.isInteger(b) && a >= 1 && a <= 30 && b >= 1 && b <= 60 ? { new_days: a, open_days: b } : null;
}
export const stuck = (s: LeadState, idle: number, lim: Limits) => s === "new" ? idle >= lim.new_days : s === "open" || s === "today" || s === "late" ? idle >= lim.open_days : false;

// the date range a list or a file covers: Israel days, from at most 90 days back for a file (365 for the manager's "everything"),
// to no later than today; a bad or missing range is the last 30 days
export function range(from: unknown, to: unknown, today: string, maxDays: number): { from: string; to: string } | null {
  const ok = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v + "T12:00:00Z"));
  const day = (d: string) => Date.parse(d + "T12:00:00Z") / 864e5;
  const t = ok(to) && (to as string) <= today ? (to as string) : today;
  const f = ok(from) ? (from as string) : new Date((day(t) - 29) * 864e5).toISOString().slice(0, 10);
  if (f > t || day(t) - day(f) + 1 > maxDays) return null;
  return { from: f, to: t };
}
// the UTC instants of an Israel-day range, for the created_at query (Israel is UTC+2 in winter, +3 in summer: 21:00 UTC the day
// before is safe for the start, and the end is the next day's 00:00 in Israel, so the edges are cut again by ilDay afterwards)
export const bounds = (r: { from: string; to: string }) => ({
  gte: new Date(Date.parse(r.from + "T00:00:00Z") - 3 * 3600e3).toISOString(),
  lt: new Date(Date.parse(r.to + "T00:00:00Z") + 24 * 3600e3).toISOString(),
});

export type LeadIn = {
  id: string; created_at: string; status: string | null; guests: number | null; area: string | null; event_date: string | null;
  name: string; phone: string; email: string; kind: string; track: Track | null;
};
// one short line of the list (and of the file): what a rep needs, nothing more; no price, no cost, no chat text
export function leadRow(o: LeadIn, today: string) {
  return { id: o.id, at: o.created_at, name: o.name, phone: o.phone, email: o.email, kind: o.kind, event_date: o.event_date, guests: o.guests,
    area: o.area, state: leadState(o.status, o.track, today), status: o.status || "new", handler: o.track?.handler || "",
    follow_up: o.track?.follow_up || "", callback_on: o.track?.callback_on || "", note: o.track?.rep_note || "", v: o.track?.updated_at || "",
    crm: crmOf(o.status, o.track?.follow_up), idle: idleDays(o.created_at, o.track?.updated_at, today) };
}
export function withStuck<T extends { state: LeadState; idle: number }>(r: T, lim: Limits) {
  return { ...r, stuck: stuck(r.state, r.idle, lim) };
}
export type LeadRow = ReturnType<typeof leadRow>;

// The five statuses a salesperson sets (Noam 29.12: "יותר לכיוון ה-CRM"), on what is stored today, so old rows read right:
// follow_up holds only in_talk or no_answer (its table's check), orders.status new, confirmed, paid or cancelled.
export const CRM = ["new", "in_talk", "no_answer", "won", "lost"] as const;
export type Crm = (typeof CRM)[number];
export const CRM_HE: Record<Crm, string> = { new: "חדש", in_talk: "בטיפול", no_answer: "לא ענו", won: "נסגר", lost: "לא נסגר" };
export function crmOf(status: string | null | undefined, followUp: string | null | undefined): Crm {
  if (status === "confirmed" || status === "paid") return "won";
  if (status === "cancelled") return "lost";
  return followUp === "in_talk" ? "in_talk" : followUp === "no_answer" ? "no_answer" : "new";
}
// what a status means for the two stored fields; paid stays paid when "won" is set again
export function crmTo(c: Crm, status: string | null | undefined): { status: string; follow_up: string | null } {
  if (c === "won") return { status: status === "paid" ? "paid" : "confirmed", follow_up: null };
  if (c === "lost") return { status: "cancelled", follow_up: null };
  return { status: "new", follow_up: c === "new" ? null : c };
}
// days since anyone touched it: from when it came in for a new one, else from its follow-up row's last change (Israel days)
export function idleDays(createdAt: string, updatedAt: string | null | undefined, today: string): number {
  const d = (iso: string) => Date.parse(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date(iso)) + "T12:00:00Z") / 864e5;
  const last = updatedAt && !isNaN(Date.parse(updatedAt)) ? updatedAt : createdAt;
  return Math.max(0, Math.round(Date.parse(today + "T12:00:00Z") / 864e5 - d(last)));
}
// one entry of a lead's log (events "lead_change"): a change of the follow-up, or "התקשרתי", "נשלח וואטסאפ", a note
// (29.12, the simpler back office) "להתקשר" asks "ענו / לא ענו" and logs that; WhatsApp and mail log that they were opened,
// never that a message went; "undo" takes back one of these presses (ref: its time), by the same person within the hour
export const ACTS = { call: "התקשרתי", call_yes: "התקשרתי, ענו", call_no: "התקשרתי, לא ענו", wa: "נפתח וואטסאפ", mail: "נפתח מייל", note: "הערה", undo: "בוטל" } as const;
export const UNDOABLE = ["call", "call_yes", "call_no", "wa", "mail", "note"];

// why a lead was lost (UX 29.12): one of five, kept as the start of the rep's note, "סיבה: תאריך תפוס. ..." (no new column)
export const LOST_REASONS = ["תאריך תפוס", "הזמינו במקום אחר", "לא רלוונטי יותר", "לא ענו", "אחר"] as const;
const REASON_RE = new RegExp(`^סיבה: (${LOST_REASONS.join("|")})(?:\\. |\\.?$)`);
export const reasonOf = (note: string | null | undefined): string => REASON_RE.exec(String(note || ""))?.[1] || "";
// Noam 30.12: the page is for pulling a lead's details, not a CRM, so the file has no handler, call-back, note or days-waiting
export const FILE_HEAD = ["מספר פנייה", "נכנס", "שם", "טלפון", "מייל", "סוג האירוע", "תאריך האירוע", "אורחים", "אזור", "סטטוס", "סיבה (אם לא נסגר)"];
// the app's area codes as the page shows them (admin.html AREA); a lead that already has a Hebrew area keeps it
export const AREA_HE: Record<string, string> = { sharon: "השרון וקיסריה", center: "גוש דן והמרכז", jlm: "ירושלים והסביבה", far: "צפון / דרום" };
export const areaHe = (a: string | null | undefined): string => AREA_HE[String(a || "")] || String(a || "");
const asDate = (v: string | null | undefined): Date | null => (v && !isNaN(Date.parse(v)) ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? v + "T12:00:00Z" : v) : null);
export function fileRows(rows: LeadRow[]): Cell[][] {
  return rows.map((r) => [r.id.slice(0, 8), asDate(r.at), r.name, r.phone, r.email, r.kind, asDate(r.event_date), r.guests ?? null, areaHe(r.area),
    CRM_HE[r.crm], r.crm === "lost" ? reasonOf(r.note) : ""]);
}
// the leads file's first sheet: what the period comes to, at one look (coordinator 29.12: the CEO opens the file and sees it).
// Counts only, from the same rows as the list sheet; never a price or a customer's details.
export const SUM_HEAD = ["מה", "כמה"];
export function summaryRows(rows: (LeadRow & { stuck?: boolean })[], from: string, to: string): Cell[][] {
  const n = (f: (r: LeadRow & { stuck?: boolean }) => boolean) => rows.filter(f).length, by = (k: (r: LeadRow) => string) => {
    const m = new Map<string, number>(); for (const r of rows) { const v = k(r); if (v) m.set(v, (m.get(v) || 0) + 1); } return [...m].sort((a, b) => b[1] - a[1]); };
  const won = n((r) => r.crm === "won"), lost = n((r) => r.crm === "lost"), out: Cell[][] = [
    ["מתאריך", asDay(from)], ["עד תאריך", asDay(to)], ["פניות", rows.length],
    ...(["new", "in_talk", "no_answer", "won", "lost"] as const).map((c) => [CRM_HE[c], n((r) => r.crm === c)] as Cell[]),
    ["אחוז שנסגרו מתוך מה שהוכרע", won + lost ? `${Math.round((100 * won) / (won + lost))}%` : "אין עדיין"],
    ["", null],
    ["לפי סוג אירוע", null], ...by((r) => r.kind || "לא צוין").map(([k, v]) => [`  ${k}`, v] as Cell[]),
  ];
  const why = by((r) => (r.crm === "lost" ? reasonOf(r.note) || "בלי סיבה" : ""));
  if (why.length) out.push(["", null], ["למה לא נסגר", null], ...why.map(([k, v]) => [`  ${k}`, v] as Cell[]));
  return out;
}
const asDay = (d: string): Date | string => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(d + "T12:00:00Z") : d); // a real date, so it reads right in a right-to-left cell
// one customer's spec as a file: the event, then a row per line of the list (name, how many, why); never a price
export const SPEC_HEAD = ["פריט", "כמות", "הערה"];
export function specRows(lines: unknown): Cell[][] {
  if (!Array.isArray(lines)) return [];
  return lines.slice(0, 400).map((l) => {
    const x = (l && typeof l === "object" ? l : {}) as Record<string, unknown>, q = Number(x.qty ?? x.q);
    return [String(x.name ?? x.id ?? "").slice(0, 120), Number.isFinite(q) ? q : null, String(x.reason ?? "").slice(0, 200)];
  });
}
// whether the staff code may download files: on unless LEADS_EXPORT_STAFF says off (one switch, Caesar can turn it off alone)
export const staffMayExport = (v: string | undefined) => !/^(off|0|no|false)$/i.test((v || "").trim());
// whether the rep never got the spec by mail (coordinator 29.12: "a customer nobody heard about"): a failed rep_mail try that no
// later try delivered, or no try at all ten minutes after the spec came in. A failure that is no fault (no customer email, the
// test copy's list) doesn't count, as in deliveries.ts.
export function repFailed(orderId: string, createdAt: string, rows: { order_id: unknown; channel: unknown; ok: unknown; detail?: unknown }[], now = Date.now()) {
  const mine = rows.filter((r) => String(r.order_id) === orderId && r.channel === "rep_mail");
  if (mine.some((r) => r.ok === true)) return false;
  if (mine.some((r) => r.ok === false && !/^(no customer email|test server:)/.test(String(r.detail ?? "")))) return true;
  return !mine.length && now - Date.parse(createdAt) > 10 * 60e3;
}
export const FILES_PER_DAY = 10, FILE_ROWS = 500, FILE_DAYS = 90, ALL_DAYS = 365, ALL_ROWS = 5000;
