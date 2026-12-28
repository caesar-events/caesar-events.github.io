// Two counts the chat misread (the 20-chat walk, 28.12): "חינה ל-70" after a kind booked by guests is 70 guests (the AI chat
// kept the screen's 30 and never asked), and "ужин на 20 декабря" or "for 20 aug" is a date, never 20 guests.
// A birthday's "ל-40" stays an age, "בר מצווה ל-13" too, and "חתונה ל-20 בספטמבר" is a date. No server, no model.
const assert=require('assert'),vm=require('vm'),{run,idle,wait}=require('../tools/chat-harness.js');
(async()=>{let n=0;const h0=run('?live=1&chat=script',()=>null),g=t=>vm.runInContext('guestsIn('+JSON.stringify(t)+')',h0.ctx);
 for(const [t,want] of [['חינה ל-70 בחוץ בקיץ בערב',70],['חתונה ל-80 בחוץ',80],['חתונה ל80',80],['בת מצווה ל-60 בחצר',60],['אירוסין של 90',90],['wedding for 120',120],['свадьба на 90',90],['عرس ل80',80],['خطوبة ل50 شخص',50],
   ['יום הולדת ל-40',0],['בר מצווה ל-13',0],['חתונה ל-50 שנה',0],['חתונה ל-20 בספטמבר',0],['חתונה ב-12 באוגוסט',0],
   ['ужин на 20 декабря',0],['свадьба на 20 августа',0],['wedding for 20 aug',0],['dinner for 20 august',0],['عرس ل20 آب',0],['عشاء ل 20 يونيو',0],
   ['dinner for 25',25],['ужин на 35',35],['شواء ل 35',35],['מסיבה ל-30 איש',30]]){assert.equal(g(t),want,'"'+t+'"');n++}
 {const c=run('?live=1&chat=script',()=>null);c.ctx.S.guests=30;c.ctx.openChat();await idle(c);await c.ctx.answer('חינה ל-70 בחוץ בקיץ בערב');await idle(c);
  assert.equal(c.ctx.S.guests,70,'the rules chat takes 70');assert.notEqual(c.ctx.CH.qs[c.ctx.CH.a.length][2],'guests','and does not ask the count');n++}
 {const c=run('?live=1&chat=ai&chatfn=advise-next',b=>({ok:true,done:true,chair:'ch-nap',table:'tb-oval',layout:'rows',style:'לבן',wish:''}));c.ctx.S.guests=30;c.ctx.openChat();await idle(c);await wait(10);
  await c.ctx.answer('חתונה ל-80 בחוץ');await idle(c);assert.equal(c.ctx.S.guests,80,'the AI chat takes 80, not the screen\'s 30');n++}
 {const c=run('?live=1&chat=script',()=>null);c.ctx.S.guests=30;c.ctx.S.lang='ru';c.ctx.openChat();await idle(c);await c.ctx.answer('семейный ужин на 20 декабря');await idle(c);
  assert.notEqual(c.ctx.S.guests,20,'a date is not 20 guests');n++}
 console.log(`guest counts: ${n} checks passed`)})().catch(e=>{console.error('FAIL '+e.message);process.exit(1)});
