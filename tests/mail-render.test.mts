// Run: node --experimental-strip-types tests/mail-render.test.mts
// The mails hold up in a mail app that drops the <style> block (the Gmail app with an Outlook, Yahoo or work address):
// every link carries its colour inline, the mail reads right to left on its own, and the room tag and the app's notes
// keep their colours there too. Checked in saved HTML, tools/preview/mail (design, mail render check 13.12).
import assert from "node:assert/strict";
import { linkColour, LINK, mailShell } from "../supabase/functions/api/mail.ts";
import { repEmail, customerEmail } from "../supabase/functions/api/deliver.ts";
import { codeEmail } from "../supabase/functions/api/verify.ts";

assert.equal(linkColour('<a href="tel:050">x</a>'), `<a href="tel:050" style="color:${LINK}">x</a>`);
assert.equal(linkColour('<a href="x" style="color:#fff">y</a>'), '<a href="x" style="color:#fff">y</a>', "a link with its own style is left alone");
assert.ok(mailShell('<a href="mailto:a@b.c">a</a>').includes(`<a href="mailto:a@b.c" style="color:${LINK}">`));

const spec: any = {
  orderId: "0", no: "K-1", guests: 40, date: "2027-01-21", address: "רחוב 1", area: "sharon", areaName: "השרון", style: "בוהו",
  eventType: "יום הולדת", note: "", viz: "x", app: { tight: ["ספה"], nofit: ["עמדת קבלה"] },
  customer: { email: "c@example.com", phone: "050-0000000", verified: false, name: "דנה" }, details: {},
  lines: [{ id: "sofa", name: "ספה", q: 1, unit: "יחידה", reason: "", origin: "auto", group: "lounge", room: true }], removed: [], assumptions: [],
};
const strip = (h: string) => h.replace(/<!--\[if mso\]>[\s\S]*?<!\[endif\]-->/g, "").replace(/<style[\s\S]*?<\/style>/g, "");
for (const [name, html] of [["rep", repEmail(spec, "cid:p", Date.parse("2027-01-10")).html], ["customer", customerEmail(spec, "cid:p", true).html], ["code", codeEmail("123456").html]] as const) {
  const h = strip(html);
  for (const a of h.match(/<a [^>]*>/g) || []) assert.match(a, /style="[^"]*color:/, `${name}: a link without its own colour: ${a.slice(0, 80)}`);
  assert.match(h, /<body dir="rtl"/, `${name}: right to left without the style block`);
  assert.match(h, /class="cz-card" dir="rtl"[^>]*text-align:right/, `${name}: the card says right-aligned itself`);
}
const rep = strip(repEmail(spec, "cid:p", Date.parse("2027-01-10")).html);
assert.match(rep, /background:#F3ECE2[^"]*">[\s\S]*?<b>מה חריג במפרט:<\/b><br>• /, "the app's notes sit in the top block, which keeps its colour inline (25.12)");
console.log("mail render: links coloured inline, right to left and the rep's boxes hold without the style block");
