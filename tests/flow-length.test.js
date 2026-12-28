// Flow length (UX round 66): fewer taps on the way to the spec, nothing asked that wasn't asked before.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = (fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8') + '\n' + require('fs').readFileSync(require('path').join(__dirname, '..', 'ui', 'join.js'), 'utf8') /* the sign-up screen moved to ui/join.js (UX 28.12) */);
let n = 0; const t = (name, f) => { f(); n++; console.log('ok ' + name); };
const grab = (re, what) => { const m = html.match(re); assert.ok(m, what + ' is in index.html'); return m[0]; };

// the area follows the town in the address
const areaCode = grab(/const AREA_TOWNS=\{[\s\S]*?\n(?=const AREAS=)/, 'the town list');
const ctx = { S: { area: 'sharon', addr: '', areaMine: false }, els: {}, $: id => ctx.els[id] || null, tu: (s) => s };
vm.createContext(ctx); vm.runInContext(areaCode + ';this.areaOf=areaOf;this.areaGuess=areaGuess;', ctx);
t('a town in the address gives its area', () => {
  assert.equal(ctx.areaOf('הרצל 5, חיפה'), 'far');
  assert.equal(ctx.areaOf('דרך מנחם בגין 1 תל אביב'), 'center');
  assert.equal(ctx.areaOf('הנשיא 3, ירושלים'), 'jlm');
  assert.equal(ctx.areaOf('רחוב ירושלים 5, נתניה'), 'sharon', 'the last town named wins');
  assert.equal(ctx.areaOf('השקד 4, כפר לא ידוע'), null, 'an unknown town gives nothing');
  assert.equal(ctx.areaOf('נתניהו 4'), null, 'only whole words');
});
t('the guess fills the area and says so, until the customer picks one', () => {
  ctx.els = { area: { value: 'sharon' }, areah: { textContent: '' } };
  ctx.S.addr = 'הגפן 2, באר שבע'; ctx.areaGuess();
  assert.equal(ctx.S.area, 'far'); assert.equal(ctx.els.area.value, 'far'); assert.ok(/לפי הכתובת/.test(ctx.els.areah.textContent));
  ctx.S.areaMine = true; ctx.S.addr = 'הגפן 2, רעננה'; ctx.areaGuess(); assert.equal(ctx.S.area, 'far', 'a picked area stays');
});
t('an unknown town asks to check the area once the field is left, not while typing (release 13)', () => {
  ctx.S.areaMine = false; ctx.S.area = 'sharon'; ctx.els = { area: { value: 'sharon' }, areah: { textContent: '' } };
  ctx.S.addr = 'השקד 4, כפר לא ידוע'; ctx.areaGuess();
  assert.equal(ctx.els.areah.textContent, '', 'nothing while typing');
  ctx.areaGuess(true);
  assert.ok(/בדקו שהאזור נכון/.test(ctx.els.areah.textContent), 'asked to check on leaving the field');
  assert.equal(ctx.S.area, 'sharon', 'the area is not changed for them');
  ctx.S.addr = ''; ctx.areaGuess(true); assert.equal(ctx.els.areah.textContent, '', 'an empty field asks nothing');
  assert.ok(/id="addr"[^>]*onchange="areaGuess\(true\)"/.test(html), 'the address field checks on leaving');
});
t('on the order screen the address comes before the area, and a pick is remembered', () => {
  assert.ok(html.indexOf('<label for="addr">') < html.indexOf('<label for="area">'));
  assert.ok(/onchange="S\.area=this\.value;S\.areaMine=true;keep\(\)"/.test(html));
  assert.ok(/EV_KEEP=\[[^\]]*'areaMine','areaAuto'/.test(html), 'kept across a refresh');
});

// the code checks itself
const codeIn = grab(/function codeIn\(el\)\{[^\n]*\n/, 'codeIn');
t('the code checks itself once 6 digits are in, once per code', () => {
  const c = { calls: 0, S: { busy: false } }; vm.createContext(c);
  vm.runInContext(codeIn + ';this.verifyCode=()=>{this.calls++};this.codeIn=codeIn;', c);
  const el = { value: '4829', dataset: {} };
  c.codeIn(el); assert.equal(c.calls, 0, 'not before 6 digits');
  el.value = '482 915'; c.codeIn(el); assert.equal(c.calls, 1, 'a pasted code with a space');
  c.codeIn(el); assert.equal(c.calls, 1, 'not twice for the same code');
  el.value = '482916'; c.codeIn(el); assert.equal(c.calls, 2, 'a changed code tries again');
  assert.ok(/<input id="code"[^>]*maxlength="9"[^>]*oninput="codeIn\(this\)"/.test(html));
});

// one-tap guest counts
const chips = grab(/function guestChips\(fn='setGuests'\)\{[^\n]*\n/, 'guestChips');
t('round guest counts in one tap, only what the place takes', () => {
  const c = { MING: 10, S: { guests: 40 }, capV: 100 }; vm.createContext(c);
  vm.runInContext(chips + ';this.cap=()=>this.capV;this.guestChips=guestChips;', c);
  const all = c.guestChips(); assert.equal((all.match(/<button/g) || []).length, 5); assert.ok(/aria-pressed="true" onclick="setGuests\(40-S\.guests\)">40</.test(all));
  c.capV = 64; assert.equal((c.guestChips().match(/<button/g) || []).length, 3, 'a small place: 20, 40, 60');
  c.capV = 30; assert.equal(c.guestChips(), '', 'one chip is no choice');
  assert.ok(/\$\{guestChips\('skipStep'\)\}/.test(html), 'in the general list\'s count sheet (the guests screen went into the chat, UX 28.12 night)');
  assert.ok(/onclick="bumpGuests\(20-S\.guests\)">20</.test((c.capV=100,c.guestChips('bumpGuests'))) && /\$\{guestChips\('bumpGuests'\)\}/.test(html), 'and in the guests sheet on the result screen (UX 13.12 personas)');
});
console.log(`flow length: ${n} tests passed`);
// the hand-picked area survives a tab reload (sessionStorage KEEP), so a later address keystroke can't overwrite it
{
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
  const keep = (src.match(/var KEEP=\[([^\]]*)\]/) || [])[1] || '';
  require('assert').ok(/'areaMine'/.test(keep) && /'areaAuto'/.test(keep), 'areaMine and areaAuto are in KEEP');
  console.log('ok area pick kept across reload');
}
// on a computer (DESK: mouse, no touch) the words say mouse and drag, not swipe, long-press or finger
{
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8'), A = require('assert');
  A.ok(src.includes(":tu(DESK?'גררו את העיגול כדי לשלוח לנציג':'החליקו כדי לשלוח לנציג')}"), 'send bar label on a computer');
  A.equal((src.match(/\?'גררו את העיגול כדי לשלוח לנציג':'החליקו כדי לשלוח לנציג'/g) || []).length, 4, 'the label is the same wherever it is reset (and in needLab, UX 13.12)');
  A.ok(src.includes("'לחצו שוב על העיגול כדי לשלוח לנציג.'"), 'second press on a computer');
  A.ok(src.includes('לחצו עליה בכפתור הימני של העכבר'), 'save picture on a computer');
  A.ok(src.includes("'דגם להמחשה בגודל אמיתי. '+(ar?") && src.includes(":desk?'גררו כדי לסובב. "), '3D model on a computer'); // the hint after the model loads (before it: 'טוענים את התצוגה בתלת־ממד…')
  A.ok(src.includes("DESK)?tu('לחצו פעמיים כדי להגדיל"), 'zoom hint on a computer');
  A.ok(!/בטלפון הזה|בטלפון שלכם|יוצאת מהטלפון|נשארת רק בטלפון/.test(src), 'what stays on the device says "device", true on a tablet or computer too');
  console.log('ok computer wording');
}
// a double tap on the code check (server 409 "busy") says what is happening, not a vague "something went wrong"
{
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
  require('assert').ok(!src.includes('משהו לא הסתדר'), 'no vague error line');
  require('assert').ok(/r\.status===409\?'הקוד הקודם שהקלדתם עוד בבדיקה\./.test(src), '409 on the code check is explained');
  console.log('ok code check 409 wording');
}
{ // glossary (docs/ux-glossary.md): one name per thing in customer copy
  const fs2 = require('fs'), p2 = require('path'), a2 = require('assert');
  const src = fs2.readFileSync(p2.join(__dirname, '..', 'index.html'), 'utf8');
  const admin = fs2.readFileSync(p2.join(__dirname, '..', 'admin.html'), 'utf8');
  a2.ok(!src.includes('צילום'), 'the customer photo is "תמונה", never "צילום"');
  a2.ok(!src.includes('החלל'), 'the venue is "המקום", never "החלל"');
  a2.ok(!src.includes('ההזמנה לא תישלח'), 'what is sent is the spec, not the order');
  a2.ok(admin.includes("new:'מחכה לטיפול',confirmed:'חזרו ללקוח'") && !/הצעת מחיר|'נשלחה הצעה'|'מחכים להצעה'/.test(admin), 'rep statuses say where the request stands, with no price words (Noam 22.12)');
  a2.ok(admin.includes('המלצה, לאשר עם הלקוח') && !admin.includes('>הצעה, לאשר'), 'an optional line is a recommendation, not a quote');
  a2.ok(!src.includes('מספר הזמנה'), 'the sent spec has a request number, not an order number');
  a2.ok(src.includes('>אין תמונה? להמשיך במקום לדוגמה<'), 'the sample venue reads as a way to go on without a photo, not as an example picture');
  console.log('ok glossary');
}
