// The pages' security policy (code team, Dec 11 2026): node tests/csp.test.js
// 1. index.html and admin.html carry a Content-Security-Policy before any script, style or link.
// 2. Scripts come only from this site: no outside script in any page, no import() from an outside address, no eval allowance.
// 3. Every outside address the pages talk to is allowed by the policy, so a new one can't break the page unnoticed.
// 4. The 3D models need no decoder from a CDN (model-viewer would fetch Draco or meshopt from gstatic or jsdelivr).
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const t = (name, f) => { f(); n++; };
const policy = (html, f) => {
  const m = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/);
  assert.ok(m, f + ': no Content-Security-Policy');
  const first = html.search(/<script|<style|<link/);
  assert.ok(m.index < first, f + ': the policy must come before the first script, style or link');
  const d = {};
  for (const part of m[1].split(';')) { const [k, ...v] = part.trim().split(/\s+/); if (k) d[k] = v; }
  return d;
};
const allows = (list, url) => list.some((s) => s === "'self'" ? false : url.startsWith(s.replace(/\/$/, '')));
const PAGES = ['index.html', 'admin.html', 'brief.html']; // brief.html: the CEO questionnaire
const APP = ['index.html', 'admin.html']; // the pages that show the catalog, the photo and the 3D
const SB = 'https://kizbawgcjjyhyvwvudgg.supabase.co';
const HC_ON = !/var KEYS = \{ live: '', next: '' \};/.test(read('security/human-check.js')); // tools/human-check-on.mjs sets the key and the policy together

for (const f of PAGES) {
  const html = read(f), d = policy(html, f);
  t(f + ' locks scripts to this site', () => {
    // the one exception: with a human-check key set (security/README.md), index.html also allows Cloudflare's widget, and nothing else
    const cf = f === 'index.html' && HC_ON ? ['https://challenges.cloudflare.com'] : [];
    assert.deepStrictEqual(d['script-src'], ["'self'", "'unsafe-inline'", ...cf], f + ': script-src must be exactly self and the inline code');
    for (const k of ['default-src', 'base-uri', 'form-action']) assert.deepStrictEqual(d[k], ["'self'"], f + ': ' + k);
    assert.deepStrictEqual(d['object-src'], ["'none'"], f + ': object-src');
    assert.deepStrictEqual(d['frame-src'], cf.length ? cf : ["'none'"], f + ': frame-src');
    assert.ok(!/unsafe-eval|\*/.test(Object.values(d).flat().join(' ')), f + ': no eval and no wildcard');
  });
  t(f + ' allows what it uses', () => {
    for (const u of html.match(/https:\/\/fonts\.googleapis\.com[^"'\s)]*/g) || []) assert.ok(allows(d['style-src'], u), f + ': style ' + u);
    // a page that links Google Fonts needs their font host; index.html serves Heebo itself (assets/fonts), so every font it names must be on this site
    if (/fonts\.googleapis\.com/.test(html)) assert.ok(allows(d['font-src'], 'https://fonts.gstatic.com/'), f + ': fonts');
    for (const u of html.match(/url\((?!data:)[^)]*\.woff2\)/g) || []) assert.ok(!/^url\(https?:/.test(u) && fs.existsSync(path.join(ROOT, u.slice(4, -1))), f + ': font file on this site ' + u);
    const talks = new Set((html + (f === 'index.html' ? read('chat/chat.js') : '')).match(/https:\/\/[a-z0-9.-]+\.supabase\.co/g) || []);
    for (const u of talks) { assert.ok(allows(d['connect-src'], u), f + ': connect ' + u); if (APP.includes(f)) assert.ok(allows(d['img-src'], u), f + ': pictures from ' + u); }
    assert.ok(talks.has(SB), f + ': expected to talk to the Supabase project');
    // Test links (raw.githack.com) answer pictures and .glb models with a redirect to raw.githubusercontent.com.
    for (const k of APP.includes(f) ? ['img-src', 'connect-src'] : ['img-src']) assert.ok(d[k].includes('https://raw.githubusercontent.com'), f + ': ' + k + ' must allow the test-link host, or every phone test loses its pictures and 3D');
    if (!APP.includes(f)) return;
    assert.ok(d['connect-src'].includes('data:'), f + ': the picture is read back from a data: address (fetch(VZ.img))');
    const cat = JSON.parse(read('engine/catalog.json')), hosts = new Set();
    for (const v of Object.values(cat.items || cat)) for (const m of JSON.stringify(v).matchAll(/https?:\/\/[^/"]+/g)) hosts.add(m[0]);
    for (const h of hosts) assert.ok(allows(d['img-src'], h), f + ': catalog pictures come from ' + h + ', which img-src does not allow');
  });
}

t('no page loads an outside script', () => {
  const files = [];
  const walk = (dir) => { for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!['.git', 'node_modules', 'supabase'].includes(e.name)) walk(p); } else if (/\.(html|js|mjs)$/.test(e.name) && !/model-viewer\.min\.js$/.test(e.name)) files.push(p);
  } };
  walk('.');
  for (const p of files) {
    const s = read(p);
    assert.ok(!/<script[^>]+src=["']?(https?:)?\/\//i.test(s), p + ' loads a script from another site');
    assert.ok(!/import\(\s*["'`](https?:)?\/\//.test(s), p + ' imports code from another site');
    assert.ok(!/(^|[^.\w])import\s[^;]*from\s*["'](https?:)?\/\//m.test(s) || /^tests\//.test(p), p + ' imports a module from another site');
  }
});

t('the customer app names no Google Fonts address', () => {
  // index.html serves Heebo itself, and its policy blocks Google Fonts; the printable spec copy opens under the same policy.
  // admin.html and brief.html keep Google Fonts and allow them in their own policies.
  const files = ['index.html'];
  for (const dir of ['spec', 'chat', 'viz', 'engine']) for (const e of fs.readdirSync(path.join(ROOT, dir))) if (/\.(html|js|mjs)$/.test(e) && !/model-viewer\.min\.js$/.test(e)) files.push(dir + '/' + e);
  for (const p of files) assert.ok(!/fonts\.(googleapis|gstatic)\.com/.test(read(p)), p + ' names Google Fonts, which the customer page blocks');
  // the font files the printable copy points at exist
  for (const m of read('spec/spec.js').matchAll(/\['(heebo-[a-z-]+)'/g)) assert.ok(fs.existsSync(path.join(ROOT, 'assets/fonts', m[1] + '.woff2')), 'spec.js: missing font ' + m[1]);
});

t('the 3D models need no decoder from a CDN', () => {
  const dir = path.join(ROOT, 'viz', 'models');
  for (const g of fs.readdirSync(dir).filter((x) => x.endsWith('.glb'))) {
    const b = fs.readFileSync(path.join(dir, g)), j = JSON.parse(b.slice(20, 20 + b.readUInt32LE(12)).toString());
    const ext = [...(j.extensionsUsed || []), ...(j.extensionsRequired || [])].filter((e) => /draco|meshopt|basisu|ktx/i.test(e));
    assert.deepStrictEqual(ext, [], g + ' needs ' + ext.join(', ') + ': model-viewer would fetch a decoder from a CDN, which the policy blocks');
  }
});
console.log(`ok page security policy (${n} checks)`);
