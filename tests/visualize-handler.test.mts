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
let seenNext: { tables: number; chairs: number; same?: boolean; lm?: string[]; q?: string; at?: number[]; detail?: any[] }[] = []; // when set, each count call takes the next entry (first picture, then second)
type Call = { url: string; init: any; body: any };
let calls: Call[] = [];
let engine: 'ok' | 'down' | 'blocked' | 'leaky' | 'text' | 'broken' = 'ok';
let hold: Promise<void> | null = null;
let downAfter = 0; // when set, picture calls after this many answer 503 (a second picture that fails)
let seen: { tables: number; chairs: number; same?: boolean; lm?: string[]; q?: string; at?: number[]; detail?: any[] } = { tables: 1, chairs: 4 }; // q: the quality check's worst problem (glitches bad) // what the fast count model "sees"; 0 tables = too few; same: whether the picture kept the photo's place
let floorAns: unknown = null; // what the floor check (floor.ts) answers, or 'down'
(globalThis as any).fetch = async (url: string, init: any = {}) => {
  const u = String(url);
  calls.push({ url: u, init, body: init.body ? JSON.parse(init.body) : null });
  if (/flash[a-z-]*:generateContent/.test(u) && String(init.body).includes('rental event furniture')) { // the floor check (floor.ts)
    if (floorAns === 'down') return new Response('overloaded', { status: 503 });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(floorAns) }] } }] }), { status: 200 });
  }
  if (u.includes('gemini-2.5-flash:generateContent') || u.includes('gemini-flash-latest:generateContent') || u.includes('gemini-3.8-flash:generateContent')) {
    if (seenNext.length) seen = seenNext.shift()!;
    const arr = seen.at || Array.from({ length: seen.tables }, () => Math.round(seen.chairs / Math.max(1, seen.tables)));
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ chairs_at_each_table: arr, ...(seen.same === undefined ? {} : { same_place: seen.same }), ...(seen.q ? { glitches: 'bad', arrangement: 'ok', why: seen.q } : { glitches: 'ok', arrangement: 'ok', why: '' }), ...(seen.detail ? { tables_detail: seen.detail, hidden_tables: 2 } : {}), ...(seen.lm ? { landmarks: seen.lm.map((kept, i) => ({ what: 'landmark ' + i, kept })) } : {}) }) }] } }] }), { status: 200 });
  }
  if (u.startsWith('https://generativelanguage.googleapis.com/')) {
    if (hold) await hold; // a test can keep the engine "working" while a second request comes in
    if (engine === 'down' || (downAfter && pictureCalls().length > downAfter)) return new Response('overloaded', { status: 503 });
    if (engine === 'leaky') return new Response('overloaded for key=AIzaSyFAKEFAKEFAKE1234 see https://quota.example.com/p?token=abc123 or owner@example.com', { status: 503 });
    if (engine === 'text' || engine === 'broken') { // a reply that is not a picture, or one whose picture data cannot be read
      const data = engine === 'text' ? Buffer.from('I cannot draw this room, but here is a description '.repeat(5)).toString('base64') : 'iVBORw0KGgoAAAAN' + '!'.repeat(40);
      return new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ inlineData: { mimeType: 'image/png', data } }] } }] }), { status: 200 });
    }
    if (engine === 'blocked') return new Response(JSON.stringify({ promptFeedback: { blockReason: 'SAFETY' } }), { status: 200 });
    const data = pictureCalls().length > 1 ? PNG2 : PNG;
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data } }] } }] }), { status: 200 });
  }
  if (new URL(u).hostname === 'caesarevents.com') {
    if (u.endsWith('.html')) return new Response('<html>not a picture</html>', { status: 200, headers: { 'content-type': 'text/html' } });
    return new Response(new Uint8Array(2000).fill(7), { status: 200, headers: { 'content-type': 'image/jpeg' } });
  }
  throw new Error('unexpected fetch ' + u);
};
// viz 29.12: when `usage` is set, Google's answers carry usageMetadata and modelVersion, the way real answers do (picture
// calls: 1,120 image tokens; the fast checks: text and thinking), so the cost notes (prices.ts, "viz_cost") can be checked.
let usage = false;
const plainFetch = (globalThis as any).fetch;
(globalThis as any).fetch = async (url: string, init: any = {}) => {
  const r = await plainFetch(url, init), u = String(url);
  if (!usage || !u.startsWith('https://generativelanguage.googleapis.com/') || r.status !== 200) return r;
  const d = await r.json(), fast = /flash[a-z.-]*:generateContent/.test(u) && !/flash-image/.test(u);
  d.usageMetadata = fast ? { promptTokenCount: 2600, candidatesTokenCount: 120, thoughtsTokenCount: 900, totalTokenCount: 3620 }
    : { promptTokenCount: 7000, candidatesTokenCount: 1130, thoughtsTokenCount: 200, candidatesTokensDetails: [{ modality: 'IMAGE', tokenCount: 1120 }, { modality: 'TEXT', tokenCount: 10 }] };
  d.modelVersion = u.match(/models\/([^:]+):/)![1];
  return new Response(JSON.stringify(d), { status: 200 });
};
const isCheck = (c: Call) => /gemini-(2\.5-flash|flash-latest|3\.8-flash):generateContent/.test(c.url) && !String(c.init.body).includes('rental event furniture'); // the count, place and quality check
const floorCalls = () => calls.filter((c) => c.url.includes('flash') && String(c.init.body).includes('rental event furniture'));
const pictureCalls = () => calls.filter((c) => c.url.includes('generateContent') && !/flash(-lite|-latest)?:|flash-lite|flash-latest/.test(c.url));
const siteCalls = () => calls.filter((c) => !c.url.startsWith('https://generativelanguage.googleapis.com/'));

db.serial.visualizations = 0; // visualizations.id is a growing number in the real table, and the limits count rows up to their own id
function reset(env: Record<string, string> = {}) {
  resetDb({ profiles: [], visualizations: [] });
  calls = []; usage = false; engine = 'ok'; hold = null; downAfter = 0; seen = { tables: 1, chairs: 4 }; seenNext = []; floorAns = null;
  for (const k of Object.keys(ENV)) delete ENV[k];
  Object.assign(ENV, { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: KEY, GEMINI_API_KEY: 'g-test', FLOOR_CHECK: 'off', FLOOR_CHECK_NEXT: 'off' }, env);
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

await t('after the seat check, the picture that shows more seats is the one returned and stored; a second one with far too many is not', async () => {
  const bytes = (b64: string) => Buffer.from(b64, 'base64');
  const settled = () => new Promise((r) => setTimeout(r, 20));
  const ordered = { refs: [REF('שולחן', 6), REF('כיסא', 48)] };
  let c = await customer(), body = scene(c.ticket, ordered);
  seenNext = [{ tables: 1, chairs: 2 }, { tables: 6, chairs: 48 }];
  let r = await call(body); await settled();
  assert.equal(r.status, 200); assert.equal(r.body.tries, 2);
  const checks = calls.filter((x) => isCheck(x));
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
await t('a chair chosen from Caesar\'s site is drawn with its own photo, the app chair stays as the fallback (SITE_CHAIR, coordinator 31.12)', async () => {
  const site = { name: 'כיסא ביירון', desc: '', qty: 40, url: 'https://caesarevents.com/wp-content/byron.jpg', site_chair: true };
  const names = () => (pictureCalls().at(-1)!.body.contents[0].parts as any[]).map((x) => x.text || '').join('\n').match(/PRODUCT \d+: "[^"]*"/g);
  let c = await customer(); let r = await call(scene(c.ticket, { refs: [REF('שולחן', 4), site, REF('כיסא נפוליאון', 40, { fallback: true })] }));
  assert.equal(r.status, 200); assert.equal(r.body.site_chair, true, 'on by default');
  assert.deepEqual(names(), ['PRODUCT 1: "שולחן"', 'PRODUCT 2: "כיסא ביירון"'], 'the site chair takes the chair place, the fallback goes');
  reset({ SITE_CHAIR: 'off' } as any); c = await customer(); r = await call(scene(c.ticket, { refs: [REF('שולחן', 4), site, REF('כיסא נפוליאון', 40, { fallback: true })] }));
  assert.equal(r.body.site_chair, false); assert.equal(siteCalls().length, 0, 'off: the site photo is not fetched');
  assert.deepEqual(names(), ['PRODUCT 1: "שולחן"', 'PRODUCT 2: "כיסא נפוליאון"'], 'off: the app chair is drawn as before');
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
await t('skip switched on (CLEAR_SKIP=on) and the floor already clear: not emptied, no picture call, no row left, the picture is drawn on the photo', async () => {
  reset({ FLOOR_CHECK: 'on', CLEAR_SKIP: 'on' });
  const c = await customer(), job = uuid();
  floorAns = { ...FLOOR_OK, loose: false };
  const r = await call({ ticket: c.ticket, clear: true, job, place: PLACE });
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.cleared, r.body.empty, r.body.floor.usable, r.body.floor.empty], [false, true, true, true]);
  assert.equal(pictureCalls().length, 0); assert.ok(!db.files.has('viz/' + c.id + '/' + job + '.jpg'));
  assert.deepEqual(rows(), [], 'no picture was made, so the row is removed (not given back: that would use up RETURNS_PER_DAY)');
  assert.equal((await info()).skips_clear_when_empty, true);
  // loose furniture, or no answer to the question: emptied as today
  for (const loose of [true, undefined, 'no']) {
    reset({ FLOOR_CHECK: 'on', CLEAR_SKIP: 'on' }); const c2 = await customer(); floorAns = { ...FLOOR_OK, loose };
    const r2 = await call({ ticket: c2.ticket, clear: true, job: uuid(), place: PLACE });
    assert.equal(r2.body.cleared, true, String(loose)); assert.equal(pictureCalls().length, 1);
  }
  // the test copy has its own switch
  reset({ FLOOR_CHECK_NEXT: 'on', CLEAR_SKIP_NEXT: 'on' }); const c4 = await customer(); floorAns = { ...FLOOR_OK, loose: false };
  assert.equal((await call({ ticket: c4.ticket, clear: true, job: uuid(), place: PLACE }, { next: true })).body.empty, true);
});
await t('skip off by default (code 27.12): a clear floor is emptied as today', async () => {
  reset({ FLOOR_CHECK: 'on' }); const c3 = await customer(); floorAns = { ...FLOOR_OK, loose: false };
  assert.equal((await call({ ticket: c3.ticket, clear: true, job: uuid(), place: PLACE })).body.cleared, true);
  assert.equal(pictureCalls().length, 1);
  assert.equal((await info()).skips_clear_when_empty, false);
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
  const counts = () => calls.filter((x) => isCheck(x));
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
  assert.match(SAME_ASK, /FIXED LANDMARKS/); assert.match(SAME_ASK, /a view from higher up, a lower or higher horizon, another sky or another light makes the horizon landmark/, 'since 28.12 the camera, the sky and the light must stay (the raised view is off)');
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
  seenNext = [{ tables: 20, chairs: 60, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }, { tables: 20, chairs: 160, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }];
  await call(body3); await settled();
  assert.equal(pictureCalls().length, 2, 'up to the bound, under half the chairs still gets its second try');
  reset(); const f0 = await customer();
  seenNext = [{ tables: 20, chairs: 120, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }];
  await call(scene(f0.ticket, { refs: [REF('שולחן', 20), REF('כיסא', 160)] })); await settled();
  assert.equal(pictureCalls().length, 1, 'live walk 31.12: the chairs fix is off unless CHAIRS_FIX=on');
  reset({ CHAIRS_FIX: 'on' } as any); const f = await customer(), body4 = scene(f.ticket, { refs: [REF('שולחן', 20), REF('כיסא', 160)] });
  seenNext = [{ tables: 20, chairs: 120, same: true, lm: ['yes', 'yes', 'yes', 'yes'] }];
  await call(body4); await settled();
  assert.equal(pictureCalls().length, 2, 'release 18 (Noam 30.12, "10 עם תיקון"): three quarters of the chairs gets ONE chairs fix');
  assert.match(JSON.stringify(pictureCalls()[1].body), /UPDATE the PREVIOUS PICTURE/, 'the fix edits the same picture, not a new one');
  assert.match(JSON.stringify(pictureCalls()[1].body), /shows only about 120 dining chairs[^"]*but 160 are needed: add the 40 missing dining chairs/);
});
await t('release 18: the chairs fix is one call at most, kept only when the count is better, and never on top of the second try', async () => {
  const settled = () => new Promise((r) => setTimeout(r, 20));
  const order = { refs: [REF('שולחן', 4), REF('כיסא', 40)], items: '40 guests. Exactly 4 dining tables. Each dining table has a long RECTANGULAR top.' };
  reset({ CHAIRS_FIX: 'on' } as any); const a = await customer();
  seenNext = [{ tables: 4, chairs: 32, same: true, at: [8, 8, 8, 8] }, { tables: 4, chairs: 40, same: true, at: [10, 10, 10, 10] }];
  const r = await call(scene(a.ticket, order)); await settled();
  assert.equal(r.status, 200); assert.equal(pictureCalls().length, 2, 'one fix');
  assert.match(JSON.stringify(pictureCalls()[1].body), /shows only about 32 dining chairs \(the tables now show 8, 8, 8, 8 chairs\), but 40 are needed/);
  assert.match(JSON.stringify(pictureCalls()[1].body), /10 chairs at every dining table, the chairs above 8 at a long or oval table standing at its two short ends/);
  assert.deepEqual(rows().map((x: any) => x.provider).sort(), ['gemini:styled', 'gemini:update'], 'the fix takes a slot of the day, as an edit');
  reset({ CHAIRS_FIX: 'on' } as any); const b = await customer();
  seenNext = [{ tables: 4, chairs: 32, same: true }, { tables: 4, chairs: 30, same: true }];
  const r2 = await call(scene(b.ticket, order)); await settled();
  assert.equal(pictureCalls().length, 2, 'still one fix, no loop');
  assert.equal(r2.status, 200);
  reset({ CHAIRS_FIX: 'on' } as any); const c = await customer();
  seenNext = [{ tables: 4, chairs: 39, same: true }];
  await call(scene(c.ticket, order)); await settled();
  assert.equal(pictureCalls().length, 1, 'one chair short is a counting slip: no fix');
  reset({ CHAIRS_FIX: 'on' } as any); const d = await customer();
  seenNext = [{ tables: 2, chairs: 16, same: true }, { tables: 4, chairs: 32, same: true }];
  await call(scene(d.ticket, order)); await settled();
  assert.equal(pictureCalls().length, 2, 'a missing table gets the second try only: no third picture');
  assert.doesNotMatch(JSON.stringify(pictureCalls()[1].body), /UPDATE the PREVIOUS PICTURE/);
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

// ---- counts for every order and the quality gate (viz, night 28.12) ----
{
  const settledQ = () => new Promise((r) => setTimeout(r, 20));
  const one = { refs: [REF('שולחן', 1), REF('כיסא', 11)] };
  await t('a single table is checked too: 8 seen for 11 gets the chairs fix, 4 seen (under half) makes one more try and the closer picture is kept', async () => {
    reset(); let c = await customer();
    seenNext = [{ tables: 1, chairs: 8, same: true }];
    let r0 = await call(scene(c.ticket, one)); await settledQ();
    assert.equal(r0.body.tries, 1, 'the chairs fix is off unless CHAIRS_FIX=on (live walk 31.12)');
    reset({ CHAIRS_FIX: 'on' } as any); c = await customer();
    seenNext = [{ tables: 1, chairs: 8, same: true }];
    r0 = await call(scene(c.ticket, one)); await settledQ();
    assert.equal(r0.body.tries, 2, 'release 18 (Noam 30.12): 8 of 11 gets one chairs fix of the same picture');
    assert.match(JSON.stringify(pictureCalls()[1].body), /UPDATE the PREVIOUS PICTURE/);
    reset(); c = await customer();
    seenNext = [{ tables: 1, chairs: 4, same: true }, { tables: 1, chairs: 11, same: true }];
    const r = await call(scene(c.ticket, one)); await settledQ();
    assert.equal(r.status, 200); assert.equal(r.body.tries, 2); assert.equal(r.body.image, PNG2);
    const pc = pictureCalls(); assert.match(JSON.stringify(pc[1].body), /guests were left without a seat/);
  });
  await t('a missing table makes one more try; up to 4 tables an extra one does too, above 4 it does not (28.12 night)', async () => {
    reset(); let c = await customer();
    const two = { refs: [REF('שולחן', 2), REF('כיסא', 20)] };
    seenNext = [{ tables: 1, chairs: 10, same: true }, { tables: 2, chairs: 20, same: true }];
    let r = await call(scene(c.ticket, two)); await settledQ();
    assert.equal(r.body.tries, 2); assert.equal(r.body.image, PNG2);
    assert.match(JSON.stringify(pictureCalls()[1].body), /showed only about 1 dining tables and 10 chairs, although 2 tables and 20 chairs/);
    reset(); c = await customer();
    seenNext = [{ tables: 2, chairs: 15, same: true }, { tables: 1, chairs: 11, same: true }];
    r = await call(scene(c.ticket, one)); await settledQ();
    assert.equal(r.body.tries, 2); assert.equal(r.body.image, PNG2, 'the exact count wins');
    assert.match(JSON.stringify(pictureCalls()[1].body), /showed 2 dining tables, but the order is exactly 1 dining table\. Draw exactly 1, not 2/);
    reset(); c = await customer();
    seenNext = [{ tables: 7, chairs: 60, same: true }];
    r = await call(scene(c.ticket, { refs: [REF('שולחן', 6), REF('כיסא', 60)] })); await settledQ();
    assert.equal(r.body.tries, 1, 'above 4 tables one more table is no second picture');
  });
  await t('within the slack (11 ordered, 10 seen) the first picture stands, with no second picture', async () => {
    reset(); const c = await customer();
    seenNext = [{ tables: 1, chairs: 10, same: true }];
    const r = await call(scene(c.ticket, one)); await settledQ();
    assert.equal(r.body.tries, 1); assert.equal(pictureCalls().length, 1);
    const chk = calls.filter(isCheck); assert.equal(chk.length, 1); assert.ok(chk[0].url.includes('gemini-3.8-flash'), 'the stronger check model, pinned by name');
    assert.match(JSON.stringify(chk[0].body), /professional event planner/);
    assert.match(JSON.stringify(chk[0].body), /a sofa or armchair stands in front of the dining tables/, 'a lounge in front of the tables is a bad arrangement');
  });
  await t('the nearest tables are held to half the chairs per table: a right total with 4 at most of the nearest tables makes one more try', async () => {
    reset(); const c = await customer();
    const big = { refs: [REF('שולחן', 6), REF('כיסא', 60)] };
    seenNext = [{ tables: 6, chairs: 60, same: true, at: [4, 16, 4, 4, 16, 16] }, { tables: 6, chairs: 60, same: true, at: [10, 10, 10, 10, 10, 10] }];
    const r = await call(scene(c.ticket, big)); await settledQ();
    assert.equal(r.body.tries, 2); assert.match(JSON.stringify(pictureCalls()[1].body), /The tables had only about 4 chairs each: every table needs its 10 chairs, 4 on each long side and 1 at each end/);
  });
  await t('the side-by-side counts of the nearest tables win over one number per table (4 seen side by side where 10 were listed)', async () => {
    reset(); const c = await customer();
    const big = { refs: [REF('שולחן', 6), REF('כיסא', 60)] }, three = { near_side: 2, far_side: 2, left_end: 0, right_end: 0 }, ten = { near_side: 4, far_side: 4, left_end: 1, right_end: 1 };
    seenNext = [{ tables: 6, chairs: 60, same: true, detail: [three, three, three] }, { tables: 6, chairs: 60, same: true, detail: [ten, ten] }];
    const r = await call(scene(c.ticket, big)); await settledQ();
    assert.equal(r.body.tries, 2); assert.equal(r.body.image, PNG2);
    assert.match(JSON.stringify(calls.filter(isCheck)[0].body), /near_side/);
  });
  await t('the quality gate: a melted or floating piece makes one more try; a second picture with its own problem loses to a clean one', async () => {
    reset(); let c = await customer();
    const big = { refs: [REF('שולחן', 6), REF('כיסא', 48)] };
    seenNext = [{ tables: 6, chairs: 48, same: true, q: 'two chairs are merged into one table.' }, { tables: 6, chairs: 48, same: true }];
    let r = await call(scene(c.ticket, big)); await settledQ();
    assert.equal(r.body.tries, 2); assert.equal(r.body.image, PNG2);
    assert.match(JSON.stringify(pictureCalls()[1].body), /not good enough to show the customer: two chairs are merged into one table\./);
    reset(); c = await customer();
    seenNext = [{ tables: 6, chairs: 48, same: true, q: 'a chair floats.' }, { tables: 6, chairs: 48, same: true, q: 'a table is melted.' }];
    r = await call(scene(c.ticket, big)); await settledQ();
    assert.equal(r.body.tries, 2); assert.equal(r.body.image, PNG, 'both have a problem: the first stays');
  });
}

// ---- the guide (viz 27.12, behind GUIDE / GUIDE_NEXT, off unless "on") ----
{
  const settledG = () => new Promise((r) => setTimeout(r, 20));
  const GUIDE = { data: PLACE, mime: 'image/jpeg', tables: 3, chairs: 21, round: false };
  const ordered = { refs: [REF('שולחן', 3), REF('כיסא', 21)], guide: GUIDE };
  const textOf = (c: any) => c.body.contents[0].parts.filter((p: any) => p.text).map((p: any) => p.text).join('\n');
  await t('live: the guide is off whatever the settings say, and a guide the phone sends is ignored', async () => {
    reset({ GUIDE: 'on', GUIDE_NEXT: 'on' }); const c = await customer();
    const r = await call(scene(c.ticket, ordered)); await settledG();
    assert.equal(r.status, 200); assert.ok(!r.body.guide); assert.ok(!textOf(pictureCalls()[0]).includes('rough mock-up'));
    assert.equal((await (await handlers.visualize(new Request('https://fake.supabase.co/functions/v1/visualize'))).json()).guide, false);
  });
  await t('test copy: the guide is off there too unless GUIDE_NEXT=on (on hold since 27.12)', async () => {
    reset({}); const c = await customer();
    const r = await call(scene(c.ticket, ordered), { next: true }); await settledG();
    assert.ok(!r.body.guide); assert.ok(!textOf(pictureCalls()[0]).includes('rough mock-up'));
  });
  await t('guide on: the mock-up alone goes with the short request, and a picture that keeps the place and the tables is kept', async () => {
    reset({ GUIDE_NEXT: 'on' }); const c = await customer();
    seenNext = [{ tables: 3, chairs: 22, same: true }];
    const r = await call(scene(c.ticket, ordered), { next: true }); await settledG();
    assert.equal(r.status, 200); assert.equal(r.body.guide, true); assert.equal(r.body.tries, 1);
    const pc = pictureCalls(); assert.equal(pc.length, 1);
    const parts = pc[0].body.contents[0].parts; assert.equal(parts.length, 2, 'the mock-up and the text, no product photos');
    assert.match(textOf(pc[0]), /exactly 3 oval dining tables and exactly 21 chairs/);
    assert.equal(rows('next:user:' + c.id).length, 1, 'one slot');
  });
  await t('guide on: another place, or tables off by two, makes today\'s picture once in a slot of its own', async () => {
    for (const s of [{ tables: 3, chairs: 21, same: false }, { tables: 1, chairs: 8, same: true }]) {
      reset({ GUIDE_NEXT: 'on' }); const c = await customer();
      seenNext = [s, { tables: 3, chairs: 21, same: true }];
      const r = await call(scene(c.ticket, ordered), { next: true }); await settledG();
      assert.equal(r.status, 200); assert.ok(!r.body.guide, JSON.stringify(s)); assert.equal(r.body.tries, 2);
      const pc = pictureCalls(); assert.equal(pc.length, 2); assert.ok(!textOf(pc[1]).includes('rough mock-up'), 'the second is today\'s request');
      assert.equal(rows('next:user:' + c.id).length, 2);
    }
  });
  await t('guide on: after today\'s picture is made instead, the usual check draws no third picture', async () => {
    reset({ GUIDE_NEXT: 'on' }); const c = await customer();
    seenNext = [{ tables: 3, chairs: 21, same: false }, { tables: 0, chairs: 0, same: true }];
    const r = await call(scene(c.ticket, ordered), { next: true }); await settledG();
    assert.equal(r.status, 200); assert.equal(r.body.tries, 2); assert.equal(pictureCalls().length, 2, 'at most 2 picture calls');
    assert.equal(rows('next:user:' + c.id).length, 2);
  });
  await t('guide on: a guide picture of another place is never shown when today\'s cannot be made (no slot, or it fails)', async () => {
    for (const how of ['no slot', 'fails']) {
      reset({ GUIDE_NEXT: 'on' }); const c = await customer();
      if (how === 'no slot') fill('next:user:' + c.id, 29); else downAfter = 1;
      seenNext = [{ tables: 3, chairs: 21, same: false }];
      const r = await call(scene(c.ticket, ordered), { next: true }); await settledG();
      assert.equal(r.status, 422, how); assert.equal(r.body.error, 'place'); assert.ok(!r.body.image, how);
      assert.equal(rows('next:user:' + c.id).length, how === 'no slot' ? 29 : 0, how + ': the pictures are given back');
    }
  });
  await t('guide on: a guide picture only a count off is kept when today\'s cannot be made', async () => {
    for (const how of ['no slot', 'fails']) {
      reset({ GUIDE_NEXT: 'on' }); const c = await customer();
      if (how === 'no slot') fill('next:user:' + c.id, 29); else downAfter = 1;
      seenNext = [{ tables: 1, chairs: 8, same: true }];
      const r = await call(scene(c.ticket, ordered), { next: true }); await settledG();
      assert.equal(r.status, 200, how); assert.equal(r.body.guide, true, how);
    }
  });
  await t('guide on: no count answer keeps the guide picture; a bad or empty guide is ignored; an edit never uses it', async () => {
    reset({ GUIDE_NEXT: 'on' }); let c = await customer(); seenNext = []; seen = null as any;
    let r = await call(scene(c.ticket, ordered), { next: true }); await settledG(); assert.equal(r.body.guide, true); assert.equal(pictureCalls().length, 1);
    for (const bad of [{ ...GUIDE, data: 'x' }, { ...GUIDE, tables: 0 }, 'yes']) {
      reset({ GUIDE_NEXT: 'on' }); c = await customer();
      r = await call(scene(c.ticket, { ...ordered, guide: bad }), { next: true }); await settledG();
      assert.ok(!r.body.guide, JSON.stringify(bad).slice(0, 40)); assert.ok(!textOf(pictureCalls()[0]).includes('rough mock-up'));
    }
  });
}
await t('the whole order text reaches the model: 1,150 characters are not cut (night 28.12: 700 cut the side-by-side words)', async () => {
  assert.equal(VZM.ITEMS_MAX, 1600);
  reset(); const c = await customer();
  const items = 'x'.repeat(1100) + ' the camera does not move.';
  seenNext = [{ tables: 6, chairs: 48, same: true }];
  await call(scene(c.ticket, { refs: [REF('שולחן', 6), REF('כיסא', 48)], items }));
  assert.match(JSON.stringify(pictureCalls()[0].body), /x{1100} the camera does not move\./);
});
await t('SEAT_LABEL: off unless "on"; on, the seats per table stand beside the table and chair photos (28.12, not paid-tested)', async () => {
  const has = () => /Count the chairs at each table before you answer/.test(JSON.stringify(pictureCalls()[0].body));
  const order = { refs: [REF('שולחן', 3), REF('כיסא', 30)] };
  for (const [env, next, on] of [[{}, false, false], [{}, true, false], [{ SEAT_LABEL_NEXT: 'on' }, false, false], [{ SEAT_LABEL_NEXT: 'on' }, true, true], [{ SEAT_LABEL: 'on' }, false, true], [{ SEAT_LABEL: 'on' }, true, false]] as const) {
    reset(env as any); const c = await customer(); seenNext = [{ tables: 3, chairs: 30, same: true }];
    await call(scene(c.ticket, order), { next });
    assert.equal(has(), on, JSON.stringify(env) + (next ? ' -next' : ' live'));
  }
  reset({ SEAT_LABEL_NEXT: 'on' } as any); const d = await customer(); seenNext = [{ tables: 3, chairs: 30, same: true }];
  await call(scene(d.ticket, order), { next: true });
  assert.match(JSON.stringify(pictureCalls()[0].body), /These 30 chairs stand at the 3 dining tables: 10 chairs at every one of them, none left over/);
  reset({ SEAT_LABEL_NEXT: 'on' } as any); const e = await customer(); seenNext = [{ tables: 3, chairs: 30, same: true }];
  await call(scene(e.ticket, { ...order, dining: false }), { next: true });
  assert.ok(!has(), 'a standing event (dining: false) never gets a seat line');
  assert.equal(VZM.seatLabel([REF('שולחן', 3), REF('כיסא', 31)] as any, 0, ''), ' Each of these 3 tables seats its guests: 11 chairs at 1 of them and 10 at the other 2. Count the chairs at each table before you answer; a table with fewer is wrong.');
  assert.equal(VZM.seatLabel([REF('שולחן', 3), REF('כיסא', 30)] as any, 0, 'ONE long banquet table'), '', 'one long table: no per-table words');
  assert.equal(VZM.seatLabel([REF('שולחן', 3), REF('כיסא', 30)] as any, 2, ''), '', 'other products: nothing added');
  // viz 28.12 night: above 8 a table at a long table, the two end chairs are named (live pictures drew 8 of 10: the ends)
  assert.match(VZM.seatLabel([REF('שולחן', 3), REF('כיסא', 30)] as any, 0, 'Each dining table has a long RECTANGULAR top'), /one chair at the head and one at the foot.*a long table with chairs on its long sides only is wrong\. Count the chairs/);
  assert.ok(!/head and one at the foot/.test(VZM.seatLabel([REF('שולחן', 3), REF('כיסא', 24)] as any, 0, '')), '8 a table: no end chairs to name');
  assert.ok(!/head and one at the foot/.test(VZM.seatLabel([REF('שולחן', 3), REF('כיסא', 30)] as any, 0, '30 chairs evenly around each round table')), 'a round table has no ends');
});
// ---- what each picture cost (viz 29.12, release 17): one events row per billed Google call, nothing about the customer ----
const PR = await import('../supabase/functions/visualize/prices.ts');
const costs = (next = false) => (db.tables.events || []).filter((x: Row) => x.name === (next ? 'viz_cost_next' : 'viz_cost'));
const settle = () => new Promise((r) => setTimeout(r, 20));
await t('cost notes: a picture and its count check each leave one viz_cost row, with tokens and dollars and no customer', async () => {
  usage = true; db.tables.events = [];
  const c = await customer(), body = scene(c.ticket);
  seenNext = [{ tables: 1, chairs: 4, same: true }];
  const r = await call(body); await settle();
  assert.equal(r.status, 200); assert.equal(r.body.image, PNG);
  const ev = costs();
  assert.deepEqual(ev.map((x) => x.props.step), ['styled', 'check']);
  for (const x of ev) {
    assert.equal(x.session, '-'); assert.equal(x.source, 'visualize'); assert.equal(x.user_id, undefined);
    assert.deepEqual(Object.keys(x.props).sort(), ['img', 'in', 'model', 'ok', 'out', 'pv', 'req', 'step', 'think', 'usd'].sort());
    assert.equal(x.props.pv, PR.PRICES_DATE); assert.match(x.props.req, /^[0-9a-f]{8}$/);
  }
  assert.equal(ev[0].props.req, ev[1].props.req, 'one request, one id: the calls of one picture add up');
  assert.deepEqual([ev[0].props.model, ev[0].props.in, ev[0].props.img, ev[0].props.out, ev[0].props.think, ev[0].props.ok], ['gemini-nano-banana-3', 7000, 1120, 1130, 200, true]);
  assert.equal(ev[0].props.usd, PR.costUsd('gemini-nano-banana-3', { in: 7000, out: 1130, think: 200, img: 1120 }));
  assert.ok(ev[0].props.usd > 0.04 && ev[0].props.usd < 0.05, 'a 1K picture with 7,000 tokens in: about $0.046');
  assert.deepEqual([ev[1].props.model, ev[1].props.img], ['gemini-3.8-flash', 0]);
  assert.ok(ev[1].props.usd > 0.004 && ev[1].props.usd < 0.012, 'the check: well under a cent');
  const all = JSON.stringify(ev);
  for (const bad of [c.id, body.job, 'שולחן', 'בוהו', String(rows()[0].id)]) assert.ok(!all.includes('"' + bad + '"') && !all.includes(bad.length > 4 ? bad : '\u0000'), 'the note holds ' + bad);
});
await t('cost notes: the test copy writes viz_cost_next; a second try and its check get rows of their own', async () => {
  usage = true; db.tables.events = [];
  const c = await customer();
  seenNext = [{ tables: 6, chairs: 48 }];
  await call(scene(c.ticket, { refs: [REF('שולחן', 6), REF('כיסא', 48)] }), { next: true }); await settle();
  assert.equal(costs().length, 0, 'nothing under the live name');
  assert.deepEqual(costs(true).map((x) => x.props.step), ['styled', 'check']);
  reset(); usage = true; db.tables.events = [];
  const d = await customer();
  seenNext = [{ tables: 1, chairs: 2 }, { tables: 6, chairs: 48 }];
  const r = await call(scene(d.ticket, { refs: [REF('שולחן', 6), REF('כיסא', 48)] })); await settle();
  assert.equal(r.body.tries, 2);
  assert.deepEqual(costs().map((x) => x.props.step), ['styled', 'check', 'second', 'check']);
  assert.equal(new Set(costs().map((x) => x.props.req)).size, 1);
});
await t('cost notes: emptying with the floor check leaves a floor row and a clear row; a refused photo only the floor row', async () => {
  reset({ FLOOR_CHECK: 'on' }); usage = true; db.tables.events = [];
  const c = await customer();
  floorAns = FLOOR_OK;
  await call({ ticket: c.ticket, clear: true, job: uuid(), place: PLACE }); await settle();
  assert.deepEqual(costs().map((x) => [x.props.step, x.props.model]), [['floor', 'gemini-3.5-flash-lite'], ['clear', 'gemini-nano-banana-3']]);
  assert.ok(costs()[0].props.usd > 0 && costs()[0].props.usd < 0.01);
  db.tables.events = []; floorAns = { usable: false };
  await call({ ticket: c.ticket, clear: true, job: uuid(), place: PLACE }); await settle();
  assert.deepEqual(costs().map((x) => x.props.step), ['floor']);
});
await t('cost notes: when the note cannot be written the picture is the same; a refused or failed call leaves none', async () => {
  usage = true; db.tables.events = [];
  const c = await customer(); db.failOn = { table: 'events', op: 'insert' };
  const { value: r, logs } = await quiet(async () => { const x = await call(scene(c.ticket)); await settle(); return x; });
  assert.equal(r.status, 200); assert.equal(r.body.image, PNG); assert.equal(rows().length, 1);
  assert.match(logs, /cost note not kept/);
  db.failOn = {}; db.tables.events = []; engine = 'down';
  await quiet(async () => { await call(scene(c.ticket)); await settle(); });
  assert.equal(costs().length, 0, 'Google down (5xx): not billed, no note');
  usage = false; engine = 'ok';
  await call(scene(c.ticket)); await settle();
  assert.equal(costs().length, 0, 'an answer with no usage figures leaves no note');
});
await t('prices: one table, a dated change, aliases and unknown models', async () => {
  const at = new Date('2026-12-30T12:00:00Z'), jan = new Date('2027-01-02T12:00:00Z');
  assert.equal(PR.modelKey('models/gemini-3-pro-image-preview'), 'gemini-3-pro-image');
  assert.equal(PR.modelKey('gemini-3.8-flash-001'), 'gemini-3.8-flash');
  assert.equal(PR.modelKey('gemini-flash-latest'), 'gemini-3.8-flash');
  assert.equal(PR.modelKey('gemini-3.8-flash-lite'), '', 'a model that only starts like a known one is not priced as it');
  assert.equal(PR.modelKey('gemini-3.5-flash-lite'), 'gemini-3.5-flash-lite');
  assert.equal(PR.costUsd('gemini-nano-banana-3', { in: 0, out: 1120, think: 0, img: 1120 }, at), 0.0336, 'a 1K picture: $0.0336');
  assert.equal(PR.costUsd('gemini-3-pro-image', { in: 0, out: 1120, think: 0, img: 1120 }, at), 0.1344, "Pro's 1K picture, as Google's page");
  assert.equal(PR.costUsd('gemini-3.8-flash', { in: 1e6, out: 0, think: 1e6, img: 0 }, at), 4.5);
  assert.equal(PR.costUsd('gemini-3.8-flash', { in: 1e6, out: 0, think: 1e6, img: 0 }, jan), 9, 'the price Google set for 1.1.2027');
  assert.equal(PR.costUsd('some-new-model', { in: 10, out: 10, think: 0, img: 0 }, at), null, 'unknown: no guess');
  assert.equal(PR.costUsd('gemini-3.8-flash', { in: 10, out: 1130, think: 0, img: 1120 }, at), null, 'image tokens from a model with no image price: no guess');
  assert.equal(PR.costRow('styled', 'gemini-nano-banana-3', { candidates: [] }, true, 'abc'), null, 'no usage figures: no row');
  const row = PR.costRow('weird' as any, 'x', { usageMetadata: { promptTokenCount: 5, candidatesTokenCount: -3, thoughtsTokenCount: 'a' }, modelVersion: 'gemini-3.8-flash<script>' }, false, 'a-b_c!d', at)!;
  assert.deepEqual([row.step, row.model, row.in, row.out, row.think, row.req], ['styled', 'gemini-3.8-flashscript', 5, 0, 0, 'abcd'], 'odd values are cleaned, never kept as sent');
  for (const [name, list] of Object.entries(PR.PRICES)) for (const p of list) {
    assert.ok(p.in > 0 && p.out > 0 && (p.img === undefined || p.img > 0), name);
    assert.ok(!p.from || /^\d{4}-\d{2}-\d{2}$/.test(p.from), name + ' from');
  }
  const src = (await import('node:fs')).readFileSync(new URL('../supabase/functions/visualize/index.ts', import.meta.url), 'utf8');
  assert.ok(PR.PRICES[src.match(/const IMAGE_MODEL = "([^"]+)"/)![1]], 'the picture model has a price');
  assert.ok(PR.PRICES[src.match(/const SECOND_MODEL = "([^"]+)"/)![1]], 'the second model has a price');
  assert.ok(PR.PRICES[src.match(/export const SEAT_MODEL = "([^"]+)"/)![1]], 'the check model has a price');
});
// ---- items Caesar's staff add in the back office (viz 29.12, release 17) ----
const U1 = '0f1e2d3c-4b5a-4968-8776-655443322110';
const OUR = 'https://fake.supabase.co/storage/v1/object/public/products/catalog/img/';
const ourCalls = () => calls.filter((c) => c.url.startsWith('https://fake.supabase.co/storage/'));
{
  const before = (globalThis as any).fetch;
  (globalThis as any).fetch = async (url: string, init: any = {}) => {
    const u = String(url);
    if (!u.startsWith('https://fake.supabase.co/storage/')) return before(url, init);
    calls.push({ url: u, init, body: null });
    return new Response(new Uint8Array(3000).fill(9), { status: 200, headers: { 'content-type': 'image/jpeg' } });
  };
}
await t("a staff photo is fetched from exactly our own products/catalog/img path, nothing else of our storage or anyone's", async () => {
  const c = await customer();
  const urls = [OUR + U1 + '.jpg', OUR + U1 + '-t.jpg', OUR + 'not-a-uuid.jpg', OUR + U1 + '.jpg?download=1',
    'https://fake.supabase.co/storage/v1/object/public/products/catalog/live.json', 'https://fake.supabase.co/storage/v1/object/public/viz/' + U1 + '.jpg',
    'https://fake.supabase.co/storage/v1/object/sign/products/catalog/img/' + U1 + '.jpg', 'https://other.supabase.co/storage/v1/object/public/products/catalog/img/' + U1 + '.jpg',
    'http://fake.supabase.co/storage/v1/object/public/products/catalog/img/' + U1 + '.jpg', 'https://user@fake.supabase.co/storage/v1/object/public/products/catalog/img/' + U1 + '.jpg',
    'https://fake.supabase.co:444/storage/v1/object/public/products/catalog/img/' + U1 + '.jpg', OUR + '../../viz/' + U1 + '.jpg'];
  const { value: r, logs } = await quiet(() => call(scene(c.ticket, { refs: urls.map((url, i) => ({ name: 'פריט ' + i, qty: 1, url })) })));
  assert.equal(r.status, 200);
  assert.deepEqual(ourCalls().map((x) => x.url), [OUR + U1 + '.jpg', OUR + U1 + '-t.jpg']);
  assert.ok(ourCalls().every((x) => x.init.redirect === 'error'));
  assert.equal(r.body.photos, 2);
  assert.equal((logs.match(/item photo not used/g) || []).length, urls.length - 2, 'each item without its photo is logged (no name, no address)');
  assert.ok(!logs.includes(U1), 'no photo address in the log');
});
await t('a new item with only a name, a group, a size and a phone photo: its own line in the request, its photo right after it', async () => {
  const c = await customer();
  const r = await call(scene(c.ticket, { refs: [REF('שולחן', 1), REF('כיסא', 4), { name: 'עמוד פרחים לבן', desc: 'גובה 1.2 מ׳', qty: 2, url: OUR + U1 + '.jpg' }] }));
  assert.equal(r.status, 200); assert.equal(r.body.photos, 3);
  const parts = pictureCalls()[0].body.contents[0].parts;
  const at = parts.findIndex((x: any) => typeof x.text === 'string' && x.text.startsWith('PRODUCT 3: "עמוד פרחים לבן" (גובה 1.2 מ׳). Quantity in this event: 2 (all of them, and never more).'));
  assert.ok(at > 0, JSON.stringify(parts.map((x: any) => x.text && x.text.slice(0, 60))));
  assert.deepEqual(parts[at + 1], { inline_data: { mime_type: 'image/jpeg', data: Buffer.from(new Uint8Array(3000).fill(9)).toString('base64') } }, 'its photo follows its line');
});
// ---- the customer's own site pieces (viz 29.12, SITE_DRAW, off unless "on") ----
await t('SITE_DRAW off (live and test copy): pieces marked extra are dropped before any fetch, and the request is word for word today\'s', async () => {
  const extra = { name: 'פינת ישיבה ראטן', desc: '', qty: 1, url: OUR + U1 + '.jpg', extra: true };
  for (const [env, next] of [[{}, false], [{}, true], [{ SITE_DRAW_NEXT: 'on' }, false], [{ SITE_DRAW: 'on' }, true]] as const) {
    reset(env as any); const c = await customer();
    await call(scene(c.ticket), { next }); const plainBody = JSON.stringify(pictureCalls()[0].body);
    reset(env as any); const d = await customer();
    const r = await call(scene(d.ticket, { refs: [REF('שולחן', 1), REF('כיסא', 4), extra], items_site: 'שולחן וכיסאות Also from the customer\'s own list: 1×פינת ישיבה ראטן.' }), { next });
    assert.equal(r.status, 200); assert.equal(r.body.site, undefined, JSON.stringify(env));
    assert.equal(ourCalls().length, 0, 'its photo is never fetched');
    assert.equal(JSON.stringify(pictureCalls()[0].body), plainBody, JSON.stringify(env) + (next ? ' -next' : ' live'));
  }
});
await t('SITE_DRAW on: each piece gets its own line and photo after the order\'s, the order text names them, and the reply says so', async () => {
  for (const [env, next] of [[{ SITE_DRAW: 'on' }, false], [{ SITE_DRAW_NEXT: 'on' }, true]] as const) {
    reset(env as any); const c = await customer();
    const r = await call(scene(c.ticket, { refs: [REF('שולחן', 1), REF('כיסא', 4), { name: 'פינת ישיבה ראטן', desc: 'ספה ושתי כורסאות', qty: 1, url: OUR + U1 + '.jpg', extra: true }],
      items_site: 'שולחן וכיסאות Also from the customer\'s own list, each looking exactly like its catalog photo: 1×פינת ישיבה ראטן.' }), { next });
    assert.equal(r.status, 200); assert.equal(r.body.site, true); assert.equal(r.body.photos, 3);
    const body = JSON.stringify(pictureCalls()[0].body);
    assert.match(body, /PRODUCT 3: \\"פינת ישיבה ראטן\\" \(ספה ושתי כורסאות\)/);
    assert.match(body, /Also from the customer's own list, each looking exactly like its catalog photo: 1×פינת ישיבה ראטן/);
    assert.equal(ourCalls().length, 1);
  }
  reset({ SITE_DRAW: 'on' }); const d = await customer();
  const r = await call(scene(d.ticket, { items_site: 'Also place, with no photo, as the words say: 1×כד ענקי.' }));
  assert.equal(r.body.site, true, '1.1: site furniture with no photo slot left is still named in the words, so that text is read');
  assert.equal(r.body.site_on, true, 'and every reply says the switch is on');
  assert.ok(JSON.stringify(pictureCalls()[0].body).includes('כד ענקי'));
  reset({}); const e = await customer();
  const off = await call(scene(e.ticket, { items_site: 'never read' }));
  assert.equal(off.body.site_on, false, 'switch off: the reply says so');
  assert.ok(!JSON.stringify(pictureCalls()[0].body).includes('never read'), 'and the words are today\'s');
});
console.log('visualize-handler: ' + n + ' passed');
