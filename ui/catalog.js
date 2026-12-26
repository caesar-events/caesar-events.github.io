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
// The picture's own list: a table or chair model from Caesar's site ("דגם אחר") is drawn as the app's similar piece, as the screen
// says ("בציור מופיע שולחן דומה"), so the app's table and chair stay in the picture's list and the guests still sit at tables. The
// customer's list and the spec keep the site model (engineIn takes the app's pieces out with modelOff). Without this the picture
// read a standing event with no dining tables at all (viz 23.12).
// (24.12) siteOut counts the tables by the site model's seats (tables, per_table) and the cloths follow it (clothFor), so the
// app's stand-in table takes the same count: the picture draws as many tables, chairs at each and cloths as the customer's list.
// Here and not in index.html, which keeps an inert vizList (engOut) for the speed budget: models exist only once this file is loaded (viz 24.12).
vizList=function(){if(!ENG_OK)return null;const i=engineIn(),m=new Set(modelOff());if(m.size)i.off=i.off.filter(id=>!m.has(id));const o=siteOut(CaesarEngine.compute(i));
  if(!o||!Array.isArray(o.lines)||!modelOn('tbs')||!(o.tables>0))return o;return{...o,lines:o.lines.map(l=>l.pictured&&/^per_table\./.test(l.rule||'')&&l.id===S.pick.table?{...l,qty:o.tables}:l)}};
const CAT_FEW=3;
const isSite=id=>/^site-/.test(id);
catNote=A=>UID()!=='he'&&A.some(isSite)?`<p class="cnote">${tu('שמות הפריטים מהאתר של קיסר כתובים בעברית.')}</p>`:'';
/* the spec page: a picture from before a list change does not go with the spec (the send passes viz only when vizShown()), so say so and offer the update (UX returning-customer walk 24.12) */
picNote=()=>VZ.on&&VZ.img&&!VZ.busy&&!vizShown()?`<p class="vnote">${tu('ההדמיה מלפני השינוי לא תצורף למפרט.')} <button class="lnk inl" onclick="go('result');realistic()">${tu('לעדכן את ההדמיה')}</button></p>`:'';
// a site piece linked to an engine piece the add list already shows (the bin, a heater) is that same piece: one row, the engine's
const dupEng=id=>isSite(id)&&!isOn(id)&&(P[id]&&P[id].a||[]).some(k=>ENG_X.includes(k)&&engShow(k));
addShort=function(ids){const n={},keep=[];let rest=0;ids.forEach(id=>{if(dupEng(id))return;if(!isSite(id)||isOn(id)){keep.push(id);return}const g=lgOf(id);n[g]=(n[g]||0)+1;if(n[g]<=CAT_FEW)keep.push(id);else rest++});return{keep,rest}};
const catCountTxt=n=>({he:n===1?'פריט אחד':`${n} פריטים`,en:n===1?'1 piece':`${n} pieces`,ru:`${n} ${typeof ruN==='function'?ruN(n,'предмет','предмета','предметов'):'шт.'}`,ar:`${n} قطعة`})[UIL()];
catOpenRow=(A,rest,all=A.filter(isSite).length)=>rest?`<button type="button" class="catopen" onclick="openCat()"><span class="lgi" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/></svg></span><span class="t"><b>${tu('לכל הציוד של קיסר')}</b><small>${catCountTxt(all)}</small></span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>`:'';
siteIn=()=>Object.keys(S.add||{}).filter(id=>/^site-\d{1,6}$/.test(id)&&S.add[id]&&P[id]).slice(0,60).map(id=>({id,q:1}));
// a request takes 60 site pieces at most (lines.ts MAX_SITE): the pieces past 60 are counted, so the spec and the rep say so (spec 23.12)
siteOver=()=>Math.max(0,Object.keys(S.add||{}).filter(id=>/^site-\d{1,6}$/.test(id)&&S.add[id]&&P[id]).length-60);
/* (24.12, engine's sample run) the cloths follow the site table that took the app table's place, the same as the server
   (supabase/functions/api/lines.ts): one per site table when the customer asked for cloths (or the style brings them), and
   none only because the app table needs one once that table is gone. */
clothFor=(t,ls)=>{if(!t)return ls;let cl,off=[];try{const i=engineIn();cl=i.cloth;off=i.off||[]}catch(e){cl=false}const asked=!off.includes('tablecloth')&&(cl===true||cl==='style');const i=ls.findIndex(l=>l.id==='tablecloth'&&l.rule==='cloth');
  if(i>=0)return asked?ls.map((l,j)=>j===i?{...l,qty:t.qty}:l):ls.filter((l,j)=>j!==i);
  return asked&&!ls.some(l=>l.id==='tablecloth')?ls.concat({id:'tablecloth',name:((typeof CaesarEngine!=='undefined'&&CaesarEngine.catalog&&CaesarEngine.catalog.tablecloth)||{}).name||'מפה לשולחן',qty:t.qty,unit:null,group:'textile',optional:false,rule:'cloth',reason:cl==='style'?'מפה לכל שולחן, לפי סגנון האירוע':'מפה לכל שולחן, לבקשת הלקוח',origin:'auto',pictured:true,checked:true}):ls};
siteOut=o=>{if(!o||!Array.isArray(o.lines))return o;const m=modelLines(null,o);if(m.length){const t=m.find(l=>l.group==='tables');const gone=new Set(modelOff());o={...o,lines:m.concat(clothFor(t,o.lines)),removed:(o.removed||[]).filter(r=>!gone.has(r.id)),...(t?{tables:t.qty,per_table:P[t.id].pt}:{})}}const add=siteIn().filter(p=>!o.lines.some(l=>l.id===p.id||(P[p.id].a||[]).includes(l.id))).map(p=>({id:p.id,name:P[p.id].n,qty:p.q,unit:null,group:P[p.id].g||null,optional:false,rule:null,reason:'בחרתם',origin:'picked',pictured:false,checked:true,...(P[p.id].d?{size:P[p.id].d}:{})}));
  const more=siteOver();return add.length||more?{...o,lines:o.lines.concat(add),...(more?{site_more:more}:{})}:o};
const CAT_SUB=20,CAT_HITS=40;
const catSub=id=>{const c=String(P[id]&&P[id].sc||'').trim(),i=c.lastIndexOf(' · ');if(i<0)return c;const h=c.slice(0,i).trim(),t=c.slice(i+3).trim();return /^(עד|מ-|מעל)\s/.test(t)?h+' '+t:t}; // "שולחנות · עד 4 אנשים" reads "שולחנות עד 4 אנשים"
const catMoreTxt=n=>({he:`ועוד ${n}. אפשר לכתוב עוד מילה כדי לצמצם.`,en:`And ${n} more. Add a word to narrow it down.`,ru:`И ещё ${n}. Добавьте слово, чтобы сузить поиск.`,ar:`و${n} أخرى. أضيفوا كلمة لتضييق البحث.`})[UIL()];
// a site name as the customer reads it: "ריפוד אפור -מודול פינה" gets a real dash (so the app shows "מודול פינה" as its second line), and "גבוהה/בונבונייר" a space each side of the slash so a phone can wrap it (UX 23.12)
const siteNm=n=>String(n||'').replace(/\s+-(?=\S)/g,' – ').replace(/([\u05D0-\u05EA])\/(?=[\u05D0-\u05EA])/g,'$1\u00a0/ ').slice(0,120);
// design 26.12 (UX's picky pass): one spelling of כיסא (the site writes כסא too), a word the site doubled ("אלון טבעי טבעי") once,
// ס״מ one way, and "עמדה ל DJ (די.ג'יי.)" says DJ once. Display only: the order still sends the piece's id, and the server names it
const siteTidy=n=>String(n||'').replace(/(^|[\s(])כסא(?=$|[\s)])/g,'$1כיסא').replace(/(^|\s)([\u05D0-\u05EA]{2,})\s+\2(?=$|\s)/g,'$1$2').replace(/ס"מ/g,'ס״מ').replace(/ל DJ \(די\.ג'יי\.\)/,'ל־DJ');
// the app's own group and sub-heading for a few site pieces the site files where a customer won't look (UX's picky pass, 26.12): poufs
// and stools with the other poufs, a coffee table with the lounge tables, counters with the buffets, a sink in the kitchen, a
// champagne bucket at the bar, a DJ stand or a pergola not under "grand tables", and the site's work services under their own
// heading. dg is only where the app shows the piece; P.g (the site's group) is what the order and the server keep
const siteView=i=>{const n=String(i.name||''),g=String(i.group||''),sc=String(i.site_category||'');
  if(g==='seating'&&/^(הדום|שרפרף|פוף)/.test(n))return{dg:'lounge',sc:'הדומים ושרפרפים'};
  if(g==='tables'&&/סלון/.test(n))return{dg:'lounge',sc:'שולחנות · שולחנות צד/סלון'};
  if(g==='tables'&&/^שולחנות · שולחנות (מפוארים|פלטה)/.test(sc))return{sc:'שולחנות ועמדות נוספים'};
  if(g==='service'&&/^מזנונים, ברי משקאות ודלפקים/.test(sc))return{dg:'buffet'};
  if(/^כיור/.test(n))return{dg:'kitchen',sc:'כלי אוכל וציוד מטבח · ציוד לחימום ולקירור + ציוד מטבח'};
  if(/^שמפניי?רה/.test(n))return{dg:'bar',sc:'ציוד לבר'};
  if(/קיסר קד"מ|במות ובינויים/.test(sc))return{sc:'במות, מיתוג ועבודות מיוחדות',late:1}; // work no home event needs (pool roofing, car displays, terrace work) goes last in its group (coordinator 26.12)
  return null};
// a site picture only from our own copy of Caesar's pictures (assets/products/site/), for models and add-ons alike: models showed a box (Noam 26.12, "למה אין תמונות כאן?")
const sImg=v=>/^assets\/products\/site\/[\w-]+\.(?:jpe?g|png|webp)$/.test(v||'')?v:'',sTh=v=>/^assets\/products\/site\/t\/[\w-]+\.webp$/.test(v||'')?v:'';
function siteFill(){return fetch('engine/site-catalog.json').then(r=>r.ok?r.json():null).then(c=>{const it=c&&(Array.isArray(c.items)?c.items:Object.values(c.items||{}));if(!it)return;let n=0;const late=[],moved=[];
    it.forEach(i=>{const a=Array.isArray(i&&i.app_ids)?i.app_ids.filter(x=>typeof x==='string'):[];if(!i||!/^site-\d{1,6}$/.test(i.id)||P[i.id]||a.some(x=>P[x]))return; // a piece the app shows as its own stays the app's; one linked only to an engine piece (כיסא קיסר, a heater) is a site piece too, so all 972 can be found (coordinator 26.12)
      const pt=Math.round(+i.per_table||0);
      // th: the 160px copy of a site picture, for list and spec rows; img (480px) stays for the piece's own sheet (design 25.12)
      // a model for "דגם אחר": a table with its count of diners and no chairs of its own, or a dining chair (the site's "כיסא גובה
      // רגיל", not a pouf or stool). Any other table (a set with its chairs, a DJ stand) or seat (kids' chairs, stools, the bride's
      // chair) is an ordinary add-on under "ציוד נוסף", so every site piece can be picked (23.12)
      if((i.group==='seating'&&/כיסא גובה רגיל/.test(i.site_category||'')&&!/^(הדום|שרפרף|פוף)/.test(i.name||''))||(i.group==='tables'&&pt>0&&pt<=40&&!i.with_chairs)){
        P[i.id]={n:siteNm(siteTidy(i.name)),d:i.size?siteTidy(String(i.size)).slice(0,80):'',g:i.group,sc:String(i.site_category||'').slice(0,80),p:0,img:sImg(i.img),th:sTh(i.thumb),pt:i.group==='tables'?pt:0,...(a.length?{a}:{})};(i.group==='tables'?SITE_TB:SITE_CH).push(i.id);n++;return}
      P[i.id]={n:siteNm(siteTidy(i.name)),d:i.size?siteTidy(String(i.size)).slice(0,80):'',g:String(i.group||''),sc:String(i.site_category||'').slice(0,80),p:0,img:sImg(i.img),th:sTh(i.thumb),...siteView(i),...(a.length?{a}:{})};(P[i.id].late?late:P[i.id].dg?moved:ADDS).push(i.id);n++});ADDS.push(...moved,...late); // a piece shown in another group joins after that group's own, so the group's headings keep the site's order
    siteEngPics();if(n&&['result','checkout'].includes(S.scr))keep()})}
// a site piece linked to an engine piece and with no picture of ours takes the engine's picture of it, Caesar's own photo on caesarevents.com
// (engine/catalog.json); once the engine is loaded, so again when the sheet opens
const sEng=v=>/^https:\/\/caesarevents\.com\/wp-content\/uploads\/[\w\/.%-]+\.(?:jpe?g|png|webp)$/i.test(v||'')?v:'';
function siteEngPics(){if(typeof engCat!=='function')return;for(const id in P){const x=P[id];if(!x||!x.a||x.img)continue;const v=x.a.map(k=>sEng(engCat(k).img)).find(Boolean);if(v)x.img=v}}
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
// a plural finds the single word; catNorm has already made a final ם a מ (UX 24.12)
const catWords=q=>catNorm(q).split(/\s+/).filter(Boolean).map(w=>/[\u05D0-\u05EA]{2,}(ימ|ות)$/.test(w)&&w.length>=5?w.slice(0,-2):w);
// the site's sub-group headings (catSub) in the customer's language; a heading that is not here stays Hebrew (UX 23.12)
const SUB_L={"שולחנות ועמדות נוספים":["More tables and stands","Другие столы и стойки","طاولات ومنصات أخرى"],"ציוד לבר":["Bar accessories","Для бара","مستلزمات البار"],"במות, מיתוג ועבודות מיוחדות":["Stages, branding and special projects","Сцены, брендинг и спецпроекты","منصات وهوية بصرية وأعمال خاصة"],"כיסא גובה רגיל":["Standard-height chairs","Стулья обычной высоты","كراسٍ بارتفاع عادي"],"כיסאות בר":["Bar chairs","Барные стулья","كراسي بار"],"כיסאות לילדים":["Kids' chairs","Детские стулья","كراسي أطفال"],"שולחנות מפוארים":["Grand tables","Нарядные столы","طاولات فاخرة"],"שולחנות פלטה (מצריכים מפה)":["Plain tables (need a tablecloth)","Простые столы (нужна скатерть)","طاولات بسيطة (تحتاج مفرشًا)"],"שולחנות צד/סלון":["Side and coffee tables","Приставные и журнальные столики","طاولات جانبية وطاولات قهوة"],"שולחנות עד 4 אנשים (בר/בית-קפה)":["Tables for up to 4 (bar or café)","Столы до 4 человек (бар или кафе)","طاولات حتى 4 أشخاص (بار أو مقهى)"],"מזנונים, ברי משקאות ודלפקים":["Buffets, drink bars and counters","Буфеты, бары и стойки","بوفيهات وبارات مشروبات وكاونترات"],"ציוד משלים לאירוע":["More for your event","Ещё для мероприятия","معدات مكمّلة للمناسبة"],"כלים קבלת פנים":["Reception serveware","Посуда для фуршета","أواني الاستقبال"],"ציוד לחימום ולקירור + ציוד מטבח":["Heating, cooling and kitchen equipment","Подогрев, охлаждение и кухня","معدات التسخين والتبريد والمطبخ"],"כוסות + שתייה חמה":["Glasses and hot drinks","Бокалы и горячие напитки","كؤوس ومشروبات ساخنة"],"צלחות, קערות, מגשים וסכו\"ם":["Plates, bowls, trays and cutlery","Тарелки, миски, подносы и приборы","صحون وأوعية وصوانٍ وأدوات مائدة"],"כורסאות":["Armchairs","Кресла","كراسٍ بذراعين"],"ספות":["Sofas","Диваны","كنب"],"ישיבה נמוכה, גן ואלטרנטיבי":["Low, garden and casual seating","Низкая, садовая и необычная мебель для сидения","جلسات منخفضة وللحدائق وغير تقليدية"],"ריהוט אינדונזי":["Indonesian furniture","Индонезийская мебель","أثاث إندونيسي"],"הדומים ושרפרפים":["Poufs and stools","Пуфы и табуреты","بوفات ومقاعد بلا ظهر"],"רעיונות ריהוט":["Setup ideas","Идеи оформления","أفكار لتنسيق المكان"],"כלי עיצוב":["Decor pieces","Предметы декора","قطع ديكور"],"קיסר קד\"מ":["Caesar promotional items","Промо-продукция Caesar","منتجات ترويجية من قيصر"],"במות ובינויים":["Stages and structures","Сцены и конструкции","منصات وإنشاءات"],"קרונות":["Trailers","Трейлеры","مقطورات"],"פרגולות ובינויים":["Pergolas and structures","Перголы и конструкции","عرائش وإنشاءات"]},subL=s=>{const i={en:0,ru:1,ar:2}[UIL()],t=i!=null&&Object.hasOwn(SUB_L,s)&&SUB_L[s];return t?t[i]:s};
const CATH={},catHit=(id,ws)=>{const L=UIL(),k=L+'|'+id,h=CATH[k]||(CATH[k]=(he=>he+' '+catNorm(catKw(he,L)))(catNorm(pn(id)+' '+(uiNm(id)||'')+' '+catSub(id)+' '+subL(catSub(id))+' '+tu(lgName(lgOf(id)))+' '+lgName(lgOf(id)))));return ws.every(w=>h.includes(w)||L!=='he'&&(t=>t&&h.includes(t))(catStem(w)))}; // each piece's words are worked out once (code 23.12: smooth on a slow phone)
/* (UX 24.12) the site spells a word several ways (כיסא/כסא, כורסא/כורסה/כורסת, שמשיה/שמשייה): after the exact matches come the
   same words without inner ו/י and with one final א/ה/ת; one wrong letter only when nothing else matches */
const heFold=w=>/^[\u05D0-\u05EA]{3,}$/.test(w)?(v=>(v[0]+v.slice(1).replace(/וו/g,'ב').replace(/[וי]/g,'')).replace(/[אהת]$/,'ה'))(w.length>=5?w.replace(/(ימ|ות)$/,''):w):w, // a plural ending off, וו is a v
ed1=(a,b)=>{if(a===b)return true;const x=a.length,y=b.length;if(Math.abs(x-y)>1)return false;let i=0;while(i<x&&i<y&&a[i]===b[i])i++;return x===y?a.slice(i+1)===b.slice(i+1):x<y?a.slice(i)===b.slice(i+1):a.slice(i+1)===b.slice(i)},
CATF={},catNear=(id,ws,typo)=>{const k=UIL()+'|'+id;catHit(id,[]);const hs=CATF[k]||(CATF[k]=CATH[k].split(/\s+/).filter(Boolean).map(heFold));
  return ws.every(w=>catHit(id,[w])||(f=>f.length>=3&&hs.some(h=>h.startsWith(f)||typo&&f.length>=4&&[0,1,-1].some(d=>ed1(f,h.slice(0,f.length+d)))))(heFold(w)))},
catHits=(ids,ws)=>{const ex=ids.filter(id=>catHit(id,ws)),E=new Set(ex),nr=ids.filter(id=>!E.has(id)&&catNear(id,ws));return ex.length||nr.length?ex.concat(nr):ids.filter(id=>catNear(id,ws,1))};
const catIds=()=>CAT.kind?(CAT.kind==='tbs'?SITE_TB:SITE_CH).filter(id=>P[id]):addIds().filter(id=>!ENG_X.includes(id));
function catOpen(g,kind){siteEngPics();if((kind||'')!==CAT.kind){CAT.kind=kind||'';CAT.q='';CAT.open={};$('sheetBody').innerHTML=''}if(CAT.kind)CAT.g='';const ids=CAT.ids=catIds(),gs=LG.filter(([k])=>ids.some(id=>lgOf(id)===k)).map(([k])=>k);CAT.g=g&&gs.includes(g)?g:CAT.ret&&gs.includes(CAT.g)?CAT.g:(gs[0]||'');CAT.ret=false; // opens on the first group, seating (UX's picky pass 26.12: it opened on "ציוד נוסף"); back from a piece's own sheet, the same group
  $('sheetBody').classList.add('full');catDraw();$('sheet').classList.add('open')}
function catRow(id){if(CAT.kind)return mdlRow(id);const sel=isOn(id)||(P[id].a||[]).some(k=>typeof engQ==='function'&&engQ(k)>0),nm=pn(id),sp=!uiNm(id)&&nmParts(nm);
  return `<div class="it${sel?' on':''}" data-id="${id}"><button class="itm" onclick="catItem('${id}')">${thumb(id)}<span class="tx">${(t=>t?`<b dir="auto">${esc(t)}</b>${heNm(nm)}`:sp?`<b${heL(nm)}>${esc(sp[0])}</b><small class="nmt"${heL(nm)}>${esc(sp[1])}</small>`:`<b${heL(nm)}>${esc(unitNb(nm))}</b>`)(uiNm(id))}</span></button><button class="pk${sel?' on':''}" aria-label="${esc(uiAct(sel?'להסיר':'להוסיף',uiNm(id)||nm))}"${heL(uiNm(id)||nm)} onclick="catPick('${id}')"><span aria-hidden="true">${sel?'✓':'+'}</span></button></div>`}
// a piece with a picture before one with its group's icon, each kept in the site's order (UX's picky pass 26.12: the sheet opened on boxes)
const picFirst=L=>L.filter(id=>P[id].img||P[id].q).concat(L.filter(id=>!(P[id].img||P[id].q)));
function catBody(){const ids=CAT.ids||catIds(),ws=catWords(CAT.q);if(CAT.kind&&ws.length){const hit=catHits(ids,ws);return hit.length?`<div class="list">${hit.slice(0,CAT_HITS).map(catRow).join('')}</div>`+(hit.length>CAT_HITS?`<p class="lnone" role="status">${catMoreTxt(hit.length-CAT_HITS)}</p>`:''):`<p class="lnone" role="status">${tu('לא מצאנו ציוד בשם הזה. אפשר לכתוב אותו בבקשה לנציג בשלב הבא.')}</p>`}
  if(ws.length){const hit=catHits(ids,ws),L=hit.slice(0,CAT_HITS);
    if(!hit.length)return `<p class="lnone" role="status">${tu('לא מצאנו ציוד בשם הזה. אפשר לכתוב אותו בבקשה לנציג בשלב הבא.')}</p>`;
    return LG.filter(([k])=>L.some(id=>lgOf(id)===k)).map(([k,n])=>`<h5 class="lgs">${lgIcon(k)}<span>${uiCap(tu(n))}</span></h5><div class="list">${L.filter(id=>lgOf(id)===k).map(catRow).join('')}</div>`).join('')+(hit.length>L.length?`<p class="lnone" role="status">${catMoreTxt(hit.length-L.length)}</p>`:'')}
  const G=CAT.kind?ids:ids.filter(id=>lgOf(id)===CAT.g),subs=[];G.forEach(id=>{const s=catSub(id);if(!subs.includes(s))subs.push(s)});const one=subs.length<2;
  return subs.map((s,i)=>{const L=picFirst(G.filter(id=>catSub(id)===s)),key=CAT.g+'|'+i,cut=!CAT.open[key]&&L.length>CAT_SUB+1,rest=cut?L.filter((id,j)=>j>=CAT_SUB&&!isOn(id)).length:0;
    return `${one||!s?'':(t=>`<h5 class="lgs"${heL(t)}>${esc(t)}</h5>`)(subL(s))}<div class="list">${L.filter((id,j)=>!cut||j<CAT_SUB||isOn(id)).map(catRow).join('')}</div>${cut&&rest?`<button type="button" class="lgmore" onclick="CAT.open['${key}']=1;catDraw('${key}')">${lgMoreTxt(rest)}</button>`:''}`}).join('')}
function catDraw(more){const b=$('sheetBody'),a=document.activeElement,fid=a&&b.contains(a)&&a.closest('.it')?a.closest('.it').dataset.id:'',inF=a&&a.id==='cfind',st=$('catl')?$('catl').scrollTop:CAT.st||0,ids=CAT.ids||catIds(),gs=LG.filter(([k])=>ids.some(id=>lgOf(id)===k));
  if(!$('catl')){b.innerHTML=`<div class="cath"><h4>${tu(CAT.kind==='tbs'?'דגם אחר: שולחנות':CAT.kind==='chs'?'דגם אחר: כיסאות':'כל הציוד של קיסר')}</h4><button type="button" class="lnk catdone" onclick="closeSheet()">${tu('סיימתי')}</button></div><p class="vh" id="cfound" role="status"></p>
   <div class="lfind"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/></svg><input type="search" id="cfind" enterkeyhint="search" autocomplete="off" aria-label="${tu('לחפש ציוד')}" placeholder="${tu('לחפש ציוד')}" value="${esc(CAT.q)}" oninput="catFind(this.value)"></div>${UID()!=='he'?`<p class="cnote">${tu('שמות הפריטים מהאתר של קיסר כתובים בעברית. אפשר לחפש גם בשפה שלכם.')}</p>`:''}
   <nav class="ljump catg" aria-label="${tu('קבוצות ציוד')}"></nav><div class="catl" id="catl"></div>`}
  const nav=b.querySelector('.catg');nav.hidden=!!CAT.kind||!!catWords(CAT.q).length;
  nav.innerHTML=gs.map(([k,n])=>{const c=ids.filter(id=>lgOf(id)===k&&isOn(id)).length;return `<button type="button" data-g="${k}" aria-pressed="${k===CAT.g}" onclick="catGo('${k}')">${lgIcon(k)}<span>${uiCap(tu(n))}</span>${c?`<small class="lgn"><span aria-hidden="true">✓</span> <bdi>${c}</bdi><span class="vh"> ${tu('נבחרו')}</span></small>`:''}</button>`}).join('');
  const l=$('catl');l.innerHTML=catBody();l.scrollTop=st;
  {const ws=catWords(CAT.q),n=ws.length?catHits(ids,ws).length:0,f=$('cfound');if(f)f.textContent=n?catCountTxt(n):''}
  const cur=nav.querySelector('[aria-pressed=true]');if(cur&&cur.scrollIntoView&&!inF)cur.scrollIntoView({block:'nearest',inline:'nearest'});
  if(fid){const r=l.querySelector(`.it[data-id="${fid}"] .pk`);if(r)r.focus({preventScroll:true})}
  else if(CAT.from){const r=l.querySelector(`.it[data-id="${CAT.from}"] .itm`);if(r)r.focus({preventScroll:true})}CAT.st=0;CAT.from=''} // back from a piece's own sheet: the same place in the list, on the same piece (UX catalog walk 24.12)
function catGo(k){CAT.g=k;const l=$('catl');if(l)l.scrollTop=0;catDraw();const f=$('catl')&&$('catl').querySelector('.itm');if(f)f.focus({preventScroll:true})}
function catFind(v){CAT.q=String(v||'');catDraw()}
function catPick(id){if(EXTRAS.includes(id))setPick('x',id);else setAdd(id);catDraw()}
const mdlPer=n=>({he:`עד ${n} לשולחן`,en:`Up to ${n} per table`,ru:`До ${n} за столом`,ar:`حتى ${n} على الطاولة`})[UIL()];
// a site piece's size in the customer's language: its few Hebrew words (ס״מ, גובה, קוטר…) are swapped; if any other Hebrew is left it stays Hebrew as a whole (UX 23.12)
const SIZE_W={'ס"מ':['cm','см','سم'],'ס״מ':['cm','см','سم'],'גובה':['height','высота','ارتفاع'],'וגובה':['and height','и высота','وارتفاع'],'קוטר':['diameter','диаметр','قطر'],'וקוטר':['and diameter','и диаметр','وقطر'],'רוחב':['width','ширина','عرض'],'עומק':['depth','глубина','عمق'],'מושב':['seat','сиденье','مقعد'],'לבחירה':['of your choice','на выбор','حسب الاختيار'],'או':['or','или','أو'],'עד':['up to','до','حتى'],'בחוץ':['outside','снаружи','من الخارج'],'מתכוונן':['adjustable','регулируемый','قابل للتعديل'],'ו':['and','и','و']},
sizeL=d=>{const i={en:0,ru:1,ar:2}[UIL()];if(i==null)return d;const t=d.replace(/[\u05D0-\u05EA"״]+/g,w=>Object.hasOwn(SIZE_W,w)?SIZE_W[w][i]:w);return/[\u05D0-\u05EA]/.test(t)?d:t};
// design 26.12 (Noam's photo): every model row has one shape, a name and one line under it. A second part of the name that is only a
// measurement ("1.6 מ'", "120/60") is already in the size, so it is not shown as a line of its own. The seats and the size are each
// a line of their own, the same in every row, and the size keeps its last word with the one before, so "75" is never left alone
const mdlMeasure=t=>/^[\d.,/×x\s\u00a0–-]+(?:(?:ס["״]מ|מ['׳]|מטר|מ)\.?)?$/.test(String(t||'').trim()),lastNb=t=>String(t).replace(/ (?=\S+$)/,'\u00a0');
function mdlRow(id){const k=CAT.kind,sel=S.pick[k]===id&&!!modelOn(k),nm=pn(id),sp0=nmParts(nm),sp=sp0&&!(P[id].d&&mdlMeasure(sp0[1]))?sp0:null,ttl=sp0&&!sp?sp0[0]:nm,sub=[k==='tbs'&&P[id].pt?`<span class="msz">${esc(mdlPer(P[id].pt))}</span>`:'',P[id].d?(z=>`<span class="msz"${heL(z)}>${esc(z)}</span>`)(lastNb(unitNb(sizeL(P[id].d)))):''].filter(Boolean).join('<span class="vh">, </span>');
  return `<div class="it${sel?' on':''}" data-id="${id}"><button class="itm" aria-pressed="${sel}" onclick="modelSet('${k}','${id}')">${thumb(id)}<span class="tx">${sp?`<b${heL(nm)}>${esc(sp[0])}</b><small class="nmt"${heL(nm)}>${esc(sp[1])}</small>`:`<b${heL(nm)}>${esc(unitNb(ttl))}</b>`}${sub?`<small>${sub}</small>`:''}</span></button><button class="pk${sel?' on':''}" tabindex="-1" aria-hidden="true" onclick="modelSet('${k}','${id}')"><span aria-hidden="true">${sel?'✓':'+'}</span></button></div>`}
function modelSet(k,id){if(k!=='tbs'&&k!=='chs')return;S.pick[k]=id||'';S.edited=true;S.before=false;if(S.advice&&typeof describe==='function')S.advice=describe();const o=SHEET.open;closeSheet();keep();const r=document.querySelector('.mdl');if(r&&id)r.classList.add('just');
  const b=document.querySelector(`#scr [onclick="openCat('','${k}')"]`);if(b){if(o)SHEET.from=b;else b.focus({preventScroll:true})}}
modelLine=k=>{if(S.layout==='bar')return'';const L=k==='tbs'?SITE_TB:SITE_CH;if(!L.length)return'';const v=modelOn(k);
  return v?`<div class="mdl"><span class="tx"><small>${tu('דגם מהאתר של קיסר')}</small><b${heL(pn(v))}>${esc(unitNb(pn(v)))}</b>${k==='tbs'&&P[v].pt?`<small>${mdlPer(P[v].pt)}</small>`:''}<small class="mdlp">${tu(k==='tbs'?'בציור מופיע שולחן דומה.':'בציור מופיע כיסא דומה.')}</small></span><span class="mdlb"><button type="button" class="chipb" onclick="openCat('','${k}')">${tu('להחליף')}</button><button type="button" class="lnk" onclick="modelSet('${k}','')">${tu('לבטל')}</button></span></div>`
   :`<button type="button" class="catopen mdlopen" onclick="openCat('','${k}')"><span class="t"><b>${tu(k==='tbs'?'שולחן אחר מהאתר של קיסר':'כיסא אחר מהאתר של קיסר')}</b><small>${catCountTxt(L.length)}</small></span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>`};
function catItem(id){const l=$('catl');CAT.st=l?l.scrollTop:0;CAT.from=id;openItem(id);CAT.back=true;$('sheetBody').classList.remove('full');const b=$('sheetBody'),x=document.createElement('button');x.type='button';x.className='lnk catback';x.textContent=tu('חזרה לכל הציוד');x.onclick=()=>{CAT.back=false;CAT.ret=true;openCat()};b.appendChild(x)}
// A photo from Caesar's site shot on grey, or in a room: its tile takes the photo's own corner colour, so it never shows as a grey band inside a white square (design 25.12). It lives here, not in index.html, because site pictures only show once this file is in (home speed budget)
if(typeof document==='object'&&document.addEventListener){const TN=new Map(),tn=(t,c)=>{if(c){t.style.backgroundColor=c;t.classList.add('tn')}};document.addEventListener('load',e=>{const t=e.target;if(!t||t.tagName!=='IMG'||t.dataset.fb!==''||!/assets\/products\/site\//.test(t.src)||!t.closest||!t.closest('.itm,.row'))return;if(TN.has(t.src))return tn(t,TN.get(t.src));let c='';try{const w=t.naturalWidth,h=t.naturalHeight;if(w>6&&h>6){const k=document.createElement('canvas');k.width=2;k.height=1;const x=k.getContext('2d');x.drawImage(t,0,0,3,3,0,0,1,1);x.drawImage(t,w-3,h-3,3,3,1,0,1,1);const d=x.getImageData(0,0,2,1).data,a=[d[0],d[1],d[2]],b=[d[4],d[5],d[6]];if(Math.max(...a.map((v,i)=>Math.abs(v-b[i])))<24&&(a[0]+a[1]+a[2])/3<240)c=`rgb(${a.map((v,i)=>(v+b[i])>>1).join(',')})`}}catch(_){}TN.set(t.src,c);tn(t,c)},true)}
