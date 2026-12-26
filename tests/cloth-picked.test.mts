// UX walk 26.12: cloths the customer turned on (or asked for in the chat) showed under "מה שהוספנו בשבילכם", as if we
// had added them. They are the customer's own pick: the engine, the server's checked list and the spec page all say so.
// Cloths that come from the style, or with a table that needs one, stay ours ("הוספנו").
// No AI, no network. Run: node --experimental-strip-types tests/cloth-picked.test.mts
import fs from 'node:fs'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
import { checkLines, cleanInput } from '../supabase/functions/api/lines.ts';
const require = createRequire(import.meta.url);
const E = require('../engine/engine.js');
const S = require('../spec/spec.js');
const R = JSON.parse(fs.readFileSync('engine/rules.json', 'utf8')), C = JSON.parse(fs.readFileSync('engine/catalog.json', 'utf8'));
E.use(R, C);
const SITE = JSON.parse(fs.readFileSync('supabase/functions/api/engine/site.json', 'utf8'));
const ES = Object.assign(Object.create(E), { site: SITE });
let n = 0; const t = (name: string, f: () => void) => { try { f(); n++; } catch (e) { console.error('FAIL ' + name); throw e; } };

const raw = (cloth: any, table = 'tb-oak', extra: any = {}) => ({ guests: 40, event: { kind: 'birthday', food: 'buffet' }, table, chair: 'ch-byron', cloth, tableware: 'no', off: [], want: [], mine: [], site: [], ...extra });
const engCloth = (r: any) => E.compute(r).lines.find((l: any) => l.id === 'tablecloth');
const srvCloth = (r: any) => { const c: any = checkLines(ES, cleanInput(r, r.guests)!, []); assert.ok(!c.error, JSON.stringify(c)); return c.lines.find((l: any) => l.id === 'tablecloth'); };
const tables = Object.keys(C.items || C).filter((k) => (C.items || C)[k].group === 'tables' && !(R.cloth_included || []).includes(k));

t('the engine: cloths the customer turned on are picked, for every app table', () => {
  for (const tb of tables) { const l = engCloth(raw(true, tb)); assert.ok(l, tb); assert.equal(l.origin, 'picked', tb); }
});

t('the engine: cloths by the style, or that the table needs, stay added by us', () => {
  for (const tb of tables) assert.equal(engCloth(raw('style', tb)).origin, 'auto', tb);
  for (const tb of R.cloth_needed || []) assert.equal(engCloth(raw(false, tb)).origin, 'auto', tb);
});

t('the server\'s checked list keeps the origin, also when a site table took the app table\'s place', () => {
  assert.equal(srvCloth(raw(true)).origin, 'picked');
  assert.equal(srvCloth(raw('style')).origin, 'auto');
  const model = Object.entries(SITE).find(([, v]: any) => v.g === 'tables' && v.m === 1 && v.p > 0)![0];
  const swap = (cloth: any) => raw(cloth, 'tb-oak', { site: [{ id: model, q: 1 }], off: ['tb-oak'] });
  assert.equal(srvCloth(swap(true)).origin, 'picked');
  assert.equal(srvCloth(swap('style')).origin, 'auto');
});

t('the spec page shows the customer\'s cloths under "מה שבחרתם", with no "הוספנו" badge', () => {
  const lines = S.annotate(E.compute(raw(true)).lines, { guests: 40, picked: ['tb-oak', 'ch-byron', 'cloth'] });
  const cl = lines.find((l: any) => l.id === 'tablecloth');
  assert.equal(cl.origin, 'picked');
  assert.equal(S.forCustomer(cl.reason), 'מפה לכל שולחן');
  const html = S.listHTML({ lines }, (l: any) => S.rowHTML(l));
  const mine = html.split('מה שהוספנו בשבילכם')[0];
  assert.ok(mine.includes('data-id="tablecloth"'), 'the cloth row sits under the customer\'s own picks');
  const row = html.slice(html.indexOf('data-id="tablecloth"')).split('<div class="row spec-row"')[0].split('מה שהוספנו בשבילכם')[0];
  assert.ok(row.includes('<div class="tot">') && !row.includes('הוספנו'), 'no "הוספנו" badge on the cloth row');
  // by the style it is still ours
  const st = S.annotate(E.compute(raw('style')).lines, { guests: 40, picked: ['tb-oak', 'ch-byron', 'cloth'] });
  assert.equal(st.find((l: any) => l.id === 'tablecloth').origin, 'auto');
});

t('both copies of the engine are the same file', () => {
  assert.equal(fs.readFileSync('engine/engine.js', 'utf8'), fs.readFileSync('supabase/functions/api/engine/engine.js', 'utf8'));
});

console.log(`${n} cloth-origin checks passed`);
