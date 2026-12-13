// Run: node tests/spec.test.cjs  (spec.js against an engine answer shaped like contract.md v1)
const assert = require('assert');
const S = require('../spec.js');
const out = {
  v: 1, rules_version: '2026-12-11-ceo-partial', profile: 'home', seat_pct: 70, guests: 50, seated: 35, alt: 15, per_table: 10, tables: 4, chairs: 37,
  lines: [
    { id: 'plates', qty: 74, group: 'tableware', name: 'צלחות', reason: '2 לכל סועד ועוד 5%', rule: 'tableware.plate', pictured: false, optional: true },
    { id: 'tb-oak', qty: 4, group: 'tables', name: 'שולחן עץ אלון ענק', reason: '35 אורחים ליד שולחנות, 10 לשולחן', rule: 'seats.tb-oak', pictured: true },
    { id: 'ch-byron', qty: 37, group: 'seating', name: 'כיסא ביירון', reason: 'כיסא לכל סועד ועוד 5%', pictured: true },
    { id: 'lounge', qty: 1, group: 'lounge', name: 'פינת ישיבה', unit: 'פינות', reason: 'פינה לכל 20 אורחים שלא ליד שולחן', pictured: true },
    { id: 'fan', qty: 0, group: 'comfort', name: 'מאוורר', reason: 'x' },
    { id: 'bin', qty: 5, group: 'service', name: 'פח', reason: '' },
  ],
  removed: [{ id: 'umb', reason: 'הלקוח הוריד' }], assumptions: ['המנכ"ל עוד לא ענה על מאווררים'],
};
const f = S.fromEngine(out, { guests: 50, picked: ['tb-oak', 'ch-byron'], nameOf: (id) => ({ umb: 'שמשייה' }[id] || id) });
assert.deepStrictEqual(f.lines.map((l) => l.id), ['tb-oak', 'ch-byron', 'lounge', 'bin', 'plates'], 'group order, zero lines dropped');
assert.strictEqual(f.lines[0].q, 4); assert.strictEqual(f.lines[0].origin, 'picked'); assert.strictEqual(f.lines[2].origin, 'auto');
assert.ok(f.lines[3].reason.length > 0, 'a line without a reason still gets one');
assert.strictEqual(f.lines[4].optional, true);
assert.strictEqual(S.qtyText(f.lines[2]), '1 פינות');
assert.deepStrictEqual(f.removed, [{ id: 'umb', name: 'שמשייה', reason: 'הלקוח הוריד' }]);
assert.strictEqual(f.assumptions.length, 1);
const spec = { no: 'K-1', guests: 50, eventType: 'ברית', ...f };
const doc = S.documentHTML(spec);
for (const t of ['שולחנות', 'כלי אוכל', 'לאישורכם', 'מה שהורדנו לבקשתכם', 'שמשייה', 'סוג האירוע']) assert.ok(doc.includes(t), t);
assert.ok(!doc.includes('המנכ"ל'), 'notes for the rep stay off the customer page');
const list = S.listHTML(spec, (l) => `<i>${l.id}</i>`);
assert.ok(list.indexOf('tb-oak') < list.indexOf('מה שהוספנו') && list.indexOf('lounge') > list.indexOf('מה שהוספנו'));
// the old app list still works
const old = S.annotate([{ id: 'ch-byron', q: 30 }, { id: 'tb-oval', q: 4 }], { guests: 30, seats: 8 });
assert.ok(old[0].reason.includes('30') && old.every((l) => l.origin === 'picked'));
console.log('spec.js ok');
