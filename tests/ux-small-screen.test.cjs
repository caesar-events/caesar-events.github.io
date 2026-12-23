// UX 22.12, a walk at 360 wide with a long order from Caesar's site catalog (integration 9ac3413d) found these:
// 1. Site names say "יווני" ("שמשיה יוונית", and the app's own "בר משקאות יווני", "מזנון יווני"). Noam's rule (21.12):
//    "במקום ציוד יווני תרשום תמיד ציוד לבן". Every name the customer reads now says "לבן" in the noun's form, in every language.
// 2. A bracket in the middle of a name split it badly: "שולחן לואי עגול עץ" / "(בר או בית קפה) רגל לבנה מפוסלת".
//    It now reads "בר או בית קפה, רגל לבנה מפוסלת"; a short aside ("כיסא איקס (קרוס) לבן") stays in the name.
// 3. On a narrow phone a size broke from its unit ("40×40" on one line, "ס״מ" on the next; "75ס\"מ" glued). A number keeps its unit.
'use strict';
const assert = require('assert'), fs = require('fs');
const S = require('../spec/spec.js');
assert.strictEqual(S.whiteName('שמשיה יוונית – שוליים פרנזים לבנים'), 'שמשיה לבנה – שוליים פרנזים לבנים');
assert.strictEqual(S.whiteName('בר משקאות יווני'), 'בר משקאות לבן');
assert.strictEqual(S.whiteName('סט צלחות יווניות'), 'סט צלחות לבנות');
assert.strictEqual(S.whiteName('מזנון יווני ים תיכוני'), 'מזנון לבן ים תיכוני');
const sp = S.fromEngine({ lines: [{ id: 'buffet-greek', name: 'מזנון יווני', q: 2, group: 'buffet', reason: 'r' }] }, {});
assert.strictEqual(sp.lines[0].name, 'מזנון לבן', 'the spec line, the screen and the download read "לבן"');
assert.ok(!/יוונ/.test(S.listHTML(sp, (l) => S.rowHTML(l, ''))), 'no "יווני" on the spec screen');
const lang = fs.readFileSync('chat/lang.js', 'utf8');
assert.ok(!/Greek|греческ|Греческ|يوناني/.test(lang), 'no "Greek" in the other languages either');
assert.ok(/'bar-greek':\['White drinks bar','Белый бар для напитков','بار مشروبات أبيض'\]/.test(lang));
// the list screen: the names go through pn(), which says "לבן"
const app = fs.readFileSync('index.html', 'utf8');
assert.ok(/const pn=id=>window\.CaesarSpec&&CaesarSpec\.whiteName/.test(app) && /nameOf=id=>pn\(id\)/.test(app));
const rowLine = app.split('\n').find((l) => l.startsWith('  return `<div class="it${sel'));
const sheet = app.split('\n').find((l) => l.startsWith("  $('sheetBody').innerHTML=`<div class=\"grab\"></div><div class=\"big\">"));
assert.ok(rowLine && !/x\.n\b/.test(rowLine) && sheet && !/x\.n\b/.test(sheet), 'the list row and the item sheet read the name through pn()');
// names in two parts, and a number with its unit
const nb = /const unitNb=[^\n]*/.exec(app)[0], np = /const nmParts=[^\n]*\n[^\n]*/.exec(app)[0];
const g = {}; new Function('g', `${nb.replace('const unitNb', 'g.unitNb')};const unitNb=g.unitNb;${np.replace('const nmParts', 'g.nmParts')}`)(g);
const two = (n, want) => assert.deepStrictEqual(g.nmParts(n), want, n);
two('שולחן לואי עגול עץ (בר או בית קפה) רגל לבנה מפוסלת', ['שולחן לואי עגול עץ', 'בר או בית קפה, רגל לבנה מפוסלת']);
two('שולחן לואי עגול שחור (בר/בית קפה) קוטר 75ס"מ', ['שולחן לואי עגול שחור', 'בר/בית קפה, קוטר 75\u00a0ס"מ']);
two('שולחן סלון מלבני עץ אורן אגוז כהה (לספת ויקטוריה)', ['שולחן סלון מלבני עץ אורן אגוז כהה', 'לספת ויקטוריה']);
two('שמשיה ריביירה שמנת – שוליים אדומים', ['שמשיה ריביירה שמנת', 'שוליים אדומים']);
two('כיסא איקס (קרוס) לבן', null);
two('פרגולה (גשר) לשולחן בודד/זוגי', null);
assert.strictEqual(g.unitNb('שני הדומים מרובעים, 40×40 ס״מ'), 'שני הדומים מרובעים, 40×40\u00a0ס״מ');
assert.strictEqual(g.unitNb('קוטר 2.7 מ׳, גובה 2.4 מ׳'), 'קוטר 2.7\u00a0מ׳, גובה 2.4\u00a0מ׳');
assert.strictEqual(g.unitNb('ל-30 אורחים'), 'ל-30 אורחים', 'a number with no unit is left alone');
assert.ok(/\(unitNb\(tud\(x\.d\)\)\)/.test(rowLine) && /\(unitNb\(tud\(x\.d\)\)\)/.test(sheet), 'the description under a piece keeps its sizes whole');
console.log('ok ux small screen (white names, two-part names, sizes with their units)');
// 4. (second walk, 22.12) a site piece with no line of its own ("טרוונטין") opened a sheet with only its name: the sheet says its group
{
  const sh = fs.readFileSync('index.html', 'utf8').split('\n').find((l) => l.startsWith("  $('sheetBody').innerHTML=`<div class=\"grab\"></div><div class=\"big\">"));
  assert.ok(sh.includes("${x.d?'':`<p class=\"kind\">${esc(tu(lgName(lgOf(id))))}</p>`}"), 'a sheet with no description names the group');
  const src = fs.readFileSync('index.html', 'utf8'), LG = eval('(' + /const LG=(\[\[[^\n]*?\]\]);/.exec(src)[1] + ')');
  const lgName = eval(/const lgName=([^\n;]*?\[1\]);/.exec(src)[1]);
  assert.strictEqual(lgName('buffet'), 'מזנונים'); assert.strictEqual(lgName('nope'), 'ציוד נוסף');
  console.log('ok ux small screen: a sheet with no description says the group');
}
