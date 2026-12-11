import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { vizPaths, LEGACY_BEFORE } from '../supabase/functions/admin/viz.ts';
let n = 0; const t = (name: string, f: () => void) => { f(); n++; console.log('ok', name); };
const u = '11111111-2222-4333-8444-555555555555', v = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
t('a new order is looked for only in its customer\'s folder', () => {
  assert.deepEqual(vizPaths(v, u, '2027-01-02T10:00:00Z'), [`${u}/${v}.jpg`]);
});
t('an old order may also use the old place at the top', () => {
  assert.deepEqual(vizPaths(v, u, '2026-11-30T10:00:00Z'), [`${u}/${v}.jpg`, `${v}.jpg`]);
});
t('a picture id that is not a UUID gives nothing', () => {
  assert.deepEqual(vizPaths('../x', u, '2026-11-30T10:00:00Z'), []);
  assert.deepEqual(vizPaths(`${u}/${v}`, u, '2026-11-30T10:00:00Z'), []);
  assert.deepEqual(vizPaths(null, u, '2026-11-30T10:00:00Z'), []);
});
t('the cut-off matches the one in api/index.ts', () => {
  const api = readFileSync(new URL('../supabase/functions/api/index.ts', import.meta.url), 'utf8');
  assert.ok(api.includes(`const LEGACY_BEFORE = "${LEGACY_BEFORE}";`));
});
console.log(n + ' tests passed');
