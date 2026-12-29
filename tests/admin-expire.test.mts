// Run: node --experimental-strip-types tests/admin-expire.test.mts
// The keeping period for customers (supabase/functions/admin/expire.ts and the customers_expire action in admin/index.ts):
// who is past it, that it only counts until the CUSTOMER_KEEP_MONTHS setting exists, that deleting goes through the same
// steps as "delete this customer", the caps, and that the test copy deletes nobody.
import assert from 'node:assert/strict';
import { db, resetDb, uuid, type Row } from '../tools/fake-supabase.mts';
import { activeAmong, cutoff, expiredCustomers, keepMonths, PLACEHOLDER_MONTHS, EXPIRE_PER_RUN } from '../supabase/functions/admin/expire.ts';
import { eraseCustomer, type ForgetDeps } from '../supabase/functions/admin/forget.ts';

let n = 0;
const t = async (name: string, f: () => Promise<void> | void) => { try { await f(); } catch (e) { console.error('FAILED:', name); throw e; } n++; };
const NOW = Date.parse('2027-06-15T12:00:00Z');
const ago = (months: number, days = 0) => { const d = new Date(NOW); d.setUTCMonth(d.getUTCMonth() - months); d.setUTCDate(d.getUTCDate() - days); return d.toISOString(); };

await t('the setting: a sane number of months or off', () => {
  assert.equal(keepMonths(undefined), null); assert.equal(keepMonths(''), null); assert.equal(keepMonths('abc'), null);
  assert.equal(keepMonths('24'), 24); assert.equal(keepMonths(' 36 '), 36);
  assert.equal(keepMonths('5'), null, 'under 6 months is a typo, not a period'); assert.equal(keepMonths('121'), null);
  assert.equal(keepMonths('-24'), null); assert.equal(keepMonths('24.5'), null); assert.equal(keepMonths('0024'), null);
  assert.equal(PLACEHOLDER_MONTHS, 24); assert.ok(EXPIRE_PER_RUN > 0 && EXPIRE_PER_RUN <= 100);
});

await t('the cutoff is calendar months back in UTC', () => {
  assert.equal(new Date(cutoff(NOW, 24)).toISOString(), '2025-06-15T12:00:00.000Z');
  assert.equal(new Date(cutoff(Date.parse('2027-03-31T00:00:00Z'), 1)).toISOString().slice(0, 7), '2027-03', 'JS rolls 31 Feb into March: still about a month back');
});

await t('last activity is the latest of every date, and only old customers are past it', () => {
  const accounts = [
    { id: 'old', created_at: ago(40), last_sign_in_at: ago(30) },
    { id: 'older', created_at: ago(50), last_sign_in_at: null },
    { id: 'event-ahead', created_at: ago(40), last_sign_in_at: ago(40) }, // sent long ago for an event later on
    { id: 'signed-in', created_at: ago(40), last_sign_in_at: ago(2) },
    { id: 'recent-spec', created_at: ago(40), last_sign_in_at: ago(40) },
    { id: 'no-dates', created_at: null, last_sign_in_at: null },
    { id: 'just-in', created_at: ago(24, -1), last_sign_in_at: null },
  ];
  const specs = [
    { user_id: 'old', event_date: ago(28), created_at: ago(30) },
    { user_id: 'event-ahead', event_date: ago(10), created_at: ago(40) },
    { user_id: 'recent-spec', event_date: null, created_at: ago(1) },
    { user_id: 'nobody', event_date: ago(60), created_at: ago(60) }, // a spec with no account is not a customer to delete
    { user_id: 'old', event_date: 'not a date', created_at: null },
  ];
  assert.deepEqual(expiredCustomers(accounts, specs, NOW, 24), ['older', 'old'], 'oldest first; dateless, recent and still-ahead customers stay');
  assert.deepEqual(expiredCustomers(accounts, specs, NOW, 36), ['older']);
  assert.deepEqual(expiredCustomers([], specs, NOW, 24), []);
});

await t('activeAmong: a full chunk is asked again one id at a time; a failed read refuses', async () => {
  const rows: Record<string, number> = { busy: 5000, quiet: 1, gone: 0 };
  const calls: string[][] = [];
  const read = async (ids: string[], limit: number) => {
    calls.push(ids);
    const out: string[] = [];
    for (const id of ids) for (let i = 0; i < (rows[id] || 0) && out.length < limit; i++) out.push(id);
    return out;
  };
  const got = await activeAmong(['busy', 'quiet', 'gone'], read);
  assert.deepEqual([...got!].sort(), ['busy', 'quiet'], 'the busy customer filled the read, but quiet still counts and gone does not');
  assert.ok(calls.length === 4, 'one chunk read, then one read per id');
  const ids = Array.from({ length: 250 }, (_, i) => 'u' + i);
  const seen: number[] = [];
  assert.equal((await activeAmong(ids, async (x) => { seen.push(x.length); return []; }))!.size, 0);
  assert.deepEqual(seen, [100, 100, 50]);
  assert.equal(await activeAmong(['a'], async () => null), null);
});

await t('erasing works without an email, and skips only the sign-up codes', async () => {
  const UID = uuid(), log: string[] = [];
  const d: ForgetDeps = {
    ownerOf: async () => null, ownersByEmail: async () => [], profileOf: async () => null,
    ordersOf: async () => [], folder: async () => [],
    removeFiles: async () => { log.push('files'); return null; },
    deleteEvents: async () => { log.push('events'); return null; },
    deleteLeadLog: async (ids: string[]) => { log.push('lead log:' + ids.length); return null; },
    deleteOrders: async () => { log.push('specs'); return null; },
    deleteCodes: async () => { log.push('codes'); return null; },
    deleteUser: async () => { log.push('account'); return null; },
    logDeletion: async (_uid, why) => { log.push('log:' + why); return null; },
  };
  const r = await eraseCustomer(d, UID, '', 'expire');
  assert.equal(r.ok, true);
  assert.deepEqual(log, ['log:expire', 'events', 'specs', 'account']);
  assert.equal((await eraseCustomer(d, 'not-a-uuid', 'a@example.com')).ok, false, 'a bad id deletes nothing');
});

// The action, against the in-memory database.
const CODE = 'right-admin-code-1234';
const ENV: Record<string, string> = { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'test-service-key-for-hmac', ADMIN_CODE: CODE };
let handler: (req: Request) => Promise<Response>;
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { handler = h; } };
(globalThis as any).fetch = async (u: string) => { throw new Error('unexpected fetch ' + u); };
db.serial.events = 0;
const reset = () => resetDb({ events: [], products: [], orders: [], profiles: [], email_codes: [], order_followups: [] });
reset();
await import('../supabase/functions/admin/index.ts');
const send = async (body: unknown, fn = 'admin') => {
  const r = await handler(new Request('https://fake.supabase.co/functions/v1/' + fn, { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-code': CODE, 'cf-connecting-ip': '10.0.0.1' }, body: JSON.stringify(body) }));
  return { status: r.status, body: await r.json() };
};
const monthsAgo = (m: number) => { const d = new Date(); d.setUTCMonth(d.getUTCMonth() - m); return d.toISOString(); };
function customer(email: string, months: number, o: Row = {}) {
  const uid = uuid(), viz = uuid();
  db.users.push({ id: uid, email, created_at: monthsAgo(months), last_sign_in_at: monthsAgo(months) });
  db.tables.profiles.push({ id: uid, email });
  db.tables.orders.push({ id: uuid(), user_id: uid, created_at: monthsAgo(months), event_date: monthsAgo(months).slice(0, 10), visualization_url: viz, ...o });
  db.files.set(`viz/${uid}/${viz}.jpg`, new Uint8Array(1)); db.fileAt.set(`viz/${uid}/${viz}.jpg`, monthsAgo(months));
  db.tables.email_codes.push({ email, code_hash: 'x' });
  return uid;
}
const expireRows = () => db.tables.events.filter((e) => e.name === 'admin_expire');

await t('without the setting it only counts, with the placeholder period', async () => {
  reset(); delete ENV.CUSTOMER_KEEP_MONTHS;
  const old = customer('old@example.com', 30), fresh = customer('new@example.com', 3);
  const r = await send({ action: 'customers_expire' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { ok: true, months: 24, on: false, expired: 1, accounts: 2 });
  assert.equal(db.users.length, 2); assert.equal(db.tables.orders.length, 2); assert.equal(db.files.size, 2);
  const row = expireRows().at(-1)!;
  assert.deepEqual(row.props, { run: false, months: 24, on: false, expired: 1, accounts: 2 });
  assert.ok(!JSON.stringify(row).includes('@'), 'the record keeps no email');
  const no = await send({ action: 'customers_expire', run: true });
  assert.equal(no.status, 409); assert.equal(no.body.error, 'off');
  assert.equal(db.users.length, 2, 'run without the setting deletes nothing');
  assert.ok(old && fresh);
});

await t('counting is at most once a minute', async () => {
  reset(); delete ENV.CUSTOMER_KEEP_MONTHS;
  assert.equal((await send({ action: 'customers_expire' })).status, 200);
  const again = await send({ action: 'customers_expire' });
  assert.equal(again.status, 429); assert.equal(again.body.error, 'busy');
  assert.equal(expireRows().length, 1, 'a refused call leaves no row');
});

await t('with the setting it deletes exactly the customers past it, everything of theirs', async () => {
  reset(); ENV.CUSTOMER_KEEP_MONTHS = '18';
  const old = customer('old@example.com', 20), keep = customer('keep@example.com', 12);
  const ahead = customer('ahead@example.com', 30, { event_date: monthsAgo(6).slice(0, 10) }); // the event was 6 months ago
  const count = await send({ action: 'customers_expire' });
  assert.deepEqual(count.body, { ok: true, months: 18, on: true, expired: 1, accounts: 3 });
  const r = await send({ action: 'customers_expire', run: true });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { ok: true, months: 18, on: true, expired: 1, accounts: 3, erased: 1, left: 0 });
  assert.deepEqual(db.users.map((u) => u.id).sort(), [keep, ahead].sort());
  assert.ok(!db.tables.orders.some((o) => o.user_id === old));
  assert.ok(![...db.files.keys()].some((k) => k.includes(old)), 'their pictures go too');
  assert.ok(!db.tables.email_codes.some((c) => c.email === 'old@example.com'));
  assert.equal(db.tables.orders.length, 2);
  assert.deepEqual((db.tables.deletion_log || []).map((x: any) => [x.user_id, x.why]), [[old, 'expire']], 'logged as the keeping period, so a restore deletes them again');
  const again = await send({ action: 'customers_expire', run: true });
  assert.equal(again.status, 429, 'deleting is at most once an hour');
  delete ENV.CUSTOMER_KEEP_MONTHS;
});

await t('one run deletes at most EXPIRE_PER_RUN customers', async () => {
  reset(); ENV.CUSTOMER_KEEP_MONTHS = '24';
  for (let i = 0; i < EXPIRE_PER_RUN + 3; i++) customer(`c${i}@example.com`, 30);
  const r = await send({ action: 'customers_expire', run: true });
  assert.equal(r.body.erased, EXPIRE_PER_RUN); assert.equal(r.body.left, 3);
  assert.equal(db.users.length, 3);
  delete ENV.CUSTOMER_KEEP_MONTHS;
});

await t('anything the app recorded under their account after the cutoff keeps them; older records do not', async () => {
  reset(); ENV.CUSTOMER_KEEP_MONTHS = '24';
  const active = customer('active@example.com', 30), stale = customer('stale@example.com', 30);
  db.tables.events.push({ id: 900001, session: 's1', name: 'chat_turn', user_id: active, at: monthsAgo(1) });
  db.tables.events.push({ id: 900002, session: 's2', name: 'chat_turn', user_id: stale, at: monthsAgo(26) });
  const r = await send({ action: 'customers_expire', run: true });
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.expired, r.body.erased], [1, 1]);
  assert.deepEqual(db.users.map((u) => u.id), [active], 'the customer who chatted last month stays, though the account and spec are old');
  delete ENV.CUSTOMER_KEEP_MONTHS;
});

await t('a recent spec keeps its customer even behind thousands of older specs', async () => {
  reset(); ENV.CUSTOMER_KEEP_MONTHS = '24';
  const keep = customer('keep@example.com', 30);
  for (let i = 0; i < 1500; i++) db.tables.orders.push({ id: uuid(), user_id: uuid(), created_at: monthsAgo(40), event_date: monthsAgo(40).slice(0, 10) });
  db.tables.orders.push({ id: uuid(), user_id: keep, created_at: monthsAgo(2), event_date: null });
  const r = await send({ action: 'customers_expire', run: true });
  assert.equal(r.status, 200); assert.equal(r.body.expired, 0);
  assert.ok(db.users.some((u) => u.id === keep));
  delete ENV.CUSTOMER_KEEP_MONTHS;
});

await t('if the app records cannot be read, nobody is deleted', async () => {
  reset(); ENV.CUSTOMER_KEEP_MONTHS = '24';
  customer('old@example.com', 30);
  // a record that breaks any read by account (the fake has no per-column failure); the per-call row count doesn't touch it
  db.tables.events.push(Object.defineProperty({ id: 900003, session: 's3', name: 'chat_turn', at: monthsAgo(1) }, 'user_id', { get() { throw new Error('boom'); }, enumerable: true }));
  const r = await send({ action: 'customers_expire', run: true });
  assert.equal(r.status, 500); assert.equal(db.users.length, 1, 'still there');
  assert.equal(db.tables.orders.length, 1);
  delete ENV.CUSTOMER_KEEP_MONTHS;
});

await t('the test copy may count but never deletes', async () => {
  reset(); ENV.CUSTOMER_KEEP_MONTHS = '24';
  customer('old@example.com', 30);
  const before = JSON.stringify(db.tables);
  const no = await send({ action: 'customers_expire', run: true }, 'admin-next');
  assert.equal(no.status, 403); assert.equal(no.body.error, 'test_copy');
  assert.equal(JSON.stringify(db.tables), before); assert.equal(db.users.length, 1);
  delete ENV.CUSTOMER_KEEP_MONTHS;
});

console.log(`${n} tests passed`);
