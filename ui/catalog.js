// Caesar's whole catalog in a full sheet (UX 23.12, caesar/ux-catalog-picking-23-12.md), loaded by openCat in index.html the
// first time the customer opens it. It runs in the page's scope: S, P, CAT, LG, lgOf, isOn, isSite, pn, uiNm, tu, esc and the
// rest are index.html's. catOpen(g) opens the sheet on group g. No prices anywhere (Noam 22.12).
'use strict';
{const l=document.createElement('link');l.rel='stylesheet';l.href='ui/catalog.css';document.head.appendChild(l)} // the sheet's own styles
/* Caesar's whole catalog (UX 23.12, caesar/ux-catalog-picking-23-12.md). The site brings about a thousand pieces; poured into the
   add list they make "show 155 more" walls on a phone, and the customer's own list gets lost. So the add list keeps the app's
   pieces, every piece the customer picked, and up to CAT_FEW site pieces per group (the first ones the site lists that fit the
   event). One quiet row at the end opens the whole catalog in a full sheet: search on top, a button per group, one group at a
   time, the site's own sub-groups as small headings (P[id].sc, the site_category "כלי אוכל וציוד מטבח · כוסות + שתייה חמה"),
   CAT_SUB pieces per sub-group before "show more". A tap on + adds without closing the sheet; "סיימתי" closes it and the
   picked pieces show in the add list. Chairs and tables stay one choice each (the engine counts them for the guests), so they
   never come in here. No prices anywhere (Noam 22.12). A site piece is one whose id starts "site-" (engine/site-catalog.json). */
/* Caesar's site pieces in the app itself (UX 23.12; contract.md "site"): engine/site-catalog.json is read once, when the event screen
   (or a restored order with a site piece) first needs it, and each piece the app doesn't already have becomes an add-on (P, ADDS):
   its name, its size as the line under the name, its group and the site's sub-group (sc, for the whole-catalog sheet). Tables and
   chairs stay out: they are one choice each and the engine counts them. The engine doesn't count site pieces either: the page sends
   the picked ones as site:[{id,q}] (the server names them from its own copy), and shows them on the spec as the customer's own lines,
   the way the server writes them (supabase/functions/api/lines.ts), with the reason "בחרתם" (with none, the spec would say we chose it for the photo). One of each for now; the rep sets the number with the customer. */
CAT={g:'',q:'',open:{},back:false,ids:null};
const CAT_FEW=3;
const isSite=id=>/^site-/.test(id);
addShort=function(ids){const n={},keep=[];let rest=0;ids.forEach(id=>{if(!isSite(id)||isOn(id)){keep.push(id);return}const g=lgOf(id);n[g]=(n[g]||0)+1;if(n[g]<=CAT_FEW)keep.push(id);else rest++});return{keep,rest}};
const catCountTxt=n=>({he:n===1?'פריט אחד':`${n} פריטים`,en:n===1?'1 piece':`${n} pieces`,ru:`${n} ${typeof ruN==='function'?ruN(n,'предмет','предмета','предметов'):'шт.'}`,ar:`${n} قطعة`})[UIL()];
catOpenRow=(A,rest,all=A.filter(isSite).length)=>rest?`<button type="button" class="catopen" onclick="openCat()"><span class="lgi" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/></svg></span><span class="t"><b>${tu('לכל הציוד של קיסר')}</b><small>${catCountTxt(all)}</small></span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>`:'';
siteIn=()=>Object.keys(S.add||{}).filter(id=>/^site-\d{1,6}$/.test(id)&&S.add[id]&&P[id]).slice(0,60).map(id=>({id,q:1}));
siteOut=o=>{if(!o||!Array.isArray(o.lines))return o;const add=siteIn().filter(p=>!o.lines.some(l=>l.id===p.id)).map(p=>({id:p.id,name:P[p.id].n,qty:p.q,unit:null,group:P[p.id].g||null,optional:false,rule:null,reason:'בחרתם',origin:'picked',pictured:false,checked:true,...(P[p.id].d?{size:P[p.id].d}:{})}));
  return add.length?{...o,lines:o.lines.concat(add)}:o};
const CAT_SUB=20,CAT_HITS=40;
const catSub=id=>{const c=String(P[id]&&P[id].sc||'').trim(),i=c.lastIndexOf(' · ');if(i<0)return c;const h=c.slice(0,i).trim(),t=c.slice(i+3).trim();return /^(עד|מ-|מעל)\s/.test(t)?h+' '+t:t}; // "שולחנות · עד 4 אנשים" reads "שולחנות עד 4 אנשים"
const catMoreTxt=n=>({he:`ועוד ${n}. אפשר לכתוב עוד מילה כדי לצמצם.`,en:`And ${n} more. Add a word to narrow it down.`,ru:`И ещё ${n}. Добавьте слово, чтобы сузить поиск.`,ar:`و${n} أخرى. أضيفوا كلمة لتضييق البحث.`})[UIL()];
function siteFill(){return fetch('engine/site-catalog.json').then(r=>r.ok?r.json():null).then(c=>{const it=c&&(Array.isArray(c.items)?c.items:Object.values(c.items||{}));if(!it)return;let n=0;
    it.forEach(i=>{if(!i||!/^site-\d{1,6}$/.test(i.id)||i.group==='tables'||i.group==='seating'||P[i.id]||(i.app_ids&&i.app_ids.length))return;
      P[i.id]={n:String(i.name||'').slice(0,120),d:i.size?String(i.size).slice(0,80):'',g:String(i.group||''),sc:String(i.site_category||'').slice(0,80),p:0,img:/^assets\/products\/site\/[\w-]+\.(?:jpe?g|png|webp)$/.test(i.img||'')?i.img:''};ADDS.push(i.id);n++});
    if(n&&['result','checkout'].includes(S.scr))keep()})}
// search that forgives: no niqqud, ״ and " alike, ׳ and ' alike, final letters alike (שולחן, שולחנות), "יווני" finds the white piece, a plural finds the single word
const catNorm=s=>{s=String(s||'').replace(/[\u0591-\u05C7]/g,'').replace(/[״“”]/g,'"').replace(/[׳‘’]/g,"'").replace(/[-–־]/g,' ').replace(/[ךםןףץ]/g,c=>'כמנפצ'['ךםןףץ'.indexOf(c)]).toLowerCase();return window.CaesarSpec&&CaesarSpec.whiteName?CaesarSpec.whiteName(s):s};
const catWords=q=>catNorm(q).split(/\s+/).filter(Boolean).map(w=>/[\u05D0-\u05EA]{2,}(ים|ות)$/.test(w)&&w.length>=5?w.slice(0,-2):w);
const CATH={},catHit=(id,ws)=>{const k=UIL()+'|'+id,h=CATH[k]||(CATH[k]=catNorm(pn(id)+' '+(uiNm(id)||'')+' '+catSub(id)+' '+tu(lgName(lgOf(id)))+' '+lgName(lgOf(id))));return ws.every(w=>h.includes(w))}; // each piece's words are worked out once (code 23.12: smooth on a slow phone)
const catIds=()=>addIds().filter(id=>!ENG_X.includes(id));
function catOpen(g){const ids=CAT.ids=catIds(),gs=LG.filter(([k])=>ids.some(id=>lgOf(id)===k)).map(([k])=>k);CAT.g=g&&gs.includes(g)?g:gs.includes(CAT.g)?CAT.g:(gs.find(k=>ids.some(id=>isSite(id)&&lgOf(id)===k))||gs[0]||'');
  $('sheetBody').classList.add('full');catDraw();$('sheet').classList.add('open')}
function catRow(id){const sel=isOn(id),nm=pn(id),sp=!uiNm(id)&&nmParts(nm);
  return `<div class="it${sel?' on':''}" data-id="${id}"><button class="itm" onclick="catItem('${id}')">${thumb(id)}<span class="tx">${(t=>t?`<b dir="auto">${esc(t)}</b>${heNm(nm)}`:sp?`<b${heL(nm)}>${esc(sp[0])}</b><small class="nmt"${heL(nm)}>${esc(sp[1])}</small>`:`<b${heL(nm)}>${esc(unitNb(nm))}</b>`)(uiNm(id))}</span></button><button class="pk${sel?' on':''}" aria-label="${esc(uiAct(sel?'להסיר':'להוסיף',uiNm(id)||nm))}"${heL(uiNm(id)||nm)} onclick="catPick('${id}')"><span aria-hidden="true">${sel?'✓':'+'}</span></button></div>`}
function catBody(){const ids=CAT.ids||catIds(),ws=catWords(CAT.q);
  if(ws.length){const hit=ids.filter(id=>catHit(id,ws)),L=hit.slice(0,CAT_HITS);
    if(!hit.length)return `<p class="lnone" role="status">${tu('לא מצאנו ציוד בשם הזה. אפשר לכתוב אותו בבקשה לנציג בשלב הבא.')}</p>`;
    return LG.filter(([k])=>L.some(id=>lgOf(id)===k)).map(([k,n])=>`<h5 class="lgs">${lgIcon(k)}<span>${uiCap(tu(n))}</span></h5><div class="list">${L.filter(id=>lgOf(id)===k).map(catRow).join('')}</div>`).join('')+(hit.length>L.length?`<p class="lnone" role="status">${catMoreTxt(hit.length-L.length)}</p>`:'')}
  const G=ids.filter(id=>lgOf(id)===CAT.g),subs=[];G.forEach(id=>{const s=catSub(id);if(!subs.includes(s))subs.push(s)});const one=subs.length<2;
  return subs.map((s,i)=>{const L=G.filter(id=>catSub(id)===s),key=CAT.g+'|'+i,cut=!CAT.open[key]&&L.length>CAT_SUB+1,rest=cut?L.filter((id,j)=>j>=CAT_SUB&&!isOn(id)).length:0;
    return `${one||!s?'':`<h5 class="lgs"${heL(s)}>${esc(s)}</h5>`}<div class="list">${L.filter((id,j)=>!cut||j<CAT_SUB||isOn(id)).map(catRow).join('')}</div>${cut&&rest?`<button type="button" class="lgmore" onclick="CAT.open['${key}']=1;catDraw('${key}')">${lgMoreTxt(rest)}</button>`:''}`}).join('')}
function catDraw(more){const b=$('sheetBody'),a=document.activeElement,fid=a&&b.contains(a)&&a.closest('.it')?a.closest('.it').dataset.id:'',inF=a&&a.id==='cfind',st=$('catl')?$('catl').scrollTop:0,ids=CAT.ids||catIds(),gs=LG.filter(([k])=>ids.some(id=>lgOf(id)===k));
  if(!$('catl')){b.innerHTML=`<div class="cath"><h4>${tu('כל הציוד של קיסר')}</h4><button type="button" class="lnk catdone" onclick="closeSheet()">${tu('סיימתי')}</button></div>
   <div class="lfind"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/></svg><input type="search" id="cfind" enterkeyhint="search" autocomplete="off" aria-label="${tu('לחפש ציוד')}" placeholder="${tu('לחפש ציוד')}" value="${esc(CAT.q)}" oninput="catFind(this.value)"></div>
   <nav class="ljump catg" aria-label="${tu('קבוצות ציוד')}"></nav><div class="catl" id="catl"></div>`}
  const nav=b.querySelector('.catg');nav.hidden=!!catWords(CAT.q).length;
  nav.innerHTML=gs.map(([k,n])=>{const c=ids.filter(id=>lgOf(id)===k&&isOn(id)).length;return `<button type="button" data-g="${k}" aria-pressed="${k===CAT.g}" onclick="catGo('${k}')">${lgIcon(k)}<span>${uiCap(tu(n))}</span>${c?`<small class="lgn"><span aria-hidden="true">✓</span> <bdi>${c}</bdi><span class="vh"> ${tu('נבחרו')}</span></small>`:''}</button>`}).join('');
  const l=$('catl');l.innerHTML=catBody();l.scrollTop=st;
  const cur=nav.querySelector('[aria-pressed=true]');if(cur&&cur.scrollIntoView&&!inF)cur.scrollIntoView({block:'nearest',inline:'nearest'});
  if(fid){const r=l.querySelector(`.it[data-id="${fid}"] .pk`);if(r)r.focus({preventScroll:true})}}
function catGo(k){CAT.g=k;const l=$('catl');if(l)l.scrollTop=0;catDraw();const f=$('catl')&&$('catl').querySelector('.itm');if(f)f.focus({preventScroll:true})}
function catFind(v){CAT.q=String(v||'');catDraw()}
function catPick(id){if(EXTRAS.includes(id))setPick('x',id);else setAdd(id);catDraw()}
function catItem(id){openItem(id);CAT.back=true;$('sheetBody').classList.remove('full');const b=$('sheetBody'),x=document.createElement('button');x.type='button';x.className='lnk catback';x.textContent=tu('חזרה לכל הציוד');x.onclick=()=>{CAT.back=false;openCat()};b.appendChild(x)}
