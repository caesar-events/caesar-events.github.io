// Folder viz/: viz.js builds the picture request and the room layout, seatplan.js draws the seating diagram, model-viewer.min.js and models/ show the 3D tables. Loaded by index.html.
// A simple seating diagram drawn from the quantity engine's list (contract.md): the dining tables with the number
// of guests at each, the buffets, the bars, the reception table and the lounge corner. No AI and no quota: it is
// pure drawing, so it is always there, also when the event picture fails or the day's pictures have run out.
// It is a sketch for planning, not to scale. Pure, no DOM: returns an SVG string. index.html shows it on the spec
// page and turns it into a PNG that goes with the spec to the rep.
(function (root) {
  'use strict';
  const V = root.CaesarViz || (typeof require === 'function' ? require('./viz.js') : null);
  // Caesar's look (ui/ui.css): gold accent, sand, ink. Kept here as plain colors because the SVG also travels as a file.
  // table edges and bars in the deep gold of ui/ui.css (--c-gold-deep): black bars read as holes in the floor
  const C = { paper: '#FFFFFF', table: '#F3ECE2', tableLine: '#7E6039', chair: '#B18E66', ink: '#1F1F1F', mute: '#6B6863',
    line: '#E6E2DB', sand: '#DED7C7', sandLine: '#A8A094', bar: '#7E6039', lounge: '#E0C39C' };
  const FONT = 'Heebo, Rubik, Arial, sans-serif';
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const r1 = (n) => Math.round(n * 10) / 10;
  const seatsAt = V ? V.seatsAt : (seated, tables, max) => Array.from({ length: tables }, (_, t) => Math.min(max || 1e9, Math.floor(seated / tables) + (t < seated % tables ? 1 : 0)));

  const CH = 7;          // chair radius
  const STEP = 20;       // chair spacing along a table side
  // how the chairs stand at one long table (the same rule as the picture, viz.js around()):
  // up to 8 on the two long sides only; above 8, one at each end (one end only for 9) and the rest on the sides
  function sides(n) {
    const ends = n > 8 ? Math.min(2, n - 8) : 0, rest = n - ends;
    return { top: Math.ceil(rest / 2), bottom: Math.floor(rest / 2), ends };
  }

  // out: CaesarEngine.compute() output. o: { layout: 'rows'|'long'|'bar', round (bool), guests, nameOf(line) -> string }
  function build(out, o) {
    o = o || {};
    const lines = (out && out.lines || []).filter((l) => l.qty > 0);
    const tableL = lines.find((l) => /^per_table\./.test(l.rule || '')), chairL = lines.find((l) => l.rule === 'spare_pct');
    const bar = o.layout === 'bar' || !tableL;
    const seated = !bar && chairL ? Math.min(out.seated || chairL.qty, chairL.qty) : 0;
    const tables = !bar ? tableL.qty : 0;
    const at = tables ? seatsAt(seated, tables, out.per_table || 0) : [];
    const pick = (f) => lines.filter(f);
    const buffets = pick((l) => l.group === 'buffet').reduce((s, l) => s + l.qty, 0);
    // drinks bars and high bar tables are told apart by the product, not by the rule that added them: a Milano bar table
    // the style picked comes with rule "want", and it is still a bar table, never a drinks bar (the spec lists them apart)
    const isDrinksBar = (l) => /^bar(-|$)/.test(l.id);
    const isBarTable = (l) => l.id === 'hibar' || /^bartable-/.test(l.id) || l.rule === 'bar_table';
    const bars = pick(isDrinksBar).reduce((s, l) => s + l.qty, 0);
    const hibar = pick(isBarTable).reduce((s, l) => s + l.qty, 0);
    const reception = pick((l) => l.id === 'reception').reduce((s, l) => s + l.qty, 0);
    const lounge = pick((l) => l.group === 'lounge').reduce((s, l) => s + l.qty, 0);
    const drawn = new Set([tableL, chairL].filter(Boolean).map((l) => l.id));
    // a line by name with its count in front, as on the event screen: "6 × פח עץ", and the name alone for one (UX round 22)
    const named = (l) => { const nm = o.nameOf ? o.nameOf(l) : l.name || l.id; return l.qty > 1 ? `${l.qty} × ${nm}` : nm; };
    // what the diagram does not draw but the picture shows: named under it, so nothing on the list is hidden
    const rest = lines.filter((l) => l.pictured && !drawn.has(l.id) && l.group !== 'buffet' && l.group !== 'bar' && l.group !== 'lounge' && l.id !== 'reception')
      .map(named);
    // at a seated event the bar tables are not drawn: they are counted in the bars' label, or named here when there is no bar
    if (!bar && hibar && !bars) rest.push(...pick(isBarTable).map(named));
    return { bar, seated, tables, at, buffets, bars, hibar, reception, lounge, rest, long: !bar && o.layout === 'long' && !o.round /* round tables are never joined: regular rows, as in viz.js */, round: !!o.round, guests: o.guests || (out && out.guests) || 0, alt: out ? out.alt || 0 : 0 };
  }

  // one long table with its chairs; x,y top left of the table top
  function rectTable(x, y, n, parts, label) {
    const s = sides(n), w = Math.max(96, Math.max(s.top, 1) * STEP + 16), h = 42;
    parts.push(`<rect class="t" x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${C.table}" stroke="${C.tableLine}" stroke-width="2"/>`);
    const row = (k, cy) => { for (let i = 0; i < k; i++) parts.push(`<circle class="c" cx="${r1(x + w * (i + 1) / (k + 1))}" cy="${cy}" r="${CH}" fill="${C.chair}"/>`); };
    row(s.top, y - CH - 4); row(s.bottom, y + h + CH + 4);
    if (s.ends >= 1) parts.push(`<circle class="c" cx="${x + w + CH + 4}" cy="${y + h / 2}" r="${CH}" fill="${C.chair}"/>`);
    if (s.ends >= 2) parts.push(`<circle class="c" cx="${x - CH - 4}" cy="${y + h / 2}" r="${CH}" fill="${C.chair}"/>`);
    parts.push(`<text x="${x + w / 2}" y="${y + h / 2 + 6}" text-anchor="middle" font-size="17" font-weight="700" fill="${C.ink}">${esc(label)}</text>`);
    return { w: w + 2 * (CH + 4), h: h + 2 * (CH * 2 + 4) };
  }
  function roundTable(cx, cy, n, R, parts, label) {
    parts.push(`<circle class="t" cx="${cx}" cy="${cy}" r="${R}" fill="${C.table}" stroke="${C.tableLine}" stroke-width="2"/>`);
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + 2 * Math.PI * i / n;
      parts.push(`<circle class="c" cx="${r1(cx + (R + CH + 4) * Math.cos(a))}" cy="${r1(cy + (R + CH + 4) * Math.sin(a))}" r="${CH}" fill="${C.chair}"/>`);
    }
    parts.push(`<text x="${cx}" y="${cy + 6}" text-anchor="middle" font-size="17" font-weight="700" fill="${C.ink}">${esc(label)}</text>`);
  }
  // Hebrew label, right aligned at x
  // (anchor "end": left aligned at x instead)
  // dir 'ltr' (an English or Russian customer): the same place on the drawing, the text ending where the Hebrew starts
  const heb = (x, y, t, size, color, weight, anchor, dir) => `<text x="${x}" y="${y}" direction="${dir === 'ltr' ? 'ltr' : 'rtl'}" text-anchor="${dir === 'ltr' ? ({ start: 'end', end: 'start' })[anchor || 'start'] : anchor || 'start'}" font-size="${size}" fill="${color}"${weight ? ` font-weight="${weight}"` : ''}>${esc(t)}</text>`;
  // the label over the bars, with the same counts as the spec: "2 ברים, שולחן בר אחד" (bar tables only at a seated event,
  // where they are not drawn; at a standing event they are the floor itself)
  // t: the customer's language (o.t in svg); each count is translated on its own
  const barsLabel = (p, t = (x) => x) => [t(p.bars === 1 ? 'בר אחד' : `${p.bars} ברים`), !p.bar && p.hibar ? t(p.hibar === 1 ? 'שולחן בר אחד' : `${p.hibar} שולחנות בר`) : ''].filter(Boolean).join(', ');

  // Splits text at sep (falling back to spaces, then to a hard cut, for a piece longer than a line) into lines of at most
  // `per` characters. The fewest lines a greedy fill needs are kept, but the line length is the shortest that still fits
  // in that many lines, so the lines come out even and the last one is never a lone word when it can be avoided.
  function wrap(text, per, sep) {
    const pieces = [];
    for (const piece of String(text).split(sep)) {
      if (piece.length <= per) { pieces.push(piece); continue; }
      let rest = piece;
      while (rest.length > per) { let cut = rest.lastIndexOf(' ', per); if (cut <= 0) cut = per; pieces.push(rest.slice(0, cut).trim()); rest = rest.slice(cut).trim(); }
      if (rest) pieces.push(rest);
    }
    const toks = pieces.map((t) => t.trim()).filter(Boolean);
    const fill = (max) => {
      const out = [];
      for (const t of toks) { const last = out[out.length - 1]; if (last != null && last.length + sep.length + t.length <= max) out[out.length - 1] = last + sep + t; else out.push(t); }
      return out;
    };
    const greedy = fill(per);
    if (greedy.length <= 1) return greedy;
    const total = toks.join(sep).length;
    for (let max = Math.ceil(total / greedy.length); max < per; max++) { const even = fill(max); if (even.length <= greedy.length) return even; }
    return greedy;
  }

  // Returns { svg, width, height, plan }. The numbers on the tables are the guests who sit there.
  // o.t translates each line into the customer's language (index.html passes tu; the PNG for the rep is drawn in Hebrew,
  // without it) and o.dir is that language's direction. Product names stay as nameOf gives them.
  function svg(out, o) {
    const p = build(out, o), parts = [], PAD = 24, GAP = 34;
    // o.lang ('he'|'en'|'ru'|'ar') also sets the direction when o.dir is not given, and names the language of the words
    const t = o && typeof o.t === 'function' ? (x) => o.t(x) || x : (x) => x;
    const dir = o && (o.dir === 'ltr' || (!o.dir && (o.lang === 'en' || o.lang === 'ru'))) ? 'ltr' : 'rtl', L2R = dir === 'ltr';
    const say = (x, y, words, size, color, weight, anchor) => heb(x, y, t(words), size, color, weight, anchor, dir);
    // a Hebrew product name inside a left-to-right line keeps its own direction, so "30 ×" never jumps to its other side
    const iso = (x) => (L2R && /[\u0590-\u05FF]/.test(x) ? '\u2068' + x + '\u2069' : x);
    // the dining floor
    let floorW = 0, floorH = 0;
    const floor = [];
    if (!p.bar && p.long) {
      // the tables joined end to end into long tables of up to 6 (as even as possible), chairs on the two long sides only
      const lineCount = Math.ceil(p.tables / 6), per = Math.ceil(p.tables / lineCount);
      let y = 0;
      for (let li = 0; li < lineCount; li++) {
        const seg = p.at.slice(li * per, li * per + per), n = seg.reduce((a, b) => a + b, 0), k = seg.length;
        const top = Math.ceil(n / 2), bottom = n - top, w = Math.max(k * 96, top * STEP + 16), h = 42, ty = y + CH * 2 + 4;
        floor.push(`<rect class="t" x="0" y="${ty}" width="${w}" height="${h}" rx="6" fill="${C.table}" stroke="${C.tableLine}" stroke-width="2"/>`);
        for (let j = 1; j < k; j++) floor.push(`<line x1="${r1(w * j / k)}" y1="${ty + 4}" x2="${r1(w * j / k)}" y2="${ty + h - 4}" stroke="${C.tableLine}" stroke-width="1" stroke-dasharray="3 3"/>`);
        for (let i = 0; i < top; i++) floor.push(`<circle class="c" cx="${r1(w * (i + 1) / (top + 1))}" cy="${ty - CH - 4}" r="${CH}" fill="${C.chair}"/>`);
        for (let i = 0; i < bottom; i++) floor.push(`<circle class="c" cx="${r1(w * (i + 1) / (bottom + 1))}" cy="${ty + h + CH + 4}" r="${CH}" fill="${C.chair}"/>`);
        floor.push(`<text x="${w / 2}" y="${ty + h / 2 + 6}" text-anchor="middle" font-size="17" font-weight="700" fill="${C.ink}">${n}</text>`);
        floorW = Math.max(floorW, w); y += h + 2 * (CH * 2 + 4) + GAP; floorH = y - GAP;
      }
    } else if (!p.bar) {
      const cols = Math.max(1, Math.min(p.tables, Math.ceil(Math.sqrt(p.tables * 1.2)), 4)), maxN = Math.max(...p.at); // at most 4 across, so it reads on a phone
      if (p.round) {
        const R = Math.max(26, Math.ceil(maxN * (CH * 2 + 5) / (2 * Math.PI)) - CH), cell = 2 * (R + CH * 2 + 4) + GAP;
        p.at.forEach((n, i) => roundTable((i % cols) * cell + cell / 2 - GAP / 2, Math.floor(i / cols) * cell + cell / 2 - GAP / 2, n, R, floor, n));
        floorW = cols * cell - GAP; floorH = Math.ceil(p.tables / cols) * cell - GAP;
      } else {
        const s = sides(maxN), cw = Math.max(96, Math.max(s.top, 1) * STEP + 16) + 2 * (CH + 4) + GAP, chh = 42 + 2 * (CH * 2 + 4) + GAP;
        p.at.forEach((n, i) => {
          const sw = Math.max(96, Math.max(sides(n).top, 1) * STEP + 16), full = Math.max(96, Math.max(s.top, 1) * STEP + 16);
          rectTable((i % cols) * cw + CH + 4 + (full - sw) / 2, Math.floor(i / cols) * chh + CH * 2 + 4, n, floor, n);
        });
        floorW = cols * cw - GAP; floorH = Math.ceil(p.tables / cols) * chh - GAP;
      }
    } else if (p.hibar) {
      // a standing event: the high bar tables with their two stools
      const cols = Math.max(1, Math.min(p.hibar, Math.ceil(Math.sqrt(p.hibar * 1.2)), 6)), cell = 70;
      for (let i = 0; i < p.hibar; i++) {
        const cx = (i % cols) * cell + 28, cy = Math.floor(i / cols) * cell + 28;
        floor.push(`<circle class="t" cx="${cx}" cy="${cy}" r="16" fill="${C.table}" stroke="${C.tableLine}" stroke-width="2"/>`);
        floor.push(`<circle class="c" cx="${cx - 24}" cy="${cy}" r="${CH - 1}" fill="${C.chair}"/><circle class="c" cx="${cx + 24}" cy="${cy}" r="${CH - 1}" fill="${C.chair}"/>`);
      }
      floorW = cols * cell - 14; floorH = Math.ceil(p.hibar / cols) * cell - 14;
    }

    // the buffets in a row above the floor, the bars down one side, the reception table and the lounge at the entrance
    const bufW = 64, bufH = 24, barW = 24, barH = 64;
    const bufCols = p.buffets ? Math.min(p.buffets, Math.max(1, Math.floor((Math.max(floorW, 300) + 10) / (bufW + 10)))) : 0;
    const bufRows = p.buffets ? Math.ceil(p.buffets / bufCols) : 0;
    const barRows = p.bars ? Math.min(p.bars, Math.max(1, Math.floor((Math.max(floorH, 140) + 10) / (barH + 10)))) : 0;
    const barCols = p.bars ? Math.ceil(p.bars / barRows) : 0;
    const sideW = p.bars ? barCols * (barW + 10) + 16 : 0;
    const innerW = Math.max(floorW, bufCols * (bufW + 10) - 10, 300) + sideW;
    const W = Math.max(innerW + 2 * PAD, 360);
    // the title block reads from where its language starts: the right edge in Hebrew and Arabic, the left edge in English and Russian
    const colX = L2R ? PAD : W - PAD, colA = L2R ? 'end' : 'start'; // heb() turns 'end' into 'start' for left-to-right text
    let y = PAD;
    // text that may be longer than the drawing is wide goes on as many lines as it needs (at most 4), cut between words
    // wrapped onto up to 4 lines of even length, so no line ends up holding a single word on its own
    const para = (words, size, color, weight, sep) => {
      const per = Math.max(24, Math.floor((W - 2 * PAD) / (size * 0.58)));
      for (const line of wrap(words, per, sep).slice(0, 4)) { parts.push(heb(colX, y + size, line, size, color, weight, colA, dir)); y += Math.round(size * 1.5); }
    };
    // title: guests, tables, seats
    const facts = (p.bar ? [`${p.guests} אורחים`, 'אירוע קליל, בלי שולחנות אוכל'] : [`${p.guests} אורחים`, `${p.tables} שולחנות`, `${p.seated} מקומות ישיבה`]).map(t).join(' · ');
    const head = t('תרשים הושבה') + ' · ' + facts;
    // Caesar's name in the corner, so the PNG that travels to the rep says whose plan it is
    // (in the corner the title does not start from: the left in Hebrew and Arabic, the right in English and Russian)
    parts.push(`<text x="${L2R ? W - PAD : PAD}" y="${y + 15}" font-size="12" font-weight="700" letter-spacing="3" fill="${C.tableLine}" direction="ltr" text-anchor="${L2R ? 'end' : 'start'}">CAESAR</text>`);
    parts.push(say(colX, y + 18, 'תרשים הושבה', 18, C.ink, 700, colA)); y += 26;
    para(facts, 15, C.ink, 600, ' · ');
    // the note on table numbers only where a table carries one
    // each sentence on a line of its own, so the second never breaks with its last words alone on a line
    para(t('סקיצה לתכנון, לא בקנה מידה.'), 13, C.mute, '', ' ');
    if (p.tables && !p.bar) para(t('המספר על כל שולחן הוא כמה יושבים בו.'), 13, C.mute, '', ' ');
    y += 10;
    if (p.buffets) {
      const label = p.buffets === 1 ? 'מזנון אחד' : `${p.buffets} מזנונים`;
      parts.push(say(W - PAD, y + 13, label, 13, C.mute, 600)); y += 20;
      for (let i = 0; i < p.buffets; i++) {
        const cx = W - PAD - (i % bufCols) * (bufW + 10) - bufW, cy = y + Math.floor(i / bufCols) * (bufH + 10);
        parts.push(`<rect class="b" x="${cx}" y="${cy}" width="${bufW}" height="${bufH}" rx="4" fill="${C.sand}" stroke="${C.sandLine}" stroke-width="1.5"/>`);
      }
      y += bufRows * (bufH + 10) + 14;
    }
    if (p.bars) y += 20; // room for the bars' label above them
    const floorY = y, floorX = W - PAD - floorW; // the floor stands at the right, the bars down the left side (Hebrew reads from the right)
    if (floor.length) parts.push(`<g transform="translate(${r1(floorX)},${floorY})">${floor.join('')}</g>`);
    if (p.bars) {
      parts.push(heb(PAD, floorY - 6, barsLabel(p, t), 13, C.mute, 600, 'end', dir));
      for (let i = 0; i < p.bars; i++) {
        const bx = PAD + Math.floor(i / barRows) * (barW + 10), by = floorY + 6 + (i % barRows) * (barH + 10);
        parts.push(`<rect class="r" x="${bx}" y="${by}" width="${barW}" height="${barH}" rx="4" fill="${C.bar}"/>`);
      }
    }
    y = floorY + Math.max(floorH, p.bars ? barRows * (barH + 10) + 6 : 0) + 22;
    // the entrance along the bottom: the reception table and the lounge corner
    if (p.reception || p.lounge) {
      parts.push(`<line x1="${PAD}" y1="${y}" x2="${W - PAD}" y2="${y}" stroke="${C.line}" stroke-width="2"/>`); y += 14;
      // one row each, so the labels never run into each other on a narrow phone
      if (p.reception) {
        // the swatch first, then its words: from the right in Hebrew and Arabic, from the left in English and Russian
        const x = L2R ? PAD : W - PAD - 90;
        parts.push(`<rect class="e" x="${x}" y="${y}" width="90" height="22" rx="4" fill="${C.table}" stroke="${C.tableLine}" stroke-width="1.5"/>`);
        parts.push(say(L2R ? x + 100 : x - 10, y + 16, 'עמדת קבלה, ליד הכניסה', 13, C.ink, 600, colA)); y += 32;
      }
      if (p.lounge) {
        const lx = W - PAD;
        if (L2R) parts.push(`<rect class="l" x="${PAD}" y="${y}" width="44" height="22" rx="6" fill="${C.lounge}"/><rect class="l" x="${PAD + 50}" y="${y}" width="40" height="22" rx="6" fill="${C.lounge}"/>`);
        else parts.push(`<rect class="l" x="${lx - 90}" y="${y}" width="40" height="22" rx="6" fill="${C.lounge}"/><rect class="l" x="${lx - 44}" y="${y}" width="44" height="22" rx="6" fill="${C.lounge}"/>`);
        parts.push(say(L2R ? PAD + 100 : lx - 100, y + 16, 'פינת ישיבה', 13, C.ink, 600, colA)); y += 32;
      }
      y += 2;
    }
    if (p.alt && !p.bar) para(t(p.alt === 1 ? 'עוד אורח אחד בפינות הישיבה ובעמידה' : `עוד ${p.alt} אורחים בפינות הישיבה ובעמידה`), 13, C.mute, '', ' ');
    // the rest of what the picture shows, by name, so the diagram never hides a line of the list
    if (p.rest.length) para(t('וגם:') + ' ' + p.rest.map(iso).join(' · '), 13, C.mute, '', ' · ');
    const H = Math.ceil(y + PAD - 6), Wc = Math.ceil(W);
    const doc = `<svg xmlns="http://www.w3.org/2000/svg" width="${Wc}" height="${H}" viewBox="0 0 ${Wc} ${H}" font-family="${FONT}" style="max-width:${Math.round(Wc * 1.15)}px;margin-inline:auto" role="img"${o && o.lang && o.lang !== 'he' && /^(en|ru|ar)$/.test(o.lang) ? ` lang="${o.lang}"` : ''} aria-label="${esc(head)}">` +
      `<rect width="${Wc}" height="${H}" rx="16" fill="${C.paper}"/>${parts.join('')}</svg>`;
    p.lines = p.long ? Math.ceil(p.tables / 6) : 0;
    return { svg: doc, width: Wc, height: H, plan: p };
  }

  // how much the phone enlarges the drawing when it makes the PNG for the rep: sharp (up to 2x), at most 1200 wide and
  // 3800 tall, so it always passes the server's size check (200-2400 x 100-4000)
  const pngScale = (w, h) => Math.min(2, 1200 / w, 3800 / h);
  // a crowded drawing of a big event can come out too heavy as a PNG; the phone then tries smaller, in these steps,
  // while it stays readable and inside the server's size check
  const pngScales = (w, h) => [1, 0.7, 0.5, 0.35].map((f) => pngScale(w, h) * f).filter((k) => w * k >= 200 && h * k >= 100);
  const api = { svg, build, sides, wrap, pngScale, pngScales, barsLabel };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CaesarSeatPlan = api;
})(typeof window !== 'undefined' ? window : globalThis);
