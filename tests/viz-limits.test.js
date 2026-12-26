// Run: node tests/viz-limits.test.js  — the daily picture limits in git match what Noam chose for live (15 per customer a day),
// so deploying from git at launch does not raise them. Only the test copy (address ending in -next) allows 30. Change only on his word.
const assert = require('node:assert/strict'), fs = require('node:fs');
let n = 0;
for (const f of ['visualize', 'pano']) {
  const s = fs.readFileSync(`supabase/functions/${f}/index.ts`, 'utf8');
  assert.match(s, /const PER_PERSON_PER_DAY = 15[;,]/, f + ': 15 pictures per customer a day');
  assert.match(s, /ALL_PER_DAY = 500[;,]/, f + ': 500 a day in all');
  assert.match(s, /const TEST_PER_PERSON_PER_DAY = 30;/, f + ': test copy 30');
  assert.ok(!/> PER_PERSON_PER_DAY\b/.test(s), f + ': the limit check goes through perPersonPerDay(req)');
  assert.ok(s.includes('(mine.count ?? 0) > perPersonPerDay(req)') && s.includes('per_person_per_day: perPersonPerDay(req)'), f);
  const src = s.match(/const perPersonPerDay = \(req: Request\) => (\{[^\n]*\});/)[1];
  const per = new Function('PER_PERSON_PER_DAY', 'TEST_PER_PERSON_PER_DAY', 'return (req) => ' + src)(15, 30);
  const at = (u) => per({ url: u });
  assert.equal(at(`https://x.supabase.co/functions/v1/${f}`), 15, f + ' live address');
  assert.equal(at(`http://localhost/${f}`), 15);
  assert.equal(at(`https://x.supabase.co/functions/v1/${f}-next`), 30, f + ' test address');
  assert.equal(at(`http://localhost/${f}-next/`), 30);
  assert.equal(at(`https://x.supabase.co/functions/v1/${f}?x=-next`), 15, 'a query cannot pick the test limit');
  assert.equal(at(`https://x.supabase.co/functions/v1/${f}-nextish`), 15);
  assert.equal(per({ url: 'not a url' }), 15, 'a bad address gets the live limit');
  n++; console.log('ok', f, 'limits 15 live / 30 test / 500 all');
}
console.log(n + ' limit tests passed');
