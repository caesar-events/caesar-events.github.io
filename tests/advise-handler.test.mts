// Run: node --experimental-strip-types tests/advise-handler.test.mts
// The chat function (supabase/functions/advise/index.ts) run in Node against an in-memory database
// (tools/fake-supabase.mts), with the text model (Google Gemini) answered here. tests/advise-limit.test.mts checks the
// limit logic on its own; this checks how index.ts wires it to the database: only a verified customer reaches the
// model; a slot is taken before every model call; the per-customer and whole-app limits hold, also side by side;
// usage rows written by anyone else (the api's open "event" action) never count, so they cannot switch the chat off
// for everyone (security review item 2); the test copy (advise-next) counts apart; a failed call still counts.
import assert from 'node:assert/strict';
import { db, resetDb, nextId, uuid, type Row } from '../tools/fake-supabase.mts';
import { tickets } from '../supabase/functions/advise/ticket.ts';
import { PER_DAY, ALL_PER_DAY } from '../supabase/functions/advise/limit.ts';

const KEY = 'test-service-key-for-hmac';
const ENV: Record<string, string> = { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: KEY, GEMINI_API_KEY: 'g-test' };
let handler: (req: Request) => Promise<Response>;
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { handler = h; } };

let calls: { url: string; body: any }[] = [];
let model: 'ok' | 'down' = 'ok';
(globalThis as any).fetch = async (url: string, init: any = {}) => {
  const u = String(url);
  if (!u.startsWith('https://generativelanguage.googleapis.com/')) throw new Error('unexpected fetch ' + u);
  calls.push({ url: u, body: init.body ? JSON.parse(init.body) : null });
  if (model === 'down') return new Response('overloaded', { status: 503 });
  const answer = { indoor: false, setting: 'outdoor', setting_sure: true, floor_m2: 200, seated: 60, sure: true };
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }] }), { status: 200 });
};

db.serial.events = 0; // events.id is a growing number in the real table, and the limits count rows up to their own id
function reset(env: Record<string, string> = {}) {
  resetDb({ profiles: [], events: [] });
  calls = []; model = 'ok';
  Object.assign(ENV, { GEMINI_API_KEY: 'g-test' }, env);
}
reset();
await import('../supabase/functions/advise/index.ts');
assert.ok(handler!, 'index.ts registered its handler');

const T = tickets(KEY);
const PLACE = '/9j/' + 'A'.repeat(796); // starts like a JPEG
const call = async (body: unknown, o: { next?: boolean; ip?: string; raw?: string } = {}) => {
  const r = await handler(new Request('https://fake.supabase.co/functions/v1/' + (o.next ? 'advise-next' : 'advise'), { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': o.ip || '10.0.0.1' }, body: o.raw ?? JSON.stringify(body) }));
  return { status: r.status, body: await r.json() };
};
async function customer(verified = true) {
  const id = uuid();
  db.tables.profiles.push({ id, verified });
  return { id, ticket: await T.make(id) };
}
const size = (ticket: string, o: { next?: boolean; ip?: string } = {}) => call({ ticket, size: true, place: PLACE, guests: 40, session: 's1' }, o);
const fill = (n: number, row: Row, hoursAgo = 1) => {
  const at = new Date(Date.now() - hoursAgo * 3600e3).toISOString();
  for (let i = 0; i < n; i++) db.tables.events.push({ id: nextId('events'), session: '-', props: {}, at, ...row });
};
const used = (name?: string) => db.tables.events.filter((e) => !name || e.name === name);

let n = 0;
const t = async (name: string, f: () => Promise<void>) => { reset(); try { await f(); } catch (e) { console.error('FAILED:', name); throw e; } n++; };

await t('no model key: switched off; bad json, no ticket, a forged ticket and an unverified customer get no model call', async () => {
  reset({ GEMINI_API_KEY: '' });
  assert.equal((await size('x')).status, 503);
  reset();
  assert.equal((await call(null, { raw: '{oops' })).status, 400);
  assert.equal((await call({ size: true, place: PLACE })).status, 401);
  assert.equal((await size(await tickets('another-key').make(uuid()))).status, 401);
  const c = await customer(false);
  const r = await size(c.ticket);
  assert.equal(r.status, 401); assert.equal(r.body.error, 'join first');
  assert.equal(calls.length, 0); assert.equal(used().length, 0);
});
await t('a verified customer gets an answer; the usage row keeps the model and the numbers, never the photo', async () => {
  const c = await customer();
  const r = await size(c.ticket);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.seated, 60); assert.equal(r.body.setting, 'outdoor');
  assert.equal(calls.length, 1);
  const row = used('size')[0];
  assert.ok(row, 'one size row');
  assert.equal(row.user_id, c.id); assert.ok(String(row.source).startsWith('v:'));
  assert.ok(!String(row.source).includes('10.0.0.1'), 'the address is kept only as a keyed hash');
  assert.ok(row.props.model && !row.props.pending, 'the row is settled');
  assert.ok(!JSON.stringify(row).includes(PLACE.slice(0, 50)));
});
await t('the per-customer daily limit refuses before the model and leaves no row behind', async () => {
  const c = await customer();
  fill(PER_DAY, { name: 'size', user_id: c.id, source: 'v:aaaa' });
  const r = await size(c.ticket);
  assert.equal(r.status, 429); assert.equal(r.body.error, 'limit');
  assert.equal(calls.length, 0); assert.equal(used('size').length, PER_DAY);
  const d = await customer();
  assert.equal((await size(d.ticket)).status, 200, 'another customer is not blocked');
});
await t('rows older than a day do not count', async () => {
  const c = await customer();
  fill(PER_DAY + 5, { name: 'size', user_id: c.id, source: 'v:aaaa' }, 25);
  assert.equal((await size(c.ticket)).status, 200);
});
await t('the whole-app limit counts chat turns, size checks and picks together', async () => {
  fill(ALL_PER_DAY, { name: 'chat_turn', user_id: uuid(), source: 'v:bbbb' });
  const r = await size((await customer()).ticket);
  assert.equal(r.status, 429); assert.equal(calls.length, 0);
});
await t('pause: CHAT_PER_DAY=0 refuses every model call with "paused" before the model, and the test copy has its own switch', async () => {
  ENV.CHAT_PER_DAY = '0';
  const c = await customer();
  const r = await size(c.ticket);
  assert.equal(r.status, 429); assert.equal(r.body.error, 'paused');
  assert.equal(calls.length, 0); assert.equal(used('size').length, 0, 'no row written');
  assert.equal((await size(c.ticket, { next: true })).status, 200, 'the live switch does not pause the test copy');
});
await t('pause: CHAT_PER_DAY lowers the whole-app limit, and can never raise it', async () => {
  ENV.CHAT_PER_DAY = '10';
  fill(10, { name: 'chat_turn', user_id: uuid(), source: 'v:bbbb' });
  let r = await size((await customer()).ticket);
  assert.equal(r.status, 429); assert.equal(r.body.error, 'limit');
  reset({ CHAT_PER_DAY: String(ALL_PER_DAY * 10) });
  fill(ALL_PER_DAY, { name: 'chat_turn', user_id: uuid(), source: 'v:bbbb' });
  r = await size((await customer()).ticket);
  assert.equal(r.status, 429, 'still refused at the code limit'); assert.equal(calls.length, 0);
});
await t('usage rows written by anyone else never count, so a flood of fake events cannot switch the chat off', async () => {
  // the api's open "event" action writes under its own source prefix; these are the names the chat counts
  for (const name of ['chat_turn', 'size', 'advise']) fill(ALL_PER_DAY, { name, user_id: null, source: 'e:flood' });
  const c = await customer();
  fill(PER_DAY, { name: 'size', user_id: c.id, source: 'e:flood' });
  assert.equal((await size(c.ticket)).status, 200);
});
await t('the test copy counts apart from live, both ways', async () => {
  const c = await customer();
  fill(PER_DAY, { name: 'size', user_id: c.id, source: 'v:aaaa' });
  const r = await size(c.ticket, { next: true });
  assert.equal(r.status, 200, 'live rows do not block the test copy');
  assert.equal(used('size_next').length, 1);
  db.tables.events = []; fill(ALL_PER_DAY, { name: 'chat_turn_next', user_id: uuid(), source: 'v:cccc' });
  assert.equal((await size(c.ticket)).status, 200, 'test rows do not block live');
  assert.equal((await size(c.ticket, { next: true })).status, 429);
});
await t('requests sent side by side never pass the limit together, and the earliest get the slots left', async () => {
  const c = await customer();
  fill(PER_DAY - 2, { name: 'size', user_id: c.id, source: 'v:aaaa' });
  const out = await Promise.all(Array.from({ length: 8 }, () => size(c.ticket)));
  const ok = out.filter((r) => r.status === 200).length;
  assert.equal(ok, 2, ok + ' went through; each request counts only the rows up to its own, so exactly the 2 slots left are used');
  assert.ok(out.every((r) => r.status === 200 || r.status === 429));
  assert.ok(used('size').length <= PER_DAY);
  assert.equal(calls.length, ok);
});
await t('when the limit check fails, no model call is made', async () => {
  const c = await customer();
  db.failOn = { table: 'events', op: 'insert' };
  assert.equal((await size(c.ticket)).status, 503);
  assert.equal(calls.length, 0);
});
await t('a failed model call still counts toward the day', async () => {
  const c = await customer();
  model = 'down';
  const r = await size(c.ticket);
  assert.equal(r.status, 502);
  assert.equal(used('size').length, 1); assert.equal(used('size')[0].props.failed, true);
  assert.ok(calls.length >= 1 && calls.length <= 2, 'at most the two fast models were tried');
});

// ---- abuse and cost review, 13.12 ----
await t('a "photo" that is not a picture is refused before the model', async () => {
  const c = await customer();
  for (const place of [btoa('<html>' + 'x'.repeat(700) + '</html>'), btoa('%PDF-1.7 ' + 'x'.repeat(700)), 'A'.repeat(800)]) {
    const r = await call({ ticket: c.ticket, size: true, place, guests: 40, session: 's1' });
    assert.equal(r.status, 400); assert.equal(r.body.error, 'picture');
  }
  assert.equal(calls.length, 0); assert.equal(used().length, 0);
});
await t('eight size requests at the same moment near the daily cap: only the slots left reach the model', async () => {
  const c = await customer();
  fill(PER_DAY - 3, { name: 'size', user_id: c.id, source: 'v:aaaa' });
  db.latency = 2;
  const r = await Promise.all(Array.from({ length: 8 }, () => size(c.ticket)));
  assert.equal(r.filter((x) => x.status === 200).length, 3);
  assert.equal(calls.length, 3);
  assert.equal(used('size').length, PER_DAY, 'refused requests leave no row');
});

await t('every model call caps its output, so one answer can never run to 65k paid tokens (abuse-cost-14-12)', async () => {
  const c = await customer();
  assert.equal((await size(c.ticket)).status, 200);
  assert.ok(calls.length >= 1);
  for (const x of calls) assert.equal(x.body.generationConfig.maxOutputTokens, 8192);
});

console.log('advise-handler: ' + n + ' passed');
