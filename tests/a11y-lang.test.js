// Run: node tests/a11y-lang.test.js — the screens after the chat for a screen reader in English, Russian and Arabic (UX 14.12).
// 1. On the list, send and done screens no aria-label, placeholder or alt is fixed Hebrew: each goes through tu(), or is a name.
// 2. Hebrew left in another language's screen (a name with no translation, the place, the address) carries lang="he".
// 3. The step bar is read out as "Step 4 of 5" in each language; the area names and the colours are in each language.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync('index.html', 'utf8');
const ctx = vm.createContext({});
for (const f of ['words', 'questions', 'lang']) vm.runInContext(fs.readFileSync(`chat/${f}.js`, 'utf8'), ctx, { filename: f });
const TR = vm.runInContext('TR', ctx), uiStep = vm.runInContext('uiStep', ctx);
const cut = (a, b) => { const i = html.indexOf(a), j = html.indexOf(b, i + 1); assert.ok(i >= 0 && j > i, a); return html.slice(i, j) };
const HE = /[֐-׿]/;
const ok = m => console.log('ok ' + m);

// 1
const screens = cut('result:()=>', '\n};') + cut('const engRow=', '\nconst ITEM_PRICES') + cut('const swatches=', '\n') + cut('function railNav(){', '\nconst STEPS');
for (const m of screens.matchAll(/(aria-label|placeholder|alt)="([^"]*)"/g)) assert.ok(!HE.test(m[2].replace(/\$\{[^}]*\}/g, '')), `${m[1]} with fixed Hebrew: ${m[2]}`);
ok('no aria-label, placeholder or alt on the list, send and done screens is fixed Hebrew');

// 2
const heL = new Function('UID', `const heL=${html.match(/const heL=([^;]+);/)[1]};return heL`);
assert.equal(heL(() => 'en')('כיסא נפוליאון'), ' lang="he" dir="rtl"');
assert.equal(heL(() => 'en')('Chair'), '');
assert.equal(heL(() => 'he')('כיסא'), '', 'a Hebrew screen needs no mark');
// heL marks a name with no translation and the address; tuh (the sweep, #575) translates or marks the rest the same way
for (const s of ['<b${heL(x.n)}>', '<small>${tuh(x.d)}</small>', '${tuh(pl.place)}', '<b${heL(nm)}>', '${heL(o.addr)||\' dir="auto"\'}', ':tuh(o.what)}', ':tuh(n))('])
  assert.ok(html.includes(s), 'marked Hebrew: ' + s);
assert.ok(!html.includes('dir="auto"${heL('), 'heL adds its own dir, so no second dir beside it (code 14.12)');
assert.ok(html.includes('<div class="brand" lang="he" dir="rtl">') && html.includes('<span class="pill" lang="he" dir="rtl">'), 'the header (logo, studio, demo) is read as Hebrew');
const tuh = new Function('UID', 'tu', 'esc', `const tuh=${html.match(/const tuh=(s=>\{[^\n]*?\});/)[1]};return tuh`);
assert.equal(tuh(() => 'en', (x) => x, (x) => x)('כיסא'), '<span lang="he" dir="rtl">כיסא</span>', 'tuh marks Hebrew it cannot translate');
ok('Hebrew left in another language is marked lang="he"');

// 3
const n = { en: 'Step 4 of 5', ru: 'Шаг 4 из 5', ar: 'الخطوة 4 من 5' };
for (const L of ['en', 'ru', 'ar']) assert.equal(uiStep(4, L), n[L]);
assert.ok(html.includes("b.setAttribute('aria-label',tu('שלב '+n+' מתוך 5'))"), 'the step bar goes through tu()');
const uiLine = vm.runInContext('uiLine', ctx);
for (const L of ['en', 'ru', 'ar']) assert.equal(uiLine('שלב 4 מתוך 5', L), n[L], 'tu reads the step bar in ' + L);
for (const k of ['השרון וקיסריה', 'גוש דן והמרכז', 'ירושלים והסביבה', 'צפון / דרום', 'לבן', 'חול', 'ירוק מרווה', 'כחול', 'ורוד עתיק', 'שחור', 'לא נכנס במקום שצילמתם'])
  assert.ok(TR[k] && TR[k].length === 3 && TR[k].every(t => t && !HE.test(t)), 'in each language: ' + k);
ok('step bar, areas, colours and the no-room line in each language');
