// Run: node --experimental-strip-types tests/domain-day.test.mts
// The day Caesar's mail domain is verified (caesar/domain-day.md): the whole api function, run in Node against an
// in-memory database and a mail service that acts like Resend. Before, the sender is Resend's test sender, which Resend
// refuses for anyone but its owner: a customer sees "ההרשמה תיפתח בקרוב" and nothing is spent. Setting MAIL_FROM to the
// verified sender opens sign-up: the code, the rep mail and the customer copy all go from Caesar's address, the customer's
// copy answers the rep, and the rep mail answers the customer. Deleting MAIL_FROM puts it back as it was. No real mail.
import assert from 'node:assert/strict';
import { db, resetDb, type Row } from '../tools/fake-supabase.mts';

const OWNER = 'owner@resend-account.test', SENDER = 'Caesar Events <studio@send.caesarevents.co.il>';
const ENV: Record<string, string> = {};
let handler: (req: Request) => Promise<Response>;
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { handler = h; } };
let sent: { url: string; body: any }[] = [];
// like Resend: the test sender (onboarding@resend.dev) reaches only the account's owner, a verified domain reaches anyone,
// and a sender on a domain that isn't verified is refused for everyone
let verified = false;
(globalThis as any).fetch = async (url: string, init: any) => {
  const body = init?.body ? JSON.parse(init.body) : null;
  sent.push({ url: String(url), body });
  if (String(url).startsWith('https://api.resend.com/')) {
    const from = String(body?.from || ''), to: string[] = body?.to || [];
    const ok = /@resend\.dev>?$/.test(from) ? to.every((a) => a === OWNER) : /@send\.caesarevents\.co\.il>?$/.test(from) && verified;
    return new Response(JSON.stringify(ok ? { id: 'm-' + sent.length } : { name: 'validation_error', message: 'not allowed' }), { status: ok ? 200 : 403 });
  }
  return new Response(JSON.stringify({ id: 'crm-1' }), { status: 200 });
};
const mails = () => sent.filter((s) => s.url.startsWith('https://api.resend.com/'));
const mailsTo = (a: string) => mails().filter((s) => (s.body.to || []).includes(a));

db.serial.events = 0;
function reset(env: Record<string, string> = {}) {
  resetDb({ products: [{ id: 'ch1', kind: 'chair', name: 'כיסא', active: true }, { id: 'tb1', kind: 'table', name: 'שולחן', active: true }] });
  db.keys = { email_codes: 'email', profiles: 'id' };
  sent = []; verified = false;
  for (const k of Object.keys(ENV)) delete ENV[k];
  // as live is today (26.12): a key, the rep address set, no MAIL_FROM
  Object.assign(ENV, { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'test-service-key-for-hmac', RESEND_API_KEY: 're_test', REP_EMAIL: OWNER, ADMIN_CODE: 'right-admin-code' }, env);
}
reset();
await import('../supabase/functions/api/index.ts');
assert.ok(handler!, 'index.ts registered its handler');
const call = async (body: unknown, ip = '10.0.0.1') => {
  const r = await handler(new Request('https://fake.supabase.co/functions/v1/api', { method: body === null ? 'GET' : 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: body === null ? undefined : JSON.stringify(body) }));
  return { status: r.status, body: await r.json() };
};
const codeFrom = (email: string) => String(mailsTo(email).at(-1)!.body.text).match(/\b\d{6}\b/)![0];
const future = (days = 30) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
const order = { guests: 40, area: 'center', address: 'רחוב הדקל 5, תל אביב', event_date: future(), style: 'לבן', lines: [{ id: 'ch1', q: 1 }, { id: 'tb1', q: 1 }] };
async function specFrom(email: string, ip: string) {
  const j = await call({ action: 'join', email, phone: '0501234567', session: 's1' }, ip);
  assert.equal(j.status, 200, JSON.stringify(j.body));
  const v = await call({ action: 'verify', email, code: codeFrom(email), session: 's1' }, ip);
  assert.equal(v.status, 200, JSON.stringify(v.body));
  sent = [];
  const r = await call({ action: 'order', ticket: v.body.ticket, order }, ip);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body;
}
let n = 0;
const t = async (name: string, f: () => Promise<void>) => { try { await f(); n++; } catch (e) { console.error('FAILED:', name); throw e; } };

await t('before: a customer gets the calm "sign-up opens soon" answer, no ticket, and only one mail try', async () => {
  reset();
  const r = await call({ action: 'join', email: 'guest@example.com', phone: '0501234567' });
  assert.equal(r.status, 503); assert.deepEqual(r.body, { error: 'mail_off' });
  assert.equal(mails().length, 1);
  assert.equal(mails()[0].body.from, 'Caesar Events <onboarding@resend.dev>');
});
await t('before: the Resend account\'s owner still gets through (the test from Noam\'s address works today)', async () => {
  reset();
  const b = await specFrom(OWNER, '10.0.0.2');
  assert.equal(b.delivered, true);
});
await t('MAIL_FROM set before the domain is verified: still "opens soon", nobody gets a broken mail', async () => {
  reset({ MAIL_FROM: SENDER });
  const r = await call({ action: 'join', email: 'guest@example.com', phone: '0501234567' });
  assert.deepEqual(r.body, { error: 'mail_off' });
});
await t('after: the code goes from Caesar\'s sender to any customer, and the spec reaches the rep and the customer from it', async () => {
  reset({ MAIL_FROM: SENDER, REP_EMAIL: 'rep1@caesar.test, rep2@caesar.test' }); verified = true;
  const b = await specFrom('guest@example.com', '10.0.0.3');
  assert.equal(b.delivered, true); assert.equal(b.mailed, true);
  const reps = mails().filter((m) => (m.body.to || []).some((a: string) => /^rep\d@/.test(a)));
  assert.ok(reps.length >= 1, 'the rep mail went out');
  for (const m of mails()) assert.equal(m.body.from, SENDER, 'every mail from Caesar\'s sender');
  const cust = mailsTo('guest@example.com');
  assert.equal(cust.length, 1);
  assert.equal(cust[0].body.reply_to, 'rep1@caesar.test', 'the customer\'s Reply reaches the first rep');
  assert.ok(reps.every((m) => m.body.reply_to === 'guest@example.com'), 'the rep\'s Reply reaches the customer');
  assert.ok(db.tables.spec_deliveries.some((d: Row) => d.channel === 'rep_mail' && d.ok));
  assert.ok(db.tables.spec_deliveries.some((d: Row) => d.channel === 'customer_mail' && d.ok));
  const g = await call(null);
  assert.equal(g.body.mail, true); assert.equal(g.body.rep, true);
});
await t('undo: deleting MAIL_FROM puts sign-up back to "opens soon" for customers', async () => {
  reset(); verified = true;
  const r = await call({ action: 'join', email: 'guest@example.com', phone: '0501234567' });
  assert.deepEqual(r.body, { error: 'mail_off' });
});

console.log(`${n} domain-day checks passed`);
