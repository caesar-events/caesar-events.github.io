// Noam 22.12 (his words): "גם ללקוח וגם לא לצוות קיסר בשלב הזה אין מחירים באתר נקודה".
// The words count too: no quote, price or cost in anything the customer or Caesar's staff reads, in all four languages.
// The engine team owns the price code itself (NO_PRICE, priceTxt, ITEM_PRICES, admin price columns); this test guards the copy.
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const files = ["index.html", "chat/chat.js", "chat/lang.js", "spec/spec.js", "supabase/functions/api/mail-lang.ts", "supabase/functions/api/deliver.ts"];
// Quoted strings only, so comments and code names don't count. NO_PRICE is the engine's to remove (#665 told them).
const strings = s => (s.match(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g) || []).filter(x => !/^'את המחיר ייתן לכם הנציג'$/.test(x));
const banned = [/הצעת מחיר/, /הצעת המחיר/, /בלי עלות/, /כלול במחיר/, /המחיר לא כולל/, /לא משלמים/, /מחכה להצעת/,
  /\ba quote\b/i, /\bthe quote\b/i, /предложени[а-я]* цен/i, /عرض سعر/, /عرض السعر/];
for (const f of files) {
  const text = f.endsWith(".html") ? read(f).replace(/<!--[\s\S]*?-->/g, "") : read(f);
  for (const s of strings(text)) for (const b of banned) assert.ok(!b.test(s), `${f}: price wording left in ${s.slice(0, 120)}`);
}
// Plain page text too (engine 22.12: a live-only paragraph slipped past the quoted-string check), in every page the customer or the rep opens
const pages = ["index.html", "admin.html", "accessibility.html", "tools/preview/site-entry.html"].concat(fs.readdirSync(path.join(__dirname, "..")).filter(f => f.endsWith(".html")));
for (const f of new Set(pages)) {
  const text = read(f).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, "").replace(/<[^>]+>/g, " ");
  for (const b of banned) assert.ok(!b.test(text), `${f}: price wording left in the page text (${b})`);
}
// The neutral wording is there instead
const html = read("index.html");
assert.ok(!html.includes("'כמה זה עולה?'"), "the FAQ has no price question");
assert.ok(html.includes("'מה כלול בשירות?'"), "the FAQ asks what the service includes");
assert.ok(read("spec/spec.js").includes("סבלות לא כלולה"), "the spec says carrying is not included, with no price word");
console.log("ok ux-no-price");
