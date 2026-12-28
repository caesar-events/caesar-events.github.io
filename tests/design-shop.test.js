// Design 28.12, the list below the picture as a shop (Noam: "כמו וולט... מקסימום פשוט", and "לסיום הזמנה" on the finish button).
// Picked pieces as product cards, one sliding row per group to add from, one fixed bar to finish. No prices, four languages, 44 px targets.
const fs = require('fs'), path = require('path'), assert = require('assert');
const R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const html = R('index.html'), scr = R('ui/v2-screens.css'), dark = R('ui/dark.css'), lang = R('chat/lang.js');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const fn = (name) => { const i = html.indexOf('function ' + name + '('); assert.ok(i > 0, name + ' is there'); return html.slice(i, html.indexOf('\nfunction ', i + 9)); };
const body = fn('shopBody'), card = fn('shopCard'), rows = fn('shopRows'), bar = fn('shopBar'), lines = fn('shopLines'), item = fn('shopItem');

// 1. the screen: what we picked, then what to add, then the whole catalog; the bar finishes the order
ok(html.includes('${SHOP?shopBody():'), 'the list part is the shop');
ok(html.includes('if(SHOP)return shopBar();'), 'the bar is the shop\'s bar');
ok(body.indexOf("tu('מה בחרנו לכם')") < body.indexOf("tu('להוסיף עוד')") && body.indexOf("tu('להוסיף עוד')") < body.indexOf("tu('לכל הציוד של קיסר')"), 'picked, then add, then the catalog');
ok(bar.includes("tu('לסיום ההזמנה')") && bar.includes("go('checkout')"), 'the bar reads "לסיום ההזמנה" and goes to the order');
ok(bar.includes('shopLines().length'), 'the bar counts the cards above it');

// 2. no prices anywhere in the shop (Noam 22.12)
for (const [k, s] of Object.entries({ body, card, rows, bar, item })) ok(!/priceOf|priceTxt|₪|ITEM_PRICES/.test(s), k + ' shows no price');

// 3. a card: big picture, short name, the count; no reasons or badges on it (the sheet has them)
ok(card.includes('class="shp"') && card.includes('class="shn"'), 'picture and name');
ok(!/reason|spec-badge|twb/.test(card), 'no reason or badge on the card');
ok(card.includes('!l.parts') && card.includes('HANDQ()'), 'the steppers wait for the engine, and the place setting stays one card');
ok(card.includes("tu('פחות {x}')") && card.includes("tu('עוד {x}')") && card.includes("tu('ברשימה')"), 'the steppers are named for a screen reader in UX\'s words');
ok(body.includes("tu('לשנות')") && body.includes('ROOM_LINE()'), 'the guests line reads "לשנות", and the room line shows once above the cards');
ok(html.includes("tu('להסיר מהאירוע')") && html.includes('function shRemove(id)') && /spec-badge[^\n]*tu\(l\.optional\?'לאישורכם':'הוספנו'\)/.test(item), 'removing is a quiet link, and "הוספנו" or "לאישורכם" sits in the sheet');

// 4. plates, forks, glasses and napkins read as one place-setting card
ok(/gOf\(l\)==='tableware'/.test(lines) && lines.includes("{id:'dish',q:nSets(),group:'tableware',parts:tw"), 'tableware folds into one card');

// 5. add rows: eight pieces at most, picked first, the rest one tap away; the pieces the engine adds keep their own name and switch
ok(/const SH_ROW=8,/.test(html), 'eight to a row');
ok(rows.includes("openCat('${g}')"), 'the last tile opens that group in the catalog');
ok(rows.includes("ENG_X.includes(id)") && rows.includes('engToggle') && rows.includes('shNm(id)'), 'heaters, fans and bins come from the engine\'s catalog');
ok(rows.includes('role="img"'), 'the count bubble is read out with its piece');

// 6. one card edge, one photo tile, 44 px targets, the bar fixed at the bottom
ok(scr.includes('.shc{display:flex;flex-direction:column;background:var(--v2-surface);border:1px solid var(--v2-line)'), 'one clean card edge');
ok(/\.shc \.shp,\.shm \.shp\{[^}]*aspect-ratio:1\/1[^}]*background:#F3F1ED/.test(scr), 'every photo in the same square tile');
ok(dark.includes('.shc .shp,.shm .shp{background:#F3F1ED}'), 'the tile stays light in dark');
ok(/\.shm \.sha,\.shm \.shq\{[^}]*width:44px;height:44px/.test(scr), 'the plus is 44 px');

// 7. four languages for every new word
for (const w of ['מה בחרנו לכם', 'להוסיף עוד', 'לסיום ההזמנה', 'דגם אחר', 'עוד {x}', 'פחות {x}', 'ברשימה', 'להסיר מהרשימה', 'פריט', 'פריטים']) {
  const m = lang.match(new RegExp("'" + w + "':\\[('[^']*'),('[^']*'),('[^']*')\\]"));
  ok(m && m.slice(1).every((x) => x.length > 2), w + ' in English, Russian and Arabic');
}
console.log(`design-shop: ${n} checks passed`);
