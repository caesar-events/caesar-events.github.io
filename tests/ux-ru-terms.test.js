// Run: node tests/ux-ru-terms.test.js — one Russian and one Arabic word for the setup crew and the approval tag, in the app and in the mail.
// The list said "Монтажная бригада" while its button said "команда расстановки", and the mail said "Добавили мы" where the app says "Мы добавили".
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ctx = vm.createContext({});
for (const f of ['words', 'questions', 'lang']) vm.runInContext(fs.readFileSync(`chat/${f}.js`, 'utf8'), ctx, { filename: f });
const TR = vm.runInContext('TR', ctx);
const lang = fs.readFileSync('chat/lang.js', 'utf8'), mail = fs.readFileSync('supabase/functions/api/mail-lang.ts', 'utf8');
assert.equal(TR['להוסיף צוות הקמה'][1], 'Добавить команду расстановки');
assert.equal(TR['לבחור צוות הקמה ברשימה'][1], 'Выбрать команду расстановки в списке'); // the spec's button since the UX picky pass (26.12)
assert.ok(lang.includes('"Команда расстановки на месте","فريق تركيب في الموقع"'), 'crew product name uses the same words as its button');
assert.ok(!/[Бб]ригад|команда монтажа|طاقم/.test(lang), 'no second word for the crew, anywhere in the copy');
assert.equal(TR['לאישורכם'][1], 'На согласование');
assert.ok(TR['הובלה ופריקה ליד המשאית'][1].endsWith('у грузовика'), 'truck, as in the rest of the list');
for (const s of ['"Мы добавили"', '"На согласование"']) assert.ok(mail.includes(s), `mail: ${s}`);
assert.ok(!/Добавили мы|На ваше согласие/.test(lang + mail), 'old wording gone');
console.log('ux-ru-terms: ok');
// Arabic count on the list bar: 11 and more take the singular (بندًا), 2 takes the dual, 3 to 10 the plural.
{
  const html = fs.readFileSync('index.html', 'utf8');
  const m = html.match(/UID\(\)==='ar'&&k>1\?(\(k===2\?[^)]*\))/);
  assert.ok(m, 'the list bar has an Arabic count');
  const ar = k => eval(m[1]);
  assert.equal(ar(2), 'بندان في القائمة');
  assert.equal(ar(9), 'بنود في القائمة');
  assert.equal(ar(11), 'بندًا في القائمة');
  assert.equal(ar(25), 'بندًا في القائمة');
  assert.equal(ar(100), 'بند في القائمة');
  assert.ok(html.includes("aria-label=\"${UID()==='ar'&&k===2?'':k+' '}${w}"), 'the Arabic dual is read without the number');
}
console.log('ux-ru-terms (ar count): ok');
