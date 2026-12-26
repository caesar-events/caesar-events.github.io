// node tools/viz-hard-rooms.js : the request text the page would send for ten hard rooms (viz/README.md section 10). No picture is made.
const R = require('path').join(__dirname, '..');
const E = require(R + '/engine/engine.js'), V = require(R + '/viz/viz.js'), Rm = require(R + '/viz/room.js');
E.use(require(R + '/engine/rules.json'), require(R + '/engine/catalog.json'));
const FS = require(R + '/engine/floor-sizes.json');
const ev = (kind, x) => Object.assign({ kind, layout: 'rows', seating: 'seated', setting: 'indoor', food: 'served', time: 'evening' }, x || {});
const rooms = [
  ['small living room', 35, 30, ev('birthday', { seating: 'standing', food: 'buffet' }), 'tb-oval', ['bar', 'sofa', 'arm', 'coffee', 'hibar', 'buffet']],
  ['narrow balcony', 12, 10, ev('family'), 'tb-oak', []],
  ['sloped garden', 220, 80, ev('wedding', { setting: 'outdoor' }), 'tb-round', []],
  ['dark hall', 300, 150, ev('wedding'), 'tb-round', []],
  ['pool deck', 80, 40, ev('birthday', { setting: 'outdoor' }), 'tb-round', []],
  ['roof terrace', 60, 40, ev('company', { setting: 'outdoor', seating: 'standing', food: 'buffet' }), 'tb-round', ['hibar', 'bar']],
  ['office with built-in desks', 25, 12, ev('company'), 'tb-oak', []],
  ['beach, no edges', 0, 100, ev('wedding', { setting: 'outdoor' }), 'tb-round', []],
  ['long narrow hall', 60, 50, ev('family'), 'tb-oak', []],
  ['big empty hall', 600, 400, ev('wedding'), 'tb-round', []],
];
for (const [name, m2, g, event, table, want] of rooms) {
  const o = E.compute({ guests: g, date: '2027-07-15', event, table, chair: 'ch-nap', want, mine: want });
  const need = Rm.footprint(o, FS), full = m2 > 0 && Rm.crowded(o, m2, FS), small = m2 > 0 && g * 0.7 > m2;
  const v = V.plan(o, { guests: g, floor: m2, full, round: /round|louis-1/.test(table) });
  const head = v.items.split('Order: ')[0];
  console.log(JSON.stringify({ name, m2, g, need, full, small, len: v.items.length, refs: v.refs.length, noPhoto: v.noPhoto.length, left: v.left.length, head, order: v.items.split('Order: ')[1] }));
}
