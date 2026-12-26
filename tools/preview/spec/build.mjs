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
const base = { no: 'K-482913', madeAt: '2027-01-10T10:00:00', guests: 120, big: 150, dateText: '24.6.2027', address: 'הרצל 12, חדרה', areaName: 'השרון', eventType: 'חתונה', style: 'לבן', note: 'בלי פרחים על השולחנות, please', picture: '../../../../assets/venue.jpg', ...f };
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
// a long list (the catalog grows to hundreds of products, 22.12): 40 lines over known and new groups, long names and reasons
{
  const G = ['tables', 'seating', 'lounge', 'bar', 'buffet', 'comfort', 'service', 'textile', 'lighting', 'stage', 'decor'];
  const NAMES = ['שולחן אבירים מעץ אלון מלא באורך שלושה מטרים', 'כיסא קפה בסגנון וינאי עם מושב קש טבעי', 'ספה דו-מושבית מרופדת קטיפה בגוון ירוק זית', 'בר משקאות נייד עם משטח שיש וחזית עץ', 'מזנון הגשה עם שלוש קומות ומדפי זכוכית', 'מאוורר עמוד עם ערפול מים', 'עמדת קבלה מוארת עם לוגו', 'מפה פשתן לשולחן עגול עד הרצפה', 'שרשרת נורות חמות לחצר באורך עשרה מטרים', 'במה מודולרית בגובה ארבעים סנטימטר', 'קשת פרחים מלאכותיים לכניסה'];
  const lines = Array.from({ length: 40 }, (_, i) => ({ id: 'long-' + i, qty: 1 + (i * 7) % 60, group: G[i % G.length], name: NAMES[i % NAMES.length] + (i >= NAMES.length ? ' ' + (Math.floor(i / NAMES.length) + 1) : ''), reason: i % 3 ? 'לפי מספר האורחים וסוג האירוע, ועוד רזרבה קטנה' : '', origin: i % 4 ? 'auto' : 'picked' }));
  const fl = SP.fromEngine({ v: 1, guests: 200, lines }, { guests: 200 });
  // (27.12, design) the long lists in Russian too: left-to-right text around Hebrew product names
  const langAs = (L) => { const tu = L === 'he' ? null : (t) => (TR[t] && TR[t][TRI[L]]) || uiLine(t, L) || t; SP.setLang(tu, L === 'he' ? null : (l) => ((SN[l.id] || CN[l.id] || TR[l.name] || [])[TRI[L]] || '')); };
  for (const L of ['he', 'ru']) { langAs(L); fs.writeFileSync(new URL(`out/spec-long-${L}.html`, import.meta.url), SP.documentHTML({ ...base, lang: L === 'he' ? undefined : L, guests: 200, big: 0, ...fl, removed: [], plan: undefined }) + '\n'); }
  // (25.12) a very big order: 70 lines, the longest names from Caesar's site among them, to see how many A4 pages it prints on (tools/e2e/spec-doc.mjs)
  const site = require('../../../engine/site-catalog.json'), sn = [];
  (function walk(x) { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') { if (typeof x.name === 'string' && x.id) sn.push(x.name); Object.values(x).forEach((v) => typeof v === 'object' && walk(v)); } })(site);
  const longest = [...sn].sort((a, b) => b.length - a.length);
  const big = Array.from({ length: 70 }, (_, i) => ({ id: 'big-' + i, qty: 1 + (i * 5) % 40, group: G[i % G.length], name: (i < 10 ? longest[i] : sn[(i * 13) % sn.length]) + (i >= 10 ? ' ' + i : ''), reason: i % 3 ? 'לפי מה שבחרתם באתר' : '', origin: i % 4 ? 'picked' : 'auto' }));
  const fb = SP.fromEngine({ v: 1, guests: 100, lines: big }, { guests: 100 });
  for (const L of ['he', 'ru']) { langAs(L); fs.writeFileSync(new URL(`out/spec-70-${L}.html`, import.meta.url), SP.documentHTML({ ...base, lang: L === 'he' ? undefined : L, guests: 100, big: 0, ...fb, removed: [], plan: undefined, siteMore: true }) + '\n'); }
}
SP.setLang(null);
console.log('spec preview: 7 pages in tools/preview/spec/out');
