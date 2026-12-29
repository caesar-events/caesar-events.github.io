// Run: node --experimental-strip-types tests/admin-actions.test.mts
// The back office's everyday actions in supabase/functions/admin/index.ts, run in Node against the in-memory database
// (tools/fake-supabase.mts). tests/admin-handler.test.mts covers the door (the admin code, the lockout, the caps on
// deleting customers and sweeping pictures); this covers what each action does once inside: the stats and cost
// numbers, the spec list the rep reads, changing a spec's status and the rep's follow-up, adding a product with its
// picture, deleting one customer for good, and actually deleting old pictures.
import assert from 'node:assert/strict';
import { db, resetDb, uuid, type Row } from '../tools/fake-supabase.mts';

const CODE = 'right-admin-code-1234';
const ENV: Record<string, string> = { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'test-service-key-for-hmac', ADMIN_CODE: CODE };
let handler: (req: Request) => Promise<Response>;
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { handler = h; } };
(globalThis as any).fetch = async (u: string) => { throw new Error('unexpected fetch ' + u); };

db.serial.events = 0;
function reset() {
  resetDb({ events: [], products: [{ id: 'plate', kind: 'extra', name: 'צלחת לבנה', price_ils: 4, image_url: null, sort: 1, active: true }], orders: [], profiles: [], email_codes: [], order_followups: [] });
  db.keys = { order_followups: 'order_id' };
}
reset();
await import('../supabase/functions/admin/index.ts');
assert.ok(handler!, 'index.ts registered its handler');

const send = async (body: unknown, fn = 'admin') => {
  const r = await handler(new Request('https://fake.supabase.co/functions/v1/' + fn, { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-code': CODE, 'cf-connecting-ip': '10.0.0.1' }, body: JSON.stringify(body) }));
  return { status: r.status, body: await r.json() };
};
const daysAgo = (d: number) => new Date(Date.now() - d * 864e5).toISOString();
// a customer with an account, a profile and one spec with a picture in their folder
function customer(email = 'dana@example.com', o: Row = {}) {
  const uid = uuid(), oid = uuid(), viz = uuid();
  db.users.push({ id: uid, email, user_metadata: { name: 'דנה' } });
  db.tables.profiles.push({ id: uid, email, phone: '0501234567', verified: true });
  db.tables.orders.push({ id: oid, user_id: uid, created_at: daysAgo(1), guests: 40, note: '', status: 'new', visualization_url: viz, ...o });
  db.files.set(`viz/${uid}/${viz}.jpg`, new Uint8Array([0xff, 0xd8, 0xff])); db.fileAt.set(`viz/${uid}/${viz}.jpg`, daysAgo(1));
  return { uid, oid, viz };
}
// a picture of at least 500 base64 letters, as the back office sends it
const PIC = Buffer.from(new Uint8Array(600).map((_, i) => (i < 3 ? [0xff, 0xd8, 0xff][i] : i % 251))).toString('base64');

let n = 0;
const t = async (name: string, f: () => Promise<void>) => { reset(); try { await f(); } catch (e) { console.error('FAILED:', name); throw e; } n++; };

await t('the spec list carries the phone\'s notes with the catalog\'s names and the call-back reason (UX rep audit 13.12)', async () => {
  const c = customer();
  db.tables.events.push({ id: 9001, name: 'order', session: '-', props: { order_id: c.oid, details: { callback: ['complaint'] }, app: { tight: ['plate', 'gone-id'], big: 60 } }, at: daysAgo(1) });
  // id far from the door's own attempt rows (serial from 1), which the door deletes by id
  const o = (await send({ action: 'orders' })).body.orders[0];
  assert.deepEqual(o.app, { big: 60, tight: ['צלחת לבנה', 'gone-id'], nofit: [], sample: false, more: 0 });
  assert.equal(o.callback, 'תלונה');
});
await t('the spec list sends no price: an old spec\'s lines lose their price fields, and the rest stays (no prices, Noam 22.12)', async () => {
  const lines = [{ id: 'plate', name: 'צלחת לבנה', q: 40, color: null, price: 4 }, { id: 'site-10113', name: 'כיסא שבלי לבן', q: 40, unit_price: 9, total: 360, group: 'seating' }, 'odd', null];
  customer('dana@example.com', { lines });
  const r = await send({ action: 'orders' });
  assert.equal(r.status, 200);
  const got = r.body.orders[0].lines;
  assert.deepEqual(got, [{ id: 'plate', name: 'צלחת לבנה', q: 40, color: null }, { id: 'site-10113', name: 'כיסא שבלי לבן', q: 40, group: 'seating' }, 'odd', null]);
  assert.ok(!/price|total/i.test(JSON.stringify(r.body.orders)), 'no price field anywhere in the spec list');
  // a long spec (60 site pieces and the app's own lines) comes back whole
  db.tables.orders[0].lines = Array.from({ length: 90 }, (_, i) => ({ id: 'site-' + (10000 + i), name: 'פריט ' + i, q: 1 + i, price: 5 }));
  const long = (await send({ action: 'orders' })).body.orders[0].lines;
  assert.equal(long.length, 90);
  assert.ok(long.every((l: Record<string, unknown>) => !('price' in l) && l.q > 0));
});
await t('stats and costs ask the database for whole days, and keep the per-picture and per-chat prices in range', async () => {
  db.rpcs = { admin_stats: (a) => ({ days: a.days }), admin_costs: (a) => a };
  // (29.12) "specs sent" is read from the same order events as the from line and the funnel's last step, so the three agree
  assert.deepEqual((await send({ action: 'stats', days: 7.4 })).body, { ok: true, role: 'manager', stats: { days: 7, orders: 0, from: { ad: 0, site: 0, rep: 0, none: 0 }, by_from: Object.fromEntries(['open', 'photo', 'join', 'list', 'sent', 'qs', 'qs_done'].map((k) => [k, { ad: 0, site: 0, rep: 0, none: 0 }])) } });
  assert.equal((await send({ action: 'stats' })).body.stats.days, 30, 'no days means 30');
  const c = await send({ action: 'costs', days: 14, image_ils: 0.5, chat_ils: 0.02 });
  assert.deepEqual(c.body.costs, { days: 14, image_ils: 0.5, chat_ils: 0.02 });
  for (const bad of [{ image_ils: 1e6, chat_ils: -1 }, { image_ils: 'x', chat_ils: 0 }]) {
    const r = await send({ action: 'costs', ...bad });
    assert.deepEqual([r.body.costs.image_ils, r.body.costs.chat_ils], [0.41, 0.03], 'out of range falls back to the set price');
  }
  db.failOn = { table: 'rpc' };
  for (const action of ['stats', 'costs']) { const r = await send({ action }); assert.equal(r.status, 500); assert.deepEqual(r.body, { error: 'server' }); }
});
await t('the spec list gives the rep the customer\'s details, name, a picture link and the spec number, never the account id', async () => {
  const c = customer();
  db.tables.events.push({ id: 1, name: 'order', session: '-', props: { order_id: c.oid, kind: 'brit' }, at: daysAgo(1) });
  const r = await send({ action: 'orders' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const o = r.body.orders[0];
  assert.equal(o.email, 'dana@example.com'); assert.equal(o.phone, '0501234567');
  assert.equal(o.no, 'K-' + c.oid.slice(0, 6).toUpperCase());
  assert.equal(o.picture, `https://signed.example/${c.uid}/${c.viz}.jpg`, 'a signed link to the picture in the customer\'s own folder');
  assert.ok(!('user_id' in o) && !('visualization_url' in o), 'no account id or storage name leaves the function');
  assert.ok(JSON.stringify(o).includes('דנה'), 'the name from the sign-up');
  assert.ok(r.body.tracking === true && o.track && typeof r.body.today === 'string');
  assert.equal(o.verified, true, 'the rep sees whether the email was proven');
  db.tables.profiles[0].verified = false;
  assert.equal((await send({ action: 'orders' })).body.orders[0].verified, false);
  db.files.clear();
  assert.equal((await send({ action: 'orders' })).body.orders[0].picture, '', 'no picture, no link');
});
await t('the spec list gives the rep the place (emptied photo) and the seating plan beside the picture, from the customer\'s own folder only (14.12)', async () => {
  const c = customer(), place = uuid(), other = customer('noa@example.com');
  db.files.set(`viz/${c.uid}/${place}.jpg`, new Uint8Array([0xff, 0xd8, 0xff]));
  db.files.set(`viz/${c.uid}/plan-${c.oid}.png`, new Uint8Array([0x89, 0x50]));
  db.files.set(`viz/${other.uid}/${place}.jpg`, new Uint8Array([0xff, 0xd8, 0xff]));
  db.tables.events.push({ id: 9101, name: 'order', session: '-', props: { order_id: c.oid, place_photo: place }, at: daysAgo(1) });
  // the other customer's order names the same id: it's looked up in their folder, never in Dana's
  db.tables.events.push({ id: 9102, name: 'order', session: '-', props: { order_id: other.oid, place_photo: '../' + c.uid + '/' + place }, at: daysAgo(1) });
  const all = (await send({ action: 'orders' })).body.orders;
  const o = all.find((x: Row) => x.email === 'dana@example.com'), p = all.find((x: Row) => x.email === 'noa@example.com');
  assert.equal(o.place_photo, `https://signed.example/${c.uid}/${place}.jpg`);
  assert.equal(o.plan, `https://signed.example/${c.uid}/plan-${c.oid}.png`);
  assert.equal(p.place_photo, '', 'an id that is not a UUID gives no link');
  assert.equal(p.plan, '', 'no plan kept, no link');
  db.files.clear();
  const again = (await send({ action: 'orders' })).body.orders.find((x: Row) => x.email === 'dana@example.com');
  assert.equal(again.place_photo, ''); assert.equal(again.plan, '');
});
await t('a spec\'s status takes only the four known values and a real spec id', async () => {
  const c = customer();
  assert.deepEqual((await send({ action: 'order_status', id: c.oid, status: 'confirmed' })).body, { ok: true });
  assert.equal(db.tables.orders[0].status, 'confirmed');
  assert.equal((await send({ action: 'order_status', id: c.oid, status: 'deleted' })).status, 400);
  assert.equal((await send({ action: 'order_status', id: 'x', status: 'paid' })).status, 400);
  assert.equal((await send({ action: 'order_status', id: uuid(), status: 'paid' })).status, 404);
  assert.equal(db.tables.orders[0].status, 'confirmed');
});
await t('the rep\'s follow-up is saved for one spec, shows in the list, and refuses a bad value or id', async () => {
  const c = customer();
  const r = await send({ action: 'order_track', id: c.oid, fields: { handler: 'יוסי', follow_up: 'in_talk', rep_note: 'להתקשר <b>בערב</b>' } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.track.handler, 'יוסי');
  assert.ok(!String(db.tables.order_followups[0].rep_note).includes('<'), 'no markup is kept');
  assert.equal((await send({ action: 'orders' })).body.orders[0].track.follow_up, 'in_talk');
  assert.equal((await send({ action: 'order_track', id: c.oid, fields: { follow_up: 'sold' } })).body.error, 'follow_up');
  assert.equal((await send({ action: 'order_track', id: 'nope', fields: {} })).status, 400);
  assert.equal(db.tables.order_followups.length, 1);
});
await t('a new product needs a name, a known kind, sizes in range and a picture; it starts unpriced and hidden from nothing', async () => {
  const r = await send({ action: 'product_create', fields: { name: 'כיסא חדש מעץ', kind: 'chair', width_m: 0.45, depth_m: '', height_m: 0.9 }, image: PIC, image_mime: 'image/png' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const p = db.tables.products.find((x) => x.id === r.body.product.id)!;
  assert.match(p.id, /^c-[0-9a-f]{8}$/);
  assert.deepEqual([p.price_ils, p.active, p.sort, p.depth_m, p.short_name], [0, true, 500, null, 'כיסא חדש']);
  assert.match(p.image_url, /\/products\/c-[0-9a-f]{8}-\d+\.png$/);
  assert.ok([...db.files.keys()].some((k) => k.startsWith('products/' + p.id)), 'the picture is stored');
  const before = db.tables.products.length;
  for (const [fields, image, err] of [
    [{ name: 'x', kind: 'chair' }, PIC, 'name'], [{ name: 'כיסא', kind: 'rocket' }, PIC, 'kind'],
    [{ name: 'כיסא', kind: 'chair', width_m: 50 }, PIC, 'size'], [{ name: 'כיסא', kind: 'chair' }, 'short', 'image'],
    [{ name: 'כיסא', kind: 'chair' }, '<svg onload=alert(1)>' + 'A'.repeat(600), 'image'],
    [{ name: 'כיסא', kind: 'chair' }, Buffer.from('%PDF-1.7 ' + 'x'.repeat(600)).toString('base64'), 'image'], // valid base64, not a picture
    [{ name: 'כיסא', kind: 'chair' }, 'A'.repeat(800), 'image'], // valid base64 of zero bytes
  ] as const) assert.equal((await send({ action: 'product_create', fields, image })).body.error, err);
  assert.equal(db.tables.products.length, before, 'a refused product writes nothing');
  const tb = await send({ action: 'product_create', fields: { name: 'שולחן חדש', kind: 'table' }, image: PIC });
  assert.equal(db.tables.products.find((x) => x.id === tb.body.product.id)!.seats, 8, 'a new table seats 8 until changed');
});
await t('a product\'s picture can be replaced, and its sizes cleared', async () => {
  const r = await send({ action: 'product_update', id: 'plate', fields: { width_m: null }, image: PIC, image_mime: 'image/webp' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.match(db.tables.products[0].image_url, /\/products\/plate-\d+\.webp$/);
  assert.equal(db.tables.products[0].width_m, null);
  assert.equal((await send({ action: 'product_update', id: 'plate', fields: {}, image: 'bad' })).body.error, 'image');
  const html = Buffer.from('<html><script>alert(1)</script>' + ' '.repeat(600)).toString('base64');
  assert.equal((await send({ action: 'product_update', id: 'plate', fields: {}, image: html, image_mime: 'image/png' })).body.error, 'image', 'base64 that is not a picture is refused');
  assert.match(db.tables.products[0].image_url, /\.webp$/, 'the refused upload leaves the earlier picture');
  assert.equal((await send({ action: 'product_update', id: 'plate', fields: {} })).body.error, 'input');
});
await t('deleting a customer removes their specs, pictures, events, codes and account, and keeps only counts', async () => {
  const c = customer('dana@example.com');
  const other = customer('other@example.com');
  db.tables.events.push({ id: 5, name: 'order', user_id: c.uid, session: '-', props: {}, at: daysAgo(1) });
  db.tables.email_codes.push({ email: 'dana@example.com', hash: 'h' });
  db.files.set(`viz/${c.uid}/${uuid()}.jpg`, new Uint8Array(1));
  assert.equal((await send({ action: 'customer_forget', id: c.oid, email: 'someone@else.com' })).body.error, 'confirm', 'the typed email must be the customer\'s');
  assert.equal(db.tables.orders.length, 2);
  const r = await send({ action: 'customer_forget', id: c.oid, email: 'Dana@Example.com' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.orders, 1);
  assert.ok(r.body.files >= 2, 'both files in their folder (and the older place a picture may sit) are cleared');
  assert.deepEqual(db.tables.orders.map((o) => o.id), [other.oid]);
  assert.ok(![...db.files.keys()].some((k) => k.includes(c.uid)), 'no picture of theirs is left');
  assert.ok([...db.files.keys()].some((k) => k.includes(other.uid)), 'nobody else\'s is touched');
  assert.equal(db.tables.email_codes.length, 0); assert.ok(!db.users.some((u) => u.id === c.uid));
  assert.ok(!db.tables.events.some((e) => e.user_id === c.uid));
  const row = db.tables.events.filter((e) => e.name === 'admin_forget').at(-1)!;
  assert.deepEqual(row.props, { orders: 1, files: r.body.files });
  assert.ok(!JSON.stringify(row).includes('dana'), 'the record of the delete keeps no email');
  assert.equal((await send({ action: 'customer_forget', email: 'other@example.com' })).body.ok, true, 'by email alone when there is no spec id');
});
await t('the picture sweep deletes only pictures of no spec after 30 days and of specs over a year old', async () => {
  const keep = customer('a@example.com'); // a spec from yesterday: its picture stays
  const old = customer('b@example.com', { created_at: daysAgo(400) });
  db.fileAt.set(`viz/${old.uid}/${old.viz}.jpg`, daysAgo(400));
  const orphan = `viz/${keep.uid}/${uuid()}.jpg`, fresh = `viz/${keep.uid}/${uuid()}.jpg`;
  db.files.set(orphan, new Uint8Array(1)); db.fileAt.set(orphan, daysAgo(31));
  db.files.set(fresh, new Uint8Array(1)); db.fileAt.set(fresh, daysAgo(5));
  const count = await send({ action: 'pictures_sweep' });
  assert.deepEqual(count.body, { ok: true, orphans: 1, sent: 1 });
  assert.equal(db.files.size, 4, 'a count deletes nothing');
  const run = await send({ action: 'pictures_sweep', run: true });
  assert.deepEqual(run.body, { ok: true, removed: 2 });
  assert.deepEqual([...db.files.keys()].sort(), [`viz/${keep.uid}/${keep.viz}.jpg`, fresh].sort());
  assert.deepEqual(db.tables.events.filter((e) => e.name === 'admin_sweep').at(-1)!.props, { run: true, orphans: 1, sent: 1, removed: 2 });
  assert.equal(db.tables.orders.length, 2, 'the sweep never deletes a spec');
});
await t('the emptied place photo of a sent spec stays as long as the spec\'s picture, and goes with an old or unsent one', async () => {
  db.files.clear(); db.fileAt.clear(); db.tables.orders.length = 0;
  const put = (k: string, at: string) => { db.files.set(k, new Uint8Array(1)); db.fileAt.set(k, at); };
  const sent = customer('c@example.com'), place = uuid(); // sent yesterday, the place photo made 40 days ago (a long first visit)
  put(`viz/${sent.uid}/${place}.jpg`, daysAgo(40));
  db.tables.events.push({ name: 'order', user_id: sent.uid, at: daysAgo(1), props: { order_id: sent.oid, place_photo: place } });
  const test = customer('t@example.com'), tplace = uuid(); // the test copy's order event
  put(`viz/${test.uid}/${tplace}.jpg`, daysAgo(40));
  db.tables.events.push({ name: 'order_next', user_id: test.uid, at: daysAgo(1), props: { order_id: test.oid, place_photo: tplace } });
  const old = customer('o@example.com', { created_at: daysAgo(400) }), oplace = uuid();
  db.fileAt.set(`viz/${old.uid}/${old.viz}.jpg`, daysAgo(400)); put(`viz/${old.uid}/${oplace}.jpg`, daysAgo(400));
  db.tables.events.push({ name: 'order', user_id: old.uid, at: daysAgo(400), props: { order_id: old.oid, place_photo: oplace } });
  const tried = `viz/${sent.uid}/${uuid()}.jpg`; put(tried, daysAgo(31)); // a place photo with no spec: the 30-day rule
  const count = await send({ action: 'pictures_sweep' });
  assert.deepEqual(count.body, { ok: true, orphans: 1, sent: 2 });
  await send({ action: 'pictures_sweep', run: true });
  assert.ok(db.files.has(`viz/${sent.uid}/${place}.jpg`), 'the rep desk keeps the place photo of a sent spec');
  assert.ok(db.files.has(`viz/${test.uid}/${tplace}.jpg`), 'the test copy\'s too');
  assert.ok(!db.files.has(`viz/${old.uid}/${oplace}.jpg`) && !db.files.has(tried), 'an old spec\'s and an unsent one\'s go');
});

console.log(`${n} tests passed`);
