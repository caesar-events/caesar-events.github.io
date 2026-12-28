// (28.12, release 10) Caesar's 972 site pieces have names in English, Russian and Arabic (chat/site-names.js), so the add rows
// and the screens after the chat don't show Hebrew names to a customer in another language (UX's release 9 walk).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const items = JSON.parse(R('engine/site-catalog.json')).items;
const ctx = { CN: { 'bar-white': ['White drinks bar', 'Белый бар для напитков', 'بار مشروبات أبيض'] } };
vm.createContext(ctx);
vm.runInContext(R('chat/site-names.js'), ctx);
const CN = ctx.CN;
// a number that the words carry ("4 פינות" is square, "9 כנים" is nine-branch), and a white that is the animal's (polar bear)
const NUM_IN_WORDS = new Set(['site-617', 'site-2973', 'site-2574', 'site-2444', 'site-2440']), WHITE_IN_WORDS = new Set(['site-4797']);
for (const it of items) {
  const v = CN[it.id];
  assert.ok(Array.isArray(v) && v.length === 3, 'a name in three languages for ' + it.id);
  v.forEach((t, i) => {
    assert.ok(typeof t === 'string' && t.trim() && t.length <= 140, it.id + ' name ' + i);
    assert.ok(!/[\u0590-\u05FF]/.test(t), it.id + ': no Hebrew letters in a translated name: ' + t);
    assert.ok(!/[<>]/.test(t), it.id + ': no markup');
  });
  assert.ok(/[A-Za-z]/.test(v[0]), it.id + ' English'); assert.ok(/[\u0400-\u04FF]|[A-Za-z]/.test(v[1]), it.id + ' Russian'); assert.ok(/[\u0600-\u06FF]|[A-Za-z]/.test(v[2]), it.id + ' Arabic');
  // "לבן" is white, never Greek (Noam 21.12)
  if (!WHITE_IN_WORDS.has(it.id) && /(^|[\s(/–-])(לבן|לבנה|לבנים|לבנות)(?=$|[\s),/–-])/.test(it.name)) assert.ok(/white/i.test(v[0]), it.id + ': "לבן" reads white: ' + v[0]);
  assert.ok(!/greek|греч|يونان/i.test(v.join(' ')), it.id + ': never "Greek"');
  // a size the site gives keeps its numbers
  if (!NUM_IN_WORDS.has(it.id)) for (const n of (it.name.match(/\d+(?:\.\d+)?/g) || [])) assert.ok(v[0].includes(n.replace(/^0+(?=\d)/, '')), it.id + ': the number ' + n + ' stays in ' + v[0]);
}
assert.deepStrictEqual(CN['bar-white'], ['White drinks bar', 'Белый бар для напитков', 'بار مشروبات أبيض'], 'an app piece already named keeps its name');
assert.strictEqual(Object.keys(CN).filter(k => /^site-/.test(k)).length, items.length, 'no names for pieces the catalog does not have');
// chat.js loads it right after lang.js without holding the words back, and redraws when it lands; a failed load never stops the chat
{ const c = R('chat/chat.js');
  assert.ok(/el\.src='chat\/lang\.js';el\.onload=\(\)=>\{ok\(\);siteNames\(\)\}/.test(c), 'loadLang resolves on lang.js, then asks for the site names');
  assert.ok(/function siteNames\(\)\{const sn=document\.createElement\('script'\);sn\.src='chat\/site-names\.js';sn\.onload=\(\)=>\{if\(typeof keep==='function'&&document\.getElementById\('scr'\)\)keep\(\);if\(chatOpen\(\)\)drawChat\(\)\}/.test(c), 'the site names landing redraw the screen and the chat'); }
console.log('ok', items.length, 'site pieces named in en, ru and ar');
