// Guards from the pre-launch security review (code team, Dec 11 2026): node tests/security-guards.test.js
// 1. No function keys its per-caller caps on the first x-forwarded-for entry, which the client chooses.
// 2. The app can't post, through api's "event" action, the names advise counts for its whole-app daily cap.
// 3. advise counts only rows it wrote itself (source "v:").
const fs = require('fs'), path = require('path'), assert = require('assert');
const F = path.join(__dirname, '..', 'supabase', 'functions');
const read = (p) => fs.readFileSync(path.join(F, p), 'utf8');
let n = 0;
for (const d of fs.readdirSync(F)) {
  const p = path.join(d, 'index.ts');
  if (!fs.existsSync(path.join(F, p))) continue;
  assert.ok(!/x-forwarded-for"\)\s*\|\|\s*""\)\.split\(","\)\[0\]/.test(read(p)), p + ' trusts the first x-forwarded-for entry');
  n++;
}
const counted = (read('advise/limit.ts').match(/COUNTED = \[([^\]]*)\]/) || [])[1];
assert.ok(counted, 'COUNTED not found in advise/limit.ts');
const server = (read('api/index.ts').match(/SERVER_EVENTS = new Set\(\[([^\]]*)\]/) || [])[1] || '';
for (const name of counted.match(/"(\w+)"/g).map((s) => s.slice(1, -1)))
  for (const x of [name, name + '_next']) assert.ok(server.includes('"' + x + '"'), 'api lets the app post "' + x + '", which advise counts');
assert.ok(/\.in\("name", q\.names\)\.like\("source", "v:%"\)/.test(read('advise/index.ts')), 'advise counts rows it did not write');
// 4. Test copies (*-next) count under their own names, so test runs never use up the live daily totals.
const api = read('api/index.ts');
assert.ok(/const N = \(name: string\) => \(isNext \? name \+ "_next" : name\)/.test(api), 'api has no test-name switch');
for (const x of ['join', 'order', 'code_sent']) {
  assert.ok(!new RegExp('name: "' + x + '"').test(api), 'api writes "' + x + '" without N()');
  assert.ok(server.includes('"' + x + '_next"'), 'api lets the app post "' + x + '_next"');
}
assert.ok(/\.eq\("name", N\("code_sent"\)\)/.test(api) && /\.eq\("name", N\("order"\)\)/.test(api), 'api counts or reads live names on the test server');
assert.ok(/namesFor/.test(read('advise/index.ts')) && /advise-next/.test(read('advise/limit.ts')), 'advise-next counts under live names');
for (const f of ['visualize/index.ts', 'pano/index.ts']) {
  const src = read(f);
  assert.ok(/const who = \(NEXT \? "next:" : ""\) \+ "user:" \+ uid;/.test(src), f + ': test rows not marked');
  assert.ok(/\.like\("who", "next:%"\)/.test(src) && /\.not\("who", "like", "next:%"\)/.test(src), f + ': whole-app total mixes test and live rows');
}
console.log(`ok security guards (${n} functions checked)`);
