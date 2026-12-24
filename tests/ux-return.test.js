// Run: node tests/ux-return.test.js. The returning customer (UX walk 24.12): a picture made before the list changed
// is not sent with the spec (the send passes viz only when vizShown()), so the spec page says so and offers to update
// it, and the sent screen shows and mentions only a picture that really went.
const fs = require('fs'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8'), lang = fs.readFileSync(__dirname + '/../chat/lang.js', 'utf8');
const NOTE = 'ההדמיה מלפני השינוי לא תצורף למפרט.';

// the order remembers whether the picture went with it
assert.ok(html.includes("S.order={no:'D-'+(1000+Math.floor(Math.random()*9000)),addr,pic:!!VZ.img&&vizShown(),"), 'S.order.pic');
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

// the spec page: one line under the list when the picture on hand is from before a change
const k = html.indexOf('${VZ.on&&VZ.img&&!VZ.busy&&!vizShown()?');
assert.ok(k > html.indexOf('checkout:()=>{') && k < html.indexOf("<span>${tu('לאן ומתי')}</span>"), 'the note sits on the spec page, above where and when');
assert.ok(html.slice(k, k + 300).includes(`tu('${NOTE}')`) && html.slice(k, k + 300).includes(`onclick="go('result');realistic()">\${tu('לעדכן את ההדמיה')}`), 'note and its update button');
assert.ok(lang.includes("\n'" + NOTE + "':['"), 'the note has en/ru/ar');
const tr = lang.split("\n'" + NOTE + "':")[1].split('\n')[0];
assert.ok(!/[\u0590-\u05FF]/.test(tr), 'translations hold no Hebrew');
console.log('ux-return: ok');
