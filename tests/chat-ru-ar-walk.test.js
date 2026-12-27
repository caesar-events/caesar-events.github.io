// UX's picky walk in Russian and Arabic (26.12, caesar/sprint-26-12/ux-picky-ru-ar.md), items 3 to 10:
// 3 the counter has no total, so it never changes form midway; 4 a tapped food or seating answer gets a short line;
// 5 the heaters line reads as a sentence; 6 the spec's head uses one form; 7 the bar's description; 8 one Arabic word for
// lounge corners, with "ال"; 9 "اضغطوا" only; 10 the Arabic home step 2.
const assert=require('assert'),fs=require('fs'),path=require('path'),vm=require('vm');
const {run,idle}=require('../tools/chat-harness.js');
const root=path.join(__dirname,'..'),lang=fs.readFileSync(path.join(root,'chat','lang.js'),'utf8');
const ctx=vm.createContext({});for(const f of ['words','questions','lang'])vm.runInContext(fs.readFileSync(path.join(root,'chat',f+'.js'),'utf8'),ctx);
const TR=vm.runInContext('TR',ctx),uiLine=vm.runInContext('uiLine',ctx),tu=(s,L)=>(TR[s]&&TR[s][{en:0,ru:1,ar:2}[L]])||uiLine(s,L)||s;
const spec=require(path.join(root,'spec','spec.js'));
(async()=>{let n=0;
 // 3 and 4
 {const h=run('?live=1&chat=script',()=>null);h.ctx.S.guests=30;h.ctx.openChat();h.ctx.CH.old=true;h.ctx.CH.qs=vm.runInContext('OLD_QS',h.ctx).slice(); /* night 28.12: the older chat's said-back lines (behind ?chat=ai); the rules chat says none */await idle(h);const seen=[];
  for(const a of ['יום הולדת','קיץ, בערב','בחוץ','מזנון','חלק יושבים וחלק עומדים']){seen.push(vm.runInContext('chatStep(CH.qs,CH.a.length)',h.ctx));await h.ctx.answer(a);await idle(h)}
  assert.deepEqual(seen,['שאלה 1','שאלה 2','שאלה 3','שאלה 4','שאלה 5'],'one form all the way');
  const r=h.ctx.CH.reply;assert.equal(r[3],'מזנון, מעולה.','the buffet answer is said back');assert.equal(r[4],'חלק יושבים וחלק עומדים, מצוין.','the tapped seating answer is said back');n++}
 {const h=run('?live=1&chat=script',()=>null);h.ctx.S.guests=30;h.ctx.openChat();h.ctx.CH.old=true;h.ctx.CH.qs=vm.runInContext('OLD_QS',h.ctx).slice(); /* night 28.12: the older chat's said-back lines (behind ?chat=ai); the rules chat says none */await idle(h);
  for(const a of ['יום הולדת','קיץ, בערב','בחוץ','רק כיבוד קל','כולם סביב שולחנות']){await h.ctx.answer(a);await idle(h)}
  assert.equal(h.ctx.CH.reply[3],'כיבוד קל, מעולה.');assert.equal(h.ctx.CH.reply[4],'כולם ליד שולחנות, מצוין.');n++}
 for(const s of ['מזנון, מעולה.','כיבוד קל, מעולה.','בלי אוכל, אין בעיה.','חלק יושבים וחלק עומדים, מצוין.','כולם ליד שולחנות, מצוין.'])for(const L of ['en','ru','ar'])assert.ok(!/[א-ת]/.test(tu(s,L)),s+' '+L);
 // 5
 assert.equal(tu('בחוץ בחודשים הקרירים: נוסיף פטריות חימום.','ru'),'На улице прохладно, поэтому добавим уличные обогреватели.');n++;
 // 6
 {const he=spec.headline({eventType:'אירוע חברה',time:'evening',whenText:'בחורף, בערב'});assert.equal(he,'אירוע חברה · חורף · ערב');
  assert.equal(spec.headline({eventType:'אירוע חברה',time:'evening',whenText:'בחורף, בערב'},s=>tu(s,'ru')),'Корпоратив · зима · вечер');
  assert.equal(spec.headline({eventType:'אירוע חברה',time:'evening',whenText:'בחורף, בערב'},s=>tu(s,'ar')),'حفل شركة · الشتاء · المساء');n++}
 // 7, 8, 9, 10
 assert.equal(tu('עמדת הגשה בדגם שמתאים לסגנון','ru'),'Стойка для напитков в стиле вашего мероприятия');
 assert.equal(tu('פינות ישיבה','ar'),'زوايا الجلوس');assert.ok(!/زوايا جلوس/.test(lang),'one Arabic word for lounge corners');
 assert.ok(!/انقروا/.test(lang),'"اضغطوا" everywhere');
 assert.equal(tu('מקבלים רשימת ציוד והדמיה.','ar'),'تحصلون على قائمة معدات وصورة توضيحية.');n++;
 console.log(`chat-ru-ar-walk: ok (${n} checks)`);
})().catch(e=>{console.error(e.message||e);process.exit(1)});
