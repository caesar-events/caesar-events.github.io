// Run: node tests/viz-tableware.test.js   (no dependencies, no network)
// The event picture draws table settings exactly when the screen shows tableware on (dishOn): the customer asked for it,
// the engine put it in (a served meal), or the engine suggests it and the screen shows it on. Coordinator 13.12.
const fs = require('fs'), assert = require('assert/strict'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const src = html.match(/async function vizBodyEngine\(job\)\{[\s\S]*?\n\}\n/); assert.ok(src, 'vizBodyEngine not found');
let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok', name); };

const run = async (on, lines) => {
  let got;
  const env = {
    vizList: () => ({ lines, guests: 20, seated: 20, per_table: 10 }), // the picture's own engine list (a site model drawn as the app's similar piece)
    CaesarViz: { plan: (out, o) => { got = o; return { refs: [], items: '', dining: true }; } },
    S: { pick: { table: 'tb-oak' }, add: {}, col: { cloth: 0 }, guests: 20, layout: 'rows' },
    plan: () => ({}), P: {}, src: (x) => x, tint: () => '', isDrinksBar: () => false, nameOf: (x) => x, COLORS: [['לבן']],
    placeOf: async () => ({ place: 'p', aspect: '4:3' }), jpegOf: async () => 'x', TICKET: 't', dishOn: () => on, guideOf: async () => null, guideNeeds: () => null, pictured: () => ({}),
  };
  env.window = { CaesarViz: env.CaesarViz };
  await new Function(...Object.keys(env), src[0] + '\nreturn vizBodyEngine;')(...Object.values(env))('job');
  return got.tableware;
};
const optional = [{ id: 'plate', group: 'tableware', qty: 60, optional: true }], firm = [{ id: 'plate', group: 'tableware', qty: 60 }];

(async () => {
  await t('the engine suggests tableware and the screen shows it on: settings are drawn', async () => assert.equal(await run(true, optional), true));
  await t('the customer took tableware out: no settings, even when the engine put it in', async () => assert.equal(await run(false, firm), false));
  await t('a served meal (tableware in the spec, screen on): settings are drawn', async () => assert.equal(await run(true, firm), true));
  console.log(n + ' tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
