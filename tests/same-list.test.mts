// Run: node --experimental-strip-types tests/same-list.test.mts
// One order, four places (spec, night 27.12): the list on the customer's screen, in the saved file, in the customer's mail
// and in the rep's mail must name the same pieces with the same counts. Three orders: a small home dinner, a 120-guest
// wedding (100 + the "over 100" line) and a reception with standing guests. The screen is rebuilt from the page's own code
// (the engine on the same input, then spec.js fromEngine and forCustomerLines, with the event screen's cloth name); the
// mails come from the real api handler (in-memory database, mail answered here, nothing sent). The rep reads the
// tableware piece by piece (kept on purpose, 26.12), so the rep's rows are the screen's with the set opened up.
// Nowhere a price, and "לבן" where the customer's style is the old "יווני".
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { db, resetDb } from '../tools/fake-supabase.mts';

const ENV: Record<string, string> = { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'test-service-key-for-hmac', RESEND_API_KEY: 're_test', REP_EMAIL: 'rep@caesar.test' };
let slot: any = null;
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { slot = h; } };
let sent: any[] = [];
(globalThis as any).fetch = async (url: string, init: any = {}) => { if (String(url).startsWith('https://api.resend.com/')) sent.push(JSON.parse(init.body)); return new Response('{"id":"m1"}', { status: 200 }); };
const quiet = console.error, qlog = console.log; console.error = () => {}; console.log = () => {};
await import('../supabase/functions/api/index.ts'); const api = slot;
const { cleanInput } = await import('../supabase/functions/api/lines.ts');
const ENG = (globalThis as any).CaesarEngine;
const S = createRequire(import.meta.url)('../spec/spec.js');
const call = async (body: unknown) => { const r = await api(new Request('https://fake.supabase.co/functions/v1/api', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '10.9.9.9' }, body: JSON.stringify(body) })); return { status: r.status, body: await r.json() }; };
const day = (d: number) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
const ORDERS = [
  { tag: 'home dinner, 12', guests: 12, kind_name: 'ארוחת ערב בבית', style: 'לבן', address: 'רחוב הדוגמה 1, נתניה', app: {},
    ei: { event: { kind: 'family', time: 'evening', setting: 'indoor', food: 'served', style: 'לבן' }, table: 'tb-oak', chair: 'ch-byron', cloth: 'style', tableware: 'yes', off: [], want: [], mine: [], site: [] } },
  { tag: 'wedding, 120', guests: 100, big: 120, kind_name: 'חתונה', style: 'יווני', address: 'אולם הגן 3, רעננה', app: { big: 120 },
    ei: { event: { kind: 'wedding', time: 'evening', setting: 'outdoor', food: 'served', style: 'יווני' }, table: 'tb-oak', chair: 'ch-nap', cloth: 'style', tableware: 'yes', off: [], want: [], mine: [], site: [] } },
  { tag: 'reception, 60 standing', guests: 60, kind_name: 'קבלת פנים', style: 'מודרני', address: 'HaBarzel 30, Tel Aviv', app: {},
    ei: { event: { kind: 'company', time: 'evening', setting: 'indoor', food: 'buffet', seating: 'standing', style: 'מודרני' }, table: 'tb-round', chair: 'ch-byron', cloth: false, tableware: 'no', off: [], want: [], mine: [], site: [] } },
];
const num = (t: string) => { const m = t.match(/\d+/); return m ? +m[0] : /אחת|אחד/.test(t) ? 1 : NaN; };
// "- name: count" rows of a mail's plain-text copy, up to the line that ends the list
const rows = (txt: string, stop: RegExp) => { const out: [string, number][] = []; for (const l of txt.split('\n')) { if (stop.test(l)) break; const m = l.match(/^- (.+?): (.+?)( \(.+\))?$/); if (m) out.push([m[1], num(m[2])]); } return out; };
const key = (a: [string, number][]) => a.map(([n, q]) => n.replace(/[\u00a0\u202f]/g, ' ') + ' × ' + q).sort();
const qOf = (l: any) => (l.id === 'tableware' ? l.sets : l.q);
const NO = [/₪/, /ש"ח/, /מחיר/, /יווני/, /\bprice/i, /undefined|NaN/];
let n = 0;
for (const E of ORDERS) {
  resetDb({ products: [], profiles: [], email_codes: [], events: [], visualizations: [], orders: [], spec_deliveries: [] }); db.keys = { email_codes: 'email', profiles: 'id' }; sent = [];
  const email = `same${n}@example.com`, ses = 'same' + n, date = day(25);
  await call({ action: 'join', email, phone: '0501234567', session: ses });
  const code = String(sent.at(-1).text).match(/\b\d{6}\b/)![0];
  const ticket = (await call({ action: 'verify', email, code, session: ses })).body.ticket; sent = [];
  const input = { guests: E.guests, ...E.ei };
  const screen = S.forCustomerLines(S.fromEngine(ENG.compute(cleanInput(input, E.guests, date)), { guests: E.guests, seats: 10, layout: '', screen: (id: string) => (id === 'cloth' ? { name: 'מפה לשולחן', color: '' } : null) }).lines);
  const r = await call({ action: 'order', ticket, session: ses, order: { guests: E.guests, name: 'דנה', area: 'center', address: E.address, event_date: date, style: E.style, layout: '', note: '', pay_method: 'apple', viz: '', engine: 1, engine_input: input, app_notes: E.app, event: { ...E.ei.event, kind_name: E.kind_name }, lines: [] } });
  assert.equal(r.status, 200, E.tag);
  const rep = sent.find((m) => m.to.includes('rep@caesar.test')), cust = sent.find((m) => m.to.includes(email));
  const scr = key(screen.map((l: any) => [l.name, qOf(l)]));
  assert.deepEqual(key(S.forCustomerLines(db.tables.orders[0].lines.map((l: any) => ({ ...l }))).map((l: any) => [S.whiteName(l.name), qOf(l)])), scr, `${E.tag}: the saved order = the screen`);
  assert.deepEqual(key(rows(cust.text, /^פרטי האירוע/)), scr, `${E.tag}: the customer's mail = the screen`);
  const set = screen.find((l: any) => l.id === 'tableware');
  const repWant = key([...screen.filter((l: any) => l !== set).map((l: any) => [l.name, l.q]), ...(set ? set.items.map((l: any) => [S.whiteName(l.name), l.q]) : [])]);
  assert.deepEqual(key(rows(rep.text, /^הנחות של המערכת|^לרשום שיחה/)), repWant, `${E.tag}: the rep's mail = the screen, the set opened up`);
  const doc = S.documentHTML({ no: r.body.no, guests: E.guests, big: E.big, lang: 'he', lines: screen.map((l: any) => ({ ...l })), removed: [], eventType: E.kind_name, address: E.address, style: E.style, note: '', madeAt: Date.now() });
  const docTxt = doc.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  for (const l of screen) assert.ok(docTxt.includes(l.name), `${E.tag}: the file has ${l.name}`);
  for (const [k, s] of [['rep mail', rep.html + rep.text + rep.subject], ['customer mail', cust.html + cust.text + cust.subject], ['file', doc]]) for (const b of NO) assert.ok(!b.test(s), `${E.tag}: ${k} has ${b}`);
  if (E.style === 'יווני') assert.ok(/סגנון: לבן/.test(cust.text) && /סגנון: לבן/.test(rep.text), `${E.tag}: the style reads לבן`);
  n++;
}
console.error = quiet; console.log = qlog;
console.log(`same-list: ${n} orders, the same list on the screen, the file and both mails`);
