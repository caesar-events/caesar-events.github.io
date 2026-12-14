// Run: node tests/viz-fail.test.js   (no dependencies)
// Failures in a row (vizFails() in index.html): a failure another try could fix adds one; the daily limit and a photo the
// server can't use don't count (their own buttons say what to do); a picture that arrives starts again from zero.
// realistic() and recover() both count once per attempt.
const fs = require('fs'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const m = html.match(/function vizFails\(\)\{[^\n]*\n/); assert.ok(m, 'vizFails() not found');
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };
const run = (VZ) => { new Function('VZ', m[0] + 'vizFails();')(VZ); return VZ.fails; };

t('a failure another try could fix counts, one more each time', () => {
  assert.equal(run({ err: 'x', code: 500 }), 1);
  assert.equal(run({ err: 'x', code: 500, fails: 1 }), 2);
  assert.equal(run({ err: 'אין חיבור', code: 0, fails: 2 }), 3, 'no connection counts too');
});
t('the daily limit and an unusable photo leave the count as it was', () => {
  assert.equal(run({ err: 'x', code: 429, fails: 1 }), 1);
  assert.equal(run({ err: 'x', code: 422 }), 0);
  assert.equal(run({ err: 'x', code: 'floor', fails: 1 }), 1, 'no free floor in the photo (#532) does not count either');
});
t('a picture that arrives starts again from zero', () => {
  assert.equal(run({ err: '', code: 200, fails: 3 }), 0);
});
t('both ways a picture is made count once per attempt', () => {
  const rz = html.match(/async function realistic\(again\)\{[\s\S]*?\n\}\n/)[0], rc = html.match(/async function recover\(id,key,tries,how\)\{[\s\S]*?\n\}\n/)[0];
  assert.equal((rz.match(/vizFails\(\)/g) || []).length, 1); assert.equal((rc.match(/vizFails\(\)/g) || []).length, 1);
  assert.ok(/return recover\(job,key,22\)\}[^\n]*\n\s*vizFails\(\)/.test(rz), 'a dropped request counts in recover(), not twice');
});
console.log(n + ' tests passed');
