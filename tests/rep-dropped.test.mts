// Run: node --experimental-strip-types --no-warnings tests/rep-dropped.test.mts
// (29.12, release 17) A piece the customer chose in a saved event, and Caesar's staff took down since, is left out of the spec
// and both mails; the rep alone reads one line in "מה חריג במפרט" (UX's words), from the names the engine put on s.dropped
// (#1118). A chair or table model that went back to the default says which default. Never in the customer's mail.
import assert from 'node:assert/strict';
import { customerEmail, customerText, droppedLines, oddLines, repEmail, repText } from '../supabase/functions/api/deliver.ts';
let n = 0; const t = (name: string, f: () => void) => { try { f(); n++; } catch (e) { console.error('✗ ' + name); throw e; } };
const lines = [{ id: 'ch-nap', q: 60, name: 'כיסא נפוליאון לבן', reason: '', origin: 'picked' }, { id: 'tb-round', q: 6, name: 'שולחן עגול 1.6 מ׳', reason: '', origin: 'picked' }];
const dropped = [{ id: 'site-4711', name: 'פנס קש <b>גדול</b>' }, { id: 'ch-tiffany', name: 'כיסא טיפאני יווני', to: 'ch-nap' }];
const spec = (d?: unknown): any => ({ orderId: '11111111-2222-3333-4444-555555555555', no: 'K-111111', createdAt: '2026-12-29T07:00:00Z', guests: 60, date: '2027-06-10',
  address: 'x 5', area: 'center', areaName: 'מרכז', style: 'לבן', layout: '', note: '', lines, removed: [], viz: '', details: { lang: 'he' },
  customer: { email: 'a@example.com', phone: '0500000000', verified: true }, userId: 'u1', ...(d ? { dropped: d } : {}) });
t('one line each, in UX\'s words; a model names the default it went back to, and "יווני" reads "לבן"', () => {
  assert.deepEqual(droppedLines({ dropped, lines }), [
    'הלקוח בחר את פנס קש <b>גדול</b>, שהוסר מהקטלוג. כדאי להציע לו חלופה.',
    'הלקוח בחר את כיסא טיפאני לבן, שהוסר מהקטלוג, והמפרט עבר לכיסא נפוליאון לבן.',
  ]);
  assert.deepEqual(droppedLines({ dropped: [{ id: 'x', name: 'כיסא', to: 'gone' }] }), ['הלקוח בחר את כיסא, שהוסר מהקטלוג, והמפרט עבר לדגם ברירת המחדל.']);
  assert.deepEqual(droppedLines({}), []); assert.deepEqual(droppedLines({ dropped: [{ id: 'x', name: '' }] as never }), []);
});
t('the rep reads it in the unusual block of both mails, escaped in the html; the customer never does', () => {
  const s = spec(dropped);
  assert.ok(oddLines(s).some((x) => x.startsWith('הלקוח בחר את פנס קש')));
  const html = repEmail(s, '').html, text = repText(s, '');
  assert.ok(html.includes('הלקוח בחר את פנס קש &lt;b&gt;גדול&lt;/b&gt;') && !html.includes('<b>גדול</b>'), 'escaped');
  assert.ok(text.includes('- הלקוח בחר את כיסא טיפאני לבן, שהוסר מהקטלוג'));
  for (const c of [customerEmail(s, '').html, customerText(s, '')]) assert.ok(!c.includes('שהוסר מהקטלוג'), 'not in the customer\'s mail');
  assert.ok(!repText(spec(), '').includes('שהוסר מהקטלוג'), 'nothing when nothing was dropped');
});
console.log(`rep dropped: ${n} checks passed`);
