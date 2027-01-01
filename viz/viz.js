// Folder viz/: viz.js builds the picture request and the room layout, seatplan.js draws the seating diagram, model-viewer.min.js and models/ show the 3D tables. Loaded by index.html.
// What the event picture shows, taken from the quantity engine's list (contract.md): every `pictured` line,
// dining tables with the guests who really sit at them, and the chairs at each table. Pure, no DOM.
// index.html turns the result into the request for the picture server (/visualize).
(function (root) {
  'use strict';
  const MAX_REFS = 12;     // the picture server takes at most 12 product photos
  const MAX_ITEMS = 690;   // and at most 700 characters of order text
  const MAX_ITEMS_SITE = 1500; // the order text with the customer's own site pieces (the server keeps 1600, visualize ITEMS_MAX)
  // (Noam 1.1: "ריהוט תדאג שהכל נכנס") every free photo slot goes to the customer's own site furniture, in the count chosen (up to
  // SITE_QTY); what gets no photo slot is still named in the order text by count and size, and the page names it under the picture.
  // SITE_MAX 6 for the first live runs (code's review 1.1: today's 546 came with far fewer photos, and 12 has not been measured);
  // the rest of the customer's site furniture is still named in the words. 12 (MAX_REFS) is the next step once the live log shows time to spare.
  const SITE_MAX = 6, SITE_QTY = 20;
  // Caesar's site groups that are furniture: drawn whole. In decor, custom work and service, only the pieces that stand on the floor
  // where the guests are (coordinator 1.1): not what goes on a table, hangs, is small, is a stage or a vehicle. Listed by id, reviewed one by one.
  const SITE_FURN = { lounge: 0, bar: 1, buffet: 2, tables: 3, comfort: 4, seating: 8 }, SITE_BY_ID = { custom: 5, decor: 6, service: 7 };
  // a single chair or stool from the site is drawn on its own, with its count, and never as one of the seats at the dining tables
  const LOOSE = ' - stands on its own, away from the dining tables; it is NOT one of the dining chairs and adds no seat at any table';
  const SITE_FLOOR = new Set(('6558 4807 3473 3265 1662 3447 3443 3033 3027 2982 2939 2923 677 1081 472 3423 3418 3402 3198 3059 3211 ' +
    '5527 5493 5489 5486 3475 3451 4838 4837 4836 4835 4834 4814 4704 4700 4689 4684 4679 4674 4669 4662 4656 4652 4463 4459 3056 ' +
    '4719 1566 3037 3034 3031 2976 2975 2974 2937 3248 1702 1740 4823 1745 1744').split(' ').map((n) => 'site-' + n));
  const siteRank = (l) => String(l.group) in SITE_FURN ? SITE_FURN[l.group] : String(l.group) in SITE_BY_ID && SITE_FLOOR.has(String(l.id)) ? SITE_BY_ID[l.group] : -1;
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
  // (1.1, Noam: all furniture in) pergolas, a gazebo and a chuppah stand where the guests are, so they are drawn; stages, set building and
  // structures stay out unless their id is on the reviewed floor list (SITE_FLOOR)
  const BUILT_WORDS = /ארון קודש|בימ[הת]|(?:^|\s)במ[הת](?![א-ת])|מבנה|תפאור|מחיצ[הת]|פרגוד|קונסטרוקצי/;
  const isChair = l => (l.group === 'seating' || l.group === 'chair') && /כי?סא/.test(String(l.name || '')) && !/(?:^|\s)בר(?![א-ת])/.test(String(l.name || ''));
  function offPicture(l, img, byId, looseOk) {
    // viz 29.12: a piece Caesar's staff took down in the back office, still in an open event, is never drawn and never named in the order text
    if (l.hidden === true || l.available === false) return 'not offered';
    if (l.group === 'kitchen') return 'kitchen';
    if (!byId && (l.group === 'custom' || BUILT_WORDS.test(String(l.name || '')))) return 'built'; // a standing bar front or counter on the reviewed list (1.1) is furniture, not building work // a pergola can sit in any group (פרגולה לשולחן is a table piece on the site)
    if (isChair(l) && !looseOk) return 'loose chair'; // the main list draws chairs only at the dining tables; the customer's own site chair goes on its own (1.1)
    if (/^(?:site-|c-[0-9a-f]{8}$)/.test(String(l.id)) && !img) return 'no photo'; // c-xxxxxxxx: a piece the staff added in the back office
    return '';
  }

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
    return Object.keys(m).sort((a, b) => b - a).map(n => `${n === '0' ? 'no chairs' : n === '1' ? '1 chair' : n + ' chairs'} at ${m[n]} table${m[n] > 1 ? 's' : ''}`).join(' and ');
  }
  // how the chairs stand around one table: long tables use both long sides and, above 8, the two ends
  // fewer: the smallest count at a table, when the tables do not all hold the same number
  function around(n, round, fewer) {
    if (round) return `${n} chairs evenly around each round table (${n} each)`;
    // exact numbers per side (night 28.12, Noam's 11 chairs drawn as about 10): an odd count says which side has one more
    const sides = (k) => { const a = Math.ceil(k / 2), b = k - a; const w = (x) => x === 1 ? '1 chair' : `${x} chairs`; return a === b ? `${w(a)} on each long side` : `${w(a)} on one long side and ${b} on the other`; };
    if (n <= 8) return `${sides(n)}, none at the ends`;
    const less = fewer && fewer < n ? (fewer <= 8 ? `; a table with ${fewer} chairs has them on its long sides only` : `; a table with ${fewer} chairs leaves one end empty`) : '';
    // the sum spelled out (night 28.12: "4 on each long side and 1 at each end" still came back as 8 a table)
    const a = Math.ceil((n - 2) / 2), b = n - 2 - a;
    return `${sides(n - 2)}${n % 2 ? ',' : ''} and 1 at each end (${a}+${b}+1+1=${n})${less}`;
  }

  // out: CaesarEngine.compute() output. o: { imgOf(line) -> string, descOf(line) -> string, layout, cloth (text),
  //   round (table is round), tableware (bool), guests }
  function plan(out, o) {
    o = o || {};
    const L = (out && out.lines || []).filter(l => l.pictured && l.qty > 0);
    const tableL = L.find(l => /^per_table\./.test(l.rule || '')), chairL = L.find(l => l.rule === 'spare_pct');
    // the tablecloth is the engine's cloth line (rule "cloth"); a textile piece from Caesar's site (a mat, cushions) is a piece of its own, not the tables' cloth
    // the site's own tablecloths (מפה/מפות...) dress the tables too
    const isCloth = l => l.rule === 'cloth' || (l.group === 'textile' && (!/^(?:site-|c-[0-9a-f]{8}$)/.test(String(l.id)) || /^מפ(?:ה|ות)(?![א-ת])/.test(String(l.name || ''))));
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
    const name = l => whiteName(String(l.name || (/^(?:site-|c-[0-9a-f]{8}$)/.test(String(l.id)) ? l.group || 'item' : l.id))).slice(0, 60);
    // the server keeps 120 characters of a description: cut at a word, never in the middle of one (round 4: "יפה ע" reached the model)
    const cut120 = (d) => { d = whiteName(noPrice(d)); if (d.length <= 120) return d; const c = d.slice(0, 121), i = Math.max(c.lastIndexOf(' '), c.lastIndexOf(';')); return c.slice(0, i > 60 ? i : 120).replace(/[;,\s]+$/, ''); };
    const ref = (l, qty, desc) => ({ id: l.id, name: name(l), qty, desc: cut120(desc), img: o.imgOf ? o.imgOf(l) : l.img, group: l.group });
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
      const r = ref(l, l.qty, o.descOf ? o.descOf(l) : ''), why = offPicture(l, r.img);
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
          : tables > 1 ? `Keep the ${tables} dining tables apart: ${tables} separate tables with a walkway between them, each with its own chairs, never pushed together into one long table. ` : '') +
        altLine(out.alt, L.some(l => l.group === 'lounge' || /^lounge_/.test(l.rule || '')), hb);
    } else {
      head = `${g} guests at a standing event: NO dining tables and NO dining chairs. `;
    }
    // small pieces ordered by the dozen (fans, heaters, bins, umbrellas) came back as a few (24 bins drawn as about 8, viz 26.12): say they all count
    const MANY = { fan: 'fans', heater: 'patio heaters', bin: 'bins', umb: 'umbrellas' };
    const many = L.filter(l => /^ratios\./.test(l.rule || '') && l.qty >= 4 && !p_left(l)).map(l => [l.qty, Object.keys(MANY).find(k => String(l.id).startsWith(k))]).filter(x => x[1]);
    const manyLine = many.length ? `Count the small pieces too: ${many.map(([n, k]) => `all ${n} ${MANY[k]}`).join(' and ')}, spread evenly along the edges and between the tables, never just a few. ` : '';
    // true size against the room: never shrink furniture to fit more in (Noam's living room, 26.12); the floor size is the photo check's reading
    const fl = Math.round(+o.floor || 0);
    const sizeLine = `True sizes${fl > 0 ? ` (floor about ${fl} m²)` : ''}: door 2 m, table 75 cm high; never shrink furniture; drop small pieces first. `;
    const pieces = refs.map(r => `${r.qty} × ${r.name}`);
    if (o.tableware) pieces.push(`full table setting for ${seated || g}`);
    let items = '';
    const text = (h, cp, cn) => h + 'Order: ' + refs.map((r, i) => `${r.qty}×${r.name.slice(0, i < MAX_REFS ? cp : cn)}`).concat(o.tableware ? [`table setting ×${seated || g}`] : []).join('; ');
    // the longest text that fits, in this order of what gives way: the count line first (it only repeats counts the order has), then
    // the names of the pieces with a photo go down to a few letters (the server names each photo in full on its own line, while the
    // pieces with no photo keep 16 so the last pieces and the table setting stay), and the size line last
    for (const h of [head + sizeLine + manyLine, head + sizeLine, head]) {
      items = h + 'Order: ' + pieces.join('; ');
      for (let cut = 40; items.length > MAX_ITEMS && cut >= 16; cut -= 6) items = text(h, cut, cut);
      if (items.length <= MAX_ITEMS) break;
      if (h === head + sizeLine + manyLine && manyLine) continue;
      for (let cut = 12; items.length > MAX_ITEMS && cut >= 4; cut -= 4) items = text(h, cut, 16);
      if (items.length <= MAX_ITEMS) break;
    }
    items = items.slice(0, MAX_ITEMS);
    // viz 29.12 (coordinator's decision): the pieces a customer added from Caesar's site, or that the staff added in the back office,
    // drawn from their own photo, only when the page asks (o.siteImgOf) and the server's switch is on (SITE_DRAW, off; the server
    // drops these and reads `items` as today when it is off, so the live request stays word for word the same). Only what a picture
    // can hold: furniture and visible pieces, the biggest first, at most SITE_MAX, only in photo slots the plan left free, and never
    // tables, chairs, cloths, tableware or kitchen pieces, so the dining tables and their chairs stay as they are.
    const siteRefs = [], siteLeft = [];
    if (o.siteImgOf) {
      const picked = (out && out.lines || []).filter(l => !l.pictured && l.qty > 0 && /^(?:site-\d{1,6}|c-[0-9a-f]{8})$/.test(String(l.id)));
      const can = picked.map((l, i) => ({ l, i, img: o.siteImgOf(l) || '' })).filter(x => {
        const bid = String(x.l.group) in SITE_BY_ID && SITE_FLOOR.has(String(x.l.id)), why = siteRank(x.l) < 0 ? 'not drawn' : offPicture(x.l, x.img, bid, true);
        if (why) siteLeft.push({ id: x.l.id, name: name(x.l), qty: x.l.qty, why, size: x.l.size || '', furn: siteRank(x.l) >= 0 }); return !why;
      }).sort((a, b) => siteRank(a.l) - siteRank(b.l) || a.i - b.i);
      const room = Math.max(0, Math.min(SITE_MAX, MAX_REFS - withPhoto.length));
      for (const x of can) {
        if (siteRefs.length >= room) { siteLeft.push({ id: x.l.id, name: name(x.l), qty: x.l.qty, why: 'no room', size: x.l.size || '', furn: true }); continue; }
        const d0 = o.descOf ? o.descOf(x.l) : (x.l.size || ''), loose = x.l.group === 'seating' || isChair(x.l);
        siteRefs.push({ ...ref(x.l, Math.min(x.l.qty, SITE_QTY), loose ? (d0 + LOOSE).slice(0, 118) : d0), img: x.img, extra: true, ...(loose ? { loose: true } : {}) });
      }
    }
    // the order text with them: today's text and one sentence after it; a piece that doesn't fit the text isn't drawn either
    let itemsSite = '';
    // furniture with no photo slot (or no photo): named by count and size, drawn from the words only (1.1); never promised as exact
    const told = siteLeft.filter((x) => x.furn && (x.why === 'no room' || x.why === 'no photo'));
    if (siteRefs.length || told.length) {
      const say = (rs) => rs.length ? ` Also from the customer's own list, each looking exactly like its catalog photo: ${rs.map(r => `${r.qty}×${r.name.slice(0, 40)}`).join('; ')}.` : '';
      const tell = (ts) => ts.length ? ` Also place, with no photo, as the words say: ${ts.map(x => `${Math.min(x.qty, SITE_QTY)}×${String(x.name).slice(0, 40)}${x.size ? ' (' + String(x.size).slice(0, 40) + ')' : ''}`).join('; ')}.` : '';
      while (told.length && (items + say(siteRefs) + tell(told)).length > MAX_ITEMS_SITE) told.pop();
      while (siteRefs.length && (items + say(siteRefs) + tell(told)).length > MAX_ITEMS_SITE) { const r = siteRefs.pop(); siteLeft.push({ id: r.id, name: r.name, qty: r.qty, why: 'no room', furn: true }); }
      for (const x of told) x.told = true;
      if (siteRefs.length || told.length) itemsSite = items + say(siteRefs) + tell(told);
    }
    return { dining, reception, tables, seated, per, at, refs: withPhoto, noPhoto, left, items, alt: out ? out.alt || 0 : 0, siteRefs, siteLeft, itemsSite };
  }

  const CLOTH_EN = { 'לבן': 'white', 'חול': 'sand beige', 'ירוק מרווה': 'sage green', 'כחול': 'blue', 'ורוד עתיק': 'dusty pink', 'שחור': 'black', white: 'white', sand: 'sand beige', sage: 'sage green', blue: 'blue', pink: 'dusty pink', black: 'black' };

  // The phone's short order text (index.html, VIZ_OLD path). Most important first, because a server may keep only the
  // first 690-700 characters (live visualize v31 does): the counts, the layout sentence (one long table, or one group of
  // separate tables) and the cloth always come first; the shape, the lounge corner and the rest after them (night 28.12).
  // o: { guests, tables, chairs, table (product id), layout ('' | 'long'), cloth (colour words or ''), clothFloor,
  //      sofa, arm, coffee (booleans), area ({ t, ch, k } or null) }
  function shortText(o) {
    // round tables cannot be joined end to end: with them the 'one long table' choice reads as separate tables (as plan() does)
    const t = Math.max(0, o.tables | 0), ch = Math.max(0, o.chairs | 0), round = /round/.test(o.table || ''), long = o.layout === 'long' && !round;
    // a count the customer set by hand (release 10) can take the tables or the chairs off: say so plainly, nothing per table
    if (!t || !ch) {
      const none = !t && !ch ? `${o.guests} guests. NO dining tables and NO dining chairs in this picture. `
        : !t ? `${o.guests} guests. NO dining tables in this picture; exactly ${ch} chair${ch > 1 ? 's' : ''}, set in neat rows facing the same way, starting a few metres in front of the camera. `
        : `${o.guests} guests. Exactly ${t} dining table${t > 1 ? 's' : ''} with NO chairs at ${t > 1 ? 'them' : 'it'}${t > 1 ? ', side by side' : ''}, starting a few metres in front of the camera. `;
      const cloth0 = t && o.cloth ? `Every dining table wears a ${o.cloth} tablecloth${o.clothFloor ? ' to the floor' : ''}. ` : '';
      const lounge0 = o.sofa || o.arm ? `The lounge corner: the sofa${o.arm ? ' with its armchairs' : ''}${o.coffee ? ' around the coffee table' : ''} as one group at its real size, its back to a wall, a hedge or the edge of the floor. ` : '';
      return none + cloth0 + lounge0 + 'The camera does not move. Do not draw more tables or chairs than that. ';
    }
    const at = seatsAt(ch, t);
    const seats = t ? perTableText(at) + '; ' + (long && !round ? 'all the chairs along the two long sides of the long table' : around(Math.max(...at), round, Math.min(...at))) : `at most ${ch} chairs`;
    const area = o.area ? `This picture shows ONE well-set area of a bigger event of ${o.area.t} dining tables and ${o.area.ch} chairs: exactly ${o.area.k} of its tables, each with its chairs, in clear view; the rest is outside the picture, never squeeze more in. ` : '';
    // one table reads as one table (28.12 sweep: 'count them: 1, never 0', 'set the dining tables as one group' for a single table)
    const counts = t === 1 ? `${o.guests} guests. Exactly ONE dining table, never two, and ${ch} chair${ch > 1 ? 's' : ''} in total: ${seats}. ` : `${o.guests} guests. Exactly ${t} dining tables (count them: ${t}, never ${t - 1} and never ${t + 1}) and ${ch} chair${ch > 1 ? 's' : ''} in total: ${seats}. `;
    const layout = long
      ? 'Arrangement chosen by the customer: join ALL the dining tables end to end into ONE long banquet table down the middle of the space (two parallel long tables only if one cannot fit), with the chairs along both long sides, starting a few metres in front of the camera. '
      : t === 1 ? 'Set the dining table centred on the free floor, starting a few metres in front of the camera, never pushed to one side. ' : `Set the dining tables as one group centred on the free floor, starting a few metres in front of the camera, never pushed to one side${t <= 3 ? ', side by side and each fully in view, none hidden behind another' : ''}${round ? '' : ', never joined into one long table'}. `; // release 18: four long tables came back joined as one (Noam, 30.12)
    const cloth = o.cloth ? `Every dining table wears a ${o.cloth} tablecloth${o.clothFloor ? ' to the floor' : ''}. ` : '';
    const shape = `Each dining table has ${round ? 'a ROUND top, never oval or rectangular' : /oval/.test(o.table || '') ? 'an OVAL top with rounded ends, never round or rectangular' : 'a long RECTANGULAR top, never round or oval'}. `;
    const lounge = o.sofa || o.arm ? `The lounge corner: the sofa${o.arm ? ' with its armchairs' : ''}${o.coffee ? ' around the coffee table' : ''} as one group beside the dining tables at the same distance from the camera as the nearest of them, at its real size (the sofa's seat as high as a dining chair's seat), its back to a wall, a hedge or the edge of the floor, its front facing the tables; never in front of them, never at the far back, never alone or sideways. ` : '';
    const last = long ? 'The camera does not move. Do not draw more chairs than that. ' : 'The camera does not move. Do not draw more tables or chairs than that and do not make the tables longer than their product photo. ';
    return area + counts + layout + cloth + shape + lounge + last;
  }

  const api = { SITE_MAX, SITE_QTY, SITE_FLOOR, plan, shortText, seatsAt, perTableText, around, whiteName, noPrice, MAX_REFS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CaesarViz = api;
})(typeof window !== 'undefined' ? window : globalThis);
