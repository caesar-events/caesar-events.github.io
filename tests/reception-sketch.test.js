// Run: node tests/reception-sketch.test.js   (no dependencies)
// The drawn preview on the result page (before the AI picture) when most guests stand: the front row of the floor is left to
// the bar-height tables and standing guests, the dining tables move to the rows behind. And the bar row names the bar model
// the engine chose by style, so the screen and the spec say the same.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const line = re => { const m = html.match(re); assert.ok(m, 'not found in index.html: ' + re); return m[0]; };
const fn = name => { const s = html.indexOf('function ' + name + '('); assert.ok(s > 0, name); return html.slice(s, html.indexOf('\n}\n', s) + 3); };
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };

const s = html.indexOf('function makePlan('), e = html.indexOf('async function askPlan(');
const makePlan = new Function('const SEATS=8,MAXG=100;' + line(/const MORE=\{.*\};/) + line(/const num=v=>.*;/) + html.slice(s, e) + 'return makePlan;')();
const SAMPLE = makePlan({ usable: true, horizon: 55, floor: { farLeft: [0, 60], farRight: [78, 60], nearRight: [100, 100], nearLeft: [0, 100] }, farWidthM: 20 });
const sketch = new Function('S', 'plan', 'LAYOUT', 'ROWS', line(/const recep=o=>.*;/) + line(/const recRows=.*;/) + fn('slots') + 'return {recep,recRows,slots};');
const app = (layout = '') => sketch({ layout }, () => SAMPLE, {}, []);
const recEo = { profile: 'reception', alt: 13, seated: 32 }, fullEo = { profile: 'reception', alt: 0, seated: 45 };

t('most guests stand: the front row is kept free and every dining table still stands behind it', () => {
  const a = app();
  assert.equal(a.recRows(4, recEo), 1);
  const sl = a.slots(4, 1);
  assert.equal(sl.length, 4);
  assert.ok(sl.every(([, y]) => y < SAMPLE.rows[0].y), 'no dining table in the front row');
  assert.ok(a.slots(4).some(([, y]) => y === SAMPLE.rows[0].y), 'a dinner starts in the front row, as before');
});
t('everyone seated, one long table or a bar event: the tables keep the front', () => {
  assert.equal(app().recRows(4, fullEo), 0);
  assert.equal(app('long').recRows(4, recEo), 0);
  assert.equal(app('bar').recRows(4, recEo), 0);
  assert.equal(app().recRows(4, null), 0);
});
t('when the rows behind cannot take every table, the front is not kept free', () => {
  const behind = SAMPLE.rows.slice(1).reduce((a, r) => a + r.n, 0);
  assert.equal(app().recRows(behind, recEo), 1);
  assert.equal(app().recRows(behind + 1, recEo), 0);
});
t('the bar-height tables are drawn spread over the front row only at a reception, and only when the photo has floor for them', () => {
  assert.ok(html.includes("const front=c.hibar?recRows(nT,eo):0;"));
  assert.ok(html.includes("slots(nT,front).forEach("));
  assert.ok(/if\(c\.hibar&&front\)\{const r=pl\.rows\[0\],k=Math\.min\(c\.hibar,r\.n\)/.test(html));
  assert.ok(html.includes("kind=k=>FOOT[k[0]==='t'?'t':k.replace(/\\d+$/,'')]"), 'a dragged second bar-height table has a footprint too');
});
t('the bar row and its count follow the bar model the engine chose (white for a classic style)', () => {
  const f = new Function('engOut', line(/const engBar=\(\)=>.*;/) + line(/const engQ=id=>.*;/) + 'return {engBar,engQ};');
  const classic = f(() => ({ lines: [{ id: 'bar-white', qty: 3, name: 'בר לבן' }, { id: 'hibar', qty: 2 }] }));
  assert.equal(classic.engBar(), 'בר לבן'); assert.equal(classic.engQ('bar'), 3); assert.equal(classic.engQ('hibar'), 2);
  const rustic = f(() => ({ lines: [{ id: 'bar', qty: 2, name: 'בר משקאות כפרי' }] }));
  assert.equal(rustic.engBar(), ''); assert.equal(rustic.engQ('bar'), 2);
  assert.ok(html.includes("nm=id==='bar'&&engBar()||x.n") && html.includes('<b>${esc(nm)}</b>'));
});
console.log(`${n} reception sketch tests passed`);
