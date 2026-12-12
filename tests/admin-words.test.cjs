// The count line on top of the back-office list reads as Hebrew in singular and plural (UX round 20).
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
const m = html.match(/function countLine\(nNew,nDue\)\{[\s\S]*?return a\+b\}/);
assert.ok(m, 'countLine is in admin.html');
const ctx = {}; vm.createContext(ctx); vm.runInContext(m[0], ctx);
const c = ctx.countLine;
assert.equal(c(1, -1), 'מפרט אחד מחכה להצעת מחיר.');
assert.equal(c(3, -1), '3 מפרטים מחכים להצעת מחיר.');
assert.equal(c(0, -1), 'אין מפרטים שמחכים להצעת מחיר.');
assert.equal(c(1, 0), 'מפרט אחד מחכה להצעת מחיר.', 'no follow-up words when nobody is due');
assert.equal(c(2, 1), '2 מפרטים מחכים להצעת מחיר. יש מפרט אחד שצריך לחזור אליו היום, או שהתאריך שלו כבר עבר.');
assert.equal(c(5, 3), '5 מפרטים מחכים להצעת מחיר. יש 3 מפרטים שצריך לחזור אליהם היום, או שהתאריך שלהם כבר עבר.');
assert.ok(!/\$\{[^}]*\} מפרטים מחכים להצעת מחיר\.\$\{TR/.test(html), 'the old plural-only line is gone');
console.log('ok admin count line (6 cases)');
