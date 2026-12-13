// Run: node tests/no-conflict-markers.test.js  (no network). Exits non-zero when a tracked text file still holds
// git merge-conflict markers, as a merge resolved by hand can leave them (CSS and HTML keep loading, just broken).
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
let files;
try { files = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean); }
catch (e) { console.log('no-conflict-markers: skipped, not a git checkout'); process.exit(0); }
const TEXT = /\.(html?|css|js|cjs|mjs|mts|ts|json|md|sql|sh|ya?ml|txt|svg)$/i;
const bad = [];
for (const f of files) {
  if (!TEXT.test(f) || f === 'tests/no-conflict-markers.test.js') continue;
  let s; try { s = fs.readFileSync(path.join(root, f), 'utf8'); } catch (e) { continue; }
  const lines = s.split(/\r?\n/);
  lines.forEach((l, i) => { if (/^(<{7}|>{7})( |$)/.test(l) || /^\|{7}( |$)/.test(l)) bad.push(`${f}:${i + 1}: ${l.slice(0, 40)}`); });
}
if (bad.length) { console.error('merge-conflict markers left in:\n' + bad.join('\n')); process.exit(1); }
console.log(`no-conflict-markers: ${files.length} tracked files, no conflict markers`);
