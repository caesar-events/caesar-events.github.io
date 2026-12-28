// The phone's short order text (CaesarViz.shortText, used by index.html): a server may keep only the first 690-700
// characters (live visualize v31 does), so the counts, the layout sentence and the cloth must always come first
// (code team, 28.12 night: tonight's words had pushed "ONE long banquet table" to about character 966).
const assert = require('node:assert/strict');
const path = require('path');
global.window = global.window || {};
require(path.join(__dirname, '../viz/viz.js'));
const V = global.window.CaesarViz || globalThis.CaesarViz;
let n = 0;
const tables = ['tb-round', 'tb-oval', 'tb-oak', 'tb-knight'];
for (const table of tables) for (const layout of ['', 'long']) for (const cloth of ['', 'sage-green']) for (const sofa of [false, true])
  for (let g = 8; g <= 200; g += 6) {
    const per = /round/.test(table) ? 10 : 8, t = Math.max(1, Math.ceil(g / per)), ch = g;
    const k = 6, area = layout !== 'long' && t > k ? { t, ch, k } : null;
    const shownT = area ? k : t, shownCh = area ? V.seatsAt(ch, t).slice(0, k).reduce((a, b) => a + b, 0) : ch;
    const s = V.shortText({ guests: g, tables: shownT, chairs: shownCh, table, layout, cloth, clothFloor: /round/.test(table), sofa, arm: sofa, coffee: sofa, area });
    const head = s.slice(0, 690), label = `${table} ${layout || 'rows'} cloth=${!!cloth} sofa=${sofa} ${g}g`;
    assert.ok(head.includes(shownT === 1 ? 'Exactly ONE dining table, never two' : `Exactly ${shownT} dining tables (count them`), 'tables count in the first 690: ' + label);
    assert.ok(head.includes(`${shownCh} chairs in total`), 'chairs count in the first 690: ' + label);
    const joins = layout === 'long' && !/round/.test(table);
    if (joins) assert.ok(head.includes('ONE long banquet table'), 'one long table in the first 690: ' + label);
    else assert.ok(head.includes(shownT === 1 ? 'Set the dining table centred' : 'Set the dining tables as one group'), 'the layout sentence in the first 690: ' + label);
    if (shownT === 1) assert.ok(!/never 0|the dining tables as one group/.test(s), 'one table reads as one table: ' + label);
    if (/round/.test(table)) assert.ok(!/ONE long banquet table|long side/.test(s), 'round tables are never joined into one long table: ' + label);
    if (cloth) assert.ok(head.includes(`wears a ${cloth} tablecloth`), 'the cloth in the first 690: ' + label);
    if (joins) assert.ok(!/side by side|do not make the tables longer/.test(s), 'no separate-tables words with one long table: ' + label);
    n++;
  }
// the per-side words and the sum reach the text
assert.match(V.shortText({ guests: 20, tables: 2, chairs: 20, table: 'tb-oval', layout: '', cloth: '' }), /4 chairs on each long side and 1 at each end \(4\+4\+1\+1=10\)/);
console.log('viz-short-text: ' + n + ' orders, the counts, layout and cloth always in the first 690 characters');
