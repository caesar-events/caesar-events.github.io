// UX 22.12, a full walk as a customer on the phone in Hebrew and Russian with a long request (integration acc05f94) found these:
// 1. Russian and Arabic words for the pieces ("зонты, пуфы, стойка и высокие барные столы", "مظلات، بوفات، كاونتر") were not read:
//    nothing was added to the list, and the chat said the whole request went to the representative. The Hebrew request got 17 lines, the Russian 8.
// 2. A long Hebrew request got five identical lines, "X: נכנס למפרט.", one under the other. Three or more are now one line that names them.
// 3. Tablecloths the customer asked for in words ("белые скатерти") read on the list "to match the style you chose", a style they never chose.
'use strict';
const assert = require('assert'), fs = require('fs'), vm = require('vm');
const W = require('../chat/words.js');
const E = require('../engine/engine.js');
const { drive } = require('../tools/chat-harness.js');
const has = (t, want) => assert.deepStrictEqual(W.wishedOf(t).sort(), want.sort(), t);
has('зонты, пуфы, стойка и высокие барные столы', ['umb', 'pouf', 'counter', 'hibar']);
has('уголок для отдыха у бара', ['sofa', 'arm', 'coffee']);
has('барная стойка и диван', ['bar', 'sofa']); // a bar counter is the drinks bar, not the serving counter
has('مظلات، بوفات، كاونتر وطاولات بار عالية', ['umb', 'pouf', 'counter', 'hibar']);
has('بوفيه مفتوح', []); // a buffet is not a pouf
has('без зонтов', []);
has('بدون مظلات', []);
has('פינת ישיבה ליד הבר, שמשיות, פופים, דלפק ושולחנות בר גבוהים', ['sofa', 'arm', 'coffee', 'umb', 'pouf', 'counter', 'hibar']);
(async () => {
  const ADDED = 'נכנסו למפרט: ';
  {
    const { h, got } = await drive(['ru long', 'ai', 100, '', 'помолвка', { when: 'Лето, вечером', wish: 'уголок для отдыха у бара, зонты, пуфы, стойка и высокие барные столы, белые скатерти, свечи и сцена для музыкантов' }]);
    assert.deepStrictEqual(got.replies, [ADDED + 'уголок для отдыха у бара, зонты, пуфы, стойка, высокие барные столы.'], 'Russian: one line names what went in');
    for (const k of ['sofa', 'umb', 'pouf', 'counter', 'hibar']) assert.strictEqual(h.ctx.S.pick.x[k], true, 'Russian asks for ' + k);
    assert.strictEqual(h.ctx.S.clothMine, true, 'the tablecloths are the customer\'s own words');
  }
  {
    const { got } = await drive(['he long', 'ai', 100, '', 'חתונה קטנה', { when: 'קיץ, ערב', wish: 'פינת ישיבה ליד הבר, שמשיות, פופים, דלפק ושולחנות בר גבוהים' }]);
    assert.deepStrictEqual(got.replies, [ADDED + 'פינת ישיבה ליד הבר, שמשיות, פופים, דלפק, שולחנות בר גבוהים.']);
  }
  {
    const { got } = await drive(['he two', 'ai', 60, '', 'חתונה קטנה', { when: 'קיץ, ערב', wish: 'שמשיות ופופים' }]);
    assert.deepStrictEqual(got.replies, ['שמשיות: נכנס למפרט.', 'פופים: נכנס למפרט.'], 'two parts keep a line each');
  }
  {
    const { h, got } = await drive(['he mixed', 'ai', 60, '', 'חתונה קטנה', { when: 'קיץ, ערב', wish: 'שמשיות, פופים, דלפק, ספסל עץ ארוך' }]);
    assert.strictEqual(got.replies[0], ADDED + 'שמשיות, פופים, דלפק.', got.replies.join(' | '));
    assert.deepStrictEqual(got.replies.slice(1), ['ספסל עץ ארוך: העברתי לנציג, והוא יחזור אליכם על זה.'], 'a part for the representative keeps its own line');
    assert.ok(h.els.chat.innerHTML.includes('<b>נכנסו למפרט:</b>'), 'the line is drawn with its words in bold, as the other done lines');
  }
  {
    const { h } = await drive(['ru cloth', 'ai', 60, '', 'день рождения', { when: 'Лето, вечером', wish: 'белые скатерти' }]);
    const S = h.ctx.S, x = S.pick.x || {};
    const o = E.compute({ guests: S.guests, event: Object.assign({}, S.event, { layout: S.layout || 'rows' }), table: S.pick.table, chair: S.pick.chair, cloth: S.add.cloth ? (S.clothMine ? true : 'style') : false, tableware: 'ask', off: [], want: Object.keys(x).filter(k => x[k] === true), mine: [] });
    const cl = o.lines.find(l => l.id === 'tablecloth');
    assert.ok(cl && !/הסגנון/.test(cl.why || cl.reason || ''), 'not "to match the style you chose": ' + JSON.stringify(cl));
  }
  const lang = vm.createContext({});
  for (const f of ['words', 'questions', 'lang']) vm.runInContext(fs.readFileSync(`chat/${f}.js`, 'utf8'), lang);
  assert.strictEqual(vm.runInContext('TR["נכנסו למפרט:"].join("|")', lang), 'Added to the list:|Добавлено в список:|أُضيف إلى القائمة:');
  console.log('ux-walk-friction3: ok');
})().catch(e => { console.error(e); process.exit(1); });
