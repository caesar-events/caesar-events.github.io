// The 23 open answers written by the chat team for the #971 read check (read-30.json; none from a real chat), played through the rules alone.
const h=require('../chat-harness.js'),vm=require('vm'),fs=require('fs');
const list=JSON.parse(fs.readFileSync(__dirname+'/read-30.json','utf8')).filter(c=>c.q==='kind');
const FQ={kind:'kind',guests:'guests',season:'when',time:'when',setting:'place',food:'food',seating:'seating'};
(async()=>{let wrong=0,again=0;const out=[];for(const c of list){const x=h.run('?live=1&chat=script',()=>null);x.ctx.S.guests=30;x.ctx.S.guestsAsk=true;x.ctx.openChat();await h.idle(x);await x.ctx.answer(c.text);await h.idle(x);
 const asks=[];for(let i=0;i<9;i++){const q=x.ctx.CH.qs[x.ctx.CH.a.length];if(!q||q[2]==='wish')break;asks.push(q[2]+':'+q[0]);await x.ctx.answer(vm.runInContext('dateStep(CH.qs[CH.a.length])',x.ctx)?'עוד לא יודעים':'לא יודע');await h.idle(x)}
 const e=JSON.parse(JSON.stringify(vm.runInContext('eventProfile()',x.ctx)));const bad=[];for(const [f,v] of Object.entries(c.want)){if(v===null)continue;const g=f==='guests'?Math.min(x.ctx.S.big||x.ctx.S.guests,999):e[f];if(f==='guests'?(x.ctx.S.big?v<=100:g!==v):g!==v)bad.push(`${f}: ${g||'-'} (want ${v})`)}
 const ag=asks.filter(a=>{const k=a.split(':')[0];if(k==='when'){const tq=a.endsWith(vm.runInContext('TIME_Q',x.ctx));return tq?!!c.want.time:!!(c.want.season)}return Object.keys(c.want).some(f=>FQ[f]===k&&c.want[f]!=null)});
 if(bad.length)wrong++;if(ag.length)again++;out.push(`${bad.length||ag.length?'!!':'ok'} ${c.text}${bad.length?'\n   WRONG '+bad.join(', '):''}${ag.length?'\n   ASKED AGAIN '+ag.join(' | '):''}`)}
 console.log(out.join('\n'));console.log(`${list.length} open answers: ${wrong} misread, ${again} asked again`)})();
