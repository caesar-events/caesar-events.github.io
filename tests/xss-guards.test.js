// Guard from the code team's night review (Dec 11 2026): node tests/xss-guards.test.js
// Text a customer typed (their note, address, name, phone, e-mail, the style words) and order lines that come back
// from the server are shown in the app and in the back office through esc(). A back-office page that showed a
// customer's note as raw HTML would run that customer's script with staff rights, so this test fails when any of
// these fields is put into a template without esc() (a plain truthiness test like ${o.note?…} is fine).
const fs = require('fs'), path = require('path'), assert = require('assert');
const R = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(R, p), 'utf8');
const CHECKS = [
  ['index.html', /\bS\.(note|addr|name|phone|user)\b/g],
  ['admin.html', /\b[ol]\.(note|style|email|phone|addr|name|reason|detail)\b/g],
];
let n = 0;
for (const [file, re] of CHECKS) {
  const src = read(file);
  for (const m of src.matchAll(re)) {
    const at = m.index, open = src.lastIndexOf('${', at);
    if (open < 0 || at - open > 60 || src.slice(open, at).includes('}')) continue; // not inside a ${…} of a template
    const before = src.slice(open + 2, at), after = src.slice(at + m[0].length, at + m[0].length + 3);
    const ok = /\b(esc|wa)\(/.test(before) || /^\s*(\?|&&)/.test(after) || /[?&|]\s*$/.test(before) && /^\s*\?/.test(after);
    assert.ok(ok, `${file}: ${m[0]} is put into the page without esc(): …${src.slice(open, at + m[0].length + 20)}…`);
    n++;
  }
}
// the chat's bubbles and the back office's own esc() still escape the five HTML characters
const chat = read('chat/chat.js');
// in Hebrew the text itself, and for a customer who writes in another language its translation inside <bdi> (13.12): escaped either way
// phone pass (13.12): the customer's words always sit in a <bdi> (dir auto), with lang= in another language; a phone number is isolated left to right after escaping
assert.ok(chat.includes("bub=(t,me)=>`<p class=\"cb${me?' me':''}\">${who(me)}${L==='he'&&!me?ltrNums(esc(t)):`<bdi${L!=='he'?` lang=\"${L}\"`:''}>${ltrNums(esc(L==='he'?t:me?T1(t):T(t)))}</bdi>`}</p>`"), 'chat/chat.js: a chat bubble no longer escapes its text');
assert.ok(chat.includes("const ltrNums=h=>h.replace(/(?:\\+|\\b0)\\d[\\d\\- ]{6,}\\d/g,m=>`<bdi dir=\"ltr\">${m}</bdi>`)"), 'chat/chat.js: ltrNums adds only a tag around digits');
for (const f of ['index.html', 'admin.html', 'brief.html']) {
  const m = read(f).match(/\besc\s*=\s*(\w)\s*=>[^\n]*?\}\[c\]\)\)/);
  assert.ok(m, f + ': esc() not found');
  // run the page's own esc(): all five characters come out as entities, so a value is safe in text and in either kind of quoted attribute
  const esc = new Function('return ' + m[0].replace(/^esc\s*=\s*/, ''))();
  assert.equal(esc(`<b a="1" b='2'>&`), '&lt;b a=&quot;1&quot; b=&#39;2&#39;&gt;&amp;', f + ': esc() no longer escapes all of & < > " \'');
}
// 14.12 security pass: a picture from the server goes into src="…" inside page HTML only through picURL()/picOk()
{
  const page = read('index.html');
  assert.equal((page.match(/data:\$\{d\.mime\}/g) || []).length, 0, 'index.html: a server picture is turned into a data: address outside picURL()');
  const line = page.match(/^const PIC_RE=.*$/m);
  assert.ok(line, 'index.html: picURL() not found');
  const { picURL, picOk } = new Function(line[0] + ';return {picURL,picOk}')();
  assert.equal(picURL({ mime: 'image/png', image: 'iVBORw0K' }), 'data:image/png;base64,iVBORw0K');
  assert.equal(picURL({ mime: 'application/octet-stream', image: 'AAAA' }), 'data:image/jpeg;base64,AAAA', 'an odd type is read as a JPEG');
  assert.equal(picURL({ mime: 'image/png" onerror="alert(1)', image: 'AAAA' }), 'data:image/jpeg;base64,AAAA');
  assert.equal(picURL({ mime: 'image/png', image: 'AA"><script>' }), '');
  assert.equal(picURL({ mime: 'image/png' }), '', 'no picture at all'); assert.equal(picURL(null), '');
  assert.ok(!/d\.image\)\{(VZ|PN)\.img=picURL/.test(page) && !page.includes('||!d.image||'), 'a picture that fails the check is treated as no picture');
  assert.equal(picOk('data:image/jpeg;base64,AAAA'), 'data:image/jpeg;base64,AAAA');
  assert.equal(picOk('javascript:alert(1)'), ''); assert.equal(picOk(null), '');
}
console.log(`ok xss guards (${n} customer fields checked)`);
