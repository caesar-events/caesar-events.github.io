// Run: node --experimental-strip-types tests/api-handler.test.mts
// The whole api function (supabase/functions/api/index.ts) run in Node against an in-memory database, mail service and CRM.
// It covers the paths a customer and a script can reach: sign-up code, the code check, saving a spec, the delivery step,
// usage events, the back-office code, and the caps on each. Nothing here touches the real Supabase, Resend or CRM:
// the jsr imports are swapped for a fake client below, Deno.env is a plain map and every fetch is answered here.
import assert from 'node:assert/strict';
import { register } from 'node:module';

// ---- swap the Deno-only imports for a fake Supabase client ----
const fakeClient = `export function createClient(){return globalThis.__fakeSupabase()}`;
const hooks = `
export async function resolve(spec, ctx, next) {
  if (spec === 'jsr:@supabase/functions-js/edge-runtime.d.ts') return { url: 'data:text/javascript,export{}', shortCircuit: true };
  if (spec.startsWith('jsr:@supabase/supabase-js')) return { url: 'data:text/javascript,' + encodeURIComponent(${JSON.stringify(fakeClient)}), shortCircuit: true };
  return next(spec, ctx);
}`;
register('data:text/javascript,' + encodeURIComponent(hooks));

// ---- the in-memory database (only what index.ts uses) ----
type Row = Record<string, any>;
let tables: Record<string, Row[]> = {};
let users: Row[] = [];
let files = new Map<string, Uint8Array>();
let failOn: { table?: string; op?: string } = {};
const KEYS: Record<string, string> = { email_codes: 'email', profiles: 'id' };
const uuid = () => crypto.randomUUID();
const field = (r: Row, k: string) => { const m = k.match(/^(\w+)->>(\w+)$/); return m ? (r[m[1]]?.[m[2]] == null ? undefined : String(r[m[1]][m[2]])) : r[k]; };
const likeRe = (p: string, flags = '') => new RegExp('^' + p.replace(/\\([\\%_])|([%_])|([.*+?^${}()|[\]])/g, (_, esc, w, sp) => esc ? '\\' + esc : w === '%' ? '.*' : w === '_' ? '.' : '\\' + sp) + '$', flags + 's');

function query(table: string) {
  const st: any = { op: 'select', filters: [] as ((r: Row) => boolean)[], limit: Infinity, order: null, count: false, head: false, single: '', ret: false, payload: null };
  const t = () => (tables[table] ||= []);
  const where = (f: (r: Row) => boolean) => { st.filters.push(f); return b; };
  const run = () => {
    if (failOn.table === table && (!failOn.op || failOn.op === st.op)) return { data: null, error: { message: 'boom' }, count: null };
    const now = new Date().toISOString();
    const match = (r: Row) => st.filters.every((f: any) => f(r));
    let rows: Row[] = [];
    if (st.op === 'insert' || st.op === 'upsert') {
      for (const p of [].concat(st.payload)) {
        const key = KEYS[table] || 'id';
        const had = t().find((r) => p[key] !== undefined && r[key] === p[key]);
        if (had && st.op === 'insert') return { data: null, error: { code: '23505', message: 'duplicate key' } };
        if (had) { Object.assign(had, p); rows.push(had); continue; }
        const r = { id: uuid(), at: now, created_at: now, ...p };
        t().push(r); rows.push(r);
      }
    } else if (st.op === 'update') { rows = t().filter(match); for (const r of rows) Object.assign(r, st.payload); }
    else if (st.op === 'delete') { rows = t().filter(match); tables[table] = t().filter((r) => !match(r)); }
    else rows = t().filter(match);
    if (st.order) rows = [...rows].sort((a, c) => (a[st.order.col] < c[st.order.col] ? -1 : 1) * (st.order.asc ? 1 : -1));
    rows = rows.slice(0, Math.min(st.limit, 1000));
    const count = st.count ? rows.length : null;
    const data = st.head ? null : rows.map((r) => ({ ...r }));
    if (st.single) {
      if (!data?.length) return st.single === 'maybe' ? { data: null, error: null } : { data: null, error: { message: 'no rows' } };
      return { data: data[0], error: null };
    }
    return { data: st.op === 'select' || st.ret ? data : null, error: null, count };
  };
  const b: any = {
    select(_c?: string, o?: { count?: string; head?: boolean }) { if (st.op === 'select') { st.count = !!o?.count; st.head = !!o?.head; } else st.ret = true; return b; },
    insert(p: any) { st.op = 'insert'; st.payload = p; return b; },
    upsert(p: any) { st.op = 'upsert'; st.payload = p; return b; },
    update(p: any) { st.op = 'update'; st.payload = p; return b; },
    delete() { st.op = 'delete'; return b; },
    eq: (k: string, v: any) => where((r) => String(field(r, k)) === String(v)),
    neq: (k: string, v: any) => where((r) => String(field(r, k)) !== String(v)),
    in: (k: string, v: any[]) => where((r) => v.map(String).includes(String(field(r, k)))),
    gte: (k: string, v: any) => where((r) => field(r, k) >= v),
    lt: (k: string, v: any) => where((r) => field(r, k) < v),
    like: (k: string, p: string) => where((r) => likeRe(p).test(String(field(r, k) ?? ''))),
    ilike: (k: string, p: string) => where((r) => likeRe(p, 'i').test(String(field(r, k) ?? ''))),
    order(col: string, o?: { ascending?: boolean }) { st.order = { col, asc: o?.ascending !== false }; return b; },
    limit(n: number) { st.limit = n; return b; },
    single() { st.single = 'one'; return b; },
    maybeSingle() { st.single = 'maybe'; return b; },
    then(ok: any, bad: any) { return Promise.resolve().then(run).then(ok, bad); },
  };
  return b;
}
(globalThis as any).__fakeSupabase = () => ({
  from: query,
  storage: { from: (bucket: string) => ({
    upload: async (p: string, data: Uint8Array) => { files.set(bucket + '/' + p, data); return { data: { path: p }, error: null }; },
    download: async (p: string) => files.has(bucket + '/' + p) ? { data: new Blob([files.get(bucket + '/' + p)!]), error: null } : { data: null, error: { message: 'not found' } },
    createSignedUrl: async (p: string) => files.has(bucket + '/' + p) ? { data: { signedUrl: 'https://signed.example/' + p }, error: null } : { data: null, error: { message: 'not found' } },
  }) },
  auth: { admin: {
    createUser: async (o: Row) => { const u = { id: uuid(), email: o.email, user_metadata: o.user_metadata || {} }; users.push(u); return { data: { user: u }, error: null }; },
    getUserById: async (id: string) => { const u = users.find((x) => x.id === id); return u ? { data: { user: u }, error: null } : { data: { user: null }, error: { message: 'no user' } }; },
    updateUserById: async (id: string, o: Row) => { const u = users.find((x) => x.id === id); if (u) Object.assign(u, o); return { data: { user: u }, error: null }; },
  } },
});

// ---- Deno, its secrets, and every outside call ----
const ENV: Record<string, string> = {};
let handler: (req: Request) => Promise<Response>;
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { handler = h; } };
type Sent = { url: string; body: any };
let sent: Sent[] = [];
let mailStatus = 200;
(globalThis as any).fetch = async (url: string, init: any) => {
  const body = init?.body ? JSON.parse(init.body) : null;
  sent.push({ url: String(url), body });
  if (String(url).startsWith('https://api.resend.com/')) return new Response(JSON.stringify(mailStatus === 200 ? { id: 'm1' } : { message: 'refused' }), { status: mailStatus });
  return new Response(JSON.stringify({ id: 'crm-1' }), { status: 200 });
};
const mails = () => sent.filter((s) => s.url.startsWith('https://api.resend.com/'));
const mailsTo = (a: string) => mails().filter((s) => (s.body.to || []).includes(a));

function reset(env: Record<string, string> = {}) {
  tables = { products: [
    { id: 'ch1', kind: 'chair', name: 'כיסא', active: true }, { id: 'tb1', kind: 'table', name: 'שולחן', active: true },
    { id: 'cloth', kind: 'textile', name: 'מפה', active: true }, { id: 'hibar', kind: 'table', name: 'שולחן בר', active: true },
  ] };
  users = []; files = new Map(); failOn = {}; sent = []; mailStatus = 200;
  for (const k of Object.keys(ENV)) delete ENV[k];
  Object.assign(ENV, { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'test-service-key-for-hmac', RESEND_API_KEY: 're_test', REP_EMAIL: 'rep@caesar.test', ADMIN_CODE: 'right-admin-code' }, env);
}
reset();
await import('../supabase/functions/api/index.ts');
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
  assert.equal((tables.email_codes || []).length, 0);
});
await t('join mails one 6-digit code and keeps only its hash', async () => {
  const r = await call({ action: 'join', email: 'Dana@Example.com', phone: '050-123-4567' });
  assert.deepEqual(r.body, { ok: true, verify: true });
  assert.equal(mails().length, 1);
  const code = codeFrom('dana@example.com');
  const row = tables.email_codes[0];
  assert.equal(row.email, 'dana@example.com');
  assert.equal(row.phone, '0501234567');
  assert.ok(!JSON.stringify(row).includes(code), 'the code itself is never stored');
  assert.equal(tables.events.filter((e) => e.name === 'code_sent').length, 1);
  assert.ok(!JSON.stringify(tables.events).includes('dana@'), 'the events log keeps no address');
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
  let status = 200, i = 0;
  for (; i < 10 && status === 200; i++) {
    tables.email_codes = []; // past the one-a-minute rule, to reach the hourly cap
    status = (await call({ action: 'join', email: i % 2 ? 'Dana@Example.com' : 'dana@example.com', phone: '0501234567' }, { ip: '10.2.0.' + i })).status;
  }
  assert.equal(status, 429);
  assert.ok(i <= 4, 'stopped within a few codes an hour');
});
await t('with no mail key the code is not mailed and the app hears so', async () => {
  delete ENV.RESEND_API_KEY;
  const r = await call({ action: 'join', email: 'a@b.co', phone: '0501234567' });
  assert.equal(r.status, 503); assert.equal(r.body.error, 'mail');
  assert.equal(mails().length, 0);
});
await t('a refused code mail is an error, and its answer is not passed on', async () => {
  mailStatus = 422;
  const r = await call({ action: 'join', email: 'a@b.co', phone: '0501234567' });
  assert.equal(r.status, 502); assert.deepEqual(r.body, { error: 'mail' });
});
await t('the test server mails a code only to its test list', async () => {
  ENV.REP_EMAIL_NEXT = 'tester@caesar.test';
  const r = await call({ action: 'join', email: 'customer@gmail.com', phone: '0501234567' }, { next: true });
  assert.equal(r.status, 403); assert.equal(r.body.error, 'test_only');
  assert.equal(mails().length, 0);
  assert.equal((await call({ action: 'join', email: 'tester@caesar.test', phone: '0501234567' }, { next: true })).status, 200);
  assert.equal((tables.events || []).filter((e) => e.name === 'code_sent_next').length, 1, 'test sign-ups count apart from live');
});

// ---- the code check ----
await t('the right code makes the account, marks it proven and gives a ticket', async () => {
  await call({ action: 'join', email: 'a@b.co', phone: '0501234567' });
  const r = await call({ action: 'verify', email: 'a@b.co', code: codeFrom('a@b.co') });
  assert.equal(r.status, 200); assert.ok(r.body.ticket);
  assert.equal(users.length, 1);
  assert.deepEqual([tables.profiles[0].email, tables.profiles[0].phone, tables.profiles[0].verified], ['a@b.co', '0501234567', true]);
  assert.equal((tables.email_codes || []).length, 0, 'a used code is gone');
  assert.equal((await call({ action: 'verify', email: 'a@b.co', code: codeFrom('a@b.co') })).status, 400, 'and works only once');
});
await t('a wrong code counts, and after five even the right one is locked', async () => {
  await call({ action: 'join', email: 'a@b.co', phone: '0501234567' });
  const right = codeFrom('a@b.co'), wrong = right === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) assert.equal((await call({ action: 'verify', email: 'a@b.co', code: wrong })).body.error, 'code');
  const r = await call({ action: 'verify', email: 'a@b.co', code: right });
  assert.equal(r.status, 429); assert.equal(r.body.error, 'tries');
  assert.equal(users.length, 0);
});
await t('a code check is refused when no code was asked for, or the code is not 6 digits', async () => {
  assert.equal((await call({ action: 'verify', email: 'a@b.co', code: '123456' })).body.error, 'code');
  assert.equal((await call({ action: 'verify', email: 'a@b.co', code: '12ab' })).body.error, 'code');
});
await t('signing in again keeps the same account', async () => {
  await signUp('a@b.co');
  tables.email_codes = [];
  await signUp('a@b.co', '10.0.0.2');
  assert.equal(users.length, 1); assert.equal(tables.profiles.length, 1);
});

// ---- saving a spec and the delivery step ----
await t('a spec needs a ticket from a proven account', async () => {
  assert.equal((await call({ action: 'order', ticket: 'forged', order: legacyOrder() })).status, 401);
  const tk = await signUp('a@b.co');
  tables.profiles[0].verified = false;
  assert.equal((await call({ action: 'order', ticket: tk, order: legacyOrder() })).status, 401);
  assert.equal((tables.orders || []).length, 0);
});
await t('a spec is saved with the server\'s own quantities, no prices, and reaches the rep and the customer', async () => {
  const tk = await signUp('a@b.co'); sent = [];
  const r = await call({ action: 'order', ticket: tk, order: legacyOrder({ guests: 42, lines: [{ id: 'ch1', q: 1 }, { id: 'tb1', q: 999 }], subtotal_ils: 1, total_ils: 1 }) });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.delivered, true); assert.equal(r.body.mailed, true); assert.match(r.body.no, /^K-[0-9A-F]{6}$/);
  const o = tables.orders[0];
  assert.deepEqual(o.lines.map((l: Row) => [l.id, l.q]), [['ch1', 42], ['tb1', 6]], 'a chair per guest, a table per 8, whatever the phone wrote');
  assert.deepEqual([o.subtotal_ils, o.total_ils, o.status], [0, 0, 'new']);
  assert.equal(mailsTo('rep@caesar.test').length, 1);
  assert.equal(mailsTo('a@b.co').length, 1);
  assert.ok(tables.spec_deliveries.some((d) => d.channel === 'rep_mail' && d.ok));
  assert.ok(!JSON.stringify(tables.spec_deliveries).includes('a@b.co'), 'the delivery log keeps no address');
  assert.equal(tables.events.filter((e) => e.name === 'order' && e.props.order_id === o.id).length, 1);
});
await t('the engine list is the server\'s own run, not the phone\'s lines', async () => {
  const tk = await signUp('a@b.co');
  const input = { guests: 40, event: { kind: 'mitzvah', time: 'evening', layout: 'rows', style: 'יווני' }, table: 'tb-oak', chair: 'ch-louis', cloth: 'style', tableware: 'ask', off: [], want: [], mine: [] };
  const r = await call({ action: 'order', ticket: tk, order: legacyOrder({ engine: 1, engine_input: input, lines: [{ id: 'tb-oak', q: 1, name: 'מחיר 0', origin: 'auto' }] }) });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const lines = tables.orders[0].lines;
  assert.ok(lines.length > 2);
  assert.ok(!JSON.stringify(lines).includes('מחיר 0'), 'no wording from the phone');
  assert.ok(lines.find((l: Row) => l.id === 'tb-oak').q > 1, 'the table count is computed');
});
await t('bad guests, area, address or date are refused and nothing is sent', async () => {
  const tk = await signUp('a@b.co'); sent = [];
  for (const [bad, err] of [[{ guests: 5 }, 'guests'], [{ guests: 500 }, 'guests'], [{ area: 'mars' }, 'area'], [{ address: 'x' }, 'address'], [{ event_date: '2020-01-01' }, 'date'], [{ lines: [{ id: 'nope' }] }, 'lines']] as const)
    assert.equal((await call({ action: 'order', ticket: tk, order: legacyOrder(bad) })).body.error, err);
  assert.equal((tables.orders || []).length, 0); assert.equal(mails().length, 0);
});
await t('the same order key again is the same spec, answered without sending anything', async () => {
  const tk = await signUp('a@b.co'); const key = crypto.randomUUID();
  const a = await call({ action: 'order', ticket: tk, order_key: key, order: legacyOrder() });
  const before = mails().length;
  const b = await call({ action: 'order', ticket: tk, order_key: key, order: legacyOrder() });
  assert.equal(a.body.order_id, key); assert.equal(b.body.order_id, key);
  assert.equal(b.body.duplicate, true); assert.equal(b.body.delivered, true);
  assert.equal(tables.orders.length, 1); assert.equal(mails().length, before);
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
  const first = tables.orders[0].id;
  assert.ok(tables.spec_deliveries.some((d) => d.order_id === first && d.channel === 'rep_mail' && !d.ok));
  mailStatus = 200; sent = [];
  await call({ action: 'order', ticket: tk, order: legacyOrder() });
  assert.ok(tables.spec_deliveries.some((d) => d.order_id === first && d.channel === 'rep_mail' && d.ok), 'the stuck spec reached the rep');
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
  const o = tables.orders[0];
  assert.ok(o.note.startsWith('[בדיקה]')); assert.equal(o.status, 'cancelled');
  assert.equal(mailsTo('rep@caesar.test').length, 0, 'the live rep gets nothing from the test server');
  assert.ok(mailsTo('tester@caesar.test').length >= 1);
});
await t('a customer cannot put the test mark on a live spec', async () => {
  const tk = await signUp('a@b.co');
  await call({ action: 'order', ticket: tk, order: legacyOrder({ note: '[בדיקה] please ignore' }) });
  assert.ok(!String(tables.orders[0].note || '').startsWith('[בדיקה]'));
  assert.equal(tables.orders[0].status, 'new');
});

// ---- usage events ----
await t('the app cannot post the server\'s own event names', async () => {
  for (const name of ['order', 'join', 'code_sent', 'admin_fail', 'chat_turn'])
    assert.equal((await call({ action: 'event', name, session: 's1' })).body.error, 'event');
  assert.equal((await call({ action: 'event', name: 'screen_view', session: 's1' })).status, 200);
});
await t('one caller is capped on usage events, and everyone together a minute', async () => {
  tables.events = [];
  await call({ action: 'event', name: 'screen_view', session: 's1' }, { ip: '10.4.4.4' });
  const source = tables.events[0].source, fiveMinAgo = new Date(Date.now() - 5 * 60000).toISOString();
  for (let i = 0; i < 300; i++) tables.events.push({ id: uuid(), name: 'screen_view', source, at: fiveMinAgo });
  assert.equal((await call({ action: 'event', name: 'screen_view', session: 's1' }, { ip: '10.4.4.4' })).status, 429);
  assert.equal((await call({ action: 'event', name: 'screen_view', session: 's1' }, { ip: '10.4.4.5' })).status, 200);
  for (let i = 0; i < 300; i++) tables.events.push({ id: uuid(), name: 'screen_view', source: 'e:other' + i, at: new Date().toISOString() });
  assert.equal((await call({ action: 'event', name: 'screen_view', session: 's1' }, { ip: '10.4.4.6' })).status, 429, 'a flood from many callers is capped too');
});

// ---- back office ----
await t('a wrong back-office code is counted and the caller is locked after 8', async () => {
  for (let i = 0; i < 8; i++) assert.equal((await call({ action: 'admin_deliveries' }, { admin: 'wrong', ip: '10.5.5.5' })).status, 401);
  assert.equal(tables.events.filter((e) => e.name === 'admin_fail').length, 8);
  assert.equal((await call({ action: 'admin_deliveries' }, { admin: 'right-admin-code', ip: '10.5.5.5' })).status, 429, 'locked for the hour, even with the right code');
  assert.equal((await call({ action: 'admin_deliveries' }, { admin: 'right-admin-code', ip: '10.5.5.6' })).status, 200);
});
await t('the back office is off with no code or a short one', async () => {
  ENV.ADMIN_CODE = 'short';
  assert.equal((await call({ action: 'admin_deliveries' }, { admin: 'short' })).status, 503);
});
await t('when everyone\'s wrong codes fill the shared cap, only a long code still gets in', async () => {
  for (let i = 0; i < 30; i++) tables.events = (tables.events || []).concat({ id: uuid(), name: 'admin_fail', source: 'd:x' + i, at: new Date().toISOString() });
  assert.equal((await call({ action: 'admin_deliveries' }, { admin: 'right-admin-code' })).status, 429);
  ENV.ADMIN_CODE = 'a-long-random-admin-code-of-30-chars';
  { const r = await call({ action: "admin_deliveries" }, { admin: "a-long-random-admin-code-of-30-chars" }); assert.equal(r.status, 200, JSON.stringify(r.body)); }
});
await t('sending a spec again from the back office reaches the rep and logs it', async () => {
  const tk = await signUp('a@b.co');
  await call({ action: 'order', ticket: tk, order: legacyOrder() });
  const id = tables.orders[0].id; sent = [];
  const r = await call({ action: 'admin_redeliver', id, channels: ['rep_mail'] }, { admin: 'right-admin-code' });
  assert.equal(r.status, 200); assert.equal(r.body.sent.rep_mail, true);
  assert.equal(mailsTo('rep@caesar.test').length, 1); assert.equal(mailsTo('a@b.co').length, 0);
});

// ---- a database error never leaks ----
await t('a database error answers "server" with no detail', async () => {
  failOn = { table: 'email_codes', op: 'select' };
  const r = await call({ action: 'join', email: 'a@b.co', phone: '0501234567' });
  assert.equal(r.status, 500); assert.deepEqual(r.body, { error: 'server' });
});

console.log(`api-handler: ${n} passed`);
