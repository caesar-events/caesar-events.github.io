// Design 26.12 (UX rule for release 4): going back is one control on every screen, the round button at the top,
// named for the screen it returns to. The photo and sign-up screens lost their "חזרה" link at the bottom.
const fs = require('fs'), path = require('path'), assert = require('assert');
const R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const app = (R('index.html') + '\n' + require('fs').readFileSync(require('path').join(__dirname, '..', 'ui', 'join.js'), 'utf8') /* the sign-up screen moved to ui/join.js (UX 28.12) */), css = R('ui/ui.css') + R('ui/v2-app.css') + R('ui/v2-screens.css'), lang = R('chat/lang.js');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const line = (re) => { const m = app.match(re); assert.ok(m, String(re)); return m[0]; };
// the button: same shape as the spec screen's, with a name for screen readers
const backBtn = new Function('tu', 'esc', line(/^function backBtn\(.*$/m) + '\nreturn backBtn;')((x) => 'T:' + x, (x) => x);
ok(backBtn('חזרה לבחירת תמונה', 'joinBack()') === '<button class="backb backb-keep" aria-label="T:חזרה לבחירת תמונה" onclick="joinBack()"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>', 'round back button, translated name');
// where sign-up goes back to, and the name says so (joinBack() decides the screen)
const name = new Function(line(/^const joinBackName=.*$/m) + '\nreturn joinBackName;')();
ok(name('checkout') === 'חזרה למפרט' && name('result') === 'חזרה לאירוע', 'back to the list or the event');
ok(name('chat') === 'חזרה לשאלות' && name('analyze') === 'חזרה למספר האורחים' && name(null) === 'חזרה לבחירת תמונה', 'back to the questions, the count or the photo');
ok(/S\.back=null;S\.verify=null;(?:if\(sk\)QS_SKIP=true;)?go\(b==='chat'\|\|b==='analyze'\|\|b==='event'\?'guests':b&&V\[b\]\?b:'photo'\)/.test(app), 'joinBack still goes where the name says');
// the two screens
ok(app.includes("<div class=\"v2 jn\">${backBtn(joinBackName(S.back),'joinBack()')}<h2 class=\"v2-h1\">"), 'sign-up: button at the top');
ok(app.includes('<div class="v2-dock"><button class="v2-btn v2-btn--block" onclick="join()">${LIVE&&!(S.back===\'start\'&&knownMe())?\'לשלוח לי קוד\':\'להמשיך\'}</button></div>') && !app.includes('<button class="lnk" onclick="joinBack()">חזרה</button>'), 'sign-up: no link at the bottom');
ok(app.includes("photo:()=>`${backBtn('חזרה למסך הפתיחה',\"go('home')\")}<h2>"), 'photo: button at the top');
ok(!app.includes(`<button class="lnk" onclick="go('home')">חזרה</button>`), 'photo: no link at the bottom');
// on Caesar's site these two screens keep their 560 column; only the spec screen's button widens it
ok(css.includes('.scr:has(>.backb:not(.backb-keep))') && css.includes('.phone:has(>.scr>.backb:not(.backb-keep)) .stepbar'), 'narrow column kept');
// every name has its English, Russian and Arabic
for (const s of ['חזרה למפרט', 'חזרה לאירוע', 'חזרה לאירוע שלכם', 'חזרה לשאלות', 'חזרה למספר האורחים', 'חזרה לבחירת תמונה', 'חזרה למסך הפתיחה'])
  ok(new RegExp(`^'${s}':\\['[^']+','[^']+','[^']+'\\],$`, 'm').test(lang), s + ' translated');
console.log(`design-back-top: ${n} checks passed`);
