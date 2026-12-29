// The leads, as a CRM for Caesar's salespeople (Noam 29.12: "יותר לכיוון ה-CRM ... שהם יוכלו לשנות את הסטטוס"; the sketch he
// approved, caesar/day-29-12/leads-sketch/crm-*.png). It runs in admin.html's scope: call, esc, $, say, ROLE, show are the page's.
// The data and the actions are spec's; the look is design's (ui/admin.css), by the class names agreed on 29.12: .now/.nowcard,
// .llist/.lbar/.lrows/.lrow/.st, .ccard/.chead/.acts/.cevent/.chandle/.cspec/.chist/.clog, .xl. Customers here are real people:
// nothing of theirs leaves this page but through the server's Excel answer, and no price is shown anywhere.
'use strict';
const LS={rows:[],f:'open',q:'',from:'',to:'',sel:new Set(),today:'',limits:{new_days:1,open_days:3},exp:false,tr:false,open:''};
const CRM_HE={new:'חדש',in_talk:'בטיפול',no_answer:'לא ענו',won:'נסגר',lost:'לא נסגר'};
// why a lead was lost (UX 29.12): one of five, kept at the start of the note as "סיבה: X. " (admin/leads.ts LOST_REASONS, same words)
const LOST_REASONS=['תאריך תפוס','הזמינו במקום אחר','לא רלוונטי יותר','לא ענו','אחר'],REASON_RE=new RegExp(`^סיבה: (${LOST_REASONS.join('|')})(?:\\. |\\.?$)`);
const reasonOf=n=>(REASON_RE.exec(String(n||''))||[])[1]||'',withReason=(n,r)=>{const rest=String(n||'').replace(REASON_RE,'');return ((LOST_REASONS.includes(r)?`סיבה: ${r}. `:'')+rest).slice(0,300)};
// the name the staff member types once (it goes with every change into the log); kept on this device only, not a secret
let WHO=(()=>{try{return localStorage.getItem('caesar_who')||''}catch(e){return''}})();
const whoOk=()=>WHO.trim().length>=2;
function setWho(v){WHO=String(v||'').replace(/[<>]/g,'').trim().slice(0,40);try{localStorage.setItem('caesar_who',WHO)}catch(e){}}
// in the preview (admin/demo.js) no button calls, writes or opens WhatsApp: the links are empty, whoever draws them
const waOf=p=>{const n=String(p||'').replace(/\D/g,'');return n?'https://wa.me/'+(n.startsWith('0')?'972'+n.slice(1):n):''};
const telOf=p=>{const n=String(p||'').replace(/[^\d+]/g,'');return n?'tel:'+n:''};
const dmy=d=>{const m=/^(\d{4})-(\d\d)-(\d\d)/.exec(String(d||''));return m?`${+m[3]}.${+m[2]}.${m[1]}`:''};
const ago=iso=>{const t=Date.parse(iso);if(!t)return'';const m=Math.round((Date.now()-t)/6e4);return m<60?`לפני ${Math.max(1,m)} דק׳`:m<1440?`לפני ${Math.round(m/60)} שע׳`:dmy(new Date(t).toISOString())};
const idleText=r=>r.state==='done'?'':r.idle===0?'היום':r.idle===1?'יום אחד':`${r.idle} ימים`;
const ilDay=iso=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem'}).format(new Date(iso));

async function loadLeads(draw=true){const d=await call('leads');Object.assign(LS,{rows:d.leads||[],today:d.today||'',limits:d.limits||LS.limits,exp:!!d.export,tr:!!d.tracking,counts:d.counts||{}});
  LS.sel=new Set([...LS.sel].filter(id=>LS.rows.some(r=>r.id===id)));if(draw){drawLeads();leadsWatch()}}
// what to do now (design owns this markup since 29.12, on spec's data and actions): the five statuses, which add up to "all",
// then two filters across the statuses: waiting past the limit (stuck) and call back today (or already past its date)
// coordinator 29.12 (admin-simpler.md): four filters that fit a phone; late ones are on top and red, so they need no filter of their own
const TABS=[['open','לטיפול'],['new','חדש'],['due','לחזור'],['done','סגורות']];
const isDone=r=>r.crm==='won'||r.crm==='lost';
const visibleLog=l=>{const gone=new Set((l||[]).filter(x=>x.act==='undo'&&x.ref).map(x=>x.ref));return (l||[]).filter(x=>x.act!=='undo'&&!gone.has(x.at))};
const addDays=(d,n)=>{const t=Date.parse(d+'T12:00:00Z');return t?new Date(t+n*864e5).toISOString().slice(0,10):''};
const isDue=r=>!isDone(r)&&!!r.callback_on&&r.callback_on<=LS.today;
const short=d=>{const m=/^(\d{4})-(\d\d)-(\d\d)/.exec(String(d||''));return m?`${+m[3]}.${+m[2]}`:''};
const dayAdd=n=>{const t=Date.parse((LS.today||new Date().toISOString().slice(0,10))+'T12:00:00Z')+n*864e5;return new Date(t).toISOString().slice(0,10)};
const cbText=r=>!r.callback_on?'—':r.callback_on===LS.today?'היום':r.callback_on===dayAdd(1)?'מחר':short(r.callback_on);
const waitText=r=>isDone(r)?'':r.crm==='new'?ago(r.at):isDue(r)?(r.callback_on<LS.today?`לחזור, עבר ${short(r.callback_on)}`:'לחזור היום'):(r.idle?`${r.idle===1?'יום':r.idle+' ימים'} בלי עדכון`:'עודכן היום');
const waitKind=r=>r.stuck||(isDue(r)&&r.callback_on<LS.today)?'late':isDue(r)?'soon':'';
LS.sort=LS.sort||{k:'wait',dir:-1};
// the order of "מי מחכה" (coordinator 29.12, from UX's walk): new ones nobody took, oldest first; then a call-back whose time has
// passed; then one in handling with no update past the manager's limit; then a call-back today; then the rest, longest waiting
// first; closed ones last. One number per lead, higher first (the list sorts wait descending): its tier, then minutes waiting.
const waitMin=r=>{const t=Date.parse(r.v||r.at);return t?Math.min(9e5,Math.max(0,Math.round((Date.now()-t)/6e4))):0};
const waitTier=r=>isDone(r)?0:r.crm==='new'&&!r.handler?6:r.callback_on&&r.callback_on<LS.today?5:(r.crm==='in_talk'||r.crm==='no_answer')&&r.stuck?4:r.callback_on&&r.callback_on===LS.today?3:2;
const waitRank=r=>waitTier(r)*1e6+(r.crm==='new'&&!r.handler&&!isDone(r)?Math.min(9e5,Math.round((Date.now()-(Date.parse(r.at)||Date.now()))/6e4)):waitMin(r));
const ORDER_LINE='בראש: פניות חדשות בלי מטפל, אחריהן חזרות שעבר זמנן, פניות שתקועות בטיפול וחזרות של היום. סגורות בסוף.';
const SORT={wait:waitRank,name:r=>String(r.name||''),crm:r=>['new','in_talk','no_answer','won','lost'].indexOf(r.crm),handler:r=>String(r.handler||'ת'),cb:r=>r.callback_on||'9999',at:r=>String(r.at||'')};
const inTab=(r,k)=>k==='open'||k==='todo'?!isDone(r):k==='done'||k==='closed'?isDone(r):k==='due'?isDue(r):k==='stuck'?!!r.stuck:k?r.crm===k:true;
function tabCount(k){return LS.rows.filter(r=>inTab(r,k)).length}
// a phone as Israelis write it: +972 or 972 for the leading 0 (UX's walk 29.12: "+972 56-123-4567" found nothing)
const il0=d=>/^972\d{8,9}$/.test(d)?'0'+d.slice(3):d;
function leadsShown(){const q=LS.q.trim().toLowerCase(),dq=il0(q.replace(/\D/g,'')),f=LS.f,{k,dir}=LS.sort,key=SORT[k]||SORT.wait;
  return LS.rows.filter(r=>{if(!q&&!inTab(r,f))return false;const d=ilDay(r.at);if(LS.from&&d<LS.from)return false;if(LS.to&&d>LS.to)return false;
    if(!q)return true;return[r.name,r.email,r.kind,r.handler,r.note].some(x=>String(x||'').toLowerCase().includes(q))||(dq.length>=3&&il0(String(r.phone||'').replace(/\D/g,'')).includes(dq))})
    .sort((a,b)=>{const x=key(a),y=key(b);return(x<y?-1:x>y?1:(a.at<b.at?1:-1))*(x===y?1:dir)})}
const arrived=iso=>{const t=Date.parse(iso);if(!t)return'';return Date.now()-t<864e5?ago(iso):short(ilDay(iso))};
const lwide=()=>matchMedia('(min-width:1100px)').matches;
const hands=()=>[...new Set(LS.rows.map(r=>r.handler).filter(Boolean))].sort();
function handlerSel(r,cls){const hs=hands();return`<select class="${cls}${r.handler?'':' none'}" aria-label="מטפל" ${LS.tr?'':'disabled'} onchange="pickHandler(this,'${esc(r.id)}')"><option value="">לבחור</option>${hs.map(h=>`<option ${h===r.handler?'selected':''}>${esc(h)}</option>`).join('')}<option value="__new">שם חדש…</option></select>`}
// a new name: the list becomes a box for one name, saved when the rep leaves it
function pickHandler(el,id){if(el.value!=='__new'){if(id)rowSave(id,{fields:{handler:el.value}});return}
  const i=document.createElement('input');i.className=el.className.replace(' none','');i.maxLength=40;i.placeholder='שם המטפל';i.setAttribute('aria-label','שם המטפל');el.replaceWith(i);i.focus();
  i.addEventListener('change',()=>{if(i.value.trim()&&id)rowSave(id,{fields:{handler:i.value.trim()}})})}
// the call-back: a small button that opens היום, מחר, בעוד שבוע, a date, or none; no raw date box in the row
function cbMenu(r){return`<details class="lcbm"${LS.tr?'':' inert'}><summary aria-label="${r.callback_on?'לחזור: '+esc(cbText(r))+'. לשנות':'לקבוע מתי לחזור'}">${r.callback_on?esc(cbText(r)):'לקבוע'}</summary><div class="lmenu" role="menu">
  <button type="button" role="menuitem" onclick="setCb('${esc(r.id)}',dayAdd(0),this)">היום</button><button type="button" role="menuitem" onclick="setCb('${esc(r.id)}',dayAdd(1),this)">מחר</button>
  <button type="button" role="menuitem" onclick="setCb('${esc(r.id)}',dayAdd(7),this)">בעוד שבוע</button><span class="lpick"><button type="button" role="menuitem" onclick="pickDate(this)">תאריך אחר…</button><input type="date" tabindex="-1" aria-hidden="true" value="${esc(r.callback_on||'')}" onchange="setCb('${esc(r.id)}',this.value,this)"></span>
  ${r.callback_on?`<button type="button" role="menuitem" class="link" onclick="setCb('${esc(r.id)}',null,this)">בלי תאריך</button>`:''}</div></details>`}
// the phone's or computer's own calendar, opened from a button: the page never shows a typed date box (mm/dd/yyyy)
function pickDate(b){const i=b.parentNode.querySelector('input');try{i.showPicker()}catch(e){i.focus();i.click()}}
function setCb(id,d,el){const m=el.closest('details');if(m)m.open=false;rowSave(id,{fields:{callback_on:d||null}})}
function drawLeads(){const open=LS.open&&LS.card,card=open?cardHtml():'',onlyCard=!!open; // the card has the whole screen, on the computer too (two columns, crm-card-1440)
  const dv0=open&&$('dv-'+LS.card.id),dvKeep=dv0&&!dv0.querySelector('.dv-wait')?dv0.innerHTML:'';
  const who=whoOk()?'':`<form class="card who" onsubmit="event.preventDefault();setWho(this.w.value);drawLeads()"><label>השם שלך<input name="w" required minlength="2" maxlength="40" autocomplete="name"></label><span class="hint">נרשם ליד כל שינוי, כדי שכולם יראו מי טיפל.</span><button>להמשיך</button></form>`;
  if(onlyCard){$('leads').innerHTML=`<div class="crm">${who}${card}</div>`;dvBack(dvKeep);return}
  const tab=([k,t])=>`<button type="button" class="lf" aria-pressed="${LS.f===k}" onclick="LS.f='${k}';LS.open='';drawLeads()">${t} <small>${tabCount(k)}</small></button>`;
  $('leads').innerHTML=`<div class="crm">`+who+`<div class="lhead"><h2>פניות</h2><span class="sp"></span>${LS.exp?`<details class="lxl"><summary class="b sm xl"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>אקסל</summary><div class="lmenu" role="menu"><b class="lmh">אילו פניות להוריד?</b>
    ${[[7,'שבוע אחרון'],[30,'חודש אחרון'],[90,'שלושה חודשים']].map(([n,t])=>`<button type="button" role="menuitem" onclick="leadsFile(this,${n})">${t} <small>${fileCount(n)}</small></button>`).join('')}</div></details>`:''}</div>
   <nav class="lft" aria-label="סינון">${TABS.map(tab).join('')}</nav>
   <div class="lbar" role="search"><input type="search" class="lfind" id="lq" placeholder="שם, טלפון, מייל או אירוע" aria-label="חיפוש פנייה" value="${esc(LS.q)}" oninput="LS.q=this.value;drawRows()"></div>
   <div class="lbulk" id="lbulk" hidden><b id="lbn"></b><span class="sp"></span><select id="lbs" aria-label="מצב למסומנים"><option value="">לשנות מצב</option>${Object.entries(CRM_HE).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select>
    <input id="lbh" list="lhs" placeholder="להעביר למטפל" aria-label="מטפל למסומנים" maxlength="40"><button type="button" class="b sm" onclick="bulkSave(this)">להחיל</button><button type="button" class="b sm" onclick="LS.sel.clear();drawRows()">לבטל בחירה</button></div>
   <datalist id="lhs">${hands().map(h=>`<option value="${esc(h)}">`).join('')}</datalist>
   <div class="${open?'lsplit':''}"><div class="lwrap" id="lrows"></div>${card}</div>
   <p class="hint lfnote" id="lfnote" hidden>קובץ שהורד נשאר אצלכם רק כל עוד צריך לטפל בפניות, ונמחק אחר כך. לקוח שביקש מחיקה, צריך למחוק גם מהקבצים שהורדו.</p></div>`;
  drawRows();dvBack(dvKeep)}
// the red-line limits (manager only): drawn in נתונים, under "כלים למנהל" (admin-simpler.md)
function limitsForm(){const L=LS.limits;return`<form class="llim" data-mgr onsubmit="event.preventDefault();setLimits(this)"><h3>מתי פנייה מסומנת באדום</h3><p class="hint">הגדרה אחת לכל הצוות.</p>
    <div class="lrow"><span>פנייה חדשה שאף אחד לא לקח</span><span class="lnum"><button type="button" aria-label="פחות" onclick="numStep(this,-1)">−</button><input name="a" type="number" min="1" max="30" value="${L.new_days}" aria-label="ימים"><button type="button" aria-label="יותר" onclick="numStep(this,1)">+</button></span></div>
    <div class="lrow"><span>בטיפול, בלי עדכון</span><span class="lnum"><button type="button" aria-label="פחות" onclick="numStep(this,-1)">−</button><input name="b" type="number" min="1" max="60" value="${L.open_days}" aria-label="ימים"><button type="button" aria-label="יותר" onclick="numStep(this,1)">+</button></span></div>
    <button class="b pri">לשמור</button></form>`}
// the delivery line under the card's spec: kept across redraws (a sort, a filter), fetched when the card is new
function dvBack(html){if(!LS.card)return;const el=$('dv-'+LS.card.id);if(!el)return;if(html)el.innerHTML=html;else if(typeof loadDeliveries==='function')loadDeliveries([LS.card.id])}
// what the Excel file holds: the leads that arrived in the chosen days, whatever filter is open
function fileCount(days){const from=dayAdd(-days),n=LS.rows.filter(r=>ilDay(r.at)>=from).length;return n===1?'פנייה אחת':`${n} פניות`}
function numStep(b,d){const i=b.parentNode.querySelector('input');i.value=Math.max(+i.min,Math.min(+i.max,(+i.value||0)+d))}
function sortBy(k){LS.sort=LS.sort.k===k?{k,dir:-LS.sort.dir}:{k,dir:k==='wait'||k==='at'?-1:1};drawRows()}
function th(k,t,cls){const on=LS.sort.k===k;return`<th class="${cls}" aria-sort="${on?(LS.sort.dir<0?'descending':'ascending'):'none'}"><button type="button" onclick="sortBy('${k}')">${t}</button></th>`}
function rowHtml(r){const sel=LS.sel.has(r.id),k=waitKind(r);
  return`<tr data-s="${esc(r.crm)}" class="${r.stuck?'late':''}${sel?' sel':''}"${LS.open===r.id?' aria-current="true"':''} onclick="if(!event.target.closest('select,input,button,details,a,label'))openLead('${esc(r.id)}')">
   <td class="lc-ck"><input type="checkbox" aria-label="לסמן את ${esc(r.name||'הפנייה')}" ${sel?'checked':''} onchange="this.checked?LS.sel.add('${esc(r.id)}'):LS.sel.delete('${esc(r.id)}');bulkBar()"></td>
   <td class="lc-name"><a href="#" onclick="event.preventDefault();openLead('${esc(r.id)}')"><b>${esc(r.name||'בלי שם')}</b><small>${esc([r.kind,short(r.event_date),r.guests?r.guests+' אורחים':''].filter(Boolean).join(' · '))}</small></a></td>
   <td class="lc-st"><select class="lst" aria-label="מצב" onchange="crmPick('${esc(r.id)}',this.value)" ${LS.tr?'':'disabled'}>${Object.entries(CRM_HE).map(([v,t])=>`<option value="${v}" ${r.crm===v?'selected':''}>${t}</option>`).join('')}</select></td>
   <td class="lc-age"><span class="age ${k}">${esc(isDue(r)?(r.callback_on<LS.today?'באיחור':''):waitText(r))}</span>${r.rep_fail||r.undelivered?' <span class="lfail">לא הגיע למייל המכירות</span>':''}</td>
   <td class="lc-hd">${handlerSel(r,'lhd')}</td><td class="lc-cb">${isDone(r)?'':cbMenu(r)}</td>
   <td class="lc-meta">${isDone(r)?'':`<span class="age ${k}">${esc(waitText(r))}${r.callback_on&&!isDue(r)?' · לחזור '+esc(cbText(r)):''}</span>`}<span>${esc(r.handler||(isDone(r)?'':'אין מטפל'))}</span>${r.rep_fail||r.undelivered?'<span class="lfail">לא הגיע למייל המכירות</span>':''}</td></tr>`}
function drawRows(){const rows=leadsShown(),el=$('lrows');if(!el)return;const N=LS.more||100,cut=rows.slice(0,N);
  el.innerHTML=rows.length?`<table class="ltbl"><thead><tr><th class="lc-ck"><input type="checkbox" aria-label="לסמן את כל מה שמוצג" onchange="for(const r of leadsShown())this.checked?LS.sel.add(r.id):LS.sel.delete(r.id);drawRows()"></th>${th('name','לקוח','lc-name')}${th('crm','מצב','lc-st')}${th('wait','מה הלאה','lc-age')}${th('handler','מטפל','lc-hd')}${th('cb','לחזור','lc-cb')}</tr></thead><tbody>${cut.map(rowHtml).join('')}</tbody></table>${rows.length>N?`<p class="lmore"><button type="button" class="b" onclick="LS.more=${N+100};drawRows()">להציג עוד ${Math.min(100,rows.length-N)}</button></p>`:''}`
   :`<div class="lempty"><b>${LS.rows.length?'אין פניות שמתאימות':'עוד אין פניות'}</b><p>${LS.rows.length?LS.q?'אפשר לנקות את החיפוש.':'אין כאן כרגע פניות. אפשר לבחור סינון אחר.':'כשלקוח ישלח מפרט מהאפליקציה, הוא יופיע כאן.'}</p></div>`;
  bulkBar()}
function bulkBar(){const b=$('lbulk');if(!b)return;b.hidden=!LS.sel.size;$('lbn').textContent=LS.sel.size===1?'פנייה אחת נבחרה':`${LS.sel.size} נבחרו`}
// a save of one lead, or several: each with the version it was read at, so a lead someone else just changed is refused with
// what is there now, never written over (the server's 409 "stale")
async function leadsSave(items,btn){if(!whoOk()){say('צריך להקליד את השם שלך קודם.','bad');drawLeads();return null}if(btn)btn.disabled=true;
  try{const d=await call('leads_set',{by:WHO,items});const bad=d.results.filter(x=>x.code!==200),stale=bad.filter(x=>x.error==='stale');
    for(const x of d.results.filter(x=>x.code===200)){const r=LS.rows.find(y=>y.id===x.id);if(r){Object.assign(r,{handler:x.track.handler||'',callback_on:x.track.callback_on||'',follow_up:x.track.follow_up||'',note:x.track.rep_note||'',v:x.track.updated_at||'',status:x.status});}}
    await loadLeads(true);
    // the open card's history shows the change at once (coordinator 29.12: "לקחת לטיפול" left no line until the card was reopened)
    if(LS.card&&items.some(x=>x.id===LS.card.id)){try{const lg=await call('lead_log',{id:LS.card.id});if(LS.card){LS.card.log=lg.log||[];drawLeads()}}catch(e){}}
    if(stale.length)say(stale.length===1?'מישהו אחר עדכן את הליד הזה בינתיים. הרשימה עודכנה, אפשר לנסות שוב.':`${stale.length} לידים עודכנו בינתיים על ידי מישהו אחר ולא נשמרו. הרשימה עודכנה.`,'bad');
    else if(bad.length)say('חלק מהשינויים לא נשמרו. נסו שוב.','bad');else if(items.length===1)sayUndo('נשמר.',items[0].id);else say('נשמר.','ok');return d}
  catch(e){say(FILE_ERR[e.message]||why(e),'bad');return null}finally{if(btn)btn.disabled=false}}
function rowSave(id,ch){const r=LS.rows.find(x=>x.id===id);if(!r)return;return leadsSave([{id,seen:r.v,...ch}])}
function bulkSave(btn){const s=$('lbs').value,h=$('lbh').value.trim();if(!s&&!h){say('בחרו סטטוס או מטפל.','bad');return}
  const items=[...LS.sel].map(id=>{const r=LS.rows.find(x=>x.id===id);return{id,seen:r?r.v:'',...(s?{crm:s}:{}),...(h?{fields:{handler:h}}:{})}});
  leadsSave(items,btn).then(d=>{if(d)LS.sel.clear()})}
async function setLimits(f){try{await call('lead_limits_set',{by:WHO,limits:{new_days:+f.a.value,open_days:+f.b.value}});say('נשמר.','ok');await loadLeads()}catch(e){say(FILE_ERR[e.message]||why(e),'bad')}}

// the Excel files: built by the server in its answer (no stored link), saved here as a file
function saveFile(name,b64){const bin=atob(b64),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([u],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500)}
const FILE_ERR={demo:'בתצוגה עם לקוחות לדוגמה לא מורידים קבצים. בעמוד האמיתי הקובץ יורד מיד.',files_cap:'הגעתם ל-10 קבצים היום. אפשר שוב מחר.',range:'אפשר להוריד עד 90 ימים בכל פעם. בחרו טווח תאריכים קצר יותר.',export_off:'הורדת קבצים כבויה לקוד הזה.',by:'צריך להקליד את השם שלך קודם.'};
async function leadsFile(btn,days){if(!whoOk()){say(FILE_ERR.by,'bad');return}const m=btn.closest('details');if(m)m.open=false;btn.disabled=true;say('מכינים את הקובץ…');
  try{const d=await call('leads_xlsx',{by:WHO,from:dayAdd(-(days||30)),to:dayAdd(0)});saveFile(d.name,d.b64);say('הקובץ ירד.','ok');const n=$('lfnote');if(n)n.hidden=false}catch(e){say(FILE_ERR[e.message]||why(e),e.message==='demo'?'':'bad')}finally{btn.disabled=false}}
async function leadFile(id,btn){if(!whoOk()){say(FILE_ERR.by,'bad');return}btn.disabled=true;try{const d=await call('lead_xlsx',{by:WHO,id});saveFile(d.name,d.b64)}catch(e){say(FILE_ERR[e.message]||why(e),e.message==='demo'?'':'bad')}finally{btn.disabled=false}}

// the customer card: who, the event, handling (status, handler, call back, note), the log, the spec, and their other requests
const ACT_HE={call:'התקשרו',call_yes:'התקשרתי, ענו',call_no:'התקשרתי, לא ענו',wa:'נפתח וואטסאפ',mail:'נפתח מייל',note:'הערה',undo:'בוטל'}; /* admin/leads.ts ACTS */
function oneCall(l){const out=[];for(let i=0;i<l.length;i++){const x=l[i],y=l[i+1];
  if(!x.act&&y&&/^call/.test(y.act||'')&&y.by===x.by&&Math.abs(Date.parse(x.at)-Date.parse(y.at))<12e4){const a=x.after||{},b=x.before||{};
    const cb='callback_on' in a&&a.callback_on&&a.callback_on!==b.callback_on?`לחזור ב-${dmy(a.callback_on)}`:'';out.push({...y,text:[y.text,cb].filter(Boolean).join(' · ')});i++;continue}
  out.push(x)}return out}
function logLine(x){const who=esc(x.by||'')+(x.role==='manager'?' (מנהל)':'');
  if(x.act)return`<li><time>${ago(x.at)}</time> <b>${ACT_HE[x.act]||''}</b>${x.text?' · '+esc(x.text):''} <small>${who}</small></li>`;
  const b=x.before||{},a=x.after||{},ch=[];
  const crm=o=>CRM_HE[o.status==='confirmed'||o.status==='paid'?'won':o.status==='cancelled'?'lost':o.follow_up||'new'];
  if('status' in a||'follow_up' in a){const f=crm(b),t=crm({...b,...a});if(f!==t)ch.push(`מצב: ${f} ← ${t}`)} /* "מצב", the word on the screen (UX's walk 29.12) */
  if('handler' in a&&a.handler&&!b.handler){ch.length=0;ch.push(`<b>עבר לטיפול של ${esc(a.handler)}</b>`)} /* taking a lead reads as one act, not a status and a name */
  else if('handler' in a&&(a.handler||'')!==(b.handler||''))ch.push(`מטפל: ${esc(a.handler||'אף אחד')}`);
  if('callback_on' in a&&(a.callback_on||'')!==(b.callback_on||''))ch.push(a.callback_on?`לחזור ב-${dmy(a.callback_on)}`:'בלי תאריך חזרה');
  if('rep_note' in a&&(a.rep_note||'')!==(b.rep_note||'')){const ra=reasonOf(a.rep_note),rb=reasonOf(b.rep_note),na=String(a.rep_note||'').replace(REASON_RE,''),nb=String(b.rep_note||'').replace(REASON_RE,'');
    if(ra!==rb&&ra)ch.push('סיבה: '+esc(ra));if(na!==nb)ch.push('הערה: '+esc(na))} /* a lost lead's reason reads as its own fact (spec 29.12) */
  return ch.length?`<li><time>${ago(x.at)}</time> ${ch.join(' · ')} <small>${who}</small></li>`:''}
async function openLead(id){LS.open=id;LS.allLog=false;const r=LS.rows.find(x=>x.id===id);if(!r)return;const keep=undoShown();if(!keep)say('טוענים…');
  try{const[o,lg,all]=await Promise.all([call('orders',{id}),call('lead_log',{id}),r.user?call('orders',{user:r.user}):Promise.resolve({orders:[]})]);
    LS.card={id,s:(o.orders||[])[0]||{},log:lg.log||[],others:(all.orders||[]).filter(x=>x.id!==id)};drawLeads();if(!keep)say('');
    if(!lwide())scrollTo(0,0);else{const c=document.querySelector('#leads .ccard');if(c&&c.getBoundingClientRect().top<0)c.scrollIntoView({block:'start'})}
    }
  catch(e){say(why(e),'bad')}}
const leadThumb=l=>{if(l.thumb)return String(l.thumb);const m=/^site-(\d+)$/.exec(String(l.id||''));return m?`assets/products/site/t/${m[1]}.webp`:''};
function nextLine(r){if(isDone(r))return{t:r.crm==='won'?'נסגר. אין צעד הבא.':'לא נסגר.',calm:1};
  if(!r.handler)return{t:`אין מטפל עדיין · ${waitText(r)}`};
  if(isDue(r))return{t:`הצעד הבא: ${r.callback_on<LS.today?'לחזור. היה אמור להיות ב-'+short(r.callback_on):'לחזור היום'}`};
  if(r.callback_on)return{t:`הצעד הבא: לחזור ${cbText(r)}`,calm:!r.stuck};
  return{t:`הצעד הבא: לקבוע מתי לחזור · ${waitText(r)}`,calm:!r.stuck}}
// UX's two WhatsApp messages (caesar/day-29-12/leads-flow.md): the first, and the one after "לא ענו"; signed with the handler
function waMsg(r){const nm=r.name?' '+r.name:'',what=[r.kind?'ל'+r.kind:'',r.event_date?'ב־'+dmy(r.event_date):''].filter(Boolean).join(' '),g=r.guests?`, ל־${r.guests} אורחים`:'';
  return r.crm==='no_answer'?`שלום${nm}, ניסינו להשיג אתכם לגבי רשימת הציוד${what?' '+what:''}. מתי נוח שנחזור אליכם?`
    :`שלום${nm}, כאן ${r.handler||WHO||'הצוות'} מקיסר אירועים. קיבלנו את רשימת הציוד${what?' '+what:''}${g}. מתי נוח לכם לדבר כמה דקות?`}
// a WhatsApp sent: written to the log, and a new lead moves to "בטיפול" with the sender as its handler (leads-flow.md step 2)
// "לבטל" (coordinator 29.12): after one change or one press, the line that says "נשמר" offers to take it back, for 15 seconds;
// no button stands on the card. It undoes this person's last step on the lead within the hour (window.Leads.undoLast, checked
// again by the server). After it, the line says "בוטל."
let undoT=0;
function sayUndo(t,id){const m=$('msg');if(!m)return;clearTimeout(undoT);m.className='msg ok';m.innerHTML=`${esc(t)} <button type="button" class="link undo" onclick="undoNow('${esc(id)}',this)">לבטל</button>`;undoT=setTimeout(()=>{if(m.querySelector('.undo'))m.textContent=''},15000)}
const undoShown=()=>{const m=$('msg');return!!(m&&m.querySelector('.undo'))};
async function undoNow(id,b){if(b)b.disabled=true;clearTimeout(undoT);try{const lg=await call('lead_log',{id});await window.Leads.undoLast(id,lg.log||[]);say('בוטל.','ok');if(LS.card&&LS.card.id===id)openLead(id)}
  catch(e){say(e.message==='too_late'?'אפשר לבטל רק את הצעד האחרון שלך, בשעה האחרונה.':'הביטול לא נשמר. אפשר לנסות שוב.','bad')}}
// "לא נסגר" (UX 29.12, coordinator): one step, a tap on a reason or a few words of your own, or skip; the reason is kept at the start
// of the note as "סיבה: X. " (admin/leads.ts reasonOf), which the Excel file reads into its own column
function crmPick(id,v,sel){if(v!=='lost')return rowSave(id,{crm:v});LS.why=id;if(LS.card&&LS.card.id===id)drawLeads();else openLead(id)}
function whyHtml(r){if(LS.why!==r.id)return'';return`<div class="lwhy" role="group" aria-label="למה לא נסגר"><b>למה לא נסגר?</b><div class="lqk">${LOST_REASONS.filter(x=>x!=='אחר').map(x=>`<button type="button" class="b sm" onclick="lostSave('${esc(r.id)}','${esc(x)}')">${esc(x)}</button>`).join('')}</div>
   <form class="ladd" onsubmit="event.preventDefault();lostSave('${esc(r.id)}','אחר',this.t.value)"><input name="t" maxlength="120" placeholder="או במילים שלך…" aria-label="סיבה במילים שלך"><button class="b sm">לשמור</button></form>
   <button type="button" class="link" onclick="lostSave('${esc(r.id)}','')">לדלג</button></div>`}
function lostSave(id,why,text){const r=LS.rows.find(x=>x.id===id);if(!r)return;LS.why='';const t=String(text||'').replace(/\s+/g,' ').trim(),rest=String(r.note||'').replace(REASON_RE,'').trim();
  const note=why?withReason((why==='אחר'&&t?t+(rest?'. '+rest:''):rest),why):r.note||'';return rowSave(id,{crm:'lost',fields:{rep_note:note.slice(0,300)}}).then(()=>{if(LS.card&&LS.card.id===id)openLead(id)})}
// one press takes a lead (coordinator 29.12): it becomes "בטיפול" with the one who pressed as its handler, both in one save
function takeLead(id){const r=LS.rows.find(x=>x.id===id);if(!r)return;return rowSave(id,{...(r.crm==='new'?{crm:'in_talk'}:{}),fields:{handler:WHO}})}
function waSent(id){const r=LS.rows.find(x=>x.id===id);leadAct(id,'wa',false,'',!!(r&&r.crm==='new'));if(r&&r.crm==='new')rowSave(id,{crm:'in_talk',fields:{handler:r.handler||WHO}})}
// a call: ענו moves the lead to בטיפול; לא ענו asks when to call back and saves the status and the date in one press
function callHow(){const w=document.querySelector('#leads .lhow');if(!w)return;w.hidden=false;setTimeout(()=>w.querySelector('button').focus(),300)}
async function callDone(id,crm,days){const r=LS.rows.find(x=>x.id===id);if(!r)return;
  if(crm==='no_answer'&&days===undefined){const n=document.querySelector('#leads .lnoans');if(n){n.hidden=false;n.querySelector('.pri').focus()}return}
  await leadAct(id,crm==='no_answer'?'call_no':'call_yes',false,'',true); /* "התקשרתי, ענו" or "לא ענו" in the log (admin/leads.ts ACTS) */const ch={crm,fields:{handler:r.handler||WHO}};if(days!==undefined)ch.fields.callback_on=dayAdd(days);await rowSave(id,ch);if(LS.card&&LS.card.id===id)openLead(id)}
// the card (admin-simpler.md, 29.12): each fact once. Name and event; the phone; status, handler and next step in one block; the three
// ways to reach the customer (a call asks how it went); the customer's words; notes and history as one list; the spec; the rest folded.
function cardHtml(){const C=LS.card,r=LS.rows.find(x=>x.id===C.id);if(!r)return'';const s=C.s,id=r.id,wa=waOf(r.phone),tel=telOf(r.phone),lines=Array.isArray(s.lines)?s.lines:[],nx=nextLine(r),mgr=ROLE==='manager';
  const waText=encodeURIComponent(waMsg(r)),wish=typeof noteParts==='function'?noteParts(s.note).wish:'',log=oneCall(visibleLog(C.log)).map(logLine).filter(Boolean),nLog=LS.allLog?log.length:3;
  const more=[typeof sibLine==='function'?sibLine(s):'',typeof askLines==='function'?askLines(s):'',typeof briefBlock==='function'?briefBlock(s):''].join('');
  return`<article class="lcard" data-id="${esc(id)}"><button type="button" class="lback" onclick="LS.open='';LS.card=null;drawLeads()">→ פניות</button>
   <section class="lpane lc-top" data-s="${esc(r.crm)}"><h2>${esc(r.name||'בלי שם')}</h2><p class="sub">${esc([r.kind,r.event_date?dmy(r.event_date):'בלי תאריך',r.guests?r.guests+' אורחים':'',r.area].filter(Boolean).join(' · '))}</p>
    ${r.phone?`<p class="lphone"><bdi dir="ltr">${esc(r.phone)}</bdi><button type="button" class="link" onclick="copyPhone(this,'${esc(r.phone)}')">להעתיק</button></p>`:''}
    <div class="lctl"><label>מצב<select class="lst" onchange="crmPick('${esc(id)}',this.value)" ${LS.tr?'':'disabled'}>${Object.entries(CRM_HE).map(([v,t])=>`<option value="${v}" ${r.crm===v?'selected':''}>${t}</option>`).join('')}</select></label><label>מטפל${handlerSel(r,'lhd')}</label></div>${whyHtml(r)}
    ${isDone(r)?'':`<div class="lnext${nx.calm?' calm':''}"><span>${esc(nx.t)}</span>${!r.handler&&LS.tr?`<button type="button" class="b sm pri ltake" onclick="takeLead('${esc(id)}')">לקחת לטיפול</button>`:cbMenu(r)}</div>`}
    <div class="lacts">${tel?`<a class="b" href="${esc(tel)}" onclick="callHow()"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>להתקשר</a>`:'<span class="b" aria-disabled="true">אין טלפון</span>'}${wa?`<a class="b" href="${esc(wa)}?text=${waText}" target="_blank" rel="noopener" onclick="waSent('${esc(id)}')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z"/></svg>וואטסאפ</a>`:''}${r.email?`<a class="b" href="mailto:${esc(r.email)}"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>מייל</a>`:''}</div>
    <div class="lhow" hidden><b>איך הלך?</b><div class="lqk"><button type="button" class="b sm" onclick="callDone('${esc(id)}','in_talk')">ענו</button><button type="button" class="b sm" onclick="callDone('${esc(id)}','no_answer')">לא ענו</button><button type="button" class="link" onclick="this.closest('.lhow').hidden=true">לא התקשרתי</button></div>
     <div class="lnoans" hidden><b>מתי לחזור?</b><div class="lqk"><button type="button" class="b sm" onclick="callDone('${esc(id)}','no_answer',0)">היום</button><button type="button" class="b sm pri" onclick="callDone('${esc(id)}','no_answer',1)">מחר</button><button type="button" class="b sm" onclick="callDone('${esc(id)}','no_answer',7)">בעוד שבוע</button></div></div></div>
    ${wish?`<p class="lwish">"${esc(wish)}"</p>`:''}${s.details?`<p class="lwish">${esc(s.details)}</p>`:''}${C.others.length?`<p class="lprev">פניות קודמות: ${C.others.map(x=>`${dmy(String(x.created_at).slice(0,10))} · ${esc(x.kind||'')}${x.guests?' · '+x.guests+' אורחים':''}`).join(' | ')}</p>`:''}</section>
   <section class="lpane lnotes"><div class="lsec">הערות ומה נעשה</div>
    <form class="ladd" onsubmit="event.preventDefault();leadAct('${esc(id)}','note',true,this.t.value)"><input name="t" maxlength="300" placeholder="להוסיף הערה…" aria-label="הערה"><button class="b pri">לשמור</button></form>
    <ol class="llog">${log.slice(0,nLog).join('')+'<li class="k"><b>הפנייה התקבלה מהאפליקציה</b><small>'+esc(ago(r.at))+'</small></li>'}</ol>
    ${log.length>nLog?`<button type="button" class="link lmorelog" onclick="LS.allLog=true;drawLeads()">עוד ${log.length-nLog}</button>`:''}</section>
   <section class="lpane lspec"><div class="lsec">המפרט <span><button type="button" class="b sm" onclick="printLead(this)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9V4h10v5M7 17H5v-6h14v6h-2M7 14h10v6H7z"/></svg>להדפיס</button></span></div>
    ${s.picture?`<a class="lpic" href="${esc(s.picture)}" target="_blank" rel="noopener" aria-label="ההדמיה בגודל מלא"><img src="${esc(s.thumb||s.picture)}" alt="ההדמיה שהלקוח ראה" loading="lazy"></a>`:''}
    <table class="lits">${lines.map(l=>{const t=leadThumb(l);return`<tr><td>${t?`<img src="${t}" alt="" loading="lazy" onerror="this.remove()">`:''}${esc(typeof wn==='function'?wn(l.name||l.id||''):(l.name||l.id||''))}</td><td>× ${esc(l.qty??l.q??'')}</td></tr>`}).join('')||'<tr><td class="hint">אין שורות במפרט.</td></tr>'}</table>
    <p class="dv" id="dv-${esc(id)}"><small class="dv-wait">בודק אם המפרט הגיע לנציג…</small></p>
    ${more.trim()?`<details class="lall"><summary>כל פרטי המפרט והשיחה</summary><div class="lallb">${more}</div></details>`:''}</section>
   <p class="lfoot">${s.no?'בקשה '+esc(s.no)+' · ':''}הגיעה ${esc(dmy(ilDay(r.at)))}</p>
   ${mgr&&s.id?`<details class="fg" data-mgr><summary>הלקוח ביקש למחוק את הפרטים שלו</summary><form onsubmit="const f=this;forget(event,'${esc(id)}').then(()=>{if(f.querySelector('button').disabled){LS.open='';LS.card=null;loadLeads()}})"><p><small>זה מוחק את כל המפרטים של הלקוח הזה, ההדמיות, הטלפון, המייל והחשבון שלו באפליקציה. אי אפשר לבטל את זה. המיילים שכבר נשלחו לנציג וללקוח וה-CRM לא נמחקים מכאן.</small></p><label>כדי לאשר, הקלידו את המייל של הלקוח<input name="email" type="email" autocomplete="off" dir="ltr" required maxlength="200"></label><button class="danger sm">למחוק את הלקוח</button></form></details>`:''}
  </article>`}
function copyPhone(b,p){try{navigator.clipboard.writeText(p);b.textContent='הועתק';setTimeout(()=>{b.textContent='להעתיק'},1500)}catch(e){}}
// the whole spec as the reps' desk shows it (the chat, the brief, every send, the customer's deletion): one tap from the card
function openDesk(no){const b=document.querySelector("[onclick^=\"show('orders'\"]");show('orders',b);let n=0;const t=setInterval(()=>{const a=$('o-'+no);if(a||++n>40){clearInterval(t)}if(!a)return;
  if(typeof setOpen==='function')setOpen(a,true);if(!$('deskback'))$('orders').insertAdjacentHTML('afterbegin','<p id="deskback"><button type="button" class="link" onclick="show(\'leads\',document.querySelector(\'[onclick^=&quot;show(\\\'leads\\\'&quot;]\'))">→ לכרטיס הלקוח</button></p>');a.scrollIntoView({block:'start'})},150)}
// printing a lead: the card alone, as one clean page (ui/admin.css @media print)
function printLead(b){const a=b.closest('.lcard');a.classList.add('pick');document.body.classList.add('one');addEventListener('afterprint',()=>{a.classList.remove('pick');document.body.classList.remove('one')},{once:true});print()}
// coordinator 29.12: nothing typed is lost quietly. If someone else saved the same lead first, the card shows their version and
// puts back what this person typed, to check and save again; if the connection dropped, the card stays as it is, text and all.
function cardSave(f,id){const r=LS.rows.find(x=>x.id===id);if(!r)return;const mine={crm:f.crm.value,handler:f.handler.value,cb:f.cb.value,note:f.note.value};
  leadsSave([{id,seen:r.v,crm:mine.crm,fields:{handler:mine.handler,callback_on:mine.cb||null,rep_note:mine.note}}],f.querySelector('button')).then(async d=>{if(!d)return;
    const st=d.results.find(x=>x.id===id&&x.error==='stale');await openLead(id);if(!st)return;
    const g=[...document.querySelectorAll('form')].find(x=>x.note&&x.cb&&x.crm);if(g){g.crm.value=mine.crm;g.handler.value=mine.handler;g.cb.value=mine.cb;g.note.value=mine.note}
    say(st.track&&st.track.handler?`${st.track.handler} עדכן את הליד הזה בינתיים. מה שכתבת נשאר בטופס: בדקו ושמרו שוב.`:'מישהו אחר עדכן את הליד הזה בינתיים. מה שכתבת נשאר בטופס: בדקו ושמרו שוב.','bad')})}
// "התקשרתי", "נשלח וואטסאפ" or a note: written to the lead's log; a tap on the call or WhatsApp link writes it too
// a press that didn't reach the server says so, also the one under the call link, and a note stays in its field
async function leadAct(id,act,redraw,text,quiet){if(!whoOk())return;try{await call('lead_act',{by:WHO,id,act,...(text?{text}:{})});if(!quiet)sayUndo(act==='note'?'ההערה נשמרה.':'נרשם ביומן.',id);if(redraw){await loadLeads(false);openLead(id)}else loadLeads(false)}
  catch(e){say(act==='note'?'ההערה לא נשמרה. היא נשארה בשדה, ואפשר לשמור שוב.':act==='call'?'"התקשרתי" לא נרשם ביומן. אפשר ללחוץ שוב.':'"שלחתי וואטסאפ" לא נרשם ביומן. אפשר ללחוץ שוב.','bad')}}

// ---- the data and actions, for design's markup (coordinator 29.12: design owns the leads screens' markup, spec the data). Every
// function returns data or a promise; none draws. The drawing above is a stand-in until design's markup replaces it.
window.Leads = {
  load: () => loadLeads(false), // fetches the list (180 days), the counts, the stuck limits; then read the fields below
  get rows() { return LS.rows }, get today() { return LS.today }, get limits() { return LS.limits }, get canExport() { return LS.exp }, get tracking() { return LS.tr },
  get who() { return WHO }, setWho, whoOk, CRM_HE,
  // a lost lead's reason: LOST_REASONS (five), reasonOf(note) → the reason or '', withReason(note, reason) → the note to save
  LOST_REASONS, reasonOf, withReason,
  // a list by filter: f '' | a status (new, in_talk, no_answer, won, lost) | stuck | due (the screen's own filters, so the counts
  // and the list agree); q text or phone; from/to Israel days; sort 'wait' (longest without handling first, closed last), 'new'
  // (newest first) or 'event' (nearest event date first)
  list({ f = '', q = '', from = '', to = '', sort = 'new' } = {}) {
    const keep = { f: LS.f, q: LS.q, from: LS.from, to: LS.to }; Object.assign(LS, { f: f === 'idle' ? 'stuck' : f, q, from, to });
    const rows = leadsShown(); Object.assign(LS, keep);
    const by = { wait: (a, b) => waitRank(b) - waitRank(a), new: (a, b) => (a.at < b.at ? 1 : -1),
      event: (a, b) => (a.event_date || '9') < (b.event_date || '9') ? -1 : 1 }[sort] || null;
    return by ? rows.slice().sort(by) : rows;
  },
  // counts per tab (the server's, by state) and per status
  counts() { const c = { ...(LS.counts || {}) }, s = {}; for (const k of Object.keys(CRM_HE)) s[k] = LS.rows.filter(r => r.crm === k).length; return { ...c, crm: s, all: LS.rows.length } },
  handlers: () => [...new Set(LS.rows.map(r => r.handler).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'he')),
  // saves: items [{ id, crm?, fields?: { handler, callback_on, rep_note } }]; each sends the version it was read at. Resolves to
  // { ok: [ids], stale: [ids], failed: [ids] } and reloads the list; stale ones were changed by someone else and are not saved.
  // "לא ענו" with the call-back in the same press (coordinator 29.12): when is 'today' | 'tomorrow' | 'week' or a yyyy-mm-dd day
  noAnswer(id, when = 'tomorrow') { const d = /^\d{4}-\d{2}-\d{2}$/.test(when) ? when : addDays(LS.today, { today: 0, tomorrow: 1, week: 7 }[when] ?? 1); return this.save([{ id, crm: 'no_answer', fields: { callback_on: d } }]) },
  ORDER_LINE,
  // the simpler list (29.12, admin-simpler.md): four filters, "לטיפול" first and the default
  FILTERS: [['todo', 'לטיפול'], ['new', 'חדש'], ['due', 'לחזור'], ['closed', 'סגורות']],
  filterCounts() { return { todo: LS.rows.filter(r => !isDone(r)).length, new: LS.rows.filter(r => r.crm === 'new').length, due: LS.rows.filter(isDue).length, closed: LS.rows.filter(isDone).length } },
  // the Excel's date choices, made inside the export: this week, this month, 90 days; the whole year is the manager's
  fileRanges() { const t = LS.today, w = addDays(t, -6), m = t.slice(0, 8) + '01', q = addDays(t, -89), out = [{ k: 'week', label: 'השבוע', from: w, to: t }, { k: 'month', label: 'החודש', from: m, to: t }, { k: '90', label: '90 ימים', from: q, to: t }];
    if (ROLE === 'manager') out.push({ k: 'all', label: 'כל השנה', all: true }); return out },
  // "להתקשר" asks "ענו / לא ענו": answered logs it; not answered logs it and sets "לא ענו" with the call-back (today, tomorrow, week)
  async called(id, answered, when = 'tomorrow') { if (!whoOk()) throw new Error('by'); await call('lead_act', { by: WHO, id, act: answered ? 'call_yes' : 'call_no' });
    if (answered) { await loadLeads(false); return { ok: [id], stale: [], failed: [] } } return this.noAnswer(id, when) },
  // WhatsApp or mail opened (never "sent"): a press on the link logs it
  opened(id, how) { if (!whoOk()) return Promise.resolve(); return call('lead_act', { by: WHO, id, act: how === 'mail' ? 'mail' : 'wa' }).then(() => loadLeads(false)).catch(() => say(how === 'mail' ? '"נפתח מייל" לא נרשם ביומן.' : '"נפתח וואטסאפ" לא נרשם ביומן.', 'bad')) },
  // the last thing this person did on the lead within the hour, if any: { kind: 'act' | 'change', text, at } (for a "לבטל" beside it)
  lastMine(log) { const e = visibleLog(log).find(x => x.by === WHO); if (!e || Date.now() - Date.parse(e.at) > 36e5) return null;
    return e.act ? (e.act === 'undo' ? null : { kind: 'act', text: ACT_HE[e.act] || '', at: e.at, e }) : { kind: 'change', text: 'השינוי האחרון', at: e.at, e } },
  // takes it back: a press is marked undone in the log; a change puts back what it changed (with the version, so a later change by
  // someone else isn't overwritten)
  async undoLast(id, log) { const m = this.lastMine(log); if (!m) throw new Error('too_late');
    if (m.kind === 'act') { await call('lead_act', { by: WHO, id, act: 'undo', ref: m.at }); await loadLeads(false); return { ok: [id], stale: [], failed: [] } }
    const b = m.e.before || {}, crm = b.status === 'confirmed' || b.status === 'paid' ? 'won' : b.status === 'cancelled' ? 'lost' : b.follow_up || 'new';
    return this.save([{ id, crm, fields: { handler: b.handler || '', callback_on: b.callback_on || null, ...('rep_note' in (m.e.after || {}) ? { rep_note: b.rep_note || '' } : {}) } }]) },
  // the log as it reads: an undone press and its "בוטל" both leave it
  visibleLog: l => visibleLog(l),
  // delete a customer from the lead card (manager only, the same confirm: their mail typed in); the server refuses the staff code
  async forget(id, email) { if (ROLE !== 'manager') throw new Error('manager'); const d = await call('customer_forget', { id, email }); await loadLeads(false); return d },
  async save(items) {
    if (!whoOk()) throw new Error('by');
    const d = await call('leads_set', { by: WHO, items: items.map(x => { const r = LS.rows.find(y => y.id === x.id); return { id: x.id, seen: r ? r.v : '', ...(x.crm ? { crm: x.crm } : {}), ...(x.fields ? { fields: x.fields } : {}) } }) });
    await loadLeads(false);
    return { ok: d.results.filter(x => x.code === 200).map(x => x.id), stale: d.results.filter(x => x.error === 'stale').map(x => x.id), failed: d.results.filter(x => x.code !== 200 && x.error !== 'stale').map(x => x.id) };
  },
  // "התקשרתי" (call), "נשלח וואטסאפ" (wa) or a note (note, text); written to the lead's log
  async act(id, act, text) { if (!whoOk()) throw new Error('by'); await call('lead_act', { by: WHO, id, act, ...(text ? { text } : {}) }); await loadLeads(false) },
  // the card's data: the lead's line, the full spec (the desk's order: lines, picture, chat answers, place photo, plan), the
  // log (newest first) and the customer's other requests
  async card(id) {
    const r = LS.rows.find(x => x.id === id); if (!r) return null;
    const [o, lg, all] = await Promise.all([call('orders', { id }), call('lead_log', { id }), r.user ? call('orders', { user: r.user }) : Promise.resolve({ orders: [] })]);
    // in the preview (admin/demo.js) these links show, and a tap opens nothing there
    return { lead: r, spec: (o.orders || [])[0] || null, log: visibleLog(lg.log || []), others: (all.orders || []).filter(x => x.id !== id),
      links: { tel: telOf(r.phone), wa: waOf(r.phone), mail: !r.email ? '' : 'mailto:' + r.email } };
  },
  logText: logLine, // one log entry as an <li> (escaped)
  // the files: the list by the dates on screen, and one customer's spec; both save a real .xlsx
  async file({ from = '', to = '', all = false, range = '' } = {}) { if (!whoOk()) throw new Error('by'); const r = range ? this.fileRanges().find(x => x.k === range) : null; if (range && !r) throw new Error('range');
    const d = await call('leads_xlsx', { by: WHO, ...(r ? (r.all ? { all: true } : { from: r.from, to: r.to }) : all ? { all: true } : { from: from || undefined, to: to || undefined }) }); saveFile(d.name, d.b64) },
  async specFile(id) { if (!whoOk()) throw new Error('by'); const d = await call('lead_xlsx', { by: WHO, id }); saveFile(d.name, d.b64) },
  // sends the spec to the rep again (the desk's "לשלוח שוב לנציג"), or to the customer with ch 'customer_mail'
  async resend(id, ch = 'rep_mail') { return appCall('admin_redeliver', { id, channels: [ch] }) },
  // prints one card: el is the card's element; the page's print rules show only it (body.one .pick, as the desk does)
  print(el) { el.classList.add('pick'); document.body.classList.add('one'); addEventListener('afterprint', () => { el.classList.remove('pick'); document.body.classList.remove('one') }, { once: true }); print() },
  errorText: e => FILE_ERR[e && e.message] || CAT_ERR_LEADS[e && e.message] || why(e),
};
const CAT_ERR_LEADS = { stale: 'מישהו אחר עדכן את הליד הזה בינתיים. הרשימה עודכנה, אפשר לנסות שוב.', not_ready: 'מעקב הטיפול עוד לא פעיל בשרת.' };

// the reps' full desk of specs, now without a tab of its own (29.12): from a lead's card, and for the manager from נתונים
function openDeskAll(){show('orders',document.querySelector("[onclick^=\"show('orders'\"]"))}
// new leads while the list is open (the specs desk's own watch, 27.12, moved here with it): at most once a minute, every 5 minutes
// after half an hour with nothing new, never while the tab is hidden; it only says so, and the rep taps to see them, so nothing
// they are typing is redrawn under them. A refusal stops it for good, as on the desk.
const LW={at:0,busy:false,off:false,quiet:0,t:0};
async function leadsNewCheck(){const gap=Date.now()-LW.quiet>30*60e3?295e3:55e3,newest=LS.rows.reduce((m,r)=>r.at>m?r.at:m,'');
  if(LW.off||LW.busy||!newest||document.hidden||$('leads').hidden||Date.now()-LW.at<gap)return;LW.busy=true;let d;
  try{d=await call('orders_new',{after:newest})}catch(e){if(e.status!==undefined)LW.off=true;return}finally{LW.busy=false;LW.at=Date.now()}
  const k=(d&&Array.isArray(d.orders)?d.orders:[]).length;if(!k)return;LW.quiet=Date.now();
  let el=$('lnew');if(!el){el=document.createElement('div');el.id='lnew';el.className='lnew';el.setAttribute('role','status');$('leads').prepend(el)}
  el.innerHTML=`<span>${k===1?'הגיעה פנייה חדשה.':`הגיעו ${k} פניות חדשות.`}</span><button type="button" class="b sm" onclick="this.parentNode.remove();loadLeads(true)">להציג</button>`}
function leadsWatch(){if(LW.t||typeof setInterval!=='function')return;LW.t=setInterval(leadsNewCheck,60e3);document.addEventListener('visibilitychange',()=>{if(!document.hidden)leadsNewCheck()})}
// Escape closes an open menu (the Excel days, the call-back, the call-back day) and puts the focus back on its button (UX 29.12)
if(typeof document!=='undefined'&&document.addEventListener)document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;const d=document.querySelector('#leads details[open]:is(.lxl,.lcbm)');if(d){d.open=false;const s=d.querySelector('summary');if(s&&s.focus)s.focus()}});
