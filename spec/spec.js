// Folder spec/: spec.js builds the spec page and its download, order-send.js sends the order to the rep through api. Loaded by index.html.
// The customer's spec: what is on the list, how much of it, and why.
// It reads the equipment list the quantity engine produces (contract.md v1; the app's old list until the engine
// is wired in) and adds nothing of its own:
// every line it shows came from that list. A line may already carry its reason and its origin
// ("picked" = the customer chose it, "auto" = the system added it). When it does not, a plain reason is
// worked out here from the guest count, so the page never shows a line without saying why.
// It also builds a printable copy for download (Save as PDF from the print sheet, or a file when printing is blocked).
(function () {
  'use strict';
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const KIND = (id) => (/^ch-/.test(id) ? 'chair' : /^tb-/.test(id) ? 'table' : id);

  // A plain reason for a line that came without one. ctx: { guests, seats, layout, perBar }
  function reasonFor(l, ctx) {
    const g = ctx.guests, seats = ctx.seats || 8, k = KIND(l.id);
    if (k === 'chair') return `כיסא לכל אורח: ${g} אורחים`;
    if (k === 'table') return ctx.layout === 'long'
      ? `${l.q} שולחנות של עד ${seats} סועדים, מחוברים לשולחן אחד ארוך ל-${g} אורחים`
      : `שולחן לכל ${seats} סועדים: ${g} אורחים הם ${l.q} שולחנות`;
    if (l.id === 'cloth') return 'מפה לכל שולחן';
    if (l.id === 'hibar') return `אירוע קליל: שולחן בר לכל ${ctx.perBar || 4} אורחים`;
    if (l.id === 'dish') return 'סט כלי אוכל לכל אורח';
    if (l.id === 'crew') return 'צוות שמסדר את הציוד במקום, לפי גודל האירוע';
    return 'נבחר בהתאמה לאירוע ולמקום שבתמונה';
  }

  // Display order and Hebrew headings of the quantity engine's groups (contract.md, version 1).
  // decor, kitchen and custom (22.12) are the groups of the equipment from Caesar's site (engine/site-catalog.json).
  const GROUPS = ['tables', 'seating', 'lounge', 'bar', 'buffet', 'comfort', 'decor', 'service', 'textile', 'tableware', 'kitchen', 'custom'];
  const GROUP_NAMES = { tables: 'שולחנות', seating: 'ישיבה', lounge: 'פינות ישיבה', bar: 'בר', buffet: 'מזנונים',
    comfort: 'נוחות במקום', decor: 'עיצוב ואווירה', service: 'שירות ואירוח', textile: 'מפות וטקסטיל', tableware: 'כלי אוכל',
    kitchen: 'ציוד מטבח', custom: 'מבנים וחזיתות' };
  // The engine names its table and chair lines' groups "table" and "chair"; they are the contract's "tables" and "seating".
  const GROUP_ALIAS = { table: 'tables', chair: 'seating' };
  // The screen's list (listHTML): from this many lines it reads by group, as the long mail does (deliver.ts LONG_LIST).
  // A group the contract doesn't name yet reads "ציוד נוסף" (the spec page and mail use the same words, 22.12).
  const LONG_LIST = 10, MORE_GROUP = 'ציוד נוסף';
  const groupOf = (g) => GROUP_ALIAS[g] || g || '';
  const gi = (g) => { const i = GROUPS.indexOf(g); return i < 0 ? GROUPS.length : i; };
  // A group the contract doesn't name yet (the catalog is growing past its first 78 products, 22.12): such lines come
  // last, each group kept together, under one heading of their own, never under the last known group's heading.
  const MORE = MORE_GROUP;
  const headOf = (g) => GROUP_NAMES[g] || MORE;
  const txt = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

  // Engine products that the event screen shows under its own id, name and colour: the spec line keeps the engine's id
  // (the rep and the CRM need the product), but its name and colour are the screen's, so the customer reads one thing.
  const SAME_AS_SCREEN = { tablecloth: 'cloth', 'tablecloth-linen': 'cloth' };
  const COLOR_HE = { white: 'לבן', sand: 'חול', sage: 'ירוק מרווה', blue: 'כחול', pink: 'ורוד עתיק', black: 'שחור' };
  // A line's name as the customer reads it, with its colour when it has one ("מפה לשולחן · לבן").
  // Noam's rule (21.12): "במקום ציוד יווני תרשום תמיד ציוד לבן". Caesar's own product names say "יווני" (בר משקאות יווני,
  // שמשיה יוונית), so every name the customer reads says "לבן" in its place, in the form the noun takes (UX walk at 360, 22.12).
  const WHITE = { 'יווני': 'לבן', 'יוונית': 'לבנה', 'יווניים': 'לבנים', 'יווניות': 'לבנות' };
  const whiteName = (t) => String(t == null ? '' : t).replace(/יווני(?:ת|ים|ות)?(?![א-ת])/g, (m) => WHITE[m]);
  // a size keeps its unit on its line ("קוטר 75ס\"מ" from Caesar's site, "40×40" / "ס״מ" on a narrow page): the app's own
  // no-break space (index.html unitNb, UX #691) and the mails' (deliver.ts unitNb, spec #698)
  const unitNb = (t) => String(t == null ? '' : t).replace(/(\d)\s*(ס["״]מ|ס&quot;מ|מ["״]מ|מ׳|מ'|מ"ר|מטרים|מטר|ק"ג|ק״ג|ליטר|ל')(?![א-ת])/g, '$1\u00a0$2');
  // a piece from Caesar's site: its size as the site list writes it (lines.ts, engine #697), on its own line under the name
  // the request takes 60 site pieces at most (lines.ts MAX_SITE): when the customer picked more, they read this under the list
  const SITE_MORE_NOTE = 'חלק מהפריטים שבחרתם מהאתר לא נכנסו למפרט הזה: אפשר לשלוח עד 60 פריטים מהאתר במפרט אחד. הנציג ישלים איתכם את השאר.';
  // no second line when the site's name already holds the whole size ("מבנה דיספליי אובלי 120/160" / "120/160", 24.12)
  const flat = (t) => String(t || '').replace(/[\s\u00a0]+/g, ' ').trim();
  const sizeText = (l) => { const z = l && typeof l.size === 'string' ? unitNb(l.size.trim().slice(0, 80)) : ''; return z && !flat(unitNb(l.name)).includes(flat(z)) ? z : ''; };
  const nameText = (l) => unitNb(whiteName(String(l.name || ''))) + (l.color && COLOR_HE[l.color] ? ' · ' + COLOR_HE[l.color] : '');

  // Turns a list into spec lines. Takes the app's lines ({id,q}) or the quantity engine's
  // ({id,qty,name,unit,reason,group,optional,rule,img}). Quantities are kept as they come.
  // origin: a line's own origin wins; otherwise, when ctx.picked (the ids the customer chose) is given,
  // the engine's other lines count as added by the system; with neither, a line counts as the customer's.
  function annotate(lines, ctx) {
    ctx = ctx || {};
    const picked = ctx.picked ? new Set(ctx.picked) : null;
    return (lines || []).map((l, i) => {
      const q = Math.max(0, Math.round(Number(l.q != null ? l.q : l.qty) || 0));
      const line = {
        id: l.id, q,
        name: whiteName(l.name || (ctx.nameOf ? ctx.nameOf(l.id) : l.id)),
        unit: l.unit || '',
        size: txt(l.size, 80),
        reason: txt(l.reason, 160),
        origin: l.origin === 'auto' || l.origin === 'picked' ? l.origin : picked ? (picked.has(l.id) ? 'picked' : 'auto') : 'picked',
        group: groupOf(l.group),
        optional: !!l.optional,
        color: l.color || '',
        img: l.img || '',
        rule: txt(l.rule, 60),
        room: ctx.tight && ctx.tight.includes(l.id) ? (ctx.sample ? 'sample' : true) : false, // 'sample': no photo, the sample place was read
        n: i,
      };
      if (!line.room) delete line.room;
      if (!line.reason) line.reason = reasonFor(line, ctx);
      // ctx.screen(screenId) -> { name, color, img }: how the event screen shows this product. img (27.12): the app's own picture of
      // the cloth in the chosen colour, in place of the catalog photo (a stack of cloths in every colour) on the spec and done screens
      const sc = SAME_AS_SCREEN[l.id] && ctx.screen ? ctx.screen(SAME_AS_SCREEN[l.id]) : null;
      if (sc) { if (sc.name) line.name = sc.name; if (sc.color) line.color = sc.color; if (sc.img) line.img = sc.img; }
      return line;
    }).filter((l) => l.q > 0 || l.id === 'crew')
      .sort((a, b) => gi(a.group) - gi(b.group) || (gi(a.group) === GROUPS.length ? String(a.group).localeCompare(String(b.group)) : 0) || a.n - b.n)
      .map(({ n, ...l }) => l);
  }

  // The engine's whole answer as spec fields: lines, plus what was removed and the notes for the rep.
  function fromEngine(out, ctx) {
    out = out || {};
    return {
      lines: annotate(out.lines, ctx),
      removed: (out.removed || []).map((r) => ({ id: r.id, name: r.name || (ctx && ctx.nameOf ? ctx.nameOf(r.id) : r.id), reason: txt(r.reason, 160) })),
      assumptions: (out.assumptions || []).map((a) => txt(a, 200)).filter(Boolean),
      seated: out.seated, tables: out.tables, seatPct: out.seat_pct, profile: out.profile || '', rulesVersion: out.rules_version || '',
      siteMore: Math.max(0, Math.min(1000, Math.round(Number(out.site_more)) || 0)), // site pieces past the 60 a request takes (ui/catalog.js siteOver, 23.12)
      largeNote: txt(out.large_note, 300), // over 100 guests: the line that the rep sizes the large items with the customer (shown on the screen too)
    };
  }

  // The engine writes reasons for the rep; a few read better addressed to the customer.
  const CUST = { 'הלקוח ביקש': 'בחרתם' };
  // A piece the engine listed for the guests that the customer's photo may have no floor for (roomIds in index.html):
  // it stays in the spec, and the customer reads why the picture never placed it. The rep gets the app's own note instead.
  const ROOM_NOTE = 'לא בטוח שנכנס במקום שצילמתם. הנציג יבדוק איתכם.';
  // The customer took no photo and the app read its sample place (UX round 19 names it the same way)
  const ROOM_NOTE_SAMPLE = 'לא בטוח שנכנס במקום לדוגמה. הנציג יבדוק איתכם.';
  const roomNote = (l) => (l.room === 'sample' ? ROOM_NOTE_SAMPLE : ROOM_NOTE);
  const forCustomer = (r) => CUST[r] || String(r || '').replace(/, לבקשת הלקוח$/, '').replace(/ שלא ליד שולחן \((\d+)\)/, (m, n) => ` שלא יושבים ליד שולחן (אצלכם ${n === '1' ? 'אורח אחד כזה' : `${n} אורחים כאלה`})`);
  const qtyText = (l) => l.items ? (l.sets ? `${l.sets} סטים` : `${l.items.length} סוגים`) : l.id === 'crew' ? 'לפי גודל האירוע' : l.q === 1 && (!l.unit || l.unit === 'יחידות') ? 'יחידה אחת' : l.q === 1 && l.unit === 'זוגות' ? 'זוג אחד' : `${l.q} ${l.unit || 'יחידות'}`;
  const badges = (l, auto, t = (s) => s) => (l.origin === 'auto' ? `<span class="${auto}">${t('הוספנו')}</span>` : '') + (l.optional ? ` <span class="${auto} spec-opt">${t('לאישורכם')}</span>` : '');
  // The customer's screens follow the chat's language: the app hands its translator here (index.html tu). Nothing else
  // goes through it: the rep's copy, the download and the CRM stay Hebrew, so every caller keeps its own text.
  let T = (s) => s, N = null, H = null;
  // nm(line): the line's name in the customer's language ('' when there is none, false on a Hebrew screen); the row then
  // shows it with the Hebrew name small under it. th(text): a translated text as HTML, Hebrew left over marked lang=he.
  function setLang(fn, nm, th) { T = typeof fn === 'function' ? fn : (s) => s; N = typeof nm === 'function' ? nm : null; H = typeof th === 'function' ? th : null; }
  const TT = (s) => T(s); // the download's own translator (documentHTML picks it only for spec.lang en/ru/ar)
  const TH = (s) => (H ? H(s) : esc(T(s)));
  function nameHTML(l) {
    const t = N ? N(l) : false, he = nameText(l);
    return t ? `<span dir="auto">${esc(t)}</span><small class="he-nm" lang="he" dir="rtl">${esc(he)}</small>` : t === '' ? `<span lang="he" dir="rtl">${esc(he)}</span>` : heSpan(he); // no translator from the app: lang="he" when the page is in another language (#585)
  }

  // What the customer sees: the tableware lines (plates, forks, cups...) become one line that names each piece and
  // how many. The rep's copy and the CRM keep every line as it is.
  const shortName = (n) => String(n || '').replace(/\s*\([^)]*\)/g, '').trim();
  // the app's own tableware pieces make one set line; a piece the customer picked from Caesar's site (a bowl, a pot)
  // keeps its own line, name and size: it is not one of the set's pieces per diner (spec walk 23.12)
  const inSet = (l) => l.group === 'tableware' && !/^(?:site-|c-[0-9a-f]{8}$)/.test(String(l.id || ''));
  // How many place settings the tableware lines make: the smallest piece count, since each piece is n per diner (n >= 1).
  function setsOf(lines) {
    const q = (lines || []).filter(inSet).map((l) => Number(l.q != null ? l.q : l.qty)).filter((n) => n > 0);
    return q.length ? Math.min(...q) : 0;
  }
  // The grouped line has the name the event screen gives the tableware add-on (index.html P.dish), so the customer sees one
  // item, not two: a meal set, the light-refreshments set (plate, fork, cups, napkin) or cups and napkins only.
  function setName(tw) {
    const has = (id) => tw.some((l) => l.id === id);
    return !has('plate') ? 'כוסות ומפיות לסועד' : has('knife') || has('cutlery-set') || !has('fork') ? 'סט כלים לסועד' : 'סט כיבוד קל לסועד';
  }
  function forCustomerLines(lines) {
    const tw = (lines || []).filter(inSet);
    if (tw.length < 2) return lines || [];
    // one number for the whole set: diners and the spare (every set has at least one piece per diner, like the napkin),
    // the same number the event screen shows for the tableware add-on
    const one = { id: 'tableware', name: setName(tw), q: tw.length, sets: setsOf(tw), unit: '', group: 'tableware',
      origin: tw.every((l) => l.origin === 'auto') ? 'auto' : 'picked', optional: tw.some((l) => l.optional),
      img: (tw.find((l) => l.img) || {}).img || '', color: '', rule: '',
      reason: tw.map((l) => `${shortName(l.name)} ${l.q}`).join(', '), items: tw };
    const out = []; let put = false;
    for (const l of lines) { if (!inSet(l)) out.push(l); else if (!put) { out.push(one); put = true; } }
    return out;
  }

  // The list as rows for the app's screens. row(l) is the app's own row renderer; it gets each line with its reason.
  // the line under 'what we added' names the kind of event only when the chat matched one (spec.eventType, as #911 on the result screen, night 27.12)
  function listHTML(spec, row) {
    const lines = forCustomerLines(spec.lines);
    const picked = lines.filter((l) => l.origin !== 'auto'), auto = lines.filter((l) => l.origin === 'auto');
    // A long list (the catalog grows past its first 78 products, 22.12): the rows come under their group's name, and what we
    // added is folded by group, each fold showing its name, how many lines, the first names and whether any wait for approval,
    // so the address and date stay a short scroll away. The customer's own picks stay open. A short list stays as it was.
    const long = lines.length >= LONG_LIST;
    const head = (l) => GROUP_NAMES[groupOf(l.group)] || MORE_GROUP;
    const cap = (t) => (/^[a-zа-я]/.test(t) ? t.charAt(0).toUpperCase() + t.slice(1) : t);
    // every line of a group under one heading, in the order the groups first appear, also when the lines come mixed (design, 22.12: "בר" came twice)
    const groups = (arr) => arr.reduce((a, l) => { const h = head(l), g = a.find((x) => x.h === h); if (g) g.ls.push(l); else a.push({ h, ls: [l] }); return a; }, []);
    const rows = (arr) => `<div class="rows">${arr.map((l) => row(l)).join('')}</div>`;
    const block = (arr, fold) => {
      if (!long || (!fold && arr.length < 6)) return rows(arr); // a handful of picks reads fine without headings
      if (!fold) return `<div class="rows">${groups(arr).map(({ h, ls }) => `<h4 class="spec-gh">${esc(cap(T(h)))}</h4>${ls.map((l) => row(l)).join('')}`).join('')}</div>`;
      return `<div class="rows spec-gs">${groups(arr).map(({ h, ls }) => {
        const first = ls.slice(0, 2).map((l) => { const t = N ? N(l) : false; return t ? esc(t) : t === '' ? heSpan(l.name) : esc(T(l.name)); }).join(' · ') + (ls.length > 2 ? ` · +${ls.length - 2}` : ''); // the names say what's inside, "+3" how many more (UX walk 29.12: a bare "1" beside "בר משקאות לבן" read as one bar)
        return `<details class="spec-g" data-g="${esc(h)}"><summary><span class="spec-gn"><b>${esc(cap(T(h)))}</b><small>${first}</small></span>`
          + `${ls.some((l) => l.optional) ? `<span class="spec-badge spec-opt">${T('לאישורכם')}</span>` : ''}</summary><div class="spec-gr">${ls.map((l) => row(l)).join('')}</div></details>`;
      }).join('')}</div>`;
    };
    const gone = (spec.removed || []).length
      ? `<p class="spec-why">${T('הורדנו לבקשתכם:')} ${joinNames(spec.removed.map((r) => { const t = N ? N(r) : false; return t ? esc(t) : t === '' ? `<span lang="he" dir="rtl">${esc(r.name)}</span>` : esc(r.name); }), pageLang())}</p>` : '';
    const more = spec.siteMore ? `<p class="spec-why">${T(SITE_MORE_NOTE)}</p>` : '';
    if (!auto.length) return block(picked) + more + gone;
    return `<h3 class="lbl"><span>${T('מה שבחרתם')}</span></h3>${block(picked)}${more}`
      + `<h3 class="lbl"><span>${T('מה שהוספנו בשבילכם')}</span></h3><p class="spec-why">${T((spec.eventType ? 'לפי מספר האורחים וסוג האירוע.' : 'לפי מספר האורחים.') + (auto.some((l) => l.optional) ? ' מה שמסומן "לאישורכם" הוא הצעה, והנציג יאשר אותה איתכם.' : ' אפשר לשנות כל פריט עם הנציג.'))}</p>${block(auto, true)}${gone}`;
  }
  // A ready row, for screens that have no row renderer of their own.
  // fb: the app's own picture to show if this one (from Caesar's site) doesn't load; the app swaps it (data-fb), or keeps a plain mark when there is none
  // On a page in another language, a line that is still Hebrew gets lang="he" so a screen reader
  // reads it with a Hebrew voice (UX accessibility walk, #580). The app tells us the language it shows
  // with setUiLang(UID); without it, the page's own lang attribute decides.
  let uiLang = null;
  function setUiLang(fn) { uiLang = typeof fn === 'function' ? fn : null; }
  const pageLang = () => (uiLang && uiLang()) || (typeof document !== 'undefined' && document.documentElement && document.documentElement.lang) || 'he';
  const heAttr = (t) => (/[\u0590-\u05FF]/.test(t) && !/^he/i.test(pageLang()) ? ' lang="he" dir="rtl"' : '');
  const heSpan = (t) => { const a = heAttr(t); return a ? `<span${a}>${esc(t)}</span>` : esc(t); };
  function rowHTML(l, img, fb) {
    return `<div class="row spec-row" data-id="${esc(l.id)}">${img ? `<img src="${esc(img)}" data-fb="${esc(fb || '')}" alt="" loading="lazy" decoding="async">` : '<span class="gl" aria-hidden="true"></span>'}<div class="nm">${nameHTML(l)}<small>${TH(qtyText(l))}</small>${sizeText(l) ? `<em class="spec-r spec-size" lang="he" dir="rtl">${esc(sizeText(l))}</em>` : ''}${H ? `<em class="spec-r">${TH(forCustomer(l.reason))}</em>` : ((r) => `<em class="spec-r"${heAttr(r)}>${esc(r)}</em>`)(T(forCustomer(l.reason)))}${l.room ? `<em class="spec-r">${TH(roomNote(l))}</em>` : ''}</div><div class="tot">${badges(l, 'spec-badge', T)}</div></div>`;
  }

  // The same spec as a standalone page, for printing or saving.
  // Heebo from this site's own assets/fonts, with absolute addresses so the printable window
  // (opened blank, under the customer page's security policy) and the downloaded file both find them.
  // Arial stays as the fallback, so an offline copy still reads well.
  const FONT_FILES = [
    ['heebo-hebrew', 'U+0307-0308, U+0590-05FF, U+200C-2010, U+20AA, U+25CC, U+FB1D-FB4F'],
    ['heebo-latin', 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD'],
  ];
  function fontFaces() {
    const base = typeof location !== 'undefined' && /^https?:/.test(location.href) ? location.href : null;
    if (!base) return '';
    return FONT_FILES.map(([f, range]) =>
      `@font-face{font-family:'Heebo';font-style:normal;font-weight:400 800;font-display:swap;src:url("${new URL('assets/fonts/' + f + '.woff2', base).href}") format('woff2');unicode-range:${range}}`).join('\n');
  }

  // (27.12) a small picture beside each line of the downloaded page: the app's own small copy for its own products (assets/products/t/),
  // the catalog picture on Caesar's own site for the rest. Absolute, like the fonts, so the printable window and the saved file both find it;
  // with no web address to build on (tests, a page opened from disk) a relative picture is left out.
  // the site's root, from this file's own address (spec/spec.js), so a page that loads it from elsewhere (tools/preview) finds the pictures too
  const ROOT = (() => { try { const c = typeof document !== 'undefined' && document.currentScript; return c && /^https?:/.test(c.src) ? new URL('../', c.src).href : null; } catch (e) { return null; } })();
  const THUMB_WAIT = 2500; // how long the print sheet waits for the small pictures; past it the page prints without any of them
  // LIGHT start: made by tools/spec-thumbs.mjs, do not edit by hand
  const LIGHT = {
    "2025/08/%D7%93%D7%9C%D7%A4%D7%A7-COUNTER-%D7%A2%D7%A5-4-scaled-1.jpg": "assets/products/site/t/806.webp",
    "2025/08/%D7%9E%D7%96%D7%A0%D7%95%D7%9F-%D7%91%D7%A8%D7%99%D7%A7%D7%99%D7%9D-scaled-1.jpg": "assets/products/site/t/1144.webp",
    "2025/08/%D7%9E%D7%96%D7%A0%D7%95%D7%9F-%D7%9B%D7%A4%D7%A8%D7%99-%D7%A2%D7%9D-%D7%92%D7%92%D7%95%D7%9F-1.jpg": "assets/products/site/t/431.webp",
    "2025/08/%D7%9E%D7%96%D7%A0%D7%95%D7%9F-%D7%9C%D7%91%D7%9F-scaled-1.jpg": "assets/products/site/t/531.webp",
    "2025/08/%D7%9E%D7%96%D7%A0%D7%95%D7%9F-%D7%A9%D7%97%D7%95%D7%A8-2-scaled-1.jpg": "assets/products/site/t/679.webp",
    "2025/08/%D7%A7%D7%99%D7%A1%D7%A8-2022-6830-scaled-1.jpg": "assets/products/site/t/1253.webp",
    "2025/08/%D7%A7%D7%99%D7%A1%D7%A8-2022-6836-scaled-1.jpg": "assets/products/site/t/1254.webp",
    "2025/08/%D7%A7%D7%99%D7%A1%D7%A8-2022-6867-scaled-1.jpg": "assets/products/site/t/1286.webp",
    "2025/08/%D7%A7%D7%99%D7%A1%D7%A8-2022-6986-1-scaled-1.jpg": "assets/products/site/t/1287.webp",
    "2025/08/2024-04-13CEASAREVENTS-18-scaled-1.jpg": "assets/products/site/t/1181.webp",
    "2025/08/2024-04-13CEASAREVENTS-187-scaled-1.jpg": "assets/products/site/t/1565.webp",
    "2025/08/2024-04-13CEASAREVENTS-191-scaled-1.jpg": "assets/products/site/t/1606.webp",
    "2025/08/2024-04-13CEASAREVENTS-22-scaled-1.jpg": "assets/products/site/t/1486.webp",
    "2025/08/2024-04-13CEASAREVENTS-51-scaled-1.jpg": "assets/products/site/t/1516.webp",
    "2025/08/2024-04-13CEASAREVENTS-75-scaled-1.jpg": "assets/products/site/t/1495.webp",
    "2025/08/Antique-style-tin-buffet-tin_1.jpg": "assets/products/site/t/271.webp",
    "2025/08/Antique-style-tin-buffet-with-attachable-tin-awning-tin-roof_1-1.jpg": "assets/products/site/t/272.webp",
    "2025/08/Black-wooden-buffet-wood_1-1.jpg": "assets/products/site/t/276.webp",
    "2025/08/Color-washed-buffet-with-attachable-shelves-buffet_1.jpg": "assets/products/site/t/284.webp",
    "2025/08/Color-washed-wooden-chest-buffet_1-1.jpg": "assets/products/site/t/283.webp",
    "2025/08/D821792-2.jpg": "assets/products/site/t/1656.webp",
    "2025/08/D821823-1.jpg": "assets/products/site/t/1657.webp",
    "2025/08/D821824-1.jpg": "assets/products/site/t/1797.webp",
    "2025/08/Forrest-buffet-buffet_1.jpg": "assets/products/site/t/287.webp",
    "2025/08/Greek-style-buffet-buffet_1.jpg": "assets/products/site/t/290.webp",
    "2025/08/Greek-style-buffet-with-attachable-shelves-buffet_1.jpg": "assets/products/site/t/332.webp",
    "2025/08/Natural-cross-back-chair-chair_1.jpg": "assets/products/site/t/335.webp",
    "2025/08/Natural-wooden-buffet-buffet_1.jpg": "assets/products/site/t/338.webp",
    "2025/08/Rattan-cross-back-bar-stool-chair-chair_1-3-scaled-1.jpg": "assets/products/site/t/341.webp",
    "2025/08/Rattan-cross-back-white-bar-stool-chair-chair_1-4-scaled-1.jpg": "assets/products/site/t/342.webp",
    "2025/08/Stainless-steel-buffet-with-wooden-base-buffet_1-scaled-1.jpg": "assets/products/site/t/343.webp",
    "2025/08/White-cross-back-chair-ceasar-4094-scaled-1.jpg": "assets/products/site/t/385.webp",
    "2025/08/White-wooden-bar-counter-counter_1-scaled-1.jpg": "assets/products/site/t/387.webp",
    "2025/08/White-wooden-buffet-with-attachable-striped-canopy-ceasar-4856-scaled-1.jpg": "assets/products/site/t/388.webp",
    "2025/08/Wooden-buffet-with-attachable-shelves-buffet_1-scaled-1.jpg": "assets/products/site/t/428.webp",
    "2025/08/Wooden-country-buffet-buffet_1-scaled-1.jpg": "assets/products/site/t/430.webp",
    "2025/08/untitled-6_2-scaled-1.jpg": "assets/products/site/t/764.webp",
    "2025/09/%D7%9E%D7%90%D7%95%D7%95%D7%A8%D7%A8.jpg": "assets/products/site/t/2941.webp",
    "2025/09/%D7%9E%D7%A0%D7%95%D7%A8%D7%AA-%D7%97%D7%99%D7%9E%D7%95%D7%9D.jpg": "assets/products/site/t/2938.webp",
    "2025/09/%D7%9E%D7%A6%D7%A0%D7%9F-2.jpg": "assets/products/site/t/3445.webp",
    "2025/09/%D7%A4%D7%97-%D7%96%D7%91%D7%9C-%D7%A4%D7%9C%D7%A1%D7%98%D7%99%D7%A7-%D7%A9%D7%97%D7%95%D7%A8-1-scaled-1.jpeg": "assets/products/site/t/3035.webp",
    "2025/09/%D7%A4%D7%98%D7%A8%D7%99%D7%99%D7%AA-%D7%97%D7%99%D7%9E%D7%95%D7%9D-%D7%92%D7%96.png": "assets/products/site/t/2940.webp",
    "2025/09/%D7%A4%D7%99%D7%A9%D7%AA%D7%9F-1.jpg": "assets/products/site/t/3030.webp",
    "2025/09/%D7%A7%D7%99%D7%A1%D7%A8-2022-6964-scaled-1.jpg": "assets/products/site/t/3267.webp",
    "2025/09/D821948-1.jpg": "assets/products/site/t/3477.webp",
    "2025/09/D852556-1.jpg": "assets/products/site/t/2400.webp",
    "2025/09/D852599-1.jpg": "assets/products/site/t/2397.webp",
    "2025/09/D852695.jpg": "assets/products/site/t/5235.webp",
    "2025/09/D852827.jpg": "assets/products/site/t/2686.webp",
    "2025/09/D852925.jpg": "assets/products/site/t/6562.webp",
    "2025/09/DSC_7593-scaled-1.jpg": "assets/products/site/t/3029.webp",
    "2026/07/D858102.jpg": "assets/products/site/t/8236.webp",
  };
  // LIGHT end
  // (release 11) every picture is a small one, so a 25-line list stays light on a phone: the app's own small copy (assets/products/t/),
  // the site list's 160 px WebP for a site piece (assets/products/site/t/) and for an engine piece whose only picture is the big one on
  // Caesar's site (LIGHT). A big picture with no small copy is left out rather than loaded.
  function thumbSrc(img) {
    const s = String(img || ''), own = s.match(/^assets\/products\/(f-[\w-]+\.webp)$/), site = s.match(/^assets\/products\/site\/(\d+)\.jpe?g$/);
    const far = s.match(/^https:\/\/caesarevents\.com\/wp-content\/uploads\/([^\s"'<>()\\]+)$/), light = far && Object.prototype.hasOwnProperty.call(LIGHT, far[1]) ? LIGHT[far[1]] : '';
    const rel = own ? 'assets/products/t/' + own[1] : site ? 'assets/products/site/t/' + site[1] + '.webp' : light || (/^assets\/products\/[\w/.-]+\.(?:webp|jpe?g|png)$/.test(s) && !s.includes('..') ? s : '');
    if (rel) { const base = ROOT || (typeof location !== 'undefined' && /^https?:/.test(location.href) ? location.href : null); try { return base ? new URL(rel, base).href : ''; } catch (e) { return ''; } }
    return ''; // a big picture on Caesar's site with no small copy, or any other host: no picture (the line keeps its name)
  }

  // A text inside a CSS string in the page's <style>: no quote, backslash or line break can end the string, and no "<" can end the style.
  const cssText = (v) => String(v == null ? '' : v).replace(/[\\"]/g, '\\$&').replace(/[\r\n\f]+/g, ' ').replace(/</g, '\\3c ');
  // Printed or saved as PDF the list fits one A4 page up to the biggest event the engine makes (600 guests, 17 lines, a picture
  // and a full note; tools/preview/spec-print shows the pages). Past one page: a row, a picture or a group's heading never splits
  // from what follows it, and from page 2 on a line at the top names Caesar and the request number, with the page count at
  // the bottom (@page margin boxes: Chrome and Edge print them; a browser without them prints the page as before).
  // The emptied venue photo never goes in: the customer has their own photo.

  // Over 100 guests the engine adds one Hebrew line (rules.json large_note) naming the large items on the list. For a customer who
  // chatted in English, Russian or Arabic it is rebuilt in that language from the same parts, so it never stays Hebrew on their page
  // or screen (spec, 21.12). Anything that isn't that line comes back as it was.
  const LARGE_ITEMS = { 'מזנונים': ['buffets', 'буфеты', 'البوفيهات'], 'ברים': ['bars', 'бары', 'البارات'], 'פינות ישיבה': ['lounge corners', 'зоны отдыха', 'زوايا الجلوس'],
    'מאווררים': ['fans', 'вентиляторы', 'المراوح'], 'שמשיות': ['umbrellas', 'зонты', 'المظلات'], 'פטריות חימום': ['patio heaters', 'уличные обогреватели', 'مدافئ خارجية'] };
  const LARGE_TEXT = [(n, i) => `With more than ${n} guests, the representative will adjust the quantity of the large items with you: ${i}.`,
    (n, i) => `Если гостей больше ${n}, представитель согласует с вами количество крупных предметов: ${i}.`,
    (n, i) => `في مناسبة لأكثر من ${n} ضيف، سيحدد المندوب معكم كمية القطع الكبيرة: ${i}.`];
  const JOIN = [(a) => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0], (a) => a.length > 1 ? a.slice(0, -1).join(', ') + ' и ' + a[a.length - 1] : a[0],
    (a) => a.length > 1 ? a.slice(0, -1).join('، ') + ' و' + a[a.length - 1] : a[0]];
  function largeNoteText(t, lang) {
    const i = { en: 0, ru: 1, ar: 2 }[lang], m = String(t || '').match(/^באירוע של יותר מ-(\d+) אורחים, הנציג יתאים איתכם את הכמות של הפריטים הגדולים: (.+)\.$/);
    if (i == null || !m) return t || '';
    const names = Object.keys(LARGE_ITEMS).map((k) => [m[2].indexOf(k), k]).filter(([at]) => at >= 0).sort((a, b) => a[0] - b[0]).map(([, k]) => LARGE_ITEMS[k][i]);
    return names.length ? LARGE_TEXT[i](m[1], JOIN[i](names)) : t;
  }

  // (25.12, Noam's phone) "שמירה כ-PDF או הדפסה" did nothing inside an app's own browser (WhatsApp, Instagram,
  // Facebook): there print() is silent, with no sheet and no error. A press now always gives something:
  // 1. the browser's print sheet (which saves as PDF), where it really opens;
  // 2. the phone's share sheet with the spec as a file (save to Files, send on WhatsApp, print from there), where print is
  //    missing, the app's browser is a known one, or no print sheet came within SAVE_WAIT (a sheet shows as beforeprint,
  //    the print media query, or the page losing focus to it);
  // 3. where the browser allows neither, a line that says what to do instead.
  // The file is the same page (dir="rtl", the spec's own language), so Hebrew stays right to left in it.
  // (26.12) plus any app's own view on an iPhone or iPad (Gmail, Outlook, Telegram and the like): their WebKit view names the
  // device and AppleWebKit but, unlike Safari, Chrome, Firefox and Edge on iOS, carries no "Safari/" token, and print() there is silent
  const INAPP = /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|TikTok|Snapchat|musical_ly|LinkedInApp|Twitter|GSA\/|; wv\)|^(?!.*Safari\/)(?=.*\b(?:iPhone|iPad|iPod)\b)(?=.*AppleWebKit)/i;
  const inApp = (ua) => INAPP.test(String(ua || ''));
  // (25.12, as the list screen in #778) removed names where one holds its own comma are split with semicolons
  const joinNames = (xs, L) => xs.join(xs.some((x) => /[,،]/.test(String(x).replace(/<[^>]*>/g, ''))) ? (/^ar/.test(L || '') ? '؛ ' : '; ') : /^ar/.test(L || '') ? '، ' : ', '); // the same as the phone (#778 lsep)
  const SAVE_WAIT = 1200;
  const SAVE_HELP = 'בדפדפן הזה אי אפשר לשמור או להדפיס. כדי לשמור את המפרט, פתחו את הקישור בספארי או בכרום (בתפריט של הדף: ״פתיחה בדפדפן״) ולחצו שוב על ״להוריד את המפרט״.';
  const SHARE_WORDS = 'שיתוף המפרט כקובץ';
  // the downloaded page's own line (design's pass on 25.12): that page has no link and its button is "שמירה כ-PDF או הדפסה",
  // so it sends the customer back to the app's own page in Safari or Chrome
  const PAGE_HELP = 'בדפדפן הזה אי אפשר לשמור או להדפיס את הדף. כדי לשמור את המפרט, חזרו לאפליקציה של קיסר אירועים, פתחו אותה בספארי או בכרום (בתפריט של הדף: ״פתיחה בדפדפן״) ולחצו שם על ״להוריד את המפרט״.';
  // (25.12) the downloaded file reads as a company's document: a letterhead with the day it was made, a line under the title
  // with what, when and how many, and the same three next steps as the customer's mail and the sent screen (deliver.ts STEPS)
  const DOC_STEPS = ['הנציג חוזר אליכם עם הפרטים.', 'מאשרים עם הנציג, ורק אז ההזמנה נסגרת.', 'את מועדי ההבאה והאיסוף של הציוד קובעים עם הנציג.'];
  // "60 guests" in the page's language, with Russian and Arabic plural forms (the same rules as chat/lang.js ruG and arG:
  // 21 гость, 22 гостя, 25 гостей; 3-10 ضيوف, 11+ ضيفًا), chat team's review of #767
  const guestsIn = (n, L) => {
    const r = n % 100, d = n % 10;
    if (L === 'en') return `${n} ${n === 1 ? 'guest' : 'guests'}`;
    if (L === 'ru') return `${n} ${r > 10 && r < 20 ? 'гостей' : d === 1 ? 'гость' : d > 1 && d < 5 ? 'гостя' : 'гостей'}`;
    if (L === 'ar') return `${n} ${r > 2 && r < 11 ? 'ضيوف' : r > 10 ? 'ضيفًا' : 'ضيف'}`;
    return n === 1 ? 'אורח אחד' : `${n} אורחים`;
  };
  const madeOn = (d) => `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;
  const fileName = (spec) => `caesar-spec${spec && spec.no ? '-' + String(spec.no).replace(/[^\w-]/g, '') : ''}.html`;
  // the phone's share sheet with the page as a file: a Promise ('share', or 'help' when it was refused), or null where the
  // browser can't share a file at all. Called straight from a press, so the browser lets the sheet open.
  function shareFile(nav, html, name) {
    try {
      if (!nav || typeof nav.share !== 'function' || typeof File !== 'function') return null;
      const f = new File([html], name, { type: 'text/html' });
      if (typeof nav.canShare === 'function' && !nav.canShare({ files: [f] })) return null;
      return Promise.resolve(nav.share({ files: [f], title: name })).then(() => 'share', (e) => (e && e.name === 'AbortError' ? 'share' : 'help'));
    } catch (e) { return null; }
  }
  // The same steps inside the downloaded page, as a script of its own (that page has none of the app's code). The words come
  // from data- attributes, in the page's language. It runs only in the page the customer opened; nothing in it reaches out.
  const SAVE_JS = `(function(){var IN=${INAPP.toString()},W=${SAVE_WAIT};
function note(share){var n=document.getElementById('czn');if(!n)return;n.hidden=false;var b=document.getElementById('czs');if(b)b.hidden=!share}
function file(){try{var h='<!DOCTYPE html>'+document.documentElement.outerHTML,f=new File([h],document.body.getAttribute('data-name')||'caesar-spec.html',{type:'text/html'});
if(!navigator.share||(navigator.canShare&&!navigator.canShare({files:[f]})))return false;navigator.share({files:[f],title:document.title}).catch(function(e){if(!e||e.name!=='AbortError')note(false)});return true}catch(e){return false}}
function canFile(){try{return !!(navigator.share&&typeof File==='function'&&(!navigator.canShare||navigator.canShare({files:[new File(['x'],'x.html',{type:'text/html'})]})))}catch(e){return false}}
window.czShare=function(){if(!file())note(false)};
window.czSave=function(){var seen=false,mark=function(){seen=true};try{var t=document.querySelectorAll('img.th');for(var k=0;k<t.length;k++)if(!(t[k].complete&&t[k].naturalWidth>0)){document.body.classList.add('nth');break}}catch(e){}
if(IN.test(navigator.userAgent||'')||typeof window.print!=='function'){if(!file())note(false);return 'share'}
try{addEventListener('beforeprint',mark);addEventListener('blur',mark);var q=window.matchMedia&&matchMedia('print');if(q&&q.addListener)q.addListener(function(e){if(e.matches)seen=true})}catch(e){}
try{window.print()}catch(e){}
setTimeout(function(){removeEventListener('beforeprint',mark);removeEventListener('blur',mark);if(!seen)note(canFile())},W);return 'print'}})();`;
  // (26.12, the rep-reading pass) over 100 guests the list is built for 100: one line says so under the equipment heading, in the
  // words of the guests screen and of the customer mail (mail-lang.ts bigLineIn), so "100 מתוך כ-400" never stands alone
  const ruG2 = (n) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'гостя' : 'гостей'}`;
  const arG2 = (n) => { const r = n % 100; return `${n} ${r > 2 && r < 11 ? 'ضيوف' : r > 10 ? 'ضيفًا' : 'ضيف'}`; };
  function bigLine(spec, L) {
    const g = spec.guests, b = spec.big;
    if (!(b > g)) return '';
    return ({ he: `רשימה ל-${g} אורחים מתוך כ-${b}. נציג של קיסר ישלים את השאר.`, en: `A list for ${g} guests out of about ${b}. A Caesar representative will complete the rest.`,
      ru: `Список на ${ruG2(g)} из примерно ${b}. Представитель Caesar дополнит остальное.`, ar: `قائمة لـ${arG2(g)} من نحو ${b}. سيُكمل مندوب قيصر الباقي.` })[L] || '';
  }
  // (spec night 29.12) "some names and notes are in Hebrew" only when one is: a line with no name in the page's language, or a
  // note or size the translator left in Hebrew (the Hebrew name small under a translated one is on purpose and doesn't count)
  const HE = /[\u0590-\u05FF]/;
  function heLeft(lines, L) {
    if (L === 'he') return false;
    return (lines || []).some((l) => !((N && N(l)) || (T(l.name) !== l.name ? T(l.name) : '')) || (l.reason && HE.test(T(forCustomer(l.reason)))) || HE.test(sizeText(l)));
  }
  function documentHTML(spec) {
    let last = null;
    const L = ['en', 'ru', 'ar'].includes(spec.lang) ? spec.lang : 'he'; // the chat's language (14.12); item names, the place and the customer's note stay as written
    const T = L === 'he' ? (s) => s : TT; // the words follow the page's own lang, never only the screens' translator
    const up = (s) => (L === 'he' ? s : String(s).charAt(0).toUpperCase() + String(s).slice(1)); // headings and values start with a capital
    // one heading per group even when the lines come in another order (a saved order, the server's copy): a stable sort by
    // the group's place, new groups last and kept together (design's note on #681, 22.12)
    const byGroup = forCustomerLines(spec.lines).map((l, n) => ({ l, n })).sort((a, b) => gi(groupOf(a.l.group)) - gi(groupOf(b.l.group))
      || (gi(groupOf(a.l.group)) === GROUPS.length ? String(a.l.group || '').localeCompare(String(b.l.group || '')) : 0) || a.n - b.n).map((x) => x.l);
    // a picture cell only when some line has a picture, so a list with none reads exactly as before
    const pics = byGroup.map((l) => thumbSrc(l.img)), anyPic = pics.some(Boolean);
    const rows = byGroup.map((l, i) => {
      const head = headOf(l.group) !== last ? `<tr><th colspan="${anyPic ? 3 : 2}">${esc(up(T(headOf(l.group))))}</th></tr>` : '';
      const ph = anyPic ? `<td class="ph">${pics[i] ? `<img class="th" src="${esc(pics[i])}" alt="" loading="eager" decoding="async">` : ''}</td>` : '';
      last = headOf(l.group);
      // the name in the page's language with the Hebrew small under it, as on the screens (spec QA 8, 9): the app's name hook,
      // else the line's Hebrew name through the translator (the tableware set); with neither, the Hebrew name alone
      const he = nameText(l), tn = L === 'he' ? '' : (N && N(l)) || (T(l.name) !== l.name ? T(l.name) : '');
      return `${head}<tr>${ph}<td>${tn ? `<b dir="auto">${esc(tn)}</b><small class="hn" lang="he" dir="rtl">${esc(he)}</small>` : `<b dir="auto">${esc(he)}</b>`} ${badges(l, 'b', T)}${sizeText(l) ? `<div class="r"${L === 'he' ? '' : ' lang="he" dir="rtl"'}>${esc(sizeText(l))}</div>` : ''}<div class="r" dir="auto">${esc(T(forCustomer(l.reason)))}</div>${l.room ? `<div class="r">${T(roomNote(l))}</div>` : ''}</td><td class="q">${esc(T(qtyText(l)))}</td></tr>`;
    }).join('');
    const gone = (spec.removed || []).length
      // in another language each removed piece by the app's name hook, as on the screens; with none, its Hebrew name marked lang="he"
      ? `<h2>${esc(T('מה שהורדנו לבקשתכם'))}</h2><p class="p" dir="auto">${joinNames(spec.removed.map((r) => { const t = L === 'he' ? '' : (N && N(r)) || (T(r.name) !== r.name ? T(r.name) : ''); return t ? esc(t) : L === 'he' ? esc(r.name) : `<span lang="he" dir="rtl">${esc(r.name)}</span>`; }), L)}</p>` : '';
    // values the screens translate too (a style the translator knows, like "יווני", reads "Greek"); the address and date stay as they are
    const TV = new Set(['סוג האירוע', 'סגנון', 'מתי', 'איפה', 'אוכל']);
    const facts = [
      spec.no && ['מספר בקשה', spec.no],
      (spec.dateText || spec.date_open || NOTE_OPEN_RE.test(spec.note || '')) && ['תאריך', whenLine(spec, (x) => (L === 'he' ? x : T(x)), L)],
      spec.address && ['כתובת', spec.address + (spec.areaName ? ` (${spec.areaName})` : '')],
      // more guests than the app's list: the same words as the customer's mail (deliver.ts guestsCustomer), so the copy never reads as a smaller event
      ['אורחים', spec.big > spec.guests ? ({ he: `${spec.guests} מתוך כ-${spec.big}`, en: `${spec.guests} of about ${spec.big}`, ru: `${spec.guests} из примерно ${spec.big}`, ar: `${spec.guests} من نحو ${spec.big}` })[L] : String(spec.guests)],
      spec.eventType && ['סוג האירוע', kindShown(spec.eventType)],
      spec.style && ['סגנון', whiteName(spec.style)], // "לבן", as the mails' whiteStyle, whatever word the style came in with (Noam, 21.12)
      spec.whenText && ['מתי', spec.whenText],
      spec.placeText && ['איפה', spec.placeText],
      spec.foodText && ['אוכל', spec.foodText],
    ].filter(Boolean).map(([k, v]) => `<div${k === 'כתובת' ? ' class="fw"' : (k === 'תאריך' || k === 'סוג האירוע' || (k === 'אורחים' && !(spec.big > spec.guests))) ? ' class="fs"' : ''}><span>${esc(T(k))}</span><b dir="auto">${esc(TV.has(k) ? up(T(String(v))) : v)}</b></div>`).join('');
    // what, when and how many under the title, as a document's subject line (the facts box below keeps every detail)
    const sub = [spec.eventType && esc(up(T(kindShown(spec.eventType)))), whenLine(spec, (x) => (L === 'he' ? x : T(x)), L) && `<bdi>${esc(whenLine(spec, (x) => (L === 'he' ? x : T(x)), L))}</bdi>`, spec.guests > 0 && esc(guestsIn(spec.guests, L))].filter(Boolean).join(' · ');
    return `<!DOCTYPE html><html lang="${L}" dir="${L === 'he' || L === 'ar' ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(T('המפרט לאירוע'))}${spec.no ? ' · ' + esc(spec.no) : ''} · ${esc(T('קיסר אירועים'))}</title>
<style>
${fontFaces()}
*{box-sizing:border-box}html{background:#FBF9F5}body{font-family:Heebo,Arial,Helvetica,sans-serif;color:#161513;margin:32px auto;padding:40px 48px 32px;line-height:1.55;max-width:800px;background:#fff;border:0;border-radius:28px;box-shadow:0 1px 2px rgba(22,21,19,.05),0 18px 40px -18px rgba(22,21,19,.28)}
.k{display:flex;align-items:center;gap:10px;margin:0 0 6px;padding-bottom:12px;border-bottom:1px solid #E1DDD6}.k i{margin-inline-start:auto;font-style:normal;color:#6E6962;font-size:13px;text-align:end;line-height:1.3}.k i bdi{display:block;color:#1F1F1F;font-weight:700;font-size:14px}.k b{font-family:Georgia,'Times New Roman',serif;font-size:24px;letter-spacing:3px;color:#1F1F1F;direction:ltr}.k span{color:#7E6039;font-weight:700;font-size:14px;padding-inline-start:10px;border-inline-start:1px solid #D3CEC5}
h1{font-size:34px;font-weight:800;line-height:1.12;margin:28px 0 6px;letter-spacing:-.02em;text-wrap:balance}.sub{color:#55514B;font-weight:500;font-size:17px;margin:0 0 28px}
.f{display:grid;grid-template-columns:1fr 1fr;gap:0 32px;margin:0 0 28px}
.f div{display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid #EBE8E3;padding:10px 0}.f span{color:#6E6962}.f b{font-weight:600}
@media screen{body{display:flex;flex-direction:column}body>*{flex:none}.k,h1,.sub{order:-2}body>img,.cap{order:-1}.sub+.f .fs{display:none}.f .fw{order:-1;grid-column:1/-1}}
img{width:100%;max-height:460px;object-fit:cover;border-radius:22px;display:block;margin:0 0 8px}.cap{color:#6E6962;font-size:13px;margin:0 0 18px}
.lnote{color:#6E6962;font-size:13px;margin:4px 0 8px;width:auto}
td.ph{width:56px;padding-inline-end:12px}img.th{width:44px;height:44px;max-height:none;object-fit:contain;border-radius:8px;background:#FBF9F5;margin:0;display:block}.nth td.ph{display:none}
table{width:100%;border-collapse:collapse;margin:0 0 18px}td{padding:12px 0;border-bottom:1px solid #EBE8E3;vertical-align:top}td b{font-weight:600}
th{text-align:start;font-size:18px;font-weight:700;letter-spacing:-.01em;color:#161513;padding:26px 0 4px;border-bottom:0}td.q{text-align:end;white-space:nowrap;padding-inline-start:16px;font-weight:700;font-variant-numeric:tabular-nums}.hn{display:block;color:#6E6962;font-size:13px}.r{color:#6E6962;font-size:13px}html[dir=ltr] td [dir=rtl],html[dir=ltr] td [dir=auto]{text-align:left}
.b{display:inline-block;font-size:12.5px;color:#7A5B35;font-weight:600;letter-spacing:.02em}.b.spec-opt{text-decoration:underline;text-underline-offset:3px}
h2{font-size:22px;font-weight:700;letter-spacing:-.01em;margin:8px 0 10px;position:relative}h2::after{content:none}
.st{list-style:none;padding:0;margin:0 0 18px;display:grid;gap:8px;counter-reset:st}.st li{counter-increment:st;display:flex;gap:10px;align-items:baseline}.st li::before{content:counter(st);flex:none;width:22px;height:22px;border-radius:50%;background:#F3ECE2;color:#7E6039;font-weight:800;font-size:13px;display:inline-flex;align-items:center;justify-content:center}.s{color:#6E6962;font-size:13px;margin-top:22px}
.p{margin:0 0 18px;overflow-wrap:anywhere}td:first-child,td.ph+td{overflow-wrap:anywhere}button{font:inherit;font-weight:bold;border:0;border-radius:999px;min-height:56px;padding:0 28px;background:#B18E66;color:#1C150D;cursor:pointer;box-shadow:none}
.czn{background:#F3ECE1;border-radius:18px;padding:14px 16px}.czn button{display:block;margin-top:10px}button.alt{background:transparent;color:#161513;border:0;box-shadow:inset 0 0 0 1.5px rgba(22,21,19,.16)}
@media (max-width:480px){body{margin:0;border:0;border-radius:0;box-shadow:none;padding:20px 16px}h1{font-size:28px}td.q{padding-inline-start:10px}.k i{font-size:13px}}
@media (max-width:560px){.f{grid-template-columns:1fr;gap:0;padding:10px 14px}}
@page{size:A4;margin:12mm 13mm 14mm;@top-right{content:"${cssText(T('קיסר אירועים') + ' · ' + T('המפרט לאירוע') + (spec.no ? ' · ' + spec.no : ''))}";font:8pt Heebo,Arial,sans-serif;color:#444}@bottom-center{content:counter(page) "/" counter(pages);font:8pt Heebo,Arial,sans-serif;color:#444}}
@page:first{@top-right{content:none}}
@media print{
html,body{background:#fff}body{padding:0;margin:0;border:0;border-radius:0;max-width:none;font-size:10pt;line-height:1.35;color:#000}.k i,.k i bdi{color:#000;font-size:8pt}.sub{color:#000;margin:0 0 8px;font-size:10pt}h2::after{display:none}
.st{grid-template-columns:repeat(3,1fr);gap:4px 14px;margin:0 0 6px;font-size:8.5pt;break-inside:avoid}.st li::before{width:14px;height:14px;font-size:7.5pt;border:1px solid #000;background:none;color:#000}
*{-webkit-print-color-adjust:exact;print-color-adjust:exact;box-shadow:none!important}button{display:none}
.k{padding-bottom:6px;margin:0;border-bottom:1.5pt solid #000}.k b{font-size:16pt;color:#000}.k span{color:#000;border-color:#888}
h1{font-size:16pt;margin:6px 0 8px}
.f{background:none;border:1px solid #888;border-radius:6px;padding:4px 10px;gap:0 20px;margin:0 0 10px;break-inside:avoid}.f div{border-color:#ccc;padding:2px 0}.f span{color:#444}.f b{color:#000;text-align:end}
.f:has(+img){float:right;width:53%;grid-template-columns:1fr;margin-inline-end:0}[dir=ltr] .f:has(+img){float:left}
img{width:auto;height:auto;max-width:44%;max-height:7cm;object-fit:contain;margin:0 0 3px;margin-inline-start:auto;border-radius:6px;border:1px solid #888;break-inside:avoid}
.cap{color:#444;font-size:8pt;line-height:1.3;width:44%;margin:0 0 10px;margin-inline-start:auto}.lnote{color:#444;font-size:8pt;margin:2px 0 6px}
h2{clear:both;font-size:11.5pt;margin:0 0 4px;padding-bottom:3px;border-bottom:1px solid #000;break-after:avoid;page-break-after:avoid}
table,table>tbody{display:block}table{margin:0 0 8px}table>tbody{columns:2;column-gap:22px;column-rule:1px solid #ccc}
tr{display:flex;align-items:baseline;gap:10px;border-bottom:1px solid #ccc;break-inside:avoid;page-break-inside:avoid}tr:has(th){border:0;break-after:avoid;page-break-after:avoid}
td{display:block;padding:3px 0;border:0}td:first-child{flex:1;min-width:0}th{display:block;width:100%;color:#000;font-size:9pt;font-weight:800;padding:6px 0 1px;border-bottom:1px solid #000}
td.q{font-weight:700;font-variant-numeric:tabular-nums;padding-inline-start:0}.r{color:#444;font-size:8pt;line-height:1.25}
tr:has(td.ph){align-items:flex-start}td.ph{flex:none;width:9mm;padding:3px 0}td.ph+td{flex:1;min-width:0}img.th{width:9mm;height:9mm;max-width:none;max-height:none;margin:0;border:0;border-radius:2px;background:none}
.b{background:none;color:#000;border:1px solid #000;padding:0 5px;font-size:7.5pt}.b.spec-opt{border-style:dashed;border-color:#000}
.p{margin:0 0 6px}.s{color:#444;font-size:8pt;margin-top:8px;padding-top:5px;border-top:1px solid #bbb}
}
</style></head><body data-name="${esc(fileName(spec))}">
<p class="k"><b>CAESAR</b><span>${esc(T('קיסר אירועים'))}</span><i>${esc(T('הוכן בתאריך'))}<bdi dir="ltr">${esc(madeOn(spec.madeAt ? new Date(spec.madeAt) : new Date()))}</bdi></i></p><h1>${esc(T('המפרט לאירוע שלכם'))}</h1>${sub ? `<p class="sub" dir="auto">${sub}</p>` : ''}
<div class="f">${facts}</div>
${spec.picture ? `<img src="${esc(spec.picture)}" alt="${esc(T('הדמיה של האירוע'))}"><p class="cap">${esc(T('ההדמיה להמחשה בלבד. העיצוב שעל השולחנות (פרחים, נרות ותאורה) אינו כלול בציוד, והרשימה שלמטה היא שקובעת.'))}</p>` : ''}
<h2>${esc(T('הציוד'))}</h2>${bigLine(spec, L) ? `<p class="lnote">${esc(bigLine(spec, L))}</p>` : ''}${heLeft(byGroup, L) ? `<p class="lnote">${esc(T('חלק מהשמות וההסברים ברשימה כתובים בעברית. הנציג יעבור איתכם על הרשימה.'))}</p>` : ''}<table>${rows}</table>
${spec.largeNote ? `<p class="p">${esc(largeNoteText(spec.largeNote, L))}</p>` : ''}
${spec.siteMore ? `<p class="p">${esc(T(SITE_MORE_NOTE))}</p>` : ''}
${gone}${noteShown(spec.note) ? `<h2>${esc(T('הבקשה המיוחדת שלכם'))}</h2><p class="p" dir="auto">${esc(noteShown(spec.note))}</p>` : ''}
<h2>${esc(T('מה קורה עכשיו'))}</h2><p class="p">${esc(T('זו בקשה לנציג, עוד לא הזמנה.'))}</p><ol class="st">${DOC_STEPS.map((x) => `<li>${esc(T(x))}</li>`).join('')}</ol>
<button onclick="czSave()">${esc(T('שמירה כ-PDF או הדפסה'))}</button>
<p class="p czn" id="czn" role="status" hidden>${esc(T(PAGE_HELP))} <button id="czs" class="alt" onclick="czShare()" hidden>${esc(T(SHARE_WORDS))}</button></p>
<p class="s">${esc(T((spec.lines || []).some((l) => l.id === 'crew') ? 'הכול בכפוף לזמינות.' : 'הכול בכפוף לזמינות. סבלות לא כלולה: הציוד נפרק ליד המשאית.'))}</p>
<script>${SAVE_JS}</script></body></html>`;
  }

  // Opens the printable copy (the phone's print sheet saves it as PDF). If the browser blocks the new window,
  // the same page is downloaded as a file instead, so the customer always gets a copy.
  // env (tests only): { win, nav, ua } in place of window and navigator. Returns how the copy went: 'print' (a print sheet
  // was asked for in a new page, which itself falls back to sharing or the help line), 'share' (the phone's share sheet),
  // 'file' (downloaded as a page) or 'help' (none of these: the caller shows SAVE_HELP under the button).
  function download(spec, env) {
    const win = (env && env.win) || (typeof window !== 'undefined' ? window : null), nav = (env && env.nav) || (typeof navigator !== 'undefined' ? navigator : null);
    const html = documentHTML(spec), name = fileName(spec), ua = env && env.ua != null ? env.ua : nav && nav.userAgent;
    // inside an app's own browser a new page can't print, and often doesn't open: the share sheet, straight from the press
    if (inApp(ua)) { const p = shareFile(nav, html, name); return p ? (p.then((r) => { if (r === 'help' && env && env.onHelp) env.onHelp(); }), 'share') : 'help'; }
    let w = null;
    try { w = win.open('', '_blank'); } catch (e) { w = null; }
    if (w && w.document) {
      w.document.open(); w.document.write(html); w.document.close();
      // the page's own save (SAVE_JS): the print sheet where it opens, else its share button and help line show on the page
      const go = () => { try { w.focus(); if (typeof w.czSave === 'function') w.czSave(); else w.print(); } catch (e) {} };
      // the event picture is waited for as before; the small pictures for THUMB_WAIT at most, and if any of them hasn't come
      // by then (or failed), the page prints with none of them (class nth), so a slow catalog never spoils a list that works
      const imgs = [...w.document.images], isTh = (i) => /(^|\s)th(\s|$)/.test(i.className || ''), pic = imgs.filter((i) => !isTh(i)), th = imgs.filter(isTh);
      const done = (i) => (i.complete ? 1 : new Promise((r) => { const f = () => r(); if (i.addEventListener) { i.addEventListener('load', f); i.addEventListener('error', f); } else i.onload = i.onerror = f; }));
      const shown = (i) => i.complete && i.naturalWidth > 0;
      if (!imgs.length) setTimeout(go, 300);
      else Promise.all(pic.map(done)).then(() => (th.length ? Promise.race([Promise.all(th.map(done)), new Promise((r) => setTimeout(r, THUMB_WAIT))]) : 0)).then(() => {
        if (th.some((i) => !shown(i))) try { w.document.body.classList.add('nth'); } catch (e) {}
        setTimeout(go, 200);
      });
      return 'print';
    }
    // no new page: the share sheet if the phone has one, else the page as a file
    const p = shareFile(nav, html, name);
    if (p) { p.then((r) => { if (r === 'help' && env && env.onHelp) env.onHelp(); }); return 'share'; }
    try {
      const a = win.document.createElement('a');
      a.href = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
      a.download = name; win.document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      return 'file';
    } catch (e) { return 'help'; }
  }

  // Small styles for the reason line and the badge; the rest comes from the app's own row styles.
  function css() {
    if (typeof document === 'undefined' || document.getElementById('spec-css')) return;
    const s = document.createElement('style'); s.id = 'spec-css';
    s.textContent = '.spec-r{display:block;font-style:normal;font-weight:400;font-size:12.5px;color:var(--mute);margin-top:2px;line-height:1.35}'
      + '.spec-badge{display:inline-block;font-size:11.5px;font-weight:700;background:var(--accent-soft,#efe3d2);color:var(--accent-ink,#6b4f2f);border-radius:99px;padding:3px 9px}'
      + '.spec-opt{background:transparent;border:1px solid currentColor}'
      + '.spec-why{font-size:13px;color:var(--mute);margin:-2px 0 4px}'
      + '.spec-gh{font-size:13px;font-weight:700;color:var(--mute);margin:14px 0 0}.spec-gh:first-child{margin-top:10px}'
      + '.spec-gr{display:grid}.spec-gr .row:last-child{border-bottom:0}.spec-g:last-child{border-bottom:0}'
      + '.spec-g{min-width:0;border-bottom:1px solid var(--line)}.spec-g>summary{display:flex;align-items:center;gap:10px;min-height:48px;padding:10px 0;cursor:pointer;list-style:none}'
      + '.spec-g>summary::-webkit-details-marker{display:none}.spec-g>summary::after{content:"";width:8px;height:8px;border:solid var(--mute);border-width:0 2px 2px 0;transform:rotate(45deg);margin-inline:4px 2px;flex:none}'
      + '.spec-g[open]>summary::after{transform:rotate(-135deg)}.spec-g>summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:8px}'
      + '.spec-gn{flex:1;min-width:0;line-height:1.25}.spec-gn small{display:block;color:var(--mute);font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
      + '.spec-gc{flex:none;min-width:26px;height:26px;border-radius:99px;background:var(--accent-soft,#efe3d2);color:var(--accent-ink,#6b4f2f);font-weight:700;font-size:13px;display:grid;place-items:center;font-variant-numeric:tabular-nums}'
      + '.spec-hl{color:var(--ink);font-weight:600}'
      + '.spec-dl{display:flex;align-items:center;justify-content:center;gap:8px}.spec-dl svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}';
    document.head.appendChild(s);
  }
  const DL_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 20h14"/></svg>';

  // A date typed in the chat ("15 במאי", "ה-15 למאי 2027", "15.5", "15/05/27") as YYYY-MM-DD, or "" when there is none.
  // No year: the next 15 May from today. A date already past, or more than two years ahead, is not used.
  // a wedding of any size reads "חתונה" on what the customer and the rep see; the event's kind_name keeps "חתונה קטנה" for the rules (coordinator 27.12 night)
const kindShown = (t) => String(t || '').replace(/^חתונה קטנה/, 'חתונה');
const MONTHS = [['ינואר', 'january', 'jan'], ['פברואר', 'february', 'feb'], ['מרץ', 'מרס', 'march', 'mar'], ['אפריל', 'april', 'apr'], ['מאי', 'may'],
    ['יוני', 'june', 'jun'], ['יולי', 'july', 'jul'], ['אוגוסט', 'august', 'aug'], ['ספטמבר', 'september', 'sep', 'sept'], ['אוקטובר', 'october', 'oct'],
    ['נובמבר', 'november', 'nov'], ['דצמבר', 'december', 'dec']];
  const MONTH_RE = MONTHS.flat().sort((a, b) => b.length - a.length).join('|');
  const monthNo = (w) => MONTHS.findIndex((m) => m.includes(String(w).toLowerCase())) + 1;
  function dateOf(text, todayIso) {
    const t = String(text || '').toLowerCase(), today = todayIso || new Date().toISOString().slice(0, 10);
    let d = 0, m = 0, y = 0, hit;
    if ((hit = t.match(new RegExp(`(?:^|[^\\d.:/])(\\d{1,2})\\s*(?:ה?[-־]?\\s*)?(?:ב|ל)?[-־]?\\s*(?:חודש\\s+)?(${MONTH_RE})(?![a-zא-ת])(?:\\s*,?\\s*(\\d{4}))?`)))
      || (hit = t.match(new RegExp(`(?:^|[^a-zא-ת])(${MONTH_RE})(?![a-zא-ת])\\s+(\\d{1,2})(?:st|nd|rd|th)?(?!\\d)(?:\\s*,?\\s*(\\d{4}))?`)))) {
      if (/^\d/.test(hit[1])) { d = +hit[1]; m = monthNo(hit[2]); } else { m = monthNo(hit[1]); d = +hit[2]; }
      y = hit[3] ? +hit[3] : 0;
    } else if ((hit = t.match(/(?:^|[^\d.:/])(\d{1,2})[./](\d{1,2})(?:[./](\d{2}|\d{4}))?(?![\d.:/])(?!\s*(?:שעות|שעה|hours?|מטר|מ'|ק\"מ|%|אחוז|ליטר))/))) {
      d = +hit[1]; m = +hit[2]; y = hit[3] ? (hit[3].length === 2 ? 2000 + +hit[3] : +hit[3]) : 0;
    } else return '';
    const iso = (yy) => { const x = new Date(Date.UTC(yy, m - 1, d)); return x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? x.toISOString().slice(0, 10) : ''; };
    if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return '';
    const ty = +today.slice(0, 4);
    let out = y ? iso(y) : iso(ty) >= today ? iso(ty) : iso(ty + 1);
    if (!y && !out) out = iso(ty + 1) || iso(ty + 2); // 29 February
    const max = (ty + 2) + today.slice(4);
    return out && out >= today && out <= max ? out : '';
  }
  // The line under the spec page's title: the event type, the day and the time of day ("בת מצווה · 20 בינואר · ערב").
  // s: { eventType, date (YYYY-MM-DD), time ('morning'|'day'|'evening') }; any of them may be missing.
  const TIME_HE = { morning: 'בוקר', day: 'צהריים', noon: 'צהריים', evening: 'ערב' }; // the chat asks בוקר, צהריים or ערב and keeps צהריים as day (release 9)
  // whenText is eventFacts' "בחורף, בערב": its first part is the season unless the customer gave only a time of day
  const seasonWord = w => { const f = String(w || '').split(', ')[0].trim(); return f && !/^(בבוקר|ביום|בערב)$/.test(f) ? txt(f, 20) : ''; };
  // the season as a plain noun, like the time of day beside it ("אירוע חברה · חורף · ערב", UX RU/AR walk 26.12)
  const SEASON_NOUN = { 'בקיץ': 'קיץ', 'בחורף': 'חורף', 'באביב': 'אביב', 'בסתיו': 'סתיו', 'באביב או בסתיו': 'אביב או סתיו' };
  // t: the screens' translator for each part (index.html passes tu); the download and the rep's copy pass none
  function headline(s, t) {
    s = s || {};
    const d = /^\d{4}-(\d{2})-(\d{2})$/.exec(s.date || ''), m = d ? +d[1] : 0;
    const mo = +s.month >= 1 && +s.month <= 12 ? MONTHS[s.month - 1][0] : ''; // the month the customer told the chat ("בתחילת נובמבר"), UX night 27.12
    const day = m >= 1 && m <= 12 ? `${+d[2]} ב${MONTHS[m - 1][0]}` : mo || SEASON_NOUN[seasonWord(s.whenText)] || seasonWord(s.whenText); // no day picked yet: the season the customer told the chat ("בחורף")
    return [txt(s.eventType && kindShown(s.eventType), 60), day, TIME_HE[s.time] || ''].filter(Boolean).map((p) => (t ? t(p) : p)).join(' · ');
  }
  // The order's note joins the customer's own words with the app's labels (chat/chat.js finishChat: "שאלה מהשיחה:", the
  // count typed below the minimum, "יותר מ-100 אורחים"; index.html SOFT_NOTE). On the downloaded file the customer reads
  // their own words once and none of the labels; the rough-date sentence gets a line of its own, in their language. The
  // rep mail keeps the labels (deliver.ts noteParts) to put the questions on top. Spec, 28.12.
  const NOTE_SOFT = 'התאריך משוער, עוד לא סגרנו יום.', NOTE_SOFT_RE = /^\s*התאריך משוער, עוד לא סגרנו יום\.?\s*/, NOTE_OPEN_RE = /^\s*התאריך עוד פתוח\.?\s*/;
  // When, as the chat asks it (release 9): "בערך 12.6.2027, בצהריים", "12.6.2027, בערב" or "התאריך עוד פתוח" (the same words as the
  // mails, deliver.ts dateLabel). s: { dateText, time, note, dateSoft, date_open }; t translates each word, the date stays as it is.
  const WHEN_TIME = { morning: 'בבוקר', day: 'בצהריים', noon: 'בצהריים', evening: 'בערב' };
  function whenLine(s, t, L) {
    s = s || {}; t = t || ((x) => x);
    if (s.date_open || NOTE_OPEN_RE.test(s.note || '')) return t('התאריך עוד פתוח');
    if (!s.dateText) return '';
    const tm = Object.prototype.hasOwnProperty.call(WHEN_TIME, s.time) ? t(WHEN_TIME[s.time]) : '', d = s.dateSoft || NOTE_SOFT_RE.test(s.note || '') ? `${t('בערך')} ${s.dateText}` : s.dateText;
    return [d, tm].filter(Boolean).join(L === 'ar' ? '، ' : ', ');
  }
  function noteShown(note) {
    return String(note || '').replace(NOTE_OPEN_RE, '').replace(NOTE_SOFT_RE, '').replace(NOTE_OPEN_RE, '').split(/\s*(?=שאלה מהשיחה:|מספר האורחים שנכתב בשיחה:|יותר מ-100 אורחים)/)
      .map((p) => p.trim()).filter((p) => p && !/^מספר האורחים שנכתב בשיחה:/.test(p) && !/^יותר מ-100 אורחים[.\s]*$/.test(p))
      .map((p) => p.replace(/^שאלה מהשיחה:\s*/, '')).filter(Boolean).join(' ');
  }
  // The newest answer in the chat that names a date wins ("בעצם ב-20 במאי").
  function dateFromAnswers(answers, todayIso) {
    const a = Array.isArray(answers) ? answers : [];
    for (let i = a.length - 1; i >= 0; i--) { const v = dateOf(a[i] && (a[i].a != null ? a[i].a : a[i]), todayIso); if (v) return v; }
    return '';
  }

  const api = { thumbSrc, THUMB_WAIT, whenLine, noteShown, joinNames, SAVE_HELP, PAGE_HELP, SHARE_WORDS, DOC_STEPS, guestsIn, SAVE_JS, inApp, shareFile, fileName, whiteName, unitNb, sizeText, largeNoteText, setLang, setUiLang, setName, ROOM_NOTE, ROOM_NOTE_SAMPLE, headline, nameText, SAME_AS_SCREEN, COLOR_HE, dateOf, dateFromAnswers, setsOf, annotate, forCustomer, forCustomerLines, fromEngine, GROUPS, GROUP_NAMES, reasonFor, listHTML, rowHTML, documentHTML, download, qtyText, css, DL_ICON, SITE_MORE_NOTE };
  if (typeof window !== 'undefined') { window.CaesarSpec = api; if (document.readyState !== 'loading') css(); else document.addEventListener('DOMContentLoaded', css); }
  api.heLeft = heLeft; // own line, so it merges beside other changes to the list above (spec night 29.12)
  if (typeof module !== 'undefined') module.exports = api;
})();
