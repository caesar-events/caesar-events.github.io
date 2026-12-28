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
  const vm = require('vm'), ctx = { S: { back: 'start', lang: '' }, LIVE: false, esc: (x) => x, backBtn: () => '', joinBackName: () => '', JOIN_T: null };
  vm.createContext(ctx); vm.runInContext(J, ctx);
  assert.ok(typeof ctx.JOIN_T === 'function' && ctx.JOIN_T().includes('class="langs jlangs"'), 'ui/join.js runs and draws the row');
}
console.log('ok ui/join.js runs in strict mode');
