// Noam 29.12: a seat at a table for every guest (bar tables only on top), and only up to 100 guests. An event saved before
// those rules, with layout 'bar' (high tables only) or big over 100, opens as full seating with the bar tables added.
const assert = require('assert'), fs = require('fs'), vm = require('vm');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const i = html.indexOf('function oldEvFix(){'), src = html.slice(i, html.indexOf('\n', i));
const fix = S => { const c = { S }; vm.createContext(c); vm.runInContext(src + '\noldEvFix()', c); return c.S; };
let S = fix({ layout: 'bar', big: 0, pick: { chair: 'ch-byron', table: 'tb-oak', x: {} } });
assert.equal(S.layout, '', 'a saved light event opens with full seating'); assert.equal(S.pick.x.hibar, true, 'and keeps its bar tables, on top');
S = fix({ layout: 'bar', big: 0, pick: { chair: 'ch-byron', table: 'tb-oak' } }); assert.equal(S.pick.x.hibar, true, 'a pick saved with no extras');
S = fix({ layout: '', big: 250, guests: 100, pick: { x: {} } }); assert.deepEqual([S.big, S.guests], [0, 100], 'a saved event over 100 opens for 100, with no big count');
S = fix({ layout: 'long', big: 0, pick: { x: {} } }); assert.equal(S.layout, 'long', 'one long table stays');
assert.equal((html.match(/oldEvFix\(\)/g) || []).length >= 2, true, 'both ways back in call it (a saved event, and a reloaded tab)');
console.log('old event fix: 5 checks passed');
