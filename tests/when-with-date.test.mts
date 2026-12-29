// Run: node --experimental-strip-types --no-warnings tests/when-with-date.test.mts
// (29.12, spec's walk of a mid-April evening bar mitzvah outdoors) The heaters stay: the CEO's rule is a heater per 5 guests
// outside in the cool months, and an April evening outside is cool. But the rep read "חורף, בערב" next to "15.4.2027":
// with a real event date the season word stays out of the mail's and the desk's line, because the date already says when.
import assert from 'node:assert/strict';
import { detailsText, hasDay } from '../supabase/functions/api/deliver.ts';
import { detailsText as deskText, extrasOf } from '../supabase/functions/admin/extras.ts';
let n = 0; const t = (name: string, f: () => void) => { f(); n++; };
const d = { season: 'winter', time: 'evening', setting: 'outdoor', food: 'served', seating: 'full' };
t('with a date: no season word, the time stays', () => {
  assert.equal(detailsText(d, '2027-04-15'), 'בערב · בחוץ · הגשה לשולחנות · כולם יושבים ליד שולחנות');
  assert.equal(deskText(d, '2027-04-15'), detailsText(d, '2027-04-15'), 'the desk reads as the mail');
  assert.ok(!/חורף/.test(detailsText(d, '2027-04-15')));
});
t('without a real date the chat\'s season still shows', () => {
  for (const date of ['', undefined, '2027-13-01', '2027-04-32', 'soon', '15.4.2027']) {
    assert.equal(detailsText(d, date as string), 'חורף, בערב · בחוץ · הגשה לשולחנות · כולם יושבים ליד שולחנות', String(date));
    assert.equal(deskText(d, date), detailsText(d, date as string), String(date));
  }
  assert.equal(detailsText(d), 'חורף, בערב · בחוץ · הגשה לשולחנות · כולם יושבים ליד שולחנות', 'old callers unchanged');
});
t('a date with no time leaves the line without a when', () => {
  assert.equal(detailsText({ season: 'summer', setting: 'indoor' }, '2027-07-01'), 'בפנים');
});
t('hasDay reads only a real YYYY-MM-DD', () => {
  assert.ok(hasDay('2027-04-15')); for (const x of ['', '2027-4-15', '2027-00-10', '20270415', 'x']) assert.ok(!hasDay(x), x);
});
t('the desk card takes the order\'s event date', () => {
  assert.equal(extrasOf({ details: d }, '', undefined, '2027-04-15').details, 'בערב · בחוץ · הגשה לשולחנות · כולם יושבים ליד שולחנות');
  assert.equal(extrasOf({ details: d }, '').details, 'חורף, בערב · בחוץ · הגשה לשולחנות · כולם יושבים ליד שולחנות');
  assert.ok(require_desk_passes_date(), 'admin/index.ts passes event_date to extrasOf');
});
function require_desk_passes_date() {
  const fs = (globalThis as any).process.getBuiltinModule('node:fs');
  return /extrasOf\([^;]*event_date(?:, \(x as \{ lines\?: unknown \}\)\.lines)?\)/.test(fs.readFileSync(new URL('../supabase/functions/admin/index.ts', import.meta.url), 'utf8'));
}
console.log(n + ' when-with-date tests passed');
