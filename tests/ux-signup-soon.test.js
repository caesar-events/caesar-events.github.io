// Run: node tests/ux-signup-soon.test.js   (no dependencies)
// UX, launch 26.12: while Caesar's mail sender isn't set up, api answers {error:'mail_off'} to a sign-up. The phone shows one calm
// screen ("ההרשמה תיפתח בקרוב") with a way back: it doesn't blame the address, it says what stays on the phone, and it never says "try
// again". A real, passing mail fault (mail_busy) keeps its own "try again in a few minutes" line.
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const html = (fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8') + '\n' + require('fs').readFileSync(require('path').join(__dirname, '..', 'ui', 'join.js'), 'utf8') /* the sign-up screen moved to ui/join.js (UX 28.12) */);
const lang = fs.readFileSync(path.join(__dirname, '..', 'chat', 'lang.js'), 'utf8');
const B0 = 'כרגע עוד אי אפשר לשלוח קוד למייל, וזו לא בעיה בכתובת שלכם. נשמח לראות אתכם כאן שוב בימים הקרובים.' /* release 11: sign-up is the first stop, nothing chosen yet */, T = 'ההרשמה תיפתח בקרוב', B = 'כרגע עוד אי אפשר לשלוח קוד למייל, וזו לא בעיה בכתובת שלכם. מה שבחרתם עד עכשיו נשמר במכשיר הזה עד שתסגרו את הדף.';
const j = html.indexOf('async function join(){'), je = html.indexOf('\n  S.user=v;', j), J = html.slice(j, je);
assert.ok(j > 0 && je > j, 'join() found');
assert.ok(J.indexOf("r.d.error==='mail_off'") > 0 && J.indexOf("r.d.error==='mail_off'") < J.indexOf('if(!r.ok||!r.d.ticket){toast('), 'mail_off is read before the toasts');
assert.ok(J.includes("{S.mailOff=1;go('join');return}"), 'mail_off draws the calm screen');
assert.ok(J.includes("r.d.error==='mail_busy'?'לא הצלחנו לשלוח את הקוד כרגע"), 'a passing mail fault keeps its own line');
assert.ok(html.includes(':S.mailOff?`<div class="soon">') && html.includes(`<h2>${T}</h2><p class="sub">\${S.back==='start'?'${B0}':'${B}'}</p></div>`), 'the join screen shows the calm screen (in its centred .soon block, UI design 26.12)');
assert.ok(html.includes('<button class="btn" onclick="joinBack()">${S.back===\'start\'?\'חזרה למסך הפתיחה\':\'חזרה\'}</button></div>`:`<div class="v2 jn">${backBtn(joinBackName(S.back),\'joinBack()\')}<h2 class="v2-h1">'), 'one way back, no send button');
assert.ok(!/נסו שוב|לנסות שוב/.test(T + B + B0), 'never "try again"');
assert.ok(!/(^|[ ,'"])mailOff/.test((html.match(/var KEEP=\[[^\]]*\]/) || [''])[0]), 'not kept: a reload asks again');
for (const s of [T, B]) {
  const m = lang.match(new RegExp("'" + s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "':\\[('(?:[^'\\\\]|\\\\.)*'),('(?:[^'\\\\]|\\\\.)*'),('(?:[^'\\\\]|\\\\.)*')\\]"));
  assert.ok(m, 'en, ru and ar for: ' + s);
}
console.log('ok sign-up while the mail sender is off: one calm screen in four languages, no retry loop');
