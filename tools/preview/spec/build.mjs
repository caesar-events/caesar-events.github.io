// Run: node tools/preview/spec/build.mjs — writes the downloaded spec page (spec/spec.js documentHTML) in Hebrew, English,
// Russian and Arabic to tools/preview/spec/out/, for a look in a browser (open view.html?l=ar). Made-up data, no customer.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import vm from 'node:vm';
const require = createRequire(import.meta.url);
const root = new URL('../../../', import.meta.url);
const ctx = vm.createContext({});
for (const f of ['words', 'questions', 'lang']) vm.runInContext(fs.readFileSync(new URL(`chat/${f}.js`, root), 'utf8'), ctx, { filename: f });
const TR = vm.runInContext('TR', ctx), uiLine = vm.runInContext('uiLine', ctx);
const SP = require('../../../spec/spec.js');
const TRI = { en: 0, ru: 1, ar: 2 };
const out = { v: 1, guests: 100, seated: 70, lines: [
  { id: 'tb-oak', qty: 7, group: 'tables', name: 'שולחן עץ אלון ענק', reason: '70 אורחים ליד שולחנות, 10 לשולחן', pictured: true },
  { id: 'ch-rio', qty: 70, group: 'chairs', name: 'כיסא ריו', reason: 'כיסא לכל אורח ליד שולחן' },
  { id: 'bar-tb', qty: 3, group: 'tables', name: 'שולחן בר מילאנו', reason: 'שולחן בר לכל 10 אורחים שלא ליד שולחן (30)', room: 'tight' },
  { id: 'buffet', qty: 10, group: 'service', name: 'מזנון', reason: 'מזנון לכל 10 אורחים' },
  { id: 'dish', qty: 105, group: 'tableware', name: 'סט כלים לסועד', reason: 'צלחת לבנה 21, מזלג וסכין, 2 כוסות, מפית', optional: true },
  { id: 'umb', qty: 20, group: 'outdoor', name: 'שמשייה', reason: 'שמשייה לכל 5 אורחים בחוץ בקיץ' },
  { id: 'crew', qty: 1, group: 'service', name: 'צוות הקמה', reason: '' } ], removed: [{ id: 'heater', reason: 'הלקוח הוריד' }] };
const f = SP.fromEngine(out, { guests: 100, picked: ['tb-oak', 'ch-rio'], nameOf: (id) => ({ heater: 'פטריית חימום' }[id] || id) });
const base = { no: 'K-482913', guests: 100, big: 150, dateText: '24.6.2027', address: 'הרצל 12, חדרה', areaName: 'השרון', eventType: 'חתונה', style: 'יווני', note: 'בלי פרחים על השולחנות, please', picture: '../../../../assets/venue.jpg', ...f };
fs.mkdirSync(new URL('out/', import.meta.url), { recursive: true });
for (const L of ['he', 'en', 'ru', 'ar']) {
  SP.setLang(L === 'he' ? null : (t) => (TR[t] && TR[t][TRI[L]]) || uiLine(t, L) || t);
  fs.writeFileSync(new URL(`out/spec-${L}.html`, import.meta.url), SP.documentHTML({ ...base, lang: L === 'he' ? undefined : L }));
}
SP.setLang(null);
console.log('spec preview: 4 pages in tools/preview/spec/out');
