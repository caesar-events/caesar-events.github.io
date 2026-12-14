// Run: node --experimental-strip-types tests/fn-errors.test.mts
// The functions' own failures are kept (docs/monitoring.md, part 1b): health.ts fnError writes an "fn_error" usage
// event (or "fn_error_next" from a -next copy) with the function, the place and the error's first words, blanked of
// emails, long numbers and addresses; at most 20 a minute; it never throws. The back office's health_report groups them
// and the monitor fails past MONITOR_MAX_FN_ERRORS. Errors are forced here on the fake database.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { db, resetDb, nextId } from '../tools/fake-supabase.mts';

const ENV: Record<string, string> = { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'svc', GEMINI_API_KEY: 'g', RESEND_API_KEY: 'r', REP_EMAIL: 'rep@example.com', ADMIN_CODE: 'admin-code-1234-abcd' };
const handlers: Record<string, (req: Request) => Promise<Response>> = {};
let loading = '';
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { handlers[loading] = h; } };
(globalThis as any).fetch = async (u: string) => { throw new Error('no outside call in this test: ' + u); };
resetDb({ events: [], orders: [], spec_deliveries: [], profiles: [] });
for (const f of ['api', 'admin']) { loading = f; await import(`../supabase/functions/${f}/index.ts`); }
const { fnError, cleanErr } = await import('../supabase/functions/api/health.ts');
const quiet = console.error; console.error = () => {}; // the functions also log; keep the test output short
const fnRows = (name = 'fn_error') => db.tables.events.filter((e: any) => e.name === name);

// 1. what is kept: no email, long number or address
assert.equal(cleanErr(new Error('send to dana@example.com failed for 0541234567 at https://api.resend.com/emails')), 'send to @ failed for # at /emails');
assert.equal(cleanErr('x'.repeat(400)).length, 160, 'first 160 characters only');
// a signed storage link loses its token (only the path stays), and a sign-in token or key=value never reaches a log line
assert.equal(cleanErr('fetch https://abc.supabase.co/storage/v1/object/sign/viz/a.jpg?token=eyJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJ2aXoifQ.sig123 failed'), 'fetch /storage/v1/object/sign/viz/a.jpg failed');
assert.equal(cleanErr('bad Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4eXoifQ.abc_def'), 'bad Bearer ~');
assert.equal(cleanErr('rejected apikey=sk_live_abcdef&x=1 and code=Zz9-q'), 'rejected apikey=~&x=1 and code=~');
assert.equal(cleanErr('see http://example.com#frag-secret now'), 'see now');
assert.equal(cleanErr(undefined), '');

// 2. a forced crash in the api and in the back office lands as one row each, named by the function
const boom = (t: string) => Object.defineProperty(db.tables, t, { configurable: true, get() { throw new Error('forced failure for ' + 'noam@example.com'); } });
boom('orders');
{
  const r = await handlers.admin(new Request('https://fake.supabase.co/functions/v1/admin', { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-code': ENV.ADMIN_CODE, 'cf-connecting-ip': '10.1.0.1' }, body: '{"action":"orders"}' }));
  assert.equal(r.status, 500, 'the back office still answers "server"');
  const row = fnRows().at(-1);
  assert.ok(row, 'admin crash written');
  assert.deepEqual(row.props, { fn: 'admin', w: 'admin', m: 'forced failure for @' }, 'function, place, blanked message');
  assert.equal(row.source, 'fn'); assert.equal(row.session, '-');
}
{
  const before = fnRows('fn_error_next').length;
  const r = await handlers.admin(new Request('https://fake.supabase.co/functions/v1/admin-next', { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-code': ENV.ADMIN_CODE, 'cf-connecting-ip': '10.1.0.2' }, body: '{"action":"orders"}' }));
  assert.equal(r.status, 500);
  assert.equal(fnRows('fn_error_next').length, before + 1, 'a -next copy writes fn_error_next, so tests never count as live');
}
delete (db.tables as any).orders; db.tables.orders = [];

// 3. the app can't post one through "event" (it would fake or hide a server failure)
for (const name of ['fn_error', 'fn_error_next']) {
  const r = await handlers.api(new Request('https://fake.supabase.co/functions/v1/api', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '10.1.0.3' }, body: JSON.stringify({ action: 'event', name, session: 's1', props: {} }) }));
  assert.equal(r.status, 400, name + ' is a server-only name');
}

// 4. never more than 20 a minute from one copy, and never a throw
{
  const sink: any[] = [];
  const store = { from: () => ({ insert: async (row: any) => { sink.push(row); return { error: null }; } }) };
  for (let i = 0; i < 40; i++) await fnError('/functions/v1/visualize', store, 'store', 'e' + i);
  assert.ok(sink.length <= 20, 'capped at 20 a minute, wrote ' + sink.length);
  await fnError('/x', { from: () => { throw new Error('db down'); } } as any, 'w', 'e'); // no throw
  await fnError('/x', { from: () => ({ insert: async () => ({ error: { message: 'denied' } }) }) } as any, 'w', 'e'); // no throw
}
// 4b. an overloaded or slow model is marked busy; a real failure is not
{
  const { BUSY } = await import('../supabase/functions/api/health.ts');
  for (const m of ['provider 429', 'provider 503', 'provider 504', 'The model is overloaded', 'RESOURCE_EXHAUSTED', 'UNAVAILABLE', 'TimeoutError: The operation was aborted due to timeout', 'request timed out'])
    assert.ok(BUSY.test(m), 'busy: ' + m);
  for (const m of ['provider 400', 'provider 500', 'boom', 'store failed', 'row-level security', 'forced failure for @', 'order 4290'])
    assert.ok(!BUSY.test(m), 'not busy: ' + m);
}


// 5. health_report groups them, real and test copy apart
resetDb({ events: [], orders: [], spec_deliveries: [], profiles: [] });
const ago = (m: number) => new Date(Date.now() - m * 60e3).toISOString();
const ev = (name: string, props: object, m: number) => db.tables.events.push({ id: nextId('events'), session: '-', name, source: 'fn', props, at: ago(m) });
for (let i = 0; i < 3; i++) ev('fn_error', { fn: 'visualize', w: 'store', m: 'boom' }, 5 + i);
ev('fn_error', { fn: 'advise', w: 'ask gemini', m: 'provider 503' }, 3);
ev('fn_error', { fn: 'api', w: 'api', m: 'old' }, 60 * 30);
ev('fn_error_next', { fn: 'api-next', w: 'api', m: 'test' }, 2);
for (let i = 0; i < 9; i++) ev('fn_error', { fn: 'visualize', w: 'visualize', m: 'provider 503', busy: true }, 4);
const report = async (fn: string) => (await handlers.admin(new Request('https://fake.supabase.co/functions/v1/' + fn, { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-code': ENV.ADMIN_CODE, 'cf-connecting-ip': '10.1.0.9' }, body: '{"action":"health_report"}' }))).json();
{
  const r = await report('admin');
  assert.equal(r.server_errors.count, 4, 'the last day, real copies only, busy ones apart');
  assert.equal(r.server_errors.busy, 9, 'a slow image model is counted apart');
  assert.ok(r.server_errors.top.some((x: any) => x.busy && x.n === 9 && x.fn === 'visualize'), 'and listed, marked busy');
  assert.deepEqual(r.server_errors.top[1], { ...r.server_errors.top[1], fn: 'visualize', w: 'store', m: 'boom', n: 3 }, 'grouped, most first');
  const t = await report('admin-next');
  assert.equal(t.server_errors.count, 1); assert.equal(t.server_errors.top[0].fn, 'api-next');
}

// 6. every function with a paid or stored step reports its failures, and the monitor counts them
const src = (f: string) => readFileSync(new URL(`../supabase/functions/${f}/index.ts`, import.meta.url), 'utf8');
for (const f of ['api', 'admin', 'advise', 'visualize', 'pano']) assert.ok(/fnError\(/.test(src(f)), f + ' calls fnError');
assert.ok(/fnError\(req, db, "store"/.test(src('visualize')), 'a picture that was not stored is reported');
const mon = readFileSync(new URL('../tools/monitor.mjs', import.meta.url), 'utf8');
assert.ok(mon.includes('MONITOR_MAX_FN_ERRORS') && mon.includes('server_errors'), 'the monitor fails on server errors too');
console.error = quiet;
console.log('fn errors: blanked, capped, forced crashes kept, grouped in health_report');
