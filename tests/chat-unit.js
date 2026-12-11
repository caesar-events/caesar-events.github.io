// Checks the matching chat without a browser or server: node tests/chat-unit.js index.html
const fs=require('fs'),vm=require('vm');
const html=fs.readFileSync(process.argv[2],'utf8');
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
(async()=>{
 // AI mode
 const c=run('?live=1&chatfn=advise-next',b=>{
  if(b.chat&&!b.finish&&!b.turns.some(t=>t.by==='ai'))return{ok:true,ask:'יש מקום לכולם. איך תרצו להושיב?',options:['שולחנות רגילים','שולחן ארוך אחד']};
  if(b.chat&&!b.finish)return{done:true,chair:'ch-byron',table:'tb-oak',extras:['umb','bar'],cloth:false,layout:'long',style:'כפרי',wish:'',profile:{kind:'brit',seating:'full'},reason:'r1'};
  if(b.finish)return{done:true,chair:'ch-byron',table:'tb-knight',extras:['umb','bar'],cloth:false,layout:'long',style:'כפרי',wish:'שולחן אבירים במרכז',profile:{kind:'brit',seating:'full'},reason:'r2'};
 });
 const {ctx}=c;ctx.S.guests=50;ctx.openChat();await idle(c);
 console.log('ADVISE URL ends with advise-next:',/advise-next$/.test(vm.runInContext('ADVISE',ctx)));
 console.log('kind chips:',ctx.CH.qs[0][1].join(' | '));
 for(const a of ['אנחנו עושים ברית לבן שלנו','קיץ, ביום','בחוץ, בחצר או בגינה','מזנון','כפרי']){await ctx.answer(a);await idle(c)}
 console.log('AI question:',ctx.CH.qs[ctx.CH.a.length][0]);
 await ctx.answer('שולחן ארוך אחד');await idle(c);
 console.log('then:',ctx.CH.qs[ctx.CH.a.length][2]);
 await ctx.answer('שולחן אבירים ארוך במרכז');await idle(c);
 const S=ctx.S;console.log(JSON.stringify({event:{...S.event,answers:S.event.answers.length},table:S.pick.table,x:S.pick.x,layout:S.layout,note:S.note,guests:S.guests},null,0));
 console.log('calls:',JSON.stringify(c.calls.filter(x=>x.u)));
 console.log('track:',JSON.stringify(c.calls.filter(x=>x.track)));
 // AI mode, AI down → fallback one-shot, then wish skipped
 const d=run('?live=1',b=>b.chat?null:{chair:'ch-nap',table:'tb-round',extras:[],cloth:true,reason:'fb',profile:{season:'winter'}});
 d.ctx.S.guests=30;d.ctx.openChat();await idle(d);for(const a of ['חגיגה לסבתא','בחורף, בשבע בערב','בסלון','רק כיבוד קל','קלאסי']){await d.ctx.answer(a);await idle(d)}
 await d.ctx.answer('זה הכול, אפשר להמשיך');await idle(d);
 console.log('FALLBACK:',JSON.stringify({...d.ctx.S.event,answers:undefined}),d.ctx.S.pick.table,'note=['+d.ctx.S.note+']',JSON.stringify(d.calls.filter(x=>x.u)));
 // script mode
 const e=run('?live=1&chat=script',b=>({chair:'ch-nap',table:'tb-round',extras:[],cloth:true,reason:'s',profile:{}}));
 e.ctx.S.guests=40;e.ctx.openChat();await idle(e);
 for(const a of ['מימונה','חורף, בערב','בפנים','הגשה לשולחנות','חלק יושבים וחלק עומדים','קלאסי','זה הכול, אפשר להמשיך']){await e.ctx.answer(a);await idle(e)}
 console.log('SCRIPT:',JSON.stringify({...e.ctx.S.event,answers:undefined}),JSON.stringify(e.calls.filter(x=>x.u)));
 // the AI chat never asks for guests again (they come from the guests screen)
 const g=run('?live=1',()=>null);g.ctx.openChat();await idle(g);
 console.log('asks guests:',g.ctx.CH.qs.some(q=>q[2]==='guests'));
 // seating words
 const so=vm.runInContext('seatingOf',c.ctx);for(const t of ['שילוב ישיבה ועמידה','חלק יושבים וחלק עומדים','כולם סביב שולחנות','קוקטייל, רובם עומדים','שולחן ארוך אחד'])console.log(t,'→',so(t)||'-');
 // kind matching
 const k=vm.runInContext('kindOf',c.ctx);for(const t of ['עלייה לתורה','חגיגה לסבתא','ארוחת חג פסח','יום הולדת 40','מסיבת שחרור','בר מצווה','אירוע חברה לעובדים','חתונה קטנה בחצר','מסיבה'])console.log(t,'→',(k(t)||{}).id);
})();
