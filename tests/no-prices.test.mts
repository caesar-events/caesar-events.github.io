// Run: node --experimental-strip-types tests/no-prices.test.mts
// No prices anywhere for now (Noam, 22.12: "not for the customer and not for Caesar's staff at this stage"). The prices stay
// stored (products.price_ils), so they can come back, but nothing a person reads may carry one. This test fails if a price,
// a ₪ amount or a total reaches: the customer's mail and the rep's mail (every language), the CRM file, the customer's spec
// page and download, the back office's catalog, its price file and the rep's spec view, or the customer screens.
// The e2e run (tools/e2e/flow.mjs) checks every screen it walks through the same way.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { customerEmail, customerText, repEmail, repText, crmPayload } from '../supabase/functions/api/deliver.ts';
import { templateCsv, planImport } from '../supabase/functions/admin/import.ts';
const require = createRequire(import.meta.url);
const Spec = require('../spec/spec.js');
const root = new URL('..', import.meta.url).pathname;
const read = (f: string) => readFileSync(root + f, 'utf8');
let n = 0; const t = (name: string, f: () => void) => { f(); n++; console.log('ok', name); };

// a price as anyone would write it: a shekel sign, ש"ח, NIS/ILS, or a number with "לפני מע"מ"/VAT beside it
const MONEY = /₪|ש["״]ח|(?<![a-z])(?:NIS|ILS)(?![a-z])|מע["״]מ|\bVAT\b|\d\s*(?:שקל|shekel)/i;
// and the word itself (coordinator 22.12: words count too): price/quote in the four languages the app speaks
const PRICE_WORD = /מחיר|(?<![a-z.])(?:prices?|pricing|quotes?|quotation)(?![a-z])|(?<![а-яё])(?:цен(?:а|ы|у|е|ой)?(?![а-яё])|стоимост)|سعر|أسعار|الأسعار/i;
const noMoney = (where: string, s: string) => {
  const m = s.match(new RegExp('.{0,40}(?:' + MONEY.source + ').{0,20}', 'i')); assert.ok(!m, `${where} shows a price: "${m && m[0]}"`);
  const w = s.match(new RegExp('.{0,40}(?:' + PRICE_WORD.source + ').{0,20}', 'i')); assert.ok(!w, `${where} talks about a price: "${w && w[0]}"`);
};

// a spec whose lines even carry a price, as an old order or a hand-made line might: none of it may be printed
const lines = [
  { id: 'tb-oval', name: 'שולחן אובלי', q: 5, reason: 'שולחן לכל 8', origin: 'picked', price_ils: 120 },
  { id: 'ch-byron', name: 'כיסא ביירון', q: 40, reason: 'כיסא לכל אורח', origin: 'picked', price_ils: 12 },
  { id: 'crew', name: 'צוות הקמה', q: 1, reason: 'נשיאה וסידור', origin: 'auto', price_ils: 800 },
];
const base: any = { orderId: '11111111-2222-3333-4444-555555555555', no: 'K-222222', guests: 40, date: '2026-12-24', address: 'הרצל 1, חדרה',
  area: 'sharon', areaName: 'השרון', style: 'לבן', layout: '', note: 'בלי פרחים', lines, removed: [], subtotal_ils: 2000, total_ils: 2340, vat_ils: 340,
  customer: { email: 'c@example.com', phone: '0501234567', name: 'Dana' } };

t('the customer mail and the rep mail carry no price, in every language', () => {
  for (const lang of [undefined, 'he', 'en', 'ru', 'ar']) {
    const s = { ...base, details: lang ? { lang } : undefined };
    const c = customerEmail(s, 'cid:viz'), r = repEmail(s, 'cid:viz');
    for (const [k, v] of Object.entries({ 'customer mail': c.html, 'customer subject': c.subject, 'customer text': c.text || customerText(s, 'cid:viz'),
      'rep mail': r.html, 'rep subject': r.subject, 'rep text': repText(s, 'cid:viz') })) noMoney(`${k} (${lang || 'none'})`, String(v));
  }
});

t('the CRM file has no price or total field and no price in its text', () => {
  const p = crmPayload(base), j = JSON.stringify(p);
  const keys: string[] = []; JSON.parse(j, (k, v) => { if (k) keys.push(k); return v; });
  const bad = keys.filter((k) => /price|total|subtotal|vat|_ils$|amount|cost/i.test(k));
  assert.deepEqual(bad, [], 'price fields in the CRM file: ' + bad.join(', '));
  const vals: string[] = []; JSON.parse(j, (k, v) => { if (typeof v === 'string') vals.push(v); return v; });
  noMoney('CRM file', vals.join('\n')); // values only: a field name like chat.quotes (the customer's own words) is not a price
});

t('the customer spec page and its download carry no price', () => {
  const spec = { no: 'K-1', guests: 40, eventType: 'ברית', lines: lines.map((l) => ({ ...l, group: l.id === 'crew' ? 'service' : l.id.startsWith('tb') ? 'tables' : 'seating' })), removed: [], assumptions: [] };
  noMoney('spec page', Spec.documentHTML(spec));
  noMoney('spec list', Spec.listHTML(spec, (l: any) => `<i>${l.id}</i>`));
});

t('the back office shows no price: no price column or box in the catalog, none on the rep\'s spec view', () => {
  const a = read('admin.html');
  assert.ok(!/data-f="price_ils"/.test(a), 'a price box in the catalog');
  assert.ok(!/<th>מחיר/.test(a), 'a price column heading in the catalog');
  assert.ok(!/value="p0"|בלי מחיר/.test(a), 'a "no price" filter');
  assert.ok(!/l\.price_ils|p\.price_ils/.test(a), 'a line or product price printed');
  assert.ok(!/עדכון מחירים/.test(a), 'the price file card');
  // ₪ may appear only on the costs tab (the app's own AI spend, not a price for anyone), and that tab is hidden too (22.12)
  const outside = a.replace(/const ils=[\s\S]*?\n(?=\S)/, '').replace(/עלות (?:להדמיה|לשיחת התאמה) \(₪\)/g, '');
  const m = outside.match(/.{0,60}₪.{0,30}/); assert.ok(!m, 'a ₪ outside the costs tab: ' + (m && m[0]));
  // no price words in what the back office prints (comments and code names aside)
  const shown = a.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1').replace(/price_ils|PRICE_\w+/g, '');
  const w = shown.match(/.{0,50}מחיר.{0,20}/); assert.ok(!w, 'the back office talks about a price: ' + (w && w[0]));
});

t('the costs tab (shekel amounts of the app\'s own AI spend) is hidden from the back office and won\'t open', () => {
  const a = read('admin.html');
  assert.match(a, /const SHOW_COSTS=false;/, 'the costs switch is off');
  assert.match(a, /<button[^>]*onclick="show\('costs',this\)"[^>]*\bhidden\b[^>]*>(?:<svg[^>]*>[\s\S]*?<\/svg>)?(?:<span>)?עלויות(?:<\/span>)?<\/button>/, 'the costs tab button is hidden');
  assert.match(a, /function show\(id,btn\)\{if\(id==='costs'&&!SHOW_COSTS\)return;/, 'show() refuses the costs tab');
  // the same in a page: show('costs') leaves the costs section hidden and calls nothing
  const vm = require('vm'), calls: string[] = [];
  const el = () => ({ hidden: true, innerHTML: '', setAttribute() {}, removeAttribute() {}, querySelector: () => null });
  const els: any = { stats: el(), orders: el(), catalog: el(), costs: el() };
  const ctx: any = { $: (k: string) => els[k], document: { querySelectorAll: () => [] }, say() {}, LD: '', failBox: () => '',
    loadStats: async () => calls.push('stats'), loadOrders: async () => calls.push('orders'), loadCatalog: async () => calls.push('catalog'), loadCosts: async () => calls.push('costs') };
  vm.createContext(ctx);
  const src = a.match(/const SHOW_COSTS=false;\nfunction show\(id,btn\)\{[\s\S]*?\n(?=const LD=)/);
  assert.ok(src, 'show() found'); vm.runInContext(src![0].replace('const SHOW_COSTS', 'var SHOW_COSTS').replace('function show', 'globalThis.show=function'), ctx);
  ctx.show('costs', null); assert.equal(els.costs.hidden, true); assert.deepEqual(calls, []);
  ctx.show('orders', null); assert.equal(els.orders.hidden, false); assert.deepEqual(calls, ['orders']);
});

t('the price file has no price column, and a price column sent anyway changes nothing', () => {
  const products = [{ id: 'tb-oval', name: 'שולחן אובלי', price_ils: 120, image_url: null }];
  const csv = templateCsv(products);
  assert.ok(!/מחיר|price|120/.test(csv.split('\r\n')[0] + csv), 'the template file shows a price: ' + csv);
  const plan: any = planImport('מזהה,מחיר,שם\r\ntb-oval,999,שולחן אובלי גדול\r\n', products, '');
  assert.ok(!plan.error, plan.error);
  assert.deepEqual(plan.changes.map((c: any) => c.field), ['name'], 'only the name changes');
  assert.ok(!('price_ils' in plan.updates['tb-oval']), 'the price column was written');
});

t('the back office server neither reads nor sends prices', () => {
  const s = read('supabase/functions/admin/index.ts');
  const cols = (s.match(/const COLS = "([^"]+)"/) || [])[1] || '';
  assert.ok(cols && !/price/.test(cols), 'the catalog it sends carries price_ils: ' + cols);
  assert.ok(!/set\.price_ils\s*=/.test(s), 'a product save still writes a price');
});

t('the customer screens print no price: per-item prices stay off and the live catalog is read without them', () => {
  const h = read('index.html');
  assert.match(h, /const ITEM_PRICES=false;/);
  assert.ok(!/\/rest\/v1\/products\?select=[^'"]*price/.test(h), 'the page reads prices from the live catalog');
  assert.equal((h.match(/ITEM_PRICES\s*=/g) || []).length, 1, 'ITEM_PRICES is set once, to false');
  // the page's own HTML text (outside scripts) talks about no price either: some of it, like the live-only lines, the e2e walk never shows
  const text = h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, '');
  const w = text.match(new RegExp('.{0,50}(?:' + PRICE_WORD.source + ').{0,20}', 'i')); assert.ok(!w, 'the page talks about a price: ' + (w && w[0]));
  // what each screen shows is checked in the browser on every screen of the e2e walk (tools/e2e/flow.mjs, fits())
  assert.match(read('tools/e2e/flow.mjs'), /shows a price/);
});

console.log(`${n} no-price checks passed`);
