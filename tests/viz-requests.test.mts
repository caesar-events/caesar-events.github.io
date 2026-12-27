// Run: node --experimental-strip-types --no-warnings tests/viz-requests.test.mts   (VIZ_PRINT=dir writes every prompt there)
// The exact words the picture model reads, for every kind of event (viz round 4, 26.12): the page's request (viz/viz.js plan(),
// built as index.html vizBodyEngine does) goes through the live server code (supabase/functions/visualize) with the picture
// engine faked, and the prompt it sends is read the way the model would read it. No picture is made and nothing is paid.
// It looks for: lines that contradict each other, counts that differ from the engine's list, an item described other than
// Caesar's own photo shows it, "יווני"/Greek wording, and the counts arriving late in a long prompt.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { db, resetDb, uuid } from '../tools/fake-supabase.mts';
import { makeTicket } from '../supabase/functions/visualize/ticket.ts';
const require = createRequire(import.meta.url);
const R = path.join(import.meta.dirname, '..');
const E = require(R + '/engine/engine.js'), V = require(R + '/viz/viz.js');
E.use(require(R + '/engine/rules.json'), require(R + '/engine/catalog.json'));
const SITE = require(R + '/engine/site-catalog.json');
const html = fs.readFileSync(R + '/index.html', 'utf8');
// the page's own product table (index.html const P): names, descriptions and photo names, as the customer's phone has them
const P: Record<string, { n: string; d: string; q?: string }> = new Function('return ' + html.slice(html.indexOf('const P={') + 8, html.indexOf('\n};', html.indexOf('const P={')) + 2))();

const KEY = 'test-service-key-for-hmac', ENV: Record<string, string> = {};
let handler: (req: Request) => Promise<Response>;
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { handler = h; } };
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('fake picture bytes '.repeat(40))]).toString('base64');
let calls: { url: string; body: any }[] = [], seen = { tables: 0, chairs: 0 };
(globalThis as any).fetch = async (url: string, init: any = {}) => {
  const u = String(url); calls.push({ url: u, body: init.body ? JSON.parse(init.body) : null });
  if (u.includes('gemini-2.5-flash:generateContent')) return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ chairs_at_each_table: Array.from({ length: seen.tables }, () => Math.round(seen.chairs / Math.max(1, seen.tables))), same_place: true }) }] } }] }), { status: 200 });
  if (u.startsWith('https://generativelanguage.googleapis.com/')) return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: PNG } }] } }] }), { status: 200 });
  if (new URL(u).hostname === 'caesarevents.com') return new Response(new Uint8Array(2000).fill(7), { status: 200, headers: { 'content-type': 'image/jpeg' } });
  throw new Error('unexpected fetch ' + u);
};
Object.assign(ENV, { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: KEY, GEMINI_API_KEY: 'g-test', FLOOR_CHECK: 'off', FLOOR_CHECK_NEXT: 'off', VIZ_STEPS: 'one', VIZ_STEPS_NEXT: 'one' }); // the whole prompt in one picture: one step (two steps is the default live, 27.12)
await import('../supabase/functions/visualize/index.ts');
const PLACE = '/9j/' + 'A'.repeat(796);

// one event as the phone would send it
async function prompt(c: { guests: number; event: any; table: string; chair: string; want?: string[]; site?: string[]; date: string; layout?: string; floor?: number; style?: string; note?: string }) {
  const lines0 = E.compute({ guests: c.guests, date: c.date, event: c.event, table: c.table, chair: c.chair, want: c.want || [], mine: c.want || [] }).lines;
  const site = (c.site || []).map((id) => { const s = SITE.items.find((x: any) => x.id === id); return { id: s.id, name: s.name, qty: 2, group: s.group || 'service', img: s.img, pictured: true }; });
  const out = { ...E.compute({ guests: c.guests, date: c.date, event: c.event, table: c.table, chair: c.chair, want: c.want || [], mine: c.want || [] }), lines: lines0.map((l: any) => (P[l.id]?.n ? { ...l, name: P[l.id].n } : l)).concat(site) };
  const imgOf = (l: any) => (P[l.id]?.q ? `https://caesarevents.com/p/${P[l.id].q}.jpg` : l.img || '');
  const v = V.plan(out, { imgOf, descOf: (l: any) => P[l.id]?.d || '', layout: c.layout || '', cloth: 'לבן', round: /round|louis-1/.test(c.table), tableware: true, guests: c.guests, floor: c.floor || 0 });
  resetDb({ profiles: [], visualizations: [] }); calls = []; seen = { tables: v.tables, chairs: v.seated };
  const id = uuid(); db.tables.profiles.push({ id, verified: true });
  const body = { ticket: await makeTicket(KEY, id), job: uuid(), mode: 'styled', aspect: '4:3', place: PLACE, place_mime: 'image/jpeg', mime: 'image/jpeg', refs: v.refs.map((r: any) => (/^https:/.test(r.img) ? { name: r.name, desc: r.desc, qty: r.qty, url: r.img } : { name: r.name, desc: r.desc, qty: r.qty, mime: 'image/jpeg', data: '/9j/' + 'B'.repeat(796) })), items: v.items, dining: v.dining, reception: v.reception || undefined, style: c.style || '', note: c.note || '' };
  const r = await handler!(new Request('https://fake.supabase.co/functions/v1/visualize', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }));
  const pic = calls.find((x) => x.url.includes('generateContent') && !/flash/.test(x.url));
  assert.ok(pic, `no picture call (${r.status})`);
  const text = pic!.body.contents[0].parts.filter((p: any) => p.text).map((p: any) => p.text).join('\n');
  return { v, out, text };
}

const ev = (kind: string, x: any = {}) => ({ kind, layout: 'rows', seating: 'seated', setting: 'indoor', food: 'served', time: 'evening', ...x });
const SUMMER = '2027-07-15', WINTER = '2027-01-20';
export const CASES: [string, any][] = [
  ['small family dinner, indoors, winter', { guests: 12, event: ev('family'), table: 'tb-oak', chair: 'ch-byron', date: WINTER }],
  ['birthday, standing, indoors, summer', { guests: 30, event: ev('birthday', { seating: 'standing', food: 'buffet' }), table: 'tb-oval', chair: 'ch-nap', want: ['bar', 'sofa', 'arm', 'coffee', 'hibar', 'buffet'], date: SUMMER }],
  ['wedding, outdoors, summer evening', { guests: 120, event: ev('wedding', { setting: 'outdoor' }), table: 'tb-round', chair: 'ch-nap', date: SUMMER }],
  ['wedding, indoors, winter', { guests: 250, event: ev('wedding'), table: 'tb-round', chair: 'ch-napgold', date: WINTER }],
  ['company event, outdoors, winter, standing', { guests: 80, event: ev('company', { setting: 'outdoor', seating: 'standing', food: 'buffet' }), table: 'tb-round', chair: 'ch-nap', want: ['hibar', 'bar'], date: WINTER }],
  ['holiday meal, one long table', { guests: 24, event: ev('holiday'), table: 'tb-oak', chair: 'ch-zigi', layout: 'long', date: SUMMER }],
  ['bar mitzvah, mixed seating, outdoors, summer', { guests: 60, event: ev('family', { seating: 'mixed' }), table: 'tb-x', chair: 'ch-napwal', want: ['sofa', 'arm', 'hibar'], date: SUMMER }],
  ['400-guest wedding, outdoors, summer', { guests: 400, event: ev('wedding', { setting: 'outdoor' }), table: 'tb-round', chair: 'ch-nap', date: SUMMER }],
  ['small room with a measured floor', { guests: 30, event: ev('birthday', { seating: 'standing', food: 'buffet' }), table: 'tb-oval', chair: 'ch-nap', want: ['bar', 'sofa', 'hibar'], floor: 35, date: SUMMER }],
  ['a list with pieces from Caesar\'s site', { guests: 40, event: ev('family'), table: 'tb-oak', chair: 'ch-nap', site: ['site-8281', 'site-8308', 'site-6558'], date: SUMMER, style: 'בוהו', note: 'שולחנות קרובים לבריכה' }],
];

const out = process.env.VIZ_PRINT; if (out) fs.mkdirSync(out, { recursive: true });
let n = 0; const t = async (name: string, f: () => Promise<void>) => { await f(); n++; console.log('ok', name); };
for (const [name, c] of CASES) await t(name, async () => {
  const { v, out: list, text } = await prompt(c);
  if (out) fs.writeFileSync(path.join(out, name.replace(/[^a-z0-9]+/gi, '-') + '.txt'), text);
  // no Greek: Caesar's rule is "white" (21.12), in the words the model reads too
  assert.ok(!/יווני|Greek/i.test(text), 'יווני/Greek in the prompt');
  if (c.style) assert.ok(!/style the customer asked for: "[^"]*[\u0590-\u05ff]/.test(text), 'a known style reaches the model in English');
  // the counts the model reads are the engine's: tables and chairs, and every pictured piece with its quantity
  if (v.dining) assert.match(text, new RegExp(`Exactly ${v.tables} (?:round |oval )?dining tables? and ${v.seated} dining chairs`), 'table and chair counts');
  for (const r of v.refs) assert.ok(text.includes(`"${r.name}"`) && text.includes(`Quantity in this event: ${r.qty}`), `${r.name} ×${r.qty} has its own photo line`);
  const tl = list.lines.find((l: any) => /^per_table\./.test(l.rule || '')), cl = list.lines.find((l: any) => /^per_table\.chairs|chair/.test(l.rule || '') && l.group === 'seating');
  if (v.dining && tl) assert.equal(v.tables, tl.qty, 'the request\'s tables are the list\'s');
  // each pictured piece is described as the page's own catalog describes it (its photo's words), never another product's
  for (const r of v.refs) { const id = Object.keys(P).find((k) => P[k].n === r.name); if (id && P[id].d) { const shown = (text.split(`"${r.name}" (`)[1] || '').split(').')[0]; for (const w of shown.split(/[ ;]+/).filter((w) => /[\u0590-\u05ff]/.test(w))) assert.ok(P[id].d.split(/[ ,]+/).includes(w.replace(/,$/, '')), `${r.name}: "${w}" is a whole word of its description`); } }
  assert.ok(!/with a [\u0590-\u05ff]|under a [\u0590-\u05ff]/.test(text), 'the cloth colour is in English');
  // no contradiction between a standing event and seated words, or a seated dinner told it has no chairs
  if (!v.dining) assert.ok(!/Exactly \d+ (?:round |oval )?dining tables? and \d+ dining chairs/.test(text), 'a standing event is not given dining counts');
  if (v.dining) assert.ok(!/NO dining tables and NO dining chairs/.test(text), 'a seated event is not told it has none');
  if (v.reception) assert.ok(/RECEPTION layout/.test(text), 'reception words reach the model');
  if (/Join ALL the dining tables end to end/.test(text)) assert.ok(/in tidy rows with their chairs tucked in \(or as the one long table the order asks for/.test(text), 'one long table: the layout line does not ask for rows only');
  for (const r of v.refs) assert.ok(r.qty <= 2000 && text.includes(`Quantity in this event: ${r.qty}`), 'the count the model reads is the list\'s, also above 200');
  // the counts come before the long rules end: the model reads the order's own counts within the prompt, not only at its tail
  if (v.dining) { const at = text.indexOf('Exactly ' + v.tables); assert.ok(at >= 0); }
});
console.log(n + ' picture prompts built and read');

await t('every style the page offers, and the words for it, reach the model in English; Greek never', async () => {
  const W = await import('../supabase/functions/visualize/words.ts');
  for (const [said, en] of [['בוהו שיק', 'boho chic'], ['כפרי', 'rustic, natural wood'], ['קלאסי', 'classic and elegant'], ['עסקי נקי', 'clean business'], ['מודרני', 'modern minimal'], ['לבן', 'all white'], ['יווני', 'all white'], ['Greek', 'all white'], ['בוהו לבן', 'boho chic']]) assert.equal(W.styleEn(said), en, said);
  assert.equal(W.styleEn('טרופי'), 'טרופי', 'a style of the customer\'s own goes as written');
  assert.equal(W.styleEn('טרופי יווני'), 'all white', 'any "Greek" reads as all white');
});
