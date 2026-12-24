// Run: node tests/ux-lang-screens.test.js
// UX language walk, 24.12: what a first-time customer in English, Russian and Arabic met at 360 px on the test version.
// - Names from Caesar's site (972 items) have no translation: the list and the full-equipment window now say so in the
//   customer's language, and the window adds that search works in their language too (#712).
// - A Hebrew name inside an English or Russian row starts next to its picture, not at the far edge.
// - The two legal links on the first screen keep together, so a long Russian word never leaves the dot alone on a line.
// - The English name placeholder fits the field at 360 px.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync('index.html', 'utf8'), cat = fs.readFileSync('ui/catalog.js', 'utf8');
const css = fs.readFileSync('ui/ui.css', 'utf8'), lang = fs.readFileSync('chat/lang.js', 'utf8');
const entry = (k) => { const l = lang.split('\n').find((x) => x.startsWith(`'${k}':[`)); assert.ok(l, 'no en/ru/ar for: ' + k); return l; };

const K1 = 'שמות הפריטים מהאתר של קיסר כתובים בעברית. אפשר לחפש גם בשפה שלכם.';
const K2 = 'שמות הפריטים מהאתר של קיסר כתובים בעברית.';
// the window: under the search box, only when the screen is not Hebrew
assert.ok(cat.includes(`oninput="catFind(this.value)"></div>\${UID()!=='he'?\`<p class="cnote">\${tu('${K1}')}</p>\`:''}`), 'the note sits under the search box');
// the list: under "add to the event", only when site items are there and the screen is not Hebrew
assert.ok(html.includes("<h3 class=\"cat\"><span>${tu('להוסיף לאירוע')}</span></h3>${catNote(addIds())}"), 'the note sits under the add heading');
assert.ok(/modelLine=\(\)=>'',catNote=\(\)=>''/.test(html), 'catNote has a stand-in until ui/catalog.js loads (home stays small)');
{ // the list note: only outside Hebrew, only when a site item is on the list
  const line = cat.split('\n').find(l => l.startsWith('catNote='));
  assert.ok(line && line.includes(`tu('${K2}')`), 'catNote uses the short note');
  const mk = lang => new Function('UID', 'tu', 'isSite', 'let catNote;' + line + 'return catNote;')(() => lang, x => x, id => /^site-/.test(id));
  assert.strictEqual(mk('en')(['site-12', 'bar']), `<p class="cnote">${K2}</p>`);
  assert.strictEqual(mk('en')(['bar', 'fan']), '');
  assert.strictEqual(mk('he')(['site-12']), '');
}
for (const k of [K1, K2]) {
  const l = entry(k), parts = l.slice(k.length + 4).split("','");
  assert.equal(parts.length, 3, 'three languages for: ' + k);
  assert.ok(!/[\u0590-\u05FF]/.test(l.slice(k.length + 4)), 'no Hebrew in the translations');
}
assert.ok(entry(K1).includes('search in English') && entry(K1).includes('по-русски') && entry(K1).includes('بالعربية'), 'each language names itself for the search');
assert.ok(/\.cnote\{[^}]*color:var\(--mute\)/.test(css), 'the note is quiet text');

// a Hebrew name left in a left-to-right row lines up with the row's own start
assert.ok(html.includes('html[dir=ltr] .itm .tx>[lang=he]{text-align:left}'));

// the legal links travel as one piece, in all three home footers
const pair = '<span class="lgl"><button class="lnk inl" onclick="openPrivacy()">פרטיות</button> · <a class="lnk inl" href="accessibility.html">נגישות</a></span>';
assert.equal(html.split(pair).length - 1, 3, 'all three home footers keep the pair together');
assert.ok(html.includes('.lgl{white-space:nowrap}'));

// the English placeholder of the optional name: short enough for a 360 px field (about 33 characters)
const nm = entry('איך הנציג יפנה אליכם').match(/\['([^']+)'/)[1];
assert.equal(nm, 'What should we call you?');
assert.ok(nm.length <= 30);
console.log('ux-lang-screens: ok');
