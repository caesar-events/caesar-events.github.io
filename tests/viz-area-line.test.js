// Run: node tests/viz-area-line.test.js  (no network)
// viz 28.12 night: above 6 tables (3-8 by the photo's floor) the picture shows one well-set area of the event (viewArea), but
// no line said so: at 120 guests on the sample lawn a customer saw 6 tables of 12. Now a current picture says how many it shows.
const fs = require('fs'), vm = require('vm'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8'), lang = fs.readFileSync(__dirname + '/../chat/lang.js', 'utf8');
assert.ok(html.includes("${cur&&VZ.area&&VZ.area.of>VZ.area.shown?'<p class=\"vnote\">'+tu(AREA_LINE(VZ.area.shown,VZ.area.of))+'</p>':''}")
  && html.includes("AREA_LINE=(k,t)=>`בהדמיה רואים אזור אחד מהאירוע: ${k} מתוך ${t} השולחנות. כולם ברשימה.`"),
  'the line, only under a current picture that shows part of the tables');
assert.ok(/VZ\.area=ar&&\{shown:ar\.k,of:ar\.t\}/.test(html), 'set from the same viewArea the picture request uses');
const c = { TRI: { en: 0, ru: 1, ar: 2 } }; vm.createContext(c); vm.runInContext(lang + ';this.uiLine=uiLine;', c);
const he = 'בהדמיה רואים אזור אחד מהאירוע: 6 מתוך 12 השולחנות. כולם ברשימה.';
assert.equal(c.uiLine(he, 'en'), 'The visualization shows one area of the event: 6 of the 12 tables. All of them are in the list.');
assert.equal(c.uiLine(he, 'ru'), 'На визуализации показана одна часть мероприятия: 6 из 12 столов. Все они есть в списке.');
assert.equal(c.uiLine('בהדמיה רואים אזור אחד מהאירוע: 6 מתוך 21 השולחנות. כולם ברשימה.', 'ru').includes('из 21 стола'), true, 'Russian: из 21 стола');
assert.ok(/^تُظهر الصورة جزءًا واحدًا من المناسبة: 6 من الطاولات الـ12\./.test(c.uiLine(he, 'ar')));
console.log('viz-area-line: 6 checks');
