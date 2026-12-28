// Fixes from the 20 offline walks for release 10 (28.12): one end line per kind of question, Russian in lower case
// after a colon, "חוגגת 30" as a birthday, and "אין בעיה" not said twice in a row.
const assert=require('assert'),vm=require('vm'),{run,idle}=require('../tools/chat-harness.js');
const said=c=>[...c.els.chat.innerHTML.replace(/ <span class="cj"><\/span>/g,'</p><p class="cb">').matchAll(/<p class="cb(?! me)[^"]*">([\s\S]*?)<\/p>/g)].map(m=>m[1].replace(/<[^>]+>/g,'').replace(/&quot;/g,'"').replace(/&amp;/g,'&').replace(/^קיסר: /,'').trim());
(async()=>{let n=0;
 const kind=async t=>{const c=run('?live=1&chat=script',()=>null);c.ctx.S.guests=30;c.ctx.openChat();await idle(c);await c.ctx.answer(t);await idle(c);return c.ctx.eventProfile(c.ctx.CH.read).kind};
 for(const [t,k] of [['הבת שלי חוגגת 30','birthday'],['חוגגים את ה-40 שלה','birthday'],['My dad turns 60','birthday'],['Сыну исполняется 18','birthday'],['חוגגים 10 שנים לחברה','other'],['אנחנו חוגגים 25 שנות נישואין','wedding'],['חוגגים 50 איש בחצר','family']]){assert.equal(await kind(t),k,t);n++}
 {const c=run('?live=1&chat=script',()=>null);c.ctx.S.guests=30;c.ctx.openChat();await idle(c);
  for(const a of ['יום הולדת','לא יודע','לא יודע עדיין','בחוץ','עוד לא החלטנו']){await c.ctx.answer(a);await idle(c)}
  const s=said(c),np=s.filter(x=>x.startsWith('אין בעיה'));assert.ok(np.length>=1,'the first don\'t-know still gets "אין בעיה": '+s.join(' | '));
  const seq=s.filter(x=>!x.endsWith('?'));for(let i=1;i<seq.length;i++)assert.ok(!(seq[i].startsWith('אין בעיה')&&seq[i-1].startsWith('אין בעיה')),'"אין בעיה" twice in a row: '+seq.join(' | '));assert.ok(seq.some(x=>x.startsWith('בסדר, ')),'the next one opens with "בסדר": '+seq.join(' | '));n++}
 {const c=run('?live=1&chat=script',()=>null);c.ctx.S.guests=40;c.ctx.openChat();await idle(c);const nx=()=>c.ctx.CH.qs[c.ctx.CH.a.length];
  for(const a of ['כמה עולה להשכיר ציוד לחתונה?','מה המחיר לקיץ?','מזנון'])if(nx()){await c.ctx.answer(a);await idle(c)}
  for(let k=0;k<10&&nx();k++){const q=nx();await c.ctx.answer(q[2]==='wish'?'תגידו לי כבר מחיר':q[1][0]);await idle(c)}
  const rep=(c.ctx.CH.done||[]).map(String).filter(x=>/העברתי לנציג/.test(x));assert.equal(rep.length,1,'one end line for the price asked three times: '+rep.join(' | '));
  assert.ok(c.ctx.S.note.includes('כמה עולה להשכיר')&&c.ctx.S.note.includes('תגידו לי כבר מחיר'),'every question still reaches the rep');n++}
 {const c=run('?live=1&chat=script',()=>null);for(const [L,w] of [['en','OK, '],['ru','Хорошо, '],['ar','حسنًا، ']]){const t=vm.runInContext(`tr('בסדר, בחרתי מזנון. אפשר לשנות בסיכום.','${L}')`,c.ctx);assert.ok(t.startsWith(w)&&!/[א-ת]/.test(t),L+': '+t)}
  assert.equal(vm.runInContext("afterColon('Добавлено в список.','ru')",c.ctx),'добавлено в список.');assert.equal(vm.runInContext("afterColon('Added to the list.','en')",c.ctx),'Added to the list.');n++}
 // the weekday and the date disagree: one question with both dates, then the time (spec's walk 28.12)
 for(const [first,pick,date,asked] of [['חתונה ביום שישי 20.11.2027, 80 איש',0,'2027-11-19',true],['חתונה ביום שישי 20.11.2027, 80 איש',1,'2027-11-20',true],['wedding on friday 20/11/2027, 80 guests',0,'2027-11-19',true],['חתונה ביום שבת 20.11.2027, 80 איש',0,'2027-11-20',false],['חתונה ביום שישי ה-19.11.2027, 80 איש',0,'2027-11-19',false]]){
  const c=run('?live=1&chat=script',()=>null);c.ctx.S.guests=30;c.ctx.openChat();await idle(c);await c.ctx.answer(first);await idle(c);let q=c.ctx.CH.qs[c.ctx.CH.a.length];
  assert.equal(q[2]==='datefix',asked,first+': asked about the weekday? '+q[0]);
  if(asked){assert.equal(q[0],'כתבתם יום שישי וגם 20 בנובמבר 2027, שיוצא ביום שבת. מה נכון?');assert.deepEqual([...q[1]],['19 בנובמבר 2027','20 בנובמבר 2027']);await c.ctx.answer(q[1][pick]);await idle(c);q=c.ctx.CH.qs[c.ctx.CH.a.length]}
  assert.ok(String(q[0]).endsWith(vm.runInContext('TIME_Q',c.ctx)),first+': then the time of day: '+q[0]);await c.ctx.answer('ערב');await idle(c);
  assert.equal(vm.runInContext('chatDate()',c.ctx),date,first);assert.equal(vm.runInContext('eventProfile().time',c.ctx),'evening');n++}
 {const c=run('?live=1&chat=script',()=>null);for(const [t,v] of [['ביום שישי 20.11.2027',''],['היום',''],['קיץ ביום','day'],['ביום ראשון בערב','evening']])assert.equal(vm.runInContext(`timeOf(${JSON.stringify(t)})`,c.ctx),v,'a weekday is no time of day: '+t);
  assert.equal(vm.runInContext("tr('כתבתם יום שישי וגם 20 בנובמבר 2027, שיוצא ביום שבת. מה נכון?','en')",c.ctx),'You wrote Friday and also November 20, 2027, which is a Saturday. Which is right?');
  for(const L of ['en','ru','ar'])assert.ok(!/[א-ת]/.test(vm.runInContext(`tr('כתבתם יום שישי וגם 20 בנובמבר 2027, שיוצא ביום שבת. מה נכון?','${L}')+tr('19 בנובמבר 2027','${L}')`,c.ctx)),L);n++}
 console.log(`walk 20 fixes: ${n} checks passed`)})().catch(e=>{console.error('FAIL '+e.message);process.exit(1)});
