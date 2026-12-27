// viz/guide-draw.js (experiment, 27.12): pasting the cut-outs at the layout's spots, on a fake canvas.
const assert = require('node:assert');
const L = require('../viz/guide-layout.js'), D = require('../viz/guide-draw.js');
const READ = { usable: true, horizon: 53.3, floor: { farLeft: [0, 59.3], farRight: [62.5, 59.7], nearRight: [100, 100], nearLeft: [0, 100] }, farWidthM: 12.5 }; // the pergola (about 10 m) spans 445 px at that row
const fake = () => { const log = []; let flip = false; return { log, save() {}, restore() { flip = false; }, translate() {}, scale(x) { flip = x < 0; }, drawImage(im, x, y, w, h) { log.push({ im: im.name, x, y, w, h, flip }); } }; };
const img = (name, w, h) => ({ name, width: w, height: h });
const cuts = { 'tb-oval': img('oval', 640, 269), 'chair-f': img('front', 142, 330), 'chair-b': img('rear', 591, 1250), 'chair-q': img('side', 182, 330), bar: img('bar', 420, 387) };
let n = 0; const t = (name, f) => { f(); n++; };
t('every placed piece is drawn once, far ones first', () => {
  const r = L.layout(READ, 896, 1200, { tables: 3, table: 'tb-oval', chairs: 21, extras: ['bar'] }), c = fake();
  const out = D.draw(c, r.pieces, cuts);
  assert.equal(out.drawn, r.pieces.length); assert.equal(out.missing, 0);
  // drawn in the layout's order (far first, by depth); the nearest table's front stands lowest of all
  const near = r.pieces.filter((p) => p.kind === 'tb-oval').at(-1), last = c.log.filter((d) => d.im === 'oval').at(-1);
  assert.ok(Math.abs(last.y + last.h - near.px.base) < 0.01); assert.equal(c.log.filter((d) => d.im === 'oval').length, 3);
});
t('chairs on the camera\'s side use the rear view, side chairs face their table, the far side the front view', () => {
  const r = L.layout(READ, 896, 1200, { tables: 1, table: 'tb-oval', chairs: 8, extras: [] }), c = fake();
  D.draw(c, r.pieces, cuts);
  assert.equal(c.log.filter((d) => d.im === 'rear').length, 3); assert.equal(c.log.filter((d) => d.im === 'front').length, 3);
  const side = c.log.filter((d) => d.im === 'side'); assert.equal(side.length, 2); assert.equal(side.filter((d) => d.flip).length, 1);
});
t('no rear view for this chair: the front view stands in; a missing cut-out is counted, not drawn', () => {
  const r = L.layout(READ, 896, 1200, { tables: 1, table: 'tb-oval', chairs: 8, extras: [] }), c = fake();
  const out = D.draw(c, r.pieces, { 'tb-oval': cuts['tb-oval'], 'chair-f': cuts['chair-f'] });
  assert.equal(c.log.filter((d) => d.im === 'front').length, 8); assert.equal(out.missing, 0);
  const c2 = fake(), out2 = D.draw(c2, r.pieces, { 'chair-f': cuts['chair-f'] }); assert.equal(out2.missing, 1);
});
t('a chair is as tall as its real height at its depth; a table as wide as its real width', () => {
  const r = L.layout(READ, 896, 1200, { tables: 1, table: 'tb-oval', chairs: 8, extras: [] }), c = fake(); D.draw(c, r.pieces, cuts);
  const tb = r.pieces.find((p) => p.kind === 'tb-oval'), dt = c.log.find((d) => d.im === 'oval'); assert.ok(Math.abs(dt.w - tb.px.w) < 0.01);
  const ch = r.pieces.find((p) => p.kind === 'chair' && p.view === 'f'), dc = c.log.find((d) => d.im === 'front'); assert.ok(Math.abs(dc.h - ch.px.h) < 0.01);
});
console.log(`ok ${n} guide drawing tests passed`);
