// Run: node tests/ux-general-list.test.js   (no dependencies)
// UX night 27.12: a customer who skips the questions gets a general list (by guest count only).
// The live logs showed Noam doing exactly that at 23:46 and never meeting the chat: the card that says
// "this is a general list" and offers the questions was hidden whenever the live picture service was on,
// which is always on the live site. Now:
// - skipped() depends only on whether the questions were answered, not on the picture service
// - the card shows on the result screen and again on the list screen, with the same words and button
// - the words are ones every language already has (no new strings to translate)
const fs = require('fs'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const lang = fs.readFileSync(__dirname + '/../chat/lang.js', 'utf8');
let n = 0; const ok = (name, f) => { f(); n++; console.log('ok', name); };
const CARD = 'זו רשימה כללית. כמה שאלות קצרות יתאימו אותה לאירוע שלכם.', BTN = 'להתאים לאירוע שלכם';

ok('skipped() is about the questions only, so it holds on the live site too', () => {
  const m = html.match(/const skipped=\(\)=>([^;]*);/); assert.ok(m, 'skipped() not found');
  assert.equal(m[1].trim(), '!S.event');
  const f = new Function('S', 'VZ', 'return (' + m[1] + ')');
  assert.equal(f({ event: null }, { on: true }), true, 'live picture service on, questions skipped: still a general list');
  assert.equal(f({ event: { kind: 'x' } }, { on: true }), false);
});

ok('the result screen and the list screen both carry the card with its button', () => {
  const cards = html.split("skipped()?'<div class=\"gencard\"><p>'+tu('" + CARD + "')").length - 1;
  assert.equal(cards, 2, 'expected the card on the result screen (old list) and on the list screen');
  assert.equal(html.split("onclick=\"afterJoin(\\'chat\\')\">'+tu('" + BTN + "')").length - 1, 3, 'the shop says it in one line, with the same button as a link (coordinator 28.12)');
  assert.ok(html.includes("skipped()?'<p class=\"shgen\">'+tu('זו רשימה כללית.')+' <button class=\"lnk inl\""), 'the shop\'s one line');
  const ck = html.indexOf("tu('סיום ההזמנה')"), card2 = html.lastIndexOf(CARD);
  assert.ok(ck > 0 && card2 > ck, 'the second card sits on the list screen');
});

ok('both strings are already translated, so the card reads in every language', () => {
  for (const s of [CARD, BTN]) assert.ok(lang.includes("'" + s + "'"), 'missing in chat/lang.js: ' + s);
});

console.log(n + ' passed');
