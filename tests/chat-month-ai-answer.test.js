// A month written in Russian or Arabic as the answer to the model's own question (an 'ai' question, kept unglossed for the
// model) is read too: the order screen's month and the date hint come from monthOfEvent over the answers (spec 28.12, #1004).
// Chips for the fixed questions, a stand-in for the model, no server.
const assert=require('assert'),vm=require('vm'),{run,idle,wait}=require('../tools/chat-harness.js');
(async()=>{let n=0;
 for(const [L,first,said,mo] of [['ru','день рождения на 40 человек','в декабре',12],['ru','день рождения на 40 человек','в конце января',1],['ar','عيد ميلاد ل40 شخص','بكانون الاول',12],['ar','عيد ميلاد ل40 شخص','في يناير',1],['en','a birthday for 40','in December',12],['he','יום הולדת ל-40','בדצמבר',12]]){
  const sent=[];const stub=b=>{if(b.turns)sent.push(...b.turns);return b.chat&&!b.finish&&b.turns.filter(t=>t.by==='ai').length<1?{ok:true,ask:'באיזה חודש בדיוק?',options:['לא יודעים']}:{ok:true,done:true,chair:'ch-nap',table:'tb-oval',layout:'rows',style:'לבן',wish:''}};
  const c=run('?live=1&chat=ai&chatfn=advise-next',stub);Object.assign(c.ctx.S,{lang:L,guests:40});c.ctx.openChat();await idle(c);await wait(20);
  await c.ctx.answer(first);await idle(c);await wait(20);let k=0,q;
  while((q=c.ctx.CH.qs[c.ctx.CH.a.length])&&k++<10){await c.ctx.answer(q[2]==='ai'?said:q[2]==='when'?'חורף, בערב':q[1][0]);await idle(c);await wait(20)}
  assert.ok(c.ctx.CH.qs.some(x=>x[2]==='ai'),L+': the model asked its own question');
  assert.equal(vm.runInContext("monthOfEvent(CH.a,'winter')",c.ctx),mo,L+' "'+said+'": the month is read');
  assert.ok(c.ctx.CH.a.includes(said),L+': the answer to the model is kept as typed: '+JSON.stringify(c.ctx.CH.a));n++}
 console.log(`month in an answer to the model: ${n} checks passed`)})().catch(e=>{console.error('FAIL '+e.message);process.exit(1)});
