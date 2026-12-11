// Run: node tests/engine-marks.test.js   (no dependencies)
// The event screen takes its marks from the engine. A piece the engine lists with a quantity shows as chosen; one the
// engine added itself carries "הוספנו". A style piece the engine dropped (an umbrella at an evening Greek event) is not
// chosen and stays out of the picture, unless the customer tapped it. A piece the customer took out stays out.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const E = require(path.join(__dirname, '..', 'engine', 'engine.js'));
E.use(require('../engine/rules.json'), require('../engine/catalog.json'));
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const line = re => { const m = html.match(re); assert.ok(m, 'not found in index.html: ' + re); return m[0]; };
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };

// the same pieces as the page: pictured(), the "on" test for extras and the "הוספנו" test
const src = html.slice(html.indexOf('function pictured(){'), html.indexOf('\n}\n', html.indexOf('function pictured(){')) + 3);
const onExpr = line(/EXTRAS\.includes\(id\)\?!!pictured\(\)\[id\][^:]*/).replace('EXTRAS.includes(id)?', '');
const addedExpr = line(/const engAdded=id=>.*\};/);
const STYLES = { greek: line(/greek:\{[^}]*\}\}/) };
const greek = new Function('return {' + STYLES.greek + '}')().greek;
const make = new Function('S', 'EXTRAS', 'P', 'engOut', 'ENG_OK', 'fits', 'nTables', 'nChairs', 'nBar',
  `const engQ=id=>{const o=engOut(),l=o&&o.lines&&o.lines.find(l=>l.id===id);return l?l.qty:0};\n${addedExpr}\n${src}\nreturn {pictured,on:id=>${onExpr},engAdded};`);
const EXTRAS = ['sofa', 'sofam', 'arm', 'pouf', 'coffee', 'bar', 'counter', 'hibar', 'umb', 'bed'];
const P = { 'tb-oval': {}, 'ch-nap': {} };

// a Greek-style event as the page builds it after the style is applied: the style's extras on, nothing tapped yet
const screen = ({ time, x, mine = {} }) => {
  const S = { layout: 'rows', add: { cloth: false }, pick: { table: greek.table, chair: greek.chair, x: Object.assign({}, greek.x, x) }, xMine: mine };
  const ev = { kind: 'family', season: 'summer', time, setting: 'outdoor', style: 'יווני', layout: 'rows' };
  const engOut = () => {
    const xs = S.pick.x;
    return E.compute({ guests: 60, event: ev, table: S.pick.table, chair: S.pick.chair,
      off: Object.keys(xs).filter(k => xs[k] === false), want: Object.keys(xs).filter(k => xs[k] === true), mine: Object.keys(S.xMine) });
  };
  return { S, a: make(S, EXTRAS, P, engOut, true, () => true, () => 6, () => 60, () => 4), out: engOut() };
};

t('evening Greek event: the style umbrella the engine dropped is not chosen and not in the picture', () => {
  const { a, out } = screen({ time: 'evening' });
  assert.ok(!out.lines.find(l => l.id === 'umb'), 'the engine has no umbrella at night');
  assert.ok(!('umb' in a.pictured()));
  assert.equal(a.on('umb'), false);
});
t('evening Greek event: the customer taps the umbrella, so it is chosen and pictured', () => {
  const { a } = screen({ time: 'evening', x: { umb: true }, mine: { umb: true } });
  assert.ok(a.pictured().umb >= 1);
  assert.equal(a.on('umb'), true);
  assert.equal(a.engAdded('umb'), false); // the customer's own pick carries no "הוספנו"
});
t('daytime Greek event: the engine keeps the umbrella, with its own count', () => {
  const { a, out } = screen({ time: 'day' });
  const q = out.lines.find(l => l.id === 'umb').qty;
  assert.equal(a.pictured().umb, q);
  assert.equal(a.on('umb'), true);
});
t('pieces the engine added on its own show as chosen with "הוספנו"', () => {
  const { a, out } = screen({ time: 'evening' });
  const auto = out.lines.filter(l => l.origin === 'auto' && EXTRAS.includes(l.id)).map(l => l.id);
  assert.ok(auto.length > 0, 'the engine added a lounge or bar piece');
  for (const id of auto) { assert.equal(a.on(id), true, id); assert.equal(a.engAdded(id), true, id); assert.equal(a.pictured()[id], out.lines.find(l => l.id === id).qty, id); }
});
t('a piece the customer took out stays out, even if the engine would add it', () => {
  const { a } = screen({ time: 'evening', x: { sofam: false }, mine: { sofam: true } });
  assert.ok(!('sofam' in a.pictured()));
  assert.equal(a.on('sofam'), false);
});
t('before the engine loads, the old rule holds: the style list marks the screen', () => {
  const S = { layout: 'rows', add: { cloth: false }, pick: { table: greek.table, chair: greek.chair, x: Object.assign({}, greek.x) }, xMine: {} };
  const a = make(S, EXTRAS, P, () => null, false, () => true, () => 6, () => 60, () => 4);
  assert.equal(a.pictured().umb, 1);
  assert.equal(a.on('umb'), true);
});
console.log(n + ' engine-marks tests passed');
