// Design polish 28.12 (coordinator: the five weakest spots of the new look, 390 and 1440). Looks only: no wording, flow, price or function change.
const fs = require('fs'), path = require('path'), assert = require('assert');
const R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ui = R('ui/ui.css'), scr = R('ui/v2-screens.css');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const phone = scr.split('@media (max-width:639px){').slice(1).map((b) => b.split('\n}')[0]).join('\n');
// 1. the result's title gets its own line on a phone, the count and "מהתחלה" under it
ok(phone.includes('.scr:has(>.stick) .head h2{flex-basis:100%;font-size:var(--v2-t-h2)'), 'title on its own line on a phone');
ok(phone.includes('.scr:has(>.stick) .head .chipsrow{margin-top:var(--v2-2)}'), 'the count row sits under it');
// 2. "לשמור או לשתף" is a quiet outlined button, so the spec bar is the one dark button
ok(scr.includes('.scr:has(>.stick) .vact .vb.vzb:not(.go){background:var(--v2-surface);color:var(--v2-ink);box-shadow:inset 0 0 0 1.5px var(--v2-line-2)'), 'save is secondary');
// 3. the conversation page's two quiet ways out share one row
ok(scr.includes('.scr:has(>.gshot) .stack{display:flex;flex-wrap:wrap') && scr.includes('.scr:has(>.gshot) .stack>:not(.lnk){flex:1 0 100%}'), 'links in one row under the button');
// 4. the empty date field: no browser mask until focus, the whole field opens the picker, a calendar mark
ok(ui.includes('.dfld:has(.dshow:empty)>input:not(:focus),.dfld:has(.dshow:empty)>input:not(:focus)::-webkit-datetime-edit{color:transparent}'), 'no mm/dd/yyyy mask while empty');
ok(ui.includes('.dfld:has(.dshow:empty)>input::-webkit-calendar-picker-indicator{position:absolute;inset:0;'), 'a tap anywhere opens the picker');
ok(/@supports selector\(::-webkit-calendar-picker-indicator\)\{\.dfld::after\{[^}]*pointer-events:none\}\}/.test(ui), 'the calendar mark never takes the tap');
// 5. the group tabs fade at their far edge in both directions
ok(scr.includes('.scr:has(>.stick) .ljump{-webkit-mask-image:linear-gradient(to right,transparent 0,#000 64px)') && scr.includes('.scr:has(>.stick) .ljump:dir(ltr){'), 'tabs fade at the far edge, RTL and LTR');
console.log(`ok design polish 28 (${n} checks)`);
