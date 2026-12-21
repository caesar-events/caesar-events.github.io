// The real api and admin functions for the browser check (tools/e2e/flow.mjs, "live send"): the order the page really
// built is handed to the real api handler, not a fake reply, and then the rep desk is asked for it.
// Reads {"order": <the page's order body>} on stdin and prints one JSON line: {status, body, problems}.
// Runs offline: the database is the in-memory fake (tools/fake-supabase.mts) and the mail service is answered here.
// What it checks, in the order a real customer's spec travels:
//   1. sign-up as the page's customer (join, the code from the mail, verify) gives a real ticket; it replaces the page's
//      fake one, so everything else in the body is exactly what the page sent
//   2. the api takes the order: 200, the spec reached the rep (delivered) and the customer's copy went out (mailed)
//   3. the rep's mail carries the spec number; the customer's mail goes to the address typed on the page
//   4. the rep desk (admin "orders") lists the spec with the guests, address and date from the page, and its delivery
//      log says the rep mail went out
// Run by flow.mjs as: node --experimental-strip-types --no-warnings tools/e2e/real-server.mts < body.json
import { db, resetDb } from '../fake-supabase.mts';
import { readFileSync } from 'node:fs';

const ENV: Record<string, string> = { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'e2e-service-key-for-hmac',
  RESEND_API_KEY: 're_e2e', REP_EMAIL: 'rep@caesar.test', MAIL_FROM: 'Caesar Events <studio@caesar.test>', ADMIN_CODE: 'an-e2e-admin-code-that-is-long-enough' };
let apiH: (req: Request) => Promise<Response>, adminH: (req: Request) => Promise<Response>;
let serve: (h: any) => void = () => {};
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => serve(h) };
const mails: { to: string[]; subject: string; text: string }[] = [];
const realFetch = globalThis.fetch;
const offNet: string[] = []; // calls this run doesn't fake: refused, never sent (a new CRM, model or other URL must not reach the internet)
globalThis.fetch = (async (url: any, init: any = {}) => {
  if (String(url).startsWith('https://api.resend.com/')) {
    const b = JSON.parse(String(init.body || '{}'));
    mails.push({ to: [].concat(b.to || []), subject: String(b.subject || ''), text: String(b.text || '') });
    return new Response('{"id":"m-e2e"}', { status: 200 });
  }
  if (String(url).startsWith('https://fake.supabase.co')) return new Response('{}', { status: 200 });
  if (/^(data|blob):/.test(String(url))) return realFetch(url, init); // in-memory only
  offNet.push(String(url).split('?')[0]);
  throw new TypeError('e2e: no network for ' + String(url).split('?')[0]);
}) as typeof fetch;
console.error = () => {}; console.log = ((log) => (...a: unknown[]) => { if (String(a[0]).startsWith('{"status"')) log(...a); })(console.log);

const catalog = JSON.parse(readFileSync(new URL('../../engine/catalog.json', import.meta.url), 'utf8'));
const items = Array.isArray(catalog.items) ? catalog.items : Object.values(catalog.items);
resetDb({ products: items.map((p: any) => ({ id: p.id, kind: String(p.group || "").replace(/s$/, ""), name: p.name, active: true })), orders: [], profiles: [], email_codes: [],
  events: [], spec_deliveries: [], order_followups: [], spec_resends: [] });
db.keys = { email_codes: 'email', profiles: 'id', order_followups: 'order_id', spec_resends: 'order_id' };
serve = (h) => { apiH = h; }; await import('../../supabase/functions/api/index.ts');
serve = (h) => { adminH = h; }; await import('../../supabase/functions/admin/index.ts');

const post = async (fn: 'api' | 'admin', body: unknown, admin = false) => {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'cf-connecting-ip': '10.9.9.9' };
  if (admin) headers['x-admin-code'] = ENV.ADMIN_CODE;
  const r = await (fn === 'api' ? apiH : adminH)(new Request('https://fake.supabase.co/functions/v1/' + fn, { method: 'POST', headers, body: JSON.stringify(body) }));
  return { status: r.status, body: await r.json().catch(() => ({})) };
};

const input = JSON.parse(readFileSync(0, 'utf8'));
const page = input.order as Record<string, any>, email = String(input.email || 'test@example.com'), phone = String(input.phone || '0500000000');
const problems: string[] = [];
const out = (status: number, body: unknown) => { for (const u of new Set(offNet)) problems.push(`the real server tried to reach ${u}, which this run does not fake`); console.log(JSON.stringify({ status, body, problems })); process.exit(0); };

// 1. a real ticket for the page's customer
const j = await post('api', { action: 'join', email, phone, session: 'e2e' });
if (j.status !== 200) { problems.push(`join answered ${j.status} ${JSON.stringify(j.body)}`); out(500, { error: 'server' }); }
const code = mails.filter((m) => m.to.includes(email)).at(-1)?.text.match(/\b\d{6}\b/)?.[0];
const v = await post('api', { action: 'verify', email, code, session: 'e2e' });
if (v.status !== 200 || !v.body.ticket) { problems.push(`verify answered ${v.status} ${JSON.stringify(v.body)}`); out(500, { error: 'server' }); }

// 2. the page's own order body, with the real ticket
const o = await post('api', { ...page, ticket: v.body.ticket });
if (o.status !== 200) problems.push(`the api refused the page's order: ${o.status} ${JSON.stringify(o.body)}`);
else {
  if (o.body.delivered !== true) problems.push('the spec did not reach the rep (delivered is not true)');
  if (o.body.mailed !== true) problems.push('the customer did not get a copy (mailed is not true)');
  // 3. the mails
  const rep = mails.filter((m) => m.to.includes(ENV.REP_EMAIL));
  if (!rep.some((m) => (m.subject + m.text).includes(String(o.body.no)))) problems.push(`no rep mail names the spec number ${o.body.no}`);
  if (!mails.some((m) => m.to.includes(email) && m !== mails.find((x) => /\b\d{6}\b/.test(x.text) && x.to.includes(email)))) problems.push('no confirmation mail to the customer\'s address');
  // 4. the rep desk
  const d = await post('admin', { action: 'orders' }, true);
  const row = d.status === 200 ? (d.body.orders || []).find((x: any) => x.no === o.body.no || x.id === o.body.order_id) : null;
  if (!row) problems.push(`the rep desk does not list the spec (orders answered ${d.status})`);
  else {
    const p = page.order || {};
    if (Number(row.guests) !== Number(p.guests)) problems.push(`the desk shows ${row.guests} guests, the page sent ${p.guests}`);
    if (p.address && !String(row.address || '').includes(String(p.address).split(',')[0])) problems.push(`the desk's address "${row.address}" is not the page's "${p.address}"`);
    if (p.event_date && String(row.event_date || '').slice(0, 10) !== p.event_date) problems.push(`the desk's date ${row.event_date} is not the page's ${p.event_date}`);
    const dl = await post('api', { action: 'admin_deliveries', ids: [row.id] }, true);
    if (!(dl.status === 200 && dl.body.deliveries?.[row.id]?.rep_mail?.ok)) problems.push('the desk\'s delivery log does not show the rep mail as sent');
  }
}
out(o.status, o.body);
