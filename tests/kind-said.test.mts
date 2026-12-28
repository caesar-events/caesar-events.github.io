// Run: node --experimental-strip-types tests/kind-said.test.mts
// Rep read, 26.12: an event with no kind of its own (a memorial, a farewell) reached the rep with no event type at all, so a
// rep could call a family about a memorial without knowing it. The rep mail and the rep desk now show the customer's own
// answer, in quotes and marked as theirs. Known kinds keep the system's name, and the customer's copy, the subjects and the
// WhatsApp hello never carry the customer's words. Also: a piece the phone flagged reads by its catalog name on the desk, also
// when the live products table doesn't list it (it showed as "reception"). Real api and admin handlers, in-memory db, mail faked.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { db, resetDb } from '../tools/fake-supabase.mts';

const REP = 'rep@caesar.test', CODE = 'right-admin-code-123';
const ENV: Record<string, string> = { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'test-service-key-for-hmac', RESEND_API_KEY: 're_test', REP_EMAIL: REP, ADMIN_CODE: CODE };
let slot: any = null;
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { slot = h; } };
let sent: { url: string; body: any }[] = [];
(globalThis as any).fetch = async (url: string, init: any = {}) => {
  sent.push({ url: String(url), body: init.body ? JSON.parse(init.body) : null });
  return new Response(JSON.stringify({ id: 'm' + sent.length }), { status: 200 });
};
const fns: any = {};
for (const n of ['api', 'admin']) { slot = null; await import(`../supabase/functions/${n}/index.ts`); fns[n] = slot; }
let ip = 1;
const call = async (fn: string, body: unknown, h: Record<string, string> = {}) => {
  const r = await fns[fn](new Request('https://fake.supabase.co/functions/v1/' + fn, { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '10.0.1.' + (ip++), ...h }, body: JSON.stringify(body) }));
  return { status: r.status, body: await r.json() };
};
const future = new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10);
async function spec(event: Record<string, unknown>, email: string, app_notes?: Record<string, unknown>) {
  resetDb({ products: [], profiles: [], email_codes: [], events: [], visualizations: [], orders: [], spec_deliveries: [] });
  db.keys = { email_codes: 'email', profiles: 'id' }; sent = [];
  await call('api', { action: 'join', email, phone: '0501234567', session: 's' });
  const code = String(sent.at(-1)!.body.text).match(/\b\d{6}\b/)![0];
  const v = await call('api', { action: 'verify', email, code, session: 's' }); sent = [];
  const ei = { guests: 40, event: { time: 'day', setting: 'indoor', food: 'light', ...event }, table: 'tb-oak', chair: 'ch-byron', cloth: false, tableware: 'no', off: [], want: [], mine: [], site: [] };
  const r = await call('api', { action: 'order', ticket: v.body.ticket, session: 's', order: { guests: 40, name: 'דנה', area: 'center', address: 'רחוב הדוגמה 1, רעננה', event_date: future, style: '', note: '', engine: 1, engine_input: ei, event: { ...event, answers: [] }, lines: [], ...(app_notes ? { app_notes } : {}) } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const rep = sent.find((s) => (s.body?.to || []).includes(REP))!.body, cust = sent.find((s) => (s.body?.to || []).includes(email))!.body;
  return { rep, cust, no: r.body.no };
}
const SAID = '"אזכרה לאבא" (במילים של הלקוח)';
let n = 0;
const t = async (name: string, f: () => Promise<void>) => { try { await f(); n++; } catch (e) { console.error('FAILED:', name); throw e; } };

await t('a memorial: the rep mail names it in the customer\'s words, top line and facts, html and text', async () => {
  const { rep, cust } = await spec({ kind: 'other', kind_text: 'אזכרה לאבא' }, 'a@example.com');
  assert.ok(String(rep.text).includes(SAID), 'rep text');
  assert.equal(String(rep.text).split(SAID).length - 1, 2, 'top line and the facts row');
  assert.ok(String(rep.html).includes('&quot;אזכרה לאבא&quot; (במילים של הלקוח)'), 'rep html, escaped');
  assert.ok(!String(rep.subject).includes('אזכרה'), 'not in the rep subject');
  assert.ok(!/אזכרה/.test(String(cust.html) + cust.text + cust.subject), 'not in the customer copy');
});
await t('the desk shows it apart from the system kind, and the WhatsApp hello leaves it out', async () => {
  await spec({ kind: 'other', kind_text: 'אזכרה לאבא' }, 'b@example.com');
  const a = await call('admin', { action: 'orders' }, { 'x-admin-code': CODE });
  const o = a.body.orders[0];
  assert.equal(o.kind, ''); assert.equal(o.kind_said, 'אזכרה לאבא');
  const html = fs.readFileSync('admin.html', 'utf8');
  const kd = new Function('o', 'return (' + html.match(/const kd=(o=>[^\n]*);\n/)![1] + ')(o)');
  assert.equal(kd(o), SAID);
  assert.equal(kd({ kind: 'חתונה קטנה', kind_said: 'x' }), 'חתונה קטנה');
  assert.ok(/const waTo=o=>\{[^\n]*const k=o\.kind\?/.test(html), 'the WhatsApp hello still reads only the system kind');
});
await t('a known kind keeps the system name and never the customer\'s words', async () => {
  const { rep } = await spec({ kind: 'company', kind_name: 'אירוע חברה', kind_text: 'כנס לעובדים שלנו' }, 'c@example.com');
  assert.ok(String(rep.text).includes('סוג האירוע: אירוע חברה'));
  assert.ok(!String(rep.text).includes('במילים של הלקוח)'));
});
await t('the words are one short plain line: no markup, quotes or line breaks, cut at 60', async () => {
  const { rep } = await spec({ kind: 'other', kind_text: '<b>"מסיבת"</b>\nפרידה ' + 'א'.repeat(200) }, 'd@example.com');
  const line = String(rep.text).split('\n').find((l) => l.startsWith('סוג האירוע: '))!;
  assert.ok(line, 'a type line');
  const inner = line.replace('סוג האירוע: "', '').replace('" (במילים של הלקוח)', '');
  assert.ok(!/[<>"\n]/.test(inner) && inner.length <= 60, inner);
  assert.ok(inner.endsWith('…') && !/\s…$/.test(inner), 'a cut is marked and falls between words: ' + inner);
});
await t('send again from the back office keeps the line', async () => {
  const { no } = await spec({ kind: 'other', kind_text: 'אזכרה לאבא' }, 'e@example.com');
  sent = [];
  // past the 10-minute guard against a double press (api adminRedeliver)
  for (const d of db.tables.spec_deliveries) d.at = new Date(Date.now() - 20 * 60e3).toISOString();
  const id = db.tables.orders[0].id;
  const r = await call('api', { action: 'admin_redeliver', id, channels: ['rep_mail'] }, { 'x-admin-code': CODE });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const rep = sent.find((s) => (s.body?.to || []).includes(REP));
  assert.ok(rep && String(rep.body.text).includes(SAID), 'resent rep mail ' + no);
});

await t('the desk names a flagged piece the live products table doesn\'t list, from the catalog name kept with the order', async () => {
  await spec({ kind: 'company', kind_name: 'אירוע חברה' }, 'f@example.com', { nofit: ['reception'] });
  const o = (await call('admin', { action: 'orders' }, { 'x-admin-code': CODE })).body.orders[0];
  assert.deepEqual(o.app.nofit, ['עמדת קבלה'], 'not the id "reception"');
  const ev = db.tables.events.find((e: any) => e.name === 'order');
  assert.deepEqual(ev.props.app_names, { reception: 'עמדת קבלה' });
});
console.log(`${n} kind-said checks passed`);
