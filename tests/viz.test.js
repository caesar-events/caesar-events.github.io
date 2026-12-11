// Run: node tests/viz.test.js   (no dependencies)
// The event picture gets the engine's full list and the right number of guests at each table.
const assert = require('assert');
const path = require('path');
const E = require(path.join(__dirname, '..', 'engine', 'engine.js'));
const V = require(path.join(__dirname, '..', 'viz.js'));
E.use(require('../engine/rules.json'), require('../engine/catalog.json'));
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };
const ev = (kind, extra) => Object.assign({ kind, season: 'summer', time: 'evening', setting: 'outdoor', food: 'buffet', style: 'כפרי' }, extra || {});

t('every pictured line of the engine is in the picture, nothing else', () => {
  const o = E.compute({ guests: 50, event: ev('brit'), table: 'tb-oak', chair: 'ch-byron' });
  const v = V.plan(o, { guests: 50 });
  const want = o.lines.filter(l => l.pictured).map(l => l.id).sort();
  const got = v.refs.concat(v.noPhoto).map(r => r.id).sort();
  assert.deepStrictEqual(got, want);
  assert.ok(!got.includes('plate') && !got.includes('napkin'));
});
t('tables first, then only the guests who sit at tables (no spare chairs)', () => {
  const o = E.compute({ guests: 50, event: ev('brit'), table: 'tb-oak', chair: 'ch-byron' });
  const v = V.plan(o, { guests: 50 });
  assert.equal(v.refs[0].id, 'tb-oak'); assert.equal(v.refs[0].qty, o.tables);
  assert.equal(v.refs[1].id, 'ch-byron'); assert.equal(v.refs[1].qty, o.seated);
  assert.ok(o.chairs > o.seated);   // the list keeps the 5% spare; the picture does not draw it
  assert.ok(v.dining);
});
t('seats per table follow Caesar: 10 at the oak table, 12 at the X table', () => {
  const o = E.compute({ guests: 100, event: ev('wedding', { seating: 'full' }), table: 'tb-oak', chair: 'ch-byron' });
  const v = V.plan(o, { guests: 100 });
  assert.equal(o.per_table, 10); assert.equal(v.tables, 10);
  assert.deepStrictEqual(v.at, Array(10).fill(10));
  assert.match(v.items, /Exactly 10 dining tables and 100 dining chairs/);
  assert.match(v.items, /10 chairs at 10 tables/);
  assert.match(v.items, /4 chairs on each long side and 1 at each end/);
  const x = E.compute({ guests: 60, event: ev('wedding', { seating: 'full' }), table: 'tb-x', chair: 'ch-byron' });
  const vx = V.plan(x, { guests: 60 });
  assert.equal(vx.tables, 5); assert.deepStrictEqual(vx.at, [12, 12, 12, 12, 12]);
});
t('9 and 10 at a table: the 9-chair tables leave one end empty; a long table has no chairs at the ends of each table', () => {
  const o = E.compute({ guests: 80, event: ev('bar_mitzvah'), table: 'tb-oak', chair: 'ch-byron' });
  const v = V.plan(o, { guests: 80 });
  assert.ok(new Set(v.at).size === 2 && Math.min(...v.at) === 9);
  assert.match(v.items, /a table with 9 chairs leaves one end empty/);
  const w = E.compute({ guests: 150, event: ev('wedding', { seating: 'full' }), table: 'tb-oak', chair: 'ch-byron' });
  const vw = V.plan(w, { guests: 150, layout: 'long' });
  assert.match(vw.items, /all the chairs along the two long sides of the long table/);
  assert.doesNotMatch(vw.items, /1 at each end/);
});
t('uneven guests are spread, never above the table size', () => {
  assert.deepStrictEqual(V.seatsAt(35, 4, 10), [9, 9, 9, 8]);
  assert.deepStrictEqual(V.seatsAt(31, 4, 10), [8, 8, 8, 7]);
  assert.equal(V.perTableText([9, 9, 9, 8]), '9 chairs at 3 tables and 8 chairs at 1 table');
});
t('at most 12 product photos; the rest are still named in the order text', () => {
  const o = E.compute({ guests: 100, event: ev('company', { time: 'day' }), table: 'tb-oak', chair: 'ch-byron' });
  const v = V.plan(o, { guests: 100 });
  assert.ok(v.refs.length <= 12);
  for (const r of v.refs.concat(v.noPhoto)) assert.ok(v.items.includes(r.name.slice(0, 16)) , r.name);
  assert.ok(v.items.length <= 690);
  // small pieces (bins) give up their photo before big ones
  if (v.noPhoto.length) assert.ok(v.noPhoto.some(r => r.id === 'bin') || v.refs.every(r => r.id !== 'bin'));
});
t('a standing event has no dining tables or chairs', () => {
  const o = E.compute({ guests: 40, event: ev('company', { layout: 'bar' }) });
  const v = V.plan(o, { guests: 40, layout: 'bar' });
  assert.ok(!v.dining); assert.match(v.items, /NO dining tables/);
  assert.equal(v.refs[0].id, 'hibar');
});
t('tablecloth is drawn on the tables, not as a separate photo', () => {
  const o = E.compute({ guests: 40, event: ev('family'), table: 'tb-oval', chair: 'ch-nap' });
  const v = V.plan(o, { guests: 40, cloth: 'לבן' });
  assert.ok(!v.refs.some(r => r.group === 'textile'));
  assert.match(v.refs[0].desc, /tablecloth/);
});
t('round tables get chairs all around', () => {
  assert.match(V.around(10, true), /evenly around/);
  assert.match(V.around(8, false), /none at the ends/);
});
t('two tables stay two tables, and the buffet is in the picture', () => {
  const o = E.compute({ guests: 20, event: Object.assign(ev('barmitzvah'), { style: 'boho' }), table: 'tb-oak', chair: 'ch-byron' });
  const v = V.plan(o, { guests: 20 });
  assert.equal(v.tables, 2);
  assert.match(v.items, /Keep the 2 dining tables apart/);
  assert.doesNotMatch(v.items, /ONE long banquet table/);
  const buffet = o.lines.find(l => l.group === 'buffet' && l.pictured);
  assert.ok(buffet && v.refs.some(r => r.id === buffet.id && r.qty === buffet.qty));
  const long = V.plan(o, { guests: 20, layout: 'long' });
  assert.match(long.items, /ONE long banquet table/);
  assert.doesNotMatch(long.items, /Keep the 2 dining tables apart/);
});
console.log(n, 'tests passed');
