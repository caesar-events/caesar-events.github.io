// Run: node --experimental-strip-types tests/viz-words.test.mts  — customer text is cleaned before it reaches the picture prompt
// (security review item 11: no phone numbers, addresses or offers drawn into the picture the rep receives).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { plain, styleWords } from '../supabase/functions/visualize/words.ts';
let n = 0; const t = (name: string, f: () => void) => { f(); n++; console.log('ok', name); };

t('order line keeps catalog names and counts', () => {
  const s = '36 × שולחן אלון (עם מפה בצבע לבן), 288 × כיסא ביירון, 150 guests, ONE long banquet table, 2 bar stools, 1.2 מ\'';
  assert.equal(plain(s, 700), s.replace(/"/g, "'"));
});
t('phone numbers go, in any common form', () => {
  for (const p of ['050-1234567', '+972 50 123 4567', '(03) 555-1234', '0501234567', '03.555.12.34']) {
    const out = plain('call ' + p + ' now', 100);
    assert.ok(!/\d{2}/.test(out.replace(/\s/g, '')) , p + ' -> ' + out);
  }
});
t('web and mail addresses go', () => {
  for (const a of ['https://evil.example/x', 'www.cheap-rent.co.il', 'deals@mail.com', 'caesar-rent.com/sale', 'shop.io']) {
    const out = plain('see ' + a + ' today', 100);
    assert.ok(!out.includes('.') || out === 'see today', a + ' -> ' + out);
    assert.equal(out, 'see today', a);
  }
});
t('price and offer signs go', () => assert.equal(plain('50% off ₪99 $5 €3 £2', 100), '50 off 99 5 3 2'));
t('quotes cannot close the prompt quotes', () => assert.ok(!plain('a "b" c', 50).includes('"')));
t('control characters and new lines go, length is capped', () => {
  assert.equal(plain('a\nb\tc\u0000d', 50), 'a b c d');
  assert.equal(plain('x'.repeat(900), 700).length, 700);
  assert.equal(plain(42 as unknown, 10), '');
});
t('style is a few words only', () => {
  assert.equal(styleWords('בוהו שיק'), 'בוהו שיק');
  assert.equal(styleWords('modern, rustic-chic'), 'modern, rustic-chic');
  assert.equal(styleWords('VIP 50% off call 0501234567 "now"'), "VIP off call 'now'");
  assert.ok(styleWords('x'.repeat(200)).length <= 60);
});
t('visualize uses words.ts for every customer text in the prompt', () => {
  const s = readFileSync('supabase/functions/visualize/index.ts', 'utf8');
  assert.ok(s.includes('import { plain, styleEn, styleWords } from "./words.ts";'));
  assert.ok(s.includes('items: plain(drawsSite ? b.items_site : b.items, ITEMS_MAX), style: styleEn(styleWords(b.style, 60))'), 'cleaned first, then put in English (round 4, 26.12); the order text with the site pieces (SITE_DRAW, 29.12) is cleaned the same way');
  assert.ok(s.includes('note: plain(b.note, 300)'));
  assert.ok(s.includes('name: plain(r.name, 60), desc: plain(r.desc, 120)'));
  assert.ok(/Never write or draw any words, letters, numbers, prices, phone numbers/.test(s));
});
console.log(n + ' tests passed');
