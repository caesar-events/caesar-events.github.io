// Release 14 (UX walk 29.12): a piece with no room in the photo (a sofa on a full lawn) has a + that asks the rep to check,
// in the order's note, and never a + that does nothing. Its card and its sheet say so, in four languages.
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const app = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const pick = (re, what) => { const m = app.match(re); assert.ok(m, what + ' is in index.html'); return m[0]; };
const code = [
  pick(/const NOTE_TAG=[^\n]*/, 'noteSplit and noteJoin'),
  pick(/const noRoom=[^\n]*/, 'noRoom'), pick(/const roomShort=[^\n]*/, 'roomShort'),
  pick(/const roomLine=[^\n]*/, 'roomLine'), pick(/const roomAsked=[^\n]*/, 'roomAsked'),
  pick(/function askRoom\(id,stay\)\{[\s\S]*?\n  S\.note=noteJoin\(next\)[^\n]*/, 'askRoom'),
].join('\n');
const said = [];
const c = { S: { note: '', photo: null, sample: true }, EXTRAS: ['sofa', 'fan'], ENG_X: ['fan'], fits: () => false, engQ: () => 0,
  tu: (t) => t, shNm: (id) => ({ sofa: 'ספה מודולרית' }[id] || id), closeSheet() {}, stash() {}, keep() {}, toast: (m) => said.push(m) };
vm.createContext(c); vm.runInContext(code + ';this.askRoom=askRoom;this.noRoom=noRoom;this.roomAsked=roomAsked;this.roomShort=roomShort', c);
assert.ok(c.noRoom('sofa') && !c.noRoom('fan'), 'a sofa with no floor has no room; an engine piece (fan) keeps its own toggle');
assert.ok(/בתמונה לדוגמה/.test(c.roomShort()), 'the sample place is named as the sample photo');
c.S.note = 'שולחן לעוגה שאלה מהשיחה: יש חניה?';
c.askRoom('sofa');
assert.strictEqual(c.S.note, 'שולחן לעוגה. אם יש מקום: ספה מודולרית שאלה מהשיחה: יש חניה?', "the ask joins the customer's own words, and the chat's question stays behind them");
assert.ok(c.roomAsked('sofa') && /כתבנו לנציג/.test(said.pop()), 'the card now reads as asked, and a toast says where it went');
c.askRoom('sofa');
assert.strictEqual(c.S.note, 'שולחן לעוגה שאלה מהשיחה: יש חניה?', 'a second tap takes the ask off, and the rest of the note stays as it was');
assert.ok(!c.roomAsked('sofa') && /הורדנו/.test(said.pop()), 'and says so');
c.S.note = 'א'.repeat(260); c.askRoom('sofa');
assert.strictEqual(c.S.note, 'א'.repeat(260), 'a full note is never cut');
assert.ok(/אין מקום לעוד/.test(said.pop()), 'the customer hears that the note has no room for more');
// the row card and the sheet use it: no + that does nothing
assert.ok(/nf\+\+\?'לבקש מהנציג לבדוק':roomShort\(\)/.test(app), 'the long no-room line shows once per row; the cards after it say only "לבקש מהנציג לבדוק" (UX walk 29.12: it repeated under 5 to 7 cards)');
assert.ok(/no=!on&&noRoom\(id\)/.test(app) && /onclick="askRoom\('\$\{id\}'\)"/.test(app) && /class="shno"/.test(app), "the row card's + asks the rep, with the line under the name");
assert.ok(!/<button class="btn" disabled>'\+tu\('לא נכנס '\+shotPlace\(\)\)/.test(app), "the item's sheet has no dead 'לא נכנס' button any more");
assert.ok(/id==='bar'&&typeof barPic==='function'&&barPic\(\)/.test(app), "the bar's row card shows the style's own bar, as in the list");
// the words in the other three languages
const lang = fs.readFileSync(path.join(__dirname, '../chat/lang.js'), 'utf8');
for (const k of ['אין לזה מקום בתמונה, אבל הנציג יכול לבדוק.', 'אין לזה מקום בתמונה לדוגמה, אבל הנציג יכול לבדוק.', 'ביקשתם מהנציג לבדוק', 'לבקש מהנציג לבדוק את {x}', 'לבקש מהנציג לבדוק', 'לבטל את הבקשה', 'אם יש מקום: {x}', 'כתבנו לנציג לבדוק אם יש מקום. זה מופיע בבקשה המיוחדת לנציג.', 'הורדנו את הבקשה לנציג.', 'אין מקום לעוד בבקשה המיוחדת. אפשר לכתוב לנציג בסיום ההזמנה.'])
  assert.ok(lang.includes(`'${k}':[`), k + ': en, ru and ar');
console.log('ok no-room piece: its + asks the rep, never does nothing (release 14)');
