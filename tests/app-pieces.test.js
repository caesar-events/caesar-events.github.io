// Run: node tests/app-pieces.test.js   (no dependencies, a few seconds)
// Release 17 (spec's proposal, coordinator's yes 29.12): Caesar's staff change the app's own 78 pieces through the overlay's app
// section: a new name and photo for any of them, and a take-down for the 43 no rule needs. The counts never change: the engine
// counts with the repo's rules; only names and photos come from the staff. This test proves it with a before/after comparison of
// every line over a wide sweep of events, with an empty overlay and with one that renames and re-photographs every piece.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const R = path.join(__dirname, '..'), C = require(path.join(R, 'engine', 'catalog-source.js'));
const RULES = require(path.join(R, 'engine', 'rules.json')), CAT = require(path.join(R, 'engine', 'catalog.json'));
const G = C.guard(RULES, CAT), IDS = Object.keys(CAT.items);
const PIC = 'catalog/img/0a1b2c3d-1111-4222-8333-444455556666.jpg';
let n = 0; const t = (m, f) => { f(); n++; console.log('ok ' + m); };
const fresh = () => { delete require.cache[require.resolve(path.join(R, 'engine', 'engine.js'))]; return require(path.join(R, 'engine', 'engine.js')); };

t('the loader: a name and a photo for any app piece, a take-down only for one no rule needs, nothing else', () => {
  const free = IDS.find(id => !G[id]), ruled = IDS.find(id => G[id]);
  const r = C.mergeApp(CAT.items, { [free]: { name: '  שם חדש  ', hide: true }, [ruled]: { name: 'אחר', img: PIC, hide: true }, nope: { name: 'x' },
    [IDS[2]]: { img: 'https://evil.example/x.jpg' }, [IDS[3]]: { price: 5, name: 'y' }, [IDS[4]]: { name: '' } }, G);
  assert.deepEqual(r.app[free], { name: 'שם חדש', hide: true });
  assert.deepEqual(r.app[ruled], { name: 'אחר', img: PIC }, 'a piece a rule needs keeps its place');
  assert.deepEqual(r.hide, [free]);
  assert.equal(r.items[ruled].img, C.src(PIC)); assert.equal(r.items[ruled].name, 'אחר');
  assert.deepEqual(r.skipped.map(s => s.why).sort(), ['name', 'picture', 'price', 'protected', 'unknown']);
  assert.notEqual(CAT.items[ruled].name, 'אחר', 'the repo catalog itself is never changed');
  assert.equal(IDS.length - Object.keys(G).length, 43, '43 pieces can be taken down');
});
t('merge() carries the app section only where the caller gives the list, and the api serves it cleaned', () => {
  const site = JSON.parse(fs.readFileSync(path.join(R, 'engine', 'site-catalog.json'), 'utf8')).items;
  const ov = { v: 4, app: { [IDS[0]]: { name: 'כיסא חדש', bad: 1 } } };
  assert.equal(C.merge(site, ov).overlay.app, undefined);
  const m = C.merge(site, ov, { app: CAT.items, appGuard: G });
  assert.deepEqual(m.overlay.app, { [IDS[0]]: { name: 'כיסא חדש' } }); assert.equal(m.app[IDS[0]].name, 'כיסא חדש');
  assert.equal(m.items.length, site.length, 'the site pieces are as before');
});

// the sweep: every kind, sizes, seasons, settings, food, seating, layouts, tables, chairs, extras on and off
const KINDS = Object.keys(RULES.kind_profile), TB = IDS.filter(i => CAT.items[i].group === 'tables'), CH = IDS.filter(i => CAT.items[i].group === 'seating');
const EX = ['sofa', 'bar', 'hibar', 'umb', 'heater', 'counter', 'bed', 'pouf'].filter(i => CAT.items[i]);
const inputs = [];
for (const kind of KINDS) for (const guests of [8, 31, 60, 140, 400]) for (const season of ['summer', 'winter', 'mid', '']) for (const setting of ['in', 'out']) {
  const k = inputs.length;
  inputs.push({ guests, event: { kind, season, setting, food: ['served', 'buffet', 'light', 'none'][k % 4], seating: ['', 'mixed', 'standing', 'full'][k % 4], time: ['noon', 'evening'][k % 2], layout: ['rows', 'long', 'bar'][k % 3] },
    table: TB[k % TB.length], chair: CH[k % CH.length], want: EX.filter((_, j) => (k >> j) & 1), off: k % 5 ? [] : ['bin'], cloth: k % 3 === 0, date: k % 7 ? undefined : '2027-04-12' });
}
const counts = o => JSON.stringify({ lines: o.lines.map(l => [l.id, l.qty, l.group, l.rule, l.origin, l.optional]), removed: o.removed.map(r => [r.id, r.reason]), offers: o.offers.map(x => [x.id, x.qty]),
  tables: o.tables, chairs: o.chairs, seated: o.seated, alt: o.alt });
const run = cat => { const E = fresh(); E.use(RULES, cat); return inputs.map(i => E.compute(JSON.parse(JSON.stringify(i)))); };
const before = run(CAT);
t(`an empty overlay gives the same lists, line for line, over ${inputs.length} events`, () => {
  const a = C.mergeApp(CAT.items, {}, G).items, after = run({ items: a });
  for (let i = 0; i < inputs.length; i++) assert.equal(JSON.stringify(after[i]), JSON.stringify(before[i]), 'event ' + i);
});
t(`an overlay that renames and re-photographs all 78 pieces changes names and photos only, over ${inputs.length} events`, () => {
  const app = Object.fromEntries(IDS.map(id => [id, { name: 'שם של הצוות ' + id, img: PIC }]));
  const m = C.mergeApp(CAT.items, app, G); assert.equal(Object.keys(m.app).length, 78); assert.deepEqual(m.skipped, []);
  const after = run({ items: m.items });
  let names = 0;
  for (let i = 0; i < inputs.length; i++) {
    assert.equal(counts(after[i]), counts(before[i]), 'event ' + i);
    for (const l of after[i].lines) if (CAT.items[l.id]) { assert.equal(l.name, 'שם של הצוות ' + l.id); assert.equal(l.img, C.src(PIC)); names++; }
  }
  assert.ok(names > inputs.length * 5, 'the new names reach the lines');
});
t('a taken-down piece the customer had picked leaves their picks, and every other count is the rules\' (the server\'s dropHidden)', () => {
  const api = fs.readFileSync(path.join(R, 'supabase', 'functions', 'api', 'index.ts'), 'utf8');
  assert.ok(/checkLines\(ENGINE, dropHidden\(cleanInput\(o\.engine_input, guests, date\), cat\.appHide(?:, dropped)?\), asked\)/.test(api));
  assert.ok(/for \(const k of \["want", "mine", "asked", "off"\]\)/.test(api) && /for \(const k of \["table", "chair"\]\) if \(typeof out\[k\] === "string" && h\.has\(out\[k\] as string\)\) \{ note\(out\[k\] as string, DEF\[k\]\); delete out\[k\]; \}/.test(api));
  const E = fresh(); E.use(RULES, CAT);
  const inp = { guests: 60, event: { kind: 'wedding', season: 'summer', setting: 'out', food: 'buffet' }, want: ['counter', 'bed'], mine: ['counter', 'bed'], chair: 'ch-zigi' };
  const a = E.compute(inp), b = E.compute({ ...inp, want: ['bed'], mine: ['bed'], chair: undefined });
  assert.ok(a.lines.some(l => l.id === 'counter') && !b.lines.some(l => l.id === 'counter'));
  const rest = o => o.lines.filter(l => l.id !== 'counter' && l.group !== 'seating').map(l => [l.id, l.qty]);
  assert.deepEqual(rest(a), rest(b), 'the rest of the list is the same');
});
t('the page: appApply renames, re-photographs and takes down through the same loader, and the engine input drops a taken-down piece', () => {
  const H = fs.readFileSync(path.join(R, 'index.html'), 'utf8');
  const grab = re => { const m = re.exec(H); assert.ok(m, String(re)); return m[0]; };
  const code = [grab(/^const src=[^\n]*/m), grab(/^let APP_OV=null;const APP_GONE=new Set\(\),APP_SWAP=\[\];[\s\S]*?^const appDrop=[^\n]*/m)].join('\n');
  const E = fresh(); E.use(RULES, CAT);
  const P = Object.fromEntries(IDS.map(id => [id, { n: CAT.items[id].name, s: 'x', q: id + '-q', f: id + '-f' }]));
  const g = { CaesarCatalog: C, CaesarEngine: E }, S = { pick: { chair: 'ch-zigi', table: 'tb-oak' } };
  const CHAIRS = ['ch-byron', 'ch-zigi'], TABLES = ['tb-oak'], EXTRAS = ['counter', 'bed'], ADDS = ['counter', 'bed', 'cloth'];
  const out = new Function('window', 'P', 'S', 'CHAIRS', 'TABLES', 'EXTRAS', 'ADDS', code + ';APP_OV={"ch-zigi":{"hide":true},"counter":{"hide":true,"name":"קאונטר"},"tb-oak":{"name":"שולחן אלון","img":"' + PIC + '","hide":true}};appApply();return {src,appDrop,APP_GONE,APP_SWAP}')(g, P, S, CHAIRS, TABLES, EXTRAS, ADDS);
  assert.deepEqual([...out.APP_GONE].sort(), ['ch-zigi', 'counter'], 'tb-oak is the default table: renamed, never taken down');
  assert.deepEqual([CHAIRS, EXTRAS, ADDS], [['ch-byron'], ['bed'], ['bed', 'cloth']]);
  assert.equal(S.pick.chair, 'ch-byron', 'a taken-down chair goes back to the first one');
  assert.deepEqual(out.APP_SWAP, [{ kind: 'chair', was: 'ch-zigi', was_name: CAT.items['ch-zigi'].name, now: 'ch-byron' }], 'for UX\'s one line');
  assert.equal(P['tb-oak'].n, 'שולחן אלון'); assert.equal(out.src(P['tb-oak'].q + '-cwhite', 'far'), C.src(PIC), 'one photo for every view and colour');
  assert.equal(out.src('oak'), 'assets/products/f-oak-sun.webp');
  assert.equal(E.catalog['tb-oak'].name, 'שולחן אלון', 'the engine names the line the same way');
  assert.deepEqual(out.appDrop({ want: ['counter', 'bed'], mine: ['counter'], hand_qty: { counter: 3, bed: 1 } }), { want: ['bed'], mine: [], hand_qty: { bed: 1 } });
  assert.ok(/function engineIn\(\)\{return appDrop\(engineIn0\(\)\)\}/.test(H));
  assert.ok(/if\(ov&&ov\.app&&typeof appApply==='function'\)\{APP_OV=ov\.app;appApply\(\)\}/.test(fs.readFileSync(path.join(R, 'ui', 'catalog.js'), 'utf8')));
});
console.log(n + ' app-pieces tests passed');
