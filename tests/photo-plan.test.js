// The floor plan read from the customer's photo (makePlan in index.html): where the bar, the sofa, the bar-height
// table and the lounge pieces stand. Taken out of index.html and run here, with no browser.
'use strict';
const fs = require('fs'), assert = require('assert'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const line = (re) => { const m = html.match(re); assert.ok(m, 'not found in index.html: ' + re); return m[0]; };
const start = html.indexOf('function makePlan('), end = html.indexOf('async function askPlan(');
assert.ok(start > 0 && end > start, 'makePlan not found');
const src = 'const SEATS=8,MAXG=100;' + line(/const MORE=\{.*\};/) + line(/const num=v=>.*;/) + html.slice(start, end) + 'return makePlan;';
const makePlan = new Function(src)();
// the same plan where no piece may take a table: what the place seats with tables alone
const plainPlan = new Function(src.replace(/r\.n-=give/g, 'r.n-=0'))();
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };

const SAMPLE = { usable: true, horizon: 55, floor: { farLeft: [0, 60], farRight: [78, 60], nearRight: [100, 100], nearLeft: [0, 100] }, farWidthM: 20 };
t('the wide sample place has floor for the bar-height table (it said "no room" before)', () => {
  const p = makePlan(SAMPLE);
  assert.ok(p.hibar, 'no bar-height table');
  assert.ok(p.bar && p.sofa, 'a wide place has room for the bar and the sofa too');
  assert.ok(p.cap >= 100, 'the sample seats 100');
});
t('on 20,000 random photos the bar-height table never stands on a row of tables or off the photo', () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let placed = 0;
  for (let k = 0; k < 20000; k++) {
    const yf = 35 + rnd() * 40, yn = Math.min(100, yf + 15 + rnd() * 50), xl = rnd() * 30, xr = 70 + rnd() * 30, nl = xl - rnd() * 30, nr = xr + rnd() * 30;
    const v = { usable: true, horizon: yf - 5 - rnd() * 20, floor: { farLeft: [xl, yf], farRight: [xr, yf], nearRight: [Math.min(100, nr), yn], nearLeft: [Math.max(0, nl), yn] }, farWidthM: 3 + rnd() * 30 };
    const p = makePlan(v);
    if (!p || !p.usable || !p.hibar) continue;
    placed++;
    const [x, y, w] = p.hibar;
    for (const r of p.rows) if (Math.abs(r.y - y) < 0.01) assert.ok(Math.abs(x - r.cx) >= r.n * r.sp / 2 + w / 2 - 1e-6, `case ${k}: on the tables`);
    assert.ok(x - w / 2 >= 0 && x + w / 2 <= 100, `case ${k}: off the photo`);
  }
  assert.ok(placed > 12000, `placed in only ${placed} photos`);
});
t('on 20,000 random photos the bar, the sofa, the bar-height table and the lounge pieces never lower how many guests the customer can enter', () => {
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let checked = 0, lounge = 0;
  for (let k = 0; k < 20000; k++) {
    const yf = 35 + rnd() * 40, yn = Math.min(100, yf + 15 + rnd() * 50), xl = rnd() * 30, xr = 70 + rnd() * 30, nl = xl - rnd() * 30, nr = xr + rnd() * 30;
    const v = { usable: true, horizon: yf - 5 - rnd() * 20, floor: { farLeft: [xl, yf], farRight: [xr, yf], nearRight: [Math.min(100, nr), yn], nearLeft: [Math.max(0, nl), yn] }, farWidthM: 3 + rnd() * 30 };
    const p = makePlan(v), q = plainPlan(v);
    if (!p || !p.usable || !q || !q.usable) continue;
    checked++; if (['sofam', 'arm', 'coffee', 'umb', 'pouf', 'counter', 'bed'].some((k) => p[k])) lounge++;
    assert.ok(Math.min(100, p.cap) >= Math.min(100, q.cap), `case ${k}: pieces took seats (${p.cap} < ${q.cap})`);
  }
  assert.ok(checked > 15000 && lounge > 10000, `checked ${checked}, lounge pieces in ${lounge}`);
});
console.log(`${n} photo plan tests passed`);
