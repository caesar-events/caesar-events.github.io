// The chat's test harness: the chat's three files (chat/) in a sandbox with a fake page and a fixed clock, a stand-in for the
// model, and drive(), which takes one made-up customer through the whole chat. Used by tests/chat-regression.js and
// tests/chat-robustness.test.js. No server and no model is called.
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert');
const R=path.join(__dirname,'..');
const src=['words.js','questions.js','lang.js','chat.js'].map(f=>fs.readFileSync(path.join(R,'chat',f),'utf8')).join('\n'); // the chat's files, in the page's order (lang.js is loaded later in a real page, only for another language)
// the page's own escape, taken from index.html, so a test sees exactly what the customer's browser would get (attack pass 2, 13.12)
const ESC=vm.runInNewContext(/const esc=(t=>String\(t\)\.replace\([^\n]*?\}\[c\]\)\));/.exec(fs.readFileSync(path.join(R,'index.html'),'utf8'))[1]);
const E=require(path.join(R,'engine','engine.js'));E.use(require(path.join(R,'engine','rules.json')),require(path.join(R,'engine','catalog.json')));
function run(search,stub,more){ // more: extra page globals, such as a document that can be hidden (an app switch)
 const calls=[];const el=()=>({innerHTML:'',classList:{s:new Set(),add(c){this.s.add(c)},remove(c){this.s.delete(c)},contains(c){return this.s.has(c)}},scrollTop:0,scrollHeight:0,value:''});
 const els={sheet:el(),sheetBody:el(),chat:el(),cti:el()};
 const P={'ch-byron':{n:'ביירון'},'ch-napblk':{n:'נפוליאון שחור'},'tb-x':{n:'איקס',q:'rect'},'ch-nap':{n:'נפוליאון'},'tb-oak':{n:'אלון',q:'rect'},'tb-knight':{n:'אבירים',q:'rect'},'tb-round':{n:'עגול',q:'round'},'tb-oval':{n:'אובלי',q:'rect'},'tb-louis-160':{n:'לואי 160',q:'rect'},'tb-louis-120':{n:'לואי 120',q:'rect'}};
const FIX=Date.parse('2026-12-13T10:00:00Z'),T0=Date.now();class FixedDate extends Date{constructor(...a){if(a.length)super(...a);else super(FixedDate.now())}static now(){return FIX+Date.now()-T0}} // a fixed clock (13.12.2026), so the dates in these customers never age out of the two-year window
 const ctx={console,setTimeout:(f)=>setTimeout(f,1),Promise,JSON,Math,Object,Array,String,Number,RegExp,Date:FixedDate,AbortSignal:{timeout:()=>undefined},
  location:{search},matchMedia:()=>({matches:true}),$:id=>els[id],esc:ESC,src:k=>k,toast:t=>calls.push({toast:t}),track:(n,p)=>calls.push({track:n,p}),stash(){},keep(){},analyze(){},
  closeSheet(){els.sheet.classList.remove('open');els.sheetBody.classList.remove('full')},nBar:()=>5,jpegOf:async()=>'x',
  LIVE:true,TICKET:'t.k',SID:'s',MING:10,MAXG:100,LAY:{bar:'אירוע קליל עם שולחנות בר',long:'שולחן אחד ארוך'},P,CHAIRS:['ch-byron','ch-nap','ch-napblk'],TABLES:['tb-oak','tb-knight','tb-round','tb-x','tb-oval','tb-louis-160','tb-louis-120'],EXTRAS:['sofa','bar','hibar','sofam','arm','coffee','umb','pouf','counter','bed'],
  STYLES:{greek:{k:['יווני','לבן','white'],n:'לבן',chair:'ch-nap',table:'tb-oval',x:{},cloth:true},rustic:{k:['כפרי'],n:'כפרי',chair:'ch-byron',table:'tb-oak',x:{},cloth:false},classic:{k:['קלאסי'],n:'קלאסי',chair:'ch-nap',table:'tb-round',x:{},cloth:true},boho:{k:['בוהו'],n:'בוהו',chair:'ch-byron',table:'tb-oak',x:{},cloth:false},
   business:{k:['עסקי','נקי'],n:'עסקי נקי',chair:'ch-napblk',table:'tb-round',x:{},cloth:true},modern:{k:['מודרני'],n:'מודרני',chair:'ch-napblk',table:'tb-x',x:{},cloth:false}},
  COLORS:{white:1},S:{scr:'home',guests:30,photo:null,pick:{},add:{},col:{},style:'',note:'',layout:''},
  navigator:{onLine:true},
  // the stub's answer is the server's JSON, or null for an error; {$http:{status}} answers that status, {$http:{fail:'offline'|'timeout'|'network'}}
  // makes the request itself fail, and {$http:{cut:true}} an answer that stops halfway (fallback, 13.12)
  fetch:async(u,o)=>{const body=JSON.parse(o.body);calls.push({u:u.split('/').pop(),finish:!!body.finish,by:(body.turns||[]).map(t=>t.by).join(',')});const r=stub(body),h=r&&r.$http;
   if(h&&h.fail){if(h.fail==='offline')ctx.navigator.onLine=false;const e=new Error(h.fail);e.name=h.fail==='timeout'?'TimeoutError':'TypeError';throw e}
   if(h&&h.cut)return{ok:true,status:200,json:async()=>{throw new SyntaxError('Unexpected end of JSON input')}};
   if(h)return{ok:h.status>=200&&h.status<300,status:h.status,json:async()=>({error:'x'})};
   return{ok:!!r,status:r?200:500,json:async()=>r}}};
 Object.assign(ctx,more||{});vm.createContext(ctx);vm.runInContext(src+';this.CH=CH;this.answer=answer;this.openChat=openChat;',ctx);
 return {ctx,calls,els};
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function idle(c){for(let i=0;i<200;i++){await wait(5);if(!c.ctx.CH.typing&&!c.ctx.CH.busy)return}}
const plain=o=>JSON.parse(JSON.stringify(o));
// the model's stand-in: two questions of its own, then a finish that copies nothing from the customer
const AI=(photo,fin)=>b=>b.size?{ok:true,seated:80,setting:photo}:b.chat&&!b.finish&&b.turns.filter(t=>t.by==='ai').length<2?{ok:true,ask:'שאלה '+(b.turns.filter(t=>t.by==='ai').length+1),options:['שולחנות רגילים','שולחן ארוך אחד']}
 :b.chat?{done:true,chair:'ch-byron',table:'tb-oak',extras:[],cloth:false,layout:'rows',style:'',wish:b.finish?'':'',profile:{},reason:'r',...(fin||{})}:null; // fin: a customer's own finish (table, layout, extras, cloth)
// One customer: [name, mode, guests, photo setting ('' = no photo), first sentence, answers by question type, the model's finish (optional)].
// mode: ai = the live chat with the model's stand-in; script = ?chat=script, every server call fails (fallback rules).
// Returns the harness (h) and what the regression file keeps for it (got).
const PICKED_DATE='15 ביולי 2027'; // a customer who taps picks a date in the date field (Noam 28.12: the when question is a date, then the time), as the field answers
async function drive([name,mode,guests,photo,first,ans,fin]){
  const h=run(mode==='ai'?'?live=1&chat=ai&chatfn=advise-next':'?live=1&chat=script',mode==='ai'?AI(photo,fin):()=>null);
  h.ctx.S.guests=guests;h.ctx.S.photo=photo?'blob:p':null;h.ctx.openChat();await idle(h);await wait(20);
  const next=()=>h.ctx.CH.qs[h.ctx.CH.a.length];
  await h.ctx.answer(first);await idle(h);
  const seen={};const pickA=(t,d)=>{const v=ans[t];if(!Array.isArray(v))return v||d;seen[t]=(seen[t]||0)+1;return v[Math.min(seen[t],v.length)-1]}; // a list answers the same question in turn (the second item answers it when it is asked again)
  let ideas=null; // the idea chips at the last question (quick replies, 13.12)
  for(let i=0;i<14&&next();i++){const q=next(),t=q[2];
   if(t==='wish'&&!ideas)ideas=plain(vm.runInContext('wishEx()',h.ctx));
   if(t==='wish'&&mode!=='ai'&&!h.ctx.CH.old){ // night 28.12: the rules chat asks no place or seating; a customer who has words for them uses the summary's lines
    const CH0=h.ctx.CH,at=k=>CH0.qs.findIndex((x,j)=>j<CH0.a.length&&x[2]===k),guess=vm.runInContext('PLACE_GUESS',h.ctx);
    const ed=[['place',()=>ans.place&&!seen.place_ed&&at('place')>=0&&CH0.auto[at('place')]&&String(CH0.a[at('place')])===guess],['seating',()=>ans.seating&&!seen.seating_ed&&at('seating')<0]].find(([,f])=>f());
    if(ed){seen[ed[0]+'_ed']=1;h.ctx.chatEdit(ed[0]);await idle(h);continue}}
   const a=t==='wish'?(ans.wish||vm.runInContext('NOSKIP',h.ctx)):t==='ai'?(ans.ai||'שולחנות רגילים'):pickA(t,vm.runInContext('typeof dateStep==="function"&&dateStep('+JSON.stringify(q)+')',h.ctx)?PICKED_DATE:q[1][0]);
   await h.ctx.answer(a);await idle(h)}
  assert.ok(!next()&&h.ctx.S.event,name+': the chat did not finish');
  const CH=h.ctx.CH,auto=plain(CH.auto),S=h.ctx.S,ev=plain(S.event);
  const path_=CH.qs.map((q,i)=>(auto[i]?'='+q[2]:q[2]));
  const x=S.pick.x||{},o=E.compute({guests:S.guests,event:Object.assign({},S.event,{layout:S.layout||'rows',style:S.style||S.event.style||''}),table:S.pick.table,chair:S.pick.chair,cloth:S.add.cloth?(S.clothMine?true:'style'):false,tableware:'ask',off:Object.keys(x).filter(k=>x[k]===false),want:Object.keys(x).filter(k=>x[k]===true),mine:Object.keys(S.xMine||{}),asked:Object.keys(S.xWish||{}),asked_qty:Object.fromEntries(Object.entries(S.xWish||{}).filter(([,v])=>Number.isInteger(v)))}); // as the page's engineIn() (asked and asked_qty too, 28.12)
  const last=h.calls.filter(c=>c.u==='advise-next').pop();
  const got={path:path_.join(' '),said:Object.values(auto),
   event:Object.fromEntries(Object.entries(ev).filter(([k,v])=>k!=='answers'&&v!==''&&v!==null&&v!==undefined&&!(Array.isArray(v)&&!v.length))),
   style:S.style||'',pick:[S.pick.chair,S.pick.table].join('+'),
   ...(ideas?{ideas}:{}),
   server:last?last.by:'',
   ...(S.date?{date:S.date}:{}),...(/^date /.test(name)?{chat:Object.values(plain(CH.reply||{})).filter(Boolean)}:{}), // the date customers keep what the chat said back
   ...(S.big?{big:S.big}:{}),...(CH.done?{replies:plain(CH.done)}:{}),
   engine:{type:o.event_type,unknown:o.assumptions.filter(a=>/לא ידוע/.test(a)).length,lines:o.lines.filter(l=>l.qty>0).map(l=>l.id+':'+l.qty).sort(),assume:o.assumptions}};
  return {h,got,o};
}
const unesc=s=>String(s).replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&'); // a chat line as the customer reads it
module.exports={run,idle,wait,plain,AI,drive,E,R,unesc};
