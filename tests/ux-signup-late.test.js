// UX 27.12 night (Noam: "תראה מתי אתה מבקש את הפרטים כי זה ביקש ממני תוך כדי השאלון"): the questions open without sign-up,
// and sign-up comes once, after the last question and right before the list and the picture. The phone stays in the sign-up.
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const html = (fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8') + '\n' + require('fs').readFileSync(require('path').join(__dirname, '..', 'ui', 'join.js'), 'utf8') /* the sign-up screen moved to ui/join.js (UX 28.12) */);
const lang = fs.readFileSync(path.join(__dirname, '..', 'chat', 'lang.js'), 'utf8');
let n = 0; const ok = (name, f) => { f(); n++; console.log('ok ' + name); };
const line = re => { const m = html.match(re); assert.ok(m, 'missing: ' + re); return m[0]; };

ok('the questions open without sign-up', () => {
  assert.ok(html.includes('id="gochat" onclick="stopSeen();openChat()"'));
  assert.ok(!/needJoin\('chat'\)/.test(html), 'no sign-up before the chat anywhere');
});

ok('every way on to the list and the picture asks for sign-up first, once', () => {
  assert.ok(html.includes("async function analyze(){\n  if(S.busy)return;if(typeof needJoin==='function'&&needJoin('event'))return;S.busy=true;"));
  const nj = line(/function needJoin\(next\)\{.*\n/), aj = line(/function afterJoin\(b\)\{.*\n/);
  const run = signed => {
    const log = []; const S = { busy: false, back: null }, st = { signed };
    const f = new Function('S', 'signedUp', 'go', 'clearIfFloor', 'openChat', 'skipGeneral', 'CH', 'log',
      nj + aj + "async function analyze(){if(S.busy)return;if(typeof needJoin==='function'&&needJoin('event'))return;log.push('analyze')}\nreturn {analyze,afterJoin};");
    const CH = { done: ['x'], a: [1] };
    const a = f(S, () => st.signed, s => log.push('go:' + s), () => log.push('clear'), () => log.push('chat'), () => log.push('skip'), CH, log);
    return { S, log, a, CH, st };
  };
  const out = run(false); out.a.analyze();
  assert.deepEqual(out.log, ['go:join']); assert.equal(out.S.back, 'event', 'not signed up: the sign-up screen, remembering where to go');
  out.st.signed = true; out.a.afterJoin('event');
  assert.deepEqual(out.log.slice(1), ['go:guests', 'clear', 'analyze'], 'signed up now: on to the list with the answers'); assert.equal(out.CH.done, null, 'the chat\'s goodbye card is gone');
  const signed = run(true); signed.a.analyze(); assert.deepEqual(signed.log, ['analyze'], 'signed up: straight on');
});

ok('after sign-up the chat\'s answers go on; the skip still gives the clean general list', () => {
  assert.ok(html.includes("else if(b==='event'){if(typeof CH==='object')CH.done=null;analyze()}else skipGeneral()"));
});

ok('back from the sign-up after the questions shows the summary again', () => {
  const name = line(/const joinBackName=.*\n/), back = line(/function joinBack\(\)\{.*\n/);
  const log = [], S = { back: 'event', verify: 'a@b.co' }, CH = { a: [1, 2] };
  const f = new Function('S', 'CH', 'go', 'openChat', 'V', 'let QS_SKIP=false;' + name + back + 'return {joinBackName,joinBack};');
  const j = f(S, CH, s => log.push('go:' + s), () => log.push('chat'), {});
  assert.equal(j.joinBackName('event'), 'חזרה לשאלות');
  j.joinBack(); assert.deepEqual(log, ['go:guests', 'chat']); assert.equal(S.verify, null);
});

ok('after a refresh on the sign-up, the way back is named by where it lands', () => {
  const name = line(/const joinBackName=.*\n/), back = line(/function joinBack\(\)\{.*\n/);
  const log = [], S = { back: 'event', advised: true }; // the chat isn't loaded again yet: no CH
  const f = new Function('S', 'go', 'openChat', 'V', 'let QS_SKIP=false;' + name + back + 'return {joinBackName,joinBack};');
  const j = f(S, s => log.push('go:' + s), () => log.push('chat'), {});
  assert.equal(j.joinBackName('event'), 'חזרה לאירוע שלכם');
  j.joinBack(); assert.deepEqual(log, ['go:guests']);
  S.advised = false; assert.equal(j.joinBackName('event'), 'חזרה לשאלות');
  assert.equal(j.joinBackName('analyze'), 'חזרה למספר האורחים');
});

ok('the code screen: a new code and a fix of the address, nothing typed is lost', () => {
  assert.ok(html.includes('onclick="resendCode()">לשלוח קוד חדש</button>') && html.includes('onclick="fixMail()">לתקן את המייל</button>'));
  assert.ok(html.includes("function resendCode(){if(S.busy)return;S.verify=null;keep();join()}"));
  assert.ok(/value="\$\{esc\(S\.user\|\|S\.mail\|\|''\)\}"/.test(html) && /value="\$\{esc\(S\.phone\|\|''\)\}"/.test(html), 'the form is filled again from what was typed');
});

ok('the code field: autofill, numbers, paste, sends itself on the sixth digit, and is ready again after the mail app', () => {
  const c = line(/<input id="code".*?verifyCode\(\)">/);
  for (const a of ['class="v2-otp"', 'inputmode="numeric"', 'autocomplete="one-time-code"', 'pattern="[0-9]*"', 'dir="ltr"', 'oninput="codeIn(this)"', 'onpaste="setTimeout(()=>codeIn(this))"'])
    assert.ok(c.includes(a), a);
  const codeIn = line(/function codeIn\(el\)\{.*\n/); let sent = 0;
  const f = new Function('S', 'verifyCode', codeIn + 'return codeIn;')({ busy: false }, () => sent++);
  const el = { value: '482 915', dataset: {} }; f(el); assert.equal(sent, 1, 'a pasted "482 915" goes'); f(el); assert.equal(sent, 1, 'not twice');
  assert.ok(html.includes("document.visibilityState==='visible'&&S.scr==='join'&&S.verify"), 'back from the mail app: the field takes the paste');
  assert.ok(/var KEEP=\[[^\]]*'verify'/.test(html), 'the code screen survives a reload');
});

ok('one plain line on why we ask, and the screens in design\'s pieces', () => {
  assert.ok(html.includes('<p class="v2-help"><svg') && html.includes('<span>המפרט יגיע למייל, ונציג של קיסר אירועים יחזור אליכם בטלפון רק לגבי האירוע הזה.</span>'));
  assert.equal((html.match(/<div class="v2 jn">/g) || []).length, 2, 'sign-up and code');
  assert.ok(html.includes('<label class="v2-fld" for="ph"><span>טלפון</span>'), 'the phone stays');
});

ok('every new line has English, Russian and Arabic', () => {
  for (const k of ['הקוד במייל שלכם', 'שלחנו קוד בן 6 ספרות אל', 'הקוד נבדק לבד כשמקלידים את כל 6 הספרות. הוא תקף ל־10 דקות.', 'לשלוח קוד חדש', 'לתקן את המייל',
    'לא הגיע תוך דקה? כדאי להציץ בדואר הזבל.', 'חזרה למייל ולטלפון', 'רגע לפני השליחה', 'רגע לפני ההדמיה', 'התשובות שלכם שמורות. מיד אחרי ההרשמה מכינים את ההדמיה.',
    'מיד אחרי ההרשמה רואים את רשימת הציוד ואת ההדמיה.', 'מיד אחר כך ממשיכים לשאלות על האירוע.', 'מייל וטלפון, פעם אחת.',
    'המפרט יגיע למייל, ונציג של קיסר אירועים יחזור אליכם בטלפון רק לגבי האירוע הזה.', 'לשלוח לי קוד', 'חזרה לשאלות']) {
    const m = lang.match(new RegExp("'" + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "':\\[('(?:[^'\\\\]|\\\\.)+'),('(?:[^'\\\\]|\\\\.)+'),('(?:[^'\\\\]|\\\\.)+')\\]"));
    assert.ok(m, 'en, ru, ar: ' + k); assert.ok(html.includes(k), 'on the screen: ' + k);
  }
});
console.log(`ux-signup-late: ${n} tests passed`);
