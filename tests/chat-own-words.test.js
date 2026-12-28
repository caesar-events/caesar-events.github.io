// Answers in the customer's own words, in four languages (chat team, 25.12): a month with no day in Russian or Arabic,
// Arabic-Indic digits, guest counts written in Russian or Arabic words, "не знаю" / "لا أعرف", and a change of mind
// inside one answer ("בקיץ, לא רגע, בחורף"). Before, "в конце августа" and "في نهاية أغسطس" were not read at all and the
// chat asked for the month again, and a corrected season was asked once more.
const assert=require('assert'),vm=require('vm');
const {run,idle,unesc}=require('../tools/chat-harness.js');
const AI=b=>b.size?{ok:true,seated:80}:b.chat?{done:true,chair:'ch-byron',table:'tb-oak',extras:[],cloth:false,layout:'rows',style:'',wish:'',profile:{},reason:'x'}:null;
// night 28.12: these answers come in the older order (kind, when, place, food, seating), so they run in the older question list; the reading of each answer is the same in the new chat
async function talk(say){const h=run('?live=1&chat=script',AI);h.ctx.S.guests=40;h.ctx.openChat();h.ctx.CH.old=true;h.ctx.CH.qs=vm.runInContext('OLD_QS',h.ctx).slice();await idle(h);let k=0;
 for(let s=0;s<16;s++){const x=h.ctx.CH.qs[h.ctx.CH.a.length];if(!x)break;await h.ctx.answer(k<say.length?say[k++]:x[2]==='wish'?vm.runInContext('NOSKIP',h.ctx):(x[1]||[])[0]||'כן');await idle(h)}
 const l=[...h.els.chat.innerHTML.matchAll(/<p class="cb([^"]*)">(.*?)<\/p>/g)].map(m=>({me:/\bme\b/.test(m[1]),t:unesc(m[2].replace(/<[^>]+>/g,'').replace(/^[^:]{0,14}:\s*/,''))}));
 return {h,l,ev:h.ctx.S.event||{}}}
(async()=>{let n=0;const c=run('?live=1&chat=ai',()=>null),E=s=>vm.runInContext(s,c.ctx),J=JSON.stringify;
 for(const [t,m] of [['в августе',8],['в конце августа',8],['в мае вечером',5],['в марте',3],['في نهاية أغسطس',8],['في شهر أيار',5],['في آب مساء',8]]){assert.strictEqual(E(`monthIn(glossed(${J(t)}))`),m,t);n++}
 assert.strictEqual(E(`monthIn(glossed('мама'))`),0,'"мама" is no month');assert.strictEqual(E(`dateIn(glossed('١٥ يونيو'))`),'2027-06-15'.replace('2027',E(`dateIn('15 ביוני').slice(0,4)`)),'Arabic-Indic digits');n+=2;
 for(const [t,g] of [['сорок человек',40],['около ста гостей',100],['нас будет сто двадцать человек',120],['أربعون شخصًا',40],['حوالي مئة ضيف',100],['خمسة وعشرين شخص',25],['٨٠ ضيف',80],['два стола',0],['ثلاث طاولات',0]]){assert.strictEqual(E(`guestsIn(glossed(${J(t)}))`),g,t);n++}
 for(const t of ['не знаю','пока не знаем','لا أعرف','مش عارف','لم نقرر بعد','לא יודע','not sure']){assert.ok(E(`NOIDEA.test(${J(t)})`),t);n++}
 for(const [say,want] of [[['день рождения','в конце августа'],'summer'],[['عيد ميلاد','في نهاية أغسطس مساء'],'summer'],
  [['יום הולדת','בקיץ, לא רגע, בחורף'],'winter'],[['день рождения','летом, хотя нет, зимой'],'winter'],[['عيد ميلاد','في الصيف، لا، في الشتاء'],'winter'],[['birthday','summer, actually no, winter'],'winter']]){
  const {ev,l}=await talk(say);assert.strictEqual(ev.season,want,say.join(' / '));assert.ok(l.some(x=>x.me&&x.t===say[1]),'the bubble keeps the customer\'s own words: '+say[1]);
  assert.ok(!l.some(x=>/рамках|в каком месяце|في أي شهر|באיזה חודש|which month/.test(x.t)),'the month is not asked again: '+say.join(' / '));n++}
 {const {ev}=await talk(['יום הולדת','בקיץ בערב','בחוץ, בעצם גם בפנים']);assert.strictEqual(ev.setting,'both','"בעצם גם" adds');n++}
 {const {ev}=await talk(['день рождения','в августе','вечером','на улице, хотя нет, в зале']);assert.strictEqual(ev.setting,'indoor','a corrected place in Russian');n++}
 {const r=E(`tr('אוגוסט, רשמתי.','ru')`);assert.strictEqual(r,'Записал: август.','a Russian month in lower case');n++}
 {const {ev,l}=await talk(['عيد ميلاد','١٥ يونيو مساء']);assert.strictEqual(ev.season,'summer','Arabic-Indic date read');assert.ok(l.some(x=>x.me&&x.t==='١٥ يونيو مساء'),'the bubble keeps the customer\'s own digits (UX review of #787)');n++}
 // "don't know, probably X" is X; "don't know if X" stays unknown; spring is said back as spring (chat 25.12)
 for(const [say,want] of [[['יום הולדת','לא יודע עדיין, כנראה בקיץ'],'summer'],[['день рождения','пока не знаю, наверное летом'],'summer'],[['عيد ميلاد','لا أعرف بعد، ربما في الصيف'],'summer'],[['birthday','not sure yet, probably in the summer'],'summer']]){
  const {ev,l}=await talk(say);assert.strictEqual(ev.season,want,say[1]);assert.ok(!l.some(x=>/הכי קרוב|closest|самый близкий|الأقرب/.test(x.t)),'no "pick the closest": '+say[1]);n++}
 {const {l}=await talk(['יום הולדת','בקיץ','לא יודע אם בחוץ']);assert.ok(l.some(x=>/הכי קרוב/.test(x.t)),'"לא יודע אם בחוץ" is still unknown');n++}
 {const {l}=await talk(['день рождения','весной, вечером']);assert.ok(l.some(x=>x.t==='Записал: весной, вечером.'),l.map(x=>x.t).join(' | '));n++}
 // food in other words (chat 25.12)
 for(const [t,f] of [['רק שתייה','none'],['רק שתייה וכיבוד','light'],['פלטות','light'],['canapés','light'],['a sit-down dinner','served'],['шашлык','buffet'],['банкет','served'],['مشاوي','buffet'],['حلويات','light'],['ضيافة','light'],['вино и торт','light'],['מופלטות','']]){assert.strictEqual(E(`foodOf(glossed(${J(t)}))`),f,t);n++}
 {const {ev,l}=await talk(['עליה לתורה','בחורף בבוקר','בבית כנסת','קידוש']);assert.strictEqual(ev.food,'light','"קידוש" at the food question');assert.ok(l.some(x=>x.me&&x.t==='קידוש'),'the bubble shows "קידוש" alone');n++}
 {const {h}=await talk(['קידוש לבת שנולדה','בחורף בבוקר','בבית כנסת']);assert.ok(h.ctx.CH.qs.some((q,i)=>q[2]==='food'&&!h.ctx.CH.auto[i]),'"קידוש" as the kind still asks the food');n++}
 console.log(n+' own-words checks passed')})().catch(e=>{console.error('FAIL '+e.message);process.exit(1)});
