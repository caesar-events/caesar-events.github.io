// Noam 29.12 ("התאריך נבחר בלי שלחצתי"): on an iPhone the date wheel puts a date in the checkout's "תאריך האירוע" field as it
// opens and fires input/change as it opens and closes. The field's value is only a pick in waiting: S.date, which the list, the
// bar and the order read, changes only on "זה התאריך" (dOk), and a pick in waiting is never sent.
const assert = require('assert'), fs = require('fs'), vm = require('vm');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const line = s => { const i = html.indexOf(s); assert.ok(i >= 0, s); return html.slice(i, html.indexOf('\n', i)); };
const src = [line('const dPending='), line('function dPend('), line('function dOk('), line('const sendNeed=')].join('\n');
function page(S) {
  const els = { date: { value: S.date || '', focus() {} }, dok: { hidden: true }, cerr: { textContent: 'x' }, dhint: { hidden: false }, dshow: { textContent: '' } };
  const calls = { changed: 0, stash: 0 };
  const ctx = { S: Object.assign({ scr: 'checkout', addr: 'הרצל 5, נתניה', date: '' }, S), $: id => els[id], today: () => '2026-12-29',
    dShow() {}, dateChanged() { calls.changed++ }, stash() { calls.stash++ }, needLab() {} };
  vm.createContext(ctx); vm.runInContext(src + '\nthis.dPending=dPending;this.dPend=dPend;this.dOk=dOk;this.sendNeed=sendNeed;', ctx);
  return { ctx, els, calls };
}
let n = 0; const t = (name, f) => { f(); n++; };
t('the wheel opening on an empty field puts a date in it: nothing is chosen', () => {
  const p = page({}); p.els.date.value = '2026-12-29'; p.ctx.dPend();
  assert.equal(p.ctx.S.date, ''); assert.equal(p.els.dok.hidden, false, '"זה התאריך" shows'); assert.equal(p.calls.changed, 0, 'the list does not move');
  assert.equal(p.ctx.sendNeed(), 'pend', 'and the bar says the date is not confirmed, so nothing is sent');
});
t('"זה התאריך" confirms the pick', () => {
  const p = page({}); p.els.date.value = '2027-08-15'; p.ctx.dPend(); p.ctx.dOk();
  assert.equal(p.ctx.S.date, '2027-08-15'); assert.equal(p.ctx.S.dateChat, false); assert.equal(p.els.dok.hidden, true); assert.equal(p.els.dhint.hidden, true);
  assert.equal(p.calls.changed, 1, 'the list follows the date'); assert.equal(p.ctx.sendNeed(), '');
});
t('a date from the chat stays; opening and closing the wheel on it changes nothing', () => {
  const p = page({ date: '2027-05-15', dateChat: true }); p.ctx.dPend();
  assert.equal(p.ctx.S.date, '2027-05-15'); assert.equal(p.ctx.S.dateChat, true); assert.equal(p.els.dok.hidden, true); assert.equal(p.ctx.sendNeed(), '');
});
t('another day picked over the chat\'s date waits too, and the order is not sent with either until it is confirmed', () => {
  const p = page({ date: '2027-05-15', dateChat: true }); p.els.date.value = '2027-06-01'; p.ctx.dPend();
  assert.equal(p.ctx.S.date, '2027-05-15'); assert.equal(p.ctx.sendNeed(), 'pend');
});
t('emptying the field clears the date at once (that chooses nothing)', () => {
  const p = page({ date: '2027-05-15' }); p.els.date.value = ''; p.ctx.dPend();
  assert.equal(p.ctx.S.date, ''); assert.equal(p.els.dok.hidden, true); assert.equal(p.ctx.sendNeed(), 'date');
});
t('placeOrder checks a pick in waiting before anything else about the date', () => {
  const po = html.slice(html.indexOf("if(addr.length<5)return fail("), html.indexOf("if(S.date<today())return fail("));
  assert.ok(po.indexOf('if(dPending())return fail(') >= 0 && po.indexOf('if(dPending())') < po.indexOf('if(!S.date)'));
  assert.ok(/<input id="date" type="date"[^>]*oninput="dPend\(\)" onchange="dPend\(\)">/.test(html), 'the field\'s own events only wait');
  assert.ok(html.includes(`<button type="button" class="chipb go" id="dok" onclick="dOk()" hidden>\${tu('זה התאריך')}</button>`), 'a clear confirm button, in the page\'s language');
});
t('the new words are in all four languages', () => {
  const L = fs.readFileSync(__dirname + '/../chat/lang.js', 'utf8');
  for (const k of ['התאריך עוד לא אושר. לחצו כאן כדי להשלים', 'התאריך עוד לא אושר. הקישו כאן כדי להשלים', 'בחרתם תאריך. לחצו \\"זה התאריך\\" כדי לאשר אותו.']) assert.ok(L.includes('"' + k + '": ["'), k);
});
console.log(`checkout date press: ${n} checks passed`);
