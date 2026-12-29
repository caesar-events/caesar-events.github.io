// Run: node tests/viz-ends-log.test.js  (static, no network)
// viz 28.12 night: the three live pictures drew 8 chairs a table where 10 (4+4+1+1) were asked. The seat check already asks
// for the chairs at each short end; its log now shows them per table, so the next real pictures tell whether the ends are missing.
const fs = require('fs'), assert = require('assert/strict');
const s = fs.readFileSync(__dirname + '/../supabase/functions/visualize/index.ts', 'utf8');
assert.ok(/\\"left_end\\".*\\"right_end\\"/.test(s), 'the seat question asks for both ends');
assert.ok(/const ends = Array\.isArray\(ans\?\.tables_detail\)[^\n]*n0\(d\.left_end\) \+ n0\(d\.right_end\)/.test(s), 'ends per table, from the side-by-side count');
assert.ok(/"at ends", JSON\.stringify\(ends\)/.test(s), 'the log line carries them');
assert.ok(!/ends[^\n]*input\.fix|fix[^\n]*\bends\b/.test(s), 'logged only: it starts no second picture');
console.log('viz-ends-log: 4 checks');
