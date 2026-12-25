// Run: node --experimental-strip-types tests/comma-names.test.mts
// (25.12, after UX's #778 on the list screen) an item name with its own comma ("בר משקאות כפרי, טופ נירוסטה" from Caesar's site,
// "Cross-back chair, natural wood" in English) never reads as two items where names are listed together: the customer's
// saved file, the customer mail, the rep mail and the rep page split such a list with semicolons ("؛" in Arabic). A very long
// site name stays whole in all four. Sample data only; nothing is sent.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { repEmail, customerEmail, repText, joinNames, oddLines } from "../supabase/functions/api/deliver.ts";
const require = createRequire(import.meta.url);
const S = require("../spec/spec.js");
const COMMA = "בר משקאות כפרי, טופ נירוסטה", LONG = "בונבונייר ברלה גבוהה/בונבונייר ברלה נמוכה/בונבונייר ברלה עגולה";
let n = 0; const t = (name: string, f: () => void) => { f(); n++; console.log("ok " + name); };

t("joinNames: commas inside a name switch the list to semicolons, Arabic to its own", () => {
  assert.equal(joinNames(["שולחן", "כיסא"]), "שולחן, כיסא");
  assert.equal(joinNames(["שולחן", "כיסא"], "ar"), "שולחן، כיסא", "Arabic keeps its own comma, as the phone (#778)");
  assert.equal(joinNames([COMMA, "כיסא"]), COMMA + "; כיסא");
  assert.equal(joinNames(["كرسي بظهر متقاطع، خشب طبيعي", "منصة"], "ar"), "كرسي بظهر متقاطع، خشب طبيعي؛ منصة");
});
const base: any = { orderId: "0", no: "K-C1", guests: 60, date: "2027-01-21", address: "רחוב הדוגמה 1", area: "sharon", areaName: "השרון",
  style: "", layout: "", eventType: "יום הולדת", note: "", viz: "", customer: { email: "c@example.com", phone: "050-0000000", verified: true, name: "דנה" },
  details: {}, lines: [{ id: "site-343", name: COMMA, q: 1, unit: "יחידה", reason: "", origin: "picked", group: "bar", optional: true },
    { id: "site-3274", name: LONG, q: 4, unit: "יחידות", reason: "", origin: "picked", group: "decor" },
    { id: "bin", name: "פח", q: 12, unit: "יחידות", reason: "", origin: "auto", group: "service", optional: true }],
  removed: [{ id: "site-343b", name: COMMA, reason: "" }, { id: "umb", name: "שמשייה", reason: "" }], assumptions: [],
  app: { nofit: [COMMA, "עמדת קבלה"], tight: [] } };
t("rep mail and its text: the unusual list and the removed line read as two items", () => {
  const h = repEmail(base, "", Date.parse("2027-01-10")).html, x = repText(base, "", Date.parse("2027-01-10"));
  for (const s of [h, x]) {
    assert.ok(s.includes(`${COMMA}; עמדת קבלה`), "nofit");
    assert.ok(s.includes(`${COMMA} × 1; פח × 12`), "recommendations");
    assert.ok(s.includes(`${COMMA}; שמשייה`), "removed");
    assert.ok(s.includes(LONG), "the long name stays whole");
  }
  assert.ok(oddLines(base).length >= 2);
});
t("customer mail in four languages: the removed line reads as two items", () => {
  for (const lang of ["he", "en", "ru", "ar"]) {
    const h = customerEmail({ ...base, details: { lang } }, "", true).html;
    assert.ok(h.includes(`${COMMA}${lang === "ar" ? "؛" : ";"} שמשייה`), lang + " removed"); assert.ok(h.includes(LONG), lang + " long name");
  }
});
t("customer's saved file in four languages: the removed line reads as two items, the long name stays whole", () => {
  for (const lang of ["he", "en", "ru", "ar"]) {
    const d = S.documentHTML({ no: "K-C1", guests: 60, lang, lines: base.lines.map((l: any) => ({ ...l })), removed: base.removed });
    assert.ok(/בר משקאות כפרי, טופ נירוסטה(<\/span>)?[;؛] (<span[^>]*>)?שמשייה/.test(d), lang + " removed: " + (d.match(/מה שהורדנו[\s\S]{0,300}/) || [""])[0].slice(-200));
    assert.ok(d.includes(LONG), lang + " long name");
  }
});
t("rep page: the ask block's lists read right", () => {
  const html = readFileSync(new URL("../admin.html", import.meta.url), "utf8");
  const pick = (f: string) => html.match(new RegExp("function " + f + "\\([^)]*\\)\\{.*\\n"))![0];
  const nj = html.match(/const nj=.*\n/)![0];
  const ctx: any = { esc: (v: any) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" } as any)[c]) };
  vm.createContext(ctx); vm.runInContext(nj + pick("noteParts") + pick("askLines"), ctx);
  const a = ctx.askLines({ note: "", guests: 60, lines: base.lines, app: { nofit: [COMMA, "עמדת קבלה"], tight: [COMMA], sample: false } });
  assert.ok(a.includes(`${COMMA}; עמדת קבלה`) && a.includes(`${COMMA} × 1; פח × 12`) && a.includes(`מקום ל: ${COMMA}.`));
});

// (regression pass 25.12) the app's tableware pieces are one recommendation on the rep's side, not six names on every order
t("tableware is one entry in the rep's recommendations, mail and desk", () => {
  const tw = { ...base, app: undefined, lines: [{ id: "plate", name: "צלחת לבנה", q: 63, unit: "יחידות", reason: "", origin: "auto", group: "tableware", optional: true },
    { id: "fork", name: "מזלג", q: 63, unit: "יחידות", reason: "", origin: "auto", group: "tableware", optional: true }, { id: "heater", name: "תנור חימום", q: 3, unit: "יחידות", reason: "", origin: "auto", group: "comfort", optional: true }] };
  const o = oddLines(tw).find((x) => x.startsWith("המלצה"))!;
  assert.equal(o, "המלצה שלנו, לאשר עם הלקוח: תנור חימום × 3, כלי האוכל שברשימה.");
  const html = readFileSync(new URL("../admin.html", import.meta.url), "utf8");
  const ctx: any = { esc: (v: any) => String(v ?? "") }; vm.createContext(ctx);
  vm.runInContext(html.match(/const nj=.*\n/)![0] + html.match(/function noteParts\([^)]*\)\{.*\n/)![0] + html.match(/function askLines\([^)]*\)\{.*\n/)![0], ctx);
  assert.ok(ctx.askLines({ note: "", guests: 60, lines: tw.lines }).includes("המלצה שלנו, לאשר: תנור חימום × 3, כלי האוכל שברשימה."));
});
console.log(`comma names: ${n} tests passed`);
