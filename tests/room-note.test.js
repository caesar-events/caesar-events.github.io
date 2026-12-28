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

const src = [line(/const fits=k=>.*;/), line(/const fitIds=ids=>.*;/), line(/const roomIds=ids=>.*;/),
  html.slice(html.indexOf('function pictured(){'), html.indexOf('\n}\n', html.indexOf('function pictured(){')) + 3)].join('\n');
const noExpr = line(/no=EXTRAS\.includes\(id\)[^;,]*/).slice(3);
const make = new Function('S', 'VZ', 'plan', 'EXTRAS', 'P', 'engQ', 'nTables', 'nChairs', 'nBar', 'TIGHT', 'ENG_OK', 'overRoom',
  src + `\nreturn {fits,fitIds,roomIds,pictured,no:id=>${noExpr}};`);
const P = { hibar: { n: 'שולחן בר' }, sofa: { n: 'ספה' }, bar: { n: 'בר' }, 'tb-oak': {}, 'tb-round': { cl: 1 }, 'ch-a': {} };
const EXTRAS = ['hibar', 'sofa', 'bar'];
const app = (o = {}) => {
  const S = Object.assign({ photo: 'blob:x', layout: '', add: { cloth: false }, pick: { table: 'tb-oak', chair: 'ch-a', x: {} } }, o.S || {});
  const room = o.room || {}, eng = o.eng || {};
  return make(S, { on: !!o.viz }, () => room, EXTRAS, P, id => eng[id] || 0, () => 5, () => 40, () => 10, !!o.tight, !!o.engOk, () => !!o.over);
};

t('an engine-added piece with no room: in the spec, not greyed out, the rep note asks to check', () => {
  const a = app({ room: { sofa: true, bar: true }, eng: { hibar: 6 } }); // no floor for the bar tables, the engine lists 6
  assert.equal(a.no('hibar'), false);
  assert.deepEqual(a.roomIds(['tb-oak', 'ch-a', 'hibar']), ['hibar']);
  assert.deepEqual(a.fitIds(['tb-oak', 'ch-a', 'hibar']), []);
});
t('a piece the customer picked, with no room and not on the list: greyed out, its own note, as before', () => {
  const a = app({ S: { pick: { table: 'tb-oak', chair: 'ch-a', x: { sofa: true } } }, room: { bar: true } });
  assert.equal(a.no('sofa'), true);
  assert.ok(!('sofa' in a.pictured()));
  assert.deepEqual(a.fitIds(['tb-oak', 'ch-a']), ['sofa']);
  assert.deepEqual(a.roomIds(['tb-oak', 'ch-a']), []);
});
t('a piece with room is never flagged', () => {
  const a = app({ room: { hibar: true, sofa: true, bar: true }, eng: { hibar: 6 } });
  assert.equal(a.no('hibar'), false);
  assert.deepEqual(a.roomIds(['hibar', 'sofa', 'bar']), []);
});
t('no notes before a photo is read or once the AI picture is on (it lays the pieces out itself)', () => {
  assert.deepEqual(app({ S: { photo: null }, eng: { hibar: 6 } }).roomIds(['hibar']), []);
  assert.deepEqual(app({ viz: true, eng: { hibar: 6 } }).roomIds(['hibar']), []);
});
t('the round table comes with its cloth: no cloth line on top, and no cloth row next to it', () => {
  const round = app({ S: { add: { cloth: true }, pick: { table: 'tb-round', chair: 'ch-a', x: {} } } });
  assert.ok(!('cloth' in round.pictured()));
  const oak = app({ S: { add: { cloth: true }, pick: { table: 'tb-oak', chair: 'ch-a', x: {} } } });
  assert.equal(oak.pictured().cloth, 5);
  assert.ok(/ADDS\.filter\(id=>!\(id==='cloth'&&P\[p\.table\]\.cl\)&&!twin\(id\)&&\(eventFits\(id\)\|\|isOn\(id\)\)\)\)\}/.test(html) && html.includes('return lgList(sh.keep,row,sh.rest>0)'), 'the add-ons list must skip the cloth row for a table that has its own'); // the list comes from addIds() since UX 23.12 (the whole catalog)
  assert.ok(html.includes("(ENG_X.includes(id)?engRow(id):row(id))"), 'lgList draws an engine-added piece with engRow and the rest with row'); // the list is in groups since design 22.12 (lgList)
  assert.ok(/'tb-round':\{[^}]*cl:1/.test(html), 'the round table is marked as coming with its cloth');
});
t('the app\'s own notes go out as ids beside the order, not inside the customer\'s note', () => {
  assert.ok(html.includes("note:noteOut()||undefined,app_notes:appNotes(specNow().lines.map(l=>l.id)),"));
  assert.ok(/const appNotes=ids=>\{const a=\{big:S\.big\|\|undefined,nofit:fitIds\(ids\),tight:roomIds\(ids\),more:siteOver\(\)\|\|undefined,photo:photoStop\(\)\|\|VZ\.code===FLOOR&&VZ\.stop!=='other'&&VZ\.stop\|\|undefined[,}]/.test(html)); // room (26.12) follows // more: site pieces past 60 (spec 23.12)
});
t('test page ?room=tight: the sample place has no floor for the bar, the bar-height table or the sofa, and the rep note names what the engine added', () => {
  assert.ok(/const TIGHT=new URLSearchParams\(location\.search\)\.get\('room'\)==='tight';/.test(html));
  const s = html.indexOf('function makePlan('), e = html.indexOf('async function askPlan(');
  const makePlan = new Function('const SEATS=8,MAXG=100;' + line(/const MORE=\{.*\};/) + line(/const num=v=>.*;/) + html.slice(s, e) + 'return makePlan;')();
  const v = new Function('return ' + line(/const TIGHT_FLOOR=\{.*\};/).slice(18, -1))();
  const p = makePlan(v);
  assert.ok(p && p.usable && p.cap >= 100, 'the tight place still seats the guests');
  assert.ok(!p.bar && !p.hibar && !p.sofa, 'no floor for the bar, the bar-height table or the sofa');
  const a = app({ S: { photo: null }, tight: true, room: { pouf: true, coffee: true }, eng: { hibar: 2, bar: 3 } });
  assert.deepEqual(a.roomIds(['tb-oak', 'ch-a', 'hibar', 'bar']), ['hibar', 'bar']);
  assert.deepEqual(app({ S: { photo: null }, eng: { hibar: 2 } }).roomIds(['hibar']), [], 'the normal sample stays quiet');
});
t('the customer sees that the rep checks a piece with no floor: specNow passes roomIds, the screen row shows ROOM_NOTE, the server marks the line', () => {
  assert.ok(html.includes("C.fromEngine(eng,{...ctx,tight:roomIds((eng.lines||[]).map(l=>l.id)),"));
  assert.ok(html.includes("${l.room?`<em class=\"spec-r\">${tu(CaesarSpec.ROOM_NOTE)}</em>`:''}"));
  const api = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'api', 'index.ts'), 'utf8');
  assert.ok(api.includes('if (app.tight?.length) for (const l of lines) if (app.tight.includes(String(l.id))) l.room = true;'));
  const spec = require('../spec/spec.js'), dl = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'api', 'deliver.ts'), 'utf8');
  assert.ok(dl.includes(`export const ROOM_NOTE = "${spec.ROOM_NOTE}";`), 'the email says the same words as the screen');
});
console.log(`${n} room note tests passed`);
