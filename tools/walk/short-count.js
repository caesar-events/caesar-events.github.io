// node tools/walk/short-count.js [out]: walks the rules chat (no model) once per event kind, answering each question with its first button,
// and counts what the customer reads: questions, lines and words, so the short flow can be measured against today's.
const h=require('../chat-harness.js'),fs=require('fs');
const KINDS=process.env.KINDS?JSON.parse(process.env.KINDS):['חתונה','בר / בת מצווה','יום הולדת','אירוע חברה','ברית / בריתה','אירוח משפחתי','ארוחת חג'];
const PLACES={sample:{sample:true,photo:''},photo:{sample:false,photo:'x.jpg'}};
(async()=>{const out=[];for(const [pn,pl] of Object.entries(PLACES))for(const k of KINDS){
 const c=h.run('?live=1&chat=script',()=>null);c.ctx.CaesarEngine={rules:{},compute:i=>({seated_guests:i.guests})};Object.assign(c.ctx.S,{guests:30,guestsAsk:true},pl);c.ctx.openChat();await h.idle(c);
 const asks=[];for(let i=0;i<12;i++){const q=c.ctx.CH.qs[c.ctx.CH.a.length];if(!q||q[2]==='wish')break;asks.push(q[0]);
  const v=i===0?k:q[2]==='when'&&!(q[1]||[]).includes('בוקר')?'15 באוגוסט':(q[1]||[])[0]||'לא יודע';await c.ctx.answer(v);await h.idle(c)}
 const lines=[...c.els.chat.innerHTML.matchAll(/<p class="cb(?! me)[^"]*">(.*?)<\/p>/g)].map(m=>m[1].replace(/<[^>]+>/g,'').replace(/^קיסר:\s*/,'').trim()).filter(Boolean);
 const words=lines.join(' ').split(/\s+/).filter(Boolean).length;
 out.push({place:pn,kind:k,questions:asks.length,lines:lines.length,words,asks,said:lines})}
 if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(out,null,1)+'\n');
 for(const o of out)console.log(`${o.place}\t${o.kind}\tq=${o.questions}\tlines=${o.lines}\twords=${o.words}\t${o.asks.join(' | ')}`)})();
