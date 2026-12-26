// Every table a migration makes is in tools/rls-probe.mjs, so a new table can't skip the public-key check.
// (Supabase gives anon and authenticated full rights on a new public table unless the migration revokes them.)
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..');
const probe = fs.readFileSync(path.join(root, 'tools/rls-probe.mjs'), 'utf8');
const dir = path.join(root, 'supabase/migrations');
let n = 0;
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.sql'))) {
  const sql = fs.readFileSync(path.join(dir, f), 'utf8');
  for (const m of sql.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?([a-z_]+)/gi)) {
    n++;
    assert.ok(probe.includes(`['${m[1]}',`), `${f}: table ${m[1]} is missing from tools/rls-probe.mjs`);
    assert.ok(new RegExp(`revoke\\s+all\\s+on\\s+(?:table\\s+)?public\\.${m[1]}\\s+from[^;]*anon`, 'i').test(sql), `${f}: ${m[1]} revokes nothing from anon`);
  }
}
console.log(`rls probe: ${n} migration tables covered`);
