// Run: node --experimental-strip-types tests/busy-day-load.test.mts   (LOAD_REPORT=1 prints the timing table)
// A busy day (performance.md): 50 customers in 10 minutes, five a minute side by side, each doing the whole run a real
// customer does: sign-up code, the code, usage events, the size check and the chat (two questions of its own, then its pick), emptying the photo, two event
// pictures, then sending the spec. Some tap Send twice at once, some send again after a dropped connection, and one a
// minute hammers the picture button. The real api, advise and visualize code runs against the in-memory database with a
// small delay on every query (so requests overlap as they would live). Mail, CRM and Google's models are faked: nothing
// leaves this machine and nothing is paid. Time moves on a minute between batches by ageing every row's time.
// It checks: one code mail per customer, every spec saved once and delivered once (rep, customer, CRM), no double
// send on a double tap or a retry, the picture caps (15 a customer, 500 site-wide) hold under bursts, and the chat cap.
import assert from 'node:assert/strict';
import { db, resetDb, uuid, nextId, type Row } from '../tools/fake-supabase.mts';

const KEY = 'test-service-key-for-hmac';
const ENV: Record<string, string> = { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: KEY, GEMINI_API_KEY: 'g-test', RESEND_API_KEY: 're_test', REP_EMAIL: 'rep@caesar.test', CRM_WEBHOOK_URL: 'https://crm.caesar.test/hook', ADMIN_CODE: 'right-admin-code' };
const handlers: Record<string, (req: Request) => Promise<Response>> = {};
let loading = '';
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { handlers[loading] = h; } };

// ---- the outside world, faked and counted ----
const out = { mail: [] as any[], crm: 0, picture: 0, count: 0, text: 0 };
const PNG = Buffer.from('fake picture bytes '.repeat(40)).toString('base64');
(globalThis as any).fetch = async (url: string, init: any = {}) => {
  const u = String(url), body = init.body ? JSON.parse(init.body) : null;
  await new Promise((r) => setTimeout(r, 5)); // a short wait, like any outside call
  if (u.startsWith('https://api.resend.com/')) { out.mail.push(body); return new Response(JSON.stringify({ id: 'm' + out.mail.length }), { status: 200 }); }
  if (u.startsWith('https://crm.caesar.test/')) { out.crm++; return new Response('{}', { status: 200 }); }
  // a picture call is told by its IMAGE answer, whatever the model's name (gemini-nano-banana-3 has no "image" in it)
  if (u.startsWith('https://generativelanguage.googleapis.com/')) {
    if (body?.generationConfig?.responseModalities?.includes('IMAGE')) { out.picture++; return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: PNG } }] } }] }), { status: 200 }); }
    if (/gemini-(2\.5-flash|flash-latest|3\.8-flash):/.test(u) && JSON.stringify(body).includes('chairs_at_each_table')) { out.count++; return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"chairs_at_each_table":[8,8,8,8,8]}' }] } }] }), { status: 200 }); }
    out.text++;
    if (JSON.stringify(body).includes('you MUST answer now with the finished choice')) return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ done: true, chair: 'ch1', table: 'tb1', extras: [], cloth: false, layout: 'rows' }) }] } }] }), { status: 200 });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ indoor: false, setting: 'outdoor', setting_sure: true, floor_m2: 200, seated: 60, sure: true, ask: ['איך תרצו להושיב את כולם?', 'יש במה או רחבת ריקודים?', 'האירוע בצהריים או בערב?', 'צריך פינת ישיבה למבוגרים?', 'יהיה בר משקאות?', 'יש אזור מוצל?', 'צריך שולחן מתנות?'][out.text % 7], options: ['שולחנות רגילים', 'שולחן ארוך'] }) }] } }] }), { status: 200 });
  }
  if (new URL(u).hostname === 'caesarevents.com') return new Response(new Uint8Array(2000).fill(7), { status: 200, headers: { 'content-type': 'image/jpeg' } });
  throw new Error('unexpected outside call ' + u);
};

db.serial.events = 0; db.serial.visualizations = 0;
resetDb({
  products: [{ id: 'ch1', kind: 'chair', name: 'כיסא', active: true }, { id: 'tb1', kind: 'table', name: 'שולחן', active: true }, { id: 'cloth', kind: 'textile', name: 'מפה', active: true }, { id: 'hibar', kind: 'table', name: 'שולחן בר', active: true }],
  events: [], profiles: [], orders: [], spec_deliveries: [], visualizations: [], email_codes: [],
});
db.keys = { email_codes: 'email', profiles: 'id' };
for (const f of ['api', 'advise', 'visualize']) { loading = f; await import(`../supabase/functions/${f}/index.ts`); assert.ok(handlers[f], f + ' loaded'); }
const quiet = { log: console.log, error: console.error }; console.log = () => {}; console.error = () => {};
db.latency = 15; // every query waits 15 ms, about a round trip from the function to the database

const timings: Record<string, number[]> = {};
async function call(fn: string, body: unknown, ip: string) {
  const t = performance.now();
  const r = await handlers[fn](new Request('https://fake.supabase.co/functions/v1/' + fn, { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: JSON.stringify(body) }));
  const key = fn + ' ' + ((body as any).action || ((body as any).clear ? 'clear' : (body as any).size ? 'size' : (body as any).chat ? 'chat' : 'picture'));
  (timings[key] ||= []).push(performance.now() - t);
  return { status: r.status, body: await r.json() };
}
// a minute passes: every time in the database moves back 60 seconds
const minutePasses = () => { for (const rows of Object.values(db.tables) as Row[][]) for (const r of rows || []) for (const k of ['at', 'created_at', 'sent_at']) if (r[k]) r[k] = new Date(Date.parse(r[k]) - 60e3).toISOString(); };
const future = new Date(Date.now() + 40 * 864e5).toISOString().slice(0, 10);
const PLACE = '/9j/' + 'A'.repeat(796);
const REF = (name: string, qty: number) => ({ name, desc: 'תיאור', qty, data: '/9j/' + 'B'.repeat(796), mime: 'image/jpeg' });
const APP = [{ q: 'איזה אירוע?', a: 'ברית', by: 'app' }, { q: 'כמה אורחים?', a: '60', by: 'app' }];
const tickets: { ticket: string; ip: string }[] = [];
const results = { codeOk: 0, verified: 0, eventsOk: 0, events429: 0, chatOk: 0, picturesOk: 0, pictures429: 0, specsOk: 0, dupAnswers: 0, specErrors: [] as string[] };

async function customer(i: number, kind: 'plain' | 'double' | 'retry' | 'hammer') {
  const ip = '10.20.' + Math.floor(i / 200) + '.' + (i % 200 + 1), email = `guest${i}@example.com`, s = 's' + i;
  const j = await call('api', { action: 'join', email, phone: '0501234567', session: s }, ip);
  if (j.status === 200) results.codeOk++;
  const mail = out.mail.filter((m) => (m.to || []).includes(email)).at(-1);
  const code = String(mail?.text || '').match(/\b\d{6}\b/)?.[0];
  const v = await call('api', { action: 'verify', email, code, session: s }, ip);
  if (v.status !== 200) return;
  results.verified++;
  const ticket = v.body.ticket as string; tickets.push({ ticket, ip });
  for (let k = 0; k < 12; k++) { const e = await call('api', { action: 'event', name: 'screen', session: s, props: { s: 'step' + k } }, ip); if (e.status === 200) results.eventsOk++; else results.events429++; }
  await call('advise', { ticket, size: true, place: PLACE, guests: 60, session: s }, ip);
  for (let k = 0; k < 3; k++) { const c = await call("advise", { ticket, chat: true, guests: 60, session: s, turns: [...APP, ...Array.from({ length: k }, (_, x) => ({ q: 'שאלה ' + x + '?', a: 'כן', by: 'ai' }))] }, ip); if (c.status === 200) results.chatOk++; }
  const pic = (o: Row = {}) => call('visualize', { ticket, place: PLACE, aspect: '4:3', job: uuid(), refs: [REF('שולחן', 6), REF('כיסא', 48)], items: 'שולחנות וכיסאות', style: 'בוהו', ...o }, ip);
  const count = (r: { status: number }) => { if (r.status === 200) results.picturesOk++; else if (r.status === 429) results.pictures429++; };
  count(await call('visualize', { ticket, clear: true, job: uuid(), place: PLACE }, ip));
  if (kind === 'hammer') (await Promise.all(Array.from({ length: 20 }, () => pic()))).forEach(count); // 20 taps at once
  else { count(await pic()); count(await pic()); }
  const order = { guests: 60, area: 'center', address: 'רחוב הדקל 5, תל אביב', event_date: future, style: 'בוהו', lines: [{ id: 'ch1', q: 60 }, { id: 'tb1', q: 6 }] };
  const key = uuid(), send = () => call('api', { action: 'order', ticket, order_key: key, order }, ip);
  const answers = kind === 'double' ? await Promise.all([send(), send()]) : kind === 'retry' ? [await send(), await send()] : [await send()];
  for (const a of answers) { if (a.status !== 200) results.specErrors.push(a.status + ' ' + JSON.stringify(a.body)); else if (a.body.duplicate) results.dupAnswers++; }
  if (answers.some((a) => a.status === 200)) results.specsOk++;
}

const t0 = performance.now();
const KINDS = ['plain', 'double', 'retry', 'plain', 'hammer'] as const;
for (let minute = 0; minute < 10; minute++) {
  await Promise.all(KINDS.map((k, x) => customer(minute * 5 + x, k)));
  minutePasses();
}
const runMs = performance.now() - t0;
let peakMs = 0;

// ---- what must hold ----
const N = 50, orders = db.tables.orders as Row[];
const deliveries = (ch: string) => (db.tables.spec_deliveries as Row[]).filter((d) => d.channel === ch && d.ok).length;
const repMails = out.mail.filter((m) => (m.to || []).includes('rep@caesar.test')).length;
assert.equal(results.codeOk, N, 'every customer got a sign-up code');
assert.equal(results.verified, N, 'every code worked');
assert.equal(results.specErrors.length, 0, 'no spec refused: ' + results.specErrors.slice(0, 3).join(' | '));
assert.equal(results.specsOk, N); assert.equal(orders.length, N, 'one spec per customer, none twice');
assert.equal(new Set(orders.map((o) => o.id)).size, N);
assert.equal(results.dupAnswers, 20, 'every second tap and every retry was answered as the same spec');
assert.equal(repMails, N, 'the rep got each spec once'); assert.equal(deliveries('rep_mail'), N);
assert.equal(deliveries('customer_mail'), N, 'each customer got one copy'); assert.equal(out.crm, N, 'the CRM got each spec once');
assert.equal(results.chatOk, N * 3, 'no chat turn refused on a busy day');
const vizRows = db.tables.visualizations as Row[];
const perCustomer = new Map<string, number>(); for (const r of vizRows) perCustomer.set(r.who, (perCustomer.get(r.who) || 0) + 1);
assert.ok(Math.max(...perCustomer.values()) <= 15, 'nobody went past 15 pictures: ' + Math.max(...perCustomer.values()));
assert.ok(results.pictures429 >= 10 * 6, 'each hammering customer was stopped at 15 (' + results.pictures429 + ' refused)');
assert.ok(out.picture <= vizRows.length + vizRows.filter((r) => /second/.test(String(r.provider))).length, 'no paid picture without a counted slot');

// ---- the peak: all 50 customers send a second spec in the same second ----
{
  const mailsBefore = out.mail.length, crmBefore = out.crm;
  const order = { guests: 80, area: 'sharon', address: 'רחוב האלון 3, קיסריה', event_date: future, style: 'כפרי', lines: [{ id: 'ch1', q: 80 }, { id: 'tb1', q: 8 }] };
  const t = performance.now();
  const peak = await Promise.all(tickets.map((c) => call('api', { action: 'order', ticket: c.ticket, order_key: uuid(), order }, c.ip)));
  peakMs = performance.now() - t;
  assert.equal(peak.filter((r) => r.status === 200).length, N, 'all 50 saved: ' + peak.filter((r) => r.status !== 200).map((r) => r.status + JSON.stringify(r.body)).slice(0, 2).join(' '));
  assert.equal(orders.length, 2 * N);
  assert.equal(out.crm - crmBefore, N); assert.equal(out.mail.length - mailsBefore, 2 * N, 'one rep mail and one customer copy each');
}

// ---- the site-wide picture cap under a burst at the end of the day ----
const before = out.picture;
const who = uuid(); db.tables.profiles.push({ id: who, verified: true });
const at = new Date(Date.now() - 3600e3).toISOString();
const used = vizRows.length;
for (let i = used; i < 495; i++) vizRows.push({ id: nextId('visualizations'), who: 'filler' + (i % 400), provider: 'gemini:styled', ms: 1, ok: true, at });
const late: { ticket: string }[] = [];
for (let i = 0; i < 20; i++) { const j = await call('api', { action: 'join', email: `late${i}@example.com`, phone: '0501234567', session: 'l' + i }, '10.30.0.' + (i + 1)); const code = String(out.mail.filter((m) => (m.to || []).includes(`late${i}@example.com`)).at(-1)?.text || '').match(/\b\d{6}\b/)?.[0]; const v = await call('api', { action: 'verify', email: `late${i}@example.com`, code, session: 'l' + i }, '10.30.0.' + (i + 1)); if (j.status === 200 && v.status === 200) late.push({ ticket: v.body.ticket }); }
const burst = await Promise.all(late.map((c, i) => call('visualize', { ticket: c.ticket, clear: true, job: uuid(), place: PLACE }, '10.30.0.' + (i + 1))));
const made = burst.filter((r) => r.status === 200).length;
assert.equal(late.length, 20);
assert.equal(made, 5, '20 customers at once with 5 pictures left in the day: exactly 5 made');
assert.equal(out.picture - before, 5, 'and exactly 5 paid calls');
assert.ok(burst.filter((r) => r.status !== 200).every((r) => r.status === 429));

console.log = quiet.log; console.error = quiet.error;
if (process.env.LOAD_REPORT) {
  const row = (k: string) => { const a = timings[k].slice().sort((x, y) => x - y), p = (q: number) => a[Math.min(a.length - 1, Math.floor(q * a.length))]; return `| ${k} | ${a.length} | ${Math.round(p(0.5))} | ${Math.round(p(0.95))} | ${Math.round(a.at(-1)!)} |`; };
  console.log('| call | count | median ms | 95% ms | slowest ms |\n|---|---|---|---|---|\n' + Object.keys(timings).sort().map(row).join('\n'));
  console.log(JSON.stringify({ runMs: Math.round(runMs), peakMs: Math.round(peakMs), ...results, specErrors: results.specErrors.length, orders: orders.length, repMails, crm: out.crm, paidPictures: out.picture, countChecks: out.count, textCalls: out.text, vizRows: used, events: (db.tables.events as Row[]).length }));
}
quiet.log('busy day: 50 customers in 10 minutes, every spec once, caps held (pictures 15 each, 500 a day)');
