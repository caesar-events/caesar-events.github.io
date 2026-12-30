// Run: node --experimental-strip-types tests/viz-matrix.test.mts   (no dependencies)
// Every event type x seating style x layout x table x food, 10 to 100 guests (the app's range): the picture request
// (viz/viz.js plan()) keeps the engine's seating exactly, and the picture server (visualize/index.ts) reads it as meant.
// - the seats at each table add up to the guests who sit, one table per entry, never more than the table takes, no empty table
// - the order text says "Exactly N dining tables and M dining chairs", fits the server's 700 characters and keeps "Order: "
// - the dining table photo goes first and the chair photo second: the server's count check reads refs[0] and refs[1]
// - the server's text cleaner (words.ts plain()) leaves every number of the order text as it is
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { plain } from '../supabase/functions/visualize/words.ts';
const require = createRequire(import.meta.url);
const E = require('../engine/engine.js'), V = require('../viz/viz.js'), R = require('../engine/rules.json');
E.use(R, require('../engine/catalog.json'));

const nums = (s: string) => (s.match(/\d+/g) || []).join(',');
function check(o: any, v: any, opt: any, bad: (w: string) => void) {
  if (v.dining) {
    const sum = v.at.reduce((a: number, b: number) => a + b, 0);
    if (sum !== v.seated) bad(`seats at the tables add up to ${sum}, not ${v.seated}`);
    if (v.at.length !== v.tables) bad(`${v.at.length} seat counts for ${v.tables} tables`);
    if (v.per && Math.max(...v.at) > v.per) bad(`a table with ${Math.max(...v.at)} seats, more than ${v.per}`);
    if (Math.min(...v.at) < 1) bad('an empty dining table');
    if (v.seated < (o.seated || 0)) bad(`${v.seated} chairs drawn for ${o.seated} seated guests`);
    if (!new RegExp(`${v.tables} (?:round |oval )?dining tables and ${v.seated} dining chairs`).test(v.items)) bad('the counts are missing from the order text'); // the shape word: viz 25.12
    if (v.refs[0]?.id !== opt.table || v.refs[1]?.id !== opt.chair) bad(`photos start with ${v.refs[0]?.id}, ${v.refs[1]?.id}`);
  }
  if (v.items.length > 690) bad(`order text ${v.items.length} characters`);
  if (!v.items.includes('Order: ')) bad('the order list was cut off');
  if (/NaN|undefined|Infinity/.test(v.items)) bad('NaN or undefined in the order text');
  if (v.refs.length > V.MAX_REFS) bad(`${v.refs.length} photos`);
  if (nums(plain(v.items, 1600)) !== nums(v.items)) bad('the server text cleaner changed a number');
}

// the checker itself must catch what it looks for
{
  const opt = { table: 'tb-oak', chair: 'ch-byron' };
  const good = { dining: true, at: [10, 10], tables: 2, seated: 20, per: 10, refs: [{ id: 'tb-oak' }, { id: 'ch-byron' }], items: '20 guests. Exactly 2 dining tables and 20 dining chairs in total. Order: 2 × a; 20 × b' };
  const f0: string[] = []; check({ seated: 20 }, good, opt, (w) => f0.push(w)); assert.deepEqual(f0, []);
  for (const [change, want] of [
    [{ at: [10, 9] }, 'add up'], [{ at: [11, 9] }, 'more than'], [{ at: [20, 0] }, 'empty'],
    [{ refs: [{ id: 'ch-byron' }, { id: 'tb-oak' }] }, 'photos start'], [{ items: 'Exactly 2 dining tables' }, 'counts are missing'],
    [{ items: good.items + ', call 050-1234567' }, 'text cleaner'],
  ] as [object, string][]) { const f: string[] = []; check({ seated: 20 }, { ...good, ...change }, opt, (w) => f.push(w)); assert.ok(f.some((x) => x.includes(want)), want + ': ' + f.join(' | ')); }
}

const kinds = Object.keys(R.kind_profile).concat(['']);
const seatings = ['full', 'mixed', 'standing', ''], layouts = ['rows', 'long', 'bar', ''];
const tables = ['tb-oak', 'tb-round', 'tb-x', 'tb-louis-160']; // (30.12) the Louis 120 is no model: it opens on the Louis 160 (tests/ten-a-table.test.mts)
const guests = [10, 12, 15, 20, 25, 30, 40, 45, 50, 60, 75, 90, 100];
const foods = ['buffet', 'served', 'light', ''];
let n = 0, longest = 0; const fails: string[] = [];
for (const kind of kinds) for (const seating of seatings) for (const layout of layouts) for (const table of tables) for (const g of guests) for (const food of foods) {
  const ev = { kind, seating, layout, food, season: n % 2 ? 'summer' : 'winter', setting: 'outdoor', time: 'evening' };
  const opt = { table, chair: 'ch-byron' };
  const o = E.compute({ guests: g, event: ev, ...opt });
  const v = V.plan(o, { guests: g, layout, round: /round|louis-1/.test(table), tableware: true, cloth: 'white' });
  const tag = JSON.stringify({ g, kind, seating, layout, table, food });
  check(o, v, opt, (w) => { if (fails.length < 40) fails.push(w + ' · ' + tag); });
  n++; longest = Math.max(longest, v.items.length);
}
if (fails.length) { console.error(fails.join('\n')); process.exit(1); }
console.log(`picture request matrix: ${n} cases clean (longest order text ${longest} characters)`);
