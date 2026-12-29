// Run: node --experimental-strip-types --no-warnings tests/mail-removed-local.test.mts
// Spec 29.12 (walk of an Arabic wedding for 300): the customer's own mail said what we took out at their request in Hebrew
// ("ما أزلناه بناءً على طلبكم: מאוורר") while the downloaded file said it in their language. The page now sends the local
// name of what was removed too (lines_l), the server keeps it with the same cleaning as the lines, and only the customer's
// copy in another language uses it. The rep's mail and a Hebrew customer's mail stay as they were.
import assert from 'node:assert/strict';
import '../tools/fake-supabase.mts';
import { readFileSync } from 'node:fs';
import { customerEmail, customerText, repText } from '../supabase/functions/api/deliver.ts';
(globalThis as any).Deno = { env: { get: (k: string) => ({ SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'removed-local-key' } as Record<string, string>)[k] }, serve: () => {} };
const { removedLocal, notesBack, localNames } = await import('../supabase/functions/api/index.ts');

const lines = [{ id: 'ch-nap', q: 316, name: 'כיסא נפוליאון לבן', reason: '', origin: 'picked' }];
const R0 = [{ id: 'fan', name: 'מאוורר', reason: 'הלקוח הסיר' }];
const spec = (lang: string, removed: any[]): any => ({ orderId: '11111111-2222-3333-4444-555555555555', no: 'K-111111', createdAt: '2026-12-29T07:00:00Z', guests: 300, date: '2027-06-10',
  address: 'x 5', area: 'far', areaName: 'צפון / דרום', style: 'לבן', layout: '', note: '', lines, removed, viz: '', details: { lang },
  customer: { email: 'a@example.com', phone: '0500000000', verified: true }, userId: 'u1' });
let n = 0; const t = (name: string, f: () => void) => { try { f(); n++; } catch (e) { console.error('✗ ' + name); throw e; } };

t('the server keeps a clean local name for a removed item, and none in Hebrew or for an item not removed', () => {
  const r = removedLocal(R0, { ln: { fan: ['مروحة <b>', 'x'], heater: ['Heater', ''] } });
  assert.deepEqual(r, [{ id: 'fan', name: 'מאוורר', reason: 'הלקוח הסיר', ln: 'مروحة b' }]);
  assert.deepEqual(removedLocal(R0, { ln: { fan: ['מאוורר', ''] } }), R0);
  assert.deepEqual(removedLocal(R0, {}), R0);
});
t('a re-sent spec reads the stored name back with what was removed', () => {
  assert.equal(notesBack({ removed: R0, ln: { fan: ['Fan', ''] } }).removed?.[0].ln, 'Fan');
  assert.equal(notesBack({ removed: R0 }).removed?.[0].ln, undefined);
});
t('the Arabic customer reads it in Arabic, with the Hebrew name the rep knows beside it in the text', () => {
  const s = spec('ar', removedLocal(R0, { ln: { fan: ['مروحة', ''] } }));
  const txt = customerText(s), html = customerEmail(s, '').html;
  assert.ok(/: مروحة \(מאוורר\)/.test(txt), txt);
  assert.ok(html.includes('مروحة') && !html.includes('מאוורר'), 'html');
});
t('the rep and a Hebrew customer keep the Hebrew name', () => {
  const s = spec('ar', removedLocal(R0, { ln: { fan: ['مروحة', ''] } }));
  assert.ok(repText(s).includes('מה שהלקוח הוריד: מאוורר') && !repText(s).includes('مروحة'));
  const h = spec('he', removedLocal(R0, { ln: { fan: ['Fan', ''] } }));
  assert.ok(customerText(h).includes('מאוורר') && !customerText(h).includes('Fan'));
});
t('the page sends the removed items with the lines it names (index.html)', () => {
  assert.ok(readFileSync(new URL('../index.html', import.meta.url), 'utf8').includes('lines_l:linesLocal(sp.lines.concat((sp.removed||[]).map(x=>({id:x.id,name:x.name}))))'));
});
t('the stored ln covers the removed ids (api/index.ts)', () => {
  assert.ok(readFileSync(new URL('../supabase/functions/api/index.ts', import.meta.url), 'utf8').includes('concat(removed.map((x) => x.id))'));
  assert.ok(localNames({ fan: ['Fan', ''] }, ['fan']));
});
console.log(`mail removed local: ${n} checks passed`);
