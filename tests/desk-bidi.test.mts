// Run: node --experimental-strip-types tests/desk-bidi.test.mts
// (26.12 night, spec team: the first real customer's day) a direction mark typed into a name or address (U+202E and kin) could turn
// the rest of a line around on the rep's desk; the mails already drop them, now the desk does too.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { db, resetDb } from '../tools/fake-supabase.mts';

const ENV: Record<string, string> = { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'test-service-key-for-hmac', RESEND_API_KEY: 're_test', REP_EMAIL: 'rep@caesar.test', ADMIN_CODE: 'right-admin-code-1234' };
let apiH: (req: Request) => Promise<Response>, adminH: (req: Request) => Promise<Response>;
let serve: (h: any) => void = () => {};
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => serve(h) };
let mailStatus = 200, slow: Promise<void> | null = null;
const sent: { to: string[]; key: string; text: string }[] = [];
(globalThis as any).fetch = async (url: string, init: any) => {
  if (!String(url).startsWith('https://api.resend.com/')) return new Response('{"id":"crm-1"}', { status: 200 });
  const b = JSON.parse(init.body);
  if (slow) await slow;
  sent.push({ to: b.to, key: init.headers['Idempotency-Key'], text: String(b.text || '') });
  return new Response(mailStatus === 200 ? '{"id":"m1"}' : '{"message":"refused"}', { status: mailStatus });
};
const quiet = console.error; console.error = () => {};
const toRep = () => sent.filter((m) => m.to.includes('rep@caesar.test'));

db.serial.events = 0;
resetDb({ products: [{ id: 'ch1', kind: 'chair', name: 'כיסא', active: true }, { id: 'tb1', kind: 'table', name: 'שולחן', active: true }],
  orders: [], profiles: [], email_codes: [], events: [], spec_deliveries: [], order_followups: [], spec_resends: [] });
db.keys = { email_codes: 'email', profiles: 'id', order_followups: 'order_id', spec_resends: 'order_id' };
serve = (h) => { apiH = h; }; await import('../supabase/functions/api/index.ts');
serve = (h) => { adminH = h; }; await import('../supabase/functions/admin/index.ts');
assert.ok(apiH! && adminH!, 'both functions registered');

const post = async (fn: 'api' | 'admin', body: unknown, o: { admin?: boolean; ip?: string } = {}) => {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'cf-connecting-ip': o.ip || '10.0.0.1' };
  if (o.admin) headers['x-admin-code'] = ENV.ADMIN_CODE;
  const r = await (fn === 'api' ? apiH : adminH)(new Request('https://fake.supabase.co/functions/v1/' + fn, { method: 'POST', headers, body: JSON.stringify(body) }));
  return { status: r.status, body: await r.json() };
};
async function customer(email: string, ip: string) {
  assert.equal((await post('api', { action: 'join', email, phone: '0501234567', session: 's' }, { ip })).status, 200);
  const code = sent.filter((m) => m.to.includes(email)).at(-1)!.text.match(/\b\d{6}\b/)![0];
  const v = await post('api', { action: 'verify', email, code, session: 's' }, { ip });
  assert.equal(v.status, 200); return v.body.ticket as string;
}
const future = (d: number) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
const order = (tk: string, ip: string, days: number) => post('api', { action: 'order', ticket: tk, order: { guests: 40, area: 'center', address: 'הדקל 5, תל אביב', event_date: future(days), style: 'יווני', lines: [{ id: 'ch1', q: 40 }, { id: 'tb1', q: 5 }] } }, { ip });



import { noBidi } from '../supabase/functions/admin/extras.ts';
let n = 0;
const t = async (name: string, fn: () => Promise<void> | void) => { try { await fn(); n++; } catch (e) { console.error = quiet; console.error('FAIL: ' + name); throw e; } };
const MARKS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/;
await t('noBidi drops direction marks and keeps the words', () => {
  assert.equal(noBidi('דנה\u202e לוי\u2066'), 'דנה לוי');
  assert.equal(noBidi(5), 5);
});
await t('the desk shows the customer\'s name, address, note and style without direction marks, as both mails already do', async () => {
  const tk = await customer('marks@b.co', '10.3.0.1');
  const r = await post('api', { action: 'order', ticket: tk, order: { guests: 30, name: 'דנה\u202e', area: 'center', address: 'הדקל 5\u202e, תל אביב', event_date: future(20), style: 'כפרי\u2067', note: 'הערה\u202e שלי', lines: [{ id: 'ch1', q: 30 }, { id: 'tb1', q: 3 }] } }, { ip: '10.3.0.1' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const o = await post('admin', { action: 'orders' }, { admin: true });
  const d = o.body.orders.find((x: any) => x.no === r.body.no);
  for (const k of ['name', 'address', 'note', 'style']) assert.ok(!MARKS.test(String(d[k] ?? '')), k + ': ' + JSON.stringify(d[k]));
  assert.ok(String(d.address).startsWith('הדקל 5') && String(d.note).includes('הערה שלי'), 'the words stay');
});
console.error = quiet;
console.log(`desk bidi: ${n} checks passed`);
