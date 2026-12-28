// Run: node --experimental-strip-types --no-warnings tests/event-id.test.mts
// Release 10 (spec): the page sends its event's id (ev) beside each order, the order event keeps it, and the rep's mail
// says by itself whether a second spec from the same customer is an update to the same event or another event.
// The real api runs in memory (tools/fake-supabase.mts); mail is caught here, nothing is sent.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { db, resetDb } from '../tools/fake-supabase.mts';
const ENV: Record<string, string> = { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'event-id-service-key-for-hmac',
  RESEND_API_KEY: 're_test', REP_EMAIL: 'rep@caesar.test', MAIL_FROM: 'Caesar Events <studio@caesar.test>', ADMIN_CODE: 'an-event-id-admin-code-long-enough' };
let api: (req: Request) => Promise<Response>;
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { api = h; } };
const mails: { to: string[]; subject: string; text: string }[] = [];
globalThis.fetch = (async (url: any, init: any = {}) => {
  if (String(url).startsWith('https://api.resend.com/')) { const b = JSON.parse(String(init.body || '{}')); mails.push({ to: [].concat(b.to || []), subject: String(b.subject || ''), text: String(b.text || '') }); return new Response('{"id":"m"}', { status: 200 }); }
  return new Response('{}', { status: 200 });
}) as typeof fetch;
console.error = () => {}; const log = console.log; console.log = () => {};
const catalog = JSON.parse(readFileSync(new URL('../engine/catalog.json', import.meta.url), 'utf8'));
const items = Array.isArray(catalog.items) ? catalog.items : Object.values(catalog.items);
resetDb({ products: items.map((p: any) => ({ id: p.id, kind: String(p.group || '').replace(/s$/, ''), name: p.name, active: true })), orders: [], profiles: [], email_codes: [], events: [], spec_deliveries: [], order_followups: [], spec_resends: [] });
db.keys = { email_codes: 'email', profiles: 'id', order_followups: 'order_id', spec_resends: 'order_id' };
const { evIdOf } = await import('../supabase/functions/api/index.ts');
const base = JSON.parse(readFileSync(new URL('../tools/e2e/event-id-order.json', import.meta.url), 'utf8'));
const post = async (body: unknown) => { const r = await api(new Request('https://fake.supabase.co/functions/v1/api', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '10.9.9.40' }, body: JSON.stringify(body) })); return { status: r.status, body: await r.json().catch(() => ({})) }; };
const email = 'event-id@example.com';
await post({ action: 'join', email, phone: '0500000000', session: 'evid' });
const code = mails.filter((m) => m.to.includes(email)).at(-1)?.text.match(/\b\d{6}\b/)?.[0];
const ticket = (await post({ action: 'verify', email, code, session: 'evid' })).body.ticket;
assert.ok(ticket, 'signed in');
const A = '11111111-2222-4333-8444-555555555555', B = '66666666-7777-4888-8999-aaaaaaaaaaaa';
const send = async (ev: string | undefined, key: string, change: Record<string, unknown> = {}) => {
  const n = mails.length; const r = await post({ action: 'order', session: 'evid', ticket, order_key: key, ...(ev ? { ev } : {}), order: { ...base, ...change } });
  assert.equal(r.status, 200, JSON.stringify(r.body)); return mails.slice(n).find((m) => m.to.includes(ENV.REP_EMAIL))!;
};
let n = 0; const t = (name: string, f: () => unknown) => { f(); n++; };
const first = await send(A, 'k-a1');
const other = await send(B, 'k-b1');            // same content, same day, another event on the page
const upd = await send(A, 'k-a2', { guests: 24 }); // event A again, the customer changed the count
const old = await send(undefined, 'k-x1');      // an order with no id (a page from before release 10)
const evs = (db.tables.events as any[]).filter((e) => e.name === 'order');
t('the order event keeps the event id, and only a uuid', () => {
  assert.deepEqual(evs.map((e) => e.props.ev), [A, B, A, undefined]);
  assert.equal(evIdOf('not-a-uuid'), ''); assert.equal(evIdOf(A.toUpperCase()), A); assert.equal(evIdOf(42), '');
});
t('the first spec is plain', () => { assert.ok(!/לקוח חוזר|עדכון|לאותו תאריך/.test(first.subject), first.subject); });
t('another event on the same day says so, and is not called an update', () => {
  assert.ok(other.subject.includes('לקוח חוזר') && !other.subject.includes('עדכון') && !other.subject.includes('לאותו תאריך'), other.subject);
  assert.ok(other.text.includes('לקוח חוזר, אירוע אחר:') && !other.text.includes('לברר איתו'), 'no need to ask the customer');
});
t('the same event again is an update to its own first spec, even with a newer spec of another event between', () => {
  const no = /K-[0-9A-Z]+/.exec(first.subject)?.[0]; assert.ok(no, first.subject);
  assert.ok(upd.subject.includes(`עדכון למפרט ${no}`), upd.subject);
  assert.ok(upd.text.includes(`עדכון לאותו אירוע: המפרט הזה מחליף את מפרט ${no}`), 'the text names the spec it replaces');
});
t('an order with no event id keeps the date rule and asks the rep', () => {
  assert.ok(old.subject.includes('עוד מפרט לאותו תאריך') && old.text.includes('לברר איתו'), old.subject);
});
t('the page sends the id beside the order, so the content signature is unchanged', () => {
  const src = readFileSync(new URL('../spec/order-send.js', import.meta.url), 'utf8');
  assert.ok(src.includes('post(opt.ev ? { order, order_key, ev: opt.ev } : { order, order_key }, ac.signal)'));
});
log(`event id: ${n} checks passed`);
