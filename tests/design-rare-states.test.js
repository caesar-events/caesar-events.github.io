// Design 28.12, the states people see less often (keeper's ask: no connection, a code that didn't work, "sign-up opens soon").
// Looks only: no wording or flow change. The two lines of script only show a state that was already there.
const fs = require('fs'), path = require('path'), assert = require('assert');
const R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const html = R('index.html'), scr = R('ui/v2-screens.css'), dark = R('ui/dark.css'), prev = R('tools/preview/states.html');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
// 1. no connection with the chat open: the chat repeats the strip's line on a phone, the strip's words clear the panel on a computer
ok(/const offbar=on=>\{[^\n]*ph\.style\.setProperty\('--offmsg',JSON\.stringify\(tu\(/.test(html), 'the strip hands its line to the chat');
ok(/const offbar=on=>\{[^\n]*if\(on\)ph\.style\.removeProperty\('--offmsg'\)/.test(html), 'and takes it back when the connection returns');
ok(scr.includes('.phone:has(#offbar:not([hidden])) .sheet>div.full::before{content:var(--offmsg);content:var(--offmsg)/"";'), 'the line opens the chat on a phone, not read twice');
ok(scr.includes(':root .phone:not(.home):has(.sheet.open>div.full) .offbar{padding-inline-start:calc(var(--v2-panel) + clamp(32px,4vw,64px))}'), 'the strip starts past the panel on a computer');
ok(dark.includes('.phone:has(#offbar:not([hidden])) .sheet>div.full::before{background:#3A1E18'), 'dark keeps the strip\'s colors');
// 2. a code that didn't work marks the field, and typing again clears it
ok(/'הקוד לא מתאים, או שעברו 10 דקות\.[^']*','warn'\);const cf=\$\('code'\);if\(cf&&r\.status!==409\)cf\.setAttribute\('aria-invalid','true'\)/.test(html), 'the field is marked, not while the earlier code is still in check');
ok(html.includes("function codeIn(el){const c=(el.value||'').replace(/\\D/g,'');if(el.dataset.tried!==c&&el.removeAttribute)el.removeAttribute('aria-invalid');"), 'a new code clears the mark');
ok(scr.includes('.v2-otp[aria-invalid="true"]{box-shadow:inset 0 0 0 2px var(--v2-warn)}'), 'the mark is the warn frame');
ok(prev.includes("'הרשמה: קוד לא מתאים'"), 'the preview shows the state');
// 3. "sign-up opens soon" gets room under its title, its line at body size, and a button of a sensible width on a computer
ok(scr.includes('.soon h2{margin:0 0 var(--v2-4)}'), 'room under the title');
ok(scr.includes('.soon .sub{font-size:var(--v2-t-body)'), 'the line at body size');
ok(scr.includes('@media (min-width:640px){.scr:has(>.soon)>.stack{max-width:360px;margin-inline:auto}}'), 'the button is not as wide as the column');
console.log(`design-rare-states: ${n} checks passed`);
// 4. the browser tab follows the customer's language (the logo stays Hebrew)
const t4 = "document.title=tu('קיסר סטודיו')+' · '+tu('קיסר אירועים');";
if (!html.includes(t4)) throw new Error('the tab title follows the language');
console.log('design-rare-states: tab title follows the language');
if (!scr.includes('[dir=ltr] .cb.wr.rep::before{transform:scaleX(-1)}')) throw new Error('the rep icon points forward in LTR');
console.log('design-rare-states: the rep icon points forward in LTR');
