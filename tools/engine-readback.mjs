// Launch-day check for the quantity engine: does a deployed api function carry this checkout's engine?
// 1. Read the function back (Supabase get_edge_function, read-only) and save its files in a folder, keeping paths
//    (index.ts, lines.ts, engine/engine.js, engine/rules.json, engine/catalog.json, ...).
// 2. node tools/engine-readback.mjs <that folder> [function folder, default supabase/functions/api]
// It compares the three engine files with engine/ (the site's copy) and every other deployed file with the function's
// source. When the engine differs, it names the newest commit on this branch whose engine matches, so you know how old
// the deployed copy is. Exit 1 on any difference. Reads files and git only; it never deploys or calls the network.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const [, , dir, fnDir = 'supabase/functions/api'] = process.argv;
if (!dir) { console.error('usage: node tools/engine-readback.mjs <deployed files folder> [function folder]'); process.exit(2); }
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch { return null; } };
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 });
const ENGINE = ['engine.js', 'rules.json', 'catalog.json'];
let bad = 0;

for (const f of ENGINE) {
  const dep = read(path.join(dir, 'engine', f)), site = read(path.join(root, 'engine', f));
  if (dep == null) { console.log(`MISSING  engine/${f} is not in the deployed copy`); bad++; continue; }
  if (dep === site) console.log(`same     engine/${f}`);
  else {
    bad++;
    let hit = '';
    for (const c of git('rev-list', '--first-parent', '-200', 'HEAD').trim().split('\n')) {
      let old = null; try { old = git('show', `${c}:engine/${f}`); } catch { /* not in that commit */ }
      if (old === dep) { hit = git('log', '-1', '--format=%h %cs %s', c).trim(); break; }
    }
    console.log(`DIFFERS  engine/${f}: ${hit ? 'matches ' + hit : 'matches no recent commit on this branch'}`);
  }
}
for (const f of fs.readdirSync(dir).filter((f) => /\.(ts|js|json)$/.test(f))) {
  const src = read(path.join(root, fnDir, f));
  if (src == null) { console.log(`extra    ${f} is deployed but not in ${fnDir}`); continue; }
  if (src !== read(path.join(dir, f))) { console.log(`DIFFERS  ${f} (compare by hand: the test copy may carry a deployed-only change)`); bad++; }
  else console.log(`same     ${f}`);
}
console.log(bad ? `${bad} file(s) differ from ${git('rev-parse', '--short', 'HEAD').trim()}` : `the deployed copy matches ${git('rev-parse', '--short', 'HEAD').trim()}`);
process.exit(bad ? 1 : 0);
