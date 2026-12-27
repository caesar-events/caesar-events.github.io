// Run: node --experimental-strip-types tests/golden-path.test.mts
// One customer's whole way through the real server functions, in Hebrew and in English, with only the outside world faked:
// the picture and chat model (Google Gemini) and the mail service (Resend) are answered here, and the database and storage
// are the in-memory fake (tools/fake-supabase.mts). The other handler tests check each function alone; this one checks
// that what one function hands on is what the next one takes:
//   1. sign-up code   api join, the code read from the mail, api verify -> the ticket every other call carries
//   2. chat           advise chat turn: the model asks one question; the finishing turn picks a table and a chair
//   3. list           the pick becomes the engine input, the way the app sends it (engine: 1)
//   4. picture        visualize empties the place, then draws the event; the picture is kept in the customer's folder
//   5. send order     api order with the picture's id -> the order row, the rep's mail and the customer's confirmation
// Sign-up comes before the chat because advise answers only a signed-up, verified customer (the app asks for the code
// before its questions). Each step stops the run with the step's name and language if anything in it is wrong.
import assert from 'node:assert/strict';
import { db, resetDb, uuid, type Row } from '../tools/fake-supabase.mts';
import { white } from '../supabase/functions/advise/guard.ts';

const KEY = 'test-service-key-for-hmac';
const REP = 'rep@caesar.test';
const ENV: Record<string, string> = {};
let slot: ((req: Request) => Promise<Response>) | null = null;
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { slot = h; } };

// ---- the outside world ----
type Sent = { url: string; body: any };
let sent: Sent[] = [];
let chatAnswers: Row[] = []; // what the chat model answers, one entry per call, in order
const PNG = Buffer.from('golden path picture '.repeat(40)).toString('base64');
const modelText = (o: unknown) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(o) }] } }] }), { status: 200 });
(globalThis as any).fetch = async (url: string, init: any = {}) => {
  const u = String(url), body = init.body ? JSON.parse(init.body) : null;
  sent.push({ url: u, body });
  if (u.startsWith('https://api.resend.com/')) return new Response(JSON.stringify({ id: 'mail-' + sent.length }), { status: 200 });
  if (u.startsWith('https://generativelanguage.googleapis.com/')) {
    const prompt = JSON.stringify(body);
    if (prompt.includes('event stylist of')) { // the chat (advise)
      const next = chatAnswers.shift();
      if (!next) throw new Error('the chat model was asked more times than this run expected');
      return modelText(next);
    }
    if (/gemini-(2\.5-flash|flash-latest|3\.8-flash):generateContent/.test(u)) return modelText({ chairs_at_each_table: [8, 8, 8, 8, 8] }); // the floor count, when on
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: PNG } }] } }] }), { status: 200 });
  }
  if (new URL(u).hostname === 'caesarevents.com') return new Response(new Uint8Array(2000).fill(7), { status: 200, headers: { 'content-type': 'image/jpeg' } });
  return new Response(JSON.stringify({ id: 'crm-1' }), { status: 200 }); // the CRM, when set
};
const mailsTo = (a: string) => sent.filter((s) => s.url.startsWith('https://api.resend.com/') && (s.body.to || []).includes(a));
const modelCalls = () => sent.filter((s) => s.url.startsWith('https://generativelanguage.googleapis.com/'));

// ---- the three functions, each registered by its own import ----
Object.assign(ENV, { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: KEY, RESEND_API_KEY: 're_test', REP_EMAIL: REP, ADMIN_CODE: 'right-admin-code', GEMINI_API_KEY: 'g-test' });
const fns: Record<string, (req: Request) => Promise<Response>> = {};
for (const name of ['api', 'advise', 'visualize']) {
  slot = null;
  await import(`../supabase/functions/${name}/index.ts`);
  assert.ok(slot, name + ' registered its handler');
  fns[name] = slot!;
}
const call = async (fn: string, body: unknown) => {
  const r = await fns[fn](new Request('https://fake.supabase.co/functions/v1/' + fn, { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '10.0.0.7' }, body: JSON.stringify(body) }));
  const text = await r.text();
  let json: any; try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 200) }; }
  return { status: r.status, body: json };
};

db.serial.events = 0; db.serial.visualizations = 0; // growing ids in the real tables; the limits count rows up to their own id
function reset() {
  resetDb({
    products: [ // what the chat may pick from (the engine has its own catalog with the same ids)
      { id: 'tb-oak', kind: 'table', name: 'שולחן אלון', description: 'שולחן עץ מלבני', active: true, sort: 1 },
      { id: 'ch-louis', kind: 'chair', name: 'כיסא לואי', description: 'כיסא קלאסי', active: true, sort: 2 },
      { id: 'umb', kind: 'extra', name: 'שמשייה', description: 'צל', active: true, sort: 3 },
    ],
    profiles: [], email_codes: [], events: [], visualizations: [], orders: [], spec_deliveries: [],
  });
  db.keys = { email_codes: 'email', profiles: 'id' };
  sent = []; chatAnswers = [];
}

// ---- the run, one language at a time ----
type Lang = {
  lang: 'he' | 'en'; email: string; address: string;
  app: { q: string; a: string }[];       // the app's own fixed questions and the customer's answers
  ask: { ask: string; options: string[] }; // the model's one question
  free: string;                          // the customer's own words in answer to it: a worry and something Caesar does not supply
  reason: string;
};
const RUNS: Lang[] = [
  {
    lang: 'he', email: 'dana@example.com', address: 'רחוב הדקל 5, תל אביב',
    app: [{ q: 'איזה אירוע?', a: 'בר מצווה' }, { q: 'כמה אורחים?', a: '40' }, { q: 'איזה סגנון?', a: 'יווני' }],
    ask: { ask: 'יש משהו שמדאיג אתכם לגבי המקום?', options: ['לא', 'כן'] },
    free: 'אנחנו חוששים שירד גשם, ונביא דיג׳יי משלנו',
    reason: 'בחרנו שולחנות אלון עם כיסאות לואי שמתאימים לסגנון היווני.',
  },
  {
    lang: 'en', email: 'sam@example.com', address: 'Hadekel 5, Tel Aviv',
    app: [{ q: 'What is the event?', a: 'Bar mitzvah' }, { q: 'How many guests?', a: '40' }, { q: 'Which style?', a: 'Greek' }],
    ask: { ask: 'Is anything about the place worrying you?', options: ['No', 'Yes'] },
    free: 'We are worried it might rain, and we will bring our own DJ',
    reason: 'We chose oak tables with Louis chairs to suit the Greek style.',
  },
];

for (const L of RUNS) {
  const step = async (name: string, f: () => Promise<void>) => {
    try { await f(); } catch (e) {
      console.error(`GOLDEN PATH BROKEN (${L.lang}) at step "${name}"`);
      throw e;
    }
  };
  reset();
  let ticket = '', uid = '', pick: Row = {}, job = uuid(), no = '', orderId = '';
  const turns: Row[] = L.app.map((t) => ({ ...t, by: 'app' }));

  await step('1. sign-up code', async () => {
    const j = await call('api', { action: 'join', email: L.email, phone: '0501234567', session: 'gp-' + L.lang });
    assert.equal(j.status, 200, 'join: ' + JSON.stringify(j.body));
    const m = mailsTo(L.email).at(-1);
    assert.ok(m, 'a code mail went to the customer');
    const code = String(m!.body.text).match(/\b\d{6}\b/)?.[0];
    assert.ok(code, 'the code mail carries a 6-digit code');
    const v = await call('api', { action: 'verify', email: L.email, code, session: 'gp-' + L.lang });
    assert.equal(v.status, 200, 'verify: ' + JSON.stringify(v.body));
    ticket = v.body.ticket;
    assert.match(ticket, /^v2\.[0-9a-f-]{36}\.\d+\.[0-9a-f]{40}$/, 'verify hands back a v2 ticket');
    uid = ticket.split('.')[1];
    assert.equal(db.tables.profiles.find((p) => p.id === uid)?.verified, true, 'the customer is verified');
  });

  await step('2. chat', async () => {
    chatAnswers = [L.ask, { done: true, chair: 'ch-louis', table: 'tb-oak', extras: [], cloth: true, cloth_color: 'white', layout: 'rows', style: L.lang === 'he' ? 'יווני' : 'Greek', profile: { kind: 'mitzvah', time: 'evening', setting: 'outdoor' }, reason: L.reason }];
    const a = await call('advise', { ticket, chat: true, lang: L.lang, guests: 40, session: 'gp-' + L.lang, turns });
    assert.equal(a.status, 200, 'chat turn: ' + JSON.stringify(a.body));
    assert.equal(a.body.ask, L.ask.ask, 'the customer reads the model\'s question in their language');
    assert.ok(Array.isArray(a.body.options) && a.body.options.length >= 2, 'the question comes with buttons');
    if (L.lang === 'en') assert.ok(!/[א-ת]/.test(a.body.ask + a.body.options.join(' ')), 'an English customer gets no Hebrew in the question');
    turns.push({ q: a.body.ask, a: L.free, by: 'ai' });
    const f = await call('advise', { ticket, chat: true, finish: true, lang: L.lang, guests: 40, session: 'gp-' + L.lang, turns });
    assert.equal(f.status, 200, 'finishing turn: ' + JSON.stringify(f.body));
    assert.equal(f.body.done, true, 'the chat finishes');
    assert.deepEqual([f.body.table, f.body.chair], ['tb-oak', 'ch-louis'], 'the pick is from the catalog');
    assert.equal(f.body.reason, white(L.reason), 'the reason is in the customer\'s language, and white, never Greek (Noam 21.12)');
    assert.doesNotMatch(f.body.reason, /יוונ|Greek|греческ|يونان/i);
    assert.equal(chatAnswers.length, 0, 'the chat used exactly the two model answers');
    pick = f.body;
  });

  const engineInput = { guests: 40, event: { kind: 'mitzvah', time: 'evening', setting: 'outdoor', layout: 'rows', style: 'יווני' }, table: '', chair: '', cloth: 'style', tableware: 'ask', off: [], want: [], mine: [] };
  await step('3. list', async () => {
    engineInput.table = pick.table; engineInput.chair = pick.chair;
    assert.ok(engineInput.table && engineInput.chair, 'the engine input carries the chat\'s pick');
  });

  await step('4. picture', async () => {
    const before = modelCalls().length;
    const place = '/9j/' + 'A'.repeat(796);
    const c = await call('visualize', { ticket, clear: true, job: uuid(), place });
    assert.equal(c.status, 200, 'emptying the place: ' + JSON.stringify(c.body));
    const ref = (name: string, qty: number) => ({ name, desc: 'תיאור', qty, data: '/9j/' + 'B'.repeat(796), mime: 'image/jpeg' });
    const v = await call('visualize', { ticket, place, aspect: '4:3', job, refs: [ref('שולחן אלון', 5), ref('כיסא לואי', 40)], items: 'שולחנות אלון וכיסאות לואי', style: 'יווני' });
    assert.equal(v.status, 200, 'drawing: ' + JSON.stringify(v.body));
    assert.equal(v.body.id, job, 'the picture keeps the app\'s id');
    assert.ok(v.body.image, 'the phone gets the picture');
    assert.ok(db.files.has(`viz/${uid}/${job}.jpg`), 'the picture is kept in the customer\'s own folder');
    assert.ok(modelCalls().length > before, 'the picture model was called');
  });

  await step('5. send order', async () => {
    const order = {
      guests: 40, name: L.lang === 'he' ? 'דנה' : 'Sam', area: 'center', address: L.address,
      event_date: new Date(Date.now() + 40 * 864e5).toISOString().slice(0, 10), style: 'יווני', layout: 'rows', note: '',
      pay_method: 'apple', viz: job, engine: 1, engine_input: engineInput,
      event: { kind: 'mitzvah', time: 'evening', setting: 'outdoor', layout: 'rows', style: 'יווני', lang: L.lang === 'he' ? undefined : L.lang, answers: turns.map((t) => ({ q: t.q, a: t.a, ...(t.by === 'ai' ? { free: true } : {}) })) },
      lines: [{ id: 'tb-oak', q: 1, origin: 'auto' }, { id: 'ch-louis', q: 1, origin: 'auto' }],
    };
    const r = await call('api', { action: 'order', ticket, session: 'gp-' + L.lang, order });
    assert.equal(r.status, 200, 'order: ' + JSON.stringify(r.body));
    assert.equal(r.body.delivered, true, 'Caesar has the spec (rep mail sent)');
    assert.equal(r.body.mailed, true, 'the customer got a confirmation');
    assert.match(r.body.no, /^K-[0-9A-F]{6}$/);
    no = r.body.no; orderId = r.body.order_id;
  });

  await step('5a. the order row', async () => {
    assert.equal(db.tables.orders.length, 1, 'one order row');
    const o = db.tables.orders[0];
    assert.equal(o.id, orderId);
    assert.deepEqual([o.user_id, o.guests, o.address, o.status, o.visualization_url], [uid, 40, L.address, 'new', job]);
    const q = (id: string) => o.lines.find((l: Row) => l.id === id)?.q;
    assert.ok(q('ch-louis') >= 40, 'at least a chair per guest, from the engine, not the phone\'s 1');
    assert.ok(q('tb-oak') > 1, 'the table count is the engine\'s, not the phone\'s 1');
    assert.deepEqual([o.subtotal_ils, o.total_ils], [0, 0], 'no prices before a rep writes a quote');
    const ok = (c: string) => db.tables.spec_deliveries.some((d) => d.order_id === orderId && d.channel === c && d.ok);
    assert.ok(ok('rep_mail') && ok('customer_mail'), 'both mails are logged as sent');
  });

  await step('5b. the rep\'s mail', async () => {
    const reps = mailsTo(REP);
    assert.equal(reps.length, 1, 'one mail to the rep');
    const m = reps[0].body, html = String(m.html);
    assert.ok(String(m.subject).includes(no), 'the subject names the request number');
    assert.equal(m.reply_to, L.email, 'the rep can answer the verified customer straight away');
    for (const s of [no, L.address.split(',')[0], '40', 'שולחן', 'כיסא']) assert.ok(html.includes(s), 'the rep reads ' + s);
    const pic = (m.attachments || []).find((a: Row) => a.content_id === 'caesar-event');
    assert.ok(pic && html.includes('cid:caesar-event'), 'the picture travels inside the mail');
    assert.equal(pic.content, Buffer.from(db.files.get(`viz/${uid}/${job}.jpg`)!).toString('base64'), 'it is the picture the customer saw');
    assert.ok((m.attachments || []).some((a: Row) => a.filename === `spec-${no}.json`), 'the spec file for the CRM is attached');
    assert.ok(html.includes('גשם') || html.includes('מזג האוויר'), 'the worry from the chat reaches the rep');
    if (L.lang === 'en') {
      assert.ok(html.includes('הלקוח כתב בשיחה באנגלית'), 'the rep is told the customer wrote in English');
      assert.ok(html.includes(L.free) && html.includes('במקור באנגלית'), 'the customer\'s own English words are quoted and marked');
    } else assert.ok(!html.includes('הלקוח כתב בשיחה'), 'no language line for a Hebrew customer');
  });

  await step('5c. the customer\'s confirmation', async () => {
    const cs = mailsTo(L.email).filter((s) => !/\b\d{6}\b/.test(String(s.body.text)) || String(s.body.subject).includes(no));
    assert.equal(cs.length, 1, 'one confirmation to the customer');
    const m = cs[0].body, html = String(m.html);
    assert.ok(String(m.subject).includes(no), 'the subject names the request number');
    assert.ok(html.includes(no) && html.includes(L.address.split(',')[0]), 'the confirmation shows the request number and the address');
    assert.ok(html.includes('cid:caesar-event'), 'the customer sees the picture too');
    assert.equal(m.reply_to, REP, 'an answer to the confirmation reaches the rep');
    // since 14.12 the confirmation is in the chat's language (deliver.ts customerEmail, mail-lang.ts); the rep's mail stays Hebrew
    if (L.lang === 'en') assert.ok(/we have your list/i.test(html) && /<html lang="en" dir="ltr">/.test(html) && !html.includes('המפרט שלכם אצלנו'), 'an English customer gets the English confirmation');
    else assert.ok(html.includes('המפרט שלכם אצלנו') && /<html lang="he" dir="rtl">/.test(html), 'a Hebrew customer gets the Hebrew confirmation');
  });
  console.log(`golden path ${L.lang}: ${no}, ${db.tables.orders[0].lines.length} lines, ${mailsTo(REP).length + 1} mails`);
}
console.log('golden path: chat, list, sign-up code, picture and order, in Hebrew and English');
