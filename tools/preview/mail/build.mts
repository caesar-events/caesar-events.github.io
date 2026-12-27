// Saves the three mails (customer, rep, sign-up code) as HTML files with made-up sample data, to look at them without
// sending anything: node --experimental-strip-types tools/preview/mail/build.mts [out-folder]
// Open tools/preview/mail/view.html to see them at phone and desktop width, light and dark.
import { writeFileSync, mkdirSync } from "node:fs";
import { repEmail, customerEmail } from "../../../supabase/functions/api/deliver.ts";
import { codeEmail } from "../../../supabase/functions/api/verify.ts";

const out = process.argv[2] || new URL(".", import.meta.url).pathname + "out";
mkdirSync(out, { recursive: true });
const picture = process.argv[3] || "../../../../share.jpg"; // in a real mail the picture travels inside the mail (cid); a third argument sets another path
const spec: any = {
  orderId: "00000000-0000-0000-0000-000000000000", no: "K-104208", guests: 60, date: "2027-01-21",
  address: "רחוב הדוגמה 1, עיר לדוגמה", area: "sharon", areaName: "השרון", style: "בוהו שיק", layout: "", eventType: "יום הולדת",
  note: "נשמח לפינת ישיבה נמוכה ליד הבר.\nאפשר להגיע להקים מהצהריים. שאלה מהשיחה: אפשר לקבל את הציוד כבר ביום חמישי?", viz: "x",
  customer: { email: "customer@example.com", phone: "050-0000000", verified: true, name: "דנה" },
  details: { season: "חורף", time: "בערב", setting: "בחוץ", food: "מזנון", seating: "חלק יושבים וחלק עומדים" },
  lines: [
    { id: "tb-oak", name: "שולחן עץ אלון ענק", q: 6, unit: "יחידות", reason: "60 אורחים ליד השולחנות, עד 10 לשולחן", origin: "picked", group: "tables" },
    { id: "ch-x", name: "כיסא ביירון מושב שמנת", q: 64, unit: "יחידות", reason: "כיסא לכל אחד מ-60 היושבים ליד שולחן, ועוד 5% רזרבה", origin: "picked", group: "chairs" },
    { id: "sofa", name: "ספה מודולרית מייזי שמנת", q: 1, unit: "יחידה", reason: "לפי הסגנון שבחרתם", origin: "auto", group: "lounge", room: true },
    { id: "bar", name: "בר משקאות כפרי", q: 2, unit: "יחידות", reason: "בר משקאות לכל 40 אורחים", origin: "auto", group: "bars" },
    { id: "heater", name: "תנור חימום", q: 3, unit: "יחידות", reason: "תנור לכל 20 אורחים בחורף בחוץ", origin: "auto", group: "extras", optional: true },
    { id: "plate", name: "צלחת", q: 63, unit: "יחידות", reason: "", origin: "auto", group: "tableware" },
    { id: "fork", name: "מזלג", q: 63, unit: "יחידות", reason: "", origin: "auto", group: "tableware" },
  ],
  removed: [{ id: "umb", name: "שמשייה", reason: "" }],
  assumptions: ["יחס מזנונים: מזנון לכל 40 אורחים (הנחה עד שקיסר יאשר)"],
  // what the phone noticed about the room, so the rep's "מה האפליקציה שמה לב אליו" block (with "כדאי לברר עם הלקוח") shows
  app: { tight: ["ספה מודולרית מייזי שמנת"], nofit: ["עמדת קבלה"] },
};
const pages: Record<string, { subject: string; html: string }> = {
  customer: customerEmail(spec, picture, true),
  // the same customer mail in the three other languages the chat speaks (details.lang); the rep's copy stays Hebrew
  ...Object.fromEntries(["en", "ru", "ar"].map((lang) => [`customer-${lang}`, customerEmail({ ...spec, customer: { ...spec.customer, name: lang === "he" ? "דנה" : "Dana" }, details: { ...spec.details, lang } }, picture, true)])),
  rep: repEmail(spec, picture, Date.parse("2027-01-10")),
  // the same spec from a customer whose address is not checked yet: the rep's top block says to call first
  "rep-unverified": repEmail({ ...spec, customer: { ...spec.customer, verified: false } }, picture, Date.parse("2027-01-10")),
  // a long list (the catalog grows past 78 products, 22.12): a heading each time the group changes, new groups under "ציוד נוסף"
  ...(() => { const g = ["tables", "seating", "lounge", "bar", "buffet", "comfort", "service", "lighting", "stage"], long = { ...spec, lines: Array.from({ length: 40 }, (_, i) => ({ id: "p" + i, name: ["שולחן אבירים מעץ אלון מלא באורך שלושה מטרים", "כיסא קפה בסגנון וינאי עם מושב קש טבעי", "ספה דו-מושבית מרופדת קטיפה בגוון ירוק זית", "בר משקאות נייד עם משטח שיש וחזית עץ", "מזנון הגשה עם שלוש קומות", "מאוורר עמוד עם ערפול מים", "עמדת קבלה מוארת", "שרשרת נורות חמות לחצר", "במה מודולרית בגובה ארבעים סנטימטר"][Math.floor(i / 5) % 9] + " " + (i % 5 + 1), q: 1 + (i * 7) % 60, unit: "יחידות", reason: i % 3 ? "לפי מספר האורחים וסוג האירוע, ועוד רזרבה קטנה" : "", origin: i % 3 ? "auto" : "picked", group: g[Math.floor(i / 5) % 9] })) };
    return { "customer-long": customerEmail(long, picture, true), "customer-long-en": customerEmail({ ...long, details: { ...spec.details, lang: "en" } }, picture, true), "customer-long-ru": customerEmail({ ...long, details: { ...spec.details, lang: "ru" } }, picture, true), "rep-long": repEmail(long, picture, Date.parse("2027-01-10")) }; })(),
  code: codeEmail("482915"),
  "code-en": codeEmail("482915", "en"),
  "code-ru": codeEmail("482915", "ru"),
  "code-ar": codeEmail("482915", "ar"),
};
for (const [k, m] of Object.entries(pages)) {
  const doc = /^<!doctype/i.test(m.html) ? m.html : `<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0">${m.html}</body></html>`;
  const page = doc.replace("</head>", `<title>${m.subject.replace(/</g, "&lt;")}</title></head>`);
  writeFileSync(`${out}/${k}.html`, page);
  // dark: a mail app that honours prefers-color-scheme (Apple Mail, Outlook.com, Outlook for Mac and phone), so the mail's own dark rules switch on
  writeFileSync(`${out}/${k}.dark.html`, page.replace(/@media\s*\(prefers-color-scheme:\s*dark\)/g, "@media all").replace("</head>", "<style>html{background:#1E1E1E}</style></head>"));
  // nodark: a dark mail window that keeps the mail's colours and paints its own dark background behind anything left transparent
  writeFileSync(`${out}/${k}.nodark.html`, page.replace("</head>", "<style>html{background:#1E1E1E}</style></head>"));
  // gmail: an approximation of the Gmail phone app's dark mode, which inverts the mail's colours itself and keeps pictures
  // noimg: pictures blocked (Outlook's default, Gmail when asked): only the alt text and the box behind it show
  writeFileSync(`${out}/${k}.noimg.html`, page.replace(/<img src="[^"]*"/g, '<img src=""'));
  // nostyle: a mail app that drops the <style> block and keeps only inline styles (the Gmail app with an Outlook, Yahoo or
  // work address, and some web mail): the mail must still read right to left, in its own colours, in one column
  writeFileSync(`${out}/${k}.nostyle.html`, page.replace(/<!--\[if mso\]>[\s\S]*?<!\[endif\]-->/g, "").replace(/<style[\s\S]*?<\/style>/g, ""));
  // outlook: a worst-case stand-in for Outlook for Windows (Word draws the mail): the <!--[if mso]> parts show, the
  // <style> block and rounded corners are gone, padding and width hold only on table cells (not on p, div, span or a),
  // and pictures are blocked as Outlook does by default. Not Outlook itself: a check that nothing needs what Word drops.
  const mso = page
    .replace(/<!--\[if mso\]>([\s\S]*?)<!\[endif\]-->/g, "$1").replace(/<!--\[if !mso\]><!-->[\s\S]*?<!--<!\[endif\]-->/g, "")
    .replace(/<style>[\s\S]*?<\/style>/, "")
    .replace(/<(p|div|span|a|h1|h2)\b([^>]*?)style="([^"]*)"/g, (_m, tag, pre, st) =>
      `<${tag}${pre}style="${st.replace(/(^|;)\s*(padding(-[a-z]+)?|border-radius|max-width|min-width|display:inline-block)[^;]*/g, "$1")}"`)
    .replace(/border-radius:[^;"]*;?/g, "")
    .replace(/<img src="[^"]*"/g, '<img src=""')
    .replace(/mso-padding-alt:/g, "padding:"); // what Outlook reads in place of padding
  writeFileSync(`${out}/${k}.outlook.html`, mso);
  writeFileSync(`${out}/${k}.gmail.html`, page.replace("</head>", "<style>html{background:#fff;filter:invert(1) hue-rotate(180deg)}img{filter:invert(1) hue-rotate(180deg)}</style></head>"));
}
console.log("saved", Object.keys(pages).join(", "), "in", out);
