// 32 sample events, 10 to 500 guests, every event type and style, kids, indoor and outdoor, small places: the quantity
// engine's list is checked against the CEO's questionnaire answers (brief "ceo", 11.12.2026), written out here on their own.
// No AI, no network, no cost. Run: node tests/engine-samples.test.js
// For the CEO walkthrough table: node tests/engine-samples.test.js --md   (prints Markdown; kept in caesar/engine-sample-results.md)
//
// The expected numbers below are computed from the CEO's answers, NOT from rules.json, so a wrong number in rules.json
// or a counting bug in the engine both fail here. Where we chose a number ourselves (an assumption, or a number Noam
// set from the CEO's own kits), the line says so. When the CEO changes an answer, change CEO below together with rules.json.
'use strict';
const path = require('path'), assert = require('assert');
const E = require(path.join(__dirname, '..', 'engine', 'engine.js'));
// (29.12) these checks pin the CEO's seat share, which now only sizes the bar tables and lounge corners on top of a seat for
// every guest (rules seat_all, Noam). They run with seat_all off; tests/seat-all.test.js checks the rule that is on.
E.use(require('./ceo-rules.js')(require('../engine/rules.json'), { seat_all: false }), require('../engine/catalog.json'));

const up = x => Math.ceil(x - 1e-9);
const CEO = {
  spare: 5,                                   // b_spare: about 5%
  perTable: { 'tb-oak': 10, 'tb-knight': 10, 'tb-x': 12, 'tb-round': 8, 'tb-louis-160': 8, 'tb-louis-120': 6 }, // b_seats (round 1.6 "8-10": the lower, as in his 30-guest kit)
  perTableOval: 10,                           // b_seats says "אין" for the oval: b_pertable default 10
  seatPct: { full: 100, mitzvah: 95, company: 70, reception: 70, home: 70 }, // b_seatpct; company 70 from his c_places and kit 4 (his b_seatpct row says 80; Noam's call 11.12)
  // which event type uses which seating row is OUR assumption (he gave rows by kind of seating, not by event type)
  profile: { holiday: 'full', wedding: 'full', mitzvah: 'mitzvah', company: 'company', birthday: 'company', enlist: 'company', bachelorette: 'company', toast: 'reception', mimouna: 'reception', family: 'home', brit: 'home', henna: 'home', other: 'home' },
  smallAllSit: 30,                            // his kits for 20 and 30 guests seat everyone
  altMin: 5,                                  // ours: fewer than 5 left away from the tables just sit too
  buffetPer: 10,                              // k_ratio row 0: 1 per 10
  barPer: 20,                                 // row 1: 1 per 20; none at a family meal (his home kits have no bar)
  binPer: 5,                                  // row 2 says 1 per 10 next to each buffet; with the bins around the event in his kits it is 1 per 5 (Noam, 11.12); d_binwhat: one next to every buffet and bar
  barTablePer: 10, stoolsPer: 2.5, stoolsWithTable: 2, // rows 4 and 5; the Milano table comes with 2 stools
  cornerPer: 20,                              // row 6: 1 per 20, for the guests away from the tables; c_corner: sofa, 2 armchairs, side table
  umbPer: 5, heatPer: 5, fanPer: 5,           // rows 7 and 8; s_nocombo: no heaters in summer, no fans in winter, no umbrellas in the evening
  ware: { plate: 3, fork: 2, knife: 1, cup: 2, napkin: 1 }, // row 10 + d_dishset (first, main and dessert plate)
  wareLight: { plate: 1, fork: 1, cup: 2, napkin: 1 },       // ours: light refreshments get a small set
  wareNone: { cup: 2, napkin: 1 },                          // ours: a toast with no food gets cups and napkins only
  maxGuests: 100,                             // z_notes: events up to 100 guests; bigger goes to the rep
};
const BUFFET = { 'יווני': 'buffet-greek', 'בוהו': 'buffet-rustic-market', 'כפרי': 'buffet-rustic-market', 'לבן': 'buffet-classic-white', 'קלאסי': 'buffet-classic-white', 'עסקי': 'buffet-classic-white', 'מודרני': 'buffet-wash-white', '': 'buffet-wash-white' };
const BAR = { 'יווני': 'bar-greek', 'בוהו': 'bar', 'כפרי': 'bar', 'לבן': 'bar-white', 'קלאסי': 'bar-white', 'עסקי': 'bar-white', 'מודרני': 'bar-white', '': 'bar' }; // d_bufwhat / d_barwhat: by the event's style
const LOW = ['mitzvah', 'birthday', 'holiday', 'brit'];   // ours: poufs instead of sofas at a family party

// What the CEO's answers say for one event, worked out without the engine.
function expected(c) {
  const g = c.guests, ev = c.event, table = c.table || 'tb-oak', layout = ev.layout || 'rows';
  let pct = CEO.seatPct[CEO.profile[ev.kind] || 'home'];
  if (ev.seating === 'standing') pct = CEO.seatPct.reception;
  if (ev.seating === 'mixed') pct = CEO.seatPct.reception;
  if (ev.seating === 'full' || (ev.food === 'served' && !ev.seating)) pct = 100;       // his 50-guest meal kit: a served meal seats everyone
  const allSit = n => n <= CEO.smallAllSit && pct < 100 && layout !== 'bar' && !['standing', 'mixed'].includes(ev.seating);
  const raw = n => { if (layout === 'bar') return 0; const s = allSit(n) ? n : up(n * pct / 100); return n - s > 0 && n - s < CEO.altMin ? n : s; };
  let seated = raw(g);
  // ours (13.12): one more guest never takes chairs away, so seat at least the most seated at any smaller size
  if (layout !== 'bar' && pct < 100) for (let n = 1; n < g; n++) seated = Math.max(seated, raw(n));
  const alt = g - seated, per = CEO.perTable[table] || CEO.perTableOval;
  const x = {};
  const put = (id, n) => { if (n > 0) x[id] = (x[id] || 0) + n; };
  put(table, seated ? up(seated / per) : 0);
  put(c.chair || 'ch-byron', seated ? up(seated * (1 + CEO.spare / 100)) : 0);
  if (layout === 'bar') { const n = up(g / CEO.barTablePer); put('hibar', n); put('barstool-cross', up(g / CEO.stoolsPer) - n * CEO.stoolsWithTable); }
  else if (alt > 0) {
    // a few left standing get bar tables, not a lounge; ours (13.12): a new corner only from 10 left over past the last full one
    const corners = alt < CEO.altMin ? 0 : Math.max(1, Math.floor(alt / CEO.cornerPer) + (alt % CEO.cornerPer >= 10 ? 1 : 0));
    if (LOW.includes(ev.kind)) { put('pouf', 2 * corners); put('coffee', corners); } else { put('sofam', corners); put('arm', corners); put('coffee', corners); }
    const n = up(alt / CEO.barTablePer); put('hibar', n); put('barstool-cross', up(n * CEO.barTablePer / CEO.stoolsPer) - n * CEO.stoolsWithTable);
  }
  const style = Object.keys(BUFFET).find(k => k && (ev.style || '').includes(k)) || '';
  const buffets = ev.food === 'buffet' ? up(g / CEO.buffetPer) : ev.food === 'light' ? 1 : 0;
  put(BUFFET[style], buffets);
  const bars = ev.food !== 'none' && ev.kind !== 'family' ? up(g / CEO.barPer) : 0;
  put(BAR[style], bars);
  put('reception', 1);
  put('bin', Math.max(up(g / CEO.binPer), buffets + bars));
  const outside = ['outdoor', 'both'].includes(ev.setting);
  if (outside && ['morning', 'day', ''].includes(ev.time || '') && ev.season !== 'winter') put('umb', up(g / CEO.umbPer));
  if (outside && ev.season === 'winter') put('heater', up(g / CEO.heatPer));
  if (ev.season === 'summer') put('fan', up(g / CEO.fanPer));
  if (seated && table === 'tb-oval') put('tablecloth', up(seated / per));
  const diners = up(g * (1 + CEO.spare / 100));
  const ware = ev.food === 'none' ? CEO.wareNone : ev.food === 'light' ? CEO.wareLight : CEO.ware;
  for (const [w, n] of Object.entries(ware)) put(w === 'cup' && c.kids ? 'cup-soft' : w, diners * n);
  return { seated, alt, over: g > CEO.maxGuests, lines: x };
}

// name, guests, event, and the choices on screen (table, chair); kids = the event text names a child's age
const CASES = [
  ['ברית בבית, 10 אורחים', 10, { kind: 'brit', setting: 'indoor', season: 'winter', time: 'morning', food: 'light', style: 'לבן' }],
  ['הרמת כוסית במשרד, 12 אורחים, בלי אוכל', 12, { kind: 'toast', setting: 'indoor', season: 'mid', time: 'evening', food: 'none', style: 'עסקי' }],
  ['ארוחה משפחתית בחצר, 16 אורחים, שולחן ארוך', 16, { kind: 'family', setting: 'outdoor', season: 'summer', time: 'evening', food: 'served', style: 'כפרי', layout: 'long' }, { table: 'tb-knight' }],
  ['בת מצווה, 20 אורחים (החבילה של המנכ"ל)', 20, { kind: 'mitzvah', setting: 'outdoor', season: 'summer', time: 'day', food: 'buffet', style: 'בוהו' }, { chair: 'ch-nap' }],
  ['יום הולדת 8, 24 ילדים', 24, { kind: 'birthday', kind_text: 'יום הולדת 8', setting: 'outdoor', season: 'mid', time: 'day', food: 'buffet', style: 'בוהו' }, { kids: true }],
  ['מסיבת רווקות, 25 אורחות, מקום קטן', 25, { kind: 'bachelorette', setting: 'indoor', season: 'summer', time: 'evening', food: 'light', style: 'מודרני' }, { small: true }],
  ['אירוח בחצר, 30 אורחים (החבילה של המנכ"ל)', 30, { kind: 'family', setting: 'outdoor', season: 'summer', time: 'day', food: 'buffet', style: 'כפרי' }, { table: 'tb-louis-160' }],
  ['חינה, 30 אורחים, רובם עומדים', 30, { kind: 'henna', setting: 'both', season: 'mid', time: 'evening', food: 'buffet', style: 'יווני', seating: 'standing' }],
  ['ברית, 35 אורחים, שולחנות עגולים עם מפה', 35, { kind: 'brit', setting: 'outdoor', season: 'mid', time: 'morning', food: 'buffet', style: 'לבן' }, { table: 'tb-round' }],
  ['מסיבת גיוס, 40 אורחים', 40, { kind: 'enlist', setting: 'outdoor', season: 'summer', time: 'evening', food: 'buffet', style: 'כפרי' }],
  ['מימונה, 40 אורחים', 40, { kind: 'mimouna', setting: 'outdoor', season: 'mid', time: 'evening', food: 'buffet', style: 'קלאסי' }],
  ['חנוכה בבית, 45 אורחים', 45, { kind: 'holiday', setting: 'indoor', season: 'winter', time: 'evening', food: 'served', style: 'קלאסי' }],
  ['קבלת פנים, 45 אורחים, רובם עומדים', 45, { kind: 'company', setting: 'indoor', season: 'mid', time: 'evening', food: 'light', style: 'עסקי', seating: 'standing' }],
  ['ארוחה מוגשת, 50 אורחים (החבילה של המנכ"ל)', 50, { kind: 'family', setting: 'indoor', season: 'mid', time: 'evening', food: 'served', style: 'קלאסי' }],
  ['יום הולדת 40, 50 אורחים', 50, { kind: 'birthday', kind_text: 'יום הולדת 40', setting: 'outdoor', season: 'winter', time: 'evening', food: 'buffet', style: 'מודרני' }],
  ['בר מצווה בחוץ, 55 אורחים', 55, { kind: 'mitzvah', setting: 'outdoor', season: 'mid', time: 'day', food: 'buffet', style: 'יווני' }],
  ['אירוע חברה, 60 אורחים, שולחנות בר בלבד', 60, { kind: 'company', setting: 'indoor', season: 'mid', time: 'evening', food: 'light', style: 'עסקי', layout: 'bar' }],
  ['חתונה קטנה בחוץ, 60 אורחים, שולחן אובלי', 60, { kind: 'wedding', setting: 'outdoor', season: 'summer', time: 'evening', food: 'buffet', style: 'בוהו' }, { table: 'tb-oval' }],
  ['פסח בחצר, 64 אורחים', 64, { kind: 'holiday', setting: 'outdoor', season: 'mid', time: 'day', food: 'served', style: 'כפרי' }, { table: 'tb-x' }],
  ['אירוע משפחתי, 70 אורחים, חלק יושבים וחלק עומדים', 70, { kind: 'other', setting: 'both', season: 'summer', time: 'day', food: 'buffet', style: 'לבן', seating: 'mixed' }],
  ['בת מצווה בערב, 75 אורחים', 75, { kind: 'mitzvah', setting: 'outdoor', season: 'winter', time: 'evening', food: 'buffet', style: 'לבן' }],
  ['יום הולדת 6, 80 ילדים', 80, { kind: 'birthday', kind_text: 'יום הולדת 6 לנועה', setting: 'outdoor', season: 'summer', time: 'morning', food: 'light', style: 'בוהו' }, { kids: true }],
  ['חתונה בחצר, 90 אורחים', 90, { kind: 'wedding', setting: 'outdoor', season: 'mid', time: 'evening', food: 'served', style: 'קלאסי' }, { table: 'tb-louis-120' }],
  ['ארוחה משפחתית, 95 אורחים, בלי עונה ומקום', 95, { kind: 'family', food: 'buffet' }],
  ['אירוע חברה, 100 אורחים (החבילה של המנכ"ל)', 100, { kind: 'company', setting: 'indoor', season: 'mid', time: 'evening', food: 'buffet', style: 'עסקי' }],
  ['הרמת כוסית בחוץ, 100 אורחים', 100, { kind: 'toast', setting: 'outdoor', season: 'summer', time: 'evening', food: 'light', style: 'מודרני' }],
  ['חתונה, 120 אורחים (מעל 100: לנציג)', 120, { kind: 'wedding', setting: 'indoor', season: 'mid', time: 'evening', food: 'served', style: 'לבן' }],
  ['בר מצווה, 150 אורחים (לנציג)', 150, { kind: 'mitzvah', setting: 'outdoor', season: 'summer', time: 'evening', food: 'buffet', style: 'כפרי' }],
  ['כנס חברה, 200 אורחים (לנציג)', 200, { kind: 'company', setting: 'indoor', season: 'winter', time: 'morning', food: 'light', style: 'עסקי' }],
  ['חתונה בחוץ, 250 אורחים (לנציג)', 250, { kind: 'wedding', setting: 'outdoor', season: 'winter', time: 'evening', food: 'buffet', style: 'יווני' }],
  ['מימונה גדולה, 350 אורחים (לנציג)', 350, { kind: 'mimouna', setting: 'outdoor', season: 'mid', time: 'evening', food: 'buffet', style: 'קלאסי' }],
  ['פסטיבל משפחות, 500 אורחים (לנציג)', 500, { kind: 'family', setting: 'outdoor', season: 'summer', time: 'day', food: 'buffet', style: 'כפרי' }],
].map(([name, guests, event, o = {}]) => ({ name, guests, event, ...o }));

const kinds = new Set(CASES.map(c => c.event.kind)), styles = new Set(CASES.map(c => c.event.style).filter(Boolean));
assert.equal(kinds.size, Object.keys(CEO.profile).length, 'every event type is in a sample');
assert.equal(styles.size, Object.keys(BUFFET).length - 1, 'every style is in a sample');

const results = [];
for (const c of CASES) {
  // a small place: the extras the customer turned on have no floor in the photo, so the site leaves them out of `want`
  // (index.html engineIn); what the engine itself counts for the guests stays in the list
  const input = { guests: c.guests, event: c.event, table: c.table, chair: c.chair, want: c.small ? [] : undefined };
  const o = E.compute(input), x = expected(c);
  const got = Object.fromEntries(o.lines.map(l => [l.id, l.qty]));
  const tag = `"${c.name}"`;
  assert.equal(o.seated, x.seated, `${tag}: seated`);
  assert.equal(o.alt, x.alt, `${tag}: away from the tables`);
  assert.equal(o.over_max, x.over, `${tag}: over ${CEO.maxGuests}`);
  if (x.over) assert.ok(o.assumptions.some(a => a.includes(String(CEO.maxGuests)) && a.includes('נציג')), `${tag}: says the rep takes it`);
  assert.deepEqual(got, x.lines, `${tag}: the list`);
  for (const l of o.lines) assert.ok(Number.isInteger(l.qty) && l.qty > 0 && l.name && l.reason, `${tag}: line ${l.id}`);
  results.push({ c, o, got });
}

// the CEO's own kits, item by item (his questionnaire, section k, "kit"): the engine lands on his numbers or adds the 5% spare chairs
const kit = (name) => results.find(r => r.c.name.startsWith(name)).got;
const m20 = kit('בת מצווה, 20'), h30 = kit('אירוח בחצר, 30'), s50 = kit('ארוחה מוגשת, 50'), c100 = results.find(r => r.c.guests === 100 && r.c.event.kind === 'company').o;
assert.deepEqual([m20['tb-oak'], m20['ch-nap'], m20['buffet-rustic-market'], m20.bar, m20.bin, m20.umb, m20.fan], [2, 21, 2, 1, 4, 4, 4], 'kit for 20: 2 tables, 20 chairs (+1 spare), 2 rustic buffets, 1 bar, 4 bins, 4 umbrellas, 4 fans');
assert.deepEqual([h30['tb-louis-160'], h30['ch-byron'], h30['buffet-rustic-market'], h30.bin, h30.umb, h30.fan, h30.bar], [4, 32, 3, 6, 6, 6, undefined], 'kit for 30: 4 round tables, 30 chairs (+2), 3 buffets, 6 bins, 6 umbrellas, 6 fans, no bar');
assert.deepEqual([s50['tb-oak'], s50.plate / 3], [5, 53], 'kit for 50: 5 tables, 50 sets (+3 spare)');
assert.deepEqual([c100.seated, c100.alt], [70, 30], 'kit for 100: 70% at tables, 30% on sofas and bar tables');

if (process.argv.includes('--md')) {
  const C = require('../engine/catalog.json').items;
  const name = id => (C[id] && C[id].name) || id;
  const KIND = { brit: 'ברית', toast: 'הרמת כוסית', family: 'משפחתי', mitzvah: 'בר/בת מצווה', birthday: 'יום הולדת', bachelorette: 'רווקות', henna: 'חינה', enlist: 'גיוס', mimouna: 'מימונה', holiday: 'חג', company: 'חברה', wedding: 'חתונה', other: 'אחר' };
  const pick = (got, re) => Object.entries(got).filter(([id]) => re.test(id)).map(([id, n]) => `${n} ${name(id)}`).join(', ') || '-';
  console.log('| # | אירוע | אורחים | ליד שולחנות | שולחנות וכיסאות | פינות ושולחנות בר | מזנונים וברים | פחים | נוחות | כלים לסועד |');
  console.log('|---|---|---|---|---|---|---|---|---|---|');
  results.forEach(({ c, o, got }, i) => {
    const t = pick(got, /^(tb-|ch-)/), lounge = pick(got, /^(sofam|arm|pouf|coffee|hibar|barstool)/), food = pick(got, /^(buffet|bar)(-|$)/);
    const comfort = pick(got, /^(umb|heater|fan|tablecloth)$/), ware = o.tableware_set === 'none' ? `${got.cup} כוסות, ${got.napkin} מפיות` : `${got.plate} צלחות, ${got['cup-soft'] ? got['cup-soft'] + ' כוסות לשתייה קלה' : got.cup + ' כוסות'}`;
    console.log(`| ${i + 1} | ${c.name} | ${c.guests}${o.over_max ? ' (לנציג)' : ''} | ${o.seated} | ${t} | ${lounge} | ${food} | ${got.bin} | ${comfort} | ${ware} |`);
  });
} else console.log('engine samples: ' + results.length + ' events match the CEO\'s answers');
