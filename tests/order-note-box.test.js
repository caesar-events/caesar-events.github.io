// Run: node tests/order-note-box.test.js   (no dependencies)
// Spec 28.12: the order screen's "בקשה מיוחדת לנציג" box showed the order's note as stored, with the app's labels for the rep
// ("שאלה מהשיחה:", "מספר האורחים שנכתב בשיחה: 8", "יותר מ-100 אורחים"). It now shows only the customer's own words, and
// typing in it keeps the app's lines, so the rep still reads the question, the count and the over-100 pick.
const fs = require('fs'), assert = require('assert/strict'), vm = require('vm');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const src = html.match(/const NOTE_TAG=.*;\n/)[0];
const ctx = vm.createContext({ S: {} }); vm.runInContext(src + 'this.noteSplit=noteSplit;this.noteJoin=noteJoin;', ctx);
const note = 'שולחן לעוגה ליד הבריכה. שאלה מהשיחה: אפשר לשלם באשראי? מספר האורחים שנכתב בשיחה: 8 יותר מ-100 אורחים';
let n = 0; const t = (name, f) => { f(); n++; };
t('the box shows the customer\'s words only', () => assert.equal(ctx.noteSplit(note).own, 'שולחן לעוגה ליד הבריכה.'));
t('the app\'s lines stay behind the box', () => assert.deepEqual([...ctx.noteSplit(note).tags], ['שאלה מהשיחה: אפשר לשלם באשראי?', 'מספר האורחים שנכתב בשיחה: 8', 'יותר מ-100 אורחים']));
t('typing keeps the app\'s lines for the rep', () => { ctx.S.note = note; assert.equal(ctx.noteJoin('שולחן לעוגה, בלי פרחים'), 'שולחן לעוגה, בלי פרחים שאלה מהשיחה: אפשר לשלם באשראי? מספר האורחים שנכתב בשיחה: 8 יותר מ-100 אורחים'); });
t('clearing the box keeps only the app\'s lines', () => { ctx.S.note = note; assert.ok(ctx.noteJoin('').startsWith('שאלה מהשיחה:')); });
t('typing twice does not double the lines', () => { ctx.S.note = note; ctx.S.note = ctx.noteJoin('א'); ctx.S.note = ctx.noteJoin('אב'); assert.equal(ctx.S.note.split('יותר מ-100 אורחים').length - 1, 1); });
t('a note with no labels is the box itself', () => { ctx.S.note = 'בלי פרחים'; assert.equal(ctx.noteSplit(ctx.S.note).own, 'בלי פרחים'); assert.equal(ctx.noteJoin('בלי פרחים, תודה'), 'בלי פרחים, תודה'); });
t('the box is wired to them', () => assert.ok(html.includes('oninput="S.note=noteJoin(this.value);stash()">${esc(noteSplit(S.note).own)}</textarea>')));
console.log(`order-note-box: ${n} checks passed`);
