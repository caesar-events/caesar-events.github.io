// Run: node --experimental-strip-types tests/rep-desk-e2e.test.mts
// The rep's side end to end, offline: customers send specs through the api function, the rep opens the back office (admin
// function) and the desk shows each one as new, called or waiting; a spec whose rep mail failed is marked, and "send again"
// is safe to press twice. Both functions run in Node against one in-memory database (tools/fake-supabase.mts); every mail
// goes to a fake Resend here. The desk's own words (STS, FU, the "mail not sent" tag) are read from admin.html, so the test
// says what the rep reads on the screen.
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

// the desk's words, from admin.html
const html = readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
const obj = (name: string) => Function(`return ${html.match(new RegExp(`const ${name}=(\\{[^}]*\\})`))![1]}`)() as Record<string, string>;
const STS = obj('STS'), FU = obj('FU');
const desk = async () => {
  const o = await post('admin', { action: 'orders' }, { admin: true });
  assert.equal(o.status, 200, JSON.stringify(o.body));
  const d = await post('api', { action: 'admin_deliveries', ids: o.body.orders.map((x: any) => x.id) }, { admin: true });
  assert.equal(d.status, 200, JSON.stringify(d.body));
  // what each card says: its state, the call state when tracking is on, and the "mail not sent" tag (deskFail in admin.html)
  return Object.fromEntries(o.body.orders.map((x: any) => {
    const dv = d.body.deliveries[x.id];
    return [x.no, { id: x.id, state: STS[x.status], call: o.body.tracking ? FU[(x.track && x.track.follow_up) || ''] : undefined, mailFailed: !!(dv && !(dv.rep_mail && dv.rep_mail.ok)) }];
  }));
};
const ageDeliveries = (mins: number) => { for (const r of db.tables.spec_deliveries) r.at = new Date(Date.now() - mins * 60e3).toISOString(); };

let n = 0;
const t = async (name: string, fn: () => Promise<void>) => { try { await fn(); n++; } catch (e) { console.error = quiet; console.error('FAIL: ' + name); throw e; } };

let A = '', B = '', C = '';
await t('three specs arrive; the one sent while the mail service was down is saved and marked on the desk', async () => {
  const t1 = await customer('a@b.co', '10.1.0.1'), t2 = await customer('c@d.co', '10.1.0.2'), t3 = await customer('e@f.co', '10.1.0.3');
  A = (await order(t1, '10.1.0.1', 3)).body.no;
  mailStatus = 500; const r = await order(t2, '10.1.0.2', 10); mailStatus = 200;
  assert.equal(r.status, 200); assert.equal(r.body.delivered, false, 'the phone is told it did not reach Caesar yet');
  B = r.body.no;
  ageDeliveries(30); // B's failed tries are older than the order sweep's own window by the time C comes
  C = (await order(t3, '10.1.0.3', 20)).body.no;
  const d = await desk();
  assert.deepEqual([d[A].state, d[B].state, d[C].state], [STS.new, STS.new, STS.new], 'all three wait for a quote');
  assert.deepEqual([d[A].call, d[B].call, d[C].call], [FU[''], FU[''], FU['']], 'nobody has called yet');
  assert.equal(STS.new, 'מחכה לטיפול'); assert.equal(FU[''], 'עוד לא דיברו');
});

await t('the next good spec carried the stuck one to the rep; the desk tag clears by itself', async () => {
  const d = await desk();
  assert.equal(d[B].mailFailed, false, 'B reached the rep with C (the order sweep)');
  assert.equal(toRep().filter((m) => m.key === `spec/${d[B].id}/rep_mail`).length >= 2, true, 'same key as its first try');
});

await t('a spec whose rep mail still failed shows "המפרט לא הגיע למייל המכירות", and "send again" delivers it once', async () => {
  const t4 = await customer('g@h.co', '10.1.0.4');
  mailStatus = 500; const no = (await order(t4, '10.1.0.4', 5)).body.no; mailStatus = 200;
  let d = await desk();
  assert.equal(d[no].mailFailed, true);
  assert.ok(html.includes('המפרט לא הגיע למייל המכירות'), 'the tag the rep reads (UX 29.12: "the sales mailbox", the salesperson is the rep)');
  const before = toRep().length;
  const r1 = await post('api', { action: 'admin_redeliver', id: d[no].id, channels: ['rep_mail'] }, { admin: true });
  assert.equal(r1.body.sent.rep_mail, true);
  assert.equal(toRep().length, before + 1, 'one copy');
  // pressed again (a second tab, or the page hadn't refreshed): nothing more goes out
  const r2 = await post('api', { action: 'admin_redeliver', id: d[no].id, channels: ['rep_mail'] }, { admin: true });
  assert.deepEqual([r2.body.sent.rep_mail, r2.body.already], [true, ['rep_mail']]);
  assert.equal(toRep().length, before + 1, 'still one copy');
  d = await desk(); assert.equal(d[no].mailFailed, false, 'the tag is gone');
  // later, a real "send me another copy" still works, with its own key
  ageDeliveries(11);
  const r3 = await post('api', { action: 'admin_redeliver', id: d[no].id, channels: ['rep_mail'] }, { admin: true });
  assert.equal(r3.body.sent.rep_mail, true); assert.equal(toRep().length, before + 2);
  assert.ok(toRep().at(-1)!.key.startsWith(`spec/${d[no].id}/rep_mail/again-`));
});

await t('two presses at the same moment send one copy', async () => {
  const t5 = await customer('i@j.co', '10.1.0.5');
  mailStatus = 500; const no = (await order(t5, '10.1.0.5', 6)).body.no; mailStatus = 200;
  const id = (await desk())[no].id, before = toRep().length;
  let open: () => void = () => {}; slow = new Promise((r) => { open = r; });
  const p1 = post('api', { action: 'admin_redeliver', id, channels: ['rep_mail'] }, { admin: true });
  await new Promise((r) => setTimeout(r, 20));
  const p2 = post('api', { action: 'admin_redeliver', id, channels: ['rep_mail'] }, { admin: true });
  const second = await p2; open(); slow = null; const first = await p1;
  assert.equal(second.body.busy, true, 'the second press is told it is already on its way');
  assert.equal(first.body.sent.rep_mail, true);
  assert.equal(toRep().length, before + 1);
  assert.ok(html.includes('המפרט כבר בדרך לנציג.') && html.includes('המפרט כבר נשלח לנציג לפני כמה דקות. לא הגיע? נסו שוב בעוד 10 דקות.'), 'the desk says so in words');
});

await t('two back-office servers: a press while the other server is sending is told it is on its way (the claim row)', async () => {
  const t6 = await customer('k@l.co', '10.1.0.6');
  mailStatus = 500; const no = (await order(t6, '10.1.0.6', 7)).body.no; mailStatus = 200;
  const id = (await desk())[no].id, before = toRep().length;
  // the other server holds the claim: its row is in the table, its memory is not ours
  db.tables.spec_resends.push({ order_id: id, at: new Date().toISOString() });
  const r = await post('api', { action: 'admin_redeliver', id, channels: ['rep_mail'] }, { admin: true });
  assert.equal(r.body.busy, true, 'told it is already on its way');
  assert.equal(toRep().length, before, 'no second copy');
  assert.equal(db.tables.spec_resends.filter((x: any) => x.order_id === id).length, 1, 'the other server\'s claim is left alone');
  // that server died mid-send: after two minutes its claim no longer blocks, and ours is cleared after the send
  db.tables.spec_resends.find((x: any) => x.order_id === id).at = new Date(Date.now() - 3 * 60e3).toISOString();
  const r2 = await post('api', { action: 'admin_redeliver', id, channels: ['rep_mail'] }, { admin: true });
  assert.equal(r2.body.sent.rep_mail, true); assert.equal(toRep().length, before + 1);
  assert.equal(db.tables.spec_resends.filter((x: any) => x.order_id === id).length, 0, 'no claim left behind');
});

await t('before the claim table exists (migration not run), "send again" still works as today', async () => {
  const t7 = await customer('m@n.co', '10.1.0.7');
  mailStatus = 500; const no = (await order(t7, '10.1.0.7', 8)).body.no; mailStatus = 200;
  const id = (await desk())[no].id, before = toRep().length;
  db.failOn = { table: 'spec_resends' };
  try {
    const r = await post('api', { action: 'admin_redeliver', id, channels: ['rep_mail'] }, { admin: true });
    assert.equal(r.body.sent.rep_mail, true); assert.equal(toRep().length, before + 1);
  } finally { db.failOn = {}; }
});

await t('the rep works the list: called, quote sent, closed; the desk shows each state', async () => {
  let d = await desk();
  const tr = await post('admin', { action: 'order_track', id: d[A].id, fields: { follow_up: 'in_talk', handler: 'דנה' } }, { admin: true });
  assert.equal(tr.status, 200, JSON.stringify(tr.body));
  await post('admin', { action: 'order_track', id: d[B].id, fields: { follow_up: 'no_answer', callback_on: future(1) } }, { admin: true });
  assert.equal((await post('admin', { action: 'order_status', id: d[A].id, status: 'confirmed' }, { admin: true })).status, 200);
  assert.equal((await post('admin', { action: 'order_status', id: d[C].id, status: 'paid' }, { admin: true })).status, 200);
  d = await desk();
  assert.deepEqual([d[A].state, d[A].call], ['חזרו ללקוח', 'דיברו, ממשיכים']);
  assert.deepEqual([d[B].state, d[B].call], ['מחכה לטיפול', 'לא ענו, לחזור']);
  assert.equal(d[C].state, 'ההזמנה נסגרה');
  // nothing on the rep's side ever mailed a customer
  assert.equal(sent.filter((m) => !m.to.includes('rep@caesar.test') && !/\b\d{6}\b/.test(m.text) && !/המפרט/.test(m.text)).length, 0);
});

console.error = quiet;
console.log(`rep desk end to end: ${n} checks`);
