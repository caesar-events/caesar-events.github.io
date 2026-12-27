// What the customer sees when the smart chat (advise) can't answer (fallback, 13.12): too slow (no answer in 8 seconds),
// down (an error), at the day's limit (429, the cap of 1,500 a day), the phone offline, or an answer cut off halfway.
// In each case the chat goes on with the fixed script questions, keeps every answer, says one calm line in the customer's
// language, and S.event.fallback tells the rep card that the chat fell back. A stub stands in for the server
// (tools/chat-harness.js): no server and no model is called.
const assert=require('assert'),vm=require('vm');
const {run,idle,plain,unesc}=require('../tools/chat-harness.js');
const FIXED={he:['יום הולדת לבן שלי','בקיץ, בערב','בחוץ, בגינה','מזנון'],en:['birthday party for my son','in the summer, in the evening','outside in the garden','a buffet'],
 ru:['день рождения сына','летом, вечером','на улице, в саду','фуршет'],ar:['حفلة عيد ميلاد لابني','في الصيف، في المساء','في الخارج، في الحديقة','بوفيه']};
const SEAT={he:'כולם יושבים',en:'everyone sits at tables',ru:'все сидят за столами',ar:'الجميع يجلسون إلى الطاولات'};
const LINE={he:/העוזר החכם לא עונה כרגע/,en:/smart assistant isn't answering/,ru:/Умный помощник сейчас не отвечает/,ar:/المساعد الذكي لا يجيب/};
const OFF={he:/החיבור לאינטרנט נפל/,en:/internet connection dropped/,ru:/пропало подключение/,ar:/الاتصال بالإنترنت انقطع/};
const PICK={chair:'ch-nap',table:'tb-round',extras:[],cloth:true,reason:'fb',profile:{}};
const lines=h=>[...h.els.chat.innerHTML.matchAll(/<p class="cb(?: wr[^"]*)?">(.*?)<\/p>/g)].map(m=>m[1].replace(/<[^>]+>/g,'').replace(/^קיסר:\s*/,'')).map(unesc);
// fail: what the server does on the AI turn that fails; at: which AI turn fails (1 = the first, 2 = after one AI question)
const CASES=[['slow',{$http:{fail:'timeout'}}],['down',{$http:{status:500}}],['down',null],['cap',{$http:{status:429}}],['offline',{$http:{fail:'offline'}}],['cut',{$http:{cut:true}}],['cut',{ok:true,ask:'  ',options:[]}],['cut',{foo:1}]];
(async()=>{
  let n=0;
  for(const [why,fail] of CASES)for(const L of ['he','en','ru','ar'])for(const at of [1,2]){
    const name=`${why} ${JSON.stringify(fail)} ${L} at AI turn ${at}`;
    let turns=0;
    const h=run('?live=1&chat=ai&chatfn=advise-next',b=>{if(b.chat){turns++;return turns<at?{ok:true,ask:'שאלה של העוזר',options:['שולחנות רגילים','שולחן ארוך אחד']}:fail}return PICK});
    h.ctx.S.guests=40;h.ctx.openChat();await idle(h);
    for(const a of FIXED[L]){await h.ctx.answer(a);await idle(h)}
    if(at===2){assert.equal(h.ctx.CH.qs[h.ctx.CH.a.length][0],'שאלה של העוזר',name+': the AI question');await h.ctx.answer('שולחנות רגילים');await idle(h)}
    if(why!=='cap'){ // one failed turn is not the end (26.12): the open fixed question takes its place quietly, and the AI is asked again with the next answer
      assert.equal(h.ctx.CH.ai,true,name+': the AI is still on after one failed turn');assert.equal(h.ctx.CH.qs[h.ctx.CH.a.length][2],'seating',name+': the fixed question meanwhile');
      assert.ok(!lines(h).some(l=>LINE[L].test(l)||OFF[L].test(l)),name+': no line about the AI after one failed turn');
      await h.ctx.answer(SEAT[L]);await idle(h)}
    const before=plain(h.ctx.CH.a);
    assert.equal(h.ctx.CH.fell,why,name+': the reason');
    assert.equal(h.ctx.CH.ai,false,name+': the chat goes on without the AI');
    const said=lines(h);
    assert.equal(said.filter(l=>(why==='offline'?OFF:LINE)[L].test(l)).length,1,name+': the calm line, once, in the customer\'s language:\n'+said.join('\n'));
    if(L!=='he')for(const l of said)assert.ok(!/[א-ת]{2}/.test(l.replace('שאלה של העוזר','')),name+': a Hebrew line in a '+L+' chat: '+l);
    const chatCalls=h.calls.filter(c=>c.u&&c.by).length;
    if(why==='cap'){const q=h.ctx.CH.qs[h.ctx.CH.a.length];assert.equal(q[2],'seating',name+': the script question that was still open');await h.ctx.answer(SEAT[L]);await idle(h)}
    assert.equal(h.ctx.CH.qs[h.ctx.CH.a.length][2],'wish',name+': the last question');
    await h.ctx.answer(vm.runInContext('NOSKIP',h.ctx));await idle(h);
    assert.deepEqual(plain(h.ctx.CH.a).slice(0,before.length),before,name+': an answer was lost');
    const ev=plain(h.ctx.S.event);
    assert.equal(ev.fallback,why,name+': the rep card is told the chat fell back');
    assert.deepEqual({kind:ev.kind,season:ev.season,time:ev.time,setting:ev.setting,food:ev.food,seating:ev.seating},{kind:'birthday',season:'summer',time:'evening',setting:'outdoor',food:'buffet',seating:'full'},name+': what the customer answered');
    assert.equal(h.calls.filter(c=>c.u&&c.by).length,chatCalls,name+': the AI was asked again after it dropped out');
    const picker=h.calls.filter(c=>c.u&&!c.by&&!c.finish).length;
    assert.equal(picker,['slow','cap','offline'].includes(why)?0:1,name+': the one-shot picker at the end');
    assert.ok(h.ctx.S.pick.table&&h.ctx.S.pick.chair,name+': a table and a chair were picked');
    n++;
  }
  // a chat that fell back is kept across a reload, reason and all
  {const h=run('?live=1&chat=ai&chatfn=advise-next',b=>b.chat?{$http:{status:429}}:PICK);h.ctx.S.guests=40;h.ctx.openChat();await idle(h);
   for(const a of FIXED.he){await h.ctx.answer(a);await idle(h)}
   const snap=vm.runInContext('chatSnap()',h.ctx);assert.equal(snap.fell,'cap');assert.equal(snap.ai,false);n++}
  // a good chat says nothing about falling back
  {const h=run('?live=1&chat=ai&chatfn=advise-next',b=>b.chat?(b.finish||b.turns.some(t=>t.by==='ai')?{done:true,chair:'ch-byron',table:'tb-oak',extras:[],cloth:false,layout:'rows',style:'',wish:'',profile:{},reason:'r'}:{ok:true,ask:'שאלה',options:['א','ב']}):null);
   h.ctx.S.guests=40;h.ctx.openChat();await idle(h);for(const a of FIXED.he){await h.ctx.answer(a);await idle(h)}
   await h.ctx.answer('א');await idle(h);await h.ctx.answer(vm.runInContext('NOSKIP',h.ctx));await idle(h);
   assert.ok(!('fallback' in plain(h.ctx.S.event)));assert.ok(!lines(h).some(l=>LINE.he.test(l)));n++}
  console.log(`${n} chat fallback conversations passed`);
})().catch(e=>{console.error(e.message||e);process.exit(1)});
