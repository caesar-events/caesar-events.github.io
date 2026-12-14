// Run: node tests/ux-rep-tips.test.js   (no dependencies)
// UX 14.12: a rep opening the desk for the first time sees three short tips above the list, once (caesar/rep-guide.md):
// where new specs show, what "לבדוק מקום" means, and how to log a call. "איך זה עובד" shows them again.
const fs = require('fs'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../admin.html', 'utf8');
let n = 0; const ok = (name, f) => { f(); n++; console.log('ok', name); };
const line = (re) => { const m = html.match(re); assert.ok(m, 'not found: ' + re); return m[0]; };
const src = [line(/const TIPS_KEY=[^\n]*/), line(/function tipsCard\(tr\)\{[^\n]*/), line(/function tipsDone\(\)\{[^\n]*/), line(/function tipsShow\(\)\{[^\n]*/)].join('\n');
function desk(store) {
  const els = {}, orders = { insertAdjacentHTML(w, h) { assert.equal(w, 'afterbegin'); els.tips = { remove() { delete els.tips; }, querySelector: () => ({ focus() { els.focused = 'tips'; } }) }; } };
  const ls = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
  const doc = { querySelector: () => ({ focus() { els.focused = 'list'; } }) };
  const $ = id => id === 'orders' ? orders : id === 'tipsag' ? (els.ag ||= { hidden: true }) : els[id];
  return { els, f: new Function('localStorage', 'document', '$', 'TEST_COPY', 'DK', src + '\nreturn {tipsSeen,tipsCard,tipsDone,tipsShow};')(ls, doc, $, false, { tr: true }) };
}
ok('three tips, one button, the words the desk itself uses', () => {
  const { f } = desk({}), c = f.tipsCard(true);
  assert.equal((c.match(/<li>/g) || []).length, 3);
  assert.equal((c.match(/<button/g) || []).length, 1);
  for (const w of ['"דחוף"', '"לבדוק מקום"', '"לא ענו, לנסות מחר"', '"לחזור היום"']) assert.ok(c.includes(w), w);
  for (const w of ['לבדוק מקום', 'לא ענו, לנסות מחר', 'לחזור היום']) assert.ok(html.split(w).length > 2, w + ' is on the desk');
  assert.ok(!f.tipsCard(false).includes('טופס המעקב'), 'without rep tracking it speaks of the status only');
});
ok('shown until the rep says "הבנתי", then never again on this device; "איך זה עובד" brings them back', () => {
  const store = {}, d = desk(store);
  assert.equal(d.f.tipsSeen(), false);
  d.els.tips = { remove() { delete d.els.tips; } }; d.f.tipsDone();
  assert.equal(store.rep_tips, '1'); assert.equal(d.f.tipsSeen(), true); assert.equal(d.els.tips, undefined);
  assert.equal(d.els.ag.hidden, false, 'the way back shows'); assert.equal(d.els.focused, 'list', 'focus moves to the list');
  d.f.tipsShow(); assert.ok(d.els.tips, 'shown again'); assert.equal(d.els.focused, 'tips'); assert.equal(d.els.ag.hidden, true);
});
ok('the list puts the card first on a first visit, and the way back sits in the count line', () => {
  assert.ok(html.includes("$('orders').innerHTML=(tipsSeen()?'':tipsCard(TR))+(orders.length?"));
  assert.ok(html.includes(`<button type="button" class="q sm" id="tipsag" onclick="tipsShow()"\${tipsSeen()?'':' hidden'}>איך זה עובד</button>`));
});
console.log(n + ' tests passed');
