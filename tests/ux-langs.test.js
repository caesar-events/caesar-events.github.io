// UX walk in EN / RU / AR (14.12, rechecked 20.12): direction and wording fixes in the chat's languages.
const fs = require('fs'), assert = require('assert');
const chat = fs.readFileSync(__dirname + '/../chat/chat.js', 'utf8'), lang = fs.readFileSync(__dirname + '/../chat/lang.js', 'utf8');
// the chat sheet reads in its own direction: English and Russian left to right (RU placeholder was cut at its start)
assert.ok(chat.includes("let c=$('chat');body.dir=L==='en'||L==='ru'?'ltr':'rtl';body.lang=L;"));
// a date echo starts with the note, like a person writing it down
assert.ok(lang.includes("const NOTED=['Noted: ','Записал: ','سجّلت: '];") && lang.includes("return NOTED[i]+j+'.'}}"));
// Arabic: 2 takes the dual with no number
const arN = new Function(lang.match(/const arN=[^\n;]*;/)[0] + ';return arN')();
assert.strictEqual(arN(2, 'قطع', 'قطعة', 'قطعتان'), 'قطعتان');
assert.strictEqual(arN(3, 'قطع', 'قطعة', 'قطعتان'), '3 قطع');
assert.strictEqual(arN(12, 'قطع', 'قطعة', 'قطعتان'), '12 قطعة');
// no literal "knights" table, and names keep their adjective
assert.ok(!/knights|рыцарск|فرسان|الفارس/.test(lang));
assert.ok(lang.includes(`'bar':["Rustic drinks bar","Бар для напитков в деревенском стиле","بار مشروبات ريفي"]`));
assert.ok(!lang.includes('المكان النموذجي'));
console.log('ux-langs: ok');
