// Run: node tests/ux-return.test.js. The returning customer (UX walk 24.12): a picture made before the list changed
// is not sent with the spec (the send passes viz only when vizShown()), so the spec page says so and offers to update
// it, and the sent screen shows and mentions only a picture that really went.
const fs = require('fs'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8'), cat = fs.readFileSync(__dirname + '/../ui/catalog.js', 'utf8'), lang = fs.readFileSync(__dirname + '/../chat/lang.js', 'utf8');
const NOTE = 'ההדמיה מלפני השינוי לא תצורף למפרט.';

// the order remembers whether the picture went with it
assert.ok(html.includes("S.order={no:'D-'+(1000+Math.floor(Math.random()*9000)),addr,pic:vizShown(),"), 'S.order.pic');
assert.ok(html.includes('viz:vizShown()&&VZ.id?VZ.id:undefined'), 'the send still passes only a current picture');

// the sent screen: cut the done view out of index.html and run it
const i = html.indexOf('done:()=>{const o=S.order;'), j = html.indexOf('\n};', i);
assert.ok(i > 0 && j > i, 'done view found');
const src = html.slice(i + 'done:'.length, j);
const done = (o, VZ) => {
  const env = { S: { order: o, phone: '' }, VZ, tu: s => s, esc: s => String(s), heL: () => '', tuh: s => s, UID: () => 'he', firstName: () => '', CONTACT: {}, window: {}, P: {} };
  return new Function('env', 'with(env){return (' + src + ')()}')(env);
};
const O = { no: 'K-1', saved: 1, mailed: 1, addr: 'הרצל 1', dateText: '1.6.2027', what: 'x' };
const old = done({ ...O, pic: false }, { img: 'data:old' });
assert.ok(!old.includes('data:old'), 'a picture from before a change is not shown as sent');
assert.ok(!old.includes('המפרט וההדמיה') && old.includes('שלחנו אליכם מייל עם המפרט.'), 'the mail line does not promise a picture that did not go');
const sent = done({ ...O, pic: true }, { img: 'data:new' });
assert.ok(sent.includes('src="data:new"') && sent.includes('שלחנו אליכם מייל עם המפרט וההדמיה.'), 'a picture that went is shown and mentioned');

// the spec page: one line under the list when the picture on hand is from before a change. It lives in lazy
// ui/catalog.js (loaded on the list screen, before the spec page) so the home download stays in its budget.
const k = html.indexOf('${picNote()}');
assert.ok(k > html.indexOf('checkout:()=>{') && k > html.indexOf('<div id="cklist">') && k < html.indexOf('<div class="ckside">'), 'the note sits on the spec page, right under the list (where and when moved above the list, night 28.12)');
assert.ok(/catNote=\(\)=>'',picNote=\(\)=>''/.test(html), 'picNote has a stand-in until ui/catalog.js loads');
{
  const line = cat.split('\n').find(l => l.startsWith('picNote='));
  assert.ok(line, 'picNote in ui/catalog.js');
  const mk = (VZ, shown) => new Function('VZ', 'vizShown', 'tu', 'let picNote;' + line + 'return picNote;')(VZ, () => shown, x => x);
  const out = mk({ on: true, img: 'x', busy: false }, false)();
  assert.ok(out.includes(NOTE) && out.includes(`onclick="go('result');realistic()">לעדכן את ההדמיה</button>`), 'old picture: note and update button');
  assert.equal(mk({ on: true, img: 'x', busy: false }, 'x')(), '', 'the picture is current');
  assert.equal(mk({ on: true, img: 'x', busy: true }, false)(), '', 'a new picture is on its way');
  assert.equal(mk({ on: true, img: '', busy: false }, false)(), '', 'no picture');
  assert.equal(mk({ on: false, img: 'x', busy: false }, false)(), '', 'no picture engine');
}
assert.ok(lang.includes("\n'" + NOTE + "':['"), 'the note has en/ru/ar');
const tr = lang.split("\n'" + NOTE + "':")[1].split('\n')[0];
assert.ok(!/[\u0590-\u05FF]/.test(tr), 'translations hold no Hebrew');
console.log('ux-return: ok');
