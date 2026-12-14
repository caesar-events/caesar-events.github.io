// What the rep's email says about an order that the orders table does not keep: the event type, the holiday,
// the chat's answers (when, where, food, seating) and the customer's name. The api saves the first three on the
// "order" event (props) next to the order's id; the name is in the customer's sign-up (user_metadata.name).
// Only known words get through, so nothing a phone sends can reach the back office as markup or as a long text.
export type ChatTurn = { q: string; a: string; typed: boolean };
export type ChatQuote = { text: string; lang: "" | "en" | "ru" | "ar" };
// brief: the short Hebrew lines the api wrote from the chat (worries, things outside the catalog); quotes: up to three of the
// customer's typed words with their language; chat: the full chat, one tap away on the rep page (rep brief, 13.12)
export type Extras = { kind: string; holiday: string; details: string; name: string; brief: string[]; quotes: ChatQuote[]; chat: ChatTurn[] };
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
// e.g. "קיץ, בערב · בחוץ · מזנון · חלק יושבים וחלק עומדים", as in the rep's email; then the chat's language and a call-back request, when there were any
export function detailsText(d: unknown): string {
  if (!d || typeof d !== "object") return "";
  const o = d as Record<string, unknown>;
  const when = [word(o, "season"), word(o, "time")].filter(Boolean).join(", ");
  const lang = own({ en: "השיחה באנגלית", ru: "השיחה ברוסית", ar: "השיחה בערבית" }, str(o.lang, 4));
  const back = Array.isArray(o.callback) && o.callback.some((c) => ["human", "upset", "complaint", "order", "cancel"].includes(c as string)) ? "ביקש שנציג יחזור אליו" : "";
  const fell = own({ slow: "הצ'אט החכם לא ענה", down: "הצ'אט החכם לא ענה", cap: "הצ'אט החכם לא ענה", offline: "הצ'אט החכם לא ענה", cut: "הצ'אט החכם לא ענה" }, str(o.fallback, 8)); // fallback, 13.12
  return [when, word(o, "setting"), word(o, "food"), word(o, "seating"), lang, back, fell].filter(Boolean).join(" · ");
}
// The chat's own text: also no direction marks, so a typed line cannot turn the rest of the card around
const txt = (v: unknown, max: number) => str(typeof v === "string" ? v.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "") : v, max);
const list = (v: unknown, n: number) => (Array.isArray(v) ? v.slice(0, n) : []);
// same sentences as briefLines in api/chatbrief.ts (a test holds the two together)
export const BRIEF_HEADS = { worries: "חששות שעלו בשיחה", outside: "הוזכר בשיחה ולא נמצא בקטלוג" };
export function chatOf(p: Record<string, unknown>): Pick<Extras, "brief" | "quotes" | "chat"> {
  const b = p.brief && typeof p.brief === "object" ? p.brief as Record<string, unknown> : {};
  const words = (k: "worries" | "outside") => list(b[k], 8).map((x) => txt(x, 40)).filter(Boolean);
  const brief = (["worries", "outside"] as const).map((k) => words(k).length ? `${BRIEF_HEADS[k]}: ${words(k).join(", ")}.` : "").filter(Boolean);
  const quotes = list(b.quotes, 3).map((x) => { const o = x && typeof x === "object" ? x as Record<string, unknown> : {}; return { text: txt(o.text, 140), lang: own({ en: "en", ru: "ru", ar: "ar" }, str(o.lang, 4)) as ChatQuote["lang"] }; }).filter((x) => x.text);
  const chat = list(p.chat, 40).map((x) => { const o = x && typeof x === "object" ? x as Record<string, unknown> : {}; return { q: txt(o.q, 200), a: txt(o.a, 300), typed: o.free === 1 || o.free === true }; }).filter((x) => x.a);
  return { brief, quotes, chat };
}
export function extrasOf(props: unknown, name: unknown): Extras {
  const p = props && typeof props === "object" ? props as Record<string, unknown> : {};
  return { kind: str(p.kind, 40), holiday: str(p.holiday, 40), details: detailsText(p.details), name: str(name, 60), ...chatOf(p) };
}
