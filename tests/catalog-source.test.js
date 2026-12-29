// (29.12) One catalog loader for the app, the server and the tools (engine/catalog-source.js). Today there is no overlay, so the
// app, the server's site.json and the mails must read exactly what they read before. With an overlay (the back office, later),
// a bad entry is refused, a protected piece can't be hidden, and a broken or slow overlay gives the base alone. The page and the
// server merge the same way.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const R = path.join(__dirname, '..'), C = require(path.join(R, 'engine', 'catalog-source.js'));
const site = JSON.parse(fs.readFileSync(path.join(R, 'engine', 'site-catalog.json'), 'utf8')), base = site.items;
let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok ' + name); };
(async () => {
  await t('today: no overlay, the same pieces in the same order, and site.json is the loader\'s slim copy', () => {
    const r = C.merge(base, null);
    assert.equal(r.items.length, base.length); assert.ok(r.items.every((x, i) => x === base[i])); assert.equal(r.v, 0); assert.deepEqual(r.skipped, []);
    assert.equal(JSON.stringify(C.slim(base)) + '\n', fs.readFileSync(path.join(R, 'supabase/functions/api/engine/site.json'), 'utf8'));
    assert.equal(fs.readFileSync(path.join(R, 'engine/catalog-source.js'), 'utf8'), fs.readFileSync(path.join(R, 'supabase/functions/api/engine/catalog-source.js'), 'utf8'), 'the api copy is the same file (tools/sync-engine.sh)');
  });
  await t('every one of today\'s pieces passes the check', () => {
    const bad = base.filter(i => C.check(i)); assert.deepEqual(bad.map(i => i.id + ':' + C.check(i)), []);
  });
  const pic = 'https://kizbawgcjjyhyvwvudgg.supabase.co/storage/v1/object/public/products/catalog/c-1a2b3c4d.webp';
  const good = { id: 'c-1a2b3c4d', name: 'שולחן אבירים חדש', group: 'tables', img: pic, model: true, per_table: 10, app_ids: ['tb-knight'] };
  await t('a bad new piece is refused: name, group, picture, seats for a table model, id, price', () => {
    assert.equal(C.check(good, { fresh: true }), '');
    assert.equal(C.check({ ...good, name: '  ' }, { fresh: true }), 'name');
    assert.equal(C.check({ ...good, group: 'chairs' }, { fresh: true }), 'group');
    assert.equal(C.check({ ...good, img: '' }, { fresh: true }), 'picture');
    assert.equal(C.check({ ...good, img: 'https://evil.example/x.jpg' }, { fresh: true }), 'picture');
    assert.equal(C.check({ ...good, per_table: 0 }, { fresh: true }), 'seats');
    assert.equal(C.check({ ...good, per_table: undefined }, { fresh: true }), 'seats');
    assert.equal(C.check({ ...good, id: 'site-99999' }, { fresh: true }), 'id', 'a staff piece never takes a site id');
    assert.equal(C.check({ ...good, price_ils: 0 }, { fresh: true }), 'price');
    assert.equal(C.check({ ...good, group: 'decor', model: false, per_table: undefined }, { fresh: true }), '', 'an add-on needs no seats');
  });
  const ch = base.find(i => i.group === 'seating' && i.model), tb = base.find(i => i.group === 'tables');
  await t('an overlay: hide, change and add, each checked; a protected piece stays', () => {
    const r = C.merge(base, { v: 3, hide: [ch.id, tb.id, 'nope'], edit: { [tb.id]: { name: 'שם חדש', price: 5 }, 'site-0': { name: 'x' } }, add: [good, { ...good, id: 'c-ffffffff', name: '' }, good] }, { protect: [tb.id] });
    assert.equal(r.v, 3);
    assert.ok(!r.items.some(i => i.id === ch.id), 'hidden'); assert.ok(r.items.some(i => i.id === tb.id), 'protected stays');
    assert.equal(r.items.find(i => i.id === tb.id).name, 'שם חדש', 'the name changes'); assert.ok(!('price' in r.items.find(i => i.id === tb.id)), 'a price never comes in');
    assert.equal(r.items.filter(i => i.id === good.id).length, 1, 'added once'); assert.equal(r.items.length, base.length - 1 + 1);
    assert.deepEqual(r.skipped.map(s => s.why).sort(), ['id', 'id', 'name', 'protected', 'unknown']);
    assert.ok(base.find(i => i.id === tb.id).name !== 'שם חדש', 'the base itself is never changed');
  });
  await t('a broken, slow or failing overlay gives the base alone', async () => {
    for (const o of ['{', 7, [], 'x']) assert.equal(C.merge(base, o).items.length, base.length);
    assert.equal((await C.load(base, () => { throw new Error('down'); })).items.length, base.length);
    assert.equal((await C.load(base, () => Promise.reject(new Error('down')))).items.length, base.length);
    assert.equal((await C.load(base, () => new Promise(() => {}), { ms: 30 })).items.length, base.length, 'a read that never ends');
    const r = await C.load(base, async () => ({ v: 2, hide: [ch.id] })); assert.equal(r.items.length, base.length - 1); assert.equal(r.v, 2);
  });
  await t('the page and the server merge the same way', () => {
    const o = { v: 1, hide: [ch.id], edit: { [tb.id]: { name: 'שם חדש' } }, add: [good] };
    assert.equal(JSON.stringify(C.slim(C.merge(base, o).items)), JSON.stringify(C.slim(C.merge(C.unslim(C.slim(base)), o).items)));
  });
  await t('one id test: today\'s site ids and a staff id pass; anything else does not', () => {
    for (const id of base.map(i => i.id)) assert.ok(C.isId(id), id);
    assert.ok(C.isId('c-0a1b2c3d')); for (const id of ['tb-oak', 'site-', 'c-xyz', 'site-1234567', 'SITE-1', '']) assert.ok(!C.isId(id), id);
    const L = fs.readFileSync(path.join(R, 'supabase/functions/api/lines.ts'), 'utf8');
    assert.ok(L.includes('const SITE_ID = /^(?:site-\\d{1,6}|c-[0-9a-f]{8})$/;'), 'lines.ts takes the same ids');
  });
  await t('wired in: the page loads the loader before ui/catalog.js, siteFill and the api read through it', () => {
    const H = fs.readFileSync(path.join(R, 'index.html'), 'utf8'), U = fs.readFileSync(path.join(R, 'ui/catalog.js'), 'utf8'), A = fs.readFileSync(path.join(R, 'supabase/functions/api/index.ts'), 'utf8');
    assert.ok(/add\('engine\/catalog-source\.js',\(\)=>add\('ui\/catalog\.js',ok\)\)/.test(H));
    assert.ok(U.includes('CC.merge(it0,ov).items') && U.includes('CC.isId(i.id)'));
    assert.ok(A.includes('import { liveCatalog } from "./catalog-live.ts";') && A.includes('const catalogNow = async') && A.includes('catalog_v: catalogV || undefined'));
  });
  await t('guard: the app pieces a rule counts, each with a plain reason, and only real pieces', () => {
    const rules = require(path.join(R, 'engine', 'rules.json')), cat = require(path.join(R, 'engine', 'catalog.json')), g = C.guard(rules, cat);
    assert.equal(g[rules.defaults.table], 'שולחן ברירת המחדל'); assert.equal(g[rules.defaults.chair], 'כיסא ברירת המחדל');
    assert.equal(g[rules.bar_by_style['לבן']], 'ברירת המחדל לבר בסגנון לבן');
    for (const id of ['heater', 'bin', 'reception', 'tablecloth', 'sofam']) assert.ok(g[id], id);
    assert.ok(Object.keys(g).every(id => id in cat.items), 'every id is a piece'); assert.ok(!('buffet' in g), 'a ratio\'s key is a rule, not a piece');
    assert.ok(!g['ch-zigi'], 'a chair no rule names can be taken down');
    assert.ok(Object.values(g).every(w => /[\u0590-\u05FF]/.test(w)), 'reasons in Hebrew');
  });
  await t('a piece the staff add (c-…) is a site piece on every page check, like site-N (chat 29.12)', () => {
    const files = ['index.html', 'ui/catalog.js', 'spec/spec.js', 'viz/viz.js', 'supabase/functions/api/deliver.ts'].map(f => fs.readFileSync(path.join(R, f), 'utf8'));
    for (const [i, f] of files.entries()) assert.ok(!/\/\^site-\/\.test\(/.test(f), 'no site-only check left in file ' + i);
    const re = /^(?:site-|c-[0-9a-f]{8}$)/; assert.ok(re.test('c-0a1b2c3d') && re.test('site-12') && !re.test('ch-nap') && !re.test('counter'));
    assert.ok(files[1].includes("/^(?:site-\\d{1,6}|c-[0-9a-f]{8})$/.test(id)&&S.add[id]"), 'siteIn sends a staff piece to the server');
  });
  console.log(n + ' catalog-source tests passed');
})().catch(e => { console.error(e); process.exit(1); });
