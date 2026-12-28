// Night walk 27.12: hard customers in four languages against the scripted chat (no model). Each case is a customer the chat
// misread before: a Russian change of mind at the seating question, Arabic dialect for outside, inside, winter and sitting,
// an Arabic ask for a person, a Russian vent, an English "surprise 40th", and the Russian date line's season form.
const assert=require('assert'),vm=require('vm');
const {run,idle,plain}=require('../tools/chat-harness.js');
// night 28.12: these answers come in the older order (kind, when, place, food, seating), so they run in the older question list; the reading of each answer is the same in the new chat
async function talk(say){const h=run('?live=1&chat=script',()=>null);h.ctx.S.guests=40;h.ctx.openChat();h.ctx.CH.old=true;h.ctx.CH.qs=vm.runInContext('OLD_QS',h.ctx).slice();await idle(h);let k=0;
 for(let s=0;s<16;s++){const x=h.ctx.CH.qs[h.ctx.CH.a.length];if(!x)break;await h.ctx.answer(k<say.length?say[k++]:x[2]==='wish'?vm.runInContext('NOSKIP',h.ctx):(x[1]||[])[0]||'כן');await idle(h)}
 return {h,ev:plain(h.ctx.S.event||{}),said:h.els.chat.innerHTML}}
(async()=>{let n=0;
 {const r=await talk(['день рождения','летом, вечером','на улице','шведский стол','все сидят, нет, вообще-то половина стоит']);
  assert.equal(r.ev.seating,'mixed','"нет, вообще-то половина стоит" is the answer');assert.ok(r.said.includes('Записал: летом, вечером.'),'the season as an adverb in Russian');n++}
 {const r=await talk(['день рождения','летом вечером','на улице','шведский стол','все сидят, вообще-то половина стоит']);assert.equal(r.ev.seating,'mixed','"вообще-то" alone cuts too');n++}
 {const r=await talk(['بدنا نعمل خطوبة','بالصيف بالليل','برا بالحوش','بوفيه','كلهم قاعدين']);
  assert.deepEqual([r.ev.setting,r.ev.seating],['outdoor','full'],'"برا بالحوش" is outside, "كلهم قاعدين" is everyone sitting');n++}
 {const r=await talk(['عرس','بالشتا','بالليل','جوا','بوفيه','الكل قاعد']);assert.deepEqual([r.ev.season,r.ev.setting,r.ev.seating],['winter','indoor','full']);n++}
 {const r=await talk(['بدي احكي مع موظف','عرس','بالصيف','بالليل','برا','بوفيه','الكل قاعد']);
  assert.ok(/سيعود إليكم (?:ال)?مندوب/.test(r.said),'an ask for a person gets the human answer');assert.equal(r.ev.kind,'wedding');n++}
 {const r=await talk(['حفلة للموظفين','بالصيف','برا','بوفيه','الكل قاعد']);assert.ok(!/سيعود إليكم (?:ال)?مندوب/.test(r.said),'a party for the staff is not an ask for a person');n++}
 {const r=await talk(['вы издеваетесь? дайте список','корпоратив','зимой','в офисе','фуршет','все стоят']);
  assert.ok(r.said.includes('Мне жаль это слышать'),'a Russian vent gets the calm line');assert.equal(r.ev.kind,'company');n++}
 {const r=await talk(['Throwing a surprise 40th for my sister in our backyard in June, evening, buffet','everyone sits']);assert.equal(r.ev.kind,'birthday','"surprise 40th" is a birthday');n++}
 {const r=await talk(['party on June 20th','summer','outside','buffet','everyone sits']);assert.notEqual(r.ev.kind,'birthday','a date "June 20th" is not a birthday');n++}
 console.log(`chat-night-2712: ok (${n} customers)`);
})().catch(e=>{console.error(e.message||e);process.exit(1)});
