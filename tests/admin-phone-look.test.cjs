// Design 13.12: the look of the rep's phone parts (UX round 62) stays phone-only and keeps its shape.
const fs = require('fs'), path = require('path'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
// the fold button is hidden on a computer by a rule that comes after the one that styles it, or it would show in the pane
const grid = html.lastIndexOf('.ox{display:grid'), hide = html.lastIndexOf('@media(min-width:1100px){.ox{display:none}}');
ok(grid > 0 && hide > grid, 'computer hides the fold button after the phone styling');
ok(/\.ox\[aria-expanded=true\] b::after\{transform:/.test(html), 'the chevron turns when open');
ok(/@media\(prefers-reduced-motion:reduce\)\{\.ox,\.ox b::after\{transition:none\}\}/.test(html), 'no motion when asked');
// the "new since last time" mark sits outside the received line, as a pill with a dot, on the card and in the computer list
ok(/<small>התקבל <bdi dir="ltr">\$\{when\(o\.created_at\)\}<\/bdi><\/small>\$\{fresh\(o\)\?'<i class="fn">/.test(html), 'mark is its own pill, not inside the received line (the date reads left to right, UX 28.12)');
ok(/\.ord header \.fn::before,\.olist \.ofl \.fn::before\{content:""/.test(html), 'same dot on the card and in the list');
// try tomorrow is the quiet action, and keeps a full tap height
ok(/\.ct \.pr\.tm\{background:none;box-shadow:none;color:var\(--c-gold-deep\)/.test(html), 'quiet third action');
ok(!/\.tm\{[^}]*min-height:(?!var\(--h-touch\))/.test(html), 'tap height untouched');
// the two phone selects sit side by side with their labels above, on a phone only
ok(/@media\(max-width:1099\.98px\)\{\n \.flt\{display:grid;grid-template-columns:minmax\(0,1\.5fr\) minmax\(0,1fr\)/.test(html), 'show / order side by side');
// the "new specs came in" line (UX round 63) floats at the bottom, out of the computer's grid where it would land after 50 rows;
// it must come after UX's own rule whenever that rule is in the page
const ux = html.indexOf('#onew{grid-column:1/-1'), fl = html.lastIndexOf('#onew{position:fixed');
ok(fl > 0 && fl > ux, 'floating pill comes after the functional rule');
ok(/@media\(prefers-reduced-motion:reduce\)\{#onew\{animation:none\}\}/.test(html), 'no rise-in when asked');
console.log(`ok admin phone look (${n} checks)`);
