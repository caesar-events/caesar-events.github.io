// The open date (Noam 28.12, spec #1024): "עוד לא יודעים" or a typed "לא יודע" at the date step leaves the date open.
// The chat then sets S.event.date_open and S.dateSoft (the rep reads "התאריך עוד פתוח"); a date or month said later clears it.
const assert=require('assert'),vm=require('vm'),{run,idle}=require('../tools/chat-harness.js');
(async()=>{let n=0;
 for(const [steps,open] of [[['יום הולדת','30','עוד לא יודעים','ערב'],true],[['יום הולדת','30','לא יודע','ערב'],true],[['יום הולדת','30','15 באוגוסט 2027','ערב'],false],[['יום הולדת','30','עוד לא יודעים','בעצם ביוני בערב'],false],[['יום הולדת בקיץ','30','ערב'],false]]){
  const c=run('?live=1&chat=script',()=>null);c.ctx.S.guests=30;c.ctx.openChat();await idle(c);const nx=()=>c.ctx.CH.qs[c.ctx.CH.a.length];
  for(const a of steps){await c.ctx.answer(a);await idle(c)}
  for(let k=0;k<10&&nx();k++){await c.ctx.answer(nx()[2]==='wish'?vm.runInContext('NOSKIP',c.ctx):nx()[1][0]);await idle(c)}
  assert.ok(c.ctx.S.event,steps.join(' / ')+': the chat finished');
  assert.equal(c.ctx.S.dateOpen,undefined,'one open mark only: S.event.date_open (code 28.12)');assert.equal(!!c.ctx.S.event.date_open,open,steps.join(' / ')+': S.event.date_open');
  if(open){assert.equal(c.ctx.S.dateSoft,true,'the date is marked approximate');assert.ok(!c.ctx.S.date,'and no date is set')}n++}
 {const c=run('?live=1&chat=ai&chatfn=advise-next',b=>b.size?{seated:0}:{$http:{fail:'timeout'}});c.ctx.S.guests=31;c.ctx.openChat();await idle(c);
  await c.ctx.answer('חתונה');await idle(c);await c.ctx.answer('עוד לא יודעים');await idle(c);const q=c.ctx.CH.qs[c.ctx.CH.a.length];
  assert.equal(q[0],'מתי ביום?','the AI chat takes "עוד לא יודעים" once too, and asks the time (e2e waits, 28.12): '+q[0]);n++}
 const html=require('fs').readFileSync(require('path').join(__dirname,'..','index.html'),'utf8');
 const ra=html.slice(html.indexOf('const EV_FRESH='),html.indexOf('function resetAll')+80); // resetAll clears through clearEvent's EV_FRESH (code 28.12 16:05)
 assert.ok(/[{,]event:null[,}]/.test(ra)&&/[{,]dateSoft:false[,}]/.test(ra),'a new event ("מהתחלה") starts with no open date: resetAll clears S.event and S.dateSoft');
 assert.ok(/[{,]dateOpen:false[,}]/.test(ra),'resetAll clears S.dateOpen too, which #1024 also reads (code 28.12)');
 assert.ok(!/'dateOpen'/.test(html),'no second open mark kept on reload: S.event.date_open is the one');n++;

 console.log(`date open: ${n} checks passed`)})().catch(e=>{console.error('FAIL '+e.message);process.exit(1)});
