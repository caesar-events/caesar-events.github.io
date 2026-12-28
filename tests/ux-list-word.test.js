// Run: node tests/ux-list-word.test.js
// One word for one thing (coordinator 28.12, docs/ux-glossary.md): what the customer picks and changes before sending is
// "הרשימה"; from the button that leads to the sending screen ("לסיום ההזמנה") on, it is "המפרט". en/ru/ar say "list" all along.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync('index.html', 'utf8'), lang = fs.readFileSync('chat/lang.js', 'utf8'), gl = fs.readFileSync('docs/ux-glossary.md', 'utf8');
// the event screen: the bar at the bottom, the note on what was added, the undo line and the picture's note say "הרשימה"
for (const s of ["tu(k===1?'פריט ברשימה':'פריטים ברשימה')", 'ברשימה יש עוד פריט אחד שהוספנו', "tu('הסרנו מהרשימה:')", 'הרשימה כוללת את כל הציוד'])
  assert.ok(html.includes(s), 'event screen: ' + s);
for (const s of ['במפרט יש עוד', "'פריטים במפרט'", "'פריט במפרט'", 'הסרנו מהמפרט', 'המפרט כולל את כל הציוד'])
  assert.ok(!html.includes(s) && !lang.includes(s), 'old word on the event screen: ' + s);
for (const k of ["'פריט ברשימה':[", "'פריטים ברשימה':[", "'הסרנו מהרשימה:':['Removed from the list:'"]) assert.ok(lang.includes(k), 'en/ru/ar: ' + k);
// from the sending step on it stays "המפרט"
for (const s of ['לסיום ההזמנה', 'המפרט שלכם', 'המפרט נשלח']) assert.ok(html.includes(s), 'sending step: ' + s);
assert.ok(gl.includes('**הרשימה**') && gl.includes('איפה עוברים מ"רשימה" ל"מפרט"'), 'the glossary says where the word changes');
console.log('ok the list is "הרשימה" until the sending step');
// Noam 28.12 (his phone, the live site): "הכפתור סיום לא ברור צריך להיות שם משהו כמו לסיום הזמנה". The bar says "לסיום ההזמנה" with
// the item count small under it, the sending screen is "סיום ההזמנה", and every line that names that step says it; nothing there
// sounds like paying: the sending line still says a representative gets back to you, with no commitment.
{
  assert.ok(html.includes(`<span class="tm">\${tu('לסיום ההזמנה')}</span><small class="tc">\${c}</small>`), 'the bar: the finish label over the count');
  assert.ok(html.includes(`aria-label="\${tu('לסיום ההזמנה')}`), 'a screen reader hears the same label first');
  assert.ok(!html.includes('<span class="n" aria-hidden="true">${k}</span>'), 'the count is said once');
  assert.ok(html.includes("<h2>${tu('סיום ההזמנה')}</h2>"), 'the sending screen is named the same');
  assert.ok(!/להמשיך למפרט/.test(html) && !/להמשיך למפרט/.test(lang), 'the old name of the step is gone');
  assert.ok(html.includes('השליחה בלי התחייבות') && html.includes('ורק אז ההזמנה נסגרת'), 'no commitment, the rep confirms');
  for (const w of ['לתשלום', 'לקנייה', 'להזמנה מחייבת', 'ההזמנה אושרה']) assert.ok(!html.includes(w), 'nothing sounds like paying: ' + w);
  for (const k of ["'לסיום ההזמנה':['Finish the order','Завершить заказ','إتمام الطلب']", "'סיום ההזמנה':['Finish your order','Завершение заказа','إتمام الطلب']"]) assert.ok(lang.includes(k), 'en/ru/ar: ' + k);
  assert.ok(gl.includes('**"לסיום ההזמנה"**'), 'the glossary names the step');
  console.log('ok "לסיום ההזמנה" names the step to the sending screen');
}
