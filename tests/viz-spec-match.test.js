// Run: node tests/viz-spec-match.test.js   (no dependencies, no network, no paid calls: the picture request's text only)
// What the event picture asks for matches the spec the rep gets (coordinator 13.12, caesar/next-redeploy-plan.md):
// every product in the request is a product of the spec with the spec's count, and no sentence asks for seating the
// spec doesn't have. The one difference on purpose: the drawing puts a chair at the table for each seated guest; the
// spec's 5% spare chairs (its own reason line says so) are not drawn at the tables.
const assert = require('assert');
const path = require('path');
const E = require(path.join(__dirname, '..', 'engine', 'engine.js'));
const V = require(path.join(__dirname, '..', 'viz', 'viz.js'));
E.use(require('../engine/rules.json'), require('../engine/catalog.json'));
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };

const run = (guests, kind, extra) => {
  const o = E.compute(Object.assign({ guests, event: Object.assign({ kind, layout: 'rows' }, extra || {}), off: [], want: [], mine: [], asked: [] }));
  const lines = o.lines.map((l) => ({ ...l, name: l.id }));
  const tw = o.lines.some((l) => l.group === 'tableware' && !l.optional);
  const p = V.plan({ ...o, lines }, { layout: (extra && extra.layout) || 'rows', cloth: 'white', round: false, tableware: tw, guests });
  const order = Object.fromEntries(p.items.split('Order: ')[1].split('; ').map((x) => x.match(/^(\d+) ?× ?(.+)$/)).filter(Boolean).filter((m) => !/table setting/.test(m[2])).map((m) => [m[2], +m[1]]));
  const spec = Object.fromEntries(o.lines.filter((l) => l.pictured && l.qty > 0).map((l) => [l.id, l.qty]));
  // a long order shortens the names of pieces that have a photo line of their own (viz.js): read a shortened name as its id
  for (const k of Object.keys(order)) if (!(k in spec)) { const id = Object.keys(spec).find((x) => x.startsWith(k.trim())); if (id && !(id in order)) { order[id] = order[k]; delete order[k]; } }
  return { o, p, order, spec, chair: o.lines.find((l) => l.rule === 'spare_pct') };
};
const lounge = (spec) => ['sofam', 'sofa', 'arm', 'coffee', 'pouf'].filter((id) => spec[id]);
const matches = (r, label) => {
  for (const [id, q] of Object.entries(r.order)) {
    assert.ok(id in r.spec, `${label}: the picture asks for ${id}, which the spec doesn't have`);
    if (r.chair && id === r.chair.id) { assert.strictEqual(q, r.o.seated, `${label}: chairs at the tables = seated guests`); assert.ok(q <= r.spec[id]); }
    else assert.strictEqual(q, /^(fan|heater|bin|umb)/.test(id) ? Math.min(r.spec[id], 4) : r.spec[id], `${label}: ${id} is ${q} in the picture and ${r.spec[id]} in the spec`); // small pieces: at most 4 drawn (viz 26.12 23:47)
  }
  for (const id of Object.keys(r.spec)) assert.ok(id in r.order, `${label}: ${id} is in the spec but not in the picture`);
  if (!lounge(r.spec).length) assert.ok(!/lounge|sofa|pouf|armchair|coffee table/i.test(r.p.items), `${label}: no lounge in the spec, none asked for: ${r.p.items}`);
};

t('31 guests, company: 32 chairs in the spec (30 at the tables), no lounge, and the text never says "lounge"', () => {
  const r = run(31, 'company'); matches(r, '31 company');
  assert.strictEqual(r.spec['ch-byron'], 32); assert.strictEqual(r.order['ch-byron'], 30); assert.deepStrictEqual(lounge(r.spec), []);
  assert.ok(r.p.items.includes('The other 1 guest uses the high bar tables listed.'));
});
t('80 guests, company: one lounge corner (sofa, armchair, coffee table), each once', () => {
  const r = run(80, 'company'); matches(r, '80 company');
  for (const id of ['sofam', 'arm', 'coffee']) assert.strictEqual(r.order[id], 1, id);
  assert.ok(r.p.items.includes('lounge seating and high bar tables'));
});
t('100 guests, bar mitzvah: 104 chairs in the spec (99 at the tables), no poufs, no coffee table', () => {
  const r = run(100, 'mitzvah'); matches(r, '100 mitzvah');
  assert.strictEqual(r.spec['ch-byron'], 104); assert.ok(!r.order.pouf && !r.order.coffee);
});
t('40 guests, company: 1 high bar table and 2 stools, as the spec', () => {
  const r = run(40, 'company'); matches(r, '40 company'); assert.strictEqual(r.order.hibar, 1); assert.strictEqual(r.order['barstool-cross'], 2);
});
t('every size and event kind, seated, standing and bar: the picture never asks for what the spec lacks', () => {
  const kinds = ['brit', 'henna', 'enlist', 'birthday', 'family', 'mitzvah', 'mimouna', 'bachelorette', 'toast', 'wedding', 'company', 'holiday', 'other'];
  for (const kind of kinds) for (let g = 1; g <= 100; g++) for (const extra of [{}, { seating: 'standing' }, { layout: 'bar' }]) matches(run(g, kind, extra), `${g} ${kind} ${JSON.stringify(extra)}`);
});
console.log(n + ' tests passed');
