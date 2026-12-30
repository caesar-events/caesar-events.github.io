// Run: node tests/site-catalog.test.js
// The equipment list from caesarevents.com (engine/site-catalog.json, built by tools/site-catalog.mjs from engine/site/*.tsv):
// up to date with its source files, about 600 products, each once, in one of the app's groups, every product the app already
// has from the site found in it, and no price anywhere (Noam 22.12: no prices, period).
const assert = require('assert'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const root = path.join(__dirname, '..');
const site = JSON.parse(fs.readFileSync(path.join(root, 'engine/site-catalog.json'), 'utf8'));
const app = JSON.parse(fs.readFileSync(path.join(root, 'engine/catalog.json'), 'utf8')).items;
let n = 0; const t = (name, f) => { f(); n++; };

t('the file is built from engine/site/*.tsv and is up to date', () => {
  execFileSync(process.execPath, [path.join(root, 'tools/site-catalog.mjs'), '--check'], { stdio: 'pipe' });
});
t('all of the site (Noam 22.12), each piece listed once', () => {
  assert.equal(site.count, site.items.length);
  assert.ok(site.items.length >= 940 && site.items.length <= 1000, 'products: ' + site.items.length); // all of the site (Noam 22.12, "הכל"): 1,070 listings, 972 pieces
  const ids = site.items.map((i) => i.id); assert.equal(new Set(ids).size, ids.length, 'a product listed twice');
  const sids = site.items.map((i) => i.site_id); assert.equal(new Set(sids).size, sids.length, 'a site id listed twice');
});
t('every product has a Hebrew name, a site category and one of the known groups', () => {
  const GROUPS = new Set(['seating', 'bar', 'tables', 'lounge', 'buffet', 'service', 'custom', 'comfort', 'decor', 'textile', 'tableware', 'kitchen']);
  for (const i of site.items) {
    assert.ok(/^site-\d+$/.test(i.id) && Number.isInteger(i.site_id), 'id: ' + JSON.stringify(i));
    assert.ok(i.name && /[א-ת]|[A-Za-z]{3}/.test(i.name) && i.name === i.name.trim() && !/\s{2}|&#|\\u/.test(i.name), 'name: ' + JSON.stringify(i));
    assert.ok(GROUPS.has(i.group), 'group: ' + JSON.stringify(i));
    assert.ok(i.site_category, 'site category: ' + JSON.stringify(i));
  }
  for (const g of ['seating', 'bar', 'tables', 'buffet', 'tableware']) assert.ok(site.items.filter((i) => i.group === g).length >= 25, g + ' looks short');
});
t('every product the app already has from the site is found in the list', () => {
  const found = new Set(site.items.flatMap((i) => i.app_ids || []));
  const missing = Object.values(app).filter((a) => a.source_url && !found.has(a.id)).map((a) => a.id);
  assert.deepEqual(missing, [], 'app products not matched to the site list');
  for (const i of site.items) for (const id of i.app_ids || []) assert.ok(app[id], 'unknown app id ' + id);
});
t('no price: no price field and no shekel amount or price word anywhere in the file', () => {
  const keys = new Set(); JSON.parse(JSON.stringify(site), (k, v) => { if (k) keys.add(k); return v; });
  const bad = [...keys].filter((k) => /price|_ils|cost|amount|total|vat/i.test(k)); assert.deepEqual(bad, []);
  const text = fs.readFileSync(path.join(root, 'engine/site-catalog.json'), 'utf8') + fs.readdirSync(path.join(root, 'engine/site')).map((f) => fs.readFileSync(path.join(root, 'engine/site', f), 'utf8')).join('\n');
  const m = text.match(/.{0,30}(?:₪|ש["״]ח|מחיר|\bprices?\b|\bNIS\b).{0,20}/i); assert.ok(!m, 'a price: ' + (m && m[0]));
});
t('every product has its main picture on the site, by media id', () => {
  const none = site.items.filter((i) => !Number.isInteger(i.site_media_id) || i.site_media_id <= 0).map((i) => i.id);
  assert.deepEqual(none, [], 'products with no picture id');
  assert.equal(site.items.find((i) => i.site_id === 1779).site_media_id, 1877); // שולחן עץ אובלי מתקפל
});
t('a size the name gives is kept, the product page beats it, and a bar table is told from an iron one', () => {
  const by = (id) => site.items.find((i) => i.site_id === id);
  assert.equal(by(685).size, '200/80 ס״מ, גובה 75–110 לבחירה'); // from its page (engine/site/sizes.tsv)
  assert.equal(by(685).seats, '10');
  assert.equal(by(1254).size, 'קוטר 75 ס״מ, גובה 75 או 110'); // a bar table, from its page
  assert.equal(by(1287).size, 'קוטר 120 ס״מ, גובה 75');
  assert.equal(by(1748).seats, '32-36');
  assert.equal(by(6565).size, '43/45/125 ס״מ'); // a bar chair, from its page
  assert.equal(by(650).size, 'גובה 75–110 ס״מ, מתכוונן');
  assert.equal(by(1494).size, 'רוחב 46, עומק 43, גובה מושב 44, גובה 85 ס״מ'); // a chair, from its page
  assert.equal(by(1474).size, undefined); // the page says only 'see the picture'
  assert.equal(by(2315).size, 'גובה 46, קוטר 30 ס״מ'); // the teak stool; the site lists it again as 2294 (kids' seats), 2236 and 4938
  assert.ok(by(2315).also_site_ids.includes(2294));
  assert.equal(by(710).group, 'tables'); // שולחן פרובנס מברזל: "בר" inside מברזל is not a bar
  assert.equal(by(1796).group, 'bar');   // שולחן בר אביב שחור
});
t('every table from the two table categories has its size from the page, in centimetres, and seats look like people', () => {
  const tables = site.items.filter((i) => /פלטה|מפוארים/.test(i.site_category) && i.site_id !== 1474);
  assert.ok(tables.length >= 40, 'tables: ' + tables.length);
  for (const i of tables) assert.ok(/ס״מ/.test(i.size || ''), 'size of ' + i.id + ': ' + i.size);
  for (const i of site.items.filter((x) => x.seats)) assert.ok(/^\d{1,2}(?:-\d{1,2})?$/.test(i.seats), 'seats of ' + i.id + ': ' + i.seats);
});
t('a piece the app already has shows once: the preview and the launch-day rows leave its site row out', () => {
  const preview = fs.readFileSync(path.join(root, 'tools/preview/states.html'), 'utf8');
  assert.ok(/!\(i\.app_ids&&i\.app_ids\.length\)/.test(preview), 'the preview skips site pieces with app_ids');
  const sql = execFileSync(process.execPath, [path.join(root, 'tools/site-catalog.mjs'), '--sql'], { encoding: 'utf8' });
  for (const i of site.items.filter((x) => x.app_ids)) assert.ok(!sql.includes("'" + i.id + "'"), i.id + ' is in the app already and must not be a second row');
  // (26.12) Noam's rule (21.12): the back office rows say "לבן" in place of "יווני", as the screens and mails do
  assert.ok(!/יוונ/.test(sql), 'no "יווני" in the products rows'); assert.ok(sql.includes("'שולחן עגול לבן'"), 'site-655 reads לבן');
  const umb = site.items.find((x) => x.site_id === 8642); assert.deepStrictEqual(umb.app_ids, ['umb'], 'the fringed cream parasol is the app\'s umb');
  // matched by hand (engine/site/same-as.tsv): the site sells them under another name
  for (const [sid, app] of [[4791, 'tb-x'], [4888, 'tb-knight'], [848, 'tb-round'], [1776, 'ch-napwal'], [8296, 'ch-napblk'], [8215, 'ch-rio'], [1609, 'coffee']]) {
    assert.ok((site.items.find((x) => x.site_id === sid).app_ids || []).includes(app), sid + ' is the app\'s ' + app);
  }
});

t('the rest of the site (23.12): sofas, low seating, decor, stages, each piece once', () => {
  const by = new Map(site.items.flatMap((i) => [[i.site_id, i], ...(i.also_site_ids || []).map((a) => [a, i])])); // a twin finds its piece
  const all = new Set(site.items.flatMap((i) => [i.site_id, ...(i.also_site_ids || [])]));
  assert.equal(all.size, 1070, 'every site listing is here, as a piece or as its twin');
  for (const g of ['lounge', 'decor']) assert.ok(site.items.filter((i) => i.group === g).length >= 150, g + ' looks short');
  assert.ok(site.items.filter((i) => i.group === 'custom').length >= 20, 'custom looks short');
  assert.equal(by.get(1512).name, 'כיסא קאמילו'); assert.ok(!site.items.some((i) => i.site_id === 4323) && by.get(4323) === by.get(1512), 'a piece the site lists twice shows once');
  assert.equal(by.get(4716).name, by.get(4717).name, 'two sizes under one name stay two pieces');
  assert.equal(by.get(2205).group, 'lounge'); assert.equal(by.get(3455).group, 'custom'); assert.equal(by.get(1742).group, 'decor');
  assert.equal(by.get(3507).group, 'tableware'); assert.equal(by.get(3770).group, 'bar'); assert.equal(by.get(618).group, 'comfort');
  assert.equal(by.get(3244).group, 'service'); assert.equal(by.get(937).group, 'lounge'); assert.equal(by.get(3444).group, 'textile'); assert.equal(by.get(1077).group, 'bar'); assert.equal(by.get(1072).group, 'tables');
  for (const i of site.items) assert.ok(!/(?:גדול|גדולה)(?:קטן|קטנה|בינוני|ביינוני)/.test(i.name), 'run-together sizes split: ' + i.name);
});
t('how many sit at each site table (23.12): the CEO first, then the page, then the size; (30.12) Noam\'s 10 a table on top', () => {
  const by = (id) => site.items.find((i) => i.site_id === id);
  const R = require('../engine/rules.json');
  let SC = {}; try { SC = require('../tools/site-catalog.mjs'); } catch (e) { /* an older node without require of ES modules: the seatsOf part is skipped */ }
  assert.equal(R.per_table_all, 10); // "הכלל אצבע החדש זה 10 בשולחן תמיד" (Noam, 30.12)
  for (const id of [4791, 850, 5533, 2208]) assert.deepEqual([by(id).per_table, by(id).per_table_from], [10, 'rules'], 'a model seats 10: ' + id); // tb-x, tb-louis-120, page 10-12, 240/120, 150/150
  assert.equal(by(1287).per_table, undefined, 'the Louis 120 is no model (rules no_model, 30.12)');
  assert.equal(by(710).per_table, undefined, 'a 75 cm round top is no dining model');
  for (const id of [1492, 1474, 1111, 1477]) assert.equal(by(id).per_table, undefined, 'not for eating at: ' + id);
  assert.equal(by(1077).with_chairs, true);
  for (const i of site.items) if (i.per_table && i.group === 'tables') assert.equal(i.per_table, 10, i.id);
  for (const i of site.items) if (i.per_table) assert.ok(Number.isInteger(i.per_table) && i.per_table >= 2 && i.per_table <= 36, i.id);
  assert.ok(site.items.filter((i) => i.per_table && i.group === 'tables').length >= 20);
  // the order before the rule still works: seatsOf without per_table_all
  const { seatsOf } = SC;
  if (seatsOf) {
    const old = Object.assign({}, R, { per_table_all: undefined, per_table: Object.assign({}, R.per_table, { 'tb-x': 12 }) });
    assert.deepEqual(seatsOf({ group: 'tables', name: 'שולחן', size: 'קוטר 75 ס״מ' }, old), { per_table: 4, per_table_from: 'size' });
    assert.deepEqual(seatsOf({ group: 'tables', name: 'שולחן', size: 'קוטר 75 ס״מ' }, R), {});
    assert.deepEqual(seatsOf({ group: 'tables', name: 'שולחן', seats: '10-12' }, R), { per_table: 10, per_table_from: 'rules' });
    assert.deepEqual(seatsOf({ group: 'bar', name: 'שולחן בר', size: 'קוטר 60 ס״מ' }, R), { per_table: 4, per_table_from: 'size' });
  }
});
t('which site pieces can be "another model" (23.12, the screen\'s rule, UX #708)', () => {
  const m = site.items.filter((i) => i.model);
  assert.equal(m.filter((i) => i.group === 'seating' && !i.app_ids).length, 76); // the screen's 76 chair models; the app's own are not listed again
  for (const i of m) assert.ok(i.group === 'tables' ? i.per_table > 0 && i.per_table <= 40 && !i.with_chairs : /כיסא גובה רגיל/.test(i.site_category) && !/^(?:הדום|שרפרף|פוף)/.test(i.name), i.id);
  assert.ok(!site.items.find((i) => i.site_id === 2315).model, 'a teak stool is an add-on');
  assert.ok(site.items.find((i) => i.site_id === 1512).model, 'a dining chair is a model');
  // (24.12, quality pass) rings of segments, snakes and modular tables, and a table only at bar height, get no count: no model
  for (const id of [1747, 1748, 1749, 1208, 1115, 1143]) { const i = site.items.find((x) => x.site_id === id); assert.ok(!i.model && !i.per_table, 'no count for ' + id); }
});
t('a few odd names read cleanly on a list row (25.12, UX), the site\'s own words kept as site_name', () => {
  const fixed = { 6785: 'דלפק טרוונטין', 1566: 'דלפק אלון אמורפי', 3028: 'מפות ומפיות סאטן', 3025: 'שטיח מרוקאי או בדואי' };
  for (const [id, name] of Object.entries(fixed)) { const i = site.items.find((x) => x.site_id === +id); assert.equal(i.name, name); assert.ok(i.site_name && i.site_name !== i.name, 'site_name kept for ' + id); }
  for (const i of site.items) { const tidyW = (n) => String(n).replace(/(^|[\s(])כסא(?=$|[\s)])/g, '$1כיסא').replace(/(^|\s)([\u05D0-\u05EA]{2,})\s+\2(?=$|\s)/g, '$1$2').replace(/ס"מ/g, 'ס״מ').replace(/ל DJ \(די\.ג'יי\.\)/, 'ל־DJ').replace(/יווני(?:ת|ים|ות)?(?![א-ת])/g, (m) => ({ 'יווני': 'לבן', 'יוונית': 'לבנה', 'יווניים': 'לבנים', 'יווניות': 'לבנות' })[m]); const byHand = i.site_name && tidyW(i.site_name) !== i.name; /* a name cleaned by hand (NAME_FIX), not only tidied (26.12) */ assert.ok(!/Counter|\//.test(byHand ? i.name : ''), 'a cleaned name has no slash or English: ' + i.id); if (!i.site_name) assert.ok(!('site_name' in i)); }
});
t('"לבן", never "יווני", in every name the catalog and the api copy hold (Noam 21.12; 26.12 closing round)', () => {
  for (const i of site.items) { assert.ok(!/יוונ/.test(i.name), 'name says יווני: ' + i.id); if (/יוונ/.test(i.site_name || '')) assert.ok(/לב[נן]/.test(i.name), 'white word in ' + i.id); }
  assert.ok(!/יוונ/.test(fs.readFileSync(path.join(root, 'supabase/functions/api/engine/site.json'), 'utf8')), 'the api copy says יווני');
});
console.log(`ok ${n} site catalog checks`);
