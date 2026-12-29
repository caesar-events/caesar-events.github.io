// The warm line under the mail's title fits any kind of event (29.12): no toast, holiday, meal or company in it, whatever
// style the customer picked, in all four languages.
import assert from 'node:assert/strict';
import { warm } from '../supabase/functions/api/deliver.ts';
import { warmIn } from '../supabase/functions/api/mail-lang.ts';
const STYLES = ['לבן', 'יווני', 'בוהו שיק', 'כפרי', 'קלאסי', 'עסקי נקי', 'מודרני', ''];
const BAD = /כוסית|חופשה|ארוחה|חברה|קליל|glass|toast|holiday|meal|company|open, light|бокал|отпуск|корпоратив|лёгк|الكؤوس|إجازة|وجبة|شركة|خفيف/i;
// Russian: the guest word agrees with any number (21 гостя after для, not 21 гость with a plural verb)
assert.ok(warmIn('כפרי', 21, 'ru').includes('для 21 гостя'));
let n = 0;
for (const st of STYLES) for (const g of [1, 15, 50, 300]) {
  const lines = [warm(st, g), warmIn(st, g, 'en'), warmIn(st, g, 'ru'), warmIn(st, g, 'ar')];
  for (const l of lines) { assert.ok(!BAD.test(l), `${st || 'none'} ${g}: ${l}`); assert.ok(l.includes(String(g)) || /ضيف|guest/.test(l), l); n++; }
}
console.log(`warm line fits any event: ${n} checks passed`);
