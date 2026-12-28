// Design, next release (UX walk 28.12, Arabic at 1024x768): in a translated line a number keeps its unit on the same line,
// so "طاولة مستديرة 1.6 م مع مفرش" never breaks with a line starting "1.6 م"'s unit. Hebrew lines stay as written.
const fs = require('fs'), path = require('path'), assert = require('assert');
const app = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const line = (re) => { const m = app.match(re); assert.ok(m, String(re)); return m[0]; };
const mk = (L, TR) => new Function('UIL', 'TR', 'TRI', 'uiLine', 'uiAsk', 'loadChat', line(/^const UNIT_GLUE=.*$/m) + '\n' + line(/^function tu\(s\)\{.*$/m) + '\nreturn tu;')(() => L, TR, { en: 0, ru: 1, ar: 2 }, () => '', 1, undefined);
const NB = '\u00a0';
const ar = mk('ar', { 'שולחן עגול': ['', '', 'طاولة مستديرة 1.6 م مع مفرش'], 'כיסא': ['', '', 'كرسي 45 سم'], 'אורחים': ['', '', '10 مقاعد'] });
ok(ar('שולחן עגול') === 'طاولة مستديرة 1.6' + NB + 'م مع مفرش', 'metres stay with the number');
ok(ar('כיסא') === 'كرسي 45' + NB + 'سم', 'centimetres stay with the number');
ok(ar('אורחים') === '10 مقاعد', 'a word that only starts like a unit is left alone');
ok(ar('לא מתורגם 75 ס״מ') === 'לא מתורגם 75 ס״מ', 'an untranslated line comes back unchanged, so the sweep still marks it Hebrew');
const en = mk('en', { 'שולחן': ['Table 1.2 m, 3 men', '', ''] });
ok(en('שולחן') === 'Table 1.2' + NB + 'm, 3 men', 'English metres glued, "3 men" left alone');
const he = mk('he', {});
ok(he('שולחן 75 ס״מ') === 'שולחן 75 ס״מ', 'Hebrew stays as written');
const scr = fs.readFileSync(path.join(__dirname, '..', 'ui', 'v2-screens.css'), 'utf8');
ok(scr.includes(':root .phone:not(.home):has(.sheet.open>div.full) .top .pill{visibility:hidden}'), 'the demo pill hides while the chat panel is open on a computer');
console.log(`ok design unit glue (${n} checks)`);
