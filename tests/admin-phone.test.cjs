// The rep page on a phone (UX round 61): the quick filters work in the phone select with or without rep tracking,
// say how many specs each holds, say so when none fit, and call / WhatsApp sit right under each spec's header.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
const grab = re => { const m = html.match(re); assert.ok(m, String(re)); return m[0]; };
const code = [grab(/function filt\(\)\{[\s\S]*?\n  const none=searchNone\(\),e=\$\('ofe'\);if\(e\)e\.hidden=n>0\|\|none\}/), grab(/function deskInfo\(a\)\{[\s\S]*?hit:repMatch\(a\.dataset\.q\|\|'',DK\.q\)\}\}/),
  grab(/function repMatch\(key,q\)\{[^\n]*\}/), grab(/const urgentOf=[^\n]*;/), grab(/function searchNone\(\)\{[^\n]*\}/)].join('\n');
const card = (s, ev, o = {}) => ({ hidden: false, dataset: { ev, oid: o.id || ev + s, due: o.due || '', h: o.h || '' },
  querySelector: q => q === 'header select' ? { value: s } : q === '.dslot .overdue' ? null : null });
const cards = [card('new', '2026-12-15'), card('confirmed', '2026-12-30', { due: '1', h: 'דנה' }), card('cancelled', '2026-12-16'), card('new', '2027-02-01', { id: 'x' })];
const sel = { value: '' }, empty = { hidden: true };
const ctx = { DK: { fail: { x: 1 }, q: '', tr: false }, window: { TODAY: '2026-12-13' }, document: { querySelectorAll: q => q.includes('osn') ? [] : cards }, $: id => id === 'ofl' ? sel : id === 'ofe' ? empty : null };
vm.createContext(ctx); vm.runInContext(code, ctx);
const shown = v => { sel.value = v; ctx.filt(); return cards.map(c => !c.hidden); };
assert.deepEqual(shown(''), [true, true, true, true]);
assert.deepEqual(shown('new'), [true, false, false, true], 'new: waiting for a quote');
assert.deepEqual(shown('week'), [true, false, false, false], 'week: event in the next 7 days, not cancelled');
assert.deepEqual(shown('due'), [false, true, false, false]);
assert.deepEqual(shown('none'), [true, false, true, true]);
assert.deepEqual(shown('h:דנה'), [false, true, false, false]);
assert.deepEqual(shown('fail'), [false, false, false, true]);
assert.equal(empty.hidden, true, 'specs fit, so no empty line');
cards.length = 1; shown('due'); assert.equal(empty.hidden, false, 'an empty filter says so');
// The select is there without tracking too, and the new and coming-week choices don't depend on it.
const flt = grab(/\+`<div class="flt">[\s\S]*?<\/p>`/);
assert.ok(!/\+\(TR\?`<div class="flt">/.test(html), 'the filter is not tracking-only any more');
assert.ok(flt.indexOf('value="new"') < flt.indexOf('${TR?') && flt.indexOf('value="week"') < flt.indexOf('${TR?'));
assert.ok(/#ofl option\[data-f\]'\)\)o\.textContent=`\$\{o\.dataset\.l\} \(\$\{c\[o\.dataset\.f\]\}\)`/.test(html), 'each choice says how many specs it holds');
// Call and WhatsApp at the top of the card on a phone, hidden on a computer and in print.
assert.ok(/<\/select><\/header>\n   \$\{o\.phone\?`<p class="ct ct-top">/.test(html));
assert.ok(/@media\(min-width:1100px\)\{\.ord \.ct-top\{display:none\}\}/.test(html));
assert.ok(/@media print[\s\S]*?\.ct,/.test(html) || /\.dv,\.ct,/.test(html), 'print hides the contact buttons');
console.log('ok admin phone filters and contact row (10 checks)');
