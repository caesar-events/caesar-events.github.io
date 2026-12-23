// Pieces from Caesar's site (site-N) reach the list only when the customer picks them (routine check, 23.12):
// the engine has no rule for them, so it never adds one on its own, whatever the event, and even when a site piece is sent.
const assert = require('assert'), path = require('path'), R = path.join(__dirname, '..');
const E = require(path.join(R, 'engine', 'engine.js'));
const rules = require(path.join(R, 'engine', 'rules.json')), catalog = require(path.join(R, 'engine', 'catalog.json'));
const site = require(path.join(R, 'engine', 'site-catalog.json'));
E.use(rules, catalog);
const isSite = (id) => /^site-/.test(String(id));
// 1. no rule and no catalog entry names a site piece
assert.ok(!/"site-\d/.test(JSON.stringify(rules)), 'rules.json names a site piece');
assert.ok(!Object.keys(catalog).some(isSite), 'catalog.json holds a site piece');
// 2. across events, guests, layouts and with the table or chair taken out, the engine adds no site piece
const kinds = ['wedding', 'brit', 'bar', 'birthday', 'kids', 'company', 'henna', ''];
const foods = ['served', 'buffet', 'none', ''], layouts = ['', 'bar', 'long', 'round'];
const tables = Object.keys(catalog).filter((id) => catalog[id].group === 'tables'), chairs = Object.keys(catalog).filter((id) => catalog[id].group === 'seating');
const picks = (Array.isArray(site) ? site : site.items || Object.values(site)).slice(0, 5).map((p) => ({ id: p.id, q: 1 }));
let n = 0;
for (const kind of kinds) for (const food of foods) for (const layout of layouts) for (const guests of [8, 60, 400]) {
  for (const off of [[], tables.slice(0, 1), chairs.slice(0, 1)]) {
    const inp = { guests, event: { kind, food, ...(layout ? { layout } : {}) }, table: tables[0] || '', chair: chairs[0] || '', off, want: [], mine: [], tableware: 'ask', site: picks };
    const o = E.compute(inp);
    const bad = (o.lines || []).filter((l) => isSite(l.id));
    assert.deepStrictEqual(bad.map((l) => l.id), [], `engine added a site piece for ${JSON.stringify(inp.event)} ${guests}`);
    n++;
  }
}
console.log(`ok site pieces only by the customer's pick (${n} engine runs, none added on its own)`);
