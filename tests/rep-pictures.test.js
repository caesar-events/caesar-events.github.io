// The rep's spec card (admin.html pics(), 14.12): the place, the event picture and the seating plan side by side, each a link
// that opens it full size in a new tab, and the "לבדוק מקום" note under them when the phone found too little floor.
const fs = require('fs'), path = require('path'), assert = require('assert');
const admin = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
const src = admin.slice(admin.indexOf('function pics(o){'), admin.indexOf('function briefBlock(o){'));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const pics = new Function('esc', src + '\nreturn pics;')(esc);
const links = (h) => [...h.matchAll(/<a class="oi(?: opl)?" href="([^"]+)" target="_blank" rel="noopener"/g)].map((m) => m[1]);

let h = pics({ place_photo: 'https://s/p.jpg', picture: 'https://s/v.jpg', plan: 'https://s/plan.png', lines: [{ room: false }] });
assert.deepEqual(links(h), ['https://s/p.jpg', 'https://s/v.jpg', 'https://s/plan.png'], 'place, picture, plan, in that order, each opens full size');
assert.ok(h.includes('<div class="opg">') && !h.includes('לבדוק את המקום'), 'side by side; no room note when no line asks for it');
assert.ok(h.includes('להמחשה בלבד, לא תמונה של המקום') && h.includes('רוקנה ממנה את מה שעמד בה'), 'each says what it is');
assert.equal((h.match(/<img src=/g) || []).length, 3);
assert.equal((h.match(/class="oi opl"/g) || []).length, 1, 'only the seating plan is shown whole (contain), the photos fill their frame');
assert.match(admin, /\.ops \.opl img\{object-fit:contain/, 'the plan is never cut at the edges');

h = pics({ picture: 'https://s/v.jpg', lines: [{ room: true }] });
assert.deepEqual(links(h), ['https://s/v.jpg'], 'only what was kept');
assert.ok(h.includes('class="nt oroom"><small>לבדוק את המקום</small>'), 'the room note under the pictures');

h = pics({ lines: [{ room: true }] });
assert.ok(!h.includes('opg') && h.includes('לבדוק את המקום'), 'no pictures: the note alone');
assert.equal(pics({ lines: [] }), '', 'nothing kept and nothing to check: nothing shown');
assert.ok(!pics({ picture: 'x" onerror="a', lines: [] }).includes('" onerror="'), 'links are escaped');
assert.ok(!/צילום|ריהוט/.test(src), 'glossary words');
assert.ok(admin.includes('${pics(o)}<div class="og">'), 'the pictures sit above the spec text');
console.log('ok rep-pictures');
