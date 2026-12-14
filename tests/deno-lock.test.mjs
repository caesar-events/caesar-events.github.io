// The server functions' outside code is held to tools/deno-lock/deno.lock (tools/deno-lock/README.md). This test needs
// no Deno and no network: it keeps tools/deno-lock/deps.ts equal to the functions' own jsr:/npm: imports, and the lock
// naming each of them. sh tools/deno-lock.sh (CI's deno-lock job) then checks every package beneath them with --frozen.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert';
import test from 'node:test';
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const walk = d => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : /\.(ts|mts|js)$/.test(e.name) ? [path.join(d, e.name)] : []);
const specs = s => [...s.replace(/^\s*\/\/.*$/gm, '').matchAll(/(?:from\s*|import\(|^\s*import\s+)\s*["'`]((?:jsr|npm):[^"'`]+)/gm)].map(m => m[1]);
const pkg = s => s.match(/^((?:jsr|npm):(?:@[\w-]+\/)?[\w.-]+@[^/]+)/)[1]; // jsr:@scope/name@1.2.3/sub/path -> jsr:@scope/name@1.2.3

test('deps.ts lists exactly the jsr:/npm: imports of the server functions', () => {
  const used = new Set(walk('supabase/functions').flatMap(f => specs(read(f))));
  const listed = new Set(specs(read('tools/deno-lock/deps.ts')));
  assert.ok(used.size >= 2, 'found the imports');
  for (const s of used) assert.ok(listed.has(s), `${s} is imported by a server function but missing from tools/deno-lock/deps.ts: add it, then sh tools/deno-lock.sh --update`);
  for (const s of listed) assert.ok(used.has(s), `tools/deno-lock/deps.ts lists ${s}, which no server function imports: remove it, then sh tools/deno-lock.sh --update`);
});

test('deno.lock names every package in deps.ts, at the same version', () => {
  const lock = JSON.parse(read('tools/deno-lock/deno.lock'));
  for (const s of specs(read('tools/deno-lock/deps.ts'))) {
    const p = pkg(s), v = p.slice(p.lastIndexOf('@') + 1);
    assert.equal(lock.specifiers[p], v, `${p} is not in tools/deno-lock/deno.lock: run sh tools/deno-lock.sh --update`);
  }
  for (const [k, e] of [...Object.entries(lock.jsr || {}), ...Object.entries(lock.npm || {})]) assert.ok(e.integrity, `${k}: the lock carries its hash`);
});

test('the lock is never one a deploy would pick up', () => {
  // supabase functions deploy reads a deno.json in a function's folder; with none, the lock here stays a CI check only
  for (const d of fs.readdirSync(path.join(ROOT, 'supabase/functions'), { withFileTypes: true }).filter(e => e.isDirectory()))
    for (const f of ['deno.json', 'deno.jsonc', 'deno.lock', 'import_map.json']) assert.ok(!fs.existsSync(path.join(ROOT, 'supabase/functions', d.name, f)), `supabase/functions/${d.name}/${f}: a deploy would read it; see tools/deno-lock/README.md first`);
});
