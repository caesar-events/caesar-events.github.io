// Supply chain (caesar/deps-13-12.md): every outside piece is held to one exact version, so nothing changes under us between two runs.
// - GitHub Actions: pinned to a commit, the release named after it
// - CI tools: exact versions in package.json, every version beneath them in package-lock.json, installed with npm ci --ignore-scripts
// - server functions: exact versions in every jsr:, npm: and https: import
// - pages: no script, style or font from another site; the vendored 3D viewer is the exact release file
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert';
import test from 'node:test';
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const walk = (d, ok) => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap(e => e.name === 'node_modules' || e.name.startsWith('.git') && d === '.' ? [] : e.isDirectory() ? walk(path.join(d, e.name), ok) : ok(e.name) ? [path.join(d, e.name)] : []);
const flows = fs.readdirSync(path.join(ROOT, '.github/workflows')).filter(f => /\.ya?ml$/.test(f)).map(f => '.github/workflows/' + f);

test('every action is pinned to a commit, with its release named', () => {
  let n = 0;
  for (const f of flows) for (const m of read(f).matchAll(/uses:\s*([^\s#]+)(.*)/g)) {
    n++;
    assert.match(m[1], /^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/, `${f}: ${m[1]} must be pinned to a full commit sha`);
    assert.match(m[2], /#\s*v\d+\.\d+\.\d+/, `${f}: ${m[1]} must name its release after the sha`);
  }
  assert.ok(n > 5, 'found the actions');
});

test('CI installs only what the lock file holds, without install scripts', () => {
  for (const f of flows) {
    const s = read(f);
    assert.ok(!/npm (install|i) /.test(s), `${f}: use npm ci (package-lock.json), not npm install`);
    for (const m of s.matchAll(/npm ci[^\n]*/g)) assert.match(m[0], /--ignore-scripts/, `${f}: npm ci without --ignore-scripts`);
    for (const m of s.matchAll(/npx (-y )?(\S+)/g)) assert.ok(['playwright', 'lighthouse'].includes(m[2]), `${f}: npx ${m[2]} is not a tool from package.json`);
  }
  const pkg = JSON.parse(read('package.json')), lock = JSON.parse(read('package-lock.json'));
  assert.ok(!pkg.dependencies, 'the site has no runtime dependencies');
  for (const [k, v] of Object.entries(pkg.devDependencies)) {
    assert.match(v, /^\d+\.\d+\.\d+$/, `${k}: exact version`);
    assert.equal(lock.packages['node_modules/' + k]?.version, v, `${k}: package-lock.json matches package.json`);
  }
  assert.deepStrictEqual(lock.packages[''].devDependencies, pkg.devDependencies, 'package-lock.json is up to date with package.json');
  for (const [k, p] of Object.entries(lock.packages)) if (k) {
    assert.match(p.resolved || '', /^https:\/\/registry\.npmjs\.org\//, `${k}: from the npm registry`);
    assert.match(p.integrity || '', /^sha512-/, `${k}: carries its hash`);
  }
});

test('tools fetched by npx outside CI name an exact version', () => {
  for (const f of walk('tools', n => /\.(sh|mjs|js)$/.test(n))) for (const m of read(f).replace(/^\s*(#|\/\/).*$/gm, '').matchAll(/npx (?:-y )?([@\w/.-]+)/g)) {
    if (['playwright', 'lighthouse', 'tsc'].includes(m[1])) continue; // from package.json
    assert.match(m[1], /@\d+\.\d+\.\d+$/, `${f}: npx ${m[1]} needs an exact version`);
  }
});

test('server functions import exact versions only', () => {
  let n = 0;
  for (const f of walk('supabase/functions', x => /\.(ts|js|mts)$/.test(x))) {
    for (const m of read(f).matchAll(/(?:from\s*|import\(|^\s*import\s+)\s*["'`]((?:jsr:|npm:|https?:)[^"'`]+)/gm)) { // import "x" too (the runtime types), not only from "x" and import("x")
      n++;
      const spec = m[1];
      if (spec.startsWith('jsr:') || spec.startsWith('npm:')) assert.match(spec, /^(jsr|npm):(@[\w-]+\/)?[\w.-]+@\d+\.\d+\.\d+(\/|$)/, `${f}: ${spec} needs an exact version`);
      else assert.match(spec, /^https:\/\/deno\.land\/x\/[\w-]+@v?\d+\.\d+\.\d+\//, `${f}: ${spec} must be an exact deno.land/x release`);
    }
  }
  assert.ok(n > 3, 'found the imports');
});

test('pages load scripts, styles and fonts from this site only', () => {
  for (const f of walk('.', n => /\.html$/.test(n)).filter(f => !f.startsWith('tests'))) {
    const s = read(f);
    for (const m of s.matchAll(/<(script|link)\b[^>]*\b(src|href)="([^"]+)"/g)) {
      if (m[1] === 'link' && !/rel="(stylesheet|preload|modulepreload|icon|manifest)"/.test(m[0])) continue;
      assert.ok(!/^(https?:)?\/\//.test(m[3]), `${f}: ${m[3]} comes from another site`);
    }
    assert.ok(!/@import\s+url\(\s*['"]?https?:/.test(s), `${f}: a style imported from another site`);
  }
});

test('the vendored 3D viewer is model-viewer 4.4.0 as released, and our models need none of its outside decoders', () => {
  const sha = crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'viz/model-viewer.min.js'))).digest('hex');
  assert.equal(sha, '18b2e711035aa4705ee281530a55dc2338ff05eed3d70ae16d54105282a75ed5', 'viz/model-viewer.min.js changed: update it only from the npm release and note the version in viz/README.md');
  for (const f of fs.readdirSync(path.join(ROOT, 'viz/models')).filter(f => f.endsWith('.glb'))) {
    const b = fs.readFileSync(path.join(ROOT, 'viz/models', f)).toString('latin1');
    assert.ok(!/KHR_draco_mesh_compression|KHR_texture_basisu|EXT_meshopt_compression/.test(b), `${f}: compressed models make the viewer load a decoder from gstatic.com`);
  }
});

// Lighthouse 13 (pinned above) also counts a page with no visible main landmark: brief.html opened without its link shows only
// "הקישור לא שלם", so that message is a main of its own, as the questionnaire's is.
test('brief.html has a main landmark whichever part shows', () => {
  const s = read('brief.html');
  assert.match(s, /<main id="gate" class="gate" hidden>/);
  assert.equal((s.match(/<main\b/g) || []).length, 2);
});
