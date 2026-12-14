// The catalog is whole and every part of the app names real products (engine team, Dec 11 2026): node tests/catalog.test.js
// 1. Each product in engine/catalog.json has an id, a Hebrew name, a group the engine and the spec know, a picture
//    (a file in this repo, or Caesar's own site), and a quantity unit the spec can read.
// 2. No two products share an id or a name.
// 3. Every product id that the engine rules, the engine, the customer page, the chat, the 3D view, the spec and the
//    server name is in the catalog, and the customer page shows the same name as the catalog (the spec and the rep's
//    email take the catalog's).
// 4. Every product is used: named by one of those, or a row of the back-office catalog SQL (supabase/sql), which the
//    staff switch on in admin.html. That SQL matches the catalog (name, group, picture, page, size).
// Pictures on caesarevents.com are not fetched here (no network in tests); see known-issues.md.
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const t = (name, f) => { f(); n++; };

const raw = read('engine/catalog.json'), CAT = JSON.parse(raw).items, IDS = Object.keys(CAT);
const RULES = JSON.parse(read('engine/rules.json'));
const GROUPS = ['tables', 'seating', 'lounge', 'bar', 'buffet', 'comfort', 'service', 'textile', 'tableware'];
const UNITS = ['זוגות']; // no unit = "יחידות" (spec.js qtyText, contract.md)
const ID = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const SITE = 'https://caesarevents.com/';

t('every product has an id, a Hebrew name, a known group and a unit', () => {
  for (const [k, v] of Object.entries(CAT)) {
    assert.strictEqual(v.id, k, k + ': id must equal its key');
    assert.ok(ID.test(k), k + ': id must be lower-case words joined by -');
    assert.ok(typeof v.name === 'string' && /[א-ת]/.test(v.name), k + ': needs a Hebrew name');
    assert.strictEqual(v.name, v.name.trim().replace(/\s{2,}/g, ' '), k + ': name has extra spaces');
    assert.ok(!/[A-Za-z]{2,}/.test(v.name), k + ': name has English words: ' + v.name);
    assert.ok(!/\d\s*מ'/.test(v.name), k + ': write metres with a geresh (מ׳), as the customer page does: ' + v.name);
    assert.ok(GROUPS.includes(v.group), k + ': group "' + v.group + '" is not one the engine and the spec know');
    assert.ok(v.unit === undefined || UNITS.includes(v.unit), k + ': unit "' + v.unit + '" is not one the spec reads');
    assert.strictEqual(/^זוג /.test(v.name), v.unit === 'זוגות', k + ': a pair ("זוג ...") is counted in pairs (unit זוגות), and only a pair');
    assert.strictEqual(typeof v.in_app, 'boolean', k + ': in_app'); assert.strictEqual(typeof v.pictured, 'boolean', k + ': pictured');
    for (const d of ['width_m', 'depth_m', 'height_m', 'diameter_m']) if (d in v) assert.ok(v[d] > 0 && v[d] < 10, k + ': ' + d + ' ' + v[d]);
    if (v.kind) assert.strictEqual(v.kind, { tables: 'table', seating: 'chair' }[v.group], k + ': kind ' + v.kind + ' does not fit group ' + v.group);
  }
});

t('every product has a picture: a file in this repo, or Caesar\'s own site', () => {
  for (const v of Object.values(CAT)) {
    assert.ok(typeof v.img === 'string' && v.img, v.id + ': no picture');
    if (/^https?:/.test(v.img)) {
      assert.ok(v.img.startsWith(SITE + 'wp-content/uploads/'), v.id + ': a picture from outside Caesar\'s site: ' + v.img);
      assert.ok(!v.in_app, v.id + ': a product on the customer page needs its picture in this repo');
    } else assert.ok(fs.existsSync(path.join(ROOT, v.img)), v.id + ': picture file missing: ' + v.img);
    if (v.source_url) assert.ok(v.source_url.startsWith(SITE + 'product/'), v.id + ': product page outside Caesar\'s site: ' + v.source_url);
  }
});

t('no two products share an id or a name', () => {
  const itemsRaw = raw.split('\n "screen_names": {')[0]; // only the items block: screen_names reuses the ids on purpose
  const keys = [...itemsRaw.matchAll(/^\s+"([^"]+)": \{\s*$/gm)].map((m) => m[1]).filter((k) => k !== 'items'); // JSON.parse keeps only the last of a repeated key
  assert.strictEqual(keys.length, IDS.length, 'catalog.json lists ' + keys.length + ' products but parses to ' + IDS.length + ': a repeated id');
  const seen = {};
  for (const v of Object.values(CAT)) { assert.ok(!seen[v.name], v.id + ' and ' + seen[v.name] + ' share the name ' + v.name); seen[v.name] = v.id; }
});

// Every place that names a product id.
const ruleRefs = () => {
  const r = RULES, out = [];
  const keys = (o) => Object.keys(o || {}).filter((k) => !k.startsWith('_'));
  out.push(r.defaults.table, r.defaults.chair, r.bar_table.table, r.bar_table.stool, ...keys(r.per_table), ...r.cloth_needed, ...r.cloth_included);
  out.push(...keys(r.lounge_corner.items), ...keys(r.lounge_corner.swap), ...Object.values(r.lounge_corner.swap || {}).flat(), ...keys(r.lounge_low.items));
  out.push(...keys(r.ratios).filter((k) => !['buffet', 'bar'].includes(k)), ...Object.values(r.buffet_by_style), ...Object.values(r.bar_by_style));
  out.push(...keys(r.tableware), ...keys(r.tableware_light), ...keys(r.tableware_none));
  for (const k of keys(r.kits)) out.push(...keys(r.kits[k].items));
  return out.map((id) => ['rules.json', id]);
};
const list = (src, name) => { const m = src.match(new RegExp('\\b' + name + '=\\[([^\\]]*)\\]')); assert.ok(m, 'index.html: no ' + name + ' list'); return [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]); };
const NOT_PRODUCTS = ['cloth', 'dish', 'crew']; // the customer page's own add-ons: the engine turns them into tablecloth and tableware lines
const index = read('index.html');
const pageRefs = () => {
  const styles = [...index.matchAll(/chair:'([^']+)',table:'([^']+)'/g)].flatMap((m) => [m[1], m[2]]);
  return [...list(index, 'CHAIRS'), ...list(index, 'TABLES'), ...list(index, 'EXTRAS'), ...list(index, 'ADDS'), ...styles]
    .filter((id) => !NOT_PRODUCTS.includes(id)).map((id) => ['index.html', id]);
};
// Product ids are quoted words that start like one ("tb-", "ch-", "buffet-"...): any such word in the app's code must be a product.
const PREFIX = /^(tb|ch|bar|barstool|bartable|buffet|fan|heater|bin|cup|tablecloth|counter)-[a-z0-9-]+$/;
const CODE = ['engine/engine.js', 'chat/chat.js', 'chat/questions.js', 'chat/words.js', 'viz/viz.js', 'viz/seatplan.js', 'spec/spec.js', 'spec/order-send.js', 'index.html',
  'supabase/functions/api/index.ts', 'supabase/functions/api/lines.ts', 'supabase/functions/api/deliver.ts', 'supabase/functions/advise/index.ts', 'supabase/functions/visualize/index.ts'];
const codeRefs = () => {
  const out = [];
  for (const f of CODE) {
    const s = read(f);
    for (const m of s.matchAll(/["'`]([a-z][a-z0-9-]*)["'`]/g)) if (PREFIX.test(m[1])) out.push([f, m[1]]);
    if (f === 'engine/engine.js') for (const m of s.matchAll(/\badd\('([^']+)'/g)) out.push([f, m[1]]);
  }
  // the classes and folders that look like ids but are not products
  return out.filter(([, id]) => !/^(bar-|ch-|tb-)(on|off|row|wrap|box|list|grid|label|title|btn|note)$/.test(id));
};

t('every product id the app names is in the catalog', () => {
  for (const [f, id] of [...ruleRefs(), ...pageRefs(), ...codeRefs()]) assert.ok(CAT[id], f + ' names "' + id + '", which is not in engine/catalog.json');
});

t('the customer page shows each product under the catalog\'s name', () => {
  // the spec, the saved page and the rep's email take the catalog's name, so the two must read the same
  for (const m of index.matchAll(/^\s*'?([a-z][a-z0-9-]*)'?:\{n:'([^']*)'/gm)) if (CAT[m[1]]) assert.strictEqual(CAT[m[1]].name, m[2], m[1] + ': index.html says "' + m[2] + '", the catalog "' + CAT[m[1]].name + '"');
});

const sql = read('supabase/sql/2026-12-11-catalog.sql');
const ROW = /^\('([^']+)','([a-z]+)','((?:[^']|'')*)',(\d+),([^,]+),([^,]+),([^,]+),'([^']*)','([^']*)',(true|false),\d+\)/gm;
const sqlRows = [...sql.matchAll(ROW)];
const KIND = { table: ['tables'], chair: ['seating'], extra: ['bar', 'buffet', 'comfort', 'service', 'lounge'], addon: ['textile', 'tableware'] };

t('the back-office catalog SQL matches the catalog', () => {
  assert.strictEqual(sqlRows.length, (sql.match(/^\('/gm) || []).length, 'a row of the catalog SQL is not in the expected shape');
  const num = (s) => (s.trim() === 'null' ? null : +s);
  for (const [, id, kind, name, , w, d, h, img, src, active] of sqlRows) {
    const v = CAT[id];
    assert.ok(v, 'supabase/sql: ' + id + ' is not in engine/catalog.json');
    assert.strictEqual(name.replace(/''/g, "'"), v.name, id + ': the SQL name differs from the catalog');
    assert.ok(KIND[kind] && KIND[kind].includes(v.group), id + ': SQL kind ' + kind + ' does not fit group ' + v.group);
    assert.strictEqual(img, v.img, id + ': picture'); assert.strictEqual(src, v.source_url || '', id + ': product page');
    assert.strictEqual(num(w), v.width_m ?? v.diameter_m ?? null, id + ': width'); assert.strictEqual(num(h), v.height_m ?? null, id + ': height');
    assert.strictEqual(num(d), v.depth_m ?? v.diameter_m ?? null, id + ': depth');
    assert.strictEqual(active, 'false', id + ': new rows go in switched off');
  }
});

t('every product is used by the app or by the back office', () => {
  const used = new Set([...ruleRefs(), ...pageRefs(), ...codeRefs()].map(([, id]) => id));
  for (const s of CODE.map(read)) for (const id of IDS) if (new RegExp('["\'`]' + id + '["\'`]').test(s)) used.add(id);
  for (const r of sqlRows) used.add(r[1]);
  const unused = IDS.filter((id) => !used.has(id));
  assert.deepStrictEqual(unused, [], 'no part of the app names these, and they are not in the back-office SQL: ' + unused.join(', '));
});

console.log(`ok catalog whole, ${IDS.length} products (${n} checks)`);
