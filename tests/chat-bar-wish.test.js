// Run: node tests/chat-bar-wish.test.js — the chat passes a bar asked for in words, or taken back, to the engine (coordinator 28.12):
// a worded bar goes to the engine as wanted and asked (the engine owns how many: the CEO's ratio, a number the customer names wins),
// "בלי בר" / "без бара" / "بدون بار" / "no bar" go to it as off, and the reply's label starts at the request ("בעצם" dropped).
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { drive, run } = require('../tools/chat-harness.js');
const bars = (got) => (got.engine.lines || []).filter((l) => /^bar(-|:)/.test(l));
(async () => {
  let n = 0;
  // asked: the engine hears it (a family dinner has no bar ratio of its own, so the list gets bars only because they were asked for)
  { const plain = await drive(['bar', 'script', 30, '', 'ארוחה משפחתית בבית בחורף בערב, מזנון', { wish: 'לא, זה הכל' }]);
    const asked = await drive(['bar', 'script', 30, '', 'ארוחה משפחתית בבית בחורף בערב, מזנון', { wish: 'ורוצים גם בר' }]);
    assert.deepEqual(bars(plain.got), [], 'no bar ratio for a family dinner');
    assert.ok(bars(asked.got).length > 0, 'asked for: the engine puts bars on the list');
    assert.ok(asked.h.ctx.S.xWish.bar && asked.h.ctx.S.pick.x.bar === true, 'passed as wanted and asked');
    n++; }
  // taken back, in four languages: passed as off, and the reply says so without "בעצם"
  { const c = run('', () => null), off = (t) => JSON.parse(JSON.stringify(vm.runInContext(`offOf(${JSON.stringify(t)})`, c.ctx)));
    for (const [t, want] of [['בעצם בלי בר, ומזנון במקום מנות', ['bar']], ['без бара', ['bar']], ['بدون بار', ['bar']], ['no bar', ['bar']], ['בלי פופים ובלי פינת ישיבה', ['pouf', 'sofa', 'arm', 'coffee', 'sofam']], ['בלי הדומים', ['pouf']], ['בלי קאונטר', ['counter']], ['בלי ספות ליד השמשיות', []], ['без дивана у бара', []], ['no sofa near the bar', []],
      ['без пуфов и зонтов', ['pouf', 'umb']], ['بلا مظلات', ['umb']], ['שולחנות בר לא צריך', ['hibar']], ['בלי בר מצווה', []], ['בלי פינת ישיבה ורוצים גם בר', ['sofa', 'arm', 'coffee', 'sofam']], ['בלי שמשיות. ורוצים גם מאווררים', ['umb']], ['без пуфов и хотим бар', ['pouf']], ['אולי בלי בר', []], ['بدون بوفيه', []]]) {
      assert.deepEqual(off(t), want, t); n++; }
    const { h, got } = await drive(['bar off', 'script', 60, '', 'חתונה בגינה בקיץ בערב, 60 איש, מנות לשולחנות, ורוצים בר', { wish: 'בעצם בלי בר, ומזנון במקום מנות' }]);
    assert.equal(h.ctx.S.pick.x.bar, false, 'the bar goes to the engine as off');
    assert.equal(got.event.food, 'buffet', 'the buffet changes too');
    assert.ok(got.replies.includes('בלי בר: הבר לא ברשימה. אם תרצו, אפשר להוסיף אותו ברשימת הציוד.'), 'one item, "אותו", no "בעצם": ' + got.replies.join(' / '));
    n++; }
  { const c = run('', () => null), tr = (t, L) => vm.runInContext(`tr(${JSON.stringify(t)},${JSON.stringify(L)})`, c.ctx);
    assert.equal(tr('הבר לא ברשימה. אם תרצו, אפשר להוסיף אותו ברשימת הציוד.', 'en'), "The bar isn't on the list. If you'd like, you can add it in the equipment list.");
    assert.equal(tr('הבר לא ברשימה. אם תרצו, אפשר להוסיף אותו ברשימת הציוד.', 'ru'), 'Бара нет в списке. Если хотите, его можно добавить в списке оборудования.');
    assert.equal(tr('פינת הישיבה לא ברשימה. אם תרצו, אפשר להוסיף אותה ברשימת הציוד.', 'ru'), 'Зоны отдыха нет в списке. Если хотите, её можно добавить в списке оборудования.');
    assert.equal(tr('הבר לא ברשימה. אם תרצו, אפשר להוסיף אותו ברשימת הציוד.', 'ar'), 'البار ليس في القائمة. إن أردتم، يمكن إضافته في قائمة المعدات.');
    assert.equal(tr('הבר וההדומים לא ברשימה. אם תרצו, אפשר להוסיף אותם ברשימת הציוד.', 'en'), "The bar and the ottomans aren't on the list. If you'd like, you can add them in the equipment list.");
    n++; }
  // a number of bars they named rides as xWish.bar, which the page sends as asked_qty (engine #988 decides the list)
  { const c = run('', () => null), bc = (t) => vm.runInContext(`barCountOf(${JSON.stringify(t)})`, c.ctx);
    for (const [t, want] of [['רוצים שני ברים', 2], ['בר אחד מספיק', 1], ['ורוצים 3 ברים', 3], ['two bars please', 2], ['a single bar', 1], ['два бара', 2], ['один бар', 1], ['نريد بارين', 2], ['ثلاثة بارات', 3],
      ['ורוצים בר', 0], ['בר מצווה ל-13', 0], ['בר 13', 0], ['13 bar mitzvah', 0], ['שולחנות בר', 0], ['50 ברים', 0]]) { assert.equal(bc(t), want, t); n++; }
    const { h } = await drive(['bar 2', 'script', 60, '', 'חתונה בגינה בקיץ בערב, 60 איש, מזנון', { wish: 'ורוצים שני ברים' }]);
    assert.equal(h.ctx.S.xWish.bar, 2, 'the number rides on the wish');
    const src = /const askedQty=\(\)=>\{[^\n]*?return Object\.keys\(o\)\.length\?o:undefined\};/.exec(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8'))[0];
    const aq = vm.runInNewContext(src + ';askedQty', { S: h.ctx.S, Object, Number });
    assert.deepEqual(JSON.parse(JSON.stringify(aq())), { bar: 2 }, 'and the page sends it as asked_qty');
    assert.ok(/asked_qty:askedQty\(\)/.test(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8')), 'engineIn sends it');
    n++; }
  console.log(`bar wish: ${n} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
