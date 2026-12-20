// UX wording on the rep page: errors say what happened and what to do, also on a phone.
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const h=fs.readFileSync(__dirname+'/../admin.html','utf8');
const fn=h.match(/function dvWhy\(d\)\{[^\n]*\}/)[0];
const ctx={};vm.createContext(ctx);vm.runInContext(fn+';this.dvWhy=dvWhy',ctx);
assert.strictEqual(ctx.dvWhy('not configured: REP_EMAIL'),'עוד לא הוגדרה כתובת מייל לנציג.');
assert.strictEqual(ctx.dvWhy('not configured: RESEND_API_KEY'),'שירות המייל עוד לא מחובר.');
assert.match(ctx.dvWhy('failed: TimeoutError'),/שירות המייל לא קיבל/);
assert.match(ctx.dvWhy('refused 500'),/שירות המייל לא קיבל/);
assert.strictEqual(ctx.dvWhy(''),'נסו שוב בעוד כמה דקות.');
assert.strictEqual(ctx.dvWhy(undefined),'נסו שוב בעוד כמה דקות.');
assert.ok(!h.includes('מצביעים על'),'no hover-only advice');
assert.ok(h.includes("'משהו השתבש אצלנו. נסו שוב בעוד רגע.'"));
assert.ok(h.includes("empty:'הקובץ ריק. הורידו את הקובץ מכאן, מלאו אותו ונסו שוב.'"));
assert.ok(h.includes("אפשר להעלות את אותו הקובץ שוב."));
// resend reads the reason after the list is refreshed
assert.match(h,/await loadDeliveries\(\[id\]\);if\(r\.busy\)\{[^}]*\}else if\(\(r\.already\|\|\[\]\)\.includes\(ch\)\)\{[^}]*\}else if\(r\.sent&&r\.sent\[ch\]\)/); // #602's busy and already first; UX 14.12: one resend for the rep copy and the customer copy
console.log('admin-rep-words ok');
// each product row's inputs say which product they belong to (screen readers)
assert.ok(h.includes('aria-label="שם המוצר ${esc(p.name)}"')&&h.includes('aria-label="תיאור של ${esc(p.name)}"'));
// a partial import counts the updated products in plain Hebrew too: never "עודכנו 1 מוצרים" or "עודכנו 0 מוצרים"
assert.ok(h.includes("${d.updated===0?'אף מוצר לא עודכן':d.updated===1?'מוצר אחד עודכן':'עודכנו '+d.updated+' מוצרים'}"));
