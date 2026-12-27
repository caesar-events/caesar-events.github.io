// Run: node --experimental-strip-types tests/viz-cost-guards.test.mts
// The money guards around the picture engine, proved offline (caesar/viz-cost-guards-13-12.md). Both picture functions
// (visualize/index.ts and pano/index.ts) run against the in-memory database (tools/fake-supabase.mts), and the engine
// answers here from a script, one answer per engine call. What tests/visualize-handler.test.mts does not already show:
// - every kind of picture (emptying, the event, the 360) takes one slot from the same 15 a customer gets a day, and the 500 a day overall
// - an engine retry inside one picture (a refused shape, the fallback model) never takes a second slot
// - one slot never pays for more than two engine runs, also when replies come back empty or unreadable
// - an engine that is down is asked once, not again
// - the two functions use the same picture model, so a model switch is one word in each
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { db, nextId, resetDb, uuid } from '../tools/fake-supabase.mts';
import { makeTicket } from '../supabase/functions/visualize/ticket.ts';

const KEY = 'test-service-key-for-hmac';
const ENV: Record<string, string> = {};
let handler: (req: Request) => Promise<Response>;
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { handler = h; } };

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('engine picture '.repeat(40))]).toString('base64'); // a PNG's first bytes: the 360 stores only real pictures
type Answer = 'ok' | 'refused' | 'empty' | 'down' | 'garbled' | 'reset';
let script: Answer[] = []; // the engine's answers, in order; 'ok' once the script runs out
let calls: { url: string; model: string; body: any }[] = [];
(globalThis as any).fetch = async (url: string, init: any = {}) => {
  const u = String(url);
  if (/gemini-(2\.5-flash|flash-latest|3\.8-flash):generateContent/.test(u)) // the seat count: 1 table with its 4 chairs, as ordered (single tables are counted since 28.12)
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"chairs_at_each_table":[4]}' }] } }] }), { status: 200 });
  if (!u.startsWith('https://generativelanguage.googleapis.com/')) throw new Error('unexpected fetch ' + u);
  calls.push({ url: u, model: u.split('/models/')[1].split(':')[0], body: JSON.parse(init.body) });
  const a = script.shift() || 'ok';
  if (a === 'refused') return new Response('{"error":"unsupported setting"}', { status: 400 });
  if (a === 'down') return new Response('overloaded', { status: 503 });
  if (a === 'empty') return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'no picture' }] } }] }), { status: 200 });
  if (a === 'garbled') return new Response('<html>half a reply', { status: 200 }); // billed, but not readable
  if (a === 'reset') throw new TypeError('connection reset'); // dropped after it was sent
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: PNG } }] } }] }), { status: 200 });
};

db.serial.visualizations = 0;
function reset(env: Record<string, string> = {}) {
  resetDb({ profiles: [], visualizations: [] });
  calls = []; script = [];
  for (const k of Object.keys(ENV)) delete ENV[k];
  Object.assign(ENV, { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: KEY, GEMINI_API_KEY: 'g-test', FLOOR_CHECK: 'off', FLOOR_CHECK_NEXT: 'off' }, env);
}
reset();
await import('../supabase/functions/visualize/index.ts');
const handlers: Record<string, (req: Request) => Promise<Response>> = { visualize: handler! };
await import('../supabase/functions/pano/index.ts');
handlers.pano = handler!;

const send = async (fn: 'visualize' | 'pano', body: unknown) => {
  const r = await handlers[fn](new Request('https://fake.supabase.co/functions/v1/' + fn, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }));
  await new Promise((res) => setTimeout(res, 0)); // the usage row is settled in the background
  return { status: r.status, body: await r.json() };
};
async function customer() {
  const id = uuid();
  db.tables.profiles.push({ id, verified: true });
  return { id, ticket: await makeTicket(KEY, id) };
}
const PLACE = '/9j/' + 'A'.repeat(796);
const REF = (name: string, qty: number) => ({ name, desc: 'תיאור', qty, data: '/9j/' + 'B'.repeat(796), mime: 'image/jpeg' });
const scene = (ticket: string) => ({ ticket, place: PLACE, aspect: '4:3', job: uuid(), refs: [REF('שולחן', 1), REF('כיסא', 4)], items: 'שולחן וכיסאות' });
const clearing = (ticket: string) => ({ ticket, clear: true, job: uuid(), place: PLACE, aspect: '4:3' });
const picture = (c: { id: string }) => { const id = uuid(); db.files.set('viz/' + c.id + '/' + id + '.jpg', new Uint8Array(1000).fill(3)); return id; };
const pano = (c: { id: string; ticket: string }) => send('pano', { ticket: c.ticket, source: picture(c) });
const rows = () => db.tables.visualizations;
const fill = (n: number) => { const at = new Date(Date.now() - 3600e3).toISOString(); for (let i = 0; i < n; i++) db.tables.visualizations.push({ id: nextId('visualizations'), who: 'user:' + uuid(), provider: 'gemini:styled', ms: 1, ok: true, at }); };

let n = 0;
const t = async (name: string, f: () => Promise<void>) => { reset(); try { await f(); } catch (e) { console.error('FAILED:', name); throw e; } n++; };

// ---- the per-customer limit of 15 ----
await t('emptying, event pictures and 360 views all come out of the same 15 a day; the 16th of any kind is refused before the engine', async () => {
  const c = await customer();
  for (let i = 0; i < 5; i++) {
    assert.equal((await send('visualize', clearing(c.ticket))).status, 200);
    assert.equal((await send('visualize', scene(c.ticket))).status, 200);
    assert.equal((await pano(c)).status, 200);
  }
  assert.equal(rows().length, 15); assert.equal(calls.length, 15);
  for (const [what, r] of [['event picture', await send('visualize', scene(c.ticket))], ['emptying', await send('visualize', clearing(c.ticket))], ['360', await pano(c)]] as const) {
    assert.equal(r.status, 429, what); assert.equal(r.body.error, 'daily limit', what);
  }
  assert.equal(calls.length, 15, 'nothing refused reached the engine'); assert.equal(rows().length, 15, 'refused slots are handed back');
  const d = await customer();
  assert.equal((await send('visualize', scene(d.ticket))).status, 200, 'another customer is not affected');
});

// ---- the site-wide limit of 500 ----
await t('the 500 a day overall count 360 views too; at 500 every customer is refused before the engine', async () => {
  fill(498);
  const a = await customer(), b = await customer();
  assert.equal((await send('visualize', scene(a.ticket))).status, 200);
  assert.equal((await pano(b)).status, 200, 'the 500th is a 360');
  const c = await customer();
  for (const r of [await send('visualize', scene(c.ticket)), await send('visualize', clearing(c.ticket)), await pano(c)]) {
    assert.equal(r.status, 429); assert.equal(r.body.error, 'daily limit');
  }
  assert.equal(calls.length, 2); assert.equal(rows().length, 500);
});

// ---- retries inside one picture ----
await t('a shape the engine refuses is tried again with fewer settings, in the same slot', async () => {
  const c = await customer();
  script = ['refused', 'refused'];
  const r = await send('visualize', scene(c.ticket));
  assert.equal(r.status, 200); assert.equal(calls.length, 3);
  assert.deepEqual(rows().map((x) => [x.provider, x.ok]), [['gemini:styled', true]], 'one slot');
});
await t('the fallback model counts the same: one slot, whichever model drew the picture', async () => {
  const c = await customer();
  script = ['refused', 'refused', 'refused'];
  const r = await send('visualize', scene(c.ticket));
  assert.equal(r.status, 200);
  assert.deepEqual(calls.map((x) => x.model), ['gemini-nano-banana-3', 'gemini-nano-banana-3', 'gemini-nano-banana-3', 'gemini-3-pro-image'], 'Pro is the second model (27.12)');
  assert.equal(rows().length, 1); assert.equal(rows()[0].ok, true);
  for (let i = 0; i < 14; i++) await send('visualize', scene(c.ticket));
  assert.equal((await send('visualize', scene(c.ticket))).status, 429, 'and it was one of the 15');
});
await t('when Pro refuses too, the fast model is last, still one slot', async () => {
  const c = await customer();
  script = ['refused', 'refused', 'refused', 'refused'];
  assert.equal((await send('visualize', scene(c.ticket))).status, 200);
  assert.deepEqual(calls.map((x) => x.model), ['gemini-nano-banana-3', 'gemini-nano-banana-3', 'gemini-nano-banana-3', 'gemini-3-pro-image', 'gemini-3.1-flash-image']);
  assert.equal(rows().length, 1);
});
await t('the plain GET says which model the code draws with, and only yes or no for the GEMINI_IMAGE_MODEL setting', async () => {
  reset({});
  let d = await (await handlers.visualize(new Request('https://x.test/functions/v1/visualize', { method: 'GET' }))).json();
  assert.equal(d.model, 'gemini-nano-banana-3'); assert.equal(d.model_setting_overrides, false);
  reset({ GEMINI_IMAGE_MODEL: 'gemini-other-image' });
  const raw = await (await handlers.visualize(new Request('https://x.test/functions/v1/visualize', { method: 'GET' }))).text();
  d = JSON.parse(raw); assert.equal(d.model_setting_overrides, true); assert.ok(!raw.includes('gemini-other-image'), 'the setting\'s value is never shown');
  reset({});
});
await t('replies with no picture are billed, so a picture stops after two of them: one slot, at most two paid runs', async () => {
  const c = await customer();
  script = ['empty', 'empty', 'ok'];
  const r = await send('visualize', scene(c.ticket));
  assert.equal(r.status, 502); assert.equal(calls.length, 2);
  assert.deepEqual(rows().map((x) => x.ok), [false], 'the slot counts, since it was paid');
});
await t('an engine that is down is asked once, not again; the slot still counts', async () => {
  const c = await customer();
  script = ['down'];
  assert.equal((await send('visualize', scene(c.ticket))).status, 502);
  assert.equal(calls.length, 1); assert.equal(rows().length, 1);
});
await t('a reply that cannot be read, or a connection dropped after sending, ends the picture: no second run', async () => {
  const c = await customer();
  for (const a of ['garbled', 'reset'] as Answer[]) {
    calls = []; script = [a];
    assert.equal((await send('visualize', scene(c.ticket))).status, 502, a);
    assert.equal(calls.length, 1, a);
  }
  assert.equal(rows().length, 2);
});
await t('360: a refused shape is tried in the next shape, in the same slot', async () => {
  const c = await customer();
  script = ['refused'];
  assert.equal((await pano(c)).status, 200);
  assert.equal(calls.length, 2); assert.deepEqual(rows().map((x) => [x.provider, x.ok]), [['gemini:pano', true]]);
});
await t('360: at most two paid runs per slot, also when replies are empty, unreadable or dropped', async () => {
  for (const a of ['empty', 'garbled', 'reset'] as Answer[]) {
    reset();
    const c = await customer();
    script = [a, a, a];
    const r = await pano(c);
    assert.equal(r.status, 502, a); assert.equal(calls.length, 2, a + ': ' + calls.length + ' engine runs');
    assert.deepEqual(rows().map((x) => x.ok), [false], a);
  }
});

// ---- the model ----
await t('both functions draw with the same model, and the GEMINI_IMAGE_MODEL secret overrides it in both', async () => {
  const word = (f: string) => readFileSync(new URL('../supabase/functions/' + f + '/index.ts', import.meta.url), 'utf8').match(/^const IMAGE_MODEL = "([^"]+)";$/m)?.[1];
  assert.ok(word('visualize'), 'visualize names its model in one line');
  assert.equal(word('pano'), word('visualize'), 'pano uses the same model as visualize');
  const c = await customer();
  await send('visualize', scene(c.ticket)); await pano(c);
  assert.deepEqual(calls.map((x) => x.model), [word('visualize'), word('visualize')]);
  reset({ GEMINI_IMAGE_MODEL: 'gemini-other-image' });
  const d = await customer();
  await send('visualize', scene(d.ticket)); await pano(d);
  assert.deepEqual(calls.map((x) => x.model), ['gemini-other-image', 'gemini-other-image']);
});

console.log(`ok ${n} cost guard tests passed`);
