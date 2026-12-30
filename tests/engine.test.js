// Run: node tests/engine.test.js   (no dependencies)
const assert = require('assert');
const path = require('path');
const E = require(path.join(__dirname, '..', 'engine', 'engine.js'));
// (29.12) these checks pin the CEO's seat share, which now only sizes the bar tables and lounge corners on top of a seat for
// every guest (rules seat_all, Noam). They run with seat_all off; tests/seat-all.test.js checks the rule that is on.
E.use(require('./ceo-rules.js')(require('../engine/rules.json'), { seat_all: false }), require('../engine/catalog.json'));
const qty = (o, id) => (o.lines.find(l => l.id === id) || { qty: 0 }).qty;
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };

t('home event 40, defaults (70% at tables, never fewer than the 30 a smaller event seats)', () => {
  const o = E.compute({ guests: 40, event: { kind: 'family' } });
  assert.equal(o.seat_pct, 70); assert.equal(o.seated, 30); assert.equal(o.alt, 10);   // 70% is 28, but 30 guests all sit
  assert.equal(qty(o, 'tb-oak'), 3);           // 30 / 10
  assert.equal(qty(o, 'ch-byron'), 32);        // 30 * 1.05
  assert.equal(qty(o, 'sofam'), 1); assert.equal(qty(o, 'hibar'), 1); assert.equal(qty(o, 'barstool-cross'), 2);
  assert.equal(qty(o, 'reception'), 1); assert.equal(qty(o, 'bin'), 8);
  assert.equal(qty(o, 'umb'), 0); assert.equal(qty(o, 'fan'), 0);
  assert.ok(o.lines.find(l => l.id === 'plate').optional);
});
t('up to 30 guests everyone sits, like the CEO kits', () => {
  const o = E.compute({ guests: 30, event: { kind: 'family' } });
  assert.equal(o.seated, 30); assert.equal(o.alt, 0); assert.equal(qty(o, 'sofam'), 0);
});
t('a handful left over sit at tables instead of a lounge corner', () => {
  const o = E.compute({ guests: 35, event: { kind: 'mitzvah' } });   // 95% = 34, 1 left
  assert.equal(o.seated, 35); assert.equal(qty(o, 'sofam'), 0); assert.equal(qty(o, 'hibar'), 0);
});
t('low seating instead of sofas at a birthday', () => {
  const o = E.compute({ guests: 60, event: { kind: 'birthday' } });  // 80% = 48, 12 alt
  assert.equal(qty(o, 'pouf'), 2); assert.equal(qty(o, 'sofam'), 0);
});
t('served meal adds the dish set by default, 3 plates each', () => {
  const o = E.compute({ guests: 40, event: { kind: 'family', food: 'served' } });
  const p = o.lines.find(l => l.id === 'plate'); assert.equal(p.optional, false); assert.equal(p.qty, 126);
});
t('over 100 guests is flagged for the rep', () => {
  assert.equal(E.compute({ guests: 120, event: {} }).over_max, true);
  assert.equal(E.compute({ guests: 100, event: {} }).over_max, false);
});
t('CEO kits: buffets, bars, umbrellas, fans match', () => {
  const o = E.compute({ guests: 20, event: { kind: 'mitzvah', food: 'buffet', season: 'summer', time: 'day', setting: 'outdoor', style: 'כפרי' }, table: 'tb-oak', chair: 'ch-nap' });
  assert.equal(qty(o, 'tb-oak'), 2); assert.equal(qty(o, 'buffet-rustic-market'), 2); assert.equal(qty(o, 'bar'), 1);
  assert.equal(qty(o, 'umb'), 4); assert.equal(qty(o, 'fan'), 4);
  const h = E.compute({ guests: 30, event: { kind: 'family', food: 'buffet', season: 'summer', time: 'day', setting: 'outdoor', style: 'כפרי' }, table: 'tb-louis-160' });
  assert.equal(qty(h, 'tb-louis-160'), 4); assert.equal(qty(h, 'buffet-rustic-market'), 3); assert.equal(qty(h, 'umb'), 6); assert.equal(qty(h, 'fan'), 6);
  assert.equal(qty(o, 'bin'), 4); assert.equal(qty(h, 'bin'), 6);       // kits: 4 bins for 20, 6 for 30
  assert.equal(qty(h, 'bar'), 0);                                       // kits: no drinks bar at a home event
  assert.equal(E.compute({ guests: 100, event: { kind: 'company' } }).seated, 70);   // company kit: 70/30
});
t('full meal 50, buffet, summer day outside, Greek', () => {
  const o = E.compute({ guests: 50, event: { kind: 'holiday', food: 'buffet', season: 'summer', time: 'day', setting: 'outdoor', style: 'יווני' }, table: 'tb-x', chair: 'ch-nap', tableware: 'yes' });
  assert.equal(o.seated, 50); assert.equal(o.alt, 0);
  assert.equal(qty(o, 'tb-x'), 5); assert.equal(qty(o, 'ch-nap'), 53);
  assert.equal(qty(o, 'buffet-greek'), 5); assert.equal(qty(o, 'bar-greek'), 3);
  assert.equal(qty(o, 'umb'), 10); assert.equal(qty(o, 'fan'), 10); assert.equal(qty(o, 'heater'), 0);
  assert.equal(qty(o, 'sofam'), 0);
  assert.equal(qty(o, 'plate'), 159); assert.ok(!o.lines.find(l => l.id === 'plate').optional);
});
t('winter evening outside, served, no tableware, umbrella removed', () => {
  const o = E.compute({ guests: 40, event: { kind: 'company', food: 'served', season: 'winter', time: 'evening', setting: 'outdoor' }, tableware: 'no', off: ['umb'] });
  assert.equal(o.seat_pct, 100); assert.equal(qty(o, 'heater'), 8); assert.equal(qty(o, 'umb'), 0);
  assert.equal(qty(o, 'plate'), 0); assert.equal(qty(o, 'buffet-wash-white'), 0);
});
t('standing / bar layout', () => {
  const o = E.compute({ guests: 60, event: { kind: 'toast', layout: 'bar' } });
  assert.equal(o.seated, 0); assert.equal(qty(o, 'hibar'), 6); assert.equal(qty(o, 'barstool-cross'), 12); assert.equal(qty(o, 'tb-oak'), 0);
});
t('oval table needs cloth, round includes it, Louis 120 seats 6', () => {
  assert.equal(qty(E.compute({ guests: 20, event: { seating: 'full' }, table: 'tb-oval' }), 'tablecloth'), 2);
  assert.equal(qty(E.compute({ guests: 20, event: { seating: 'full' }, table: 'tb-round' }), 'tablecloth'), 0);
  assert.equal(qty(E.compute({ guests: 20, event: { seating: 'full' }, table: 'tb-louis-120' }), 'tb-louis-120'), 4);
});
t('no floor for the sofa', () => {
  const o = E.compute({ guests: 50, event: { kind: 'family' }, fits: { sofam: false } });
  assert.equal(qty(o, 'sofam'), 0); assert.ok(o.removed.some(r => r.id === 'sofam'));
});
t('every line has a name, a group and a picture or a page', () => {
  for (const k of Object.keys(require('../engine/rules.json').kind_profile)) {
    const o = E.compute({ guests: 100, event: { kind: k, food: 'buffet', season: 'summer', setting: 'both' }, tableware: 'yes' });
    for (const l of o.lines) { assert.ok(l.name && l.group, l.id); assert.ok(l.img || l.source_url, l.id); assert.ok(l.qty > 0 && Number.isInteger(l.qty), l.id); }
  }
});
t('origin, removed names and top-level aliases for the spec page', () => {
  const o = E.compute({ guests: 50, event: { kind: 'family' }, table: 'tb-oak', off: ['sofam'] });
  assert.equal(o.lines.find(l => l.id === 'tb-oak').origin, 'picked');
  assert.equal(o.lines.find(l => l.id === 'ch-byron').origin, 'auto');
  assert.ok(o.removed.find(r => r.id === 'sofam').name);
  assert.equal(o.event_type, 'family'); assert.equal(o.seated_guests, o.seated); assert.equal(o.reserve_pct, 5);
});
t('customer asks for a sofa corner at a brit', () => {
  const o = E.compute({ guests: 60, event: { kind: 'brit' }, want: ['sofam', 'arm'] });   // home 70% = 42, 18 alt
  assert.equal(qty(o, 'sofam'), 1); assert.equal(qty(o, 'arm'), 1); assert.equal(qty(o, 'pouf'), 0);
  assert.equal(o.lines.find(l => l.id === 'sofam').origin, 'picked');
  const m = E.compute({ guests: 60, event: { kind: 'brit' }, want: ['sofa', 'arm'] });   // the modular sofa replaces the corner sofa
  assert.equal(qty(m, 'sofa'), 1); assert.equal(qty(m, 'sofam'), 0); assert.equal(qty(m, 'pouf'), 0);
  const s = E.compute({ guests: 20, event: { kind: 'brit' }, want: ['sofam', 'umb'], off: ['umb'] }); // all seated, umb removed wins
  assert.equal(qty(s, 'sofam'), 1); assert.equal(qty(s, 'umb'), 0);
});
t('UX round 3: a small event where most stand is not given a chair each', () => {
  const o = E.compute({ guests: 30, event: { kind: 'company', seating: 'standing', food: 'light' } });
  assert.ok(o.seated < 30 && qty(o, 'ch-byron') < 30, 'the customer said most stand');
  assert.ok(!o.assumptions.some(a => a.includes('כולם יושבים')));
  const m = E.compute({ guests: 30, event: { kind: 'company', seating: 'mixed' } }); assert.ok(m.seated < 30);
  const d = E.compute({ guests: 30, event: { kind: 'company' } }); assert.equal(d.seated, 30); // nothing said: the CEO's small-event rule stands
});
t('UX round 3: a bar the customer picked counts toward a bar per 20', () => {
  const o = E.compute({ guests: 30, event: { kind: 'company', style: 'קלאסי', food: 'buffet' }, want: ['bar'] });
  const bars = o.lines.filter(l => /^bar(-|$)/.test(l.id));
  // night pass 12.12: the builder's one generic bar takes the style's model, so a classic event gets the white bar, still counted once
  assert.equal(bars.reduce((a, l) => a + l.qty, 0), 2); assert.deepEqual(bars.map(l => l.id), ['bar-white']);
  assert.ok(bars[0].reason.includes('כמו שבחרתם')); assert.equal(bars[0].origin, 'picked');
  const n = E.compute({ guests: 30, event: { kind: 'company', style: 'קלאסי', food: 'buffet' } });
  assert.equal(qty(n, 'bar-white'), 2); assert.equal(qty(n, 'bar'), 0);
  // UX night pass 12.12 (replaces round 5): a bar on screen that nobody picked follows the style too, and says nothing of a pick
  const s = E.compute({ guests: 30, event: { kind: 'company', style: 'עסקי נקי', food: 'light' }, want: ['bar'], mine: [] });
  assert.equal(qty(s, 'bar'), 0); assert.equal(qty(s, 'bar-white'), 2);
  const sb = s.lines.find(l => l.id === 'bar-white');
  assert.equal(sb.origin, 'auto'); assert.ok(!sb.reason.includes('שבחרתם')); assert.ok(!sb.reason.includes('שבתמונה'));
  const m = E.compute({ guests: 30, event: { kind: 'company', style: 'עסקי נקי', food: 'light' }, want: ['bar'], mine: ['bar'] });
  assert.equal(qty(m, 'bar'), 0); assert.equal(qty(m, 'bar-white'), 2);
  // a specific model the customer picked is kept
  const k = E.compute({ guests: 30, event: { kind: 'company', style: 'יווני', food: 'buffet' }, want: ['bar-black'], mine: ['bar-black'] });
  assert.equal(qty(k, 'bar-black'), 2); assert.equal(qty(k, 'bar-greek'), 0);
});
t('UX round 3: light refreshments get a small optional set, and one buffet', () => {
  const o = E.compute({ guests: 30, event: { kind: 'company', food: 'light' } });
  const tw = o.lines.filter(l => l.group === 'tableware');
  assert.ok(tw.length && tw.every(l => l.optional));
  assert.equal(qty(o, 'plate'), 32); assert.equal(qty(o, 'knife'), 0); assert.equal(o.lines.filter(l => l.group === 'buffet').reduce((a, l) => a + l.qty, 0), 1);
  const s = E.compute({ guests: 30, event: { kind: 'company', food: 'served' } }); assert.equal(qty(s, 'plate'), 96); assert.equal(qty(s, 'knife'), 32);
});
t('UX round 3: cloths the style brings are not called the customer\'s request', () => {
  const st = E.compute({ guests: 40, event: { kind: 'family' }, cloth: 'style' }).lines.find(l => l.id === 'tablecloth');
  assert.ok(st && !st.reason.includes('לבקשת הלקוח') && st.reason.includes('סגנון האירוע'));
  const mine = E.compute({ guests: 40, event: { kind: 'family' }, cloth: true }).lines.find(l => l.id === 'tablecloth');
  assert.ok(mine.reason.includes('לבקשת הלקוח'));
});
t('diners: one tableware set per guest plus 5%, the same count the tableware lines use', () => {
  const o = E.compute({ guests: 30, event: { kind: 'company', food: 'light' } });
  assert.equal(o.diners, 32); assert.equal(qty(o, 'napkin'), 32);
});
t('UX round 5: only the customer\'s own taps count as their pick; style picks show under what we added', () => {
  const S = require('../spec/spec.js');
  const ev = { kind: 'company', style: 'עסקי נקי', food: 'light', seating: 'mixed' };
  const o = E.compute({ guests: 45, event: ev, table: 'tb-oak', chair: 'ch-nap', want: ['sofam', 'hibar'], mine: [] });
  for (const id of ['sofam', 'hibar']) {
    const l = o.lines.find(x => x.id === id);
    assert.ok(l, id + ' is in the list'); assert.equal(l.origin, 'auto', id);
    assert.ok(!/(^|; )בחרתם/.test(l.reason), id + ': ' + l.reason);
  }
  const html = S.listHTML(S.fromEngine(o), l => `<i data-id="${l.id}"></i>`);
  const mineHtml = html.split('מה שהוספנו')[0];
  assert.ok(!mineHtml.includes('"sofam"') && !mineHtml.includes('"hibar"'), 'style picks are not under מה שבחרתם');
  // the same extra tapped by the customer is theirs
  const m = E.compute({ guests: 45, event: ev, table: 'tb-oak', chair: 'ch-nap', want: ['sofam', 'hibar'], mine: ['sofam'] });
  const sm = m.lines.find(x => x.id === 'sofam'); assert.equal(sm.origin, 'picked');
  assert.equal(m.lines.find(x => x.id === 'hibar').origin, 'auto');
  // with no mine list (older callers) every extra on screen still counts as picked
  assert.equal(E.compute({ guests: 45, event: ev, want: ['sofam'] }).lines.find(x => x.id === 'sofam').origin, 'picked');
});
t('UX round 6: the bins reason names only the stations in the list', () => {
  const why = o => o.lines.find(l => l.id === 'bin').reason;
  const both = E.compute({ guests: 60, event: { kind: 'company', food: 'buffet' } });
  assert.ok(both.lines.some(l => l.group === 'buffet') && both.lines.some(l => /^bar(-|$)/.test(l.id)));
  assert.ok(why(both).includes('מזנון') && why(both).includes('בר משקאות'), why(both));
  for (const ev of [{ kind: 'company', food: 'none' }, { kind: 'home', food: 'served' }, { kind: 'company', food: 'served' }]) {
    const o = E.compute({ guests: 60, event: ev }), r = why(o);
    const hasBuf = o.lines.some(l => l.group === 'buffet'), hasBar = o.lines.some(l => /^bar(-|$)/.test(l.id));
    assert.equal(r.includes('מזנון'), hasBuf, JSON.stringify(ev) + ': ' + r);
    assert.equal(r.includes('בר משקאות'), hasBar, JSON.stringify(ev) + ': ' + r);
  }
});
t('UX round 7: a style umbrella, heater or fan is added only when its own rule fits the event', () => {
  const has = (o, id) => o.lines.some(l => l.id === id);
  const greek = { kind: 'mitzvah', food: 'buffet', season: 'summer', setting: 'outdoor', style: 'יווני' };
  // evening: the style's umbrella stays out
  const eve = E.compute({ guests: 45, event: { ...greek, time: 'evening' }, table: 'tb-oak', chair: 'ch-nap', want: ['umb'], mine: [] });
  assert.ok(!has(eve, 'umb'), 'no umbrella at an evening event');
  assert.ok(!eve.removed.some(r => r.id === 'umb'), 'not shown as removed at the customer\'s request');
  // indoor: no umbrella either
  assert.ok(!has(E.compute({ guests: 45, event: { ...greek, time: 'day', setting: 'indoor' }, want: ['umb'], mine: [] }), 'umb'));
  // daytime outdoors: the umbrella is there
  assert.ok(has(E.compute({ guests: 45, event: { ...greek, time: 'day' }, want: ['umb'], mine: [] }), 'umb'));
  // a heater variant from the style in summer stays out; a fan variant in summer stays in
  const sum = E.compute({ guests: 45, event: { ...greek, time: 'evening' }, want: ['heater-flame', 'fan-retro'], mine: [] });
  assert.ok(!has(sum, 'heater-flame') && has(sum, 'fan-retro'));
  // the customer's own tap always stays
  assert.ok(has(E.compute({ guests: 45, event: { ...greek, time: 'evening' }, want: ['umb'], mine: ['umb'] }), 'umb'));
});
t('UX round 8: "some sit, some stand" uses the standing share for every kind, with a plain assumption line', () => {
  const standingPct = require('../engine/rules.json').seat_pct.reception;
  for (const kind of ['wedding', 'holiday', 'mitzvah', 'company', 'family']) {
    const o = E.compute({ guests: 90, event: { kind, seating: 'mixed', food: 'buffet' } });
    assert.equal(o.seat_pct, standingPct, kind);
    assert.equal(o.seated, Math.ceil(90 * standingPct / 100), kind);
    assert.ok(o.assumptions.some(a => a.includes(`שכ-${o.seated} מתוך 90 האורחים יושבים`)), kind + ': ' + o.assumptions.join(' | '));
  }
  // without "mixed" a wedding still seats everyone
  assert.equal(E.compute({ guests: 90, event: { kind: 'wedding', food: 'buffet' } }).seat_pct, 100);
  assert.ok(!E.compute({ guests: 90, event: { kind: 'wedding', food: 'buffet' } }).assumptions.some(a => a.includes('מתוך 90 האורחים יושבים')));
});
t('UX round 8: a kids\' event gets soft-drink cups, no wine glasses, and a soft-drinks bar at the usual ratio', () => {
  const kids = E.compute({ guests: 60, event: { kind: 'birthday', kind_text: 'יום הולדת לילדים', food: 'buffet' } });
  const adult = E.compute({ guests: 60, event: { kind: 'birthday', kind_text: 'יום הולדת 40', food: 'buffet' } });
  assert.equal(qty(kids, 'cup'), 0); assert.equal(qty(kids, 'cup-soft'), qty(adult, 'cup'));
  assert.ok(qty(adult, 'cup') > 0);
  const bar = o => o.lines.find(l => /^bar(-|$)/.test(l.id));
  assert.equal(bar(kids).qty, bar(adult).qty);
  assert.ok(bar(kids).reason.includes('שתייה קלה') && !bar(kids).reason.includes('בר משקאות'), bar(kids).reason);
  assert.ok(kids.assumptions.some(a => a.includes('אירוע ילדים')));
  // an age up to 12, "kids" and a party for kids (other) all count; light refreshments too
  for (const ev of [{ kind: 'birthday', kind_text: 'יום הולדת לבת 7' }, { kind: 'other', kind_text: 'מסיבת ילדים' }, { kind: 'birthday', kind_text: 'kids birthday' }, { kind: 'other', kind_text: 'מסיבת ילדים', food: 'light' }])
    assert.equal(qty(E.compute({ guests: 40, event: { food: 'buffet', ...ev } }), 'cup'), 0, JSON.stringify(ev));
  // keyed on the event type: a bar mitzvah at 12, a 70th birthday, a family meal with kids stay as they are
  for (const ev of [{ kind: 'mitzvah', kind_text: 'בת מצווה לבת 12' }, { kind: 'birthday', kind_text: 'יום הולדת לבן 70' }, { kind: 'family', kind_text: 'ארוחה משפחתית עם ילדים' }])
    assert.ok(qty(E.compute({ guests: 40, event: { food: 'buffet', ...ev } }), 'cup') > 0, JSON.stringify(ev));
});
t('no food (a toast): only cups and napkins, no plates or cutlery', () => {
  const o = E.compute({ guests: 40, event: { kind: 'company', food: 'none' }, tableware: 'yes' });
  for (const id of ['plate', 'fork', 'knife']) assert.equal(qty(o, id), 0, id);
  assert.ok(qty(o, 'cup') > 0 && qty(o, 'napkin') > 0);
  const b = E.compute({ guests: 40, event: { kind: 'company', food: 'buffet' }, tableware: 'yes' });
  assert.ok(qty(b, 'plate') > 0 && qty(b, 'knife') > 0, 'a meal keeps the full set');
});
t('finding E: an extra from the customer\'s own wish says so, not "the style"', () => {
  const ev = { kind: 'family', style: 'קלאסי', food: 'buffet', layout: 'rows' };
  const r = (o, id) => o.lines.find(l => l.id === id).reason;
  const w = E.compute({ guests: 40, event: ev, want: ['pouf', 'bed'], mine: [], asked: ['pouf'] });
  assert.equal(r(w, 'pouf'), 'לפי מה שביקשתם');
  assert.equal(r(w, 'bed'), 'לפי סגנון האירוע', 'not in asked: still the style');
  const o = (x, id) => x.lines.find(l => l.id === id).origin;
  assert.equal(o(w, 'pouf'), 'picked', 'asked for in words: listed with what they chose, no "הוספנו" (UX round 9)');
  assert.equal(o(w, 'bed'), 'auto', 'not in asked: added by us');
  assert.equal(r(E.compute({ guests: 40, event: ev, want: ['pouf'], mine: ['pouf'], asked: ['pouf'] }), 'pouf'), 'בחרתם', 'a tap of their own wins');
  assert.equal(r(E.compute({ guests: 40, event: ev, want: ['pouf'], mine: [] }), 'pouf'), 'לפי סגנון האירוע', 'no asked (older callers): as before');
  assert.ok(!E.compute({ guests: 40, event: ev, want: [], asked: ['pouf'] }).lines.some(l => l.id === 'pouf'), 'asked alone adds nothing: it only names the reason');
  const night = { kind: 'family', style: 'קלאסי', food: 'buffet', layout: 'rows', time: 'evening', setting: 'outdoor', season: 'summer' };
  assert.ok(!E.compute({ guests: 40, event: night, want: ['umb'], mine: [] }).lines.some(l => l.id === 'umb'), 'a style umbrella stays out at night');
  assert.equal(r(E.compute({ guests: 40, event: night, want: ['umb'], mine: [], asked: ['umb'] }), 'umb'), 'לפי מה שביקשתם', 'an umbrella they asked for in words stays, like a tap');
  const lw = E.compute({ guests: 40, event: ev, want: ['sofa'], mine: [], asked: ['sofa'] });
  const ln = E.compute({ guests: 40, event: ev, want: ['sofa'], mine: [] });
  for (const id of ['sofa', 'arm', 'coffee']) {
    const a = lw.lines.find(l => l.id === id), b = ln.lines.find(l => l.id === id);
    assert.ok(a && b && a.qty === b.qty, id + ': the count still follows the lounge rule');
    assert.ok(a.reason.startsWith('לפי מה שביקשתם') && a.reason.includes('פינת ישיבה'), id + ': a lounge they asked for in words says so');
    assert.ok(!b.reason.includes('ביקשתם'), id + ': without asked, the rule\'s own reason');
  }
});
t("kids' event: a written age decides, and kids who come with grown-ups don't make it a kids' event", () => {
  const kids = (kind, kind_text) => !!E.compute({ guests: 30, event: { kind, food: 'buffet', kind_text } }).lines.find(l => l.id === 'cup-soft');
  assert.equal(kids('birthday', 'יום הולדת 8 לנועה'), true);          // an age right after "יום הולדת"
  assert.equal(kids('birthday', 'יום הולדת לבת 7'), true);
  assert.equal(kids('birthday', 'יום הולדת לילדים'), true);
  assert.equal(kids('other', 'מסיבה לילדי הגן'), true);
  assert.equal(kids('birthday', 'יום הולדת לילד בן 5 עם ההורים'), true);
  assert.equal(kids('birthday', 'יום הולדת 40 עם הילדים'), false);    // a grown-up's age
  assert.equal(kids('birthday', 'יום הולדת 50 לאבא, יבואו גם ילדים'), false);
  assert.equal(kids('other', 'מפגש משפחתי, ילדים ומבוגרים'), false);   // kids along with grown-ups
  assert.equal(kids('birthday', 'יום הולדת 13'), false);
  assert.equal(kids('mitzvah', 'בר מצווה לילדים'), false);            // only the kinds rules.json names
  const o = E.compute({ guests: 30, event: { kind: 'birthday', food: 'buffet', kind_text: 'יום הולדת 40 עם הילדים' } });
  assert.ok(!o.lines.find(l => /שתייה קלה בלבד/.test(l.reason)));
});

t('UX night pass 12.12: the bars follow the style, not the builder\'s one rustic bar that is on by default', () => {
  const def = { want: ['sofa', 'bar', 'hibar'], mine: [], asked: [] };   // the builder's defaults, nothing tapped
  for (const [style, model] of [['קלאסי', 'bar-white'], ['יווני', 'bar-greek'], ['לבן נקי', 'bar-white'], ['כפרי', 'bar'], ['', 'bar']]) {
    const o = E.compute(Object.assign({ guests: 60, event: { kind: 'wedding', style, food: 'buffet' } }, def));
    const bars = o.lines.filter(l => /^bar(-|$)/.test(l.id));
    assert.deepEqual(bars.map(l => l.id), [model], style + ': one bar model, the style\'s');
    assert.equal(bars[0].qty, 3, style + ': a bar per 20 guests');
  }
  // a family meal has no bar in the CEO kits: the default bar on screen adds none; one the customer tapped comes by the ratio (one per
  // rt.bar.per guests, next release, coordinator), in the style's model
  const f = E.compute(Object.assign({ guests: 40, event: { kind: 'family', style: 'יווני', food: 'served' } }, def));
  assert.equal(f.lines.filter(l => /^bar(-|$)/.test(l.id)).length, 0);
  const fm = E.compute({ guests: 40, event: { kind: 'family', style: 'יווני', food: 'served' }, want: ['bar'], mine: ['bar'] });
  assert.deepEqual(fm.lines.filter(l => /^bar(-|$)/.test(l.id)).map(l => [l.id, l.qty, l.origin]), [['bar-greek', 2, 'picked']]);
});
t('UX night pass 12.12: no high bar table at a meal where everyone sits, unless the customer picked or asked for it', () => {
  const def = { want: ['sofa', 'bar', 'hibar'], mine: [], asked: [] };
  const o = E.compute(Object.assign({ guests: 60, event: { kind: 'wedding', style: 'קלאסי', food: 'served', seating: 'full' } }, def));
  assert.equal(o.alt, 0); assert.equal(qty(o, 'hibar'), 0); assert.equal(qty(o, 'barstool-cross'), 0);
  const small = E.compute(Object.assign({ guests: 20, event: { kind: 'birthday', style: 'כפרי' } }, def));   // a small event seats everyone
  assert.equal(small.alt, 0); assert.equal(qty(small, 'hibar'), 0);
  const mine = E.compute({ guests: 60, event: { kind: 'wedding', food: 'served', seating: 'full' }, want: ['hibar'], mine: ['hibar'] });
  assert.equal(qty(mine, 'hibar'), 1);
  const asked = E.compute({ guests: 60, event: { kind: 'wedding', food: 'served', seating: 'full' }, want: ['hibar'], mine: [], asked: ['hibar'] });
  assert.equal(qty(asked, 'hibar'), 1);
  // guests who stand still get bar tables by the rule, and a standing event gets them on the floor
  const mixed = E.compute(Object.assign({ guests: 60, event: { kind: 'wedding', food: 'buffet', seating: 'mixed' } }, def));
  assert.ok(mixed.alt > 0 && qty(mixed, 'hibar') === Math.ceil(mixed.alt / 10));
  const stand = E.compute(Object.assign({ guests: 60, event: { kind: 'birthday', layout: 'bar' } }, def));
  assert.equal(qty(stand, 'hibar'), 6);
});
t('UX night pass 12.12: light refreshments at a brit use the light set, and the output says which set', () => {
  const o = E.compute({ guests: 60, event: { kind: 'brit', food: 'light' }, want: ['sofa', 'bar', 'hibar'], mine: [] });
  assert.equal(o.tableware_set, 'light');
  assert.equal(qty(o, 'plate'), 63); assert.equal(qty(o, 'fork'), 63); assert.equal(qty(o, 'knife'), 0); assert.equal(qty(o, 'cup'), 126);
  assert.equal(E.compute({ guests: 60, event: { kind: 'brit', food: 'served' } }).tableware_set, 'full');
  assert.equal(E.compute({ guests: 60, event: { kind: 'company', food: 'none' } }).tableware_set, 'none');
  assert.equal(E.compute({ guests: 60, event: { kind: 'brit', food: 'light' }, tableware: 'no' }).tableware_set, null);
});

t("kids' event: a date after 'יום הולדת' is not an age (chat team, 12.12)", () => {
  const kids = (kind_text) => !!E.compute({ guests: 30, event: { kind: 'birthday', food: 'buffet', kind_text } }).lines.find(l => l.id === 'cup-soft');
  assert.equal(kids('יום הולדת 03/01/2027'), false);         // a date, not age 3
  assert.equal(kids('יום הולדת 12.12 בערב'), false);          // a date, not age 12
  assert.equal(kids('יום הולדת 40 ב-12.12'), false);          // the age still counts
  assert.equal(kids('יום הולדת 8 ב-03/01'), true);
  assert.equal(kids('יום הולדת 03/01 לילדים'), true);         // no age left, so the kid words decide
  assert.equal(kids('יום הולדת 03/01 לאבא'), false);
});

t('rules not covered before (12.12 morning): max guests, served meal seats all, small-event cut-off, tableware by food', () => {
  // over 100 guests goes to the rep; exactly 100 does not
  assert.equal(E.compute({ guests: 101, event: { kind: 'company' } }).over_max, true);
  assert.equal(E.compute({ guests: 100, event: { kind: 'company' } }).over_max, false);
  assert.ok(E.compute({ guests: 101, event: { kind: 'company' } }).assumptions.some(a => a.includes('בקשה גדולה יותר עוברת לנציג')));
  // a served meal with no seating answer seats everyone; a stated mix still wins
  const served = E.compute({ guests: 80, event: { kind: 'company', food: 'served' } });
  assert.equal(served.seat_pct, 100); assert.equal(served.seated, 80); assert.equal(served.alt, 0);
  assert.equal(E.compute({ guests: 80, event: { kind: 'company', food: 'served', seating: 'mixed' } }).seat_pct < 100, true);
  // up to 30 guests everyone sits; 31 goes back to the profile share; a stated mix is kept at 30
  assert.equal(E.compute({ guests: 30, event: { kind: 'company' } }).seated, 30);
  assert.equal(E.compute({ guests: 31, event: { kind: 'company' } }).seated < 31, true);
  assert.equal(E.compute({ guests: 30, event: { kind: 'company', seating: 'mixed' } }).seated < 30, true);
  // a served meal brings the full tableware set without asking
  const ware = E.compute({ guests: 80, event: { kind: 'company', food: 'served' } });
  assert.equal(ware.tableware_set, 'full'); assert.ok(qty(ware, 'plate') > 0);
});

t('every table type seats its own number, and the CEO kit numbers hold (12.12)', () => {
  const R = require('./ceo-rules.js')(require('../engine/rules.json'));
  for (const [t, per] of Object.entries(R.per_table)) {
    const o = E.compute({ guests: 80, event: { kind: 'company', food: 'served' }, table: t });
    assert.equal(o.per_table, per, t);
    assert.equal(qty(o, t), Math.ceil(80 / per), t);
  }
  // CEO kits: a bin per 5 guests, 70% seated at a company event, no drinks bar at a family meal
  const fam = E.compute({ guests: 60, event: { kind: 'family', food: 'buffet' } });
  assert.equal(qty(fam, 'bar'), 0); assert.equal(qty(fam, 'bin'), 12);
  const co = E.compute({ guests: 60, event: { kind: 'company', food: 'buffet' } });
  assert.equal(co.seat_pct, 70); assert.equal(qty(co, 'bar'), 3);
});

t('the CEO\'s base kits in rules.json come out of the engine (12.12)', () => {
  // rules.kits are his questionnaire packages; the engine must give the same counts.
  // Two known differences: chairs carry the 5% spare, and plates follow his dish set (3 per diner + 5%), not the kit's 1 each.
  const R = require('../engine/rules.json');
  const ev = {
    'mitzvah-20': [{ kind: 'mitzvah', food: 'buffet', season: 'summer', time: 'day', setting: 'outdoor', style: 'כפרי' }, { table: 'tb-oak', chair: 'ch-nap' }],
    'home-30': [{ kind: 'family', food: 'buffet', season: 'summer', time: 'day', setting: 'outdoor', style: 'כפרי' }, { table: 'tb-louis-160', chair: 'ch-byron' }],
    'meal-50': [{ kind: 'family', food: 'served', style: 'כפרי' }, { table: 'tb-oak', chair: 'ch-byron' }],
    'company-100': [{ kind: 'company', food: 'buffet' }, {}],
  };
  const kits = Object.entries(R.kits).filter(([k]) => k[0] !== '_');
  assert.deepEqual(kits.map(([k]) => k).sort(), Object.keys(ev).sort(), 'a new kit needs its event here');
  for (const [k, kit] of kits) {
    const [event, pick] = ev[k];
    const o = E.compute(Object.assign({ guests: kit.guests, event }, pick));
    assert.equal(event.kind, kit.kind, k);
    for (const [id, n] of Object.entries(kit.items || {})) {
      const want = id.startsWith('ch-') ? Math.ceil(n * (1 + R.spare_pct / 100))
        : id === 'plate' ? Math.ceil(n * (1 + R.spare_pct / 100)) * R.tableware.plate : n;
      assert.equal(qty(o, id), want, `${k} ${id}`);
    }
  }
  // company kit: 70% at tables, the rest on sofas, bar tables and café seating
  const co = E.compute({ guests: 100, event: { kind: 'company', food: 'buffet' } });
  assert.equal(co.seated, 70); assert.equal(co.alt, 30);
  assert.ok(qty(co, 'hibar') > 0 && co.lines.some(l => /^sofa/.test(l.id)), 'company kit: sofas and bar tables for the 30 not at tables');
});

console.log(n, 'tests passed');
