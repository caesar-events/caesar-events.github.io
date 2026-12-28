// Run: node tests/card-picks.test.js   (no dependencies)
// engine/card-picks.json (tools/card-picks.py, 28.12): the product cards under the picture. Every pick is a real site piece with a
// picture, no row repeats a piece, the kinds match the engine's, and nothing carries a price (Noam 22.12).
const assert = require('assert');
const C = require('../engine/card-picks.json'), S = require('../engine/site-catalog.json');
const site = new Map(S.items.map(i => [i.id, i]));
let n = 0;
for (const kind of C.kinds) for (const row of C.rows) {
  const list = C.picks[kind][row];
  assert.ok(Array.isArray(list) && list.length <= 6, `${kind}/${row}`);
  assert.equal(new Set(list.map(p => p.id)).size, list.length, `no repeat in ${kind}/${row}`);
  for (const p of list) {
    assert.ok(site.has(p.id), p.id);
    assert.notEqual(p.photo, 'none', `${p.id} has a picture`);
    assert.ok(Array.isArray(p.covers));
    n++;
  }
}
assert.ok(!/מחיר|₪|price/i.test(JSON.stringify(C.picks)), 'no prices');
for (const k of ['wedding', 'birthday', 'company', 'family']) assert.ok(C.kinds.includes(k));
console.log(`ok card picks: ${n} picks, ${C.photo_check.length} pictures to look at`);
