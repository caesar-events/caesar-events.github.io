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
    // a table whose key is an identity column turns a change of that key down as 428C9 before permissions are looked at, so the probe
    // must change another column there (SET), or the refused change reads as a failure (deletion_log, 26.12)
    const body = sql.slice(m.index, sql.indexOf(';', m.index));
    if (/\bid\s+bigint\s+generated\s+always\s+as\s+identity/i.test(body)) assert.ok(new RegExp(`const SET = \\{[^}]*\\b${m[1]}:`).test(probe), `${f}: ${m[1]} has an identity key, so tools/rls-probe.mjs SET needs a column to change`);
    assert.ok(new RegExp(`revoke\\s+all\\s+on\\s+(?:table\\s+)?public\\.${m[1]}\\s+from[^;]*anon`, 'i').test(sql), `${f}: ${m[1]} revokes nothing from anon`);
  }
}
console.log(`rls probe: ${n} migration tables covered`);
