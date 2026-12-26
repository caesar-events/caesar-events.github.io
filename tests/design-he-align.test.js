// Design night 27.12: on an English or Russian page the Hebrew line under a product's name starts where the name starts.
const fs = require('fs'), path = require('path'), assert = require('assert');
const css = fs.readFileSync(path.join(__dirname, '..', 'ui/ui.css'), 'utf8'), app = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
ok(css.includes('[dir=ltr] :is(.he-nm,.nmt)[dir=rtl]{text-align:left}'), 'left on a left-to-right page');
ok(app.includes('const heNm=s=>`<small class="he-nm" lang="he" dir="rtl">'), 'the Hebrew line still reads right to left');
ok(!/\[dir=rtl\] :is\(\.he-nm,\.nmt\)/.test(css), 'a Hebrew page is not touched');
console.log(`design-he-align: ${n} checks passed`);
