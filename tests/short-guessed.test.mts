// Run: node --experimental-strip-types --no-warnings tests/short-guessed.test.mts
// Release 12 (spec, with chat's short flow next-chat-short): the chat asks five questions and chooses the place (outside) and the
// seating (everyone seated) for the customer without asking. Those choices arrive as event.guessed; the rep reads them as a question,
// never as the customer's answer, on the mail, in the text copy, on the desk card and in the CRM.
import assert from 'node:assert/strict';
import '../tools/fake-supabase.mts';
import { detailsText, repEmail, repText, crmPayload, repSummary } from '../supabase/functions/api/deliver.ts';
import { detailsText as deskText, extrasOf } from '../supabase/functions/admin/extras.ts';
(globalThis as any).Deno = { env: { get: (k: string) => ({ SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'short-guessed-key' } as Record<string, string>)[k] }, serve: () => {} };
const { guessedIn } = await import('../supabase/functions/api/index.ts');
const d = { season: 'winter', time: 'evening', setting: 'outdoor', food: 'buffet', seating: 'full' };
const spec: any = { orderId: '[REDACTED-PAN]', no: 'K-222222', createdAt: '2026-12-28T12:00:00Z', guests: 80, date: '2027-03-10', address: 'הברזל 3, תל אביב', area: 'center', areaName: 'גוש דן', style: 'עסקי נקי', layout: '', note: '',
  lines: [{ id: 'heater', q: 16, name: 'פטריית חימום', reason: 'אירוע בחוץ בחודשים הקרירים', origin: 'auto' }], viz: '', customer: { email: 'a@example.com', phone: '0500000000', verified: true }, userId: 'u1' };
let n = 0; const t = (name: string, f: () => void) => { f(); n++; };
t('the answers the customer gave read as before', () => { assert.equal(detailsText(d), 'חורף, בערב · בחוץ · מזנון · כולם יושבים ליד שולחנות'); });
t('a guessed place and seating are left out of the line', () => { assert.equal(detailsText({ ...d, guessed: ['setting', 'seating'] }), 'חורף, בערב · מזנון'); assert.equal(detailsText({ ...d, guessed: ['setting'] }), 'חורף, בערב · מזנון · כולם יושבים ליד שולחנות'); });
t('and read as questions for the rep, with what the list was built on', () => {
  const s = { ...spec, lines: [], details: { ...d, guessed: ['setting', 'seating'] } };
  const a = repSummary(s).asks;
  assert.ok(repSummary({ ...s, lines: spec.lines }).asks.includes('לא נשאל איפה האירוע, בפנים או בחוץ. הרשימה בנויה לאירוע בחוץ, לברר עם הלקוח.'), 'heaters on the list: says what it was built for');
  assert.ok(a.includes('לא נשאל איפה האירוע, בפנים או בחוץ, ולכן לא נוספו שמשיות או פטריות חימום. לברר עם הלקוח.'), a.join('|'));
  assert.ok(a.includes('לא נשאל איך יושבים. הרשימה בנויה לכך שכולם יושבים ליד שולחנות, לברר עם הלקוח.'));
  const x = repText(s, ''), h = repEmail(s, '').html;
  assert.ok(!x.includes('חורף, בערב · בחוץ') && x.includes('לא נשאל איפה האירוע') && h.includes('לא נשאל איפה האירוע'));
});
t('an order with nothing guessed has no such question', () => { assert.ok(!repText({ ...spec, details: d }, '').includes('לא נשאל')); });
t('the CRM keeps the answers and says which were chosen for the customer', () => { assert.deepEqual(crmPayload({ ...spec, details: { ...d, guessed: ['seating'] } }).event.details.guessed, ['seating']); });
t('the desk card reads them the same way', () => {
  assert.equal(deskText({ ...d, guessed: ['setting', 'seating'] }), 'חורף, בערב · מזנון');
  assert.deepEqual(extrasOf({ details: { ...d, guessed: ['setting', 'seating'] } }, '').zero, ['לא נשאל איפה האירוע, בפנים או בחוץ, ולכן לא נוספו שמשיות או פטריות חימום. לברר עם הלקוח.', 'לא נשאל איך יושבים. הרשימה בנויה לכך שכולם יושבים ליד שולחנות, לברר עם הלקוח.'], 'the desk asks them first, as the mail does');
  assert.ok(!('zero' in extrasOf({ details: d }, '')), 'nothing guessed, nothing asked');
  assert.equal(deskText(d), 'חורף, בערב · בחוץ · מזנון · כולם יושבים ליד שולחנות');
});
t('only the two known fields pass, once each', () => {
  assert.deepEqual(guessedIn(['setting', 'seating', 'setting', 'food', '<b>', 3]), { guessed: ['setting', 'seating'] });
  assert.deepEqual(guessedIn('setting'), {}); assert.deepEqual(guessedIn(undefined), {});
});
const { cleanInput } = await import('../supabase/functions/api/lines.ts');
t('the server keeps the guessed codes for its engine, so its list is the one the customer saw', () => {
  const c = cleanInput({ event: { kind: 'company', setting: 'outdoor', guessed: ['setting', 'seating', 'setting', 'x', 5] } }, 80, '2027-03-10') as any;
  assert.deepEqual(c.event.guessed, ['setting', 'seating']);
  assert.ok(!('guessed' in (cleanInput({ event: { kind: 'company', setting: 'outdoor' } }, 80, '2027-03-10') as any).event));
});
t('the engine\'s own note for a guessed place is read once, as the rep\'s question', () => {
  const s = { ...spec, lines: [], details: { ...d, guessed: ['setting'] }, assumptions: ['לא נשאל אם האירוע בפנים או בחוץ, לכן לא נוספו שמשיות או פטריות חימום.', 'אירועים עד 100 אורחים. מעל זה הבקשה עוברת לנציג.'] };
  const x = repText(s, '');
  assert.equal(x.split('לא נוספו שמשיות או פטריות חימום').length - 1, 1, 'once');
  assert.ok(x.includes('אירועים עד 100 אורחים'), 'other notes stay');
});
t('over 100 guests the rep reads it once, under what is unusual', () => {
  const s = { ...spec, guests: 300, overMax: true, assumptions: ['קיסר עושה אירועים עד 100 אורחים. בקשה גדולה יותר עוברת לנציג.', 'עוד הנחה'] };
  const x = repText(s, '');
  assert.equal(x.split('\n').filter((l) => /מעל 100|עד 100 אורחים/.test(l)).length, 1, 'once');
  assert.ok(x.includes('עוד הנחה'));
  assert.ok(repText({ ...s, guests: 80, overMax: false }, '').includes('עד 100 אורחים'), 'under 100 the engine line stays');
});
console.log(`short guessed: ${n} checks passed`);
