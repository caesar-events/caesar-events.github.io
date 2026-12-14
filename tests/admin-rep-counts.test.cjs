// Rep-desk item 5 (ux-rep-efficiency.md): the quick-filter numbers and the lines above the list follow each status change, with no reload.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
const grab = re => { const m = html.match(re); assert.ok(m, String(re)); return m[0]; };
const ctx = { DK: { fail: {}, q: '', tr: true }, window: { TODAY: '2026-12-13' } };
vm.createContext(ctx);
vm.runInContext([grab(/function countLine\(nNew,nDue\)\{[\s\S]*?return a\+b\}/), grab(/function defLine\(n\)\{[^\n]*\}/), grab(/function deskCount\(\)\{[\s\S]*?defLine\(c\.new\)\+' '\}/)].join('\n'), ctx);
const card = s => ({ s, due: '' }), cards = [card('new'), card('new'), card('new'), card('confirmed')];
const em = () => ({ textContent: '' }), btns = ['all', 'new', 'urgent'].map(f => ({ dataset: { f }, e: em(), querySelector() { return this.e; }, classList: { on: {}, toggle(k, v) { this.on[k] = v; } } }));
const cl = { textContent: 'old' }, od = { firstChild: { nodeType: 3, textContent: 'old ' } }, opt = { dataset: { f: 'new', l: 'רק מה שמחכה להצעת מחיר' }, textContent: '' };
ctx.deskInfo = a => ({ s: a.s, urgent: false, due: !!a.due, week: false, fail: false });
ctx.document = { querySelectorAll: q => q === '#orders .ord' ? cards : q === '.olist .qf button' ? btns : q === '#ofl option[data-f]' ? [opt] : q === '.odef' ? [od] : [],
  querySelector: q => q === '#orders .ocount .cl' ? cl : null };
ctx.deskCount();
assert.deepEqual(btns.map(b => b.e.textContent), [4, 3, 0]);
assert.deepEqual(btns.map(b => !!b.classList.on.hot), [false, false, false], 'the urgent chip is filled only when something is urgent (design 13.12)');
assert.strictEqual(cl.textContent, '3 מפרטים מחכים להצעת מחיר.');
assert.strictEqual(od.firstChild.textContent, 'מוצגים 3 מפרטים שמחכים להצעת מחיר, האירוע הקרוב ראשון. ');
assert.strictEqual(opt.textContent, 'רק מה שמחכה להצעת מחיר (3)');
// the rep handles one: every number and line drops at once
cards[0].s = 'confirmed'; cards[1].due = '1'; ctx.deskCount();
assert.deepEqual(btns.map(b => b.e.textContent), [4, 2, 0]);
assert.strictEqual(cl.textContent, '2 מפרטים מחכים להצעת מחיר. יש מפרט אחד שצריך לחזור אליו היום, או שמועד החזרה כבר עבר.');
assert.strictEqual(od.firstChild.textContent, 'מוצגים 2 מפרטים שמחכים להצעת מחיר, האירוע הקרוב ראשון. ');
// without follow-up tracking the line says nothing about calling back
ctx.DK.tr = false; ctx.deskCount(); assert.strictEqual(cl.textContent, '2 מפרטים מחכים להצעת מחיר.');
// a status set back to "waiting for a quote" counts too: setStatus syncs whatever the new value
assert.match(html, /await call\('order_status',\{id,status:el\.value\}\);if\(a\)deskSync\(a\);if\(a&&el\.value!=='new'\)moveOn/);
console.log('ok admin-rep-counts');
