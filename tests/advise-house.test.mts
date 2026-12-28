// Run: node --experimental-strip-types tests/advise-house.test.mts
// The house furniture (coordinator 28.12): the demo's rule chat and the server pick the same set for the same event: a
// company event the business set, a wedding the classic set, anything else the white set. The model leaves it only when the
// customer's own words ask for other furniture. The model is answered here (fake answers), so nothing paid is called.
import assert from 'node:assert/strict';
import { db, resetDb, uuid } from '../tools/fake-supabase.mts';
import { tickets } from '../supabase/functions/advise/ticket.ts';
import { promises, orders, unsafe, white, styleAsk } from '../supabase/functions/advise/guard.ts';
import { readFileSync } from 'node:fs';
import { HOUSE, houseOf, ownFurniture } from '../supabase/functions/advise/house.ts';

const KEY = 'test-service-key-for-hmac';
const ENV: Record<string, string> = { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: KEY, GEMINI_API_KEY: 'g-test' };
let handler: (req: Request) => Promise<Response>;
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { handler = h; } };

let calls: { url: string; body: any }[] = [];
let usage: object | undefined; // Google's token counts on every answer, when a test sets them
let answers: (object | string | number)[] = []; // what the model says, one per call: an object (JSON), raw text, or an HTTP status
(globalThis as any).fetch = async (url: string, init: any = {}) => {
  const u = String(url);
  if (!u.startsWith('https://generativelanguage.googleapis.com/')) throw new Error('unexpected fetch ' + u);
  calls.push({ url: u, body: init.body ? JSON.parse(init.body) : null });
  const a = answers.length ? answers.shift()! : 503;
  if (typeof a === 'number') return new Response('err', { status: a });
  const text = typeof a === 'string' ? a : JSON.stringify(a);
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }], usageMetadata: usage }), { status: 200 });
};
const promptOf = (i: number) => calls[i].body.contents[0].parts[0].text as string;

db.serial.events = 0;
const CATALOG0 = [
  { id: 'ch-a', kind: 'chair', name: 'כיסא לואי', active: true, sort: 1 }, { id: 'ch-b', kind: 'chair', name: 'כיסא בר', active: true, sort: 2 },
  { id: 'tb-a', kind: 'table', name: 'שולחן אלון', active: true, sort: 3 }, { id: 'tb-hi', kind: 'table', name: 'שולחן בר גבוה', active: true, sort: 4 },
  { id: 'umb', kind: 'extra', name: 'שמשייה', active: true, sort: 5 }, { id: 'bed', kind: 'extra', name: 'מיטת שיזוף', active: true, sort: 6 },
  { id: 'bar', kind: 'extra', name: 'בר', active: true, sort: 7 }, { id: 'old', kind: 'extra', name: 'ישן', active: false, sort: 8 },
];
function reset() { usage = undefined; resetDb({ profiles: [], events: [], products: CATALOG0.map((p) => ({ ...p })) }); calls = []; answers = []; }
reset();
await import('../supabase/functions/advise/index.ts');
assert.ok(handler!, 'index.ts registered its handler');

const T = tickets(KEY);
async function customer() { const id = uuid(); db.tables.profiles.push({ id, verified: true }); return { id, ticket: await T.make(id) }; }
const call = async (body: unknown) => {
  const r = await handler(new Request('https://fake.supabase.co/functions/v1/advise', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '10.0.0.1' }, body: JSON.stringify(body) }));
  return { status: r.status, body: await r.json() };
};
const APP = [{ q: 'איזה אירוע?', a: 'ברית', by: 'app' }, { q: 'כמה אורחים?', a: '40', by: 'app' }];
const chat = (ticket: string, turns: object[] = APP, more: object = {}) => call({ ticket, chat: true, guests: 40, session: 's1', turns, ...more });
const done = (o: object = {}) => ({ done: true, chair: 'ch-a', table: 'tb-a', extras: ['bar'], cloth: true, cloth_color: 'sage', reason: 'בחרנו לכם שולחן אלון עם כיסא לואי.', layout: 'rows', profile: { kind: 'brit', time: 'day', season: 'summer' }, ...o });


const CATALOG = [
  ...['ch-nap', 'ch-napblk', 'ch-louis', 'ch-byron'].map((id, i) => ({ id, kind: 'chair', name: 'כיסא ' + id, active: true, sort: i })),
  ...['tb-oval', 'tb-round', 'tb-knight', 'tb-oak'].map((id, i) => ({ id, kind: 'table', name: 'שולחן ' + id, active: true, sort: 10 + i })),
  { id: 'bar', kind: 'extra', name: 'בר', active: true, sort: 20 },
];
function resetH() { resetDb({ profiles: [], events: [], products: CATALOG.map((p) => ({ ...p })) }); calls = []; answers = []; }

let n = 0;
// the same three sets as the page's STYLES
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
for (const [k, s] of [['white', 'greek'], ['business', 'business'], ['classic', 'classic']]) {
  const m = html.match(new RegExp(` ${s}:\\{[^\\n]*?chair:'([^']+)',table:'([^']+)',cloth:(true|false)`));
  assert.ok(m, s); assert.deepEqual(HOUSE[k], { chair: m![1], table: m![2], cloth: m![3] === 'true' }, k + ' matches STYLES.' + s); n++;
}
// the same rule as the page's kindStyle
const chatJs = readFileSync(new URL('../chat/chat.js', import.meta.url), 'utf8');
assert.ok(chatJs.includes("kd==='company'||/חברה|עובדים|צוות/.test(t)?'business':kd==='wedding'||/חתונה/.test(t)?'classic':''"), 'the page keeps the same rule');
assert.ok(chatJs.includes("base:houseBase()"), 'and sends its set');
for (const [base, kind, words, want] of [[undefined, 'company', '', 'business'], [undefined, '', 'אירוע לעובדים', 'business'], [undefined, 'wedding', '', 'classic'], [undefined, '', 'свадьба в саду', 'classic'],
  [undefined, 'birthday', 'יום הולדת לאמא', 'white'], ['classic', 'birthday', '', 'classic'], ['greek', 'company', '', 'business'], [undefined, '', '', 'white'], ['constructor', 'wedding', '', 'classic'], ['__proto__', 'company', '', 'business'], ['toString', '', '', 'white'], ['hasOwnProperty', '', '', 'white']] as const) { assert.equal(houseOf(base, kind, words), want, `${kind} ${words}`); n++; }
for (const [w, own] of [['יום הולדת בחצר, מזנון', false], ['בא לנו שולחן אבירים', true], ['סגנון בוהו', true], ['white chairs please', true], ['день рождения в саду', false], ['حفلة في الحديقة', false], ['хотим круглые столы', true], ['ושולחן לעוגה', false], ['שולחנות בר גבוהים', false], ['стол для торта', false], ['طاولة للكعكة', false]] as const) { assert.equal(ownFurniture(w), own, w); n++; }
// the server: the model's birthday pick (ch-byron + tb-oak) becomes the white set; a company the business set; the customer's own words keep the model's
const ONE = (a: string) => [{ q: 'ספרו לי על האירוע שלכם', a }, { q: 'איך מגישים את האוכל?', a: 'מזנון' }];
const pick = (kind: string) => ({ chair: 'ch-byron', table: 'tb-oak', extras: ['bar'], cloth: false, cloth_color: 'white', reason: 'בחרנו לכם כיסא ביירון עם שולחן אלון.', profile: { kind, time: 'evening', season: 'summer', setting: 'outdoor', food: 'buffet' } });
for (const [a, kind, base, chair, table, cloth] of [['יום הולדת 60 לאמא בחצר', 'birthday', 'white', 'ch-nap', 'tb-oval', true], ['ערב גיבוש לעובדים', 'company', 'business', 'ch-napblk', 'tb-round', true],
  ['חתונה קטנה בגינה', 'wedding', undefined, 'ch-louis', 'tb-knight', true], ['יום הולדת, בלי מפות', 'birthday', 'white', 'ch-nap', 'tb-oval', false], ['יום הולדת עם שולחן אלון וכיסאות ביירון', 'birthday', 'white', 'ch-byron', 'tb-oak', false]] as const) {
  resetH(); const c = await customer(); answers = [pick(kind)];
  const r = await call({ ticket: c.ticket, guests: 40, session: 's1', answers: ONE(a), ...(base ? { base } : {}) });
  assert.equal(r.status, 200, a); assert.equal(r.body.chair, chair, a); assert.equal(r.body.table, table, a); assert.equal(r.body.cloth, cloth, a + ': cloth');
  if (chair !== 'ch-byron') assert.ok(!/ביירון|אלון/.test(r.body.reason), 'the sentence never names the model\'s own pieces: ' + r.body.reason);
  assert.ok(promptOf(0).includes(`The house furniture for this event is chair ${HOUSE[houseOf(base, '', a + ' ')].chair}`), 'the model is told the house set');
  assert.ok(!/יווני|greek/i.test(JSON.stringify(r.body)), 'never Greek'); n++;
}
// the focused chat's finish too
{ resetH(); const c = await customer(); answers = [{ done: true, ...pick('birthday'), layout: 'rows', style: 'לבן', wish: '' }];
  const r = await call({ ticket: c.ticket, chat: true, finish: true, guests: 40, session: 's1', base: 'white', turns: [{ q: 'ספרו לי על האירוע שלכם', a: 'יום הולדת בחצר', by: 'app' }] });
  assert.equal(r.body.chair, 'ch-nap'); assert.equal(r.body.table, 'tb-oval'); n++; }
console.log(`advise house set: ${n} checks passed`);
