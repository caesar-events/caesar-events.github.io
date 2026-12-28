// What the rep learns from the chat (13.12): a short Hebrew brief instead of the transcript, and the transcript itself
// kept one tap away (the back office, and the CRM). No model is asked: the brief comes from fixed word lists in the four
// chat languages, so the rep reads Hebrew topic names whatever language the customer wrote in, and the customer's own
// words are quoted only for a worry or for something Caesar does not supply, marked with the language they were written in.
// Translating those quotes needs the model; that is left for the advise-next run that waits on Noam's yes.
// No Deno or Supabase imports: deliver.ts, index.ts and the tests use it as is.

export type Turn = { q: string; a: string; free?: boolean };     // free: the customer typed it (not a ready answer)
export type Quote = { text: string; lang: "" | "en" | "ru" | "ar" }; // "" = Hebrew
export type Brief = { worries: string[]; outside: string[]; quotes: Quote[]; tables?: string[] }; // tables: a separate table asked for, by its use (cake, gifts, desserts)

export const MAX_TURNS = 40, MAX_Q = 200, MAX_A = 300, MAX_QUOTE = 140;
const BIDI = /[‪-‮⁦-⁩‎‏]/g;
const clean = (v: unknown, max: number) => typeof v === "string" ? v.replace(BIDI, "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";

// An email or a phone number typed in the chat is blanked: the rep has the customer's own on the spec, and the chat is kept
// on the order's event row, which holds no email or phone (docs/data-map.md). Seven digits or more, with spaces or dashes.
export const blank = (t: string) => t.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[מייל]").replace(/\+?\d(?:[\s-]?\d){6,}/g, "[מספר]");
// The app's chat answers (event.answers): plain text only, short, at most 40, emails and phone numbers blanked. A turn with no answer is dropped.
export function cleanChat(raw: unknown): Turn[] {
  if (!Array.isArray(raw)) return [];
  const out: Turn[] = [];
  for (const t of raw.slice(0, MAX_TURNS)) {
    if (!t || typeof t !== "object") continue;
    const o = t as Record<string, unknown>, a = blank(clean(o.a, MAX_A));
    if (a) out.push({ q: clean(o.q, MAX_Q), a, ...(o.free === true || o.free === 1 ? { free: true } : {}) });
  }
  return out;
}

// The script a line is written in: Cyrillic is Russian, Arabic is Arabic, Latin is English (the chat's other languages).
export function langOf(t: string): Quote["lang"] {
  const n = (re: RegExp) => (t.match(re) || []).length;
  const he = n(/[א-ת]/g), ru = n(/[Ѐ-ӿ]/g), ar = n(/[؀-ۿ]/g), en = n(/[a-z]/gi);
  const top = Math.max(he, ru, ar, en);
  return top === 0 || top === he ? "" : top === ru ? "ru" : top === ar ? "ar" : "en";
}
export const LANG_MARK: Record<Quote["lang"], string> = { "": "", en: "במקור באנגלית", ru: "במקור ברוסית", ar: "במקור בערבית" };

// Hebrew words may carry one or two prefix letters (ו, ה, ב, ל, מ, ש, כ) and no letter before them.
const he = (words: string) => `(?<![\\u05d0-\\u05ea])[והבלמשכ]{0,2}(?:${words})`;
const heEnd = (words: string) => he(words) + "(?![\\u05d0-\\u05ea])";
const any = (...parts: string[]) => new RegExp(parts.filter(Boolean).join("|"), "i");
const en = (words: string) => `\\b(?:${words})`;

// A worry: a word that says so, or a topic that is a worry by itself (rain, stairs, the budget). A weaker topic (space,
// parking, noise, timing) counts only next to a worry word, so "the place is small and cosy" is not a worry.
const CUE = any(he("חושש|חוששים|חוששת|דואג|דואגים|דואגת|מודאג|מפחד|מפחדים|מפחדת|לחוץ|לחוצים|לא בטוח|לא בטוחים|לא בטוחה|מה אם|בעיה|בעייתי|קשה לנו"),
  en("worr|concern|afraid|scared|nervous|anxious|what if|problem|issue|not sure"), "беспоко|волну|боюсь|боимся|пережива|проблем|не уверен|а если|что если", "قلق|خائف|أخاف|نخاف|مشكلة|ماذا لو|لست متأكد");
type Topic = { he: string; re: RegExp; strong?: boolean };
const WORRY: Topic[] = [
  { he: "מזג האוויר", strong: true, re: any(he("גשם|גשום|סערה|שרב|מזג האוויר|מזג אוויר|רוח חזקה|יש רוח|תהיה רוח|הרבה רוח|קר מדי|יהיה קר|חם מדי|יהיה חם"), heEnd("רוחות|חום"), en("rain|wind|storm|heat ?wave|weather|too cold|too hot|cold (?:night|evening|weather)"), "дожд|ветер|ветр|(?<![а-яё])жар(?:а|у|ой|ко)(?![а-яё])|погод|(?<![а-яё])холодно(?![а-яё])|(?<![а-яё])холод(?:а|ом)?(?![а-яё])", "مطر|رياح|عاصفة|طقس|البرد") }, // not bare רוח (ברוח כפרית is a style), קור (מקור), cold (cold drinks), холодн (холодильник)
  { he: "נגישות ומדרגות", strong: true, re: any(he("נגישות|נגיש|כיסא גלגלים|כיסאות גלגלים|מדרגות|מעלית"), en("accessib|wheelchair|stairs|elevator|lift"), "инвалид|коляск|лестниц|лифт", "كرسي متحرك|درج|سلالم|مصعد") },
  { he: "תקציב", strong: true, re: any(he("תקציב|כמה זה עולה|כמה עולה|מחיר|עלות"), heEnd("יקר|יקרה|יקר מדי"), en("budget|expensive|afford|price|cost"), "бюджет|(?<![а-яё])дорого(?![а-яё])|дороговат|слишком дорог|(?<![а-яё])цен(?:а|ы|у|е|ой)?(?![а-яё])|стоим", "ميزانية|غالي|سعر|تكلفة") }, // not дорогие гости (dear guests) or сцена; not אורחים יקרים
  { he: "המקום צפוף", re: any(he("צפוף|צפופה|קטן|קטנה|אין מקום|לא ייכנס|ייכנס|יכנס"), en("space|small|tight|fit|room"), "тесн|мало места|помест", "ضيق|صغير|مساحة") },
  { he: "חניה וגישה למשאית", re: any(he("חניה|חנייה|משאית|פריקה|גישה"), en("parking|truck|unload|access"), "парков|грузов|подъезд|разгруз", "موقف|شاحنة|تفريغ") },
  { he: "רעש ושכנים", re: any(he("רעש|שכנים|שכנה"), en("noise|loud|neighbo"), "шум|сосед", "ضجيج|إزعاج|جيران") },
  { he: "זמנים", re: any(he("בזמן|איחור|יאחרו|מאחר|דחוף|זמן קצר|להספיק|יספיקו"), en("on time|late|urgent|in time|short notice"), "успе|опозд|срочн", "متأخر|عاجل|الوقت") },
];
const GENERAL = "חשש כללי, לשאול במה";
// "no problem" in any of the four languages is the opposite of a worry, so it is taken out before the worry words are read
const NO_WORRY = /אין בעי[הו]ת?|לא בעיה|בלי בעיה|לא בעייתי|\bno (?:problem|issue|worries)\b|not a problem|без проблем|нет проблем|не проблема|لا مشكلة|ما في مشكلة|مافي مشكلة/gi;

// What Caesar does not supply (none of these words is in engine/catalog.json; tests/chat-brief.test.mts checks it).
// "Mentioned", not "asked for": a customer who brings their own DJ still tells the rep something (power, space).
const OUTSIDE: Topic[] = [
  { he: "מוזיקה והגברה", re: any(he("דיג'יי|די ג'יי|דיג׳יי|די ג׳יי|הגברה|רמקול|רמקולים|מוזיקה|סאונד|תקליטן|להקה"), en("dj|music|speakers?|sound system"), "диджей|музык|колонк", "دي جي|موسيقى|سماعات") },
  { he: "תאורה", re: any(he("תאורה|תאורת|אורות|שרשרת נורות|לדים"), en("lighting|lights|fairy lights|string lights"), "освещ|гирлянд|подсвет", "إضاءة|أضواء") },
  { he: "פרחים, נרות ועיצוב", re: any(he("פרחים|נרות|בלונים|מרכזי שולחן|עיצוב שולחנות"), en("flowers|floral|centerpieces?|candles|balloons|decorations?"), "цвет(?:ы|ов|ами)|свеч|шар(?:ы|ов|ики)|декор|украшен", "زهور|ورود|شموع|بالونات|زينة") },
  { he: "מלצרים", re: any(he("מלצר|מלצרים|מלצריות|מלצרית"), en("waiters?|waitress|servers"), "официант", "نادل|نُدُل") },
  { he: "ברמן ואלכוהול", re: any(he("ברמן|ברמנים|ברמנית|אלכוהול|קוקטיילים"), en("bartenders?|alcohol|cocktails"), "бармен|алкогол|коктейл(?:и|ей|ями)", "نادل البار|كحول") }, // not drinks or wine: the catalog has drinks bars and wine glasses. Only the plural "קוקטיילים": "קוקטייל" alone is a standing reception (spec 28.12), as chat/chat.js reads it
  { he: "צלם", re: any(heEnd("צלם|צלמת|צלמים"), en("photographers?|photo booth"), "фотограф", "مصور") },
  { he: "אוהל, במה או חופה", re: any(he("אוהל|אוהלים|הבמה|במה קטנה|במה גדולה|במה מוגבהת|במה ללהקה|במה לדיג|חופה|פרגולה"), "(?:^|[,،]\\s*|(?:^|\\s)(?:עם|גם|צריך|צריכה|צריכים|רוצה|רוצים|ועם|וגם)\\s+|\\sו)במה(?=\\s*(?:[,.،!]|$|ו[\\u05d0-\\u05ea]|ל(?:להקה|דיג)))", en("tents?|stage|canopy|chuppah|huppah|pergola"), "шат[её]р|сцен|хуп", "خيمة|منصة|مسرح") },
  { he: "גנרטור", re: any(he("גנרטור"), en("generator"), "генератор", "مولد") },
  { he: "אטרקציות לילדים", re: any(he("מתנפח|מתנפחים|אטרקציה|אטרקציות|קוסם|ליצן"), en("bouncy|inflatable|attractions?|magician|clown"), "батут|аниматор|фокусник|клоун", "نطاطة|ساحر|مهرج") },
  { he: "עוגה", re: any(he("עוגה|עוגות"), en("cakes?"), "торт", "كعكة|كيك") },
  { he: "שירותים ניידים", re: any(he("שירותים כימיים|שירותים ניידים"), en("portable toilets?|restrooms?"), "биотуалет", "حمامات متنقلة") },
  // chat team, 13.12 (outside-catalog map, caesar/chat-test/outside-catalog-13-12.md); the chat says the same names back (chat/chat.js OUT)
  { he: "קייטרינג", re: any(he("קייטרינג|קייטרר|שף פרטי|ספק אוכל|ספק מזון"), en("catering|caterer"), "кейтеринг", "تموين|كاترينج") },
  { he: "רחבת ריקודים", re: any(he("רחבת ריקודים|רחבה לריקודים|משטח ריקודים|רחבת ריקוד"), en("dance ?floor"), "танцпол", "حلبة رقص|ساحة رقص") },
  { he: "ניקיון", re: any(heEnd("ניקיון|נקיון|לנקות|מנקים|מנקה"), en("cleaning|clean ?up|cleaners?"), "уборк", "تنظيف") }, // not פינוי: taking the gear back is Caesar's own
  { he: "אבטחה", re: any(heEnd("אבטחה|מאבטח|מאבטחים|מאבטחת"), en("security (?:guards?|staff)|guards?\\b"), "(?:^|[^а-яё])охран", "حراسة|حارس") },
  { he: "ביטוח", re: any(he("ביטוח"), en("insurance"), "страхов", "تأمين") },
];
export const OUTSIDE_WORDS = OUTSIDE.map((t) => t.he);

const quoteOf = (a: string): Quote => ({ text: a.length > MAX_QUOTE ? a.slice(0, MAX_QUOTE - 1).trimEnd() + "…" : a, lang: langOf(a) });

// A separate table asked for by its use: "שולחן לעוגה ולמתנות", "стол для торта", "طاولة للهدايا". That is equipment (the catalog
// has display tables), so the rep reads it as an ask, and the cake in it is not "outside the catalog" (spec, night 27.12).
const TABLE = /(?<![\u05d0-\u05ea])[והבלמשכ]{0,2}שולח(?:ן|נות)(?![\u05d0-\u05ea])|\btables?\b|(?<![а-яё])стол(?:ик)?(?:а|ы|ов|у|ом|е|и)?(?![а-яё])|طاولة|طاولات|ترابيزة/gi;
const TABLE_FOR: { he: string; re: RegExp }[] = [
  { he: "לעוגה", re: any(he("עוגה|עוגות"), en("cakes?"), "торт", "كعك|كيك") },
  { he: "למתנות", re: any(he("מתנות|מתנה"), en("gifts?|presents"), "подар", "هدايا|هدية") },
  { he: "לקינוחים", re: any(he("קינוחים|קינוח|מתוקים|קנדי בר"), en("desserts?|sweets|candy"), "десерт|сладост", "حلويات|حلو") },
];
// The uses named right after a table word, up to the end of the sentence; and the text with those stretches taken out,
// so the outside-the-catalog words don't read "a table for the cake" as the cake.
export function tableAsks(a: string): { uses: string[]; rest: string } {
  const uses: string[] = [];
  let rest = a;
  for (const m of a.matchAll(TABLE)) {
    const from = (m.index ?? 0), tail = a.slice(from, from + m[0].length + 40).split(/[.;!?؟\n]/)[0];
    const hit = TABLE_FOR.filter((t) => t.re.test(tail.slice(m[0].length)));
    if (!hit.length) continue;
    hit.forEach((t) => { if (!uses.includes(t.he)) uses.push(t.he); });
    rest = rest.replace(tail, " ");
  }
  return { uses, rest };
}

// The brief from what the customer typed in the chat (ready answers say nothing new: their meaning is already in the
// details) and the request box. skip: lines already shown to the rep (the questions they asked), so nothing is quoted twice.
export function chatBrief(turns: Turn[], wish = "", skip: string[] = []): Brief {
  const worries: string[] = [], outside: string[] = [], tables: string[] = [], quotes: Quote[] = [], seen = new Set([...skip, wish].map((s) => String(s || "").replace(/\s+/g, " ").trim()).filter(Boolean)); // the request is in its own box: its words, typed as the last answer, are never quoted again (five orders, 28.12)
  const said = turns.filter((t) => t.free).map((t) => t.a);
  const take = (a: string, quote: boolean) => {
    let hit = false;
    const cue = CUE.test(a.replace(NO_WORRY, " "));
    for (const t of WORRY) if (t.re.test(a) && (t.strong || cue)) { hit = true; if (!worries.includes(t.he)) worries.push(t.he); }
    if (cue && !hit) { hit = true; if (!worries.includes(GENERAL)) worries.push(GENERAL); }
    const tb = tableAsks(a);
    if (tb.uses.length) { hit = true; tb.uses.forEach((u) => { if (!tables.includes(u)) tables.push(u); }); }
    for (const t of OUTSIDE) if (t.re.test(tb.rest)) { hit = true; if (!outside.includes(t.he)) outside.push(t.he); }
    // a quote only where it helps: a worry or something outside the catalog, at most 3, never one the rep already reads
    if (hit && quote && quotes.length < 3 && ![...seen].some((s) => s && (a.includes(s) || s.includes(a)))) { quotes.push(quoteOf(a)); seen.add(a); }
  };
  said.forEach((a) => take(a, true));
  if (wish) take(wish, false); // the request is shown whole in its own box: named here, not quoted again
  return { worries: worries.slice(0, 4), outside: outside.slice(0, 6), quotes, ...(tables.length ? { tables } : {}) };
}

// The brief as the rep reads it, line by line (the mail, its plain-text copy and the back office use the same lines).
export function briefLines(b: Brief): string[] {
  return [
    b.tables?.length ? `ביקשו בשיחה שולחן נפרד: ${b.tables.join(", ")}.` : "",
    b.worries.length ? `חששות שעלו בשיחה: ${b.worries.join(", ")}.` : "",
    b.outside.length ? `הוזכר בשיחה ולא נמצא בקטלוג: ${b.outside.join(", ")}.` : "",
  ].filter(Boolean);
}
export const quoteText = (q: Quote) => `"${q.text}"${q.lang ? ` (${LANG_MARK[q.lang]})` : ""}`;
export const CHAT_LINK_WORDS = (n: number) => `השיחה המלאה (${n === 1 ? "תשובה אחת" : n + " תשובות"}) בעמוד הניהול`;
