// viz 1.1 (docs/contract.md "vizEdited"): the chat's one call after it edited the list: one redraw, and it says whether the
// picture now offers its update. The chat never makes the paid update itself.
const assert = require('assert'), fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const m = html.match(/function vizEdited\(\)\{[^\n]*\}/); assert.ok(m, 'vizEdited is in the page');
let n = 0;
const run = (img, busy, shown) => { let kept = 0; const S = {}; const r = new Function('S', 'VZ', 'keep', 'vizShown', m[0] + ';return vizEdited()')(S, { img, busy }, () => kept++, () => shown); return { r, kept, S }; };
let x = run('pic', false, false); assert.deepEqual(x.r, { offer: true, current: false }); assert.equal(x.kept, 1, 'one redraw'); assert.ok(x.S.edited && x.S.before === false); n++;
x = run('pic', false, true); assert.deepEqual(x.r, { offer: false, current: true }, 'a change the picture does not draw: no offer'); n++;
x = run('', false, false); assert.deepEqual(x.r, { offer: false, current: false }, 'no picture yet: nothing to update'); n++;
x = run('pic', true, false); assert.equal(x.r.offer, false, 'a picture being made: no second offer'); n++;
assert.ok(!/function vizEdited\(\)\{[^\n]*updatePicture/.test(html), 'it never starts the paid update'); n++;
assert.ok(fs.readFileSync(path.join(__dirname, '..', 'docs', 'contract.md'), 'utf8').includes('## vizEdited()'), 'written in the contract'); n++;
console.log(`viz edited: ${n} checks passed`);
