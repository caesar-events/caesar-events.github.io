// Run: node tests/viz-round-tables.test.js   (no dependencies)
// The drawing over the photo with round or oval tables (UX walk 29.12): they used to run into each other, so they could not be
// counted, and past 80 guests some were not drawn. Now (index.html fitSlots) every table on the list is drawn, tables in one row
// stand apart with a gap, and a nearer table never hides the top of a farther one. Since UX's 1440 walk, long tables too.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const line = re => { const m = html.match(re); assert.ok(m, 'not found in index.html: ' + re); return m[0]; };
const fn = name => { const s = html.indexOf('function ' + name + '('); assert.ok(s > 0, name); return html.slice(s, html.indexOf('\n}\n', s) + 3); };
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };

const s = html.indexOf('function makePlan('), e = html.indexOf('async function askPlan(');
const makePlan = new Function('const SEATS=8,MAXG=100;' + line(/const MORE=\{.*\};/) + line(/const num=v=>.*;/) + html.slice(s, e) + 'return makePlan;')();
const AR = JSON.parse(line(/const AR=\{[^}]*\}/).slice(9));
const tab = id => { const m = line(new RegExp(`'${id}':\\{[^}]*\\}`)), k = m.match(/k:([.\d]+)/); return { q: m.match(/q:'([^']+)'/)[1], k: k ? +k[1] : undefined }; };
const P = { 'tb-round': tab('tb-round'), 'tb-oval': tab('tb-oval'), 'tb-oak': tab('tb-oak'), 'tb-x': tab('tb-x'), 'tb-knight': tab('tb-knight') };
const build = pl => new Function('plan', 'AR', 'P', line(/const FOOT_T=\{.*\};/) + fn('fitSlots') + 'return fitSlots;')(() => pl, AR, P);
// the app's own sample place (index.html SAMPLE), a narrower lawn, and a deep hall photographed from one end
const SAMPLE = makePlan({ usable: true, horizon: 46.5, floor: { farLeft: [0, 55], farRight: [100, 55], nearRight: [100, 100], nearLeft: [0, 100] }, farWidthM: 15 });
const NARROW = makePlan({ usable: true, horizon: 40, floor: { farLeft: [20, 52], farRight: [80, 52], nearRight: [100, 100], nearLeft: [0, 100] }, farWidthM: 12 });
const HALL = makePlan({ usable: true, horizon: 35, floor: { farLeft: [25, 45], farRight: [75, 45], nearRight: [100, 98], nearLeft: [0, 98] }, farWidthM: 18 });
const drawn = (pl, id, out) => out.map(([x, y, w]) => { const tw = w * (P[id].k || 1), th = tw / AR[P[id].q]; return { x0: x - tw / 2, x1: x + tw / 2, y, top: y - th, th, x }; });
const check = (pl, id, nT, what) => {
  const out = build(pl)(nT, 0, id);
  assert.ok(out, `${what}: ${nT} ${id} tables get a layout`);
  assert.equal(out.length, nT, `${what}: every table on the list is drawn`);
  const b = drawn(pl, id, out);
  const FOOT_T = new Function(line(/const FOOT_T=\{.*\};/) + 'return FOOT_T;')();
  out.forEach(([x, , w]) => { const half = FOOT_T[id][0] / 2 * w / 2; assert.ok(x - half >= -.5 && x + half <= 100.5, `${what}: a table with its chairs stays in the photo`); });
  assert.ok(out.every(o => o[2] > 0) && !out.flat().some(Number.isNaN));
  for (const a of b) for (const c of b) { if (a === c) continue;
    const ov = Math.min(a.x1, c.x1) - Math.max(a.x0, c.x0);
    if (ov <= -.6) continue;
    assert.notEqual(a.y, c.y, `${what}: two tables in one row overlap`);
    const [near, far] = a.y > c.y ? [a, c] : [c, a];
    assert.ok(near.top >= far.top + .35 * far.th, `${what}: a nearer table hides the top of a farther one`);
  }
  return out;
};

t('round tables on the sample lawn: every table drawn, apart, at 40, 100 and 120 guests', () => {
  for (const g of [40, 100, 120]) check(SAMPLE, 'tb-round', Math.ceil(g / 8), 'sample, ' + g);
});
t('oval tables on the sample lawn: the same', () => {
  for (const g of [40, 100, 120]) check(SAMPLE, 'tb-oval', Math.ceil(g / 8), 'sample, ' + g);
});
t('on other floors too (a narrow lawn, a hall from one end), from 1 to 15 tables', () => {
  for (const [pl, w] of [[NARROW, 'narrow'], [HALL, 'hall']]) for (const id of ['tb-round', 'tb-oval']) for (let k = 1; k <= 15; k++) check(pl, id, k, `${w}, ${id}`);
});
t('tables in one row keep a gap of at least a chair between them (UX 29.12: two ovals read as one)', () => {
  for (const id of ['tb-round', 'tb-oval', 'tb-oak', 'tb-x', 'tb-knight']) for (const k of [4, 7, 9, 11, 13, 15]) {
    const out = build(SAMPLE)(k, 0, id), b = drawn(SAMPLE, id, out);
    for (const a of b) for (const c of b) if (a !== c && a.y === c.y && a.x < c.x) {
      const chair = .34 * out.find(o => o[0] === a.x)[2] * .6; // a chair's drawn width at that depth
      assert.ok(c.x0 - a.x1 >= chair, `${id}, ${k} tables: the gap in a row is narrower than a chair`);
    }
  }
});
t('even 20 round tables on the sample lawn are all drawn', () => { assert.equal(build(SAMPLE)(20, 0, 'tb-round').length, 20); });
t('more tables are drawn smaller together, never left out', () => {
  const few = build(SAMPLE)(5, 0, 'tb-round'), many = build(SAMPLE)(15, 0, 'tb-round');
  const size = o => Math.max(...o.map(([, y, w]) => w / (y - SAMPLE.h))); // width against depth: the same at any distance for one scale
  assert.ok(size(many) < size(few));
});
t('long tables too (UX 29.12, 1440 walk: the back rows ran into one shape, the front one covered half the picture)', () => {
  for (const id of ['tb-oak', 'tb-x', 'tb-knight']) for (const g of [40, 60, 100, 120]) check(SAMPLE, id, Math.ceil(g / 10), `sample, ${id}, ${g}`);
  for (const [pl, w] of [[NARROW, 'narrow'], [HALL, 'hall']]) for (let k = 1; k <= 12; k++) check(pl, 'tb-oak', k, `${w}, tb-oak`);
  const o = build(SAMPLE)(10, 0, 'tb-oak'), near = Math.max(...o.map(r => r[1])), front = o.filter(r => r[1] === near);
  assert.ok(front.every(r => r[2] < SAMPLE.rows[0].w * .75), 'the front table is no longer drawn at the near edge, three times the size of the rest');
});
t('no table stands on the bar, the sofa, the high bar table or a lounge piece drawn from the plan (viz 29.12, #1137 check)', () => {
  const WIDE = makePlan({ usable: true, horizon: 40, floor: { farLeft: [0, 50], farRight: [100, 50], nearRight: [100, 100], nearLeft: [0, 100] }, farWidthM: 30 });
  const KEYS = ['bar', 'sofa', 'hibar', 'sofam', 'arm', 'coffee', 'umb', 'pouf', 'counter', 'bed'];
  for (const [pl, w] of [[HALL, 'hall'], [WIDE, 'wide']]) {
    const obs = KEYS.filter(k => pl[k]).map(k => pl[k]);
    assert.ok(obs.length >= 3, w + ': the floor has room for the pieces');
    for (const id of ['tb-oak', 'tb-round', 'tb-oval']) for (const n of [4, 7, 10]) {
      const out = build(pl)(n, 0, id, obs);
      if (!out) continue; // no room: the old rows, which stand the pieces beside them
      assert.equal(out.length, n, `${w}, ${id}, ${n}: every table drawn`);
      // compared on the floor, in meters: a piece and a table side by side, or a meter apart in depth, are both fine
      const r0 = pl.rows[0], pp = y => r0.w / 2 / (r0.y - pl.h) * (y - pl.h);
      for (const t of drawn(pl, id, out)) for (const [x, y, ow] of obs) {
        const side = Math.min(t.x1, x + ow / 2) - Math.max(t.x0, x - ow / 2) > 0, deep = Math.abs(77 / pp(t.y) - 77 / pp(y));
        assert.ok(!(side && deep < 1), `${w}, ${id}, ${n}: a table stands on a piece at ${x.toFixed(0)},${y.toFixed(0)}`);
      }
    }
  }
});
t('a reception with a free front, or a plan saved before this change: the rows as before', () => {
  assert.equal(build(SAMPLE)(5, 1, 'tb-round'), null);
  const old = Object.assign({}, SAMPLE); delete old.e;
  assert.equal(build(old)(5, 0, 'tb-round'), null);
  assert.equal(build(SAMPLE)(0, 0, 'tb-round'), null);
});
t('the page uses it for round and oval tables, and gives their cloths an edge', () => {
  assert.ok(/const own=FOOT_T\[p\.table\]&&pl&&fitSlots\(nT,front,p\.table,\['bar','sofa'/.test(html));
  assert.ok(/\(own\|\|slots\(nT,front\)\)\.forEach/.test(html));
  assert.ok(/\.sp\.tb>img:last-child\{filter:drop-shadow/.test(html));
  assert.ok(/return\{\.\.\.more,usable:true,size,rows,h,yf,yn,e:\{fl,fr,nl,nr\}/.test(html));
});
console.log(`\n${n} tests passed`);
