// Run: node tests/room-crowded.test.js   (no dependencies)
// The list may be big for the room (coordinator 26.12, Noam's 35 m² living room): when the photo check measured the free floor and
// the list's furniture, with room to sit and walk, would take about all of it, the customer reads ROOM_LINE under the picture (a quiet line, it
// blocks nothing), the tables and chairs carry the room note, and the rep gets both rough numbers. The list stays by guest count.
const assert = require('assert/strict'), fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..');
const E = require(R + '/engine/engine.js'), V = require(R + '/viz/room.js');
E.use(require(R + '/engine/rules.json'), require(R + '/engine/catalog.json'));
const html = fs.readFileSync(R + '/index.html', 'utf8');
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };
// sizes as engine/floor-sizes.json gives them (engine PR #862); a few pieces are enough here
const SIZES = { 'tb-oval': { w: 2.4, d: 1.2, m2: 2.88 }, 'tb-round': { w: 1.6, d: 1.6, m2: 2.01, round: true }, sofa: { w: 2, d: 0.9, m2: 1.8 }, bar: { w: 2, d: 0.7, m2: 1.4 }, fan: { w: 0.4, d: 0.4, m2: 0.16 } };
const noam = () => { const w = ['bar', 'sofa', 'arm', 'coffee', 'hibar', 'buffet']; return E.compute({ guests: 30, date: '2027-07-15', event: { kind: 'birthday', layout: 'rows', seating: 'standing', setting: 'indoor', food: 'buffet', time: 'evening' }, table: 'tb-oval', chair: 'ch-nap', want: w, mine: w }); };

t("Noam's living room: 3 oval tables, bars, a buffet and a sofa corner take far more than half of 35 m²", () => {
  const o = noam(), need = V.footprint(o, SIZES);
  assert.ok(need > 35, `about ${need} m²`); assert.equal(V.crowded(o, 35, SIZES), true);
  assert.equal(V.crowded(o, 200, SIZES), false, 'a hall of 200 m² holds it');
  assert.equal(V.crowded(o, 0, SIZES), false, 'no measured floor: no line');
});
t('a dining table counts with room for its chairs; chairs, cloths and tableware are not counted twice; with no sizes a rough size stands', () => {
  const o = E.compute({ guests: 20, event: { kind: 'family', layout: 'rows' }, table: 'tb-round', chair: 'ch-nap' });
  const tables = o.lines.find((l) => /^per_table\./.test(l.rule)).qty;
  assert.equal(V.footprint({ lines: o.lines.filter((l) => /^per_table\.|spare_pct|cloth|^tableware/.test(l.rule || '')) }, SIZES), Math.round(tables * 2.8 * 2.8));
  assert.ok(V.footprint(o) > 0, 'rough sizes without the file');
  assert.equal(V.crowded(o, 60, SIZES), false, '20 guests at round tables in 60 m² is fine');
});
t('the page: the line under the picture, the room note on the tables and chairs, both numbers to the rep, the room code loaded late', () => {
  assert.ok(html.includes("const roomNeed=()=>{const f=S.photo&&S.read&&!S.read.why&&S.read.size;if(!(f>0&&S.made))return 0;"), 'only the reading of a usable photo');
  assert.ok(html.includes("typeof roomNeed==='function'&&roomNeed()?'<p class=\"vnote\">'+tu(FIT_LINE)+'</p>'"), 'the line under the picture, in the customer\'s language');
  assert.ok(html.includes("const FIT_LINE='הרשימה גדולה יחסית למקום שצילמתם. הנציג יעזור לכם להתאים אותה למקום.'"), 'UX\'s words, no numbers for the customer');
  const L = fs.readFileSync(R + '/chat/lang.js', 'utf8'); for (const w of ['The list is large for the space you photographed. The representative will help you fit it to the space.', 'Список довольно большой для места на фото. Представитель поможет подогнать его под площадку.', 'القائمة كبيرة نسبيًا للمكان الذي صوّرتموه. سيساعدكم المندوب على ملاءمتها للمكان.']) assert.ok(L.includes(w), w);
  assert.ok(html.includes("const roomIds=ids=>(typeof roomNeed==='function'&&roomNeed())&&S.layout!=='bar'?[S.pick.table,S.pick.chair]"), 'tables and chairs carry the room note');
  assert.ok(html.includes("if(n)a.room={floor:Math.round(S.read.size),need:n}"), 'the two numbers in app_notes');
  assert.ok(html.includes("el.src='viz/room.js'") && !html.includes('<script src="viz/room.js"'), 'loaded once a floor is measured, not on the first load (speed budget)');
  assert.ok(fs.readFileSync(R + '/viz/room.js', 'utf8').includes("fetch('engine/floor-sizes.json')"), 'engine\'s sizes');
  assert.ok(!/roomNeed\(\)[^;]{0,80}(?:disabled|return false|go\('checkout'\)\s*:\s*null)/.test(html), 'nothing is blocked');
});
t('ordinary halls are not flagged: the room around each piece is already counted (round 4, 26.12)', () => {
  const FS = require(R + '/engine/floor-sizes.json');
  const hall = (g, kind) => E.compute({ guests: g, date: '2027-07-15', event: { kind, layout: 'rows', seating: 'seated', setting: 'indoor', food: 'served', time: 'evening' }, table: 'tb-round', chair: 'ch-nap' });
  assert.equal(V.crowded(hall(150, 'wedding'), 300, FS), false, '150 guests in 300 m²');
  assert.equal(V.crowded(hall(400, 'wedding'), 600, FS), false, '400 guests in 600 m²');
  assert.equal(V.crowded(hall(40, 'birthday'), 80, FS), false, '40 guests in 80 m²');
  assert.equal(V.crowded(noam(), 35, FS), true, "Noam's living room");
  assert.equal(V.crowded(hall(150, 'wedding'), 130, FS), true, '150 guests in 130 m²'); // (30.12) 10 at a round table: fewer tables, less floor
});
t('need(): the m² when crowded, else 0, with rough sizes before the file comes', () => {
  const o = noam(); assert.ok(V.need(o, 35) > 35); assert.equal(V.need(o, 300), 0); assert.equal(V.need(o, 0), 0);
});
console.log(n + ' room crowded tests passed');
