// Run: node --experimental-strip-types tests/health.test.mts
// The launch-day monitor's server side (docs/monitoring.md): every function answers GET ?health=1 with whether the
// database answers and which settings are set (never a value), 503 when it can't work; the back office's health_report
// counts the screens' reported errors, failed deliveries and specs, with the test copy and the real one kept apart.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { db, resetDb, nextId, uuid } from '../tools/fake-supabase.mts';

const FNS = ['api', 'advise', 'visualize', 'pano', 'admin'];
// 1. one health.ts, copied into every function folder (each folder is deployed alone)
const copy = (f: string) => readFileSync(new URL(`../supabase/functions/${f}/health.ts`, import.meta.url), 'utf8');
for (const f of FNS) assert.equal(copy(f), copy('api'), f + '/health.ts is the same as api/health.ts');

const SECRET = { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'svc-key-must-not-show', GEMINI_API_KEY: 'gemini-key-must-not-show',
  RESEND_API_KEY: 'resend-key-must-not-show', REP_EMAIL: 'rep@example.com', REP_EMAIL_NEXT: 'rep-next@example.com', ADMIN_CODE: 'admin-code-must-not-show-1234' };
const ENV: Record<string, string> = { ...SECRET };
const handlers: Record<string, (req: Request) => Promise<Response>> = {};
let loading = '';
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { handlers[loading] = h; } };
(globalThis as any).fetch = async (u: string) => { throw new Error('a health check calls nothing outside: ' + u); };
db.serial.events = 0;
resetDb({ events: [], orders: [], spec_deliveries: [], profiles: [] });
for (const f of FNS) { loading = f; await import(`../supabase/functions/${f}/index.ts`); assert.ok(handlers[f], f + ' registered its handler'); }

const get = async (f: string, name = f) => {
  const r = await handlers[f](new Request(`https://fake.supabase.co/functions/v1/${name}?health=1`));
  const raw = await r.text();
  return { status: r.status, raw, body: JSON.parse(raw) };
};
const NEED: Record<string, string> = { api: 'RESEND_API_KEY', advise: 'GEMINI_API_KEY', visualize: 'GEMINI_API_KEY', pano: 'GEMINI_API_KEY', admin: 'ADMIN_CODE' };

// 2. all set: 200, ok, the function's own name, and no value of any secret in the answer
for (const f of FNS) {
  const h = await get(f, f + '-next');
  assert.equal(h.status, 200, f + ': healthy ' + h.raw); assert.equal(h.body.ok, true); assert.equal(h.body.db, true); assert.equal(h.body.fn, f + '-next');
  assert.deepEqual(h.body.missing, []);
  for (const v of Object.values(SECRET)) assert.ok(!h.raw.includes(v), f + ': the answer shows no secret value');
  for (const v of Object.values(h.body.keys)) assert.equal(typeof v, 'boolean', f + ': settings are yes or no');
}
// 3. a missing setting: 503 and named
for (const f of FNS) {
  const was = ENV[NEED[f]]; delete ENV[NEED[f]];
  const h = await get(f);
  assert.equal(h.status, 503, f + ': unhealthy without ' + NEED[f]); assert.equal(h.body.ok, false); assert.ok(h.body.missing.length >= 1);
  ENV[NEED[f]] = was;
}
// the live api today has no rep address: the check says so
{ const was = ENV.REP_EMAIL; delete ENV.REP_EMAIL; const h = await get('api'); assert.equal(h.status, 503); assert.deepEqual(h.body.missing, ['rep']); assert.equal((await get('api', 'api-next')).status, 200, 'the test copy has its own rep'); ENV.REP_EMAIL = was; }
// 4. the database not answering: 503, db false
db.failOn = { table: 'events', op: 'select' };
for (const f of FNS) { const h = await get(f); assert.equal(h.status, 503, f + ': database down'); assert.equal(h.body.db, false); }
db.failOn = {};
// 5. a plain GET still answers as before (the app reads it)
{ const r = await handlers.advise(new Request('https://fake.supabase.co/functions/v1/advise')); assert.equal((await r.json()).enabled, true); }

// 6. health_report on the back office
const ago = (min: number) => new Date(Date.now() - min * 60e3).toISOString();
const ev = (name: string, props: object, min: number) => db.tables.events.push({ id: nextId('events'), session: 's', name, source: 'e:x', props, at: ago(min) });
const realO = uuid(), testO = uuid(), oldO = uuid();
resetDb({
  events: [], profiles: [],
  orders: [{ id: realO, note: 'עם במה', created_at: ago(30) }, { id: testO, note: '[בדיקה] ניסיון', created_at: ago(20) }, { id: oldO, note: null, created_at: ago(60 * 30) }],
  spec_deliveries: [
    { id: 1, order_id: realO, channel: 'rep_mail', ok: false, at: ago(29) }, { id: 2, order_id: realO, channel: 'customer_mail', ok: true, at: ago(29) },
    { id: 3, order_id: testO, channel: 'crm', ok: false, at: ago(19) }, { id: 4, order_id: oldO, channel: 'rep_mail', ok: false, at: ago(60 * 30) },
  ],
});
for (let i = 0; i < 3; i++) ev('client_error', { k: 'server', m: 'advise 502', w: 'chat', s: 'guests' }, 10 + i);
ev('client_error', { k: 'js', m: 'x is not defined', w: '/index.html:12', s: 'home' }, 5);
ev('client_error', { k: 'js', m: 'old', w: '', s: '' }, 60 * 30);
ev('client_error_next', { k: 'timeout', m: 'visualize-next', w: '', s: 'result' }, 3);
const report = async (fn: string, body: object = {}) => {
  const r = await handlers.admin(new Request('https://fake.supabase.co/functions/v1/' + fn, { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-code': SECRET.ADMIN_CODE, 'cf-connecting-ip': '10.0.0.9' }, body: JSON.stringify({ action: 'health_report', ...body }) }));
  return { status: r.status, body: await r.json() };
};
{
  const r = await report('admin');
  assert.equal(r.status, 200); assert.equal(r.body.test, false); assert.equal(r.body.hours, 24);
  assert.equal(r.body.client_errors.count, 4, 'the last 24 hours, real errors only');
  assert.deepEqual(r.body.client_errors.top[0], { ...r.body.client_errors.top[0], k: 'server', m: 'advise 502', n: 3 }, 'grouped, most first');
  assert.deepEqual(r.body.failed_deliveries, { count: 1, by_channel: { rep_mail: 1 } }, 'a real spec that did not reach the rep');
  assert.equal(r.body.specs, 1); assert.equal(r.body.last_spec_at, db.tables.orders.find((o) => o.id === realO).created_at);
}
{
  const r = await report('admin-next');
  assert.equal(r.status, 200, 'the test copy may read it'); assert.equal(r.body.test, true);
  assert.equal(r.body.client_errors.count, 1); assert.equal(r.body.client_errors.top[0].k, 'timeout');
  assert.deepEqual(r.body.failed_deliveries, { count: 1, by_channel: { crm: 1 } }); assert.equal(r.body.specs, 1);
}
{ const r = await report('admin', { hours: 48 }); assert.equal(r.body.hours, 48); assert.equal(r.body.client_errors.count, 5); assert.equal(r.body.failed_deliveries.count, 2); }
{ const r = await report('admin', { hours: 9999 }); assert.equal(r.body.hours, 24, 'out of range falls back to a day'); }
{ // without the code: nothing
  const r = await handlers.admin(new Request('https://fake.supabase.co/functions/v1/admin', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '10.0.0.8' }, body: '{"action":"health_report"}' }));
  assert.equal(r.status, 401);
}
{ // abuse pass 13.12: per-caller caps count an IPv6 line by its /64, and a body is read only up to its limit
  const { callerNet, readBody } = await import('../supabase/functions/api/health.ts');
  assert.equal(callerNet('203.0.113.9'), '203.0.113.9');
  assert.equal(callerNet('2a02:6680:1100:5a1e:1::7'), '2a02:6680:1100:5a1e::/64');
  assert.equal(callerNet('2A02:6680:1100:5A1E:FFFF:1:2:3'), '2a02:6680:1100:5a1e::/64');
  assert.equal(callerNet('2a02:0db8:0000:0001::1'), '2a02:db8:0:1::/64', 'leading zeros and :: expand to the same network');
  assert.equal(callerNet('2a02:db8::1'), '2a02:db8:0:0::/64');
  assert.equal(callerNet('::ffff:198.51.100.4'), '198.51.100.4', 'an IPv4 address written as IPv6 is that IPv4 address');
  assert.equal(callerNet('[2a02:db8:1:2::9]'), '2a02:db8:1:2::/64');
  assert.equal(callerNet(''), 'unknown');
  assert.equal(callerNet('not:an:address'), 'not:an:address', 'anything else is kept as it came');
  const req = (body: BodyInit, h: Record<string, string> = {}) => new Request('https://x/', { method: 'POST', body, headers: h, duplex: 'half' } as any);
  assert.equal(await readBody(req('שלום'), 100), 'שלום');
  assert.equal(await readBody(req('x'.repeat(101)), 100), null);
  assert.equal(await readBody(req('{}', { 'content-length': '999999' }), 100), null, 'a declared length over the limit is refused at once');
  assert.equal(await readBody(new Request('https://x/'), 100), '');
}
{ // usage: the cost watch's 24-hour counts (tools/cost-watch.mjs), live and test apart
  db.tables.visualizations = [
    ...Array.from({ length: 4 }, (_, i) => ({ id: 100 + i, who: 'user:a', at: ago(30) })), { id: 110, who: 'returned:user:a', at: ago(30) },
    { id: 111, who: 'user:b', at: ago(30) }, { id: 112, who: 'user:c', at: ago(60 * 30) }, { id: 113, who: 'next:user:a', at: ago(5) },
  ];
  ev('chat_turn', {}, 5); ev('size', {}, 5); ev('advise', {}, 5); ev('chat_turn', {}, 60 * 30); ev('chat_turn_next', {}, 5);
  ev('code_sent', {}, 5); ev('code_sent', {}, 6); ev('join', {}, 5); ev('admin_fail', {}, 5); ev('code_sent_next', {}, 5);
  assert.equal(db.tables.events.filter((e) => e.name === 'admin_fail').length, 2, 'the call without the code above left one, plus this one');
  const live = (await report('admin')).body.usage, test = (await report('admin-next')).body.usage;
  assert.deepEqual(live, { pictures: 6, top_customer_pictures: 5, chat_calls: 3, codes_sent: 2, signups: 1, admin_fails: db.tables.events.filter((e) => e.name === 'admin_fail').length, all_events: live.all_events }, 'a given-back picture still counts toward its customer for the alert');
  assert.equal(live.all_events, db.tables.events.filter((e) => e.at >= ago(60 * 24)).length, 'every row of the day, test or live');
  assert.deepEqual({ ...test, all_events: 0 }, { pictures: 1, top_customer_pictures: 1, chat_calls: 1, codes_sent: 1, signups: 0, admin_fails: 0, all_events: 0 });
}
console.log('health checks: 5 functions, health_report real and test copy');

// capOf (caesar incident playbook, the pause switch): a secret can only lower a cap written in code, never raise it.
{
  const { capOf } = await import('../supabase/functions/api/health.ts');
  assert.equal(capOf(500, undefined), 500); assert.equal(capOf(500, null), 500); assert.equal(capOf(500, ''), 500);
  assert.equal(capOf(500, '0'), 0, '0 pauses'); assert.equal(capOf(500, '120'), 120); assert.equal(capOf(500, ' 120 '), 120);
  for (const v of ['501', '100000', '999999999', '1e9', '-1', '12.5', 'abc', '0x10', '1000000000']) assert.equal(capOf(500, v), 500, 'never above the code cap: ' + v);
  console.log('capOf: lower-only caps');
}
