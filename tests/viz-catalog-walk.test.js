// Noam 1.1: "ריהוט תדאג שהכל נכנס" — every furniture piece of Caesar's site a customer can pick has a way into the picture:
// by its own photo, or (no photo) by name, count and size in the order text. Kitchenware, tableware and cloths stay out.
// Also: an event of lounge corners only (Noam 1.1, "שהכל יהיה פינות עם ספות") draws no dining tables, so no chair check runs.
const assert = require('assert'), fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..'), V = require(path.join(R, 'viz', 'viz.js'));
const cat = JSON.parse(fs.readFileSync(path.join(R, 'engine', 'site-catalog.json'), 'utf8'));
const items = Array.isArray(cat.items) ? cat.items : Object.values(cat.items);
const FURN = new Set(['lounge', 'bar', 'buffet', 'tables', 'comfort', 'seating']), OUT = new Set(['kitchen', 'tableware', 'textile']);
const base = () => ({ lines: [{ id: 'tb-oak', name: 'שולחן', group: 'tables', qty: 3, pictured: true, rule: 'per_table' }, { id: 'ch-byron', name: 'כיסא', group: 'seating', qty: 30, pictured: true, rule: 'chairs' }], tables: 3, seated: 30, per_table: 10, chairs: 30 });
const plan = (i) => { const o = base(); o.lines.push({ id: i.id, name: i.name, group: i.group, qty: 1, pictured: false, origin: 'picked', size: i.size || '' });
  return V.plan(o, { imgOf: (l) => 'assets/' + l.id + '.jpg', siteImgOf: () => i.img || '', guests: 30, layout: '', cloth: '' }); };
const model = (i) => (i.group === 'seating' && /כיסא גובה רגיל/.test(i.site_category || '') && !/^(הדום|שרפרף|פוף)/.test(i.name || '')) || (i.group === 'tables' && Math.round(+i.per_table || 0) > 0 && Math.round(+i.per_table || 0) <= 40 && !i.with_chairs);
const no = [], leak = [], FLOOR = V.SITE_FLOOR || new Set(); assert.ok(FLOOR.size > 40, 'the reviewed floor list of decor, custom work and service');
let furn = 0;
for (const i of items) {
  if (model(i) || (i.app_ids && i.app_ids.length)) continue; // a table or chair model ("דגם אחר") or a piece the app shows as its own: drawn that way already
  const p = plan(i), inRefs = p.siteRefs.some((r) => r.id === i.id), told = p.siteLeft.some((x) => x.id === i.id && x.told);
  if (FURN.has(i.group) || FLOOR.has(i.id)) { furn++; if (!inRefs && !told) no.push(`${i.id} ${i.group} ${i.name} (${(p.siteLeft.find((x) => x.id === i.id) || {}).why})`); }
  if (OUT.has(i.group) && (inRefs || told)) leak.push(`${i.id} ${i.group} ${i.name}`);
}
assert.deepEqual(no, [], `furniture with no way into the picture (${no.length} of ${furn})`);
assert.deepEqual(leak, [], 'kitchenware, tableware or a cloth drawn');
const L = (id, group, qty) => ({ id, name: id, group, qty, pictured: true, rule: 'x' });
const lounge = V.plan({ lines: [L('sofa', 'lounge', 3), L('arm', 'lounge', 3), L('coffee', 'lounge', 3)], tables: 0, seated: 0, per_table: 0, chairs: 0 }, { imgOf: (l) => 'assets/' + l.id + '.jpg', guests: 30, layout: '', cloth: '' });
assert.equal(lounge.dining, false, 'lounge corners only: not a dining event, so the page sends dining:false and the chair check does not run');
assert.ok(/NO dining tables and NO dining chairs/.test(lounge.items) && lounge.refs.every((r) => r.group === 'lounge'), lounge.items.slice(0, 120));
const srv = fs.readFileSync(path.join(R, 'supabase/functions/visualize/index.ts'), 'utf8');
assert.ok(srv.includes('b.dining !== false && !input.prev && seatCheckOn()'), 'the server runs the chair check only for a dining event');
console.log(`catalog walk: ${furn} site furniture pieces each have a way into the picture; none of kitchen, tableware or cloths; a lounge-only event has no chair check`);
