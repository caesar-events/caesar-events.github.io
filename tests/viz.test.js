// Run: node tests/viz.test.js   (no dependencies)
// The event picture gets the engine's full list and the right number of guests at each table.
const assert = require('assert');
const path = require('path');
const E = require(path.join(__dirname, '..', 'engine', 'engine.js'));
const V = require(path.join(__dirname, '..', 'viz', 'viz.js'));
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
  // a piece with a photo is named in full by the server on its own line, so the order text may cut its name to a few letters;
  // a piece with no photo is named only here, so it keeps 16 (viz 26.12)
  for (const r of v.refs) assert.ok(v.items.includes(`${r.qty}×${r.name.slice(0, 4)}`) || v.items.includes(`${r.qty} × ${r.name}`), r.name);
  for (const r of v.noPhoto) assert.ok(v.items.includes(r.name.slice(0, 16)), r.name);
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
t('a reception where 70% still sit (the engine\'s seat_pct) is drawn as a dinner, with the rest at the lounge and the bar tables (Noam 26.12)', () => {
  const o = E.compute({ guests: 45, event: ev('birthday', { seating: 'standing' }), table: 'tb-oak', chair: 'ch-byron' });
  assert.equal(o.profile, 'reception'); assert.ok(o.alt > 0 && o.seated * 2 >= 45, 'most of them sit');
  const v = V.plan(o, { guests: 45 });
  assert.ok(!v.reception && v.dining, 'not a reception layout: the dining tables are not pushed into one line at an edge');
  assert.match(v.items, /^45 guests\. Exactly/);
  assert.match(v.items, new RegExp(`The other ${o.alt} guests use`));
  assert.doesNotMatch(v.items, /never in the middle/);
  assert.match(v.items, /True sizes: door 2 m, table 75 cm high; never shrink furniture; drop small pieces first\./);
  assert.ok(v.items.length <= 690);
});
t('most guests really stand: the picture is a reception, bar tables up front, dining tables at the sides, same counts', () => {
  const o0 = E.compute({ guests: 45, event: ev('birthday', { seating: 'standing' }), table: 'tb-oak', chair: 'ch-byron' });
  // the same order with only 16 of the 45 seated (the engine seats more today; the layout follows the counts it is given)
  const tb = o0.lines.find((l) => /^per_table\./.test(l.rule)), ch = o0.lines.find((l) => l.rule === 'spare_pct');
  const o = { ...o0, seated: 16, alt: 29, tables: 2, lines: o0.lines.map((l) => (l === tb ? { ...l, qty: 2 } : l === ch ? { ...l, qty: 17 } : l)) };
  const v = V.plan(o, { guests: 45 });
  assert.ok(v.reception && v.dining);
  assert.match(v.items, /^45 guests at a standing cocktail RECEPTION/);
  assert.match(v.items, /not a seated dinner/);
  assert.match(v.items, /The 2 dining tables and 16 dining chairs/);
  assert.match(v.items, /along the sides and back, never in the middle/);
  assert.equal(v.refs[0].id, 'tb-oak'); assert.equal(v.refs[1].id, 'ch-byron'); // the server's seat check reads these two
  assert.equal(v.refs[2].id, 'hibar', 'the bar tables come right after the dining tables');
  assert.ok(v.items.length <= 690);
});
t('the photo check\'s free floor goes into the size line', () => {
  const o = E.compute({ guests: 30, event: ev('birthday', { seating: 'standing' }), table: 'tb-oval', chair: 'ch-nap' });
  assert.match(V.plan(o, { guests: 30, floor: 35.4 }).items, /True sizes \(floor about 35 m²\)/);
  assert.doesNotMatch(V.plan(o, { guests: 30 }).items, /floor about/);
  const html = require('fs').readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.includes('floor:S.read&&!S.read.why&&S.read.size||0'), 'the page sends the reading of a usable photo only');
});
t('one table reads as one table', () => {
  const o = E.compute({ guests: 10, event: ev('family'), table: 'tb-oak', chair: 'ch-nap' });
  assert.match(V.plan(o, { guests: 10 }).items, /Exactly 1 dining table and 10 dining chairs/);
});
t('a list big for the floor: tables and chairs first, the rest only as room allows (round 4, 26.12)', () => {
  const w = ['bar', 'sofa', 'arm', 'coffee', 'hibar', 'buffet'];
  const o = E.compute({ guests: 30, date: '2027-07-15', event: ev('birthday', { seating: 'standing', food: 'buffet' }), table: 'tb-oval', chair: 'ch-nap', want: w, mine: w });
  const v = V.plan(o, { guests: 30, floor: 35, full: true });
  assert.match(v.items, /floor about 35 m², small for this order\): door 2 m, table 75 cm high; never shrink furniture; all tables and chairs first, then only what still fits, leave the rest out\./);
  assert.ok(v.items.length <= 690 && /Order: /.test(v.items), v.items.length);
  assert.doesNotMatch(V.plan(o, { guests: 30, full: true }).items, /small for this order/, 'no floor, no claim about it');
  assert.match(V.plan(o, { guests: 30, floor: 35 }).items, /drop small pieces first/);
  const html = require('fs').readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.includes("floor:S.read&&!S.read.why&&S.read.size||0,full:typeof roomNeed==='function'&&roomNeed()>0"), 'the page says so from viz/room.js');
});
t('everyone seated, or one long table: no reception, the dinner text as before', () => {
  const full = V.plan(E.compute({ guests: 45, event: ev('birthday', { seating: 'full' }), table: 'tb-oak', chair: 'ch-byron' }), { guests: 45 });
  assert.ok(!full.reception); assert.match(full.items, /^45 guests\. Exactly/);
  const o = E.compute({ guests: 45, event: ev('birthday', { seating: 'standing', layout: 'long' }), table: 'tb-oak', chair: 'ch-byron' });
  assert.ok(!V.plan(o, { guests: 45, layout: 'long' }).reception);
});
t('the app sends the reception flag and the picture server lays the event out as a reception', () => {
  const fs = require('fs');
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const srv = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'visualize', 'index.ts'), 'utf8');
  assert.ok(html.includes('reception:V.reception||undefined'));
  assert.ok(srv.includes('reception: b.reception === true'));
  assert.ok(srv.includes('(i.reception ? "RECEPTION layout'));
  assert.ok(srv.includes('intro(big, i.cleared, !!i.reception)'));
  assert.ok(srv.includes('input.reception ? "Keep it a reception'), 'the second try keeps it a reception');
});
t('one long table with round tables: regular rows, round tables apart (round tables cannot be joined)', () => {
  for (const table of ['tb-round', 'tb-louis-120', 'tb-louis-160']) {
    const o = E.compute({ guests: 60, event: ev('wedding', { seating: 'full', layout: 'long' }), table, chair: 'ch-byron' });
    const v = V.plan(o, { guests: 60, layout: 'long', round: true });
    assert.doesNotMatch(v.items, /long banquet table|long sides of the long table/, table);
    assert.match(v.items, /chairs evenly around each round table/, table);
    if (v.tables > 1) assert.match(v.items, /separate tables with a walkway/, table);
  }
  const oak = V.plan(E.compute({ guests: 60, event: ev('wedding', { seating: 'full', layout: 'long' }), table: 'tb-oak', chair: 'ch-byron' }), { guests: 60, layout: 'long' });
  assert.match(oak.items, /ONE long banquet table/, 'a long table still joins');
  // the app's own reception check (index.html recep) agrees: a round table with "long" can be a reception, as in viz.js
  const html = require('fs').readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.includes("(S.layout!=='long'||/round|louis-1/.test(S.pick&&S.pick.table||''))&&S.layout!=='bar'"));
});
t('the picture server does not ask for chairs on the long sides of a round table', () => {
  const srv = require('fs').readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'visualize', 'index.ts'), 'utf8');
  assert.ok(srv.includes('at a long table on both long sides and, when the order says so, one at each end; evenly all the way around at a round table'), 'rule 4');
  assert.ok(srv.includes('chairs around it, as the order says'), 'the second try');
  assert.ok(!/chairs on both sides\./.test(srv));
});
console.log(n, 'tests passed');
