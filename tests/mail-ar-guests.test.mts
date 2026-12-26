// The mail's line under the title in Arabic (spec, night 27.12): the guest count takes the same Arabic number form as the
// spec page and the chat (3-10 ضيوف, 11-99 ضيفًا, round hundreds ضيف), not "400 ضيفًا" or "10 ضيفًا" for every count.
import assert from 'node:assert/strict';
import { warmIn } from '../supabase/functions/api/mail-lang.ts';
let n = 0;
for (const style of ['לבן', 'כפרי', 'עסקי נקי', '']) {
  assert.ok(warmIn(style, 10, 'ar').includes('10 ضيوف'), style + ' 10');
  assert.ok(warmIn(style, 45, 'ar').includes('45 ضيفًا'), style + ' 45');
  assert.ok(warmIn(style, 400, 'ar').includes('400 ضيف') && !warmIn(style, 400, 'ar').includes('400 ضيفًا'), style + ' 400');
  n++;
}
assert.ok(!/\d ضيفًا/.test(warmIn('כפרי', 200, 'ar')));
console.log(`mail-ar-guests: ${n} styles checked`);
