// Run: node tests/viz-catalog-items.test.js   (no dependencies, no network, no paid calls)
// The event picture and the items Caesar's staff run in the back office (viz 29.12, release 17; caesar/day-29-12/admin-catalog-plan.md):
// 1. a piece the staff added (id c-xxxxxxxx, a name, a group, a size and a phone photo) goes into the request like a site piece:
//    its own entry with its name, its size as the description and its photo; with no photo it is left out as "no photo", named by
//    its group, never by its id;
// 2. a piece taken down (hidden, or not available) that is still in an open event is never drawn and never named in the order text;
// 3. the page sends a staff photo (catalog/img/<uuid>.jpg in the public products bucket) as its full address on our own project,
//    which the picture server fetches (visualize photoAllowed, tests/visualize-handler.test.mts); every other picture as before.
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const R = path.join(__dirname, '..') + '/';
const V = require(R + 'viz/viz.js');
let n = 0; const t = (name, f) => { f(); n++; };

const U1 = '0f1e2d3c-4b5a-4968-8776-655443322110';
const IMG = 'https://kizbawgcjjyhyvwvudgg.supabase.co/storage/v1/object/public/products/catalog/img/' + U1 + '.jpg';
const base = () => ({
  guests: 30, seated: 30, per_table: 10, tables: 3,
  lines: [
    { id: 'tb-oak', name: 'שולחן עץ אלון', qty: 3, group: 'tables', rule: 'per_table.oak', pictured: true },
    { id: 'ch-white', name: 'כיסא לבן', qty: 30, group: 'seating', rule: 'spare_pct', pictured: true },
  ],
});
const plan = (lines, imgs = {}) => {
  const o = base(); o.lines = o.lines.concat(lines);
  return V.plan(o, { imgOf: (l) => (l.id in imgs ? imgs[l.id] : l.img || 'assets/' + l.id + '.jpg'), descOf: (l) => l.size || '', layout: 'rows', cloth: 'לבן', guests: 30 });
};

t('a piece the staff added: its own entry, with its name, its size and its photo', () => {
  const p = plan([{ id: 'c-1a2b3c4d', name: 'עמוד פרחים לבן', size: 'גובה 1.2 מ׳', qty: 2, group: 'decor', pictured: true, img: IMG }]);
  const r = p.refs.find((x) => x.id === 'c-1a2b3c4d');
  assert.ok(r, JSON.stringify(p.refs));
  assert.deepEqual([r.name, r.desc, r.qty, r.img], ['עמוד פרחים לבן', 'גובה 1.2 מ׳', 2, IMG]);
  assert.match(p.items, /2 × עמוד פרחים לבן/);
  assert.equal(p.left.length, 0);
});
t('an added piece with no photo is left out as "no photo", named by its group and never by its id', () => {
  const p = plan([{ id: 'c-1a2b3c4d', name: '', qty: 1, group: 'decor', pictured: true }], { 'c-1a2b3c4d': '' });
  assert.ok(!p.refs.some((x) => x.id === 'c-1a2b3c4d'));
  assert.deepEqual(p.left.map((x) => [x.id, x.name, x.why]), [['c-1a2b3c4d', 'decor', 'no photo']]);
  assert.ok(!p.items.includes('c-1a2b3c4d'));
});
t('a piece taken down, still in an open event, is not drawn and not named in the order text', () => {
  for (const off of [{ hidden: true }, { available: false }]) {
    const p = plan([
      { id: 'site-10113', name: 'כיסא שבלי לבן', qty: 4, group: 'seating', pictured: true, img: 'assets/products/site/10113.jpg', ...off },
      { id: 'c-1a2b3c4d', name: 'עמוד פרחים לבן', qty: 2, group: 'decor', pictured: true, img: IMG, ...off },
      { id: 'site-20001', name: 'שטיח ג׳וט', qty: 1, group: 'textile', pictured: true, img: 'assets/products/site/20001.jpg' },
    ]);
    assert.deepEqual(p.refs.map((x) => x.id), ['tb-oak', 'ch-white', 'site-20001'], JSON.stringify(off));
    assert.deepEqual(p.left.filter((x) => x.why === 'not offered').map((x) => x.id).sort(), ['c-1a2b3c4d', 'site-10113']);
    assert.ok(!/שבלי|עמוד פרחים/.test(p.items), p.items);
    assert.match(p.items, /שטיח ג׳וט/);
  }
});
t('a changed name or photo is what the plan uses: it reads the line as it is now, keeping nothing of its own', () => {
  const a = plan([{ id: 'site-20001', name: 'שטיח ג׳וט', qty: 1, group: 'textile', pictured: true, img: 'assets/products/site/20001.jpg' }]);
  const b = plan([{ id: 'site-20001', name: 'שטיח ג׳וט עגול', qty: 1, group: 'textile', pictured: true, img: IMG }]);
  assert.deepEqual([a.refs[2].name, a.refs[2].img], ['שטיח ג׳וט', 'assets/products/site/20001.jpg']);
  assert.deepEqual([b.refs[2].name, b.refs[2].img], ['שטיח ג׳וט עגול', IMG]);
});

// the page: ownImg() turns a staff photo's path into its address on our own project; everything else is left alone
const html = fs.readFileSync(R + 'index.html', 'utf8');
const m = html.match(/\nconst VIZ='[^\n]*/), o = html.match(/\nconst ownImg=[^\n]*/);
assert.ok(m && o, 'VIZ and ownImg in index.html');
const ownImg = new Function('location', m[0].replace(/,VZ=\{[^\n]*$/, ';') + o[0] + '\nreturn ownImg;')({ search: '' });
t('the page sends a staff photo as its address on our project, and leaves every other picture as it was', () => {
  assert.equal(ownImg('catalog/img/' + U1 + '.jpg'), IMG);
  assert.equal(ownImg('catalog/img/' + U1 + '-t.jpg'), IMG.replace('.jpg', '-t.jpg'));
  for (const same of ['assets/products/site/10113.jpg', 'https://caesarevents.com/wp-content/a.jpg', '', 'catalog/live.json', 'catalog/img/../../viz/x.jpg', 'catalog/img/' + U1 + '.gif'])
    assert.equal(ownImg(same), same);
  assert.equal(ownImg(undefined), '');
});

console.log('viz-catalog-items: ' + n + ' passed');
