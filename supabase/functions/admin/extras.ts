// What the rep's email says about an order that the orders table does not keep: the event type, the holiday,
// the chat's answers (when, where, food, seating) and the customer's name. The api saves the first three on the
// "order" event (props) next to the order's id; the name is in the customer's sign-up (user_metadata.name).
// Only known words get through, so nothing a phone sends can reach the back office as markup or as a long text.
export type Extras = { kind: string; holiday: string; details: string; name: string };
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
export function extrasOf(props: unknown, name: unknown): Extras {
  const p = props && typeof props === "object" ? props as Record<string, unknown> : {};
  return { kind: str(p.kind, 40), holiday: str(p.holiday, 40), details: detailsText(p.details), name: str(name, 60) };
}
