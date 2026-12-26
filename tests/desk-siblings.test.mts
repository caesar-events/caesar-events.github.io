// Run: node --experimental-strip-types tests/desk-siblings.test.mts
// (26.12, spec team: rehearsal of the first real customer's day) one customer sends a spec, changes it and sends again:
// the desk links the two cards so the rep works from the newer one. Both functions run against tools/fake-supabase.mts.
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


import vm from 'node:vm';
import { siblingsOf } from '../supabase/functions/admin/siblings.ts';
let n = 0;
const t = async (name: string, fn: () => Promise<void> | void) => { try { await fn(); n++; } catch (e) { console.error = quiet; console.error('FAIL: ' + name); throw e; } };

await t('siblingsOf: the newest later spec and the one just before, per customer, with the same date or not', () => {
  const rows = [
    { id: 'cccccc11', user_id: 'u1', created_at: '2026-12-26T12:00:00Z', event_date: '2027-02-01' },
    { id: 'dddddd11', user_id: 'u2', created_at: '2026-12-26T11:30:00Z', event_date: '2027-03-01' },
    { id: 'bbbbbb11', user_id: 'u1', created_at: '2026-12-26T11:00:00Z', event_date: '2027-02-01' },
    { id: 'aaaaaa11', user_id: 'u1', created_at: '2026-12-25T10:00:00Z', event_date: '2027-01-15' },
  ];
  const m = siblingsOf(rows);
  assert.deepEqual(m.get('cccccc11'), { older: { no: 'K-BBBBBB', same_date: true } });
  assert.deepEqual(m.get('bbbbbb11'), { newer: { no: 'K-CCCCCC', same_date: true }, older: { no: 'K-AAAAAA', same_date: false } });
  assert.deepEqual(m.get('aaaaaa11'), { newer: { no: 'K-CCCCCC', same_date: false } });
  assert.equal(m.get('dddddd11'), undefined, 'a customer with one spec gets nothing');
  assert.equal(siblingsOf([{ id: 'x', user_id: '', created_at: '1', event_date: '' }, { id: 'y', user_id: '', created_at: '2', event_date: '' }]).size, 0, 'no account, no link');
});

let first = '', second = '', other = '';
await t('the rep\'s day: a customer changes the spec and sends again; the desk links the two cards, and only them', async () => {
  const tk = await customer('dana@b.co', '10.2.0.1');
  first = (await order(tk, '10.2.0.1', 30)).body.no;
  for (const r of db.tables.orders) r.created_at = new Date(Date.now() - 20 * 60e3).toISOString(); // the first one came 20 minutes earlier
  second = (await order(tk, '10.2.0.1', 30)).body.no;
  const tko = await customer('ron@b.co', '10.2.0.2');
  other = (await order(tko, '10.2.0.2', 12)).body.no;
  assert.ok(first && second && other && new Set([first, second, other]).size === 3, 'three specs');
  const o = await post('admin', { action: 'orders' }, { admin: true });
  const by = Object.fromEntries(o.body.orders.map((x: any) => [x.no, x]));
  assert.deepEqual(by[first].newer, { no: second, same_date: true });
  assert.equal(by[first].older, undefined);
  assert.deepEqual(by[second].older, { no: first, same_date: true });
  assert.equal(by[second].newer, undefined);
  assert.equal(by[other].newer ?? by[other].older, undefined, 'another customer is not linked');
  assert.ok(!JSON.stringify(by[first].newer).includes('dana'), 'numbers and dates only');
});

await t('the desk\'s words: the older card sends the rep to the newer one, the newer one says it is an update', () => {
  const html = readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
  const grab = (re: RegExp) => { const m = html.match(re); assert.ok(m, String(re)); return m![0]; };
  const ctx: any = {}; vm.createContext(ctx);
  vm.runInContext([grab(/const sibNo=[^\n]*\n/), grab(/const sibLine=[\s\S]*?<\/p>`\};/), 'this.sibLine=sibLine'].join('\n'), ctx);
  const oldCard = ctx.sibLine({ newer: { no: second, same_date: true } }), newCard = ctx.sibLine({ older: { no: first, same_date: true } });
  assert.ok(oldCard.includes(`הלקוח שלח אחר כך מפרט חדש יותר לאותו תאריך: <a href="#o-${second}"`) && oldCard.includes('כדאי לעבוד לפי החדש.'), oldCard);
  assert.ok(newCard.includes(`עדכון למפרט <a href="#o-${first}"`), newCard);
  assert.ok(ctx.sibLine({ older: { no: first, same_date: false } }).includes('הלקוח שלח לפני כן את מפרט'));
  assert.equal(ctx.sibLine({}), '');
  assert.equal(ctx.sibLine({ newer: { no: '<img src=x>', same_date: true } }), '', 'only a real request number becomes a link');
  assert.ok(/\$\{sibLine\(o\)\}\n\s*\$\{askLines\(o\)\}/.test(html), 'the line stands above the questions for the call');
  assert.ok(html.includes(`\${sibNo(o.newer)?' · <i class="sbt">יש מפרט חדש יותר</i>':''}</span>`), 'the folded card says it too');
});
console.error = quiet;
console.log(`desk siblings: ${n} checks passed`);
