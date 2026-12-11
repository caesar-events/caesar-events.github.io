// 50 made-up customers through the chat's fixed parts (no server, no model): which questions are asked or filled in,
// what the chat says it understood, the event profile, and the quantity engine's list. The expected results are in
// tools/chat-regression.json. After a deliberate change: node tests/chat-regression.js --update, then read the diff.
// The model's own turns are a fixed stand-in here; the live run (tools/preview/chat-live.html) checks the model.
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert');
const R=path.join(__dirname,'..'),FIX=path.join(R,'tools','chat-regression.json'),UPDATE=process.argv.includes('--update');
const html=fs.readFileSync(path.join(R,'index.html'),'utf8');
const src=html.slice(html.indexOf('// ---- the matching chat.'),html.indexOf('function openGuests(){'));
const E=require(path.join(R,'engine','engine.js'));E.use(require(path.join(R,'engine','rules.json')),require(path.join(R,'engine','catalog.json')));
function run(search,stub){
 const calls=[];const el=()=>({innerHTML:'',classList:{s:new Set(),add(c){this.s.add(c)},remove(c){this.s.delete(c)},contains(c){return this.s.has(c)}},scrollTop:0,scrollHeight:0,value:''});
 const els={sheet:el(),sheetBody:el(),chat:el(),cti:el()};
 const P={'ch-byron':{n:'ביירון'},'ch-napblk':{n:'נפוליאון שחור'},'tb-x':{n:'איקס',q:'rect'},'ch-nap':{n:'נפוליאון'},'tb-oak':{n:'אלון',q:'rect'},'tb-knight':{n:'אבירים',q:'rect'},'tb-round':{n:'עגול',q:'round'}};
 const ctx={console,setTimeout:(f)=>setTimeout(f,1),Promise,JSON,Math,Object,Array,String,Number,RegExp,Date,AbortSignal:{timeout:()=>undefined},
  location:{search},matchMedia:()=>({matches:true}),$:id=>els[id],esc:s=>String(s),src:k=>k,toast:t=>calls.push({toast:t}),track:(n,p)=>calls.push({track:n,p}),stash(){},keep(){},analyze(){},
  closeSheet(){els.sheet.classList.remove('open');els.sheetBody.classList.remove('full')},nBar:()=>5,jpegOf:async()=>'x',
  LIVE:true,TICKET:'t.k',SID:'s',MING:10,MAXG:100,LAY:{bar:'אירוע קליל עם שולחנות בר',long:'שולחן אחד ארוך'},P,CHAIRS:['ch-byron','ch-nap','ch-napblk'],TABLES:['tb-oak','tb-knight','tb-round','tb-x'],EXTRAS:['umb','bar','hibar','sofa','arm','coffee'],
  STYLES:{rustic:{k:['כפרי'],n:'כפרי',chair:'ch-byron',table:'tb-oak',x:{},cloth:false},classic:{k:['קלאסי'],n:'קלאסי',chair:'ch-nap',table:'tb-round',x:{},cloth:true},boho:{k:['בוהו'],n:'בוהו',chair:'ch-byron',table:'tb-oak',x:{},cloth:false},
   business:{k:['עסקי','נקי'],n:'עסקי נקי',chair:'ch-napblk',table:'tb-round',x:{},cloth:true},modern:{k:['מודרני'],n:'מודרני',chair:'ch-napblk',table:'tb-x',x:{},cloth:false}},
  COLORS:{white:1},S:{scr:'home',guests:30,photo:null,pick:{},add:{},col:{},style:'',note:'',layout:''},
  fetch:async(u,o)=>{const body=JSON.parse(o.body);calls.push({u:u.split('/').pop(),finish:!!body.finish,by:(body.turns||[]).map(t=>t.by).join(',')});const r=stub(body);return{ok:!!r,json:async()=>r}}};
 vm.createContext(ctx);vm.runInContext(src+';this.CH=CH;this.answer=answer;this.openChat=openChat;',ctx);
 return {ctx,calls,els};
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function idle(c){for(let i=0;i<200;i++){await wait(5);if(!c.ctx.CH.typing&&!c.ctx.CH.busy)return}}
const plain=o=>JSON.parse(JSON.stringify(o));
// the model's stand-in: two questions of its own, then a finish that copies nothing from the customer
const AI=photo=>b=>b.size?{ok:true,seated:80,setting:photo}:b.chat&&!b.finish&&b.turns.filter(t=>t.by==='ai').length<2?{ok:true,ask:'שאלה '+(b.turns.filter(t=>t.by==='ai').length+1),options:['שולחנות רגילים','שולחן ארוך אחד']}
 :b.chat?{done:true,chair:'ch-byron',table:'tb-oak',extras:[],cloth:false,layout:'rows',style:'',wish:b.finish?'':'',profile:{},reason:'r'}:null;

// [name, mode, guests, photo setting ('' = no photo), first sentence, answers by question type]
// mode: ai = the live chat with the model's stand-in; script = ?chat=script, every server call fails (fallback rules).
const C=[
 ['brit, tapping','ai',40,'','ברית / בריתה',{}],
 ['brit, full sentence','ai',50,'','ברית לבן שלנו בקיץ בבוקר בחצר עם מזנון',{}],
 ['brita indoors winter','ai',30,'','בריתה לבת שלנו',{when:'חורף, ביום',place:'בפנים',food:'הגשה לשולחנות'}],
 ['bat mitzvah evening','ai',80,'','בת מצווה',{when:'קיץ, בערב',place:'גם וגם',food:'מזנון',style:'בוהו שיק'}],
 ['bar mitzvah photo outdoor','ai',60,'outdoor','בר מצווה',{when:'אביב או סתיו, בערב',food:'הגשה לשולחנות',style:'קלאסי'}],
 ['birthday 40, typos','ai',35,'','יומולדת 40 לבעלי',{when:'קיץ, בערב',place:'בחוץ, בחצר או בגינה',food:'רק כיבוד קל'}],
 ['birthday in English','ai',25,'','birthday party in the garden, summer evening, light snacks',{}],
 ['family hosting yard','ai',30,'','אירוח משפחתי בחצר',{when:'אביב או סתיו, ביום',food:'מזנון'}],
 ['family photo indoor','ai',20,'indoor','ארוחה משפחתית',{when:'חורף, בערב',food:'הגשה לשולחנות',style:'קלאסי'}],
 ['company tapping','ai',90,'','אירוע חברה',{when:'קיץ, בערב',place:'בחוץ, בחצר או בגינה',food:'מזנון',style:'עסקי נקי'}],
 ['company full sentence','ai',70,'','אירוע חברה בקיץ בערב, בחוץ, עם הגשה לשולחנות',{style:'מודרני'}],
 ['company in English','ai',100,'','company party in the garden, summer evening, buffet',{style:'עסקי נקי'}],
 ['team toast','ai',40,'','הרמת כוסית לצוות',{when:'חורף, בערב',place:'בפנים',food:'רק כיבוד קל'}],
 ['small wedding','ai',100,'','חתונה קטנה',{when:'קיץ, בערב',place:'בחוץ, בחצר או בגינה',food:'הגשה לשולחנות',style:'כפרי'}],
 ['henna','ai',70,'','חינה',{when:'אביב או סתיו, בערב',place:'בחוץ, בחצר או בגינה',food:'מזנון',style:'בוהו שיק'}],
 ['holiday tap hanukkah','ai',30,'','חג',{holiday:'חנוכה',when:'בערב',place:'בפנים',food:'הגשה לשולחנות'}],
 ['sukkot dinner','ai',40,'','ארוחת חג עם המשפחה',{holiday:'סוכות',when:'קיץ, בערב',place:'בחוץ, בחצר או בגינה',food:'הגשה לשולחנות'}],
 ['seder night','ai',25,'','ליל הסדר של פסח',{when:'בערב',place:'בפנים',food:'הגשה לשולחנות',style:'קלאסי'}],
 ['independence roof','ai',50,'','יום העצמאות על הגג',{food:'מזנון'}],
 ['rosh hashana','ai',30,'','חג',{holiday:'ראש השנה',when:'בערב',place:'בפנים',food:'הגשה לשולחנות'}],
 ['mimouna at home','ai',60,'','מימונה בבית עם מזנון',{when:'אביב או סתיו, בערב',style:'כפרי'}],
 ['enlistment party','ai',45,'','מסיבת גיוס לבן שלנו',{when:'קיץ, בערב',place:'בחוץ, בחצר או בגינה',food:'רק כיבוד קל'}],
 ['bachelorette','ai',20,'','מסיבת רווקות',{when:'קיץ, בערב',place:'גם וגם',food:'רק כיבוד קל',style:'בוהו שיק'}],
 ['unknown kind','ai',30,'','חגיגה לסבתא',{when:'חורף, ביום',place:'בפנים',food:'מזנון'}],
 ['birthday in the yard','ai',40,'','יום הולדת בחצר',{when:'קיץ, ביום',food:'מזנון'}],
 ['script brit','script',40,'','ברית',{when:'קיץ, ביום',place:'בחוץ, בחצר או בגינה',food:'מזנון',seating:'כולם סביב שולחנות',style:'כפרי'}],
 ['script mimouna mixed','script',40,'','מימונה',{when:'חורף, בערב',place:'בפנים',food:'מזנון',seating:'חלק יושבים וחלק עומדים',style:'קלאסי'}],
 ['script company standing','script',80,'','אירוע חברה',{when:'קיץ, בערב',place:'בחוץ, בחצר או בגינה',food:'רק כיבוד קל',seating:'קבלת פנים, חלק גדול עומדים',style:'עסקי נקי'}],
 ['script sukkot served','script',30,'','חג סוכות',{when:'אביב או סתיו, בערב',place:'בחוץ, בחצר או בגינה',food:'הגשה לשולחנות',style:'קלאסי'}],
 ['script birthday 12','script',12,'','יום הולדת',{when:'קיץ, ביום',place:'בפנים',food:'רק כיבוד קל',seating:'כולם סביב שולחנות',style:'כפרי'}],
 // 20 more (Dec 11; dates carry a far year so the expected list does not age): the 3 messy live scenarios in both modes, more company and holiday cases, dates and free requests
 ['script messy English','script',30,'','birthday party לבת שלי',{when:'summer, בערב',place:'outside in the garden',food:'buffet',seating:'כולם סביב שולחנות',style:'בוהו'}],
 ['script messy typos','script',40,'','בר מיצווה',{when:'בקייץ בבוקר',place:'בחצר',food:'בופיה',seating:'כולם סביב שולחנות',style:'כפרי'}],
 ['script changes mind','script',40,'','אירוח משפחתי',{when:'קיץ, ביום',place:'בחוץ, בחצר או בגינה',food:'מזנון',seating:'כולם סביב שולחנות',style:'כפרי',wish:'בעצם בפנים, לא בחוץ. בעצם יגיעו מאה ועשרים איש'}],
 ['ai messy English','ai',30,'','birthday party לבת שלי',{when:'summer, בערב',place:'outside in the garden',food:'buffet',style:'בוהו'}],
 ['ai messy typos','ai',40,'','בר מיצווה',{when:'בקייץ בבוקר',place:'בחצר',food:'בופיה',style:'כפרי'}],
 ['ai changes mind','ai',40,'','אירוח משפחתי',{when:'קיץ, ביום',place:'בחוץ, בחצר או בגינה',food:'מזנון',style:'כפרי',ai:'בעצם בפנים, לא בחוץ',wish:'בעצם יגיעו מאה ועשרים איש'}],
 ['script company served indoors','script',90,'','אירוע חברה',{when:'חורף, בערב',place:'בפנים',food:'הגשה לשולחנות',seating:'כולם סביב שולחנות',style:'עסקי נקי'}],
 ['company cocktail roof','ai',60,'','ערב חברה, קבלת פנים בערב על הגג',{when:'קיץ, בערב',food:'רק כיבוד קל',style:'מודרני'}],
 ['company with a date','ai',80,'','אירוע חברה ב-15 במאי 2030 בערב בחוץ עם מזנון',{style:'עסקי נקי'}],
 ['company free request','ai',70,'','אירוע חברה',{when:'אביב או סתיו, בערב',place:'בחוץ, בחצר או בגינה',food:'מזנון',style:'עסקי נקי',wish:'שולחן ארוך לכולם, בר משקאות, ותאורה צבעונית'}],
 ['script company cocktail said','script',50,'','אירוע חברה, קוקטייל בערב',{when:'קיץ, בערב',place:'בחוץ, בחצר או בגינה',food:'רק כיבוד קל',style:'מודרני'}],
 ['shavuot morning yard','ai',30,'','חג שבועות בבוקר בחצר',{food:'מזנון',style:'כפרי'}],
 ['purim party','ai',40,'','מסיבת פורים',{when:'בערב',place:'בפנים',food:'רק כיבוד קל',style:'בוהו שיק'}],
 ['independence in English','ai',50,'','independence day bbq on the roof',{food:'מזנון'}],
 ['holiday tap shavuot','ai',25,'','חג',{holiday:'שבועות',when:'ביום',place:'בחוץ, בחצר או בגינה',food:'מזנון'}],
 ['script hanukkah','script',30,'','חנוכה',{when:'בערב',place:'בפנים',food:'הגשה לשולחנות',seating:'כולם סביב שולחנות',style:'קלאסי'}],
 ['script holiday tap pesach','script',24,'','חג',{holiday:'פסח',when:'אביב או סתיו, בערב',place:'בפנים',food:'הגשה לשולחנות',seating:'כולם סביב שולחנות',style:'קלאסי'}],
 ['script reception bat mitzvah','script',70,'','בת מצווה, קבלת פנים בערב',{when:'קיץ, בערב',place:'גם וגם',food:'מזנון',style:'בוהו שיק'}],
 ['brit with a date and request','ai',40,'','ברית ב-3/1/2030 בבוקר בבית',{food:'מזנון',style:'קלאסי',wish:'שולחן אבירים לסנדק, ומאווררים'}],
 ['retirement on the roof','ai',35,'','מסיבת פרישה לאבא שלי בצהריים על הגג',{when:'קיץ, ביום',food:'מזנון',style:'כפרי'}],
];
assert.equal(C.length,50);
(async()=>{
 const got={};
 for(const [name,mode,guests,photo,first,ans] of C){
  const h=run(mode==='ai'?'?live=1&chatfn=advise-next':'?live=1&chat=script',mode==='ai'?AI(photo):()=>null);
  h.ctx.S.guests=guests;h.ctx.S.photo=photo?'blob:p':null;h.ctx.openChat();await idle(h);await wait(20);
  const next=()=>h.ctx.CH.qs[h.ctx.CH.a.length];
  await h.ctx.answer(first);await idle(h);
  for(let i=0;i<14&&next();i++){const q=next(),t=q[2];
   const a=t==='wish'?(ans.wish||vm.runInContext('NOSKIP',h.ctx)):t==='ai'?(ans.ai||'שולחנות רגילים'):(ans[t]||q[1][0]);
   await h.ctx.answer(a);await idle(h)}
  assert.ok(!next()&&h.ctx.S.event,name+': the chat did not finish');
  const CH=h.ctx.CH,auto=plain(CH.auto),S=h.ctx.S,ev=plain(S.event);
  const path_=CH.qs.map((q,i)=>(auto[i]?'='+q[2]:q[2]));
  const x=S.pick.x||{},o=E.compute({guests:S.guests,event:Object.assign({},S.event,{layout:S.layout||'rows',style:S.style||S.event.style||''}),table:S.pick.table,chair:S.pick.chair,cloth:!!S.add.cloth,tableware:'ask',off:Object.keys(x).filter(k=>x[k]===false),want:Object.keys(x).filter(k=>x[k]===true)});
  const last=h.calls.filter(c=>c.u==='advise-next').pop();
  got[name]={path:path_.join(' '),said:Object.values(auto),
   event:Object.fromEntries(Object.entries(ev).filter(([k,v])=>k!=='answers'&&v!==''&&v!==null&&v!==undefined&&!(Array.isArray(v)&&!v.length))),
   style:S.style||'',pick:[S.pick.chair,S.pick.table].join('+'),
   server:last?last.by:'',
   ...(S.date?{date:S.date}:{}),...(CH.done?{replies:plain(CH.done)}:{}),
   engine:{type:o.event_type,unknown:o.assumptions.filter(a=>/לא ידוע/.test(a)).length,lines:o.lines.filter(l=>l.qty>0).map(l=>l.id+':'+l.qty).sort()}};
  assert.equal(got[name].engine.unknown,0,name+': the engine guessed: '+o.assumptions.join(' | '));
 }
 if(UPDATE||!fs.existsSync(FIX)){fs.writeFileSync(FIX,JSON.stringify(got,null,1)+'\n');console.log('wrote '+path.relative(R,FIX)+' ('+C.length+' customers)');return}
 const want=JSON.parse(fs.readFileSync(FIX,'utf8'));let bad=0;
 for(const k of Object.keys(want))if(!got[k]){console.error('missing customer: '+k);bad++}
 for(const [k,v] of Object.entries(got)){try{assert.deepStrictEqual(v,want[k])}catch(e){bad++;console.error('CHANGED: '+k+'\n  expected '+JSON.stringify(want[k])+'\n  got      '+JSON.stringify(v))}}
 if(bad){console.error('FAIL '+bad+' of '+C.length+' customers differ from tools/chat-regression.json (run with --update if the change is meant)');process.exit(1)}
 console.log('ok '+C.length+' customers match tools/chat-regression.json');
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
