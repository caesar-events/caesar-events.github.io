// node tools/walk/first-100.run.js — 100 ordinary first sentences, written by the chat team as test lines (none from a real chat), through the rules chat (no model): what's read wrong, what's asked although said, odd replies.
const h=require('../chat-harness.js'),vm=require('vm'),fs=require('fs');
const list=JSON.parse(fs.readFileSync(__dirname+'/first-100.json','utf8'));
const FQ={k:'kind',g:'guests',s:'when',t:'when',p:'place',f:'food'};
(async()=>{let wrong=0,asked=0,n=0;const out=[];
for(const [t,w] of list){n++;const c=h.run('?live=1&chat=script',()=>null);c.ctx.CaesarEngine={rules:{},compute:i=>({seated_guests:i.guests})};c.ctx.S.guests=30;c.ctx.S.guestsAsk=true;c.ctx.openChat();await h.idle(c);
 await c.ctx.answer(t);await h.idle(c);
 const asks=[];for(let i=0;i<8;i++){const q=c.ctx.CH.qs[c.ctx.CH.a.length];if(!q||q[2]==='wish')break;asks.push(q[2]+(q[2]==='when'?':'+q[0]:''));await c.ctx.answer('לא יודע');await h.idle(c)}
 const e=JSON.parse(JSON.stringify(vm.runInContext('eventProfile()',c.ctx)));const got={k:e.kind||'',g:c.ctx.S.guests,s:e.season||'',t:e.time||'',p:e.setting||'',f:e.food||''};
 const bad=[];for(const [f,v] of Object.entries(w)){if(f==='g'?got.g!==v:got[f]!==v)bad.push(`${f}: ${got[f]||'-'} (want ${v})`)}
 const re=[];for(const f of Object.keys(w)){const q=FQ[f];if(f==='s'&&w.t&&!w.s)continue;if(f==='t'&&w.s&&!w.t)continue;}
 // asked although said: a question asked about a field the sentence gave
 const said=new Set(Object.keys(w).map(f=>FQ[f]));const again=asks.filter(a=>{const k=a.split(':')[0];if(k==='when')return w.s&&w.t;return said.has(k)});
 const bubbles=[...c.els.chat.innerHTML.matchAll(/<p class="cb(?! me)[^"]*">(.*?)<\/p>/g)].map(m=>m[1].replace(/<[^>]+>/g,'').replace(/^קיסר:\s*/,''));
 if(bad.length)wrong++;if(again.length)asked++;
 out.push(`${bad.length||again.length?'!!':'ok'} ${n}. ${t}\n   asked: ${asks.join(' | ')||'-'}${bad.length?'\n   WRONG '+bad.join(', '):''}${again.length?'\n   ASKED AGAIN '+again.join(', '):''}\n   said: ${bubbles.slice(2).join(' / ')}`)}
fs.writeFileSync(process.argv[2]||'/dev/null',out.join('\n'));console.log(`${n} sentences: ${wrong} read wrong, ${asked} asked something already said`)})();
