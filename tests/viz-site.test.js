// Run: node tests/viz-site.test.js   (no dependencies)
// The event picture with equipment from Caesar's site (engine/site-catalog.json, 22.12; 972 pieces once the engine's
// next merge lands, same fields): every site piece is either drawn from its own photo or left out for a reason, the
// request never carries a price or the word "יווני" (Noam 21.12 and 22.12), and chairs stand only at the dining tables.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const E = require(path.join(root, 'engine', 'engine.js'));
const V = require(path.join(root, 'viz', 'viz.js'));
E.use(require('../engine/rules.json'), require('../engine/catalog.json'));
const SITE = JSON.parse(fs.readFileSync(path.join(root, 'engine/site-catalog.json'), 'utf8')).items;
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };
const ev = { kind: 'wedding', season: 'summer', time: 'evening', setting: 'outdoor', food: 'buffet', style: 'יווני', seating: 'full' };
const base = () => E.compute({ guests: 60, event: ev, table: 'tb-oak', chair: 'ch-byron' });
// a site piece as the engine's line for it: its name and group, a picture when one was copied, and price fields the picture must never use
const line = (p, img) => ({ id: p.id, name: p.name, group: p.group, qty: 2, pictured: true, rule: 'site', img: img === undefined ? 'assets/products/site/' + p.site_id + '.jpg' : img, price_ils: 350, price: '₪350' });
const withSite = (pieces, img) => { const o = base(); o.lines = o.lines.concat(pieces.map(p => line(p, img))); return o; };
const imgOf = l => l.img || '';
const byName = s => SITE.find(p => p.name === s) || assert.fail('not in the site catalog: ' + s);
const text = v => JSON.stringify([v.items, v.refs, v.noPhoto]);

t('a drawn site piece goes with its own photo and its quantity', () => {
  const p = SITE.find(x => x.group === 'lounge');
  const v = V.plan(withSite([p]), { guests: 60, imgOf });
  const r = v.refs.concat(v.noPhoto).find(x => x.id === p.id);
  assert.ok(r, 'drawn'); assert.equal(r.qty, 2); assert.equal(r.img, 'assets/products/site/' + p.site_id + '.jpg');
  assert.ok(v.items.includes(p.name.slice(0, 16)));
  assert.equal(v.left.length, 0);
});
t('no price reaches the picture: not the line\'s price fields, not a price inside a description', () => {
  const p = SITE.find(x => x.group === 'bar');
  const v = V.plan(withSite([p]), { guests: 60, imgOf, descOf: () => 'בר עץ 2 מטר, ₪1,200 ליום, או 900 ש"ח לחצי יום' });
  const s = text(v);
  assert.doesNotMatch(s, /₪|ש"ח|ש״ח|1,200|900|350|price/);
  assert.match(v.refs.find(r => r.id === p.id).desc, /בר עץ 2 מטר/); // the size stays
  assert.equal(V.noPrice('קוטר 70 ס״מ, גובה 70 או 110'), 'קוטר 70 ס״מ, גובה 70 או 110'); // sizes are not prices
});
t('"לבן", never "יווני": names, descriptions and the order text', () => {
  const greek = SITE.filter(p => /יוונ/.test(p.site_name || p.name) && p.group !== 'kitchen').map(p => ({ ...p, name: p.site_name || p.name })); // the catalog now says לבן itself (26.12); the picture's own guard is tested on the site's words
  assert.ok(greek.length >= 5, 'the site has Greek-named pieces');
  const v = V.plan(withSite(greek), { guests: 60, imgOf, descOf: () => 'סגנון יווני' });
  assert.doesNotMatch(text(v), /יוונ/);
  assert.match(v.items, /שולחן עגול לבן/);
  assert.match(text(v), /שמשיה לבנה/);
  assert.equal(V.whiteName('בר משקאות יווני'), 'בר משקאות לבן');
  assert.equal(V.whiteName('צלחות יווניות'), 'צלחות לבנות');
});
t('kitchen equipment stays out of the picture (it is behind the scenes), and stays on the list', () => {
  const k = SITE.filter(p => p.group === 'kitchen');
  const v = V.plan(withSite(k), { guests: 60, imgOf });
  for (const p of k) {
    assert.ok(!v.refs.concat(v.noPhoto).some(r => r.id === p.id), p.name);
    assert.equal(v.left.find(x => x.id === p.id).why, 'kitchen');
    assert.ok(!v.items.includes(p.name.slice(0, 12)), p.name);
  }
});
t('nothing built on this path: fronts, displays, DJ booth, a chuppah frame, the ark and partitions are not drawn (pergolas and a gazebo are, 1.1)', () => {
  const built = SITE.filter(p => p.group === 'custom').concat(['שלד חופה במבוק (קונסטרוקציה)', 'ארון קודש ובימת תפילה', 'פרגוד/מחיצה עץ וואש'].map(byName));
  const v = V.plan(withSite(built), { guests: 60, imgOf });
  for (const p of built) assert.equal((v.left.find(x => x.id === p.id) || {}).why, 'built', p.name);
  assert.doesNotMatch(v.items, /מבנה|ארון קודש|מחיצה|קונסטרוקצי/);
  // Noam 1.1 ("ריהוט תדאג שהכל נכנס"): a pergola, chuppah poles and a gazebo stand where the guests are
  const stand = ['פרגולה מעץ', '4 מוטות במבוק לחופה', 'גזיבו פתיחה מהירה 3/3מ'].map(byName);
  const g = V.plan(withSite(stand), { guests: 60, imgOf });
  for (const p of stand) assert.notEqual((g.left.find(x => x.id === p.id) || {}).why, 'built', p.name);
  // decor and comfort that is not built is drawn: a mirror, a wine barrel, an umbrella, a heater
  const free = ['מראת זכוכית', 'חבית יין מעץ', 'שמשיה אינדונזית', 'פטריית חימום'].map(byName);
  const w = V.plan(withSite(free), { guests: 60, imgOf });
  assert.equal(w.left.length, 0);
  for (const p of free) assert.ok(w.items.includes(p.name.slice(0, 12)), p.name);
});
t('chairs only at the dining tables: a second chair model is not drawn on its own; stools, poufs and bar chairs are', () => {
  const chairs = SITE.filter(p => p.group === 'seating' && /כיס?א/.test(p.name)).slice(0, 6);
  const v = V.plan(withSite(chairs), { guests: 60, imgOf });
  for (const p of chairs) assert.equal((v.left.find(x => x.id === p.id) || {}).why, 'loose chair', p.name);
  // the dining chairs themselves are still the guests who sit, at their tables
  assert.equal(v.refs[1].id, 'ch-byron'); assert.equal(v.refs[1].qty, v.seated);
  const stools = SITE.filter(p => p.group === 'seating' && /הדום|שרפרף/.test(p.name)).slice(0, 2);
  const w = V.plan(withSite(stools), { guests: 60, imgOf });
  assert.equal(w.left.length, 0);
  assert.equal(V.plan(withSite([{ id: 'site-x', name: 'כיסא בר שחור', group: 'seating', site_id: 1 }]), { guests: 60, imgOf }).left.length, 0);
});
t('a site piece with no picture of its own yet is not drawn (the picture copies each piece from its photo)', () => {
  const p = SITE.find(x => x.group === 'lounge');
  const v = V.plan(withSite([p], null), { guests: 60, imgOf });
  assert.equal(v.left[0].why, 'no photo');
  assert.ok(!v.items.includes(p.name.slice(0, 16)));
});
t('a site id the catalog does not name is never written into the order text', () => {
  const o = base(); o.lines.push({ id: 'site-99999', group: 'decor', qty: 1, pictured: true, img: 'assets/products/site/99999.jpg' });
  const v = V.plan(o, { guests: 60, imgOf });
  assert.doesNotMatch(v.items, /site-/);
});
t('the whole site catalog, a few dozen pieces at a time: each piece is drawn or left out with a reason, the text stays in limits', () => {
  let drawn = 0, left = 0;
  for (let i = 0; i < SITE.length; i += 20) {
    const chunk = SITE.slice(i, i + 20), v = V.plan(withSite(chunk), { guests: 60, imgOf, tableware: true });
    const ids = new Set(v.refs.concat(v.noPhoto).map(r => r.id)), out = new Set(v.left.map(x => x.id));
    for (const p of chunk) {
      if (!ids.has(p.id) && !out.has(p.id) && /^מפ/.test(p.name) && /tablecloth/.test(v.refs[0].desc)) continue; // the tables' cloth
      assert.ok(ids.has(p.id) !== out.has(p.id), p.name); ids.has(p.id) ? drawn++ : left++;
    }
    assert.ok(v.refs.length <= 12 && v.items.length <= 690);
    assert.equal(v.refs[0].id, 'tb-oak'); // the dining tables keep the first photo whatever else is ordered
    assert.doesNotMatch(text(v), /יוונ|₪|price/);
  }
  assert.ok(drawn > left, `drawn ${drawn}, left ${left}`);
});
t('a textile piece from the site (a mat) is drawn as itself and never dresses the tables in a cloth', () => {
  const mat = byName('מחצלת טבעית');
  const v = V.plan(withSite([mat]), { guests: 60, imgOf });
  assert.ok(v.refs.some(r => r.id === mat.id));
  assert.doesNotMatch(v.refs[0].desc, /tablecloth/);
});
t('the full catalog (972): stages and dining armchairs are not drawn on the main list; sofas and lounge armchairs are (pergolas are in since 1.1)', () => {
  const off = ['במות', 'במות פודיום'].filter(s => SITE.some(p => p.name === s)).map(byName);
  const chairs = SITE.filter(p => p.group === 'seating' && /^כסא|\(כסא\)|\(כיסא\)/.test(p.name)).slice(0, 4);
  const v = V.plan(withSite(off.concat(chairs)), { guests: 60, imgOf });
  for (const p of off) assert.equal((v.left.find(x => x.id === p.id) || {}).why, 'built', p.name);
  for (const p of chairs) assert.equal((v.left.find(x => x.id === p.id) || {}).why, 'loose chair', p.name);
  const lounge = SITE.filter(p => p.group === 'lounge' && /^ספה|^כורס/.test(p.name)).slice(0, 3);
  const w = V.plan(withSite(lounge), { guests: 60, imgOf });
  assert.equal(w.left.length, 0);
  for (const p of lounge) assert.ok(w.refs.some(r => r.id === p.id), p.name);
});
t('a tablecloth from the site dresses the tables, as the engine\'s own cloth does', () => {
  const cloth = SITE.find(p => p.group === 'textile' && /^מפ/.test(p.name)) || assert.fail('no site tablecloth');
  const v = V.plan(withSite([cloth]), { guests: 60, imgOf, cloth: 'white' });
  assert.match(v.refs[0].desc, /tablecloth/);
  assert.ok(!v.refs.some(r => r.id === cloth.id));
});
t('a table or chair model from the site ("דגם אחר"): the picture still seats the guests at the app\'s similar table and chair', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), cat = fs.readFileSync(path.join(root, 'ui', 'catalog.js'), 'utf8');
  const m = cat.match(/vizList=function\(\)\{[\s\S]*?\}\};\n/); assert.ok(m, 'vizList in ui/catalog.js');
  assert.match(html, /vizList=\(\)=>engOut\(\)/, 'index.html keeps an inert vizList until ui/catalog.js loads (speed budget)');
  assert.match(html, /async function vizBodyEngine\(job\)\{\n  const eo=\(\(\)=>\{try\{return vizList\(\)\}/, 'the picture uses its own list');
  const inp = { guests: 60, event: ev, table: 'tb-oak', chair: 'ch-byron', off: ['tb-oak', 'ch-byron', 'fan'], want: [], site: [] };
  const vizList = new Function('ENG_OK', 'engineIn', 'modelOff', 'siteOut', 'CaesarEngine', 'modelOn', 'S', m[0] + 'return vizList;')(true, () => JSON.parse(JSON.stringify(inp)), () => ['tb-oak', 'ch-byron'], (o) => o, E, () => '', { pick: { table: 'tb-oak' } })();
  const v = V.plan(vizList, { guests: 60 });
  assert.ok(v.dining, 'a seated dinner, not a standing event');
  assert.equal(v.refs[0].id, 'tb-oak'); assert.equal(v.refs[1].id, 'ch-byron'); assert.equal(v.refs[1].qty, 60);
  assert.ok(!vizList.lines.some((l) => l.id === 'fan'), 'a piece the customer took out stays out');
  // the customer's list itself (no modelOff put back) is what the screen and the rep read: there the site model replaces the app's pieces
  const list = E.compute(inp);
  assert.ok(!list.lines.some((l) => l.id === 'tb-oak'));
});
t('a mixed list (our pieces, a site table model, site add-ons): the picture asks for the counts, seats and cloths of the customer\'s list', () => {
  const src = fs.readFileSync(path.join(root, 'ui', 'catalog.js'), 'utf8').match(/vizList=function\(\)\{[\s\S]*?\}\};\n/)[0];
  const tb = byName('שולחן עגול לבן'); // seats 4 on the site; as a model it counts tables at 8 a table here, like a long site table
  const pt = 8, add = SITE.filter(p => p.group === 'decor').slice(0, 2);
  const inp = { guests: 60, event: ev, table: 'tb-oak', chair: 'ch-byron', cloth: true, off: ['tb-oak', 'ch-byron'], want: ['sofa'], site: add.map(p => ({ id: p.id, q: 1 })) };
  // what ui/catalog.js siteOut does with a table model (24.12): the site table line first (not pictured), tables and per_table by
  // its seats, the cloths follow it (clothFor), and each picked site add-on as the customer's own line, not pictured
  const siteOut = (o) => { const q = Math.ceil(o.seated / pt);
    return { ...o, tables: q, per_table: pt, lines: [{ id: tb.id, name: tb.name, qty: q, group: 'tables', rule: 'per_table.site', pictured: false }]
      .concat(o.lines.map((l) => (l.id === 'tablecloth' && l.rule === 'cloth' ? { ...l, qty: q } : l)))
      .concat(add.map((p) => ({ id: p.id, name: p.name, qty: 1, group: p.group, rule: null, pictured: false, price_ils: 120 }))) }; };
  const o = new Function('ENG_OK', 'engineIn', 'modelOff', 'siteOut', 'CaesarEngine', 'modelOn', 'S', src + 'return vizList;')(true, () => JSON.parse(JSON.stringify(inp)), () => ['tb-oak', 'ch-byron'], siteOut, E, (k) => (k === 'tbs' ? tb.id : ''), { pick: { table: 'tb-oak' } })();
  const v = V.plan(o, { guests: 60, imgOf, cloth: 'white' });
  assert.equal(v.tables, Math.ceil(60 / pt), 'as many tables as the list');
  assert.equal(v.refs[0].qty, v.tables); assert.equal(v.seated, 60);
  assert.equal(v.at.reduce((a, b) => a + b, 0), 60, 'every seated guest has a chair at a table');
  assert.ok(Math.max(...v.at) <= pt, 'never more at a table than the site table seats');
  assert.match(v.refs[0].desc, /tablecloth/);
  assert.equal(o.lines.find((l) => l.id === 'tablecloth').qty, v.tables, 'one cloth per table, as in the list');
  assert.match(v.items, new RegExp(`Exactly ${v.tables} dining tables and 60 dining chairs`));
  assert.ok(v.refs.some((r) => r.id === 'sofa'), 'our own add-on is drawn');
  for (const p of add.concat(tb)) assert.ok(!v.refs.some((r) => r.id === p.id) && !v.items.includes(p.name.slice(0, 10)), 'a site line that is not pictured stays out: ' + p.name);
  assert.doesNotMatch(text(v), /יוונ|₪|price/);
});
t('the 360 view stays hidden', () => {
  assert.match(fs.readFileSync(path.join(root, 'index.html'), 'utf8'), /const PANO_ON=false;/);
});
console.log(n + ' tests passed');
