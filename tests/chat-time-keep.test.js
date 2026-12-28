// The time of day said in the chat stays through every later change from the summary (UX on live release 9, 28.12):
// "12 ביוני, בערב", then the date to 20 July, guests 40 to 50, the place, a bar: "בערב" is still in the summary and the event.
// Also when the date step was answered "עוד לא יודעים" and the time came in the second step.
const assert=require('assert'),vm=require('vm'),{run,idle}=require('../tools/chat-harness.js');
(async()=>{let n=0;
 for(const [name,steps,word] of [['one answer',['חתונה','12 ביוני, בערב'],'בערב'],['date, then the time step',['חתונה','12 ביוני','ערב'],'בערב'],['"עוד לא יודעים", then the time step',['חתונה','עוד לא יודעים','ערב'],'בערב'],['noon',['חתונה','12 ביוני','צהריים'],'בצהריים'],['morning',['חתונה','עוד לא יודעים','בוקר'],'בבוקר']]){
  const c=run('?live=1&chat=script',()=>null);c.ctx.S.guests=40;c.ctx.openChat();await idle(c);const nx=()=>c.ctx.CH.qs[c.ctx.CH.a.length];
  for(const a of steps){await c.ctx.answer(a);await idle(c)}
  for(let k=0;k<10&&nx()&&nx()[2]!=='wish';k++){await c.ctx.answer(nx()[1][0]);await idle(c)}
  const want=word==='בצהריים'?'day':word==='בבוקר'?'morning':'evening';
  const sum=()=>vm.runInContext('sumRows(t=>t,t=>t)',c.ctx).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
  const check=what=>{assert.equal(nx()&&nx()[2],'wish',`${name}, ${what}: back at the summary`);assert.equal(vm.runInContext('eventProfile().time',c.ctx),want,`${name}, ${what}: the time of day stays`);assert.ok(sum().includes(word),`${name}, ${what}: "${word}" in the summary: ${sum()}`);n++};
  check('at first');
  const edit=async(k,a)=>{c.ctx.chatEdit(k);await idle(c);for(let j=0;j<6&&nx()&&nx()[2]!=='wish';j++){const q=nx();assert.ok(!String(q[0]).endsWith(vm.runInContext('TIME_Q',c.ctx)),`${name}, ${k}: the time is not asked again`);await c.ctx.answer(j?q[1][0]:a);await idle(c)}};
  await edit('when','20 ביולי');check('the date changed');assert.equal(vm.runInContext('chatDate()',c.ctx).slice(5),'07-20',`${name}: the new date`);
  await edit('guests','50');check('the guests changed');assert.equal(c.ctx.S.guests,50,`${name}: 50 guests`);
  await edit('place','בפנים');check('the place changed');
  await edit('food','הגשה לשולחנות');check('the food changed');
  if(!steps.includes('עוד לא יודעים')){await edit('when','עוד לא יודעים');check('the date became open')}
 }
 {const c=run('?live=1&chat=script',()=>null);c.ctx.S.guests=40;c.ctx.openChat();await idle(c);const nx=()=>c.ctx.CH.qs[c.ctx.CH.a.length];
  for(const a of ['חתונה','12 ביוני, בערב'])await c.ctx.answer(a),await idle(c);for(let k=0;k<10&&nx()&&nx()[2]!=='wish';k++){await c.ctx.answer(nx()[1][0]);await idle(c)}
  c.ctx.chatEdit('when');await idle(c);await c.ctx.answer('20 ביולי בבוקר');await idle(c);for(let k=0;k<6&&nx()&&nx()[2]!=='wish';k++){await c.ctx.answer(nx()[1][0]);await idle(c)}
  assert.equal(vm.runInContext('eventProfile().time',c.ctx),'morning','a new time said with the new date wins');n++
  await c.ctx.answer('צריך גם בר');await idle(c);assert.equal(c.ctx.S.event.time,'morning','a bar asked at the summary keeps the time');n++}
 console.log(`time kept: ${n} checks passed`)})().catch(e=>{console.error('FAIL '+e.message);process.exit(1)});
