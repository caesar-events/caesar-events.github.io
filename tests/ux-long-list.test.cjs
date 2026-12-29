// UX 22.12: the catalog grows from 78 items to several hundred, so the spec list on the phone can run long.
// From 10 lines the list reads by group; what we added is folded by group (name, first names, count, "לאישורכם" when a
// line waits for approval), the customer's own picks stay open, and a group the contract doesn't name reads "ציוד נוסף".
const assert = require('assert');
const S = require('../spec/spec.js');
const row = (l) => `<i data-id="${l.id}">${l.id}</i>`;
const L = (id, group, origin, extra) => ({ id, group, name: id, q: 2, origin, reason: 'r', ...extra });
const longSpec = { lines: [
  L('tb-oak', 'tables', 'picked'), L('ch-byron', 'seating', 'picked'), L('sofa', 'lounge', 'picked'), L('arm', 'lounge', 'picked'),
  L('umb', 'comfort', 'picked'), L('cloth', 'textile', 'picked'),
  L('bar', 'bar', 'auto'), L('buf', 'buffet', 'auto'), L('buf2', 'buffet', 'auto'), L('buf3', 'buffet', 'auto'),
  L('fan', 'comfort', 'auto'), L('bin', 'service', 'auto'), L('plates', 'tableware', 'auto', { optional: true }),
  L('candle', 'decor', 'auto'), L('lamp', 'lighting', 'auto'), L('stage', 'stage', 'auto'), // decor has a name since 22.12 (site catalog)
], removed: [] };
const html = S.listHTML(longSpec, row);
assert.ok(/<h4 class="spec-gh">שולחנות<\/h4>/.test(html) && !/<details[^>]*data-g="שולחנות"/.test(html), "the customer's picks (6 or more): a plain heading, never folded");
assert.strictEqual((html.match(/<div class="rows/g) || []).length, 2, 'one card per section, the headings and folds inside it');
const few = S.listHTML({ lines: [L('tb-oak', 'tables', 'picked'), L('ch-byron', 'seating', 'picked')].concat(longSpec.lines.filter((l) => l.origin === 'auto')), removed: [] }, row);
assert.ok(!few.includes('spec-gh') && few.includes('<details'), 'two picks need no headings, while the long added part still folds');
const folds = html.match(/<details class="spec-g" data-g="[^"]+">/g) || [];
assert.deepStrictEqual(folds.map((d) => d.match(/data-g="([^"]+)"/)[1]), ['בר', 'מזנונים', 'נוחות במקום', 'שירות ואירוח', 'כלי אוכל', 'עיצוב ואווירה', 'ציוד נוסף'], 'added lines folded by group, in group order');
assert.ok(html.indexOf('data-g="ציוד נוסף"') > 0 && (html.match(/data-g="ציוד נוסף"/g) || []).length === 1, 'two groups the contract does not name share one "ציוד נוסף" fold');
const buf = html.slice(html.indexOf('data-g="מזנונים"'), html.indexOf('</details>', html.indexOf('data-g="מזנונים"')));
assert.ok(!buf.includes('spec-gc') && buf.includes('buf · buf2 · +1'), 'a fold shows the first two names and how many more, and no bare count that reads like a quantity (UX walk 29.12)');
const tw = html.slice(html.indexOf('data-g="כלי אוכל"'), html.indexOf('</details>', html.indexOf('data-g="כלי אוכל"')));
assert.ok(tw.includes('לאישורכם'), 'a fold with a line waiting for approval says so without opening');
assert.ok(!/<details[^>]* open/.test(html), 'folds start closed, so the address and date stay a short scroll away');
assert.ok(!html.includes('לחצו על קבוצה'), 'UX 27.12: the folds show their own arrow, so the line above them stays short');
assert.ok(/<details[^>]*>[\s\S]*<summary>/.test(html), 'a fold opens with a real summary (keyboard and screen reader)');
// a short list stays as it was
const short = S.listHTML({ lines: longSpec.lines.slice(0, 6), removed: [] }, row);
assert.ok(!short.includes('<details') && !short.includes('spec-gh') && !short.includes('לחצו על קבוצה'), 'under 10 lines: no headings, no folds');
// the words in the other three languages
const src = require('fs').readFileSync(require('path').join(__dirname, '../chat/lang.js'), 'utf8');
for (const k of ['ציוד נוסף', 'לחצו על קבוצה כדי לראות מה יש בה.']) assert.ok(new RegExp(`'${k.replace(/[.]/g, '\\.')}':\\[(?:'[^']+'|"[^"]+"),'[^']+','[^']+'\\]`).test(src), k + ': en, ru and ar');
// the app keeps open what the customer opened, and opens a fold for a line the date added or "see it in the list"
const app = require('fs').readFileSync(require('path').join(__dirname, '../index.html'), 'utf8');
assert.ok(app.includes("op=[...document.querySelectorAll('#cklist details[open]')]") && app.includes('if(op.includes(d.dataset.g))d.open=true'), 'open folds stay open when the list redraws');
assert.ok(/function ckSee\(id\)\{[^}]*closest\('details'\);if\(g\)g\.open=true/.test(app), '"לראות ברשימה" opens the fold first');
// a group whose lines come mixed with others still has one heading (design, 22.12: "בר" came twice)
{
  const mixed = S.listHTML({ lines: longSpec.lines.concat([L('bar2', 'bar', 'auto')]), removed: [] }, row);
  assert.strictEqual((mixed.match(/data-g="בר"/g) || []).length, 1, 'one "בר" fold');
  const f = mixed.slice(mixed.indexOf('data-g="בר"'), mixed.indexOf('</details>', mixed.indexOf('data-g="בר"')));
  assert.ok(!f.includes('spec-gc') && !f.includes(' · +') && f.includes('data-id="bar2"'), 'both bar lines in it, both names shown, no count');
}
console.log('ok ux long list (grouped, folded, short list unchanged)');
// the guests screen's table lines in the other three languages (UX 22.12: "עד 10 שולחנות, לפי כמה מהאורחים יושבים" stayed Hebrew in English)
{
  const vm = require('vm'), c = { TRI: { en: 0, ru: 1, ar: 2 } }; vm.createContext(c);
  vm.runInContext(src + ';this.uiLine=uiLine;', c);
  const want = {
    'עד 10 שולחנות, לפי כמה מהאורחים יושבים': ['Up to 10 tables, depending on how many guests sit', 'До 10 столов', 'حتى 10 طاولات'],
    'שולחן אחד ל-8 יושבים, השאר בעמידה ובפינות ישיבה': ['One table for 8 seated guests', 'Один стол на 8 сидящих гостей', 'طاولة واحدة لجلوس 8 ضيوف'],
    '2 שולחנות של 12': ['2 tables, 12 seats each', '2 стола, по 12 мест', 'طاولتان، 12 مقعدًا'],
    'רשימה ל־100 מתוך כ־150 האורחים. נציג של קיסר ישלים את השאר.': ['A list for 100 of about 150 guests.', 'Список на 100 из примерно 150 гостей.', 'قائمة لـ100 من حوالي 150 ضيفًا.'],
  };
  want['שולחן אחד של 10'] = ['One table with 10 seats', 'Один стол, по 10 мест', 'طاولة واحدة'];
  want['21 שולחנות של 4'] = ['21 tables, 4 seats each', '21 стол, по 4 места', '21 طاولة'];
  want['עד 21 שולחנות, לפי כמה מהאורחים יושבים'] = ['Up to 21 tables', 'До 21 стола', 'حتى 21 طاولة'];
  for (const [he, [en, ru, ar]] of Object.entries(want)) {
    assert.ok(c.uiLine(he, 'en').startsWith(en), he + ' en: ' + c.uiLine(he, 'en'));
    assert.ok(c.uiLine(he, 'ru').startsWith(ru), he + ' ru: ' + c.uiLine(he, 'ru'));
    assert.ok(c.uiLine(he, 'ar').startsWith(ar), he + ' ar: ' + c.uiLine(he, 'ar'));
  }
  console.log('ok guests screen table lines in en, ru, ar');
}
