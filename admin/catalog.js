// Every piece Caesar rents, for the staff to run (Noam 29.12: "שקיסר יוכלו לנהל את האתר בלעדי להוסיף או להוריד ריהוט").
// The list is the repo's catalog (engine/site-catalog.json: 972 pieces from Caesar's site, and engine/catalog.json: the app's own
// pieces the calculation counts) with the staff's changes merged over it by engine's one loader (engine/catalog-source.js,
// CaesarCatalog), the same one the app and the server use, so this list is what the customer sees. Saves go through the admin
// actions catalog_* (supabase/functions/admin/catalog.ts). It runs in admin.html's scope (call, esc, $, say, ROLE, shrink, WHO
// and whoOk from admin/leads.js). The look is design's, by the agreed names: .ilist, .ichips/.ichip[aria-pressed]/.ichip.hid,
// .icount, .irows/a.irow (img, .t > b + small), .irow.off with span.tag, .iform, .idrop/.two, .fld, .hint, .sw, .lock, .hist,
// .idock, .iprev. No price anywhere (Noam 22.12).
'use strict';
// CATALOG_EDIT: false shows the list read-only (coordinator 29.12: if the customer side can't read the changes yet, a "saved"
// that never reaches the customer is worse than no button)
const CATALOG_EDIT = true;
const CG = { base: [], app: [], guard: {}, overlay: null, broken: false, log: [], g: '', q: '', hid: false, n: 60, open: '' };
// the same group names the customer reads in the spec (spec/spec.js GROUP_NAMES; coordinator 29.12)
const GHE = { tables: 'שולחנות', seating: 'ישיבה', lounge: 'פינות ישיבה', bar: 'בר', buffet: 'מזנונים', comfort: 'נוחות במקום', decor: 'עיצוב ואווירה', service: 'שירות ואירוח', textile: 'מפות וטקסטיל', tableware: 'כלי אוכל', kitchen: 'ציוד מטבח', custom: 'מבנים וחזיתות' };
const CAT_ERR = { stale: 'מישהו אחר שמר שינוי בינתיים. הרשימה עודכנה, אפשר לנסות שוב.', broken: 'קובץ השינויים לא נקרא. האפליקציה מציגה ללקוחות את הקטלוג המקורי. רק מנהל יכול להחזיר אותו לקטלוג המקורי.',
  guard: 'את הפריט הזה המחשבון צריך, ולכן אי אפשר להוריד אותו. צריך קודם לבחור לו מחליף.', name: 'חסר שם (לפחות 2 אותיות).', group: 'צריך לבחור קבוצה.', image: 'צריך תמונה, מהמצלמה או מהגלריה.',
  seats: 'כמה יושבים ליד השולחן: מספר שלם בין 2 ל-20.', price: 'אין מחירים בקטלוג.', photos_cap: 'הגעתם ל-100 תמונות היום. אפשר שוב מחר.', by: 'צריך להקליד את השם שלך קודם (בלשונית הלידים).',
  demo: 'בתצוגה עם פריטים לדוגמה אי אפשר לעשות את זה.', small: 'התמונה קטנה מדי. צלמו מקרוב יותר.', shape: 'התמונה צרה וארוכה מדי. צלמו את הפריט כולו, לא פנורמה.', manager: 'רק מנהל יכול לעשות את זה.', nothing: 'אין מה לבטל.' };
CAT_ERR.app_field = 'בפריט של האפליקציה אפשר לשנות רק שם ותמונה.';
const catErr = e => CAT_ERR[e.message] || why(e);

async function loadItems() {
  const [site, cat, rules, list] = await Promise.all([
    fetch('engine/site-catalog.json').then(r => r.json()), fetch('engine/catalog.json').then(r => r.json()), fetch('engine/rules.json').then(r => r.json()), call('catalog_list')]);
  CG.base = Array.isArray(site.items) ? site.items : Object.values(site.items || {});
  CG.app = Object.entries(cat.items || {}).map(([id, i]) => ({ id, name: i.name, group: i.group, img: i.img || '', app: true }));
  CG.guard = CaesarCatalog.guard(rules, cat);
  // a change to an app piece is logged under the app id; the row that shows it may be the site piece linked to it
  const rowOf = {}; for (const i of CG.base) { const l = Array.isArray(i.app_ids) && i.app_ids[0]; if (l && !rowOf[l]) rowOf[l] = i.id }
  Object.assign(CG, { overlay: list.overlay, broken: !!list.broken, log: (list.log || []).map(r => rowOf[r.id] ? { ...r, id: rowOf[r.id], target: r.id } : r) });
  drawItems();
}
// the list as the customer sees it, plus the hidden pieces (marked). Each row says where its change is written:
//  target: the id a save goes to (an app piece's own id for a row the customer sees as the app's piece)
//  appOnly: only the name and the photo can change (the app's own pieces; group, size and seats stay the app's)
//  keep: why it can't be hidden (one of the 35 a rule counts, engine's guard), or absent
function itemsAll() {
  const o = CG.overlay || { v: 0, hide: [], edit: {}, add: [], app: {} }, m = CaesarCatalog.merge(CG.base, { ...o, hide: [] }).items, hid = new Set(o.hide || []), ap = o.app || {};
  // a site piece linked to an app piece (71 of them) is the piece the customer sees as the app's: one row, and the app piece it
  // stands for is not listed again (coordinator 29.12: staff must not see the same chair twice)
  const appBy = Object.fromEntries(CG.app.map(i => [i.id, i])), covered = new Set(), linkOf = i => (Array.isArray(i.app_ids) ? i.app_ids : []).find(a => appBy[a]);
  const asApp = (row, a) => { const e = ap[a] || {}; return { ...row, name: e.name || appBy[a].name || row.name, ...(e.img ? { img: e.img, thumb: '' } : {}), off: !!e.hide, target: a, appOnly: true, ...(CG.guard[a] ? { keep: CG.guard[a] } : {}) } };
  const site = m.map(i => { const l = linkOf(i); if (l) { covered.add(l); return asApp({ ...i }, l) } return { ...i, off: hid.has(i.id), mine: /^c-/.test(i.id), target: i.id } });
  return [...site, ...CG.app.filter(i => !covered.has(i.id)).map(i => asApp({ ...i }, i.id))];
}
function itemsShown(all) {
  const q = CG.q.trim().toLowerCase();
  return all.filter(i => (!CG.g || i.group === CG.g) && (!CG.hid || i.off) && (!q || [i.name, i.site_category, i.size].some(x => String(x || '').toLowerCase().includes(q))));
}
const itemThumb = i => CaesarCatalog.src(i.thumb || i.img || ''), itemImg = i => CaesarCatalog.src(i.img || i.thumb || '');
// ---- the drawing (design owns this markup since 29.12, on spec's data and actions above and below; sketch tools/sketch/admin/)
const ICO = { find: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg>', cam: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>', img: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 16l5-5 4 4 2-2 5 5"/></svg>' };
function itemsCount(all, shown) {
  const nOff = shown.filter(i => i.off).length, n = shown.length, w = n === 1 ? 'פריט אחד' : `${n} פריטים`;
  const where = CG.hid ? 'מוסתרים' : CG.g ? GHE[CG.g] : 'הכול';
  return `${where}: ${w}${!CG.hid && nOff ? `, ${nOff === 1 ? 'אחד מוסתר' : nOff + ' מוסתרים'}` : ''}${CG.q.trim() ? ' שמתאימים לחיפוש' : ''}`;
}
function drawItems() {
  const all = itemsAll(), groups = [...new Set(all.map(i => i.group))].filter(g => GHE[g]), nOff = all.filter(i => i.off).length;
  const edit = CATALOG_EDIT && !CG.broken;
  $('catalog').innerHTML = `${CG.broken ? `<p class="notice bad" role="alert">${CAT_ERR.broken}</p>` : ''}
  <div class="ilist"><div class="ihead"><div><h2>פריטים</h2>${edit ? '' : '<p>הקטלוג מוצג לקריאה בלבד בשלב הזה.</p>'}</div>${edit ? `<button type="button" class="iadd" onclick="itemOpen('')">פריט חדש</button>` : ''}</div>
   <div class="ifindw" role="search">${ICO.find}<input type="search" class="ifind" placeholder="לחפש פריט לפי שם, סוג או מידה" aria-label="חיפוש פריט" value="${esc(CG.q)}" oninput="CG.q=this.value;CG.n=60;drawItemRows()"></div>
   <div class="ilay"><div class="ichips" role="group" aria-label="קבוצות"><button type="button" class="ichip" aria-pressed="${!CG.g && !CG.hid}" onclick="CG.g='';CG.hid=false;CG.n=60;drawItems()">הכול</button>${groups.map(g => `<button type="button" class="ichip" aria-pressed="${CG.g === g && !CG.hid}" onclick="CG.g='${g}';CG.hid=false;CG.n=60;drawItems()">${GHE[g]} <small>${all.filter(i => i.group === g).length}</small></button>`).join('')}${nOff ? `<button type="button" class="ichip hid" aria-pressed="${CG.hid}" onclick="CG.hid=!CG.hid;CG.g='';CG.n=60;drawItems()">מוסתרים <small>${nOff}</small></button>` : ''}</div>
    <div><p class="icount" id="icount" aria-live="polite"></p><div class="irows" id="irows"></div></div></div></div>`;
  drawItemRows();
}
function drawItemRows() {
  const all = itemsAll(), shown = itemsShown(all), el = $('irows'); if (!el) return;
  el.innerHTML = shown.length ? shown.slice(0, CG.n).map(i => `<a class="irow${i.off ? ' off' : ''}" href="#" data-id="${esc(i.id)}" onclick="event.preventDefault();itemOpen('${esc(i.id)}')">${itemThumb(i) ? `<img src="${esc(itemThumb(i))}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">` : '<span class="img0"></span>'}<span class="t"><b>${esc(i.name || '')}</b><small>${esc([CG.g ? '' : GHE[i.group], i.size].filter(Boolean).join(' · '))}</small></span>${i.off ? '<span class="tag">מוסתר</span>' : ''}</a>`).join('')
    + (shown.length > CG.n ? `<button type="button" class="q imore" onclick="CG.n+=120;drawItemRows()">להציג עוד ${Math.min(120, shown.length - CG.n)}</button>` : '')
    : `<div class="empty"><b>${CG.hid ? 'אין פריטים מוסתרים' : 'לא נמצא פריט'}</b><p>${CG.q.trim() ? 'אפשר לנסות מילה אחרת, או לנקות את החיפוש.' : 'אפשר לבחור קבוצה אחרת.'}</p>${CG.q.trim() ? `<button type="button" class="link" onclick="CG.q='';drawItems()">לנקות את החיפוש</button>` : ''}</div>`;
  $('icount').textContent = itemsCount(all, shown); // the one place the total shows (the הכול chip has no number)
}
// one piece: its picture, whether customers see it, its fields, its last change with "לבטל", and how the customer will see it;
// a new piece when id is ''. Fields named as spec's itemSave reads them (name, group, site_category, size, per_table, shown, img, thumb)
function itemOpen(id) {
  if (CG.open !== id) CG.justHid = ''; CG.dirty = false;
  const all = itemsAll(), i = id ? all.find(x => x.id === id) : { id: '', name: '', group: CG.g || 'decor' }; if (!i) return; CG.open = id;
  const edit = CATALOG_EDIT && !CG.broken && !i.lock, only = edit && i.appOnly, last = (CG.log || []).find(r => r.id === id), model = i.group === 'tables' && (i.model || !id), dis = edit ? '' : 'disabled', dis2 = edit && !only ? '' : 'disabled', pic = itemThumb(i), keep = i.lock || i.keep;
  const LINE = window.CaesarPhoto ? CaesarPhoto.LINE : 'צלמו את הפריט לבד, מקרוב, באור יום ועל רקע חלק.';
  $('catalog').innerHTML = `<form class="iform" onsubmit="event.preventDefault();itemSave(this,'${esc(id)}')" oninput="itemPrev(this);if(event.target.name!=='shown')CG.dirty=true">
   <button type="button" class="iback" onclick="itemLeave()">→ כל הפריטים</button>
   <div class="ititle"><h2>${id ? esc(i.name) : 'פריט חדש'}</h2><p class="hint">${!edit ? (i.lock ? 'פריט שהמחשבון סופר. מוצג כאן לקריאה.' : 'מוצג כאן לקריאה.') : only ? 'מה שתשנו כאן מופיע אצל הלקוחות תוך דקה.' : id ? 'מה שתשנו כאן מופיע אצל הלקוחות תוך דקה.' : 'הפריט יופיע אצל הלקוחות תוך דקה.'}</p></div>
   <div class="idrop">${pic ? `<img src="${esc(itemImg(i))}" alt="" id="iimg">` : `<span class="img0" id="iimg">${ICO.cam}</span>`}
    ${edit ? `<b>${pic ? 'להחליף תמונה' : 'תמונה של הפריט'}</b><div class="two"><label class="btn">${ICO.cam}לצלם<input type="file" accept="image/*" capture="environment" onchange="itemPhoto(this)"></label><label class="btn">${ICO.img}מהגלריה<input type="file" accept="image/*" onchange="itemPhoto(this)"></label></div><small id="iph" role="status">${esc(LINE)}</small>` : ''}</div>
   <div class="ifields">
    ${keep ? `<div class="sw locked"><span><b>בחישוב: אי אפשר להסתיר אותו</b><small>${esc(keep)}.${i.keep && edit ? '' : ' כדי להסתיר אותו, צריך קודם לבחור פריט אחר במקומו.'}</small></span><input type="checkbox" checked disabled aria-label="מוצג ללקוחות"></div>`
      : id ? `<label class="sw"><span><b>${i.off ? 'מוסתר מהלקוחות' : 'מוצג ללקוחות'}</b><small>הסתרה לא מוחקת. אפשר להחזיר מתי שרוצים.</small></span><input type="checkbox" name="shown" ${i.off ? '' : 'checked'} ${dis} onchange="itemShown(this,'${esc(id)}')"></label>${CG.justHid === id ? `<p class="iswdone" role="status">הוסתר. הלקוחות לא יראו אותו. <button type="button" class="link" onclick="itemShown(null,'${esc(id)}',true)">להחזיר</button></p>` : ''}` : ''}
    <div class="fld"><label for="in">שם הפריט</label><input id="in" name="name" required minlength="2" maxlength="80" placeholder="למשל: כיסא נפוליאון לבן" value="${esc(i.name || '')}" ${dis}></div>
    ${dis2 ? `<dl class="ifix"><dt>קבוצה</dt><dd>${esc(GHE[i.group] || '')}</dd>${i.site_category ? `<dt>תת-קבוצה</dt><dd>${esc(i.site_category)}</dd>` : ''}${i.size ? `<dt>מידה</dt><dd>${esc(i.size)}</dd>` : ''}</dl><input type="hidden" name="group" disabled value="${esc(i.group || '')}"><input type="hidden" name="site_category" value="${esc(i.site_category || '')}"><input type="hidden" name="size" value="${esc(i.size || '')}" id="isz">${only ? '<p class="hint">אפשר לשנות לו שם ותמונה. את השאר האפליקציה מחשבת, ולכן הם קבועים.</p>' : ''}` : `
    <div class="fld"><label for="ig">קבוצה</label><select id="ig" name="group" ${dis2} required onchange="itemPrev(this.form)">${id ? '' : '<option value="" selected disabled>לבחור קבוצה</option>'}${Object.entries(GHE).map(([k, v]) => `<option value="${k}" ${id && i.group === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    ${i.site_category ? `<dl class="ifix"><dt>תת-קבוצה</dt><dd>${esc(i.site_category)}</dd></dl>` : ''}<input type="hidden" name="site_category" value="${esc(i.site_category || '')}">
    <div class="fld"><label for="isz">מידה <i>(לא חובה)</i></label><input id="isz" name="size" maxlength="80" placeholder="למשל: 240/120 ס״מ, גובה 75" value="${esc(i.size || '')}" ${dis2}></div>`}
    ${model ? `<div class="fld"><label for="ipt">כמה יושבים ליד השולחן</label><div class="istep"><button type="button" aria-label="פחות" onclick="itemStep(-1)" ${dis2}>−</button><input id="ipt" name="per_table" type="number" inputmode="numeric" min="2" max="20" value="${esc(i.per_table || 10)}" ${dis2}><button type="button" aria-label="יותר" onclick="itemStep(1)" ${dis2}>+</button></div><span class="hint">בין 2 ל-20.</span></div>` : ''}
    ${last ? `<div class="hist"><div class="hrow"><span>שונה על ידי ${esc(last.by || '')}${last.role === 'manager' ? ' (מנהל)' : ''}, ${dmyAt(last.at)}</span>${edit ? `<button type="button" class="link" onclick="itemUndo('${esc(id)}',this)">לבטל את השינוי</button>` : ''}</div></div>` : ''}
    ${edit ? `<div class="idock"><button class="isave">${id ? 'לשמור' : 'להוסיף לקטלוג'}</button></div>` : ''}</div>
   <aside class="iprev" aria-hidden="true"><h3>כך זה ייראה ללקוח</h3><div class="pc">${pic ? `<img src="${esc(itemImg(i))}" alt="" id="ipimg">` : '<span class="img0" id="ipimg"></span>'}<b id="ipn">${esc(i.name || 'שם הפריט')}</b><small id="ips">${esc(i.size || '')}</small></div></aside>
   <input type="hidden" name="img" value=""><input type="hidden" name="thumb" value=""></form>`;
  if (typeof scrollTo === 'function') scrollTo(0, 0);
}
function itemPrev(f) { const n = $('ipn'), z = $('ips'); if (n) n.textContent = f.name.value.trim() || 'שם הפריט'; if (z) z.textContent = f.size.value.trim(); }
function itemStep(d) { const i = $('ipt'); if (i) i.value = Math.max(2, Math.min(20, (+i.value || 10) + d)); }
const dmyAt = iso => { const t = Date.parse(iso); if (!t) return ''; const d = new Date(t); return d.toLocaleString('he-IL', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };
// the photo: made smaller here (at most 1000 px, and a 160 px thumb, JPEG, which also leaves the location data behind), then
// checked again and stored by the server, which gives back its address
async function itemPhoto(inp) {
  const f = inp.files && inp.files[0], form = inp.closest('form'); if (!f) return;
  if (!whoOk()) { say(CAT_ERR.by, 'bad'); return }
  CG.dirty = true; $('iph').textContent = 'מעלים את התמונה…';
  try {
    // viz's helper (ui/photo-prep.js): upright by the phone's turn, JPEG, long side 1600 px, a 160 px thumb; HEIC, too small,
    // a strip or a file the browser can't open gets its own line; a dark one only a warning
    const r = window.CaesarPhoto ? await CaesarPhoto.preparePhoto(f) : { photo: await shrinkTo(f, 1600), thumb: await shrinkTo(f, 160) };
    const d = await call('catalog_photo', { photo: r.photo, thumb: r.thumb });
    form.img.value = d.img; form.thumb.value = d.thumb || '';
    const url = CaesarCatalog.src(d.img), im = $('iimg'); if (im && im.tagName === 'IMG') im.src = url; else if (im) im.outerHTML = `<img src="${esc(url)}" alt="" id="iimg">`;
    const pv = $('ipimg'); if (pv && pv.tagName === 'IMG') pv.src = url; else if (pv) pv.outerHTML = `<img src="${esc(url)}" alt="" id="ipimg">`;
    $('iph').textContent = r.warn ? r.warn : 'התמונה עלתה. היא תישמר עם הפריט.';
  } catch (e) { $('iph').textContent = e && e.say ? e.say : catErr(e); }
}
async function shrinkTo(file, px) {
  const u = URL.createObjectURL(file), im = new Image(); im.src = u; await im.decode();
  const k = Math.min(1, px / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
  return c.toDataURL('image/jpeg', px > 200 ? .88 : .8).split(',')[1];
}
async function itemSave(f, id) {
  if (!whoOk()) { say(CAT_ERR.by, 'bad'); return }
  const all = itemsAll(), i = id ? all.find(x => x.id === id) : null, changes = [];
  const fields = i && i.appOnly ? { name: f.name.value } : { name: f.name.value, group: f.group.value, site_category: f.site_category.value, size: f.size.value };
  if (f.per_table && !(i && i.appOnly)) fields.per_table = f.per_table.value;
  if (f.img.value) fields.img = f.img.value;
  if (f.thumb.value) fields.thumb = f.thumb.value;
  if (!id) changes.push({ id: '', op: 'add', fields });
  else {
    const ch = {}; for (const [k, v] of Object.entries(fields)) if (String(v ?? '') !== String(i[k] ?? '')) ch[k] = v;
    if (Object.keys(ch).length) changes.push({ id: i.target || id, op: 'edit', fields: ch });
    if (f.shown && f.shown.checked === !!i.off) changes.push({ id: i.target || id, op: f.shown.checked ? 'show' : 'hide' });
  }
  if (!changes.length) { say('אין שינוי לשמור.'); return }
  // UX's walk 29.12: a new piece without a photo was "saved" and then never shown, because the loader skips it. The same check
  // the loader and the server make runs here first, and says what is missing instead.
  if (!(i && i.appOnly)) {
    const add = !id, base = add ? { id: 'c-00000000' } : CG.base.find(x => x.id === id) || (CG.overlay && (CG.overlay.add || []).find(x => x.id === id)) || {};
    const w = CaesarCatalog.check({ ...base, ...(add ? {} : (CG.overlay && CG.overlay.edit && CG.overlay.edit[id]) || {}), ...fields, id: add ? 'c-00000000' : id }, { fresh: add || /^c-/.test(id) });
    if (w) { say(CAT_ERR[w === 'picture' ? 'image' : w] || CAT_ERR.image, 'bad'); return }
  }
  const op = !id ? 'add' : changes.some(c => c.op === 'hide') ? 'hide' : changes.some(c => c.op === 'show') ? 'show' : 'edit';
  await itemsWrite('catalog_save', { changes }, f.querySelector('.isave'), id, op);
}
// what the staff read after a save, by what it did (UX's walk 29.12: a takedown said "יופיע ללקוחות")
const SAVED = { add: 'נוסף לקטלוג. הלקוחות יראו אותו תוך דקה.', edit: 'נשמר. הלקוחות יראו את השינוי תוך דקה.', hide: 'הוסתר. הלקוחות לא יראו אותו.', show: 'מוצג שוב ללקוחות, תוך דקה.', undo: 'השינוי בוטל.', reset: 'הקטלוג חזר למקור.' };
async function itemsWrite(action, body, btn, reopen, op) {
  if (btn) btn.disabled = true;
  try {
    const d = await call(action, { by: WHO, v: (CG.overlay || {}).v || 0, ...body });
    await loadItems();
    const next = reopen === '' ? (d.added || [])[0] : reopen;
    // the saved piece must be in the list the customer sees, or the staff hear it: a save never vanishes quietly
    if (next && !itemsAll().some(x => x.id === next)) { say('השינוי נשמר, אבל הפריט לא מופיע ברשימה. כדאי לפתוח אותו שוב ולבדוק את התמונה והשם.', 'bad'); return }
    const said = op === 'hideq' ? '' : SAVED[op] || SAVED[action === 'catalog_undo' ? 'undo' : action === 'catalog_reset' ? 'reset' : 'edit']; if (said) say(said, 'ok'); // a hide from the switch says it once, under the switch
    if (CG.after && op !== 'hideq' && op !== 'show') { const after = CG.after; CG.after = null; CG.open = ''; after(); return }
    if (next) itemOpen(next);
  } catch (e) { say(catErr(e), 'bad'); if (e.message === 'stale') { await loadItems(); if (reopen) itemOpen(reopen); } }
  finally { if (btn) btn.disabled = false }
}
// the "מוצג ללקוחות" switch saves at once (coordinator 29.12): hiding says so with "להחזיר" beside it; what was typed and not
// saved yet stays in the form across the redraw
async function itemShown(el, id, back) {
  if (!whoOk()) { say(CAT_ERR.by, 'bad'); if (el) el.checked = !el.checked; return }
  const i = itemsAll().find(x => x.id === id); if (!i) return; const show = back ? true : el.checked, f = $('catalog').querySelector('form');
  const keep = f && CG.dirty ? Object.fromEntries(['name', 'group', 'size', 'per_table', 'img', 'thumb'].filter(k => f[k]).map(k => [k, f[k].value])) : null;
  CG.justHid = show ? '' : id;
  await itemsWrite('catalog_save', { changes: [{ id: i.target || id, op: show ? 'show' : 'hide' }] }, el, id, show ? 'show' : 'hideq');
  const g = $('catalog').querySelector('form'); if (keep && g) { for (const [k, v] of Object.entries(keep)) if (g[k]) g[k].value = v; CG.dirty = true; itemPrev(g) }
}
// leaving a piece with an unsaved change asks once: save, or leave without saving (the only way to cancel)
function itemLeave(go) {
  const f = $('catalog').querySelector('form');
  if (CG.dirty && f && !go) { const d = f.querySelector('.idock'); if (d && !d.querySelector('.iask')) d.insertAdjacentHTML('afterbegin', `<div class="iask" role="alertdialog" aria-label="לשמור את השינוי?"><b>לשמור את השינוי?</b><span><button type="submit" class="isave">לשמור</button><button type="button" class="link" onclick="itemLeave(true)">לצאת בלי לשמור</button></span></div>`); const q = f.querySelector('.iask'); if (q) { q.scrollIntoView({ block: 'center' }); q.querySelector('button').focus() } return }
  CG.dirty = false; CG.justHid = ''; CG.open = ''; const after = CG.after; CG.after = null; if (after) after(); else drawItems();
}
const itemUndo = (id, btn) => itemsWrite('catalog_undo', { kind: 'item', id: (itemsAll().find(x => x.id === id) || {}).target || id }, btn, id);
const itemsUndoSave = btn => itemsWrite('catalog_undo', { kind: 'save' }, btn, CG.open);
function itemsReset(btn) { if (!confirm('לבטל את כל השינויים של הצוות ולחזור לקטלוג המקורי?')) return; itemsWrite('catalog_reset', {}, btn, '') }
