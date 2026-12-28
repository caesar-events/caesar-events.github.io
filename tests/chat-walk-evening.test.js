// Run: node tests/chat-walk-evening.test.js. Chat walk 27.12 evening, as new customers: three answers a customer would notice.
// "כיסאות לבנים" when the white Napoleon chair is already picked, and "עמדת קבלה" (always in the list) were sent to the
// representative instead of "in the spec"; bar tables answer the seating question; a stage alone is named a stage; a cake table is said once; an Arabic month in the customer's own naming ("تشرين الثاني", not "نوفمبر"); and "שבת חתן, ארוחת שישי…" read as a family meal got "נשמע נהדר" instead of "מזל טוב".
const assert = require('node:assert/strict');
const { drive, unesc } = require('../tools/chat-harness.js');
const vm = require('vm');
const sumAr = h => vm.runInContext('sumRows(t=>tr(t,chatLang()),t=>TR[t]&&TR[t][TRI[chatLang()]]||tr(t,chatLang()))', h.ctx).replace(/<[^>]+>/g, ' '); // night 28.12: the month stands in the summary, in the customer's own naming
const lines = h => [...h.els.chat.innerHTML.replace(/ <span class="cj"><\/span>/g,'</p><p class="cb">').matchAll(/<p class="cb([^"]*)">(.*?)<\/p>/g)].filter(m => !/\bme\b/.test(m[1])).map(m => unesc(m[2].replace(/<[^>]+>/g, '')).replace(/^[^:]{0,14}:\s*/, ''));
(async () => {
  let { h } = await drive(['white chairs', 'script', 100, '', 'חתונה בספטמבר בערב באולם עם הגשה לשולחנות', { wish: 'שולחן אבירים ארוך לזוג וכיסאות לבנים' }]);
  assert.equal(h.ctx.S.pick.chair, 'ch-nap');
  assert.ok(lines(h).includes('כיסאות לבנים: נכנס לרשימה.'), lines(h).join(' | '));
  ({ h } = await drive(['white chairs en', 'script', 80, '', 'wedding in June, evening, outdoors, buffet', { wish: 'white chairs please' }]));
  assert.ok(lines(h).includes('white chairs please: Added to the list.'), lines(h).join(' | '));
  ({ h } = await drive(['reception', 'script', 70, '', 'כנס לקוחות של החברה, 70 איש, בבוקר במשרדים, כיבוד קל וקפה', { wish: 'עמדת קבלה ושולחנות בר' }]));
  assert.ok(lines(h).includes('עמדת קבלה: נכנס לרשימה.'), lines(h).join(' | '));
  ({ h } = await drive(['chatan family', 'script', 45, '', 'שבת חתן, ארוחת שישי בערב בבית הכנסת, הגשה לשולחנות', {}]));
  assert.equal(h.ctx.S.event.kind, 'family'); assert.ok(lines(h).includes('מזל טוב!') && !lines(h).includes('נשמע נהדר.'), lines(h).join(' | '));
  ({ h } = await drive(['chatan en', 'script', 40, '', 'shabbat chatan dinner', {}]));
  assert.ok(lines(h).includes('Congratulations!'), lines(h).join(' | '));
  ({ h } = await drive(['family stays', 'script', 30, '', 'ארוחת שישי משפחתית בבית', {}]));
  assert.ok(lines(h).includes('נשמע נהדר.'), 'a plain family dinner keeps its own line');
  // Arabic months are said in one system, the local one, whichever the customer typed (coordinator 28.12)
  ({ h } = await drive(['ar month lev', 'script', 30, '', 'عيد ميلاد في تشرين الثاني بالمسا', {}]));
  assert.ok(sumAr(h).includes('تشرين الثاني') && !sumAr(h).includes('نوفمبر'), sumAr(h));
  ({ h } = await drive(['ar month', 'script', 30, '', 'عيد ميلاد في نوفمبر بالمسا', {}]));
  assert.ok(sumAr(h).includes('تشرين الثاني') && !sumAr(h).includes('نوفمبر'), sumAr(h));
  // coordinator's list: bar tables in the first sentence answer the seating question (some stand)
  ({ h } = await drive(['bar tables', 'script', 70, '', 'ערב גיבוש לעובדים במשרד, שולחנות בר וכיבוד קל', {}]));
  assert.equal(h.ctx.S.event.seating, 'mixed'); assert.ok(!h.ctx.CH.qs.some((q, i) => q[2] === 'seating' && !h.ctx.CH.auto[i]), 'the seating question is not asked');
  ({ h } = await drive(['bar tables, all sit', 'script', 70, '', 'אירוע חברה, כולם יושבים סביב שולחנות, ועוד שולחנות בר ליד הבר', {}]));
  assert.equal(h.ctx.S.event.seating, 'full', 'everyone sits still wins');
  // a stage alone is named a stage; tent and chuppah together keep the group name
  ({ h } = await drive(['stage', 'script', 60, '', 'אירוע חברה', { wish: 'במה קטנה להרצאה' }]));
  assert.ok(lines(h).includes('במה: זה לא ברשימה, אבל רשמתי לנציג לתכנן את המקום.'), lines(h).join(' | '));
  ({ h } = await drive(['stage ru', 'script', 50, '', 'корпоратив в офисе зимой вечером, фуршет', { wish: 'нужна сцена для выступления' }]));
  assert.ok(lines(h).some(l => l.startsWith('Сцена: ')) && !lines(h).some(l => /хуп/i.test(l)), lines(h).join(' | '));
  // spec's walk: a cake and a gift table are said once, not again in the wish pass
  ({ h } = await drive(['tables once', 'script', 60, '', 'בר מצווה', { wish: 'שולחן לעוגה ושולחן למתנות, והכל בלבן גם המפות' }]));
  const l2 = lines(h); assert.equal(l2.filter(l => l.includes('שולחן לעוגה')).length, 1, l2.join(' | '));
  assert.ok(l2.includes('הכל בלבן גם המפות: המפות נכנסו לרשימה, ואת שאר הבקשה העברתי לנציג.'), l2.join(' | '));
  console.log('chat-walk-evening: ok');
})().catch(e => { console.error(e); process.exit(1) });
