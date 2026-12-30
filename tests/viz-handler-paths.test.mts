// Run: node --experimental-strip-types tests/viz-handler-paths.test.mts
// The picture function (supabase/functions/visualize/index.ts) in Node, against the in-memory database and storage
// (tools/fake-supabase.mts), with the picture engine answered here. The three paths tests/visualize-handler.test.mts
// leaves out (code team's coverage pass, 13.12): an UPDATE of the customer's own previous picture, the PREVIEW mode
// (a reply without the picture, then the small copy by fetch), and an emptying step that FAILS.
import assert from 'node:assert/strict';
import { db, resetDb, uuid, type Row } from '../tools/fake-supabase.mts';
import { makeTicket } from '../supabase/functions/visualize/ticket.ts';

const KEY = 'test-service-key-for-hmac';
const ENV: Record<string, string> = {};
let handler: (req: Request) => Promise<Response>;
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { handler = h; } };

const OUT = Buffer.from('engine picture bytes '.repeat(40)).toString('base64'); // what the engine draws
type Call = { url: string; body: any };
let calls: Call[] = [];
let engine: 'ok' | 'down' | 'blocked' = 'ok';
(globalThis as any).fetch = async (url: string, init: any = {}) => {
  const u = String(url);
  calls.push({ url: u, body: init.body ? JSON.parse(init.body) : null });
  if (/gemini-(2\.5-flash|flash-latest|3\.8-flash):generateContent/.test(u)) // the count model always "sees" too few: a second try would follow if it ran
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"chairs_at_each_table":[1]}' }] } }] }), { status: 200 });
  if (u.startsWith('https://generativelanguage.googleapis.com/')) {
    if (engine === 'down') return new Response('overloaded', { status: 503 });
    if (engine === 'blocked') return new Response(JSON.stringify({ promptFeedback: { blockReason: 'SAFETY' } }), { status: 200 });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: OUT } }] } }] }), { status: 200 });
  }
  throw new Error('unexpected fetch ' + u);
};
const pictureCalls = () => calls.filter((c) => c.url.startsWith('https://generativelanguage.googleapis.com/') && !/gemini-(2\.5-flash|flash-latest|3\.8-flash)/.test(c.url));
const countCalls = () => calls.filter((c) => /gemini-(2\.5-flash|flash-latest|3\.8-flash)/.test(c.url));

db.serial.visualizations = 0; // a growing number in the real table
function reset() {
  resetDb({ profiles: [], visualizations: [] });
  calls = []; engine = 'ok';
  for (const k of Object.keys(ENV)) delete ENV[k];
  Object.assign(ENV, { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: KEY, GEMINI_API_KEY: 'g-test', FLOOR_CHECK: 'off', FLOOR_CHECK_NEXT: 'off' });
}
reset();
await import('../supabase/functions/visualize/index.ts');
assert.ok(handler!, 'index.ts registered its handler');

const call = async (body: unknown) => {
  const r = await handler(new Request('https://fake.supabase.co/functions/v1/visualize-next', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }));
  return { status: r.status, body: await r.json() };
};
async function customer() {
  const id = uuid();
  db.tables.profiles.push({ id, verified: true });
  return { id, ticket: await makeTicket(KEY, id) };
}
const PLACE = '/9j/' + 'A'.repeat(796); // starts like a JPEG, as the phone's canvas photo does
const REF = (name: string, qty: number) => ({ name, desc: 'תיאור', qty, data: '/9j/' + 'B'.repeat(796), mime: 'image/jpeg' });
// 4 tables and 24 chairs: big enough for the table/chair count check to run on a new picture
const scene = (ticket: string, o: Row = {}) => ({ ticket, place: PLACE, aspect: '4:3', job: uuid(), refs: [REF('שולחן', 4), REF('כיסא', 24)], items: 'שולחנות וכיסאות', ...o });
const rows = () => db.tables.visualizations;
const keep = (path: string, text: string) => { const bytes = new Uint8Array(Buffer.from(text)); db.files.set('viz/' + path, bytes); return Buffer.from(bytes).toString('base64'); };
const texts = (c: Call) => (c.body.contents[0].parts as any[]).filter((p) => p.text).map((p) => p.text as string);
const pics = (c: Call) => (c.body.contents[0].parts as any[]).filter((p) => p.inline_data).map((p) => p.inline_data.data as string);

let n = 0;
const t = async (name: string, f: () => Promise<void>) => { reset(); try { await f(); } catch (e) { console.error('FAILED:', name); throw e; } n++; };

// ---- an update of the customer's own previous picture ----
await t('a change to the order edits the previous picture: edit prompt, previous picture first, no count check', async () => {
  const c = await customer(), prev = uuid();
  const prevB64 = keep(c.id + '/' + prev + '.jpg', 'the picture on screen '.repeat(30));
  const body = scene(c.ticket, { prev });
  const r = await call(body);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.updated, true); assert.equal(r.body.image, OUT); assert.equal(r.body.tries, 1);
  assert.equal(pictureCalls().length, 1);
  const tx = texts(pictureCalls()[0]);
  assert.match(tx[0], /UPDATE the PREVIOUS PICTURE/);
  assert.ok(tx.some((x) => /THE PLACE as it was photographed, for reference only/.test(x)));
  assert.match(tx[tx.length - 1], /Lay your result over the previous picture/);
  assert.ok(tx[tx.length - 1].includes('4 x שולחן; 24 x כיסא'), 'the closing check lists the new order');
  const p = pics(pictureCalls()[0]);
  assert.deepEqual(p.slice(0, 2), [prevB64, PLACE], 'previous picture first, then the photo of the place');
  assert.equal(p.length, 4, 'and one catalog photo per product');
  assert.equal(countCalls().length, 0, 'an edit is never counted or made twice');
  await new Promise((res) => setTimeout(res, 0));
  assert.deepEqual(rows().map((x) => [x.provider, x.ok]), [['gemini:update', true]]);
  assert.ok(db.files.has('viz/' + c.id + '/' + body.job + '.jpg'), 'the edited picture is stored under the new job');
});
await t('release 18: an edit carries what changed, and its count is kept beside the new picture', async () => {
  const c = await customer(), prev = uuid();
  keep(c.id + '/' + prev + '.jpg', 'the picture on screen '.repeat(30));
  keep(c.id + '/' + prev + '.n.json', JSON.stringify({ n: 2 }));
  const body = scene(c.ticket, { prev, changes: 'removed every כיסא נפוליאון לבן; added 42 x כיסא ביירון' });
  const r = await call(body);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.updated, true); assert.equal(r.body.updates_left, 2, '5 - (2 + 1)');
  const tx = texts(pictureCalls()[0]);
  assert.ok(tx[tx.length - 1].includes('What the customer changed since the previous picture (change exactly this, nothing else): removed every כיסא נפוליאון לבן; added 42 x כיסא ביירון.'));
  await new Promise((res) => setTimeout(res, 0));
  const f = db.files.get('viz/' + c.id + '/' + body.job + '.n.json');
  assert.ok(f, 'the count is stored beside the edited picture');
  assert.deepEqual(JSON.parse(Buffer.from(f!).toString()), { n: 3 });
});
await t('release 18: the sixth edit in a row is refused before any slot or picture, and a new picture starts at 5 left', async () => {
  const c = await customer(), prev = uuid();
  keep(c.id + '/' + prev + '.jpg', 'the picture on screen '.repeat(30));
  keep(c.id + '/' + prev + '.n.json', JSON.stringify({ n: 5 }));
  const r = await call(scene(c.ticket, { prev }));
  assert.equal(r.status, 429); assert.deepEqual(r.body, { error: 'updates', updates_left: 0 });
  assert.equal(pictureCalls().length, 0); assert.equal(rows().length, 0, 'no slot of the day was used');
  const n = await call(scene(c.ticket, { refs: [REF('שולחן', 1), REF('כיסא', 3)] }));
  assert.equal(n.status, 200); assert.equal(n.body.updated, false); assert.equal(n.body.updates_left, 5);
});
await t('when the previous picture is gone, a new picture is made from the order instead', async () => {
  const c = await customer();
  const r = await call(scene(c.ticket, { prev: uuid() })); // waits for it a few times (about 4.5 s) before giving up
  assert.equal(r.status, 200);
  assert.equal(r.body.updated, false);
  assert.match(texts(pictureCalls()[0])[0], /EDIT the venue photo below/);
  assert.ok(countCalls().length >= 1, 'as a new picture it gets the table/chair count check');
  assert.ok(rows().every((x) => x.provider === 'gemini:styled' && x.ok), 'its slots are logged as a new picture');
});

// ---- preview mode ----
await t('preview: the reply carries no picture, and the full picture is stored before the reply', async () => {
  const c = await customer(), body = scene(c.ticket, { preview: true, refs: [REF('שולחן', 1), REF('כיסא', 3)] }); // too small for the count check (fewer than 4 chairs)
  const r = await call(body);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.stored, true); assert.equal(r.body.id, body.job);
  assert.equal(r.body.image, undefined, 'no picture in the reply');
  assert.equal(Buffer.from(db.files.get('viz/' + c.id + '/' + body.job + '.jpg')!).toString('base64'), OUT);
  assert.deepEqual(rows().map((x) => [x.provider, x.ok]), [['gemini:styled', true]], 'settled before the reply, not in the background');
});
await t('fetch size=preview returns the kept small copy; a missing picture is 404; another customer gets nothing', async () => {
  const c = await customer(), d = await customer(), id = uuid();
  keep(c.id + '/' + id + '.jpg', 'full picture '.repeat(50));
  const small = keep(c.id + '/' + id + '.p.jpg', 'small copy '.repeat(20));
  const r = await call({ ticket: c.ticket, fetch: id, size: 'preview' });
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.image, r.body.mime, r.body.preview, r.body.id], [small, 'image/jpeg', true, id]);
  assert.equal((await call({ ticket: c.ticket, fetch: uuid(), size: 'preview' })).status, 404);
  assert.equal((await call({ ticket: d.ticket, fetch: id, size: 'preview' })).status, 404, 'pictures live in their own folder');
  assert.equal((await call({ ticket: c.ticket, fetch: 'not-an-id', size: 'preview' })).status, 400);
  assert.equal(calls.length, 0); assert.equal(rows().length, 0, 'fetching costs nothing');
});
await t('when the small copy cannot be made, the fetch fails on its own and the full picture is still there', async () => {
  // shrink() loads its image library from deno.land, which Node cannot import: the same path as a failed copy on the server
  const c = await customer(), id = uuid();
  const full = keep(c.id + '/' + id + '.jpg', 'full picture '.repeat(50));
  const r = await call({ ticket: c.ticket, fetch: id, size: 'preview' });
  assert.equal(r.status, 500); assert.equal(r.body.error, 'preview failed');
  assert.equal(db.files.has('viz/' + c.id + '/' + id + '.p.jpg'), false);
  const f = await call({ ticket: c.ticket, fetch: id });
  assert.equal(f.status, 200); assert.equal(f.body.image, full, 'the phone falls back to the full picture');
});

// ---- an emptying step that fails ----
await t('emptying fails at the engine: 502, nothing stored, and the slot still counts', async () => {
  const c = await customer(), job = uuid();
  engine = 'down';
  const r = await call({ ticket: c.ticket, clear: true, job, place: PLACE });
  assert.equal(r.status, 502); assert.equal(r.body.error, 'provider failed');
  assert.equal(db.files.has('viz/' + c.id + '/' + job + '.jpg'), false);
  assert.deepEqual(rows().map((x) => [x.provider, x.ok]), [['gemini:clear', false]]);
});
await t('emptying refused by the engine for safety: 422 blocked, nothing stored, the slot still counts', async () => {
  const c = await customer(), job = uuid();
  engine = 'blocked';
  const r = await call({ ticket: c.ticket, clear: true, job, place: PLACE });
  assert.equal(r.status, 422); assert.equal(r.body.error, 'blocked');
  assert.equal(pictureCalls().length, 1, 'a blocked answer is not tried again with another model');
  assert.equal(db.files.has('viz/' + c.id + '/' + job + '.jpg'), false);
  assert.deepEqual(rows().map((x) => [x.provider, x.ok]), [['gemini:clear', false]]);
});

console.log('viz-handler-paths: ' + n + ' passed');
