// Run: node tests/viz-shape.test.js   (no dependencies, no network, nothing paid)
// UX walk 25.12: an oval table was picked and the drawing showed round tables. The catalog photo alone (often under a
// cloth) leaves the shape open, so viz/viz.js names it in the picture request: in the table's own line and in the order text.
const assert = require('assert/strict');
const E = require('../engine/engine.js'), V = require('../viz/viz.js');
E.use(require('../engine/rules.json'), require('../engine/catalog.json'));
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };
const planFor = (table, cloth = true, guests = 60) => {
  const o = E.compute({ guests, date: '2027-06-15', event: { kind: 'birthday', layout: 'rows', food: 'meal' }, table, chair: 'ch-rio', cloth, off: [], want: [], mine: [], asked: [] });
  return V.plan(o, { imgOf: () => 'x', descOf: () => 'מתקפל, עד 10 סועדים, יפה עם מפה', layout: 'rows', cloth: 'sage green', round: /round|louis-1/.test(table), guests });
};
t('an oval table is called oval, never round, in its line and in the order text', () => {
  const v = planFor('tb-oval');
  assert.match(v.refs[0].desc, /^an OVAL top with rounded ends, never round or rectangular/);
  assert.match(v.items, /Exactly \d+ oval dining tables/);
  assert.ok(!/round table/.test(v.items), 'nothing in the order says round');
  assert.match(v.refs[0].desc, /every table with a sage green tablecloth/, 'the cloth still fits in the 120 characters of the line');
});
t('a round table is called round', () => {
  const v = planFor('tb-round');
  assert.match(v.refs[0].desc, /^a ROUND top, never oval or rectangular/);
  assert.match(v.items, /Exactly \d+ round dining tables/);
});
t('a long or square table gets no shape word: its photo says it', () => {
  for (const id of ['tb-oak', 'tb-x', 'tb-knight']) {
    const v = planFor(id);
    assert.ok(!/ROUND|OVAL/.test(v.refs[0].desc), id); assert.match(v.items, /Exactly \d+ dining tables/, id);
  }
});
console.log(`all ${n} table shape tests passed`);
