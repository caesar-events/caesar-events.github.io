// Run: node --experimental-strip-types --no-warnings tests/zero-rep.test.mts
// Release 10 (spec, with engine #1034 and design #1035): a customer who sets 0 tables or 0 chairs. The engine writes its notes to
// the customer ("בחרתם בלי…"); the rep reads them about the customer, on top of the mail, once. What the customer took off and the
// engine's notes ride on the order event, so a spec sent again from the back office keeps them.
import assert from 'node:assert/strict';
import '../tools/fake-supabase.mts'; // swaps the api's jsr imports for the in-memory client
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { assumeForRep, customerText, oddLines, repEmail, repText } from '../supabase/functions/api/deliver.ts';
const NO_T = 'בחרתם בלי שולחנות אוכל, אז 20 היושבים לא מקבלים שולחן. הנציג יעבור על זה איתכם.', NO_C = 'בחרתם בלי כיסאות ליד השולחנות. הנציג יעבור על זה איתכם.';
const OTHER = 'אירועים עד 100 אורחים. מעל זה הבקשה עוברת לנציג.';
const spec: any = { orderId: '11111111-2222-3333-4444-555555555555', no: 'K-111111', createdAt: '2026-12-28T12:00:00Z', guests: 20, date: '2027-02-15', address: 'הרצל 1, חדרה', area: 'sharon', areaName: 'השרון', style: 'לבן', layout: '', note: '',
  lines: [{ id: 'buffet-classic-white', q: 2, name: 'מזנון קלאסי לבן', reason: 'מזנון לכל 10 אורחים', origin: 'auto' }],
  removed: [{ id: 'tb-oval', name: 'שולחן עץ אובלי מתקפל', reason: '' }, { id: 'ch-nap', name: 'כיסא נפוליאון לבן', reason: '' }, { id: 'bar-white', name: 'בר משקאות לבן', reason: '' }],
  assumptions: [NO_T, NO_C, OTHER], viz: '', customer: { email: 'a@example.com', phone: '0500000000', verified: true }, userId: 'u1' };
let n = 0; const t = (name: string, f: () => void) => { f(); n++; };
t('the two zero notes read about the customer, for the rep', () => {
  assert.equal(assumeForRep(NO_T), 'הלקוח בחר בלי שולחנות אוכל: 20 יושבים בלי שולחן. לברר איתו איפה הם יושבים.');
  assert.equal(assumeForRep(NO_C), 'הלקוח בחר בלי כיסאות ליד השולחנות. לברר איתו אם זה בכוונה.');
  assert.equal(assumeForRep(OTHER), OTHER);
});
t('they open the list of what is odd, and leave the system notes once', () => {
  const odd = oddLines(spec); assert.equal(odd[0], assumeForRep(NO_T)); assert.equal(odd[1], assumeForRep(NO_C));
  const x = repText(spec, ''), h = repEmail(spec, '').html;
  assert.ok(!x.includes('בחרתם') && !h.includes('בחרתם'), 'no "you chose" in the rep copy');
  assert.equal(x.split('הלקוח בחר בלי שולחנות אוכל').length - 1, 1, 'once in the text');
  assert.ok(x.includes('הנחות של המערכת שכדאי לבדוק:') && x.includes(OTHER), 'other notes still listed');
  assert.ok(x.includes('מה שהלקוח הוריד: שולחן עץ אובלי מתקפל, כיסא נפוליאון לבן, בר משקאות לבן'));
});
t('the customer copy is unchanged: what we removed, and no rep wording', () => {
  const c = customerText(spec, ''); assert.ok(c.includes('מה שהורדנו לבקשתכם: שולחן עץ אובלי מתקפל') && !c.includes('לברר איתו'));
});
t('with no zero note, the list has none', () => { assert.ok(!oddLines({ ...spec, assumptions: [OTHER] }).some((l) => l.startsWith('הלקוח בחר בלי'))); });
t('the order event keeps what was removed and the notes, and a resend reads them back', () => {
  const api = readFileSync(new URL('../supabase/functions/api/index.ts', import.meta.url), 'utf8');
  assert.ok(api.includes('brief: chat.length || note ? briefFor(chat, note) : undefined, ...keptNotes(removed, assumptions) } });'));
  assert.ok(api.includes('app: appNames(cleanAppNotes(pr.app, r.guests, ENGINE.catalog)), ...notesBack(pr),'));
});
(globalThis as any).Deno = { env: { get: (k: string) => ({ SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'zero-rep-service-key' } as Record<string, string>)[k] }, serve: () => {} };
const { keptNotes, notesBack } = await import('../supabase/functions/api/index.ts');
t('kept and read back the same, capped, and anything else on the row is ignored', () => {
  const kept = keptNotes(spec.removed, spec.assumptions);
  assert.deepEqual(notesBack(JSON.parse(JSON.stringify(kept))), { removed: spec.removed, assumptions: spec.assumptions });
  assert.deepEqual(keptNotes([], []), {});
  assert.deepEqual(notesBack({ removed: [{ id: 1 }, 'x', { id: 'a', name: 'ב' }], assumptions: ['ok', 3] }), { removed: [{ id: 'a', name: 'ב', reason: '' }], assumptions: ['ok'] });
  assert.equal(keptNotes(Array.from({ length: 40 }, (_, i) => ({ id: 'x' + i, name: 'n', reason: '' })), []).removed!.length, 30);
});
const { extrasOf } = await import('../supabase/functions/admin/extras.ts');
t('the rep desk gets what was removed and the zero notes, and nothing extra for an older order', () => {
  const e = extrasOf({ removed: spec.removed, assumptions: spec.assumptions }, 'דנה');
  assert.deepEqual(e.gone, ['שולחן עץ אובלי מתקפל', 'כיסא נפוליאון לבן', 'בר משקאות לבן']);
  assert.deepEqual(e.zero, [assumeForRep(NO_T), assumeForRep(NO_C)]);
  const old = extrasOf({ kind: 'יום הולדת' }, 'דנה'); assert.ok(!('gone' in old) && !('zero' in old));
});
t('the desk card lists them on top', () => {
  const html = readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
  const pick = (name: string) => { const m = html.match(new RegExp('function ' + name + '\\([^)]*\\)\\{.*\\n')); assert.ok(m, name); return m![0]; };
  const ctx: any = { esc: (x: unknown) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as any)[c]) };
  vm.createContext(ctx); vm.runInContext(pick('noteParts') + pick('askLines'), ctx);
  const e = extrasOf({ removed: spec.removed, assumptions: spec.assumptions }, '');
  const a = ctx.askLines({ note: '', guests: 20, ...e });
  assert.ok(a.includes('הלקוח בחר בלי שולחנות אוכל: 20 יושבים בלי שולחן') && a.includes('• הלקוח הוריד: שולחן עץ אובלי מתקפל, כיסא נפוליאון לבן, בר משקאות לבן.'), a);
  assert.equal(ctx.askLines({ note: '', guests: 20 }), '');
});
console.log(`zero rep: ${n} checks passed`);
