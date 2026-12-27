// Run: node --experimental-strip-types tests/viz-slot-back.test.mts
// When Google is down (it answers 5xx) and nothing was billed for the picture, the customer gets their daily slot back
// (coordinator decision 13.12; caesar/viz-cost-guards-13-12.md). The row stays, renamed "returned:user:<id>", so the
// cost report keeps it and it still counts toward the site-wide 500; it no longer counts toward the customer's 15.
// A failure that was or may have been billed (a reply with no picture, a refusal for safety, a dropped connection) still counts.
import assert from 'node:assert/strict';
import { db, nextId, resetDb, uuid } from '../tools/fake-supabase.mts';
import { makeTicket } from '../supabase/functions/visualize/ticket.ts';

const KEY = 'test-service-key-for-hmac';
const ENV: Record<string, string> = {};
let handler: (req: Request) => Promise<Response>;
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { handler = h; } };

const PNG = Buffer.from('engine picture '.repeat(40)).toString('base64');
type Answer = 'ok' | 'refused' | 'empty' | 'down' | 'blocked' | 'reset' | 'credit';
let script: Answer[] = []; // the picture engine's answers, in order; 'ok' once the script runs out
let calls = 0;
let seen: number[] = []; // what the seat count "sees" (chairs at each table)
(globalThis as any).fetch = async (url: string) => {
  const u = String(url);
  if (/gemini-(2\.5-flash|flash-latest|3\.8-flash):generateContent/.test(u))
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ chairs_at_each_table: seen }) }] } }] }), { status: 200 });
  if (!u.startsWith('https://generativelanguage.googleapis.com/')) throw new Error('unexpected fetch ' + u);
  calls++;
  const a = script.shift() || 'ok';
  if (a === 'refused') return new Response('{}', { status: 400 });
  if (a === 'down') return new Response('overloaded', { status: 503 });
  if (a === 'credit') return new Response(JSON.stringify({ error: { code: 402, message: 'prepayment credits are depleted' } }), { status: 402 });
  if (a === 'empty') return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'none' }] } }] }), { status: 200 });
  if (a === 'blocked') return new Response(JSON.stringify({ promptFeedback: { blockReason: 'SAFETY' } }), { status: 200 });
  if (a === 'reset') throw new TypeError('connection reset');
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: PNG } }] } }] }), { status: 200 });
};

db.serial.visualizations = 0;
function reset() {
  resetDb({ profiles: [], visualizations: [] });
  calls = 0; script = []; seen = [];
  for (const k of Object.keys(ENV)) delete ENV[k];
  Object.assign(ENV, { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: KEY, GEMINI_API_KEY: 'g-test', FLOOR_CHECK: 'off', FLOOR_CHECK_NEXT: 'off' });
}
reset();
await import('../supabase/functions/visualize/index.ts');
const handlers: Record<string, (req: Request) => Promise<Response>> = { visualize: handler! };
await import('../supabase/functions/pano/index.ts');
handlers.pano = handler!;

const send = async (fn: 'visualize' | 'pano', body: unknown, next = false) => {
  const r = await handlers[fn](new Request('https://fake.supabase.co/functions/v1/' + fn + (next ? '-next' : ''), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }));
  await new Promise((res) => setTimeout(res, 0));
  return { status: r.status, body: await r.json() };
};
async function customer() {
  const id = uuid();
  db.tables.profiles.push({ id, verified: true });
  return { id, ticket: await makeTicket(KEY, id) };
}
const PLACE = '/9j/' + 'A'.repeat(796);
const REF = (name: string, qty: number) => ({ name, desc: 'תיאור', qty, data: '/9j/' + 'B'.repeat(796), mime: 'image/jpeg' });
const scene = (ticket: string, big = false) => ({ ticket, place: PLACE, aspect: '4:3', job: uuid(), refs: big ? [REF('שולחן', 4), REF('כיסא', 24)] : [REF('שולחן', 1), REF('כיסא', 4)], items: 'שולחן וכיסאות' });
const clearing = (ticket: string) => ({ ticket, clear: true, job: uuid(), place: PLACE, aspect: '4:3' });
const pano = (c: { id: string; ticket: string }, next = false) => { const id = uuid(); db.files.set('viz/' + c.id + '/' + id + '.jpg', new Uint8Array(1000).fill(3)); return send('pano', { ticket: c.ticket, source: id }, next); };
const rows = () => db.tables.visualizations;
const mine = (c: { id: string }) => rows().filter((r) => r.who === 'user:' + c.id).length;
const fill = (who: string, n: number) => { const at = new Date(Date.now() - 3600e3).toISOString(); for (let i = 0; i < n; i++) db.tables.visualizations.push({ id: nextId('visualizations'), who, provider: 'gemini:styled', ms: 1, ok: true, at }); };

let n = 0;
const t = async (name: string, f: () => Promise<void>) => { reset(); try { await f(); } catch (e) { console.error('FAILED:', name); throw e; } n++; };

await t('Google down on an event picture: the customer sees the failure and gets the slot back; the row stays for the report', async () => {
  const c = await customer();
  script = ['down'];
  const r = await send('visualize', scene(c.ticket));
  assert.equal(r.status, 502); assert.equal(r.body.error, 'provider failed');
  assert.equal(calls, 1, 'still asked once, not again');
  assert.deepEqual(rows().map((x) => [x.who, x.provider, x.ok]), [['returned:user:' + c.id, 'gemini:styled', false]]);
  assert.equal(mine(c), 0);
});
await t('Google AI credit run out (402, 21.12): the phone is told pictures are paused, no other model is tried, the slot comes back', async () => {
  const c = await customer();
  script = ['credit'];
  const r = await send('visualize', scene(c.ticket));
  assert.equal(r.status, 429); assert.equal(r.body.error, 'paused', 'the calm "not available right now", not "try again"');
  assert.equal(calls, 1, 'no other model is tried: none can answer until the credit is topped up');
  assert.equal(mine(c), 0, 'the slot comes back');
  script = ['credit'];
  const e = await send('visualize', clearing(c.ticket));
  assert.equal(e.status, 429); assert.equal(e.body.error, 'paused', 'emptying the photo says the same');
  assert.equal(mine(c), 0);
});
await t('a customer with 14 used and a picture lost to Google down can still make their 15th, and not a 16th', async () => {
  const c = await customer();
  fill('user:' + c.id, 14);
  script = ['down'];
  assert.equal((await send('visualize', scene(c.ticket))).status, 502);
  assert.equal((await send('visualize', scene(c.ticket))).status, 200, 'the slot came back');
  assert.equal((await send('visualize', scene(c.ticket))).status, 429);
});
await t('emptying and the 360 give the slot back the same way', async () => {
  const c = await customer();
  script = ['down'];
  assert.equal((await send('visualize', clearing(c.ticket))).status, 502);
  script = ['down'];
  assert.equal((await pano(c)).status, 502);
  assert.deepEqual(rows().map((x) => [x.who, x.provider]), [['returned:user:' + c.id, 'gemini:clear'], ['returned:user:' + c.id, 'gemini:pano']]);
  assert.equal(mine(c), 0);
});
await t('a shape refused first (not billed) and then Google down still gives the slot back', async () => {
  const c = await customer();
  script = ['refused', 'down'];
  assert.equal((await send('visualize', scene(c.ticket))).status, 502);
  script = ['refused', 'down'];
  assert.equal((await pano(c)).status, 502);
  assert.equal(mine(c), 0); assert.equal(rows().length, 2);
});
await t('a billed reply with no picture before Google went down keeps the slot counted', async () => {
  const c = await customer();
  script = ['empty', 'down'];
  assert.equal((await send('visualize', scene(c.ticket))).status, 502);
  script = ['empty', 'down'];
  assert.equal((await pano(c)).status, 502);
  assert.equal(mine(c), 2, 'both counted');
});
await t('a safety refusal, an empty pair and a dropped connection keep counting: they were or may have been billed', async () => {
  const c = await customer();
  for (const s of [['blocked'], ['empty', 'empty'], ['reset']] as Answer[][]) { script = s; assert.notEqual((await send('visualize', scene(c.ticket))).status, 200); }
  assert.equal(mine(c), 3);
});
await t('the second try after a low seat count gives its own slot back when Google is down; the first picture is kept', async () => {
  const c = await customer();
  seen = [2]; // far fewer chairs than the 24 ordered
  script = ['ok', 'down'];
  const r = await send('visualize', scene(c.ticket, true));
  assert.equal(r.status, 200); assert.equal(r.body.tries, 1);
  assert.deepEqual(rows().map((x) => [x.who, x.ok]), [['user:' + c.id, true], ['returned:user:' + c.id, false]]);
});
await t('a returned slot still counts toward the 500 a day overall (live), so the site cap stays strict', async () => {
  fill('user:' + uuid(), 499);
  const a = await customer(), b = await customer();
  script = ['down'];
  assert.equal((await send('visualize', scene(a.ticket))).status, 502);
  assert.equal(rows().length, 500);
  assert.equal((await send('visualize', scene(b.ticket))).status, 429, 'the returned row is the 500th');
  assert.equal((await pano(b)).status, 429);
});
await t('the test copy marks its returned rows "next:" too: they count toward the test totals, never live', async () => {
  const c = await customer();
  script = ['down'];
  assert.equal((await send('visualize', scene(c.ticket), true)).status, 502);
  script = ['down'];
  assert.equal((await pano(c, true)).status, 502);
  assert.deepEqual(rows().map((x) => x.who), ['next:returned:user:' + c.id, 'next:returned:user:' + c.id]);
  fill('user:' + uuid(), 499);
  assert.equal((await send('visualize', scene(c.ticket))).status, 200, 'live still has its 500th slot');
});

await t('at most 5 slots come back to one customer in 24 hours; after that Google down counts, so one customer cannot drain the site-wide 500', async () => {
  const c = await customer();
  for (let i = 0; i < 4; i++) { script = ['down']; assert.equal((await send('visualize', scene(c.ticket))).status, 502); }
  script = ['down']; assert.equal((await pano(c)).status, 502, 'the 360 shares the same 5');
  assert.equal(mine(c), 0); assert.equal(rows().filter((r) => r.who === 'returned:user:' + c.id).length, 5);
  script = ['down']; assert.equal((await send('visualize', scene(c.ticket))).status, 502);
  script = ['down']; assert.equal((await pano(c)).status, 502);
  assert.equal(mine(c), 2, 'the 6th and 7th count toward the 15');
  const d = await customer();
  script = ['down']; await send('visualize', scene(d.ticket));
  assert.equal(mine(d), 0, 'another customer still gets theirs back');
});
await t('if the give-back lookup fails, the slot counts as usual', async () => {
  const c = await customer();
  script = ['down'];
  const f = (globalThis as any).fetch; // the lookup runs after the engine call, so database reads start failing from that moment
  (globalThis as any).fetch = async (u: string, i: any) => { const r = await f(u, i); if (String(u).includes('generativelanguage')) db.failOn = { table: 'visualizations', op: 'select' }; return r; };
  try { assert.equal((await send('visualize', scene(c.ticket))).status, 502); }
  finally { (globalThis as any).fetch = f; db.failOn = {}; }
  assert.equal(mine(c), 1);
});
await t('360: a dropped connection (may be billed) then Google down keeps the slot counted', async () => {
  const c = await customer();
  script = ['reset', 'down'];
  assert.equal((await pano(c)).status, 502);
  assert.equal(mine(c), 1);
});

console.log(`ok ${n} slot-back tests passed`);
