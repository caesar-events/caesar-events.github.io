// Run: node tests/kind-name.test.js — a wedding of any size reads "חתונה" on the spec the customer sees and in the mail, in all four languages;
// the stored kind_name keeps "חתונה קטנה" for the rules (coordinator 27.12 night: a couple with 80 guests saw "חתונה קטנה" at the top of their spec).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const spec = fs.readFileSync('spec/spec.js', 'utf8');
const def = spec.match(/const kindShown = \(t\) => String\(t \|\| ''\)\.replace\((\/[^/]+\/), '([^']*)'\);/);
assert.ok(def, 'kindShown in spec/spec.js');
const shown = (t) => String(t || '').replace(eval(def[1]), def[2]);
assert.equal(shown('חתונה קטנה'), 'חתונה'); assert.equal(shown('יום הולדת'), 'יום הולדת');
assert.equal((spec.match(/kindShown\((?:spec|s)\.eventType\)/g) || []).length, 3, 'the facts box, the subject line and the headline all use it');
assert.match(fs.readFileSync('chat/words.js', 'utf8'), /id:'wedding',n:'חתונה קטנה'/, 'the rules still see the size');
assert.ok(fs.readFileSync('chat/lang.js', 'utf8').includes("'חתונה':['Wedding','Свадьба','عرس']"), 'the plain word in four languages');
console.log('kind name: 5 checks passed');
