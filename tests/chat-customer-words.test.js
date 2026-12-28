// Run: node tests/chat-customer-words.test.js. Spec's cross-check 27.12 and the chat's own real openings, in four languages:
// 1. a table for a use ("שולחן לעוגה ושולחן למתנות") is equipment: said as one line for the rep, never "the cake isn't in the
//    list", the second table is not dropped, and it doesn't make the food "light refreshments";
// 2. an engagement is said back as an engagement, not a wedding;
// 3. the place the customer named is said back, not the sample venue's sea; "the house's yard" is outside, not both;
// 4. "I don't know how many will come" at the first question gets a line about the guest count;
// 5. a Russian greeting with a name is "Здравствуйте, Анна!".
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { run, idle, unesc } = require('../tools/chat-harness.js');
const lines = h => [...h.els.chat.innerHTML.replace(/ <span class="cj"><\/span>/g,'</p><p class="cb">').matchAll(/<p class="cb([^"]*)">(.*?)<\/p>/g)].map(m => unesc(m[2].replace(/<[^>]+>/g, '')).replace(/^[^:]{0,14}:\s*/, ''));
async function talk(say, sample) {
  const h = run('?live=1&chat=script', () => null); h.ctx.S.guests = 40; if (sample) { h.ctx.S.sample = true; h.ctx.S.photo = '' }
  h.ctx.openChat(); await idle(h); for (const a of say) { await h.ctx.answer(a); await idle(h) } return h;
}
(async () => {
  for (const [say, want] of [
    ['מסיבת יום הולדת, צריך שולחן לעוגה ושולחן למתנות', 'שולחן לעוגה ושולחן למתנות: רשמתי לנציג, ובקטלוג יש שולחנות תצוגה.'],
    ['день рождения, нужен отдельный стол для торта', 'Стол для торта: записал для представителя, а в каталоге есть столы для выкладки.'],
    ['خطوبة، نحتاج طاولة للكعكة وطاولة للهدايا', 'طاولة للكعكة وطاولة للهدايا: سجّلتها للمندوب، وفي الكتالوج طاولات عرض.'],
    ['birthday, we need a table for the cake', 'A table for the cake: I\'ve noted it for the representative, and the catalog has display tables.']]) {
    const h = await talk([say]), l = lines(h).join(' | ');
    assert.ok(l.includes(want), `${say}: ${l}`);
    assert.ok(!/עוגה: את זה|Торт: это|الكعكة: هذا|Cake: /.test(l), `${say}: the cake is not called outside the list`);
    assert.notEqual(vm.runInContext('lastOf(foodOf,saidSoFar())', h.ctx), 'light', `${say}: a cake table doesn't set the food`);
  }
  // night 28.12: the season and time of the first answer are read (and shown in the summary), not said back as a line
  for (const say of ['אירוסין בגינה בקיץ בערב', 'помолвка во дворе летом вечером', 'خطوبة أخي في الصيف مساءً', 'engagement party in summer evening']) {
    const h = await talk([say]), e = vm.runInContext('eventProfile()', h.ctx);
    assert.deepEqual([e.season, e.time], ['summer', 'evening'], say);
    assert.ok(!lines(h).some(x => /הבנתי שהאירוסין|Записал: помолвка|سجّلت: خطوبة|Noted: the engagement/.test(x)), `${say}: ${lines(h).join(' | ')}`);
  }
  // night 28.12: the place is no longer said back as a line of its own; it stands in the summary, as a line the customer can change
  for (const [say, row] of [['מסיבת רווקות בגינה של ההורים, בערב', 'בחוץ'], ['خطوبة في ساحة البيت مساءً', 'في الخارج'], ['день рождения во дворе дома', 'На улице'], ['יום הולדת', 'המקום לדוגמה']]) {
    const h = await talk([say, 'קיץ, בערב'], true), l = lines(h);
    assert.equal(vm.runInContext('eventProfile().setting', h.ctx), 'outdoor', `${say}: read as outdoors`);
    assert.ok(!l.some(x => /הבנתי שהאירוע בחוץ|בחוץ, רשמתי|المناسبة في الخارج|في الخارج، سجّلت|мероприятие на улице|На улице, записал/.test(x)), `${say}: no stock line about the place: ${l.join(' | ')}`);
    const r = vm.runInContext('sumRows(t=>TR[t]&&chatLang()!=="he"?TR[t][{en:0,ru:1,ar:2}[chatLang()]]:t,t=>t)', h.ctx).replace(/<[^>]+>/g, ' ');
    assert.ok(r.includes(row), `${say}: the summary says where: ${r}`);
  }
  for (const [say, want] of [['לא יודע כמה יגיעו', 'אין בעיה, את מספר האורחים אפשר לשנות בכל שלב.'], ['не знаю, сколько будет гостей', 'Ничего страшного, число гостей можно изменить в любой момент.'], ['ما بعرف كم ضيف رح يجي', 'لا مشكلة، يمكنكم تغيير عدد الضيوف في أي وقت.']]) {
    const l = lines(await talk([say])); assert.ok(l.includes(want), `${say}: ${l.join(' | ')}`);
  }
  const src = require('node:fs').readFileSync('chat/chat.js', 'utf8');
  assert.ok(src.includes("(L==='ru'?'Здравствуйте, ':hey+' ')+nm+'!'"), 'Russian greeting with a name has its comma');
  console.log('chat-customer-words: ok');
})().catch(e => { console.error(e); process.exit(1) });
