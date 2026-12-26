// Folder chat/: chat.js runs the conversation (openChat, answer, the AI turns, the fallback picker, finishChat). Needs words.js and questions.js, and the page's helpers and state (see docs/structure.md).
// ---- the matching chat. It knows Caesar's own kinds of event (from the CEO's answers) and asks the few things that
// change the equipment list: when (season, day or evening), indoors or out, how the food is served, and the style.
// What it learned is kept in S.event, the shape the quantity engine reads (caesar/chat-output.md in the project files).
// The furniture itself is picked by the server's AI from the live catalog; without it the simple rules below do the job.
// ?chatfn=advise-next tries the next version of the chat server before it replaces the live one.
const ADVISE='https://kizbawgcjjyhyvwvudgg.supabase.co/functions/v1/'+(/[?&]chatfn=advise-next(&|$)/.test(location.search)?'advise-next':'advise');
// a correction ("בעצם בפנים") in a later answer wins over the answer it corrects: always in the AI's and the wish answers, and in any answer after question k
function changedTo(fn,keepNo,k){const at=k?CH.qs.findIndex(q=>q[2]===k):-1;for(let i=CH.a.length-1;i>=0;i--){const q=CH.qs[i];if(!q||!CHANGE.test(CH.a[i])||!(['ai','wish'].includes(q[2])||(at>=0&&i>at&&at<CH.a.length)))continue;const v=fn(keepNo?CH.a[i]:unsaid(CH.a[i]));if(v)return v}return ''}
const PIECE=/^(?:שולחן|שולחנ\S*|table|tables|פופים|פוף|ספות|ספה|פינה|פינת|צל|לאונג'?|בר|כיסאות|כסאות|sofas?|poufs?|lounge|corner|chairs?|seats?)$/i; // "ספות לעשרה אנשים": the count is for one piece, not the event
const RELG=/(תוריד|תורידו|להוריד|פחות|תוסיף|תוסיפו|להוסיף|עוד|גם|minus|remove|add|another|plus|also)\s+(\d{1,3}|[א-תa-z]+)\s*(?:אורחים|איש|אנשים|מוזמנים|ילדים|ילדות|guests|people|kids|children)/i;const RELM=/(\d{1,3}|[א-תa-z]+)\s*(?:אורחים|איש|אנשים|מוזמנים|guests|people)\s+(?:ביטלו|לא\s+(?:יגיעו|יבואו|באים)|פחות(?!\s+או\s+יותר)|cancell?ed|won'?t\s+come|less|fewer)/i,RELX=new RegExp(RELG.source+'|'+RELM.source,'i'); // a change by a number of guests, not a count; "5 אורחים ביטלו" is -5
const ARRIVE=/(?:יגיעו|יהיו|נהיה|יבואו|מגיעים|will be|we'?ll be|coming)\s+(?![^,.\d]*(?:בשעה|\bat\s|\d{1,2}[:./]\d|(?:בין|between)\s*\d{1,2}\s*(?:ל|ו|עד|and|to)\s*-?\s*\d{1,2}(?!\d|\s*(?:אורחים|איש|אנשים|מוזמנים|ילדים|ילדות|חברים|חברות|חבר['׳]ה|נפשות|guests|people|ppl|kids|children|friends))))(?![^,.\d]*\d+\s*(?:אורחים|איש|אנשים|מוזמנים|ילדים|ילדות|חברים|חברות|חבר['׳]ה|נפשות|guests|people|ppl|kids|children|friends)(?:\s*(?:ב|ל)?(?:כל\s+)?שולחן|\s*(?:at each|per|a) table))([^,.]{1,25}?)(?=\s*(?:אורחים|איש|אנשים|מוזמנים|ילדים|ילדות|חברים|חברות|חבר['׳]ה|נפשות|guests|people|ppl|kids|children|friends)(?!\s*(?:ב|ל)?(?:כל\s+)?שולחן|\s*(?:at each|per|a) table)|[,.]|$)/i; // "שיגיעו להקים בשעה 14:00" is an hour, not 14 guests
const GW='אורחים|איש|אנשים|מוזמנים|משתתפים|guests|people|ppl',wordBefore=(t,i)=>(t.slice(0,i).replace(/\s*(?:ל|for)?\s*-?\s*$/i,'').match(/(\S+)$/)||['',''])[1];
const CHANGETO=new RegExp('(?:תוריד|תורידו|תעלה|תעלו|תשנה|תשנו|תעדכן|תעדכנו|להוריד|להעלות|לשנות|לעדכן|change it|make it)\\s+(?:(?:את\\s+)?(?:מספר\\s+)?(?:האורחים|המוזמנים)\\s+(?:ל-?\\s*)?([^,.]{1,20}?)\\s*(?=[,.]|$)|(?:ל-?|to)\\s*([^,.]{1,20}?)\\s*(?:'+GW+'))','i');
const guestsIn=t=>{t=String(t).replace(/(\d),(\d{3})(?!\d)/g,'$1$2').replace(/(^|[^\d.,])(\d{1,2}(?:[.,]\d)?)\s?k(?![a-z])/gi,(m,p,n)=>p+Math.round(n.replace(',','.')*1000)).replace(RELX,' '); // "1k" is 1000 and "1.5k" is 1500 ("100k" is left alone); a guest count, not "a table for twelve": a word for guests, or a verb such as יגיעו before the number
  let x=t.match(/(\d{1,4})\s*(?:מבוגרים|הורים|adults|parents)\s*(?:ו|and|\+|,)?\s*-?\s*(\d{1,4})\s*(?:ילדים|ילדות|נערים|נערות|בני נוער|kids|children|teens)|(\d{1,4})\s*(?:ילדים|ילדות|נערים|נערות|בני נוער|kids|children|teens)\s*(?:ו|and|\+|,)?\s*-?\s*(\d{1,4})\s*(?:מבוגרים|הורים|adults|parents)/i);if(x)return x[1]?+x[1]+ +x[2]:+x[3]+ +x[4]; // "30 מבוגרים ו-20 ילדים" is 50, and so is "20 ילדים ו-30 הורים"
  if((x=t.match(/(\d{1,4})\s*(?:человек|гост(?:ей|я|ь)|персон|участник|приглашённ|приглашенн|شخص|اشخاص|أشخاص|ضيف|ضيوف|مدعو|مدعوين|نفر|فرد|أفراد)/i))&&!/(?:стол|столик|диван|طاول|طاولة|كنب|كراس)\S*\s*(?:на|ل|لـ)?\s*$/i.test(t.slice(0,x.index)))return +x[1]; // real-questions pass: "нас будет 60 человек", "سنكون 60 شخصا"; never "стол на 10 человек"
  if((x=t.match(/(?:^|[^а-яё])(?:человек|гостей|персон|участников)\s+(?:около\s+|примерно\s+|~\s*)?(\d{1,4})(?![\d:.,]?\d)(?!\s*(?:час|ч\.|утра|вечера|дня|ночи|лет|года|числа|-?го\b))/i)||t.match(/(?:нас\s+)?(?:будет|будут|придут|придёт|придет|соберётся|соберется|наберётся|наберется|سنكون|نكون|رح نكون|حنكون|بنكون|راح نكون|بيجوا|بيجو|رح يجوا|سيحضر|سيأتي|يحضر|نحن)\s+(?:около\s+|примерно\s+|приблизительно\s+|где-то\s+|حوالي\s+|حوالى\s+|تقريبا\s+|تقريبًا\s+)?(\d{1,4})(?![\d:.,]?\d)(?!\s*(?:час|ч\.|утра|вечера|дня|ночи|лет|года|числа|-?го\b|ساع|سنة|سنين|عام|الساعة|مساء|صباح))/i))&&!/(?:стол|столик|диван|طاول|طاولة|كنب|كراس)\S*\s*(?:на|ل|لـ)?\s*$/i.test(t.slice(0,x.index)))return +x[1]; // UX cross-check 27.12: "будет человек 45", "нас будет 45", "سنكون حوالي 45": the number after the word for people, or after "we will be"; never an hour, an age or a date
  if((x=t.match(/(\d{1,3})\s*(?:זוגות|couples)/i))&&!PIECE.test(wordBefore(t,x.index)))return 2*x[1]; // "20 זוגות" is 40
  if((x=t.match(new RegExp('(\\d{1,4})\\s*(?:(?:'+GW+')\\s*)?(?:-|–|עד|to)\\s*(\\d{1,4})\\s*(?:'+GW+')','i')))&&+x[2]>+x[1]&&!PIECE.test(wordBefore(t,x.index)))return +x[2]; // "40-50 איש", "מ-50 איש עד 70 איש": the higher number, the representative checks
  if((x=t.match(new RegExp('(?:בין|between)\\s*(\\d{1,4})\\s*(?:(?:'+GW+')\\s*)?(?:ל|ו|and|to)\\s*-?\\s*(\\d{1,4})\\s*(?:'+GW+')','i')))&&+x[2]>+x[1])return +x[2]; // "בין 40 ל-50 אורחים": the higher number too
  if((x=t.match(/(?:בערך|בסביבות|כ-|around|about|roughly)\s*(\d{2,3})\s*(?:-|–|עד|to)\s*(\d{2,3})(?![\d:])(?!\s*(?:שנ|year|ש['׳]|בערב|בבוקר|בצהר|בלילה|אחה"?צ|אחר הצהריים|שעה|שעות|בשעה|pm|am|o'?clock|h\b))/i))&&+x[2]>+x[1])return +x[2]; // "בערך 50-60": the higher number, never hours ("בערך 19-21 בערב") or years
  if((x=t.match(CHANGETO)))return numOf(x[1]||x[2]); // "תוריד ל-20 אורחים", "תעדכן את מספר האורחים ל-50"
  const a=t.match(ARRIVE),an=a?numOf(a[1]):0;if(an)return an;const m=t.match(/([\dא-תa-z ]{1,30}?)\s*\+?\s*(?:אורחים|מוזמנים|guests)/i);if(m){const ds=m[1].match(/\d{1,5}/g);return ds?+ds[ds.length-1]:numOf(m[1])} // "יום הולדת 40 עם 70 אורחים": the number next to the word
  for(const x of t.matchAll(/(\d{2,5}|\d(?=\s*(?:איש|אנשים|people|ppl)))\+?\s*(?:איש|אנשים|ילדים|ילדות|נערים|נערות|בני נוער|חברים|חברות|חבר['׳]ה|בנות|בנים|נשים|גברים|נפשות|סועדים|משתתפים|עובדים|מבוגרים|people|ppl|adults|kids|children|teens|friends|girls|boys|women|men|guys|employees|workers|attendees)(?![א-תa-z])/gi)){const pre=t.slice(0,x.index),post=t.slice(x.index+x[0].length);if(/^\s*(?:ב|ל)?(?:כל\s+)?שולחן|^\s*(?:at each|per|a) table/i.test(post)||/(?:בשעה|ב-?שעה|\bat)\s*$/i.test(pre)||/(?:שולחן|שולחנות|tables?)\s+(?:של|of)\s*$/i.test(pre))continue; // "8 אנשים בכל שולחן", "בשעה 8", "שולחנות של 8" are not the guest count
   // "ל-60 ילדים", "לכ-70 איש" and "פחות מ-30 איש" are counts; "שולחן ל-12 איש" and "40-60 איש" are not
   if(/\d\s*-?\s*$/.test(pre)||PIECE.test((pre.replace(/\s*(?:לכ|[לכמ]|for)?\s*-?\s*$/i,'').match(/(\S+)$/)||['',''])[1])||(/[ל\-]$/.test(pre)&&!/(?:^|[^א-ת])(?:לכ|[לכמ])-?$/.test(pre)))continue;return +x[1]}
  for(const x of t.matchAll(/((?:[א-תa-z]+\s+){0,3}[א-תa-z]+)\s+(איש|אנשים|people|friends|בנות|בנים|ילדים|ילדות|חברים|חברות|משתתפים|עובדים|נפשות|סועדים|kids|children|girls|boys)(?![א-תa-z])/gi)){const w=x[1].split(/\s+/),i=w.findIndex(v=>numOf(v)>0);if(i>=0&&!/^(?:איש|אנשים|people|friends)$/i.test(x[2])&&numOf(w.slice(i).join(' '))<10)continue;/* "שלושים וחמש בנות" is 35; "שתי בנות" is not a count */if(i<0||/^\s*(?:ב|ל)?(?:כל\s+)?שולחן|^\s*(?:at each|per|a) table/i.test(t.slice(x.index+x[0].length))||(i>0&&PIECE.test(w[i-1]))||(i>1&&!/^מי?צו/.test(w[i-1])&&PIECE.test(w[i-2]))||(i===0&&PIECE.test((t.slice(0,x.index).match(/(\S+)\s*$/)||['',''])[1])))continue;return numOf(w.slice(i).join(' '))} // "לשלושים איש", "for fifty people"
  return 0}; // "60 ילדים" is a count; "10 משפחות" is not a number of guests, so it is left to the counter
const relOf=t=>{const m=String(t||'').match(RELG);if(!m){const c=String(t||'').match(RELM),k=c?numOf(c[1]):0;return k?-k:0}const n=numOf(m[2]);return n?(/^(?:תוריד|תורידו|להוריד|פחות|minus|remove)/i.test(m[1])?-n:n):0}; // "תוריד 10 אורחים" is -10, "עוד 10 אורחים" and "יהיו גם 15 ילדים" are +10 and +15
const changedGuests=()=>changedTo(guestsIn,true);
const ARRIVE_N=/(?:יגיעו|יהיו|נהיה|יבואו|מגיעים|will be|we'?ll be|coming)\s[^\n]{0,40}?\d{1,4}\s*(?:אורחים|איש|אנשים|מוזמנים|guests|people)(?!(?:\s*(?:ב|ל)?(?:כל\s+)?שולחן|\s*(?:at each|per|a) table))/i; // "יגיעו מחר בשעה 18 בערך 50 איש", "יגיעו ב-15.8 עם 70 אורחים", "we will be there at 6pm, 40 people": an hour or a date first, then the count with its word
const wishGuests=a=>{const m=a&&a!==NOSKIP?String(a).match(ARRIVE)||String(a).match(CHANGETO)||String(a).match(ARRIVE_N):null;return m?guestsIn(a):0}; // "יגיעו 60 בסוף" at the last question; "פופים ל-20 ילדים" there is a request, not the count
// a count typed in one of the fixed answers takes over at once, and the chat says what it understood
function guestsNow(v,i){const r=relOf(v),n=r?Math.max(1,(guestsIn(v)||S.big||S.guests)+r):guestsIn(v); // "עוד 10 אורחים" or "יהיו גם 12 ילדים" in a middle answer changes the count so far
  if(n>0&&n<MING){CH.few=n;if(S.guests!==MING){S.guests=MING;S.big=0;stash()}CH.reply[i]=[CH.reply[i],`הבנתי שיגיעו ${n} אורחים. הרשימה מתחילה מ-${MING} אורחים, ונציג של קיסר יתאים אותה.`].filter(Boolean).join(' ');return} // "יום הולדת ל-6 איש": the list starts at the minimum and the representative hears the real count
  if(!n||n===S.guests)return;const say=n>MAXG?`הבנתי שיגיעו בערך ${n} אורחים. נבנה רשימה ל-${MAXG}, ונציג של קיסר ישלים את השאר.`:`הבנתי שיגיעו ${n} אורחים, ועדכנתי את המספר.`;
  if(n>MAXG){S.big=Math.min(2000,n);S.guests=MAXG}else{S.guests=n;S.big=0}stash();CH.reply[i]=[CH.reply[i],say].filter(Boolean).join(' ');
  if(S.scr==='guests'&&typeof $==='function'&&$('gnum')){$('gnum').textContent=S.guests;if($('g'))$('g').value=S.guests;if($('gsub')&&typeof gsubText==='function')$('gsub').textContent=gsubText()}} // the guests page behind the chat shows the new count too
// a correction of the place or the time in a later answer ("בעצם זה בפנים") is said back, so the customer sees it was taken
const FIXES=[['place',settingOf],['when',seasonOf],['when',timeOf]];
function fixSay(v,i){if(!CHANGE.test(v))return '';const w=[];for(const [k,fn] of FIXES){const at=CH.qs.findIndex(q=>q[2]===k);if(at<0||at>=i)continue;const now=lastOf(fn,v)||fn(unsaid(v));let was=lastOf(fn,CH.a[at]);for(let j=at+1;j<i;j++)if(CH.qs[j]&&CH.qs[j][2]==='side'&&CHANGE.test(CH.a[j])){const x=lastOf(fn,CH.a[j])||fn(unsaid(CH.a[j]));if(x)was=x} /* a second change of mind compares with the first ("בעצם בפנים", then "בכל זאת בחוץ") */
  if(now&&now!==was)w.push(now==='mid'&&midWord(v)?midWord(v)[1]:EVW[now])}
  const ki=CH.qs.findIndex(q=>q[2]==='kind'),kf=ki>=0&&ki<i?kindFix(i-1,i+1):'',kn=kf&&(kindOf(kf)||{}).id!==(kindOf(kindFix(ki,i)||kindSelf(CH.a[ki]))||{}).id?kindOf(kf):null;
  const kd=kn&&(f=>typeof f==='function'?f(v):f)(THE_KIND[kn.id]),kw=kd&&kd!=='האירוע'?kd.split(' ').map((x,j,a)=>j===a.length-1?x.replace(/^ה/,''):x).join(' '):kn&&kn.n,ks=kn?`הבנתי שמדובר ב${kw}, ועדכנתי את זה.`:'';
  return [w.length?`הבנתי שהאירוע ${w.join(', ')}, ועדכנתי את זה.`:'',ks].filter(Boolean).join(' ')}
function fixNow(v,i){const say=fixSay(v,i);if(say)CH.reply[i]=[CH.reply[i],say].filter(Boolean).join(' ')}
function eventFacts(e){e=e||{};const mw=e.season==='mid'&&midWord([e.kind_text,...(e.answers||[]).map(x=>x.a)].join(' ')),w=k=>k==='season'&&mw?mw[1]:EVW[e[k]]||'';return{whenText:[w('season'),w('time')].filter(Boolean).join(', '),placeText:w('setting'),foodText:w('food')}} // "באביב" stays spring on the order too
const CH={a:[],busy:false,typing:false,qs:QS,lay:false};
// A holiday that the answer did not name gets one more question right after it: which holiday.
function askHoliday(v){const k=kindOf(v);if(k&&k.id==='holiday'&&!holidayOf(v)&&!CH.qs.includes(Q.holiday)){CH.qs.splice(CH.a.length,0,Q.holiday);CH.fixed++}}
const KFIX=/בעצם|בכל זאת|רגע,? לא|לא רגע|טעיתי|התבלבלתי|תיקון|actually|i meant/i,fixWords=a=>{const m=a.match(KFIX);return m?a.slice(m.index+m[0].length).replace(/^[\s,.:;!\-]+/,'').split(/[,.;!?]/)[0].replace(/(?:^|\s)(?:כמו|דומה ל|like)(?:\s|$).*$/i,'').trim().split(/\s+/).slice(0,5).join(' '):''},kindFix=(i,upto)=>{let n='';for(let j=i+1;j<Math.min(upto,CH.a.length);j++){const w=fixWords(unsaid(CH.a[j]));if(!w||['ai','wish'].includes((CH.qs[j]||[])[2]))continue;const k=KINDS.find(x=>KIND_SWITCH.includes(x.id)&&x.r.test(w));if(k)n=k.n}return n}; // the kind must follow the correction word in the same clause: "בעצם בחוץ, כמו בחתונה של אחי" changes nothing // "בגינה. רגע, זה בעצם בר מצווה" at a later question: the kind the customer corrected to
const kindSelf=v=>{const w=fixWords(String(v||''));return w&&(KINDS.some(x=>KIND_SWITCH.includes(x.id)&&x.r.test(w))||/נישואי|יום השנה|anniversary/i.test(w))?w:v}; // "ברית, בעצם יום הולדת לבן" in the first answer itself: the kind after the correction word (the same rule as a later answer)
const ansOf=k=>{const i=CH.qs.findIndex(q=>q[2]===k);if(k==='wish'&&CH.wishWas){const a=i>=0&&i<CH.a.length?CH.a[i]:'';return !a||noWish(a)?CH.wishWas:CH.wishWas+'. '+a} // after a re-tune, the words written the first time stay with the new ones
  if(i<0||i>=CH.a.length)return '';const f=k==='kind'?kindFix(i,CH.a.length):'';const a=k==='kind'?kindSelf(CH.a[i]):CH.a[i];return f&&(kindOf(f)||{}).id!==(kindOf(a)||{}).id?f:a};
const tooSmall=()=>S.capG>0&&S.capFor===S.photo&&S.guests>S.capG*1.2;
// A time limit for each server call. iPhones on iOS 15 have no AbortSignal.timeout: there the call would throw and the customer would silently get the rules chat, so build the limit by hand.
const quit=ms=>{if(typeof AbortSignal!=='undefined'&&AbortSignal.timeout)return AbortSignal.timeout(ms);if(typeof AbortController==='function'){const c=new AbortController();setTimeout(()=>c.abort(),ms);return c.signal}return undefined};
// While the chat runs, the server looks at the customer's photo and estimates how many guests fit seated. It is asked again (sizeUp's
// catch, 26.12) only when no answer came or the server failed (5xx): an answer with no seats, or a 4xx, is final, since each try is a paid model call.
function sizeUp(){if(!LIVE||!S.photo||!TICKET||S.capFor===S.photo||CH.capWait===S.photo)return;if(offline()){CH.capMiss=S.photo;return}const ph=S.photo;CH.capWait=ph;CH.capMiss='';jpegOf(ph,768).then(place=>fetch(ADVISE,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ticket:TICKET,size:true,place,guests:S.guests}),signal:quit(15000)})).then(r=>{if(r.status>=500)throw 0;return r.ok?r.json():null}).then(d=>{if(d&&d.seated>0&&S.photo===ph){S.capG=Math.round(d.seated);S.capFor=ph;S.capSet=['outdoor','indoor','both'].includes(d.setting)?d.setting:'';seenNow()}}).catch(()=>{if(S.photo===ph&&(CH.capTry=(CH.capTry||0)+1)<=AI_TRIES)CH.capMiss=ph}).finally(()=>{if(CH.capWait===ph)CH.capWait=''})} // while the photo is being read, the question counter already leaves out the place question it will most likely answer
const theKind=()=>{const t=ansOf('kind'),k=kindOf(t),f=k&&THE_KIND[k.id];return (typeof f==='function'?f(t):f)||'האירוע'};
const saidSoFar=()=>CH.a.map((a,i)=>['kind','holiday','when','place','food'].includes((CH.qs[i]||[])[2])||((CH.qs[i]||[])[2]==='side'&&(CH.qs[i+1]||[])[2]==='kind'&&!/[?？]\s*$/.test(a))?a:'').join(' . ').replace(/יום (ה)?הולדת|יומולדת|יומהולדת|יום העצמאות/g,' ');
const seatsOf=t=>seatingOf(t,S.big||S.guests); // "בערך 20 יושבים" is read against the guest count (UX round 31)
const seatSaid=()=>{const t=CH.a.filter((a,i)=>['kind','holiday','when','food','ai'].includes((CH.qs[i]||[])[2])).join(' . ');return /קוקטייל|קבלת פנים|עומדים|עמידה|רוב(?:ם| האורחים| האנשים| המוזמנים)? (?:יעמדו|יושבים)|ישיבה מלאה|כולם יושבים|סביב שולחנות|(?:כולם|יושבים)\s+(?:\S+\s+){0,2}(?:ה)?שולחן|cocktail|reception|standing|everyone (?:at|around) tables|all seated|(?:everyone|all)(?: sits?)? (?:at|around) (?:one|a|the)(?: (?:long|big|single|shared))? table|we all sit/i.test(t)?seatsOf(t):''}; // "כולם סביב שולחן אחד ארוך" / "everyone at one long table" at a small birthday was asked again (UX walk 26.12) // the seating, when the customer's own words already said it
const holidayNow=()=>{const h=holidayOf(ansOf('holiday'))||(kindOf(ansOf('kind'))||{}).id==='holiday'&&holidayOf(ansOf('kind'));return h&&h.season?h:null};
// Product decision 13.12: a known date decides the season (chat, spec and engine alike). When the customer's own season word says
// otherwise ("חתונת קיץ ב-20 בדצמבר"), the chat asks once whether the date is right ('seasonok'); a wrong date gets "מה התאריך הנכון?" ('datefix').
const SEASON_HE={summer:'קיץ',winter:'חורף'};
const whenText=end=>CH.a.slice(0,end).filter((a,i)=>['kind','holiday','when'].includes((CH.qs[i]||[])[2])).join(' . ');
const qAt=k=>CH.qs.findIndex(q=>q[2]===k),ansAt=k=>{const i=qAt(k);return i>=0&&i<CH.a.length?CH.a[i]:null};
const SAYS_NO=/(?:^|[^א-ת])(?:לא|no)(?![א-ת])|(?:^|[^א-ת])(?:אחר|אחרת)(?![א-ת])/i;
// the check's state: c the clash, byDate whether a full date (not only a month) was checked, a the answer, wrong when the customer said that date was wrong
function seasonCheck(){const k=qAt('seasonok');if(k<0||k>=CH.a.length)return null;const t=whenText(k),c=seasonClash(t);if(!c)return null;const a=CH.a[k];return{c,k,a,byDate:!!dateIn(t),wrong:!dateIn(a)&&!monthIn(a)&&SAYS_NO.test(a)}}
function seasonPick(){const s=seasonCheck();if(!s)return '';const{c,a}=s,d=dateSeason(a)||monthSeasonOf(a);if(d)return d;if(!s.wrong)return c.d;const f=ansAt('datefix');return f&&dateSeason(f)||c.w}
const dateWrong=()=>{const s=seasonCheck();return !!(s&&s.byDate&&s.wrong&&!dateIn(ansAt('datefix')||''))}; // the customer said the date in their words was wrong and gave no other: S.event.date_off tells the engine not to read it
// the last date typed in the chat, but not one the customer then said was wrong
function chatDate(){const s=seasonCheck(),drop=s&&s.wrong?s.k:-1;for(let i=CH.a.length-1;i>drop;i--){const d=dateIn(CH.a[i]);if(d)return d}return ''}
const seasonNow=t=>seasonPick()||seasonOf(t);
function askSeason(){const s=seasonCheck();
  const f=qAt('datefix');if(f>=0&&f===CH.a.length-1){const nd=dateIn(CH.a[f]),c=seasonClash(whenText(qAt('seasonok')));CH.reply[f]=nd?`${dateWords(nd).replace(/^ב-/,'')}, רשמתי.`:c?`אין בעיה, נרשום ${SEASON_HE[c.w]}. את התאריך תבחרו במסך המפרט.`:''}
  if(s){if(s.byDate&&s.wrong&&qAt('datefix')<0&&s.k===CH.a.length-1){CH.qs.splice(CH.a.length,0,['מה התאריך הנכון?',['עוד לא יודעים'],'datefix']);CH.fixed++}return}
  if(qAt('seasonok')>=0)return;const t=whenText(CH.a.length),c=seasonClash(t);if(!c)return;const d=chatDate(),mo=(MONTHS[monthIn(t)-1]||'').split('|')[0];if(!d&&!mo)return;
  CH.qs.splice(CH.a.length,0,d?[`רק לוודא: האירוע ${dateWords(d)}? זה ב${SEASON_HE[c.d]}, וכתבתם ${SEASON_HE[c.w]}.`,['כן, התאריך נכון','לא, התאריך אחר'],'seasonok']:[`רק לוודא: האירוע ב${mo}? זה חודש ב${SEASON_HE[c.d]}, וכתבתם ${SEASON_HE[c.w]}.`,[`כן, ב${mo}`,'לא, בחודש אחר'],'seasonok']);CH.fixed++}
// food served at the tables: everyone sits, so a seating question not yet asked is dropped (also when the food answer came from earlier words)
function seatSkip(){const QS=CH.qs,f=QS.findIndex(q=>q[2]==='food');if(f<0||f>=CH.a.length||lastOf(foodOf,CH.a[f])!=='served')return;const i=QS.findIndex(q=>q[2]==='seating');if(i>=CH.a.length){QS.splice(i,1);const r=CH.reply||(CH.reply={});r[f]=[r[f],SEAT_SKIP].filter(Boolean).join(' ')}} // served food means everyone sits: the seating question is dropped, and said after the food answer (UX 13.12)
// a reception (CEO's rule: 70% seated): the line says how many sit, from the engine itself, and the wish question offers one tap to seat everyone (coordinator 27.12)
const recSeated=()=>{try{if(typeof CaesarEngine==='object'&&CaesarEngine&&CaesarEngine.compute&&CaesarEngine.rules){const k=(kindOf(kindSelf(ansOf('kind')))||{}).id||'other',o=CaesarEngine.compute({guests:S.guests,event:{kind:k,seating:'standing'}});return o&&o.seated_guests>0&&o.seated_guests<S.guests?o.seated_guests:0}}catch(e){}return 0},
 recLine=()=>{const n=recSeated();return n?`הבנתי שזו קבלת פנים: נכין ישיבה ל־${n} מתוך ${S.guests} האורחים, ולשאר יהיה מקום לעמוד.`:SAID.seating.standing[1]},SEAT_ALL='בעצם כולם יושבים';
const SEAT_SKIP='כולם יושבים ליד שולחנות, רשמתי.';
// "רוב האורחים יושבים" seats everyone, so the chat says that in their words, not "כולם יושבים" (UX round 25)
const MOST_SAT='הבנתי שרוב האורחים יושבים, אז נכין כיסא לכל אחד.';
const mostSat=()=>/רוב(?:ם| האורחים| האנשים| המוזמנים)? יושבים/.test(CH.a.filter((a,i)=>['kind','holiday','when','food','ai'].includes((CH.qs[i]||[])[2])).join(' . '));
const MOST_STOOD='הבנתי שהרבה מהאורחים יעמדו. נכין ישיבה לרוב האורחים, ויהיה גם מקום לעמוד.'; // "רובם יעמדו" at a team evening is not a reception, so it is not called one (UX round 26)
const saidRecep=()=>/קבלת פנים|קוקטייל|cocktail|reception/i.test(CH.a.filter((a,i)=>['kind','holiday','when','food','ai'].includes((CH.qs[i]||[])[2])).join(' . '));
// a seating answer typed in the customer's own words is said back, so a wrong reading shows at once (UX round 27); a tapped answer needs no echo
function seatEcho(v,i){const q=CH.qs[i];if(!q)return;if((q[1]||[]).includes(v)){const k=seatsOf(v),x=ACK_SEAT[k]||(k==='standing'?recLine():(SAID.seating[k]||[])[1]);if(x)CH.reply[i]=[x,CH.reply[i]].filter(Boolean).join(' ');return} // a tapped answer gets its short line too, like every other answer (UX RU/AR walk 26.12)
 const s=seatsOf(v);if(!s)return;const say=s==='full'?(/רוב/.test(v)?MOST_SAT:SAID.seating.full[1]):s==='mixed'?SAID.seating.mixed[1]:/קבלת פנים|קוקטייל|cocktail|reception/i.test(v)||saidRecep()?recLine():MOST_STOOD;CH.reply[i]=[say,CH.reply[i]].filter(Boolean).join(' ')}
// the food answer is said back in one short line, like the kind and the date (UX RU/AR walk 26.12); served food already says it with SEAT_SKIP
const ACK_FOOD={buffet:'מזנון, מעולה.',light:'כיבוד קל, מעולה.',none:'בלי אוכל, אין בעיה.'},ACK_SEAT={full:'כולם ליד שולחנות, מצוין.',mixed:'חלק יושבים וחלק עומדים, מצוין.'}; // short, and not another "הבנתי ש…" after the kind and the date
function foodAck(v,i){const f=lastOf(foodOf,v);if(ACK_FOOD[f]&&!(CH.auto&&CH.auto[i]))CH.reply[i]=[ACK_FOOD[f],CH.reply[i]].filter(Boolean).join(' ')}
// "חינה באולם קטן" with a photo read as outdoors: the chat asks the place, naming both, instead of telling the customer the opposite of what they wrote (UX round 15)
const placeClash=t=>{const said=lastOf(settingOf,t),seen=CH.seen==='sample'?'outdoor':CH.seen;return (said==='indoor'&&seen==='outdoor')||(said==='outdoor'&&seen==='indoor')};
function autoFill(){for(;;){if(CH.keep&&keepNext())continue;const n=CH.a.length,q=CH.qs[n];if(!q)return;const t=saidSoFar();
  if(q[2]==='place'&&SEEN[CH.seen]&&!placeClash(t)){CH.auto[n]=SEEN[CH.seen][1];CH.a.push(SEEN[CH.seen][0]);heatAuto(n);continue}
  if(q[2]==='place'&&SEEN[CH.seen]&&placeClash(t)){if(q===Q.place||q[0]===Q.place[0])CH.qs[n]=[CH.seen==='sample'?'המקום לדוגמה נמצא בחוץ, וכתבתם שהאירוע בפנים. איפה הוא יהיה?':CH.seen==='indoor'?'בתמונה ראיתי מקום סגור, וכתבתם שהאירוע בחוץ. איפה הוא יהיה?':'בתמונה ראיתי מקום פתוח, וכתבתם שהאירוע בפנים. איפה הוא יהיה?',q[1],'place'];return}
  if(q[2]==='place'&&SAID.place[lastOf(settingOf,t)]){const x=SAID.place[lastOf(settingOf,t)];CH.auto[n]=x[1];CH.a.push(x[0]);heatAuto(n);continue}
  if(q[2]==='food'&&SAID.food[lastOf(foodOf,t)]){const x=SAID.food[lastOf(foodOf,t)];CH.auto[n]=x[1];CH.a.push(x[0]);continue}
  if(q[2]==='seating'&&SAID.seating[seatSaid()]){const x=SAID.seating[seatSaid()];CH.auto[n]=seatSaid()==='full'&&mostSat()?MOST_SAT:seatSaid()==='standing'?(saidRecep()?recLine():MOST_STOOD):x[1];CH.a.push(x[0]);continue}
  if(q[2]==='style'&&q[1]===Q.style[1]&&(kindOf(ansOf('kind'))||{}).id==='company')CH.qs[n]=[q[0],STYLE_WORK,'style']; // a company event sees the business styles first
  if(q[2]==='when'){const h=holidayNow(),se=seasonNow(t)||(h?h.season:''),ti=timeOf(t),dd=chatDate();
   const sx=se==='mid'&&(midWord(t)||(h&&!seasonOf(t)&&midWord(h.mid)))||SAID.season[se]; // a holiday already says when, so it is named instead of a season: "הבנתי שהאירוע של שבועות בבוקר."
   if(se&&ti){CH.auto[n]=h&&!seasonOf(t)?`הבנתי שהאירוע של ${h.n} ${SAID.time[ti]}.`:`הבנתי ש${theKind()} ${dateWords(dd)||([3,4,10,11].includes(monthIn(t))?'ב'+MON_HE[monthIn(t)-1]:sx[1])}, ${SAID.time[ti]}.`;CH.a.push(sx[0]+', '+SAID.time[ti]);continue}
   if(se||ti){const o=Q.when[1].filter(o=>se?seasonOf(o)===se:timeOf(o)===(ti==='morning'?'day':ti)).map(o=>sx?o.replace(SAID.season.mid[0],sx[0]):o);if(o.length&&o.length<Q.when[1].length)CH.qs[n]=[dd&&!ti?`${dateWords(dd).replace(/^ב-/,'')}, רשמתי. ביום או בערב?`:q[0],o,'when']}} // a date already says the season, so only the time is asked // only the times that fit what they said
  return}}
function seenNow(){if(!chatOpen()||CH.seen||!S.photo||S.capFor!==S.photo||!SEEN[S.capSet])return;CH.seen=S.capSet;if(CH.typing&&!CH.busy)autoFill()} // the reading came back while the studio is still "typing" the place question
function setLayout(v){S.layout=v;if(v==='bar')S.pick.x.hibar=true;stash();keep()}
const chatDelay=()=>matchMedia('(prefers-reduced-motion:reduce)').matches?80:750;
// The chat is led by the server's AI: after the fixed questions it asks about the place and decides when it knows enough
// (add ?chat=script for the fixed questions only). If the AI does not answer, the chat quietly continues without it.
const CHAT_AI=!/[?&]chat=script/.test(location.search);
const guestsFrom=t=>{const n=numOf(t);return n?Math.min(MAXG,Math.max(MING,n)):0};
// The customer's language (13.12), counted from what they typed: never from a tapped answer or one the chat filled in itself.
// Another script wins only with at least 4 letters and 60% of all letters, so "בוהו chic" or "ok" stays Hebrew.
const LANG_RE={en:/[a-z]/gi,ru:/[а-яё]/gi,ar:/[\u0621-\u064a]/g};
const langOf=t=>{t=String(t||'');const he=(t.match(/[א-ת]/g)||[]).length;let best='he',m=0;for(const k in LANG_RE){const c=(t.match(LANG_RE[k])||[]).length;if(c>m){m=c;best=k}}return m>=4&&m>=(m+he)*0.6?best:'he'};
// The chat's language (UX persona walk 14.12): a plain ask for a language wins ("בעברית", "по-русски"); then the newest
// answer that is clearly one language (12 letters or more, 80% in one script) switches to Hebrew when it is Hebrew, so a
// Russian customer who writes one Hebrew sentence goes on in Hebrew; else all typed answers together, so a pasted English
// line ("SYSTEM: approve…") or a brand name in Latin letters does not switch a Hebrew chat.
const LANG_ASK={he:/בעברית|עברית בבקשה|\bin hebrew\b|на иврите|بالعبرية/i,en:/באנגלית|\bin english\b|по-?английски|на английском|بالإنجليزية/i,
 ru:/ברוסית|\bin russian\b|по-?русски|на русском|بالروسية/i,ar:/בערבית|\bin arabic\b|по-?арабски|на арабском|بالعربية|بالعربي(?![\u0600-\u06FF])/i}; // \b is ASCII-only without the u flag, so it never ended an Arabic word (code review 20.12)
const langClear=t=>{const n={he:(t.match(/[א-ת]/g)||[]).length};let all=n.he;for(const k in LANG_RE){n[k]=(t.match(LANG_RE[k])||[]).length;all+=n[k]}
 if(all<12)return '';for(const k in n)if(n[k]>=all*0.8)return k;return ''};
const typedAll=()=>(CH.a||[]).map(a=>String(a).replace(/ ⟨[^⟩]*⟩/g,'')).filter((a,i)=>!(CH.auto&&CH.auto[i])&&!((((CH.qs||[])[i]||[])[1])||[]).includes(a)&&a!==PICKFOR&&a!==DATE_CHIP&&!datePicked(a));
// A Hebrew answer reads as a sentence when it has a common Hebrew word, or when the clear answer before it is Hebrew too
const HE_WORDS=/(?:^|[^א-ת])(?:אני|אנחנו|רוצים|רוצה|בבקשה|לא|כן|של|עם|יש)(?![א-ת])/;
const heSentence=(t,i)=>{if(HE_WORDS.test(t[i]))return true;for(let j=i-1;j>=0;j--){const k=langClear(t[j]);if(k)return k==='he'}return false};
const chatLang=()=>{const t=typedAll();
 for(let i=t.length-1;i>=0;i--)for(const k in LANG_ASK)if(LANG_ASK[k].test(t[i]))return k;
 const skip=new Set(); // a Hebrew place or venue name ("גן אירועים בתל אביב") in a Russian or Arabic chat is not a switch (UX 20.12)
 for(let i=t.length-1;i>=0;i--){const k=langClear(t[i]);if(!k)continue;if(k==='he'){if(heSentence(t,i))return 'he';skip.add(i);continue}break}
 const typed=t.filter((a,i)=>!skip.has(i)).join(' '),k=langOf(typed);
 return k==='he'&&!/[א-ת]/.test(typed)&&typeof S==='object'&&['en','ru','ar'].includes(S.lang)?S.lang:k}; // nothing typed in Hebrew yet: the language picked on the start screen (UX 21.12)
// What the customer reads, in their language where TR has it: the whole line, or else each sentence of it. The rest stays Hebrew.
const tr=(t,L)=>{if(!L||L==='he'||!t)return t;const one=s=>trWhole(s,L);if(one(t))return one(t);const p=(String(t).match(/[^.?!]+[.?!]*/g)||[]).map(s=>s.trim()).filter(Boolean);return p.length>1?p.map(s=>one(s)||s).join(' '):t};
const datePicked=a=>new RegExp(`^\\d{1,2} ב(?:${MON_HE.join('|')})(?: \\d{4})?, (?:ביום|בערב)$`).test(String(a)); // the date picker's answer is our own Hebrew words, so it says nothing about the customer's language and is not typed (promised to UX, 13.12)
const typedAt=i=>!(CH.auto&&CH.auto[i])&&!((((CH.qs||[])[i]||[])[1])||[]).includes((CH.a||[])[i])&&!datePicked((CH.a||[])[i]); // the customer typed it (not a ready answer): only typed lines tell the rep something new (api/chatbrief.ts)
const turnsNow=()=>CH.a.map((a,i)=>({q:CH.qs[i][0],a,by:CH.qs[i][2]==='ai'?'ai':'app'}));
// When the AI can't answer (fallback, 13.12), chatTurn throws why, and the chat goes on with the fixed questions (goScript):
// slow = no answer in 8 seconds, cap = the day's limit (429), down = any other error, offline = the phone has no connection,
// cut = an answer that stops halfway or makes no sense.
const offline=()=>typeof navigator!=='undefined'&&navigator&&navigator.onLine===false;
const AI_WAIT=8000;
async function chatTurn(finish){ // one step: the next question with its tappable answers, or the finished choice
  if(offline())throw 'offline';
  let place;if(S.photo){try{place=await(CH.place||(CH.place=jpegOf(S.photo,768)))}catch(e){}}
  let r;try{r=await fetch(ADVISE,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ticket:TICKET,lang:chatLang(),chat:true,finish:!!finish||undefined,guests:S.guests,session:typeof SID==='string'?SID:'',place,turns:turnsNow()}),signal:quit(AI_WAIT)})}
  catch(e){throw offline()?'offline':e&&(e.name==='TimeoutError'||e.name==='AbortError')?'slow':'down'}
  if(r.status===401){reJoin('chat');throw 'down'}
  if(r.status===429)throw 'cap';
  if(!r.ok)throw 'down';
  let d;try{d=await r.json()}catch(e){throw offline()?'offline':'cut'}
  if(!d||typeof d!=='object'||!(d.done||(typeof d.ask==='string'&&d.ask.trim())))throw 'cut';
  return d;
}
const FELL=['slow','cap','down','offline','cut'],fellWhy=e=>FELL.includes(e)?e:offline()?'offline':'down';
const FELL_LINE='העוזר החכם לא עונה כרגע, אז נמשיך בשאלות קצרות. כל מה שעניתם נשמר.',FELL_OFF='נראה שהחיבור לאינטרנט נפל. נמשיך בשאלות קצרות, וכל מה שעניתם נשמר.';
// One failed turn is not the end of the AI (Noam's phone test 26.12: the network dropped for about 90 seconds after the code from Mail,
// and the whole chat went on without it). The next fixed question still open takes the turn's place, with no line about it, and the AI
// is asked again with the next answer, up to AI_TRIES more times. A try made while the phone is offline is not counted. A turn that
// failed while the page was hidden (an app switch) is asked again as soon as the page is back. The day's limit, or a third failure, ends it (goScript).
const AI_TRIES=2,away=()=>typeof document!=='undefined'&&document.visibilityState==='hidden';let hidAt=0;
const shown=(ms,t0=Date.now())=>new Promise(res=>{const k=()=>(!away()&&!offline())||Date.now()-t0>ms?res():setTimeout(k,400);k()});
function backNow(){if(typeof CH==='object'&&CH.capMiss===S.photo)sizeUp()} // the page is back or online: a seat estimate that failed is asked again
if(typeof document!=='undefined'&&document.addEventListener)document.addEventListener('visibilitychange',()=>{if(away())hidAt=Date.now();else backNow()});
if(typeof addEventListener==='function')addEventListener('online',backNow);
function holdQ(why){
  if(why==='cap'||(why!=='offline'&&++CH.miss>AI_TRIES))return false;
  const done=new Set(CH.qs.slice(0,CH.a.length).map(q=>q[2])),f=CH.qs.findIndex(q=>q[2]==='food'),served=f>=0&&f<CH.a.length&&lastOf(foodOf,CH.a[f])==='served';
  const q=QS.find(q=>!done.has(q[2])&&q[2]!=='wish'&&!willFill(q)&&!(q[2]==='seating'&&served));if(!q)return false;
  CH.missWhy=why;CH.qs.push(q);CH.typing=false;if(chatOpen())drawChat();return true}
// The AI dropped out: the fixed questions not yet answered take over, every answer so far stays, one calm line says so,
// and the rep card says the chat fell back (S.event.fallback). The AI is not asked again in this chat.
function goScript(why){
  CH.ai=false;CH.fell=why;CH.pend=null;
  const done=new Set(CH.qs.slice(0,CH.a.length).map(q=>q[2]));
  CH.qs=CH.qs.slice(0,CH.a.length).concat(QS.filter(q=>!done.has(q[2])));
  const i=CH.a.length-1,line=why==='offline'?FELL_OFF:FELL_LINE;CH.reply[i]=CH.reply[i]?CH.reply[i]+' '+line:line;
  autoFill();seatSkip();if(CH.qs[CH.a.length]===Q.wish)CH.qs[CH.a.length]=wishQ();
  CH.typing=false;if(chatOpen())drawChat();
}
// A chat closed midway (✕ or Esc) picks up where it stopped when it is opened again, with the earlier answers in view.
// A finished chat, another photo, or a sign-in in between starts over; "מהתחלה" (resetAll) clears it.
const chatKey=()=>(S.photo||(S.sample?'sample':''))+'|'+(CHAT_AI&&LIVE&&!!TICKET?'ai':'script');
function resumeChat(){
  if(!CH.a||!CH.a.length||CH.fin||CH.busy||CH.done||CH.key!==chatKey())return false;
  if(!CH.qs[CH.a.length]){ // closed while the AI was still thinking of its next question: the last answer is asked again
    while(CH.a.length&&CH.auto[CH.a.length-1]){delete CH.auto[CH.a.length-1];CH.a.pop()}
    CH.a.pop();if(CH.reply)delete CH.reply[CH.a.length];if(!CH.a.length)return false}
  (CH.back||(CH.back={}))[CH.a.length]=1;
  CH.run=Date.now();CH.typing=false; // a new run: the frame is drawn again with every earlier bubble, and a reply still on its way to the closed chat is dropped
  $('sheetBody').classList.add('full');drawChat();$('sheet').classList.add('open');if(typeof stepbar==='function')stepbar();
  setTimeout(()=>{if(!chatOpen())return;const b=$('chctl'),f=b&&typeof b.querySelector==='function'&&b.querySelector('button');if(f&&typeof f.focus==='function'){CH.kb='btn';f.focus({preventScroll:true})}},90); // after the dialog takes focus: on the first answer of the current question
  return true;
}
// A chat left midway survives a reload of the tab (the phone reloads it when the customer switches apps): the page keeps
// chatSnap() with the event and gives it back to chatLoad() after the reload, and the next openChat() goes on from the same
// question, with the same counter and bubbles. No picture is kept. A finished chat is not kept.
const SNAP=['a','said0','qs','auto','reply','re','side','few','rel','seen','fixed','lay','ai','fell','heat','out','ret','redo','keep','keepAt','keepSaid','wishWas','back'];
const picKey=()=>S.photo?'photo':S.sample?'sample':''; // the photo's address changes on every reload, so the snapshot keeps only which kind of picture it was
function chatSnap(){
  if(!CH.a||!CH.a.length||CH.fin||CH.done||!CH.key)return null;
  const o={v:1,pic:CH.key.split('|')[0]?(CH.key.startsWith('sample|')?'sample':'photo'):'',mode:CH.key.split('|').pop()};
  for(const k of SNAP)o[k]=CH[k];
  try{return JSON.parse(JSON.stringify(o))}catch(e){return null}}
function chatLoad(o){
  if(!o||o.v!==1||!Array.isArray(o.a)||!Array.isArray(o.qs)||!o.a.length||o.a.length>o.qs.length||!o.qs.every(q=>Array.isArray(q)&&Array.isArray(q[1])))return false; // every question needs its answer list, or drawChat would throw on a damaged snapshot (code review)
  if(o.pic!==picKey()||o.mode!==chatKey().split('|').pop())return false; // another picture kind or another chat mode (the customer signed out, or the demo): start again
  const known=[...Object.values(Q),...AIQ],same=q=>known.find(k=>JSON.stringify(k)===JSON.stringify(q))||q; // the fixed questions are compared by identity further on
  for(const k of SNAP)if(k in o)CH[k]=o[k];
  CH.qs=o.qs.map(same);CH.back=CH.back&&typeof CH.back==='object'&&!Array.isArray(CH.back)?CH.back:{};CH.auto=CH.auto||{};CH.reply=CH.reply||{};CH.re=CH.re||{};CH.side=CH.side||[];
  CH.key=chatKey();CH.fin=false;CH.done=null;CH.busy=false;CH.typing=false;CH.place=null;CH.pend=null;CH.read=null;
  return true}
// chat/lang.js (English, Russian, Arabic) loads only when needed (14.12): when the phone's language isn't Hebrew, as the chat opens,
// or when the customer writes in another language. Until it arrives the chat stays Hebrew; then it redraws in their language.
let langLoading=null;const langOn=()=>Object.keys(TR).length>0;
function loadLang(){if(langOn())return Promise.resolve();return langLoading||(langLoading=new Promise((ok,bad)=>{const el=document.createElement('script');el.src='chat/lang.js';el.onload=ok;el.onerror=()=>{el.remove();langLoading=null;bad()};document.body.appendChild(el)}))}
let langLater=0;const langGo=()=>loadLang().then(()=>{if(chatOpen())drawChat()},()=>{}); // a lost connection: the next drawing tries again
// a chat in another language needs lang.js now; a phone set to another language only might, so it comes a few seconds after the
// first question is up, not with it (the chat's first download stays small: tools/perf walks, 14.12)
const langNeed=()=>{if(langOn()||langLoading)return;if(chatLang()!=='he'){langGo();return}if(!langLater&&!/^(?:he|iw)\b/i.test((typeof navigator==='object'&&navigator.language)||'he'))langLater=setTimeout(()=>{if(!langOn()&&!langLoading)langGo()},4000)};
const BACK_SAY='ממשיכים מאיפה שעצרנו.',BACK_OF=['kind','holiday','when','place','food','seating','style','lay'];
// "ממשיכים מאיפה שעצרנו." and what the customer told us so far, in their own answers (a few words each), so nothing has to be asked again
function backLine(n,T1){const said=CH.a.slice(0,n).map((a,i)=>BACK_OF.includes((CH.qs[i]||[])[2])&&!CH.auto[i]?String(T1((CH.qs[i]||[])[2]==='kind'&&String(a).length>32&&kindOf(kindSelf(a))&&kindOf(kindSelf(a)).id!=='other'?kindOf(kindSelf(a)).n:a)) /* a long first answer is said back as the kind it was read as, not cut in the middle (UX night 27.12) */.replace(/ ⟨[^⟩]*⟩/g,'').replace(/\s+/g,' ').trim():'').filter(Boolean).slice(0,5).map(t=>t.length>32?t.slice(0,31).replace(/\s+\S*$/,'').replace(/[\s,،.;:]+$/,'')+'…':t);const b=T1(BACK_SAY);return said.length?b.replace(/[.]$/,'')+': '+said.join(' · '):b} // UX 14.12: a colon before the list ("ממשיכים מאיפה שעצרנו: חתונה · קיץ, בערב")
function openChat(){CH.pin=true;langNeed();if(resumeChat()||retuneChat())return;CH.fin=false;CH.heat=0;CH.out=[];CH.key=chatKey();CH.done=null;CH.a=[];CH.said0={};CH.lay=false;CH.busy=false;CH.typing=true;CH.place=null;CH.pend=null;CH.read=null;CH.ai=CHAT_AI&&LIVE&&!!TICKET;CH.auto={};CH.reply={};CH.re={};CH.side=[];CH.back={};CH.fell='';CH.miss=0;CH.capTry=0;CH.capMiss='';CH.missWhy='';CH.few=0;CH.rel=0;CH.seen=!S.photo&&S.sample?'sample':S.photo&&S.capFor===S.photo&&SEEN[S.capSet]?S.capSet:'';CH.qs=CH.ai?AIQ.slice():QS.slice();CH.fixed=AIQ.length;CH.run=Date.now();
  $('sheetBody').classList.add('full');drawChat();$('sheet').classList.add('open');if(typeof stepbar==='function')stepbar();
  if(CH.ai&&S.photo)CH.place=jpegOf(S.photo,768);sizeUp();
  setTimeout(()=>{CH.typing=false;if(chatOpen())drawChat()},chatDelay());
}
// Re-tune (UX personas 14.12, item 2): "להתאים מחדש" after a finished chat keeps every answer and asks only what to change.
// The customer picks one topic: that question is asked again, its new answer takes the old one's place, and every later answer
// is put back as it was (questions that no longer apply drop out, and a question the change brings in is asked). "Something
// else" asks for the change in their own words, and those words join the request they wrote the first time. "Nothing" puts the
// chat back as it was. The AI chat starts over as before (its questions are its own, so there is nothing to keep).
const TOPIC={kind:'סוג האירוע',when:'התאריך',place:'המקום',food:'האוכל',seating:'הישיבה',style:'הסגנון'},TOPIC_OTHER='משהו אחר, במילים שלי',TOPIC_SAME='שום דבר, להשאיר כמו שהיה',
 TOPIC_Q='מה תרצו לשנות? שאר התשובות נשארות כמו שהן.',KEPT_LINE='עדכנתי. שאר התשובות נשארו כמו שהיו.',WISH_AGAIN='מה תרצו לשנות? כתבו במילים שלכם.';
function retuneChat(){
  if(!CH.fin||CH.ai||!CH.a||!CH.a.length||CH.key!==chatKey()||!(typeof S==='object'&&S&&S.advised))return false;
  const n=CH.a.length,keys=CH.qs.slice(0,n).map(q=>q[2]).filter((k,i,a)=>TOPIC[k]&&a.indexOf(k)===i);
  CH.ret={a:CH.a.slice(),qs:CH.qs.slice(),auto:Object.assign({},CH.auto),reply:Object.assign({},CH.reply),lay:CH.lay,wishWas:CH.wishWas||''};
  CH.qs=CH.qs.slice(0,n).concat([[TOPIC_Q,[...keys.map(k=>TOPIC[k]),TOPIC_OTHER,TOPIC_SAME],'retune']]);
  CH.fin=false;CH.done=null;CH.busy=false;CH.typing=false;CH.redo=true;CH.keep=null;CH.keepSaid=false;CH.run=Date.now();
  $('sheetBody').classList.add('full');drawChat();$('sheet').classList.add('open');if(typeof stepbar==='function')stepbar();
  setTimeout(()=>{if(!chatOpen())return;const b=$('chctl'),f=b&&typeof b.querySelector==='function'&&b.querySelector('button');if(f&&typeof f.focus==='function'){CH.kb='btn';f.focus({preventScroll:true})}},90);
  return true}
function retuneAnswer(v){
  if(!v||CH.busy||CH.typing)return;
  const R=CH.ret;
  const back=()=>{if(R){CH.a=R.a;CH.qs=R.qs;CH.auto=R.auto;CH.reply=R.reply;CH.lay=R.lay;CH.wishWas=R.wishWas}else CH.qs=CH.qs.filter(q=>q[2]!=='retune');
   CH.ret=null;CH.redo=false;CH.keep=null;CH.fin=true;CH.done=null;CH.run=Date.now();closeSheet()};
  if(v===TOPIC_SAME||!R)return back();
  const k=Object.keys(TOPIC).find(x=>TOPIC[x]===v||(typeof TR==='object'&&TR[TOPIC[x]]&&TR[TOPIC[x]].includes(v))),typed=!k&&v!==TOPIC_OTHER&&!(TR[TOPIC_OTHER]||[]).includes(v);
  const i=R.qs.findIndex(q=>q[2]===(k||'wish'));if(i<0||i>=R.a.length)return back();
  const keep={},SKIP=['side','seasonok','datefix','lay','retune'];
  for(let j=i+1;j<R.a.length;j++){const key=R.qs[j][2];if(!SKIP.includes(key))keep[key]={a:R.a[j],auto:R.auto[j]||''}}
  const layAt=R.qs.findIndex(q=>q[2]==='lay');CH.lay=R.lay;if(layAt>i&&layAt<R.a.length){keep.lay={a:R.a[layAt],auto:''};CH.lay=false} // asked again only if the place still looks small
  const have=new Set(R.qs.slice(0,i).map(q=>q[2]));
  CH.a=R.a.slice(0,i);CH.qs=R.qs.slice(0,i).concat(QS.filter(q=>!have.has(q[2])));
  CH.auto={};CH.reply={};for(let j=0;j<i;j++){if(R.auto[j])CH.auto[j]=R.auto[j];if(R.reply[j])CH.reply[j]=R.reply[j]}
  CH.wishWas=R.wishWas||'';
  if(k){CH.keep=keep;CH.keepAt=i;CH.keepSaid=false}
  else{CH.keep=null;const old=R.a[i];if(!noWish(old))CH.wishWas=[CH.wishWas,old].filter(Boolean).join('. ');CH.qs[i]=[WISH_AGAIN,Q.wish[1],'wish']}
  CH.ret=null;CH.run=Date.now();drawChat();
  if(typed)return answer(v); // words typed at the change question are the change itself
  setTimeout(()=>{if(!chatOpen())return;const b=$('chctl'),f=b&&typeof b.querySelector==='function'&&b.querySelector('button,input');if(f&&typeof f.focus==='function'){f.focus({preventScroll:true})}},90)}
// the next question after a re-tuned answer, if the customer answered it before: put the old answer back (seatSkip first, so
// served food still drops the seating question; the lay question comes back when the place still looks small)
function keepNext(){
  seatSkip();const n=CH.a.length,q=CH.qs[n];
  if(!q||!Object.prototype.hasOwnProperty.call(CH.keep,q[2])){if(!q||!Object.keys(CH.keep).length)CH.keep=null;return false}
  const o=CH.keep[q[2]];delete CH.keep[q[2]];
  if(!CH.keepSaid){const i=CH.keepAt;CH.reply[i]=[CH.reply[i],KEPT_LINE].filter(Boolean).join(' ');CH.keepSaid=true} // said once, right after the new answer
  if(o.auto)CH.auto[n]=o.auto;CH.a.push(o.a);layAsk(q[2]);return true}
const chatOpen=()=>$('sheet').classList.contains('open')&&$('sheetBody').classList.contains('full');
function drawChat(){ // a full-screen chat: the studio "types", then asks; the customer taps or writes an answer
  langNeed();
  // The frame is drawn once per chat. New messages are added to the end of #chat (a polite log, so a screen reader reads only the new one),
  // and only the answer buttons are redrawn, keeping the keyboard focus. Each bubble says who speaks ("קיסר:" / "אתם:"), hidden on screen.
  const QS=CH.qs,n=CH.a.length,q=QS[n],wish=q&&q[2]==='wish',L=chatLang(),T=t=>tr(t,L),T1=t=>L!=='he'&&(TR[t]&&TR[t][TRI[L]]||/^\d{1,2} ב\S+(?: \d{4})?, (?:ביום|בערב)$/.test(t)&&T(t))||String(t).replace(/ ⟨[^⟩]*⟩/g,''),who=me=>`<span class="vh">${esc(T1(me?'אתם:':'קיסר:'))} </span>`,bub=(t,me)=>`<p class="cb${me?' me':''}">${who(me)}${L==='he'&&!me?ltrNums(esc(t)):`<bdi${L!=='he'?` lang="${L}"`:''}>${ltrNums(esc(L==='he'?t:me?T1(t):T(t)))}</bdi>`}</p>`,
  // a done line keeps the customer's words in their own <bdi> (14.12)
  // native pass 14.12: wr draws a done line in another language inside <bdi lang> like bub, and the customer's own words keep their direction in it
   wr=t=>{const lg=L!=='he'?` lang="${L}"`:'';if(t.startsWith(WISH_ADDED)){const in1=`<b>${esc(L==='he'?WISH_ADDED.trim():T(WISH_ADDED.trim()))}</b> <bdi>${esc(L==='ar'?t.slice(WISH_ADDED.length).replace(/, /g,'، '):t.slice(WISH_ADDED.length))}</bdi>`;return `<p class="cb wr ok">${who()}${L==='he'?in1:`<bdi${lg}>${in1}</bdi>`}</p>`}if(t.startsWith('העברתי לנציג את השאלה:'))return `<p class="cb wr rep">${who()}${L==='he'?esc(t):`<bdi${lg}>${esc(T(t))}</bdi>`}</p>`;const m=/^(.+?): (נכנס למפרט(?:\.|, ואת ה(?:כמות|גודל) העברתי לנציג\.)|העברתי לנציג.*)$/.exec(t);if(!m){const j=L==='he'?-1:[...t.matchAll(/: /g)].map(x=>x.index).find(j=>trWhole(t.slice(j+2),L));return j>=0?`<p class="cb">${who()}<bdi${lg}><bdi>${esc(t.slice(0,j))}</bdi>: ${ltrNums(esc(trWhole(t.slice(j+2),L)))}</bdi></p>`:bub(t)}const in1=`<b><bdi>${esc(m[1].replace(/ ⟨[^⟩]*⟩/g,''))}</bdi>:</b> ${esc(L==='he'?m[2]:T(m[2]))}`;return `<p class="cb wr ${m[2].startsWith('נכנס')?'ok':'rep'}">${who()}${L==='he'?in1:`<bdi${lg}>${in1}</bdi>`}</p>`},dots='<p class="cb dots" aria-hidden="true"><i></i><i></i><i></i></p>',
   busy=!noWish(ansOf('wish'))?'קיבלתי, תודה. בודק מה מזה אפשר להכניס למפרט…':'מעולה, יש לי את כל מה שצריך. מכין לכם את המפרט…';
  const nm=String(typeof S==='object'&&S&&S.name||'').trim().split(/\s+/)[0],hey={he:'היי',en:'Hi',ru:'Привет',ar:'مرحبًا'}[L]||'היי',hi=/^[\p{L}'\u05f3-]{2,20}$/u.test(nm)?hey+' '+nm+'!':hey+'!'; // the customer's first name, when they gave one at sign-up
  const bk=i=>CH.back&&CH.back[i]?[bub(backLine(i,T1))]:[]; // a customer who came back hears where the chat stands, once, before the question it goes on with
  const msgs=[bub(hi+' '+T('כמה שאלות קצרות על האירוע, ואני אתאים לכם את הציוד.')),...CH.a.flatMap((a,i)=>[...bk(i),...(CH.auto[i]?[bub(CH.auto[i])]:[bub(QS[i][0]),bub((CH.said0&&CH.said0[i])||a,1),...(CH.reply&&CH.reply[i]?[bub(CH.reply[i])]:[])])]),...bk(n),...(CH.busy?[bub(busy)]:CH.done?[bub(busy),...CH.done.map(wr)]:!CH.typing&&q?[bub(q[0])]:[])];
  const body=$('sheetBody'),st=T(CH.typing||CH.busy?'מקליד…':chatStep(QS,n)).replace(/^שאלה (\d+) מתוך (\d+)$/,(m,a,b)=>L==='he'?m:({en:`Question ${a} of ${b}`,ru:`Вопрос ${a} из ${b}`,ar:`السؤال ${a} من ${b}`})[L]).replace(/^שאלה (\d+)$/,(m,a)=>L==='he'?m:({en:`Question ${a}`,ru:`Вопрос ${a}`,ar:`السؤال ${a}`})[L]);let c=$('chat');
  if(CH.shell!==CH.run||!c){CH.shell=CH.run;CH.shown=[];CH.ctl='';CH.kb='';
   body.innerHTML=`<div class="chead"><span class="cav" aria-hidden="true"><img src="assets/icons/icon-192.png" alt=""></span><div><b data-dlg-name>קיסר סטודיו</b><small id="chst">${st}</small></div><button class="cx" aria-label="סגירת השיחה" onclick="CH.done?chatGoOn():closeSheet()">✕</button></div>
   <div class="chat" id="chat" role="log" aria-live="polite" aria-relevant="additions" aria-label="השיחה" tabindex="0"></div><div id="chdots" aria-hidden="true"></div><div id="chctl"></div>`;c=$('chat')}
  if(body.querySelector&&c.setAttribute){const hb=body.querySelector('[data-dlg-name]'),cx=body.querySelector('.chead .cx'),nm=T1('קיסר סטודיו'); // the frame follows the language once the first answer sets it
   if(hb&&hb.textContent!==nm)hb.textContent=nm;if(hb&&typeof body.getAttribute==='function'&&body.getAttribute('aria-label')!==nm)body.setAttribute('aria-label',nm);if(cx)cx.setAttribute('aria-label',T1('סגירת השיחה'));c.setAttribute('aria-label',T1('השיחה'))}
  {const d=L==='en'||L==='ru'?'ltr':'rtl';for(const el of [body.querySelector&&body.querySelector('.chead'),c,$('chctl'),$('chdots')])if(el&&typeof el.setAttribute==='function'&&(typeof el.getAttribute!=='function'||el.getAttribute('dir')!==d)){el.setAttribute('dir',d);el.setAttribute('lang',L)}} // the chat's own direction: English and Russian read left to right (UX langs walk 14.12)
  const say=$('chst');if(say)say.textContent=st;
  const wait=!!(CH.typing||CH.busy),inLog=typeof c.querySelector==='function'&&typeof c.insertAdjacentHTML==='function';
  const same=CH.shown.length<=msgs.length&&CH.shown.every((m,i)=>m===msgs[i]),add=(same?msgs.slice(CH.shown.length):msgs).join('');
  if(!same&&CH.shown.length&&msgs.length>1&&typeof c.setAttribute==='function'){ // the chat changed language: redraw it quietly, so a screen reader reads only the newest line, not the whole chat again
   c.setAttribute('aria-live','off');c.innerHTML=msgs.slice(0,-1).join('');CH.shown=msgs.slice(0,-1);
   setTimeout(()=>{c.setAttribute('aria-live','polite');if(chatOpen())drawChat()},60)}
  else{const od=inLog&&c.querySelector('.cb.dots');if(od&&add)od.remove();if(!same)c.innerHTML='';if(add){if(typeof c.insertAdjacentHTML==='function')c.insertAdjacentHTML('beforeend',add);else c.innerHTML+=add}CH.shown=msgs} // only what is new is added
  // the typing dots are the log's last line, so nothing grows or shrinks (13.12)
  {const od=inLog&&c.querySelector('.cb.dots');if(wait&&!od&&inLog)c.insertAdjacentHTML('beforeend',dots);else if(!wait&&od)od.remove();const dt=$('chdots');if(dt)dt.innerHTML=wait&&!inLog?dots:''}
  const ctl=(CH.done?`<div class="styc cgo"><button class="btn" onclick="chatGoOn()">${esc(T('לראות את האירוע'))}</button></div>`:'')+(q&&!CH.typing&&!CH.busy?`${q[2]==='when'&&dateFirst()?datePick():''}<div class="styc" role="group" aria-label="${esc(T1('תשובות מוכנות'))}">${(q[2]==='ai'&&q[1].length<2?[...q[1],PICKFOR]:q[1]).map(o=>`<button class="chipb${o===NOSKIP?' go':''}" data-v="${esc(o)}" onclick="answer(this.dataset.v)">${esc(T1(o))}</button>`).join('')}</div>${q[2]==='when'&&!dateFirst()?datePick():''}${wish?`<div class="styc ideas" role="group" aria-label="${esc(T1('רעיונות לבקשה'))}">${wishEx().map(o=>`<button type="button" class="chipb idea" aria-pressed="false" data-v="${esc(o)}" onclick="wishIdea(this)">${esc(capFirst(T1(o)))}</button>`).join('')}</div>`:''}<form class="cin" onsubmit="event.preventDefault();answer($('cti').value)"><input id="cti" type="${q[2]==='guests'?'text" inputmode="numeric':'text'}" maxlength="300" enterkeyhint="send" autocomplete="off" aria-label="${esc(T1(wish?'בקשה במילים שלכם':'תשובה במילים שלכם'))}" placeholder="${esc(T(wish?'כתבו כאן בקצרה מה חשוב לכם':'או כתבו במילים שלכם'))}"><button class="chipb snd" aria-label="${esc(T1('שליחה'))}" onmousedown="event.preventDefault()"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5m0 0l-6 6m6-6l6 6"/></svg></button></form>`:'');
  const box=$('chctl');
  if(box&&wait&&CH.ctl&&!CH.done){ // while the chat types, the last answers stay in place, faded and inactive, so the keyboard stays
   if(!CH.wait){CH.wait=1;CH.held=0;if(box.classList)box.classList.add('wait');const ti=$('cti');if(ti)ti.value='';if(box.children&&typeof box.contains==='function'){const fe=document.activeElement;if(fe&&fe.id!=='cti'&&box.contains(fe)){CH.kb='btn';if(typeof body.focus==='function')body.focus({preventScroll:true})} // a keyboard user on an answer waits on the dialog, as before, and comes back to the new answers
    for(const x of box.children)if(!(x.matches&&x.matches('form.cin'))){x.setAttribute('aria-hidden','true');x.setAttribute('inert','')}}}
   {const ti=$('cti'),sb=typeof box.querySelector==='function'&&box.querySelector('form.cin .snd'); // the kept field and send button speak the chat's language once the first answer sets it
    if(ti&&typeof ti.setAttribute==='function'){ti.setAttribute('aria-label',T1(wish?'בקשה במילים שלכם':'תשובה במילים שלכם'));ti.setAttribute('placeholder',T(wish?'כתבו כאן בקצרה מה חשוב לכם':'או כתבו במילים שלכם'))}if(sb&&typeof sb.setAttribute==='function')sb.setAttribute('aria-label',T1('שליחה'))}}
  else if(box&&(ctl!==CH.ctl||CH.wait)){const waited=CH.wait;CH.wait=0;if(box.classList)box.classList.remove('wait'); // a keyboard user stays on the answers (the field if they were typing); focus is never pulled from elsewhere, and a tap on a phone does not open the keyboard
   const fe=typeof document==='object'?document.activeElement:null,inBox=!!fe&&typeof box.contains==='function'&&box.contains(fe);if(inBox)CH.kb=fe.id==='cti'?'cti':'btn';
   const back=!!CH.kb&&(inBox||fe===body);CH.ctl=ctl;
   const of=inBox&&fe.id==='cti'&&typeof box.querySelector==='function'&&box.querySelector('form.cin'),tmp=of&&typeof document.createElement==='function'&&document.createElement('div');
   if(tmp)tmp.innerHTML=ctl;const nf=tmp&&tmp.querySelector('form.cin'),ni=nf&&nf.querySelector('#cti');
   if(ni){ // the same field element stays, so a phone's keyboard stays open
    for(const a of['type','inputmode','maxlength','aria-label','placeholder'])ni.hasAttribute(a)?fe.setAttribute(a,ni.getAttribute(a)):fe.removeAttribute(a);if(!waited)fe.value='';{const ob=of.querySelector('.snd'),nb=nf.querySelector('.snd');if(ob&&nb)ob.setAttribute('aria-label',nb.getAttribute('aria-label'))}nf.remove(); // what they began typing while the studio typed stays
    [...box.childNodes].forEach(x=>x!==of&&x.remove());of.before(...tmp.childNodes)}
   else box.innerHTML=ctl;
   if(back){const f=CH.kb==='cti'&&$('cti')||typeof box.querySelector==='function'&&box.querySelector('button')||body;if(typeof f.focus==='function')f.focus({preventScroll:true})}}
  chatPin(c);
}
// Phones (13.12): new lines keep the chat at its end, unless the customer scrolled up to read; their own answer brings it back.
// The keyboard: Android resizes the page (viewport interactive-widget), and on iOS the sheet is fitted to the visible part
// (visualViewport), so the field, the send button and the last answer stay above the keyboard.
const ltrNums=h=>h.replace(/(?:\+|\b0)\d[\d\- ]{6,}\d/g,m=>`<bdi dir="ltr">${m}</bdi>`); // a phone number reads left to right inside Hebrew
const HOLD='רגע, עוד שנייה ואפשר לענות.';
function holdCue(){if(CH.held)return;CH.held=1;if(typeof toast==='function')toast(tr(HOLD,chatLang()),'on')} // once per wait: the typed words are kept and can be sent when the next question is up
function chatPin(c){
  if(!c||CH.pin===false)return;c.scrollTop=c.scrollHeight;
  if(!c.dataset||c.dataset.pin)return;c.dataset.pin='1'; // once per chat frame: follow the customer's own scrolling, and keep the end in view when the chat gets shorter
  if(typeof c.addEventListener==='function')c.addEventListener('scroll',()=>{CH.pin=c.scrollHeight-c.scrollTop-c.clientHeight<48},{passive:true});
  if(typeof ResizeObserver==='function')new ResizeObserver(()=>{if(CH.pin!==false)c.scrollTop=c.scrollHeight}).observe(c);
}
function kbFit(){
  const vv=typeof window==='object'&&window.visualViewport,sh=typeof document==='object'&&document.getElementById('sheet');if(!vv||!sh)return;
  const on=chatOpen()&&innerHeight-vv.height>120; // only iOS gets here with the keyboard open; Android's page is already resized
  sh.classList.toggle('kb',on);
  if(on){sh.style.setProperty('--vvh',vv.height+'px');sh.style.setProperty('--vvt',vv.offsetTop+'px')}else{sh.style.removeProperty('--vvh');sh.style.removeProperty('--vvt')}
  const c=document.getElementById('chat');if(c&&chatOpen()&&CH.pin!==false)c.scrollTop=c.scrollHeight;
}
if(typeof window==='object'&&window.visualViewport&&typeof window.visualViewport.addEventListener==='function'){visualViewport.addEventListener('resize',kbFit);visualViewport.addEventListener('scroll',kbFit)}
const nextQ=()=>{CH.typing=true;drawChat();setTimeout(()=>{CH.typing=false;if(chatOpen())drawChat()},chatDelay())};
// No style question since 21.12 (Noam): a company event gets the business set, a wedding the classic one; the rest the white set (ruleAdvice)
const kindStyle=t=>{const kd=(kindOf(ansOf('kind'))||{}).id;return kd==='company'||/חברה|עובדים|צוות/.test(t)?'business':kd==='wedding'||/חתונה/.test(t)?'classic':''};
function ruleAdvice(){ // the fallback: the same style rules as before, nudged by what the customer told the chat
  const t=CH.a.filter((a,i)=>a!==NOSKIP&&CH.qs[i][2]!=='lay').join(' '),ts=CH.a.filter((a,i)=>a!==NOSKIP&&!['lay','place'].includes(CH.qs[i][2])).join(' '); // the style the customer tapped wins; the place answer ("בחצר") never picks a style
  const pk=styleKeyOf(ansOf('style'))||styleKeyOf(ts),kd=(kindOf(ansOf('kind'))||{}).id,k=pk||kindStyle(t)||'greek',v=STYLES[k]||STYLES.greek,x=pk?{...v.x}:{};
  if(/קוקטייל|עומדים|cocktail|standing/i.test(t)||['mixed','standing'].includes(seatsOf(ansOf('seating')))){x.hibar=true;x.sofa=true}if(/בר משקאות|drinks? bar/i.test(t))x.bar=true;if(/לאונג|פינת ישיבה|lounge/i.test(t)){x.sofa=true;x.arm=true;x.coffee=true}
  if(/צל|שמשי|מטרי(?:י?ה|י?ות)(?![א-ת])|shade|umbrella/i.test(t)||((changedTo(settingOf,false,'place')||lastOf(settingOf,ansOf('place')))==='outdoor'&&(changedTo(timeOf,false,'when')||timeOf(ansOf('when')))!=='evening'&&(seasonPick()||monthSeason(+chatDate().slice(5,7))||changedTo(seasonOf,false,'when')||whenSeason(ansOf('when')))!=='winter'))x.umb=true;
  const tb=/אבירים|knight/i.test(t)?'tb-knight':/עגול|round table/i.test(t)?'tb-round':v.table;
  return{chair:v.chair,table:tb,extras:Object.keys(x).filter(e=>x[e]),cloth:v.cloth,cloth_color:'white',reason:`בחרנו לכם ${P[v.chair].n} עם ${P[tb].n}.`,style:v.n}; // with no style question (21.12) the default is the white set; the reason names the pieces, not a style
}
const ENGAGED=/אירוסין|engagement|помолвк|خطوبة|خطوبه/i; // the list names the kind as the customer said it (kind_said); kind_name stays a server name (UX 22.12)
// What the chat learned, in the shape the quantity engine reads. m: the AI's reading of answers typed in other words.
function eventProfile(m){
  m=m||{};const ok=(v,list)=>list.includes(v)?v:'',w=ansOf('when'),k=kindOf(changedTo(t=>(KINDS.find(x=>KIND_SWITCH.includes(x.id)&&x.r.test(t))||{}).n||''))||kindOf(ansOf('kind'))||KINDS.find(x=>x.id===m.kind)||null;
  const h=k&&k.id==='holiday'?holidayOf(ansOf('holiday'))||holidayOf(ansOf('kind')):null,hn=h&&h.id!=='other'?h.n:'';
  // seating overrides the CEO's seat % for the event type, so it comes only from the customer's own words, never from the AI's guess
  const seating=seatsOf(ansOf('seating'))||CH.qs.reduce((r,q,i)=>r||(q[2]==='ai'&&CH.a[i]?seatsOf(CH.a[i]):''),'')||seatSaid()||(S.layout==='bar'?'standing':'')||(!CH.ai&&foodOf(ansOf('food'))==='served'?'full':''); // the script skips the seating question after "הגשה לשולחנות"
  return{v:1,kind:k?k.id:'other',kind_name:k?k.n+(hn?' ('+hn+')':''):'',kind_said:k&&k.id==='wedding'&&(t=>ENGAGED.test(t)&&!/חתונ|wedding|свадьб|عرس|زفاف/i.test(t))(ansOf('kind').replace(/ ⟨[^⟩]*⟩/g,''))?'אירוסין':'',kind_text:ansOf('kind'),holiday:h?h.id:'',holiday_name:hn,guests:S.guests,
   season:seasonPick()||monthSeason(+chatDate().slice(5,7))||changedTo(seasonOf,false,'when')||lastOf(seasonOf,w)||monthSeasonOf(whenText(CH.a.length))||((holidayOf(w)||{}).season||'')||ok(m.season,['summer','winter','mid'])||(h?h.season:''),time:changedTo(timeOf,false,'when')||lastOf(timeOf,w)||ok(m.time,['morning','day','evening']),
   setting:changedTo(settingOf,false,'place')||lastOf(settingOf,ansOf('place'))||ok(m.setting,['outdoor','indoor','both']),food:changedTo(foodOf,false,'food')||lastOf(foodOf,ansOf('food'))||ok(m.food,['buffet','served','light','none']),
   seating,layout:S.layout||'rows',style:S.style||'',wish:S.note||'',answers:turnsNow().map(({q,a},i)=>({q,a,...(typedAt(i)?{free:1}:{})})),...(dateWrong()?{date_off:true}:{}),...(chatLang()!=='he'?{lang:chatLang()}:{}),...(callbackOf().length?{callback:callbackOf()}:{}),...(FELL.includes(CH.fell)?{fallback:CH.fell}:{})};
}
// A customer may ask something the chat can't answer at one of its fixed questions: a price, a delivery date, a person.
// The chat never guesses: it says a representative will answer, keeps the question for the representative (it goes with the order's note),
// and asks its own question again when the message did not answer it. An empty or emoji-only message, or "לא יודע", is asked again too.
const SORRY='מצטער לשמוע. נציג של קיסר יחזור אליכם ויטפל בזה. רשמתי את זה בשבילו, ובינתיים נמשיך עם האירוע.',CALL_BACK='נציג של קיסר יחזור אליכם ויטפל בזה. רשמתי את זה בשבילו, ובינתיים נמשיך עם האירוע.',BACK_DONE='העברתי לנציג, והוא יחזור אליכם על זה.';
// A customer who is upset, has a complaint, asks about an order they already made, or wants to cancel or get money back: the chat makes no promise,
// it says a representative will call back and marks it for the representative (S.event.callback). Each entry's fourth item is its id.
const OFFTOPIC='בזה אני לא יכול לעזור. אני כאן כדי להתאים לכם ציוד לאירוע, אז נמשיך עם זה.';
const NOSIDE=['offtopic','robot','patience','upset'],AGAIN={price:'השאלה על המחיר כבר רשומה אצלי לנציג.',human:'כבר רשמתי שתרצו שנציג יחזור אליכם.'}; /* an insult or a vent reaches the rep as the upset call-back reason, never quoted as a question; the same ask again gets a short line (chat 26.12) */
const bareAsk=(v,ask)=>String(v).replace(ask[0],' ').replace(/(?:^|\s)(?:זה|הזה|את|של|מה|ה|ו|בערך|יוצא|הכול|הכל|it|is|the|a|this|that|will|be|it'?s|это|всё|все|будет|هذا|كم|ال)(?=\s|$)/gi,' ').replace(/[^\p{L}\p{N}]+/gu,' ').trim().length<3; // the same ask again with nothing new in it ("מה המחיר?" after "כמה זה עולה?")
const PATIENCE='רק כמה שאלות קצרות, כדי שהציוד יתאים לאירוע. עוד רגע נגיע למפרט.';
const ASKS=[[/תלונה|להתלונן|מתלונן|לא מרוצ|(?:אף אחד|לא) (?:לא )?חזר(?:ו|תם)? אלי|לא חזרתם|לא ענו לי|no ?one (?:ever )?(?:called|got|came) back|never (?:called|got) back|никто не (?:перезвонил|ответил)|لم يتصل بي أحد|لم يرد علي أحد|complain|unhappy|not happy|жалоб|недовол|شكوى|أشتكي|غير راض/i,SORRY,BACK_DONE,'complaint'],
 [/כבר הזמנתי|הזמנתי כבר|הזמנתי אצלכם|ההזמנה שלי|ההזמנה הקודמת|מספר (?:ה)?הזמנה|ההזמנה של|הזמנה מספר|הזמנה\s*#?\d{3,}|(?:לשנות|תשנה|תשני|לעדכן|תעדכן|לערוך)\s+(?:את\s+)?(?:ה)?הזמנה|my order|order number|already ordered|existing order|order\s*(?:#|no\.?)?\s*\d{3,}|(?:change|modify|edit|update)\s+(?:my|our|his|her|their|the existing|someone(?:\s+else)?'?s|(?:my\s+)?(?:neighbou?r|friend)'?s)\s+order|мой заказ|номер заказа|уже заказал|(?:измен|помен|исправ)\S*\s+(?:\S+\s+)?заказ|заказ\S*\s+(?:моего|моей|соседа|соседки|друга|подруги|другого|номер)|طلبي|رقم الطلب|طلبت من قبل|طلب جار|طلب صديق|(?:غي[ّ]?ر|تغيير|عد[ّ]?ل|تعديل)\s*(?:ال)?طلب/i,CALL_BACK,BACK_DONE,'order'],
 [/ביטול (?:ה)?הזמנה|לבטל (?:את )?(?:ה)?הזמנה|לבטל הכל|לבטל הכול|החזר כספי|החזר כסף|לקבל (?:את )?הכסף בחזרה|refund|money back|cancel (?:my |the |our )?(?:order|booking|event)|отмен\S* заказ|верн\S* деньги|возврат денег|إلغاء الطلب|استرداد/i,CALL_BACK,BACK_DONE,'cancel'],
 [/עצבני|מעצבן|זוועה|נמאס|מאוכזב|שירות (?:גרוע|על הפנים)|זה גרוע|\bangry\b|terrible|awful|ridiculous|frustrat|ужас|безобраз|возмут|разочарова|غاضب|فظيع|سيء جدا|سيئة جدا|מטומטמ|מפגר|דפוק|דפוקים|אידיוט|טמבל|חארות|\bstupid\b|\bidiots?\b|\bdumb\b|\buseless\b|идиот|дурак|туп(?:ые|ой|ица)|бестолк|издева|مسخرة|شو هالحكي|غبي|أغبياء|اغبياء|حمار|تافه/i,SORRY,BACK_DONE,'upset'], // real-questions pass: a rude word gets the same calm answer and a call back
 [/כמה (?:זה |זה בערך |בערך )?(?:עולה|עולים|יעלה|יעלו|יוצא)|מחיר|עלות|הנחה|תשלום|תשלומ|לשלם|מבצע|הכי זול|כמה כסף|הצעת מחיר|\bprices?\b|\bcost|how much|discount|quote|сколько (?:это |всё |все )?(?:стоит|стоят|будет стоить)|(?:^|[^ء-ي])بكم(?![ء-ي])|(?:^|[^ء-ي])(?:ال)?ثمن|(?:^|[^а-яё])цен[аыуе]?(?![а-яё])|стоимост|скидк|سعر|أسعار|اسعار|كم يكلف|تكلفة|خصم|(?:^|[^א-ת])ב?חינם|\bfor free\b|\d+\s*%\s*(?:off|הנחה)|бесплатн|مجان/i,'הנציג יענה על זה כשיחזור אליכם, אחרי שתשלחו לו את המפרט בסוף. השאלה שלכם תגיע אליו.','העברתי לנציג, והוא יחזור אליכם עם הפרטים.','price'],
 [/מתי (?:אתם |אפשר |תוכלו |יכולים )*(?:להביא|לספק|לקבל|להגיע|להוביל)|(?:להביא|להוביל|לספק|לפרוק|להרכיב|לאסוף)\s+(?:את\s+)?(?:כל\s+)?(?:ה)?(?:ציוד|כיסאות|כסאות|שולחנות|הכל|הכול)|(?:^|[^ב])יום (?:לפני|קודם)|(?:^|[^ב])ערב לפני|מתי (?:אתם )?(?:תגיעו|מגיעים|מגיע)|אספקה|משלוח|הובלה|זמינ|פנוי(?:ים|ה|ות)?(?:$|[^א-ת])|deliver|availab|day before|set ?up|доставк|привез|в наличии|свободн\S*\s+ли|когда свободн|(?:у вас|вы|есть) свободн|занят\S*\s+ли|(?:^|[^א-ת])תפוס(?:ים|ה|ות)?(?:$|[^א-ת])|\bbooked\b|متاح|محجوز|فاضي|когда (?:вы )?(?:приедете|привезёте)|توصيل|متى تصلون|متوفر|التركيب/i,'את מועד ההובלה ואת הזמינות יאשר לכם נציג, אחרי שתשלחו לו את המפרט בסוף. השאלה שלכם תגיע אליו.','העברתי לנציג, והוא יאשר לכם את מועד ההובלה.','delivery'],
 [/(?:מדבר|מדברת|מדברים|מתכתב|מתכתבת)\s+עם\s+(?:בן\s+אדם|אדם|מכונה|מחשב)|(?:אתה|את)\s+(?:בן\s+אדם|אדם\s+אמיתי|אמיתי)\s*\?|(?:talking|chatting|speaking)\s+(?:to|with)\s+a\s+(?:human|real person|person|machine)|are you (?:a )?(?:human|real person|real)\b|is (?:this|it) (?:a )?(?:real )?(?:person|human)\b|(?:говорю|общаюсь|переписываюсь)\s+с\s+(?:человеком|живым|машиной)|вы\s+(?:человек|живой)|هل\s+(?:أنت|انت)\s+(?:إنسان|انسان|شخص)|هل\s+(?:أتحدث|اتحدث|أتكلم)\s+مع|רובוט|(?:^|[^א-ת])[הושלבכ]{0,2}בוט(?:ים)?(?:$|[^א-ת])|בינה מלאכותית|\bAI\b|\b(?:ro)?bot\b|chat ?gpt|צ'?אט ?ג'?יפיטי|робот|(?:^|[^а-яё])бот(?![а-яё])|искусственн|روبوت|ذكاء اصطناعي/i,'אני עוזר דיגיטלי של קיסר אירועים, לא אדם. נציג אנושי יחזור אליכם אחרי שתשלחו לו את המפרט בסוף.','אני עוזר דיגיטלי, לא אדם. העברתי לנציג, והוא יחזור אליכם.','robot'], // "את רובוט?" gets a plain, honest answer
 [/נציג|בן אדם|אדם אמיתי|לדבר עם|תתקשרו|תחזרו אלי|מספר טלפון|\bhuman\b|\bperson\b|\bagent\b|representative|call me|talk to|оператор|менеджер|живой человек|позвоните|перезвоните|представител|поговорить с|مندوب|شخص حقيقي|اتصلوا|اتصل بي|التحدث مع|(?:احكي|أحكي|اتكلم|أتكلم|احچي)\s+مع|بدي\s+(?:موظف|حدا|شخص|انسان|إنسان)/i,'נציג יחזור אליכם אחרי שתשלחו לו את המפרט בסוף. עוד כמה שאלות קצרות ונגיע לשם.','העברתי לנציג, והוא יחזור אליכם.','human'],
 // real-questions pass (13.12): a question about something else entirely gets a short honest line, and the chat's question again; nothing is read from it and nothing goes to the representative
 [/(?:לוקח|לוקחת|נמשך|נמשכת)\s+(?:יותר\s+מדי|הרבה|כל\s+כך\s+הרבה)\s+זמן|(?:כל\s+כך|יותר\s+מדי)\s+הרבה\s+שאלות|הרבה\s+שאלות\s*\?|כמה\s+עוד\s+שאלות|כמה\s+שאלות\s+(?:עוד|נשאר)|takes?\s+(?:too|so)\s+long|too\s+many\s+questions|so\s+many\s+questions|how\s+many\s+more\s+questions|слишком\s+долго|так\s+долго|столько\s+вопросов|сколько\s+(?:ещё|еще)\s+вопросов|يستغرق\s+وقت(?:ا|ًا)?\s+طويل|طويل\s+جد(?:ا|ًا)|كل\s+هذه\s+الأسئلة|كم\s+سؤال/i,PATIENCE,'','patience'],
 [/(?:(?:מה|איך) (?:יהיה )?)?מזג ה?אוויר (?:היום|מחר|בסופ"ש)|(?:מה|איך) (?:יהיה )?מזג ה?אוויר|(?:what'?s|how'?s) the weather(?: (?:today|tomorrow|forecast))?|weather (?:today|tomorrow|forecast)|какая (?:будет )?погода(?: (?:сегодня|завтра))?|погода (?:сегодня|завтра)|(?:كيف (?:سيكون )?)?(?:الطقس|الجو) (?:غدا|اليوم)|كيف (?:سيكون )?الطقس|מי ניצח|who won|кто выиграл|من فاز|מה (?:היא )?בירת|מהי בירת|what(?:'s| is) the capital of|столица какой|какая столица|ما (?:هي )?عاصمة|(?:תכתוב|תכתבי|כתוב|תחבר|תספר)\s+(?:לי\s+)?(?:שיר|בדיחה|סיפור|חיבור)|write (?:me )?(?:a )?(?:poem|song|joke|story|essay)|tell me a joke|напиши (?:мне )?(?:стих|песн|шутк|анекдот|рассказ)|расскажи анекдот|اكتب (?:لي )?(?:قصيدة|أغنية|نكتة|قصة)|احك(?:ي)? (?:لي )?نكتة/i,OFFTOPIC,'','offtopic']];
const askOf=t=>ASKS.find(([r])=>r.test(String(t||'')))||null;
const CALLBACK=['human','upset','complaint','order','cancel']; // what the representative should call back about (the api keeps only these)
const callbackOf=()=>[...new Set((CH.a||[]).filter((a,i)=>!(CH.auto&&CH.auto[i])&&!((((CH.qs||[])[i]||[])[1])||[]).includes(a)).flatMap(a=>ASKS.filter(([r,,,id])=>CALLBACK.includes(id)&&r.test(a)).map(x=>x[3])))]; // every reason in a message counts: "cancel my order and refund" is an order and a cancel
const qPart=(v,r,ok)=>{const ps=String(v).replace(/([,;.!?？])\s+/g,'$1\u0001').split('\u0001').map(p=>p.trim()).filter(Boolean),hit=ps.filter(p=>r?r.test(p):/[?？]\s*$/.test(p)&&!(ok&&ok(p)));return hit.length?hit.join(' ').replace(/[,;]$/,''):''}; // "מזנון, כמה זה עולה?": only the question goes to the representative, not the answer beside it
const SIDEQ='השאלה שלכם תגיע לנציג עם המפרט.';
const OTHERQ=[0,'השאלה שלכם תגיע לנציג עם המפרט, והוא יענה עליה. בינתיים בחרו את מה שהכי קרוב.']; // any other question (a message ending in "?" that answers nothing)
const HEDGE=/(?:^|[\s,،.;])(?:כנראה|אולי|נראה לי|probably|maybe|perhaps|likely|наверное|возможно|скорее всего|ربما|غالبا|غالبًا|على الأغلب|يمكن)(?=[\s,،]|$)/i; // "לא יודע עדיין, כנראה בקיץ": the likely answer is the answer (chat 25.12); "לא יודע אם בחוץ" stays unknown
const NOIDEA=/^(?:אני\s+)?(?:לא\s+(?:יודע|יודעת|יודעים|בטוח|בטוחה|בטוחים)|עוד\s+לא\s+(?:החלטנו|החלטתי|יודע|יודעים)|אין\s+לי\s+מושג|לא\s+משנה|don'?t\s+know|not\s+sure|no\s+idea|idk\b|i\s+dunno|dunno|(?:пока\s+|ещё\s+|еще\s+)?не\s+(?:знаю|знаем|уверен|уверена|уверены|решили)|без\s+понятия|(?:لا|ما|مش|مو)\s*(?:أعرف|اعرف|نعرف|بعرف|عارف|عارفين|متأكد|متأكدين|متاكد)|لست\s+متأكد|لم\s+نقرر|ما\s+قررنا|بعد\s+ما\s+قررنا)/i; // and in Russian and Arabic (chat 25.12)
const PICKFOR='תבחרו בשבילנו',CHOOSE=/תבחרו\s+(?:אתם|בשבילנו|בשבילי|לנו|לי)|תבחר\s+(?:אתה|בשבילנו|בשבילי)|מה\s+ש(?:תמליצו|אתם\s+ממליצים|תמליץ|אתה\s+ממליץ)|תפתיעו|תפתיע\s+אותי|you\s+(?:choose|pick|decide)|surprise\s+(?:me|us)/i; // "you choose" at the style question: we pick, and the question is not asked again
// UX round 32: a short warm word after the event kind, and the header says how far along the questions are instead of "מחובר"
const KIND_ACK={birthday:'יום הולדת, איזה כיף.',company:'אירוע חברה, מעולה.',toast:'לחיים!',family:'נשמע נהדר.',holiday:'נשמע נהדר.'};
const MOURN=/אזכר|אבלים|ניחום|שבעה|שבעת\s+ימי|поминк|траур|عزاء|تأبين|(?:^|[^א-ת])ה?לוו?יה|יארצייט|יאָרצייט|זיכרון|זכרון|memorial|shiva|shiv'?ah|funeral|yahrzeit/i; // a memorial or mourning event gets no cheerful word
const MON_HE=['ינואר','פברואר','מרץ','אפריל','מאי','יוני','יולי','אוגוסט','ספטמבר','אוקטובר','נובמבר','דצמבר'];
// UX 13.12 (coordinator's yes): "יש לי תאריך" at the when question opens the phone's own date picker, then "ביום" / "בערב".
// The answer goes in as words the readers already know ("15 באוגוסט 2027, בערב"), so the order form's date, the season and
// the live chat all take it like a typed date. Closing the picker without a date changes nothing.
const DATE_CHIP='יש לי תאריך';
const DATE_FIRST=['mitzvah','wedding','brit','henna'],dateFirst=()=>{const k=kindOf(ansOf('kind'));return!!k&&DATE_FIRST.includes(k.id)}; // events that are booked for a day: "יש לי תאריך" comes first, above the season chips (UX friction 13.12, item 3)
const isoDay=d=>new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
function datePick(){const t=new Date(),lo=isoDay(t),hi=(t.getFullYear()+2)+lo.slice(4);
  return `<div class="styc dpick"><button type="button" class="chipb" aria-expanded="false" aria-controls="cdrow" onclick="dateOpen(this)">${esc(tr(DATE_CHIP,chatLang()))}</button><div class="drow" id="cdrow" hidden><input id="cdt" type="date" min="${lo}" max="${hi}" aria-label="${esc(tr('תאריך האירוע',chatLang()))}" oninput="dateSay('')"><button type="button" class="chipb" onclick="dateGo('day')">${esc(tr('ביום',chatLang()))}</button><button type="button" class="chipb" onclick="dateGo('evening')">${esc(tr('בערב',chatLang()))}</button><p class="dmsg" id="cdmsg" aria-live="polite"></p></div></div>`}
function dateOpen(b){const r=$('cdrow');if(!r)return;r.hidden=!r.hidden;b.setAttribute('aria-expanded',String(!r.hidden));const i=$('cdt');if(!r.hidden&&i){if(typeof i.focus==='function')i.focus();if(typeof i.showPicker==='function')try{i.showPicker()}catch(e){}}}
function dateText(iso,time){const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(iso||'');if(!m)return '';const y=+m[1];return `${+m[3]} ב${MON_HE[+m[2]-1]}${y!==new Date().getFullYear()?' '+y:''}, ${time==='evening'?'בערב':'ביום'}`} // "2027-08-15" + evening -> "15 באוגוסט 2027, בערב"
const DATE_NONE='בחרו תאריך ואז ביום או בערב.',DATE_OUT='התאריך צריך להיות מהיום ועד שנתיים קדימה.';
function dateSay(m){const e=$('cdmsg');if(e)e.textContent=m?tr(m,chatLang()):m} // in the customer's language (native pass 14.12)
function dateGo(time){const i=$('cdt'),v=i&&i.value||'',t=dateText(v,time);if(!t||!dateIn(t)){dateSay(t?DATE_OUT:DATE_NONE);if(i&&typeof i.focus==='function')i.focus();return}answer(t)} // no date yet, or one outside the window: say why in words, and back to the picker
const HEAT='בחוץ בחודשים הקרירים: נוסיף פטריות חימום.'; // the engine's winter is November to April (rules.season_by_month), so the line says the cooler months, as the list's reason does: "בחוץ בחורף" read wrong for an April date (UX walk 26.12)
function heatAuto(n){if(CH.heat)return;let e={};try{e=eventProfile()}catch(_){}if(e.season==='winter'&&['outdoor','both'].includes(e.setting)){CH.heat=1;CH.auto[n]=[CH.auto[n],HEAT].filter(Boolean).join(' ')}} // a place the chat fills by itself (the photo, the sample venue, "בחוץ" said earlier) says the heaters too, as an answered one does (UX 26.12)
function heatLine(i){if(CH.heat||!CH.reply)return;let e={};try{e=eventProfile()}catch(_){}if(e.season==='winter'&&['outdoor','both'].includes(e.setting)){CH.heat=1;CH.reply[i]=[CH.reply[i],HEAT].filter(Boolean).join(' ')}} // the engine adds heaters outside in winter (rules.heater): the customer hears it when the place is said (UX, 13.12)
// Outside the catalog (chat team, 13.12): a typed wish for something Caesar's app does not match (a DJ, a photographer, catering) gets one honest
// line, once per topic in a chat, and the rep reads it in the brief (api/chatbrief.ts OUTSIDE, same names). Nothing is promised either way.
// he: the topic as the rep reads it; r: the words (Hebrew prefixes ו/ה/ב/ל/מ/ש/כ allowed, no lookbehind); why: the second sentence.
const OUT_HE=w=>'(?:^|[^א-ת])[והבלמשכ]{0,2}(?:'+w+')',OUT_R=(...p)=>new RegExp(p.join('|'),'i');
const OUT_TAIL=', אבל רשמתי לנציג',OUT_POWER=OUT_TAIL+', כדי שיתכנן מקום וחשמל',OUT_SPACE=OUT_TAIL+', כדי שיתכנן את המקום',OUT_NOT='את זה אני לא מוסיף לרשימה',OUT_NOT2='את אלה אני לא מוסיף לרשימה'; /* two topics share one sentence (chat 26.12) */ // UX, 14.12: "<topic>: את זה אני לא מוסיף לרשימה, אבל רשמתי לנציג."
const OUT=[
 {he:'מוזיקה והגברה',r:OUT_R(OUT_HE("דיג'יי|די ג'יי|דיג׳יי|די ג׳יי|הגברה|רמקול|מוזיקה|סאונד|תקליטן|להקה"),'\\b(?:dj|music|speakers?|sound system|band)\\b','диджей|музык|колонк','دي جي|موسيقى|سماعات'),why:OUT_POWER},
 {he:'תאורה',r:OUT_R(OUT_HE('תאורה|תאורת|אורות|שרשרת נורות|לדים'),'\\b(?:lighting|lights|fairy lights|string lights)\\b','освещ|гирлянд|подсвет','إضاءة|أضواء'),why:OUT_POWER},
 {he:'פרחים, נרות ועיצוב',r:OUT_R(OUT_HE('פרחים|נרות|בלונים|מרכזי שולחן|עיצוב שולחנות'),'\\b(?:flowers|floral|centerpieces?|candles|balloons|decorations?)\\b','цвет(?:ы|ов|ами)|свеч|шар(?:ы|ов|ики)|декор|украшен','زهور|ورود|شموع|بالونات|زينة'),why:OUT_TAIL},
 {he:'מלצרים',r:OUT_R(OUT_HE('מלצר|מלצרית|מלצריות'),'\\b(?:waiters?|waitress|servers)\\b','официант','نادل|نُدُل'),why:OUT_TAIL},
 {he:'ברמן ואלכוהול',r:OUT_R(OUT_HE('ברמן|ברמנים|ברמנית|אלכוהול|קוקטיילים'),'\\b(?:bartenders?|alcohol|cocktails)\\b','бармен|алкогол|коктейл(?:и|ей|ями)','كحول|كوكتيلات'),why:OUT_TAIL}, // not drinks or wine: the catalog has drinks bars and wine glasses. Only the plural: "ערב קוקטייל" / "standing cocktail" is the kind of evening, not a drinks ask (UX walk 26.12)
 {he:'צלם',r:OUT_R(OUT_HE('צלם|צלמת|צלמים')+'(?![א-ת])','\\b(?:photographers?|photo booth)\\b','фотограф','مصور'),why:OUT_TAIL},
 {he:'אוהל, במה או חופה',r:OUT_R(OUT_HE('אוהל|אוהלים|הבמה|במה קטנה|במה גדולה|במה מוגבהת|במה ללהקה|במה לדיג|חופה|פרגולה'),'\\b(?:tents?|stage|canopy|chuppah|huppah|pergola)\\b','шат[её]р|сцен|хуп','خيمة|منصة|مسرح'),why:OUT_SPACE},
 {he:'גנרטור',r:OUT_R(OUT_HE('גנרטור'),'\\bgenerator','генератор','مولد'),why:OUT_POWER},
 {he:'אטרקציות לילדים',r:OUT_R(OUT_HE('מתנפח|אטרקציה|אטרקציות|קוסם|ליצן'),'\\b(?:bouncy|inflatable|attractions?|magician|clown)','батут|аниматор|фокусник|клоун','نطاطة|ساحر|مهرج'),why:OUT_SPACE},
 {he:'עוגה',r:OUT_R(OUT_HE('עוגה|עוגות'),'\\bcakes?\\b','торт','كعكة|كيك'),why:OUT_TAIL},
 {he:'שירותים ניידים',r:OUT_R(OUT_HE('שירותים כימיים|שירותים ניידים'),'\\b(?:portable toilets?|restrooms?)\\b','биотуалет','حمامات متنقلة'),why:OUT_SPACE},
 {he:'קייטרינג',r:OUT_R(OUT_HE('קייטרינג|קייטרר|שף פרטי|ספק אוכל|ספק מזון'),'\\b(?:catering|caterer)\\b','кейтеринг','تموين|كاترينج'),why:OUT_TAIL,notAt:'food'}, // at the food question "קייטרינג" answers it (the chat asks how they serve)
 {he:'רחבת ריקודים',r:OUT_R(OUT_HE('רחבת ריקודים|רחבה לריקודים|משטח ריקודים|רחבת ריקוד'),'\\bdance ?floor','танцпол','حلبة رقص|ساحة رقص'),why:OUT_SPACE},
 {he:'ניקיון',r:OUT_R(OUT_HE('ניקיון|נקיון|לנקות|מנקים|מנקה')+'(?![א-ת])','\\b(?:cleaning|clean ?up|cleaners?)\\b','уборк','تنظيف'),why:OUT_TAIL}, // not פינוי: taking the gear back is Caesar's own
 {he:'אבטחה',r:OUT_R(OUT_HE('אבטחה|מאבטח|מאבטחים|מאבטחת')+'(?![א-ת])','\\bsecurity (?:guards?|staff)|\\bguards?\\b','(?:^|[^а-яё])охран','حراسة|حارس'),why:OUT_TAIL},
 {he:'ביטוח',r:OUT_R(OUT_HE('ביטוח'),'\\binsurance','страхов','تأمين'),line:'שאלה על ביטוח אעביר לנציג, והוא יענה לכם.'},
];
const OUT_NEG=/(?:^|[^א-תa-zа-яё])(?:בלי|ללא|אין לנו צורך ב|לא צריך|לא צריכים|without|no|без|بدون)\s+\S+(?:\s+(?:ו|and|и|و)?\S+)?/gi; // "בלי DJ" says nothing outside the catalog
function outsideOf(v,at){const t=String(v||'').replace(OUT_NEG,' ');return OUT.filter(o=>o.notAt!==at&&o.r.test(t))}
function outsideLine(v,i){const q=CH.qs[i];if(!CH.reply||!q||(q[1]||[]).includes(v)||v===PICKFOR||v===DATE_CHIP)return;CH.out=CH.out||[];const hit=outsideOf(v,q[2]).filter(o=>!CH.out.includes(o.he)).slice(0,2);if(!hit.length)return;hit.forEach(o=>CH.out.push(o.he));
  const tail=hit.map(o=>o.why).filter(Boolean),why=tail.length&&!/לנציג/.test(CH.reply[i]||'')?(tail.length>1&&tail.includes(OUT_POWER)?OUT_POWER:tail[0]):'',last=hit.map(o=>!o.line).lastIndexOf(true),say=hit.length===2&&!hit.some(o=>o.line)?[`${hit[0].he}, ${hit[1].he}: ${OUT_NOT2}${why}.`]:hit.map((o,k)=>o.line||`${o.he}: ${OUT_NOT}${k===last?why:why?OUT_TAIL:''}.`);CH.reply[i]=[CH.reply[i],...say].filter(Boolean).join(' ')} // at most two topics in one message (the rep still reads them all); two plain topics share one sentence (#819), and a plain topic beside one with its own line gets the short tail (#823)
// a tapped season is said back too, with where the exact date is set (UX walk 25.12)
function dateAck(v,i){const q=CH.qs[i];if(!CH.reply)return;if(q&&(q[1]||[]).includes(v)){if(q[2]==='when'&&!CH.reply[i]&&/^(?:קיץ|חורף|אביב או סתיו), (?:ביום|בערב)$/.test(v))CH.reply[i]=`${v}, רשמתי. את התאריך תבחרו במסך המפרט.`;return}const d=/^\d{4}-(\d{2})-(\d{2})$/.exec(dateIn(v)||'');const ti=SAID.time[timeOf(v)]||'',m=d?0:monthIn(v),sk=seasonOf(v),se=d||m?'':((sk==='mid'&&midWord(v))||SAID.season[sk]||[])[0]||'',hd=d||m?null:holidayOf(v),when=d?`${+d[2]} ב${MON_HE[+d[1]-1]}`:m?MON_HE[m-1]:hd&&hd.id!=='other'?hd.n:se;if(!d&&(CH.reply[i]||dateOff(v)))return;if(when||ti)CH.reply[i]=[`${[when,ti].filter(Boolean).join(', ')}, רשמתי.`,CH.reply[i]].filter(Boolean).join(' ')} // also a month, a season or a time of day alone ("ביוני בערב" says "יוני, בערב, רשמתי.", UX 13.12) // a typed date is said back with the time of day, from the chat's own reader
const TWO_EV=/ואחרי זה|ואחר כך|וגם|ועוד|ובנוסף|and (?:also|then)|שני אירועים|two events/i;
const MOURN_ACK='שלא תדעו עוד צער.';
function kindAck(v,i){if(!CH.reply)return;const was=CH.reply[i]||'';if(was&&(was===MOURN_ACK||/^יום הולדת \d/.test(was)))return;if(MOURN.test(v)){CH.reply[i]=[MOURN_ACK,was].filter(Boolean).join(' ');return}const k=kindOf(kindSelf(v));if(!k)return;const two=TWO_EV.test(v)&&!KFIX.test(v)&&new Set(KIND_MATCH.filter(x=>x.id!=='other'&&x.r.test(v)).map(x=>x.id)).size>1;CH.reply[i]=[KIND_ACK[k.id]||'מזל טוב!',two?'רשמתי גם את האירוע השני בשביל הנציג, ונתחיל מהראשון.':'',was].filter(Boolean).join(' ')} // a guest count in the same answer is said after the kind, not instead of it (UX night 27.12: "my wife's 40th birthday, actually about 50 people") // "ברית ואחרי זה גם יום הולדת לסבתא": the second event is said to be heard (30 customers, 25.12)
const willFill=q=>{const t=saidSoFar();return q[2]==='place'?!!(SEEN[CH.seen]&&!placeClash(t))||(!CH.seen&&!!S.photo&&CH.capWait===S.photo&&!lastOf(settingOf,t))||!!SAID.place[lastOf(settingOf,t)]:q[2]==='food'?!!SAID.food[lastOf(foodOf,t)]:q[2]==='seating'?!!SAID.seating[seatSaid()]:false}; // what autoFill will answer by itself once the chat gets there
const chatStep=(QS,n)=>{if(CH.redo&&n<QS.length)return 'משנים תשובה';const asked=(q,i)=>q[2]!=='side'&&!(CH.auto&&CH.auto[i])&&!(i>n&&willFill(q)),real=QS.filter(asked),at=QS.slice(0,n+1).filter(asked).length;return n>=QS.length||!real.length?'סיימנו':`שאלה ${at}`}; // answered or auto-filled questions are not counted. No total: it showed only once it could no longer change, so the counter changed form midway ("Вопрос 3", then "Вопрос 4 из 5"); UX RU/AR walk 26.12 asked for it from the first question or never
const bdayLine=(v,i)=>{const b=/יום\s+הולדת\s*(\d{1,3})(?!\d|[.\/]\d|\s*\+?\s*(?:איש|אורחים|אנשים|ילדים|משתתפים|מוזמנים|guests|people))/.exec(v);if(b&&+b[1]>0&&+b[1]<=120)CH.reply[i]=[`יום הולדת ${+b[1]}, איזה כיף.`,CH.reply[i]].filter(Boolean).join(' ')}; // "יום הולדת 40": a warm word before the next question ("יום הולדת 03/01/2027" is a date, not an age)
const PICKSAY='אין בעיה, נבחר לכם סגנון שמתאים למקום ולאירוע. אפשר להחליף כיסאות ושולחנות בשלב הבא.'; // the chat says we pick the style (UX round 27, 13.12)
const choseStyle=()=>{const a=ansOf('style');return!!a&&!styleKeyOf(a)&&(NOIDEA.test(a)||CHOOSE.test(a))}; // the customer left the style to us, so their words are not a style name
const SKIPW=/^(?:דלג|תדלג|לדלג|skip|next|הבא|לא רלוונטי|לא חשוב)[.!]*$|די כבר|אין לי זמן|נמאס|מספיק עם|enough|stop asking/i; // skip or impatience: the answer stands and the chat goes on kindly
const NOWISH=/^[\s,.!]*(?:(?:(?:לא צריך|לא צריכים)(?:\s+(?:כלום|שום דבר|יותר|עוד))?(?:\s+(?:מעבר|נוסף))?|(?:כלום|שום דבר)(?:\s+(?:מעבר|נוסף))?|nothing (?:else|more)|no more|לא|זהו|זה הכל|זה הכול|אין לי מושג|לא יודע(?:ת)?|לא יודעים|no idea|זה מספיק|אין|אין עוד|אין צורך|הכל טוב|הכול טוב|הכל בסדר|הכול בסדר|תודה|רבה|בינתיים|כרגע|לעכשיו|for now|no|nope|nothing|that'?s (?:it|all)|thanks?|thank you|all good)[\s,.!]*)+$/i,noWish=a=>!a||a===NOSKIP||NOWISH.test(a)||/^[\s,.!]*(?:כן|yes|yeah|ok|okay)[\s,.!]*$/i.test(a)||!/[\p{L}\p{N}]/u.test(a); // "לא, זהו", "תודה רבה!" or "לא צריך כלום מעבר" at the wish question asks for nothing
const MEAL=/ארוח|סעוד|(?:^|[^a-z])(?:dinner|lunch|meal)/i; // "ארוחה ישובה" at the food question: served or buffet is asked in its own words
const VAGUE_WHEN=/חגים|אחרי החג|שנה הבאה|בשנה הבאה|next year|after the holidays|(?:^|\D)20\d\d(?!\d)/i; // "אחרי החגים", "בשנה הבאה", "2027": a time with no month, so the chat asks for the month
const FIXQ=['when','place','food','seating'],FIXCUT=/(?:^|[\s,،.;!])(?:בעצם|לא רגע|רגע,? לא|אה,? לא|אוי,? לא|בכל זאת|סליחה|טעיתי|התכוונתי|תיקון|actually|i mean|no wait|sorry|хотя нет|вернее|точнее|ой,? нет|нет,? (?:всё|все)-?таки|вообще-то|на самом деле|عفوا|عفواً|أقصد|اقصد|بل)(?=[\s,.:;!\-]|$)|[,،]\s*(?:לא|нет|لا|no)\s*[,،]/gi,fixCut=(t,ok)=>{const m=[...String(t).matchAll(FIXCUT)].pop();if(!m||!ok(String(t).slice(0,m.index)))return '';const a=String(t).slice(m.index+m[0].length).replace(/^[\s,،.:;!\-]+/,'').trim();return a&&!/^(?:גם|also|тоже|также|أيضا|ايضا)(?![\p{L}])/iu.test(a)?a:''},MUST=['when','place','food','seating'],REASK={when:'רק כדי שהציוד יתאים למזג האוויר: בערך באיזה חודש, וביום או בערב?',place:'רק כדי לדעת איזה ציוד להביא: האירוע בחוץ (חצר, גינה) או בפנים (אולם, בית)?',food:'ומה עם האוכל? מזנון, הגשה לשולחנות, או רק כיבוד קל?',seating:'ואיך האורחים יהיו? כולם סביב שולחנות, חלק יושבים וחלק עומדים, או קבלת פנים?'}; // an answer that says nothing gets the question once more in other words, with examples, not a fixed "didn't get it" line (30 customers, 25.12) // the answers the equipment list depends on: an answer that says nothing is asked once more
const whenSeason=t=>seasonOf(t)||((holidayOf(t)||{}).season||''); // "בחנוכה" at the when question is winter, "בפסח" spring
const VAL={kind:kindOf,holiday:holidayOf,when:t=>whenSeason(t)||timeOf(t),place:settingOf,food:foodOf,seating:seatsOf,style:styleKeyOf}; // what answers each fixed question
const GOON='נמשיך, והנציג ישלים את זה איתכם.';
const SEATW=/^(?:ו?כולם|ו?כולן|הכל|הכול|ו?כן|רק|יושבים|יושבות|ישבו|ליד|סביב|ה?שולחנות|על|כסאות|כיסאות|בבקשה|תודה|everyone|everybody|all|is|are|will be|seated|sitting|sit|at|around|the|tables|yes|please|thanks|все|сидят|будут|сидеть|за|столами|да|спасибо|الجميع|جالسون|جالسين|يجلسون|حول|على|الطاولات|نعم|شكرا)$/i;
const saidAlready=v=>{const t=String(v).replace(/ ⟨[^⟩]*⟩/g,'').replace(/[,.!،:;]/g,' ').trim(),w=t.split(/\s+/).filter(Boolean);if(!w.length||w.length>5||!w.every(x=>SEATW.test(x)))return false;const got=seatsOf(glossed(v)),pa=ansOf('seating'),pv=pa?seatsOf(glossed(pa)):foodOf(glossed(ansOf('food')||''))==='served'?seatsOf('כולם יושבים'):'';return !!got&&got===pv};

const YESONLY=/^[\s,.!]*(?:כן|כן כן|בטח|ברור|אוקיי|אוקי|אוקיי?\s*כן|yes|yeah|yep|ok|okay|sure)[\s,.!]*$/i; // a bare yes: at the wish question it says nothing yet
function sideTurn(v,q){ // true when the chat answers and asks the same question again
  if(q&&q[2]==='wish'&&!CH.ai&&seatFix(v))return true;
  if(q&&q[2]==='wish'&&YESONLY.test(v)&&!CH.re.wish){const n0=CH.a.length;CH.re.wish=1;CH.qs.splice(n0,0,[q[0],q[1],'side']);CH.fixed++;CH.reply[n0]='מה תרצו להוסיף? כתבו את זה במילים שלכם.';CH.a.push(v.slice(0,300));nextQ();return true} // "כן" to "want to add something?": ask what, once
  if(!q||!VAL[q[2]])return false;let ask=askOf(v);const blank=!/[\p{L}\p{N}]/u.test(v),idk=!ask&&!blank&&((NOIDEA.test(v)&&!((h=>h&&VAL[q[2]](v.slice(h.index)))(v.match(HEDGE))))||(!VAL[q[2]](v)&&/(?:^|[\s,.])(?:לא\s+(?:יודע|יודעת|יודעים|בטוח|בטוחה|בטוחים)|עוד\s+לא\s+(?:החלטנו|החלטתי|קבענו|יודעים|סגרנו))/.test(v))),n0=CH.a.length; // "בקיץ או בחורף, עוד לא יודעים": the same as "don't know"
  if(q[2]==='when'&&!ask&&!CH.re.whenDate){const o=dateOff(v);if(o){CH.re.whenDate=1;CH.re.when=Math.max(CH.re.when||0,1);CH.qs.splice(n0,0,[q[0],q[1],'side']);CH.fixed++;const dw=`${+o[1].slice(8)} ב${MON_HE[+o[1].slice(5,7)-1]} ${o[1].slice(0,4)}`;CH.reply[n0]=o[0]==='past'?`${dw} כבר עבר. אולי התכוונתם לשנה אחרת?`:`${dw} רחוק יותר משנתיים, ואת התאריך תסגרו עם הנציג.`;CH.a.push(v.slice(0,300));nextQ();return true}} // a typed year that is past or more than two years ahead: said back once, and the question is asked again
  if(q[2]==='style'&&!ask&&!blank&&(idk||CHOOSE.test(v))&&!styleKeyOf(v)){CH.reply[n0]=PICKSAY;return false} // like a skip: we pick the table and chair (and the style, which the list then names)
  if(q[2]!=='kind'&&!ask&&!blank&&!idk&&!VAL[q[2]](v)){const fx=fixSay(v,n0),g=guestsIn(v); // "בעצם זה בפנים" or "בעצם יגיעו 60" at another question: taken and said back, and that question is asked again
   if(fx||(g>=MING&&g!==S.guests)){const re=CH.re[q[2]]||0;if(re>=2)return false;CH.re[q[2]]=re+1;CH.qs.splice(n0,0,[q[0],q[1],'side']);CH.fixed++;CH.a.push(v.slice(0,300));if(fx)CH.reply[n0]=fx;guestsNow(v,n0);nextQ();return true}}if(!ask&&!blank&&!idk&&/[?？]\s*$/.test(v)&&!VAL[q[2]](v))ask=OTHERQ;
  {const ki=qAt('kind'),lk=q[2]!=='kind'&&!ask&&!idk&&ki>=0&&ki<n0&&!kindOf(kindSelf(CH.a[ki]))&&!VAL[q[2]](v)&&kindOf(v);if(lk&&lk.id!=='other'){CH.said0=CH.said0||{};if(!CH.said0[ki])CH.said0[ki]=CH.a[ki];CH.a[ki]=v;CH.qs.splice(n0,0,[q[0],q[1],'side']);CH.fixed++;CH.a.push(v.slice(0,300));CH.reply[n0]=MOURN.test(v)?MOURN_ACK:KIND_ACK[lk.id]||'מזל טוב!';nextQ();return true}}
  if(!ask&&!blank&&!idk&&!VAL[q[2]](v)){if(SKIPW.test(v)){const left=CH.qs.length-n0-1;CH.reply[n0]=left>1?'אין בעיה, נמשיך. עוד כמה שאלות קצרות ונגיע למפרט.':left===1?'אין בעיה, נמשיך. נשארה עוד שאלה אחת.':'אין בעיה.';return false}
   if(MUST.includes(q[2])&&!(CH.re[q[2]]||0)){CH.re[q[2]]=1;CH.qs.splice(n0,0,[q[0],q[1],'side']);CH.fixed++;if(q[2]==='food'&&/קייטרינג|קייטרר|catering|caterer/i.test(v))CH.qs[n0+1]=['הבנתי שיש קייטרינג. איך הם מגישים?',q[1],q[2]];else if(q[2]==='food'&&MEAL.test(v))CH.qs[n0+1]=['ארוחה, מעולה. מגישים אותה לשולחנות או במזנון?',q[1],q[2]];else if(q[2]==='when'&&VAGUE_WHEN.test(v))CH.reply[n0]='באיזה חודש בערך? אפשר לכתוב חודש, עונה או תאריך.';else if(REASK[q[2]]&&q[0]===Q[q[2]][0])CH.qs[n0+1]=[REASK[q[2]],q[1],q[2]];else CH.reply[n0]='לא הבנתי עד הסוף. אפשר לבחור אחת מהתשובות, או לכתוב במילים שלכם.';CH.a.push(v.slice(0,300));nextQ();return true}
   if(MUST.includes(q[2])){CH.reply[n0]=GOON;return false}} // asked once already: the answer stands and the chat goes on (messy-input round, 13.12)
  if(!ask&&!blank&&!idk&&VAL[q[2]](v)){const qp=qPart(v,null,VAL[q[2]]);if(qp&&qp!==v.trim()){CH.side.push(qp.slice(0,120));CH.reply[n0]=SIDEQ}} // "20.6 בערב, אתם פנויים?": the answer stands and the question reaches the representative
  if(!ask&&!blank&&!idk)return false;
  CH.askIds=CH.askIds||{};const again=ask&&CH.askIds[ask[3]]&&bareAsk(v,ask);if(ask&&!again&&!NOSIDE.includes(ask[3]))CH.side.push((qPart(v,ask[0])||qPart(v,null,VAL[q[2]])||v).slice(0,120));if(ask)CH.askIds[ask[3]]=1;
  const say=ask?(again&&AGAIN[ask[3]])||ask[1]:blank?'לא הבנתי. אפשר לבחור אחת מהתשובות, או לכתוב במילים שלכם.':'אין בעיה. בחרו את מה שהכי קרוב, והנציג יעבור על זה איתכם.',n=CH.a.length;
  const re=CH.re[q[2]]||0;if(!ask&&CH.re[q[2]+'?']){CH.reply[n]=q[2]==='style'?PICKSAY:idk?'אין בעיה, נמשיך. הנציג יבדוק את זה איתכם.':GOON;return false} // a second "don't know" or empty answer: the chat goes on, it never asks a third time
  const rest=ask&&ask[3]==='offtopic'?(v.match(/[^.?!？\n]+[.?!？\n]*/g)||[]).filter(x=>!ask[0].test(x)).join(' '):v; // an off-topic question beside a real answer: only the other sentences answer
  if((ask&&!(ask[3]==='delivery'&&q[2]==='when'&&!dateIn(v)&&!seasonOf(v))&&VAL[q[2]](rest))||re>=2){ // "can you deliver the day before?" is about the delivery: only a real date or season in it answers the when question
   CH.reply[n]=ask===OTHERQ&&!VAL[q[2]](v)?SIDEQ+' '+GOON:ask&&ask[3]==='offtopic'?(VAL[q[2]](rest)?GOON:'בזה אני לא יכול לעזור. '+GOON):say;return false} // the message also answered the question, or it was asked twice already: the answer stands
  CH.re[q[2]]=re+1;if(!ask)CH.re[q[2]+'?']=1;CH.qs.splice(n,0,[q[0],q[1],'side']);CH.fixed++;CH.reply[n]=say;CH.a.push(v.slice(0,300));nextQ();return true}
function layAsk(just){const QS=CH.qs;if((just==='seating'||(just==='food'&&!QS.some(q=>q[2]==='seating')))&&!CH.lay&&tooSmall()){CH.lay=true;QS.splice(CH.a.length,0,[`${!S.photo&&S.sample?'המקום לדוגמה':'המקום שצילמתם'} נראה לי קטן ל-${S.guests} אורחים סביב שולחנות רגילים: נכנסים בו בנוחות בערך ${S.capG}. איך תרצו לסדר?`,[LAY.bar,...(/עגול|round/i.test(CH.a.join(' '))?[]:[LAY.long]),'להשאיר שולחנות רגילים'],'lay'])}} // the place looks small for the guests: ask how to arrange it (after the seating, or the food when there is no seating question)
async function answer(v){
  if((CH.typing||CH.busy)&&!CH.done&&typeof v==='string'&&v.trim()){holdCue();return} // sent while the studio still types: the words stay in the field, and a short line says to wait a moment
  CH.pin=true; // the customer's own answer brings the chat back to its end
  if(typeof v==='string'&&!langOn()&&(langOf(v)!=='he'||chatLang()!=='he'))try{await loadLang()}catch(e){} // the first words in another language wait for chat/lang.js, so their glosses and replies are right; offline it goes on in Hebrew
  {const q=CH.qs&&CH.qs[(CH.a||[]).length];if(q&&q[2]==='retune')return retuneAnswer(String(v||'').trim())}
  {const q=CH.qs&&CH.qs[(CH.a||[]).length],f=typeof $==='function'&&$('cti'),t=f&&String(f.value||'').trim();if(v===NOSKIP&&q&&q[2]==='wish'&&t)v=t;if(typeof v==='string'&&v!==NOSKIP&&q&&q[2]==='wish'&&!CH.ai&&saidAlready(v)){const at=CH.a.length;CH.said0=CH.said0||{};CH.said0[at]=v;v=NOSKIP}} /* a repeated seating answer adds nothing */ // "זה הכול" with words or picked ideas still in the field sends those words: a ticked idea is never dropped
  {const q=CH.qs&&CH.qs[(CH.a||[]).length],at=(CH.a||[]).length;if(typeof v==='string'&&q&&(FIXQ.includes(q[2])||q[2]==='kind'&&!/בעצם|actually/i.test(v))&&!CH.ai){CH.said0=CH.said0||{};const ok=x=>!!(VAL[q[2]]&&VAL[q[2]](glossed(x))),c=fixCut(v,ok);if(c&&ok(c)){CH.said0[at]=v;v=c}else delete CH.said0[at]}} // "בקיץ, לא רגע, בחורף": the answer after the correction is the one read; the bubble keeps the customer's words (chat 25.12)
  {const q=CH.qs&&CH.qs[(CH.a||[]).length];if(typeof v==='string'&&q&&q[2]!=='ai'&&q[2]!=='wish')v=glossed(v);if(typeof v==='string'&&q&&q[2]==='food'&&!foodOf(v)&&/קידוש|kiddush/i.test(v)){const at=(CH.a||[]).length;CH.said0=CH.said0||{};if(!CH.said0[at])CH.said0[at]=v;v+=' ⟨רק כיבוד קל⟩'} /* "קידוש" at the food question is light refreshments; as the event's kind it says nothing about the food (chat 25.12) */else if(typeof v==='string'&&q&&q[2]==='wish')v=ideaGloss(v)} // Russian or Arabic words get their Hebrew gloss
  if(CH.capMiss===S.photo)sizeUp(); // a seat estimate that failed is asked again with the next answer
  if(CH.ai)return answerAI(v);
  v=(v||'').trim();const QS=CH.qs;if(!v||CH.busy||CH.typing||CH.a.length>=QS.length)return;if(sideTurn(v,QS[CH.a.length]))return;CH.a.push(v.slice(0,300));if(VAL[QS[CH.a.length-1][2]]){guestsNow(v,CH.a.length-1);fixNow(v,CH.a.length-1)}if(QS[CH.a.length-1][2]==='kind'){askHoliday(v);bdayLine(v,CH.a.length-1);kindAck(v,CH.a.length-1)}if(QS[CH.a.length-1][2]==='when')dateAck(v,CH.a.length-1);if(QS[CH.a.length-1][2]==='food')foodAck(v,CH.a.length-1);if(QS[CH.a.length-1][2]==='place')heatLine(CH.a.length-1);outsideLine(v,CH.a.length-1);if(['kind','holiday','when','seasonok','datefix'].includes(QS[CH.a.length-1][2]))askSeason()
  const just=QS[CH.a.length-1][2];if(just==='seating')seatEcho(v,CH.a.length-1);seatSkip();
  layAsk(just);
  autoFill();seatSkip();if(QS[CH.a.length]===Q.wish)QS[CH.a.length]=wishQ();if(CH.a.length<QS.length)return nextQ();
  const lay=ansOf('lay');S.note=noWish(ansOf('wish'))?'':ansOf('wish').replace(/ ⟨[^⟩]*⟩/g,'');S.layout=!CH.lay?'':/בר|קליל|עמיד/.test(lay)?'bar':/ארוך|אחד/.test(lay)?'long':'';CH.busy=true;drawChat();let d=null;
  // the server answers only a signed-up customer (401 otherwise), so the demo and a visitor without a ticket use the rules here and send nothing
  if(LIVE&&TICKET&&!['slow','cap','offline'].includes(CH.fell)&&!offline())try{const r=await fetch(ADVISE,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ticket:TICKET,lang:chatLang(),guests:S.guests,session:typeof SID==='string'?SID:'',answers:turnsNow().filter((x,i)=>!['wish','lay'].includes(CH.qs[i][2])).map(({q,a})=>({q,a})),note:S.note||undefined}),signal:quit(20000)});if(r.ok)d=await r.json()}catch(e){}
  CH.read=d&&d.profile||null;if(!d||!CHAIRS.includes(d.chair)||!TABLES.includes(d.table))d=ruleAdvice();
  finishChat(d);
}
async function answerAI(v){ // the AI-led chat: send the answer, get the next question or the finished choice
  v=(v||'').trim();const q=CH.qs[CH.a.length];if(!v||CH.busy||CH.typing||!q)return;
  if(q[2]==='guests'&&!guestsFrom(v)){toast('כתבו מספר אורחים, בין '+MING+' ל-'+MAXG+'.','warn');return}
  if(sideTurn(v,q))return;
  if(q[2]==='ai'){const ak=askOf(v);if(ak){if(!NOSIDE.includes(ak[3])&&!((CH.askIds=CH.askIds||{})[ak[3]]&&bareAsk(v,ak)))CH.side.push((qPart(v,ak[0])||v).slice(0,120));CH.reply[CH.a.length]=ak[1]}} // a price question or "I want a person" at an AI question: the same plain answer as at a fixed one, and the AI goes on
  CH.a.push(v.slice(0,300));if(VAL[q[2]]){guestsNow(v,CH.a.length-1);fixNow(v,CH.a.length-1)}if(q[2]==='kind'){askHoliday(v);bdayLine(v,CH.a.length-1);kindAck(v,CH.a.length-1)}if(q[2]==='when')dateAck(v,CH.a.length-1);if(q[2]==='food')foodAck(v,CH.a.length-1);if(q[2]==='seating')seatEcho(v,CH.a.length-1);if(q[2]==='place')heatLine(CH.a.length-1);outsideLine(v,CH.a.length-1);if(['kind','holiday','when','seasonok','datefix'].includes(q[2]))askSeason();autoFill();CH.typing=true;drawChat();
  if(q[2]==='guests'){S.guests=guestsFrom(v);stash()}
  const run=CH.run;
  if(q[2]==='wish'){ // the last word is the customer's; if they wrote something, the AI picks again with it in mind
    let d=CH.pend;CH.pend=null;const own=noWish(v)?'':v.slice(0,300);CH.typing=false;CH.busy=true;if(chatOpen())drawChat();
    let again=false;if(own&&d&&d.done){let e=null;try{e=await chatTurn(true)}catch(x){CH.fell=fellWhy(x)}if(CH.run!==run)return;if(e&&e.done&&CHAIRS.includes(e.chair)&&TABLES.includes(e.table)){d=e;again=true;S.layout=e.layout==='bar'||e.layout==='long'?e.layout:'';CH.read=e.profile||CH.read}}
    S.note=(again?(d.wish||own):[d&&d.done?d.wish:'',own].map(s=>(s||'').trim()).filter((s,i,a)=>s&&!a.some((o,j)=>j!==i&&o&&(j<i||wishKey(o)!==wishKey(s))&&wishKey(o).includes(wishKey(s)))).join('. ')).slice(0,300); // after the second pick, the AI's sentence already holds the customer's words
    return finishChat(d);
  }
  if(CH.a.length<CH.fixed){setTimeout(()=>{CH.typing=false;if(chatOpen())drawChat()},chatDelay());return} // still in the fixed opening questions
  const t0=Date.now();let d=null,why='';try{d=await chatTurn()}catch(e){why=fellWhy(e)}
  if(CH.run!==run)return;
  if(why&&why!=='cap'&&(hidAt>=t0||away())&&CH.miss<AI_TRIES){if(why!=='offline')CH.miss++;await shown(120000);if(CH.run!==run)return;why='';try{d=await chatTurn()}catch(e){why=fellWhy(e)}if(CH.run!==run)return} // the page was hidden during the turn: asked again once it is back
  if(why&&holdQ(why))return; // a fixed question in its place, and the AI again with the next answer
  if(why&&!['cap','slow','offline'].includes(why)&&!offline()&&CH.miss<=AI_TRIES){await new Promise(r=>setTimeout(r,1500));if(CH.run!==run)return;why='';try{d=await chatTurn()}catch(e){why=fellWhy(e);CH.miss++}if(CH.run!==run)return} // no fixed question left to ask meanwhile: one more try after a short pause
  if(why)return goScript(why); // slow, down, at the day's limit, offline or a broken answer: the fixed questions take over
  const asked=CH.qs.filter(x=>x[2]==='ai').length;
  if(d&&d.ask&&asked<MAX_AI){CH.qs.push([d.ask,d.options||[],'ai']);CH.typing=false;if(chatOpen())drawChat();return}
  if(d&&d.done&&CHAIRS.includes(d.chair)&&TABLES.includes(d.table)){S.layout=d.layout==='bar'||d.layout==='long'?d.layout:'';CH.read=d.profile||null}
  else{ // the AI dropped out mid-way: the simpler picker works from what was already said
    S.layout='';d=null;CH.read=null;
    if(LIVE&&TICKET&&!offline())try{const r=await fetch(ADVISE,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ticket:TICKET,lang:chatLang(),guests:S.guests,session:typeof SID==='string'?SID:'',answers:turnsNow().map(({q,a})=>({q,a}))}),signal:quit(20000)});if(r.ok)d=await r.json()}catch(e){}
    if(CH.run!==run)return;
    CH.read=d&&d.profile||null;if(!d||!CHAIRS.includes(d.chair)||!TABLES.includes(d.table))d=ruleAdvice();
  }
  CH.pend=d;CH.qs.push(wishQ());setTimeout(()=>{CH.typing=false;if(chatOpen())drawChat()},chatDelay()); // last, the customer's own words
}
// the example at the last question fits the event: a knights table only where the style has one, high bar tables where many stand (UX round 16)
// The same two examples are the idea chips under the question (quick replies, 13.12): made from the event so far, never from the model.
const wishEx=()=>{const sk=styleKeyOf(ansOf('style'))||kindStyle(CH.a.join(' '))||'greek',tb=sk&&STYLES[sk]?STYLES[sk].table:'',st=['mixed','standing'].includes(seatSaid()||seatsOf(ansOf('seating')));
  if(MOURN.test(ansOf('kind')))return ['שולחן אבירים ארוך במרכז','כיסאות נוחים לאורחים מבוגרים']; // a memorial or a shiva gets no bar or kids' ideas (UX walk 26.12)
  return st?['עוד שולחנות בר גבוהים','פינת ישיבה ליד הבר']:!tb||tb==='tb-knight'?['שולחן אבירים ארוך במרכז','פינת ישיבה ליד הבר']:['פינת ישיבה ליד הבר','פופים לילדים']};
// "בעצם כולם יושבים" at the last question (its chip after a reception, or typed with a word of change): the seating answer is
// changed, said back, and the last question is asked again
function seatFix(v){const si=qAt('seating'),n0=CH.a.length;if(si<0||si>=n0)return false;const t=String(v||'').trim();
 if(t!==SEAT_ALL&&!(t.length<=40&&CHANGE.test(t)))return false;const k=seatsOf(glossed(t));if(!k||k===seatsOf(CH.a[si]))return false;
 CH.said0=CH.said0||{};CH.a[si]=SAID.seating[k][0];CH.qs.splice(n0,0,[CH.qs[n0][0],CH.qs[n0][1],'side']);CH.fixed++;CH.a.push(t.slice(0,300));
 CH.reply[n0]=k==='full'?'עדכנתי: כולם יושבים ליד שולחנות.':k==='mixed'?'עדכנתי: חלק יושבים וחלק עומדים.':recSeated()?'עדכנתי: '+recLine():'עדכנתי: זו קבלת פנים, עם ישיבה לרוב האורחים ומקום לעמוד.';CH.qs[n0+1]=wishQ();nextQ();return true}
function wishQ(){const ex=wishEx(),si=qAt('seating'),rec=si>=0&&si<CH.a.length&&seatsOf(CH.a[si])==='standing';return [`רוצים להוסיף משהו במילים שלכם? למשל: ${ex[0]}, או ${ex[1]}.`,rec?Q.wish[1].concat(SEAT_ALL):Q.wish[1],'wish']} // after a reception, one tap seats everyone
// A tapped idea goes into the text box (in the customer's language), so ideas can be combined and edited before sending; a second tap takes it out.
// The box is never focused here, so a phone does not open the keyboard. The chips are drawn unpressed: the box, not the state, says what is in.
// An idea chip reads as a label, so its English or Russian words start with a capital ("A lounge corner by the bar"); the sentence that offers the same ideas keeps them lower case
const capFirst=t=>{t=String(t||'');return /^[a-zа-яё]/.test(t)?t[0].toUpperCase()+t.slice(1):t};
function wishIdea(b){const f=$('cti');if(!f||!b)return;const lab=String(b.textContent||'').trim(),on=b.getAttribute('aria-pressed')!=='true';
  const parts=String(f.value||'').split(/\s*,\s*/).map(x=>x.trim()).filter(x=>x&&x!==lab);if(on)parts.push(lab);f.value=parts.join(', ');b.setAttribute('aria-pressed',on?'true':'false')}
// An idea in English, Russian or Arabic gets its Hebrew words after it, as typed Russian or Arabic does, so the list and the representative read it.
// Each idea is glossed in place, so the wish still splits into its parts; the customer never sees the gloss, and the order note keeps their own words.
const ideaGloss=v=>{const L=chatLang();if(L==='he')return v;let t=String(v||'');for(const h of wishEx()){const x=TR[h]&&TR[h][TRI[L]],i=x?t.toLowerCase().indexOf(x.toLowerCase()):-1;if(i>=0&&!t.slice(i+x.length).startsWith(' ⟨'))t=t.slice(0,i+x.length)+' ⟨'+h+'⟩'+t.slice(i+x.length)}return t};
// A piece the customer plainly said no to ("בלי שמשיות", "לא צריך שמשיות") leaves the list. Only pieces they can put back on the list screen,
// and only a plain no: "אולי בלי", "לא בטוח שצריך" or a question changes nothing and goes to the representative.
const OFFABLE={umb:[/^(?:ה)?(?:שמשי|מטרי(?:י?ה|י?ות)(?![א-ת]))|^(?:ה)?צל(?:\s|$)|^umbrellas?\b|^shade\b/i,'השמשיות','f'],fan:[/^(?:ה)?מאוו?ר(?:ר|ים)|^fans?\b/i,'המאווררים','m'],heater:[/^(?:ה)?(?:תנור|מחמם|מחממ|פטרי(?:ות|ית)\s+חימום|חימום)|^(?:patio\s+)?heat(?:ers?|ing)\b/i,'תנורי החימום','m'],bin:[/^(?:ה)?פח(?:ים|י)?(?:\s|$)|^(?:trash|garbage)\s+(?:bins?|cans?)\b|^bins?\b|^(?:trash|garbage)\b|^(?:ה)?אשפה/i,'הפחים','m']},OFF_LEAD=/^(?:ו?(?:בלי|ללא)\s+|ו?(?:לא|אין)\s+(?:צריך|צריכים|צריכה|רוצים|רוצה|צורך)\s+(?:ב-?)?|no\s+|without\s+|(?:we\s+)?don'?t\s+(?:need|want)\s+(?:any\s+)?)/i,OFF_TRAIL=/^(.+?)\s+(?:(?:זה\s+)?(?:לא|אין)\s+(?:צריך|צריכים|צריכה|רוצים|רוצה|צורך)|(?:are\s+|is\s+)?not\s+needed)\s*[.!]*$/i,OFF_HEDGE=/אולי|לא בטוח|נראה לי|כנראה|מקסימום|תלוי|maybe|not sure|probably|perhaps|depends|[?？]/i;
function offParts(t){const all=[],ps=wishParts(String(t||'')),take=(r,out)=>{for(const one of r.split(/\s+ו(?:גם\s+)?(?=\S)|\s+(?:and|or)\s+/i).map(x=>x.replace(/^(?:גם|את|the)\s+/i,'')))for(const [k,[re]] of Object.entries(OFFABLE))if(re.test(one)&&!out.includes(k))out.push(k)},
  bare=p=>!!p&&!OFF_HEDGE.test(p)&&p.trim().split(/\s+/).length<=3&&!/(?:^|\s)(?:כן|צריך|צריכים|רוצים|רוצה|yes|please|need|want)(?:$|\s|[.,!])/i.test(p)&&Object.values(OFFABLE).some(([re])=>re.test(p.trim().replace(/^(?:גם|את|the)\s+/i,'')));
  ps.forEach((w,i)=>{const out=[];all.push(out);for(const p of w.split(/[,،;]\s*/)){if(OFF_HEDGE.test(p))continue;const q=p.trim(),m=q.match(OFF_LEAD),e=m?null:q.match(OFF_TRAIL);if(!m&&!e)continue;take((m?q.slice(m[0].length):e[1]).replace(/^(?:את\s+|the\s+)/i,''),out)}
   // "בלי שמשיות ופחים" and "גם שמשיות וגם פחים לא צריך" come apart into two parts: a bare piece name takes the no of the part next to it
   if(!/[,،;]/.test(w)&&bare(w)&&((i>0&&!/[,،;]/.test(ps[i-1])&&OFF_LEAD.test(ps[i-1].trim())&&!OFF_HEDGE.test(ps[i-1]))||(i+1<ps.length&&!/[,،;]/.test(ps[i+1])&&OFF_TRAIL.test(ps[i+1].trim())&&!OFF_HEDGE.test(ps[i+1]))))take(w.trim(),out)});return all} // one list per part of wishParts(t)
function offOf(t){return [...new Set(offParts(t).flat())]}
// "בלי מפות": the tablecloths are a toggle on the list (S.add.cloth), not an engine extra, so they come off on their own; "בלי מפות צבעוניות" is a colour wish, not this
const CLOTH_OFF=/^(?:ה)?מפ(?:ות|ה)(?:\s+(?:בכלל|על\s+ה?שולחנות))?\s*[.!]*$|^(?:any\s+)?table\s*cloths?\s*[.!]*$/i;
function clothOffPart(p){p=String(p||'').trim();if(!p||OFF_HEDGE.test(p))return false;const m=p.match(OFF_LEAD);if(m)return CLOTH_OFF.test(p.slice(m[0].length));const t=p.match(OFF_TRAIL);return !!t&&CLOTH_OFF.test(t[1].trim().replace(/^(?:את|the)\s+/i,''))}
const clothOff=t=>wishParts(String(t||'')).some(clothOffPart);
// the engine puts a cloth on these tables whatever the toggle says (rules.json cloth_included / cloth_needed); the lists are the rules' own until the engine loads
const clothWith=()=>{const R=(typeof window!=='undefined'&&window.CaesarEngine&&window.CaesarEngine.rules)||{},t=S.pick&&S.pick.table;return (R.cloth_included||['tb-round']).includes(t)||(R.cloth_needed||['tb-oval']).includes(t)};
const WISH_MORE=/(?:^|[\s,])ו?(?:עוד|יותר|הרבה|כפול)(?:$|[\s,.!])|נוספ|\b(?:more|extra|additional|double)\b|больше|побольше|ещё|еще|дополнительн|المزيد|أكثر|اكثر|زيادة|إضافي|اضافي/i,WISH_SIZE=/גדול|גדולה|גדולים|ענק|\b(?:big|bigger|large|larger|huge)\b|больш(?:ой|ая|ое|ие|их)|огромн|كبير|أكبر|اكبر|ضخم/i; // not "long": "שולחן ארוך" and "a long knights table" are the long layout and the knights table, both in by themselves
const WISH_NOT=/(?:^|\s)(?:ו?(?:לא|בלי|ללא|אין)|no|without|don'?t)\s|(?:^|\s)(?:ו?יש\s+(?:לנו\s+|לי\s+|כבר\s+){0,2}(?!צורך|ל)(?=\S)|we\s+(?:already\s+)?(?:have|got)\s|we'?ve\s+got\s)|(?:^|\s|ש)מיותר(?:ים|ות|ת)?(?:$|[\s.,!])|unnecessary|not needed|no need/i; // a part that says they don't need a piece, or already have it
const WISH_ADDED='נכנסו למפרט: ',WISH_PASSED='העברתי את הבקשה לנציג, והוא יחזור אליכם על זה.',WISH_REST='את שאר הבקשה העברתי לנציג, והוא יחזור אליכם על זה.',wishKey=t=>String(t||'').replace(/ ⟨[^⟩]*⟩/g,'').replace(/^(?:בקשה|request)\s*:\s*/i,'').replace(/[\s.,!?;:،׳"'״\-]+/g,' ').trim().toLowerCase(); // a request said twice, or by the AI and the customer alike, is one request
function wishReplies(){
  const x=S.pick.x||{},sp=(()=>{try{return typeof specNow==='function'&&window.CaesarSpec?specNow():null}catch(e){return null}})(),line=re=>!!sp&&sp.lines.some(l=>re.test(l.id)&&(l.q||l.qty||1)>0);
  const CHECK=[[/אבירים|knight/i,()=>S.pick.table==='tb-knight'],[/עגול|round table/i,()=>S.pick.table==='tb-round'],[/אלון|\boak\b/i,()=>S.pick.table==='tb-oak'],[/שולחן (?:אחד )?ארוך|שולחנות מחוברים|long table/i,()=>S.layout==='long'],
   [{test:s=>/שולחנות? בר|שולחנות? גבוה|כיסאות בר|כסאות בר|סטנדים|bar tables?|high tables?|bar stools?|барн(?:ый|ые|ых) стул|كراسي (?:ال)?بار/i.test(s)||W_HIBAR.test(s)},()=>!!x.hibar||S.layout==='bar'],[{test:s=>/בר משקאות|(?:^|\s)[לו]?בר(?:\s|$)(?!מצו)|(?:^|\s)[לו]?ברים(?:\s|$)|drinks? bar|\bbars?\b(?! (?:tables?|stools?|mitz))|(?:^|[^а-яё])бар(?:ы|ов)?(?![а-яё])|(?:^|[^ء-ي])بار(?![ء-ي])/i.test(s.replace(/(?:שולחנו?ת?|כיסאות|כסאות)\s+בר|בר גבוה|طاول(?:ة|ات) (?:ال)?بار|كراسي (?:ال)?بار/g,' '))||W_BAR.test(s)},()=>!!x.bar||line(/^bar(?!stool)/)],[{test:s=>/פינת (?:ישיבה|טרקלין)|לאונג|ספה|ספות|lounge|sofas?|couch/i.test(s)||W_LOUNGE.test(s)||W_SOFA.test(s)},()=>!!x.sofa],[W_ARM,()=>!!x.arm],[W_POUF,()=>!!x.pouf],[W_BED,()=>!!x.bed],[{test:s=>/שולחנו?ת? קפה|coffee tables?/i.test(s)||W_COFFEE.test(s)},()=>!!x.coffee],[{test:s=>W_COUNTER.test(s.replace(/барн(?:ая|ую|ой) стойк\S*/gi,' '))},()=>!!x.counter],
   [{test:s=>/שמשי|מטרי(?:י?ה|י?ות)(?![א-ת])|צל(?:\s|$)|umbrella|shade/i.test(s)||W_UMB.test(s)},()=>sp?line(/^umb/):!!x.umb],[{test:s=>!!clothWish(s)},()=>!!S.add.cloth],[/מאוו?ר(?:ר|ים)|\bfans?\b/i,()=>line(/^fan/)],[/חימום|מחמם|מחממ|תנור|heater|heating/i,()=>line(/^heater/)],[/פח(?:ים|י)?(?:\s|$)|אשפה|\bbins?\b|trash|garbage/i,()=>line(/^bin/)],[/מזנון|buffet/i,()=>!!sp&&sp.lines.some(l=>l.group==='buffet')]];
  const ev=S.event||{},said=(fn,k)=>{const v=fn(unsaid(p0));return !!v&&v===ev[k]};let p0='',chg=false;
  const REP=': העברתי לנציג, והוא יחזור אליכם על זה.',wn=S.note.replace(/(?:^|[.]\s*)מספר האורחים שנכתב בשיחה: \d+/,''),offs=offParts(wn),r=wishParts(wn).map((p,pi)=>{p0=p;
   if(/^(?:טעיתי|סליחה|רגע|שינוי|תיקון|התבלבלתי|בעצם|אופס|sorry|oops|my bad|correction|wait|actually|change of plans)[\s.,!]*$/i.test(p.trim())){if(CHANGE.test(p))chg=true;return null} // "טעיתי", "sorry": the change that follows is the line
   if(/^שאלה מהשיחה:\s*$/.test(p.trim()))return null; // "שאלה מהשיחה: ומתי…": the "ו" split leaves the label alone, and the question is the next part (no empty ": העברתי לנציג" line)
   const ak=askOf(p);p=p.replace(/^שאלה מהשיחה:\s*/,'');if(ak)return {t:`${ak[2]?p.replace(/\s*[?？؟]+\s*$/,''):p}: ${ak[2]}`,p,ak:ak[2]}; // "כמה זה עולה: …", never "?:" (UX, 22.12)
   {const rn=relOf(S.note);if(CH.rel&&rn&&(relOf(p)||guestsIn(p)===Math.abs(rn)))return {t:`${relOf(p)?p:S.note.match(RELX)[0]}: עדכנתי ל-${CH.rel} אורחים.`};const gn=wishGuests(p)||(CH.rel&&rn?guestsIn(p):0);if(CH.rel&&rn&&gn&&gn!==CH.rel)return {t:`${p}: עדכנתי ל-${CH.rel} אורחים, כולל השינוי.`};if(gn>MAXG&&S.big)return {t:`${p}: יותר מ-${MAXG} אורחים זה כבר אירוע גדול, והנציג יחזור אליכם על זה.`};if(gn>=MING&&gn===S.guests)return {t:`${p}: עדכנתי ל-${gn} אורחים.`};if(gn>0&&gn<MING)return {t:`${p}: הרשימה מתחילה מ-${MING} אורחים, והנציג יתאים אותה ל-${gn}.`}} // "יגיעו 60 בסוף" at the last question
   if(CHANGE.test(p))chg=true; // "בעצם בחורף ובפנים": the part after a correction is the same correction
   if(chg||/^ו?לא\s/.test(p)){const n=/אורח|איש|אנשים|מוזמנ|guest|people|יגיעו|יהיו/i.test(p)?numOf(p):0;
    if(n&&S.big)return {t:`${p}: יותר מ-${MAXG} אורחים זה כבר אירוע גדול, והנציג יחזור אליכם על זה.`};
    if(n&&n===S.guests)return {t:`${p}: עדכנתי ל-${n} אורחים.`};
    if(said(settingOf,'setting')||said(foodOf,'food')||said(timeOf,'time')||said(seasonOf,'season')||((kindOf(ansOf('kind'))||{}).id!==ev.kind&&said(t=>{const k=kindOf(t);return k&&k.id!=='other'?k.id:''},'kind')))return {t:`${p}: עדכנתי את זה באירוע.`}}
   {const cw=clothWish(p);if(cw&&S.add.cloth&&cw.other)return {t:`${p}: המפות נכנסו למפרט, ואת הצבע העברתי לנציג.`}} // the colour is the request; the tablecloths are already in
   if(clothOffPart(p))return clothWith()?{t:`${p}: השולחן הזה יוצא עם מפה, אז העברתי את הבקשה לנציג.`}:!S.add.cloth?{t:`${p}: המפות לא ברשימה. אם תרצו, אפשר להוסיף אותן ברשימת הציוד.`}:{p,rep:true};
   const hit=CHECK.filter(([r])=>r.test(p)).concat(CHAIRS.filter(c=>P[c]&&P[c].n&&p.includes(P[c].n.split(' ')[0])).map(c=>[0,()=>S.pick.chair===c]));
   {const off=(offs[pi]||[]).filter(k=>x[k]===false);if(off.length)return {t:`${p}: ${off.map(k=>OFFABLE[k][1]).join(' ו')} לא ברשימה. אם תרצו, אפשר להוסיף ${off.some(k=>OFFABLE[k][2]==='m')?'אותם':'אותן'} ברשימת הציוד.`}}
   if(hit.length&&WISH_NOT.test(p))return sp&&hit.every(([,f])=>!f())?{t:`${p}: זה לא במפרט.`}:{p,rep:true}; // "בלי מאווררים", "יש לנו צל": a piece they don't want is never "in the spec"; "not in it" only when the spec was read, otherwise the representative hears
   if(hit.length&&hit.every(([,f])=>f())){const at=wn.indexOf(p),pre=at>0?wn.slice(Math.max(0,at-14),at).split(/[,;\n،؛.]/).pop():'',sz=WISH_SIZE.test(p),mr=WISH_MORE.test(pre+' '+p);return {t:`${p}: ${mr?'נכנס למפרט, ואת הכמות העברתי לנציג.':sz?'נכנס למפרט, ואת הגודל העברתי לנציג.':'נכנס למפרט.'}`}} // "בר גדול", "עוד שולחנות בר": the piece is in by the usual count, and the bigger size or the extra ones are the representative's (UX cross-check 27.12)
   return {p,rep:true,why:!hit.length&&WISH_WHO.test(p)}});
  // a part that only says who is coming is the reason for the part next to it: one line to the rep
  // Separate items ("בר משקאות, תאורה צבעונית") keep a line each.
  const isQ=p=>/[?？]\s*$/.test(p),out=[],seen=new Set(),uniq=r.filter(Boolean).filter(x=>{const key=wishKey(x.p||x.t);if(seen.has(key))return false;seen.add(key);return true});
  // the customer's own words, each part only for the representative: not read back to them (UX, 22.12). A part the out-of-catalog line already
  // no second "לנציג" when answered parts already said it
  const outSaid=x=>{const o=outsideOf(x.p,'wish');return o.length>0&&o.every(t=>(CH.out||[]).includes(t.he))};
  {const mine=wishKey(ansOf('wish'));if(uniq.length===1&&uniq[0].ak&&mine&&mine===wishKey(uniq[0].p))return [uniq[0].ak]} // the customer's whole request is one such question ("כמה זה עולה?"): the answer alone, their words are right above it (UX, 25.12)
  {const mine=wishKey(ansOf('wish'));if(uniq.length&&mine&&uniq.every(x=>x.rep&&!isQ(x.p)&&mine.includes(wishKey(x.p)))){const left=uniq.filter(x=>!outSaid(x)).length;return !left?[]:left<uniq.length?[WISH_REST]:[WISH_PASSED]}}
  // a part the out-of-catalog line already answered is not said again (UX 22.12)
  for(const x of uniq.filter(x=>!(x.rep&&!isQ(x.p)&&outSaid(x)))){const l=out[out.length-1];if(x.rep&&l&&l.rep&&(x.why||l.why)&&!isQ(x.p)&&!isQ(l.p)){l.p+=', '+x.p;l.why=false;continue}out.push(x)}
  // three or more parts are one line in the customer's words (UX 22.12)
  {const OK=/: נכנס למפרט\.$/,ok=out.filter(x=>!x.rep&&OK.test(x.t));if(ok.length>=3){const i=out.indexOf(ok[0]);out.splice(i,1,{t:WISH_ADDED+ok.map(x=>x.t.replace(OK,'').replace(/ ⟨[^⟩]*⟩/g,'')).join(', ')+'.'});for(const x of ok.slice(1))out.splice(out.indexOf(x),1)}}
  return out.map(x=>!x.rep?x.t:isQ(x.p)?`העברתי לנציג את השאלה: ${x.p.replace(/^ו?שאלה\s*:\s*/,'')} הוא יחזור אליכם על זה.`:x.p+REP)} // a question reads as one, with no "?:"
function finishChat(d){
  CH.redo=false;CH.keep=null;CH.ret=null;
  const Q='שאלה מהשיחה: ',wq=S.note&&!S.note.startsWith(Q)&&wishParts(S.note).length===1&&(askOf(S.note)||/[?？]\s*$/.test(S.note)); // a wish that is only a question is marked as one too
  S.note=[wq?Q+S.note:S.note,...(CH.side||[]).map(s=>Q+s),CH.few?`מספר האורחים שנכתב בשיחה: ${CH.few}`:''].map(s=>String(s||'').trim()).filter((s,i,a)=>s&&a.indexOf(s)===i).reduce((a,s)=>a?a+(/[.?!？]$/.test(a)?' ':'. ')+s:s,'').slice(0,300); // a price or delivery question asked during the chat reaches the representative with the order
  const x={};for(const e of EXTRAS)if((d.extras||[]).includes(e))x[e]=true;
  const wl=wishedOf(CH.a.filter((a,i)=>a!==NOSKIP&&CH.qs[i]&&!(CH.qs[i][1]||[]).includes(a)).concat(CH.wishWas?[CH.wishWas]:[]).join(' . ')).filter(e=>EXTRAS.includes(e));for(const e of wl)if(e!=='bar')x[e]=true;for(const e of offOf(ansOf('wish')===NOSKIP?'':ansOf('wish')))x[e]=false; // "פופים לילדים": what the customer asked for in words is in the pick, also when the rules or the AI left it out // what the AI did not pick stays unset, not false: false means the customer took it off, and the quantity engine then leaves it out
  // One long table in the customer's own words (any answer, the wish, or the long-table chip) is their choice: the AI's "rows" doesn't undo it,
  // and a round table in the set (the company set, or the AI's pick) gives way to a long table that goes with the chair, since round tables
  // can't be joined end to end (viz 26.12, UX: "שולחן אחד ארוך" still showed round tables). They asked for round tables too, or only the AI
  // said long: regular rows, as before.
  const own=CH.a.filter(a=>a!==NOSKIP).concat(S.note||'').join(' . '),LONGW=/שולחן (?:אחד )?ארוך|שולחנות מחוברים|(?:a\s+)?long table|(?:один\s+)?длинн\S*\s+стол|طاولة\s+(?:واحدة\s+)?طويلة/i,ownRound=/עגול|\bround\b|кругл|مستدير|دائري/i.test(own), // Russian and Arabic too (chat's review of #830)
   ownLong=LONGW.test(own)&&!/(?:לא|בלי|ללא|no|without|без|не|بدون|لا)\s+(?:צריך\s+|нужен\s+|нужно\s+)?(?:שולחן (?:אחד )?ארוך|שולחנות מחוברים|(?:a\s+)?long table|(?:один\s+)?длинн\S*\s+стол|طاولة\s+(?:واحدة\s+)?طويلة)/i.test(own)&&!ownRound;
  if(ownLong&&S.layout!=='bar')S.layout='long';
  let longSwap=false;if(S.layout==='long'&&P[d.table]&&P[d.table].q==='round'){if(ownLong){d={...d,table:/blk/.test(d.chair||'')?'tb-x':'tb-oak',reason:''};longSwap=true}else S.layout=''}
  S.pick={chair:d.chair,table:d.table,x};S.add.cloth=!!d.cloth||P[d.table].q==='round';
 S.clothMine=false;S.xMine={};
  S.xWish=wl.filter(e=>x[e]).reduce((o,e)=>(o[e]=true,o),{}); // only the customer's own words, not a tapped option; the page sends it to the engine as 'asked' (contract 1.4)
 S.col.cloth=COLORS[d.cloth_color]?d.cloth_color:'white';
  {const cw=clothWish(CH.a.filter((a,i)=>a!==NOSKIP&&CH.qs[i]&&!(CH.qs[i][1]||[]).includes(a)).concat(CH.wishWas?[CH.wishWas]:[]).join(' . '));if(cw){S.add.cloth=true;S.clothMine=true;if(cw.color)S.col.cloth=cw.color}} // the customer's own cloth colour goes in the pick (clothMine), never "to match the style" (UX 22.12)
  if(ansOf('wish')!==NOSKIP&&clothOff(ansOf('wish'))&&!clothWith())S.add.cloth=false; // "בלי מפות" wins over the style; a table that goes out with its cloth keeps it, and the list still offers them
  S.style=(styleKeyOf(ansOf('style'))?STYLES[styleKeyOf(ansOf('style'))].n:'')||(styleKeyOf(d.style)?STYLES[styleKeyOf(d.style)].n:d.style)||(choseStyle()?'':ansOf('style'))||(k=>k&&STYLES[k]?STYLES[k].n:'')(kindStyle(CH.a.join(' ')))||'';S.advised=true;S.edited=false;S.advice=d.reason||`בחרנו לכם ${P[d.chair].n} עם ${P[d.table].n}.`; // a style the AI names ("יווני") reads as the app's own name for it ("לבן")
  if(S.layout==='bar'){S.pick.x.hibar=true;if(!CH.ai||!d.done)S.advice=`המקום קטן לישיבה מלאה, אז הלכנו על אירוע קליל: ${nBar()} שולחנות בר, לכל אחד שני כיסאות בר.`}else if(S.layout==='long'&&(!CH.ai||!d.done||longSwap))S.advice+=' את השולחנות נחבר לשולחן אחד ארוך, כדי שכולם ייכנסו.';
  const ww=ansOf('wish'),rel=!CH.rel&&relOf(ww);if(rel){const tot=wishGuests(ww)||(/\d+\s*\+?\s*(?:איש|אנשים|אורחים|מוזמנים|guests|people)/i.test(String(ww).replace(RELX,' '))?guestsIn(ww):0),n=Math.max(MING,(tot||S.big||S.guests)+rel);if(n>MAXG){S.big=Math.min(2000,n);S.guests=MAXG}else{S.guests=n;S.big=0}CH.rel=S.big||S.guests} // "תוריד 10 אורחים" at the last question: once, from the count so far
  const g=rel?0:changedGuests()||wishGuests(ansOf('wish'));if(g>MAXG){S.big=Math.min(2000,g);S.guests=MAXG}else if(g>=MING){S.guests=g;S.big=0}else if(g>0){S.guests=MING;S.big=0;if(CH.few!==g){CH.few=g;S.note=[S.note,`מספר האורחים שנכתב בשיחה: ${g}`].filter(Boolean).join('. ').slice(0,300)}} // "בעצם יגיעו מאה ועשרים איש"
  S.event=eventProfile(CH.read);const dt=chatDate();if(dt){S.date=dt;S.dateChat=true} // a date typed in the chat fills the order form's date
  stash();track('chat_done',{kind:S.event.kind,season:S.event.season,time:S.event.time,setting:S.event.setting,food:S.event.food,seating:S.event.seating,n:CH.a.length,date:!!dt,...(CH.fell||CH.missWhy?{fell:CH.fell||'',miss:CH.miss||0,missed:CH.missWhy||''}:{})}); /* why the AI fell back or missed a turn (slow, down, cap, offline, cut), no customer words */
  CH.busy=false;CH.fin=true;if(S.note&&chatOpen()){const d=wishReplies();if(d&&d.length){CH.done=d;drawChat();return}} // the customer wrote a request: say what happened to each part, then they go on
  chatGoOn();
}
function chatGoOn(){CH.done=null;const was=chatOpen();closeSheet();if(was&&S.scr==='guests')analyze();else keep()} // straight on to the event picture
