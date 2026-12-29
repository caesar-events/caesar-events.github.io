// Run: node tests/viz-order-text.test.js   (no dependencies, no network, no paid calls)
// The picture request against the spec's item list (keeper 26.12): five kinds of event (wedding, bar mitzvah, memorial, company,
// a small home meal) x every table x rows, one long table and a light standing event x 10-100 guests x the cloth colours x
// sets of extras, with seasons, food and table settings. Every pictured line of the spec is in the request with its count,
// or listed as left out with its reason; nothing else is; the order text keeps every piece and the table setting (a big order
// used to lose its last pieces to the 690-character cut); the cloth has the customer's colour, a round table says ROUND, one
// long table joins the tables, round tables never join, and a standing event draws no dining tables. A round table (it comes with
// its own cloth) says the customer's cloth colour, and fans, heaters, bins and umbrellas by the dozen are counted out loud when there is room.
// The words don't change with the chat's language: product names come from the catalog, the customer's note goes as written.
const path = require('path');
const R = path.join(__dirname, '..') + '/';
const E = require(R + 'engine/engine.js'), V = require(R + 'viz/viz.js');
// (29.12) these checks pin the CEO's seat share, which now only sizes the bar tables and lounge corners on top of a seat for
// every guest (rules seat_all, Noam). They run with seat_all off; tests/seat-all.test.js checks the rule that is on.
E.use(Object.assign({}, require(R + 'engine/rules.json'), { seat_all: false }), require(R + 'engine/catalog.json'));
const COL = { white: 'לבן', sand: 'חול', sage: 'ירוק מרווה', blue: 'כחול', pink: 'ורוד עתיק', black: 'שחור' };
// the model reads the colour in English (round 4, 26.12: "a לבן tablecloth" reached it)
const EN = { white: 'white', sand: 'sand beige', sage: 'sage green', blue: 'blue', pink: 'dusty pink', black: 'black' };
const kinds = [['wedding', ''], ['mitzvah', ''], ['other', 'אזכרה לאבא'], ['company', ''], ['family', 'ארוחה קטנה בבית']];
const tables = ['tb-oak', 'tb-x', 'tb-knight', 'tb-oval', 'tb-round'];
const wants = [[], ['sofa', 'bar', 'hibar', 'sofam', 'arm', 'coffee', 'umb', 'pouf'], ['bar', 'hibar', 'umb'], ['sofam', 'arm', 'coffee', 'pouf', 'counter']];
const bad = {}; let cases = 0;
const note = (k, s) => { (bad[k] = bad[k] || []).length < 4 && bad[k].push(s); bad[k].n = (bad[k].n || 0) + 1; };
for (const [kind, text] of kinds) for (const table of tables) for (const layout of ['', 'long', 'bar']) for (let g = 10; g <= 100; g += 9)
  for (const [ci, col] of Object.keys(COL).entries()) for (const [wi, want] of wants.entries()) {
    if ((ci + wi + g) % 3) continue; // a third of the colour x extras grid
    const round = table === 'tb-round';
    const ev = { kind, kind_text: text, layout: layout || 'rows', season: ['winter','summer','mid'][g % 3], setting: 'outdoor', food: g % 2 ? 'buffet' : 'served' };
    let o; try { o = E.compute({ guests: g, table, chair: 'ch-nap', event: ev, want, off: [], mine: want, asked: [] }); } catch (e) { note('engine throws', `${kind} ${table} ${layout} ${g}: ${e.message}`); continue; }
    cases++;
    const lines = o.lines.map(l => ({ ...l, name: l.name || l.id }));
    const p = V.plan({ ...o, lines }, { layout, cloth: COL[col], round, tableware: true, guests: g, imgOf: l => 'https://x/' + l.id + '.jpg', descOf: () => '' });
    const label = `${kind}${text ? '(' + text + ')' : ''} ${table} ${layout || 'rows'} ${g}g ${col} want=${want.length}`;
    const order = p.items.split('Order: ')[1] || '';
    if (p.items.length > 1600) note('items over 1600, the server cuts the rest (ITEMS_MAX)', label);
    const shown = [...p.refs, ...p.noPhoto];
    // every pictured line is in the request, or listed as left out with a reason
    const tableL = lines.find(l => /^per_table\./.test(l.rule || '')), chairL = lines.find(l => l.rule === 'spare_pct');
    for (const l of lines.filter(l => l.pictured && l.qty > 0)) {
      const r = shown.find(r => r.id === l.id), left = p.left.find(x => x.id === l.id);
      if (l === tableL || l === chairL) { if (p.dining && !r) note('dining piece missing', `${label}: ${l.id}`); continue; }
      if (l.rule === 'cloth' || (l.group === 'textile' && !/^site-/.test(l.id))) continue;
      if (!r && !left) note('spec line not in request', `${label}: ${l.id} ×${l.qty}`);
      if (r && r.qty !== l.qty) note('wrong count', `${label}: ${l.id} ${r.qty} vs ${l.qty}`);
    }
    for (const r of shown) if (!lines.some(l => l.id === r.id && l.pictured && l.qty > 0)) note('extra in request', `${label}: ${r.id}`);
    // every piece reaches the order text with its count
    if (!/(?:full table setting for|table setting ×)/.test(order)) note('table setting cut', label);
    { const ps = order.split('; '); if (ps.length !== shown.length + 1) note('piece cut from order text', `${label}: ${ps.length} pieces for ${shown.length}+1`);
      shown.forEach((r, k) => { const m = (ps[k] || '').match(/^(\d+) ?× ?(.*)$/); if (!m || +m[1] !== r.qty || !r.name.startsWith(m[2].trim())) note('order text piece', `${label}: ${r.id} [${ps[k]}]`); }); }
    // cloth colour and shape
    const clothL = lines.find(l => l.rule === 'cloth' && l.qty > 0);
    if (p.dining && clothL && !p.refs[0].desc.includes(EN[col] + ' tablecloth')) note('cloth colour missing', label);
    if (p.dining && round && !/ROUND/.test(p.refs[0].desc)) note('round shape missing', label);
    if (p.dining && round && !p.refs[0].desc.includes(`a ${EN[col]} floor-length tablecloth`)) note('round table cloth colour missing', label);
    if (p.dining && layout === 'long' && !round && !/ONE long banquet/.test(p.items)) note('long layout missing', label);
    if (p.dining && layout === 'long' && round && /ONE long banquet/.test(p.items)) note('round joined into long', label);
    if (layout === 'bar' && p.dining) note('bar layout draws dining', label);
  }
// the small pieces ordered by the dozen are counted out loud when there is room (24 bins came back as about 8, 26.12)
{ const o = E.compute({ guests: 120, date: '2027-01-15', event: { kind: 'wedding', setting: 'outdoor', time: 'evening', food: 'meal', layout: 'rows' }, table: 'tb-round', chair: 'ch-nap', off: [], want: [], mine: [], asked: [] });
  const p = V.plan(o, { imgOf: () => 'https://x/a.jpg', descOf: () => '', layout: 'rows', cloth: 'חול', round: true, tableware: true, guests: 120 });
  if (!/Count the small pieces too: all 24 patio heaters and all 24 bins/.test(p.items)) note('small pieces not counted', p.items);
  if (!p.refs[0].desc.includes('a sand beige floor-length tablecloth')) note('round table cloth colour missing', p.refs[0].desc); }
const keys = Object.keys(bad);
if (keys.length) { for (const k of keys) console.error(`FAIL ${k}: ${bad[k].n}\n  ` + bad[k].join('\n  ')); process.exit(1); }
if (cases < 6000) { console.error('FAIL only ' + cases + ' cases ran'); process.exit(1); }
console.log(`ok picture request matches the spec (${cases} cases)`);
