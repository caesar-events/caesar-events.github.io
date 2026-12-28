// Run: node tests/chat-white-chatan.test.js. Spec's cross-check 27.12: "ואני רוצה שהכל יהיה בלבן, גם המפות" was split into
// "שהכל יהיה בלבן: העברתי לנציג" and "המפות: נכנס לרשימה", which read as two requests. Now "also the X" after a colour stays with
// it: the tablecloths are said to be in and the rest goes to the rep, in one line. And a groom's or bride's Shabbat gets a warm line.
const assert = require('node:assert/strict');
const { run, idle, unesc } = require('../tools/chat-harness.js');
const lines = h => [...h.els.chat.innerHTML.replace(/ <span class="cj"><\/span>/g,'</p><p class="cb">').matchAll(/<p class="cb([^"]*)">(.*?)<\/p>/g)].map(m => unesc(m[2].replace(/<[^>]+>/g, '')).replace(/^[^:]{0,14}:\s*/, ''));
async function talk(say) { const h = run('?live=1&chat=script', () => null); h.ctx.S.guests = 40; h.ctx.openChat(); await idle(h); for (const a of say) { await h.ctx.answer(a); await idle(h) } return h }
(async () => {
  const W = require('../chat/words.js');
  assert.deepEqual(W.wishParts('ואני רוצה שהכל יהיה בלבן, גם המפות'), ['שהכל יהיה בלבן, גם המפות'], 'one request');
  assert.deepEqual(W.wishParts('פינת ישיבה, גם בר משקאות'), ['פינת ישיבה', 'בר משקאות'], 'two pieces stay two');
  let l = lines(await talk(['יום הולדת', 'קיץ, בערב', 'מזנון', 'ואני רוצה שהכל יהיה בלבן, גם המפות']));
  assert.ok(l.includes('שהכל יהיה בלבן, גם המפות: המפות נכנסו לרשימה, ואת שאר הבקשה העברתי לנציג.'), l.join(' | '));
  for (const o of ['שבת חתן', 'שבת כלה בבית של ההורים']) { l = lines(await talk([o])); assert.ok(l.includes('מזל טוב!'), o + ': ' + l.join(' | ')) }
  console.log('chat-white-chatan: ok');
})().catch(e => { console.error(e); process.exit(1) });
