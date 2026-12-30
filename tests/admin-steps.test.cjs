// UX round 54: the back office's overview reads in the customer's own order, with days a rep can read.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
const idx = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
// the funnel steps follow the app: since release 11 the brown button asks for the sign-up first (startFlow → needJoin('start')),
// and afterJoin('start') goes on to the photo, then the event questions
const sm = html.match(/const SCREENS=(\[[^;]*\]);/);
assert.ok(sm, 'SCREENS is in admin.html');
const steps = vm.runInNewContext(sm[1]).map(x => x[0]);
assert.deepEqual(steps, ['screen_join', 'screen_photo', 'screen_guests', 'screen_result', 'screen_checkout', 'screen_done']);
assert.ok(/function afterJoin\(b\)[^\n]*go\('guests'\)/.test(idx), 'sign-up hands over to the event questions');
assert.ok(/function startFlow\(\)\{S\.back='start';S\.mail=S\.phone=S\.name='';go\('join'\)\}/.test(idx) && /go\(b&&b!=='start'\?b:'photo'\)/.test(idx), 'the brown button: sign-up every time, then the photo (Noam 29.12)');
assert.ok(!html.includes('נרשמו והגיעו לצילום'), 'no step says the customer signed up before the photo');
for (const s of steps) assert.ok(idx.includes("'" + s.slice(7) + "'"), 'the app has a screen ' + s.slice(7));
assert.ok(/S\.scr==='guests'/.test(idx), 'the app still has a guests screen');
// days in the bars read as "יום א' 13.12"
const dm = html.match(/const DAYS=\[[^\]]*\];/), fm = html.match(/const dShort=d=>\{[^\n]*\};/);
assert.ok(dm && fm, 'DAYS and dShort are in admin.html');
const ctx = {}; vm.createContext(ctx);
vm.runInContext("const esc=t=>String(t??'').replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',\"'\":'&#39;'}[c]));" + dm[0] + fm[0] + ';this.dShort=dShort', ctx);
assert.equal(ctx.dShort('2026-12-13'), "יום א' 13.12.2026");
assert.equal(ctx.dShort('2026-12-19T00:00:00'), 'שבת 19.12.2026');
assert.equal(ctx.dShort('<b>'), '&lt;b&gt;', 'anything else stays escaped');
assert.ok(!/<span>\$\{esc\((d\.d|x\.d)\)\}<\/span>/.test(html), 'no bar shows a raw date');
assert.ok(!html.includes('תמונות מציאותיות'), 'pictures are called הדמיות (29.12: counted once, in the costs inside נתונים)');
// round 55: the funnel says why sign-up can be shorter than the step after it
assert.ok(html.includes('לקוחות שכבר נרשמו בעבר מדלגים על ההרשמה, ולכן שלב ההרשמה יכול לצאת קצר יותר מהשלב שאחריו.'));
assert.ok(!html.includes('so the bars only get shorter'));
// a rep from the email's link is told the spec opens after the code
assert.ok(/if\(HASH&&\$\('gtxt'\)\)\$\('gtxt'\)\.textContent=`נכנסים עם קוד הניהול, ומפרט \$\{HASH\} נפתח מיד אחרי\.`/.test(html));
assert.ok(html.indexOf("const HASH=") < html.indexOf("if(HASH&&$('gtxt'))"), 'HASH is set before the gate line uses it');
console.log('ok admin steps (funnel order, days, gate line)');
