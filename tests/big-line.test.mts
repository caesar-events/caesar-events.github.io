// Run: node --experimental-strip-types tests/big-line.test.mts
// (26.12, the spec team's rep-reading pass at 20, 60, 150 and 400 guests) over 100 guests the list is built for 100. The rep's
// first screen tells the rep to complete the rest with the customer, and the customer's mail and saved file say in one line,
// in their language, that the list is for 100 of about N and a representative completes the rest. Sample data only.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { customerEmail, customerText, oddLines } from "../supabase/functions/api/deliver.ts";
import { bigLineIn } from "../supabase/functions/api/mail-lang.ts";
const require = createRequire(import.meta.url);
const S = require("../spec/spec.js");
const base: any = { orderId: "0", no: "K-B1", guests: 100, date: "2027-01-21", address: "רחוב הדוגמה 1", area: "sharon", areaName: "השרון", style: "", layout: "", eventType: "", note: "", viz: "",
  customer: { email: "c@example.com", phone: "050-0000000", verified: true, name: "דנה" }, details: {}, assumptions: [], removed: [],
  lines: [{ id: "tb-oak", name: "שולחן אלון", q: 10, unit: "יחידות", reason: "", origin: "auto", group: "tables" }], app: { big: 400 } };
const WANT: Record<string, string> = { he: "רשימה ל-100 אורחים מתוך כ-400. נציג של קיסר ישלים את השאר.", en: "A list for 100 guests out of about 400.", ru: "Список на 100 гостей из примерно 400.", ar: "قائمة لـ100 ضيف من نحو 400." };
let n = 0;
for (const lang of ["he", "en", "ru", "ar"]) {
  const s = { ...base, details: { lang } };
  assert.ok(customerEmail(s, "", true).html.includes(WANT[lang]), lang + " customer mail"); n++;
  assert.ok(customerText(s, "", true).includes(WANT[lang]), lang + " customer text"); n++;
  assert.ok(S.documentHTML({ no: "K-B1", guests: 100, big: 400, lang, lines: base.lines.map((l: any) => ({ ...l })), removed: [] }).includes(WANT[lang]), lang + " saved file"); n++;
  assert.ok(!customerEmail({ ...s, app: {} }, "", true).html.includes(WANT[lang]), lang + " no line at 100 or fewer"); n++;
}
assert.equal(bigLineIn(60, undefined, "he"), "");
assert.ok(oddLines(base).includes("באירוע יגיעו בערך 400 אורחים. המפרט נבנה ל-100 אורחים, ואת השאר משלימים בשיחה עם הלקוח."), "the rep is told to complete the rest, not that a rep will");
console.log(`big line: ${n + 2} checks passed`);
