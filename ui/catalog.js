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
   its name, its size as the line under the name, its group and the site's sub-group (sc, for the whole-catalog sheet). Dining tables
   and chairs stay out: they are one choice each, a site one is a model ("דגם אחר") and the engine counts it; any other site table
   (a set sold with its chairs, a DJ stand) is an add-on like the rest, so all 972 site pieces can be picked one way or another. The engine doesn't count site pieces either: the page sends
   the picked ones as site:[{id,q}] (the server names them from its own copy), and shows them on the spec as the customer's own lines,
   the way the server writes them (supabase/functions/api/lines.ts), with the reason "בחרתם" (with none, the spec would say we chose it for the photo). One of each for now; the rep sets the number with the customer. */
CAT={g:'',q:'',open:{},back:false,ids:null,kind:''}; // kind: '' the add-ons, 'tbs' or 'chs' a table or chair model ("דגם אחר")
const SITE_TB=[],SITE_CH=[]; // site tables and chairs: models for "דגם אחר", never add-ons
modelOn=k=>{const v=S.pick&&S.pick[k];return v&&P[v]&&(k==='tbs'?SITE_TB:SITE_CH).includes(v)&&S.layout!=='bar'?v:''};
modelOff=()=>[modelOn('tbs')&&S.pick.table,modelOn('chs')&&S.pick.chair].filter(Boolean);
modelLines=function(inp,o){const tb=modelOn('tbs'),ch=modelOn('chs');if(!tb&&!ch)return[];
  if(!o){if(!ENG_OK)return[];try{o=CaesarEngine.compute(inp||engineIn())}catch(e){return[]}}if(!o||!(o.seated>0))return[];const out=[];
  if(tb){const pt=P[tb].pt,q=Math.ceil(o.seated/pt);out.push({id:tb,name:P[tb].n,qty:q,unit:null,group:'tables',optional:false,rule:'per_table.site',reason:`${o.seated} אורחים ליד שולחנות, עד ${pt} לשולחן`,origin:'picked',pictured:false,checked:true,...(P[tb].d?{size:P[tb].d}:{})})}
  if(ch&&o.chairs>0)out.push({id:ch,name:P[ch].n,qty:o.chairs,unit:null,group:'seating',optional:false,rule:'spare_pct',reason:`כיסא לכל אחד מ-${o.seated} היושבים ליד שולחן, ועוד 5% רזרבה`,origin:'picked',pictured:false,checked:true,...(P[ch].d?{size:P[ch].d}:{})});
  return out};
const CAT_FEW=3;
const isSite=id=>/^site-/.test(id);
addShort=function(ids){const n={},keep=[];let rest=0;ids.forEach(id=>{if(!isSite(id)||isOn(id)){keep.push(id);return}const g=lgOf(id);n[g]=(n[g]||0)+1;if(n[g]<=CAT_FEW)keep.push(id);else rest++});return{keep,rest}};
const catCountTxt=n=>({he:n===1?'פריט אחד':`${n} פריטים`,en:n===1?'1 piece':`${n} pieces`,ru:`${n} ${typeof ruN==='function'?ruN(n,'предмет','предмета','предметов'):'шт.'}`,ar:`${n} قطعة`})[UIL()];
catOpenRow=(A,rest,all=A.filter(isSite).length)=>rest?`<button type="button" class="catopen" onclick="openCat()"><span class="lgi" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/></svg></span><span class="t"><b>${tu('לכל הציוד של קיסר')}</b><small>${catCountTxt(all)}</small></span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>`:'';
siteIn=()=>Object.keys(S.add||{}).filter(id=>/^site-\d{1,6}$/.test(id)&&S.add[id]&&P[id]).slice(0,60).map(id=>({id,q:1}));
siteOut=o=>{if(!o||!Array.isArray(o.lines))return o;const m=modelLines(null,o);if(m.length){const t=m.find(l=>l.group==='tables');const gone=new Set(modelOff());o={...o,lines:m.concat(o.lines),removed:(o.removed||[]).filter(r=>!gone.has(r.id)),...(t?{tables:t.qty,per_table:P[t.id].pt}:{})}}const add=siteIn().filter(p=>!o.lines.some(l=>l.id===p.id)).map(p=>({id:p.id,name:P[p.id].n,qty:p.q,unit:null,group:P[p.id].g||null,optional:false,rule:null,reason:'בחרתם',origin:'picked',pictured:false,checked:true,...(P[p.id].d?{size:P[p.id].d}:{})}));
  return add.length?{...o,lines:o.lines.concat(add)}:o};
const CAT_SUB=20,CAT_HITS=40;
const catSub=id=>{const c=String(P[id]&&P[id].sc||'').trim(),i=c.lastIndexOf(' · ');if(i<0)return c;const h=c.slice(0,i).trim(),t=c.slice(i+3).trim();return /^(עד|מ-|מעל)\s/.test(t)?h+' '+t:t}; // "שולחנות · עד 4 אנשים" reads "שולחנות עד 4 אנשים"
const catMoreTxt=n=>({he:`ועוד ${n}. אפשר לכתוב עוד מילה כדי לצמצם.`,en:`And ${n} more. Add a word to narrow it down.`,ru:`И ещё ${n}. Добавьте слово, чтобы сузить поиск.`,ar:`و${n} أخرى. أضيفوا كلمة لتضييق البحث.`})[UIL()];
function siteFill(){return fetch('engine/site-catalog.json').then(r=>r.ok?r.json():null).then(c=>{const it=c&&(Array.isArray(c.items)?c.items:Object.values(c.items||{}));if(!it)return;let n=0;
    it.forEach(i=>{if(!i||!/^site-\d{1,6}$/.test(i.id)||P[i.id]||(i.app_ids&&i.app_ids.length))return;
      const pt=Math.round(+i.per_table||0);
      // a model for "דגם אחר": a table with its count of diners and no chairs of its own, or a dining chair (the site's "כיסא גובה
      // רגיל", not a pouf or stool). Any other table (a set with its chairs, a DJ stand) or seat (kids' chairs, stools, the bride's
      // chair) is an ordinary add-on under "ציוד נוסף", so every site piece can be picked (23.12)
      if((i.group==='seating'&&/כיסא גובה רגיל/.test(i.site_category||'')&&!/^(הדום|שרפרף|פוף)/.test(i.name||''))||(i.group==='tables'&&pt>0&&pt<=40&&!i.with_chairs)){
        P[i.id]={n:String(i.name||'').slice(0,120),d:i.size?String(i.size).slice(0,80):'',g:i.group,sc:String(i.site_category||'').slice(0,80),p:0,img:'',pt:i.group==='tables'?pt:0};(i.group==='tables'?SITE_TB:SITE_CH).push(i.id);n++;return}
      P[i.id]={n:String(i.name||'').slice(0,120),d:i.size?String(i.size).slice(0,80):'',g:String(i.group||''),sc:String(i.site_category||'').slice(0,80),p:0,img:/^assets\/products\/site\/[\w-]+\.(?:jpe?g|png|webp)$/.test(i.img||'')?i.img:''};ADDS.push(i.id);n++});
    if(n&&['result','checkout'].includes(S.scr))keep()})}
// search that forgives: no niqqud, ״ and " alike, ׳ and ' alike, final letters alike (שולחן, שולחנות), "יווני" finds the white piece, a plural finds the single word
// "יווני" becomes "לבן" first, then final letters are folded, so the search word and the piece's name meet (23.12: it found nothing)
// Russian ё as е; Arabic without its vowel marks, one alef, ى as ي, ة as ه (UX 23.12)
const catNorm=s=>{s=String(s||'');if(window.CaesarSpec&&CaesarSpec.whiteName)s=CaesarSpec.whiteName(s);s=s.replace(/[\u0591-\u05C7]/g,'').replace(/[״“”]/g,'"').replace(/[׳‘’]/g,"'").replace(/[-–־]/g,' ').replace(/[ךםןףץ]/g,c=>'כמנפצ'['ךםןףץ'.indexOf(c)]).toLowerCase().replace(/ё/g,'е').replace(/[\u064B-\u0652\u0640]/g,'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه');return s};
// Caesar's site names are Hebrew only, so in English, Russian or Arabic a search for "umbrella" found one of the site's many umbrellas (UX 23.12).
// Each Hebrew word below (as catNorm leaves it) brings the words a customer types in their own language. Search only: nothing here is shown.
const CAT_KW=[['כיסא|כסא','chair seat','стул','كرسي كراسي مقعد'],['שולחנ|שלחנ','table','стол','طاوله طاولات منضده'],['ספה|ספת|ספות','sofa couch','диван софа','كنبه اريكه كنب'],['כורס','armchair chair','кресло','كرسي بذراعين'],
 ['הדומ|פופ','pouf ottoman footstool','пуф','بوف'],['שרפרפ','stool','табурет','كرسي صغير'],['ספסל','bench','скамья лавка','مقعد'],['שמשי','umbrella parasol shade','зонт зонтик','مظله شمسيه'],['מאוורר','fan','вентилятор','مروحه'],
 ['מחממ|תנור|חימומ','heater','обогреватель','مدفاه'],['תאור|מנור|נורות|פנס','light lamp lighting','свет лампа освещение','اضاءه مصباح'],['מפה|מפות','tablecloth','скатерть','مفرش'],['מפית|מפיות','napkin','салфетка','منديل'],
 ['שטיח|מחצלת','rug carpet mat','ковер','سجاده'],['צלחת','plate','тарелка','صحن'],['קער','bowl','миска','وعاء'],['כוס','glass cup','бокал стакан','كاس كوب'],['מזלג|סכינ|כפית|סכו','cutlery fork knife spoon','приборы вилка нож ложка','شوكه سكين ملعقه'],
 [' בר ','bar','бар','بار'],['דלפק|קאונטר','counter','стойка','كاونتر'],['חופה','chuppah canopy','хупа','مظله الزفاف'],['פרגולה|גזיבו|אוהל','pergola gazebo tent','шатер беседка','خيمه عريشه'],['אגרטל','vase','ваза','مزهريه'],
 ['פרגוד|מחיצה','screen divider partition','ширма','حاجز'],['מיטה|מיטת','bed daybed','кровать','سرير'],[' פח ','bin trash','урна','سله'],['מזנונ|דיספליי','buffet display','буфет','بوفيه'],['כרית|כריות','cushion pillow','подушка','وساده'],['מבנה|חזית','structure facade backdrop','конструкция фасад','هيكل واجهه'],['עגלת|עגלה','cart','тележка','عربه'],['כיור','sink','раковина','مغسله'],['מצננ|מזגנ','cooler air conditioner','охладитель кондиционер','مكيف'],['מעמד','stand holder','подставка','حامل'],[' נר|נרות|חנוכי','candle','свеча','شمعه'],['מגש','tray','поднос','صينيه'],['מאפרה','ashtray','пепельница','منفضه'],['ארונ','cabinet','шкаф','خزانه'],
 ['ילדימ|תינוק','kids children baby','детский','اطفال'],[' במה ','stage','сцена','مسرح'],[' לבנ','white','белый','ابيض بيضاء'],['שחור','black','черный','اسود سوداء'],['זהב','gold','золото золотой','ذهبي'],['כסופ|כספ','silver','серебро','فضي'],
 ['אדומ','red','красный','احمر حمراء'],['כחול|תכלת','blue','синий голубой','ازرق زرقاء'],['ירוק','green','зеленый','اخضر خضراء'],['ורוד','pink','розовый','وردي'],['אפור','grey gray','серый','رمادي رماديه'],[' חומ ','brown','коричневый','بني'],
 ['שמנת| קרמ ','cream','кремовый','كريمي'],['טבעי','natural','натуральный','طبيعي'],['זכוכית|שקופ','glass clear','стекло прозрачный','زجاج'],[' מ?עצ ','wood wooden','дерево деревянный','خشب'],['אלונ','oak','дуб','بلوط'],
 ['מתכת|ברזל','metal iron','металл','معدن'],['קטיפה','velvet','бархат','مخمل'],['פשתנ','linen','лен','كتان'],['ראטנ| קש |במבוק','rattan wicker bamboo','ротанг бамбук','خيزران'],[' שיש ','marble','мрамор','رخام'],
 ['עגול','round circle','круглый','دائري مستدير'],['מלבני|מרובע','rectangular square','прямоугольный квадратный','مستطيل مربع']].map(([h,...w])=>[new RegExp(h),w]);
const catKw=(he,L)=>{const i={en:0,ru:1,ar:2}[L];if(i==null)return'';const t=' '+he.replace(/[^\u05D0-\u05EA]+/g,' ')+' ';return CAT_KW.filter(([r])=>r.test(t)).map(([,w])=>w[i]).join(' ')};
// the customer's word without its ending, so a plural or another form finds the piece too: стулья→стул, белые→бел, chairs→chair, الطاولات→طاول (UX 23.12)
const catStem=w=>{const r=/[\u0400-\u04FF]/.test(w)?w.replace(/(ями|ами|ого|ему|ыми|ими|ья|ые|ие|ая|яя|ое|ее|ый|ий|ой|ов|ев|ам|ям|ах|ях|[аяоеыиуюйь])$/,''):/[\u0600-\u06FF]/.test(w)?w.replace(/^ال/,'').replace(/(ات|ون|ين|ه|ي)$/,''):/^[a-z]+$/.test(w)?w.replace(/(es|s)$/,''):w;return r.length>2&&r!==w?r:''};
const catWords=q=>catNorm(q).split(/\s+/).filter(Boolean).map(w=>/[\u05D0-\u05EA]{2,}(ים|ות)$/.test(w)&&w.length>=5?w.slice(0,-2):w);
const CATH={},catHit=(id,ws)=>{const L=UIL(),k=L+'|'+id,h=CATH[k]||(CATH[k]=(he=>he+' '+catNorm(catKw(he,L)))(catNorm(pn(id)+' '+(uiNm(id)||'')+' '+catSub(id)+' '+tu(lgName(lgOf(id)))+' '+lgName(lgOf(id)))));return ws.every(w=>h.includes(w)||L!=='he'&&(t=>t&&h.includes(t))(catStem(w)))}; // each piece's words are worked out once (code 23.12: smooth on a slow phone)
const catIds=()=>CAT.kind?(CAT.kind==='tbs'?SITE_TB:SITE_CH).filter(id=>P[id]):addIds().filter(id=>!ENG_X.includes(id));
function catOpen(g,kind){if((kind||'')!==CAT.kind){CAT.kind=kind||'';CAT.q='';CAT.open={};$('sheetBody').innerHTML=''}if(CAT.kind)CAT.g='';const ids=CAT.ids=catIds(),gs=LG.filter(([k])=>ids.some(id=>lgOf(id)===k)).map(([k])=>k);CAT.g=g&&gs.includes(g)?g:gs.includes(CAT.g)?CAT.g:(gs.find(k=>ids.some(id=>isSite(id)&&lgOf(id)===k))||gs[0]||'');
  $('sheetBody').classList.add('full');catDraw();$('sheet').classList.add('open')}
function catRow(id){if(CAT.kind)return mdlRow(id);const sel=isOn(id),nm=pn(id),sp=!uiNm(id)&&nmParts(nm);
  return `<div class="it${sel?' on':''}" data-id="${id}"><button class="itm" onclick="catItem('${id}')">${thumb(id)}<span class="tx">${(t=>t?`<b dir="auto">${esc(t)}</b>${heNm(nm)}`:sp?`<b${heL(nm)}>${esc(sp[0])}</b><small class="nmt"${heL(nm)}>${esc(sp[1])}</small>`:`<b${heL(nm)}>${esc(unitNb(nm))}</b>`)(uiNm(id))}</span></button><button class="pk${sel?' on':''}" aria-label="${esc(uiAct(sel?'להסיר':'להוסיף',uiNm(id)||nm))}"${heL(uiNm(id)||nm)} onclick="catPick('${id}')"><span aria-hidden="true">${sel?'✓':'+'}</span></button></div>`}
function catBody(){const ids=CAT.ids||catIds(),ws=catWords(CAT.q);if(CAT.kind&&ws.length){const hit=ids.filter(id=>catHit(id,ws));return hit.length?`<div class="list">${hit.slice(0,CAT_HITS).map(catRow).join('')}</div>`+(hit.length>CAT_HITS?`<p class="lnone" role="status">${catMoreTxt(hit.length-CAT_HITS)}</p>`:''):`<p class="lnone" role="status">${tu('לא מצאנו ציוד בשם הזה. אפשר לכתוב אותו בבקשה לנציג בשלב הבא.')}</p>`}
  if(ws.length){const hit=ids.filter(id=>catHit(id,ws)),L=hit.slice(0,CAT_HITS);
    if(!hit.length)return `<p class="lnone" role="status">${tu('לא מצאנו ציוד בשם הזה. אפשר לכתוב אותו בבקשה לנציג בשלב הבא.')}</p>`;
    return LG.filter(([k])=>L.some(id=>lgOf(id)===k)).map(([k,n])=>`<h5 class="lgs">${lgIcon(k)}<span>${uiCap(tu(n))}</span></h5><div class="list">${L.filter(id=>lgOf(id)===k).map(catRow).join('')}</div>`).join('')+(hit.length>L.length?`<p class="lnone" role="status">${catMoreTxt(hit.length-L.length)}</p>`:'')}
  const G=CAT.kind?ids:ids.filter(id=>lgOf(id)===CAT.g),subs=[];G.forEach(id=>{const s=catSub(id);if(!subs.includes(s))subs.push(s)});const one=subs.length<2;
  return subs.map((s,i)=>{const L=G.filter(id=>catSub(id)===s),key=CAT.g+'|'+i,cut=!CAT.open[key]&&L.length>CAT_SUB+1,rest=cut?L.filter((id,j)=>j>=CAT_SUB&&!isOn(id)).length:0;
    return `${one||!s?'':`<h5 class="lgs"${heL(s)}>${esc(s)}</h5>`}<div class="list">${L.filter((id,j)=>!cut||j<CAT_SUB||isOn(id)).map(catRow).join('')}</div>${cut&&rest?`<button type="button" class="lgmore" onclick="CAT.open['${key}']=1;catDraw('${key}')">${lgMoreTxt(rest)}</button>`:''}`}).join('')}
function catDraw(more){const b=$('sheetBody'),a=document.activeElement,fid=a&&b.contains(a)&&a.closest('.it')?a.closest('.it').dataset.id:'',inF=a&&a.id==='cfind',st=$('catl')?$('catl').scrollTop:0,ids=CAT.ids||catIds(),gs=LG.filter(([k])=>ids.some(id=>lgOf(id)===k));
  if(!$('catl')){b.innerHTML=`<div class="cath"><h4>${tu(CAT.kind==='tbs'?'דגם אחר: שולחנות':CAT.kind==='chs'?'דגם אחר: כיסאות':'כל הציוד של קיסר')}</h4><button type="button" class="lnk catdone" onclick="closeSheet()">${tu('סיימתי')}</button></div>
   <div class="lfind"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/></svg><input type="search" id="cfind" enterkeyhint="search" autocomplete="off" aria-label="${tu('לחפש ציוד')}" placeholder="${tu('לחפש ציוד')}" value="${esc(CAT.q)}" oninput="catFind(this.value)"></div>
   <nav class="ljump catg" aria-label="${tu('קבוצות ציוד')}"></nav><div class="catl" id="catl"></div>`}
  const nav=b.querySelector('.catg');nav.hidden=!!CAT.kind||!!catWords(CAT.q).length;
  nav.innerHTML=gs.map(([k,n])=>{const c=ids.filter(id=>lgOf(id)===k&&isOn(id)).length;return `<button type="button" data-g="${k}" aria-pressed="${k===CAT.g}" onclick="catGo('${k}')">${lgIcon(k)}<span>${uiCap(tu(n))}</span>${c?`<small class="lgn"><span aria-hidden="true">✓</span> <bdi>${c}</bdi><span class="vh"> ${tu('נבחרו')}</span></small>`:''}</button>`}).join('');
  const l=$('catl');l.innerHTML=catBody();l.scrollTop=st;
  const cur=nav.querySelector('[aria-pressed=true]');if(cur&&cur.scrollIntoView&&!inF)cur.scrollIntoView({block:'nearest',inline:'nearest'});
  if(fid){const r=l.querySelector(`.it[data-id="${fid}"] .pk`);if(r)r.focus({preventScroll:true})}}
function catGo(k){CAT.g=k;const l=$('catl');if(l)l.scrollTop=0;catDraw();const f=$('catl')&&$('catl').querySelector('.itm');if(f)f.focus({preventScroll:true})}
function catFind(v){CAT.q=String(v||'');catDraw()}
function catPick(id){if(EXTRAS.includes(id))setPick('x',id);else setAdd(id);catDraw()}
const mdlPer=n=>({he:`עד ${n} לשולחן`,en:`Up to ${n} per table`,ru:`До ${n} за столом`,ar:`حتى ${n} على الطاولة`})[UIL()];
// a site piece's size in the customer's language: its few Hebrew words (ס״מ, גובה, קוטר…) are swapped; if any other Hebrew is left it stays Hebrew as a whole (UX 23.12)
const SIZE_W={'ס"מ':['cm','см','سم'],'ס״מ':['cm','см','سم'],'גובה':['height','высота','ارتفاع'],'וגובה':['and height','и высота','وارتفاع'],'קוטר':['diameter','диаметр','قطر'],'וקוטר':['and diameter','и диаметр','وقطر'],'רוחב':['width','ширина','عرض'],'עומק':['depth','глубина','عمق'],'מושב':['seat','сиденье','مقعد'],'לבחירה':['of your choice','на выбор','حسب الاختيار'],'או':['or','или','أو'],'עד':['up to','до','حتى'],'בחוץ':['outside','снаружи','من الخارج'],'מתכוונן':['adjustable','регулируемый','قابل للتعديل'],'ו':['and','и','و']},
sizeL=d=>{const i={en:0,ru:1,ar:2}[UIL()];if(i==null)return d;const t=d.replace(/[\u05D0-\u05EA"״]+/g,w=>SIZE_W[w]?SIZE_W[w][i]:w);return/[\u05D0-\u05EA]/.test(t)?d:t};
function mdlRow(id){const k=CAT.kind,sel=S.pick[k]===id&&!!modelOn(k),nm=pn(id),sp=nmParts(nm),sub=[k==='tbs'&&P[id].pt?esc(mdlPer(P[id].pt)):'',P[id].d?(z=>`<span${heL(z)}>${esc(z)}</span>`)(unitNb(sizeL(P[id].d))):''].filter(Boolean).join(' · ');
  return `<div class="it${sel?' on':''}" data-id="${id}"><button class="itm" onclick="modelSet('${k}','${id}')">${thumb(id)}<span class="tx">${sp?`<b${heL(nm)}>${esc(sp[0])}</b><small class="nmt"${heL(nm)}>${esc(sp[1])}</small>`:`<b${heL(nm)}>${esc(unitNb(nm))}</b>`}${sub?`<small>${sub}</small>`:''}</span></button><button class="pk${sel?' on':''}" aria-label="${esc(uiAct('לבחור',nm))}"${heL(nm)} aria-pressed="${sel}" onclick="modelSet('${k}','${id}')"><span aria-hidden="true">${sel?'✓':'+'}</span></button></div>`}
function modelSet(k,id){if(k!=='tbs'&&k!=='chs')return;S.pick[k]=id||'';S.edited=true;S.before=false;if(S.advice&&typeof describe==='function')S.advice=describe();closeSheet();keep();const r=document.querySelector('.mdl');if(r&&id)r.classList.add('just')}
modelLine=k=>{if(S.layout==='bar')return'';const L=k==='tbs'?SITE_TB:SITE_CH;if(!L.length)return'';const v=modelOn(k);
  return v?`<div class="mdl"><span class="tx"><small>${tu('דגם מהאתר של קיסר')}</small><b${heL(pn(v))}>${esc(unitNb(pn(v)))}</b>${k==='tbs'&&P[v].pt?`<small>${mdlPer(P[v].pt)}</small>`:''}<small class="mdlp">${tu(k==='tbs'?'בציור מופיע שולחן דומה.':'בציור מופיע כיסא דומה.')}</small></span><span class="mdlb"><button type="button" class="chipb" onclick="openCat('','${k}')">${tu('להחליף')}</button><button type="button" class="lnk" onclick="modelSet('${k}','')">${tu('לבטל')}</button></span></div>`
   :`<button type="button" class="catopen mdlopen" onclick="openCat('','${k}')"><span class="t"><b>${tu(k==='tbs'?'שולחן אחר מהאתר של קיסר':'כיסא אחר מהאתר של קיסר')}</b><small>${catCountTxt(L.length)}</small></span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>`};
function catItem(id){openItem(id);CAT.back=true;$('sheetBody').classList.remove('full');const b=$('sheetBody'),x=document.createElement('button');x.type='button';x.className='lnk catback';x.textContent=tu('חזרה לכל הציוד');x.onclick=()=>{CAT.back=false;openCat()};b.appendChild(x)}
