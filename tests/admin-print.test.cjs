// The rep's spec in the back office (spec team, 12.12.2026): how soon the event is, next to its date, and a print
// button that puts that one spec on paper, without the follow-up form or the delete boxes.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
const m = html.match(/function soonText\(d,t\)\{[\s\S]*?`בעוד \$\{n\} ימים`\}/);
assert.ok(m, 'soonText is in admin.html');
const ctx = {}; vm.createContext(ctx); vm.runInContext(m[0], ctx);
const s = ctx.soonText, t = '2026-12-12';
assert.equal(s('2026-12-12', t), 'היום');
assert.equal(s('2026-12-13', t), 'מחר');
assert.equal(s('2026-12-14', t), 'מחרתיים');
assert.equal(s('2026-12-21', t), 'בעוד 9 ימים');
assert.equal(s('2026-12-26', t), 'בעוד 14 ימים', 'up to 14 days, as in the rep email');
assert.equal(s('2026-12-27', t), '', 'further off says nothing');
assert.equal(s('2026-12-11', t), '', 'a past date says nothing');
assert.equal(s('2027-01-01', '2026-12-31'), 'מחר', 'across the year');
assert.equal(s('', t), ''); assert.equal(s('2026-12-13', ''), ''); assert.equal(s('13.12.2026', t), '');
// only a new spec shows it: once a quote went out, the date alone is enough
assert.ok(/\(o\.status==='new'\|\|TEST_COPY\)&&soonText\(o\.event_date,TODAY\)/.test(html), 'shown on new specs only (and on test specs in the test copy, which are filed as cancelled)');
// print one spec
assert.ok(/function printOne\(b\)\{[^}]*classList\.add\('pick'\)[^}]*classList\.add\('one'\)/.test(html), 'printOne marks the spec and the page');
assert.ok(/afterprint/.test(html), 'the marks come off after printing');
assert.ok(/class="pr" onclick="printOne\(this\)"/.test(html), 'each spec has its print button');
const print = html.slice(html.indexOf('@media print{'));
assert.ok(/\.ord \.tr,\.fg,\.sw,\.flt\{display:none!important\}/.test(print), 'forms and delete boxes stay off paper');
assert.ok(/body\.one \.ord:not\(\.pick\)/.test(print), 'other specs stay off paper when one is printed');
console.log('ok admin print and soon (13 checks)');
