// UX's night findings for the chat (27.12, caesar/night-27-12/ux-findings.md, 7 and 8, with the coordinator's decision on 8):
// a kind and a guest count in one answer are both said back; a chat picked up again names the kind, never cuts a word;
// a reception says how many sit (the CEO's 70% rule, from the engine) and one tap at the last question seats everyone.
const assert=require('assert'),vm=require('vm');
const {run,idle,plain,unesc}=require('../tools/chat-harness.js');
const ENG={rules:{},compute:i=>({seated_guests:i.event&&i.event.seating==='standing'?Math.ceil(i.guests*0.7):i.guests})};
const lines=h=>[...h.els.chat.innerHTML.matchAll(/<p class="cb(?: wr[^"]*)?">(.*?)<\/p>/g)].map(m=>unesc(m[1].replace(/<[^>]+>/g,'').replace(/^קיסר:\s*/,'')));
(async()=>{let n=0;
 {const h=run('?live=1&chat=script',()=>null);h.ctx.S.guests=30;h.ctx.openChat();await idle(h);await h.ctx.answer("my wife's 40th birthday, actually about 50 people");await idle(h);
  const r=h.ctx.CH.reply[0]||'';assert.ok(/יום הולדת, איזה כיף\./.test(r),'the kind gets its word: '+r);assert.ok(!/50/.test(r),'night 28.12: the count is not said back, the summary shows it: '+r);assert.equal(h.ctx.S.guests,50);n++
  const back=vm.runInContext("backLine(1,t=>t)",h.ctx);assert.ok(back==='טוב שחזרתם. מה שעניתם שמור, ממשיכים.'&&!/…/.test(back),'UX 28.12 night: the return line names no answers (the summary has them), so nothing is cut: '+back);n++}
 {const h=run('?live=1&chat=script',()=>null);h.ctx.S.guests=30;h.ctx.openChat();await idle(h);await h.ctx.answer('יום הולדת לאמא שלי שחוגגת שבעים בגינה של אחותי בהרצליה');await idle(h);
  const back=vm.runInContext("backLine(1,t=>t)",h.ctx);assert.ok(!/[א-ת]…/.test(back.replace(/ …/g,'')),'no word cut in half: '+back);n++}
 // night 28.12: the rules chat asks the seating only from its line in the summary, which says how many sit (the CEO's 70% rule)
 {const h=run('?live=1&chat=script',()=>null,{CaesarEngine:ENG});h.ctx.S.guests=50;h.ctx.openChat();await idle(h);
  for(const a of ['יום הולדת','קיץ, בערב','מזנון']){await h.ctx.answer(a);await idle(h)}
  h.ctx.chatEdit('seating');await idle(h);assert.equal(h.ctx.CH.qs[h.ctx.CH.a.length][2],'seating','the seating line asks the seating');
  await h.ctx.answer('קבלת פנים עם מקום לעמידה');await idle(h);
  const r=vm.runInContext('sumRows(t=>t,t=>t)',h.ctx);assert.ok(r.includes('קבלת פנים עם מקום לעמידה · ישיבה ל־35'),'how many sit: '+r);
  assert.equal(plain(h.ctx.S.event||{}).seating||vm.runInContext('eventProfile().seating',h.ctx),'standing');
  h.ctx.chatEdit('seating');await idle(h);await h.ctx.answer('בעצם כולם יושבים');await idle(h);await h.ctx.answer(vm.runInContext('NOSKIP',h.ctx));await idle(h);assert.equal(plain(h.ctx.S.event).seating,'full','everyone sits');n++}
 {const h=run('?live=1&chat=script',()=>null,{CaesarEngine:ENG});h.ctx.S.guests=50;h.ctx.openChat();await idle(h);
  for(const a of ['יום הולדת','קיץ, בערב','מזנון']){await h.ctx.answer(a);await idle(h)}
  await h.ctx.answer('פינת ישיבה ליד הבר');await idle(h);assert.equal(plain(h.ctx.S.event).seating,'full','a wish about a lounge is not a seating change');n++}
 // the older chat (behind ?chat=ai) keeps its reception line and its chip
 {const h=run('?live=1&chat=script',()=>null,{CaesarEngine:ENG});h.ctx.S.guests=50;h.ctx.openChat();h.ctx.CH.old=true;h.ctx.CH.qs=vm.runInContext('OLD_QS',h.ctx).slice();await idle(h);
  for(const a of ['יום הולדת','קיץ, בערב','בחוץ','מזנון','קבלת פנים עם מקום לעמידה']){await h.ctx.answer(a);await idle(h)}
  assert.equal(h.ctx.CH.reply[4],'הבנתי שזו קבלת פנים: נכין ישיבה ל־35 מתוך 50 האורחים, ולשאר יהיה מקום לעמוד.','how many sit');n++}
 console.log(`chat-ux-night: ok (${n} checks)`);
})().catch(e=>{console.error(e.message||e);process.exit(1)});
// lang-sweep 27.12: the reception line reads through the chat translator (trLine), and a whole-line translation wins over the
// "label: rest" split, so "עדכנתי: הבנתי שזו קבלת פנים…" never leaves "עדכנתי" in Hebrew
{
  const fs2 = require('node:fs'), vm2 = require('node:vm'), c = vm2.createContext({});
  for (const f of ['words', 'questions', 'lang']) vm2.runInContext(fs2.readFileSync(`chat/${f}.js`, 'utf8'), c);
  const tw = vm2.runInContext('trWhole', c);
  for (const L of ['en', 'ru', 'ar']) for (const s of ['הבנתי שזו קבלת פנים: נכין ישיבה ל־21 מתוך 30 האורחים, ולשאר יהיה מקום לעמוד.', 'עדכנתי: הבנתי שזו קבלת פנים: נכין ישיבה ל־35 מתוך 50 האורחים, ולשאר יהיה מקום לעמוד.']) {
    const out = tw(s, L); if (!out || /[א-ת]/.test(out)) throw new Error(`reception line untranslated in ${L}: ${out}`);
  }
  const src = fs2.readFileSync('chat/chat.js', 'utf8');
  if (!src.includes("if(!m){if(L!=='he'&&trWhole(t,L))return bub(t);")) throw new Error('a whole-line translation comes before the label split');
  console.log('chat-ux-night reception translation: ok');
}
