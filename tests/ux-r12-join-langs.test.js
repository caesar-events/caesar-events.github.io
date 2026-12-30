// Run: node tests/ux-r12-join-langs.test.js   (no dependencies)
// Release 12 (coordinator 28.12): the first sign-up, right after the brown button, carries the opening screen's language row,
// so a customer who missed it there switches here; a tap redraws in that language and keeps what was typed (S.mail, S.phone, S.name).
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const J = fs.readFileSync(path.join(__dirname, '..', 'ui', 'join.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const S = { back: 'start', lang: '' };
const JOIN_LANGS = new Function('S', J.match(/^var JOIN_LANGS=(\(\)=>\{[\s\S]*?\});$/m)[1].replace(/^\(\)=>\{/, '').replace(/\}$/, ''));
let row = JOIN_LANGS(S);
assert.ok(/<p class="langs jlangs" role="group" aria-label="שפה · Language">/.test(row), 'the row, labelled like the opening screen in Hebrew');
for (const k of ['he', 'en', 'ru', 'ar']) assert.ok(row.includes(`onclick="window.setLang&&setLang('${k}')"`), 'a button for ' + k);
assert.ok(row.includes('lang="he" dir="rtl" aria-pressed="true"'), 'Hebrew is the pressed one');
S.lang = 'ru'; row = JOIN_LANGS(S);
assert.ok(row.includes('aria-label="Язык"') && !/aria-label="[^"]*[\u0590-\u05FF]/.test(row), 'the label is in the screen\'s language, no Hebrew for a Russian customer');
assert.ok(row.includes('lang="ru" dir="ltr" aria-pressed="true"'), 'Russian is the pressed one');
S.back = 'checkout'; assert.equal(JOIN_LANGS(S), '', 'only on the first sign-up: later the chat already knows the language');
assert.ok(J.includes("${JOIN_LANGS()}</div>`;"), 'drawn at the end of the sign-up screen');
assert.ok(/'\.brand,\.langs,bdi'/.test(html), 'the names are never translated (uiSweep skips .langs)');
assert.ok(J.includes('oninput="joinOk(this);S.mail=this.value.trim();stash()"') && J.includes('S.phone=this.value.trim();stash()'), 'what was typed is kept, so the redraw keeps it');
console.log('ok release 12: the language row under the first sign-up');
// the file itself runs (it is 'use strict': a helper assigned without a declaration throws and the sign-up screen stays blank)
{
  const vm = require('vm'), ctx = { S: { back: 'start', lang: '' }, LIVE: false, esc: (x) => x, backBtn: () => '', joinBackName: () => '', knownMe: () => false, JOIN_T: null };
  vm.createContext(ctx); vm.runInContext(J, ctx);
  assert.ok(typeof ctx.JOIN_T === 'function' && ctx.JOIN_T().includes('class="langs jlangs"'), 'ui/join.js runs and draws the row');
}
console.log('ok ui/join.js runs in strict mode');
// Noam 29.12 "עדיין שאני נכנס מחדש האתר לא מבקש מייל וטלפון": the brown button shows the sign-up every time. A customer this phone
// knows types mail and phone again (Noam 30.12: customers fill in their own; the boxes start empty), and the same two need no code.
{
  const vm = require('vm'), ctx = { S: { back: 'start', lang: '', user: 'a@b.co', mail: '', phone: '' } /* startFlow clears what was typed */, LIVE: true, esc: (x) => x, backBtn: () => '', joinBackName: () => '', knownMe: () => true, window: {}, JOIN_T: null };
  vm.createContext(ctx); vm.runInContext(J, ctx);
  const h = ctx.JOIN_T();
  assert.ok(h.includes('>הפרטים שלכם<') && h.includes('id="em"') && !h.includes('value="a@b.co"') && !h.includes('value="0501234567"'), 'a known customer: the boxes start empty (Noam 30.12)');
  assert.ok(h.includes('onclick="join()">להמשיך<') && !h.includes('לשלוח לי קוד'), 'a known customer confirms with "להמשיך"');
  assert.ok(h.includes('<span>אם הם כמו בפעם הקודמת, לא צריך קוד.</span>'), 'and hears that the same two need no code');
  ctx.knownMe = () => false; ctx.S.user = null;
  const n = ctx.JOIN_T();
  assert.ok(n.includes('>נרשמים ומתחילים<') && n.includes('לשלוח לי קוד') && n.includes('<span>נשלח לכם קוד קצר למייל.</span>'), 'a new customer: sign-up as before');
}
{
  const idx = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(idx.includes("function startFlow(){S.back='start';S.mail=S.phone=S.name='';go('join')}"), 'the brown button always opens the sign-up');
  assert.ok(idx.includes("function newEvent(){evsPark();resetAll();startFlow()}"), 'a new event too');
  assert.ok(idx.includes("BACK_FOR=evShort(o);goOnSaved()}") && idx.includes("function goOnSaved(){if(needJoin('start'))return;go('photo')}"), 'going on with a saved event skips it when signed in');
  const sm = idx.match(/^const digits=.*$/m)[0] + '\n' + idx.match(/^const sameMe=.*$/m)[0];
  const mk = (stored) => new Function('LIVE', 'TICKET', 'S', 'localStorage', sm + '\nreturn sameMe;')(true, 't1', { user: 'A@b.co', phone: '' }, { getItem: () => JSON.stringify({ u: 'A@b.co', p: stored, t: 't1' }) });
  assert.ok(mk('050-1234567')('a@b.co', '0501234567'), 'same mail (any case) and same phone digits: no new code');
  assert.ok(mk('050-1234567')('a@b.co', '+972501234567'), '+972 is the same phone');
  assert.ok(!mk('050-1234567')('a@b.co', '0529999999'), 'another phone: a code, so the server keeps it');
  assert.ok(!mk('050-1234567')('c@d.co', '0501234567'), 'another mail: a code');
}
console.log('ok 29.12: sign-up on every brown button, known customers confirm');
