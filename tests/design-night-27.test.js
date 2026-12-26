// Design night 27.12: what the by-eye walk at 320–1280 found and fixed.
const fs = require('fs'), path = require('path'), assert = require('assert');
const css = fs.readFileSync(path.join(__dirname, '..', 'ui/ui.css'), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
// 1. on a 320 or 360 phone the spec rows' tags ("הוספנו", "לאישורכם") sit under the item's text, not in a third column
const q = css.match(/@container \(16em < width <= 23em\)\{([^\n]*)\}/);
ok(q, 'a small-phone rule for the rows');
ok(/\.row\{grid-template-columns:44px minmax\(0,1fr\)\}/.test(q[1]), 'two columns: picture and text');
ok(/\.row \.tot\{grid-column:2;max-width:none;justify-self:start;text-align:start\}/.test(q[1]), 'the tags go under the text');
ok(/\.row \.tot:empty\{display:none\}/.test(q[1]), 'an empty tag cell takes no line');
ok(css.includes('@container (max-width:16em){.rows{padding-inline:10px}.row{grid-template-columns:minmax(0,1fr)'), 'below 16em (large text) the one-column rule still wins, untouched');
// 2. the brand lockup reads the same in every language: logo, then "סטודיו" (UX found it mirrored on the English opening screen)
const app = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
ok((app.match(/<div class="hin"><div class="brand" lang="he" dir="rtl"><img class="logo"/g) || []).length === 2, 'the opening lockup, in the plain HTML and in render()');
ok(app.includes('<div class="top"><div class="brand" lang="he" dir="rtl">'), 'the top bar lockup, as before');
ok(!/<div class="brand"><img/.test(app), 'no lockup left without a fixed direction');
ok(css.includes('[dir=ltr] .hin .brand[dir=rtl]{justify-content:flex-end}'), 'on an English page the opening lockup stays at the left');
console.log(`design-night-27: ${n} checks passed`);
