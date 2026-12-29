// Run: node --experimental-strip-types tests/forget-e2e.test.mts
// "Delete this customer" end to end, offline: one customer with something in every place the privacy map lists
// (caesar/privacy-data-map-13-12.md, docs/data-map.md), deleted through the back office's own handler, with the live
// database's foreign keys switched on in the fake. Afterwards nothing of theirs is left except what the map says is kept
// (picture counts by account id, the hashed send log, the count-only record of the delete), and nobody else's data moved.
// The test copy (admin-next) runs the same code and must refuse and change nothing.
import assert from 'node:assert/strict';
import { db, resetDb, uuid, type Row } from '../tools/fake-supabase.mts';

const CODE = 'right-admin-code-1234';
const ENV: Record<string, string> = { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'test-service-key-for-hmac', ADMIN_CODE: CODE };
let handler: (req: Request) => Promise<Response>;
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { handler = h; } };
(globalThis as any).fetch = async (u: string) => { throw new Error('unexpected fetch ' + u); };
const quiet = console.error; console.error = () => {};

let n = 0;
const t = async (name: string, fn: () => Promise<void> | void) => { try { await fn(); n++; } catch (e) { console.error = quiet; console.error('FAIL: ' + name); throw e; } };
const daysAgo = (d: number) => new Date(Date.now() - d * 864e5).toISOString();

// the live database's foreign keys (read from pg_constraint 13.12, plus order_followups from its migration)
const LIVE_REFS = [
  { table: 'profiles', col: 'id', parent: 'users', onDelete: 'cascade' as const },
  { table: 'admins', col: 'user_id', parent: 'users', onDelete: 'cascade' as const },
  { table: 'orders', col: 'user_id', parent: 'users', onDelete: 'restrict' as const },
  { table: 'spec_deliveries', col: 'order_id', parent: 'orders', onDelete: 'cascade' as const },
  { table: 'order_followups', col: 'order_id', parent: 'orders', onDelete: 'cascade' as const },
];

db.serial.events = 0;
function reset() {
  resetDb({ events: [], orders: [], profiles: [], email_codes: [], order_followups: [], spec_deliveries: [], visualizations: [], admins: [], deletion_log: [] });
  db.keys = { order_followups: 'order_id', email_codes: 'email' };
  db.refs = LIVE_REFS.map((r) => ({ ...r }));
}
reset();
await import('../supabase/functions/admin/index.ts');
assert.ok(handler!, 'index.ts registered its handler');

const send = async (body: unknown, fn = 'admin') => {
  const r = await handler(new Request('https://fake.supabase.co/functions/v1/' + fn, { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-code': CODE, 'cf-connecting-ip': '10.0.0.7' }, body: JSON.stringify(body) }));
  return { status: r.status, body: await r.json() };
};

// One customer with data in every place: account (name), profile (email, phone), a waiting sign-up code, two specs (one
// from before pictures had folders), their delivery log and rep follow-up, usage events after and before sign-up, the
// chat record, picture counts, and many files in their picture folder (more than one storage page) plus an old top-level one.
function customer(email: string, files = 3) {
  const uid = uuid(), sess = 's' + uid.slice(0, 8), o1 = uuid(), o2 = uuid(), v1 = uuid(), v2 = uuid();
  db.users.push({ id: uid, email, user_metadata: { name: 'דנה כהן' } });
  db.tables.profiles.push({ id: uid, email, phone: '0501234567', verified: true });
  db.tables.email_codes.push({ email: email.toLowerCase(), code_hash: 'h', phone: '0501234567', sent_at: daysAgo(0), tries: 0 });
  db.tables.orders.push({ id: o1, user_id: uid, created_at: daysAgo(3), guests: 60, address: 'הרצל 1, חיפה ' + email, note: 'חתונה בגינה', status: 'new', visualization_url: v1 });
  db.tables.orders.push({ id: o2, user_id: uid, created_at: '2025-01-01T10:00:00Z', guests: 30, address: 'הגפן 2', note: '', status: 'paid', visualization_url: v2 });
  db.tables.spec_deliveries.push({ id: uuid(), order_id: o1, channel: 'rep_mail', ok: true, at: daysAgo(3) }, { id: uuid(), order_id: o2, channel: 'crm', ok: true, at: daysAgo(400) });
  db.tables.order_followups.push({ order_id: o1, handler: 'רונית', follow_up: 'in_talk', rep_note: 'מעדיפה ערב ' + email });
  db.tables.events.push(
    { id: db.serial.events = (db.serial.events || 0) + 1, session: sess, user_id: null, name: 'screen_photo', source: 'e:x', props: {}, at: daysAgo(3) },
    { id: ++db.serial.events, session: sess, user_id: null, name: 'client_error', source: 'e:x', props: { k: 'js', m: 'x' }, at: daysAgo(3) },
    { id: ++db.serial.events, session: sess, user_id: uid, name: 'join', source: 'e:x', props: null, at: daysAgo(3) },
    { id: ++db.serial.events, session: sess, user_id: uid, name: 'order', source: 'e:x', props: { order_id: o1, answers: ['גן', 'בופה'] }, at: daysAgo(3) },
    { id: ++db.serial.events, session: sess, user_id: uid, name: 'advise', source: 'v:x', props: { chat: 6 }, at: daysAgo(3) },
    { id: ++db.serial.events, session: sess, user_id: null, name: 'code_sent', source: 'e:x', props: { e: 'hmac16' }, at: daysAgo(3) },
  );
  db.tables.visualizations.push({ id: uuid(), who: 'user:' + uid, provider: 'gemini', ok: true, at: daysAgo(3) }, { id: uuid(), who: 'returned:user:' + uid, provider: 'gemini', ok: false, at: daysAgo(3) });
  const put = (p: string) => { db.files.set('viz/' + p, new Uint8Array([1])); db.fileAt.set('viz/' + p, daysAgo(3)); };
  put(`${uid}/${v1}.jpg`); put(`${uid}/${v1}.p.jpg`); put(`${uid}/${v1}-pano.jpg`); put(`${uid}/plan-${o1}.png`); put(`${v2}.jpg`);
  for (let i = 0; i < files; i++) put(`${uid}/${uuid()}.jpg`);
  return { uid, email, sess, o1, o2, v1, v2 };
}

// everything left that names the customer: their account id, a spec of theirs, their email, their session, their name
function leftOf(c: ReturnType<typeof customer>) {
  const ids = [c.uid, c.o1, c.o2, c.email.toLowerCase(), c.sess, c.v1, c.v2];
  const hits: string[] = [];
  for (const [table, rows] of Object.entries(db.tables)) for (const r of rows) {
    const s = JSON.stringify(r).toLowerCase();
    if (ids.some((x) => s.includes(x.toLowerCase()))) hits.push(table + ':' + (r.name || r.who || r.id || r.order_id || r.email));
  }
  for (const u of db.users) if (u.id === c.uid) hits.push('auth:user');
  for (const k of db.files.keys()) if (k.includes(c.uid) || k.includes(c.v2)) hits.push('file:' + k);
  return hits;
}

await t('the test copy runs the same code and refuses: nothing of the customer changes', async () => {
  reset();
  const c = customer('dana@example.com');
  const before = JSON.stringify({ t: db.tables, u: db.users, f: [...db.files.keys()] });
  const r = await send({ action: 'customer_forget', id: c.o1, email: c.email }, 'admin-next');
  assert.equal(r.status, 403, JSON.stringify(r.body));
  assert.equal(JSON.stringify({ t: db.tables, u: db.users, f: [...db.files.keys()] }), before);
});

await t('a customer with data everywhere: every table, the account, and every file go; only the listed counts stay', async () => {
  reset();
  const c = customer('Dana@Example.com', 1500); // more files than one storage page (1000) and one storage remove call
  const other = customer('ben@example.com');
  db.tables.events.push({ id: ++db.serial.events, session: 'shared-phone', user_id: other.uid, name: 'join', source: 'e:y', props: null, at: daysAgo(1) });
  const otherBefore = JSON.stringify({ o: db.tables.orders.filter((o) => o.user_id === other.uid), e: db.tables.events.filter((e) => e.session === other.sess || e.user_id === other.uid), f: [...db.files.keys()].filter((k) => k.includes(other.uid) || k.includes(other.v2)) });

  db.tables.visualizations.push({ id: uuid(), who: 'next:returned:user:' + c.uid, provider: 'gemini', ok: false, at: daysAgo(1) });
  const r = await send({ action: 'customer_forget', id: c.o1, email: 'dana@example.com' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.orders, 2);
  assert.ok(r.body.files >= 1505, 'every file in their folder, past the first page, plus the old top-level picture (and the places an older spec\'s picture may sit)');

  const left = leftOf(c);
  // kept on purpose (privacy map): one deletion log row (the id and the time, so a restore from an older backup deletes
  // them again), nothing else. The picture-count rows stay for the costs but no longer name the account (24.12)
  const allowed = left.filter((h) => h.startsWith('deletion_log:'));
  assert.deepEqual(left.filter((h) => !allowed.includes(h)), [], 'nothing else of theirs is left');
  assert.equal(db.tables.visualizations.filter((v) => String(v.who).includes(c.uid)).length, 0, 'no picture-count row names them');
  assert.equal(db.tables.visualizations.filter((v) => v.who === 'deleted').length, 2, 'their two picture-count rows stay, without the account');
  assert.equal(db.tables.visualizations.filter((v) => v.who === 'next:deleted').length, 1, 'a test copy\'s row keeps its next:, so the test copy\'s site-wide day still counts it');
  const logged = db.tables.deletion_log.filter((x) => x.user_id === c.uid);
  assert.equal(logged.length, 1, 'one deletion log row');
  assert.deepEqual(Object.keys(logged[0]).filter((k) => !['id', 'user_id', 'at', 'why', 'created_at'].includes(k)), [], 'the log row holds the id, the time and why only (created_at is the fake database adding its own time)');
  assert.equal(logged[0].why, 'forget');
  assert.equal(db.tables.events.filter((e) => e.name === 'code_sent' && e.session === c.sess).length, 0, 'the pre-sign-up session rows go too');
  assert.equal(db.tables.profiles.some((p) => p.id === c.uid), false, 'the profile went with the account');
  assert.equal(db.tables.spec_deliveries.length, 2, 'only the other customer\'s delivery log is left');
  assert.equal(db.tables.order_followups.some((f) => f.order_id === c.o1), false, 'the rep follow-up went with the spec');

  const otherAfter = JSON.stringify({ o: db.tables.orders.filter((o) => o.user_id === other.uid), e: db.tables.events.filter((e) => e.session === other.sess || e.user_id === other.uid), f: [...db.files.keys()].filter((k) => k.includes(other.uid) || k.includes(other.v2)) });
  assert.equal(otherAfter, otherBefore, 'nobody else\'s data moved');
  assert.ok(db.users.some((u) => u.id === other.uid) && db.tables.profiles.some((p) => p.id === other.uid));

  const rec = db.tables.events.filter((e) => e.name === 'admin_forget').at(-1)!;
  assert.deepEqual(rec.props, { orders: 2, files: r.body.files }, 'the record of the delete holds counts only');
  assert.equal(leftOf(c).filter((h) => h.startsWith('events:')).length, 0);
});

await t('a pre-sign-up row of another account on the same phone session is never touched', async () => {
  reset();
  const c = customer('dana@example.com');
  const other = customer('ben@example.com');
  db.tables.events.push({ id: ++db.serial.events, session: c.sess, user_id: other.uid, name: 'join', source: 'e:z', props: null, at: daysAgo(1) });
  assert.equal((await send({ action: 'customer_forget', id: c.o1, email: c.email })).status, 200);
  assert.ok(db.tables.events.some((e) => e.session === c.sess && e.user_id === other.uid), 'a row with another account stays');
});

await t('if the account step fails, a second run finishes from the email alone', async () => {
  reset();
  const c = customer('dana@example.com');
  db.refs.push({ table: 'admins', col: 'user_id', parent: 'users', onDelete: 'restrict' });
  db.tables.admins.push({ id: uuid(), user_id: c.uid });
  const r1 = await send({ action: 'customer_forget', id: c.o1, email: c.email });
  assert.equal(r1.status, 500);
  assert.deepEqual(r1.body.done, ['pictures', 'events', 'lead log', 'specs', 'codes']);
  db.refs.pop(); db.tables.admins = [];
  const r2 = await send({ action: 'customer_forget', email: c.email });
  assert.equal(r2.status, 200, JSON.stringify(r2.body));
  assert.deepEqual(leftOf(c).filter((h) => !h.startsWith('deletion_log:')), []);
  assert.equal(db.tables.deletion_log.filter((x) => x.user_id === c.uid).length, 2, 'each run is logged; a restore deletes once either way');
});

console.error = quiet;
console.log(`forget end to end: ${n} checks passed`);
