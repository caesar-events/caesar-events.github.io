// The guests question shows only its buttons; "מספר אחר" opens the − / + picker from the count chosen so far
// (coordinator 28.12: the picker showed 30 after 60 was pressed). A date line changed from the summary opens with the earlier date.
const assert=require('assert'),vm=require('vm'),{run,idle}=require('../tools/chat-harness.js');
(async()=>{let n=0;
 const shown=c=>(c.els.chctl.innerHTML.match(/<output id="cgn"[^>]*>(\d+)/)||[])[1];
 {const c=run('?live=1&chat=script',()=>null);c.els.chctl={innerHTML:''};c.ctx.S.guests=30;c.ctx.S.guestsAsk=true;c.ctx.openChat();await idle(c);const nx=()=>c.ctx.CH.qs[c.ctx.CH.a.length];
  await c.ctx.answer('חתונה');await idle(c);assert.equal(nx()[2],'guests');assert.ok(nx()[1].includes('מספר אחר'),'"מספר אחר" is one of the buttons');assert.equal(shown(c),undefined,'no picker until it is asked for');n++;
  await c.ctx.answer('מספר אחר');await idle(c);assert.equal(nx()[2],'guests','"מספר אחר" is no answer');assert.equal(shown(c),'30','the picker opens from the count so far');assert.ok(!c.els.chat.innerHTML.includes('>אתם: מספר אחר'),'and is not shown as their answer');n++;
  c.ctx.chatGStep(10);c.ctx.chatGStep(10);await c.ctx.answer(String(c.ctx.CH.gv));await idle(c);assert.equal(c.ctx.S.guests,50,'the picked 50 is the answer');n++;
  for(let k=0;k<8&&nx()&&nx()[2]!=='wish';k++){await c.ctx.answer(nx()[1][0]);await idle(c)}
  c.ctx.chatEdit('guests');await idle(c);assert.equal(shown(c),undefined,'asked again: the buttons only');await c.ctx.answer('60');await idle(c);for(let k=0;k<8&&nx()&&nx()[2]!=='wish';k++){await c.ctx.answer(nx()[1][0]);await idle(c)}
  c.ctx.chatEdit('guests');await idle(c);await c.ctx.answer('מספר אחר');await idle(c);assert.equal(shown(c),'60','60 pressed: the picker opens at 60, not 30');n++;
  await c.ctx.answer('80');await idle(c);assert.equal(c.ctx.S.guests,80,'a button still answers with the picker open');assert.ok(!c.ctx.CH.gOpen,'and closes it');n++}
 {const c=run('?live=1&chat=script',()=>null);c.els.chctl={innerHTML:''};c.ctx.S.guests=30;c.ctx.openChat();await idle(c);const nx=()=>c.ctx.CH.qs[c.ctx.CH.a.length];const val=()=>((c.els.chctl.innerHTML.match(/<input id="cdt"[^>]*>/)||[''])[0].match(/value="([^"]*)"/)||[])[1];
  await c.ctx.answer('חתונה');await idle(c);assert.equal(val(),undefined,'the first time the date field is empty');n++;
  await c.ctx.answer('12 ביוני 2027');await idle(c);for(let k=0;k<8&&nx()&&nx()[2]!=='wish';k++){await c.ctx.answer(nx()[1][0]);await idle(c)}
  c.ctx.chatEdit('when');await idle(c);assert.equal(val(),'2027-06-12','changing the date opens with the earlier one');n++;
  await c.ctx.answer('20 ביולי 2027');await idle(c);for(let k=0;k<8&&nx()&&nx()[2]!=='wish';k++){await c.ctx.answer(nx()[1][0]);await idle(c)}
  c.ctx.chatEdit('when');await idle(c);assert.equal(val(),'2027-07-20','and again with the newest');n++
  c.ctx.CH.prevDate='2027-07-20" onfocus="x';assert.ok(!vm.runInContext('datePick()',c.ctx).includes('value='),'only an ISO date goes into the field (code 28.12)');c.ctx.CH.prevDate='2027-07-20';assert.ok(vm.runInContext('datePick()',c.ctx).includes('value="2027-07-20"'));n++}
 {const c=run('?live=1&chat=script',()=>null);assert.deepEqual(vm.runInContext("['en','ru','ar'].map(L=>tr('מספר אחר',L))",c.ctx),['Another number','Другое число','عدد آخر']);n++}
 console.log(`guest picker and date edit: ${n} checks passed`)})().catch(e=>{console.error('FAIL '+e.message);process.exit(1)});
