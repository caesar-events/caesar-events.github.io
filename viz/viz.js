// Folder viz/: viz.js builds the picture request and the room layout, seatplan.js draws the seating diagram, model-viewer.min.js and models/ show the 3D tables. Loaded by index.html.
// What the event picture shows, taken from the quantity engine's list (contract.md): every `pictured` line,
// dining tables with the guests who really sit at them, and the chairs at each table. Pure, no DOM.
// index.html turns the result into the request for the picture server (/visualize).
(function (root) {
  'use strict';
  const MAX_REFS = 12;     // the picture server takes at most 12 product photos
  const MAX_ITEMS = 690;   // and at most 700 characters of order text
  // Which pieces get a product photo first when there are more than 12: the big ones that shape the picture.
  const RANK = { table: 0, tables: 0, chair: 1, seating: 1, buffet: 2, bar: 3, lounge: 4, comfort: 5, service: 6, textile: 8, tableware: 9 };
  const SMALL = new Set(['bin', 'bin-plastic-black']); // tiny pieces go last within their group

  // Noam's rule (21.12): "במקום ציוד יווני תרשום תמיד ציוד לבן". Caesar's product names say "יווני" (שולחן עגול יווני,
  // בר משקאות יווני); the picture request reads "לבן" in the noun's form, the same words as the mails (api/deliver.ts whiteName).
  const WHITE = { 'יווני': 'לבן', 'יוונית': 'לבנה', 'יווניים': 'לבנים', 'יווניות': 'לבנות' };
  const whiteName = t => String(t == null ? '' : t).replace(/יווני(?:ת|ים|ות)?(?![א-ת])/g, m => WHITE[m]);
  // No prices in the picture request, ever (Noam 22.12): a description that carries a price loses it here.
  const noPrice = t => String(t || '').replace(/(?:₪\s*\d[\d,.]*|\d[\d,.]*\s*(?:₪|ש["״]ח|שקל(?:ים)?|NIS|ILS))/gi, ' ').replace(/[₪]/g, ' ').replace(/\s{2,}/g, ' ').trim();
  // Equipment from Caesar's site (engine/site-catalog.json, 22.12) that the event picture leaves out; the list and the spec keep it:
  // - kitchen: ovens, fridges, warmers and pots stand behind the scenes, not among the guests;
  // - custom, and structures in any group (pergola, chuppah frame, gazebo, ark, partition, stage, DJ booth): the picture
  //   never builds anything (visualize/index.ts: no stages, arches or tents, nothing built added), and a front is part of a bar;
  // - a second chair model: chairs stand only at the dining tables (coordinator 20.12), so loose chairs are not drawn;
  // - a site piece with no picture of its own yet: the picture copies each piece from its catalog photo and cannot guess one.
  const BUILT_WORDS = /פרגול|חופ[הת]|גזיבו|ארון קודש|בימ[הת]|(?:^|\s)במ[הת](?![א-ת])|מבנה|תפאור|מחיצ[הת]|פרגוד|קונסטרוקצי/;
  const isChair = l => (l.group === 'seating' || l.group === 'chair') && /כי?סא/.test(String(l.name || '')) && !/(?:^|\s)בר(?![א-ת])/.test(String(l.name || ''));
  function offPicture(l, img) {
    if (l.group === 'kitchen') return 'kitchen';
    if (l.group === 'custom' || BUILT_WORDS.test(String(l.name || ''))) return 'built'; // a pergola can sit in any group (פרגולה לשולחן is a table piece on the site)
    if (isChair(l)) return 'loose chair';
    if (/^site-/.test(String(l.id)) && !img) return 'no photo';
    return '';
  }

  // a piece's height in cm by its kind: the size file gives the top only
  const HEIGHT = { tables: 75, seating: 90, lounge: 80, buffet: 90, bar: 110, service: 105, comfort: 130 };
  const heightOf = (l) => {
    const id = String(l.id), r = String(l.rule || '');
    if (r === 'bar_table') return 105;
    if (/stool/.test(id) || /bar_table\.stools/.test(r)) return 75;
    if (/^coffee|^pouf|^side/.test(id)) return 40;
    if (/^heater/.test(id)) return 220;
    if (/^umb/.test(id)) return 250;
    if (/^bin/.test(id)) return 80;
    return HEIGHT[l.group] || 0;
  };
  // small pieces drawn: at most this many of each kind (fans, heaters, bins, umbrellas); the spec keeps the full count
  const FEW_MAX = 4, isFew = (l) => /^(fan|heater|bin|umb)/.test(String(l.id));

  // seated guests spread over the tables as evenly as possible, never more than the table takes
  function seatsAt(seated, tables, max) {
    if (!tables) return [];
    const base = Math.floor(seated / tables), extra = seated % tables;
    return Array.from({ length: tables }, (_, t) => Math.min(max || 1e9, base + (t < extra ? 1 : 0)));
  }
  // "9, 9, 9, 8" -> "9 at 3 tables and 8 at 1 table"
  function perTableText(arr) {
    const m = {};
    for (const n of arr) m[n] = (m[n] || 0) + 1;
    return Object.keys(m).sort((a, b) => b - a).map(n => `${n} chairs at ${m[n]} table${m[n] > 1 ? 's' : ''}`).join(' and ');
  }
  // how the chairs stand around one table: long tables use both long sides and, above 8, the two ends
  // fewer: the smallest count at a table, when the tables do not all hold the same number
  function around(n, round, fewer) {
    if (round) return `${n} chairs evenly around each round table`;
    if (n <= 8) return `chairs on both long sides, ${Math.ceil(n / 2)} per side at most, none at the ends`;
    const side = Math.ceil((n - 2) / 2);
    const less = fewer && fewer < n ? (fewer <= 8 ? `; a table with ${fewer} chairs has them on its long sides only` : `; a table with ${fewer} chairs leaves one end empty`) : '';
    return `${side} chairs on each long side and 1 at each end${less}`;
  }

  // out: CaesarEngine.compute() output. o: { imgOf(line) -> string, descOf(line) -> string, layout, cloth (text),
  //   round (table is round), tableware (bool), guests }
  function plan(out, o) {
    o = o || {};
    const L = (out && out.lines || []).filter(l => l.pictured && l.qty > 0);
    const tableL = L.find(l => /^per_table\./.test(l.rule || '')), chairL = L.find(l => l.rule === 'spare_pct');
    // the tablecloth is the engine's cloth line (rule "cloth"); a textile piece from Caesar's site (a mat, cushions) is a piece of its own, not the tables' cloth
    // the site's own tablecloths (מפה/מפות...) dress the tables too
    const isCloth = l => l.rule === 'cloth' || (l.group === 'textile' && (!/^site-/.test(String(l.id)) || /^מפ(?:ה|ות)(?![א-ת])/.test(String(l.name || ''))));
    const clothL = L.find(isCloth);
    const seated = tableL && chairL ? Math.min(out.seated || chairL.qty, chairL.qty) : 0;
    const tables = tableL ? tableL.qty : 0, per = out && out.per_table || 0;
    const at = seatsAt(seated, tables, per);
    const dining = !!(tableL && chairL && seated);
    // the table's shape in words: its photo under a cloth leaves it open (UX 25.12)
    const shape = !tableL ? '' : o.round || /עגול/.test(String(tableL.name || '')) ? 'round' : /אובל/.test(String(tableL.name || '')) ? 'oval' : '';
    const SHAPE = { round: 'a ROUND top, never oval or rectangular', oval: 'an OVAL top with rounded ends, never round or rectangular' }; // short: desc is cut at 120
    // most guests stand (the customer said so): the picture reads as a reception, the dining tables stand at the sides
    // round tables cannot be joined end to end: "one long table" with a round table is drawn as regular rows (seatplan.js does the same)
    const layout = o.layout === 'long' && o.round ? 'rows' : o.layout;
    // a reception layout only when most guests really stand: the engine seats 70% at a reception (seat_pct), and telling the drawing
    // "most stand, dining tables along an edge, the middle open" squeezed 3 tables and 26 chairs into one side of a 35 m² room,
    // small and overlapping, with the middle empty (Noam's living room, live, 26.12)
    const gAll = o.guests || (out && out.guests) || 0;
    const reception = dining && out.profile === 'reception' && (out.alt || 0) > 0 && layout !== 'long' && seated * 2 < gAll;

    // a line with no name (a site id the catalog doesn't know yet) is named by its group, never by its id
    const name = l => whiteName(String(l.name || (/^site-/.test(String(l.id)) ? l.group || 'item' : l.id))).slice(0, 60);
    // the server keeps 120 characters of a description: cut at a word, never in the middle of one (round 4: "יפה ע" reached the model)
    const cut120 = (d) => { d = whiteName(noPrice(d)); if (d.length <= 120) return d; const c = d.slice(0, 121), i = Math.max(c.lastIndexOf(' '), c.lastIndexOf(';')); return c.slice(0, i > 60 ? i : 120).replace(/[;,\s]+$/, ''); };
    // each piece's real size in words, so the model can scale it against the place and the other pieces (viz 26.12 23:47: a sofa
    // as long as two dining tables in front of the camera). Top from engine/floor-sizes.json (o.sizes), height by kind; nothing when unknown.
    const sizeOf = (l) => {
      const z = o.sizes && o.sizes[l.id], h = heightOf(l), m = (x) => (Math.round(x * 100) / 100).toString();
      if (!z || !(z.w > 0)) return h ? `about ${h} cm high` : '';
      const top = z.round ? `${m(z.w)} m across` : `${m(z.w)} × ${m(z.d)} m`;
      return `${z.from === 'rough' ? 'about ' : ''}${top}${h ? `, ${h} cm high` : ''}`;
    };
    const ref = (l, qty, desc) => ({ id: l.id, name: name(l), qty, desc: cut120(desc), img: o.imgOf ? o.imgOf(l) : l.img, group: l.group, size: sizeOf(l) });
    const refs = [];
    if (dining) {
      // a table that comes with its own floor-length cloth ("עם מפה", the round one) has no cloth line, so its sentence and colour come from here
      // (viz 26.12: a round table came back bare, and the customer's cloth colour reached it only through the photo)
      const ownCloth = !clothL && /עם מפה/.test(String(tableL.name || ''));
      // the colour in the model's own language: the page names it in Hebrew (index.html COLORS); round 4 found "a לבן tablecloth"
      const c0 = String(o.cloth || 'white').trim(), clothEn = CLOTH_EN[c0] || (/[\u0590-\u05ff]/.test(c0) ? 'white' : c0);
      refs.push(ref(tableL, tables, [SHAPE[shape], clothL ? `every table with a ${clothEn} tablecloth` : ownCloth ? `every table under a ${clothEn} floor-length tablecloth` : '', o.descOf && o.descOf(tableL)].filter(Boolean).join('; ')));
      refs.push(ref(chairL, seated, (o.descOf && o.descOf(chairL)) || ''));
    }
    const rest = L.filter(l => l !== tableL && l !== chairL && l !== clothL)
      .map((l, i) => ({ l, i, r: ((!dining || reception) && l.rule === 'bar_table' ? -1 : RANK[l.group] ?? 7) + (SMALL.has(l.id) ? .5 : 0) })) // standing event or reception: the bar tables lead
      .sort((a, b) => a.r - b.r || a.i - b.i).map(x => x.l);
    const left = []; // what the picture leaves out, and why (offPicture above)
    for (const l of rest) {
      const r = ref(l, isFew(l) ? Math.min(l.qty, FEW_MAX) : l.qty, o.descOf ? o.descOf(l) : ''), why = offPicture(l, r.img);
      if (why) left.push({ id: l.id, name: r.name, qty: l.qty, why }); else refs.push(r);
    }
    const withPhoto = refs.slice(0, MAX_REFS), noPhoto = refs.slice(MAX_REFS), p_left = l => left.some(x => x.id === l.id);

    // the order as one text, most important first, cut to what the server keeps
    const g = o.guests || (out && out.guests) || 0;
    let head;
    const hb = L.filter(l => l.rule === 'bar_table').reduce((a, l) => a + l.qty, 0);
    // the guests away from the dining tables, told only with the seating the order really has: a sentence that says
    // "lounge" when the spec has no lounge corner (31 at a company event, a bar mitzvah of 100) asks the drawing for sofas the rep never sees
    const altLine = (n, lounge, bars) => !(n > 0) || !(lounge || bars) ? ''
      : `The other ${n} guest${n === 1 ? ' uses' : 's use'} the ${lounge && bars ? 'lounge seating and high bar tables' : lounge ? 'lounge seating' : 'high bar tables'} listed. `;
    if (reception) {
      head = `${g} guests at a standing cocktail RECEPTION, not a seated dinner. ` +
        (hb ? `The ${hb} high bar tables with their stools are spread over the open floor nearest the camera, open standing space between them. ` : 'Open standing space on the floor nearest the camera. ') +
        `The ${tables} dining tables and ${seated} dining chairs (${perTableText(at)}; ${around(Math.max(...at), o.round, Math.min(...at))}) are for the guests who sit: apart from each other along the sides and back, never in the middle. `;
    } else if (dining) {
      head = `${g} guests. Exactly ${tables} ${shape ? shape + ' ' : ''}dining tables and ${seated} dining chairs in total: ${perTableText(at)}; ${layout === 'long' ? 'all the chairs along the two long sides of the long table' : around(Math.max(...at), o.round, Math.min(...at))}. ` +
        (layout === 'long' ? 'Join ALL the dining tables end to end into ONE long banquet table (two parallel lines only if one cannot fit), chairs along both long sides. '
          : tables > 1 ? `Keep the ${tables} dining tables apart, a walkway between them, never pushed together into one long table. ` : '') +
        altLine(out.alt, L.some(l => l.group === 'lounge' || /^lounge_/.test(l.rule || '')), hb);
    } else {
      head = `${g} guests at a standing event: NO dining tables and NO dining chairs. `;
    }
    // where each kind of piece stands, in the order a planner would set it up (viz 26.12 23:47: the lounge took the foreground and the
    // dining tables went to the back). The small pieces are a few, at the edges; they used to be counted one by one, which fought the size line.
    const has = (re) => refs.some((r) => re.test(String(r.group || '')) || re.test(String(r.id || '')));
    const lounge = has(/^lounge$/), service = has(/^(bar|buffet|service)$|^reception|^counter/), few = refs.some((r) => /^(fan|heater|bin|umb)/.test(String(r.id)));
    const placeLine = 'Placement: ' + [
      dining && !reception ? 'dining tables and chairs nearest the camera, lower half' : hb ? 'bar tables on the floor nearest the camera' : '',
      lounge ? 'lounge corner behind them or at one side, never in front' : '',
      service ? 'bars, buffets, reception along the edges' : '',
      few ? 'a few fans and bins at the edges' : '',
    ].filter(Boolean).join('; ') + '. ';
    // true size against the place and against each other: every product's real size comes with its photo (sizeOf)
    const fl = Math.round(+o.floor || 0);
    // the real size of each piece goes with its photo (the server's label) and the server's scale rule; the page only adds the floor it measured
    const sizeLine = fl > 0 ? `Free floor about ${fl} m²: real sizes, never bigger or smaller. ` : '';
    const pieces = refs.map(r => `${r.qty} × ${r.name}`);
    if (o.tableware) pieces.push(`full table setting for ${seated || g}`);
    let items = '';
    const text = (h, cp, cn) => h + 'Order: ' + refs.map((r, i) => `${r.qty}×${r.name.slice(0, i < MAX_REFS ? cp : cn)}`).concat(o.tableware ? [`table setting ×${seated || g}`] : []).join('; ');
    // the longest text that fits, in this order of what gives way: the size line first, then the placement line, while first
    // the names of the pieces with a photo go down to a few letters (the server names each photo in full on its own line, while the
    // pieces with no photo keep 16 so the last pieces and the table setting stay), and the size line last
    for (const h of [head + placeLine + sizeLine, head + placeLine, head]) {
      items = h + 'Order: ' + pieces.join('; ');
      for (let cut = 40; items.length > MAX_ITEMS && cut >= 16; cut -= 6) items = text(h, cut, cut);
      if (items.length <= MAX_ITEMS) break;
      for (let cut = 12; items.length > MAX_ITEMS && cut >= 4; cut -= 4) items = text(h, cut, 16);
      if (items.length <= MAX_ITEMS) break;
    }
    items = items.slice(0, MAX_ITEMS);
    return { dining, reception, tables, seated, per, at, refs: withPhoto, noPhoto, left, items, alt: out ? out.alt || 0 : 0 };
  }

  const CLOTH_EN = { 'לבן': 'white', 'חול': 'sand beige', 'ירוק מרווה': 'sage green', 'כחול': 'blue', 'ורוד עתיק': 'dusty pink', 'שחור': 'black', white: 'white', sand: 'sand beige', sage: 'sage green', blue: 'blue', pink: 'dusty pink', black: 'black' };
  const api = { plan, seatsAt, perTableText, around, whiteName, noPrice, MAX_REFS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CaesarViz = api;
})(typeof window !== 'undefined' ? window : globalThis);
