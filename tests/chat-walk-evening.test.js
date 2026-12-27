// Run: node tests/chat-walk-evening.test.js. Chat walk 27.12 evening, as new customers: three answers a customer would notice.
// "כיסאות לבנים" when the white Napoleon chair is already picked, and "עמדת קבלה" (always in the list) were sent to the
// representative instead of "in the spec"; an Arabic month in the customer's own naming ("تشرين الثاني", not "نوفمبر"); and "שבת חתן, ארוחת שישי…" read as a family meal got "נשמע נהדר" instead of "מזל טוב".
const assert = require('node:assert/strict');
const { drive, unesc } = require('../tools/chat-harness.js');
const lines = h => [...h.els.chat.innerHTML.matchAll(/<p class="cb([^"]*)">(.*?)<\/p>/g)].filter(m => !/\bme\b/.test(m[1])).map(m => unesc(m[2].replace(/<[^>]+>/g, '')).replace(/^[^:]{0,14}:\s*/, ''));
(async () => {
  let { h } = await drive(['white chairs', 'script', 100, '', 'חתונה בספטמבר בערב באולם עם הגשה לשולחנות', { wish: 'שולחן אבירים ארוך לזוג וכיסאות לבנים' }]);
  assert.equal(h.ctx.S.pick.chair, 'ch-nap');
  assert.ok(lines(h).includes('כיסאות לבנים: נכנס למפרט.'), lines(h).join(' | '));
  ({ h } = await drive(['white chairs en', 'script', 80, '', 'wedding in June, evening, outdoors, buffet', { wish: 'white chairs please' }]));
  assert.ok(lines(h).includes('white chairs please: Added to the list.'), lines(h).join(' | '));
  ({ h } = await drive(['reception', 'script', 70, '', 'כנס לקוחות של החברה, 70 איש, בבוקר במשרדים, כיבוד קל וקפה', { wish: 'עמדת קבלה ושולחנות בר' }]));
  assert.ok(lines(h).includes('עמדת קבלה: נכנס למפרט.'), lines(h).join(' | '));
  ({ h } = await drive(['chatan family', 'script', 45, '', 'שבת חתן, ארוחת שישי בערב בבית הכנסת, הגשה לשולחנות', {}]));
  assert.equal(h.ctx.S.event.kind, 'family'); assert.ok(lines(h).includes('מזל טוב!') && !lines(h).includes('נשמע נהדר.'), lines(h).join(' | '));
  ({ h } = await drive(['chatan en', 'script', 40, '', 'shabbat chatan dinner', {}]));
  assert.ok(lines(h).includes('Congratulations!'), lines(h).join(' | '));
  ({ h } = await drive(['family stays', 'script', 30, '', 'ארוחת שישי משפחתית בבית', {}]));
  assert.ok(lines(h).includes('נשמע נהדר.'), 'a plain family dinner keeps its own line');
  // UX final walk: an Arabic month is repeated in the customer's own naming
  ({ h } = await drive(['ar month lev', 'script', 30, '', 'عيد ميلاد في تشرين الثاني بالمسا', {}]));
  assert.ok(lines(h).some(l => l.includes('في تشرين الثاني')) && !lines(h).some(l => l.includes('نوفمبر')), lines(h).join(' | '));
  ({ h } = await drive(['ar month', 'script', 30, '', 'عيد ميلاد في نوفمبر بالمسا', {}]));
  assert.ok(lines(h).some(l => l.includes('في نوفمبر')), lines(h).join(' | '));
  console.log('chat-walk-evening: ok');
})().catch(e => { console.error(e); process.exit(1) });
