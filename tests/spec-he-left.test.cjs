// Spec night 29.12: in English, Russian or Arabic the spec screen and the saved file said "Some names and notes in the list are
// in Hebrew" even when every name and note was translated (the Hebrew name small under a translated one is on purpose). It now
// says so only when one is left in Hebrew: a line with no name in the page's language, or a note or a size still Hebrew.
const assert = require('assert'), fs = require('fs'), path = require('path');
const SP = require('../spec/spec.js');
const page = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error('✗ ' + name); throw e; } };
const LINE = 'Some names and notes in the list are in Hebrew. The representative will go over the list with you.';
const DICT = { 'הציוד': 'The equipment', 'חלק מהשמות וההסברים ברשימה כתובים בעברית. הנציג יעבור איתכם על הרשימה.': LINE, 'מזנון לכל 10 אורחים': 'A buffet table for every 10 guests' };
const NAMES = { 'buffet-classic-white': 'Classic white buffet', 'ch-nap': 'White Napoleon chair' };
const lines = [{ id: 'buffet-classic-white', name: 'מזנון קלאסי לבן', q: 4, reason: 'מזנון לכל 10 אורחים', origin: 'auto' }, { id: 'ch-nap', name: 'כיסא נפוליאון לבן', q: 42, reason: '', origin: 'picked' }];
const doc = (ls) => SP.documentHTML({ lang: 'en', no: 'K-1', lines: ls.map((l) => ({ ...l, qty: l.q })), guests: 40, dateText: '10.3.2027', address: 'x', engine: true });
const on = () => SP.setLang((s) => DICT[s] || s, (l) => NAMES[l.id] || '', null);

t('every name and note translated: no "names are in Hebrew" line in the file', () => {
  on(); try { assert.ok(!SP.heLeft(lines, 'he')); assert.ok(!SP.heLeft(lines, 'en')); assert.ok(!doc(lines).includes(LINE)); } finally { SP.setLang(null); }
});
t('a name with no translation brings the line back', () => {
  on(); try { const ls = [...lines, { id: 'heater', name: 'פטריית חימום', q: 8, reason: '', origin: 'auto' }]; assert.ok(SP.heLeft(ls, 'en')); assert.ok(doc(ls).includes(LINE)); } finally { SP.setLang(null); }
});
t('a note left in Hebrew brings it back too', () => {
  on(); try { assert.ok(SP.heLeft([{ ...lines[0], reason: 'הערה שלא תורגמה' }], 'en')); } finally { SP.setLang(null); }
});
t('with no translator at all the line stays', () => { assert.ok(SP.heLeft(lines, 'en')); assert.ok(doc(lines).includes('חלק מהשמות וההסברים')); });
t('the spec screen asks the same check', () => {
  assert.ok(page.includes("UID()!=='he'&&(!window.CaesarSpec||!CaesarSpec.heLeft||CaesarSpec.heLeft("));
});
console.log(`spec he left: ${n} checks passed`);
