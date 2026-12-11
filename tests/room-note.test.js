// Run: node tests/room-note.test.js   (no dependencies)
// A piece with no floor for it in the customer's photo. If the engine put it on the list for the guests, it stays in the spec,
// is not greyed out on the result page, and the rep's note says to check the room with the customer. A piece the customer
// picked that is not on the list keeps the old rule (greyed out, out of the list, its own note). A table that comes with its
// own cloth (the round one) gets no cloth row and no cloth line on top.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const line = re => { const m = html.match(re); assert.ok(m, 'not found in index.html: ' + re); return m[0]; };
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };

const src = [line(/const fits=k=>.*;/), line(/const fitNote=ids=>.*;/), line(/const roomNote=ids=>.*;/),
  html.slice(html.indexOf('function pictured(){'), html.indexOf('\n}\n', html.indexOf('function pictured(){')) + 3)].join('\n');
const noExpr = line(/no=EXTRAS\.includes\(id\)[^;,]*/).slice(3);
const make = new Function('S', 'VZ', 'plan', 'EXTRAS', 'P', 'engQ', 'nTables', 'nChairs', 'nBar',
  src + `\nreturn {fits,fitNote,roomNote,pictured,no:id=>${noExpr}};`);
const P = { hibar: { n: 'שולחן בר' }, sofa: { n: 'ספה' }, bar: { n: 'בר' }, 'tb-oak': {}, 'tb-round': { cl: 1 }, 'ch-a': {} };
const EXTRAS = ['hibar', 'sofa', 'bar'];
const app = (o = {}) => {
  const S = Object.assign({ photo: 'blob:x', layout: '', add: { cloth: false }, pick: { table: 'tb-oak', chair: 'ch-a', x: {} } }, o.S || {});
  const room = o.room || {}, eng = o.eng || {};
  return make(S, { on: !!o.viz }, () => room, EXTRAS, P, id => eng[id] || 0, () => 5, () => 40, () => 10);
};

t('an engine-added piece with no room: in the spec, not greyed out, the rep note asks to check', () => {
  const a = app({ room: { sofa: true, bar: true }, eng: { hibar: 6 } }); // no floor for the bar tables, the engine lists 6
  assert.equal(a.no('hibar'), false);
  assert.equal(a.roomNote(['tb-oak', 'ch-a', 'hibar']), 'לפי הצילום ייתכן שאין מקום ל: שולחן בר, כדאי לברר עם הלקוח.');
  assert.equal(a.fitNote(['tb-oak', 'ch-a', 'hibar']), '');
});
t('a piece the customer picked, with no room and not on the list: greyed out, its own note, as before', () => {
  const a = app({ S: { pick: { table: 'tb-oak', chair: 'ch-a', x: { sofa: true } } }, room: { bar: true } });
  assert.equal(a.no('sofa'), true);
  assert.ok(!('sofa' in a.pictured()));
  assert.match(a.fitNote(['tb-oak', 'ch-a']), /לא נשאר מקום ל: ספה/);
  assert.equal(a.roomNote(['tb-oak', 'ch-a']), '');
});
t('a piece with room is never flagged', () => {
  const a = app({ room: { hibar: true, sofa: true, bar: true }, eng: { hibar: 6 } });
  assert.equal(a.no('hibar'), false);
  assert.equal(a.roomNote(['hibar', 'sofa', 'bar']), '');
});
t('no notes before a photo is read or once the AI picture is on (it lays the pieces out itself)', () => {
  assert.equal(app({ S: { photo: null }, eng: { hibar: 6 } }).roomNote(['hibar']), '');
  assert.equal(app({ viz: true, eng: { hibar: 6 } }).roomNote(['hibar']), '');
});
t('the round table comes with its cloth: no cloth line on top, and no cloth row next to it', () => {
  const round = app({ S: { add: { cloth: true }, pick: { table: 'tb-round', chair: 'ch-a', x: {} } } });
  assert.ok(!('cloth' in round.pictured()));
  const oak = app({ S: { add: { cloth: true }, pick: { table: 'tb-oak', chair: 'ch-a', x: {} } } });
  assert.equal(oak.pictured().cloth, 5);
  assert.ok(/ADDS\.filter\(id=>!\(id==='cloth'&&P\[p\.table\]\.cl\)\)\.map\(row\)/.test(html), 'the add-ons list must skip the cloth row for a table that has its own');
  assert.ok(/'tb-round':\{[^}]*cl:1/.test(html), 'the round table is marked as coming with its cloth');
});
t('the rep note goes out with the order', () => {
  assert.ok(html.includes('note:[bigNote(),fitNote(specNow().lines.map(l=>l.id)),roomNote(specNow().lines.map(l=>l.id)),'));
});
console.log(`${n} room note tests passed`);
