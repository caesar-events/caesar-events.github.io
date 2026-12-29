// What the rep's email says about an order that the orders table does not keep: the event type, the holiday,
// the chat's answers (when, where, food, seating) and the customer's name. The api saves the first three on the
// "order" event (props) next to the order's id; the name is in the customer's sign-up (user_metadata.name).
// Only known words get through, so nothing a phone sends can reach the back office as markup or as a long text.
export type ChatTurn = { q: string; a: string; typed: boolean };
export type ChatQuote = { text: string; lang: "" | "en" | "ru" | "ar" };
export type AppNotes = { big: number; tight: string[]; nofit: string[]; sample: boolean; more: number; photo?: string }; // more: site pieces past the 60 a request takes (25.12, as the rep mail)
// brief: the short Hebrew lines the api wrote from the chat (worries, things outside the catalog); quotes: up to three of the
// customer's typed words with their language; chat: the full chat, one tap away on the rep page (rep brief, 13.12).
// app: what the phone noticed (props.app, saved by the api from cleanAppNotes: catalog ids and a number), with the ids turned
// into the catalog's names; callback: why the customer asked a rep to call, in the rep email's words (UX rep audit 13.12)
export type Extras = { kind: string; kind_said: string; holiday: string; details: string; lang: "" | "en" | "ru" | "ar"; name: string; from: string; callback: string; app: AppNotes | null; brief: string[]; quotes: ChatQuote[]; chat: ChatTurn[]; gone?: string[]; zero?: string[] };
// where the customer came from (api saves "from" and, for Caesar's site, "place"; UX 14.12)
export const FROM_NAMES: Record<string, string> = { ad: "מודעה", site: "האתר של קיסר", rep: "קישור מנציג" };
const PLACE_NAMES: Record<string, string> = { home: "עמוד הבית", header: "הכותרת", product: "עמוד מוצר", thanks: "אחרי צור קשר" };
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
// the chat's language as a code, for the WhatsApp opening line in the customer's language (admin.html waTo, 26.12)
export const chatLang = (d: unknown): Extras["lang"] => (d && typeof d === "object" ? own({ en: "en", ru: "ru", ar: "ar" }, str((d as Record<string, unknown>).lang, 4)) as Extras["lang"] : "");
// (29.12) as the rep's mail (api/deliver.ts): with a real event date the season word stays out, so a mid-April evening never reads "חורף"
const hasDay = (iso: unknown) => /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(typeof iso === "string" ? iso : "");
export function detailsText(d: unknown, date?: unknown): string {
  if (!d || typeof d !== "object") return "";
  const o = d as Record<string, unknown>;
  const when = [hasDay(date) ? "" : word(o, "season"), word(o, "time")].filter(Boolean).join(", ");
  const lang = own({ en: "השיחה באנגלית", ru: "השיחה ברוסית", ar: "השיחה בערבית" }, str(o.lang, 4));
  const fell = own({ slow: "הצ'אט החכם לא ענה", down: "הצ'אט החכם לא ענה", cap: "הצ'אט החכם לא ענה", offline: "הצ'אט החכם לא ענה", cut: "הצ'אט החכם לא ענה" }, str(o.fallback, 8)); // fallback, 13.12
  // a call-back request is not here: the desk names its reason at the top of the card (callbackOf, UX rep audit 13.12)
  // release 12: a place or seating the chat chose without asking reads as a question, as in the rep's mail (api/deliver.ts)
  const g = Array.isArray(o.guessed) ? o.guessed.map(String) : [], mine = (k: string) => (g.includes(k) ? "" : word(o, k));
  // the questions themselves go first on the card, under "לשאול כשמתקשרים ללקוח" (guessAsks, night 29.12), as in the mail
  return [when, mine("setting"), word(o, "food"), mine("seating"), lang, fell].filter(Boolean).join(" · ");
}
// release 12: what the chat chose without asking, as the rep's questions for the call, in the rep mail's words (api/deliver.ts repSummary)
// (release 16, code 29.12) the place was only guessed, so heaters and umbrellas are offered, not added; the ask says which the
// customer added themselves (origin picked on the list), by name, and which were not added. The same words as api/deliver.ts settingAsk.
export function settingAsk(lines: unknown): string {
  const ls = Array.isArray(lines) ? lines as Record<string, unknown>[] : [];
  const took = (re: RegExp) => ls.some((l) => re.test(String(l?.id || "")) && l?.origin === "picked" && Number(l?.q ?? l?.qty ?? 1) > 0);
  const kinds: [boolean, string][] = [[took(/^heater/), "פטריות חימום"], [took(/^umb/), "שמשיות"]];
  const yes = kinds.filter(([t]) => t).map(([, n]) => n), no = kinds.filter(([t]) => !t).map(([, n]) => n);
  if (!yes.length) return "לא נשאל איפה האירוע, בפנים או בחוץ, ולכן לא נוספו שמשיות או פטריות חימום. לברר עם הלקוח.";
  return `לא נשאל איפה האירוע, בפנים או בחוץ. הלקוח הוסיף בעצמו ${yes.join(" ו")}${no.length ? `, ו${no.join(" ו")} לא נוספו` : ""}. לברר איתו.`;
}
export function guessAsks(d: unknown, lines?: unknown): string[] {
  const o = d && typeof d === "object" ? d as Record<string, unknown> : {}, g = Array.isArray(o.guessed) ? o.guessed.map(String) : [];
  return [
    g.includes("setting") ? settingAsk(lines) : "",
    g.includes("seating") ? `לא נשאל איך יושבים. הרשימה בנויה לכך ש${word(o, "seating") || "כולם יושבים ליד שולחנות"}, לברר עם הלקוח.` : "",
  ].filter(Boolean);
}
// The chat's own text: also no direction marks, so a typed line cannot turn the rest of the card around
// (26.12 night, spec) also the customer's name: a direction mark in it could turn the rest of the card's line around on the desk
export const noBidi = (v: unknown) => (typeof v === "string" ? v.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "") : v);
const txt = (v: unknown, max: number) => str(typeof v === "string" ? v.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "") : v, max);
const list = (v: unknown, n: number) => (Array.isArray(v) ? v.slice(0, n) : []);
// same sentences as briefLines in api/chatbrief.ts (a test holds the two together)
export const BRIEF_HEADS = { tables: "ביקשו בשיחה שולחן נפרד", worries: "חששות שעלו בשיחה", outside: "הוזכר בשיחה ולא נמצא בקטלוג" };
export function chatOf(p: Record<string, unknown>): Pick<Extras, "brief" | "quotes" | "chat"> {
  const b = p.brief && typeof p.brief === "object" ? p.brief as Record<string, unknown> : {};
  const words = (k: "tables" | "worries" | "outside") => list(b[k], 8).map((x) => txt(x, 40)).filter(Boolean);
  const brief = (["tables", "worries", "outside"] as const).map((k) => words(k).length ? `${BRIEF_HEADS[k]}: ${words(k).join(", ")}.` : "").filter(Boolean);
  const quotes = list(b.quotes, 3).map((x) => { const o = x && typeof x === "object" ? x as Record<string, unknown> : {}; return { text: txt(o.text, 140), lang: own({ en: "en", ru: "ru", ar: "ar" }, str(o.lang, 4)) as ChatQuote["lang"] }; }).filter((x) => x.text);
  const chat = list(p.chat, 40).map((x) => { const o = x && typeof x === "object" ? x as Record<string, unknown> : {}; return { q: txt(o.q, 200), a: txt(o.a, 300), typed: o.free === 1 || o.free === true }; }).filter((x) => x.a);
  return { brief, quotes, chat };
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
  const more = Math.round(Number(o.more));
  const out = { big: big > 0 && big <= 5000 ? big : 0, tight, nofit, sample: o.sample === true && (tight.length > 0 || nofit.length > 0), more: more > 0 && more <= 1000 ? more : 0, ...(["small", "people", "place", "floor"].includes(o.photo as string) ? { photo: o.photo as string } : {}) };
  return out.big || tight.length || nofit.length || out.more || out.photo ? out : null;
}
// the catalog name the api kept with the order (api index.ts flaggedNames, 26.12), for a piece the live products table doesn't list
const savedName = (p: Record<string, unknown>, id: string) => { const m = p.app_names; return m && typeof m === "object" && Object.hasOwn(m, id) ? str((m as Record<string, unknown>)[id], 60) : ""; };
// Release 10 (spec, with engine #1034): what the customer took off (the server engine's removed[], kept on the order event by
// the api) and its notes for a 0 count of tables or chairs, read for the rep. Only when the order has them, so older orders
// and every other field stay as they were.
const ZERO_REP: [RegExp, (n: string) => string][] = [
  [/^בחרתם בלי שולחנות אוכל, אז (\d+) היושבים לא מקבלים שולחן\. הנציג יעבור על זה איתכם\.$/, (n) => `הלקוח בחר בלי שולחנות אוכל: ${n} יושבים בלי שולחן. לברר איתו איפה הם יושבים.`],
  [/^בחרתם בלי כיסאות ליד השולחנות\. הנציג יעבור על זה איתכם\.$/, () => "הלקוח בחר בלי כיסאות ליד השולחנות. לברר איתו אם זה בכוונה."],
];
function goneOf(p: Record<string, unknown>, lines?: unknown): { gone?: string[]; zero?: string[] } {
  const gone = (Array.isArray(p.removed) ? p.removed : []).slice(0, 30).map((x) => str((x as Record<string, unknown> | null)?.name, 120).replace(/["`]/g, "")).filter(Boolean);
  const zero = (Array.isArray(p.assumptions) ? p.assumptions : []).flatMap((a) => { for (const [re, f] of ZERO_REP) { const m = typeof a === "string" ? re.exec(a) : null; if (m) return [f(m[1])]; } return []; });
  const asks = [...guessAsks(p.details, lines), ...zero]; // the desk shows each as "• …" under the questions for the call
  return { ...(gone.length ? { gone } : {}), ...(asks.length ? { zero: asks } : {}) };
}
export function extrasOf(props: unknown, name: unknown, nameOf?: (id: string) => string, date?: unknown, lines?: unknown): Extras {
  const p = props && typeof props === "object" ? props as Record<string, unknown> : {};
  const f = own(FROM_NAMES, str(p.from, 8)), pl = f && str(p.from, 8) === "site" ? own(PLACE_NAMES, str(p.place, 10)) : "";
  return { kind: str(p.kind, 40), kind_said: str(p.kind, 40) ? "" : str(p.kind_said, 60).replace(/["`]/g, ""), holiday: str(p.holiday, 40), details: detailsText(p.details, date), lang: chatLang(p.details), name: txt(name, 60), from: f ? f + (pl ? ", " + pl : "") : "", callback: callbackOf(p.details), app: appOf(p, (id) => nameOf?.(id) || savedName(p, id)), ...chatOf(p), ...goneOf(p, lines) };
}

// Specs sent in the stats period by where the customer came from (UX 14.12). Orders sent before the app kept it, and visits
// with no from= on the link, count as "none".
export function fromCounts(rows: unknown): { ad: number; site: number; rep: number; none: number } {
  const c = { ad: 0, site: 0, rep: 0, none: 0 };
  for (const r of Array.isArray(rows) ? rows : []) {
    const f = r && typeof r === "object" ? str((r as Record<string, unknown>).from, 8) : "";
    if (f === "ad" || f === "site" || f === "rep") c[f]++; else c.none++;
  }
  return c;
}
