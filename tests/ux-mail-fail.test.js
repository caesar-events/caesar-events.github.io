// UX 14.12 (spec's delivery drill, caesar/delivery-drill-14-12.md): when mail fails, the customer is never blamed and never left waiting for a mail that won't come.
const fs = require('fs'), assert = require('assert');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
// sign-up: a busy or capped mail service is not the customer's address
assert.ok(html.includes("r.d.error==='mail_busy'?'לא הצלחנו לשלוח את הקוד כרגע, וזו לא בעיה בכתובת שלכם. נסו שוב בעוד כמה דקות.':r.d.error==='mail'?'לא הצלחנו לשלוח קוד למייל הזה. בדקו את הכתובת ונסו שוב.'"), 'mail_busy has its own calm line, before the real refusal');
// done screen: the rep has it, the customer's mail didn't go
const line = html.split('\n').find(l => l.startsWith(' ${o.saved?`<p class="cap">'));
assert.ok(line, 'the done screen cap line');
const cap = new Function('o', 'VZ', 'window', 'return `' + line.trim().replace(/^\$\{/, '${') + '`');
const yes = cap({ saved: 1, delivered: 1, mailed: 1 }, {}, {});
assert.ok(yes.includes('שלחנו אליכם מייל') && !yes.includes('לא נשלח'));
const noDl = cap({ saved: 1, delivered: 1, mailed: 0, spec: { lines: [] } }, {}, { CaesarSpec: {} });
assert.ok(noDl.includes('המפרט הגיע לנציג') && noDl.includes('המייל אליכם לא נשלח, אבל אפשר להוריד עותק של המפרט למטה.'), noDl);
const noSpec = cap({ saved: 1, delivered: 1, mailed: 0 }, {}, {});
assert.ok(noSpec.includes('המייל אליכם לא נשלח, אבל הנציג יחזור אליכם עם כל הפרטים.'), noSpec);
console.log('ux-mail-fail: ok');
