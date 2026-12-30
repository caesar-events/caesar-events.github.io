// Run: node tests/season-list.test.js. UX round 57: the event date sets the season (engine, 13.12), so a date typed on the
// order screen can swap fans for heaters. What the customer saw last must be what gets sent: the list redraws in place
// with one calm line under the date field, and a send never goes with a list that wasn't drawn.
const fs = require('fs'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };
const line = re => { const m = html.match(re); assert.ok(m, 'missing in index.html: ' + re); return m[0]; };
const src = [line(/const lsep=.*\n/), line(/const heAnd=.*\n/), line(/const CK_PL=.*\n/), line(/const ckName=.*\n/), line(/function ckChange\([\s\S]*?:null\}\n/)].join('');
const { ckChange } = new Function('P', 'nameOf', 'UID', src + '\nreturn{ckChange};')({}, id => id, () => 'he');
const L = (id, q, name) => ({ id, q, name });

t('fans swapped for heaters: one line that names both, and the new row to show', () => {
  const c = ckChange([L('chair', 60), L('fan', 12)], [L('chair', 60), L('heater', 12)]);
  assert.equal(c.text, 'עדכנו לפי תאריך האירוע: פטריות חימום במקום מאווררים.');
  assert.deepEqual(c.add, ['heater']);
});
t('fans dropped with no heaters (an indoor winter event): "בלי מאווררים"', () => {
  const c = ckChange([L('chair', 60), L('fan', 12)], [L('chair', 60)]);
  assert.equal(c.text, 'עדכנו לפי תאריך האירוע: בלי מאווררים.'); assert.deepEqual(c.add, []);
});
t('summer date added after nothing: "נוספו מאווררים ושמשיות"', () => {
  assert.equal(ckChange([L('chair', 60)], [L('chair', 60), L('fan', 12), L('umb', 4)]).text, 'עדכנו לפי תאריך האירוע: נוספו מאווררים ושמשיות.');
});
t('a piece with no season name uses its own name', () => {
  assert.equal(ckChange([], [L('x1', 1, 'שולחן קבלה')]).text, 'עדכנו לפי תאריך האירוע: נוספו שולחן קבלה.');
});
t('only a quantity moved: a plain line; nothing moved: no line', () => {
  assert.equal(ckChange([L('fan', 10)], [L('fan', 12)]).text, 'עדכנו את הכמויות ברשימה לפי תאריך האירוע.');
  assert.equal(ckChange([L('fan', 10)], [L('fan', 10)]), null);
});
t('the date field redraws the list on change, and the line is a status region under it', () => {
  assert.ok(/<input id="date" type="date"[^>]*onchange="dPend\(\)">/.test(html) && /function dOk\(\)\{[^\n]*dateChanged\(\)/.test(html), 'the date field waits for "זה התאריך", which calls dateChanged (Noam 29.12: no date without a press)');
  assert.ok(/<small class="hint upd" id="ckupd" role="status"><\/small>\n<\/div><\/div>/.test(html), 'status line under the date field, last in the where-and-when block (night 28.12)');
  assert.ok(html.includes('<div id="cklist">${ckList(SP)}</div>'), 'the order screen list is drawn by ckList, which records what was shown');
  assert.ok(/function ckList\(sp\)\{ckSeen=ckSig\(sp\);/.test(html), 'ckList records the drawn list');
});
t('a send with a list the customer has not seen stops, draws it with its line, and the next swipe sends', () => {
  const po = html.slice(html.indexOf('async function placeOrder(){'), html.indexOf('async function placeOrder(){') + 1500);
  const guard = po.indexOf("if(dateChanged()){"), send = po.indexOf('CaesarOrder.send');
  assert.ok(guard > 0, 'placeOrder checks the drawn list');
  assert.ok(guard > po.indexOf("if(S.date<today())"), 'after the date checks');
  assert.ok(send < 0 || guard < send, 'before anything is sent');
  assert.ok(/function dateChanged\(\)\{[\s\S]*?if\(ckSig\(sp\)===ckSeen\)return false;[\s\S]*?return true\}/.test(html), 'dateChanged says whether the list had to change');
});
console.log(`${n} season-list tests passed`);
