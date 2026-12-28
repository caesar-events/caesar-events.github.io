// Run: node tests/ux-a11y-lang.test.js
// UX 28.12: the accessibility statement in English, Russian and Arabic. A customer who reads the app in one of these
// languages opens the statement in it; each translation says the Hebrew text is the binding one and links to it, keeps
// the same promises as the Hebrew page, and leaves Caesar's contact details as the same "will be added soon" gap.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const he = fs.readFileSync('accessibility.html', 'utf8'), app = fs.readFileSync('index.html', 'utf8');
const bare = (s) => s.replace(/<!--[\s\S]*?-->/g, '');
const items = (s) => (s.match(/<li>/g) || []).length, heads = (s) => (s.match(/<h2>/g) || []).length;
const T = {
  en: { dir: 'ltr', bind: 'The binding text is the statement in Hebrew', soon: 'Contact details for the Caesar Events accessibility coordinator will be added here soon.' },
  ru: { dir: 'ltr', bind: 'Обязательным является текст на иврите', soon: 'Контакты координатора по доступности Caesar Events скоро появятся здесь.' },
  ar: { dir: 'rtl', bind: 'النص الملزم هو البيان باللغة العبرية', soon: 'ستُضاف هنا قريبًا بيانات التواصل مع منسق إمكانية الوصول في قيصر للمناسبات.' },
};
const csp = he.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/)[1];
for (const [L, t] of Object.entries(T)) {
  const f = `accessibility-${L}.html`, p = fs.readFileSync(f, 'utf8');
  assert.ok(p.startsWith(`<!DOCTYPE html>\n<html lang="${L}" dir="${t.dir}">\n<head>\n<meta charset="utf-8">`), f + ': language and direction');
  assert.ok(p.includes(`<meta http-equiv="Content-Security-Policy" content="${csp}">`), f + ': the same policy as the Hebrew page');
  assert.ok(p.indexOf('Content-Security-Policy') < p.search(/<style|<link/), f + ': its policy comes first');
  assert.ok(!/<script/i.test(p) && !/\son[a-z]+=/i.test(p), f + ': no script');
  assert.ok(!/https?:\/\//.test(bare(p)), f + ': no outside address');
  assert.ok(!/@|\d{2,3}-\d{6,7}/.test(bare(p).replace(/@font-face/g, '')), f + ': no invented phone or mail');
  assert.ok(!/\[[^\]]*\]/.test(bare(p).replace(/<style>[\s\S]*?<\/style>/, '')), f + ': no [..] slot');
  assert.ok(!/[\u0590-\u05FF]/.test(bare(p)), f + ': no Hebrew left on the page');
  assert.ok(p.includes(t.bind) && p.includes('<a href="accessibility.html" hreflang="he">'), f + ': the Hebrew text is binding, with a link to it');
  assert.ok(p.includes(t.soon), f + ': the contact gap, as in Hebrew');
  assert.equal(items(p), items(he), f + ': the same promises as the Hebrew page');
  assert.equal(heads(p), heads(he), f + ': the same sections');
  assert.ok(p.includes('44') && p.includes('5568') && p.includes('WCAG') && p.includes('Esc'), f + ': the key facts');
  assert.ok(/4[.,]5/.test(p), f + ': the contrast ratio');
  assert.ok(p.includes('<a class="back" href="./">'), f + ': back to the app');
  assert.ok(he.includes(`href="accessibility-${L}.html" hreflang="${L}"`), 'the Hebrew page links ' + f);
}
assert.ok(he.includes('הנוסח בעברית הוא המחייב.'), 'the Hebrew page says it is binding');
assert.ok(app.includes(`a.setAttribute('href',L==='he'?'accessibility.html':'accessibility-'+L+'.html')`), 'the app opens the statement in the screen language');
console.log('ok ux-a11y-lang');
