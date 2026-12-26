// Run: node tests/ux-url-lang.test.js   (no dependencies)
// UX walk 26.12: a link such as ".../?lang=ru" (or "?ru") for a Russian ad or a rep's WhatsApp message opened in the language saved on
// the phone, or in Hebrew. The link's language now wins and is kept, as a tap on the start screen would; "?lang=he" goes back to Hebrew.
const fs = require('fs'), path = require('path'), assert = require('assert/strict'), vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const line = (html.match(/try\{const q=new URLSearchParams\(location\.search\),u=[^\n]*?catch\(e\)\{\}/) || [''])[0];
assert.ok(line, 'the link reader is there');
assert.ok(html.indexOf(line) < html.indexOf("try{const l=localStorage.getItem('ks_lang')"), 'it runs before the saved language is read');
const run = (search, saved) => { const st = saved ? { ks_lang: saved } : {};
  const localStorage = { setItem: (k, v) => { st[k] = v }, removeItem: k => { delete st[k] }, getItem: k => st[k] ?? null };
  vm.runInNewContext(line, { location: { search }, localStorage, URLSearchParams }); return st.ks_lang || 'he'; };
assert.equal(run('?lang=ru', 'en'), 'ru');
assert.equal(run('?ar', ''), 'ar');
assert.equal(run('?from=ad&lang=EN', 'ru'), 'en');
assert.equal(run('?lang=he', 'ar'), 'he');
assert.equal(run('?from=rep', 'ru'), 'ru', 'no language in the link keeps the saved one');
assert.equal(run('?lang=fr', 'ar'), 'ar', 'an unknown language changes nothing');
console.log('ok a link in a language opens in it');
