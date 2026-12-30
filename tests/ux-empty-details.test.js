// Run: node tests/ux-empty-details.test.js   (no dependencies)
// Noam 30.12 on live: "נכנסתי מהמחשב וזה אוטומטית שם את הפרטים שלי לוודא שזה לא ככה ללקוחות, שהם ימלאו את הפרטים שלהם!"
// and "בבקשה לנציג להוריד את הדוגמה בפנים". The sign-up starts empty on every entry, no name is kept on the device,
// and the special-request box has no example inside it.
const fs = require('fs'), path = require('path'), assert = require('assert/strict'), vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const J = fs.readFileSync(path.join(__dirname, '..', 'ui', 'join.js'), 'utf8');
const lang = fs.readFileSync(path.join(__dirname, '..', 'chat', 'lang.js'), 'utf8');
// the boxes: only what was typed in this visit, and every entry clears that
assert.ok(J.includes('value="${esc(S.mail||\'\')}"') && !J.includes('S.user||S.mail'), 'the mail box never shows the saved mail');
assert.ok(html.includes("function startFlow(){S.back='start';S.mail=S.phone=S.name='';go('join')}") && html.includes("function askResume(r){RESUME=r;S.back='start';S.mail=S.phone=S.name='';go('join')}"), 'the brown button and a saved event start empty');
// the device keeps mail, phone and ticket only (the same two typed again need no code); no name, and nothing is put back in the boxes
const load = html.match(/try\{const m=JSON\.parse\(localStorage\.getItem\('ks_me'\)[^\n]*/)[0];
assert.ok(!load.includes('S.phone=') && !load.includes('S.name='), 'opening the app fills nothing in');
const ls = { m: { ks_me: JSON.stringify({ u: 'a@b.co', p: '050', n: 'נועם', t: 'T' }) }, getItem(k) { return this.m[k] ?? null; }, setItem(k, v) { this.m[k] = v; } };
const S = { scr: 'join' }; let TICKET = '';
new Function('localStorage', 'S', 'setT', 'render', 'firstName', load.replace('TICKET=m.t', 'setT(m.t)').replace(/\} \/\*.*$/, '}'))(ls, S, (t) => { TICKET = t; }, () => {}, () => '');
assert.equal(TICKET, 'T'); assert.equal(S.user, 'a@b.co'); assert.equal(S.phone, undefined); assert.equal(S.name, undefined);
assert.deepEqual(JSON.parse(ls.m.ks_me), { u: 'a@b.co', p: '050', t: 'T' }, 'a name kept by an older version is dropped');
assert.ok(!/setItem\('ks_me',JSON\.stringify\(\{[^}]*\bn:/.test(html), 'no name is saved any more');
// the screen of a known customer: empty boxes, "להמשיך", and the same two need no code
const ctx = { S: { back: 'start', lang: '', user: 'a@b.co' }, LIVE: true, RESUME: null, esc: (x) => x, backBtn: () => '', joinBackName: () => '', knownMe: () => true, window: {}, JOIN_T: null };
vm.createContext(ctx); vm.runInContext(J, ctx); const h = ctx.JOIN_T();
assert.ok(h.includes('>הפרטים שלכם<') && !h.includes('a@b.co') && h.includes('<span>אם הם כמו בפעם הקודמת, לא צריך קוד.</span>'), 'known: empty, told the same two need no code');
// what the device keeps, said the same way on the sign-up and in the privacy notice, in four languages
for (const k of ['אם הם כמו בפעם הקודמת, לא צריך קוד.', 'כדי שהנציג יחזור אליכם למייל ולטלפון הנכונים, ומיד ממשיכים לתמונה של המקום.'])
  assert.ok(new RegExp("'" + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "':\\['[^']+','[^']+','[^']+'\\]").test(lang), 'en, ru, ar: ' + k);
assert.ok(html.includes("['המייל והטלפון, כדי שבפעם הבאה לא תצטרכו קוד חדש.") && !html.includes('השם, המייל והטלפון, כדי שבפעם'), 'the privacy notice: no name on the device');
assert.ok(lang.includes('Your email and phone, so next time you do not need a new code.') && !/Your name, email and phone, so|Имя, e-mail и телефон, чтобы|الاسم والبريد الإلكتروني والهاتف، كي/.test(lang), 'and its translations');
for (const f of [html, J, lang]) assert.ok(!f.includes('להקליד אותם שוב') && !f.includes('אם הכול נכון'), 'no line says the details are already there');
// the special-request box: no example inside
assert.ok(/<textarea id="note" rows="2" maxlength="268" oninput=/.test(html), 'no placeholder in the note box');
console.log('ok 30.12: the sign-up starts empty, no name on the device, no example in the note box');
