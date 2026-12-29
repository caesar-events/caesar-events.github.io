// Run: node --experimental-strip-types --no-warnings tests/model-hand-count.test.mts
// Spec 29.12 (release 14, from UX's list walk): a chair or table model from Caesar's site ("דגם אחר") with a count the
// customer set showed that count on the screen, while the server put the engine's count on the rep's mail, the customer's
// mail and the rep's page. The page sends the customer's count in hand_qty under the model's id; the server now keeps it, with ours beside
// it in the same words as the screen, so the rep reads that the customer set it. Without a count of theirs, ours stands.
import fs from 'node:fs'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
import '../tools/fake-supabase.mts';
import { checkLines, cleanInput } from '../supabase/functions/api/lines.ts';
import { repText, customerText } from '../supabase/functions/api/deliver.ts';
const require = createRequire(import.meta.url);
const E = require('../engine/engine.js'); E.use(require('../engine/rules.json'), require('../engine/catalog.json'));
const ES = Object.assign(Object.create(E), { site: JSON.parse(fs.readFileSync('supabase/functions/api/engine/site.json', 'utf8')) });
const CH = 'site-10113', TB = 'site-5533'; // a white chair and a 10-seat table from the site list, both models (m: 1)
const inp = (guests: number, off: string[], site: { id: string; q: number }[], hand_qty?: Record<string, number>) => cleanInput({ guests, date: '2027-06-10', event: { kind: 'wedding', food: 'buffet', layout: 'rows' },
  table: 'tb-oak', chair: 'ch-byron', cloth: false, tableware: 'no', off, want: [], mine: [], asked: [], site, hand_qty }, guests, '2027-06-10');
const q = (r: any, id: string) => (r.lines.find((l: any) => l.id === id) || {}).q;
const line = (r: any, id: string) => r.lines.find((l: any) => l.id === id);
let n = 0; const t = (name: string, f: () => void) => { try { f(); n++; } catch (e) { console.error('✗ ' + name); throw e; } };
const ours = (guests: number) => Math.round(E.compute(inp(guests, ['ch-byron'], []) as any).chairs); // the engine's chair count

t('a chair model with the customer\'s 90 stays 90, with ours beside it', () => {
  const c = ours(100), r: any = checkLines(ES, inp(100, ['ch-byron'], [{ id: CH, q: 1 }], { [CH]: 90 }), []);
  assert.ok(c > 90); assert.equal(q(r, CH), 90); assert.equal(line(r, CH).reason, `90 כמו שקבעתם (לפי החישוב שלנו: ${c})`);
  assert.equal(q(r, 'ch-byron'), undefined);
});
t('a changed guest count keeps the customer\'s count, as the screen does', () => {
  const r: any = checkLines(ES, inp(60, ['ch-byron'], [{ id: CH, q: 1 }], { [CH]: 120 }), []); assert.equal(q(r, CH), 120);
});
t('with no count of theirs, ours stands whatever q the phone sent', () => {
  const c = ours(100), r: any = checkLines(ES, inp(100, ['ch-byron'], [{ id: CH, q: 999 }]), []);
  assert.equal(q(r, CH), c); assert.ok(line(r, CH).reason.startsWith('כיסא לכל אחד'));
});
t('a table model keeps the customer\'s 12 tables', () => {
  const r: any = checkLines(ES, inp(100, ['tb-oak', 'ch-byron'], [{ id: TB, q: 1 }, { id: CH, q: 1 }], { [TB]: 12, [CH]: 95 }), []);
  assert.equal(q(r, TB), 12); assert.ok(/^12 כמו שקבעתם \(לפי החישוב שלנו: 10\)$/.test(line(r, TB).reason)); assert.equal(q(r, CH), 95);
});
t('the rep reads that the customer set it, and both mails carry the same count', () => {
  const r: any = checkLines(ES, inp(100, ['ch-byron'], [{ id: CH, q: 1 }], { [CH]: 90 }), []);
  const s: any = { orderId: '11111111-2222-3333-4444-555555555555', no: 'K-111111', createdAt: '2026-12-29T08:00:00Z', guests: 100, date: '2027-06-10', address: 'x 5',
    area: 'center', areaName: 'גוש דן', style: 'לבן', layout: '', note: '', viz: '', details: { lang: 'he' }, customer: { email: 'a@example.com', phone: '0500000000', verified: true }, userId: 'u1',
    lines: r.lines.map((l: any) => ({ ...l })) };
  assert.ok(/הלקוח קבע כמות בעצמו: [^\n]*כיסא שבלי לבן 90 \(לפי החישוב שלנו: \d+\)/.test(repText(s)), repText(s));
  assert.ok(/כיסא שבלי לבן: 90/.test(customerText(s)));
});
t('a 0 on the chair model removes the chairs, as the screen does', () => {
  const r: any = checkLines(ES, inp(100, ['ch-byron'], [{ id: CH, q: 1 }], { [CH]: 0 }), []);
  assert.equal(q(r, CH), undefined); assert.equal(q(r, 'ch-byron'), undefined);
});
t('a 0 on the table model removes the tables and the cloths that follow them', () => {
  const on: any = checkLines(ES, { ...inp(100, ['tb-oak'], [{ id: TB, q: 1 }]), cloth: true }, []);
  assert.equal(q(on, 'tablecloth'), 10);
  const r: any = checkLines(ES, { ...inp(100, ['tb-oak'], [{ id: TB, q: 1 }], { [TB]: 0 }), cloth: true }, []);
  assert.equal(q(r, TB), undefined); assert.equal(q(r, 'tb-oak'), undefined); assert.ok(!r.lines.some((l: any) => l.id === 'tablecloth' && l.rule === 'cloth'));
});
t('a removed model is named in what the customer took out, not the app piece it stood in for', () => {
  const c: any = checkLines(ES, inp(100, ['ch-byron'], [{ id: CH, q: 1 }], { [CH]: 0 }), []);
  assert.deepEqual(c.removed.map((x: any) => [x.id, x.name]), [[CH, 'כיסא שבלי לבן']]);
  const tb: any = checkLines(ES, { ...inp(100, ['tb-oak'], [{ id: TB, q: 1 }], { [TB]: 0 }), cloth: true }, []);
  assert.ok(tb.removed.some((x: any) => x.id === TB && x.name === 'שולחן זהב טופ מראה') && !tb.removed.some((x: any) => x.id === 'tb-oak'));
  const plain: any = checkLines(ES, inp(100, ['ch-byron'], []), []); // no model: the app chair, as before
  assert.ok(plain.removed.some((x: any) => x.id === 'ch-byron'));
});
console.log(`model hand count: ${n} checks passed`);
