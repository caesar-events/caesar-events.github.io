// The public key reads the products list (index.html) without its price column once
// supabase/migrations/20261224_products_no_public_price.sql has run. This guards that the migration grants every column
// the site asks for or sorts by, and never price_ils, and that it takes the table-wide read away first.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const sql = readFileSync(new URL('../supabase/migrations/20261224_products_no_public_price.sql', import.meta.url), 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const body = sql.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
const grant = body.match(/grant select \(([^)]*)\)\s+on public\.products to anon, authenticated;/);
assert.ok(grant, 'the migration grants a column list to anon and authenticated');
const cols = grant[1].split(',').map((c) => c.trim()).filter(Boolean);
assert.ok(/revoke select on public\.products from anon, authenticated;/.test(body), 'the table-wide read is revoked first');
assert.ok(body.indexOf('revoke') < body.indexOf('grant'), 'revoke comes before grant');
assert.ok(!cols.includes('price_ils'), 'price_ils is not granted');
assert.ok(/Undo: grant select on public\.products to anon, authenticated;/.test(sql), 'the undo line is there');
const reads = [...html.matchAll(/rest\/v1\/products\?([^'"`]+)/g)].map((m) => m[1]);
assert.ok(reads.length >= 1, 'index.html reads the products list');
for (const q of reads) {
  const p = new URLSearchParams(q);
  const need = [...(p.get('select') || '').split(','), ...(p.get('order') || '').split(',').map((o) => o.split('.')[0])].map((c) => c.trim()).filter(Boolean);
  for (const c of need) assert.ok(cols.includes(c), `the site reads or sorts by "${c}", so the migration must grant it`);
  assert.ok(!need.includes('price_ils'), 'the site never asks for price_ils');
}
console.log(`products public columns: ${cols.length} granted, no price_ils; the site's ${reads.length} read(s) are covered`);
