// Design 26.12 (round 4, "the same component looks the same everywhere"): two places a customer saw that broke the pattern.
const fs = require('fs'), path = require('path'), assert = require('assert');
const R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const css = R('ui/ui.css'), dark = R('ui/dark.css'), cat = R('ui/catalog.js'), app = R('index.html');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
// 1. a photo from Caesar's site fills a white panel in the piece's sheet, like the cards and rows (thumb() marks photos with data-lg)
ok(/thumb=\(id,big\)=>[^\n]*P\[id\]\.img\?`<img src="\$\{esc\(big\?P\[id\]\.img/.test(app) && /data-lg="\$\{lgOf\(id\)\}"/.test(app), 'photos carry data-lg');
ok(/\.sheet \.big:has\(>img\[data-lg\]\)\{background:var\(--c-paper\);box-shadow:inset 0 0 0 1px var\(--c-line\)\}/.test(css), 'white panel with a hairline for a photo');
ok(/\.sheet \.big>img\[data-lg\]\{max-width:100%;height:184px\}/.test(css), 'and the photo fills it');
// 2. an empty search reads as a notice card, in all three places it can show
const E = "לא מצאנו ציוד בשם הזה. אפשר לכתוב אותו בבקשה לנציג בשלב הבא.";
ok((cat.split(`<p class="lnone lempty" role="status">\${tu('${E}')}</p>`).length - 1) === 2, 'both catalog searches');
ok(app.includes(`<p class="lnone lempty" id="lnone" role="status" hidden>\${tu('${E}')}</p>`), 'the list search on the result screen');
ok(!/class="lnone" (role|id)="[^"]*"[^>]*>\$\{tu\('לא מצאנו/.test(cat + app), 'no plain empty line left');
ok(/\.lnone\.lempty\{display:flex;[^}]*background:var\(--c-paper\);border-radius:var\(--r-md\);box-shadow:inset 0 0 0 1px var\(--c-line\)/.test(css), 'the notice card shape');
ok(/\.lnone\.lempty\[hidden\]\{display:none\}/.test(css), 'hidden still hides it');
ok(/\.lnone\.lempty::before\{[^}]*background:var\(--c-gold-soft\) url\("data:image\/svg\+xml/.test(css) && /\.lnone\.lempty::before\{background-image:url\("data:image\/svg\+xml[^"]*D9BC92/.test(dark), 'icon in both themes');
ok(/img-src 'self' data:/.test(app), 'the policy allows a drawn icon');
// 3. (26.12, UX) a colour choice only where Caesar offers colours: the tablecloth. The Maisie sofa lost its picker,
//    and a sofa colour kept from an older visit no longer tints its picture or names it.
{ const line = (re) => { const m = app.match(re); assert.ok(m, String(re)); return m[0]; };
  const S = { col: { cloth: 'blue', sofa: 'blue' } }, P = { sofa: { n: 'ספה מודולרית מייזי שמנת' }, cloth: { n: 'מפה לשולחן' } };
  const f = new Function('S', 'P', line(/^const COLORED=.*$/m) + '\n' + line(/^const COLORS=.*$/m) + '\nconst pn=id=>P[id].n;\n' + line(/^const tint=.*$/m) + '\nreturn {tint,nameOf,hasCol};')(S, P);
  ok(f.hasCol('cloth') && !f.hasCol('sofa'), 'only the tablecloth has colours');
  ok(f.tint('sofa') === '' && f.tint('cloth') === '-blue', 'the sofa picture is never tinted');
  ok(f.nameOf('sofa') === 'ספה מודולרית מייזי שמנת' && f.nameOf('cloth') === 'מפה לשולחן · כחול', 'nor named with a colour');
  ok(/\$\{sel&&!no&&hasCol\(id\)\?swatches\(id\)/.test(app), 'the picker shows only where hasCol');
  ok((app.match(/col:\{cloth:'white'\}/g) || []).length === 2 && !/sofa:'white'/.test(app), 'a new event starts with the tablecloth colour only');
  ok(/color:hasCol\(id\)\?S\.col\[id\]:''/.test(app), 'the spec gets no sofa colour'); }
console.log(`design-same-everywhere: ${n} checks passed`);
