// Run: node tests/ux-pitch-lang.test.js   (no dependencies)
// UX walk 26.12: on a computer the live site shows a side panel next to the phone, and a phone held sideways shows a turn-your-phone
// line. Both sit outside the screen that render() redraws, so they stayed in Hebrew for an English, Russian or Arabic customer.
// uiDir() now runs uiStatic() whenever the language changes, and every Hebrew line of those two live parts has en, ru and ar.
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const lang = fs.readFileSync(path.join(__dirname, '..', 'chat', 'lang.js'), 'utf8');
const dir = (html.match(/function uiDir\(\)\{[^\n]*/) || [''])[0];
assert.ok(/h\.dir=[^}]*;uiStatic\(\)\}\}/.test(dir), 'uiDir translates the parts outside the screen when the language changes');
assert.ok(html.includes("querySelectorAll('.pitch .live-only,.rot .live-only')"), 'uiStatic covers the live side panel and the turn line');
const pick = re => [...(html.match(re) || [''])[0].matchAll(/class="[^"]*live-only[^"]*">([\s\S]*?)<\/(?:h1|p|div|span)>/g)].map(m => m[1]);
const parts = [...pick(/<aside class="pitch">[\s\S]*?<\/aside>/), ...pick(/<div class="rot"[^\n]*<\/div>/)]
  .flatMap(h => h.split(/<[^>]+>/)).map(t => t.trim()).filter(t => /[\u0590-\u05FF]/.test(t));
assert.ok(parts.length >= 6, 'found the Hebrew lines: ' + parts.length);
for (const s of parts) {
  const m = lang.match(new RegExp("'" + s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "':\\[('(?:[^'\\\\]|\\\\.)*'),('(?:[^'\\\\]|\\\\.)*'),('(?:[^'\\\\]|\\\\.)*')\\]"));
  assert.ok(m, 'en, ru and ar for: ' + s);
}
console.log('ok the desktop side panel and the turn-your-phone line follow the language');
