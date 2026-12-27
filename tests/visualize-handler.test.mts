// Run: node --experimental-strip-types tests/visualize-handler.test.mts
// The picture functions (supabase/functions/visualize/index.ts and pano/index.ts) run in Node against an in-memory database and storage
// (tools/fake-supabase.mts), with the picture engine (Google Gemini) and Caesar's photo site answered here.
// Each picture costs money, so this checks the guards around the engine: only a signed-up, verified customer gets
// a picture; the daily limits per customer and overall hold, also for requests sent side by side; the test copy
// (visualize-next) counts apart from live; a customer reads only their own pictures; product photos are fetched
// only from Caesar's site; customer text loses addresses before it reaches the engine.
// The panorama function (supabase/functions/pano/index.ts) shares the same table and limits, so it is checked here too.
import assert from 'node:assert/strict';
import { db, nextId, resetDb, uuid, type Row } from '../tools/fake-supabase.mts';
import { makeTicket } from '../supabase/functions/visualize/ticket.ts';

const KEY = 'test-service-key-for-hmac';
const ENV: Record<string, string> = {};
let handler: (req: Request) => Promise<Response>;
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { handler = h; } };

// ---- the outside world: the picture engine and Caesar's photo site ----
const MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]); // a PNG's first bytes, so a reply passes the picture check
const PNG = Buffer.concat([MAGIC, Buffer.from('fake picture bytes '.repeat(40))]).toString('base64');
const PNG2 = Buffer.concat([MAGIC, Buffer.from('second picture bytes '.repeat(40))]).toString('base64'); // what the engine draws from its second picture call on
let seenNext: { tables: number; chairs: number; same?: boolean; lm?: string[] }[] = []; // when set, each count call takes the next entry (first picture, then second)
type Call = { url: string; init: any; body: any };
let calls: Call[] = [];
let engine: 'ok' | 'down' | 'blocked' | 'leaky' | 'text' | 'broken' = 'ok';
let hold: Promise<void> | null = null;
let failPictureAt = 0; // when set, that picture call (1 = the first) gets a 503 from the engine
let seen: { tables: number; chairs: number; same?: boolean; lm?: string[] } = { tables: 0, chairs: 0 }; // what the fast count model "sees"; 0 tables = too few; same: whether the picture kept the photo's place
let placeAns: any = { same: null }; // what the place-check function answers, or 'down'
let floorAns: unknown = null; // what the floor check (floor.ts) answers, or 'down'
(globalThis as any).fetch = async (url: string, init: any = {}) => {
  const u = String(url);
  calls.push({ url: u, init, body: init.body ? JSON.parse(init.body) : null });
  if (/flash[a-z-]*:generateContent/.test(u) && String(init.body).includes('rental event furniture')) { // the floor check (floor.ts)
    if (floorAns === 'down') return new Response('overloaded', { status: 503 });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(floorAns) }] } }] }), { status: 200 });
  }
  if (u.includes('gemini-2.5-flash:generateContent')) {
    if (seenNext.length) seen = seenNext.shift()!;
    const arr = Array.from({ length: seen.tables }, () => Math.round(seen.chairs / Math.max(1, seen.tables)));
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ chairs_at_each_table: arr, ...((seen as any).big ? { too_big: (seen as any).big } : {}), ...(seen.same === undefined ? {} : { same_place: seen.same }), ...((seen as any).cloth ? { cloth: (seen as any).cloth } : {}), ...(seen.lm ? { landmarks: seen.lm.map((kept, i) => ({ what: 'landmark ' + i, kept })) } : {}) }) }] } }] }), { status: 200 });
  }
  if (u.startsWith('https://generativelanguage.googleapis.com/')) {
    if (hold) await hold; // a test can keep the engine "working" while a second request comes in
    if (failPictureAt && pictureCalls().length === failPictureAt) return new Response('overloaded', { status: 503 });
    if (engine === 'down') return new Response('overloaded', { status: 503 });
    if (engine === 'leaky') return new Response('overloaded for key=AIzaSyFAKEFAKEFAKE1234 see https://quota.example.com/p?token=abc123 or owner@example.com', { status: 503 });
    if (engine === 'text' || engine === 'broken') { // a reply that is not a picture, or one whose picture data cannot be read
      const data = engine === 'text' ? Buffer.from('I cannot draw this room, but here is a description '.repeat(5)).toString('base64') : 'iVBORw0KGgoAAAAN' + '!'.repeat(40);
      return new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ inlineData: { mimeType: 'image/png', data } }] } }] }), { status: 200 });
    }
    if (engine === 'blocked') return new Response(JSON.stringify({ promptFeedback: { blockReason: 'SAFETY' } }), { status: 200 });
    const data = pictureCalls().length > 1 ? PNG2 : PNG;
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data } }] } }] }), { status: 200 });
  }
  if (u.includes('/functions/v1/place-check')) { // the place-check function (27.12 night)
    if (placeAns === 'down') throw new Error('place-check unreachable');
    return new Response(JSON.stringify(placeAns), { status: 200 });
  }
  if (new URL(u).hostname === 'caesarevents.com') {
    if (u.endsWith('.html')) return new Response('<html>not a picture</html>', { status: 200, headers: { 'content-type': 'text/html' } });
    return new Response(new Uint8Array(2000).fill(7), { status: 200, headers: { 'content-type': 'image/jpeg' } });
  }
  throw new Error('unexpected fetch ' + u);
};
const floorCalls = () => calls.filter((c) => c.url.includes('flash') && String(c.init.body).includes('rental event furniture'));
const pictureCalls = () => calls.filter((c) => c.url.includes('generateContent') && !/flash(-lite|-latest)?:|flash-lite|flash-latest/.test(c.url));
const siteCalls = () => calls.filter((c) => !c.url.startsWith('https://generativelanguage.googleapis.com/'));

db.serial.visualizations = 0; // visualizations.id is a growing number in the real table, and the limits count rows up to their own id
function reset(env: Record<string, string> = {}) {
  resetDb({ profiles: [], visualizations: [] });
  calls = []; placeAns = { same: null }; engine = 'ok'; hold = null; failPictureAt = 0; seen = { tables: 0, chairs: 0 }; seenNext = []; floorAns = null;
  for (const k of Object.keys(ENV)) delete ENV[k];
  Object.assign(ENV, { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: KEY, GEMINI_API_KEY: 'g-test', FLOOR_CHECK: 'off', FLOOR_CHECK_NEXT: 'off', VIZ_STEPS: 'one', VIZ_STEPS_NEXT: 'one' }, env); // one step unless a test asks for two (two is the default live, 27.12)
}
reset();
const VZM = await import('../supabase/functions/visualize/index.ts');
const handlers: Record<string, (req: Request) => Promise<Response>> = { visualize: handler! };
await import('../supabase/functions/pano/index.ts');
handlers.pano = handler!;
assert.ok(handlers.visualize && handlers.pano && handlers.visualize !== handlers.pano, 'both functions registered their handler');

const call = async (body: unknown, o: { next?: boolean; raw?: string; fn?: 'visualize' | 'pano' } = {}) => {
  const fn = o.fn || 'visualize';
  const r = await handlers[fn](new Request('https://fake.supabase.co/functions/v1/' + fn + (o.next ? '-next' : ''), { method: 'POST', headers: { 'content-type': 'application/json' }, body: o.raw ?? JSON.stringify(body) }));
  return { status: r.status, body: await r.json() };
};
async function customer(verified = true) {
  const id = uuid();
  db.tables.profiles.push({ id, verified });
  return { id, ticket: await makeTicket(KEY, id) };
}
const PLACE = '/9j/' + 'A'.repeat(796); // a "photo" that passes the size and base64 checks
const REF = (name: string, qty: number, o: Row = {}) => ({ name, desc: 'תיאור', qty, data: '/9j/' + 'B'.repeat(796), mime: 'image/jpeg', ...o });
const scene = (ticket: string, o: Row = {}) => ({ ticket, place: PLACE, aspect: '4:3', job: uuid(), refs: [REF('שולחן', 1), REF('כיסא', 4)], items: 'שולחן וכיסאות', style: 'בוהו', ...o });
const rows = (who?: string) => db.tables.visualizations.filter((r) => !who || r.who === who);
const fill = (who: string, n: number, hoursAgo = 1) => {
  const at = new Date(Date.now() - hoursAgo * 3600e3).toISOString();
  for (let i = 0; i < n; i++) db.tables.visualizations.push({ id: nextId('visualizations'), who, provider: 'gemini:styled', ms: 1, ok: true, at });
};

let n = 0;
const t = async (name: string, f: () => Promise<void>) => { reset(); try { await f(); } catch (e) { console.error('FAILED:', name); throw e; } n++; };

// ---- who can ask ----
await t('bad json, a missing ticket, a forged ticket and an unverified customer get no picture', async () => {
  assert.equal((await call(null, { raw: '{oops' })).status, 400);
  assert.equal((await call({ place: PLACE })).status, 401);
  const forged = (await makeTicket('another-key', uuid()));
  assert.equal((await call(scene(forged))).status, 401);
  const c = await customer(false);
  const r = await call(scene(c.ticket));
  assert.equal(r.status, 401); assert.equal(r.body.error, 'join first');
  const stranger = await makeTicket(KEY, uuid()); // a good ticket for someone with no profile
  assert.equal((await call(scene(stranger))).status, 401);
  assert.equal(calls.length, 0, 'the engine was never called');
  assert.equal(rows().length, 0);
});
await t('a large event: the raised view is low and keeps the photo\'s landmarks (viz 27.12 night)', async () => {
  reset(); const c = await customer();
  const r = await call(scene(c.ticket, { refs: [REF('שולחן', 5), REF('כיסא', 48)] }));
  assert.equal(r.status, 200);
  const txt = pictureCalls()[0].body.contents[0].parts.filter((p: any) => p.text).map((p: any) => p.text).join('\n');
  assert.match(txt, /This is a LARGE event/); assert.match(txt, /2 to 3 metres/); assert.doesNotMatch(txt, /3 to 5 metres|low drone/);
  assert.match(txt, /Every landmark of the venue photo .* stays at its own place in the frame/);
});
await t('a request with no photo, or a photo that is not base64, is refused before the engine', async () => {
  const c = await customer();
  assert.equal((await call(scene(c.ticket, { place: undefined }))).body.error, 'no picture');
  assert.equal((await call(scene(c.ticket, { place: '<script>'.repeat(100) }))).body.error, 'no picture');
  assert.equal(calls.length, 0); assert.equal(rows().length, 0);
});

// ---- a picture, and where it is kept ----
await t('a verified customer gets a picture; it is stored in their own folder and logged once', async () => {
  const c = await customer(), body = scene(c.ticket);
  const r = await call(body);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.image, PNG); assert.equal(r.body.id, body.job);
  assert.ok(db.files.has('viz/' + c.id + '/' + body.job + '.jpg'));
  assert.equal(rows().length, 1);
  assert.deepEqual([rows()[0].who, rows()[0].provider, rows()[0].ok], ['user:' + c.id, 'gemini:styled', true]);
  assert.equal(pictureCalls()[0].init.headers['x-goog-api-key'], 'g-test');
});
await t('emptying the place stores the emptied photo in the customer folder and counts as one picture', async () => {
  const c = await customer(), job = uuid();
  const r = await call({ ticket: c.ticket, clear: true, job, place: PLACE });
  assert.equal(r.status, 200); assert.equal(r.body.cleared, true);
  assert.ok(db.files.has('viz/' + c.id + '/' + job + '.jpg'));
  assert.deepEqual(rows().map((x) => x.provider), ['gemini:clear']);
});
await t('a customer reads only their own pictures, by an id that must be a UUID', async () => {
  const a = await customer(), b = await customer(), id = uuid();
  db.files.set('viz/' + b.id + '/' + id + '.jpg', new Uint8Array(1000).fill(1));
  assert.equal((await call({ ticket: a.ticket, fetch: id })).status, 404, 'another customer\'s picture is not found');
  const own = await call({ ticket: b.ticket, fetch: id });
  assert.equal(own.status, 200); assert.equal(own.body.provider, 'stored');
  for (const bad of ['../' + b.id + '/' + id, b.id + '/' + id, id + '.p', '*'])
    assert.equal((await call({ ticket: a.ticket, fetch: bad })).body.error, 'id', bad);
  assert.equal(calls.length, 0);
});
await t('a picture from another customer cannot be used as the emptied photo or the previous picture', async () => {
  const a = await customer(), b = await customer(), theirs = uuid();
  db.files.set('viz/' + b.id + '/' + theirs + '.jpg', new Uint8Array(1000).fill(9));
  const r = await call(scene(a.ticket, { base: theirs }));
  assert.equal(r.status, 200); assert.equal(r.body.on_emptied, false, 'the other customer\'s photo was not read');
  const sent = JSON.stringify(pictureCalls()[0].body);
  assert.ok(!sent.includes(Buffer.from(new Uint8Array(1000).fill(9)).toString('base64').slice(0, 40)));
});

// ---- the money guards ----
await t('the 16th live picture of the day is refused, before the engine, and leaves no row behind', async () => {
  const c = await customer();
  fill('user:' + c.id, 15);
  const r = await call(scene(c.ticket));
  assert.equal(r.status, 429); assert.equal(r.body.error, 'daily limit');
  assert.equal(pictureCalls().length, 0); assert.equal(rows().length, 15);
  assert.equal((await call({ ticket: c.ticket, clear: true, job: uuid(), place: PLACE })).status, 429, 'emptying counts too');
});
await t('pictures older than a day do not count', async () => {
  const c = await customer();
  fill('user:' + c.id, 40, 25);
  assert.equal((await call(scene(c.ticket))).status, 200);
});
await t('the test copy allows 30 a day and counts apart from live, both ways', async () => {
  const c = await customer();
  fill('user:' + c.id, 15); // live is full
  const r = await call(scene(c.ticket), { next: true });
  assert.equal(r.status, 200, 'live pictures do not block the test copy');
  assert.equal(rows('next:user:' + c.id).length, 1);
  fill('next:user:' + c.id, 29); // the test copy is full
  assert.equal((await call(scene(c.ticket), { next: true })).status, 429);
  db.tables.visualizations = db.tables.visualizations.filter((x) => x.who.startsWith('next:'));
  assert.equal((await call(scene(c.ticket))).status, 200, 'test pictures do not block live');
});
await t('the overall live limit (500 a day) holds across customers; test pictures do not count toward it', async () => {
  for (let i = 0; i < 500; i++) fill('next:user:' + uuid(), 1);
  const c = await customer();
  assert.equal((await call(scene(c.ticket))).status, 200, '500 test pictures leave live open');
  for (let i = 0; i < 499; i++) fill('user:' + uuid(), 1);
  const r = await call(scene((await customer()).ticket));
  assert.equal(r.status, 429); assert.equal(r.body.error, 'daily limit');
  assert.equal(pictureCalls().length, 1, 'only the first request reached the engine');
});
// ---- the pause switch (caesar incident playbook): PICTURES_PER_DAY can only lower the code's 500, and 0 pauses ----
await t('pause: PICTURES_PER_DAY=0 refuses pictures and 360 views with "paused", before the engine, leaving no row; the test copy goes on', async () => {
  ENV.PICTURES_PER_DAY = '0';
  const c = await customer(), pic = uuid();
  const r = await call(scene(c.ticket));
  assert.equal(r.status, 429); assert.equal(r.body.error, 'paused');
  assert.equal((await call({ ticket: c.ticket, clear: true, job: uuid(), place: PLACE })).body.error, 'paused', 'emptying is paused too');
  db.files.set('viz/' + c.id + '/' + pic + '.jpg', new Uint8Array(1000).fill(3));
  const p = await call({ ticket: c.ticket, source: pic }, { fn: 'pano' });
  assert.equal(p.status, 429); assert.equal(p.body.error, 'paused');
  assert.equal(pictureCalls().length, 0); assert.equal(rows().length, 0);
  assert.equal((await call(scene(c.ticket), { next: true })).status, 200, 'the live switch does not pause the test copy');
  ENV.PICTURES_PER_DAY_NEXT = '0';
  assert.equal((await call(scene(c.ticket), { next: true })).body.error, 'paused', 'the test copy has its own switch');
});
await t('pause: a lower PICTURES_PER_DAY holds as the site-wide limit', async () => {
  ENV.PICTURES_PER_DAY = '3';
  for (let i = 0; i < 3; i++) fill('user:' + uuid(), 1);
  const r = await call(scene((await customer()).ticket));
  assert.equal(r.status, 429); assert.equal(r.body.error, 'daily limit'); assert.equal(pictureCalls().length, 0);
});
await t('pause: PICTURES_PER_DAY can never raise the code\'s 500, and a typo keeps 500', async () => {
  for (const v of ['100000', '501', ' 9999 ', 'abc', '-1', '1e9', '']) {
    reset({ PICTURES_PER_DAY: v });
    for (let i = 0; i < 500; i++) fill('user:' + uuid(), 1);
    const r = await call(scene((await customer()).ticket));
    assert.equal(r.status, 429, 'refused at 500 with PICTURES_PER_DAY=' + JSON.stringify(v)); assert.equal(r.body.error, 'daily limit');
  }
  assert.equal(pictureCalls().length, 0);
});
await t('requests sent side by side never pass the daily limit together', async () => {
  const c = await customer();
  fill('user:' + c.id, 12);
  const out = await Promise.all(Array.from({ length: 8 }, () => call(scene(c.ticket))));
  const ok = out.filter((r) => r.status === 200).length;
  assert.ok(ok <= 3, ok + ' pictures went through');
  assert.ok(out.every((r) => r.status === 200 || r.status === 429));
  assert.ok(rows('user:' + c.id).length <= 15, rows('user:' + c.id).length + ' rows');
  assert.equal(pictureCalls().length, ok);
});
await t('when the limit check itself fails, no picture is made', async () => {
  const c = await customer();
  db.failOn = { table: 'visualizations', op: 'insert' };
  const r = await call(scene(c.ticket));
  assert.equal(r.status, 503); assert.equal(pictureCalls().length, 0);
});
await t('a failed or blocked picture still counts toward the day', async () => {
  const c = await customer();
  engine = 'down';
  assert.equal((await call(scene(c.ticket))).status, 502);
  engine = 'blocked';
  assert.equal((await call(scene(c.ticket))).status, 422);
  assert.deepEqual(rows().map((x) => x.ok), [false, false], 'both attempts are logged as failed and counted');
});
await t('the second try after a low seat count needs its own slot; at the limit the first picture is kept', async () => {
  const c = await customer();
  seen = { tables: 1, chairs: 2 }; // far fewer than ordered
  const order = scene(c.ticket, { refs: [REF('שולחן', 6), REF('כיסא', 48)] });
  let r = await call(order);
  assert.equal(r.status, 200); assert.equal(r.body.tries, 2, 'with room left a second picture is made');
  assert.equal(rows().length, 2);
  reset(); const d = await customer();
  seen = { tables: 1, chairs: 2 };
  fill('user:' + d.id, 14);
  r = await call(scene(d.ticket, { refs: [REF('שולחן', 6), REF('כיסא', 48)] }));
  assert.equal(r.status, 200); assert.equal(r.body.tries, 1, 'no second picture past the limit');
  assert.equal(pictureCalls().length, 1); assert.equal(rows('user:' + d.id).length, 15);
});

await t('too many chairs is a fault too: a second try, and the picture nearer the order is kept (Noam 26.12: 21 ordered, 26 drawn)', async () => {
  const settled = () => new Promise((r) => setTimeout(r, 20));
  const ordered = { refs: [REF('שולחן', 3), REF('כיסא', 21)] };
  let c = await customer();
  seenNext = [{ tables: 3, chairs: 27 }, { tables: 3, chairs: 21 }]; // the fake counts the same at each table: 9, 9, 9
  let r = await call(scene(c.ticket, ordered)); await settled();
  assert.equal(r.status, 200); assert.equal(r.body.tries, 2, 'a second picture is made');
  const second = pictureCalls()[1]; assert.ok(second && JSON.stringify(second.body).includes('showed about 27 dining chairs, although exactly 21 were ordered'), 'the second try says so');
  assert.ok(JSON.stringify(second.body).includes('Too many chairs is as wrong as too few'));
  assert.equal(r.body.image, PNG2, 'the second picture, with the ordered 21, is kept');
  reset(); c = await customer();
  seenNext = [{ tables: 3, chairs: 27 }, { tables: 3, chairs: 30 }];
  r = await call(scene(c.ticket, ordered)); await settled();
  assert.equal(r.body.tries, 2); assert.equal(r.body.image, PNG, 'a second picture further from the order is dropped');
  reset(); c = await customer();
  seenNext = [{ tables: 3, chairs: 24 }];
  r = await call(scene(c.ticket, ordered)); await settled();
  assert.equal(r.body.tries, 1, 'a few chairs over (24 for 21) is within what the count can tell: no second picture');
});
await t('the place rule forbids a boundary the photo does not have (a bamboo fence appeared, 26.12)', async () => {
  const c = await customer();
  await call(scene(c.ticket, { refs: [REF('שולחן', 1), REF('כיסא', 4)] }));
  assert.ok(JSON.stringify(pictureCalls()[0].body).includes('Never add a boundary that is not in the photo: no new fence, wall, screen, hedge'));
});
await t('after the seat check, the picture that shows more seats is the one returned and stored; a second one with far too many is not', async () => {
  const bytes = (b64: string) => Buffer.from(b64, 'base64');
  const settled = () => new Promise((r) => setTimeout(r, 20));
  const ordered = { refs: [REF('שולחן', 6), REF('כיסא', 48)] };
  let c = await customer(), body = scene(c.ticket, ordered);
  seenNext = [{ tables: 1, chairs: 2 }, { tables: 6, chairs: 48 }];
  let r = await call(body); await settled();
  assert.equal(r.status, 200); assert.equal(r.body.tries, 2);
  const checks = calls.filter((x) => x.url.includes('gemini-2.5-flash:generateContent'));
  assert.ok(checks.length >= 1 && checks.every((x) => x.body.generationConfig.maxOutputTokens === 4096), 'the seat check caps its output (thinking counts inside it)');
  assert.ok(checks.every((x) => JSON.stringify(x.body).includes('NEW in the SECOND image')), "with the customer's photo beside it, only the tables new in the picture are counted");
  assert.equal(r.body.image, PNG2, 'the second picture shows more seats, so the customer gets it');
  assert.deepEqual(db.files.get('viz/' + c.id + '/' + body.job + '.jpg'), new Uint8Array(bytes(PNG2)), 'and it is the one kept for the rep');
  reset(); c = await customer(); body = scene(c.ticket, ordered);
  seenNext = [{ tables: 2, chairs: 12 }, { tables: 1, chairs: 4 }];
  r = await call(body); await settled();
  assert.equal(r.body.tries, 2); assert.equal(r.body.image, PNG, 'a second picture with fewer seats is dropped');
  assert.deepEqual(db.files.get('viz/' + c.id + '/' + body.job + '.jpg'), new Uint8Array(bytes(PNG)));
  reset(); c = await customer(); body = scene(c.ticket, ordered);
  seenNext = [{ tables: 1, chairs: 2 }, { tables: 6, chairs: 80 }];
  r = await call(body); await settled();
  assert.equal(r.body.image, PNG, 'more than half again the ordered chairs is not believed');
  assert.deepEqual(db.files.get('viz/' + c.id + '/' + body.job + '.jpg'), new Uint8Array(bytes(PNG)));
});

// ---- what goes out ----
await t('product photos are fetched only over https from Caesar\'s site, never following a redirect', async () => {
  const c = await customer();
  const urls = ['https://caesarevents.com/wp-content/a.jpg', 'http://caesarevents.com/b.jpg', 'https://evil.example/c.jpg',
    'https://caesarevents.com.evil.example/d.jpg', 'https://caesarevents.com:8443/e.jpg', 'https://169.254.169.254/latest/meta-data',
    'https://user@caesarevents.com/f.jpg', 'file:///etc/passwd', 'https://caesarevents.com/page.html'];
  const r = await call(scene(c.ticket, { refs: urls.map((url, i) => ({ name: 'פריט ' + i, qty: 1, url })) }));
  assert.equal(r.status, 200);
  const fetched = siteCalls().map((x) => x.url);
  assert.deepEqual(fetched.sort(), ['https://caesarevents.com/page.html', 'https://caesarevents.com/wp-content/a.jpg', 'https://user@caesarevents.com/f.jpg'].sort());
  assert.ok(siteCalls().every((x) => x.init.redirect === 'error'));
  assert.equal(r.body.photos, 2, 'the html page is not used as a photo');
});
await t('customer text reaches the engine without addresses, phone numbers or price signs', async () => {
  const c = await customer();
  await call(scene(c.ticket, { items: 'שולחן ליד www.spam.example ובקרו ב https://x.co/y', note: 'התקשרו 050-1234567 או a@b.co, 50% הנחה ₪', style: 'בוהו http://x.io', refs: [REF('כיסא evil.com', 2)] }));
  const prompt = JSON.stringify(pictureCalls()[0].body);
  for (const bad of ['spam.example', 'x.co', 'https://', '1234567', 'a@b.co', '%', '₪', 'evil.com', 'x.io']) assert.ok(!prompt.includes(bad), bad);
});
await t('with no engine key no money is spent: the stand-in answers and nothing is logged', async () => {
  reset({ GEMINI_API_KEY: '' });
  const c = await customer();
  const r = await call(scene(c.ticket));
  assert.equal(r.status, 200); assert.equal(r.body.provider, 'mock');
  assert.equal(calls.length, 0); assert.equal(rows().length, 0);
});

// ---- the panorama (supabase/functions/pano), the same money guards ----
const pano = (ticket: string, source: string, next = false) => call({ ticket, source }, { fn: 'pano', next });
await t('panorama: only a verified customer, only from their own picture, with a UUID source', async () => {
  const a = await customer(), b = await customer(false), pic = uuid();
  db.files.set('viz/' + a.id + '/' + pic + '.jpg', new Uint8Array(1000).fill(3));
  assert.equal((await pano(b.ticket, pic)).status, 401, 'unverified');
  assert.equal((await pano('nope', pic)).status, 401);
  assert.equal((await pano(a.ticket, '../' + a.id + '/' + pic)).body.error, 'source');
  db.tables.profiles.find((p) => p.id === b.id)!.verified = true;
  const r = await pano(b.ticket, pic); // b asks for a's picture
  assert.equal(r.status, 404); assert.equal(r.body.error, 'no picture');
  assert.equal(calls.length, 0); assert.equal(rows().length, 0, 'no slot taken without a picture');
});
await t('panorama: made once, stored in the own folder, then returned without a new slot', async () => {
  const c = await customer(), pic = uuid();
  db.files.set('viz/' + c.id + '/' + pic + '.jpg', new Uint8Array(1000).fill(3));
  const r = await pano(c.ticket, pic);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(db.files.has('viz/' + c.id + '/' + pic + '-pano.jpg'));
  assert.deepEqual(rows().map((x) => [x.who, x.provider, x.ok]), [['user:' + c.id, 'gemini:pano', true]]);
  const again = await pano(c.ticket, pic);
  assert.equal(again.body.stored, true); assert.equal(pictureCalls().length, 1); assert.equal(rows().length, 1);
});
await t('panorama: shares the daily limit with pictures, live and test counted apart', async () => {
  const c = await customer(), pic = uuid();
  db.files.set('viz/' + c.id + '/' + pic + '.jpg', new Uint8Array(1000).fill(3));
  fill('user:' + c.id, 15);
  const r = await pano(c.ticket, pic);
  assert.equal(r.status, 429); assert.equal(rows().length, 15, 'the refused slot is removed'); assert.equal(pictureCalls().length, 0);
  assert.equal((await pano(c.ticket, pic, true)).status, 200, 'the test copy counts apart');
  db.tables.visualizations = []; for (let i = 0; i < 500; i++) fill('user:' + uuid(), 1);
  db.files.delete('viz/' + c.id + '/' + pic + '-pano.jpg');
  assert.equal((await pano(c.ticket, pic)).status, 429, 'the overall live limit holds');
});
await t('panorama: the test copy has its own higher limit of 30 a day, the live one stays at 15', async () => {
  const c = await customer(), pic = uuid();
  db.files.set('viz/' + c.id + '/' + pic + '.jpg', new Uint8Array(1000).fill(3));
  fill('next:user:' + c.id, 29);
  assert.equal((await pano(c.ticket, pic, true)).status, 200, '30th test picture is allowed');
  db.files.delete('viz/' + c.id + '/' + pic + '-pano.jpg');
  const r = await pano(c.ticket, pic, true);
  assert.equal(r.status, 429, 'the 31st is not'); assert.equal(rows('next:user:' + c.id).length, 30, 'the refused slot is removed');
  fill('user:' + c.id, 15);
  assert.equal((await pano(c.ticket, pic)).status, 429, 'live stays at 15');
});
await t('panorama: a second ask while the first is still being made waits for it and pays nothing (second ask after the first reached the engine)', async () => {
  const c = await customer(), pic = uuid(), who = 'user:' + c.id;
  db.files.set('viz/' + c.id + '/' + pic + '.jpg', new Uint8Array(1000).fill(3));
  db.tables.visualizations.push({ id: nextId('visualizations'), who, provider: 'gemini:pano:pending:' + pic, ms: 0, ok: false, at: new Date(Date.now() - 60e3).toISOString() });
  const r = await pano(c.ticket, pic);
  assert.equal(r.status, 202); assert.equal(r.body.pending, true);
  assert.equal(pictureCalls().length, 0, 'no second engine call');
  assert.equal(rows(who).length, 1, 'its own slot was handed back');
  const other = uuid(); db.files.set('viz/' + c.id + '/' + other + '.jpg', new Uint8Array(1000).fill(4));
  assert.equal((await pano(c.ticket, other)).status, 200, 'another picture is not held up');
});
await t('panorama: a pending row older than the longest run no longer blocks (a crash), nor does one of another customer', async () => {
  const c = await customer(), d = await customer(), pic = uuid();
  db.files.set('viz/' + c.id + '/' + pic + '.jpg', new Uint8Array(1000).fill(3));
  db.tables.visualizations.push({ id: nextId('visualizations'), who: 'user:' + c.id, provider: 'gemini:pano:pending:' + pic, ms: 0, ok: false, at: new Date(Date.now() - 4 * 60e3).toISOString() });
  db.tables.visualizations.push({ id: nextId('visualizations'), who: 'user:' + d.id, provider: 'gemini:pano:pending:' + pic, ms: 0, ok: false, at: new Date().toISOString() });
  const r = await pano(c.ticket, pic);
  assert.equal(r.status, 200); assert.equal(pictureCalls().length, 1);
  assert.equal(rows('user:' + c.id).at(-1)!.provider, 'gemini:pano', 'the finished row no longer reads as in flight');
});
// with the unique index on pending 360 rows (migration 20261213_pano_pending_unique.sql), the second claim fails with 23505
const panoIndex = () => { db.unique.visualizations = (a, b) => a.who === b.who && a.provider === b.provider && /^gemini:pano:pending:/.test(String(b.provider)); };
await t('panorama with the unique index: a pending row still being made makes the second ask wait (202) and pays nothing', async () => {
  const c = await customer(), pic = uuid(), who = 'user:' + c.id;
  db.files.set('viz/' + c.id + '/' + pic + '.jpg', new Uint8Array(1000).fill(3));
  panoIndex();
  db.tables.visualizations.push({ id: nextId('visualizations'), who, provider: 'gemini:pano:pending:' + pic, ms: 0, ok: false, at: new Date(Date.now() - 60e3).toISOString() });
  const r = await pano(c.ticket, pic);
  assert.equal(r.status, 202, JSON.stringify(r.body)); assert.equal(r.body.pending, true);
  assert.equal(pictureCalls().length, 0, 'no engine call');
  assert.deepEqual(rows(who).map((x) => x.provider), ['gemini:pano:pending:' + pic], 'the row being made is left alone');
});
await t('panorama with the unique index: a pending row a crash left behind is marked stale (still counted) and the 360 is made', async () => {
  const c = await customer(), pic = uuid(), who = 'user:' + c.id;
  db.files.set('viz/' + c.id + '/' + pic + '.jpg', new Uint8Array(1000).fill(3));
  panoIndex();
  db.tables.visualizations.push({ id: nextId('visualizations'), who, provider: 'gemini:pano:pending:' + pic, ms: 0, ok: false, at: new Date(Date.now() - 4 * 60e3).toISOString() });
  const r = await pano(c.ticket, pic);
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(pictureCalls().length, 1);
  assert.deepEqual(rows(who).map((x) => x.provider), ['gemini:pano:stale', 'gemini:pano'], 'the crashed claim stays, renamed, so it still counts toward the day');
  fill(who, 13); db.files.delete('viz/' + c.id + '/' + pic + '-pano.jpg');
  assert.equal((await pano(c.ticket, pic)).status, 429, 'the stale row counts: 15 rows today, so the next 360 is over the limit');
});
await t('panorama: if the in-flight lookup fails, nothing is paid and the slot is handed back', async () => {
  const c = await customer(), pic = uuid(), who = 'user:' + c.id;
  db.files.set('viz/' + c.id + '/' + pic + '.jpg', new Uint8Array(1000).fill(3));
  db.failOn = { table: 'visualizations', op: 'select' };
  const r = await pano(c.ticket, pic);
  db.failOn = {};
  assert.equal(r.status, 503); assert.equal(pictureCalls().length, 0, 'no engine call');
  assert.equal(rows(who).length, 0, 'its own slot was handed back');
});
await t('a second ask that comes while the engine is working makes no second picture', async () => {
  const c = await customer(), pic = uuid();
  db.files.set('viz/' + c.id + '/' + pic + '.jpg', new Uint8Array(1000).fill(3));
  let go!: () => void; hold = new Promise((r) => { go = r; }); // the engine takes its time, as it does (about 30 s)
  const first = pano(c.ticket, pic);
  while (!pictureCalls().length) await new Promise((r) => setTimeout(r, 1));
  const second = await pano(c.ticket, pic);
  go(); const a = await first;
  assert.deepEqual([a.status, second.status], [200, 202]);
  assert.equal(pictureCalls().length, 1);
});
await t('panorama: a phone that waits only picks up; a failed run is not made again on its own', async () => {
  const c = await customer(), pic = uuid(), who = 'user:' + c.id;
  db.files.set('viz/' + c.id + '/' + pic + '.jpg', new Uint8Array(1000).fill(3));
  const wait = () => call({ ticket: c.ticket, source: pic, wait: true }, { fn: 'pano' });
  db.tables.visualizations.push({ id: nextId('visualizations'), who, provider: 'gemini:pano:pending:' + pic, ms: 0, ok: false, at: new Date().toISOString() });
  assert.equal((await wait()).status, 202, 'still being made');
  db.tables.visualizations.at(-1)!.provider = 'gemini:pano'; // that run ended without a picture
  const r = await wait();
  assert.equal(r.status, 409); assert.equal(pictureCalls().length, 0); assert.equal(rows(who).length, 1, 'no new slot');
  db.files.set('viz/' + c.id + '/' + pic + '-pano.jpg', new Uint8Array(1000).fill(8));
  assert.equal((await wait()).status, 200, 'a stored 360 is handed over');
});
await t('a job that already has a stored picture is answered from storage, not made again (resend, double tap)', async () => {
  const c = await customer(), body = scene(c.ticket);
  assert.equal((await call(body)).status, 200);
  const before = pictureCalls().length, rowsBefore = rows().length;
  const again = await call(body);
  assert.equal(again.status, 200); assert.equal(again.body.stored, true); assert.equal(again.body.id, body.job); assert.equal(again.body.provider, 'stored');
  assert.equal(pictureCalls().length, before, 'no engine call'); assert.equal(rows().length, rowsBefore, 'no slot used');
  const job = uuid(); assert.equal((await call({ ticket: c.ticket, clear: true, job, place: PLACE })).status, 200);
  const n2 = pictureCalls().length, r2 = await call({ ticket: c.ticket, clear: true, job, place: PLACE });
  assert.equal(r2.body.cleared, true); assert.equal(pictureCalls().length, n2, 'the emptied photo is not made twice');
});
await t('a job id held by another customer does not count as stored for this one', async () => {
  const a = await customer(), b = await customer(), body = scene(a.ticket);
  db.files.set('viz/' + b.id + '/' + body.job + '.jpg', new Uint8Array(1000).fill(5));
  const r = await call(body);
  assert.equal(r.status, 200); assert.equal(r.body.image, PNG, 'their own picture was made');
});
await t('panorama: a failed engine call still counts; with no engine key it is switched off', async () => {
  const c = await customer(), pic = uuid();
  db.files.set('viz/' + c.id + '/' + pic + '.jpg', new Uint8Array(1000).fill(3));
  engine = 'down';
  assert.equal((await pano(c.ticket, pic)).status, 502);
  assert.deepEqual(rows().map((x) => x.ok), [false]);
  reset({ GEMINI_API_KEY: '' });
  const d = await customer();
  assert.equal((await pano(d.ticket, uuid())).status, 503); assert.equal(calls.length, 0);
});

// ---- the 360 at the same level as visualize (14.12): no Google text or keys in logs, only real pictures stored ----
const quiet = async <T,>(f: () => Promise<T>) => { // runs f and returns what it logged, without printing it
  const out: string[] = [], e = console.error, l = console.log;
  console.error = (...a: unknown[]) => { out.push(a.map(String).join(' ')); }; console.log = (...a: unknown[]) => { out.push(a.map(String).join(' ')); };
  try { return { value: await f(), logs: out.join('\n') }; } finally { console.error = e; console.log = l; }
};
const errEvents = () => (db.tables.events || []).filter((x: Row) => x.name === 'fn_error' || x.name === 'fn_error_next');
await t('panorama: Google down (5xx) gives the slot back, tells the monitor, and logs no key, address or email from Google\'s reply', async () => {
  const c = await customer(), pic = uuid();
  db.tables.events = [];
  db.files.set('viz/' + c.id + '/' + pic + '.jpg', new Uint8Array(1000).fill(3));
  engine = 'leaky';
  const { value: r, logs } = await quiet(() => pano(c.ticket, pic));
  assert.equal(r.status, 502);
  assert.equal(pictureCalls().length, 1, 'a 5xx is not tried again');
  assert.deepEqual(rows().map((x) => x.who), ['returned:user:' + c.id], 'the slot is given back');
  for (const bad of ['AIzaSyFAKEFAKEFAKE1234', 'quota.example.com', 'token=abc123', 'owner@example.com']) assert.ok(!logs.includes(bad), 'log has ' + bad + ': ' + logs);
  assert.ok(logs.includes('pano provider error 503'), logs);
  const ev = errEvents();
  assert.equal(ev.length, 1); assert.equal(ev[0].props.fn, 'pano'); assert.equal(ev[0].props.busy, true, 'a 503 is marked busy for the monitor');
});
await t('panorama: a reply that is not a picture is never stored or sent; it counts as billed (at most 2 tries) and logs only the reason', async () => {
  const c = await customer(), pic = uuid();
  db.files.set('viz/' + c.id + '/' + pic + '.jpg', new Uint8Array(1000).fill(3));
  engine = 'text';
  const { value: r, logs } = await quiet(() => pano(c.ticket, pic));
  assert.equal(r.status, 502); assert.equal(r.body.image, undefined);
  assert.equal(pictureCalls().length, 2, 'two billed tries at most');
  assert.ok(!db.files.has('viz/' + c.id + '/' + pic + '-pano.jpg'), 'nothing stored');
  assert.deepEqual(rows().map((x) => [x.who, x.ok]), [['user:' + c.id, false]], 'billed tries keep the slot used');
  assert.ok(logs.includes('pano no image not a picture'), logs); assert.ok(!logs.includes('description'), 'the model text is not logged');
});
await t('panorama: picture data that cannot be read is not stored and does not crash the function', async () => {
  const c = await customer(), pic = uuid();
  db.files.set('viz/' + c.id + '/' + pic + '.jpg', new Uint8Array(1000).fill(3));
  engine = 'broken';
  const { value: r, logs } = await quiet(() => pano(c.ticket, pic));
  assert.equal(r.status, 502); assert.equal(pictureCalls().length, 2);
  assert.ok(!db.files.has('viz/' + c.id + '/' + pic + '-pano.jpg'));
  assert.ok(logs.includes('pano picture unreadable'), logs);
});
await t('panorama: if storing fails the customer still gets the 360, the monitor hears of it, and nothing is made smaller', async () => {
  const c = await customer(), pic = uuid();
  db.tables.events = [];
  db.files.set('viz/' + c.id + '/' + pic + '.jpg', new Uint8Array(1000).fill(3));
  db.failOn = { table: 'upload' };
  const { value: r, logs } = await quiet(() => pano(c.ticket, pic));
  assert.equal(r.status, 200); assert.equal(r.body.image, PNG);
  assert.ok(!db.files.has('viz/' + c.id + '/' + pic + '-pano.jpg'));
  assert.ok(logs.includes('pano store failed'), logs); assert.ok(!logs.includes('smaller failed'), 'keepSmaller is skipped');
  assert.deepEqual(errEvents().map((x: Row) => x.props.w), ['pano store']);
  assert.deepEqual(rows().map((x) => x.ok), [true], 'the made 360 is counted as made');
});

await t('visualize: Google\'s error text reaches the log only cleaned (no key, address or email), as in the 360', async () => {
  const c = await customer();
  engine = 'leaky';
  const { value: r, logs } = await quiet(() => call(scene(c.ticket)));
  assert.notEqual(r.status, 200);
  for (const bad of ['AIzaSyFAKEFAKEFAKE1234', 'quota.example.com', 'token=abc123', 'owner@example.com']) assert.ok(!logs.includes(bad), 'log has ' + bad + ': ' + logs);
});

// ---- abuse and cost review, 13.12 ----
await t('an upload that is not a picture is refused before a slot or the engine', async () => {
  const c = await customer();
  for (const place of [btoa('<html>' + 'x'.repeat(700) + '</html>'), btoa('%PDF-1.7 ' + 'x'.repeat(700)), 'A'.repeat(800)]) {
    assert.equal((await call(scene(c.ticket, { place }))).body.error, 'no picture');
    assert.equal((await call({ ticket: c.ticket, clear: true, job: uuid(), place })).body.error, 'no picture');
  }
  assert.equal(pictureCalls().length, 0); assert.equal(rows().length, 0);
});
await t('eight picture requests at the same moment near the daily cap: only the slots left are used', async () => {
  const c = await customer();
  fill('user:' + c.id, 12);
  db.latency = 2;
  const r = await Promise.all(Array.from({ length: 8 }, () => call(scene(c.ticket))));
  assert.equal(r.filter((x) => x.status === 200).length, 3);
  assert.ok(r.filter((x) => x.status !== 200).every((x) => x.status === 429));
  assert.equal(rows().length, 15, 'refused requests leave no row');
});

// ---- server-side floor check (floor.ts, known-issues #42), on live with FLOOR_CHECK=on, on the test copy unless FLOOR_CHECK_NEXT=off ----
const FLOOR_OK = { usable: true, horizon: 55, floor: { farLeft: [0, 60], farRight: [78, 60], nearRight: [100, 100], nearLeft: [0, 100] }, farWidthM: 20, brightness: 1, shadow: 'right', place: 'רחבה' };
const info = async () => (await handlers.visualize(new Request('https://fake.supabase.co/functions/v1/visualize'))).json();
await t('floor check switched off: emptying works exactly as before, no extra model call', async () => {
  const c = await customer(), job = uuid();
  floorAns = { usable: false };
  const r = await call({ ticket: c.ticket, clear: true, job, place: PLACE });
  assert.equal(r.body.cleared, true); assert.ok(!('floor' in r.body) && !('usable' in r.body));
  assert.equal(floorCalls().length, 0);
  assert.equal((await info()).floor_check, false);
});
await t('floor check on, no free floor: nothing is emptied, no picture call, and the slot comes back', async () => {
  reset({ FLOOR_CHECK: 'on' });
  const c = await customer(), job = uuid();
  floorAns = { usable: false, reason: 'תקריב של קיר' };
  const r = await call({ ticket: c.ticket, clear: true, job, place: PLACE });
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.cleared, r.body.usable, r.body.why, r.body.reason], [false, false, 'floor', undefined], 'the model\'s words are not sent');
  assert.equal(floorCalls().length, 1); assert.equal(pictureCalls().length, 0);
  assert.ok(!db.files.has('viz/' + c.id + '/' + job + '.jpg'));
  assert.deepEqual(rows().map((x) => [x.who, x.provider]), [['returned:user:' + c.id, 'gemini:floor']]);
  assert.equal((await info()).floor_check, true);
});
await t('floor check on, a usable floor: emptied as before, and the reading (numbers only) goes back', async () => {
  reset({ FLOOR_CHECK: 'on' });
  const c = await customer();
  floorAns = FLOOR_OK;
  const r = await call({ ticket: c.ticket, clear: true, job: uuid(), place: PLACE });
  assert.equal(r.body.cleared, true); assert.equal(r.body.floor.usable, true);
  assert.deepEqual(r.body.floor.floor.farRight, [78, 60]); assert.ok(!('place' in r.body.floor));
  assert.deepEqual(rows().map((x) => x.provider), ['gemini:clear']);
});
await t('floor check on but the fast model is down or odd: emptied as before', async () => {
  reset({ FLOOR_CHECK: 'on' });
  const c = await customer();
  for (const a of ['down', { usable: 'maybe' }]) {
    floorAns = a;
    const r = await call({ ticket: c.ticket, clear: true, job: uuid(), place: PLACE });
    assert.equal(r.body.cleared, true, JSON.stringify(a)); assert.ok(!('floor' in r.body));
  }
  assert.equal(pictureCalls().length, 2);
});
await t('floor check on: a customer at the daily limit gets no floor call either', async () => {
  reset({ FLOOR_CHECK: 'on' });
  const c = await customer();
  fill('user:' + c.id, 15);
  assert.equal((await call({ ticket: c.ticket, clear: true, job: uuid(), place: PLACE })).status, 429);
  assert.equal(floorCalls().length, 0);
});

// Noam 25.12: a selfie in a small office came back as a big hall. The reading says why a photo doesn't fit; the phone words it.
await t('photo check: a selfie, no place, or a place too small for the guests is not emptied, uses no slot, and says why', async () => {
  for (const [ans, guests, why, size] of [
    [{ ...FLOOR_OK, people: 'close', sizeM2: 200 }, 60, 'people', 200],
    [{ ...FLOOR_OK, eventPlace: false }, 60, 'place', 0],
    [{ ...FLOOR_OK, people: 'close', sizeM2: 15 }, 60, 'small', 15], // Noam's photo: small comes first, with the words he asked for
    [{ ...FLOOR_OK, people: 'none', sizeM2: 15 }, 60, 'small', 15],
  ] as [unknown, number, string, number][]) {
    reset({ FLOOR_CHECK: 'on' });
    const c = await customer(); floorAns = ans;
    const r = await call({ ticket: c.ticket, clear: true, guests, job: uuid(), place: PLACE });
    assert.deepEqual([r.status, r.body.cleared, r.body.usable, r.body.why, r.body.size], [200, false, false, why, size]);
    assert.equal(pictureCalls().length, 0); assert.deepEqual(rows().map((x) => x.who), ['returned:user:' + c.id]);
  }
});
await t('photo check: a real place passes, with a person at the edge, an unknown size, few guests, or a phone that sends no count', async () => {
  for (const [ans, guests] of [[{ ...FLOOR_OK, people: 'some', sizeM2: 90 }, 60], [{ ...FLOOR_OK, sizeM2: null }, 100], [{ ...FLOOR_OK, sizeM2: 15 }, 12], [{ ...FLOOR_OK, sizeM2: 15 }, undefined], [{ ...FLOOR_OK, sizeM2: 15 }, 'x']] as [unknown, unknown][]) {
    reset({ FLOOR_CHECK: 'on' });
    const c = await customer(); floorAns = ans;
    const r = await call({ ticket: c.ticket, clear: true, guests, job: uuid(), place: PLACE });
    assert.equal(r.body.cleared, true, JSON.stringify([ans, guests])); assert.equal(pictureCalls().length, 1);
  }
});

// ---- the test copy has its own switches (14.12): live reads only FLOOR_CHECK / SEAT_CHECK, -next only the _NEXT names ----
const infoNext = async () => (await handlers.visualize(new Request('https://fake.supabase.co/functions/v1/visualize-next'))).json();
await t('floor check: FLOOR_CHECK switches only live, FLOOR_CHECK_NEXT only the test copy', async () => {
  for (const [env, next, on] of [[{ FLOOR_CHECK: 'on' }, true, false], [{ FLOOR_CHECK_NEXT: '' }, false, false], [{ FLOOR_CHECK_NEXT: '' }, true, true], [{ FLOOR_CHECK: 'on' }, false, true], [{ FLOOR_CHECK: '' }, false, true], [{ FLOOR_CHECK: 'OFF' }, false, false]] as [Record<string, string>, boolean, boolean][]) {
    reset(env);
    const c = await customer();
    floorAns = { usable: false };
    const r = await call({ ticket: c.ticket, clear: true, job: uuid(), place: PLACE }, { next });
    assert.equal(r.status, 200);
    assert.equal(floorCalls().length, on ? 1 : 0, JSON.stringify(env) + (next ? ' on -next' : ' on live'));
    assert.equal(r.body.cleared, !on);
    assert.equal((await (next ? infoNext() : info())).floor_check, on);
  }
});
await t('the picture keeps the place: a picture of another, bigger place gets one more try, and is never shown or stored (viz 25.12)', async () => {
  const settled = () => new Promise((r) => setTimeout(r, 20));
  const ordered = { refs: [REF('שולחן', 6), REF('כיסא', 48)] };
  const counts = () => calls.filter((x) => x.url.includes('gemini-2.5-flash:generateContent'));
  // the check gets the customer's photo first and the picture second, and asks whether the place is the same
  let c = await customer(), body = scene(c.ticket, ordered);
  seenNext = [{ tables: 6, chairs: 48, same: true }];
  let r = await call(body); await settled();
  assert.equal(r.status, 200); assert.equal(r.body.tries, 1, 'a full picture of the same place: one picture');
  const parts = counts()[0].body.contents[0].parts;
  assert.equal(parts[1].inline_data.data, PLACE, "the customer's photo comes first");
  assert.ok(/same_place/.test(parts[parts.length - 2].text) && /office/.test(parts[parts.length - 2].text), 'the check asks whether the place is the same');
  assert.equal(r.body.few_seats, undefined, 'all the tables are in the picture');
  // another place first, the real place on the second try: the second picture is shown, with its count
  reset(); c = await customer(); body = scene(c.ticket, ordered);
  seenNext = [{ tables: 6, chairs: 48, same: false }, { tables: 2, chairs: 16, same: true }];
  r = await call(body); await settled();
  assert.equal(r.status, 200); assert.equal(r.body.tries, 2); assert.equal(r.body.image, PNG2, 'the picture of the real place is the one shown');
  assert.ok(/replaced the customer's place/.test(JSON.stringify(pictureCalls()[1].body)), 'the second try is told to keep the real place');
  assert.equal(r.body.few_seats, true, 'and the phone hears that the picture holds fewer tables than ordered');
  // another place twice: nothing shown or stored, and the customer's two pictures are given back
  reset(); c = await customer(); body = scene(c.ticket, ordered);
  seenNext = [{ tables: 6, chairs: 48, same: false }, { tables: 6, chairs: 48, same: false }];
  r = await call(body); await settled();
  assert.equal(r.status, 422); assert.equal(r.body.error, 'place'); assert.equal(r.body.image, undefined);
  assert.equal(db.files.get('viz/' + c.id + '/' + body.job + '.jpg'), undefined, 'nothing stored for the rep');
  assert.equal(rows('user:' + c.id).length, 0, "neither picture counts toward the customer's 15");
  assert.equal(rows().length, 2, 'both stay in the site-wide count');
  // another place and no room for a second try: no picture either, and the slot is given back
  reset(); c = await customer(); body = scene(c.ticket, ordered);
  fill('user:' + c.id, 14);
  seenNext = [{ tables: 6, chairs: 48, same: false }];
  r = await call(body); await settled();
  assert.equal(r.status, 422); assert.equal(r.body.error, 'place'); assert.equal(pictureCalls().length, 1);
  assert.equal(rows('user:' + c.id).length, 14, 'the slot comes back');
  // the real place with few tables first, another place second: the first stays
  reset(); c = await customer(); body = scene(c.ticket, ordered);
  seenNext = [{ tables: 2, chairs: 16, same: true }, { tables: 6, chairs: 48, same: false }];
  r = await call(body); await settled();
  assert.equal(r.status, 200); assert.equal(r.body.image, PNG, 'a fuller picture of another place never wins');
  assert.equal(r.body.few_seats, true);
  assert.ok(/never enlarge, widen or rebuild the place/.test(JSON.stringify(pictureCalls()[1].body)), 'the try for more tables may not enlarge the place');
  // an answer with no word on the place (an older model reply) works as before
  reset(); c = await customer(); body = scene(c.ticket, ordered);
  seenNext = [{ tables: 1, chairs: 2 }, { tables: 6, chairs: 48 }];
  r = await call(body); await settled();
  assert.equal(r.status, 200); assert.equal(r.body.image, PNG2);
});
await t('the same-place check goes by fixed landmarks; an unsure one counts as another place (viz 25.12, paid run)', async () => {
  const { samePlace, SAME_ASK } = VZM as any;
  const L = (...k: string[]) => k.map((kept) => ({ what: 'x', kept }));
  assert.equal(samePlace({ same_place: true, landmarks: L('yes', 'yes', 'yes', 'yes') }), true);
  assert.equal(samePlace({ same_place: true, landmarks: L('yes', 'yes', 'yes', 'no') }), false, 'one landmark gone: another place');
  assert.equal(samePlace({ same_place: true, landmarks: L('yes', 'yes', 'yes', 'unsure') }), 'unsure', 'unsure is not kept, and not another place either');
  assert.equal(samePlace({ same_place: true, landmarks: L('yes', 'yes') }), 'unsure', 'too few landmarks to tell');
  assert.equal(samePlace({ same_place: true, landmarks: L('unsure', 'unsure', 'unsure', 'unsure') }), 'unsure');
  assert.equal(samePlace({ same_place: false, landmarks: L('yes', 'yes', 'yes', 'yes') }), false);
  assert.equal(samePlace({ same_place: true, landmarks: [] }), 'unsure');
  assert.equal(samePlace({ same_place: true }), true, 'an answer with no landmarks: as before');
  assert.equal(samePlace({}), undefined); assert.equal(samePlace(null), undefined);
  const { SEAT_NEW } = VZM as any;
  assert.match(SEAT_NEW, /NEW in the SECOND image/, "the venue's own tables are not counted (viz 25.12 recheck: 26 counted, 12 drawn)");
  assert.match(SAME_ASK, /FIXED LANDMARKS/); assert.match(SAME_ASK, /a little higher/, 'the raised camera of a large event is no change');
  // in the handler: "same_place: true" with a landmark that is gone gets the second try that keeps the place
  const settled = () => new Promise((r) => setTimeout(r, 20));
  reset(); const c = await customer(), body = scene(c.ticket, { refs: [REF('שולחן', 6), REF('כיסא', 48)] });
  seenNext = [{ tables: 6, chairs: 48, same: true, lm: ['yes', 'yes', 'no', 'yes'] }, { tables: 4, chairs: 32, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }];
  const r = await call(body); await settled();
  assert.equal(r.status, 200); assert.equal(r.body.tries, 2); assert.equal(r.body.image, PNG2, 'the picture that keeps every landmark is shown');
  assert.ok(/replaced the customer's place/.test(JSON.stringify(pictureCalls()[1].body)));
});
await t('"unsure" landmarks get the second try but never cost the customer the picture (code review of #788)', async () => {
  const settled = () => new Promise((r) => setTimeout(r, 20));
  const U = ['unsure', 'unsure', 'unsure', 'unsure'];
  reset(); let c = await customer(), body = scene(c.ticket, { refs: [REF('שולחן', 6), REF('כיסא', 48)] });
  seenNext = [{ tables: 6, chairs: 48, same: true, lm: U }, { tables: 6, chairs: 48, same: true, lm: U }];
  let r = await call(body); await settled();
  assert.equal(r.status, 200, 'all four unsure twice: the customer still gets a picture'); assert.equal(r.body.tries, 2); assert.equal(r.body.image, PNG, 'neither clearly keeps the place, so the first stays');
  reset(); c = await customer(); body = scene(c.ticket, { refs: [REF('שולחן', 6), REF('כיסא', 48)] });
  seenNext = [{ tables: 6, chairs: 48, same: true, lm: ['yes', 'yes', 'unsure', 'yes'] }, { tables: 6, chairs: 48, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }];
  r = await call(body); await settled();
  assert.equal(r.status, 200); assert.equal(r.body.image, PNG2, 'after unsure, the picture that clearly keeps the place is shown');
  reset(); c = await customer(); body = scene(c.ticket, { refs: [REF('שולחן', 6), REF('כיסא', 48)] });
  seenNext = [{ tables: 6, chairs: 48, same: true, lm: U }, { tables: 6, chairs: 48, same: true, lm: ['yes', 'no', 'yes', 'yes'] }];
  r = await call(body); await settled();
  assert.equal(r.status, 200, 'unsure, then clearly another place: the first picture is shown'); assert.equal(r.body.image, PNG);
  reset(); c = await customer(); body = scene(c.ticket, { refs: [REF('שולחן', 6), REF('כיסא', 48)] });
  seenNext = [{ tables: 6, chairs: 48, same: true, lm: ['no', 'yes', 'yes', 'yes'] }, { tables: 6, chairs: 48, same: false, lm: ['no', 'no', 'yes', 'yes'] }];
  r = await call(body); await settled();
  assert.equal(r.status, 422, 'a clear "no" twice: no picture'); assert.equal(r.body.error, 'place'); assert.equal(r.body.back, true, 'the pictures came back, so the phone may say so');
  reset(); c = await customer(); body = scene(c.ticket, { refs: [REF('שולחן', 6), REF('כיסא', 48)] });
  for (let i = 0; i < 5; i++) db.tables.visualizations.push({ id: nextId('visualizations'), who: 'returned:user:' + c.id, provider: 'gemini:styled', ms: 1, ok: false, at: new Date().toISOString() });
  seenNext = [{ tables: 6, chairs: 48, same: false, lm: ['no', 'yes', 'yes', 'yes'] }, { tables: 6, chairs: 48, same: false, lm: ['no', 'yes', 'yes', 'yes'] }];
  r = await call(body); await settled();
  assert.equal(r.status, 422); assert.equal(r.body.back, false, 'past the day\'s returns the pictures count, so the phone must not say they don\'t');
});
await t('a raised view continues the ground the photo shows at its bottom edge (viz 26.12 recheck: a strip of lawn under paving)', async () => {
  reset(); const c = await customer(), body = scene(c.ticket, { refs: [REF('שולחן', 12), REF('כיסא', 120)] });
  seenNext = [{ tables: 12, chairs: 120, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }];
  await call(body);
  const first = JSON.stringify(pictureCalls()[0].body);
  assert.ok(/moderately RAISED view/.test(first), 'a large event is drawn from a raised view');
  assert.ok(/below the bottom edge of the venue photo is the same ground the photo shows at that edge/.test(first), 'and the ground that comes into view is the same ground, continued');
});
await t('a normal venue is asked for its full order: the "only what fits" words are only in the try after another place (viz 25.12, paid run)', async () => {
  reset(); const c = await customer(), body = scene(c.ticket, { refs: [REF('שולחן', 6), REF('כיסא', 48)] });
  seenNext = [{ tables: 6, chairs: 48, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }];
  await call(body);
  const first = JSON.stringify(pictureCalls()[0].body);
  assert.ok(/ALL the ordered dining tables and ALL the ordered dining chairs belong in the picture/.test(first));
  assert.ok(!/The real size comes first|fewer is correct|Fewer than ordered is the correct answer/.test(first), 'nothing tells a normal venue to hold back');
  assert.ok(/never enlarge|Do not make the floor area bigger than it really is/.test(first), 'never enlarging the place still stands');
});
await t('a big event: its count is not trusted, so too few chairs pays for no second try; the place check still runs (round 4)', async () => {
  assert.deepEqual(VZM.SEAT_COUNT_MAX, { tables: 25, chairs: 200 });
  const settled = () => new Promise((r) => setTimeout(r, 20));
  reset(); const c = await customer(), body = scene(c.ticket, { refs: [REF('שולחן', 32), REF('כיסא', 250)] });
  seenNext = [{ tables: 20, chairs: 120, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }];
  const r = await call(body); await settled();
  assert.equal(r.status, 200); assert.equal(pictureCalls().length, 1, 'no second picture');
  assert.match(JSON.stringify(pictureCalls()[0].body), /Quantity in this event: 250/, 'the model reads all 250 chairs');
  reset(); const d = await customer(), body2 = scene(d.ticket, { refs: [REF('שולחן', 32), REF('כיסא', 250)] });
  seenNext = [{ tables: 20, chairs: 120, same: false, lm: ['no', 'no', 'yes', 'yes'] }, { tables: 20, chairs: 120, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }];
  await call(body2); await settled();
  assert.equal(pictureCalls().length, 2, 'another place still gets its second try');
  reset(); const e = await customer(), body3 = scene(e.ticket, { refs: [REF('שולחן', 20), REF('כיסא', 160)] });
  seenNext = [{ tables: 20, chairs: 90, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }, { tables: 20, chairs: 160, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }];
  await call(body3); await settled();
  assert.equal(pictureCalls().length, 2, 'up to the bound, too few chairs still gets its second try');
});
await t('real size: each photo line carries its size, and a piece drawn far too big gets a second try that keeps the better picture (viz 26.12 23:47)', async () => {
  const settled = () => new Promise((r) => setTimeout(r, 20));
  reset({ SIZE_CHECK: 'on' }); const c = await customer(), body = scene(c.ticket, { refs: [REF('שולחן', 3, { size: '2.4 × 1.2 m, 75 cm high' }), REF('כיסא', 21, { size: '<b>0.43</b> m' }), REF('ספה', 1, { size: 'about 2 × 0.9 m, 80 cm high' })] });
  seenNext = [{ tables: 3, chairs: 21, same: true, lm: ['yes', 'yes', 'yes', 'yes'], big: 'the sofa' } as any, { tables: 3, chairs: 21, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }];
  await call(body); await settled();
  const first = JSON.stringify(pictureCalls()[0].body);
  assert.match(first, /PRODUCT 1: \\"שולחן\\" \(תיאור\)\. Real size: 2\.4 × 1\.2 m, 75 cm high\. Quantity/);
  assert.match(first, /Real size: b 0\.43 b m\./, 'only digits, units and a few marks');
  assert.match(first, /Rule 3b, real size/);
  assert.match(first, /and not one more \(never more tables or chairs in the picture than ordered/);
  assert.equal((first.match(/Do NOT stretch, squeeze/g) || []).length, 1, 'the forbidden list once, not twice');
  assert.equal(pictureCalls().length, 2, 'a second try');
  assert.match(JSON.stringify(pictureCalls()[1].body), /drew the sofa far bigger than its real size/);
});
await t('the short prompt: only with VIZ_PROMPT=short (VIZ_PROMPT_NEXT on the test copy), the order up front, a quarter of the long one', async () => {
  for (const [env, next, short] of [[{}, false, false], [{ VIZ_PROMPT: 'short' }, false, true], [{ VIZ_PROMPT: 'short' }, true, false], [{ VIZ_PROMPT_NEXT: 'short' }, true, true]] as [Record<string, string>, boolean, boolean][]) {
    reset(env); const c = await customer(), body = scene(c.ticket, { refs: [REF('שולחן', 3, { size: '2.4 × 1.2 m, 75 cm high' }), REF('כיסא', 21)], items: '30 guests. Exactly 3 dining tables and 21 dining chairs in total. Order: 3 × שולחן; 21 × כיסא' });
    seenNext = [{ tables: 3, chairs: 21, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }];
    await call(body, { next });
    const txt = pictureCalls()[0].body.contents[0].parts.filter((p: any) => p.text).map((p: any) => p.text).join('\n');
    assert.equal(/^Task: EDIT the venue photo below, a customer's own photo/.test(txt), short, JSON.stringify(env) + ' ' + next);
    if (short) {
      assert.ok(txt.indexOf('THE ORDER: 30 guests. Exactly 3 dining tables') < 300, 'the order up front');
      assert.match(txt, /4\. REAL SIZE/); assert.match(txt, /Real size: 2\.4 × 1\.2 m, 75 cm high/);
      assert.ok(txt.length < 6000, `${txt.length} characters`);
    }
  }
});
await t('the place-check function: another place gets the second try, no answer is no verdict, and it is called with the service key (27.12 night)', async () => {
  const settled = () => new Promise((r) => setTimeout(r, 20));
  const body = (ticket: string) => scene(ticket, { refs: [REF('שולחן', 3), REF('כיסא', 21)] });
  reset({ SEAT_CHECK: 'on' }); let c = await customer();
  seenNext = [{ tables: 3, chairs: 21, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }, { tables: 3, chairs: 21, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }];
  placeAns = { same: false, strict: 0.16, wide: 0.26, edges: 9 };
  let r = await call(body(c.ticket)); await settled();
  assert.equal(pictureCalls().length, 2, 'the model said same, the place check said another place: second try');
  const pc = calls.filter((x) => x.url.includes('/functions/v1/place-check'));
  assert.ok(pc.length >= 1); assert.equal(pc[0].url, 'https://fake.supabase.co/functions/v1/place-check');
  assert.equal(pc[0].init.headers.Authorization, `Bearer ${KEY}`); assert.ok(pc[0].body.picture && pc[0].body.photo);
  reset({ SEAT_CHECK: 'on' }); c = await customer();
  seenNext = [{ tables: 3, chairs: 21, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }]; placeAns = 'down';
  r = await call(body(c.ticket)); await settled();
  assert.equal(r.status, 200); assert.equal(pictureCalls().length, 1, 'no answer: no verdict, the picture is shown');
  reset({ SEAT_CHECK: 'on', PLACE_CODE: 'off' }); c = await customer();
  seenNext = [{ tables: 3, chairs: 21, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }]; placeAns = { same: false, strict: 0.1, edges: 9 };
  r = await call(body(c.ticket)); await settled();
  assert.equal(calls.filter((x) => x.url.includes('place-check')).length, 0, 'PLACE_CODE=off: not called');
});
await t('the exact number of tables (TABLE_EXACT=on, off by default): one table off gets one second try, and the nearer count wins (27.12 night)', async () => {
  const settled = () => new Promise((r) => setTimeout(r, 20));
  const texts = (k: number) => pictureCalls()[k].body.contents[0].parts.filter((p: any) => p.text).map((p: any) => p.text).join('\n');
  const body = (ticket: string) => scene(ticket, { refs: [REF('שולחן', 3), REF('כיסא', 21)] });
  // off by default: 2 tables of 3 is kept as it is (the older checks catch only 2+ missing at 4+ tables)
  reset({ SEAT_CHECK: 'on' }); let c = await customer(); seenNext = [{ tables: 2, chairs: 18, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }];
  await call(body(c.ticket)); await settled(); assert.equal(pictureCalls().length, 1);
  // on: 2 of 3 gets a second try with its own correction; 3 of 3 wins
  reset({ SEAT_CHECK: 'on', TABLE_EXACT: 'on' }); c = await customer();
  seenNext = [{ tables: 2, chairs: 18, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }, { tables: 3, chairs: 21, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }];
  let r = await call(body(c.ticket)); await settled();
  assert.equal(pictureCalls().length, 2); assert.match(texts(1), /showed 2 dining tables, although exactly 3 were ordered/); assert.equal(r.body.tries, 2);
  // on: 3 for 2 (one too many) also gets it
  reset({ SEAT_CHECK: 'on', TABLE_EXACT: 'on' }); c = await customer();
  seenNext = [{ tables: 3, chairs: 21, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }, { tables: 3, chairs: 21, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }];
  r = await call(scene(c.ticket, { refs: [REF('שולחן', 2), REF('כיסא', 20)] })); await settled();
  assert.equal(pictureCalls().length, 2, 'one too many tables gets the second try');
  // on, but the test copy reads TABLE_EXACT_NEXT only
  reset({ SEAT_CHECK_NEXT: 'on', TABLE_EXACT: 'on' }); c = await customer();
  seenNext = [{ tables: 2, chairs: 18, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }];
  await call(body(c.ticket), { next: true }); await settled(); assert.equal(pictureCalls().length, 1, 'the test copy has its own switch');
});
await t('two steps (VIZ_STEPS=two): dining first, counted and redrawn when off, then the rest added as an update (viz 27.12)', async () => {
  const settled = () => new Promise((r) => setTimeout(r, 20));
  const body = (ticket: string) => scene(ticket, { refs: [REF('שולחן', 3), REF('כיסא', 21), REF('ספה', 1), REF('מאוורר', 4)] });
  const texts = (k: number) => pictureCalls()[k].body.contents[0].parts.filter((p: any) => p.text).map((p: any) => p.text).join('\n');
  // the count is right: two pictures
  reset({ VIZ_STEPS: 'two' }); let c = await customer();
  seenNext = [{ tables: 3, chairs: 21, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }];
  let r = await call(body(c.ticket)); await settled();
  assert.equal(r.status, 200); assert.equal(pictureCalls().length, 2);
  assert.match(texts(0), /STEP 1 OF 2: draw ONLY the dining tables/); assert.doesNotMatch(texts(0), /PRODUCT 3:/, 'step 1 shows the dining pieces only');
  assert.match(texts(1), /PREVIOUS PICTURE \(edit this one\)/); assert.match(texts(1), /STEP 2 OF 2/); assert.match(texts(1), /PRODUCT 4:/, 'step 2 has the whole order'); assert.match(texts(1), /never zoom in, crop or move the view/);
  assert.equal(r.body.tries, 2);
  // step 1 off: drawn once more, then step 2 (three pictures)
  reset({ VIZ_STEPS: 'two' }); c = await customer();
  seenNext = [{ tables: 2, chairs: 20, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }, { tables: 3, chairs: 21, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }];
  r = await call(body(c.ticket)); await settled();
  assert.equal(pictureCalls().length, 3); assert.match(texts(1), /CORRECTION, read carefully: A first attempt at this very step drew 2 dining tables and 20 chairs/);
  assert.equal(r.body.tries, 3);
  // the right tables and chairs only roughly off (27 counted for 21): the fast check counts chairs only roughly, so no redraw (viz 27.12)
  reset({ VIZ_STEPS: 'two' }); c = await customer();
  seenNext = [{ tables: 3, chairs: 27, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }];
  r = await call(body(c.ticket)); await settled();
  assert.equal(pictureCalls().length, 2, 'no step-1 redraw on a rough chair count');
  // a big event (more than 8 tables) stays one step with the place check (coordinator, 27.12 night)
  reset({ VIZ_STEPS: 'two' }); c = await customer();
  seenNext = [{ tables: 12, chairs: 120, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }];
  r = await call(scene(c.ticket, { refs: [REF('שולחן', 12), REF('כיסא', 120), REF('ספה', 1), REF('מאוורר', 4)] })); await settled();
  assert.doesNotMatch(texts(0), /STEP 1 OF 2/, 'one step at a big event');
  // a white tablecloth ordered and a runner drawn: step 1 is drawn again, and the check is asked about the cloth
  reset({ VIZ_STEPS: 'two' }); c = await customer();
  seenNext = [{ tables: 3, chairs: 21, same: true, cloth: 'partial', lm: ['yes', 'yes', 'yes', 'yes'] } as any, { tables: 3, chairs: 21, same: true, cloth: 'full', lm: ['yes', 'yes', 'yes', 'yes'] } as any];
  r = await call(scene(c.ticket, { refs: [REF('שולחן', 3, { desc: 'oval; every table with a white tablecloth' }), REF('כיסא', 21), REF('ספה', 1), REF('מאוורר', 4)] })); await settled();
  assert.equal(pictureCalls().length, 3, 'a runner for a cloth is drawn again');
  assert.match(texts(1), /FULL tablecloth covers the whole top/); assert.match(texts(1), /bare wood or a runner/);
  // step 2 turns the full cloths into runners: step 2 is drawn once more from step 1's picture (27.12 night)
  reset({ VIZ_STEPS: 'two' }); c = await customer();
  seenNext = [{ tables: 3, chairs: 21, same: true, cloth: 'full', lm: ['yes', 'yes', 'yes', 'yes'] } as any, { tables: 3, chairs: 21, same: true, cloth: 'partial', lm: ['yes', 'yes', 'yes', 'yes'] } as any, { tables: 3, chairs: 21, same: true, cloth: 'full', lm: ['yes', 'yes', 'yes', 'yes'] } as any];
  r = await call(scene(c.ticket, { refs: [REF('שולחן', 3, { desc: 'oval; every table with a white tablecloth' }), REF('כיסא', 21), REF('ספה', 1), REF('מאוורר', 4)] })); await settled();
  assert.equal(r.status, 200); assert.equal(pictureCalls().length, 3, 'step 1, step 2, step 2 again');
  assert.match(texts(2), /STEP 2 OF 2/); assert.match(texts(2), /changed the full tablecloths/);
  // step 2 shows another place: step 1's picture, marked partial
  reset({ VIZ_STEPS: 'two' }); c = await customer();
  seenNext = [{ tables: 3, chairs: 21, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }, { tables: 3, chairs: 21, same: false, lm: ['no', 'no', 'yes', 'yes'] }];
  r = await call(body(c.ticket)); await settled();
  assert.equal(r.status, 200); assert.equal(r.body.partial, true); assert.equal(r.body.few_seats, true);
  // step 1 in another place: the redraw asks to keep the very same place (code review)
  reset({ VIZ_STEPS: 'two' }); c = await customer();
  seenNext = [{ tables: 3, chairs: 21, same: false, lm: ['no', 'no', 'yes', 'yes'] }, { tables: 3, chairs: 21, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }];
  r = await call(body(c.ticket)); await settled();
  assert.equal(pictureCalls().length, 3); assert.match(texts(1), /Keep the VERY SAME place as the venue photo/);
  // both step-1 pictures show another place: nothing is shown, the phone asks for another photo (place check, 27.12 night)
  reset({ VIZ_STEPS: 'two' }); c = await customer();
  seenNext = [{ tables: 3, chairs: 21, same: false, lm: ['no', 'no', 'yes', 'yes'] }, { tables: 3, chairs: 21, same: false, lm: ['no', 'no', 'yes', 'yes'] }];
  r = await call(body(c.ticket)); await settled();
  assert.equal(r.status, 422); assert.equal(r.body.error, 'place'); assert.equal(pictureCalls().length, 2, 'no step 2 on another place');
  // off by default (one step, as live); VIZ_STEPS=two turns it on, and the test copy reads VIZ_STEPS_NEXT only
  reset({ VIZ_STEPS: '', VIZ_STEPS_NEXT: '' }); c = await customer(); seenNext = [{ tables: 3, chairs: 21, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }];
  await call(body(c.ticket)); await settled(); assert.equal(pictureCalls().length, 1, 'one step by default');
  reset({ VIZ_STEPS: 'two', VIZ_STEPS_NEXT: '' }); c = await customer(); seenNext = [{ tables: 3, chairs: 21, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }];
  await call(body(c.ticket), { next: true }); await settled(); assert.equal(pictureCalls().length, 1, 'the test copy needs VIZ_STEPS_NEXT');
});
await t('two steps, money and time (code, 27.12 night): the slot for step 2 first, no picture without a slot, the best picture so far, size check off by default', async () => {
  const settled = () => new Promise((r) => setTimeout(r, 20));
  const body = (ticket: string) => scene(ticket, { refs: [REF('שולחן', 3), REF('כיסא', 21), REF('ספה', 1), REF('מאוורר', 4)] });
  const OK = { tables: 3, chairs: 21, same: true, lm: ['yes', 'yes', 'yes', 'yes'] };
  const mine = (c: { id: string }) => db.tables.visualizations.filter((v) => v.who === 'user:' + c.id);
  // one slot left: the usual one step, one picture, and no picture is made without a slot
  reset({ VIZ_STEPS: 'two' }); let c = await customer(); fill('user:' + c.id, 14); seenNext = [OK];
  let r = await call(body(c.ticket)); await settled();
  assert.equal(r.status, 200); assert.equal(pictureCalls().length, 1, 'one step when only one slot is left');
  assert.doesNotMatch(JSON.stringify(pictureCalls()[0].body), /STEP 1 OF 2/);
  assert.equal(mine(c).length, 15, 'the 15 a day still hold');
  // step 2 fails: the customer gets step 1's picture, marked partial; step 2's slot comes back (nothing billed on a 503)
  reset({ VIZ_STEPS: 'two' }); c = await customer(); seenNext = [OK]; failPictureAt = 2;
  r = await call(body(c.ticket)); await settled();
  assert.equal(r.status, 200); assert.equal(r.body.partial, true); assert.equal(r.body.few_seats, true, 'the phone shows its line that the picture holds only part of the list'); assert.equal(r.body.image, PNG, 'step 1 picture kept');
  assert.equal(mine(c).length, 1, 'only step 1 counts for the customer');
  assert.equal(db.tables.visualizations.filter((v) => v.who === 'returned:user:' + c.id).length, 1, 'step 2 slot given back');
  // step 1 fails: no picture, the main slot comes back, step 2's unused slot is deleted
  reset({ VIZ_STEPS: 'two' }); c = await customer(); failPictureAt = 1;
  r = await call(body(c.ticket)); await settled();
  assert.equal(r.status, 502); assert.equal(pictureCalls().length, 1);
  assert.equal(mine(c).length, 0); assert.equal(db.tables.visualizations.length, 1, 'one row: the main slot, given back; the unused one is gone');
  // the size check: a piece called too big costs another picture only with SIZE_CHECK=on
  reset(); c = await customer(); seenNext = [{ ...OK, big: 'sofa' } as any];
  r = await call(scene(c.ticket, { refs: [REF('שולחן', 3), REF('כיסא', 21), REF('ספה', 1)] })); await settled();
  assert.equal(pictureCalls().length, 1, 'no second try on "too big" unless SIZE_CHECK=on');
  // the limits are exported so a reader can see the worst case stays under the platform's 150 s
  const v = await import('../supabase/functions/visualize/index.ts' + '');
  assert.ok(v.STEP2_START_BY_MS + v.IMAGE_CALL_MS + 14_000 < 150_000 && v.SECOND_TRY_BY_MS + v.IMAGE_CALL_MS + 14_000 < 150_000);
});
await t('seat check: SEAT_CHECK=off switches off only live, SEAT_CHECK_NEXT=off only the test copy; unset stays on for both', async () => {
  for (const [env, next, on] of [[{}, false, true], [{}, true, true], [{ SEAT_CHECK: 'off' }, false, false], [{ SEAT_CHECK: 'off' }, true, true], [{ SEAT_CHECK_NEXT: 'off' }, true, false], [{ SEAT_CHECK_NEXT: 'off' }, false, true]] as [Record<string, string>, boolean, boolean][]) {
    reset(env);
    const c = await customer();
    seen = { tables: 1, chairs: 2 }; // far fewer than ordered: with the check on, a second picture is made
    const r = await call(scene(c.ticket, { refs: [REF('שולחן', 6), REF('כיסא', 48)] }), { next });
    assert.equal(r.status, 200);
    assert.equal(r.body.tries, on ? 2 : 1, JSON.stringify(env) + (next ? ' on -next' : ' on live'));
    assert.equal(!!(await (next ? infoNext() : info())).seat_check, on);
  }
});

console.log('visualize-handler: ' + n + ' passed');
