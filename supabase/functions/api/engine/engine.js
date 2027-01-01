// Caesar quantity engine. Pure: event in, full equipment list out. Every number comes from rules.json
// (the CEO's questionnaire); names and photos come from catalog.json. Contract: contract.md in the project files.
// Folder engine/: this file, rules.json (every number) and catalog.json (names, photos). Loaded by index.html as engine/engine.js; tests require it from tests/.
(function (root) {
  'use strict';
  let RULES = null, CAT = null, loading = null;

  function load(base) {
    if (RULES && CAT) return Promise.resolve();
    if (!loading) {
      const b = base || '';
      const get = f => fetch(b + f, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); });
      loading = Promise.all([get('rules.json'), get('catalog.json')]).then(([r, c]) => { RULES = r; CAT = c.items; })
        .catch(e => { loading = null; throw e; });
    }
    return loading;
  }
  function use(rules, catalog) { RULES = rules; CAT = catalog.items || catalog; }
  // one test for "is this a catalog piece": the catalog's own keys only, so "constructor", "toString" or "__proto__" from a page
  // (want, table, chair, hand_qty) never pass as a piece through the object's built-in names (code's review, 28.12)
  // the same for any rules map read with a word from the page (an event kind, a holiday): own keys only
  const own = (m, k) => (m && typeof k === 'string' && Object.prototype.hasOwnProperty.call(m, k)) ? m[k] : undefined;
  const inCat = id => typeof id === 'string' && !!CAT && Object.prototype.hasOwnProperty.call(CAT, id);

  const up = x => Math.ceil(x - 1e-9);
  const has = (list, v) => !list || list.includes(v || '');
  const matches = (when, ev) => !when || Object.keys(when).every(k => has(when[k], ev[k]));
  const byStyle = (map, style) => {
    const s = String(style || '');
    const k = Object.keys(map).find(w => w !== 'default' && s.includes(w));
    return map[k || 'default'];
  };

  function compute(input) {
    if (!RULES || !CAT) throw new Error('CaesarEngine.load() first');
    const R = RULES, ev = Object.assign({}, input.event || {});
    const guests = Math.max(1, Math.min(1000, Math.round(+input.guests || 0) || 1));
    const off = new Set(input.off || []), fits = input.fits || {};
    const want = (input.want || []).filter(id => inCat(id) && !off.has(id));
    const lines = [], removed = [], assumptions = [];
    const spare = 1 + (R.spare_pct || 0) / 100;
    // (13.12) a known event date decides the season: rules.season_by_month (May to October summer, November to April winter).
    // It wins over the season the customer answered, so a December event answered "summer" gets no fans.
    let season_from = ev.season ? 'answer' : '';
    let dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof input.date === 'string' ? input.date : '');
    // a day that doesn't exist (30 February, month 13) is no date: the season then comes from the answer or the holiday
    if (dm) { const d = new Date(Date.UTC(+dm[1], +dm[2] - 1, +dm[3])); if (d.getUTCMonth() !== +dm[2] - 1 || d.getUTCDate() !== +dm[3]) dm = null; }
    const bym = R.season_by_month || {}, fromDate = dm && Object.keys(bym).find(k => (bym[k] || []).includes(+dm[2]));
    if (fromDate) {
      const SN = { summer: 'קיץ', winter: 'חורף', mid: 'אביב או סתיו' };
      if (ev.season && ev.season !== fromDate) assumptions.push(`לפי תאריך האירוע (${+dm[3]}.${+dm[2]}) זה אירוע ${own(SN, fromDate) || fromDate}, ולא ${own(SN, ev.season) || ev.season} כמו שנאמר בשיחה.`);
      ev.season = fromDate; season_from = 'date';
    } else if (!ev.season && ev.holiday && own(R.season_by_holiday, ev.holiday)) {
      // (13.12) no date and no season answered: the holiday's usual month (chat/words.js HOLIDAYS, same seasons).
      // Order: an exact date, then the customer's season answer, then the holiday.
      ev.season = own(R.season_by_holiday, ev.holiday); season_from = 'holiday';
    }
    // what the customer chose: the table and chair on screen, and the extras they tapped themselves (input.mine).
    // Extras the style or the AI turned on are shown on screen too, but count as added by us, not as the customer's pick.
    const mine = Array.isArray(input.mine) ? new Set(input.mine) : null;
    // (release 12, short chat) what the chat filled in without asking: event.guessed ["setting", "seating"]. A place that is only guessed
    // adds nothing that depends on it (heaters, umbrellas): those come back in `offers`, at the count the rule would add, for the customer
    // to add with + . When the customer said it, or the photo reading did, the field doesn't name it and the CEO's ratio applies as written.
    const guessed = new Set((Array.isArray(ev.guessed) ? ev.guessed : []).filter(k => k === 'setting' || k === 'seating'));
    const placeGuessed = guessed.has('setting') && !!ev.setting;
    const offers = [];
    // the extras the customer's own words asked for in the chat's wish answer (input.asked, from the chat's S.xWish): the reason says so,
    // and like a tap of their own, a comfort piece they asked for in words stays even when its rule's time or place doesn't fit
    const asked = new Set(Array.isArray(input.asked) ? input.asked : []);
    const ownPick = id => !mine || mine.has(id);
    const picked = new Set([input.table, input.chair].filter(id => inCat(id)).concat(want.filter(id => ownPick(id) || asked.has(id)))); // what they asked for in words is theirs too: it shows under "מה שבחרתם", not "הוספנו" (UX round 9)

    // a drinks bar is bar, bar-white, bar-greek...; never a bar stool or a high bar table (hibar)
    const DRINKS_BAR = /^bar(-(?!stool)|$)/;
    const offBar = [...off].some(id => DRINKS_BAR.test(id));
    // a number of bars the customer named ("בר אחד", "שני ברים"), passed by the chat as asked_qty: { bar: 1 }. Their number wins over the ratio.
    const askedQty = input.asked_qty && typeof input.asked_qty === 'object' ? input.asked_qty : {};
    const barNamed = (() => { for (const [id, n] of Object.entries(askedQty)) if (DRINKS_BAR.test(id) && Number.isInteger(n) && n > 0 && n <= 100) return n; return 0; })();
    // (release 10, design's shop list) a count the customer set with − and + on a card: hand_qty { id: n }, a whole number 0 to 5000 (28.12: above our own top count, 3150 plates at 1000 guests, so − and + work on every line)
    // for a catalog id. It wins over every rule, 0 takes the line off, and the reason says they set it, with our own number beside it.
    const hand = new Map();
    if (input.hand_qty && typeof input.hand_qty === 'object' && !Array.isArray(input.hand_qty))
      for (const [id, n] of Object.entries(input.hand_qty).slice(0, 80)) if (inCat(id) && Number.isInteger(n) && n >= 0 && n <= 5000) hand.set(id, n);
    { const to = R.no_model && typeof input.table === 'string' && own(R.no_model, input.table); // (30.12) a saved count of a table that is no model goes to its stand-in
      if (to && inCat(to) && hand.has(input.table)) { if (!hand.has(to)) hand.set(to, hand.get(input.table)); hand.delete(input.table); } }
    const handSet = new Set();   // ids already placed at the customer's count, so a second rule adds nothing on top
    const seatingRule = rule => /^per_table\./.test(rule || '') || rule === 'spare_pct' || (layout === 'bar' && /^bar_table/.test(rule || ''));
    const add = (id, qty, reason, rule, extra) => {
      if (!qty || qty <= 0) return;
      const c = (inCat(id) && CAT[id]) || { name: id, group: 'service', pictured: true };
      // "בלי בר": a drinks bar the customer took off takes every bar model with it, so the ratio doesn't bring one back in the style's model
      if (off.has(id) || (offBar && DRINKS_BAR.test(id))) { removed.push({ id, name: c.name, reason: 'הלקוח הסיר' }); return; }
      // fits never takes away the seating itself (the dining tables and their chairs, or the high bar tables of a standing event):
      // without it the list would keep chairs and cloths with no table (sanity sweep 13.12, latent). A rep sizes a tight place.
      if (own(fits, id) === false && !seatingRule(rule)) { removed.push({ id, name: c.name, reason: 'אין מקום בתמונה' }); return; }
      if (hand.has(id)) {
        if (handSet.has(id)) return;
        handSet.add(id);
        // (release 10, design + viz) a 0 the customer set takes the line off, the dining tables and chairs too: tables and chairs then
        // read 0 (never missing, so nothing falls back to a default count), and the rep reads a line about it (section 2 below)
        const n = hand.get(id);
        if (n === 0) { removed.push({ id, name: c.name, reason: 'הלקוח הסיר' }); return; }
        reason = rule === 'hand' ? `${n} כמו שקבעתם` : `${n} כמו שקבעתם (לפי החישוב שלנו: ${qty})`;
        qty = n;
        extra = Object.assign({}, extra, { origin: 'picked', hand: true });
      }
      const prev = lines.find(l => l.id === id);
      if (prev) { prev.qty += qty; prev.reason += '; ' + reason; return; }
      lines.push(Object.assign({
        id, qty, group: c.group, name: c.name, unit: c.unit || '', reason, rule,
        origin: picked.has(id) ? 'picked' : 'auto',
        pictured: c.pictured !== false, optional: false, img: c.img || null, source_url: c.source_url || null
      }, extra || {}));
    };

    // 1. who sits at a table
    let profile = own(R.kind_profile, ev.kind) || R.kind_profile.other || 'home';
    if (ev.seating === 'standing') profile = 'reception';
    // "some sit, some stand": the standing share, for every kind of event (weddings and holidays too)
    if (ev.seating === 'mixed') profile = 'mixed';
    let pct = own(R.seat_pct, profile) ?? R.seat_pct.reception;
    if (ev.seating === 'full' || (R.served_full_seating && ev.food === 'served' && !ev.seating)) pct = 100;   // a served meal seats everyone (CEO meal kit)
    const layout = ev.layout || 'rows';
    // small events seat everyone (CEO kits), unless the customer said that most stand or that it's a mix
    const basePct = pct;
    const smallAll = n => n <= (R.small_full_seating_max || 0) && layout !== 'bar' && !['standing', 'mixed'].includes(ev.seating);
    // seated at a size n by the rules alone: the share, everyone at a small event, and everyone when fewer than alt_min would stand
    const rawSeated = n => {
      if (layout === 'bar') return 0;
      const s = smallAll(n) ? n : up(n * basePct / 100);
      return n - s > 0 && n - s < (R.alt_min || 0) ? n : s;
    };
    // (29.12, Noam: "כמות המשתתפים זה כמות היושבים בשולחן ללא יוצא מן הכלל השולחנות בר והספות זה תמיד בנוסף") up to max_guests
    // every guest has a seat at a dining table, at every kind of event, standing, mixed and bar layouts too. The old share (seat_pct,
    // small_full_seating_max, alt_min, seat_never_drops) still sizes the bar tables and lounge corners, which now come on top of the seats.
    // Over max_guests the old rule stays until Noam answers.
    const seatAll = !!R.seat_all && !(R.max_guests && guests > R.max_guests);
    if (!seatAll && smallAll(guests) && pct < 100) {
      pct = 100; assumptions.push(`באירוע עד ${R.small_full_seating_max} אורחים כולם יושבים ליד שולחנות, כמו בחבילות של קיסר.`);
    }
    // (13.12, coordinator's call after the sanity sweep) one more guest never takes chairs away: at least as many sit as at any
    // smaller size. Without it 31 guests seated 22 where 30 seated 30, and a bar mitzvah of 100 seated 95 where 99 seated 99.
    // The few who then stand (under alt_min) get bar tables, not a lounge corner (section 3).
    let seated = rawSeated(guests);
    if (R.seat_never_drops && layout !== 'bar' && basePct < 100) {
      let most = 0;
      for (let n = 1; n < guests; n++) most = Math.max(most, rawSeated(n));
      if (most > seated) {
        seated = Math.min(guests, most);
        if (!seatAll) assumptions.push(`ליד שולחנות יושבים ${seated} אורחים, לא פחות ממה שהיה יושב באירוע קטן יותר.`);
      }
    }
    // extra: how many the old share would have had standing; it sizes the bar tables and lounge corners on top of the seats
    const extra = guests - seated;
    if (seatAll) { seated = guests; pct = 100; }
    else if (R.seat_all) seated = Math.max(seated, Math.min(guests, R.max_guests));   // over max_guests: at least the list's max_guests sit (Noam 20:53, "להשאיר עד 100")
    // (1.1.2027, Noam: "אני לא רוצה שולחנות עם אורחים, אני רוצה שהכל יהיה פינות עם ספות") event.seating 'lounge', only on the
    // customer's own wish: no dining tables or chairs, lounge corners that seat every guest (section 3). Every other case keeps a table seat each.
    const loungeOnly = ev.seating === 'lounge' && !guessed.has('seating') && layout !== 'bar' && !!R.lounge_corner; // never a guess (code's review)
    if (loungeOnly) { seated = 0; pct = 0; }
    const alt = guests - seated;
    if (!seatAll && ev.seating === 'mixed' && layout !== 'bar') assumptions.push(alt > 0
      ? `הנחנו שכ-${seated} מתוך ${guests} האורחים יושבים ליד שולחנות, כי חלק יושבים וחלק עומדים.`
      // so few would stand that a chair for everyone is simpler: the note shouldn't say "10 of 10, because some stand"
      : `חלק מהאורחים עומדים, אבל הם מעטים, אז יש כיסא ליד שולחן לכל ${guests} האורחים.`);
    const over_max = !!R.max_guests && guests > R.max_guests;
    if (over_max) assumptions.push(`קיסר עושה אירועים עד ${R.max_guests} אורחים. בקשה גדולה יותר עוברת לנציג.`);

    // 2. dining tables and chairs
    // (30.12, 10 a table) a table that cannot sit 10 is no model any more (rules no_model: the Louis 120); an event saved with it, or the
    // chat's pick of it, gets the nearest model that does, and says so
    const noModel = R.no_model && typeof input.table === 'string' && own(R.no_model, input.table);
    const table = noModel && inCat(noModel) ? noModel : inCat(input.table) ? input.table : R.defaults.table;
    if (noModel && inCat(noModel)) assumptions.push(`${CAT[input.table] ? CAT[input.table].name : input.table} לא מושיב 10, אז במקומו ${CAT[noModel].name}, 10 לשולחן.`);
    const chair = inCat(input.chair) ? input.chair : R.defaults.chair;
    const per = own(R.per_table, table) || R.per_table_default;
    let tables = 0, chairs = 0;
    if (seated > 0) {
      tables = up(seated / per);
      chairs = up(seated * spare);
      // (30.12, Noam: "תמיד מקום בשולחן וכיסאות ל20 ולא פחות מזה") under seat_all a table or chair count the customer set above 0 that seats
      // fewer than the guests is raised to seat them all; a 0 (they took the piece off) stays theirs, with the rep's line below
      if (seatAll) for (const [id, need, what] of [[table, tables, 'שולחנות'], [chair, seated, 'כיסאות']]) {
        const n = hand.get(id);
        if (n > 0 && n < need) { hand.delete(id); assumptions.push(`${n} ${what} לא מספיקים ל-${seated} האורחים, אז יש ${id === chair ? chairs : need} ${what}, כדי שלכל אורח יהיה מקום ליד שולחן.`); }
      }
      add(table, tables, `${seated} אורחים ליד שולחנות, עד ${per} לשולחן`, 'per_table.' + table);
      add(chair, chairs, `כיסא לכל אחד מ-${seated} היושבים ליד שולחן, ועוד ${R.spare_pct}% רזרבה`, 'spare_pct');
      // a count the customer set is what goes out: the cloths follow it, and the rep reads a line when it seats fewer than we would
      const tq = (lines.find(l => l.id === table) || { qty: 0 }).qty, cq = (lines.find(l => l.id === chair) || { qty: 0 }).qty;
      if (hand.has(table)) { if (tq === 0) assumptions.push(`בחרתם בלי שולחנות אוכל, אז ${seated} היושבים לא מקבלים שולחן. הנציג יעבור על זה איתכם.`); else if (tq * per < seated) assumptions.push(`${tq === 1 ? 'נבחר שולחן אחד, שמושיב' : `נבחרו ${tq} שולחנות, שמושיבים`} עד ${tq * per} מתוך ${seated} היושבים. הנציג יעבור על זה איתכם.`); tables = tq; }
      if (hand.has(chair)) { if (cq === 0) assumptions.push(`בחרתם בלי כיסאות ליד השולחנות. הנציג יעבור על זה איתכם.`); else if (cq < seated) assumptions.push(`${cq === 1 ? 'נבחר כיסא אחד' : `נבחרו ${cq} כיסאות`} ל-${seated} היושבים. הנציג יעבור על זה איתכם.`); chairs = cq; }
      // round tables can't be joined end to end (rules.round_tables): with a long-table request they stay in regular rows, and the note says so
      const round = (R.round_tables || []).includes(table), tl = lines.find(l => l.id === table);
      if (layout === 'long' && tl && !round) tl.reason += ', מחוברים לשולחן ארוך אחד';
      if (layout === 'long' && tl && round) assumptions.push('שולחנות עגולים לא מתחברים לשולחן ארוך, אז הם מסודרים בשורות רגילות.');
    }

    // 3. the guests who are not at a dining table: lounge corners and high bar tables
    const bt = R.bar_table, lc = R.lounge_corner;
    // (1.1.2027, Noam "תוסיף עוד פינות לאונג׳") input.lounge: how many lounge corners, each ONE set; left out, the rule decides as before
    const loungeN = Number.isInteger(input.lounge) && input.lounge >= 0 && input.lounge <= 20 ? input.lounge : null;
    const setPiece = id => !!lc && (id in lc.items || Object.values(lc.swap || {}).some(a => a.includes(id)) || !!(R.lounge_low && id in R.lounge_low.items));
    if (loungeN !== null) for (const id of [...hand.keys()]) if (setPiece(id)) hand.delete(id);
    let loungeSets = 0, loungeIds = [];
    const setReason = n => `${n === 1 ? 'פינת ישיבה אחת' : `${n} פינות ישיבה`}, כמו שביקשתם, בנוסף לכיסא ליד שולחן לכל אחד מ-${guests} האורחים`;
    const setItems = lowSet => { const sw = lc.swap || {}, it = {}; for (const [id, q] of Object.entries(lowSet ? R.lounge_low.items : lc.items)) it[(sw[id] || []).find(a => want.includes(a)) || id] = q; return it; };
    // (29.12) a memorial (אזכרה, שבעה, גילוי מצבה), found by the customer's own words for the event: no drinks bar and no lounge
    // corner by itself (rules.memorial). Only when the chat found no known kind. One the customer asked for or picked stays.
    const memorial = !!(R.memorial && R.memorial.text) && (!ev.kind || ev.kind === 'other') && new RegExp(R.memorial.text, 'i').test(String(ev.kind_text || ev.kind_name || ''));
    if (layout === 'bar') {
      const n = up(guests / bt.per);
      add(bt.table, n, `אירוע עמידה: שולחן בר לכל ${bt.per} אורחים`, 'bar_table');
      const more = up(guests / bt.stools_per) - n * bt.stools_included;
      if (more > 0) add(bt.stool, more, `כיסא בר לכל ${bt.stools_per} אורחים, מעבר ל-${bt.stools_included} שמגיעים עם כל שולחן`, 'bar_table.stools');
    } else if (loungeOnly) {
      const n = loungeN !== null ? loungeN : up(guests / (lc.seats || 5));
      loungeSets = n; loungeIds = Object.keys(setItems(false));
      if (n === 0) for (const id of loungeIds) removed.push({ id, name: (CAT[id] || {}).name || id, reason: 'הלקוח הסיר' });
      for (const [id, q] of Object.entries(setItems(false))) add(id, n * q, loungeN !== null ? `${n === 1 ? 'פינת ישיבה אחת' : `${n} פינות ישיבה`}, כמו שביקשתם` : `בלי שולחנות אורחים, כמו שביקשתם: פינת ישיבה ל-${lc.seats || 5} אורחים, ${n} פינות ל-${guests} האורחים`, 'lounge_corner.only');
      assumptions.push(n * (lc.seats || 5) >= guests ? `ביקשתם בלי שולחנות אורחים, אז כל ${guests} האורחים יושבים בפינות ישיבה עם ספות וכורסאות.`
        : `ביקשתם בלי שולחנות אורחים. ${n === 1 ? 'פינת ישיבה אחת מושיבה' : `${n} פינות ישיבה מושיבות`} כ-${n * (lc.seats || 5)} מתוך ${guests} האורחים, והשאר עומדים.`);
    } else if (extra > 0) {
      const alt = extra, onAll = `, בנוסף לכיסא ליד שולחן לכל אחד מ-${guests} האורחים`;
      // fewer than alt_min standing (only after seat_never_drops): bar tables only. With next_at, a new corner only when at
      // least next_at are left over past the last full corner (25 away: 1 corner, 30: 2), so one guest doesn't add a sofa
      const sw0 = lc.swap || {}, cornerPiece = id => id in lc.items || Object.values(sw0).some(a => a.includes(id));
      const keepCorner = !memorial || [...asked].some(cornerPiece) || want.some(id => cornerPiece(id) && (!mine || mine.has(id)));
      const corners = loungeN !== null ? loungeN : alt < (R.alt_min || 0) || !keepCorner ? 0 : lc.next_at ? Math.max(1, Math.floor(alt / lc.per) + (alt % lc.per >= lc.next_at ? 1 : 0)) : up(alt / lc.per);
      const sw = lc.swap || {}, isCorner = id => id in lc.items || Object.values(sw).some(a => a.includes(id));
      const low = R.lounge_low && R.lounge_low.kinds.includes(ev.kind) && !want.some(isCorner);
      const items = {};   // a wanted model of the same piece replaces the corner's default (e.g. sofa instead of sofam)
      for (const [id, q] of Object.entries(lc.items)) items[(sw[id] || []).find(a => want.includes(a)) || id] = q;
      const wishCorner = [...asked].some(isCorner);   // the customer's own words asked for a lounge: the count still follows the rule, the reason says they asked (UX finding E)
      loungeSets = corners; loungeIds = Object.keys(low ? R.lounge_low.items : items);
      if (loungeN !== null) { if (loungeN === 0) for (const id of loungeIds) removed.push({ id, name: (CAT[id] || {}).name || id, reason: 'הלקוח הסיר' }); else for (const [id, q] of Object.entries(low ? R.lounge_low.items : items)) add(id, loungeN * q, setReason(loungeN), 'lounge_corner.count'); }
      else for (const [id, q] of Object.entries(low ? R.lounge_low.items : items)) add(id, corners * q, low ? `${seatAll ? `ישיבה נמוכה${onAll}` : `ישיבה נמוכה לכל ${lc.per} אורחים שלא ליד שולחן (${alt})`}, כמו שמציעים באירוע כזה` : `${wishCorner ? 'לפי מה שביקשתם: ' : ''}${seatAll ? `פינת ישיבה${onAll}` : `פינת ישיבה לכל ${lc.per} אורחים שלא ליד שולחן (${alt})`}`, low ? 'lounge_low' : 'lounge_corner');
      const n = up(alt / bt.per);
      add(bt.table, n, seatAll ? `שולחן בר${onAll}` : `שולחן בר לכל ${bt.per} אורחים שלא ליד שולחן (${alt})`, 'bar_table');
      const more = up(n * bt.per / bt.stools_per) - n * bt.stools_included;
      if (more > 0) add(bt.stool, more, `${bt.per / bt.stools_per} כיסאות בר לכל שולחן בר, ${bt.stools_included} כבר מגיעים איתו`, 'bar_table.stools');
    }

    if (loungeN !== null && !loungeIds.length && lc) {
      loungeSets = loungeN; loungeIds = Object.keys(setItems(false));
      if (loungeN === 0) { for (const id of loungeIds) if (want.includes(id)) removed.push({ id, name: (CAT[id] || {}).name || id, reason: 'הלקוח הסיר' }); }
      else for (const [id, q] of Object.entries(setItems(false))) add(id, loungeN * q, setReason(loungeN), 'lounge_corner.count');
    }

    // 4. ratio items
    const q = (r) => r.per_event ? r.per_event : up(guests / r.per);
    const rt = R.ratios;
    // a kids' event (by the event type the customer gave): soft-drink cups instead of wine glasses, and the bar serves soft drinks only
    const KR = R.kids_event;
    // an age the customer wrote decides ("יום הולדת 8" is, "יום הולדת 40 עם הילדים" is not); with no age, kid words count
    // unless they say the kids come along with grown-ups ("גם ילדים", "עם הילדים", "ילדים ומבוגרים")
    const kids = !!KR && KR.kinds.includes(ev.kind) && (() => {
      const t = ev.kind_text || ev.kind_name || '';
      const ages = KR.age ? [...t.matchAll(new RegExp(KR.age, 'gi'))].map(m => +m[1]) : [];
      if (ages.length) return ages.every(a => a <= (KR.max_age || 12));
      return new RegExp(KR.text, 'i').test(t) && !(KR.mixed && new RegExp(KR.mixed, 'i').test(t));
    })();
    if (kids) assumptions.push(KR.note);
    if (matches(rt.buffet.when, ev)) add(byStyle(R.buffet_by_style, ev.style), q(rt.buffet), `מזנון לכל ${rt.buffet.per} אורחים`, 'ratios.buffet');
    else if (ev.food === 'light' && rt.buffet.light) {
      // (30.12, Noam: "תמיד זה הציב לי מזנונים ... לפי מה שצריך ולא אוטומטי") a buffet comes by itself only for a buffet meal; at light food
      // it is offered under "להוסיף עוד" (rules ratios.buffet.light_offer), and added once the customer takes it or asks for it
      const bm = byStyle(R.buffet_by_style, ev.style), wantIt = [bm, 'buffet'].some(id => asked.has(id) || (mine && mine.has(id)));
      if (rt.buffet.light_offer && !wantIt) offers.push({ id: bm, qty: rt.buffet.light, reason: 'כיבוד קל: מזנון אחד' });
      else add(bm, rt.buffet.light, 'כיבוד קל: מזנון אחד', 'ratios.buffet.light');
    }
    // a bar on screen is one of the bars the ratio asks for. The model follows the style (bar_by_style): the builder has one generic bar
    // ("bar", the rustic one), and it is on by default, so it must not turn a classic or Greek event's bars rustic (UX night pass, 12.12).
    // Only a specific model the customer picked or asked for (another bar-* id) is kept as is.
    const isDrinksBar = id => /^bar(-|$)/.test(id) && !/^barstool/.test(id);
    // a specific model they picked wins over the generic "bar" that is on by default, wherever it sits in want (spec 28.12)
    const wantBar = want.find(id => isDrinksBar(id) && id !== 'bar' && (ownPick(id) || asked.has(id))) || want.find(isDrinksBar);
    const ownBar = !!wantBar && (ownPick(wantBar) || asked.has(wantBar));
    // (28.12, spec) bar_pick: the engine piece behind a drinks bar the customer picked from Caesar's site list (its app id). It is
    // the model of the ratio's bars, never a bar on top of them; the screen and the server then drop the site piece as that same line.
    const barPick = typeof input.bar_pick === 'string' && isDrinksBar(input.bar_pick) && inCat(input.bar_pick) ? input.bar_pick : '';
    const barModel = barPick || (ownBar && wantBar !== 'bar' ? wantBar : byStyle(R.bar_by_style, ev.style));
    if (memorial) assumptions.push(R.memorial.note);
    // (30.12, Noam) a drinks bar comes by itself only when the customer asked for one, picked one or named a count (rules ratios.bar.ask_only);
    // otherwise the ratio's bars are offered under "להוסיף עוד", in the style's model, and taking one brings the ratio's count
    const barWanted = ownBar && (asked.has(wantBar) || !!(mine && mine.has(wantBar)));
    const barRule = matches(rt.bar.when, ev) && !(rt.bar.skip_kinds || []).includes(ev.kind) && !(memorial && !ownBar && !barNamed && !barPick);
    if (barRule && rt.bar.ask_only && !barWanted && !barNamed && !barPick) offers.push({ id: barModel, qty: q(rt.bar), reason: kids ? `בר לשתייה קלה בלבד לכל ${rt.bar.per} אורחים` : `בר משקאות לכל ${rt.bar.per} אורחים` });
    else if (barRule) add(barModel, barNamed || q(rt.bar), barNamed ? `${barNamed === 1 ? 'בר משקאות אחד' : `${barNamed} ברי משקאות`}, כמו שביקשתם` : (kids ? `בר לשתייה קלה בלבד לכל ${rt.bar.per} אורחים` : `בר משקאות לכל ${rt.bar.per} אורחים`) + (barPick ? ', בדגם שבחרתם' : ownBar ? (wantBar === 'bar' ? ', כמו שבחרתם, בדגם שמתאים לסגנון' : ', בדגם שבחרתם') : ''), 'ratios.bar', ownBar || barNamed || barPick ? { origin: 'picked' } : undefined);
    add('reception', q(rt.reception), 'שולחן קבלה אחד לכל אירוע', 'ratios.reception');
    const stations = lines.filter(l => (rt.bin.at_least_one_per || []).includes(l.group === 'buffet' ? 'buffet' : inCat(l.id) && /^bar(-|$)/.test(l.id) ? 'bar' : '')).reduce((a, l) => a + l.qty, 0);
    const bins = Math.max(q(rt.bin), stations);
    // the reason names only the stations that are really in the list (UX round 6)
    const at = [lines.some(l => l.group === 'buffet') && 'מזנון', lines.some(l => /^bar(-|$)/.test(l.id)) && 'בר משקאות'].filter(Boolean).join(' ו');
    add('bin', bins, bins > q(rt.bin) ? `פח עץ ליד כל ${at}` : at ? `פח לכל ${rt.bin.per} אורחים: ליד כל ${at}, ועוד ברחבי האירוע` : `פח לכל ${rt.bin.per} אורחים, ברחבי האירוע`, 'ratios.bin');
    // a place that is only guessed offers what hangs on it, and adds it only when the customer picked it, asked for it or set a count
    const byPlace = (id, when) => placeGuessed && !!when && !!when.setting && !(mine && mine.has(id)) && !asked.has(id) && !hand.has(id);
    // (29.12, UX for the rep) a piece the list only offers that the customer took with + (it is in mine): its reason says they added it,
    // and it is theirs (origin picked), so the summary, both mails and the file list it under what they chose, not under what we added
    const TOOK = 'הוספתם בעצמכם. ', took = (id, offered) => offered && !!mine && mine.has(id) && !asked.has(id) && !hand.has(id);
    const addOrOffer = (id, n, why, src, when) => byPlace(id, when) ? offers.push({ id, qty: n, reason: why, place: true })
      : took(id, placeGuessed && !!when && !!when.setting) ? add(id, n, TOOK + why, src, { origin: 'picked' }) : add(id, n, why, src);
    // (29.12) heaters in the two edge months (rules.ratios.heater.edge: April, November) at a morning or noon event: offered, not added,
    // unless the customer picked, asked for or counted them. The month is the date's, or input.month when only a month was said.
    const evMonth = dm ? +dm[2] : (Number.isInteger(input.month) && input.month >= 1 && input.month <= 12 ? input.month : 0);
    const he = rt.heater.edge, edgeTime = !!he && (he.months || []).includes(evMonth) && (he.time || []).includes(ev.time);
    const heatEdge = edgeTime && !(mine && mine.has('heater')) && !asked.has('heater') && !hand.has('heater');
    if (matches(rt.umb.when, ev)) addOrOffer('umb', q(rt.umb), `אירוע יום בחוץ: שמשיה לכל ${rt.umb.per} אורחים`, 'ratios.umb', rt.umb.when);
    if (matches(rt.heater.when, ev)) {
      const why = `אירוע בחוץ בחודשים הקרירים: פטריית חימום לכל ${rt.heater.per} אורחים`;
      if (heatEdge) { offers.push({ id: 'heater', qty: q(rt.heater), reason: why }); assumptions.push(he.note); }
      else if (took('heater', edgeTime) && !byPlace('heater', rt.heater.when)) add('heater', q(rt.heater), TOOK + why, 'ratios.heater', { origin: 'picked' });
      else addOrOffer('heater', q(rt.heater), why, 'ratios.heater', rt.heater.when);
    }
    if (matches(rt.fan.when, ev)) add('fan', q(rt.fan), `אירוע בחודשים החמים: מאוורר לכל ${rt.fan.per} אורחים`, 'ratios.fan');
    if (!ev.season) assumptions.push('לא ידוע אם האירוע בקיץ או בחורף, לכן לא נוספו מאווררים או פטריות חימום.');
    if (!ev.setting) assumptions.push('לא ידוע אם האירוע בפנים או בחוץ.');

    // 4b. what the customer asked for in words: at least one of each
    // an extra the style or the AI turned on says so, and shows under what we added
    // a comfort piece the style brings (umbrella, heater, fan) keeps its own rule's when: no umbrella at an evening or indoor event (UX round 7)
    const comfortRule = id => ['umb', 'heater', 'fan'].includes(id.split('-')[0]) ? rt[id.split('-')[0]] : null;
    const fitsEvent = id => ownPick(id) || asked.has(id) || !comfortRule(id) || matches(comfortRule(id).when, ev);
    // a drinks bar comes from the bar ratio above; one the customer picked or asked for at an event with no bar ratio comes once, in the style's model.
    // A bar on screen that nobody picked (on by default) adds no bar of its own (UX night pass, 12.12).
    const hasBar = lines.some(l => isDrinksBar(l.id));
    // a high bar table is for guests who stand: when everyone sits at a dining table, one that nobody picked or asked for stays out (UX night pass, 12.12)
    const barTableId = bt && bt.table;
    const standFor = id => !(id === barTableId && extra === 0 && layout !== 'bar') || ownPick(id) || asked.has(id);
    for (const id of want) {
      if (lines.some(l => l.id === id) || !fitsEvent(id) || !standFor(id)) continue;
      if (loungeN !== null && setPiece(id)) continue; // (1.1.2027) the set's count is input.lounge
      // (next release, coordinator) a bar they picked or asked for at an event whose rule adds none (a family meal, no food) comes by the
      // CEO's ratio, one for every rt.bar.per guests, not a single bar for 120 guests. Never on top of a bar the ratio already put on the list.
      // A number they named (asked_qty) wins over the ratio here too.
      if (isDrinksBar(id)) { if (!hasBar && (ownPick(id) || asked.has(id))) add(id === 'bar' ? byStyle(R.bar_by_style, ev.style) : id, barNamed || q(rt.bar), barNamed ? `${barNamed === 1 ? 'בר משקאות אחד' : `${barNamed} ברי משקאות`}, כמו שביקשתם` : `${kids ? `בר לשתייה קלה בלבד לכל ${rt.bar.per} אורחים` : `בר משקאות לכל ${rt.bar.per} אורחים`}, ${mine && mine.has(id) ? 'כמו שבחרתם' : 'לפי מה שביקשתם'}`, 'want', { origin: 'picked' }); continue; }
      const cr = comfortRule(id);
      if (cr && byPlace(id, cr.when)) { offers.push({ id, qty: 1, reason: 'לפי סגנון האירוע', place: true }); continue; }
      add(id, 1, ownPick(id) ? 'בחרתם' : asked.has(id) ? 'לפי מה שביקשתם' : 'לפי סגנון האירוע', 'want');
    }

    // 5. tablecloths
    if (tables > 0) {
      if ((R.cloth_included || []).includes(table)) {
        // comes with its cloth: nothing extra to order
      } else if (input.cloth || (R.cloth_needed || []).includes(table)) {
        // cloth: true when the customer turned cloths on, 'style' when the chosen style brings them
        add('tablecloth', tables, input.cloth === 'style' ? 'מפה לכל שולחן, לפי סגנון האירוע' : input.cloth ? 'מפה לכל שולחן, לבקשת הלקוח' : 'השולחן הזה יוצא עם מפה', 'cloth', input.cloth === true ? { pictured: true, origin: 'picked' } : { pictured: true }); // cloths the customer turned on or asked for are theirs: "מה שבחרתם", not "הוספנו" (UX walk 26.12)
      }
    }

    // 6. tableware per diner
    let tablewareSet = null;   // which set the lines are: 'full' (a meal), 'light' (light refreshments) or 'none' (cups and napkins only); null when the customer took tableware out
    const autoWare = input.tableware === 'yes' || (input.tableware !== 'ask_only' && matches(R.tableware_auto_when, ev) && !!R.tableware_auto_when);
    if (input.tableware !== 'no') {
      const diners = up(guests * spare);
      // light refreshments: a small set (plate, fork, cups, napkin) instead of the full meal set;
      // no food at all (a toast): only cups and napkins, no plates or cutlery
      const ware = ev.food === 'none' && R.tableware_none ? R.tableware_none
        : ev.food === 'light' && R.tableware_light ? R.tableware_light : R.tableware;
      tablewareSet = ware === R.tableware_none ? 'none' : ware === R.tableware_light ? 'light' : 'full';
      // forks and knives: separate lines (today), or one cutlery-set line in their place when rules.cutlery is "set" (a question for Caesar)
      const asSet = R.cutlery === 'set' && inCat('cutlery-set');
      let setDone = false;
      for (const [w, n] of Object.entries(ware)) {
        if (asSet && (w === 'fork' || w === 'knife')) {
          if (setDone) continue;
          setDone = true;
          const k = Math.max(1, Math.round(Number(R.cutlery_set_per_diner) || 1));
          add('cutlery-set', diners * k, `${k} לכל סועד, ${guests} סועדים ועוד ${R.spare_pct}% רזרבה`, 'tableware.cutlery-set', { optional: !autoWare });
          continue;
        }
        const id = kids && KR.tableware_swap[w] || w;
        add(id, diners * n, `${n} לכל סועד, ${guests} סועדים ועוד ${R.spare_pct}% רזרבה`, 'tableware.' + id, { optional: !autoWare });
      }
    }

    // 7. a piece the customer set a count for that no rule put on the list (a + on a card): it comes at their count
    for (const [id, n] of hand) if (n > 0 && !handSet.has(id) && !lines.some(l => l.id === id)) add(id, n, '', 'hand');

    const order = ['tables', 'seating', 'lounge', 'bar', 'buffet', 'comfort', 'service', 'textile', 'tableware'];
    lines.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
    // over max_guests: one line that the rep sizes the large items on the list with the customer (rules.large_note, UX copy)
    let large_note = '';
    const ln = R.large_note;
    // big: the number the customer typed over the guest counter's top (index.html S.big; guests itself stays at the top, 100)
    const big = Math.round(+input.big || 0), overAsked = over_max || (!!R.max_guests && big > R.max_guests);
    if (overAsked && ln && ln.text) {
      const on = id => lines.some(l => l.qty > 0 && (l.id === id || l.id.startsWith(id + '-')));
      const names = (ln.items || []).filter(it => (it.ids || []).some(on)).map(it => it.name);
      const join = names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' ו' + names[names.length - 1];
      if (names.length) large_note = ln.text.replace('{max}', String(R.max_guests)).replace('{items}', join);
    }
    const offered = offers.filter(o => !lines.some(l => l.id === o.id) && !off.has(o.id));
    // (29.12, release 16, code + spec) only what a guessed place still offers is named: a heater the customer took while umbrellas are
    // offered leaves "...לכן לא נוספו שמשיות." The start stays the same, so the rep's mail drops it by prefix (deliver.ts, #1102).
    // An edge-month heater offer has its own note (rules heater.edge) and is not named here.
    const byP = offered.filter(o => o.place), pU = byP.some(o => /^umb(-|$)/.test(o.id)), pH = byP.some(o => /^heater(-|$)/.test(o.id));
    if (pU || pH) assumptions.push(`לא נשאל אם האירוע בפנים או בחוץ, לכן לא נוספו ${pU && pH ? 'שמשיות או פטריות חימום' : pU ? 'שמשיות' : 'פטריות חימום'}.`);
    for (const o of offers) delete o.place;
    return {
      v: 1, rules_version: R.version, profile, seat_pct: layout === 'bar' && !seatAll ? 0 : pct, large_note,
      event_type: ev.kind || '', season: ev.season || '', season_from, guests, over_max, seated, seated_guests: seated, alt, reserve_pct: R.spare_pct || 0,
      per_table: per, tables, chairs, lounge_sets: loungeSets, lounge_set: loungeIds, seating_lounge: loungeOnly, diners: up(guests * spare), tableware_set: tablewareSet,
      lines, removed, offers: offered, assumptions: assumptions.concat((R.pending || []).filter(p => !(over_max && p.includes(R.max_guests + ' אורחים')) && !(seatAll && /אחוז ישיבה/.test(p)))) // over the limit, the line above already says it
    };
  }

  // hand_qty / bar_pick: feature flags the page reads (design's shop list shows − and + only on an engine that takes hand_qty)
  const api = { load, use, compute, hand_qty: true, bar_pick: true, lounge: true, get rules() { return RULES; }, get catalog() { return CAT; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CaesarEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
