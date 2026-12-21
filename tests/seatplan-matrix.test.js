// Every event type x seating style x layout x table kind, from 10 to 500 guests: the seating diagram must stay readable.
// Nothing runs off the drawing, no text sits on other text or on a table, chair, buffet or bar, tables and chairs
// don't overlap, and the picture the phone makes from it (planPng in index.html) passes the server's size check.
// Run: node tests/seatplan-matrix.test.js   (no dependencies)
const assert = require('assert'), path = require('path');
const E = require(path.join(__dirname, '..', 'engine', 'engine.js'));
const S = require(path.join(__dirname, '..', 'viz', 'seatplan.js'));
const R = require(path.join(__dirname, '..', 'engine', 'rules.json'));
E.use(R, require(path.join(__dirname, '..', 'engine', 'catalog.json')));

const attrs = (tag) => { const a = {}; for (const m of tag.matchAll(/([\w-]+)="([^"]*)"/g)) a[m[1]] = m[2]; return a; };
// Hebrew and digits in the app's sans font average a bit over half the font size per character
const textW = (t, size, bold) => t.length * size * (bold ? 0.6 : 0.56);
const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

// The drawing as boxes: shapes keep their kind (t table, c chair, b buffet, r bar, e reception, l lounge)
function boxes(svg) {
  const out = []; let dx = 0, dy = 0; const stack = [];
  for (const m of svg.matchAll(/<(\/?)(g|rect|circle|text|line)\b([^>]*)>(?:([^<]*)<\/text>)?/g)) {
    const [, close, tag, rest, inner] = m, a = attrs(rest);
    if (tag === 'g') { if (close) [dx, dy] = stack.pop(); else { stack.push([dx, dy]); const t = /translate\(([-\d.]+),([-\d.]+)\)/.exec(a.transform || ''); if (t) { dx += +t[1]; dy += +t[2]; } } continue; }
    if (close) continue;
    if (tag === 'rect') { if (!a.class) continue; out.push({ k: a.class, x: +a.x + dx, y: +a.y + dy, w: +a.width, h: +a.height }); }
    else if (tag === 'circle') { const r = +a.r; out.push({ k: a.class, circle: true, cx: +a.cx + dx, cy: +a.cy + dy, r, x: +a.cx + dx - r, y: +a.cy + dy - r, w: 2 * r, h: 2 * r }); }
    else if (tag === 'text') { // Hebrew starts on the right; a left-to-right word (CAESAR) starts on the left
      const size = +a['font-size'], t = unesc(inner || ''), w = textW(t, size, !!a['font-weight']), x = +a.x + dx, y = +a.y + dy;
      out.push({ k: 'text', mid: a['text-anchor'] === 'middle', t, x: a['text-anchor'] === 'middle' ? x - w / 2 : (a.direction === 'ltr') === (a['text-anchor'] !== 'end') ? x : x - w /* rtl text: "start" is its right edge, "end" its left edge */, y: y - size * 0.8, w, h: size });
    }
  }
  return out;
}
const hit = (a, b, gap = 0) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
const circleHit = (c, b) => { // a circle against a box (or another circle), exactly
  if (b.circle) return Math.hypot(c.cx - b.cx, c.cy - b.cy) < c.r + b.r - 0.5;
  const nx = Math.max(b.x, Math.min(c.cx, b.x + b.w)), ny = Math.max(b.y, Math.min(c.cy, b.y + b.h));
  return Math.hypot(c.cx - nx, c.cy - ny) < c.r - 0.5;
};
const shapeHit = (a, b) => (a.circle ? circleHit(a, b) : b.circle ? circleHit(b, a) : hit(a, b));
const inside = (a, b) => a.x >= b.x - 1 && a.y >= b.y - 1 && a.x + a.w <= b.x + b.w + 1 && a.y + a.h <= b.y + b.h + 1;

function check(r, tag, fails) {
  const W = +/width="([\d.]+)"/.exec(r.svg)[1], H = +/height="([\d.]+)"/.exec(r.svg)[1];
  const bs = boxes(r.svg), texts = bs.filter((b) => b.k === 'text'), shapes = bs.filter((b) => b.k !== 'text');
  const bad = (what) => { if (fails.length < 40) fails.push(what + ' · ' + tag); };
  for (const b of bs) if (b.x < -1 || b.y < -1 || b.x + b.w > W + 1 || b.y + b.h > H + 1) { bad(`off the drawing: ${b.k} ${b.t || ''} at ${Math.round(b.x)},${Math.round(b.y)} in ${W}x${H}`); break; }
  for (const t of texts) {
    if (t.mid) { if (!shapes.some((s) => s.k === 't' && inside(t, s))) bad(`table number outside its table: ${t.t}`); continue; }
    for (const u of texts) if (u !== t && !u.mid && hit(t, u)) { bad(`text on text: "${t.t}" / "${u.t}"`); break; }
    for (const s of shapes) if (hit(t, s)) { bad(`text on a ${s.k}: "${t.t}"`); break; }
  }
  // furniture: no two tables, chairs, buffets or bars on top of each other (a table's own number is text, above)
  for (let i = 0; i < shapes.length; i++) for (let j = i + 1; j < shapes.length; j++) {
    const a = shapes[i], b = shapes[j];
    if (a.k === 'l' && b.k === 'l') continue; // the lounge corner is two cushions side by side on purpose
    if (hit(a, b) && shapeHit(a, b)) { bad(`${a.k} on ${b.k} at ${Math.round(a.x)},${Math.round(a.y)}`); i = shapes.length; break; }
  }
  // the phone turns it into a PNG at k = min(2, 1200/width, 3800/height); the server keeps 200-2400 x 100-4000
  const k = S.pngScale(W, H), pw = Math.round(W * k), ph = Math.round(H * k);
  if (pw < 200 || pw > 2400 || ph < 100 || ph > 4000) bad(`picture size ${pw}x${ph}`);
  for (const s2 of S.pngScales(W, H)) if (W * s2 < 200 || H * s2 < 100 || W * s2 > 2400 || H * s2 > 4000) bad(`smaller picture size ${W * s2}x${H * s2}`);
  if (S.pngScales(W, H).length < 3) bad(`too few smaller sizes to try: ${W}x${H}`);
  return { W, H, pw, ph };
}

// the checker itself must catch what it looks for
{
  const doc = (inner) => ({ svg: `<svg width="600" height="400">${inner}</svg>` });
  const ok = doc('<text x="580" y="30" direction="rtl" text-anchor="start" font-size="13">שורה אחת</text><text x="580" y="60" direction="rtl" text-anchor="start" font-size="13">שורה שתיים</text><rect class="t" x="100" y="100" width="80" height="40"/><text x="140" y="126" text-anchor="middle" font-size="17" font-weight="700">10</text><circle class="c" cx="120" cy="89" r="7"/>');
  const f0 = []; check(ok, 'self', f0); assert.deepStrictEqual(f0, []);
  for (const [inner, want] of [
    ['<text x="580" y="30" direction="rtl" text-anchor="start" font-size="13">עמדת קבלה, ליד הכניסה</text><text x="520" y="30" direction="rtl" text-anchor="start" font-size="13">פינת ישיבה</text>', 'text on text'],
    ['<rect class="r" x="20" y="20" width="30" height="60"/><text x="60" y="40" direction="rtl" text-anchor="start" font-size="13">ברים 2</text>', 'text on a r'],
    ['<text x="580" y="30" direction="rtl" text-anchor="start" font-size="18">' + 'מילה '.repeat(30) + '</text>', 'off the drawing'],
    ['<rect class="t" x="100" y="100" width="80" height="40"/><rect class="t" x="170" y="110" width="80" height="40"/>', 't on t'],
    ['<rect class="t" x="100" y="100" width="80" height="40"/><circle class="c" cx="120" cy="104" r="7"/>', 't on c'],
    ['<rect class="t" x="100" y="100" width="40" height="20"/><text x="120" y="116" text-anchor="middle" font-size="17">123456</text>', 'table number outside'],
  ]) { const f = []; check(doc(inner), 'self', f); assert.ok(f.some((x) => x.startsWith(want)), want + ': ' + f.join(' | ')); }
}

const kinds = Object.keys(R.kind_profile).concat(['']);
const seatings = ['full', 'mixed', 'standing', ''], layouts = ['rows', 'long', 'bar'];
const tables = ['tb-oak', 'tb-round', 'tb-x', 'tb-louis-120', 'tb-louis-160'];
const guests = [10, 12, 15, 20, 25, 30, 40, 50, 60, 75, 90, 100, 130, 160, 200, 250, 300, 400, 500];
const foods = ['buffet', 'served', 'light'];
let n = 0, maxH = 0, maxPng = 0; const fails = [];
for (const kind of kinds) for (const seating of seatings) for (const layout of layouts) for (const table of tables) for (const g of guests) {
  const food = foods[(n >> 1) % 3];
  const ev = { kind, seating, layout, food, season: n % 2 ? 'summer' : 'winter', setting: 'outdoor', time: 'evening' };
  const o = E.compute({ guests: g, event: ev, table, chair: 'ch-byron' });
  const r = S.svg(o, { guests: g, layout, round: /round|louis-1/.test(table) });
  const tag = JSON.stringify({ g, kind, seating, layout, table, food });
  assert.ok(r.svg.startsWith('<svg ') && r.svg.endsWith('</svg>') && !/NaN|undefined|Infinity/.test(r.svg), tag);
  const d = check(r, tag, fails); n++;
  maxH = Math.max(maxH, d.H); maxPng = Math.max(maxPng, d.pw * d.ph);
}
// the same rules in the customer's language (14.12): English and Russian run left to right and are longer than the Hebrew,
// Arabic runs right to left. Every third case, with the words chat/lang.js gives them and product names in Latin letters.
const vm = require('vm'), fs = require('fs');
const lc = vm.createContext({});
for (const f of ['words', 'questions', 'lang']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'chat', f + '.js'), 'utf8'), lc, { filename: f });
const TR = vm.runInContext('TR', lc), uiLine = vm.runInContext('uiLine', lc);
let nl = 0, i3 = 0;
for (const [L, li] of [['en', 0], ['ru', 1], ['ar', 2]]) for (const kind of kinds) for (const seating of seatings) for (const layout of layouts) for (const table of tables) for (const g of guests) {
  if (i3++ % 3) continue;
  const ev = { kind, seating, layout, food: foods[i3 % 3], season: 'summer', setting: 'outdoor', time: 'evening' };
  const o = E.compute({ guests: g, event: ev, table, chair: 'ch-byron' });
  const t = (x) => (TR[x] ? TR[x][li] : uiLine(x, L)) || x;
  const r = S.svg(o, { guests: g, layout, round: /round|louis-1/.test(table), t, dir: L === 'ar' ? 'rtl' : 'ltr', nameOf: (l) => 'Item ' + l.id });
  check(r, JSON.stringify({ L, g, kind, seating, layout, table }), fails); nl++;
}
if (fails.length) { console.error(fails.join('\n')); process.exit(1); }
console.log(`seating diagram matrix: ${n} cases clean, ${nl} more in English, Russian and Arabic (tallest ${maxH}px, largest picture ${(maxPng / 1e6).toFixed(1)} megapixels)`);
