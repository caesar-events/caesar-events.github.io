// Run: node --experimental-strip-types --no-warnings tests/rep-took-offer.test.mts
// Release 16 (29.12): a heater or umbrella the list only offered (the place was only guessed) that the customer took with +.
// The engine's reason speaks to the customer ("הוספתם בעצמכם: ..."), and the rep's mail and the rep's page showed it as is.
// The rep now reads plainly that the customer added it ("הלקוח הוסיף בעצמו: ..."), the same in both. The customer's own copy
// keeps "הוספתם בעצמכם".
import assert from 'node:assert/strict'; import fs from 'node:fs'; import { createRequire } from 'node:module';
import '../tools/fake-supabase.mts';
import { repText, repEmail, customerText, TOOK_REP, settingAsk } from '../supabase/functions/api/deliver.ts';
import { settingAsk as deskAsk, extrasOf } from '../supabase/functions/admin/extras.ts';
const require = createRequire(import.meta.url);
const E = require('../engine/engine.js'); E.use(require('../engine/rules.json'), require('../engine/catalog.json'));
let n = 0; const t = (name: string, f: () => void) => { try { f(); n++; } catch (e) { console.error('✗ ' + name); throw e; } };
// the engine's own taken offer: a guessed outdoor place, the customer took the heaters with +
const o = E.compute({ guests: 60, table: 'tb-oak', chair: 'ch-nap', off: [], want: [], mine: ['heater'], tableware: 'no', date: '2027-01-20',
  event: { kind: 'wedding', setting: 'outdoor', food: 'buffet', time: 'evening', guessed: ['setting'] } });
const h = o.lines.find((l: any) => l.id === 'heater');
const spec = (lines: any[]): any => ({ orderId: '[REDACTED-PAN]', no: 'K-111111', createdAt: '2026-12-29T12:00:00Z', guests: 60, date: '2027-01-20',
  address: 'x 5', area: 'center', areaName: 'גוש דן', style: 'לבן', layout: '', note: '', viz: '', details: { lang: 'he' },
  customer: { email: 'a@example.com', phone: '0500000000', verified: true }, userId: 'u1', lines });
t('the engine marks a taken offer in the customer\'s voice', () => {
  assert.ok(h && /^הוספתם בעצמכם[.:] /.test(h.reason) && h.origin === 'picked', JSON.stringify(h));
});
const s = spec([{ id: 'heater', name: 'פטריית חימום', q: h.qty, reason: h.reason, origin: 'picked' }]);
t('the rep\'s mail says the customer added it, in text and HTML', () => {
  const txt = repText(s), html = repEmail(s, '').html;
  assert.ok(txt.includes(TOOK_REP) && !txt.includes('הוספתם בעצמכם'), txt);
  assert.ok(html.includes(TOOK_REP) && !html.includes('הוספתם בעצמכם'));
});
t('the engine\'s full-stop form (#1104) reads the same for the rep', () => {
  const r = 'הוספתם בעצמכם. ' + h.reason.replace(/^הוספתם בעצמכם[.:] /, ''), sp = spec([{ id: 'heater', name: 'פטריית חימום', q: h.qty, reason: r, origin: 'picked' }]);
  assert.ok(repText(sp).includes(TOOK_REP) && !repText(sp).includes('הוספתם בעצמכם'));
});
t('the customer\'s own mail keeps their voice', () => {
  assert.ok(customerText(s).includes('הוספתם בעצמכם'));
});
t('the rep\'s page turns it the same way (admin.html)', () => {
  const page = fs.readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
  assert.ok(page.includes(`String(l.reason).replace(/^הוספתם בעצמכם[.:] /,'${TOOK_REP}')`));
  const turn = new Function('l', 'return ' + /String\(l\.reason\)\.replace\([^)]*\)/.exec(page)![0]);
  for (const r of [h.reason, 'הוספתם בעצמכם. ' + h.reason.replace(/^הוספתם בעצמכם[.:] /, ''), 'הוספתם בעצמכם: x']) assert.ok(turn({ reason: r }).startsWith(TOOK_REP), r);
});
const H = { id: 'heater', name: 'פטריית חימום', q: 12, reason: 'הוספתם בעצמכם: x', origin: 'picked' }, U = { id: 'umb', name: 'שמשיה', q: 6, reason: 'הוספתם בעצמכם: y', origin: 'picked' };
const NONE = 'לא נשאל איפה האירוע, בפנים או בחוץ, ולכן לא נוספו שמשיות או פטריות חימום. לברר עם הלקוח.';
for (const [name, lines, want] of [
  ['none taken', [], NONE],
  ['an engine heater is not "taken"', [{ ...H, origin: 'auto' }], NONE],
  ['both taken', [H, U], 'לא נשאל איפה האירוע, בפנים או בחוץ. הלקוח הוסיף בעצמו פטריות חימום ושמשיות. לברר איתו.'],
  ['heaters taken, umbrellas not', [H], 'לא נשאל איפה האירוע, בפנים או בחוץ. הלקוח הוסיף בעצמו פטריות חימום, ושמשיות לא נוספו. לברר איתו.'],
  ['umbrellas taken, heaters not', [U], 'לא נשאל איפה האירוע, בפנים או בחוץ. הלקוח הוסיף בעצמו שמשיות, ופטריות חימום לא נוספו. לברר איתו.'],
] as [string, any[], string][]) {
  t(`the place ask, ${name}: the rep's mail and the desk read the same`, () => {
    assert.equal(settingAsk(lines), want); assert.equal(deskAsk(lines), want);
    const sp = { ...spec(lines), details: { lang: 'he', guessed: ['setting'] } };
    if (!lines.some((l) => l.origin === 'auto')) assert.ok(repText(sp).includes(want), repText(sp)); // an engine heater: the mail says the list is built for outside (an engine from before release 12)
    const x: any = extrasOf({ details: { guessed: ['setting'] } }, '', undefined, undefined, lines.map((l) => ({ ...l, qty: l.q })));
    assert.ok((x.zero || []).includes(want), JSON.stringify(x.zero));
  });
}
t('the engine\'s note for a guessed place, in a new wording, is not repeated to the rep', () => {
  const sp = { ...spec([H]), details: { lang: 'he', guessed: ['setting'] }, assumptions: ['לא נשאל אם האירוע בפנים או בחוץ, לכן לא נוספו שמשיות.'] };
  assert.ok(!repText(sp).includes('לא נשאל אם האירוע'));
});
console.log(`rep took offer: ${n} checks passed`);
