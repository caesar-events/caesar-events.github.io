// Delivery of a saved spec: to Caesar's rep (the one that matters), to the customer, and to Caesar's CRM.
// Each channel is tried on its own, so a refused customer address can never stop the rep's copy, and every
// attempt is written to spec_deliveries, so nothing is lost silently and the back office can send it again.
// No Deno or Supabase imports here: the caller passes what it needs (deps), which keeps this testable on its own.
//
// Secrets read (all optional; a channel whose secret is missing is logged as "not configured"):
//   RESEND_API_KEY   the mail service key
//   MAIL_FROM        sender, e.g. "Caesar Events <studio@your-domain>" (default: Resend's test sender, which
//                    only delivers to the address the Resend account was opened with)
//   REP_EMAIL        one address, or several separated by commas: every spec goes there as its own email
//   CRM_WEBHOOK_URL  https address that receives every spec as JSON (schema caesar-spec/1, see docs/crm.md)
//   CRM_WEBHOOK_KEY  sent as "Authorization: Bearer <key>" to the CRM address

import { mailBox, mailButton, mailHeader, mailShell, mailTitle, mailFacts, mailPicture } from "./mail.ts";
import { type Brief, type Turn, briefLines, chatBrief, CHAT_LINK_WORDS, quoteText } from "./chatbrief.ts";
import { type MailLang, mailLang, mailWords, qtyIn, whenIn, TIME_WORDS, guestsIn, bigLineIn, subjectIn, hiIn, warmIn, styleIn, mailDir } from "./mail-lang.ts";

export type Line = {
  id: string; name: string; q: number; color?: string | null; reason?: string | null; origin?: string | null;
  // from the quantity engine (contract.md v1); missing on the app's older list
  group?: string | null; unit?: string | null; optional?: boolean; rule?: string | null;
  size?: string | null; // (23.12) a piece from Caesar's site: its size as the site list writes it (lines.ts, engine #697)
  room?: boolean; // the phone found no floor for this piece in the customer's photo (app_notes.tight): the customer reads ROOM_NOTE, the rep the app's note
  ln?: string; lr?: string; // (spec night 29.12) the name and note in the customer's language, from the page (index.ts localNames): their own copy only
};
export type Spec = {
  orderId: string; no: string; createdAt?: string;
  guests: number; date: string; address: string; area: string; areaName: string;
  style: string | null; layout: string; note: string; lines: Line[]; viz: string;
  customer: { email: string; phone: string; verified?: boolean; name?: string }; // verified: the customer proved the address is theirs; name: optional, as typed at sign-up
  userId?: string;                                      // the customer's id: pictures are kept in viz/<userId>/
  vizLegacy?: boolean;                                  // an order saved before pictures had folders: its picture may be at viz/<viz>.jpg
  eventType?: string;                                   // Hebrew name of the event kind, from the chat
  kindSaid?: string;                                    // (26.12) no known kind (a memorial, an engagement...): the customer's own words for it, shown as theirs
  holiday?: string;                                     // which holiday, when the event is a holiday meal (e.g. "פסח"), from the chat
  // pieces this customer had picked that Caesar's staff took down from the catalog (api dropHidden; to: the default a model went
  // back to). The rep's eyes only, never the customer's mail. The rep's line itself is spec's (deliver.ts, release 17).
  dropped?: { id: string; name: string; to?: string }[];
  removed?: { id: string; name: string; reason: string; ln?: string }[]; // what the rules wanted and the customer took out; ln: its
  // name in the customer's language (29.12), for their own mail only
  assumptions?: string[];                               // the engine's notes where Caesar's rules are not set yet
  unchecked?: boolean;                                  // the list came from an older phone and was not recomputed on the server (lines.ts)
  overMax?: boolean;                                    // more guests than Caesar's 100: a rep handles it by hand
  details?: Details;                                    // what the chat learned: when, where, how the food is served, how guests sit
  plan?: string;                                        // the seating diagram as a PNG, base64 (checkPlanPng); goes to the rep
  app?: { big?: number; nofit?: string[]; tight?: string[]; sample?: boolean; more?: number; photo?: string; room?: { floor: number; need: number } }; // what the phone noticed, as catalog names (lines.ts cleanAppNotes); rep only
  test?: boolean;                                       // sent from the test server: marked in every subject, the rep email and the CRM payload
  repeat?: Repeat;                                      // this customer (same email or phone) sent specs before: the newest one before this
  downloads?: { count: number; at: string };            // times the customer downloaded the spec in the app, and the last time
  chat?: Turn[];                                        // the chat itself, question and answer (chatbrief.ts cleanChat): the rep gets the brief, the transcript is one tap away
};
// sameEvent (release 10): true when the earlier spec came from the same event on the page, false from another event,
// absent when the earlier spec carried no event id
export type Repeat = { count: number; no: string; at: string; eventDate: string; sameEvent?: boolean };
// guessed (release 12, chat's short flow): the fields the chat filled for the customer without asking (the place outside, everyone
// seated). The rep's line leaves them out, and the rep reads them as a question to ask instead of as the customer's answer.
export type Details = { season?: string; time?: string; setting?: string; food?: string; seating?: string; lang?: string; callback?: string[]; fallback?: string; guessed?: string[] };
export const GUESSABLE = ["setting", "seating"] as const;
const guessedOf = (d?: Details) => (Array.isArray(d?.guessed) ? d!.guessed.filter((k) => (GUESSABLE as readonly string[]).includes(k)) : []);
// The chat's answers in the rep's words (codes from the app's eventProfile; anything else is dropped by the api)
const DETAIL_NAMES: Record<Exclude<keyof Details, "lang" | "callback" | "fallback" | "guessed">, Record<string, string>> = {
  season: { summer: "קיץ", mid: "אביב או סתיו", winter: "חורף" },
  time: { morning: "בבוקר", noon: "בצהריים", day: "בצהריים", evening: "בערב" }, // the chat keeps "צהריים" as day (release 9)
  setting: { outdoor: "בחוץ", indoor: "בפנים", both: "בחוץ ובפנים" },
  food: { buffet: "מזנון", served: "הגשה לשולחנות", light: "כיבוד קל", none: "בלי אוכל" },
  seating: { full: "כולם יושבים ליד שולחנות", mixed: "חלק יושבים וחלק עומדים", standing: "רובם עומדים" },
};
// own(map, key): a name only for a key the map itself holds, so "constructor" or "__proto__" never reach a text (code review 13.12)
const own = (m: Record<string, string>, k: unknown) => (typeof k === "string" && Object.hasOwn(m, k) ? m[k] : "");
const detailName = (d: Details | undefined, k: keyof typeof DETAIL_NAMES) => (d ? own(DETAIL_NAMES[k], d[k]) : "");
// (29.12) with a real event date the season word stays out: the date line already says when, and a month-based season can
// read wrong next to it (a mid-April evening read "חורף, בערב"). Without a date the chat's season still shows.
export const hasDay = (iso?: string) => /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(String(iso || ""));
export function detailsText(d?: Details, date?: string) { // e.g. "קיץ, בערב · בחוץ · מזנון · חלק יושבים וחלק עומדים"
  const when = [hasDay(date) ? "" : detailName(d, "season"), detailName(d, "time")].filter(Boolean).join(", ");
  const g = guessedOf(d), own = (k: "setting" | "seating") => (g.includes(k) ? "" : detailName(d, k));
  return [when, own("setting"), detailName(d, "food"), own("seating")].filter(Boolean).join(" · ");
}
export type Channel = "rep_mail" | "customer_mail" | "crm";
export type Result = { channel: Channel; ok: boolean; detail: string };
export interface Deps {
  env: (k: string) => string | undefined;
  fetch: typeof fetch;
  log: (orderId: string, r: Result) => Promise<void>;
  // owner: the customer's id, whose folder holds the picture; legacy: an order saved before pictures had folders may look at the old place too
  vizFile: (viz: string, owner?: string, legacy?: boolean) => Promise<Uint8Array | null>;
  vizLink: (viz: string, owner?: string, legacy?: boolean) => Promise<string>;
  // the small copy of the picture the phone was shown (at most 1024 px, JPEG q80, about a sixth of the full one), when it was made
  vizSmall?: (viz: string, owner?: string) => Promise<Uint8Array | null>;
  setCrmRef: (orderId: string, ref: string) => Promise<void>;
  sleep?: (ms: number) => Promise<void>;
  allow?: (email: string) => boolean;                   // the test server mails only addresses on its own list; others are logged, not sent
  now?: () => number;                                   // the clock for "in N days" (tests pass a fixed one)
}

const COLOR_NAMES: Record<string, string> = { white: "לבן", sand: "חול", sage: "ירוק מרווה", blue: "כחול", pink: "ורוד עתיק", black: "שחור" };
const BIDI = /[\u202A-\u202E\u2066-\u2069\u200E\u200F]/g; // direction marks a customer could type to flip a line (24.12: the html mails drop them too, as the text ones did)
const esc = (s: unknown) => String(s ?? "").replace(BIDI, "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const isMail = (s: string) => /^[^@\s,<>]+@[^@\s,<>]+\.[^@\s,<>]{2,}$/.test(s);
export const repList = (raw: string | undefined) => (raw || "").split(",").map((s) => s.trim()).filter(isMail).slice(0, 5);
// (24.12) a date that is missing or only looks right (an old order, "2026-02-30") reads "לא נמסר" or as it came, never "NaN.NaN."
const realDate = (iso: string) => { const d = new Date(String(iso || "") + "T12:00:00Z"); return /^\d{4}-\d{2}-\d{2}$/.test(String(iso || "")) && !isNaN(+d) && d.toISOString().slice(0, 10) === iso; };
const dateText = (iso: string) => { if (!realDate(iso)) return String(iso || "").trim() || "לא נמסר"; const [y, m, d] = iso.split("-"); return `${+d}.${+m}.${y}`; };
// "יום ה' 24.12.2026": the weekday helps the rep plan the call and the truck (the date alone does not show it)
const DAYS = ["יום א'", "יום ב'", "יום ג'", "יום ד'", "יום ה'", "יום ו'", "שבת"];
export const weekday = (iso: string) => realDate(iso) ? DAYS[new Date(iso + "T12:00:00Z").getUTCDay()] : "";
export const dayText = (iso: string) => [weekday(iso), dateText(iso)].filter(Boolean).join(" ");
// Whole days from today in Israel to the event date (0 = today), or null when the date can't be read.
export function daysUntil(iso: string, now = Date.now()) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date(now));
  const a = Date.parse(today + "T00:00:00Z"), b = Date.parse(iso + "T00:00:00Z");
  return isNaN(a) || isNaN(b) ? null : Math.round((b - a) / 86400000);
}
export const SOON_DAYS = 14; // an event this close is marked for the rep
export const untilText = (n: number | null) => n === null || n < 0 ? "" : n === 0 ? "היום" : n === 1 ? "מחר" : n === 2 ? "מחרתיים" : `בעוד ${n} ימים`;
// The customer's phone for a WhatsApp link: an Israeli 05X number becomes 9725X; one typed with + keeps its country code.
export function waNumber(phone: string) {
  const d = (phone || "").replace(/\D/g, "");
  if (!d) return "";
  const n = (phone || "").trim().startsWith("+") || d.startsWith("972") ? d : d.startsWith("0") ? "972" + d.slice(1) : d;
  return /^\d{9,15}$/.test(n) ? n : "";
}
// The back office on Caesar's site. The rep's email links to the spec there, so the rep can mark it once a quote went out
// (the page asks for the admin code first). Change this when the site moves to Caesar's own domain.
export const ADMIN_PAGE = "https://caesar-events.github.io/admin.html";
// A spec from the test server links to the test back office instead (admin-next, which shows only test specs and
// changes nothing the real one shows), on the integration branch, so the rep's page can be checked before launch.
export const TEST_ADMIN_PAGE = "https://raw.githack.com/caesar-events/caesar-events.github.io/integration/admin.html?admin=admin-next&api=api-next";
export const adminPage = (test?: boolean) => (test ? TEST_ADMIN_PAGE : ADMIN_PAGE);
const waLink = (phone: string) => { const n = waNumber(phone); return n ? "https://wa.me/" + n : ""; };
// The rep's WhatsApp opens with a first line already typed, which the rep can change before sending.
// (26.12, coordinator's decision) a customer who used the app in English, Russian or Arabic also gets one line in that
// language under the Hebrew (chat's words); the rep sees both and can delete either. The desk has the same lines (admin.html WA_LANG).
export const WA_LANG: Record<"en" | "ru" | "ar", string> = {
  en: "Hi, this is Caesar Events, about the equipment list you sent us. You can reply to this message.",
  ru: "Здравствуйте, это Caesar Events, по поводу списка оборудования, который вы нам отправили. Можно ответить на это сообщение.",
  ar: "مرحبًا، معكم قيصر للمناسبات بخصوص قائمة المعدات التي أرسلتموها إلينا. يمكنكم الرد على هذه الرسالة.",
};
export const waHello = (s: Pick<Spec, "no" | "customer" | "eventType" | "holiday" | "details">) => {
  const L = s.details?.lang, more = L === "en" || L === "ru" || L === "ar" ? "\n" + WA_LANG[L] : "";
  return `שלום${s.customer.name ? " " + oneLine(s.customer.name).slice(0, 40) : ""}, כאן קיסר אירועים, לגבי המפרט ששלחתם${kindText(s) ? " ל" + kindText(s) : ""} (בקשה ${s.no}).` + more;
};
const waRep = (s: Spec) => { const w = waLink(s.customer.phone); return w ? w + "?text=" + encodeURIComponent(waHello(s)) : ""; };
// Every quantity reads the same way, a number and its word, as on the app's spec screen ("4 יחידות", "42 סטים", "זוג אחד").
export const qtyText = (l: Pick<Line, "id" | "q" | "unit">) =>
  l.id === "crew" ? "כלול" : l.q === 1 && (!l.unit || l.unit === "יחידות") ? "יחידה אחת" : l.q === 1 && l.unit === "זוגות" ? "זוג אחד" : `${l.q} ${l.unit || "יחידות"}`;
// The event kind as the rep reads it: "חג פסח" when the chat named the holiday, else the kind alone.
export const kindText = (s: Pick<Spec, "eventType" | "holiday">) => {
  const h = (s.holiday || "").replace(/^חג\s+/, "").trim(), k = (s.eventType || "").replace(/^חתונה קטנה/, "חתונה"); // a wedding is never called small on what people read; the stored kind keeps it for the rules
  return h ? `${k || "חג"} ${h}` : k;
};
// (26.12, rep read) an event with no kind of its own (a memorial, an engagement, a farewell) reached the rep with no event
// type at all, so a rep could call a family about a memorial without knowing it. The rep reads the customer's own answer,
// in quotes and marked as theirs, never as the system's word. Not in the subject or the customer's copy.
export const SAID_WORDS = "(במילים של הלקוח)";
export const kindOrSaid = (s: Pick<Spec, "eventType" | "holiday" | "kindSaid">) => kindText(s) || (s.kindSaid ? `"${oneLine(s.kindSaid)}" ${SAID_WORDS}` : "");
// When, as the chat asks it (release 9): "יום ו' 12.6.2027, בערב"; an approximate day has no weekday, since it isn't fixed
// ("בערך 12.6.2027, בצהריים"); and "התאריך עוד פתוח" when the customer doesn't know yet (the rep asks, see repSummary).
export const dateLabel = (s: Pick<Spec, "date" | "note"> & { details?: Details }) => {
  if (openDate(s)) return OPEN_WORDS;
  const d = String(s.date || "").trim(), t = Object.hasOwn(TIME_WORDS, s.details?.time || "") ? TIME_WORDS[s.details?.time || ""] : ""; // own keys only (code review 13.12)
  return [d ? (softDate(s) ? `בערך ${dateText(d)}` : dayText(d)) : "תאריך לא נמסר", t].filter(Boolean).join(", ");
};
export const customerNote = (s: Pick<Spec, "note">) => noSoft(s.note);
// The guest count as the app showed it: over the counter's 100 the list is for 100 of the customer's own number.
export const guestsRep = (s: Pick<Spec, "guests" | "app">) => s.app?.big && s.app.big > s.guests ? `כ-${s.app.big} אורחים (מפרט ל-${s.guests})` : `${s.guests} אורחים`;
export const guestsCustomer = (s: Pick<Spec, "guests" | "app">) => s.app?.big && s.app.big > s.guests ? `${s.guests} מתוך כ-${s.app.big}` : String(s.guests);
// Noam's rule (21.12): "במקום ציוד יווני תרשום תמיד ציוד לבן". Caesar's product names say "יווני" (בר משקאות יווני, שמשיה
// יוונית); both mails read "לבן" in the noun's form, the same words as the spec page (spec.js whiteName, UX #691, 22.12).
const WHITE: Record<string, string> = { "יווני": "לבן", "יוונית": "לבנה", "יווניים": "לבנים", "יווניות": "לבנות" };
export const whiteName = (t?: string | null) => String(t ?? "").replace(/יווני(?:ת|ים|ות)?(?![א-ת])/g, (m) => WHITE[m]);
// the order's style too ("יווני", or "יווני · שולחן אחד ארוך" from an older app), wherever a mail or the CRM shows it
const whiteStyle = (s: Spec): Spec => (s.style && /יווני/.test(s.style) ? { ...s, style: whiteName(s.style) } : s);
// a size keeps its unit on its line: Caesar's site names glue them ("קוטר 75ס\"מ") or let a narrow mail break them apart
// ("40×40" / "ס״מ"); the same no-break space as the app's list (index.html unitNb, UX 22.12)
export const unitNb = (t: string) => t.replace(/(\d)\s*(ס["״]מ|ס&quot;מ|מ["״]מ|מ׳|מ'|מ"ר|מטרים|מטר|ק"ג|ק״ג|ליטר|ל')(?![א-ת])/g, "$1\u00a0$2");
// a site piece's size, on its own line under the name: Hebrew as the site writes it, a size kept with its unit
// no second line when the site's name already holds the whole size ("מבנה דיספליי אובלי 120/160" / "120/160", spec.js sizeText, 24.12)
const flat = (t: string) => t.replace(/[\s\u00a0]+/g, " ").trim();
const sizeOf = (l: Line) => { const z = typeof l.size === "string" ? unitNb(l.size.trim().slice(0, 80)) : ""; return z && !flat(unitNb(l.name || "")).includes(flat(z)) ? z : ""; };
// the name in the customer's language for their own copy: the page's word (ln) or the mail's own table (the set names); '' when none
const localOf = (l: Line, L: MailLang) => L === "he" ? "" : l.ln || ((w) => (w !== l.name ? w : ""))(mailWords(L)(l.name));
const allLocal = (ls: Line[], L: MailLang) => L !== "he" && ls.length > 0 && ls.every((l) => localOf(l, L));
const nameText = (l: Line) => unitNb(whiteName(l.name)) + (l.color && Object.hasOwn(COLOR_NAMES, l.color) ? " · " + COLOR_NAMES[l.color] : ""); // own keys only: "constructor" is not a colour (code review 20.12)

// The app joins three things into the order's note (chat/chat.js): the customer's own request, each question they asked
// during the chat ("שאלה מהשיחה: ..."), and a guest count they typed below the app's minimum. The rep mail shows the
// questions on top, where the rep sees what to answer, and the request alone in the customer's block below.
const ASKED = "שאלה מהשיחה:", FEW = "מספר האורחים שנכתב בשיחה:", OVER = "יותר מ-100 אורחים"; // OVER: the chat's "יותר מ-100" chip with no number (chat.js finishChat), the app's words and not the customer's
// The app's "עוד לא סגרנו יום" (index.html SOFT_NOTE) puts this sentence first in the note: the date is a rough one.
export const SOFT_WORDS = "התאריך משוער, עוד לא סגרנו יום";
const SOFT_RE = /^\s*התאריך משוער, עוד לא סגרנו יום\.?\s*/;
export const softDate = (s: Pick<Spec, "note">) => SOFT_RE.test(String(s.note || ""));
// "עוד לא יודעים" (release 9): the app puts this sentence first in the note, and the date it sends only fills the column
export const OPEN_WORDS = "התאריך עוד פתוח";
const OPEN_RE = /^\s*התאריך עוד פתוח\.?\s*/;
export const openDate = (s: Pick<Spec, "note">) => OPEN_RE.test(String(s.note || ""));
// The note without the app's date sentence: the date lines already say it, and the customer did not type it.
export const noSoft = (note: string) => String(note || "").replace(OPEN_RE, "").replace(SOFT_RE, "").replace(OPEN_RE, "");
export function noteParts(note: string) {
  const parts = String(note || "").split(/\s*(?=שאלה מהשיחה:|מספר האורחים שנכתב בשיחה:|יותר מ-100 אורחים)/);
  const wish: string[] = [], asks: string[] = [];
  let few = 0, over = false;
  parts.forEach((p, i) => {
    const t = (i < parts.length - 1 ? p.trim().replace(/\.$/, "") : p).trim(); // the app put ". " between parts
    if (t.startsWith(ASKED)) { const q = t.slice(ASKED.length).trim(); if (q && !asks.includes(q)) asks.push(q); }
    else if (t.startsWith(FEW)) { const n = parseInt(t.slice(FEW.length).trim(), 10); if (n > 0) few = n; }
    else if (/^יותר מ-100 אורחים[.\s]*$/.test(t)) over = true;
    else if (t) wish.push(t);
  });
  return { wish: wish.join(" "), asks, few, over };
}
// How the tables stand, when the customer chose something other than the usual rows.
const LAYOUT_NAMES: Record<string, string> = { long: "שולחן אחד ארוך", bar: "שולחנות בר גבוהים" };
// The short summary at the top of the rep mail: what the event is, how it runs, the style, and what the customer asked
// in the chat that needs the rep's answer. Built only from what the order already holds; no model is asked.
// The language the customer wrote in (the chat answered in it; the spec stays in Hebrew), and what they asked a rep to call back about.
const LANG_NAMES: Record<string, string> = { en: "באנגלית", ru: "ברוסית", ar: "בערבית" };
const CALLBACK_NAMES: Record<string, string> = { human: "בקשה לדבר עם נציג", upset: "הלקוח כתב בכעס", complaint: "תלונה", order: "הזמנה קיימת", cancel: "ביטול או החזר כספי" };
export const CALLBACK_IDS = Object.keys(CALLBACK_NAMES);
// The smart chat could not answer and the customer went on with the fixed questions (fallback, 13.12): the rep checks the
// details on the call, since the chat asked fewer follow-up questions.
const FALLBACK_NAMES: Record<string, string> = { slow: "הצ'אט החכם לא ענה בזמן", down: "הצ'אט החכם לא היה זמין", cap: "הצ'אט החכם הגיע למכסה היומית", offline: "החיבור של הלקוח נפל באמצע השיחה", cut: "תשובה של הצ'אט החכם נקטעה" };
export const FALLBACK_IDS = Object.keys(FALLBACK_NAMES);
export function fallbackText(d?: Details) { const f = own(FALLBACK_NAMES, d?.fallback); return f ? `${f}, והלקוח המשיך בשאלות הקבועות. כדאי לוודא את הפרטים בשיחה.` : ""; }
export function langText(d?: Details) { const l = own(LANG_NAMES, d?.lang); return l ? `הלקוח כתב בשיחה ${l}. כדאי לחזור אליו ${l}.` : ""; }
// the call-back ids the CRM gets: known ids only, each once, at most 5 (the same filter as the api's)
const callbackIds = (d?: Details) => { const c = [...new Set((Array.isArray(d?.callback) ? d!.callback : []).filter((k) => typeof k === "string" && Object.hasOwn(CALLBACK_NAMES, k)))].slice(0, 5); return c.length ? c : null; };
export function callbackText(d?: Details) {
  const c = (Array.isArray(d?.callback) ? d!.callback : []).map((k) => own(CALLBACK_NAMES, k)).filter(Boolean);
  return c.length ? `בשיחה הלקוח ביקש שנציג יחזור אליו: ${[...new Set(c)].join(", ")}.` : "";
}
export function repSummary(s: Spec) {
  s = whiteStyle(s);
  const n = noteParts(noSoft(s.note));
  const how = [detailsText(s.details, s.date), LAYOUT_NAMES[s.layout] || ""].filter(Boolean).join(" · ");
  const asks = n.asks.map((q) => `"${q.replace(/\s+/g, " ")}"`);
  if (n.few > 0 && n.few < s.guests) asks.push(`בשיחה נכתב שיגיעו ${n.few} אורחים. המפרט בנוי ל-${s.guests}.`);
  if (openDate(s)) asks.unshift("התאריך עוד פתוח: לשאול את הלקוח מתי האירוע, כדי לבדוק שהציוד פנוי.");
  // a field the chat chose without asking: a question for the rep, with what the list was built on (release 12)
  const g = guessedOf(s.details);
  // the engine adds no umbrellas or heaters for a place nobody said (release 12), and says so in its notes; the rep reads it here once
  if (g.includes("setting")) asks.push((s.lines || []).some((l) => /^(?:heater|umb)$/.test(l.id) && l.origin === "auto")
    ? "לא נשאל איפה האירוע, בפנים או בחוץ. הרשימה בנויה לאירוע בחוץ, לברר עם הלקוח." // an engine from before release 12
    : settingAsk(s.lines));
  if (g.includes("seating")) asks.push(`לא נשאל איך יושבים. הרשימה בנויה לכך ש${detailName(s.details, "seating") || "כולם יושבים ליד שולחנות"}, לברר עם הלקוח.`);
  if (n.over && !s.overMax) asks.push(`בשיחה נבחר "${OVER}". המפרט בנוי ל-${s.guests}.`); // was inside the customer's words (spec 28.12)
  return { how, style: s.style || "", asks, wish: n.wish, lang: langText(s.details), callback: callbackText(s.details), fallback: fallbackText(s.details) };
}
export const ASKS_WORDS = "לענות ללקוח על מה ששאל בשיחה:";
// The chat brief (chatbrief.ts): worries and things outside the catalog as Hebrew topic names, a few of the customer's own
// lines with their language, and a link to the whole chat in the back office. Questions already listed under ASKS_WORDS
// and the request box are not quoted again.
export function briefFor(chat: Turn[], note: string): Brief {
  const n = noteParts(note);
  return chatBrief(chat, n.wish, n.asks);
}
export const briefOf = (s: Spec) => briefFor(s.chat || [], s.note);
export const BRIEF_WORDS = "מה סיפרו בשיחה", QUOTE_WORDS = "במילים של הלקוח, כמו שכתב:";
export const chatLink = (s: Spec) => `${adminPage(s.test)}#${s.no}-chat`;
// UX 13.12 (rep audit): a rep who replies to the mail out of habit gets no answer when the address is not verified, so this
// sits in the top block, next to the phone, and not in small grey type under the customer's details.
export const UNVERIFIED_WORDS = "המייל של הלקוח לא אומת, ותשובה כאן לא תגיע אליו. כדאי להתקשר קודם ולוודא שהלקוח שלח את הבקשה.";

// Above anything the customer typed, so a rep never reads it as the system's words.
export const CUSTOMER_WORDS = "מה שהלקוח כתב, במילים שלו (לא נבדק על ידי המערכת):";

// "לחזור לדנה", but "לחזור ל-John Smith": a name that does not start in Hebrew takes a hyphen, and in HTML keeps its own direction (bdi),
// so the colon and the phone after it stay in place (spec QA 14.12)
export const toName = (n: string) => /^[\u0590-\u05FF]/.test(n) ? n : "-" + n;
const toNameHtml = (n: string) => /^[\u0590-\u05FF]/.test(n) ? esc(n) : `-<bdi>${esc(n)}</bdi>`;
export const TEST_TAG = "[בדיקה] ";
const CUST_REASON: Record<string, string> = { "הלקוח ביקש": "בחרתם" }; // the engine writes for the rep; the customer copy says it to them
// a line's reason: the rep reads the engine's own words; the customer reads them addressed to them, and our own one word
// ("בחרתם") in the mail's language (night 27.12: it stayed Hebrew in the Russian and Arabic mails). The engine's other reasons stay as written.
// own keys only: on the older order path the reason is the phone's own text, and "constructor" must not find Object's function (code, 27.12)
const custWord = (r: string) => (Object.hasOwn(CUST_REASON, r) ? CUST_REASON[r] : "");
// the engine's reason for a count the customer set ("50 כמו שקבעתם (לפי החישוב שלנו: 32)") speaks to the customer; the rep reads who set it
export const HAND_RE = /^(\d+) כמו שקבעתם(?: \(לפי החישוב שלנו: (\d+)\))?$/;
// Release 10 (#1034): the engine writes its 0-tables and 0-chairs notes to the customer ("בחרתם בלי…, הנציג יעבור על זה איתכם");
// the rep reads them about the customer, and on top of the mail, since a seated event with no tables is the first thing to ask about
const ZERO_RE = [
  [/^בחרתם בלי שולחנות אוכל, אז (\d+) היושבים לא מקבלים שולחן\. הנציג יעבור על זה איתכם\.$/, (n: string) => `הלקוח בחר בלי שולחנות אוכל: ${n} יושבים בלי שולחן. לברר איתו איפה הם יושבים.`],
  [/^בחרתם בלי כיסאות ליד השולחנות\. הנציג יעבור על זה איתכם\.$/, () => "הלקוח בחר בלי כיסאות ליד השולחנות. לברר איתו אם זה בכוונה."],
] as const;
export const assumeForRep = (a: string) => { for (const [re, f] of ZERO_RE) { const m = re.exec(a); if (m) return (f as (n: string) => string)(m[1]); } return a; };
// the engine's note for a guessed place is already the rep's question (repSummary), so it is not listed twice
// the engine's note for a guessed place, in any of its wordings (release 16: it names what is still offered); the rep reads the ask instead
const GUESS_NOTE = /^לא נשאל אם האירוע בפנים או בחוץ/;
// over 100 guests the rep already reads it first, under what's unusual, with what to do about it; the engine's own line is not repeated
const OVER_RE = /עד 100 אורחים/;
const repAssumptions = (s: Pick<Spec, "assumptions" | "overMax">) => (s.assumptions || []).filter((a) => !ZERO_RE.some(([re]) => re.test(a)) && !GUESS_NOTE.test(a) && !(s.overMax && OVER_RE.test(a)));
const zeroLines = (s: Pick<Spec, "assumptions">) => (s.assumptions || []).filter((a) => ZERO_RE.some(([re]) => re.test(a))).map(assumeForRep);
// (29.12, release 16) a heater or umbrella the list only offered (the place was guessed) that the customer took: the engine's
// reason speaks to the customer ("הוספתם בעצמכם: "); the rep reads plainly that the customer added it (TOOK_REP, admin.html too)
// (release 16, code 29.12) the place ask by what the customer took from the offer: the same words as admin/extras.ts settingAsk (pinned by tests/rep-took-offer)
export function settingAsk(lines: Line[] | undefined): string {
  const ls = lines || [];
  const took = (re: RegExp) => ls.some((l) => re.test(l.id) && l.origin === "picked" && (l.q ?? 1) > 0);
  const kinds: [boolean, string][] = [[took(/^heater/), "פטריות חימום"], [took(/^umb/), "שמשיות"]];
  const yes = kinds.filter(([t]) => t).map(([, n]) => n), no = kinds.filter(([t]) => !t).map(([, n]) => n);
  if (!yes.length) return "לא נשאל איפה האירוע, בפנים או בחוץ, ולכן לא נוספו שמשיות או פטריות חימום. לברר עם הלקוח.";
  return `לא נשאל איפה האירוע, בפנים או בחוץ. הלקוח הוסיף בעצמו ${yes.join(" ו")}${no.length ? `, ו${no.join(" ו")} לא נוספו` : ""}. לברר איתו.`;
}
export const TOOK_RE = /^הוספתם בעצמכם[.:] /, TOOK_REP = "הלקוח הוסיף בעצמו. "; // the engine's colon, or its full stop (#1104)
const handForRep = (r: string) => r.replace(HAND_RE, (_, n, m) => `הלקוח קבע ${n}${m ? ` (לפי החישוב שלנו: ${m})` : ""}`).replace(TOOK_RE, TOOK_REP);
const whyFor = (r: string, forRep: boolean, w: (t: string) => string) => whiteName(forRep ? handForRep(r) : custWord(r) ? w(custWord(r)) : r.replace(/, לבקשת הלקוח$/, ""));

function b64(u: Uint8Array) {
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}

// The seating diagram the app draws from the list (seatplan.js) and sends as a PNG: kept only when it really is a PNG
// of a sensible size, so nothing else can ride to the rep in its place. Returns the base64 text, or "" to send without it.
// The picture is drawn on the customer's phone and the server only checks that it is a PNG, so the rep is told it was not checked (review item 6)
export const PLAN_WORDS = "התרשים צויר בטלפון של הלקוח ולא נבדק מול הרשימה, ולכן הרשימה שלמעלה היא הקובעת.";
// The phone's own notes in words, for the rep: never inside the customer's words, and not in the customer's copy.
// the customer's own line when the request left out site pieces past the 60 it takes (spec/spec.js SITE_MORE_NOTE, 23.12)
export const SITE_MORE_NOTE = "חלק מהפריטים שבחרתם מהאתר לא נכנסו לבקשה הזו: אפשר לשלוח עד 60 פריטים מהאתר בבקשה אחת. הנציג ישלים איתכם את השאר.";
// the rep mail when an older profile lacks the phone or the email (24.12)
const NO_PHONE = "אין טלפון", NO_CONTACT = "אין טלפון ואין מייל. כדאי לבדוק את הלקוח בעמוד הניהול", NOT_GIVEN = "לא נמסר";
// (25.12, as the list screen in #778) a list of item names where one name holds its own comma ("בר משקאות כפרי, טופ
// נירוסטה", "Cross-back chair, natural wood") is split with semicolons, so it never reads as more items than it is
export const sepOf = (xs: string[], L = "he") => xs.some((x) => /[,،]/.test(String(x))) ? (L === "ar" ? "؛ " : "; ") : L === "ar" ? "، " : ", "; // the same as the phone (#778 lsep)
export const joinNames = (xs: string[], L = "he") => xs.join(sepOf(xs, L));
export const APP_WORDS = "מה האפליקציה שמה לב אליו:";
export function appNoteLines(s: Pick<Spec, "app" | "guests">): string[] {
  const a = s.app || {}, out: string[] = [];
  if (a.big) out.push(`באירוע יגיעו בערך ${a.big} אורחים. המפרט נבנה ל-${s.guests} אורחים, ואת השאר משלימים בשיחה עם הלקוח.`);
  // the customer went on with a photo that got no picture (app_notes.photo)
  if (a.photo === "small") out.push("בתמונה ששלח הלקוח המקום נראה קטן ביחס למספר האורחים, ולכן לא הוכנה ממנה הדמיה. כדאי לברר איתו את גודל המקום.");
  else if (a.photo) out.push("בתמונה ששלח הלקוח לא רואים את מקום האירוע, ולכן לא הוכנה ממנה הדמיה. כדאי לבקש ממנו תמונה של האזור.");
  // no photo: the app read its sample place, so the rep reads that, not "the photo"
  const by = a.sample ? "לפי המקום לדוגמה" : "לפי התמונה של המקום";
  if (a.sample && (a.nofit?.length || a.tight?.length)) out.push("הלקוח לא צילם את המקום שלו, והאפליקציה בדקה את הציוד במקום לדוגמה.");
  if (a.nofit?.length) out.push(`${by} לא נכנסו לרשימה, כי אין להם מקום: ${joinNames(a.nofit)}. כדאי לברר עם הלקוח אם הוא רוצה אותם.`); // design, after release 4: the old "מקום ל:" left "ל:" alone at a line start on a 375 phone
  if (a.more) out.push(`הלקוח בחר עוד ${a.more} פריטים מהאתר שלא נכנסו למפרט (עד 60 פריטים מהאתר בבקשה אחת). כדאי לברר איתו מה עוד הוא רוצה.`);
  if (a.tight?.length) out.push(`${a.sample ? "לפי המקום לדוגמה" : "לפי התמונה של המקום"} ייתכן שאין מקום ל: ${joinNames(a.tight)}, כדאי לברר עם הלקוח.`);
  // the list's furniture with room to sit and walk, would take about all the floor the photo check read (viz/room.js FULL): both numbers, marked rough
  if (a.room) out.push(`לפי התמונה, הרצפה הפנויה בערך ${a.room.floor} מ"ר, והציוד ברשימה תופס בערך ${a.room.need} מ"ר (שתי ההערכות גסות). כדאי לברר עם הלקוח את גודל המקום ומה חשוב לו שייכנס.`);
  return out;
}
// (25.12, rep's first screen) everything unusual about the order in the mail's top block, the way the desk's "לשאול כשמתקשרים
// ללקוח" block has it (admin.html askLines), so the rep can make the call without scrolling: past 100 guests, what the phone
// noticed about the room, a list that was not checked, the pieces marked to check the room, and the recommendations to confirm.
export const ODD_WORDS = "מה חריג במפרט:";
// a piece the customer chose in a saved event that Caesar's staff took down since (engine #1118, s.dropped; UX's words 29.12):
// it is out of the list and the count, and the rep alone reads that it was asked for. Never in the customer's mail. A model that
// went back to the default names the default as the list has it. The names come from the catalog the engine read, not the page.
export function droppedLines(s: { dropped?: Spec["dropped"]; lines?: { id?: string; name: string }[] }): string[] {
  return (Array.isArray(s.dropped) ? s.dropped.slice(0, 20) : []).filter((d) => d && typeof d.name === "string" && d.name.trim()).map((d) => {
    const name = oneLine(whiteName(d.name)).slice(0, 80), to = d.to ? (s.lines || []).find((l) => l.id === d.to) : null;
    return d.to ? `הלקוח בחר את ${name}, שהוסר מהקטלוג, והמפרט עבר ל${to ? nameText(to as Line) : "דגם ברירת המחדל"}.` : `הלקוח בחר את ${name}, שהוסר מהקטלוג. כדאי להציע לו חלופה.`;
  });
}
export function oddLines(s: Pick<Spec, "app" | "guests" | "overMax" | "unchecked" | "lines"> & { assumptions?: string[]; dropped?: Spec["dropped"] }): string[] {
  const out: string[] = [];
  out.push(...zeroLines(s));
  out.push(...droppedLines(s));
  if (s.overMax) out.push(`אירוע של ${s.guests} אורחים, מעל 100: הכמויות הן הערכה של המערכת, כדאי לבנות אותן יחד עם הלקוח.`);
  out.push(...appNoteLines(s));
  if (s.unchecked) out.push("הרשימה לא נבדקה מול כללי הכמויות (גרסה ישנה של האפליקציה). כדאי לבדוק את הכמויות לפני שחוזרים ללקוח.");
  const tight = new Set(s.app?.tight || []), room = (s.lines || []).filter((l) => l.room && !tight.has(l.name)).length;
  if (room) out.push(room === 1 ? `פריט אחד ברשימה מסומן "${ROOM_TAG}".` : `${room} פריטים ברשימה מסומנים "${ROOM_TAG}".`);
  // the app's own tableware pieces are one entry, "כלי האוכל שברשימה" (regression pass 25.12: six pieces listed one by one filled
  // the list on nearly every order); each piece keeps its own row and tag in the list below
  const opt = (s.lines || []).filter((l) => l.optional), tw = opt.filter(inSet), rest = opt.filter((l) => !inSet(l));
  const recs = [...rest.map((l) => `${nameText(l)} × ${l.q}`), ...(tw.length ? ["כלי האוכל שברשימה"] : [])];
  if (recs.length) out.push(`המלצה שלנו, לאשר עם הלקוח: ${joinNames(recs)}.`);
  // a count the customer set with − and + (engine hand_qty, #1017): on top, with our own number beside it, so the rep sees a
  // count far from the rules before calling (release 9/10)
  const hand = (s.lines || []).map((l) => [l, HAND_RE.exec(String(l.reason || ""))] as const).filter(([, m]) => m && m[2] && +m[1] !== +m[2]);
  if (hand.length) out.push(`הלקוח קבע כמות בעצמו: ${joinNames(hand.map(([l, m]) => `${nameText(l)} ${m![1]} (לפי החישוב שלנו: ${m![2]})`))}.`);
  return out;
}
export function checkPlanPng(raw: unknown): string {
  if (typeof raw !== "string" || raw.length < 100 || raw.length > 480000 || raw.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) return "";
  let all: string;
  try { all = atob(raw); } catch { return ""; } // the whole of it must be clean base64, not only the start
  const head = all.slice(0, 32);
  // a whole PNG ends with its IEND chunk, so a cut or padded file is turned away too
  if (all.slice(-12) !== "\0\0\0\0IEND\xaeB`\x82") return "";
  const b = (i: number) => head.charCodeAt(i);
  // the PNG signature, then the IHDR chunk with the width and height
  if (head.slice(0, 8) !== "\x89PNG\r\n\x1a\n" || head.slice(12, 16) !== "IHDR") return "";
  const w = (b(16) << 24 | b(17) << 16 | b(18) << 8 | b(19)) >>> 0, h = (b(20) << 24 | b(21) << 16 | b(22) << 8 | b(23)) >>> 0;
  return w >= 200 && w <= 2400 && h >= 100 && h <= 4000 ? raw : "";
}

// The seating picture is kept with the order (in the private viz storage, in the customer's own folder), so a spec
// sent again has it too. The path comes only from the saved order's own ids, never from what a browser sends.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const planPath = (userId: unknown, orderId: unknown) =>
  typeof userId === "string" && typeof orderId === "string" && UUID_RE.test(userId) && UUID_RE.test(orderId) ? `${userId}/plan-${orderId}.png` : "";
export function planBytes(b64: string): Uint8Array {
  const s = atob(b64), u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
}
export function planB64(u: Uint8Array): string {
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}

// What the CRM receives. Kept stable and versioned: Caesar's programmer builds against it (docs/crm.md).
// (24.12) the CRM shows the customer's words too: no direction marks in any of its strings, as in the mails
const noBidi = <T>(v: T): T => (typeof v === "string" ? v.replace(BIDI, "") : Array.isArray(v) ? v.map(noBidi) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, noBidi(x)])) : v) as T;
export function crmPayload(s: Spec, now = Date.now()) {
  s = whiteStyle(s);
  const wa = waLink(s.customer.phone);
  return noBidi({
    schema: "caesar-spec/1", source: "caesar-events-app",
    test: !!s.test, order_no: s.no, order_id: s.orderId, created_at: s.createdAt || new Date().toISOString(), status: "new",
    customer: { name: s.customer.name || null, email: s.customer.email, phone: s.customer.phone, whatsapp: wa || null,
      repeat: s.repeat ? { previous_specs: s.repeat.count, last_order_no: s.repeat.no, last_sent_at: s.repeat.at, last_event_date: s.repeat.eventDate, same_event_update: isUpdate(s, now), same_event: s.repeat.sameEvent ?? null } : null },
    event: { date: s.date, weekday: weekday(s.date) || null, days_until: daysUntil(s.date, now), address: s.address, area: s.area, area_name: s.areaName, guests: s.guests, guests_said: s.app?.big && s.app.big > s.guests ? s.app.big : null, date_soft: softDate(s), date_open: openDate(s), over_max: !!s.overMax, type: s.eventType || null, holiday_name: s.holiday || null, style: s.style, layout: s.layout || "rows", note: s.note,
      details: { season: s.details?.season || null, time: s.details?.time || null, setting: s.details?.setting || null, food: s.details?.food || null, seating: s.details?.seating || null, lang: own(LANG_NAMES, s.details?.lang) ? s.details!.lang! : null, callback: callbackIds(s.details), fallback: own(FALLBACK_NAMES, s.details?.fallback) ? s.details!.fallback! : null, guessed: guessedOf(s.details) },
      // the rep's short summary, as on top of the rep mail: how it runs, the style, what to answer the customer, and the request alone
      summary: repSummary(s),
      // the chat brief and the chat itself (chatbrief.ts): worries and things outside the catalog as Hebrew names, the
      // customer's own lines with the language they wrote in, and every question with its answer
      chat: (s.chat || []).length ? { ...briefOf(s), turns: (s.chat || []).map((t) => ({ q: t.q, a: t.a, typed: !!t.free })) } : null },
    lines: s.lines.map((l) => ({
      id: l.id, name: whiteName(l.name), qty: l.q, unit: l.unit || null, size: sizeOf(l).replace(/\u00a0/g, " ") || null, group: l.group || null, color: l.color || null, reason: whiteName(l.reason) || null,
      origin: l.origin === "auto" ? "auto" : "picked", optional: !!l.optional, rule: l.rule || null,
    })),
    removed: (s.removed || []).map((x) => ({ ...x, name: whiteName(x.name) })),
    assumptions: s.assumptions || [],
    // lines_checked: the server recomputed the list with the quantity engine. customer_typed: the fields that are the customer's own words.
    app_notes: appNoteLines(s), lines_checked: !s.unchecked, customer_typed: ["customer.name", "event.address", "event.note", "event.summary.asks", "event.summary.wish", "event.chat.quotes", "event.chat.turns"],
    downloads: { count: s.downloads?.count || 0, last_at: s.downloads?.at || null },
    visualization: s.viz ? { id: s.viz } : null,
  });
}

// A few warm words that fit the event style the customer chose. Each line fits every kind of event that can get it (a child's
// birthday, a brit, a bar mitzvah, a company evening, a memorial): no toast, no holiday, nothing light-hearted, no meal, company
// or furniture the order may not have (29.12).
export function warm(style: string, guests: number) {
  const s = style || "";
  if (/לבן|יווני/.test(s)) return `לבן, נקי והרבה אור: אירוע ל-${guests} אורחים שמרגיש פתוח, מואר ונעים לכולם.`; // the white set (once "יווני": Noam 21.12, the customer reads "לבן")
  if (/בוהו/.test(s)) return `בוהו שיק במיטבו: עץ טבעי, בדים רכים ופינות ישיבה שמזמינות את ${guests} האורחים שלכם להישאר עוד קצת.`;
  if (/כפרי/.test(s)) return `אווירה כפרית וחמה: אור רך ו-${guests} אורחים שמרגישים בבית.`;
  if (/עסקי/.test(s)) return `נקי ומסודר: אירוע ל-${guests} אורחים שבו הכול עובד, ונשאר זמן לשיחות הטובות.`;
  if (/מודרני/.test(s)) return `מודרני ונקי: שחור, עץ ופינת לאונג׳ שבה ${guests} האורחים שלכם ירצו להישאר.`;
  if (/קלאסי/.test(s)) return `קלאסי ואלגנטי: אירוע שבו כל פרט במקום, ו-${guests} האורחים שלכם מרגישים שחשבתם עליהם.`;
  return `האירוע שלכם מתחיל לקבל צורה: ${guests} אורחים, מקום אחד, ואירוע שכולם יזכרו.`;
}

// The grouped tableware line's name, the same as the app's (spec/spec.js setName, index.html P.dish): a meal set, the
// light-refreshments set (plate, fork, cups, napkin) or cups and napkins only.
export function setName(tw: { id: string }[]) {
  const has = (id: string) => tw.some((l) => l.id === id);
  return !has("plate") ? "כוסות ומפיות לסועד" : has("knife") || has("cutlery-set") || !has("fork") ? "סט כלים לסועד" : "סט כיבוד קל לסועד";
}

// The customer's copy shows the tableware lines (plates, forks, cups...) as one line, as the app's spec screen does.
// the app's own tableware pieces make one set line; a piece the customer picked from Caesar's site (a bowl, a pot) keeps its
// own line, name and size, as on the spec page (spec.js inSet, 23.12)
const inSet = (l: Line) => l.group === "tableware" && !/^(?:site-|c-[0-9a-f]{8}$)/.test(l.id);
function customerLines(lines: Line[]): Line[] {
  const tw = lines.filter(inSet);
  if (tw.length < 2) return lines;
  // one number for the set, diners and the spare: the smallest piece count (each piece is n per diner), as the app shows it
  const sets = Math.min(...tw.map((l) => l.q).filter((n) => n > 0));
  const one: Line = { id: "tableware", name: setName(tw), q: isFinite(sets) ? sets : tw.length, unit: isFinite(sets) ? "סטים" : "סוגים", group: "tableware",
    origin: tw.every((l) => l.origin === "auto") ? "auto" : "picked", optional: tw.some((l) => l.optional),
    reason: tw.map((l) => `${l.name.replace(/\s*\([^)]*\)/g, "").trim()} ${l.q}`).join(", "),
    ...(tw.every((l) => l.ln) ? { lr: tw.map((l) => `${l.ln!.replace(/\s*\([^)]*\)/g, "").trim()} ${l.q}`).join(", ") } : {}) };
  const out: Line[] = []; let put = false;
  for (const l of lines) { if (!inSet(l)) out.push(l); else if (!put) { out.push(one); put = true; } }
  return out;
}

// The first thing the customer reads under the title: what happens next (the app's spec screen says the same)
export const NEXT_WORDS = "נציג של קיסר אירועים עובר על המפרט וחוזר אליכם עם הפרטים";
// How soon a rep calls back and the office line, the same three fields as CONTACT in index.html (sent screen and FAQ):
// empty until Caesar answers (CEO questions 21 and 22, caesar/ceo-answers-fill-map.md row 8). Empty fields are left out of
// the customer mail, so it promises nothing Caesar did not say. tests/deliver.test.mts keeps the two in step.
export const CONTACT = { reply: "", phone: "", hours: "" };
// In another language the reply time and office hours are Hebrew words that the mail can't translate, so the mail keeps the
// plain sentence without the time and gives the office number without the hours (the rep says them on the call).
export const nextWords = (L: MailLang = "he") => L !== "he" ? mailWords(L)(NEXT_WORDS) : CONTACT.reply ? `נציג של קיסר אירועים עובר על המפרט וחוזר אליכם ${CONTACT.reply} עם הפרטים` : NEXT_WORDS;
export const officeLine = (L: MailLang = "he") => !CONTACT.phone ? "" : L !== "he" ? `${mailWords(L)("אפשר גם להתקשר למשרד:")} ${CONTACT.phone}.` : `אפשר גם להתקשר למשרד: ${CONTACT.phone}${CONTACT.hours ? ` (${CONTACT.hours})` : ""}.`;
// When the picture could not be read, the mail shows it from a signed link (30 days). Mail apps that block outside
// pictures show nothing, so the link is also written out, and nobody is told it is attached when it is not.
// "1 פריטים" is wrong Hebrew, so one added item gets its own words (UX review 13.12)
export const autoWords = (n: number) => n === 1 ? "פריט אחד נוסף אוטומטית לפי כללי הכמויות" : `${n} פריטים נוספו אוטומטית לפי כללי הכמויות`;

// The customer's mail replies to the rep (deliver: reply_to), so it says so when a rep address is set
// What happens after the customer sends, the same three steps as the app's sent screen (UX, 13.12). Delivery and pick-up
// times are not promised: Caesar has not said them yet (a question in ceo-questions.md).
export const STEPS_TITLE = "מה קורה עכשיו:";
export const STEPS = ["הנציג חוזר אליכם עם הפרטים.", "מאשרים עם הנציג, ורק אז ההזמנה נסגרת.", "את מועדי ההבאה והאיסוף של הציוד קובעים עם הנציג."];
// When the customer can't reply to the mail, the way to change something is still there.
export const CHANGE_WORDS = "רוצים לשנות משהו? ספרו לנציג כשיחזור אליכם, אין צורך לשלוח מפרט חדש.";
// The chat's questions went to the rep (see repSummary); the customer mail says so once instead of listing them.
export const ASKED_NOTE = "את השאלות מהשיחה העברנו לנציג, והוא יענה עליהן כשיחזור אליכם.";
// rep: the rep's own copy can't send them to "the rep" for the picture after 30 days, so it says to save it (mail walk 21.12)
export const REP_LINK_WORDS = "(הקישור פתוח 30 ימים. כדאי לשמור את התמונה אם תצטרכו אותה אחר כך).";
export const vizLinkLine = (picture: string, w = (t: string) => t, rep = false) => !picture || picture.startsWith("cid:") ? "" : ` <a href="${esc(picture)}" style="color:#7E6039">${esc(w("לפתוח את ההדמיה"))}</a> ${esc(rep ? REP_LINK_WORDS : w("(הקישור פתוח 30 ימים. אחרי זה אפשר לבקש את ההדמיה מהנציג)."))}`;

// The customer's mail replies to the rep (deliver: reply_to), so it says so when a rep address is set
export const REPLY_WORDS = "יש שאלה או שינוי? אפשר להשיב למייל הזה, והתשובה תגיע לנציג.";
// the same words as the app's spec screen (spec/spec.js ROOM_NOTE)
export const ROOM_NOTE = "לא בטוח שנכנס במקום שצילמתם. הנציג יבדוק איתכם.";
export const ROOM_NOTE_SAMPLE = "לא בטוח שנכנס במקום לדוגמה. הנציג יבדוק איתכם."; // no photo: the sample place was read (spec/spec.js ROOM_NOTE_SAMPLE)
// UX 13.12 (rep audit): the same pieces get a tag on their own row in the rep's copy, so the uncertain line shows while pricing
export const ROOM_TAG = "לבדוק מקום";
const ROW = "padding:12px 0;border-bottom:1px solid #EBE8E3;vertical-align:top";
const TAG = "display:inline-block;white-space:nowrap;font-size:12px;line-height:16px;font-weight:bold;color:#7E6039;border-radius:99px;padding:1px 2px"; // a tag never breaks across two lines on a phone
// A long list (the catalog grows past its first 78 products, 22.12) gets a heading row each time the group changes, in the
// same words as the downloaded spec (spec/spec.js GROUP_NAMES); a group the contract doesn't name reads "ציוד נוסף".
// A short list stays as it was, one row per item.
// in lines.ts GROUPS order (the sort follows it); decor, kitchen and custom are the site catalog's groups (22.12)
export const GROUP_HEADS: Record<string, string> = { tables: "שולחנות", seating: "ישיבה", lounge: "פינות ישיבה", bar: "בר", buffet: "מזנונים",
  comfort: "נוחות במקום", decor: "עיצוב ואווירה", service: "שירות ואירוח", textile: "מפות וטקסטיל", tableware: "כלי אוכל",
  kitchen: "ציוד מטבח", custom: "מבנים וחזיתות" };
export const LONG_LIST = 10;
const headOf = (g?: string | null) => (g && Object.hasOwn(GROUP_HEADS, g) ? GROUP_HEADS[g] : "ציוד נוסף");
// every list reads by group: a stable sort by the group's place (lines.ts GROUPS), unnamed groups last, so a heading never
// repeats; a short list keeps the same order with no headings (24.12: the same order as the download, spec/spec.js documentHTML)
function byGroup(lines: Line[]) {
  const gi = (g?: string | null) => { const i = g ? Object.keys(GROUP_HEADS).indexOf(g) : -1; return i < 0 ? 99 : i; };
  return lines.map((l, n) => ({ l, n })).sort((a, b) => gi(a.l.group) - gi(b.l.group) || (gi(a.l.group) === 99 ? String(a.l.group || "").localeCompare(String(b.l.group || "")) : 0) || a.n - b.n).map((x) => x.l);
}
function itemRows(lines: Line[], forRep: boolean, sample = false, L: MailLang = "he") {
  const w = mailWords(L), rtl = L !== "he" ? " dir='rtl'" : ""; // in another language the Hebrew name and reason keep their own direction (single quotes: mailDir leaves them)
  let last = "";
  // a long list reads by group: a stable sort by the group's place (lines.ts GROUPS), unnamed groups last, so a heading never repeats
  lines = byGroup(lines);
  const head = (l: Line) => { const h = headOf(l.group); if (lines.length < LONG_LIST || h === last) return ""; last = h; return `<tr><td colspan="2" align="right" style="padding:20px 0 6px;border-bottom:1px solid #EBE8E3;color:#1F1F1F;font-size:15px;font-weight:bold">${esc(forRep ? h : w(h))}</td></tr>`; };
  return lines.map((l) => `${head(l)}<tr><td align="right" style="${ROW}">${!forRep && localOf(l, L) ? `<b>${esc(localOf(l, L))}</b><div${rtl} style="color:#6B6863;font-size:12px;text-align:right">${esc(nameText(l))}</div>` : `<b${rtl}>${esc(nameText(l))}</b>`}${l.origin === "auto" ? ` <span style="${TAG}">${forRep ? "נוסף אוטומטית" : esc(w("הוספנו"))}</span>` : ""}${l.optional ? ` <span style="${TAG};background:#fff;border:1px solid #7E6039;padding:1px 8px">${forRep ? "המלצה, לאשר עם הלקוח" : esc(w("לאישורכם"))}</span>` : ""}${forRep && l.room ? ` <span style="${TAG};background:#fdeee6;color:#8a3b12">${ROOM_TAG}</span>` : ""}${sizeOf(l) ? `<div${rtl} style="color:#6B6863;font-size:13px;text-align:right">${esc(sizeOf(l))}</div>` : ""}${!forRep && L !== "he" && l.lr ? `<div style="color:#6B6863;font-size:13px">${esc(l.lr)}</div>` : l.reason ? `<div${!forRep && custWord(l.reason) ? "" : rtl} style="color:#6B6863;font-size:13px;text-align:right">${esc(whyFor(l.reason, forRep, w))}</div>` : ""}${!forRep && l.room ? `<div style="color:#8a3b12;font-size:13px">${esc(w(sample ? ROOM_NOTE_SAMPLE : ROOM_NOTE))}</div>` : ""}</td><td align="left" style="${ROW};text-align:left;white-space:nowrap;padding-right:12px">${esc(qtyIn(qtyText(l), L))}</td></tr>`).join("");
}
// Mail look: Gmail on a phone keeps only inline styles, ignores logical CSS (the start-side border and padding) and may left-align
// tables, so every block says right-to-left and right-aligned itself, with physical sides. No outside pictures: the
// event picture travels inside the mail (cid), and the CAESAR header is text.
const wrap = (inner: string, preview = "") => mailShell(inner, esc(preview)); // page, card and dark colours: mail.ts
const table = (rows: string) => `<table role="presentation" dir="rtl" align="right" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 18px;text-align:right">${rows}</table>`;
const button = (href: string, label: string, gold: boolean) => mailButton(esc(href), esc(label), gold);

// heRun: in a mail in another language, an address, style or item the customer or catalog wrote keeps its own direction (auto:
// Hebrew reads right to left, an address typed in English left to right; single quotes: mailDir leaves them)
const heRun = (html: string, L: MailLang) => L === "he" ? html : `<span dir='auto'>${html}</span>`;
function removedHtml(s: Spec, title: string, L: MailLang = "he") {
  const r = s.removed || [];
  return r.length ? `${mailTitle(`${esc(title)}`)}<p style="margin:0 0 18px">${heRun(joinNames(r.map((x) => esc(L !== "he" && x.ln ? x.ln : whiteName(x.name))), L), L)}</p>` : "";
}

// (24.12) a spec sent again for the same event date within a few days is most likely the customer's edited spec, not a
// second event: the rep reads which spec to work from, so the two mails make one clear request
const UPDATE_DAYS = 3;
export const isUpdate = (s: Pick<Spec, "date" | "createdAt" | "repeat">, now = Date.now()) => {
  const r = s.repeat; if (r && r.sameEvent !== undefined) return r.sameEvent; // the event id says it outright
  if (!r || !r.eventDate || r.eventDate !== s.date) return false;
  const at = Date.parse(s.createdAt || "") || now, was = Date.parse(r.at);
  return was > 0 && at - was >= 0 && at - was <= UPDATE_DAYS * 864e5;
};
function repeatText(r: Repeat, s?: Pick<Spec, "date" | "createdAt" | "repeat">, now = Date.now()) {
  const more = r.count > 1 ? ` (${r.count} מפרטים קודמים)` : "";
  // release 9 (UX #1018): one customer can now hold two events, so a second spec for the same day may be a second event
  // and not an edit; the rep asks before dropping the first (spec, 28.12)
  if (r.sameEvent === true) return `עדכון לאותו אירוע: המפרט הזה מחליף את מפרט ${r.no} ששלח הלקוח ב-${dateText(r.at.slice(0, 10))}${more}`;
  if (r.sameEvent === false) return `לקוח חוזר, אירוע אחר: מפרט קודם ${r.no} נשלח ב-${dateText(r.at.slice(0, 10))}, לאירוע ב-${dateText(r.eventDate)}${more}`;
  if (s && isUpdate({ ...s, repeat: r }, now)) return `מפרט נוסף לאותו תאריך: הלקוח שלח ב-${dateText(r.at.slice(0, 10))} את מפרט ${r.no} לאותו יום. לברר איתו אם זה עדכון לאותו אירוע או אירוע נוסף${more}`;
  return `לקוח חוזר: מפרט קודם ${r.no} נשלח ב-${dateText(r.at.slice(0, 10))}, לאירוע ב-${dateText(r.eventDate)}${more}`;
}

function briefHtml(s: Spec) {
  const b = briefOf(s), ls = briefLines(b), n = (s.chat || []).length;
  if (!ls.length && !n) return "";
  return mailBox("margin:0 0 18px;padding:10px 14px;background:#fff;border:1px solid #E5DDD2;border-radius:6px", `<div style="color:#6B6863;font-size:13px;margin-bottom:4px">${BRIEF_WORDS}</div>${ls.map((t) => `<div>${esc(t)}</div>`).join("")}${b.quotes.length ? `<div style="color:#6B6863;font-size:13px;margin:8px 0 2px">${QUOTE_WORDS}</div>${b.quotes.map((q) => `<div dir="auto"${q.lang ? ` lang="${q.lang}"` : ""}>${esc(quoteText(q))}</div>`).join("")}` : ""}${n ? `<div style="margin-top:8px"><a href="${esc(chatLink(s))}">${esc(CHAT_LINK_WORDS(n))}</a></div>` : ""}`);
}

export function repEmail(s: Spec, picture: string, now = Date.now()) {
  s = whiteStyle(s);
  const days = daysUntil(s.date, now), soon = !openDate(s) && days !== null && days >= 0 && days <= SOON_DAYS, until = openDate(s) ? "" : untilText(days); // an open date's column day says nothing
  const wa = waRep(s);
  const waA = wa ? ` · <a href="${esc(wa)}">וואטסאפ</a>` : "";
  const auto = s.lines.filter((l) => l.origin === "auto").length;
  const subject = (s.test ? TEST_TAG : "") + [`${s.overMax ? "מעל 100 אורחים · " : ""}מפרט חדש ${s.no}`, s.customer.name, kindText(s), guestsRep(s), dateLabel(s), s.areaName || s.area, s.repeat ? (s.repeat.sameEvent === true ? `עדכון למפרט ${s.repeat.no}` : isUpdate(s, now) ? `עוד מפרט לאותו תאריך (${s.repeat.no})` : "לקוח חוזר") : ""].filter(Boolean).join(" · ");
  const sum = repSummary(s);
  const tel = s.customer.phone.replace(/[^\d+]/g, ""), mail = isMail(s.customer.email) ? s.customer.email : "";
  // an older profile can lack the phone or the email: the rep reads what to do instead of an empty link (spec 24.12)
  const back = tel ? `<a href="tel:${esc(tel)}">${esc(s.customer.phone)}</a>` : mail ? `${NO_PHONE}, לחזור במייל <a href="mailto:${esc(mail)}">${esc(mail)}</a>` : NO_CONTACT;
  const html = wrap(`${mailHeader("קיסר אירועים · מפרט מהאפליקציה", true)}
${s.test ? mailBox("margin:0 0 12px;padding:8px 12px;border:2px dashed #8a3b12;border-radius:10px;color:#8a3b12", `<b>בדיקה בלבד:</b> המפרט נשלח משרת הבדיקה, לא מלקוח אמיתי.`) : ""}
<h1 style="font-size:22px;margin:0 0 12px">מפרט חדש ${esc(s.no)} מחכה לטיפול</h1>
${mailBox("margin:0 0 18px;padding:12px 14px;background:#F3ECE2;border-radius:10px;font-size:16px", `<b>לחזור ל${s.customer.name ? toNameHtml(s.customer.name) : "לקוח"}: ${back}</b>${waA}<br>${esc([kindOrSaid(s), guestsRep(s), dateLabel(s), s.areaName || s.area].filter(Boolean).join(" · "))}${until ? (soon ? ` · <b style="white-space:nowrap;color:#8a3b12">${esc(until)}</b>` : ` · <span style="white-space:nowrap">${esc(until)}</span>`) : ""}${s.customer.verified ? "" : `<br><b style="color:#8a3b12">${UNVERIFIED_WORDS}</b>`}${s.repeat ? `<br><b>${esc(repeatText(s.repeat, s, now))}</b>` : ""}${sum.callback ? `<br><b>${esc(sum.callback)}</b>` : ""}${sum.lang ? `<br><b>${esc(sum.lang)}</b>` : ""}${sum.fallback ? `<br>${esc(sum.fallback)}` : ""}${sum.how ? "<br>" + esc(sum.how) : ""}${sum.style ? "<br>סגנון: " + esc(sum.style) : ""}${oddLines(s).length ? `<div style="height:12px;line-height:12px;font-size:0">&nbsp;</div><b>${ODD_WORDS}</b>${oddLines(s).map((t) => "<br>• " + esc(t)).join("")}` : ""}${sum.asks.length ? `<div style="height:12px;line-height:12px;font-size:0">&nbsp;</div><b>${ASKS_WORDS}</b>${sum.asks.map((q) => "<br>• " + esc(q)).join("")}` : ""}`)}
${tel ? `<table role="presentation" dir="rtl" align="right" cellpadding="0" cellspacing="0" style="margin:-8px 0 12px"><tr>${button("tel:" + tel, "להתקשר", true)}${wa ? button(wa, "וואטסאפ", false) : ""}</tr></table><div style="clear:both;height:0;line-height:0;font-size:0">&nbsp;</div><p style="clear:both;margin:0 0 18px;font-size:14px">אחרי השיחה: <a href="${esc(adminPage(s.test) + "#" + s.no)}">לרשום מה סוכם בעמוד הניהול</a></p>` : ""}
${briefHtml(s)}
${sum.wish ? mailBox("margin:0 0 18px;padding:10px 14px;border-right:4px solid #B18E66;background:#fff;border-radius:6px", `<div style="color:#6B6863;font-size:13px;margin-bottom:4px">${CUSTOMER_WORDS}</div><div style="white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word">${esc(sum.wish)}</div>`) : ""}
${mailTitle(`הלקוח`)}
${mailFacts([...(s.customer.name ? [["שם", esc(s.customer.name)]] as [string, string][] : []), ["מייל", mail ? `<a href="mailto:${esc(mail)}">${esc(mail)}</a>` : NOT_GIVEN], ["טלפון", tel ? `<a href="tel:${esc(tel)}">${esc(s.customer.phone)}</a>${waA}` : NOT_GIVEN]]).replace('margin:0 0 18px', 'margin:0 0 6px')}
<p style="margin:0 0 18px">${s.downloads?.count ? `<span style="color:#6B6863;font-size:13px">הלקוח הוריד את המפרט ${s.downloads.count === 1 ? "פעם אחת" : s.downloads.count + " פעמים"}.</span><br>` : ""}${s.customer.verified ? `<span style="color:#6B6863;font-size:13px">אפשר להשיב למייל הזה, והתשובה תגיע ישר ללקוח.</span>` : ""}</p>
${mailTitle(`האירוע`)}
${mailFacts([["תאריך", esc(dateLabel(s)) + (!openDate(s) && until ? ` (${esc(until)})` : "")], ["כתובת", `${esc(s.address)} (${esc(s.areaName || s.area)})`], ["אורחים", esc(guestsRep(s).replace(/ אורחים/, ""))], ...(kindOrSaid(s) ? [["סוג האירוע", esc(kindOrSaid(s))]] as [string, string][] : []), ...(s.style ? [["סגנון", esc(s.style)]] as [string, string][] : [])])}
${s.unchecked ? mailBox("margin:0 0 12px;padding:10px 12px;background:#fdeee6;border-radius:10px;color:#8a3b12", `<b>הרשימה לא נבדקה מול כללי הכמויות.</b> היא הגיעה מגרסה ישנה של האפליקציה: השמות מהקטלוג, הכמויות כפי שהלקוח שלח. כדאי לבדוק אותן לפני הצעת המחיר.`) : ""}
${mailTitle(`הציוד${auto ? ` <span style="font-weight:normal;color:#6B6863;font-size:13px">(${autoWords(auto)})</span>` : ""}`)}
${table(itemRows(s.lines, true))}
${removedHtml(s, "מה שהלקוח הוריד")}
${repAssumptions(s).length ? `${mailTitle(`הנחות של המערכת שכדאי לבדוק`)}<ul style="margin:0 0 18px;padding-right:20px;padding-left:0">${repAssumptions(s).map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}
${picture ? `${mailTitle(`ההדמיה שהלקוח ראה`)}${mailPicture(esc(picture), "הדמיה", 12)}<p style="margin:0 0 18px;color:#6B6863;font-size:13px">להמחשה בלבד. העיצוב על השולחנות לא כלול בציוד.${picture.startsWith("cid:") ? " התמונה מצורפת גם כקובץ." : vizLinkLine(picture, undefined, true)}</p>` : ""}
${s.plan ? `<p style="margin:0 0 18px">תרשים הושבה פשוט מצורף כקובץ: השולחנות וכמה יושבים בכל אחד, המזנונים, הברים ועמדת הקבלה. סקיצה לתכנון, לא בקנה מידה. ${PLAN_WORDS}</p>` : ""}
<table role="presentation" dir="rtl" align="right" cellpadding="0" cellspacing="0" style="margin:0 0 14px"><tr>${button(adminPage(s.test) + "#" + s.no, "לרשום שיחה בעמוד הניהול", false)}</tr></table><div style="clear:both;height:0;line-height:0;font-size:0">&nbsp;</div>
<p style="margin:0;color:#6B6863;font-size:13px">המפרט מצורף גם כקובץ spec-${esc(s.no)}.json, בשביל הכנסה ל-CRM. ללקוח נאמר שנציג יחזור אליו עם הפרטים.</p>`, `לחזור ל${s.customer.name ? toName(s.customer.name) : "לקוח"}: ${tel ? s.customer.phone : mail ? `${NO_PHONE}, לחזור במייל ${mail}` : NO_CONTACT} · ${[kindText(s), guestsRep(s), dateLabel(s)].filter(Boolean).join(" · ")}`);
  return { subject: subject.replace(BIDI, ""), html, text: repText(s, picture, now) };
}

// canReply: a rep address is set, so the mail's reply-to is the rep and the customer can answer it
export function customerEmail(s: Spec, picture: string, canReply = false) {
  s = whiteStyle(s);
  const L = mailLang(s.details?.lang), w = mailWords(L), he = L === "he"; // the chat's language (14.12); the rep's copy stays Hebrew
  const day = he ? dateLabel(s) : whenIn(s.date, L, { soft: softDate(s), open: openDate(s), time: s.details?.time });
  const subDay = openDate(s) || !s.date ? "" : he ? (softDate(s) ? "בערך ב-" : "ב-") + dateText(s.date) : whenIn(s.date, L, { soft: softDate(s) }); // the subject: the day only
  const note = noteParts(customerNote(s)); // the chat's questions went to the rep; the customer reads one line about them
  const subject = `${s.test ? TEST_TAG : ""}${he ? `קיבלנו את המפרט ל${kindText(s) || "אירוע"}${subDay ? " " + subDay : ""} · מספר בקשה ${s.no}` : subjectIn(s.no, subDay, L)}`;
  const html = wrap(`${mailHeader(esc(w("קיסר אירועים")))}
<h1 style="font-size:28px;line-height:1.15;font-weight:800;letter-spacing:-0.02em;margin:0 0 16px">${he ? `${s.customer.name ? esc(s.customer.name) + ", " : ""}המפרט שלכם אצלנו` : esc(hiIn(s.customer.name || "", L))}</h1>
${picture ? `${mailPicture(esc(picture), esc(w("הדמיה של האירוע")))}<p style="margin:0 0 18px;color:#6B6863;font-size:13px">${esc(w("ההדמיה להמחשה בלבד"))}${picture.startsWith("cid:") ? esc(w(" ומצורפת גם כקובץ")) : ""}.${vizLinkLine(picture, w)}</p>` : ""}
${mailBox("margin:0 0 18px;padding:16px 18px;background:#F3ECE2;border-radius:18px", `<b>${esc(nextWords(L))}</b>${s.customer.phone.replace(/[^\d+]/g, "") ? `${L === "ar" ? "،" : ","} ${esc(w("במייל, או בטלפון למספר"))} <span dir="ltr" style="white-space:nowrap">${esc(s.customer.phone)}</span>` : ""}. ${esc(w(canReply ? REPLY_WORDS : CHANGE_WORDS))}${officeLine(L) ? `<br>${esc(officeLine(L)).replace(esc(CONTACT.phone), `<a href="tel:${esc(CONTACT.phone.replace(/[^\d+]/g, ""))}" dir="ltr" style="white-space:nowrap">${esc(CONTACT.phone)}</a>`)}` : ""}`)}
<p style="margin:0 0 4px;font-weight:bold">${esc(w(STEPS_TITLE))}</p><ol style="margin:0 0 18px;padding-right:20px;padding-left:0">${STEPS.map((t) => `<li>${esc(w(t))}</li>`).join("")}</ol>
<p style="margin:0 0 18px">${esc(he ? warm(s.style || "", s.app?.big || s.guests) : warmIn(s.style || "", s.app?.big || s.guests, L))}</p>
${mailTitle(esc(w("הציוד, ולמה הוא ברשימה")), 18)}
${he || allLocal(customerLines(s.lines), L) ? "" : `<p style="margin:0 0 8px;color:#6B6863;font-size:13px">${esc(w("שמות הפריטים וחלק מההסברים לידם כתובים בעברית. הנציג יעבור איתכם על הרשימה."))}</p>`}
${bigLineIn(s.guests, s.app?.big, L) ? `<p style="margin:0 0 8px;color:#6B6863;font-size:13px">${esc(bigLineIn(s.guests, s.app?.big, L))}</p>` : ""}${table(itemRows(customerLines(s.lines), false, !!s.app?.sample, L))}
${s.app?.more ? `<p style="margin:0 0 18px;color:#6B6863;font-size:13px">${esc(w(SITE_MORE_NOTE))}</p>` : ""}
${removedHtml(s, w("מה שהורדנו לבקשתכם"), L)}
${note.wish || note.asks.length ? `${mailTitle(esc(w("הבקשה המיוחדת שלכם")), 18)}${note.wish ? `<p${he ? "" : " dir='auto'"} style="margin:0 0 ${note.asks.length ? 8 : 18}px;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word">${esc(note.wish)}</p>` : ""}${note.asks.length ? `<p style="margin:0 0 18px;color:#6B6863">${esc(w(ASKED_NOTE))}</p>` : ""}` : ""}
${mailTitle(esc(w("פרטי האירוע")), 18)}
${mailFacts([[esc(w("תאריך")), esc(he ? dateLabel(s) : day)], [esc(w("כתובת")), heRun(`${esc(s.address)} (${esc(he ? s.areaName || s.area : w(s.areaName || s.area))})`, L)], [esc(w("אורחים")), esc(he ? guestsCustomer(s) : guestsIn(s.guests, s.app?.big, L))], ...(s.style ? [[esc(w("סגנון")), heRun(esc(styleIn(s.style, L)), L)]] as [string, string][] : []), [esc(w("מספר בקשה")), esc(s.no)]], true)}
<p style="margin:0;color:#6B6863;font-size:13px">${esc(w(custFoot(s)))}</p>`, `${w(NEXT_WORDS)}. ${w("מספר בקשה")} ${s.no}.`);
  return { subject: subject.replace(BIDI, ""), html: mailDir(html, L), text: customerText(s, picture, canReply) };
}
const CUST_FOOT = "קיבלתם את המייל הזה כי שלחתם מפרט דרך האפליקציה של קיסר אירועים. זו בקשה לנציג, עוד לא הזמנה. הכול בכפוף לזמינות. סבלות לא כלולה: הציוד נפרק ליד המשאית.";
// with a setup crew ("צוות הקמה") on the list, "the price doesn't include carrying" would contradict it, so that sentence goes (UX 20.12).
// Without one it says what carrying means here, in the same words as the spec page (spec/spec.js), so the two copies agree (21.12)
const CUST_FOOT_CREW = "קיבלתם את המייל הזה כי שלחתם מפרט דרך האפליקציה של קיסר אירועים. זו בקשה לנציג, עוד לא הזמנה. הכול בכפוף לזמינות.";
const custFoot = (s: Spec) => (s.lines || []).some((l) => l.id === "crew") ? CUST_FOOT_CREW : CUST_FOOT;

// Plain-text copies of both mails, sent next to the HTML (Resend's "text"). Mail apps that show no HTML, watches and
// spam filters read this one, and a new sending domain is trusted sooner with both. Built from the spec, not from the
// HTML, so it reads as a short letter. The customer's own words are quoted line by line ("> "), so nothing they typed
// can look like a heading of the mail.
const plain = (v: unknown) => String(v ?? "").replace(BIDI, "").replace(/\r/g, "");
const oneLine = (v: unknown) => plain(v).replace(/\s*\n\s*/g, " ").trim();
const quoted = (v: unknown) => plain(v).trim().split("\n").map((l) => "> " + l.trim()).join("\n");
const GAP = "\u2063"; // a blank line between parts; empty parts are dropped, so a missing name never leaves a hole
const lines = (...parts: (string | false | null | undefined | 0)[]) =>
  parts.filter((x): x is string => typeof x === "string" && x !== "").join("\n").replace(/\u2063/g, "").replace(/\n{3,}/g, "\n\n").trim();
function itemText(list: Line[], forRep: boolean, sample = false, L: MailLang = "he") {
  const w = mailWords(L), long = list.length >= LONG_LIST;
  let last = "";
  // the plain-text mail reads by group too on a long list, as the HTML does: the heading on its own line, a blank line before it
  const head = (l: Line) => { const h = headOf(l.group); if (!long || h === last) return ""; const first = !last; last = h; return (first ? "" : "\n") + (forRep ? h : w(h)) + "\n"; };
  return byGroup(list).map((l) => head(l) + (() => {
    const tags = [l.origin === "auto" ? (forRep ? "נוסף אוטומטית" : w("הוספנו")) : "", l.optional ? (forRep ? "המלצה, לאשר עם הלקוח" : w("לאישורכם")) : "", forRep && l.room ? ROOM_TAG : ""].filter(Boolean);
    const why = !forRep && L !== "he" && l.lr ? l.lr : l.reason ? whyFor(l.reason, forRep, w) : "", loc = forRep ? "" : localOf(l, L);
    return lines(`- ${oneLine(loc ? `${loc} (${nameText(l)})` : nameText(l))}: ${qtyIn(qtyText(l), L)}${tags.length ? ` (${tags.join(L === "ar" ? "، " : ", ")})` : ""}`, sizeOf(l) && `  ${oneLine(sizeOf(l))}`, why && `  ${oneLine(why)}`, !forRep && l.room && `  ${w(sample ? ROOM_NOTE_SAMPLE : ROOM_NOTE)}`);
  })()).join("\n");
}
// the picture in words: attached (cid), a link when the file could not be read, or nothing
const pictureText = (picture: string, cid: string, link: string) => !picture ? "" : picture.startsWith("cid:") ? cid : link + " " + picture;

// The plain-text part of the rep mail. Angle brackets become ‹ › so the customer's words can never become a tag, even in a
// mail program or CRM that pastes the text part into HTML (code's review of #464). The app's own "> " that opens a quoted line stays.
export function repText(s: Spec, picture: string, now = Date.now()) {
  s = whiteStyle(s);
  const days = daysUntil(s.date, now), until = openDate(s) ? "" : untilText(days), wa = waLink(s.customer.phone), auto = s.lines.filter((l) => l.origin === "auto").length;
  const odd = oddLines(s), sum = repSummary(s), who = s.customer.name ? oneLine(s.customer.name) : "";
  const brief = briefOf(s), bl = briefLines(brief), nChat = (s.chat || []).length;
  return lines(
    s.test && "בדיקה בלבד: המפרט נשלח משרת הבדיקה, לא מלקוח אמיתי.\n",
    `קיסר אירועים · מפרט חדש ${s.no} מחכה לטיפול`, GAP,
    `לחזור ל${who ? toName(who) : "לקוח"}: ${s.customer.phone.replace(/[^\d+]/g, "") ? s.customer.phone : isMail(s.customer.email) ? `${NO_PHONE}, לחזור במייל ${s.customer.email}` : NO_CONTACT}`,
    [kindOrSaid(s), guestsRep(s), dateLabel(s), s.areaName || s.area, until].filter(Boolean).join(" · "), wa && `וואטסאפ: ${wa}`,
    !s.customer.verified && UNVERIFIED_WORDS,
    s.repeat && repeatText(s.repeat, s, now), sum.callback, sum.lang, sum.fallback, sum.how, sum.style && "סגנון: " + oneLine(sum.style),
    odd.length > 0 && ODD_WORDS, ...odd.map((x) => "- " + x),
    sum.asks.length > 0 && ASKS_WORDS, ...sum.asks.map((q) => "- " + oneLine(q)), GAP,
    (bl.length > 0 || nChat > 0) && BRIEF_WORDS, ...bl.map((t) => "- " + t), brief.quotes.length > 0 && QUOTE_WORDS, ...brief.quotes.map((q) => quoted(quoteText(q))),
    nChat > 0 && `${CHAT_LINK_WORDS(nChat)}: ${chatLink(s)}`, (bl.length > 0 || nChat > 0) && GAP,
    sum.wish && CUSTOMER_WORDS, sum.wish && quoted(sum.wish), sum.wish && GAP,
    "הלקוח", who && "שם: " + who, `מייל: ${isMail(s.customer.email) ? oneLine(s.customer.email) : NOT_GIVEN}`, `טלפון: ${s.customer.phone.replace(/[^\d+]/g, "") ? s.customer.phone : NOT_GIVEN}`,
    s.downloads?.count ? `הלקוח הוריד את המפרט ${s.downloads.count === 1 ? "פעם אחת" : s.downloads.count + " פעמים"}.` : "",
    s.customer.verified && "אפשר להשיב למייל הזה, והתשובה תגיע ישר ללקוח.", GAP,
    "האירוע", `תאריך: ${dateLabel(s)}${!openDate(s) && until ? ` (${until})` : ""}`, `כתובת: ${oneLine(s.address)} (${s.areaName || s.area})`, `אורחים: ${guestsRep(s).replace(/ אורחים/, "")}`,
    kindOrSaid(s) && "סוג האירוע: " + kindOrSaid(s), s.style && "סגנון: " + oneLine(s.style), GAP,
    s.unchecked && "הרשימה לא נבדקה מול כללי הכמויות. היא הגיעה מגרסה ישנה של האפליקציה, וכדאי לבדוק את הכמויות לפני שחוזרים ללקוח.",
    `הציוד${auto ? ` (${autoWords(auto)})` : ""}`, itemText(s.lines, true), GAP,
    (s.removed || []).length > 0 && "מה שהלקוח הוריד: " + joinNames((s.removed || []).map((x) => oneLine(whiteName(x.name)))) + "\n",
    repAssumptions(s).length > 0 && lines("הנחות של המערכת שכדאי לבדוק:", ...repAssumptions(s).map((a) => "- " + oneLine(a))) + "\n",
    pictureText(picture, "ההדמיה שהלקוח ראה מצורפת כקובץ (להמחשה בלבד, העיצוב על השולחנות לא כלול בציוד).", "ההדמיה שהלקוח ראה:"),
    s.plan && "תרשים הושבה פשוט מצורף כקובץ. " + PLAN_WORDS, GAP,
    `לרשום שיחה בעמוד הניהול: ${adminPage(s.test)}#${s.no}`,
    `המפרט מצורף גם כקובץ spec-${s.no}.json, בשביל הכנסה ל-CRM. ללקוח נאמר שנציג יחזור אליו עם הפרטים.`,
  ).replace(/</g, "‹").replace(/(?<!^)>/gm, "›");
}

export function customerText(s: Spec, picture: string, canReply = false) {
  s = whiteStyle(s);
  const L = mailLang(s.details?.lang), w = mailWords(L), he = L === "he";
  const day = he ? dateLabel(s) : whenIn(s.date, L, { soft: softDate(s), open: openDate(s), time: s.details?.time });
  const note = noteParts(customerNote(s));
  return lines(
    s.test && w("בדיקה בלבד.") + "\n",
    w("קיסר אירועים") + " · " + (he ? (s.customer.name ? oneLine(s.customer.name) + ", " : "") + "המפרט שלכם אצלנו" : hiIn(s.customer.name ? oneLine(s.customer.name) : "", L)), GAP,
    `${nextWords(L)}${s.customer.phone.replace(/[^\d+]/g, "") ? `${L === "ar" ? "،" : ","} ${w("במייל, או בטלפון למספר")} ${s.customer.phone}` : ""}. ${w(canReply ? REPLY_WORDS : CHANGE_WORDS)}` + (officeLine(L) ? " " + officeLine(L) : ""), GAP,
    w(STEPS_TITLE), ...STEPS.map((t, i) => `${i + 1}. ${w(t)}`), GAP, oneLine(he ? warm(s.style || "", s.app?.big || s.guests) : warmIn(s.style || "", s.app?.big || s.guests, L)), GAP,
    w("הציוד, ולמה הוא ברשימה"), !he && !allLocal(customerLines(s.lines), L) && w("שמות הפריטים וחלק מההסברים לידם כתובים בעברית. הנציג יעבור איתכם על הרשימה."), bigLineIn(s.guests, s.app?.big, L), itemText(customerLines(s.lines), false, !!s.app?.sample, L), GAP,
    s.app?.more && w(SITE_MORE_NOTE),
    (s.removed || []).length > 0 && w("מה שהורדנו לבקשתכם") + ": " + joinNames((s.removed || []).map((x) => oneLine(L !== "he" && x.ln ? `${x.ln} (${whiteName(x.name)})` : whiteName(x.name))), L) + "\n",
    (note.wish || note.asks.length > 0) && w("הבקשה המיוחדת שלכם") + ":", note.wish && quoted(note.wish), note.asks.length > 0 && w(ASKED_NOTE), (note.wish || note.asks.length > 0) && GAP,
    w("פרטי האירוע"), `${w("תאריך")}: ${day}`, `${w("כתובת")}: ${oneLine(s.address)} (${he ? s.areaName || s.area : w(s.areaName || s.area)})`, `${w("אורחים")}: ${he ? guestsCustomer(s) : guestsIn(s.guests, s.app?.big, L)}`, s.style && w("סגנון") + ": " + oneLine(styleIn(s.style, L)), `${w("מספר בקשה")}: ${s.no}`, GAP,
    pictureText(picture, w("ההדמיה מצורפת כקובץ. היא להמחשה בלבד: העיצוב שעל השולחנות אינו כלול בציוד, והרשימה היא שקובעת."), w("ההדמיה (הקישור פתוח 30 ימים, ואחרי זה אפשר לבקש אותה מהנציג):")), GAP,
    w(custFoot(s)),
  );
}

// The delivery log keeps a status code and a short reason only (privacy item 5): the mail service's full error text
// can repeat the customer's address or the mail itself. Resend's error name ("validation_error") is enough to act on.
export function shortReason(body: string): string {
  try { const n = String((JSON.parse(body) as Record<string, unknown>)?.name ?? ""); return /^[a-z_]{1,40}$/.test(n) ? n : ""; } catch { return ""; }
}
export const errName = (e: unknown) => { const n = e instanceof Error ? e.name : ""; return /^[A-Za-z]{1,30}$/.test(n) ? n : "error"; };

// One mail through Resend, with one more try when the service is busy or briefly down.
// Resend's own names for a day's or a month's limit (free plan: 100 mails a day). Trying again the same day can't help,
// so these are final at once; the monitor names them (admin health_report "quota").
export const QUOTA_NAMES = ["daily_quota_exceeded", "monthly_quota_exceeded"];
// One key per order and channel (Resend keeps it 24 hours): our own second try after a timeout, the stuck-spec sweep and
// a retry of the whole request all reuse it, so a mail that did reach Resend is not sent a second time. Only "send
// again" in the back office makes a new key (deliver's again), because there the rep asks for a new copy.
// The delivery log's detail for a key Resend already saw with another body; the stuck sweep leaves such an order alone
// (the same key would get the same answer for 24 hours), and the rep's desk and the monitor show it as not delivered.
export const SAME_KEY = "same key, different mail: check the rep inbox, then send again";
export const mailKey = (orderId: string, channel: Channel, again = "") => `spec/${orderId}/${channel}${again ? "/" + again : ""}`.slice(0, 256);
// Time for each try (delivery drill 14.12). The phone gives up on the order after 30 seconds (spec/order-send.js
// TIMEOUT) and both mails go at once, so a mail service that hangs twice must still leave the answer time to get back:
// 10 + 1.5 + 7 = 18.5 seconds at most, instead of 12 + 1.5 + 12 = 25.5 seconds with only a few seconds to spare.
export const TRY_MS = [10000, 7000];
// How long to wait before the second try. A 429 for sending too fast says how long in Retry-After (capped at 3 seconds,
// so the order's answer stays inside the phone's 30); the rep and customer mails both leave at once, so a little random
// extra keeps their second tries from hitting the limit together again.
export function retryWait(r: Response | null, rnd = Math.random) {
  const ra = r && r.status === 429 ? Number(r.headers.get("retry-after")) : NaN;
  return Math.round(Math.min(3000, ra > 0 ? ra * 1000 : 1500) + rnd() * 500);
}
async function sendMail(d: Deps, msg: Record<string, unknown>, idem: string): Promise<{ ok: boolean; detail: string }> {
  const key = d.env("RESEND_API_KEY") || "";
  if (!key) return { ok: false, detail: "not configured: RESEND_API_KEY" };
  for (let attempt = 1; attempt <= 2; attempt++) {
    let res: Response | null = null;
    try {
      const r = await d.fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: "Bearer " + key, "Content-Type": "application/json", "Idempotency-Key": idem },
        body: JSON.stringify({ from: d.env("MAIL_FROM") || "Caesar Events <onboarding@resend.dev>", ...msg }),
        signal: AbortSignal.timeout(TRY_MS[attempt - 1]),
      });
      res = r;
      const body = await r.text();
      if (r.ok) { let id = ""; try { id = String(JSON.parse(body).id || ""); } catch { /* keep empty */ } return { ok: true, detail: "sent " + id }; }
      const why = shortReason(body), detail = `refused ${r.status}` + (why ? " " + why : "");
      // 409 with this name: the key was used before for a request with a different body (a retry's body can differ:
      // the picture, the signed link, the days left). Resend does not say the earlier request went out, so this is
      // NOT a delivery: it is logged as a failure the monitor names, and the back office's "send again" (new key) fixes it.
      if (r.status === 409 && why === "invalid_idempotent_request") return { ok: false, detail: SAME_KEY };
      // 409 concurrent: the same mail is being sent right now by another request; that one logs its own result
      if (r.status === 409 && why === "concurrent_idempotent_requests") return { ok: false, detail: "still sending (same key)" };
      if (attempt === 2 || QUOTA_NAMES.includes(why) || !(r.status === 429 || r.status >= 500)) return { ok: false, detail };
    } catch (e) {
      if (attempt === 2) return { ok: false, detail: "failed: " + errName(e) };
    }
    await (d.sleep || ((ms) => new Promise((r) => setTimeout(r, ms))))(retryWait(res));
  }
  return { ok: false, detail: "failed" };
}

async function toCrm(d: Deps, s: Spec, now = Date.now()): Promise<{ ok: boolean; detail: string }> {
  const url = d.env("CRM_WEBHOOK_URL") || "";
  if (!url.startsWith("https://")) return { ok: false, detail: "not configured: CRM_WEBHOOK_URL" };
  // Idempotency-Key: the same spec can arrive twice (a retry, or a resend from admin), so the CRM can match on it.
  const headers: Record<string, string> = { "Content-Type": "application/json", "Idempotency-Key": s.orderId };
  const key = d.env("CRM_WEBHOOK_KEY");
  if (key) headers["Authorization"] = "Bearer " + key;
  const body = JSON.stringify(crmPayload(s, now));
  try {
    let r: Response | null = null, err = "";
    for (let i = 0; i < 2 && !r?.ok; i++) { // one more try when their server is busy or down for a moment; a 4xx is final
      if (i) { if (r && r.status < 500 && r.status !== 429) break; await (d.sleep || ((ms) => new Promise((res) => setTimeout(res, ms))))(1500); }
      try { r = await d.fetch(url, { method: "POST", headers, body, signal: AbortSignal.timeout(8000) }); err = ""; }
      catch (e) { r = null; err = errName(e); }
    }
    if (!r) return { ok: false, detail: "failed: " + err };
    if (!r.ok) return { ok: false, detail: `refused ${r.status}` };
    const j = await r.json().catch(() => ({})) as Record<string, unknown>;
    const ref = String(j?.id ?? j?.ref ?? "sent").slice(0, 80) || "sent";
    await d.setCrmRef(s.orderId, ref);
    return { ok: true, detail: "crm ref " + ref };
  } catch (e) { return { ok: false, detail: "failed: " + errName(e) }; }
}

// Sends the spec on every channel asked for (all three by default) and logs each result. Never throws.
export const PICTURE_CID = "caesar-event";
// again: "send again" from the back office (a new mail key, see mailKey); empty for the order itself and every retry
export async function deliver(d: Deps, s: Spec, only?: Channel[], again = ""): Promise<Record<Channel, boolean>> {
  const want = (c: Channel) => !only || only.includes(c);
  const now = (d.now || Date.now)();
  let attachments: Record<string, string>[] = [], inline: Record<string, string>[] = [], picture = "";
  if (s.viz && (want("rep_mail") || want("customer_mail"))) {
    try {
      let f = await d.vizFile(s.viz, s.userId, s.vizLegacy);
      // the picture is saved in the background right after the phone gets it, so a very quick send can come first
      if (!f) { await (d.sleep || ((ms) => new Promise((res) => setTimeout(res, ms))))(2000); f = await d.vizFile(s.viz, s.userId, s.vizLegacy); }
      if (f) {
        const c = b64(f); // shown in the mail from inside it (Gmail and phones block or expire outside links), and attached as a file
        // the picture in the mail's body is the small copy when there is one: the full picture stays attached, and the mail
        // weighs about 1.4 MB instead of 2.4 MB (the same picture twice), so it opens faster in Gmail on a phone
        const small = d.vizSmall ? await d.vizSmall(s.viz, s.userId).catch(() => null) : null;
        attachments = [{ filename: "caesar-event.jpg", content: c }];
        inline = [{ filename: "caesar-event-view.jpg", content: small && small.length ? b64(small) : c, content_id: PICTURE_CID }];
        picture = "cid:" + PICTURE_CID;
      } else picture = await d.vizLink(s.viz, s.userId, s.vizLegacy); // picture not readable: the signed link is the fallback

    } catch { /* the mail goes without the picture */ }
  }
  const reps = repList(d.env("REP_EMAIL")).filter((a) => !d.allow || d.allow(a));
  const jobs: Promise<Result>[] = [];
  if (want("rep_mail")) jobs.push((async () => {
    if (!reps.length) return { channel: "rep_mail" as Channel, ok: false, detail: "not configured: REP_EMAIL" };
    const m = repEmail(s, picture, now);
    const spec = { filename: `spec-${s.no}.json`, content: b64(new TextEncoder().encode(JSON.stringify(crmPayload(s, now), null, 2))) };
    const plan = s.plan ? [{ filename: `seating-plan-${s.no}.png`, content: s.plan }] : [];
    const r = await sendMail(d, { to: reps, reply_to: s.customer.verified && isMail(s.customer.email) ? s.customer.email : undefined, subject: m.subject, html: m.html, text: m.text, attachments: [...inline, ...attachments, ...plan, spec] }, mailKey(s.orderId, "rep_mail", again));
    return { channel: "rep_mail" as Channel, ...r };
  })());
  if (want("customer_mail")) jobs.push((async () => {
    if (!isMail(s.customer.email)) return { channel: "customer_mail" as Channel, ok: false, detail: "no customer email" };
    if (d.allow && !d.allow(s.customer.email)) return { channel: "customer_mail" as Channel, ok: false, detail: "test server: address not on the test list, not sent" };
    const m = customerEmail(s, picture, reps.length > 0);
    const r = await sendMail(d, { to: [s.customer.email], reply_to: reps[0], subject: m.subject, html: m.html, text: m.text, attachments: attachments.length ? [...inline, ...attachments] : undefined }, mailKey(s.orderId, "customer_mail", again));
    return { channel: "customer_mail" as Channel, ...r };
  })());
  if (want("crm")) jobs.push(toCrm(d, s, now).then((r) => ({ channel: "crm" as Channel, ...r })));
  const results = await Promise.all(jobs);
  const out = { rep_mail: false, customer_mail: false, crm: false } as Record<Channel, boolean>;
  for (const r of results) {
    out[r.channel] = r.ok;
    try { await d.log(s.orderId, r); } catch (e) { console.error("delivery log failed", errName(e)); }
    if (!r.ok) console.error("delivery", r.channel, s.no, r.detail);
  }
  return out;
}
