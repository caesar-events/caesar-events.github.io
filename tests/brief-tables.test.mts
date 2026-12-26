// A separate table asked for in the chat (spec, night 27.12): "a table for the cake" is equipment, so the rep reads it as an
// ask, and the cake in it is not listed as outside the catalog. A cake on its own still is.
import assert from 'node:assert/strict';
import { chatBrief, briefLines, tableAsks } from '../supabase/functions/api/chatbrief.ts';
import { chatOf } from '../supabase/functions/admin/extras.ts';
const one = (a: string) => chatBrief([{ q: 'q', a, free: true }]);
let n = 0; const t = (name: string, f: () => void) => { f(); n++; };
t('four languages: the table and its uses, and no cake outside the catalog', () => {
  for (const [a, uses] of [
    ['יום הולדת 60 לאמא, צריך שולחן לעוגה ולמתנות', ['לעוגה', 'למתנות']],
    ['Кейтеринг, подача к столам. И нужен отдельный стол для торта', ['לעוגה']],
    ['خطوبة أخي، في ساحة البيت مساءً. نحتاج طاولة للكعكة وطاولة للهدايا', ['לעוגה', 'למתנות']],
    ['We need a separate table for the cake and gifts', ['לעוגה', 'למתנות']],
    ['שולחנות לקינוחים ולעוגה', ['לעוגה', 'לקינוחים']],
  ] as [string, string[]][]) {
    const b = one(a);
    assert.deepEqual([...(b.tables || [])].sort(), [...uses].sort(), a);
    assert.ok(!b.outside.includes('עוגה'), a);
    assert.equal(b.quotes.length, 1, 'the customer\'s own words go with it: ' + a);
  }
});
t('a cake with no table is still outside the catalog, and a table with no use says nothing', () => {
  assert.deepEqual(one('מביאים עוגה מהקונדיטוריה').outside, ['עוגה']);
  assert.equal(one('מביאים עוגה מהקונדיטוריה').tables, undefined);
  const b = one('שולחן ארוך באמצע. העוגה מגיעה מהקונדיטוריה');
  assert.equal(b.tables, undefined, 'the use has to be in the same sentence as the table');
  assert.deepEqual(b.outside, ['עוגה']);
  assert.deepEqual(one('Столы круглые, пожалуйста').tables, undefined);
  assert.deepEqual(tableAsks('שולחנות עגולים').uses, []);
});
t('the mail and the desk read the same first line', () => {
  const b = one('צריך שולחן לעוגה ולמתנות');
  assert.deepEqual(briefLines(b), ['ביקשו בשיחה שולחן נפרד: לעוגה, למתנות.']);
  assert.deepEqual(chatOf({ chat: [], brief: b }).brief, briefLines(b));
  assert.deepEqual(chatOf({ chat: [], brief: { tables: ['<b>x</b>', 3] } }).brief.length, 1);
});
console.log(`brief-tables: ${n} checks passed`);
