// Run: node tests/ux-site-size.test.js. UX list walk 25.12 (four languages, list screen): a site piece's size under its name
// ("גובה 46, קוטר 30 ס״מ") stayed Hebrew in English and was left out in Russian and Arabic. A note with no translation (tud, used by
// the event row and the item sheet) now goes through the catalog's own sizeL first, like the catalog sheet, so it reads "height 46, diameter 30 cm".
const fs = require('fs'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8'), cat = fs.readFileSync(__dirname + '/../ui/catalog.js', 'utf8');
assert.ok(html.includes("z=t===s&&L!=='he'&&typeof sizeL==='function'?sizeL(s):s;if(z!==s)return esc(z);"), 'a note with no translation goes through sizeL first');
const src = cat.match(/const SIZE_W=[\s\S]*?\nfunction mdlRow/)[0].replace(/\nfunction mdlRow$/, '');
const sizeL = (L) => new Function('UIL', src + ';return sizeL')(() => L);
const d = 'גובה 46, קוטר 30 ס״מ';
assert.equal(sizeL('en')(d), 'height 46, diameter 30 cm');
assert.equal(sizeL('ru')(d), 'высота 46, диаметр 30 см');
assert.equal(sizeL('ar')(d), 'ارتفاع 46, قطر 30 سم');
assert.equal(sizeL('he')(d), d);
assert.equal(sizeL('en')('לספת ויקטוריה'), 'לספת ויקטוריה', 'other Hebrew stays whole');
console.log('ux-site-size: ok');
