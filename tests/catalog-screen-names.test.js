// Run: node tests/catalog-screen-names.test.js
// catalog.json screen_names: the English, Russian and Arabic customer-screen names of the products the app shows.
// Every product in index.html's P has all six fields, in the right script, with no Hebrew; the engine output and the
// server's copy of the catalog are unchanged by them (the rep, spec, mail and CRM stay Hebrew).
const fs = require('fs'), path = require('path'), assert = require('assert');
const R = path.join(__dirname, '..');
const C = require('../engine/catalog.json');
const SN = C.screen_names;
let n = 0; const t = (name, f) => { f(); n++; };

const html = fs.readFileSync(path.join(R, 'index.html'), 'utf8');
const pBlock = html.slice(html.indexOf('const P={'), html.indexOf('};', html.indexOf('const P={')));
const ids = [...pBlock.matchAll(/^\s*'?([a-z][a-z-]*)'?:\{/gm)].map((m) => m[1]);

t('index.html P has the 26 on-screen products', () => assert.strictEqual(ids.length, 26, ids.join(',')));
t('every on-screen product has a name in each language, and nothing extra', () => {
  const keys = Object.keys(SN).filter((k) => k !== '_note');
  assert.deepStrictEqual(keys.slice().sort(), ids.slice().sort());
  for (const id of ids) for (const f of ['en', 'en_short', 'ru', 'ru_short', 'ar', 'ar_short']) {
    assert.ok(typeof SN[id][f] === 'string' && SN[id][f].trim(), `${id}.${f} is empty`);
    assert.ok(SN[id][f].length <= (f.endsWith('_short') ? 24 : 60), `${id}.${f} too long for the card`);
  }
});
t('each language is in its own script, with no Hebrew left in', () => {
  const HE = /[֐-׿]/, CY = /[Ѐ-ӿ]/, AR = /[؀-ۿ]/;
  for (const id of ids) for (const l of ['en', 'ru', 'ar']) for (const s of [SN[id][l], SN[id][l + '_short']]) {
    assert.ok(!HE.test(s), `${id}.${l}: Hebrew in "${s}"`);
    if (l === 'en') assert.ok(!CY.test(s) && !AR.test(s), `${id}.en: not English "${s}"`);
    if (l === 'ru') assert.ok(CY.test(s), `${id}.ru: no Cyrillic "${s}"`);
    if (l === 'ar') assert.ok(AR.test(s), `${id}.ar: no Arabic "${s}"`);
  }
});
t('the engine output is the same with or without screen_names (lines stay Hebrew)', () => {
  const E1 = require('../engine/engine.js'); const rules = require('../engine/rules.json');
  const ev = { kind: 'company', guests: 40, season: 'summer', setting: 'outdoor', food: 'served', seating: 'mixed', table: 'tb-oak' };
  E1.use(rules, C); const a = JSON.stringify(E1.compute(ev));
  const { screen_names, ...bare } = C; E1.use(rules, bare); const b = JSON.stringify(E1.compute(ev));
  E1.use(rules, C);
  assert.strictEqual(a, b);
  assert.ok(!/[Ѐ-ӿ؀-ۿ]/.test(a), 'engine output has a translated name');
});
t('the server copy of the catalog matches the app copy (run tools/sync-engine.sh)', () => {
  const srv = path.join(R, 'supabase/functions/api/engine/catalog.json');
  assert.strictEqual(fs.readFileSync(srv, 'utf8'), fs.readFileSync(path.join(R, 'engine/catalog.json'), 'utf8'));
});
console.log(`catalog screen names: ${n} tests passed`);
