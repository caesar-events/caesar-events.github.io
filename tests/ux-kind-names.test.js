// Run: node tests/ux-kind-names.test.js — event kinds read as real occasions in EN/RU/AR (carried over from #473).
// "Toast" alone reads as bread in English, "Enlistment party" is not how people say it, and "شفوعوت" alone is unknown to most Arabic readers.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ctx = vm.createContext({});
for (const f of ['words', 'questions', 'lang']) vm.runInContext(fs.readFileSync(`chat/${f}.js`, 'utf8'), ctx, { filename: f });
const TR = vm.runInContext('TR', ctx), trLine = vm.runInContext('trLine', ctx);
const want = { 'הרמת כוסית': ['A toast gathering', 'Встреча с тостом', 'حفلة نخب'],
  'מסיבת גיוס': ['Army send-off party', 'Проводы в армию', 'حفلة توديع قبل التجنيد'],
  'ברית / בריתה': ['Brit milah / baby naming', 'Брит-мила / наречение имени', 'بريت ميلا / تسمية مولود'],
  'לראות את האירוע': ['See your event', 'Посмотреть ваше мероприятие', 'شاهدوا مناسبتكم'] };
for (const [he, w] of Object.entries(want)) assert.equal(JSON.stringify(TR[he]), JSON.stringify(w), he);
assert.ok(TR['שבועות'][2].includes('عيد الأسابيع'), 'Shavuot in Arabic says what it is');
for (const L of ['en', 'ru', 'ar']) {
  const t = trLine('הבנתי שהרמת הכוסית ב-3 בספטמבר, בערב.', L);
  assert.ok(t && !/[֐-׿]/.test(t), `${L}: ${t}`);
}
assert.ok(/toast gathering/.test(trLine('הבנתי שהרמת הכוסית ב-3 בספטמבר, בערב.', 'en')), 'the echo line names the gathering, not "a toast"');
console.log('ux-kind-names: ok');
