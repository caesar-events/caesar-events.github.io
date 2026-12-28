// The three readings that invented a fact on the real model (27.12 night, chat/read-25 and read-30 runs), played offline with that
// same saved answer: what the customer sees, what the event holds, and which question is asked instead. No model call, no cost.
// Run: node tools/walk/read-evidence.js [out.md]
const fs=require('fs'),vm=require('vm'),{run,idle,unesc}=require('../chat-harness.js');
const CASES=[
 {text:'אה כן אז זה יהיה ככה בגינה אולי שבעים איש נגיד אוכל שכל אחד לוקח',saved:{kind:'family',food:'buffet',setting:'outdoor'},guests:70,invented:['kind','family']},
 {text:'אירוע חברה על הדשא באביב, בערך 120 עובדים',saved:{kind:'company',time:'evening',season:'mid',setting:'outdoor'},guests:120,invented:['time','evening']},
 {text:"We're doing a bat mitzvah in a hall, with a served dinner",saved:{kind:'mitzvah',setting:'indoor',food:'served',seating:'full'},guests:0,invented:['seating','full']}];
(async()=>{const out=['# The three invented readings, played offline with their saved answers ('+new Date().toISOString().slice(0,10)+')',''];let ok=0;
 for(const c of CASES){const read=[];const h=run('?live=1&chat=script',b=>b.read?(read.push(b.text),{ok:true,profile:Object.assign({kind:'',season:'',time:'',setting:'',food:'',seating:''},c.saved),guests:c.guests}):null);
  h.els.chctl={innerHTML:''};h.ctx.S.guests=40;h.ctx.openChat();await idle(h);await h.ctx.answer(c.text);await idle(h);
  const g0=String(h.ctx.CH.a[0]||''),gl=(g0.match(/⟨([^⟩]*)⟩/)||[])[1]||'',words={kind:vm.runInContext('M_KIND',h.ctx),time:vm.runInContext('M_TIME',h.ctx),seating:vm.runInContext('M_SEAT',h.ctx)},inGloss=w=>!!w&&gl.includes(w);
  const first=h.ctx.CH.qs[h.ctx.CH.a.length];for(let k=0;k<10;k++){const x=h.ctx.CH.qs[h.ctx.CH.a.length];if(!x||x[2]==='wish')break;if(vm.runInContext('dateStep(CH.qs[CH.a.length])',h.ctx)){await h.ctx.answer('עוד לא יודעים');await idle(h);continue}await h.ctx.answer(x[1][0]);await idle(h)}
  const said=[...h.els.chat.innerHTML.matchAll(/<p class="cb( me)?[^"]*">([\s\S]*?)<\/p>/g)].map(m=>(m[1]?'> ':'')+unesc(m[2].replace(/<[^>]+>/g,''))),q=first,e=vm.runInContext('eventProfile()',h.ctx);
  const [f,v]=c.invented,kept=inGloss(words[f]&&words[f][v]),fromRule=!kept&&e[f]===v;
  if(!kept)ok++;
  out.push(`## "${c.text}"`,`- the model's saved answer: ${JSON.stringify(c.saved)}${c.guests?`, ${c.guests} guests`:''}; it invented ${f}=${v}`,`- read sent once: ${read.length===1?'yes':'NO ('+read.length+')'}`,
   `- what the model read into their words: ${gl||'(nothing)'}`,`- the invented ${f}: ${kept?'KEPT from the model (fails)':'dropped from the model\'s reading'}${fromRule?`; the event still has ${f}=${v}, from the chat's own rule on their answers, not from the model`:''}`,`- the other fields kept: ${Object.entries(c.saved).filter(([k])=>k!==f).map(([k,x])=>`${k}=${x}: ${e[k]===x?'yes':'no ('+(e[k]||'-')+')'}`).join(', ')}`,
   `- what the chat asks next: ${q?q[0]:'(nothing)'}`,`- at the summary (first ready answer at each question): ${JSON.stringify({kind:e.kind,guests:e.guests,season:e.season,time:e.time,setting:e.setting,food:e.food,seating:e.seating})}`,`- the chat:`,...said.map(l=>'    '+l),'');}
 out.push(`${ok} of ${CASES.length}: the invented fact is dropped.`);const t=out.join('\n');if(process.argv[2])fs.writeFileSync(process.argv[2],t+'\n');console.log(t);if(ok<CASES.length)process.exit(1)})();
