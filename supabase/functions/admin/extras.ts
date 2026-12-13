// What the rep's email says about an order that the orders table does not keep: the event type, the holiday,
// the chat's answers (when, where, food, seating) and the customer's name. The api saves the first three on the
// "order" event (props) next to the order's id; the name is in the customer's sign-up (user_metadata.name).
// Only known words get through, so nothing a phone sends can reach the back office as markup or as a long text.
export type AppNotes = { big: number; tight: string[]; nofit: string[]; sample: boolean };
// app: what the phone noticed (props.app, saved by the api from cleanAppNotes: catalog ids and a number), with the ids turned
// into the catalog's names; callback: why the customer asked a rep to call, in the rep email's words (UX rep audit 13.12)
export type Extras = { kind: string; holiday: string; details: string; name: string; callback: string; app: AppNotes | null };
const DETAIL_NAMES: Record<string, Record<string, string>> = { // same words as DETAIL_NAMES in api/deliver.ts
  season: { summer: "קיץ", mid: "אביב או סתיו", winter: "חורף" },
  time: { morning: "בבוקר", day: "ביום", evening: "בערב" },
  setting: { outdoor: "בחוץ", indoor: "בפנים", both: "בחוץ ובפנים" },
  food: { buffet: "מזנון", served: "הגשה לשולחנות", light: "כיבוד קל", none: "בלי אוכל" },
  seating: { full: "כולם יושבים ליד שולחנות", mixed: "חלק יושבים וחלק עומדים", standing: "רובם עומדים" },
};
const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, max) : "");
// only keys the maps themselves hold give a word, so "constructor" or "toString" never land in the admin text (code review 13.12)
const own = (m: Record<string, string>, k: string) => (Object.hasOwn(m, k) ? m[k] : "");
const word = (d: Record<string, unknown>, k: string) => (Object.hasOwn(DETAIL_NAMES, k) ? own(DETAIL_NAMES[k], str(d[k], 12)) : "");
// e.g. "קיץ, בערב · בחוץ · מזנון · חלק יושבים וחלק עומדים", as in the rep's email; then the chat's language, when it was not Hebrew
export function detailsText(d: unknown): string {
  if (!d || typeof d !== "object") return "";
  const o = d as Record<string, unknown>;
  const when = [word(o, "season"), word(o, "time")].filter(Boolean).join(", ");
  const lang = own({ en: "השיחה באנגלית", ru: "השיחה ברוסית", ar: "השיחה בערבית" }, str(o.lang, 4));
  // a call-back request is not here: the desk names its reason at the top of the card (callbackOf, UX rep audit 13.12)
  return [when, word(o, "setting"), word(o, "food"), word(o, "seating"), lang].filter(Boolean).join(" · ");
}
// Same words as CALLBACK_NAMES in api/deliver.ts. The desk names the reason, since a complaint or a cancel changes the call.
const CALLBACK_NAMES: Record<string, string> = { human: "בקשה לדבר עם נציג", upset: "הלקוח כתב בכעס", complaint: "תלונה", order: "הזמנה קיימת", cancel: "ביטול או החזר כספי" };
export function callbackOf(d: unknown): string {
  const c = d && typeof d === "object" && Array.isArray((d as Record<string, unknown>).callback) ? (d as Record<string, unknown>).callback as unknown[] : [];
  return [...new Set(c.map((k) => (typeof k === "string" ? own(CALLBACK_NAMES, k) : "")).filter(Boolean))].join(", ");
}
// The catalog ids the phone flagged, as the api's cleanAppNotes keeps them (same id shape as api/lines.ts ID)
const ID_RE = /^[a-z0-9][a-z0-9-]{1,39}$/;
export const appIds = (props: unknown): string[] => {
  const a = props && typeof props === "object" ? (props as Record<string, unknown>).app : null;
  if (!a || typeof a !== "object") return [];
  const o = a as Record<string, unknown>;
  return [...new Set([o.tight, o.nofit].flatMap((x) => (Array.isArray(x) ? x : [])).filter((i): i is string => typeof i === "string" && ID_RE.test(i)))].slice(0, 40);
};
export function appOf(props: unknown, nameOf: (id: string) => string = (id) => id): AppNotes | null {
  const a = props && typeof props === "object" ? (props as Record<string, unknown>).app : null;
  if (!a || typeof a !== "object") return null;
  const o = a as Record<string, unknown>;
  const list = (x: unknown) => [...new Set((Array.isArray(x) ? x : []).filter((i): i is string => typeof i === "string" && ID_RE.test(i)).slice(0, 20).map((i) => str(nameOf(i) || i, 60)).filter(Boolean))];
  const big = Math.round(Number(o.big)), tight = list(o.tight), nofit = list(o.nofit);
  const out = { big: big > 0 && big <= 5000 ? big : 0, tight, nofit, sample: o.sample === true && (tight.length > 0 || nofit.length > 0) };
  return out.big || tight.length || nofit.length ? out : null;
}
export function extrasOf(props: unknown, name: unknown, nameOf?: (id: string) => string): Extras {
  const p = props && typeof props === "object" ? props as Record<string, unknown> : {};
  return { kind: str(p.kind, 40), holiday: str(p.holiday, 40), details: detailsText(p.details), name: str(name, 60), callback: callbackOf(p.details), app: appOf(p, nameOf) };
}
