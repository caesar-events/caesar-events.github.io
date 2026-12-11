// Checks the matching chat without a browser or server: node tests/chat-unit.js [index.html]
// Exits non-zero on the first wrong result.
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert');
const html=fs.readFileSync(process.argv[2]||path.join(__dirname,'..','index.html'),'utf8');
assert.ok(html.includes('// ---- the matching chat.')&&html.includes('function openGuests(){'),'chat section markers not found in index.html');
const src=html.slice(html.indexOf('// ---- the matching chat.'),html.indexOf('function openGuests(){'));
function run(search,stub){
 const calls=[];const el=()=>({innerHTML:'',classList:{s:new Set(),add(c){this.s.add(c)},remove(c){this.s.delete(c)},contains(c){return this.s.has(c)}},scrollTop:0,scrollHeight:0,value:''});
 const els={sheet:el(),sheetBody:el(),chat:el(),cti:el()};
 const P={'ch-byron':{n:'ביירון'},'ch-nap':{n:'נפוליאון'},'tb-oak':{n:'אלון',q:'rect'},'tb-knight':{n:'אבירים',q:'rect'},'tb-round':{n:'עגול',q:'round'}};
 const ctx={console,setTimeout:(f)=>setTimeout(f,1),Promise,JSON,Math,Object,Array,String,Number,RegExp,Date,AbortSignal:{timeout:()=>undefined},
  location:{search},matchMedia:()=>({matches:true}),$:id=>els[id],esc:s=>String(s),toast:t=>calls.push({toast:t}),track:(n,p)=>calls.push({track:n,p}),stash(){},keep(){},analyze(){},
  closeSheet(){els.sheet.classList.remove('open');els.sheetBody.classList.remove('full')},nBar:()=>5,jpegOf:async()=>'x',
  LIVE:true,TICKET:'t.k',SID:'s',MING:10,MAXG:100,LAY:{bar:'אירוע קליל עם שולחנות בר',long:'שולחן אחד ארוך'},P,CHAIRS:['ch-byron','ch-nap'],TABLES:['tb-oak','tb-knight','tb-round'],EXTRAS:['umb','bar','hibar','sofa','arm','coffee'],
  STYLES:{rustic:{k:['כפרי'],n:'כפרי',chair:'ch-byron',table:'tb-oak',x:{},cloth:false},classic:{k:['קלאסי'],n:'קלאסי',chair:'ch-nap',table:'tb-round',x:{},cloth:true},boho:{k:['בוהו'],n:'בוהו',chair:'ch-byron',table:'tb-oak',x:{},cloth:false}},
  COLORS:{white:1},S:{scr:'home',guests:30,photo:null,pick:{},add:{},col:{},style:'',note:'',layout:''},
  fetch:async(u,o)=>{const body=JSON.parse(o.body);calls.push({u:u.split('/').pop(),finish:!!body.finish,by:(body.turns||[]).map(t=>t.by).join(','),answers:(body.answers||[]).length});const r=stub(body);return{ok:!!r,json:async()=>r}}};
 vm.createContext(ctx);vm.runInContext(src+';this.CH=CH;this.answer=answer;this.openChat=openChat;',ctx);
 return {ctx,calls,els};
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function idle(c){for(let i=0;i<200;i++){await wait(5);if(!c.ctx.CH.typing&&!c.ctx.CH.busy)return}}
let n=0;const ok=(name)=>{n++;console.log('ok',name)};
const plain=o=>JSON.parse(JSON.stringify(o)); // objects made inside the vm have another prototype, so deepEqual needs plain copies
(async()=>{
 // 1. AI-led chat: fixed questions, one AI question, the wish, then the finished choice
 const c=run('?live=1&chatfn=advise-next',b=>{
  if(b.chat&&!b.finish&&!b.turns.some(t=>t.by==='ai'))return{ok:true,ask:'יש מקום לכולם. איך תרצו להושיב?',options:['שולחנות רגילים','שולחן ארוך אחד']};
  if(b.chat&&!b.finish)return{done:true,chair:'ch-byron',table:'tb-oak',extras:['umb','bar'],cloth:false,layout:'long',style:'כפרי',wish:'',profile:{kind:'brit',seating:'full'},reason:'r1'};
  if(b.finish)return{done:true,chair:'ch-byron',table:'tb-knight',extras:['umb','bar'],cloth:false,layout:'long',style:'כפרי',wish:'שולחן אבירים במרכז',profile:{kind:'brit',seating:'full'},reason:'r2'};
 });
 const {ctx}=c;ctx.S.guests=50;ctx.openChat();await idle(c);
 assert.ok(/advise-next$/.test(vm.runInContext('ADVISE',ctx)),'?chatfn=advise-next must pick the test chat server');
 assert.equal(ctx.CH.qs[0][2],'kind','first question is the kind of event');
 assert.deepEqual([...ctx.CH.qs[0][1]],['בר / בת מצווה','יום הולדת','אירוח משפחתי','ברית / בריתה','אירוע חברה','חתונה קטנה','חינה','חג'],'eight kind chips, company, wedding and holiday included');
 assert.ok(!ctx.CH.qs.some(q=>q[2]==='guests'),'the chat must not ask for guests again');
 for(const a of ['אנחנו עושים ברית לבן שלנו','קיץ, ביום','בחוץ, בחצר או בגינה','מזנון','כפרי']){await ctx.answer(a);await idle(c)}
 assert.equal(ctx.CH.qs[ctx.CH.a.length][0],'יש מקום לכולם. איך תרצו להושיב?','the AI question comes after the fixed ones');
 await ctx.answer('שולחן ארוך אחד');await idle(c);
 assert.equal(ctx.CH.qs[ctx.CH.a.length][2],'wish','the wish question comes last');
 await ctx.answer('שולחן אבירים ארוך במרכז');await idle(c);
 const S=ctx.S,ev=plain(S.event);
 assert.deepEqual({kind:ev.kind,guests:ev.guests,season:ev.season,time:ev.time,setting:ev.setting,food:ev.food,seating:ev.seating,layout:ev.layout,style:ev.style},
  {kind:'brit',guests:50,season:'summer',time:'day',setting:'outdoor',food:'buffet',seating:'',layout:'long',style:'כפרי'},'S.event from the AI chat');
 assert.equal(ev.wish,'שולחן אבירים במרכז');assert.equal(S.note,'שולחן אבירים במרכז','the wish goes once into the note');
 assert.equal(S.pick.table,'tb-knight');assert.equal(S.layout,'long');assert.equal(S.guests,50);
 assert.deepEqual(plain(S.pick.x),{umb:true,bar:true},'extras the AI did not pick stay unset, never false (false = customer removed it)');
 const calls=c.calls.filter(x=>x.u);
 assert.deepEqual(calls.map(x=>[x.u,x.finish]),[['advise-next',false],['advise-next',false],['advise-next',true]],'two chat turns and one finish');
 assert.equal(calls[2].by,'app,app,app,app,app,ai,app');
 const tr=c.calls.filter(x=>x.track);assert.equal(tr.length,1);assert.equal(tr[0].track,'chat_done');
 ok('AI chat: questions, order, S.event, picks, calls');
 // 2. AI down: falls back to the one-shot picker, and a skipped wish leaves no note
 const d=run('?live=1',b=>b.chat?null:{chair:'ch-nap',table:'tb-round',extras:[],cloth:true,reason:'fb',profile:{season:'winter'}});
 d.ctx.S.guests=30;d.ctx.openChat();await idle(d);for(const a of ['חגיגה לסבתא','בחורף, בשבע בערב','בסלון','רק כיבוד קל','קלאסי']){await d.ctx.answer(a);await idle(d)}
 await d.ctx.answer(vm.runInContext('NOSKIP',d.ctx));await idle(d);
 const fe=plain(d.ctx.S.event);
 assert.deepEqual({kind:fe.kind,season:fe.season,time:fe.time,setting:fe.setting,food:fe.food,seating:fe.seating,wish:fe.wish},{kind:'other',season:'winter',time:'evening',setting:'indoor',food:'light',seating:'',wish:''});
 assert.equal(d.ctx.S.pick.table,'tb-round');assert.equal(d.ctx.S.note,'');
 assert.deepEqual(d.calls.filter(x=>x.u).map(x=>[x.u,x.answers]),[['advise',0],['advise',5]],'one failed chat turn, then the one-shot picker with 5 answers');
 ok('AI down: one-shot fallback');
 // 3. Fixed script (?chat=script): seating question, no AI turns
 const e=run('?live=1&chat=script',b=>({chair:'ch-nap',table:'tb-round',extras:[],cloth:true,reason:'s',profile:{}}));
 e.ctx.S.guests=40;e.ctx.openChat();await idle(e);
 for(const a of ['מימונה','חורף, בערב','בפנים','מזנון','חלק יושבים וחלק עומדים','קלאסי',vm.runInContext('NOSKIP',e.ctx)]){await e.ctx.answer(a);await idle(e)}
 const se=plain(e.ctx.S.event);
 assert.deepEqual({kind:se.kind,guests:se.guests,season:se.season,time:se.time,setting:se.setting,food:se.food,seating:se.seating},{kind:'mimouna',guests:40,season:'winter',time:'evening',setting:'indoor',food:'buffet',seating:'mixed'});
 assert.deepEqual(e.calls.filter(x=>x.u).map(x=>[x.u,x.answers]),[['advise',6]]);
 ok('fixed script');
 // 3b. Food served at the tables: everyone sits, so the script skips the seating question; the style the customer tapped wins over "בחצר"
 const f=run('?live=1&chat=script',b=>null);
 f.ctx.S.guests=30;f.ctx.openChat();await idle(f);
 for(const a of ['חג','אביב או סתיו, בערב','בחוץ, בחצר או בגינה','הגשה לשולחנות','קלאסי',vm.runInContext('NOSKIP',f.ctx)]){await f.ctx.answer(a);await idle(f)}
 assert.ok(!f.ctx.CH.qs.some(q=>q[2]==='seating'),'no seating question after served food');
 assert.equal(plain(f.ctx.S.event).seating,'full');
 assert.equal(f.ctx.S.style,'קלאסי');
 ok('served food skips seating; tapped style wins');
 // 4. Seating words: only the customer's own words, mixed before standing
 const so=vm.runInContext('seatingOf',c.ctx);
 for(const [t,want] of [['שילוב ישיבה ועמידה','mixed'],['חלק יושבים וחלק עומדים','mixed'],['כולם סביב שולחנות','full'],['קוקטייל, רובם עומדים','standing'],['שולחן ארוך אחד','']])assert.equal(so(t),want,'seatingOf('+t+')');
 ok('seating words');
 // 5. Kind matching
 const k=vm.runInContext('kindOf',c.ctx),id=t=>(k(t)||{}).id;
 for(const [t,want] of [['עלייה לתורה','mitzvah'],['ארוחת חג פסח','holiday'],['יום הולדת 40','birthday'],['מסיבת שחרור','enlist'],['בר מצווה','mitzvah'],['אירוע חברה לעובדים','company'],['חתונה קטנה בחצר','wedding'],['חגיגה לסבתא',undefined],['מסיבה',undefined]])assert.equal(id(t),want,'kindOf('+t+')');
 ok('kind matching');
 // 6. The customer's photo plainly shows the place: the chat does not ask outdoors or indoors, and says what it saw
 for(const [seen,want,shown] of [['outdoor','outdoor','ראיתי בתמונה שהאירוע בחוץ.'],['indoor','indoor','ראיתי בתמונה שהאירוע בפנים.'],['','indoor',null]]){
  const f=run('?live=1',b=>b.size?{ok:true,seated:80,indoor:seen==='indoor',setting:seen}:b.chat?null:{chair:'ch-nap',table:'tb-round',extras:[],cloth:true,reason:'fb',profile:{}});
  f.ctx.S.guests=30;f.ctx.S.photo='blob:mine';f.ctx.openChat();await idle(f);
  const ans=['חגיגה לסבתא','בחורף, בערב'];if(!shown)ans.push('בסלון');ans.push('רק כיבוד קל','קלאסי');
  for(const a of ans){await f.ctx.answer(a);await idle(f)}
  assert.equal(f.ctx.CH.qs[f.ctx.CH.a.length][2],'wish',seen+': the wish comes after '+ans.length+' answers');
  const html=f.els.sheetBody.innerHTML;
  if(shown){assert.ok(html.includes(shown),'the chat says what it saw');assert.ok(!html.includes('האירוע בחוץ או בפנים?'),'the place question is not shown')}
  else assert.ok(html.includes('האירוע בחוץ או בפנים?'),'an unsure photo still gets the question');
  await f.ctx.answer(vm.runInContext('NOSKIP',f.ctx));await idle(f);
  assert.equal(plain(f.ctx.S.event).setting,want,seen+': setting');
  assert.equal(f.calls.filter(x=>x.u).length,3,'one photo reading, one failed chat turn, one fallback pick');
 }
 // and with no photo of their own (the sample place) the chat still asks
 const g=run('?live=1',b=>({ok:true,seated:80,setting:'outdoor'}));g.ctx.S.photo=null;g.ctx.openChat();await idle(g);
 await g.ctx.answer('חגיגה');await idle(g);await g.ctx.answer('קיץ, ביום');await idle(g);
 assert.equal(g.ctx.CH.qs[g.ctx.CH.a.length][2],'place','no photo: the place question is asked');
 ok('place read from the photo');
 console.log(n+' chat tests passed');
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
