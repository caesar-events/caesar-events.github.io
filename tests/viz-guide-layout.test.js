// viz/guide-layout.js (experiment, 27.12): the app's own layout of the event on the photo's floor, from the photo check's reading.
const assert = require('node:assert');
const G = require('../viz/guide-layout.js');
let n = 0; const t = (name, f) => { f(); n++; };
// the sample venue as the photo check reads it (its shape: percent corners, horizon, far width in metres)
const READ = { usable: true, horizon: 53.3, floor: { farLeft: [0, 59.3], farRight: [62.5, 59.7], nearRight: [100, 100], nearLeft: [0, 100] }, farWidthM: 12.5 }; // the pergola (about 10 m) spans 445 px at that row
t('the sample venue holds picture 139\'s tables and chairs; what has no free floor left is named, never drawn on top', () => {
  const r = G.layout(READ, 896, 1200, { tables: 3, table: 'tb-oval', chairs: 21, extras: ['bar', 'bar', 'sofa', 'arm', 'arm', 'coffee'] });
  assert.equal(r.tablesPlaced, 3); assert.equal(r.chairsPlaced, 21);
  const placed = r.pieces.filter((p) => !['chair', 'tb-oval'].includes(p.kind)).length; assert.equal(placed + r.left.length, 6);
  assert.ok(r.camera.height > 1.2 && r.camera.height < 2.2, 'about a phone held by a standing person');
  const bars = G.layout(READ, 896, 1200, { tables: 3, table: 'tb-oval', chairs: 21, extras: ['bar', 'bar'] });
  assert.deepEqual(bars.left, []); assert.equal(bars.pieces.filter((p) => p.kind === 'bar').length, 2);
});
t('far pieces come first, so nearer ones are drawn over them; every box stands on the floor below the horizon', () => {
  const r = G.layout(READ, 896, 1200, { tables: 3, table: 'tb-oval', chairs: 21, extras: [] });
  for (let i = 1; i < r.pieces.length; i++) assert.ok(r.pieces[i - 1].Z >= r.pieces[i].Z);
  for (const p of r.pieces) { assert.ok(p.px.base > r.camera.horizon); assert.ok(p.px.w > 0 && p.px.h > 0); }
});
t('a big order shows only what fits, and says how many', () => {
  const r = G.layout(READ, 896, 1200, { tables: 12, table: 'tb-round', chairs: 120, extras: [] });
  assert.ok(r.tablesPlaced > 0 && r.tablesPlaced < 12); assert.equal(r.tablesAsked, 12);
  assert.equal(r.chairsPlaced, r.pieces.filter((p) => p.kind === 'chair').length);
});
t('no layout from a reading it can\'t build on: no floor, no width, a far edge above the horizon', () => {
  assert.equal(G.layout(null, 896, 1200, { tables: 3 }), null);
  assert.equal(G.layout({ usable: false }, 896, 1200, { tables: 3 }), null);
  assert.equal(G.layout({ ...READ, farWidthM: 0 }, 896, 1200, { tables: 3 }), null);
  assert.equal(G.layout({ ...READ, horizon: 70 }, 896, 1200, { tables: 3 }), null);
});
t('chairs on the camera\'s side are seen from behind, the far side faces the camera, the ends from the side', () => {
  const r = G.layout(READ, 896, 1200, { tables: 1, table: 'tb-oval', chairs: 8, extras: [] });
  const tb = r.pieces.find((p) => p.kind === 'tb-oval'), ch = r.pieces.filter((p) => p.kind === 'chair');
  assert.ok(ch.filter((c) => c.Z < tb.Z - 0.3).every((c) => c.view === 'b')); assert.ok(ch.filter((c) => c.Z > tb.Z + 0.3).every((c) => c.view === 'f'));
  assert.equal(ch.filter((c) => c.view === 'q').length, 2);
});
t('long wooden tables: their real size, chairs along both sides and at the ends, no table on another', () => {
  for (const table of ['tb-oak', 'tb-x', 'tb-knight']) {
    const r = G.layout(READ, 896, 1200, { tables: 3, table, chairs: 30, extras: [] });
    assert.equal(r.tablesPlaced, 3, table); assert.equal(r.chairsPlaced, 30, table);
    const tbs = r.pieces.filter((p) => p.kind === table);
    assert.equal(tbs.length, 3); assert.deepEqual(G.SIZE[table].slice(0, 2), table === 'tb-knight' ? [2.2, 1.0] : [2.44, 1.22]);
    for (const a of tbs) for (const b of tbs) if (a !== b) assert.ok(Math.abs(a.X - b.X) > 2.44 || Math.abs(a.Z - b.Z) > 1.22, 'apart');
    const ch = r.pieces.filter((p) => p.kind === 'chair');
    assert.equal(ch.filter((c) => c.view === 'q').length, 6, 'two ends a table');
    const one = r.pieces.find((p) => p.kind === table), oval = G.layout(READ, 896, 1200, { tables: 1, table: 'tb-oval', chairs: 10, extras: [] }).pieces.find((p) => p.kind === 'tb-oval');
    if (one.Z === oval.Z) assert.ok(Math.abs(one.px.w / oval.px.w - G.SIZE[table][0] / 2.4) < 0.01, 'drawn to its own width');
  }
});
console.log(`ok ${n} guide layout tests passed`);
