// Run: node --experimental-strip-types tests/viz-request-same.test.mts   (no network, nothing paid)
// Coordinator, 28.12 night: nothing untested may reach the live picture request. With SEAT_LABEL off (the default), the text
// sent with every picture must be word for word the text live sends today (release 11, visualize v32). The fixture
// tests/viz-request-today.json was written from main by this file (VIZ_SAME_WRITE=1), and this test compares to it.
// With SEAT_LABEL on, the words differ (the seat line, the end chairs, Rule 4 and the short reminder): that is the switch.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { db, resetDb, uuid } from '../tools/fake-supabase.mts';
import { makeTicket } from '../supabase/functions/visualize/ticket.ts';

const KEY = 'test-service-key-for-hmac', ENV: Record<string, string> = {};
let handler: (req: Request) => Promise<Response>;
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { handler = h; } };
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('fake picture bytes '.repeat(40))]).toString('base64');
let calls: { url: string; body: any }[] = [], seen = { tables: 3, chairs: 30 };
(globalThis as any).fetch = async (url: string, init: any = {}) => {
  const u = String(url); calls.push({ url: u, body: init.body ? JSON.parse(init.body) : null });
  if (/flash/.test(u)) return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ chairs_at_each_table: Array.from({ length: seen.tables }, () => Math.round(seen.chairs / seen.tables)), same_place: true, glitches: 'ok', arrangement: 'ok', why: '' }) }] } }] }), { status: 200 });
  if (u.startsWith('https://generativelanguage.googleapis.com/')) return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: PNG } }] } }] }), { status: 200 });
  throw new Error('unexpected fetch ' + u);
};
function reset(env: Record<string, string> = {}) {
  resetDb({ profiles: [], visualizations: [] }); calls = [];
  for (const k of Object.keys(ENV)) delete ENV[k];
  Object.assign(ENV, { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: KEY, GEMINI_API_KEY: 'g-test', FLOOR_CHECK: 'off', FLOOR_CHECK_NEXT: 'off' }, env);
}
reset();
db.serial.visualizations = 0;
await import('../supabase/functions/visualize/index.ts');
const PLACE = '/9j/' + 'A'.repeat(796);
const REF = (name: string, qty: number) => ({ name, desc: 'תיאור', qty, data: '/9j/' + 'B'.repeat(796), mime: 'image/jpeg' });
const LONG = '30 guests. Exactly 3 dining tables (count them: 3, never 2 and never 4) and 30 chairs in total: 10 chairs at 3 tables; 4 chairs on each long side and 1 at each end (4+4+1+1=10). Each dining table has a long RECTANGULAR top, never round or oval. The camera does not move.';
// the orders the phone sends most: long tables above 8, a small order, a reception, a big event (raised view), a customer's wish
const ORDERS: Record<string, any> = {
  long30: { refs: [REF('שולחן', 3), REF('כיסא', 30), REF('ספה', 1)], items: LONG, style: 'בוהו' },
  small: { refs: [REF('שולחן', 1), REF('כיסא', 4)], items: 'שולחן וכיסאות', style: '' },
  reception: { refs: [REF('שולחן', 2), REF('כיסא', 16), REF('שולחן בר', 4)], items: 'reception', style: 'לבן', reception: true },
  big: { refs: [REF('שולחן', 12), REF('כיסא', 120)], items: '120 guests. Exactly 12 dining tables.', style: '' },
  wish: { refs: [REF('שולחן', 3), REF('כיסא', 24)], items: 'שולחנות', style: '', note: 'שולחן ארוך אחד' },
};
async function texts(env: Record<string, string>, o: any, next = false) {
  reset(env); const id = uuid(); db.tables.profiles.push({ id, verified: true });
  seen = { tables: o.refs[0].qty, chairs: o.refs[1].qty };
  const body = { ticket: await makeTicket(KEY, id), place: PLACE, aspect: '4:3', job: uuid(), ...o };
  const r = await handler(new Request('https://fake.supabase.co/functions/v1/visualize' + (next ? '-next' : ''), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }));
  assert.equal(r.status, 200, await r.clone().text());
  const pic = calls.find((c) => c.url.includes('generateContent') && !/flash/.test(c.url));
  return pic!.body.contents[0].parts.filter((p: any) => typeof p.text === 'string').map((p: any) => p.text);
}
const FIX = new URL('./viz-request-today.json', import.meta.url);
const now: Record<string, string[]> = {};
// release 18 (Noam 30.12, 10 at a long table): the seat words are on by default for long tables above 8 a table; SEAT_LABEL=off gives today's request word for word
for (const [k, o] of Object.entries(ORDERS)) now[k] = await texts({ SEAT_LABEL: 'off' }, o);
if (process.env.VIZ_SAME_WRITE) { fs.writeFileSync(FIX, JSON.stringify(now, null, 1) + '\n'); console.log('written', FIX.pathname); process.exit(0); }
const today = JSON.parse(fs.readFileSync(FIX, 'utf8'));
for (const k of Object.keys(ORDERS)) assert.deepEqual(now[k], today[k], `${k}: with SEAT_LABEL off the request is word for word today's live request`);
for (const k of Object.keys(ORDERS)) assert.deepEqual(await texts({ SEAT_LABEL: 'off', SEAT_LABEL_NEXT: 'on' }, ORDERS[k]), today[k], `${k}: the test copy's switch does not reach live`);
const auto: Record<string, string[]> = {};
for (const [k, o] of Object.entries(ORDERS)) auto[k] = await texts({}, o);
for (const k of Object.keys(ORDERS)) if (k !== 'long30') assert.deepEqual(auto[k], today[k], `${k}: by default only long tables above 8 get the seat words`);
assert.deepEqual(auto.long30, await texts({ SEAT_LABEL: 'on' }, ORDERS.long30), 'by default 10 at a long table gets the same words as SEAT_LABEL=on');
assert.ok(auto.long30.some((x: string) => /one chair at the head and one at the foot/.test(x)), 'by default: the end chairs are named');
const on = await texts({ SEAT_LABEL: 'on' }, ORDERS.long30);
assert.notDeepEqual(on, today.long30, 'with SEAT_LABEL on the request changes');
assert.ok(on.some((x: string) => /one chair at the head and one at the foot/.test(x)), 'on: the end chairs are named');
assert.ok(on.some((x: string) => x.includes('Everything in the FORBIDDEN list above still holds')), 'on: the short reminder');
assert.ok(!today.long30.some((x: string) => /Everything in the FORBIDDEN list above still holds|head and one at the foot|Set the tables where the order says first/.test(x)), 'today: none of the new words');
console.log('viz-request-same: 5 orders word for word with the switch off, and the switch changes them');
