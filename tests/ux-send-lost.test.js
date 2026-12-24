// Run: node tests/ux-send-lost.test.js. When the connection drops after the server saved the order, no answer comes back
// (spec team, 24.12). The phone can't know whether it arrived, so it must not say "המפרט עוד לא נשלח". It says it couldn't
// confirm, that the spec may already be with the rep, and that sending again won't send it twice (the order key, spec/order-send.js).
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const root = path.join(__dirname, '..'), html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), lang = fs.readFileSync(path.join(root, 'chat/lang.js'), 'utf8');
const T = 'לא הצלחנו לוודא שהמפרט הגיע', B = 'ייתכן שהוא כבר הגיע לנציג. כשיש רשת אפשר לשלוח שוב, והוא לא יישלח פעמיים.';
assert.ok(html.includes("function SEND_FAIL(b,h){const e=$('senderr');if(!e)return;ANN.clear();e.innerHTML=h?notice(tu(h),tu(b),'','','wait'):notice(tu('המפרט עוד לא נשלח'),tu(b),'prob');"), 'no answer: a calm notice (gold, a clock, read out politely), not the red "not sent"');
assert.ok(html.includes(`return !r||!r.status?SEND_FAIL('${B}','${T}'):SEND_FAIL(r.status===429?`), 'no answer: "couldn\'t confirm", not "not sent"');
assert.ok(!html.includes('אין חיבור לאינטרנט. כל מה שבחרתם שמור, נסו שוב כשיש רשת.'), 'the old line is gone');
for (const k of [T, B]) {
  assert.ok(lang.includes("\n'" + k + "':['"), 'en/ru/ar for ' + k);
  const tr = lang.split("\n'" + k + "':")[1].split('\n')[0];
  assert.ok(!/[\u0590-\u05FF]/.test(tr) && !/—/.test(tr), 'no Hebrew and no long dash in the translations');
}
// and it is true: a second send of the same order carries the same key, so the server returns the order it already has
const O = require(path.join(root, 'spec/order-send.js')), mem = {}, store = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; }, removeItem: (k) => { delete mem[k]; } };
const order = { guests: 30, lines: [{ id: 'sofa' }] };
assert.equal(O.keyFor(order, store), O.keyFor({ ...order }, store), 'the same order, the same key');
console.log('ux-send-lost: ok');
