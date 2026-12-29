// The leads, as a CRM for Caesar's salespeople (Noam 29.12: "יותר לכיוון ה-CRM ... שהם יוכלו לשנות את הסטטוס"; the sketch he
// approved, caesar/day-29-12/leads-sketch/crm-*.png). It runs in admin.html's scope: call, esc, $, say, ROLE, show are the page's.
// The data and the actions are spec's; the look is design's (ui/admin.css), by the class names agreed on 29.12: .now/.nowcard,
// .llist/.lbar/.lrows/.lrow/.st, .ccard/.chead/.acts/.cevent/.chandle/.cspec/.chist/.clog, .xl. Customers here are real people:
// nothing of theirs leaves this page but through the server's Excel answer, and no price is shown anywhere.
'use strict';
const LS={rows:[],f:'',q:'',from:'',to:'',sel:new Set(),today:'',limits:{new_days:1,open_days:3},exp:false,tr:false,open:''};
const CRM_HE={new:'חדש',in_talk:'בטיפול',no_answer:'לא ענו',won:'נסגר',lost:'לא נסגר'};
const NOW=[['new','חדשים','עוד לא טיפלו בהם'],['today','לחזור היום',''],['late','עבר מועד החזרה',''],['idle','תקועים','בלי עדכון יותר מדי זמן'],['open','בטיפול',''],['done','סגורים','']];
// the name the staff member types once (it goes with every change into the log); kept on this device only, not a secret
let WHO=(()=>{try{return localStorage.getItem('caesar_who')||''}catch(e){return''}})();
const whoOk=()=>WHO.trim().length>=2;
function setWho(v){WHO=String(v||'').replace(/[<>]/g,'').trim().slice(0,40);try{localStorage.setItem('caesar_who',WHO)}catch(e){}}
const waOf=p=>{const n=String(p||'').replace(/\D/g,'');return n?'https://wa.me/'+(n.startsWith('0')?'972'+n.slice(1):n):''};
const telOf=p=>{const n=String(p||'').replace(/[^\d+]/g,'');return n?'tel:'+n:''};
const dmy=d=>{const m=/^(\d{4})-(\d\d)-(\d\d)/.exec(String(d||''));return m?`${+m[3]}.${+m[2]}.${m[1]}`:''};
const ago=iso=>{const t=Date.parse(iso);if(!t)return'';const m=Math.round((Date.now()-t)/6e4);return m<60?`לפני ${Math.max(1,m)} דק׳`:m<1440?`לפני ${Math.round(m/60)} שע׳`:dmy(new Date(t).toISOString())};
const idleText=r=>r.state==='done'?'':r.idle===0?'היום':r.idle===1?'יום אחד':`${r.idle} ימים`;
const ilDay=iso=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem'}).format(new Date(iso));

async function loadLeads(draw=true){const d=await call('leads');Object.assign(LS,{rows:d.leads||[],today:d.today||'',limits:d.limits||LS.limits,exp:!!d.export,tr:!!d.tracking,counts:d.counts||{}});
  LS.sel=new Set([...LS.sel].filter(id=>LS.rows.some(r=>r.id===id)));if(draw)drawLeads()}
function leadsShown(){const q=LS.q.trim().toLowerCase(),dq=q.replace(/\D/g,'');
  return LS.rows.filter(r=>{if(LS.f==='idle'?!r.stuck:LS.f&&r.state!==LS.f)return false;const d=ilDay(r.at);if(LS.from&&d<LS.from)return false;if(LS.to&&d>LS.to)return false;
    if(!q)return true;return[r.name,r.email,r.kind,r.handler,r.note].some(x=>String(x||'').toLowerCase().includes(q))||(dq.length>=3&&String(r.phone||'').replace(/\D/g,'').includes(dq))})
    .sort((a,b)=>LS.f==='idle'?b.idle-a.idle:(a.at<b.at?1:-1))}
function drawLeads(){const c=LS.counts||{},rows=leadsShown(),hs=[...new Set(LS.rows.map(r=>r.handler).filter(Boolean))].sort();
  const who=whoOk()?'':`<form class="card who" onsubmit="event.preventDefault();setWho(this.w.value);drawLeads()"><label>השם שלך<br><input name="w" required minlength="2" maxlength="40" autocomplete="name"></label><span class="hint">נרשם ליד כל שינוי, כדי שכולם יראו מי טיפל.</span><button>להמשיך</button></form>`;
  $('leads').innerHTML=who+`<div class="now">${NOW.map(([k,t,s])=>`<button type="button" class="nowcard" data-f="${k}" aria-pressed="${LS.f===k}" onclick="LS.f=LS.f==='${k}'?'':'${k}';drawLeads()"><span class="n">${c[k]||0}</span><b>${t}</b>${s?`<small>${s}</small>`:''}</button>`).join('')}</div>
  <div class="llist"><div class="lbar" role="search"><input type="search" id="lq" placeholder="חיפוש לפי שם, טלפון, מייל או אירוע" aria-label="חיפוש ליד" value="${esc(LS.q)}" oninput="LS.q=this.value;drawRows()">
   <label>מ־<input type="date" id="lfrom" value="${esc(LS.from)}" onchange="LS.from=this.value;drawRows()"></label><label>עד <input type="date" id="lto" value="${esc(LS.to)}" onchange="LS.to=this.value;drawRows()"></label>
   ${LS.exp?`<button type="button" class="xl" onclick="leadsFile(this)">להוריד לאקסל</button>`:''}<span class="icount" id="lcount" aria-live="polite"></span></div>
   <div class="lbulk" id="lbulk" hidden><b id="lbn"></b> <select id="lbs" aria-label="סטטוס למסומנים"><option value="">סטטוס…</option>${Object.entries(CRM_HE).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select>
    <input id="lbh" list="lhs" placeholder="מטפל" aria-label="מטפל למסומנים" maxlength="40"><button type="button" onclick="bulkSave(this)">להחיל על המסומנים</button><button type="button" class="link" onclick="LS.sel.clear();drawRows()">לנקות סימון</button></div>
   <datalist id="lhs">${hs.map(h=>`<option value="${esc(h)}">`).join('')}</datalist>
   <div class="lrows" id="lrows"></div>
   ${LS.exp?`<p class="hint">קובץ שהורד נשאר אצלכם רק כל עוד צריך לטפל בפניות, ונמחק אחר כך. לקוח שביקש מחיקה, צריך למחוק גם מהקבצים שהורדו.</p>`:''}
   ${ROLE==='manager'?`<details class="card" data-mgr><summary>מתי ליד נחשב תקוע</summary><form onsubmit="event.preventDefault();setLimits(this)"><label>ליד חדש אחרי <input name="a" type="number" min="1" max="30" value="${LS.limits.new_days}" style="width:64px"> ימים</label> <label>ליד בטיפול בלי עדכון אחרי <input name="b" type="number" min="1" max="60" value="${LS.limits.open_days}" style="width:64px"> ימים</label> <button>לשמור</button></form></details>`:''}</div>`;
  drawRows()}
function rowHtml(r){const late=r.stuck?' late':'',sel=LS.sel.has(r.id);
  return`<div class="lrow${late}" data-id="${esc(r.id)}"><label class="lsel"><input type="checkbox" aria-label="לסמן את ${esc(r.name||'הליד')}" ${sel?'checked':''} onchange="this.checked?LS.sel.add('${esc(r.id)}'):LS.sel.delete('${esc(r.id)}');bulkBar()"></label>
   <a class="t" href="#" onclick="event.preventDefault();openLead('${esc(r.id)}')"><b>${esc(r.name||'בלי שם')}</b><small>${esc([r.kind,dmy(r.event_date),r.guests?r.guests+' אורחים':''].filter(Boolean).join(' · '))}</small></a>
   <span class="when">${ago(r.at)}</span>
   <select class="st" aria-label="סטטוס" onchange="rowSave('${esc(r.id)}',{crm:this.value})" ${LS.tr?'':'disabled'}>${Object.entries(CRM_HE).map(([k,v])=>`<option value="${k}" ${r.crm===k?'selected':''}>${v}</option>`).join('')}</select>
   <input class="hd" list="lhs" aria-label="מטפל" placeholder="מטפל" maxlength="40" value="${esc(r.handler)}" onchange="rowSave('${esc(r.id)}',{fields:{handler:this.value}})" ${LS.tr?'':'disabled'}>
   <input class="cb" type="date" aria-label="לחזור בתאריך" value="${esc(r.callback_on)}" onchange="rowSave('${esc(r.id)}',{fields:{callback_on:this.value||null}})" ${LS.tr?'':'disabled'}>
   <span class="idle${late}" title="ימים בלי טיפול">${idleText(r)}</span></div>`}
function drawRows(){const rows=leadsShown(),el=$('lrows');if(!el)return;
  el.innerHTML=rows.length?rows.map(rowHtml).join(''):`<div class="empty in"><b>${LS.rows.length?'אין לידים שמתאימים לחיפוש':'עוד אין לידים'}</b><p>${LS.rows.length?'אפשר לנקות את החיפוש או את התאריכים.':'כשלקוח ישלח מפרט מהאפליקציה, הוא יופיע כאן.'}</p></div>`;
  $('lcount').textContent=rows.length===LS.rows.length?`${rows.length} לידים`:`מציג ${rows.length} מתוך ${LS.rows.length}`;bulkBar()}
function bulkBar(){const b=$('lbulk');if(!b)return;b.hidden=!LS.sel.size;$('lbn').textContent=LS.sel.size===1?'ליד אחד מסומן':`${LS.sel.size} לידים מסומנים`}
// a save of one lead, or several: each with the version it was read at, so a lead someone else just changed is refused with
// what is there now, never written over (the server's 409 "stale")
async function leadsSave(items,btn){if(!whoOk()){say('צריך להקליד את השם שלך קודם.','bad');drawLeads();return null}if(btn)btn.disabled=true;
  try{const d=await call('leads_set',{by:WHO,items});const bad=d.results.filter(x=>x.code!==200),stale=bad.filter(x=>x.error==='stale');
    for(const x of d.results.filter(x=>x.code===200)){const r=LS.rows.find(y=>y.id===x.id);if(r){Object.assign(r,{handler:x.track.handler||'',callback_on:x.track.callback_on||'',follow_up:x.track.follow_up||'',note:x.track.rep_note||'',v:x.track.updated_at||'',status:x.status});}}
    await loadLeads(!LS.open);
    if(stale.length)say(stale.length===1?'מישהו אחר עדכן את הליד הזה בינתיים. הרשימה עודכנה, אפשר לנסות שוב.':`${stale.length} לידים עודכנו בינתיים על ידי מישהו אחר ולא נשמרו. הרשימה עודכנה.`,'bad');
    else if(bad.length)say('חלק מהשינויים לא נשמרו. נסו שוב.','bad');else say('נשמר.','ok');return d}
  catch(e){say(FILE_ERR[e.message]||why(e),'bad');return null}finally{if(btn)btn.disabled=false}}
function rowSave(id,ch){const r=LS.rows.find(x=>x.id===id);if(!r)return;return leadsSave([{id,seen:r.v,...ch}])}
function bulkSave(btn){const s=$('lbs').value,h=$('lbh').value.trim();if(!s&&!h){say('בחרו סטטוס או מטפל.','bad');return}
  const items=[...LS.sel].map(id=>{const r=LS.rows.find(x=>x.id===id);return{id,seen:r?r.v:'',...(s?{crm:s}:{}),...(h?{fields:{handler:h}}:{})}});
  leadsSave(items,btn).then(d=>{if(d)LS.sel.clear()})}
async function setLimits(f){try{await call('lead_limits_set',{by:WHO,limits:{new_days:+f.a.value,open_days:+f.b.value}});say('נשמר.','ok');await loadLeads()}catch(e){say(FILE_ERR[e.message]||why(e),'bad')}}

// the Excel files: built by the server in its answer (no stored link), saved here as a file
function saveFile(name,b64){const bin=atob(b64),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([u],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500)}
const FILE_ERR={demo:'זו תצוגה עם לקוחות מומצאים, ושום דבר לא נשמר או יורד.',files_cap:'הגעתם ל-10 קבצים היום. אפשר שוב מחר.',range:'אפשר להוריד עד 90 ימים בכל פעם. בחרו טווח תאריכים קצר יותר.',export_off:'הורדת קבצים כבויה לקוד הזה.',by:'צריך להקליד את השם שלך קודם.'};
async function leadsFile(btn){if(!whoOk()){say(FILE_ERR.by,'bad');return}btn.disabled=true;say('מכינים את הקובץ…');
  try{const d=await call('leads_xlsx',{by:WHO,from:LS.from||undefined,to:LS.to||undefined});saveFile(d.name,d.b64);say('הקובץ ירד.','ok')}catch(e){say(FILE_ERR[e.message]||why(e),'bad')}finally{btn.disabled=false}}
async function leadFile(id,btn){if(!whoOk()){say(FILE_ERR.by,'bad');return}btn.disabled=true;try{const d=await call('lead_xlsx',{by:WHO,id});saveFile(d.name,d.b64)}catch(e){say(FILE_ERR[e.message]||why(e),'bad')}finally{btn.disabled=false}}

// the customer card: who, the event, handling (status, handler, call back, note), the log, the spec, and their other requests
const ACT_HE={call:'התקשרתי',wa:'נשלח וואטסאפ',note:'הערה'};
function logLine(x){const who=esc(x.by||'')+(x.role==='manager'?' (מנהל)':'');
  if(x.act)return`<li><time>${ago(x.at)}</time> <b>${ACT_HE[x.act]||''}</b>${x.text?' · '+esc(x.text):''} <small>${who}</small></li>`;
  const b=x.before||{},a=x.after||{},ch=[];
  const crm=o=>CRM_HE[o.status==='confirmed'||o.status==='paid'?'won':o.status==='cancelled'?'lost':o.follow_up||'new'];
  if('status' in a||'follow_up' in a){const f=crm(b),t=crm({...b,...a});if(f!==t)ch.push(`סטטוס: ${f} ← ${t}`)}
  if('handler' in a&&(a.handler||'')!==(b.handler||''))ch.push(`מטפל: ${esc(a.handler||'אף אחד')}`);
  if('callback_on' in a&&(a.callback_on||'')!==(b.callback_on||''))ch.push(a.callback_on?`לחזור ב-${dmy(a.callback_on)}`:'בלי תאריך חזרה');
  if('rep_note' in a&&(a.rep_note||'')!==(b.rep_note||''))ch.push('הערה: '+esc(a.rep_note||''));
  return ch.length?`<li><time>${ago(x.at)}</time> ${ch.join(' · ')} <small>${who}</small></li>`:''}
async function openLead(id){LS.open=id;const r=LS.rows.find(x=>x.id===id);if(!r)return;say('טוענים…');
  try{const[o,lg,all]=await Promise.all([call('orders',{id}),call('lead_log',{id}),r.user?call('orders',{user:r.user}):Promise.resolve({orders:[]})]);
    const s=(o.orders||[])[0]||{},others=(all.orders||[]).filter(x=>x.id!==id),demo=!!window.CAESAR_DEMO,wa=demo?'#':waOf(r.phone),tel=demo?'#':telOf(r.phone),lines=Array.isArray(s.lines)?s.lines:[];
    const waText=encodeURIComponent(`שלום${r.name?' '+r.name:''}, כאן קיסר אירועים, לגבי המפרט ששלחתם${r.kind?' ל'+r.kind:''}.`);
    $('leads').innerHTML=`<p><button type="button" class="link" onclick="LS.open='';drawLeads()">← לכל הלידים</button></p><article class="ccard" data-id="${esc(id)}">
     <header class="chead"><h2>${esc(r.name||'בלי שם')}</h2><small>נכנס ${ago(r.at)}</small><div class="acts">${tel?`<a class="call" href="${esc(tel)}" onclick="${demo?`event.preventDefault();say(FILE_ERR.demo)`:`leadAct('${esc(id)}','call')`}">להתקשר</a>`:''}${wa?`<a class="wa" href="${demo?'#':esc(wa)+'?text='+waText}" ${demo?'':'target="_blank" rel="noopener"'} onclick="${demo?`event.preventDefault();say(FILE_ERR.demo)`:`leadAct('${esc(id)}','wa')`}">וואטסאפ</a>`:''}${r.email?`<a class="mail" href="${demo?'#':'mailto:'+esc(r.email)}"${demo?` onclick="event.preventDefault();say(FILE_ERR.demo)"`:''}>מייל</a>`:''}</div>
      <p><bdi dir="ltr">${esc(r.phone)}</bdi>${r.email?' · <bdi dir="ltr">'+esc(r.email)+'</bdi>':''}</p></header>
     <section class="cevent"><b>${esc(r.kind||'אירוע')}</b> · ${r.event_date?dmy(r.event_date):'בלי תאריך'} · ${r.guests?r.guests+' אורחים':''}${r.area?' · '+esc(r.area):''}</section>
     <form class="chandle" onsubmit="event.preventDefault();cardSave(this,'${esc(id)}')">${r.handler?`<p class="taken">בטיפול של ${esc(r.handler)}</p>`:''}
      <label>סטטוס<br><select name="crm">${Object.entries(CRM_HE).map(([k,v])=>`<option value="${k}" ${r.crm===k?'selected':''}>${v}</option>`).join('')}</select></label>
      <label>מטפל<br><input name="handler" list="lhs" maxlength="40" value="${esc(r.handler)}"></label>
      <label>לחזור בתאריך<br><input name="cb" type="date" value="${esc(r.callback_on)}"></label>
      <label>הערה<br><textarea name="note" maxlength="300" rows="2">${esc(r.note)}</textarea></label>
      <button class="save" ${LS.tr?'':'disabled'}>לשמור</button></form>
     <section class="clog"><h3>יומן</h3><div class="qa"><button type="button" onclick="leadAct('${esc(id)}','call',true)">התקשרתי</button><button type="button" onclick="leadAct('${esc(id)}','wa',true)">נשלח וואטסאפ</button>
      <form onsubmit="event.preventDefault();leadAct('${esc(id)}','note',true,this.t.value)"><input name="t" maxlength="300" placeholder="הערה ליומן" aria-label="הערה ליומן"><button>להוסיף</button></form></div>
      <ul>${(lg.log||[]).map(logLine).join('')||'<li class="hint">עוד אין רישומים.</li>'}</ul></section>
     <section class="cspec"><h3>המפרט</h3>${s.picture?`<img src="${esc(s.picture)}" alt="ההדמיה של הלקוח" loading="lazy">`:''}
      <ul>${lines.map(l=>`<li><b>${esc(l.qty??l.q??'')}</b> ${esc(l.name||l.id||'')}</li>`).join('')||'<li class="hint">אין שורות במפרט.</li>'}</ul>
      ${LS.exp?`<button type="button" class="xl" onclick="leadFile('${esc(id)}',this)">המפרט לאקסל</button>`:''}</section>
     ${others.length?`<section class="chist"><h3>פניות קודמות של הלקוח</h3><ul>${others.map(x=>`<li>${dmy(String(x.created_at).slice(0,10))} · ${esc(x.kind||'')} · ${x.guests||''} אורחים</li>`).join('')}</ul></section>`:''}
    </article><datalist id="lhs">${[...new Set(LS.rows.map(x=>x.handler).filter(Boolean))].map(h=>`<option value="${esc(h)}">`).join('')}</datalist>`;say('')}
  catch(e){say(why(e),'bad')}}
function cardSave(f,id){const r=LS.rows.find(x=>x.id===id);if(!r)return;
  leadsSave([{id,seen:r.v,crm:f.crm.value,fields:{handler:f.handler.value,callback_on:f.cb.value||null,rep_note:f.note.value}}],f.querySelector('button')).then(d=>{if(d)openLead(id)})}
// "התקשרתי", "נשלח וואטסאפ" or a note: written to the lead's log; a tap on the call or WhatsApp link writes it too
async function leadAct(id,act,redraw,text){if(!whoOk())return;if(window.CAESAR_DEMO){say(FILE_ERR.demo);return}try{await call('lead_act',{by:WHO,id,act,...(text?{text}:{})});if(redraw){await loadLeads(false);openLead(id)}else loadLeads(false)}catch(e){if(redraw)say(why(e),'bad')}}

// ---- the data and actions, for design's markup (coordinator 29.12: design owns the leads screens' markup, spec the data). Every
// function returns data or a promise; none draws. The drawing above is a stand-in until design's markup replaces it.
window.Leads = {
  load: () => loadLeads(false), // fetches the list (180 days), the counts, the stuck limits; then read the fields below
  get rows() { return LS.rows }, get today() { return LS.today }, get limits() { return LS.limits }, get canExport() { return LS.exp }, get tracking() { return LS.tr },
  get who() { return WHO }, setWho, whoOk, CRM_HE,
  // a list by filter: f '' | new | today | late | idle | open | done; q text or phone; from/to Israel days; sort 'wait' (longest
  // without handling first), 'new' (newest first) or 'event' (nearest event date first)
  list({ f = '', q = '', from = '', to = '', sort = 'new' } = {}) {
    const keep = { f: LS.f, q: LS.q, from: LS.from, to: LS.to }; Object.assign(LS, { f, q, from, to });
    const rows = leadsShown(); Object.assign(LS, keep);
    const by = { wait: (a, b) => (a.state === 'done') - (b.state === 'done') || b.idle - a.idle, new: (a, b) => (a.at < b.at ? 1 : -1),
      event: (a, b) => (a.event_date || '9') < (b.event_date || '9') ? -1 : 1 }[sort] || null;
    return by ? rows.slice().sort(by) : rows;
  },
  // counts per tab (the server's, by state) and per status
  counts() { const c = { ...(LS.counts || {}) }, s = {}; for (const k of Object.keys(CRM_HE)) s[k] = LS.rows.filter(r => r.crm === k).length; return { ...c, crm: s, all: LS.rows.length } },
  handlers: () => [...new Set(LS.rows.map(r => r.handler).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'he')),
  // saves: items [{ id, crm?, fields?: { handler, callback_on, rep_note } }]; each sends the version it was read at. Resolves to
  // { ok: [ids], stale: [ids], failed: [ids] } and reloads the list; stale ones were changed by someone else and are not saved.
  async save(items) {
    if (!whoOk()) throw new Error('by');
    const d = await call('leads_set', { by: WHO, items: items.map(x => { const r = LS.rows.find(y => y.id === x.id); return { id: x.id, seen: r ? r.v : '', ...(x.crm ? { crm: x.crm } : {}), ...(x.fields ? { fields: x.fields } : {}) } }) });
    await loadLeads(false);
    return { ok: d.results.filter(x => x.code === 200).map(x => x.id), stale: d.results.filter(x => x.error === 'stale').map(x => x.id), failed: d.results.filter(x => x.code !== 200 && x.error !== 'stale').map(x => x.id) };
  },
  // "התקשרתי" (call), "נשלח וואטסאפ" (wa) or a note (note, text); written to the lead's log
  async act(id, act, text) { if (window.CAESAR_DEMO) throw new Error('demo'); if (!whoOk()) throw new Error('by'); await call('lead_act', { by: WHO, id, act, ...(text ? { text } : {}) }); await loadLeads(false) },
  // the card's data: the lead's line, the full spec (the desk's order: lines, picture, chat answers, place photo, plan), the
  // log (newest first) and the customer's other requests
  async card(id) {
    const r = LS.rows.find(x => x.id === id); if (!r) return null;
    const [o, lg, all] = await Promise.all([call('orders', { id }), call('lead_log', { id }), r.user ? call('orders', { user: r.user }) : Promise.resolve({ orders: [] })]);
    const demo = !!window.CAESAR_DEMO;
    return { lead: r, spec: (o.orders || [])[0] || null, log: lg.log || [], others: (all.orders || []).filter(x => x.id !== id),
      links: { tel: demo ? '' : telOf(r.phone), wa: demo ? '' : waOf(r.phone), mail: demo || !r.email ? '' : 'mailto:' + r.email } };
  },
  logText: logLine, // one log entry as an <li> (escaped)
  // the files: the list by the dates on screen, and one customer's spec; both save a real .xlsx
  async file({ from = '', to = '' } = {}) { if (!whoOk()) throw new Error('by'); const d = await call('leads_xlsx', { by: WHO, from: from || undefined, to: to || undefined }); saveFile(d.name, d.b64) },
  async specFile(id) { if (!whoOk()) throw new Error('by'); const d = await call('lead_xlsx', { by: WHO, id }); saveFile(d.name, d.b64) },
  // sends the spec to the rep again (the desk's "לשלוח שוב לנציג"), or to the customer with ch 'customer_mail'
  async resend(id, ch = 'rep_mail') { if (window.CAESAR_DEMO) throw new Error('demo'); return appCall('admin_redeliver', { id, channels: [ch] }) },
  // prints one card: el is the card's element; the page's print rules show only it (body.one .pick, as the desk does)
  print(el) { el.classList.add('pick'); document.body.classList.add('one'); addEventListener('afterprint', () => { el.classList.remove('pick'); document.body.classList.remove('one') }, { once: true }); print() },
  errorText: e => FILE_ERR[e && e.message] || CAT_ERR_LEADS[e && e.message] || why(e),
};
const CAT_ERR_LEADS = { stale: 'מישהו אחר עדכן את הליד הזה בינתיים. הרשימה עודכנה, אפשר לנסות שוב.', not_ready: 'מעקב הטיפול עוד לא פעיל בשרת.' };
