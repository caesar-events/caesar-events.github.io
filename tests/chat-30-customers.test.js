// Thirty customers talking the way people really type (chat team, 25.12): a correction inside the first answer,
// voice typing, an angry first line, a bomb shelter or a kindergarten yard, Hanukkah as the date, two events in one
// message, "are you a robot?". Each gets an answer that shows it was heard, and nothing robotic is said twice.
const assert=require('assert'),vm=require('vm');
const {run,idle,unesc}=require('../tools/chat-harness.js');
const AI=b=>b.size?{ok:true,seated:80}:b.chat?{done:true,chair:'ch-byron',table:'tb-oak',extras:[],cloth:false,layout:'rows',style:'',wish:'',profile:{},reason:'בחרנו לכם כיסאות ביירון ושולחנות אלון.'}:null;
const lines=h=>[...h.els.chat.innerHTML.matchAll(/<p class="cb([^"]*)">(.*?)<\/p>/g)].filter(m=>!/\bme\b/.test(m[1])).map(m=>unesc(m[2].replace(/<[^>]+>/g,'').replace(/^קיסר[^:]{0,12}:\s*/,'')));
async function talk(say,q='?live=1&chatfn=advise-next'){const h=run(q,AI);h.ctx.S.guests=40;h.ctx.openChat();await idle(h);let k=0;
 for(let s=0;s<16;s++){const x=h.ctx.CH.qs[h.ctx.CH.a.length];if(!x)break;await h.ctx.answer(k<say.length?say[k++]:x[2]==='wish'?vm.runInContext('NOSKIP',h.ctx):(x[1]||[])[0]||'כן');await idle(h)}
 return {h,l:lines(h),ev:h.ctx.S.event||{}}}
(async()=>{let n=0;
 {const {ev,l}=await talk(['יום הולדת לבעלי, בעצם זה יום נישואין']);assert.equal(ev.kind,'family','the corrected kind wins');assert.ok(l.includes('נשמע נהדר.'),l.join(' | '));n++}
 {const {ev}=await talk(['יום הולדת, בעצם עם כל המשפחה']);assert.equal(ev.kind,'birthday','"בעצם" with no kind after it changes nothing');n++}
 for(const w of ['בר מיצבה לבן שלי','בת מיצבה','בר-מצבה']){const {ev}=await talk([w]);assert.equal(ev.kind,'mitzvah',w);n++}
 {const {ev,l}=await talk(['כבר ניסיתי פעם ואף אחד לא חזר אליי!','חתונה']);assert.equal(ev.kind,'wedding','the kind asked again after the complaint');
  assert.ok(l.some(x=>/^מצטער לשמוע/.test(x)),'the complaint gets a sorry line: '+l.join(' | '));assert.ok(!l.some(x=>/לא הבנתי/.test(x)),l.join(' | '));n++}
 for(const [w,s] of [['במקלט של הבניין','indoor'],['בממ"ד','indoor'],['בבית כנסת','indoor'],['בגן','outdoor']]){const {ev}=await talk(['יום הולדת','בקיץ בערב',w]);assert.equal(ev.setting,s,w);n++}
 {const {l}=await talk(['הרמת כוסית לעובדים','בחנוכה בצהריים']);assert.ok(l.includes('לחיים!'),l.join(' | '));assert.ok(l.includes('חנוכה, ביום, רשמתי.'),'the holiday is named: '+l.join(' | '));n++}
 {const {l}=await talk(['ברית ואחרי זה גם יום הולדת לסבתא']);assert.ok(l.includes('מזל טוב! רשמתי גם את האירוע השני בשביל הנציג, ונתחיל מהראשון.'),l.join(' | '));n++}
 {const {l}=await talk(['בר מצווה ליום הולדת 13']);assert.ok(!l.some(x=>/האירוע השני/.test(x)),'one event with two names is one event');n++}
 {const {h}=await talk(['אתה רובוט?','יום הולדת']);assert.ok(!/רובוט/.test(h.ctx.S.note||''),'the robot question was answered, not passed on: '+h.ctx.S.note);n++}
 {const {l}=await talk(['אירוע','מתי שנוח','איפשהו','אוכל']);assert.ok(!l.some(x=>/לא הבנתי עד הסוף/.test(x)),'no fixed "didn\'t get it" line: '+l.join(' | '));
  assert.ok(l.some(x=>/^רק כדי שהציוד יתאים למזג האוויר/.test(x))&&l.some(x=>/^רק כדי לדעת איזה ציוד להביא/.test(x)),'each unclear answer gets its question in other words: '+l.join(' | '));
  assert.ok(!l.includes('מתי האירוע? אפשר גם לכתוב תאריך, למשל 15 באוגוסט.')||l.filter(x=>x==='מתי האירוע? אפשר גם לכתוב תאריך, למשל 15 באוגוסט.').length===1,'the question is not repeated word for word');n++}
 for(const [L,o] of [['en','A few short questions about your event'],['ru','Несколько коротких вопросов о мероприятии'],['ar','بعض الأسئلة القصيرة عن مناسبتكم']]){
  for(const s of ['כמה שאלות קצרות על האירוע, ואני אתאים לכם את הציוד.','מעולה, יש לי את כל מה שצריך. מכין לכם את המפרט…','קיבלתי, תודה. בודק מה מזה אפשר להכניס למפרט…','רשמתי גם את האירוע השני בשביל הנציג, ונתחיל מהראשון.','רק כדי לדעת איזה ציוד להביא: האירוע בחוץ (חצר, גינה) או בפנים (אולם, בית)?','הבנתי שיש קייטרינג. איך הם מגישים?']){
   const h=run('?live=1',()=>null),t=vm.runInContext(`tr(${JSON.stringify(s)},'${L}')`,h.ctx);assert.ok(t&&t!==s&&!/[א-ת]/.test(t),L+': '+s+' => '+t)}
  const h=run('?live=1',()=>null);assert.ok(vm.runInContext(`tr('כמה שאלות קצרות על האירוע, ואני אתאים לכם את הציוד.','${L}')`,h.ctx).startsWith(o),L);n++}
 // the header's "מתוך" total shows only once it can no longer change: never a total that grows when the AI adds a question
 for(const q of ['?live=1&chatfn=advise-next','?live=1&chat=script']){const AQ=b=>b.chat&&!b.finish&&b.turns.filter(t=>t.by==='ai').length<1?{ok:true,ask:'יהיו ריקודים?',options:['כן','לא']}:AI(b);
  const h=run(q,AQ);h.ctx.S.guests=40;h.ctx.openChat();await idle(h);const say=['יום הולדת','בקיץ בערב','בחוץ','מזנון'];let k=0,tot=0;
  for(let s=0;s<14;s++){const st=vm.runInContext('chatStep(CH.qs,CH.a.length)',h.ctx),m=/מתוך (\d+)$/.exec(st);if(m){assert.ok(!tot||+m[1]===tot,q+': the total changed to '+st);tot=+m[1]}else assert.ok(!tot||st==='סיימנו',q+': the total went away: '+st);
   const x=h.ctx.CH.qs[h.ctx.CH.a.length];if(!x)break;await h.ctx.answer(k<say.length?say[k++]:x[2]==='wish'?vm.runInContext('NOSKIP',h.ctx):(x[1]||[])[0]||'כן');await idle(h)}
  assert.ok(tot>0,q+': the total shows by the last question');n++}
 // a tapped season is said back, with where the exact date is set (UX walk 25.12)
 {const {l}=await talk(['יום הולדת','קיץ, בערב']);assert.ok(l.includes('קיץ, בערב, רשמתי. את התאריך תבחרו במסך המפרט.'),l.join(' | '));
  const h=run('?live=1',()=>null);for(const [L,w] of [['en','Noted: summer, in the evening. You\'ll choose the date on the list screen.'],['ru','Записал: лето, вечером. Дату вы выберете на экране списка.'],['ar','سجّلت: الصيف، في المساء. ستختارون التاريخ في شاشة القائمة.']])
   assert.equal(vm.runInContext(`tr('קיץ, בערב, רשמתי. את התאריך תבחרו במסך המפרט.','${L}')`,h.ctx),w,L);n++}
 console.log(n+' thirty-customer checks passed')})().catch(e=>{console.error('FAIL '+e.message);process.exit(1)});
