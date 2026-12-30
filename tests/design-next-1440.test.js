// Design, next release (UX walks 27-28.12): on a computer the "להזיז" hint sits under the picture it talks about, the step bar spans
// the sign-up's two columns, the sign-up button follows the form on a short window, and the summary rows leave room for the focus frame.
const fs = require('fs'), path = require('path'), assert = require('assert');
const R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const app = R('index.html'), ui = R('ui/ui.css'), scr = R('ui/v2-screens.css');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const wide = scr.split('@media (min-width:1024px){').slice(1).map((b) => b.split('\n}')[0]).join('\n');
ok(app.includes("<div class=\"stick\">${shot('toggle')}${mvHint?`<p class=\"vnote v2-hintd\">${mvHint}</p>`:''}${askLine()}</div>"), 'the hint is drawn inside the picture block (then the writing line, off until the chat after the picture)');
ok(app.includes("${mvHint?`<p class=\"vnote v2-hintm\">${mvHint}</p>`:''}"), 'and under the small picture on a phone, as before');
ok(/(^|\n)\.v2-hintd\{display:none\}/.test(ui), 'the copy under the large picture is hidden by default');
ok(wide.includes('.stick .v2-hintd{display:block}') && wide.includes('>.v2-hintm{display:none}'), 'from 1024 the hint shows under the picture only');
ok(wide.includes(':root .phone:has(>.scr>.v2-jpic) .stepbar{width:calc(100% - 2 * clamp(32px,4vw,64px))}'), 'the step bar spans the sign-up columns');
ok(wide.includes(':root .phone:not(.home) .jn .v2-dock{position:static;'), 'the sign-up button follows the form on a computer');
ok(scr.includes('.csr{min-height:44px;padding:var(--v2-2);') && scr.includes('.csr:focus-visible{outline:2px solid var(--v2-ink);outline-offset:-2px;'), 'the summary rows keep room for the focus frame');
console.log(`ok design next 1440 (${n} checks)`);
