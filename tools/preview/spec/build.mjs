// Run: node tools/preview/spec/build.mjs — writes the downloaded spec page (spec/spec.js documentHTML) in Hebrew, English,
// Russian and Arabic to tools/preview/spec/out/, for a look in a browser (open view.html?l=ar). Made-up data, no customer.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import vm from 'node:vm';
const require = createRequire(import.meta.url);
const root = new URL('../../../', import.meta.url);
const ctx = vm.createContext({});
for (const f of ['words', 'questions', 'lang']) vm.runInContext(fs.readFileSync(new URL(`chat/${f}.js`, root), 'utf8'), ctx, { filename: f });
const TR = vm.runInContext('TR', ctx), uiLine = vm.runInContext('uiLine', ctx), SN = vm.runInContext('SN', ctx), CN = vm.runInContext('CN', ctx);
const PLAN = require('../../../viz/seatplan.js');
const SP = require('../../../spec/spec.js');
const TRI = { en: 0, ru: 1, ar: 2 };
const E = require('../../../engine/engine.js');
E.use(require('../../../engine/rules.json'), require('../../../engine/catalog.json'));
// a real engine run: a summer wedding outside, 120 guests, buffet; plus a setup crew and one piece that may not fit
const out = E.compute({ guests: 120, event: { kind: 'wedding', where: 'outside', season: 'summer', food: 'buffet', time: 'evening' } });
out.lines.push({ id: 'crew', qty: 1, group: 'service', name: 'צוות הקמה', reason: '' });
const bar = out.lines.find((l) => l.id === 'bar'); if (bar) bar.room = 'tight';
out.removed = [{ id: 'heater', reason: 'הלקוח הוריד' }];
const f = SP.fromEngine(out, { guests: 120, picked: ['tb-oak'], nameOf: (id) => ({ heater: 'פטריית חימום' }[id] || id) });
const base = { no: 'K-482913', guests: 120, big: 150, dateText: '24.6.2027', address: 'הרצל 12, חדרה', areaName: 'השרון', eventType: 'חתונה', style: 'יווני', note: 'בלי פרחים על השולחנות, please', picture: '../../../../assets/venue.jpg', ...f };
fs.mkdirSync(new URL('out/', import.meta.url), { recursive: true });
for (const L of ['he', 'en', 'ru', 'ar']) {
  const tu = L === 'he' ? null : (t) => (TR[t] && TR[t][TRI[L]]) || uiLine(t, L) || t;
  // product names as the app's screens give them (SN, CN in chat/lang.js), Hebrew when there is none
  const nm = (l) => (L === 'he' ? '' : ((SN[l.id] || CN[l.id] || TR[l.name] || [])[TRI[L]] || ''));
  SP.setLang(tu, L === 'he' ? null : nm);
  // the seating diagram as the phone draws it for the download (index.html seatPlan): the customer's language and direction
  const sp = PLAN.svg(out, { t: tu, lang: L, dir: L === 'en' || L === 'ru' ? 'ltr' : 'rtl', guests: 120, nameOf: (l) => nm(l) || l.name || l.id });
  fs.writeFileSync(new URL(`out/spec-${L}.html`, import.meta.url), SP.documentHTML({ ...base, lang: L === 'he' ? undefined : L, plan: { svg: sp.svg, width: sp.width, height: sp.height } }) + '\n');
}
SP.setLang(null);
console.log('spec preview: 4 pages in tools/preview/spec/out');
