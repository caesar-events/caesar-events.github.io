// Rep follow-up on a spec: who is handling it, where the call stands, when to call back, a short note.
// Stored in public.order_followups (supabase/migrations/20261212_order_followups.sql). Until that migration
// runs on the live database the table is missing: the admin function then reports tracking off and the
// back office shows specs without these controls, exactly as before.
export const TRACK_COLS = ["handler", "follow_up", "callback_on", "rep_note"] as const;
export const FOLLOW_UPS = ["in_talk", "no_answer"] as const;

// The date in Israel, as YYYY-MM-DD, since callback dates are the rep's calendar days.
export const todayIL = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(now);

// True when a database error only means the follow-up table (or one of its columns) isn't there yet.
export function missingTable(err: { code?: string; message?: string } | null | undefined) {
  if (!err) return false;
  return ["42P01", "PGRST205", "42703", "PGRST204"].includes(String(err.code || "")) || /does not exist|schema cache/i.test(String(err.message || ""));
}

// the cut never leaves half an emoji (nor does a malformed request): half of one is no text, and the database refuses the whole save (26.12)
const plain = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max).replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, "").trim() : "");
const dayNo = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86400000;

// Checks the fields a rep may change and returns the cleaned set, or an error code.
// Only the fields sent are changed; an empty value clears that field.
export function cleanTrack(f: Record<string, unknown>, today: string): Record<string, string | null> | string {
  const set: Record<string, string | null> = {};
  if ("handler" in f) set.handler = plain(f.handler, 40) || null;
  if ("follow_up" in f) {
    const v = f.follow_up === null ? "" : String(f.follow_up);
    if (v && !(FOLLOW_UPS as readonly string[]).includes(v)) return "follow_up";
    set.follow_up = v || null;
  }
  if ("callback_on" in f) {
    const v = f.callback_on === null ? "" : String(f.callback_on);
    if (v) {
      const ms = Date.parse(v + "T12:00:00Z");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== v) return "callback_on";
      const gap = dayNo(v) - dayNo(today);
      if (gap < -1 || gap > 366) return "callback_on";
    }
    set.callback_on = v || null;
  }
  if ("rep_note" in f) set.rep_note = plain(f.rep_note, 300) || null;
  return Object.keys(set).length ? set : "input";
}

// "overdue", "today" or "" for a callback date, against today's date in Israel.
export function dueOf(callback_on: unknown, today: string) {
  const v = typeof callback_on === "string" ? callback_on.slice(0, 10) : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return "";
  return v < today ? "overdue" : v === today ? "today" : "";
}
