// Run: node --experimental-strip-types tests/admin-handler.test.mts
// The back office function (supabase/functions/admin/index.ts) run in Node against an in-memory database
// (tools/fake-supabase.mts). The pieces (forget.ts, import.ts, sweep.ts, track.ts) have their own tests; this checks how
// index.ts guards them: nothing runs without the admin code; wrong codes lock the caller out for the hour, also when they
// are sent together and whatever x-forwarded-for says; deleting a customer and sweeping pictures keep their own caps,
// also side by side; a picture and name file writes only when asked to and only with no problem; only added products are deleted.
import assert from 'node:assert/strict';
import { db, resetDb, nextId, uuid, type Row } from '../tools/fake-supabase.mts';
import { FORGET_PER_HOUR } from '../supabase/functions/admin/forget.ts';

const CODE = 'right-admin-code-1234';
const ENV: Record<string, string> = { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'test-service-key-for-hmac', ADMIN_CODE: CODE };
let handler: (req: Request) => Promise<Response>;
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { handler = h; } };
(globalThis as any).fetch = async (u: string) => { throw new Error('unexpected fetch ' + u); }; // the back office calls nothing outside the database

db.serial.events = 0;
const PRODUCTS = (): Row[] => [
  { id: 'plate', kind: 'extra', name: 'צלחת לבנה', price_ils: 4, image_url: null, sort: 1, active: true },
  { id: 'c-1234abcd', kind: 'table', name: 'שולחן חדש', price_ils: 0, image_url: null, sort: 2, active: true },
];
function reset(env: Record<string, string> = {}) {
  resetDb({ events: [], products: PRODUCTS(), orders: [], profiles: [], email_codes: [] });
  Object.assign(ENV, { ADMIN_CODE: CODE }, env);
}
reset();
await import('../supabase/functions/admin/index.ts');
assert.ok(handler!, 'index.ts registered its handler');

type Opt = { code?: string | null; ip?: string; xff?: string; raw?: string; method?: string; fn?: string };
const send = async (body: unknown, o: Opt = {}) => {
  const h: Record<string, string> = { 'content-type': 'application/json', 'cf-connecting-ip': o.ip || '10.0.0.1' };
  if (o.code !== null) h['x-admin-code'] = o.code ?? CODE;
  if (o.xff) h['x-forwarded-for'] = o.xff;
  const m = o.method || 'POST';
  const r = await handler(new Request('https://fake.supabase.co/functions/v1/' + (o.fn || 'admin'), { method: m, headers: h, body: m === 'GET' || m === 'OPTIONS' ? undefined : o.raw ?? JSON.stringify(body) }));
  return { status: r.status, body: m === 'OPTIONS' ? null : await r.json() };
};
const fails = () => db.tables.events.filter((e) => e.name === 'admin_fail');
const fill = (n: number, row: Row, minutesAgo: number) => {
  const at = new Date(Date.now() - minutesAgo * 60e3).toISOString();
  for (let i = 0; i < n; i++) db.tables.events.push({ id: nextId('events'), session: '-', props: {}, at, ...row });
};
const csv = (rows: string[]) => '﻿מזהה,שם,מחיר,תמונה\r\n' + rows.join('\r\n') + '\r\n';

let n = 0;
const t = async (name: string, f: () => Promise<void>) => { reset(); try { await f(); } catch (e) { console.error('FAILED:', name); throw e; } n++; };

await t('a call with no code at all gets 401 and writes no failed try; an empty or wrong code is still counted', async () => {
  const r = await send({ action: 'products' }, { code: null });
  assert.equal(r.status, 401); assert.equal(r.body.error, 'code');
  assert.equal(fails().length, 0, 'no admin_fail row for a call that sent no code');
  assert.equal((await send({ action: 'products' }, { code: 'wrong-code-12345' })).status, 401);
  assert.equal(fails().length, 1, 'a wrong code is still written down');
  assert.equal((await send({ action: 'products' }, { code: '' })).status, 401);
  assert.equal((await send({ action: 'products' }, { code: '   ' })).status, 401);
  assert.equal(fails().length, 3, 'an empty or spaces-only code header is a try too, and is written down');
  // and they count toward the hour's lock: with 8 tries written, the next empty one is locked out
  for (let i = 0; i < 5; i++) await send({ action: 'products' }, { code: ' ' });
  const locked = await send({ action: 'products' }, { code: '' });
  assert.equal(locked.status, 429); assert.equal(locked.body.error, 'locked');
  assert.equal((await send({ action: 'products' }, { code: null })).status, 401, 'no header: plain 401, nothing written, lock or not');
  assert.equal(fails().length, 8);
});

await t('GET says only whether the back office is on; a code shorter than 8 switches it off, even when sent', async () => {
  assert.equal((await send(null, { method: 'OPTIONS' })).status, 200);
  assert.deepEqual((await send(null, { method: 'GET' })).body, { enabled: true });
  reset({ ADMIN_CODE: 'short' });
  assert.deepEqual((await send(null, { method: 'GET' })).body, { enabled: false });
  const r = await send({ action: 'products' }, { code: 'short' });
  assert.equal(r.status, 503); assert.equal(r.body.error, 'disabled');
  reset({ ADMIN_CODE: '' });
  assert.equal((await send({ action: 'products' }, { code: '' })).status, 503);
  assert.equal((await send({ action: 'products' }, { method: 'PUT' })).status, 405);
});

await t('a wrong or missing code runs nothing; a wrong one is written down, and the row holds no address', async () => {
  for (const code of ['wrong-code-wrong-code', null, CODE.slice(0, -1), CODE.toUpperCase()]) {
    const r = await send({ action: 'product_delete', id: 'c-1234abcd' }, { code, ip: '203.0.113.7' });
    assert.equal(r.status, 401, String(code)); assert.equal(r.body.error, 'code');
  }
  assert.equal(db.tables.products.length, 2, 'nothing deleted');
  assert.equal(fails().length, 3, 'the three wrong codes; the call with no code writes nothing (night 27.12)');
  const src = fails()[0].source;
  assert.match(src, /^a:[0-9a-f]{16}$/); assert.ok(fails().every((e) => e.source === src), 'one caller, one source');
  assert.ok(!JSON.stringify(db.tables.events).includes('203.0.113.7'), 'the address itself is not stored');
  const ok = await send({ action: 'products' });
  assert.equal(ok.status, 200); assert.equal(ok.body.products.length, 2);
});

await t('8 wrong codes in an hour lock that caller out, the right code included; others and older tries are not counted', async () => {
  for (let i = 0; i < 8; i++) assert.equal((await send({ action: 'products' }, { code: 'nope-nope-' + i })).status, 401);
  const r = await send({ action: 'products' });
  assert.equal(r.status, 429); assert.equal(r.body.error, 'locked');
  assert.equal((await send({ action: 'products' }, { code: 'nope' })).status, 429, 'a locked caller is not even checked');
  assert.equal(fails().length, 8, 'locked calls add no rows');
  assert.equal((await send({ action: 'products' }, { ip: '10.0.0.2' })).status, 200, 'another caller');
  // the same 8, but more than an hour ago
  const src = fails()[0].source;
  reset(); fill(8, { name: 'admin_fail', source: src }, 61);
  assert.equal((await send({ action: 'products' })).status, 200);
  reset(); fill(8, { name: 'admin_fail', source: src }, 59);
  assert.equal((await send({ action: 'products' })).status, 429);
});

await t('x-forwarded-for, which the caller writes, does not change who is counted', async () => {
  for (let i = 0; i < 8; i++) await send({ action: 'products' }, { code: 'nope-' + i, xff: `198.51.100.${i}` });
  assert.equal((await send({ action: 'products' }, { xff: '198.51.100.99' })).status, 429);
  assert.equal(new Set(fails().map((e) => e.source)).size, 1);
});

await t('wrong codes sent together are held to the same 8 tries', async () => {
  const rs = await Promise.all(Array.from({ length: 30 }, (_, i) => send({ action: 'products' }, { code: 'guess-' + i })));
  const checked = rs.filter((r) => r.status === 401).length;
  assert.ok(checked <= 8, `${checked} guesses were checked`);
  assert.ok(rs.every((r) => r.status === 401 || r.status === 429));
  assert.equal((await send({ action: 'products' })).status, 429, 'and the caller is locked');
  assert.ok(fails().length <= 8, 'refused tries leave no rows');
});

await t('a right code leaves no failure row behind, also several calls side by side', async () => {
  const rs = await Promise.all(Array.from({ length: 5 }, () => send({ action: 'products' })));
  assert.ok(rs.every((r) => r.status === 200));
  assert.equal(fails().length, 0);
  for (let i = 0; i < 7; i++) await send({ action: 'products' }, { code: 'typo-' + i });
  assert.equal((await send({ action: 'products' })).status, 200, 'after 7 typos the right code still works');
});

await t('the database not answering keeps the door shut', async () => {
  db.failOn = { table: 'events' };
  const r = await send({ action: 'products' });
  assert.ok(r.status === 429 || r.status === 500, String(r.status));
  assert.notEqual(r.status, 200);
});

await t('with the right code: bad JSON, a body over 3 MB and an unknown action are refused', async () => {
  assert.equal((await send(null, { raw: '{oops' })).status, 400);
  assert.equal((await send(null, { raw: JSON.stringify({ action: 'products', pad: 'x'.repeat(3_000_001) }) })).status, 413);
  assert.equal((await send({ action: 'drop_everything' })).status, 400);
  assert.equal((await send({ action: 'order_status', id: "x' or 1=1", status: 'paid' })).status, 400);
  assert.equal((await send({ action: 'order_status', id: uuid(), status: 'refunded' })).status, 400);
});

await t('only products added in the back office can be deleted; built-in ones are switched off instead', async () => {
  for (const id of ['plate', 'c-1234abc', 'c-1234abcde', 'c-1234ABCD', '*']) assert.equal((await send({ action: 'product_delete', id })).status, 400, id);
  assert.equal(db.tables.products.length, 2);
  assert.equal((await send({ action: 'product_delete', id: 'c-1234abcd' })).status, 200);
  assert.deepEqual(db.tables.products.map((p) => p.id), ['plate']);
});

await t('product_update keeps names between 2 and 80 letters, and leaves the stored price alone (no prices for now, 22.12)', async () => {
  assert.equal((await send({ action: 'product_update', id: 'plate', fields: { name: 'x' } })).body.error, 'name');
  for (const price_ils of [-1, 100_001, 'abc', '12', 12.5]) {
    const r = await send({ action: 'product_update', id: 'plate', fields: { price_ils, name: 'צלחת לבנה' } });
    assert.equal(r.status, 200, String(price_ils)); assert.equal(db.tables.products[0].price_ils, 4, 'a price sent anyway is not written: ' + price_ils);
  }
  const r = await send({ action: 'product_update', id: 'plate', fields: { name: '  צלחת  ' } });
  assert.equal(r.status, 200); assert.equal(db.tables.products[0].name, 'צלחת'); assert.equal(db.tables.products[0].price_ils, 4);
  assert.equal((await send({ action: 'product_update', id: 'nope', fields: { name: 'צלחת' } })).status, 404);
});

await t('a file is a dry run unless asked, a file with a problem writes nothing, and its price column is ignored', async () => {
  const good = csv(['plate,צלחת גדולה,7,']);
  let r = await send({ action: 'products_import', csv: good });
  assert.equal(r.body.dry_run, true); assert.deepEqual(r.body.changes.map((c: any) => c.field), ['name']); assert.equal(db.tables.products[0].name, 'צלחת לבנה');
  r = await send({ action: 'products_import', csv: good, dry_run: 'false' });
  assert.equal(r.body.dry_run, true, 'only the boolean false writes');
  const bad = csv(['plate,צלחת גדולה,7,', 'c-1234abcd,,8,https://evil.example/x.jpg']);
  r = await send({ action: 'products_import', csv: bad, dry_run: false });
  assert.equal(r.body.dry_run, true); assert.ok(r.body.problems.length >= 1);
  assert.equal(db.tables.products[0].name, 'צלחת לבנה'); assert.equal(db.tables.products[1].image_url, null);
  r = await send({ action: 'products_import', csv: good, dry_run: false });
  assert.equal(r.status, 200); assert.equal(r.body.dry_run, false); assert.equal(r.body.updated, 1);
  assert.equal(db.tables.products[0].name, 'צלחת גדולה'); assert.equal(db.tables.products[0].price_ils, 4, 'the price column is not written');
  const tpl = String((await send({ action: 'products_template' })).body.csv);
  assert.ok(tpl.includes('plate') && !/מחיר/.test(tpl), 'the template has no price column');
});

await t('deleting customers: at most the hourly cap from the whole back office, also side by side; a refused try leaves no row', async () => {
  fill(FORGET_PER_HOUR - 2, { name: 'admin_forget', source: 'a:someone-else' }, 30);
  const body = { action: 'customer_forget', id: uuid(), email: 'nobody@example.com' }; // no such customer: each allowed try ends "not found"
  const rs = await Promise.all(Array.from({ length: 6 }, (_, i) => send(body, { ip: '10.0.1.' + i })));
  assert.equal(rs.filter((r) => r.status === 404).length, 2, rs.map((r) => r.status).join());
  assert.equal(rs.filter((r) => r.status === 429 && r.body.error === 'busy').length, 4);
  assert.equal(db.tables.events.filter((e) => e.name === 'admin_forget').length, FORGET_PER_HOUR);
  reset(); fill(FORGET_PER_HOUR, { name: 'admin_forget', source: 'a:x' }, 61);
  assert.equal((await send(body)).status, 404, 'tries over an hour ago do not count');
  // rows under these names that did not come from the back office (an app's usage event, "e:…") never use up its caps
  reset(); fill(FORGET_PER_HOUR + 5, { name: 'admin_forget', source: 'e:stranger' }, 5);
  assert.equal((await send(body)).status, 404, 'planted admin_forget rows do not block deleting a customer');
  reset(); fill(3, { name: 'admin_sweep', source: 'e:stranger', props: { run: true } }, 5);
  assert.equal((await send({ action: 'pictures_sweep', run: true })).status, 200, 'planted admin_sweep rows do not block the sweep');
});

await t('picture sweep: a count at most once a minute, a delete at most once an hour, and a count does not use up the delete', async () => {
  db.files.set('viz/old.jpg', new Uint8Array(1)); db.fileAt.set('viz/old.jpg', '2020-01-01T00:00:00Z');
  const rs = await Promise.all(Array.from({ length: 4 }, () => send({ action: 'pictures_sweep' })));
  assert.equal(rs.filter((r) => r.status === 200).length, 1, rs.map((r) => r.status).join());
  assert.equal(rs.filter((r) => r.status === 429).length, 3);
  assert.equal(db.files.size, 1, 'a count deletes nothing');
  const runs = await Promise.all(Array.from({ length: 3 }, () => send({ action: 'pictures_sweep', run: true })));
  assert.equal(runs.filter((r) => r.status === 200).length, 1, runs.map((r) => r.status).join());
  assert.equal(db.tables.events.filter((e) => e.name === 'admin_sweep').length, 2, 'one count and one run are written down');
  reset(); fill(1, { name: 'admin_sweep', source: 'a:x', props: { run: true } }, 59);
  assert.equal((await send({ action: 'pictures_sweep', run: true })).status, 429);
  reset(); fill(1, { name: 'admin_sweep', source: 'a:x', props: { run: true } }, 61);
  assert.equal((await send({ action: 'pictures_sweep', run: true })).status, 200);
});

await t('the test copy (admin-next) shows only test specs and changes nothing the real back office shows', async () => {
  const next = { fn: 'admin-next' };
  const real = uuid(), mine = uuid(), user = uuid();
  db.tables.profiles.push({ id: user, email: 'a@example.com', phone: '0500000000' });
  db.tables.orders.push(
    { id: real, created_at: new Date().toISOString(), guests: 40, area: 'center', address: 'x', event_date: '2027-01-05', style: null, note: 'לקוח אמיתי', lines: [], pay_method: 'cash', status: 'new', user_id: user, visualization_url: null },
    { id: mine, created_at: new Date().toISOString(), guests: 30, area: 'center', address: 'y', event_date: '2027-01-05', style: null, note: '[בדיקה] שתי\nשורות', lines: [], pay_method: 'cash', status: 'cancelled', user_id: user, visualization_url: null },
  );
  const all = await send({ action: 'orders' });
  assert.equal(all.body.orders.length, 2, 'the real back office still shows every spec');
  const r = await send({ action: 'orders' }, next);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.orders.map((o: any) => o.id), [mine], 'the test copy shows only test specs');
  // a test spec can be marked, but never put back in the new list; a real spec can't be touched at all
  assert.equal((await send({ action: 'order_status', id: mine, status: 'confirmed' }, next)).status, 200);
  assert.equal(db.tables.orders.find((o) => o.id === mine)!.status, 'confirmed');
  assert.equal((await send({ action: 'order_status', id: mine, status: 'new' }, next)).status, 403);
  const no = await send({ action: 'order_status', id: real, status: 'cancelled' }, next);
  assert.equal(no.status, 403); assert.equal(no.body.error, 'test_copy');
  assert.equal(db.tables.orders.find((o) => o.id === real)!.status, 'new');
  assert.equal((await send({ action: 'order_track', id: real, fields: {} }, next)).status, 403);
  // deleting, product changes and a real price file are turned down before anything is written
  const before = JSON.stringify(db.tables);
  for (const b of [{ action: 'customer_forget', id: mine, email: 'a@example.com' }, { action: 'pictures_sweep', run: true }, { action: 'customers_expire', run: true },
    { action: 'product_create', name: 'x' }, { action: 'product_update', id: 'plate', price_ils: 1 }, { action: 'product_delete', id: 'c-1234abcd' },
    { action: 'products_import', csv: csv(['plate,צלחת לבנה,4,']), dry_run: false }]) {
    const x = await send(b, next);
    assert.equal(x.status, 403, b.action); assert.equal(x.body.error, 'test_copy', b.action);
  }
  assert.equal(JSON.stringify(db.tables), before, 'nothing changed');
  assert.equal((await send({ action: 'products' }, next)).status, 200, 'reading the catalog is fine');
  assert.equal((await send({ action: 'some_new_write' }, next)).status, 403, 'an action the test copy does not know is turned down');
  assert.equal((await send({ action: 'some_new_write' })).status, 400, 'the real back office still says unknown action');
  // a wrong code is still a wrong code
  assert.equal((await send({ action: 'orders' }, { ...next, code: 'wrong-code-000' })).status, 401);
});

await t('orders_new lists specs after a time, ids and times only, and the test copy counts only test specs', async () => {
  const user = uuid(), ago = (m: number) => new Date(Date.now() - m * 60e3).toISOString();
  const row = (id: string, at: string, note: string) => ({ id, created_at: at, guests: 30, area: 'center', address: 'x', event_date: '2027-01-05', style: null, note, lines: [], pay_method: 'cash', status: 'new', user_id: user, visualization_url: null });
  db.tables.orders.push(row(uuid(), ago(30), 'ישן'), row(uuid(), ago(5), 'חדש'), row(uuid(), ago(2), '[בדיקה] חדש'));
  const r = await send({ action: 'orders_new', after: ago(10) });
  assert.equal(r.status, 200);
  assert.deepEqual(Object.keys(r.body).sort(), ['ok', 'orders']);
  assert.deepEqual(r.body.orders, [db.tables.orders[2], db.tables.orders[1]].map((o) => ({ id: o.id, created_at: o.created_at })), 'newest first, ids and times only');
  const none = await send({ action: 'orders_new', after: ago(1) });
  assert.deepEqual(none.body.orders, []);
  const t2 = await send({ action: 'orders_new', after: ago(60) }, { fn: 'admin-next' });
  assert.equal(t2.status, 200, 'the test copy may ask'); assert.equal(t2.body.orders.length, 1, 'and counts only test specs');
  for (const after of [undefined, '', 'yesterday', 12, { $gt: 1 }]) {
    const x = await send({ action: 'orders_new', after });
    assert.equal(x.status, 400, String(after)); assert.equal(x.body.error, 'after');
  }
  for (let i = 0; i < 25; i++) db.tables.orders.push(row(uuid(), ago(1), 'עוד'));
  assert.equal((await send({ action: 'orders_new', after: ago(10) })).body.orders.length, 20, 'at most 20');
  assert.equal(fails().length, 0, 'a right code leaves no fail row behind');
  assert.equal((await send({ action: 'orders_new', after: ago(10) }, { code: 'wrong-code-000' })).status, 401, 'still needs the code');
});

await t('the order list signs all its pictures in one storage request, and gives the small copy for the card', async () => {
  const u1 = uuid(), u2 = uuid(), v1 = uuid(), v2 = uuid(), v3 = uuid(), now = new Date().toISOString();
  db.tables.orders.push(
    { id: uuid(), created_at: now, guests: 30, lines: [], status: 'new', user_id: u1, visualization_url: v1 },
    { id: uuid(), created_at: now, guests: 40, lines: [], status: 'new', user_id: u2, visualization_url: v2 },
    { id: uuid(), created_at: now, guests: 50, lines: [], status: 'new', user_id: u2, visualization_url: v3 });
  db.files.set(`viz/${u1}/${v1}.jpg`, new Uint8Array([1])); db.files.set(`viz/${u1}/${v1}.p.jpg`, new Uint8Array([2]));
  db.files.set(`viz/${u2}/${v2}.jpg`, new Uint8Array([3])); // no small copy: the card shows the full picture
  const before = db.signBatches, r = await send({ action: 'orders' });
  assert.equal(r.status, 200); assert.equal(db.signBatches - before, 1, 'one request for every picture');
  const by = (v: string) => r.body.orders.find((o: Row) => String(o.picture || '').includes(v) || String(o.thumb || '').includes(v));
  assert.equal(by(v1).picture, `https://signed.example/${u1}/${v1}.jpg`); assert.equal(by(v1).thumb, `https://signed.example/${u1}/${v1}.p.jpg`);
  assert.equal(by(v2).picture, `https://signed.example/${u2}/${v2}.jpg`); assert.equal(by(v2).thumb, '');
  const none = r.body.orders.find((o: Row) => o.guests === 50); assert.equal(none.picture, ''); assert.equal(none.thumb, '');
});
console.log(`admin-handler: ${n} passed`);
