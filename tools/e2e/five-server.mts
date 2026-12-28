// The real api for tools/e2e five orders (spec 28.12): each order body goes to the real api handler (in-memory database,
// mail answered here), and the rep's and the customer's mails come back whole (subject, text, html). Offline, nothing is sent.
// Run: node --experimental-strip-types --no-warnings tools/e2e/five-server.mts < bodies.json > mails.json
import { db, resetDb } from '../fake-supabase.mts';
import { readFileSync } from 'node:fs';
const ENV: Record<string, string> = { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'e2e-service-key-for-hmac',
  RESEND_API_KEY: 're_e2e', REP_EMAIL: 'rep@caesar.test', MAIL_FROM: 'Caesar Events <studio@caesar.test>', ADMIN_CODE: 'an-e2e-admin-code-that-is-long-enough' };
let apiH: (req: Request) => Promise<Response>;
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { apiH = h; } };
const mails: { to: string[]; subject: string; text: string; html: string }[] = [];
const offNet: string[] = [];
globalThis.fetch = (async (url: any, init: any = {}) => {
  if (String(url).startsWith('https://api.resend.com/')) { const b = JSON.parse(String(init.body || '{}')); mails.push({ to: [].concat(b.to || []), subject: String(b.subject || ''), text: String(b.text || ''), html: String(b.html || '') }); return new Response('{"id":"m"}', { status: 200 }); }
  if (String(url).startsWith('https://fake.supabase.co')) return new Response('{}', { status: 200 });
  offNet.push(String(url).split('?')[0]); throw new TypeError('offline');
}) as typeof fetch;
const log = console.log; console.error = () => {}; console.log = () => {};
const catalog = JSON.parse(readFileSync(new URL('../../engine/catalog.json', import.meta.url), 'utf8'));
const items = Array.isArray(catalog.items) ? catalog.items : Object.values(catalog.items);
resetDb({ products: items.map((p: any) => ({ id: p.id, kind: String(p.group || '').replace(/s$/, ''), name: p.name, active: true })), orders: [], profiles: [], email_codes: [], events: [], spec_deliveries: [], order_followups: [], spec_resends: [] });
db.keys = { email_codes: 'email', profiles: 'id', order_followups: 'order_id', spec_resends: 'order_id' };
await import('../../supabase/functions/api/index.ts');
const post = async (body: unknown, ip: string) => { const r = await apiH(new Request('https://fake.supabase.co/functions/v1/api', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: JSON.stringify(body) })); return { status: r.status, body: await r.json().catch(() => ({})) }; };
const bodies = JSON.parse(readFileSync(0, 'utf8')); const res: any[] = [];
for (const [i, page] of bodies.entries()) {
  const email = `five${i}@example.com`, ip = `10.9.9.${10 + i}`;
  await post({ action: 'join', email, phone: '0500000000', session: page.session, ...(page.lang ? { lang: page.lang } : {}) }, ip);
  const code = mails.filter((m) => m.to.includes(email)).at(-1)?.text.match(/\b\d{6}\b/)?.[0];
  const v = await post({ action: 'verify', email, code, session: page.session }, ip);
  const n0 = mails.length; const o = await post({ ...page, ticket: v.body.ticket }, ip);
  const after = mails.slice(n0);
  res.push({ status: o.status, body: o.body, rep: after.find((m) => m.to.includes(ENV.REP_EMAIL)) || null, customer: after.find((m) => m.to.includes(email)) || null });
}
log(JSON.stringify({ res, offNet: [...new Set(offNet)] }));
