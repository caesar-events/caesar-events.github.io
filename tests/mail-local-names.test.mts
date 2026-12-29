// Run: node --experimental-strip-types --no-warnings tests/mail-local-names.test.mts
// Spec night 29.12: an English, Russian or Arabic customer's own mail listed every item and every note in Hebrew, so they could
// not read their own list. The page now sends the names and notes it showed them (index.html linesLocal), the server keeps only
// clean, non-Hebrew words for lines it kept itself (api/index.ts localNames), and the customer's copy shows them with the Hebrew
// name small beneath (the name the rep knows). The rep's mail and the CRM stay Hebrew.
import assert from 'node:assert/strict';
import '../tools/fake-supabase.mts'; // swaps the api's jsr imports for the in-memory client
import { readFileSync } from 'node:fs';
import { customerEmail, customerText, repText } from '../supabase/functions/api/deliver.ts';
(globalThis as any).Deno = { env: { get: (k: string) => ({ SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'local-names-key' } as Record<string, string>)[k] }, serve: () => {} };
const { localNames, localBack } = await import('../supabase/functions/api/index.ts');

const L0 = [
  { id: 'ch-nap', q: 126, name: 'כיסא נפוליאון לבן', reason: 'כיסא לכל אחד מ-120 היושבים ליד שולחן, ועוד 5% רזרבה', origin: 'picked' },
  { id: 'heater', q: 24, name: 'פטריית חימום', reason: 'אירוע בחוץ בחודשים הקרירים: פטריית חימום לכל 5 אורחים', origin: 'auto' },
  { id: 'plate', q: 378, name: 'צלחת לבנה', reason: '', origin: 'auto', group: 'tableware', optional: true },
  { id: 'fork', q: 252, name: 'מזלג', reason: '', origin: 'auto', group: 'tableware', optional: true },
  { id: 'knife', q: 126, name: 'סכין', reason: '', origin: 'auto', group: 'tableware', optional: true },
];
const LN = { 'ch-nap': ['White Napoleon chair', 'A chair for each of the 120 seated at tables, plus 5% spare'], heater: ['Patio heater', 'Outdoor event in the cool months: a heater for every 5 guests'],
  plate: ['White plate', ''], fork: ['Fork', ''], knife: ['Knife', ''] };
const spec = (lang: string, lines: any[]): any => ({ orderId: '11111111-2222-3333-4444-555555555555', no: 'K-111111', createdAt: '2026-12-28T12:00:00Z', guests: 120, date: '2027-01-20',
  address: '12 Rothschild Blvd, Tel Aviv', area: 'center', areaName: 'גוש דן', style: 'לבן', layout: '', note: '', lines, viz: '', details: { lang },
  customer: { email: 'a@example.com', phone: '0500000000', verified: true }, userId: 'u1' });
const withLocal = (lang: string) => spec(lang, localBack(L0, { ln: LN }) as any[]);
let n = 0; const t = (name: string, f: () => void) => { try { f(); n++; } catch (e) { console.error('✗ ' + name); throw e; } };

t('the server keeps only clean words in another language, for lines it kept', () => {
  const v = localNames({ 'ch-nap': ['White <b>chair</b>\n"x"', 'Note'], heater: ['פטריית חימום', 'x'], stranger: ['Not ours', ''], fork: 'Fork', knife: ['Knife', 'סכין לכל סועד'] }, ['ch-nap', 'heater', 'fork', 'knife']);
  assert.deepEqual(v, { 'ch-nap': ['White b chair /b x', 'Note'], knife: ['Knife', ''] });
  assert.equal(localNames(null, ['a']), undefined);
  assert.equal(localNames(['x'], ['a']), undefined);
  assert.equal(localNames({ a: ['A'.repeat(300), 'B'.repeat(300)] }, ['a'])!.a[0].length, 120);
});
t('an English customer reads the names and notes in English, the Hebrew name beside it', () => {
  const x = customerText(withLocal('en'), '');
  assert.ok(x.includes('- White Napoleon chair (כיסא נפוליאון לבן): 126 units'), x);
  assert.ok(x.includes('  A chair for each of the 120 seated at tables, plus 5% spare'));
  assert.ok(x.includes('- Place setting (סט כלים לסועד): 126 sets'), 'the set has its English name');
  assert.ok(x.includes('White plate 378, Fork 252, Knife 126'), 'and its pieces');
  assert.ok(!x.includes('are in Hebrew'), 'no "names are in Hebrew" line when every name is translated');
  const h = customerEmail(withLocal('en'), '').html;
  assert.ok(h.includes('<b>White Napoleon chair</b>') && h.includes('כיסא נפוליאון לבן'), 'HTML: English bold, Hebrew beneath');
});
t('one name with no translation keeps the "names are in Hebrew" line', () => {
  const ls = localBack(L0, { ln: { ...LN, heater: undefined } }) as any[];
  const x = customerText(spec('en', ls), '');
  assert.ok(x.includes('are in Hebrew') && x.includes('- פטריית חימום: 24 units'));
});
t('Russian and Arabic read the same way', () => {
  const ru = localBack(L0, { ln: { 'ch-nap': ['Белый стул Наполеон', ''] } }) as any[];
  assert.ok(customerText(spec('ru', ru), '').includes('- Белый стул Наполеон (כיסא נפוליאון לבן): 126'));
  const ar = localBack(L0, { ln: { 'ch-nap': ['كرسي نابليون أبيض', ''] } }) as any[];
  assert.ok(customerText(spec('ar', ar), '').includes('- كرسي نابليون أبيض (כיסא נפוליאון לבן): 126'));
});
t('a Hebrew customer and the rep never see them', () => {
  const he = customerText(withLocal('he'), '');
  assert.ok(!he.includes('White') && he.includes('- כיסא נפוליאון לבן: 126'));
  const rep = repText(withLocal('en'), '');
  assert.ok(!rep.includes('White Napoleon') && !rep.includes('Place setting') && rep.includes('כיסא נפוליאון לבן'));
});
t('an order sent before this has no words kept and reads as before', () => {
  assert.equal(localBack(L0, {}), L0);
  assert.ok(customerText(spec('en', L0), '').includes('are in Hebrew'));
});
t('the page sends them, the server keeps them on the order event and reads them back', () => {
  const api = readFileSync(new URL('../supabase/functions/api/index.ts', import.meta.url), 'utf8');
  assert.ok(api.includes('ln: localNames(o.lines_l, lines.map((l) => String(l.id)))'));
  assert.ok(api.includes('lines: Array.isArray(r.lines) ? localBack(r.lines, pr) as Line[] : []'), 'a resend');
  assert.ok(api.includes('lines: localBack(lines, { ln: localNames(o.lines_l, lines.map((l) => String(l.id))) }) as Spec["lines"]'), 'the first send');
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(page.includes('lines_l:linesLocal(sp.lines.concat(') && /function linesLocal\(ls\)\{const L=UID\(\);if\(L==='he'/.test(page));
});
console.log(`mail local names: ${n} checks passed`);
