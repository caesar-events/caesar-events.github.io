// Run: node tests/chat-bar-wish.test.js — a bar the customer asks for in words goes on the list when the engine's own rule put none there
// (a family dinner has no bar ratio), and never a second one on top of the engine's (coordinator 28.12; the engine adds an asked bar only
// when the list has none: engine.js hasBar, contract 1.4 'asked'). The chat says "נכנס למפרט" only when the bar is really on the list.
const assert = require('node:assert/strict');
const { drive } = require('../tools/chat-harness.js');
const bars = (got) => (got.engine.lines || []).filter((l) => /^bar(-|:)/.test(l));
(async () => {
  let n = 0;
  for (const [guests, first, wish, want] of [
    [30, 'ארוחה משפחתית בבית בחורף בערב, מזנון', 'לא, זה הכל', []],
    [30, 'ארוחה משפחתית בבית בחורף בערב, מזנון', 'ורוצים גם בר', ['bar-white:1']],
    [30, 'ארוחה משפחתית בבית בחורף בערב, מזנון, ופינת ישיבה ובר', 'לא, זה הכל', ['bar-white:1']],
    [70, 'חתונה בגינה בקיץ בערב, מזנון, כולם יושבים', 'לא, זה הכל', ['bar-white:4']],
    [70, 'חתונה בגינה בקיץ בערב, מזנון, כולם יושבים', 'ורוצים גם בר', ['bar-white:4']],
  ]) {
    const { got } = await drive(['bar', 'script', guests, '', first, { wish }]);
    assert.deepEqual(bars(got), want, `${first} + ${wish}: ${bars(got).join(',') || 'no bar'}`);
    if (/בר$/.test(wish)) assert.ok(got.replies.some((r) => /^בר: נכנס למפרט\.$/.test(r)), 'the chat says it is on the list: ' + got.replies.join(' / '));
    n++;
  }
  console.log(`bar wish: ${n} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
