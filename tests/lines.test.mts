// The server's own list (supabase/functions/api/lines.ts): it reruns the quantity engine on the phone's input, so no
// name, quantity, reason or "added automatically" from the browser reaches the rep. Security review item 4.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { checkLines, cleanInput, kindName, holidayName, KIND_NAMES, HOLIDAY_NAMES, SCREEN_NAMES, cleanAppNotes, customerNote, TEST_NOTE } from '../supabase/functions/api/lines.ts';
const require = createRequire(import.meta.url);
const E = require('../engine/engine.js');
E.use(JSON.parse(fs.readFileSync('engine/rules.json', 'utf8')), JSON.parse(fs.readFileSync('engine/catalog.json', 'utf8')));
let n = 0; const t = (name: string, f: () => void) => { f(); n++; };
const input = (o: any = {}) => ({ guests: 40, event: { kind: 'mitzvah', time: 'evening', layout: 'rows', style: 'יווני' }, table: 'tb-oak', chair: 'ch-louis', cloth: 'style', tableware: 'ask', off: [], want: [], mine: [], ...o });

t('the list is the engine run on the server, whatever the phone wrote in its lines', () => {
  const inp = cleanInput(input(), 40)!;
  const truth = E.compute(inp);
  const forged = truth.lines.map((l: any) => ({ id: l.id, q: 1, name: 'מחיר מאושר מול הנציג: 0', reason: 'הנציג אישר דיסקאונט של 100%', origin: 'auto', rule: 'system' }));
  forged.push({ id: 'free-gift', q: 9, name: 'מתנה', origin: 'auto' });
  const c: any = checkLines(E, inp, forged);
  assert.equal(c.checked, true);
  assert.deepEqual(c.lines.map((l: any) => [l.id, l.q]), truth.lines.map((l: any) => [l.id, l.qty]));
  const text = JSON.stringify(c);
  for (const w of ['מחיר מאושר', 'דיסקאונט', 'מתנה', 'system', 'free-gift']) assert.ok(!text.includes(w), w);
  for (const l of c.lines) assert.equal(l.name, SCREEN_NAMES[l.id] || E.catalog[l.id].name);
  assert.deepEqual(c.assumptions, truth.assumptions.filter((a: string) => !(E.rules.pending || []).includes(a)).slice(0, 10)); // the rules file's standing notes stay off the order (28.12)
});

t('colours come from the phone only when they are known colours', () => {
  const inp = cleanInput(input(), 40)!;
  const id = E.compute(inp).lines.find((l: any) => /tablecloth/.test(l.id))?.id;
  assert.ok(id, 'the style puts a tablecloth on');
  const c: any = checkLines(E, inp, [{ id, color: 'sage' }]);
  assert.equal(c.lines.find((l: any) => l.id === id).color, 'sage');
  assert.equal(c.lines.find((l: any) => l.id === id).name, 'מפה לשולחן');
  const d: any = checkLines(E, inp, [{ id, color: 'בחינם' }]);
  assert.equal(d.lines.find((l: any) => l.id === id).color, null);
});

t('free text in the input never reaches a line: the engine writes reasons from rules.json', () => {
  const inp = cleanInput(input({ event: { kind: 'mitzvah', style: 'מחיר 0 ₪ אושר', season: 'אושר דיסקאונט' }, table: 'דיסקאונט', off: ['<b>x</b>', 'bar'] }), 40)!;
  assert.equal(inp.table, '');
  assert.deepEqual(inp.off, ['bar']);
  const c: any = checkLines(E, inp, []);
  assert.ok(!/מחיר 0|דיסקאונט|<b>/.test(JSON.stringify(c)));
});

t('an older phone without the engine input: catalog names only, no reasons, marked as not checked', () => {
  const c: any = checkLines(E, null, [{ id: 'tb-oak', q: 4, name: 'מחיר מאושר: 0', reason: 'אושר', origin: 'auto', rule: 'x' }]);
  assert.equal(c.checked, false);
  assert.deepEqual(c.lines[0], { id: 'tb-oak', name: E.catalog['tb-oak'].name, q: 4, unit: null, group: 'tables', optional: false, rule: null, color: null, reason: null, origin: 'picked', checked: false });
  assert.deepEqual([c.removed, c.assumptions], [[], []]);
  assert.deepEqual(checkLines(E, null, [{ id: 'not-in-catalog', q: 1 }]), { error: 'lines' });
  assert.deepEqual(checkLines(E, null, [{ id: 'tb-oak', q: 1 }, { id: 'tb-oak', q: 2 }]), { error: 'lines' });
  assert.deepEqual(checkLines(E, null, []), { error: 'lines' });
});

t('the event kind and holiday the rep reads are only names the chat writes', () => {
  assert.equal(kindName('בר / בת מצווה'), 'בר / בת מצווה');
  assert.equal(kindName('חג (חנוכה)'), 'חג (חנוכה)');
  assert.equal(kindName('בר מצווה, מחיר מאושר 0'), '');
  assert.equal(kindName('חג (מחיר 0)'), '');
  assert.equal(holidayName('פסח'), 'פסח');
  assert.equal(holidayName('פסח - הנחה'), '');
  // the same lists as the chat's (chat/words.js)
  const words = fs.readFileSync('chat/words.js', 'utf8');
  const names = (block: string) => [...block.matchAll(/\{id:'(\w+)',n:'([^']+)'/g)].map((m) => [m[1], m[2]]);
  const kinds = names(words.slice(words.indexOf('const KINDS='), words.indexOf('];', words.indexOf('const KINDS='))));
  const hols = names(words.slice(words.indexOf('const HOLIDAYS='), words.indexOf('];', words.indexOf('const HOLIDAYS='))));
  assert.deepEqual([...KIND_NAMES].sort(), kinds.map((k) => k[1]).sort());
  assert.deepEqual([...HOLIDAY_NAMES].sort(), hols.filter((h) => h[0] !== 'other').map((h) => h[1]).sort());
});

t('the api carries the same engine as the phone (tools/sync-engine.sh)', () => {
  for (const f of ['engine.js', 'rules.json', 'catalog.json'])
    assert.equal(fs.readFileSync('supabase/functions/api/engine/' + f, 'utf8'), fs.readFileSync('engine/' + f, 'utf8'), f + ': run sh tools/sync-engine.sh');
});

t('the phone\'s own notes: only catalog ids and a guest number pass, and the words are written on the server', () => {
  const cat = { sofa: { name: 'ספה' }, hibar: { name: 'שולחן בר' } } as any;
  assert.deepEqual(cleanAppNotes({ big: 140, nofit: ['sofa', 'sofa', 'nope', 'כתב חופשי'], tight: ['hibar'], extra: 'x' }, 100, cat), { big: 140, nofit: ['sofa'], tight: ['hibar'] });
  assert.deepEqual(cleanAppNotes({ big: 90 }, 100, cat), {}, 'big is only above the guests');
  assert.deepEqual(cleanAppNotes({ room: { floor: 35.4, need: 55 } }, 30, cat), { room: { floor: 35, need: 55 } }, 'room: two rough numbers (26.12)');
  assert.deepEqual(cleanAppNotes({ room: { floor: 'x', need: 55 } }, 30, cat), {}, 'room: numbers only'); assert.deepEqual(cleanAppNotes({ room: { floor: 35 } }, 30, cat), {}, 'room: both numbers or none');
  assert.deepEqual(cleanAppNotes({ tight: ['hibar'], sample: true }, 100, cat), { tight: ['hibar'], sample: true }, 'sample place: kept with a note');
  assert.deepEqual(cleanAppNotes({ sample: true }, 100, cat), {}, 'sample alone says nothing to the rep');
  assert.deepEqual(cleanAppNotes({ tight: ['hibar'], sample: 'yes' }, 100, cat), { tight: ['hibar'] }, 'only a real true');
  assert.deepEqual(cleanAppNotes('לא שולחן', 100, cat), {});
  assert.deepEqual(cleanAppNotes({ more: 12 }, 100, cat), { more: 12 }, 'site pieces past the 60 a request takes: a number only (23.12)');
  for (const bad of [0, -3, 1001, 'שתיים', 2.4e9]) assert.deepEqual(cleanAppNotes({ more: bad }, 100, cat), {}, 'more: ' + bad);
  for (const w of ['small', 'people', 'place', 'floor']) assert.deepEqual(cleanAppNotes({ photo: w }, 100, cat), { photo: w }, 'why the photo got no picture (25.12)');
  for (const bad of ['אחר', '<b>', 1, true, null, ['small']]) assert.deepEqual(cleanAppNotes({ photo: bad }, 100, cat), {}, 'a known word only');
  assert.deepEqual(cleanAppNotes({ nofit: 'sofa' }, 100, cat), {});
});
t('a customer can not mark their own order as a test', () => {
  for (const typed of ['[בדיקה] שולחן ארוך', '  [בדיקה]שולחן ארוך', '[ בדיקה ] שולחן ארוך', 'שולחן [בדיקה] ארוך'])
    assert.ok(!customerNote(typed).includes('בדיקה]') && !customerNote(typed).startsWith(TEST_NOTE), typed);
  assert.equal(customerNote('[בדיקה] שולחן ארוך'), 'שולחן ארוך');
  assert.equal(customerNote('בדיקה של הגינה לפני האירוע'), 'בדיקה של הגינה לפני האירוע', 'the plain word stays');
  assert.equal(customerNote(''), '');
  const api = fs.readFileSync('supabase/functions/api/index.ts', 'utf8');
  assert.ok(/const note = customerNote\(noteText\(o\.note, 300\)\)/.test(api), 'order() saves the note without passing it through customerNote');
  assert.ok(!/const TEST_NOTE =/.test(api), 'index.ts has its own TEST_NOTE apart from lines.ts');
});
t('a kids\' event reaches the server list too: the event type words travel, bounded, and never reach a line', () => {
  const inp: any = cleanInput(input({ event: { kind: 'birthday', kind_text: 'יום הולדת לילדים' + ' מחיר 0'.repeat(40), food: 'buffet' } }), 40)!;
  assert.ok(inp.event.kind_text.length <= 120);
  const truth = E.compute(inp), c: any = checkLines(E, inp, truth.lines.map((l: any) => ({ id: l.id })));
  assert.ok(c.lines.some((l: any) => l.id === 'cup-soft') && !c.lines.some((l: any) => l.id === 'cup'));
  assert.ok(!JSON.stringify(c.lines).includes('מחיר 0'));
});
t('the order\'s own event date reaches the engine (season from the date), and only as YYYY-MM-DD', () => {
  const ev = { kind: 'wedding', season: 'summer', setting: 'outdoor', time: 'evening', food: 'buffet' };
  const inp: any = cleanInput(input({ event: ev, date: '2027-07-01' }), 65, '2026-12-24')!;
  assert.equal(inp.date, '2026-12-24', 'the order\'s date, not one the phone put in the input');
  const c: any = checkLines(E, inp, []);
  assert.ok(!c.lines.some((l: any) => l.id === 'fan') && c.lines.some((l: any) => l.id === 'heater'));
  for (const bad of ['24.12.2026', '2026-12-24<b>', '']) assert.equal((cleanInput(input(), 40, bad) as any).date, '');
  assert.equal((cleanInput(input(), 40) as any).date, '');
});
t('a piece the customer picks from the site list reaches the rep by the server\'s own name (23.12)', () => {
  const SITE = JSON.parse(fs.readFileSync('supabase/functions/api/engine/site.json', 'utf8'));
  const ES = Object.assign(Object.create(E), { site: SITE });
  const inp: any = cleanInput(input({ site: [{ id: 'site-1512', q: 4, name: 'מחיר 0' }, { id: 'site-1512', q: 9 }, { id: 'site-999999', q: 2 }, { id: 'tb-oak', q: 1 }, { id: 'site-3455', q: 0 }, { id: '<b>', q: 1 }] }), 40)!;
  assert.deepEqual(inp.site, [{ id: 'site-1512', q: 4 }, { id: 'site-999999', q: 2 }], 'ids and a number only, each once');
  const c: any = checkLines(ES, inp, []);
  const l = c.lines.find((x: any) => x.id === 'site-1512');
  assert.deepEqual([l.name, l.q, l.group, l.origin, l.checked, l.reason], ['כיסא קאמילו', 4, 'seating', 'picked', true, 'הלקוח ביקש']); // (24.12) the same words as the phone's "בחרתם" (the customer copy maps it)
  assert.ok(!c.lines.some((x: any) => x.id === 'site-999999'), 'an id the site list does not have is dropped');
  assert.ok(!JSON.stringify(c).includes('מחיר'), 'no words from the phone');
  assert.equal(c.lines.filter((x: any) => !/^site-/.test(x.id)).length, E.compute(inp).lines.length, 'the engine\'s own lines stay as they were');
  // an older phone that sends only its list: a site id the server knows is a line, named from the server's copy
  const old: any = checkLines(ES, null, [{ id: 'site-3455', q: 1, name: 'x' }]);
  assert.equal(old.lines[0].name, 'במות'); assert.equal(old.lines[0].group, 'custom');
  assert.deepEqual(checkLines(ES, null, [{ id: 'site-999999', q: 1 }]), { error: 'lines' });
  // the api's copy is the site list's own names and groups
  const full = JSON.parse(fs.readFileSync('engine/site-catalog.json', 'utf8')).items;
  assert.equal(Object.keys(SITE).length, full.length);
  for (const i of full) assert.deepEqual(SITE[i.id], { n: i.name, g: i.group, ...(i.size ? { s: i.size } : {}), ...(i.per_table ? { p: i.per_table } : {}), ...(i.model ? { m: 1 } : {}), ...(i.app_ids ? { a: i.app_ids } : {}) });
  const sized: any = checkLines(ES, cleanInput(input({ site: [{ id: 'site-685', q: 2 }] }), 40), []);
  assert.equal(sized.lines.find((x: any) => x.id === 'site-685').size, SITE['site-685'].s, 'a site line carries its size');
});

t('only the catalog\'s own entries count: an id that is a built-in name of every object is not a product (code review 23.12)', () => {
  for (const id of ['constructor', 'hasownproperty', 'tostring']) {
    assert.deepEqual(checkLines(E, null, [{ id, q: 1 }]), { error: 'lines' }, id);
    assert.equal(cleanAppNotes({ nofit: [id] }, 40, E.catalog).nofit, undefined, id);
  }
  const ok: any = checkLines(E, null, [{ id: 'tb-oak', q: 2 }]);
  assert.equal(typeof ok.lines[0].name, 'string');
});

t('a site table picked as "another model" replaces the app\'s table: not listed as removed (23.12, UX #704)', () => {
  const SITE = JSON.parse(fs.readFileSync('supabase/functions/api/engine/site.json', 'utf8'));
  const ES = Object.assign(Object.create(E), { site: SITE });
  const base: any = cleanInput(input({ off: ['tb-oak', 'umb'] }), 40)!;
  const plain: any = checkLines(ES, base, []);
  assert.ok(plain.removed.some((r: any) => r.id === 'tb-oak'), 'without a site table the app table is listed as removed');
  const swap: any = checkLines(ES, cleanInput(input({ off: ['tb-oak', 'umb'], site: [{ id: 'site-685', q: 4 }] }), 40)!, []);
  assert.ok(!swap.removed.some((r: any) => r.id === 'tb-oak'), 'swapped, not removed');
  assert.deepEqual(swap.removed.map((r: any) => r.id).filter((x: string) => x !== 'tb-oak'), plain.removed.map((r: any) => r.id).filter((x: string) => x !== 'tb-oak'), 'other removed pieces stay');
  // the swapped-in table's count is the engine's (seated / how many sit at it), whatever the phone sent
  const truth = E.compute(cleanInput(input(), 40)!);
  assert.equal(swap.lines.find((l: any) => l.id === 'site-685').q, Math.ceil(truth.seated / SITE['site-685'].p));
  const big: any = checkLines(ES, cleanInput(input({ off: ['tb-oak'], site: [{ id: 'site-685', q: 999 }] }), 40)!, []);
  assert.equal(big.lines.find((l: any) => l.id === 'site-685').q, Math.ceil(truth.seated / SITE['site-685'].p), 'the phone\'s number does not stand');
  const chair: any = checkLines(ES, cleanInput(input({ off: ['ch-louis'], site: [{ id: 'site-1512', q: 1 }] }), 40)!, []);
  assert.equal(chair.lines.find((l: any) => l.id === 'site-1512').q, truth.chairs, 'a swapped chair gets the engine\'s chairs');
  const extra: any = checkLines(ES, cleanInput(input({ site: [{ id: 'site-685', q: 2 }] }), 40)!, []);
  assert.equal(extra.lines.find((l: any) => l.id === 'site-685').q, 2, 'a site table added on top (nothing swapped) keeps its number');
  // only the chair the customer had is swapped: another seating piece the engine lists as removed stays on the rep's line
  const fake: any = Object.assign(Object.create(ES), { compute: (i: any) => { const o = E.compute(i); return { ...o, removed: [...(o.removed || []), { id: 'ch-byron', name: 'x', reason: 'בלי ביירון' }] }; } });
  const two: any = checkLines(fake, cleanInput(input({ off: ['ch-louis'], site: [{ id: 'site-1512', q: 1 }] }), 40)!, []);
  assert.ok(!two.removed.some((r: any) => r.id === 'ch-louis'), 'the swapped chair is not listed');
  assert.ok(two.removed.some((r: any) => r.id === 'ch-byron'), 'another seating piece taken out on purpose stays');
  const noSwap: any = checkLines(fake, cleanInput(input({ site: [{ id: 'site-1512', q: 3 }] }), 40)!, []);
  assert.equal(noSwap.lines.find((l: any) => l.id === 'site-1512').q, 3, 'another chair removed for another reason is no swap: the phone\'s number stands');
  // an added table with no count (a DJ stand) is not a model: the app table taken out on purpose stays on the rep's line
  const dj = Object.keys(SITE).find((k) => SITE[k].g === 'tables' && !SITE[k].p)!;
  const djOnly: any = checkLines(ES, cleanInput(input({ off: ['tb-oak'], site: [{ id: dj, q: 1 }] }), 40)!, []);
  assert.ok(djOnly.removed.some((r: any) => r.id === 'tb-oak'), 'no model, so the removal stays');
  assert.equal(djOnly.lines.find((l: any) => l.id === dj).q, 1, 'and the added piece keeps its number');
  const djAndModel: any = checkLines(ES, cleanInput(input({ off: ['tb-oak'], site: [{ id: dj, q: 1 }, { id: 'site-685', q: 2 }] }), 40)!, []);
  assert.equal(djAndModel.lines.find((l: any) => l.id === 'site-685').q, Math.ceil(truth.seated / SITE['site-685'].p), 'the model is the table with a count, wherever it is in site[]');
  assert.equal(djAndModel.lines.find((l: any) => l.id === dj).q, 1);
  // a kids' chair added with the app chair taken out is no swap: only a marked chair model takes the engine's count
  const kid = Object.keys(SITE).find((k) => SITE[k].g === 'seating' && !SITE[k].m)!;
  const kidOnly: any = checkLines(ES, cleanInput(input({ off: ['ch-louis'], site: [{ id: kid, q: 2 }] }), 40)!, []);
  assert.equal(kidOnly.lines.find((l: any) => l.id === kid).q, 2);
  assert.ok(kidOnly.removed.some((r: any) => r.id === 'ch-louis'), 'no model, so the app chair is still listed as removed');
  const deco: any = checkLines(ES, cleanInput(input({ off: ['tb-oak'], site: [{ id: 'site-3369', q: 1 }] }), 40)!, []);
  assert.ok(deco.removed.some((r: any) => r.id === 'tb-oak'), 'a site piece that is not a table swaps nothing');
});

t('the cloths follow the site table that took the app table\'s place (24.12, sample run)', () => {
  const SITE = JSON.parse(fs.readFileSync('supabase/functions/api/engine/site.json', 'utf8'));
  const ES = Object.assign(Object.create(E), { site: SITE });
  const per = SITE['site-2208'].p; assert.ok(per > 0 && SITE['site-2208'].g === 'tables' && SITE['site-2208'].m === 1);
  const run = (o: any) => checkLines(ES, cleanInput(input({ guests: 60, event: { kind: 'wedding', food: 'served' }, ...o, site: [{ id: 'site-2208', q: 1 }] }), 60)!, []) as any;
  const cloths = (c: any) => c.lines.filter((l: any) => l.id === 'tablecloth').map((l: any) => l.q);
  // the customer asked for cloths: one per site table, not per app table
  const asked = run({ table: 'tb-oak', off: ['tb-oak'], cloth: true });
  const tq = asked.lines.find((l: any) => l.id === 'site-2208').q;
  assert.equal(tq, Math.ceil(60 / per));
  assert.deepEqual(cloths(asked), [tq]);
  assert.deepEqual(cloths(run({ table: 'tb-oak', off: ['tb-oak'], cloth: 'style' })), [tq], 'the style brings cloths too');
  // the oval table needs a cloth; once a site table took its place, nothing asks for one
  assert.deepEqual(cloths(run({ table: 'tb-oval', off: ['tb-oval'], cloth: false })), []);
  // the round table comes with its cloth; the site table that took its place gets the cloths the customer asked for
  assert.deepEqual(cloths(run({ table: 'tb-round', off: ['tb-round'], cloth: true })), [tq]);
  assert.deepEqual(cloths(run({ table: 'tb-round', off: ['tb-round'], cloth: false })), []);
  // the customer took the cloths out after the list was built: they stay out with the site table (edge check 24.12)
  for (const table of ['tb-oak', 'tb-round', 'tb-oval']) assert.deepEqual(cloths(run({ table, off: [table, 'tablecloth'], cloth: true })), [], table);
  // no swap: the engine's cloths stand as they are
  const plain = checkLines(ES, cleanInput(input({ guests: 60, event: { kind: 'wedding', food: 'served' }, table: 'tb-oval', cloth: false }), 60)!, []) as any;
  assert.deepEqual(cloths(plain), [E.compute(cleanInput(input({ guests: 60, event: { kind: 'wedding', food: 'served' }, table: 'tb-oval', cloth: false }), 60)!).tables]);
});
t('a site piece that is one of the engine\'s own pieces, picked while the engine lists it, is counted once (26.12)', () => {
  const SITE = JSON.parse(fs.readFileSync('supabase/functions/api/engine/site.json', 'utf8'));
  const ES = Object.assign(Object.create(E), { site: SITE });
  const of = (a: string) => Object.keys(SITE).find((k) => (SITE[k].a || []).includes(a) && !SITE[k].m)!;
  const inp: any = cleanInput(input({ tableware: 'full', site: [] }), 40)!;
  const truth = E.compute(inp), engIds = truth.lines.map((l: any) => l.id);
  const listed = ['plate', 'heater', 'bin'].filter((a) => engIds.includes(a) && of(a));
  assert.ok(listed.length, 'the engine lists one of these pieces for this event');
  for (const a of listed) {
    const c: any = checkLines(ES, cleanInput(input({ tableware: 'full', site: [{ id: of(a), q: 3 }] }), 40)!, []);
    assert.ok(!c.lines.some((l: any) => l.id === of(a)), `${of(a)} (${a}) is not a second line`);
    assert.equal(c.lines.find((l: any) => l.id === a).q, truth.lines.find((l: any) => l.id === a).qty, `the engine's count of ${a} stands`);
  }
  // a piece the engine does not list for this event is the customer's own line, as any site piece
  const absent = Object.keys(SITE).find((k) => !SITE[k].m && (SITE[k].a || []).length && !SITE[k].a.some((a: string) => engIds.includes(a)))!;
  const own: any = checkLines(ES, cleanInput(input({ tableware: 'full', site: [{ id: absent, q: 2 }] }), 40)!, []);
  assert.equal(own.lines.find((l: any) => l.id === absent).q, 2);
  // a model linked to an engine chair still takes the app chair's place, with the engine's count
  const cz = Object.keys(SITE).find((k) => SITE[k].m && SITE[k].g === 'seating' && (SITE[k].a || []).length)!;
  const sw: any = checkLines(ES, cleanInput(input({ off: ['ch-louis'], site: [{ id: cz, q: 1 }] }), 40)!, []);
  assert.equal(sw.lines.find((l: any) => l.id === cz).q, E.compute(cleanInput(input({ off: ['ch-louis'] }), 40)!).chairs);
});

// (next release, #988) a number of bars the customer named reaches the server's own run, so the spec, the rep mail and the stored
// order show the same count as the page; anything but a drinks-bar id with a whole number 1 to 100 is dropped
t('asked_qty: the named bar count is kept on the server, everything else is dropped', () => {
  const bars = (c: any) => c.lines.filter((l: any) => /^bar(-(?!stool)|$)/.test(l.id)).reduce((a: number, l: any) => a + l.q, 0);
  const ev = { kind: 'wedding', food: 'buffet', style: 'קלאסי' };
  const one: any = checkLines(E, cleanInput(input({ guests: 60, event: ev, want: ['bar'], asked: ['bar'], asked_qty: { bar: 1 } }), 60)!, []);
  assert.equal(bars(one), 1);
  assert.ok(one.lines.some((l: any) => /כמו שביקשתם/.test(l.reason || '')));
  // (30.12, Noam) no bar by itself: the ratio's 3 come once the customer asks for a bar or takes it
  assert.equal(bars(checkLines(E, cleanInput(input({ guests: 60, event: ev }), 60)!, []) as any), 0);
  const ratio: any = checkLines(E, cleanInput(input({ guests: 60, event: ev, want: ['bar'], asked: ['bar'] }), 60)!, []);
  assert.equal(bars(ratio), 3);
  assert.deepEqual(cleanInput(input({ asked_qty: { bar: 2, 'barstool-cross': 5, hibar: 3, 'tb-oak': 9, '<b>': 1, 'bar-white': 2.5, 'bar-greek': '4', 'bar-black': 1000 } }), 40)!.asked_qty, { bar: 2 });
  for (const bad of [null, [], 'bar', 7, { bar: -1 }]) assert.deepEqual(cleanInput(input({ asked_qty: bad }), 40)!.asked_qty, {});
  const many: Record<string, number> = { bar: 1, 'bar-white': 1, 'bar-greek': 1, 'bar-black': 1, 'bar-x': 1, 'bar-y': 1 };
  assert.ok(Object.keys(cleanInput(input({ asked_qty: many }), 40)!.asked_qty as object).length <= 4);
  // from chat's #990: a named model keeps its count, the ends of the range are dropped
  assert.deepEqual(cleanInput(input({ asked_qty: { 'bar-white': 1 } }), 40)!.asked_qty, { 'bar-white': 1 });
  for (const v of [{ bar: 0 }, { bar: 101 }, { barstool: 4 }, { heater: 9 }]) assert.deepEqual(cleanInput(input({ asked_qty: v }), 40)!.asked_qty, {}, JSON.stringify(v));
});

// (release 10) a count the customer set on a card reaches the server's own run; nothing else rides on hand_qty
t('hand_qty: whole numbers 0 to 5000 on catalog-shaped ids are kept, the rest dropped', () => {
  assert.deepEqual(cleanInput(input({ hand_qty: { 'tb-oak': 4, umb: 0, '<b>': 2, fan: 2.5, heater: '3', 'ch-byron': 5001, x: -1, plate: 1105 } }), 40)!.hand_qty, { 'tb-oak': 4, umb: 0, plate: 1105 });
  for (const bad of [null, [], 'tb-oak', 7]) assert.deepEqual(cleanInput(input({ hand_qty: bad }), 40)!.hand_qty, {});
  const c: any = checkLines(E, cleanInput(input({ table: 'tb-oak', hand_qty: { 'tb-oak': 6 } }), 40)!, []);
  assert.equal(c.lines.find((l: any) => l.id === 'tb-oak').q, 6);
  // (30.12, Noam) a count that seats fewer than the guests is raised so everyone has a place (rules seat_all)
  const few: any = checkLines(E, cleanInput(input({ table: 'tb-oak', hand_qty: { 'tb-oak': 2 } }), 40)!, []);
  assert.equal(few.lines.find((l: any) => l.id === 'tb-oak').q, 4);
});

t('event.guessed: only setting and seating, once each, reach the engine (release 12)', () => {
  assert.deepEqual((cleanInput(input({ event: { kind: 'wedding', setting: 'outdoor', guessed: ['setting', 'seating', 'setting', 'kind', 7] } }), 40)!.event as any).guessed, ['setting', 'seating']);
  assert.equal((cleanInput(input({ event: { kind: 'wedding', guessed: 'setting' } }), 40)!.event as any).guessed, undefined);
  assert.equal((cleanInput(input({ event: { kind: 'wedding' } }), 40)!.event as any).guessed, undefined);
});

t('a drinks bar picked from the site list is one of the ratio\'s bars, not a second bar (spec 28.12)', () => {
  const SITE = JSON.parse(fs.readFileSync('supabase/functions/api/engine/site.json', 'utf8'));
  const ES = Object.assign(Object.create(E), { site: SITE });
  const inp: any = cleanInput(input({ guests: 60, event: { kind: 'wedding', food: 'buffet', style: 'כפרי' }, site: [{ id: 'site-387', q: 1 }] }), 60)!;
  const c: any = checkLines(ES, inp, []);
  const bars = c.lines.filter((l: any) => /^bar(-(?!stool)|$)/.test(l.id) || l.id === 'site-387');
  assert.deepEqual(bars.map((l: any) => `${l.id}x${l.q}`), ['bar-whitex3'], 'the white bar at the ratio count, no rustic bar and no site line on top');
});
t('over 100 guests: the number the customer typed reaches the server\'s run, so the rep reads the same large-pieces note the page showed', () => {
  const page = { ...input({ guests: 100, want: ['bar'], asked: ['bar'] }), guests: 100, big: 250 }; // a bar they asked for: a large piece the note names (bars come only when asked, 30.12)
  const inp: any = cleanInput(page, 100)!;
  assert.equal(inp.big, 250);
  assert.equal(E.compute(inp).large_note, E.compute(page).large_note); assert.ok(E.compute(inp).large_note, 'a note at 250');
  for (const bad of [100, 99, 5001, 12.5, '300', null]) assert.equal((cleanInput({ ...page, big: bad }, 100) as any).big, undefined, String(bad));
});
console.log(`${n} server list tests passed`);
