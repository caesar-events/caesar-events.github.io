// Release 10 (coordinator 28.12): 20 whole chats from the first sentence to the list, played offline as different people
// (in a hurry, chatty, unsure, changing their minds, asking about prices or delivery), in the rules chat and the AI chat with a
// stand-in for the model. Writes each chat as the customer reads it and flags: a question about something already answered,
// an empty reply, the same reply twice in a row, a price with a number. No server, no model.
// Run: node tools/walk/walk-20.js [out.md]
const fs=require('fs'),vm=require('vm'),{run,idle,wait,plain,unesc}=require('../chat-harness.js');
const P=require('./walk-20.json');
const AIQ=b=>b.chat&&!b.finish&&b.turns.filter(t=>t.by==='ai').length<1?{ok:true,ask:'יש משהו מיוחד שחשוב לכם באירוע?',options:['לא, זה הכול']}:{ok:true,done:true,chair:'ch-nap',table:'tb-oval',layout:'rows',style:'לבן',wish:''};
const bubbles=h=>[...h.els.chat.innerHTML.matchAll(/<p class="cb( me)?[^"]*">([\s\S]*?)<\/p>/g)].map(m=>({me:!!m[1],t:unesc(m[2].replace(/<[^>]+>/g,'')).replace(/^(?:קיסר|Caesar|Цезарь|قيصر|את\/ה|You|Вы|أنت):\s*/,'').trim()}));
async function talk(p){const h=run(p.mode==='ai'?'?live=1&chat=ai&chatfn=advise-next':'?live=1&chat=script',p.mode==='ai'?AIQ:()=>null);
 h.ctx.CaesarEngine=h.ctx.CaesarEngine||{rules:{},compute:i=>({seated_guests:i.guests})};Object.assign(h.ctx.S,{lang:p.lang||'he',guests:30,guestsAsk:true});h.ctx.openChat();await idle(h);await wait(10);
 const said=[p.first],left=JSON.parse(JSON.stringify(p.ans||{})),flags=[];await h.ctx.answer(p.first);await idle(h);await wait(10);
 const VAL=vm.runInContext('VAL',h.ctx),gl=t=>vm.runInContext('glossed('+JSON.stringify(t)+')',h.ctx);
 for(let i=0;i<16;i++){const q=h.ctx.CH.qs[h.ctx.CH.a.length];if(!q)break;const k=q[2];
  if(VAL[k]&&!h.ctx.CH.auto[h.ctx.CH.a.length]&&!(k==='when'&&/^(?:[^?]*רשמתי\. )?ביום או בערב\?$/.test(q[0]))){ // a date or month said, then "ביום או בערב?" asks only the time
  const timeQ=k==='when'&&String(q[0]).endsWith(vm.runInContext('TIME_Q',h.ctx));const before=said.filter(t=>{try{return !!(timeQ?vm.runInContext('timeOf',h.ctx)(gl(t)):VAL[k](gl(t)))&&!(p.offtopic||[]).includes(t)}catch(e){return false}});if(before.length)flags.push(`asked "${q[0]}" (${k}) though they said "${before[0]}"`)}
  const l=left[k];let a=Array.isArray(l)?l.shift():l;if(Array.isArray(l)&&!l.length)delete left[k];
  if(a===undefined)a=k==='wish'?vm.runInContext('NOSKIP',h.ctx):k==='ai'?'לא, זה הכול':k==='guests'?'40':q[1][0];
  said.push(a);await h.ctx.answer(a);await idle(h);await wait(10)}
 const b=bubbles(h);b.forEach((x,i)=>{if(!x.me&&!x.t)flags.push('an empty reply');if(!x.me&&i&&!b[i-1].me&&b[i-1].t===x.t)flags.push('the same line twice: '+x.t);if(!x.me&&/₪|ש"ח|ש״ח|שקל|\$\d|\d+\s*(?:NIS|ILS|руб|شيكل)/.test(x.t))flags.push('a price: '+x.t)});
 if(!h.ctx.S.event)flags.push('the chat did not finish');
 const ev=h.ctx.S.event?plain(h.ctx.S.event):{};return {b,flags,ev:[ev.kind,h.ctx.S.guests,ev.season,ev.time,ev.setting,ev.food,ev.seating].filter(Boolean).join(' · '),note:h.ctx.S.note||''}}
(async()=>{const out=['# 20 chats, played offline ('+new Date().toISOString().slice(0,10)+')',''];let nf=0;
 for(const p of P){const r=await talk(p);nf+=r.flags.length;out.push(`## ${p.name} (${p.mode||'script'}, ${p.lang||'he'})`,'',...r.b.map(x=>(x.me?'> ':'')+x.t),'',`Event: ${r.ev}`,...(r.note?[`For the rep: ${r.note.replace(/\n/g,' / ')}`]:[]),...(r.flags.length?r.flags.map(f=>'- FLAG: '+f):['- no flags']),'')}
 out.splice(1,0,`${P.length} chats, ${nf} flags.`);const f=process.argv[2];if(f)fs.writeFileSync(f,out.join('\n'));console.log(out.filter(l=>/^## |FLAG|chats, /.test(l)).join('\n'))})().catch(e=>{console.error(e);process.exit(1)});
