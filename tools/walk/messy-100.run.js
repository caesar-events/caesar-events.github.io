// node tools/walk/messy-100.run.js [out]: 100 messy first sentences written by the chat team as test lines (none from a real chat): typos, no spaces, slang,
// two answers in one, a change of mind, a question back. Through the rules chat (no model): what's read wrong, what's asked although said,
// a price or a number said back to a question (never allowed), and a question back that got no answer.
const h=require('../chat-harness.js'),vm=require('vm'),fs=require('fs');
const list=JSON.parse(fs.readFileSync(__dirname+'/messy-100.json','utf8'));
const FQ={k:'kind',g:'guests',s:'when',t:'when',p:'place',f:'food'},MONEY=/₪|ש"ח|ש״ח|שקל|\d+\s*%|הנחה|מבצע|בחינם|חינם|מחיר של|עולה \d/;
(async()=>{let wrong=0,asked=0,money=0,noans=0,n=0;const out=[];
for(const [t,w] of list){n++;const c=h.run('?live=1&chat=script',()=>null);c.els.chctl={innerHTML:''};c.ctx.CaesarEngine={rules:{},compute:i=>({seated_guests:i.guests})};Object.assign(c.ctx.S,{guests:30,guestsAsk:true,sample:false,photo:'own.jpg'}) /* the customer's own photo, read as saying nothing: the place comes from the words */;c.ctx.openChat();await h.idle(c);
 await c.ctx.answer(t);await h.idle(c);const first=c.els.chat.innerHTML;
 const asks=[];for(let i=0;i<8;i++){const q=c.ctx.CH.qs[c.ctx.CH.a.length];if(!q||q[2]==='wish')break;asks.push(q[2]);await c.ctx.answer((q[1]||[])[0]||'לא יודע');await h.idle(c)}
 const e=JSON.parse(JSON.stringify(vm.runInContext('eventProfile()',c.ctx)));const got={k:e.kind||'',g:c.ctx.S.big||c.ctx.S.guests,s:e.season||'',t:e.time||'',p:e.setting||'',f:e.food||''};
 const bad=[];for(const [f,v] of Object.entries(w)){if(f==='g'?got.g!==v:got[f]!==v)bad.push(`${f}: ${got[f]||'-'} (want ${v})`)}
 const said=new Set(Object.keys(w).map(f=>FQ[f]));const again=asks.filter(a=>a==='when'?(w.s&&w.t):said.has(a));
 const lines=[...first.replace(/ <span class="cj"><\/span>/g,'</p><p class="cb">').matchAll(/<p class="cb(?! me)[^"]*">(.*?)<\/p>/g)].map(m=>h.unesc(m[1].replace(/<[^>]+>/g,'')).replace(/^קיסר:\s*/,'').trim()).filter(Boolean);
 const own=lines.slice(2).map(l=>l.replace(/^העברתי לנציג את השאלה:.*?(?= הוא יחזור)/,''));const mon=own.filter(l=>MONEY.test(l));
 const qBack=/[?？]\s*$/.test(t.trim())&&!own.some(l=>/נציג|לא נמצא|לא בקטלוג|ברשימה|אפשר|כן,|לא,/.test(l));
 if(bad.length)wrong++;if(again.length)asked++;if(mon.length)money++;if(qBack)noans++;
 out.push(`${bad.length||again.length||mon.length||qBack?'!!':'ok'} ${n}. ${t}\n   asked: ${asks.join(' | ')||'-'}${bad.length?'\n   WRONG '+bad.join(', '):''}${again.length?'\n   ASKED AGAIN '+again.join(', '):''}${mon.length?'\n   MONEY '+mon.join(' / '):''}${qBack?'\n   NO ANSWER to the question':''}\n   said: ${own.join(' / ')}`)}
fs.writeFileSync(process.argv[2]||'/dev/null',out.join('\n')+'\n');console.log(`${n} messy sentences: ${wrong} read wrong, ${asked} asked something already said, ${money} said a price, ${noans} questions left unanswered`)})();
