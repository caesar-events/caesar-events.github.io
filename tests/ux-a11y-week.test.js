// Run: node tests/ux-a11y-week.test.js. Accessibility pass on the screens that changed this week (UX 24.12):
// the all-equipment window, another model, the spec page and the connection notices.
const fs = require('fs'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8'), cat = fs.readFileSync(__dirname + '/../ui/catalog.js', 'utf8');
// a search tells a screen reader how many pieces it found, from one live line that stays in the window's header
assert.ok(cat.includes(`<p class="vh" id="cfound" role="status"></p>`), 'one live line in the header');
assert.ok(cat.includes("f=$('cfound');if(f)f.textContent=n?catCountTxt(n):''"), 'it says the count; nothing when no search or no hit (the no-results line speaks then)');
// another model: one stop per model for the keyboard and the screen reader, and it says which one is chosen
const row = cat.slice(cat.indexOf('function mdlRow('), cat.indexOf('function modelSet('));
assert.ok(row.includes(`<button class="itm" aria-pressed="\${sel}"`), 'the model button says whether it is chosen');
assert.ok(row.includes(`<button class="pk\${sel?' on':''}" tabindex="-1" aria-hidden="true"`), 'the round mark is for the finger only');
// after choosing or cancelling a model, the focus comes back to that model's own button, not the top of the screen
const ms = cat.slice(cat.indexOf('function modelSet('), cat.indexOf('modelLine=k=>'));
assert.ok(ms.includes("const o=SHEET.open;closeSheet();") && ms.includes("if(b){if(o)SHEET.from=b;else b.focus({preventScroll:true})}"), 'focus back on the row');
assert.ok(/\$\{tu\('להחליף'\)\}/.test(cat) && cat.includes(`onclick="openCat('','\${k}')">\${tu('להחליף')}`), 'the row button it finds');
// the no-connection strip: its words go in a moment after it shows, so a screen reader hears it (a live line that only
// becomes visible is often not read)
assert.ok(html.includes("if(!on){const t=b.lastChild;t.textContent='';setTimeout(()=>t.textContent=tu("), 'the strip is read out');
assert.ok(/<div class="offbar" id="offbar" role="status" hidden>/.test(html));
console.log('ux-a11y-week: ok');
