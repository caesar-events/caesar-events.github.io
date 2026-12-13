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
assert.ok(/bub=\(t,me\)=>`<p class="cb\$\{me\?' me':''\}">\$\{who\(me\)\}\$\{L==='he'\?esc\(t\):`<bdi>\$\{esc\(me\?T1\(t\):T\(t\)\)\}<\/bdi>`\}<\/p>`/.test(chat), 'chat/chat.js: a chat bubble no longer escapes its text');
for (const f of ['index.html', 'admin.html', 'brief.html']) {
  const m = read(f).match(/\besc\s*=\s*(\w)\s*=>[^\n]*?\}\[c\]\)\)/);
  assert.ok(m, f + ': esc() not found');
  // run the page's own esc(): all five characters come out as entities, so a value is safe in text and in either kind of quoted attribute
  const esc = new Function('return ' + m[0].replace(/^esc\s*=\s*/, ''))();
  assert.equal(esc(`<b a="1" b='2'>&`), '&lt;b a=&quot;1&quot; b=&#39;2&#39;&gt;&amp;', f + ': esc() no longer escapes all of & < > " \'');
}
console.log(`ok xss guards (${n} customer fields checked)`);
