// The "יש לי תאריך" button keeps one place in every language (UX walk 28.12: in Russian it seemed to sit under the season
// buttons after "Больше 100"). Its place goes by the kind alone: a day-booked event (wedding, bar or bat mitzvah, brit,
// henna) shows it above the season buttons, any other event below them (UX friction 13.12, item 3). Chips only, no model.
const assert=require('assert'),{run,idle}=require('../tools/chat-harness.js');
(async()=>{let n=0;const kinds=['חתונה','בר / בת מצווה','יום הולדת','אירוע חברה','ברית / בריתה','אירוח משפחתי'],first=['חתונה','בר / בת מצווה','ברית / בריתה'];
 for(const kind of kinds)for(const guests of ['40','יותר מ-100']){const seen={};
  for(const L of ['he','en','ru','ar']){const c=run('?live=1&chat=script',()=>null);c.els.chctl={innerHTML:'',classList:{add(){},remove(){},contains(){}}};c.els.chst={textContent:''};c.els.chdots={innerHTML:''};
   c.ctx.CaesarEngine={rules:{},compute:i=>({seated_guests:i.guests})};Object.assign(c.ctx.S,{lang:L,guests:30,guestsAsk:true});c.ctx.openChat();await idle(c);
   await c.ctx.answer(kind);await idle(c);let k=0;
   while(c.ctx.CH.qs[c.ctx.CH.a.length][2]!=='when'){assert.ok(k++<4,kind+' '+L+': reaches the date question');const q=c.ctx.CH.qs[c.ctx.CH.a.length];await c.ctx.answer(q[2]==='guests'?guests:q[1][0]);await idle(c)}
   const v=c.els.chctl.innerHTML,d=v.indexOf('dpick'),s=v.indexOf('chipb" data-v');assert.ok(d>=0&&s>=0,kind+' '+L+': both are drawn');seen[L]=d<s}
  assert.deepEqual(Object.values(seen),[0,1,2,3].map(()=>first.includes(kind)),kind+' / '+guests+': the same place in he, en, ru and ar: '+JSON.stringify(seen));n++}
 console.log(`date chip place: ${n} checks passed`)})().catch(e=>{console.error('FAIL '+e.message);process.exit(1)});
