// One failed AI turn is not the end of the smart chat (Noam's phone test, 26.12: the phone's network dropped for about 90 seconds
// right after the sign-up code, perhaps while he was back from Mail, and the whole chat ran on the fixed questions).
// Now the open fixed question takes the failed turn's place with no line about it, the AI is asked again with the next answer,
// a turn that failed while the page was hidden is asked again once the page is back, and a seat estimate that failed is asked
// again. The customer never sees a question twice, and no "the assistant isn't answering" line when the AI comes back.
// A stub stands in for the server (tools/chat-harness.js): no server and no model is called.
const assert=require('assert'),vm=require('vm');
const {run,idle,plain,unesc}=require('../tools/chat-harness.js');
const FIXED=['יום הולדת לבן שלי','בקיץ, בערב','בחוץ, בגינה','מזנון'];
const FELL=/העוזר החכם לא עונה|החיבור לאינטרנט נפל/;
const DONE={done:true,chair:'ch-byron',table:'tb-oak',extras:[],cloth:false,layout:'rows',style:'',wish:'',profile:{},reason:'r'};
const lines=h=>[...h.els.chat.innerHTML.matchAll(/<p class="cb(?: wr[^"]*)?">(.*?)<\/p>/g)].map(m=>m[1].replace(/<[^>]+>/g,'').replace(/^קיסר:\s*/,'')).map(unesc);
const asked=h=>h.ctx.CH.qs.slice(0,h.ctx.CH.a.length+1).map(q=>q[0]);
// fails: which chat turns fail (1 = the first AI turn), with what; then the model asks one question and finishes
function stubOf(fails,size){let t=0,s=0;return b=>{
  if(b.size){s++;return size&&size(s)}
  if(!b.chat)return{chair:'ch-nap',table:'tb-round',extras:[],cloth:true,reason:'fb',profile:{}};
  t++;if(fails[t])return fails[t];
  return b.finish||b.turns.some(x=>x.by==='ai')?DONE:{ok:true,ask:'כמה מהאורחים ילדים?',options:['רובם','מעט']}}}
async function start(h){h.ctx.S.guests=40;h.ctx.openChat();await idle(h);for(const a of FIXED){await h.ctx.answer(a);await idle(h)}}
const done=h=>h.calls.filter(c=>c.track==='chat_done').map(c=>plain(c.p))[0];
async function end(h){await h.ctx.answer(vm.runInContext('NOSKIP',h.ctx));await idle(h)}
(async()=>{
  let n=0;
  // a failed first turn, then a good one: the seating question meanwhile, then the AI's own question, with no word about the drop
  for(const [why,fail] of [['down',{$http:{status:500}}],['down',{$http:{fail:'network'}}],['slow',{$http:{fail:'timeout'}}],['cut',{$http:{cut:true}}]]){
    const name='one '+why+' turn',h=run('?live=1&chat=ai&chatfn=advise-next',stubOf({1:fail}));await start(h);
    assert.equal(h.ctx.CH.ai,true,name+': the AI is still on');
    assert.equal(h.ctx.CH.qs[h.ctx.CH.a.length][2],'seating',name+': the open fixed question meanwhile');
    await h.ctx.answer('כולם יושבים');await idle(h);
    assert.equal(h.ctx.CH.qs[h.ctx.CH.a.length][0],'כמה מהאורחים ילדים?',name+': the AI is back with its own question');
    await h.ctx.answer('מעט');await idle(h);
    assert.equal(h.ctx.CH.qs[h.ctx.CH.a.length][2],'wish',name+': the last question');await end(h);
    const q=asked(h);assert.equal(new Set(q).size,q.length,name+': a question asked twice:\n'+q.join('\n'));
    assert.ok(!lines(h).some(l=>FELL.test(l)),name+': a line about the AI:\n'+lines(h).join('\n'));
    assert.ok(!('fallback' in plain(h.ctx.S.event)),name+': the rep card is not told of a fall-back');
    assert.deepEqual(done(h)&&[done(h).fell,done(h).miss,done(h).missed],['',1,why],name+': chat_done says the AI missed a turn, and why');
    assert.equal(plain(h.ctx.S.event).seating,'full',name+': the seating answer is kept');
    n++}
  // two failed turns: with no fixed question left, the AI is asked once more after a short pause, and it comes back
  {const h=run('?live=1&chat=ai&chatfn=advise-next',stubOf({1:{$http:{status:500}},2:{$http:{status:502}}}));await start(h);
   await h.ctx.answer('כולם יושבים');await idle(h);
   assert.equal(h.ctx.CH.qs[h.ctx.CH.a.length][0],'כמה מהאורחים ילדים?','two failures: the AI is back');
   assert.ok(!lines(h).some(l=>FELL.test(l)),'two failures: no line about the AI');
   await h.ctx.answer('מעט');await idle(h);await end(h);assert.equal(done(h).miss,2,'two failures counted');n++}
  // three failed turns in a row: the fixed questions take over for good, with the calm line once
  {const f={$http:{status:500}},h=run('?live=1&chat=ai&chatfn=advise-next',stubOf({1:f,2:f,3:f,4:f}));await start(h);
   await h.ctx.answer('כולם יושבים');await idle(h);
   assert.equal(h.ctx.CH.ai,false,'three failures: the AI is off');assert.equal(h.ctx.CH.fell,'down');
   assert.equal(lines(h).filter(l=>FELL.test(l)).length,1,'three failures: the calm line once');
   assert.equal(h.ctx.CH.qs[h.ctx.CH.a.length][2],'wish','three failures: the last question');
   const calls=h.calls.filter(c=>c.u&&c.by).length;await end(h);
   assert.equal(h.calls.filter(c=>c.u&&c.by).length,calls,'three failures: the AI is not asked again');
   assert.deepEqual([done(h).fell,done(h).miss],['down',3],'three failures: chat_done');n++}
  // served food skips the seating question, so nothing fixed is left: one more try after a pause, and the AI is back
  {const h=run('?live=1&chat=ai&chatfn=advise-next',stubOf({1:{$http:{status:500}}}));h.ctx.S.guests=40;h.ctx.openChat();await idle(h);
   for(const a of FIXED.slice(0,3).concat('ארוחה מוגשת')){await h.ctx.answer(a);await idle(h)}
   assert.equal(h.ctx.CH.qs[h.ctx.CH.a.length][0],'כמה מהאורחים ילדים?','served food: the AI is back at once');
   assert.ok(!asked(h).some(q=>/יושבים|ישיבה/.test(q)&&!/ילדים/.test(q)),'served food: no seating question');n++}
  // the day's limit ends it at once, as before
  {const h=run('?live=1&chat=ai&chatfn=advise-next',stubOf({1:{$http:{status:429}}}));await start(h);
   assert.equal(h.ctx.CH.ai,false);assert.equal(h.ctx.CH.fell,'cap');n++}
  // an app switch: the turn fails while the page is hidden, and is asked again once the page is back, with no fixed question between
  {const doc={visibilityState:'visible',l:null,addEventListener(t,f){if(t==='visibilitychange')this.l=f}};
   const flip=v=>{doc.visibilityState=v;doc.l&&doc.l()};
   const st=stubOf({});let t=0;
   const h=run('?live=1&chat=ai&chatfn=advise-next',b=>{if(b.chat&&!b.finish&&++t===1){flip('hidden');setTimeout(()=>flip('visible'),40);return{$http:{fail:'network'}}}return st(b)},{document:doc});
   await start(h);await idle(h);
   assert.equal(h.ctx.CH.qs[h.ctx.CH.a.length][0],'כמה מהאורחים ילדים?','app switch: the AI is asked again once the page is back');
   assert.ok(!h.ctx.CH.qs.some(q=>q[2]==='seating'),'app switch: no fixed question between');
   assert.ok(!lines(h).some(l=>FELL.test(l)),'app switch: no line about the AI');n++}
  // the seat estimate failed: it is asked again with the next answer, and used when it comes (the place question answers itself)
  {const h=run('?live=1&chat=ai&chatfn=advise-next',stubOf({},s=>s===1?{$http:{fail:'network'}}:{ok:true,seated:80,setting:'outdoor'}));h.ctx.S.photo='blob:p';h.ctx.S.guests=40;h.ctx.openChat();await idle(h);
   assert.equal(h.ctx.CH.capMiss,'blob:p','the failed estimate is remembered');
   await h.ctx.answer(FIXED[0]);await idle(h);await h.ctx.answer(FIXED[1]);await idle(h);
   assert.equal(h.ctx.S.capG,80,'the estimate asked again came back');
   assert.equal(h.calls.filter(c=>c.u==='advise-next'&&!c.by&&!c.finish).length>=2,true);
   assert.equal(h.ctx.CH.qs[h.ctx.CH.a.length][2],'food','the place question answered itself from the late estimate');n++}
  // an answer with no seats, or a 4xx, is final: no paid try again (code 26.12)
  for(const [nm,ans] of [['no seats',()=>({ok:true,seated:0})],['401',()=>({$http:{status:401}})],['429',()=>({$http:{status:429}})]]){
   const h=run('?live=1&chat=ai&chatfn=advise-next',stubOf({},ans));h.ctx.S.photo='blob:p';h.ctx.S.guests=40;h.ctx.openChat();await idle(h);
   for(const a of FIXED){await h.ctx.answer(a);await idle(h)}
   assert.ok(!h.ctx.CH.capMiss,nm+': not asked again');n++}
  // the server fails every time (5xx): asked twice more at most, then left alone
  {const h=run('?live=1&chat=ai&chatfn=advise-next',stubOf({},()=>null));h.ctx.S.photo='blob:p';h.ctx.S.guests=40;h.ctx.openChat();await idle(h);
   for(const a of FIXED){await h.ctx.answer(a);await idle(h)}await h.ctx.answer('מעט');await idle(h);
   assert.ok(!h.ctx.CH.capMiss,'no more tries');n++}
  console.log(`${n} chat AI retry conversations passed`);
})().catch(e=>{console.error(e.message||e);process.exit(1)});
