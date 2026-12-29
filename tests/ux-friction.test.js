// UX friction audit 13.12: the send bar says what is still missing (address, date) and a tap goes to it.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
let n = 0; const t = (name, f) => { f(); n++; console.log('ok ' + name); };
const grab = (name) => { const i = html.indexOf(`function ${name}(`); assert.ok(i >= 0, name); let d = 0;
  for (let j = html.indexOf('{', i); j < html.length; j++) { if (html[j] === '{') d++; else if (html[j] === '}' && !--d) return html.slice(i, j + 1); } };
const line = (start) => { const i = html.indexOf(start); assert.ok(i >= 0, start); return html.slice(i, html.indexOf('\n', i)); };
const need = line('const sendNeed='), labs = line('const NEED_LAB='), upd = html.slice(html.indexOf('const needLab='), html.indexOf('\n', html.indexOf("'החליקו כדי לשלוח לנציג')}", html.indexOf('const needLab='))));

function page(S) {
  const lab = { textContent: 'החליקו כדי לשלוח לנציג' }, knob = { parentElement: { querySelector: () => lab }, setAttribute() {} };
  let tried = 0;
  const ctx = { S: Object.assign({ scr: 'checkout', busy: false, addr: '', date: '' }, S), $: id => (id === 'knob' ? knob : { textContent: '' }),
    Date, setTimeout: () => 0, placeOrder: () => { tried++ }, toast() {}, DESK: false };
  vm.createContext(ctx);
  vm.runInContext(`var swLast=0,sendArm=0,tu=s=>s;${need}\n${labs}\n${upd}\n${grab("sendTap")}\n${grab("trackTap")}\nthis.sendNeed=sendNeed;this.needLab=needLab;this.sendTap=sendTap;this.trackTap=trackTap;`, ctx);
  return { ctx, lab, tried: () => tried };
}

t('what is missing: the address first, then the date, then nothing', () => {
  assert.equal(page({}).ctx.sendNeed(), 'addr');
  assert.equal(page({ addr: 'הרצל 5' }).ctx.sendNeed(), 'date');
  assert.equal(page({ addr: 'הרצל 5', date: '2027-03-15' }).ctx.sendNeed(), '');
  assert.equal(page({ addr: '   5 ', date: '2027-03-15' }).ctx.sendNeed(), 'addr', 'a few spaces are not an address');
});
t('the bar says what is missing, and goes back to the send words once it is filled', () => {
  const p = page({ date: '2027-03-15' });
  p.ctx.needLab(); assert.equal(p.lab.textContent, 'חסרה כתובת. הקישו כאן כדי להשלים');
  p.ctx.S.addr = 'הרצל 5, נתניה'; p.ctx.needLab(); assert.equal(p.lab.textContent, 'החליקו כדי לשלוח לנציג');
  p.ctx.S.date = ''; p.ctx.needLab(); assert.equal(p.lab.textContent, 'חסר תאריך. הקישו כאן כדי להשלים');
  p.ctx.S.busy = true; p.ctx.S.date = '2027-03-15'; p.ctx.needLab(); assert.equal(p.lab.textContent, 'חסר תאריך. הקישו כאן כדי להשלים', 'not while sending');
});
t('a tap while something is missing goes to it at once (placeOrder checks and sends nothing), and is not a first tap of two', () => {
  const p = page({});
  p.ctx.sendTap({ detail: 1 }); assert.equal(p.tried(), 1);
  assert.equal(vm.runInContext('sendArm', p.ctx), 0, 'no armed second tap');
  const q = page({ addr: 'הרצל 5, נתניה', date: '2027-03-15' });
  q.ctx.sendTap({ detail: 1 }); assert.equal(q.tried(), 0, 'with nothing missing the first tap still only arms');
});
t('the bar is drawn with the missing words, and typing the address or date refreshes it', () => {
  assert.ok(html.includes('<div class="swipe" id="swipe" onclick="trackTap(event)"><span class="lab" id="swlab">${sendNeed()?needText(sendNeed()):tu(DESK?'));
  assert.ok(/<input id="addr"[^>]*oninput="[^"]*needLab\(\)"/.test(html));
  assert.ok(/<input id="date"[^>]*oninput="dPend\(\)"/.test(html) && /function dPend\(\)\{[^\n]*needLab\(\)/.test(html) && /function dOk\(\)\{[^\n]*needLab\(\)/.test(html), 'the date field refreshes the bar through dPend and "זה התאריך" (dOk)');
});
t('placeOrder still checks the same two things, so a tap that goes to a field can never send', () => {
  const po = html.slice(html.indexOf('async function placeOrder(){'), html.indexOf('async function placeOrder(){') + 1500);
  assert.ok(po.includes("if(addr.length<5)return fail(") && po.includes('if(!S.date)return fail('));
});
t('while something is missing, a tap anywhere on the bar goes to it; a tap on the knob is left to sendTap, and a full spec sends nothing from the track', () => {
  const p = page({}), knob = { closest: s => s === '#knob' ? {} : null }, track = { closest: () => null };
  p.ctx.trackTap({ target: track }); assert.equal(p.tried(), 1, 'the track goes to the missing field');
  p.ctx.trackTap({ target: knob }); assert.equal(p.tried(), 1, 'the knob is sendTap\'s');
  const q = page({ addr: 'הרצל 5, נתניה', date: '2027-03-15' }); q.ctx.trackTap({ target: track }); assert.equal(q.tried(), 0, 'nothing missing, nothing sent');
});
t('on a desktop the missing line says לחצו, as the rest of the bar does', () => {
  const p = page({}); p.ctx.DESK = true; p.ctx.needLab(); assert.equal(p.lab.textContent, 'חסרה כתובת. לחצו כאן כדי להשלים');
});
console.log(`ux friction: ${n} tests passed`);
// a screen reader hears what is still missing when it reaches the knob (chat review of #482)
assert.ok(html.includes('aria-label="${tu(\'לשלוח לנציג\')}" aria-describedby="swlab"') && html.includes('<span class="lab" id="swlab">'), 'the knob is described by the bar words');
console.log('ok the knob is described by the bar words, so a screen reader hears what is missing');
