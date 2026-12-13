// The rep moves on by themselves (ux-rep-efficiency.md item 3): after a status change or "לא ענו, לנסות מחר" the next spec in the
// list as it shows now opens, with "למפרט הקודם" in the message, and the last one says the list is done.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
const grab = re => { const m = html.match(re); assert.ok(m, String(re)); return m[0]; };
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; }, ok = (c, m) => { assert.ok(c, m); n++; };
const classes = () => { const s = new Set(); return { toggle: (c, on) => (on ? s.add(c) : s.delete(c)), contains: c => s.has(c) }; };
const art = (id, hidden = false) => { const b = { attrs: {}, setAttribute(k, v) { this.attrs[k] = String(v); }, t: { textContent: '' }, querySelector() { return this.t; }, focus(o) { this.f = (this.f || 0) + 1; this.fo = o; } };
  return { id, hidden, dataset: { oid: id }, classList: classes(), isConnected: true, scrolled: 0, ox: b, querySelector: q => (q === '.ox' ? b : null), scrollIntoView() { this.scrolled++; } }; };
let WIDE = false, said = [], picked = [], msgHtml = '', all = false;
const arts = [art('a'), art('b', true), art('c'), art('d')], rows = arts.map(a => ({ dataset: { oid: a.id }, hidden: a.hidden }));
const ctx = {
  matchMedia: () => ({ matches: WIDE }), say: (t, k) => { said.push([t, k]); if (!t) msgHtml = ''; }, sayT: 0, clearTimeout() {}, setTimeout() {},
  deskPick: (id, f, s) => picked.push([id, f, s]), showAll: () => { all = true; },
  $: () => ({ insertAdjacentHTML: (w, h) => { msgHtml += h; } }),
  document: { querySelectorAll: q => (q === '.olist ol li' ? rows : q === '#orders>.ord' ? arts : q === '#orders>.ord.open' ? arts.filter(a => a.classList.contains('open')) : []),
    querySelector: q => arts.find(a => q === `#orders .ord[data-oid="${a.id}"]`) || null },
};
vm.createContext(ctx);
vm.runInContext(grab(/let PREV=null;[\s\S]*?function goBack\(\)\{[^\n]*\}/).replace('let PREV=null;', 'var PREV=null;'), ctx);
// the phone: the hidden one is skipped, the last one has no next
eq([ctx.nextOf(arts[0])?.id, ctx.nextOf(arts[2])?.id, ctx.nextOf(arts[3])], ['c', 'd', null]);
arts[0].classList.toggle('open', true);
ctx.moveOn(arts[0], ctx.nextOf(arts[0]), 'המצב עודכן.');
eq([arts[0].classList.contains('open'), arts[2].classList.contains('open'), arts[2].scrolled, arts[2].ox.attrs['aria-expanded'], arts[2].ox.t.textContent], [false, true, 1, 'true', 'לסגור'], 'the handled card folds, the next one opens at the top');
eq(said.at(-1), ['המצב עודכן. עברנו למפרט הבא.', 'ok']); ok(/class="mback" onclick="goBack\(\)">למפרט הקודם<\/button>/.test(msgHtml), 'a way back');
ctx.goBack();
eq([arts[0].classList.contains('open'), arts[2].classList.contains('open'), all], [true, false, false], 'back reopens the handled one');
said = []; ctx.moveOn(arts[3], ctx.nextOf(arts[3]), 'נשמר: לא ענו, לחזור מחר.');
eq(said, [['נשמר: לא ענו, לחזור מחר. סיימתם את כל המפרטים ברשימה הזו.', 'ok']], 'the end of the list says so');
// the desk: the order of the list beside the specs, its hidden rows skipped; back to a spec the filter now hides shows everything
WIDE = true; rows[2].hidden = true;
eq([ctx.nextOf(arts[0])?.id, ctx.nextOf(arts[2])?.id], ['d', 'd']);
ctx.moveOn(arts[0], ctx.nextOf(arts[0]), 'המצב עודכן.'); eq(picked.at(-1), ['d', true, true]);
rows[0].hidden = true; arts[0]._row = rows[0]; ctx.goBack(); eq([all, picked.at(-1)], [true, ['a', true, true]]);
// wiring: a status change other than back to "new", and only the "tomorrow" save of the tracking form
ok(/async function setStatus\(id,el\)\{el\.disabled=true;const a=el\.closest\('\.ord'\),nx=a&&el\.value!=='new'\?nextOf\(a\):null;/.test(html), 'next is worked out before the save');
ok(/if\(a\)deskSync\(a\);if\(a&&el\.value!=='new'\)moveOn\(a,nx,'המצב עודכן\.'\);else say\('המצב עודכן\.','ok'\)/.test(html));
ok(/f\.dataset\.next='1';f\.requestSubmit\(\)\}/.test(html), '"tomorrow" asks to move on');
ok(/if\(f\.dataset\.next\)moveOn\(a,nx,/.test(html) && /catch\(e\)\{delete f\.dataset\.msg;delete f\.dataset\.next;/.test(html), 'a plain tracking save stays put, a failed one too');
// focus moves with the spec on the phone, without a second scroll
ok(arts[2].ox.f > 0 && arts[2].ox.fo && arts[2].ox.fo.preventScroll === true, 'focus goes to the next card');
console.log(`ok admin rep next (${n} checks)`);
