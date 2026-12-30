// Run: node --experimental-strip-types tests/same-everywhere.test.mts
// (24.12) One mixed order (the app's pieces, pieces from Caesar's site, a site table as "another model", pieces with
// no picture) reads the same on every surface: the spec page, the download, the customer's mail, the rep's mail and the
// rep page (admin.html). Same names with "לבן", the same sizes, quantities and order, the same reason for a site piece,
// and no price anywhere. Nothing leaves this machine.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { checkLines, cleanInput } from '../supabase/functions/api/lines.ts';
import { repEmail, customerEmail, repText, customerText } from '../supabase/functions/api/deliver.ts';
const require = createRequire(import.meta.url), root = new URL('..', import.meta.url).pathname;
const E = require('../engine/engine.js'); E.use(JSON.parse(fs.readFileSync(root + 'engine/rules.json', 'utf8')), JSON.parse(fs.readFileSync(root + 'engine/catalog.json', 'utf8')));
const SITE = JSON.parse(fs.readFileSync(root + 'supabase/functions/api/engine/site.json', 'utf8'));
const S = require('../spec/spec.js');
const input = { guests: 40, event: { kind: 'mitzvah', time: 'evening', layout: 'rows', style: 'יווני' }, table: 'tb-oak', chair: 'ch-louis', cloth: 'style', tableware: 'ask', off: ['tb-oak'], want: [], mine: [],
  site: [{ id: 'site-5533', q: 1 }, { id: 'site-685', q: 1 }, { id: 'site-8295', q: 1 }] }; // a gold mirror-top table as the model (30.12: the 75 cm round seats 4, so it is no model under 10 a table), a table on top, a chair
const c: any = checkLines(Object.assign(Object.create(E), { site: SITE }), cleanInput(input, 40)!, []);
const lines = c.lines;
const model = lines.find((l: any) => l.id === 'site-5533'), extra = lines.find((l: any) => l.id === 'site-685');
assert.equal(model.reason, '40 אורחים ליד שולחנות, עד 10 לשולחן', 'the model table has the reason the phone shows');
assert.equal(extra.reason, 'הלקוח ביקש', 'a picked site piece: the customer copy says "בחרתם"');
const spec: any = { orderId: '11111111-2222-3333-4444-555555555555', no: 'K-111111', createdAt: '2026-12-24T10:00:00Z', guests: 40, date: '2026-12-31', address: 'הרצל 1, חדרה', area: 'sharon', areaName: 'השרון', style: 'יווני', layout: '', note: '', lines, viz: '', customer: { email: 'c@example.com', phone: '0501234567', verified: true }, removed: c.removed, assumptions: c.assumptions };
const now = Date.parse('2026-12-24T10:00:00Z');
const strip = (h: string) => h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
const esc = (t: unknown) => String(t ?? '').replace(/[&<>"']/g, (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[x]);
// the rep page's own line renderer and helpers, taken from admin.html as they are
const adm = fs.readFileSync(root + 'admin.html', 'utf8');
const tpl = /byGroup\(o\.lines\)\.map\((l=>`<li>[\s\S]*?<\/li>`)\)\.join\(''\)/.exec(adm);
assert.ok(tpl, 'admin.html lists the lines through byGroup');
const defs = adm.split('\n').filter((x) => /^const (WHITE|unitNb|GROUP_ORDER)=|^const sizeOf=/.test(x)).join('\n');
const [row, byGroup] = new Function('esc', 'COL', defs + '\nreturn [' + tpl![1] + ', byGroup];')(esc, {});
const sp = S.fromEngine({ lines });
const surf: Record<string, string> = {
  page: strip(S.listHTML(sp, (l: any) => S.rowHTML(l, '', ''))), download: strip(S.documentHTML({ ...sp, guests: 40 })),
  customerMail: strip(customerEmail(spec, '', now).html), customerText: customerText(spec, '').replace(/\u00a0/g, ' '),
  repMail: strip(repEmail(spec, '', now).html), repText: repText(spec, '', now).replace(/\u00a0/g, ' '), repPage: strip(byGroup(lines).map(row).join('')),
};
const customer = new Set(['page', 'download', 'customerMail', 'customerText']);
const shown = (k: string) => lines.filter((l: any) => !(customer.has(k) && l.group === 'tableware')); // the customer reads the place settings as one set
let order = '';
for (const [k, t] of Object.entries(surf)) {
  assert.ok(!/יווני/.test(t), k + ': "לבן", never "יווני"');
  assert.ok(!/₪|מחיר|סה״כ לתשלום/.test(t), k + ': no price');
  for (const l of shown(k)) {
    assert.ok(t.includes(S.whiteName(l.name)), k + ': ' + l.id + ' by its name');
    if (l.size) assert.ok(t.includes(l.size), k + ': ' + l.id + ' with its size');
  }
  const ids = shown(k).map((l: any) => ({ id: l.id, i: t.indexOf(S.whiteName(l.name)) })).sort((a: any, b: any) => a.i - b.i).map((x: any) => x.id).filter((id: string) => !lines.find((l: any) => l.id === id && l.group === 'tableware'));
  if (!order) order = ids.join(' '); else assert.equal(ids.join(' '), order, k + ': the same order as the spec page');
}
// the reason of a site piece reads the same for the customer on the screen, the download and the mail
for (const k of ['page', 'download', 'customerMail', 'customerText']) {
  const t = surf[k], i = t.indexOf(extra.name);
  assert.match(t.slice(i, i + extra.name.length + 120), /בחרתם/, k + ': the picked site table says "בחרתם"');
}
assert.ok(surf.repPage.includes(model.reason) && surf.repMail.includes(model.reason), 'the rep reads the model table\'s reason');
console.log('same everywhere: 7 surfaces agree');
