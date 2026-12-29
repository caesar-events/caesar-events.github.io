// The count line on top of the back-office list reads as Hebrew in singular and plural (UX round 20).
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
const m = html.match(/function countLine\(nNew,nDue\)\{[\s\S]*?return a\+b\}/);
assert.ok(m, 'countLine is in admin.html');
const ctx = {}; vm.createContext(ctx); vm.runInContext(m[0], ctx);
const c = ctx.countLine;
assert.equal(c(1, -1), 'מפרט אחד מחכה לטיפול.');
assert.equal(c(3, -1), '3 מפרטים מחכים לטיפול.');
assert.equal(c(0, -1), 'אין מפרטים שמחכים לטיפול.');
assert.equal(c(1, 0), 'מפרט אחד מחכה לטיפול.', 'no follow-up words when nobody is due');
assert.equal(c(2, 1), '2 מפרטים מחכים לטיפול. יש מפרט אחד שצריך לחזור אליו היום, או שמועד החזרה כבר עבר.');
assert.equal(c(5, 3), '5 מפרטים מחכים לטיפול. יש 3 מפרטים שצריך לחזור אליהם היום, או שמועד החזרה כבר עבר.');
assert.ok(!/\$\{[^}]*\} מפרטים מחכים לטיפול\.\$\{TR/.test(html), 'the old plural-only line is gone');
console.log('ok admin count line (6 cases)');
// UX round 68: one meaning of "new" per card. The status reads as what is owed, "new" is only "since last visit";
// a follow-up date shows its year only when it isn't this year, like the event line.
assert.ok(/new:'מחכה לטיפול'/.test(html) && !/חדש, מחכה להצעה/.test(html), 'status label is "מחכה לטיפול" (no price words, Noam 22.12)');
assert.ok(html.includes('>רק מה שמחכה לטיפול<') && !html.includes('רק חדשים שמחכים להצעה'), 'filter matches the status label');
{
  const dm = html.match(/day=d=>\{const\[y,m,x\]=String\(d\|\|''\)\.split\('-'\)[\s\S]*?`:''\}/);
  assert.ok(dm, 'day() is in admin.html');
  const cx = { DAYS: ["יום א'", "יום ב'", "יום ג'", "יום ד'", "יום ה'", "יום ו'", 'שבת'] }; vm.createContext(cx);
  vm.runInContext('var ' + dm[0], cx);
  const y = new Date().getFullYear();
  assert.ok(cx.day(`${y}-12-11`).endsWith('11.12.' + y), 'dates are written one way: day.month.year, this year too (design 26.12)');
  assert.ok(cx.day(`${y + 1}-01-05`).endsWith('.' + (y + 1)), 'next year: year shown');
}
console.log('ok admin status words and dates');
// the delivery line says what we know (the mail service took it), not that it arrived
assert.ok(html.includes("rep_mail:'מייל המכירות',customer_mail:'מייל ללקוח'") && html.includes("x[k].ok?'נשלח':'לא נשלח'") && html.includes("'המפרט לא הגיע למייל המכירות'"), 'delivery line: "מייל המכירות: נשלח", or "המפרט לא הגיע למייל המכירות" (UX 29.12)');
assert.ok(!/הצעת מחיר|הצעת המחיר|לפני ההצעה/.test(html), "the rep desk says no price or quote anywhere (Noam 22.12)");
console.log('ok admin delivery words');
