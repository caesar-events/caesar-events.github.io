// Run: node --experimental-strip-types tests/api-handler.test.mts
// The whole api function (supabase/functions/api/index.ts) run in Node against an in-memory database, mail service and CRM.
// It covers the paths a customer and a script can reach: sign-up code, the code check, saving a spec, the delivery step,
// usage events, the back-office code, and the caps on each. Nothing here touches the real Supabase, Resend or CRM:
// the jsr imports are swapped for a fake client (tools/fake-supabase.mts), Deno.env is a plain map and every fetch is answered here.
import assert from 'node:assert/strict';
import { db, nextId, resetDb, uuid, type Row } from '../tools/fake-supabase.mts';

// ---- Deno, its secrets, and every outside call ----
const ENV: Record<string, string> = {};
let handler: (req: Request) => Promise<Response>;
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { handler = h; } };
type Sent = { url: string; body: any; key?: string };
let sent: Sent[] = [];
let mailStatus = 200;
let mailQueue: { status: number; name?: string }[] = []; // answers for the next mail calls, in order; then mailStatus
(globalThis as any).fetch = async (url: string, init: any) => {
  const body = init?.body ? JSON.parse(init.body) : null;
  sent.push({ url: String(url), body, key: init?.headers?.['Idempotency-Key'] });
  if (String(url).startsWith('https://api.resend.com/')) {
    const q = mailQueue.shift(), st = q ? q.status : mailStatus;
    return new Response(JSON.stringify(st === 200 ? { id: 'm1' } : { name: q?.name || 'refused', message: 'refused' }), { status: st });
  }
  if (String(url).startsWith('https://challenges.cloudflare.com/')) return new Response(JSON.stringify({ success: body?.response === 'solved', action: 'join' }), { status: 200 });
  return new Response(JSON.stringify({ id: 'crm-1' }), { status: 200 });
};
const mails = () => sent.filter((s) => s.url.startsWith('https://api.resend.com/'));
const mailsTo = (a: string) => mails().filter((s) => (s.body.to || []).includes(a));

db.serial.events = 0; // events.id is a growing number in the real table; the code caps count rows up to their own id
function reset(env: Record<string, string> = {}) {
  resetDb({ products: [
    { id: 'ch1', kind: 'chair', name: 'כיסא', active: true }, { id: 'tb1', kind: 'table', name: 'שולחן', active: true },
    { id: 'cloth', kind: 'textile', name: 'מפה', active: true }, { id: 'hibar', kind: 'table', name: 'שולחן בר', active: true },
  ] });
  db.keys = { email_codes: 'email', profiles: 'id' };
  sent = []; mailStatus = 200; mailQueue = [];
  for (const k of Object.keys(ENV)) delete ENV[k];
  Object.assign(ENV, { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'test-service-key-for-hmac', RESEND_API_KEY: 're_test', REP_EMAIL: 'rep@caesar.test', ADMIN_CODE: 'right-admin-code' }, env);
}
reset();
const API = await import('../supabase/functions/api/index.ts');
assert.ok(handler!, 'index.ts registered its handler');

const call = async (body: unknown, o: { ip?: string; next?: boolean; admin?: string; raw?: string } = {}) => {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'cf-connecting-ip': o.ip || '10.0.0.1' };
  if (o.admin !== undefined) headers['x-admin-code'] = o.admin;
  const r = await handler(new Request('https://fake.supabase.co/functions/v1/' + (o.next ? 'api-next' : 'api'), { method: 'POST', headers, body: o.raw ?? JSON.stringify(body) }));
  return { status: r.status, body: await r.json() };
};
const codeFrom = (email: string) => { const m = mailsTo(email).at(-1); assert.ok(m, 'a code mail went to ' + email); const c = String(m!.body.text).match(/\b\d{6}\b/); assert.ok(c, 'the mail carries a 6-digit code'); return c![0]; };
async function signUp(email: string, ip = '10.0.0.1', phone = '0501234567') {
  const j = await call({ action: 'join', email, phone, session: 's1' }, { ip });
  assert.equal(j.status, 200, JSON.stringify(j.body));
  const v = await call({ action: 'verify', email, code: codeFrom(email), session: 's1' }, { ip });
  assert.equal(v.status, 200, JSON.stringify(v.body));
  return v.body.ticket as string;
}
const future = (days = 30) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
const legacyOrder = (o: Row = {}) => ({ guests: 40, area: 'center', address: 'רחוב הדקל 5, תל אביב', event_date: future(), style: 'יווני', lines: [{ id: 'ch1', q: 1 }, { id: 'tb1', q: 1 }], ...o });

// past the one-code-a-minute rule: the address's code row and its sent-code rows look a minute older
const pastMinute = () => { db.tables.email_codes = []; for (const e of db.tables.events || []) if (/^code_sent/.test(e.name)) e.at = new Date(Date.parse(e.at) - 61000).toISOString(); };
let n = 0;
const t = async (name: string, f: () => Promise<void>) => { reset(); await f(); n++; };

// ---- requests in general ----
await t('bad json and an oversized request are refused', async () => {
  assert.equal((await call(null, { raw: '{not json' })).status, 400);
  assert.equal((await call(null, { raw: JSON.stringify({ action: 'event', pad: 'x'.repeat(30000) }) })).status, 413);
  assert.equal((await call({ action: 'nope' })).body.error, 'action');
});

// ---- sign-up code ----
await t('join checks the email and phone before anything is sent', async () => {
  assert.equal((await call({ action: 'join', email: 'not-an-email', phone: '0501234567' })).body.error, 'email');
  assert.equal((await call({ action: 'join', email: 'a@b.co', phone: '12' })).body.error, 'phone');
  assert.equal(mails().length, 0);
  assert.equal((db.tables.email_codes || []).length, 0);
});
await t('join mails one 6-digit code and keeps only its hash', async () => {
  const r = await call({ action: 'join', email: 'Dana@Example.com', phone: '050-123-4567' });
  assert.deepEqual(r.body, { ok: true, verify: true });
  assert.equal(mails().length, 1);
  const code = codeFrom('dana@example.com');
  const row = db.tables.email_codes[0];
  assert.equal(row.email, 'dana@example.com');
  assert.equal(row.phone, '0501234567');
  assert.ok(!JSON.stringify(row).includes(code), 'the code itself is never stored');
  assert.equal(db.tables.events.filter((e) => e.name === 'code_sent').length, 1);
  assert.ok(!JSON.stringify(db.tables.events).includes('dana@'), 'the events log keeps no address');
});
await t('a second code within a minute is refused and not mailed', async () => {
  await call({ action: 'join', email: 'a@b.co', phone: '0501234567' });
  const r = await call({ action: 'join', email: 'a@b.co', phone: '0501234567' });
  assert.equal(r.status, 429); assert.equal(r.body.error, 'wait');
  assert.equal(mails().length, 1);
});
await t('one caller is capped on codes, another caller is not', async () => {
  let status = 200, i = 0;
  for (; i < 50 && status === 200; i++) status = (await call({ action: 'join', email: `u${i}@b.co`, phone: '0501234567' }, { ip: '10.9.9.9' })).status;
  assert.equal(status, 429, 'the same caller is stopped');
  assert.ok(i <= 41, 'within the daily cap per caller');
  assert.equal((await call({ action: 'join', email: 'other@b.co', phone: '0501234567' }, { ip: '10.1.1.1' })).status, 200);
});
await t('one mailbox is capped on codes, however the address is written', async () => {
  let r = { status: 200, body: {} as any }, i = 0;
  for (; i < 10 && r.status === 200; i++) {
    pastMinute(); // to reach the hourly cap
    r = await call({ action: 'join', email: i % 2 ? 'Dana@Example.com' : 'dana@example.com', phone: '0501234567' }, { ip: '10.2.0.' + i });
  }
  assert.equal(r.status, 429); assert.equal(r.body.error, 'limit');
  assert.ok(i <= 4, 'stopped within a few codes an hour');
});
const mailFails = () => (db.tables.events || []).filter((e: Row) => e.name === 'code_mail_fail').map((e: Row) => e.props.why);
await t('with no mail key the code is not mailed, the app hears sending is off on our side, and the monitor sees it', async () => {
  delete ENV.RESEND_API_KEY;
  const r = await call({ action: 'join', email: 'a@b.co', phone: '0501234567' });
  assert.equal(r.status, 503); assert.deepEqual(r.body, { error: 'mail_off' });
  assert.equal(mails().length, 0);
  assert.deepEqual(mailFails(), ['key']);
});
await t('a code mail refused for the address is the customer\'s to fix, and its answer is not passed on', async () => {
  mailStatus = 422;
  const r = await call({ action: 'join', email: 'a@b.co', phone: '0501234567' });
  assert.equal(r.status, 502); assert.deepEqual(r.body, { error: 'mail' });
  assert.equal(mails().length, 1, 'no retry for a refused address');
  assert.deepEqual(mailFails(), ['address']);
  assert.ok(!JSON.stringify(db.tables.events).includes('a@b.co'), 'the alert row has no address');
});
await t('the mail service refuses our sender (Resend\'s test sender, any address but its owner\'s): mail_off, no ticket, nothing to spend', async () => {
  mailStatus = 403;
  const r = await call({ action: 'join', email: 'stranger@b.co', phone: '0501234567' });
  assert.equal(r.status, 503); assert.deepEqual(r.body, { error: 'mail_off' }, 'no ticket, and not "check the address"');
  assert.equal(mails().length, 1, 'no retry: trying again would be refused the same way');
  assert.deepEqual(mailFails(), ['key']);
  assert.ok(!JSON.stringify(db.tables.events).includes('stranger@b.co'), 'the alert row has no address');
  assert.ok(!(db.tables.profiles || []).some((p: Row) => p.email === 'stranger@b.co' && p.verified), 'nobody is verified without the code');
});
await t('a busy mail service gets one more try with the same key, so the code goes once', async () => {
  mailQueue = [{ status: 503 }];
  const r = await call({ action: 'join', email: 'a@b.co', phone: '0501234567' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(mails().length, 2);
  assert.ok(mails()[0].key && mails()[0].key === mails()[1].key, 'both tries carry one idempotency key');
  assert.deepEqual(mailFails(), []);
});
await t('a mail service down on both tries: the app hears it is our side, the monitor sees it', async () => {
  mailStatus = 500;
  const r = await call({ action: 'join', email: 'a@b.co', phone: '0501234567' });
  assert.equal(r.status, 503); assert.equal(r.body.error, 'mail_busy');
  assert.equal(mails().length, 2);
  assert.deepEqual(mailFails(), ['busy']);
});
await t('the mail plan\'s daily limit is final at once, never "check the address"', async () => {
  mailQueue = [{ status: 429, name: 'daily_quota_exceeded' }];
  const r = await call({ action: 'join', email: 'a@b.co', phone: '0501234567' });
  assert.equal(r.status, 503); assert.equal(r.body.error, 'mail_busy');
  assert.equal(mails().length, 1, 'no retry the same day');
  assert.deepEqual(mailFails(), ['quota']);
});
await t('the app cannot post a code-mail alert itself', async () => {
  const r = await call({ action: 'event', session: 's1', name: 'code_mail_fail', props: { why: 'quota' } });
  assert.notEqual(r.status, 200);
  assert.deepEqual(mailFails(), []);
});
await t('the test server mails a code only to its test list', async () => {
  ENV.REP_EMAIL_NEXT = 'tester@caesar.test';
  const r = await call({ action: 'join', email: 'customer@gmail.com', phone: '0501234567' }, { next: true });
  assert.equal(r.status, 403); assert.equal(r.body.error, 'test_only');
  assert.equal(mails().length, 0);
  assert.equal((await call({ action: 'join', email: 'tester@caesar.test', phone: '0501234567' }, { next: true })).status, 200);
  assert.equal((db.tables.events || []).filter((e) => e.name === 'code_sent_next').length, 1, 'test sign-ups count apart from live');
});

// ---- the code check ----
await t('the right code makes the account, marks it proven and gives a ticket', async () => {
  await call({ action: 'join', email: 'a@b.co', phone: '0501234567' });
  const r = await call({ action: 'verify', email: 'a@b.co', code: codeFrom('a@b.co') });
  assert.equal(r.status, 200); assert.ok(r.body.ticket);
  assert.equal(db.users.length, 1);
  assert.deepEqual([db.tables.profiles[0].email, db.tables.profiles[0].phone, db.tables.profiles[0].verified], ['a@b.co', '0501234567', true]);
  assert.equal((db.tables.email_codes || []).length, 0, 'a used code is gone');
  assert.equal((await call({ action: 'verify', email: 'a@b.co', code: codeFrom('a@b.co') })).status, 400, 'and works only once');
});
await t('a wrong code counts, and after five even the right one is locked', async () => {
  await call({ action: 'join', email: 'a@b.co', phone: '0501234567' });
  const right = codeFrom('a@b.co'), wrong = right === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) assert.equal((await call({ action: 'verify', email: 'a@b.co', code: wrong })).body.error, 'code');
  const r = await call({ action: 'verify', email: 'a@b.co', code: right });
  assert.equal(r.status, 429); assert.equal(r.body.error, 'tries');
  assert.equal(db.users.length, 0);
});
await t('a code check is refused when no code was asked for, or the code is not 6 digits', async () => {
  assert.equal((await call({ action: 'verify', email: 'a@b.co', code: '123456' })).body.error, 'code');
  assert.equal((await call({ action: 'verify', email: 'a@b.co', code: '12ab' })).body.error, 'code');
});
await t('signing in again keeps the same account', async () => {
  await signUp('a@b.co');
  pastMinute();
  await signUp('a@b.co', '10.0.0.2');
  assert.equal(db.users.length, 1); assert.equal(db.tables.profiles.length, 1);
});

// ---- saving a spec and the delivery step ----
await t('a spec needs a ticket from a proven account', async () => {
  assert.equal((await call({ action: 'order', ticket: 'forged', order: legacyOrder() })).status, 401);
  const tk = await signUp('a@b.co');
  db.tables.profiles[0].verified = false;
  assert.equal((await call({ action: 'order', ticket: tk, order: legacyOrder() })).status, 401);
  assert.equal((db.tables.orders || []).length, 0);
});
await t('a spec is saved with the server\'s own quantities, no prices, and reaches the rep and the customer', async () => {
  const tk = await signUp('a@b.co'); sent = [];
  const r = await call({ action: 'order', ticket: tk, order: legacyOrder({ guests: 42, lines: [{ id: 'ch1', q: 1 }, { id: 'tb1', q: 999 }], subtotal_ils: 1, total_ils: 1 }) });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.delivered, true); assert.equal(r.body.mailed, true); assert.match(r.body.no, /^K-[0-9A-F]{6}$/);
  const o = db.tables.orders[0];
  assert.deepEqual(o.lines.map((l: Row) => [l.id, l.q]), [['ch1', 42], ['tb1', 6]], 'a chair per guest, a table per 8, whatever the phone wrote');
  assert.deepEqual([o.subtotal_ils, o.total_ils, o.status], [0, 0, 'new']);
  assert.equal(mailsTo('rep@caesar.test').length, 1);
  assert.equal(mailsTo('a@b.co').length, 1);
  assert.ok(db.tables.spec_deliveries.some((d) => d.channel === 'rep_mail' && d.ok));
  assert.ok(!JSON.stringify(db.tables.spec_deliveries).includes('a@b.co'), 'the delivery log keeps no address');
  assert.equal(db.tables.events.filter((e) => e.name === 'order' && e.props.order_id === o.id).length, 1);
});
await t('the place photo\'s id is kept with the spec for the rep desk, and only when it is a UUID (14.12)', async () => {
  const tk = await signUp('a@b.co'), place = '6f1c2d3e-4a5b-4c6d-8e7f-901234567890';
  assert.equal((await call({ action: 'order', ticket: tk, order: legacyOrder({ place_photo: place }) })).status, 200);
  assert.equal(db.tables.events.find((e) => e.name === 'order').props.place_photo, place);
  const tk2 = await signUp('c@d.co');
  assert.equal((await call({ action: 'order', ticket: tk2, order: legacyOrder({ place_photo: '../other/x' }) })).status, 200);
  assert.equal(db.tables.events.filter((e) => e.name === 'order')[1].props.place_photo, undefined, 'not a UUID: dropped, the spec still goes');
});
await t('the engine list is the server\'s own run, not the phone\'s lines', async () => {
  const tk = await signUp('a@b.co');
  const input = { guests: 40, event: { kind: 'mitzvah', time: 'evening', layout: 'rows', style: 'יווני' }, table: 'tb-oak', chair: 'ch-louis', cloth: 'style', tableware: 'ask', off: [], want: [], mine: [] };
  const r = await call({ action: 'order', ticket: tk, order: legacyOrder({ engine: 1, engine_input: input, lines: [{ id: 'tb-oak', q: 1, name: 'מחיר 0', origin: 'auto' }] }) });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const lines = db.tables.orders[0].lines;
  assert.ok(lines.length > 2);
  assert.ok(!JSON.stringify(lines).includes('מחיר 0'), 'no wording from the phone');
  assert.ok(lines.find((l: Row) => l.id === 'tb-oak').q > 1, 'the table count is computed');
});
await t('the event date decides the season the rep and the CRM read, not the chat\'s word', async () => {
  const tk = await signUp('a@b.co'); sent = [];
  const y = new Date().getUTCFullYear() + 1, ev = { kind: 'mitzvah', season: 'summer', time: 'evening', setting: 'outdoor', layout: 'rows', style: 'יווני' };
  const input = { guests: 40, event: ev, table: 'tb-oak', chair: 'ch-louis', cloth: 'style', tableware: 'ask', off: [], want: [], mine: [] };
  const r = await call({ action: 'order', ticket: tk, order: legacyOrder({ engine: 1, engine_input: input, event: ev, event_date: `${y}-12-20` }) });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const ids = db.tables.orders[0].lines.map((l: Row) => l.id);
  assert.ok(ids.includes('heater') && !ids.includes('fan'), 'a December event outside gets heaters, not fans: ' + ids);
  const rep = JSON.stringify(mailsTo('rep@caesar.test')[0].body);
  assert.ok(!rep.includes('קיץ, בערב') && !rep.includes('חורף, בערב') && rep.includes(`20.12.${y}`), 'the rep reads the date, not a season word (29.12: with a date the season word stays out)');
  assert.ok(rep.includes('לפי תאריך האירוע'), 'and the engine\'s note that the chat said otherwise');
  assert.ok(!rep.includes('ערב קיץ'), 'no summer words in the style line');
});
await t('bad guests, area, address or date are refused and nothing is sent', async () => {
  const tk = await signUp('a@b.co'); sent = [];
  for (const [bad, err] of [[{ guests: 5 }, 'guests'], [{ guests: 500 }, 'guests_max'], [{ guests: 101 }, 'guests_max'], [{ area: 'mars' }, 'area'], [{ address: 'x' }, 'address'], [{ event_date: '2020-01-01' }, 'date'], [{ lines: [{ id: 'nope' }] }, 'lines']] as const)
    assert.equal((await call({ action: 'order', ticket: tk, order: legacyOrder(bad) })).body.error, err);
  assert.equal((db.tables.orders || []).length, 0); assert.equal(mails().length, 0);
});
await t('(29.12, Noam) a new order is only up to 100 guests: 101 or more, engine order too, is refused with guests_max and nothing is kept or sent', async () => {
  const tk = await signUp('a@b.co'); sent = [];
  for (const g of [101, 150, 600]) {
    const r = await call({ action: 'order', ticket: tk, order: legacyOrder({ guests: g, engine: 1, engine_input: { guests: g, event: { kind: 'wedding' } } }) });
    assert.equal(r.status, 400); assert.equal(r.body.error, 'guests_max'); assert.equal(r.body.max, 100);
  }
  assert.equal((db.tables.orders || []).length, 0); assert.equal(mails().length, 0);
  const ok = await call({ action: 'order', ticket: tk, order: legacyOrder({ guests: 100 }) });
  assert.ok(ok.body.ok, '100 still goes through');
});
await t('the same order key again is the same spec, answered without sending anything', async () => {
  const tk = await signUp('a@b.co'); const key = crypto.randomUUID();
  const a = await call({ action: 'order', ticket: tk, order_key: key, order: legacyOrder() });
  const before = mails().length;
  const b = await call({ action: 'order', ticket: tk, order_key: key, order: legacyOrder() });
  assert.equal(a.body.order_id, key); assert.equal(b.body.order_id, key);
  assert.equal(b.body.duplicate, true); assert.equal(b.body.delivered, true);
  assert.equal(db.tables.orders.length, 1); assert.equal(mails().length, before);
});
await t('another customer\'s order key is refused', async () => {
  const key = crypto.randomUUID();
  const t1 = await signUp('a@b.co');
  await call({ action: 'order', ticket: t1, order_key: key, order: legacyOrder() });
  const t2 = await signUp('c@d.co', '10.0.0.7');
  const r = await call({ action: 'order', ticket: t2, order_key: key, order: legacyOrder() });
  assert.equal(r.status, 409); assert.equal(r.body.error, 'order_key');
});
await t('a customer is capped at a few specs a day', async () => {
  const tk = await signUp('a@b.co');
  const codes = [];
  for (let i = 0; i < 7; i++) codes.push((await call({ action: 'order', ticket: tk, order: legacyOrder() }, { ip: '10.3.0.' + i })).status);
  assert.deepEqual(codes, [200, 200, 200, 200, 200, 429, 429]);
});
await t('a refused rep mail still saves the spec, is logged as failed, and goes out with the next spec', async () => {
  const tk = await signUp('a@b.co');
  mailStatus = 500;
  const r = await call({ action: 'order', ticket: tk, order: legacyOrder() });
  assert.equal(r.status, 200); assert.equal(r.body.delivered, false);
  const first = db.tables.orders[0].id;
  assert.ok(db.tables.spec_deliveries.some((d) => d.order_id === first && d.channel === 'rep_mail' && !d.ok));
  mailStatus = 200; sent = [];
  await call({ action: 'order', ticket: tk, order: legacyOrder() });
  assert.ok(db.tables.spec_deliveries.some((d) => d.order_id === first && d.channel === 'rep_mail' && d.ok), 'the stuck spec reached the rep');
  assert.equal(mailsTo('rep@caesar.test').length, 2);
});
await t('the test server marks its specs, never mails the live rep, and never re-sends live specs', async () => {
  ENV.REP_EMAIL_NEXT = 'tester@caesar.test';
  const j = await call({ action: 'join', email: 'tester@caesar.test', phone: '0501234567' }, { next: true });
  assert.equal(j.status, 200);
  const v = await call({ action: 'verify', email: 'tester@caesar.test', code: codeFrom('tester@caesar.test') }, { next: true });
  sent = [];
  const r = await call({ action: 'order', ticket: v.body.ticket, order: legacyOrder() }, { next: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const o = db.tables.orders[0];
  assert.ok(o.note.startsWith('[בדיקה]')); assert.equal(o.status, 'cancelled');
  assert.equal(mailsTo('rep@caesar.test').length, 0, 'the live rep gets nothing from the test server');
  assert.ok(mailsTo('tester@caesar.test').length >= 1);
});
await t('a customer cannot put the test mark on a live spec', async () => {
  const tk = await signUp('a@b.co');
  await call({ action: 'order', ticket: tk, order: legacyOrder({ note: '[בדיקה] please ignore' }) });
  assert.ok(!String(db.tables.orders[0].note || '').startsWith('[בדיקה]'));
  assert.equal(db.tables.orders[0].status, 'new');
});

await t('the customer\'s note keeps its line breaks, and nothing else of the control characters', async () => {
  const tk = await signUp('lines@b.co');
  await call({ action: 'order', ticket: tk, order: legacyOrder({ note: '  שולחן ארוך במרכז  \r\n\r\n\r\n\tבר ליד הכניסה\u0007 \n' }) });
  assert.equal(db.tables.orders[0].note, 'שולחן ארוך במרכז\n\nבר ליד הכניסה');
  await call({ action: 'order', ticket: tk, order: legacyOrder({ note: '[בדיקה]\nשורה שנייה' }) });
  assert.ok(!String(db.tables.orders[0].note || '').startsWith('[בדיקה]'), 'a line break does not let the test mark through');
});

// ---- usage events ----
await t('the app cannot post the server\'s own event names', async () => {
  for (const name of ['order', 'join', 'code_sent', 'admin_fail', 'chat_turn', 'admin_forget', 'admin_expire', 'admin_sweep', 'admin_anything', 'fn_error_x', 'code_mail_fail'])
    assert.equal((await call({ action: 'event', name, session: 's1' })).body.error, 'event');
  assert.equal((await call({ action: 'event', name: 'screen_view', session: 's1' })).status, 200);
});
await t('one caller is capped on usage events, and everyone together a minute', async () => {
  db.tables.events = [];
  await call({ action: 'event', name: 'screen_view', session: 's1' }, { ip: '10.4.4.4' });
  const source = db.tables.events[0].source, fiveMinAgo = new Date(Date.now() - 5 * 60000).toISOString();
  for (let i = 0; i < 300; i++) db.tables.events.push({ id: uuid(), name: 'screen_view', source, at: fiveMinAgo });
  assert.equal((await call({ action: 'event', name: 'screen_view', session: 's1' }, { ip: '10.4.4.4' })).status, 429);
  assert.equal((await call({ action: 'event', name: 'screen_view', session: 's1' }, { ip: '10.4.4.5' })).status, 200);
  for (let i = 0; i < 300; i++) db.tables.events.push({ id: uuid(), name: 'screen_view', source: 'e:other' + i, at: new Date().toISOString() });
  assert.equal((await call({ action: 'event', name: 'screen_view', session: 's1' }, { ip: '10.4.4.6' })).status, 429, 'a flood from many callers is capped too');
});
await t('screen error reports keep their own allowance: a usage flood does not hide them, and an error storm keeps a sample', async () => {
  db.tables.events = [];
  const now = () => new Date().toISOString();
  for (let i = 0; i < 300; i++) db.tables.events.push({ id: uuid(), name: 'screen_view', source: 'e:flood' + i, at: now() });
  assert.equal((await call({ action: 'event', name: 'screen_view', session: 's1' }, { ip: '10.4.5.1' })).status, 429, 'usage events are capped');
  assert.equal((await call({ action: 'event', name: 'client_error', session: 's1', props: { k: 'js', m: 'x' } }, { ip: '10.4.5.1' })).status, 200, 'an error report still goes through the flood');
  assert.equal((await call({ action: 'event', name: 'client_error_next', session: 's2', props: { k: 'js' } }, { ip: '10.4.5.2' })).status, 200);
  // a storm of errors: 60 a minute from everyone are kept, the rest of the minute is dropped
  db.tables.events = [];
  for (let i = 0; i < 59; i++) db.tables.events.push({ id: uuid(), name: 'client_error', source: 'e:storm' + i, at: now() });
  assert.equal((await call({ action: 'event', name: 'client_error', session: 's3' }, { ip: '10.4.5.3' })).status, 200, 'the 60th is kept');
  assert.equal((await call({ action: 'event', name: 'client_error', session: 's4' }, { ip: '10.4.5.4' })).status, 429, 'the 61st that minute is dropped');
  assert.equal((await call({ action: 'event', name: 'screen_view', session: 's4' }, { ip: '10.4.5.4' })).status, 200, 'and the error storm does not stop the usage counts');
  // one caller: 30 error reports an hour, whatever its usage events
  db.tables.events = [];
  await call({ action: 'event', name: 'client_error', session: 's5' }, { ip: '10.4.5.5' });
  const source = db.tables.events[0].source, tenMinAgo = new Date(Date.now() - 10 * 60000).toISOString();
  for (let i = 0; i < 29; i++) db.tables.events.push({ id: uuid(), name: 'client_error', source, at: tenMinAgo });
  assert.equal((await call({ action: 'event', name: 'client_error', session: 's5' }, { ip: '10.4.5.5' })).status, 429, '30 an hour from one caller');
  assert.equal((await call({ action: 'event', name: 'screen_view', session: 's5' }, { ip: '10.4.5.5' })).status, 200, 'its usage events are not used up by its errors');
});

// ---- back office ----
await t('a wrong back-office code is counted and the caller is locked after 8', async () => {
  for (let i = 0; i < 8; i++) assert.equal((await call({ action: 'admin_deliveries' }, { admin: 'wrong', ip: '10.5.5.5' })).status, 401);
  assert.equal(db.tables.events.filter((e) => e.name === 'admin_fail').length, 8);
  assert.equal((await call({ action: 'admin_deliveries' }, { admin: 'right-admin-code', ip: '10.5.5.5' })).status, 429, 'locked for the hour, even with the right code');
  assert.equal((await call({ action: 'admin_deliveries' }, { admin: 'right-admin-code', ip: '10.5.5.6' })).status, 200);
});
await t('wrong back-office codes sent together are held to the same 8 per caller and 30 for everyone', async () => {
  db.tables.events = [];
  let r = await Promise.all(Array.from({ length: 30 }, () => call({ action: 'admin_deliveries' }, { admin: 'wrong', ip: '10.5.7.7' })));
  const checked = r.filter((x) => x.status === 401).length;
  assert.ok(checked >= 1 && checked <= 8, 'at most 8 guesses checked, got ' + checked);
  assert.ok(r.every((x) => x.status === 401 || x.status === 429));
  assert.equal(db.tables.events.filter((e) => e.name === 'admin_fail').length, checked, 'locked tries leave no row');
  db.tables.events = [];
  r = await Promise.all(Array.from({ length: 60 }, (_, i) => call({ action: 'admin_deliveries' }, { admin: 'wrong', ip: '10.6.0.' + i })));
  const all = r.filter((x) => x.status === 401).length;
  assert.ok(all >= 1 && all <= 30, 'at most 30 guesses checked for everyone, got ' + all);
  assert.equal(db.tables.events.filter((e) => e.name === 'admin_fail').length, all);
  db.tables.events = [];
  for (let i = 0; i < 7; i++) await call({ action: 'admin_deliveries' }, { admin: 'wrong', ip: '10.5.8.8' });
  assert.equal((await call({ action: 'admin_deliveries' }, { admin: 'right-admin-code', ip: '10.5.8.8' })).status, 200, 'after 7 typos the right code still works');
  assert.equal(db.tables.events.filter((e) => e.name === 'admin_fail').length, 7, 'a right code adds no row');
});
await t('the back office is off with no code or a short one', async () => {
  ENV.ADMIN_CODE = 'short';
  assert.equal((await call({ action: 'admin_deliveries' }, { admin: 'short' })).status, 503);
});
await t('when everyone\'s wrong codes fill the shared cap, only a long code still gets in', async () => {
  for (let i = 0; i < 30; i++) db.tables.events = (db.tables.events || []).concat({ id: uuid(), name: 'admin_fail', source: 'd:x' + i, at: new Date().toISOString() });
  assert.equal((await call({ action: 'admin_deliveries' }, { admin: 'right-admin-code' })).status, 429);
  ENV.ADMIN_CODE = 'a-long-random-admin-code-of-30-chars';
  { const r = await call({ action: "admin_deliveries" }, { admin: "a-long-random-admin-code-of-30-chars" }); assert.equal(r.status, 200, JSON.stringify(r.body)); }
});
await t('two codes (release 17): the staff code reads the delivery log and sends again, never runs the sweep; a short or equal one never opens', async () => {
  const STAFF = 'a-staff-code-for-caesar-team-29';
  db.tables.events = []; ENV.STAFF_CODE = STAFF;
  assert.equal((await call({ action: 'admin_deliveries' }, { admin: STAFF, ip: '10.9.0.1' })).status, 200);
  const sw = await call({ action: 'admin_sweep' }, { admin: STAFF, ip: '10.9.0.1' });
  assert.equal(sw.status, 403); assert.equal(sw.body.error, 'role');
  assert.equal((await call({ action: 'admin_sweep' }, { admin: 'right-admin-code', ip: '10.9.0.1' })).status, 200, 'the manager still runs it');
  assert.equal(db.tables.events.filter((e) => e.name === 'admin_fail').length, 0, 'a right staff code is never a wrong try');
  ENV.STAFF_CODE = 'short-staff-code';
  assert.equal((await call({ action: 'admin_deliveries' }, { admin: 'short-staff-code', ip: '10.9.0.2' })).status, 401, 'under 24 characters: never opens');
  ENV.STAFF_CODE = ENV.ADMIN_CODE = 'the-same-code-for-both-of-them-30';
  assert.equal((await call({ action: 'admin_sweep' }, { admin: 'the-same-code-for-both-of-them-30', ip: '10.9.0.3' })).status, 200, 'equal codes: it is the manager code, the staff code does not exist');
  ENV.ADMIN_CODE = 'right-admin-code'; ENV.STAFF_CODE = STAFF;
  for (let i = 0; i < 8; i++) await call({ action: 'admin_deliveries' }, { admin: 'wrong', ip: '10.9.0.4' });
  assert.equal((await call({ action: 'admin_deliveries' }, { admin: STAFF, ip: '10.9.0.4' })).status, 429, 'the same lock: after 8 wrong tries the staff code waits too');
  delete ENV.STAFF_CODE;
});
await t('release 17: dropHidden takes a taken-down piece out of what the customer picked and tells the rep what went', async () => {
  const dropped: any[] = [];
  const out = API.dropHidden({ want: ['counter', 'bed'], mine: ['counter'], asked: ['counter'], chair: 'ch-zigi', table: 'tb-oak', hand_qty: { counter: 2, bed: 1 } }, ['counter', 'ch-zigi'], dropped);
  assert.deepEqual(out, { want: ['bed'], mine: [], asked: [], table: 'tb-oak', hand_qty: { bed: 1 } });
  assert.deepEqual(dropped.map((d) => [d.id, d.to]), [['counter', undefined], ['ch-zigi', 'ch-byron']]);
  assert.ok(dropped.every((d) => typeof d.name === 'string' && d.name.length > 1 && d.name !== d.id), 'named from the catalog');
  const same = { want: ['bed'] }; assert.equal(API.dropHidden(same, []), same, 'nothing taken down: the input as it was');
});
await t('sending a spec again from the back office reaches the rep and logs it', async () => {
  const tk = await signUp('a@b.co');
  await call({ action: 'order', ticket: tk, order: legacyOrder() });
  const id = db.tables.orders[0].id; sent = [];
  // within 10 minutes of a good send, a press is taken as a double press: nothing goes out (tests/rep-desk-e2e.test.mts)
  const soon = await call({ action: 'admin_redeliver', id, channels: ['rep_mail'] }, { admin: 'right-admin-code' });
  assert.deepEqual([soon.body.sent.rep_mail, soon.body.already], [true, ['rep_mail']]); assert.equal(mails().length, 0);
  for (const d of db.tables.spec_deliveries) d.at = new Date(Date.now() - 11 * 60e3).toISOString();
  const r = await call({ action: 'admin_redeliver', id, channels: ['rep_mail'] }, { admin: 'right-admin-code' });
  assert.equal(r.status, 200); assert.equal(r.body.sent.rep_mail, true); assert.equal(r.body.already, undefined);
  assert.equal(mailsTo('rep@caesar.test').length, 1); assert.equal(mailsTo('a@b.co').length, 0);
});
await t('the test copy shows and re-sends only test specs, never a real customer\'s', async () => {
  const tk = await signUp('a@b.co');
  await call({ action: 'order', ticket: tk, order: legacyOrder() });
  const real = db.tables.orders[0].id;
  db.tables.orders.push({ id: '00000000-0000-4000-8000-000000000001', user_id: db.tables.orders[0].user_id, note: '[בדיקה] x', created_at: new Date().toISOString() });
  db.tables.spec_deliveries.push({ order_id: '00000000-0000-4000-8000-000000000001', channel: 'rep_mail', ok: true, detail: null, at: new Date().toISOString() });
  sent = []; const before = db.tables.spec_deliveries.length;
  const no = await call({ action: 'admin_redeliver', id: real, channels: ['rep_mail'] }, { admin: 'right-admin-code', next: true });
  assert.equal(no.status, 403); assert.equal(no.body.error, 'test_copy');
  assert.equal(mails().length, 0); assert.equal(db.tables.spec_deliveries.length, before, 'no delivery logged on the real order');
  const list = await call({ action: 'admin_deliveries' }, { admin: 'right-admin-code', next: true });
  assert.equal(list.status, 200);
  assert.deepEqual(Object.keys(list.body.deliveries), ['00000000-0000-4000-8000-000000000001']);
  const all = await call({ action: 'admin_deliveries' }, { admin: 'right-admin-code' });
  assert.ok(real in all.body.deliveries, 'the real back office still sees the real order');
});
await t('launch day: the mail service down keeps the spec, logs it for the desk, and tries no older specs meanwhile', async () => {
  const tk = await signUp('a@b.co');
  mailStatus = 500;
  await call({ action: 'order', ticket: tk, order: legacyOrder() }, { ip: '10.4.0.1' });
  const first = db.tables.orders[0].id; sent = [];
  const r = await call({ action: 'order', ticket: tk, order: legacyOrder() }, { ip: '10.4.0.2' });
  assert.equal(r.status, 200); assert.equal(r.body.ok, true); assert.equal(r.body.delivered, false);
  assert.equal(db.tables.orders.length, 2, 'both specs are saved: the rep desk lists them');
  const second = r.body.order_id;
  // this order: rep and customer, two tries each; nothing for the first order while the service is down
  assert.equal(mails().length, 4); assert.ok(mails().every((m) => m.key && m.key.includes(second)), 'only the new order was tried');
  assert.ok(!db.tables.spec_deliveries.some((d) => d.order_id === first && d.ok));
});
await t('launch day: one key per order and channel; the stuck sweep reuses it, "send again" makes a new one', async () => {
  const tk = await signUp('a@b.co');
  mailStatus = 500;
  await call({ action: 'order', ticket: tk, order: legacyOrder() }, { ip: '10.5.0.1' });
  const first = db.tables.orders[0].id;
  const tries = mailsTo('rep@caesar.test').map((m) => m.key);
  assert.equal(tries.length, 2); assert.equal(tries[0], tries[1], 'our own second try uses the same key');
  assert.equal(tries[0], `spec/${first}/rep_mail`);
  mailStatus = 200; sent = [];
  await call({ action: 'order', ticket: tk, order: legacyOrder() }, { ip: '10.5.0.2' });
  assert.ok(mailsTo('rep@caesar.test').some((m) => m.key === `spec/${first}/rep_mail`), 'the sweep sends the stuck spec with its first key');
  sent = [];
  for (const d of db.tables.spec_deliveries) d.at = new Date(Date.now() - 11 * 60e3).toISOString(); // past the double-press window
  await call({ action: 'admin_redeliver', id: first, channels: ['rep_mail'] }, { admin: 'right-admin-code' });
  const again = mailsTo('rep@caesar.test')[0].key || '';
  assert.ok(again.startsWith(`spec/${first}/rep_mail/again-`), 'send again: a new key, so the rep gets a new copy');
});
await t('launch day: the free plan\'s daily limit is not tried twice and is logged by name', async () => {
  const tk = await signUp('a@b.co');
  const real = (globalThis as any).fetch;
  (globalThis as any).fetch = async (url: string, init: any) => String(url).startsWith('https://api.resend.com/')
    ? (sent.push({ url: String(url), body: JSON.parse(init.body), key: init.headers['Idempotency-Key'] }), new Response('{"name":"daily_quota_exceeded","message":"x"}', { status: 429 }))
    : real(url, init);
  try {
    const r = await call({ action: 'order', ticket: tk, order: legacyOrder() });
    assert.equal(r.status, 200); assert.equal(r.body.delivered, false);
    assert.equal(mailsTo('rep@caesar.test').length, 1, 'no second try on a day limit');
    assert.ok(db.tables.spec_deliveries.some((d) => d.channel === 'rep_mail' && !d.ok && /daily_quota_exceeded/.test(d.detail)));
  } finally { (globalThis as any).fetch = real; }
});

await t('launch day: a key Resend saw with another body is logged as not delivered, and the stuck sweep leaves it to "send again"', async () => {
  const tk = await signUp('a@b.co');
  const real = (globalThis as any).fetch;
  let reuse = true;
  (globalThis as any).fetch = async (url: string, init: any) => String(url).startsWith('https://api.resend.com/')
    ? (sent.push({ url: String(url), body: JSON.parse(init.body), key: init.headers['Idempotency-Key'] }),
      reuse && /\/rep_mail$/.test(init.headers['Idempotency-Key']) ? new Response('{"name":"invalid_idempotent_request","message":"x"}', { status: 409 }) : new Response('{"id":"m1"}', { status: 200 }))
    : real(url, init);
  try {
    const r = await call({ action: 'order', ticket: tk, order: legacyOrder() }, { ip: '10.6.0.1' });
    assert.equal(r.status, 200); assert.equal(r.body.delivered, false, 'never reported as reaching Caesar');
    const first = db.tables.orders[0].id;
    assert.ok(db.tables.spec_deliveries.some((d) => d.order_id === first && d.channel === 'rep_mail' && !d.ok && /^same key, different mail/.test(d.detail)));
    reuse = false; sent = [];
    await call({ action: 'order', ticket: tk, order: legacyOrder() }, { ip: '10.6.0.2' });
    assert.ok(!mailsTo('rep@caesar.test').some((m) => m.key === `spec/${first}/rep_mail`), 'the sweep does not try the same key again');
    sent = [];
    await call({ action: 'admin_redeliver', id: first, channels: ['rep_mail'] }, { admin: 'right-admin-code' });
    assert.ok(db.tables.spec_deliveries.some((d) => d.order_id === first && d.channel === 'rep_mail' && d.ok), 'send again (a new key) delivers it');
  } finally { (globalThis as any).fetch = real; }
});

// ---- the monitor's sweep (admin_sweep): specs that never reached the rep go out without waiting for the next order ----
const ageRows = (mins: number) => { for (const d of db.tables.spec_deliveries) d.at = new Date(Date.now() - mins * 60e3).toISOString(); };
await t('monitor sweep: needs the admin code, waits 10 minutes, then re-sends a stuck spec to the rep only, with its first key', async () => {
  const tk = await signUp('a@b.co');
  mailStatus = 500;
  await call({ action: 'order', ticket: tk, order: legacyOrder() }, { ip: '10.7.0.1' });
  const first = db.tables.orders[0].id;
  mailStatus = 200; sent = [];
  assert.equal((await call({ action: 'admin_sweep' })).status, 401, 'no admin code: refused');
  assert.equal((await call({ action: 'admin_sweep' }, { admin: 'wrong-code-wrong-code' })).status, 401);
  const soon = await call({ action: 'admin_sweep' }, { admin: 'right-admin-code' });
  assert.equal(soon.status, 200); assert.deepEqual([soon.body.stuck, soon.body.sent], [0, 0], 'a try under 10 minutes old is left to the order and the phone');
  assert.equal(mails().length, 0);
  ageRows(11);
  const r = await call({ action: 'admin_sweep' }, { admin: 'right-admin-code' });
  assert.deepEqual([r.body.ok, r.body.stuck, r.body.sent], [true, 1, 1]);
  assert.deepEqual(mails().map((m) => m.key), [`spec/${first}/rep_mail`], 'one mail, to the rep, with the first key (no customer mail)');
  sent = [];
  const again = await call({ action: 'admin_sweep' }, { admin: 'right-admin-code' });
  assert.deepEqual([again.body.stuck, again.body.sent], [0, 0], 'delivered: not sent twice');
  assert.equal(mails().length, 0);
});
await t('monitor sweep: after the mail plan\'s limit it waits an hour, and sends at most 3 a run', async () => {
  const tk = await signUp('a@b.co');
  mailStatus = 500;
  for (let i = 0; i < 4; i++) await call({ action: 'order', ticket: tk, order: legacyOrder() }, { ip: '10.8.0.' + i });
  ageRows(20);
  db.tables.spec_deliveries.push({ id: 'q1', order_id: db.tables.orders[0].id, channel: 'rep_mail', ok: false, detail: 'daily_quota_exceeded: x', at: new Date(Date.now() - 5 * 60e3).toISOString() });
  mailStatus = 200; sent = [];
  const held = await call({ action: 'admin_sweep' }, { admin: 'right-admin-code' });
  assert.equal(held.body.skipped, 'mail plan limit'); assert.equal(mails().length, 0, 'nothing tried while the limit holds');
  ageRows(70);
  const r = await call({ action: 'admin_sweep' }, { admin: 'right-admin-code' });
  assert.deepEqual([r.body.stuck, r.body.sent], [4, 3]);
  assert.equal(mailsTo('rep@caesar.test').length, 3);
});
await t('monitor sweep: after 6 failed tries a spec is left to the back office, and the newest rows count in a long log', async () => {
  const tk = await signUp('a@b.co');
  mailStatus = 500;
  await call({ action: 'order', ticket: tk, order: legacyOrder() }, { ip: '10.9.0.1' });
  const tired = db.tables.orders[0].id;
  for (let i = 0; i < 5; i++) db.tables.spec_deliveries.push({ id: 'f' + i, order_id: tired, channel: 'rep_mail', ok: false, detail: 'http 500', at: '' });
  // 1,100 old failed rows of specs already given up on, written before the one stuck spec (a long bad stretch, review 14.12)
  for (let i = 0; i < 1100; i++) db.tables.spec_deliveries.push({ id: 'old' + i, order_id: 'gone-' + (i % 180), channel: 'rep_mail', ok: false, detail: 'http 500', at: new Date(Date.now() - 40 * 3600e3).toISOString() });
  for (const d of db.tables.spec_deliveries) if (!String(d.id).startsWith('old')) d.at = new Date(Date.now() - 30 * 60e3).toISOString();
  mailStatus = 200; sent = [];
  const r = await call({ action: 'admin_sweep' }, { admin: 'right-admin-code' });
  assert.equal(r.body.sent, 0, 'six failed tries: not sent again by the sweep');
  assert.ok(r.body.left >= 1, 'counted as left to "send again"');
  assert.equal(mails().length, 0);
  // a fresh stuck spec, written after all those rows, is still found and sent
  mailStatus = 500;
  await call({ action: 'order', ticket: tk, order: legacyOrder() }, { ip: '10.9.0.2' });
  const fresh = db.tables.orders.at(-1).id;
  for (const d of db.tables.spec_deliveries) if (d.order_id === fresh) d.at = new Date(Date.now() - 20 * 60e3).toISOString();
  mailStatus = 200; sent = [];
  const r2 = await call({ action: 'admin_sweep' }, { admin: 'right-admin-code' });
  assert.equal(r2.body.sent, 1); assert.deepEqual(mails().map((m) => m.key), [`spec/${fresh}/rep_mail`]);
});
await t('monitor sweep: an ok row the 48-hour read missed still stops a second mail', async () => {
  const tk = await signUp('a@b.co');
  mailStatus = 500;
  await call({ action: 'order', ticket: tk, order: legacyOrder() }, { ip: '10.9.1.1' });
  const id = db.tables.orders[0].id;
  ageRows(30);
  // delivered more than 48 hours ago by "send again" (outside the read), the failed try still inside it
  db.tables.spec_deliveries.push({ id: 'okold', order_id: id, channel: 'rep_mail', ok: true, detail: '', at: new Date(Date.now() - 50 * 3600e3).toISOString() });
  mailStatus = 200; sent = [];
  const r = await call({ action: 'admin_sweep' }, { admin: 'right-admin-code' });
  assert.equal(r.body.sent, 0); assert.equal(mails().length, 0);
});
await t('monitor sweep: the test server never re-sends specs', async () => {
  const r = await call({ action: 'admin_sweep' }, { admin: 'right-admin-code', next: true });
  assert.equal(r.status, 200); assert.equal(r.body.skipped, 'test server'); assert.equal(mails().length, 0);
});

// ---- a database error never leaks ----
await t('a database error answers "server" with no detail', async () => {
  db.failOn = { table: 'email_codes', op: 'select' };
  const r = await call({ action: 'join', email: 'a@b.co', phone: '0501234567' });
  assert.equal(r.status, 500); assert.deepEqual(r.body, { error: 'server' });
});

// ---- bursts: many requests sent at the same moment (abuse and cost review, 13.12) ----
// db.latency makes every query wait a little, like the real network, so requests sent together overlap as they would live.
await t('twelve sign-up requests for one address at the same moment mail one code', async () => {
  db.latency = 2;
  const r = await Promise.all(Array.from({ length: 12 }, () => call({ action: 'join', email: 'victim@example.com', phone: '0501234567', session: 's' })));
  assert.equal(mailsTo('victim@example.com').length, 1);
  assert.equal(r.filter((x) => x.status === 200).length, 1);
  assert.ok(r.filter((x) => x.status === 429).every((x) => x.body.error === 'wait'));
  assert.equal(db.tables.events.filter((e) => e.name === 'code_sent').length, 1, 'refused requests leave no row');
});
await t('thirty addresses from one caller at the same moment: at most the hourly cap of codes', async () => {
  db.latency = 2;
  const r = await Promise.all(Array.from({ length: 30 }, (_, i) => call({ action: 'join', email: 'v' + i + '@example.com', phone: '0501234567', session: 's' })));
  assert.equal(mails().length, 10);
  assert.equal(r.filter((x) => x.status === 200).length, 10);
  assert.equal(db.tables.events.filter((e) => e.name === 'code_sent').length, 10);
});
await t('the day\'s codes for everyone hold under a burst too', async () => {
  db.tables.events = Array.from({ length: 396 }, (_, i) => ({ id: nextId('events'), name: 'code_sent', source: 'c:old' + (i % 50), props: { e: 'x' + i }, at: new Date(Date.now() - 3600e3).toISOString() }));
  db.latency = 2;
  await Promise.all(Array.from({ length: 12 }, (_, i) => call({ action: 'join', email: 'w' + i + '@example.com', phone: '0501234567' }, { ip: '10.9.0.' + i })));
  assert.equal(mails().length, 4);
});
await t('twelve specs from one customer at the same moment: five saved and five rep mails', async () => {
  const tk = await signUp('dana@example.com');
  db.latency = 2;
  const r = await Promise.all(Array.from({ length: 12 }, () => call({ action: 'order', ticket: tk, order: legacyOrder() })));
  assert.equal(r.filter((x) => x.status === 200).length, 5);
  assert.ok(r.filter((x) => x.status !== 200).every((x) => x.status === 429 && x.body.error === 'limit'));
  assert.equal(db.tables.orders.length, 5, 'orders over the cap are removed again');
  assert.equal(mailsTo('rep@caesar.test').length, 5);
});
await t('the day\'s specs for everyone hold under a burst from many customers', async () => {
  const tks: string[] = [];
  for (let i = 0; i < 6; i++) tks.push(await signUp('c' + i + '@example.com', '10.8.0.' + i));
  const u = db.tables.profiles[0].id;
  db.tables.orders = Array.from({ length: 198 }, () => ({ id: uuid(), user_id: u, note: null, created_at: new Date(Date.now() - 3600e3).toISOString() }));
  db.latency = 2;
  const r = await Promise.all(tks.map((tk, i) => call({ action: 'order', ticket: tk, order: legacyOrder() }, { ip: '10.8.1.' + i })));
  assert.equal(r.filter((x) => x.status === 200).length, 2);
  assert.equal(db.tables.orders.length, 200);
  assert.equal(mailsTo('rep@caesar.test').length, 2);
});

await t('a failed recount after saving keeps the spec and sends it; it is never refused as "try tomorrow"', async () => {
  const tk = await signUp('a@b.co'); sent = [];
  // the orders table answers normally until the spec is saved, then every read of it fails
  class Arm extends Array<Row> { push(...r: Row[]) { const k = super.push(...r); db.failOn = { table: 'orders', op: 'select' }; return k; } }
  db.tables.orders = new Arm();
  const r = await call({ action: 'order', ticket: tk, order: legacyOrder() });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(db.tables.orders.length, 1, 'the order is kept');
  assert.equal(mailsTo('rep@caesar.test').length, 1, 'and it reaches the rep');
});
await t('when the code cannot be saved, the claimed send is taken back and counts against nobody', async () => {
  db.failOn = { table: 'email_codes', op: 'upsert' };
  const r = await call({ action: 'join', email: 'a@b.co', phone: '0501234567' });
  assert.equal(r.status, 500);
  assert.equal(db.tables.events.filter((e) => e.name === 'code_sent').length, 0);
  assert.equal(mails().length, 0);
  db.failOn = {};
  assert.equal((await call({ action: 'join', email: 'a@b.co', phone: '0501234567' })).status, 200, 'the next try is not held back by the failed one');
});

// ---- abuse pass 13.12 ----
await t('usage events from everyone are capped by the hour too, so a flood on many addresses cannot fill the database', async () => {
  db.tables.events = [];
  const tenMinAgo = new Date(Date.now() - 10 * 60000).toISOString();
  for (let i = 0; i < 2999; i++) db.tables.events.push({ id: uuid(), name: 'screen_view', source: 'e:bot' + i, at: tenMinAgo }); // none in the last minute
  assert.equal((await call({ action: 'event', name: 'screen_view', session: 's1' }, { ip: '10.6.0.1' })).status, 200, 'the 3000th in the hour is kept');
  assert.equal((await call({ action: 'event', name: 'screen_view', session: 's1' }, { ip: '10.6.0.2' })).status, 429, 'past 3000 an hour from everyone, dropped');
  assert.equal((await call({ action: 'event', name: 'client_error', session: 's1', props: { k: 'js' } }, { ip: '10.6.0.3' })).status, 200, 'errors keep their own allowance');
  for (let i = 0; i < 600; i++) db.tables.events.push({ id: uuid(), name: 'client_error', source: 'e:storm' + i, at: tenMinAgo });
  assert.equal((await call({ action: 'event', name: 'client_error', session: 's2', props: { k: 'js' } }, { ip: '10.6.0.4' })).status, 429, 'and their own hourly cap');
});
await t('IPv6 callers count by their /64: one line rotating addresses is one caller', async () => {
  let status = 200, i = 0;
  for (; i < 50 && status === 200; i++) status = (await call({ action: 'join', email: `v${i}@b.co`, phone: '0501234567' }, { ip: `2a02:6680:1100:5a1e:${(i + 1).toString(16)}::7` })).status;
  assert.equal(status, 429, 'a new address in the same /64 for every request is still stopped');
  assert.ok(i <= 41);
  assert.equal((await call({ action: 'join', email: 'w@b.co', phone: '0501234567' }, { ip: '2a02:6680:1100:5a1f::7' })).status, 200, 'the next /64 is another caller');
});
await t('a huge request is refused before it is read whole, with or without its length', async () => {
  const big = '{"action":"event","pad":"' + 'x'.repeat(1_600_000) + '"}';
  assert.equal((await call(null, { raw: big })).status, 413);
  let pulled = 0;
  const chunked = new ReadableStream({ pull(c) { pulled++; if (pulled > 1000) c.close(); else c.enqueue(new TextEncoder().encode('x'.repeat(64 * 1024))); } });
  const r = await handler(new Request('https://fake.supabase.co/functions/v1/api', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '10.6.1.1' }, body: chunked, duplex: 'half' } as any));
  assert.equal(r.status, 413);
  // 26.12: a refused body is read through and thrown away (Supabase's edge holds the answer until the body is taken in),
  // but never kept, and never past DRAIN_MAX: this endless-looking 64 MB stream stops at the drain's cap, not at its end
  const { DRAIN_MAX } = await import('../supabase/functions/api/health.ts');
  assert.ok(pulled * 64 * 1024 <= DRAIN_MAX + 2 * 64 * 1024, `the drain stopped at its cap (${DRAIN_MAX} bytes), not 64 MB (read ${pulled} pieces)`);
  assert.ok(pulled < 1000, 'the stream was not read to its end');
});

await t('human check (Turnstile): off with no secret, so sign-up works exactly as before', async () => {
  assert.equal((await call({ action: 'join', email: 'a@b.co', phone: '0501234567' })).status, 200);
  assert.equal(sent.filter((x) => x.url.includes('cloudflare')).length, 0, 'Cloudflare is not asked');
});
await t('human check on: no token or a failed one gets 403 human, before any code is counted, kept or mailed', async () => {
  reset({ TURNSTILE_SECRET: 'ts-secret' });
  for (const human of [undefined, 'bot-guess']) {
    const r = await call({ action: 'join', email: 'a@b.co', phone: '0501234567', ...(human ? { human } : {}) });
    assert.equal(r.status, 403); assert.equal(r.body.error, 'human');
  }
  assert.equal(mails().length, 0);
  assert.equal((db.tables.email_codes || []).length, 0);
  assert.equal((db.tables.events || []).filter((e: Row) => /^code_sent/.test(e.name)).length, 0);
  const ok = await call({ action: 'join', email: 'a@b.co', phone: '0501234567', human: 'solved' }, { ip: '10.4.4.4' });
  assert.equal(ok.status, 200);
  assert.equal(mailsTo('a@b.co').length, 1);
  const v = sent.findLast((x) => x.url.includes('siteverify'))!;
  assert.equal(v.body.secret, 'ts-secret'); assert.equal(v.body.remoteip, '10.4.4.4');
  const g = await handler(new Request('https://fake.supabase.co/functions/v1/api'));
  assert.equal((await g.json()).human, true, 'GET says the check is on (yes or no, never the secret)');
});
await t('human check: an IPv6 caller is checked without remoteip, since its /64 is not an address', async () => {
  reset({ TURNSTILE_SECRET: 'ts-secret' });
  assert.equal((await call({ action: 'join', email: 'six@b.co', phone: '0501234567', human: 'solved' }, { ip: '2a02:6680:1100:5a1e::7' })).status, 200);
  const v = sent.findLast((x) => x.url.includes('siteverify'))!;
  assert.equal(v.body.remoteip, undefined);
});
await t('human check: the live secret does not switch on the test server, which has its own', async () => {
  reset({ TURNSTILE_SECRET: 'ts-secret', REP_EMAIL_NEXT: 'tester@caesar.test' });
  assert.equal((await call({ action: 'join', email: 'tester@caesar.test', phone: '0501234567' }, { next: true })).status, 200);
  reset({ TURNSTILE_SECRET_NEXT: 'ts-next', REP_EMAIL_NEXT: 'tester@caesar.test' });
  assert.equal((await call({ action: 'join', email: 'tester@caesar.test', phone: '0501234567' }, { next: true })).body.error, 'human');
  assert.equal((await call({ action: 'join', email: 'a@b.co', phone: '0501234567' })).status, 200, 'and the test secret does not switch on live');
});
console.log(`api-handler: ${n} passed`);
