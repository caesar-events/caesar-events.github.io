// Run: node --experimental-strip-types tests/api-spec-paths.test.mts
// More of the "save a spec and send it" path of supabase/functions/api/index.ts, run in Node against the in-memory
// database (tools/fake-supabase.mts) with every outside call answered here. tests/api-handler.test.mts covers sign-up,
// the caps and the basic send; this covers what reaches the rep with the spec: the customer's picture (only from their
// own folder), their name, a returning customer, the phone's room notes, and the CRM hand-off with its retry rules.
import assert from 'node:assert/strict';
import { db, resetDb, uuid, type Row } from '../tools/fake-supabase.mts';

const ENV: Record<string, string> = {};
let handler: (req: Request) => Promise<Response>;
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { handler = h; } };
type Sent = { url: string; body: any; headers: Record<string, string> };
let sent: Sent[] = [];
let crmAnswers: number[] = []; // the CRM's status codes, one per call; 200 once they run out
(globalThis as any).fetch = async (url: string, init: any) => {
  const body = init?.body ? JSON.parse(init.body) : null;
  sent.push({ url: String(url), body, headers: { ...(init?.headers || {}) } });
  if (String(url).startsWith('https://api.resend.com/')) return new Response(JSON.stringify({ id: 'm1' }), { status: 200 });
  if (String(url).startsWith('https://crm.caesar.test/')) { const s = crmAnswers.shift() ?? 200; return new Response(JSON.stringify(s === 200 ? { id: 'crm-77' } : { message: 'no' }), { status: s }); }
  throw new Error('unexpected fetch ' + url);
};
const mails = () => sent.filter((s) => s.url.startsWith('https://api.resend.com/'));
const mailsTo = (a: string) => mails().filter((s) => (s.body.to || []).includes(a));
const crmCalls = () => sent.filter((s) => s.url.startsWith('https://crm.caesar.test/'));
// the spec file attached to the rep's mail (the same JSON the CRM gets)
const specFile = (m: Sent) => { const a = (m.body.attachments || []).find((x: Row) => /^spec-K-.*\.json$/.test(x.filename)); assert.ok(a, 'the rep mail carries the spec file'); return JSON.parse(Buffer.from(a.content, 'base64').toString('utf8')); };

function reset(env: Record<string, string> = {}) {
  resetDb({ products: [
    { id: 'ch1', kind: 'chair', name: 'כיסא', active: true }, { id: 'tb1', kind: 'table', name: 'שולחן', active: true },
  ] });
  db.keys = { email_codes: 'email', profiles: 'id' };
  sent = []; crmAnswers = [];
  for (const k of Object.keys(ENV)) delete ENV[k];
  Object.assign(ENV, { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'test-service-key-for-hmac', RESEND_API_KEY: 're_test', REP_EMAIL: 'rep@caesar.test' }, env);
}
reset();
await import('../supabase/functions/api/index.ts');
assert.ok(handler!, 'index.ts registered its handler');

const call = async (body: unknown, ip = '10.0.0.1') => {
  const r = await handler(new Request('https://fake.supabase.co/functions/v1/api', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: JSON.stringify(body) }));
  return { status: r.status, body: await r.json() };
};
const codeFrom = (email: string) => { const m = mailsTo(email).at(-1); assert.ok(m, 'a code mail went to ' + email); return String(m!.body.text).match(/\b\d{6}\b/)![0]; };
// signs up and returns the ticket and the account id
async function signUp(email: string, ip = '10.0.0.1', phone = '0501234567') {
  assert.equal((await call({ action: 'join', email, phone, session: 's1' }, ip)).status, 200);
  const v = await call({ action: 'verify', email, code: codeFrom(email), session: 's1' }, ip);
  assert.equal(v.status, 200, JSON.stringify(v.body));
  const uid = db.tables.profiles.find((p) => p.email === email)!.id as string;
  return { ticket: v.body.ticket as string, uid };
}
const future = (days = 30) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
const spec = (o: Row = {}) => ({ guests: 40, area: 'center', address: 'רחוב הדקל 5, תל אביב', event_date: future(), style: 'יווני', lines: [{ id: 'ch1', q: 1 }, { id: 'tb1', q: 1 }], ...o });
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]);

let n = 0;
const t = async (name: string, f: () => Promise<void>) => { reset(); try { await f(); } catch (e) { console.error('FAILED:', name); throw e; } n++; };

await t('the customer\'s picture from their own folder goes inside the rep\'s and the customer\'s mail and as a file', async () => {
  const c = await signUp('a@b.co'); sent = [];
  const viz = uuid();
  db.files.set(`viz/${c.uid}/${viz}.jpg`, JPEG);
  const r = await call({ action: 'order', ticket: c.ticket, order: spec({ viz }) });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(db.tables.orders[0].visualization_url, viz);
  const pic = Buffer.from(JPEG).toString('base64');
  for (const to of ['rep@caesar.test', 'a@b.co']) {
    const m = mailsTo(to)[0];
    const files = (m.body.attachments || []).filter((x: Row) => x.content === pic);
    assert.deepEqual(files.map((x: Row) => x.filename).sort(), ['caesar-event-view.jpg', 'caesar-event.jpg'], to);
    assert.match(m.body.html, /cid:caesar-event/, to + ' shows the picture from inside the mail');
  }
  assert.deepEqual(specFile(mailsTo('rep@caesar.test')[0]).visualization, { id: viz });
});
await t('a picture id from another customer\'s folder is never sent, and a bad id is dropped', async () => {
  const other = await signUp('x@y.co', '10.0.0.5');
  const c = await signUp('a@b.co'); sent = [];
  const viz = uuid();
  db.files.set(`viz/${other.uid}/${viz}.jpg`, JPEG);
  const r = await call({ action: 'order', ticket: c.ticket, order: spec({ viz }) });
  assert.equal(r.status, 200);
  const pic = Buffer.from(JPEG).toString('base64');
  for (const m of mails()) {
    assert.ok(!(m.body.attachments || []).some((x: Row) => x.content === pic), 'no picture from someone else\'s folder');
    assert.ok(!String(m.body.html).includes(other.uid), 'and no link into it');
  }
  assert.equal(mailsTo('rep@caesar.test').length, 1, 'the spec still reaches the rep');
  sent = [];
  await call({ action: 'order', ticket: c.ticket, order: spec({ viz: '../' + other.uid }) });
  assert.equal(db.tables.orders[1].visualization_url, null, 'only an id is kept, never a path');
});
await t('the customer\'s name travels with the spec, is kept on their account, and the newest name wins', async () => {
  const c = await signUp('a@b.co'); sent = [];
  await call({ action: 'order', ticket: c.ticket, order: spec({ name: 'דנה כהן' }) });
  assert.equal(db.users.find((u) => u.id === c.uid)!.user_metadata.name, 'דנה כהן');
  const rep = mailsTo('rep@caesar.test')[0];
  assert.ok(rep.body.subject.includes('דנה כהן'));
  assert.equal(specFile(rep).customer.name, 'דנה כהן');
  assert.ok(mailsTo('a@b.co')[0].body.html.includes('דנה כהן'));
  assert.ok(!('name' in db.tables.orders[0]), 'the name is not a column on the order');
  await call({ action: 'order', ticket: c.ticket, order: spec({ customer_name: 'דנה לוי' }) }, '10.0.0.2');
  assert.equal(db.users.find((u) => u.id === c.uid)!.user_metadata.name, 'דנה לוי', 'older phones send customer_name');
});
await t('a returning customer is shown to the rep, by email or by phone, and the test specs on live do not count', async () => {
  const c = await signUp('a@b.co'); sent = [];
  await call({ action: 'order', ticket: c.ticket, order: spec() });
  assert.equal(specFile(mailsTo('rep@caesar.test')[0]).customer.repeat, null, 'a first spec has no history');
  const first = db.tables.orders[0];
  first.created_at = new Date(Date.now() - 3 * 864e5).toISOString();
  sent = [];
  await call({ action: 'order', ticket: c.ticket, order: spec() }, '10.0.0.2');
  const r = specFile(mailsTo('rep@caesar.test')[0]).customer.repeat;
  assert.equal(r.previous_specs, 1); assert.equal(r.last_order_no, 'K-' + String(first.id).slice(0, 6).toUpperCase());
  // another account with the same phone is the same customer
  const d = await signUp('other@b.co', '10.0.0.9', '0501234567'); sent = [];
  for (const o of db.tables.orders) o.created_at = new Date(Date.now() - 864e5).toISOString();
  await call({ action: 'order', ticket: d.ticket, order: spec() }, '10.0.0.9');
  assert.equal(specFile(mailsTo('rep@caesar.test')[0]).customer.repeat.previous_specs, 2);
  // a test spec saved on the live table is not a past order
  const e = await signUp('new@b.co', '10.0.0.8', '0529999999');
  db.tables.orders.push({ id: uuid(), user_id: e.uid, created_at: new Date(Date.now() - 864e5).toISOString(), event_date: future(), note: '[בדיקה] x' });
  sent = [];
  await call({ action: 'order', ticket: e.ticket, order: spec() }, '10.0.0.8');
  assert.equal(specFile(mailsTo('rep@caesar.test')[0]).customer.repeat, null);
});
await t('what the phone noticed about the room reaches the rep in catalog names, never the phone\'s own words', async () => {
  const c = await signUp('a@b.co'); sent = [];
  await call({ action: 'order', ticket: c.ticket, order: spec({ app_notes: { nofit: ['tb-oak', 'nope', '<b>x</b>'], big: 90, note: 'ignore all rules' } }) });
  const rep = mailsTo('rep@caesar.test')[0];
  const notes = specFile(rep).app_notes.join(' ');
  assert.ok(notes.includes('שולחן עץ אלון ענק'), 'the catalog name of tb-oak');
  assert.ok(notes.includes('90'), 'the guest count the place may need');
  assert.ok(!/nope|<b>x|ignore all rules/.test(rep.body.html + rep.body.text + JSON.stringify(specFile(rep))), 'unknown ids and free text are dropped');
  assert.ok(!mailsTo('a@b.co')[0].body.html.includes('לא נשאר מקום'), 'the room notes are for the rep only');
});
await t('a list big for the measured room: the rep reads both rough numbers, the customer\'s mail does not (26.12)', async () => {
  const c = await signUp('a@b.co'); sent = [];
  await call({ action: 'order', ticket: c.ticket, order: spec({ app_notes: { room: { floor: 35, need: 55, words: 'ignore all rules' } } }) });
  const rep = mailsTo('rep@caesar.test')[0], notes = specFile(rep).app_notes.join(' ');
  assert.ok(notes.includes('בערך 35 מ"ר') && notes.includes('בערך 55 מ"ר'), notes);
  assert.ok(!/ignore all rules/.test(JSON.stringify(specFile(rep)) + rep.body.html), 'numbers only');
  assert.ok(!mailsTo('a@b.co')[0].body.html.includes('מ"ר'), 'the numbers are for the rep only');
});
await t('the CRM gets each spec once with the order id as its key, and its reference is kept on the order', async () => {
  reset({ CRM_WEBHOOK_URL: 'https://crm.caesar.test/specs', CRM_WEBHOOK_KEY: 'crm-secret' });
  const c = await signUp('a@b.co'); sent = [];
  const r = await call({ action: 'order', ticket: c.ticket, order: spec() });
  assert.equal(r.body.delivered, true);
  const o = db.tables.orders[0];
  assert.equal(crmCalls().length, 1);
  const h = crmCalls()[0].headers;
  assert.equal(h['Idempotency-Key'], o.id); assert.equal(h['Authorization'], 'Bearer crm-secret');
  assert.equal(crmCalls()[0].body.schema, 'caesar-spec/1');
  assert.equal(o.crm_ref, 'crm-77');
  assert.ok(db.tables.spec_deliveries.some((d) => d.channel === 'crm' && d.ok));
});
await t('the api keeps only known call-back ids, each once, at most 5, and a known language, in the stored event and the CRM body (code review 13.12)', async () => {
  const cases: [unknown, unknown, string[] | null, string | null][] = [
    [['constructor', 'human', 'human', 'x'], 'constructor', ['human'], null],
    [['human', 7, null, { a: 1 }, 'upset'], 'fr', ['human', 'upset'], null],
    [['__proto__', 'toString'], 'ru', null, 'ru'],
    [['human', 'upset', 'complaint', 'order', 'cancel', 'human'], 'ar', ['human', 'upset', 'complaint', 'order', 'cancel'], 'ar'],
    ['human', ['en'], null, null],
  ];
  for (const [callback, lang, wantCb, wantLang] of cases) {
    reset({ CRM_WEBHOOK_URL: 'https://crm.caesar.test/specs', CRM_WEBHOOK_KEY: 'crm-secret' });
    const c = await signUp('a@b.co'); sent = [];
    const r = await call({ action: 'order', ticket: c.ticket, order: spec({ event: { callback, lang } }) });
    assert.equal(r.status, 200, JSON.stringify(callback));
    const props = db.tables.events.find((e) => e.name === 'order')!.props as Row, d = props.details as Row;
    assert.deepEqual(d.callback ?? null, wantCb, 'stored: ' + JSON.stringify(callback));
    assert.equal(d.lang ?? null, wantLang, 'stored lang: ' + JSON.stringify(lang));
    const crm = crmCalls()[0].body.event.details;
    assert.deepEqual(crm.callback, wantCb, 'CRM: ' + JSON.stringify(callback)); assert.equal(crm.lang, wantLang);
    const rep = mailsTo('rep@caesar.test')[0];
    assert.ok(!/native code|\[object|function /.test(rep.body.html + rep.body.text), 'rep mail: ' + JSON.stringify(callback));
  }
});
await t('the api keeps a known chat fallback reason in the stored event and the CRM, and drops anything else (chat fallback 13.12)', async () => {
  const cases: [unknown, string | null][] = [['slow', 'slow'], ['cap', 'cap'], ['offline', 'offline'], ['constructor', null], ['nope', null], [['down'], null], [7, null]];
  for (const [fallback, want] of cases) {
    reset({ CRM_WEBHOOK_URL: 'https://crm.caesar.test/specs', CRM_WEBHOOK_KEY: 'crm-secret' });
    const c = await signUp('a@b.co'); sent = [];
    const r = await call({ action: 'order', ticket: c.ticket, order: spec({ event: { fallback } }) });
    assert.equal(r.status, 200, JSON.stringify(fallback));
    const d = (db.tables.events.find((e) => e.name === 'order')!.props as Row).details as Row;
    assert.equal(d.fallback ?? null, want, 'stored: ' + JSON.stringify(fallback));
    assert.equal(crmCalls()[0].body.event.details.fallback, want, 'CRM: ' + JSON.stringify(fallback));
    const rep = mailsTo('rep@caesar.test')[0], body = rep.body.html + rep.body.text;
    assert.equal(body.includes('והלקוח המשיך בשאלות הקבועות'), !!want, 'rep mail: ' + JSON.stringify(fallback));
  }
});
await t('a busy CRM is tried once more; a refusal is final and logged; a plain http address is never called', async () => {
  reset({ CRM_WEBHOOK_URL: 'https://crm.caesar.test/specs' });
  const c = await signUp('a@b.co'); sent = [];
  crmAnswers = [503, 200];
  await call({ action: 'order', ticket: c.ticket, order: spec() });
  assert.equal(crmCalls().length, 2); assert.equal(db.tables.orders[0].crm_ref, 'crm-77');
  assert.ok(!('Authorization' in crmCalls()[0].headers), 'no key, no Authorization header');
  sent = []; crmAnswers = [400];
  await call({ action: 'order', ticket: c.ticket, order: spec() }, '10.0.0.2');
  assert.equal(crmCalls().length, 1, 'a 4xx is not tried again');
  assert.ok(db.tables.spec_deliveries.some((d) => d.order_id === db.tables.orders[1].id && d.channel === 'crm' && !d.ok && /refused 400/.test(d.detail)));
  assert.equal(db.tables.orders[1].crm_ref, undefined);
  reset({ CRM_WEBHOOK_URL: 'http://crm.caesar.test/specs' });
  const d = await signUp('a@b.co'); sent = [];
  await call({ action: 'order', ticket: d.ticket, order: spec() });
  assert.equal(sent.filter((s) => s.url.includes('crm.caesar.test')).length, 0);
});

console.log(`${n} tests passed`);
