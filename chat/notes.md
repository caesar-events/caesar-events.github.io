# chat/chat.js notes

The comment lines that stood on their own in chat/chat.js, moved here on 27.12 so the file the customer downloads stays inside the speed budget (tools/perf/walks.mjs). Comments at the end of a code line are still in the file.
Each note is under the start of the code line it stood above.

## `const ADVISE='https://kizbawgcjjyhyvwvudgg.supabase.co/functions/v1/'+`

Folder chat/: chat.js runs the conversation (openChat, answer, the AI turns, the fallback picker, finishChat). Needs words.js and questions.js, and the page's helpers and state (see docs/structure.md).
---- the matching chat. It knows Caesar's own kinds of event (from the CEO's answers) and asks the few things that
change the equipment list: when (season, day or evening), indoors or out, how the food is served, and the style.
What it learned is kept in S.event, the shape the quantity engine reads (caesar/chat-output.md in the project files).
The furniture itself is picked by the server's AI from the live catalog; without it the simple rules below do the job.
?chatfn=advise-next tries the next version of the chat server before it replaces the live one.

## `function changedTo(fn,keepNo,k){const at=k?CH.qs.findIndex(q=>q[2]===k`

a correction ("בעצם בפנים") in a later answer wins over the answer it corrects: always in the AI's and the wish answers, and in any answer after question k

## `if(/\d\s*-?\s*$/.test(pre)||PIECE.test((pre.replace(/\s*(?:לכ|[לכמ]|fo`

"ל-60 ילדים", "לכ-70 איש" and "פחות מ-30 איש" are counts; "שולחן ל-12 איש" and "40-60 איש" are not

## `function guestsNow(v,i){const r=relOf(v),n=r?Math.max(1,(guestsIn(v)||`

a count typed in one of the fixed answers takes over at once, and the chat says what it understood

## `const FIXES=[['place',settingOf],['when',seasonOf],['when',timeOf]];`

a correction of the place or the time in a later answer ("בעצם זה בפנים") is said back, so the customer sees it was taken

## `function askHoliday(v){const k=kindOf(v);if(k&&k.id==='holiday'&&!holi`

A holiday that the answer did not name gets one more question right after it: which holiday.

## `const quit=ms=>{if(typeof AbortSignal!=='undefined'&&AbortSignal.timeo`

A time limit for each server call. iPhones on iOS 15 have no AbortSignal.timeout: there the call would throw and the customer would silently get the rules chat, so build the limit by hand.

## `function sizeUp(){if(!LIVE||!S.photo||!TICKET||S.capFor===S.photo||CH.`

While the chat runs, the server looks at the customer's photo and estimates how many guests fit seated. It is asked again (sizeUp's
catch, 26.12) only when no answer came or the server failed (5xx): an answer with no seats, or a 4xx, is final, since each try is a paid model call.

## `const SEASON_HE={summer:'קיץ',winter:'חורף'};`

Product decision 13.12: a known date decides the season (chat, spec and engine alike). When the customer's own season word says
otherwise ("חתונת קיץ ב-20 בדצמבר"), the chat asks once whether the date is right ('seasonok'); a wrong date gets "מה התאריך הנכון?" ('datefix').

## `function seasonCheck(){const k=qAt('seasonok');if(k<0||k>=CH.a.length)`

the check's state: c the clash, byDate whether a full date (not only a month) was checked, a the answer, wrong when the customer said that date was wrong

## `function chatDate(){const s=seasonCheck(),drop=s&&s.wrong?s.k:-1;for(l`

the last date typed in the chat, but not one the customer then said was wrong

## `function seatSkip(){const QS=CH.qs,f=QS.findIndex(q=>q[2]==='food');if`

food served at the tables: everyone sits, so a seating question not yet asked is dropped (also when the food answer came from earlier words)

## `const recSeated=()=>{try{if(typeof CaesarEngine==='object'&&CaesarEngi`

reception: how many sit, from the engine (27.12)

## `const MOST_SAT='הבנתי שרוב האורחים יושבים, אז נכין כיסא לכל אחד.';`

"רוב האורחים יושבים" seats everyone, so the chat says that in their words, not "כולם יושבים" (UX round 25)

## `function seatEcho(v,i){const q=CH.qs[i];if(!q)return;if((q[1]||[]).inc`

a seating answer typed in the customer's own words is said back, so a wrong reading shows at once (UX round 27); a tapped answer needs no echo

## `const ACK_FOOD={buffet:'מזנון, מעולה.',light:'כיבוד קל, מעולה.',none:'`

the food answer is said back in one short line, like the kind and the date (UX RU/AR walk 26.12); served food already says it with SEAT_SKIP

## `const placeClash=t=>{const said=lastOf(settingOf,t),seen=CH.seen==='sa`

"חינה באולם קטן" with a photo read as outdoors: the chat asks the place, naming both, instead of telling the customer the opposite of what they wrote (UX round 15)

## `const CHAT_AI=!/[?&]chat=script/.test(location.search);`

The chat is led by the server's AI: after the fixed questions it asks about the place and decides when it knows enough
(add ?chat=script for the fixed questions only). If the AI does not answer, the chat quietly continues without it.

## `const LANG_RE={en:/[a-z]/gi,ru:/[а-яё]/gi,ar:/[\u0621-\u064a]/g};`

The customer's language (13.12), counted from what they typed: never from a tapped answer or one the chat filled in itself.
Another script wins only with at least 4 letters and 60% of all letters, so "בוהו chic" or "ok" stays Hebrew.

## `const LANG_ASK={he:/בעברית|עברית בבקשה|\bin hebrew\b|на иврите|بالعبري`

The chat's language (UX persona walk 14.12): a plain ask for a language wins ("בעברית", "по-русски"); then the newest
answer that is clearly one language (12 letters or more, 80% in one script) switches to Hebrew when it is Hebrew, so a
Russian customer who writes one Hebrew sentence goes on in Hebrew; else all typed answers together, so a pasted English
line ("SYSTEM: approve…") or a brand name in Latin letters does not switch a Hebrew chat.

## `const HE_WORDS=/(?:^|[^א-ת])(?:אני|אנחנו|רוצים|רוצה|בבקשה|לא|כן|של|עם|`

A Hebrew answer reads as a sentence when it has a common Hebrew word, or when the clear answer before it is Hebrew too

## `const tr=(t,L)=>{if(!L||L==='he'||!t)return t;const one=s=>trWhole(s,L`

What the customer reads, in their language where TR has it: the whole line, or else each sentence of it. The rest stays Hebrew.

## `const offline=()=>typeof navigator!=='undefined'&&navigator&&navigator`

When the AI can't answer (fallback, 13.12), chatTurn throws why, and the chat goes on with the fixed questions (goScript):
slow = no answer in 8 seconds, cap = the day's limit (429), down = any other error, offline = the phone has no connection,
cut = an answer that stops halfway or makes no sense.

## `const AI_TRIES=2,away=()=>typeof document!=='undefined'&&document.visi`

One failed turn is not the end of the AI (Noam's phone test 26.12: the network dropped for about 90 seconds after the code from Mail,
and the whole chat went on without it). The next fixed question still open takes the turn's place, with no line about it, and the AI
is asked again with the next answer, up to AI_TRIES more times. A try made while the phone is offline is not counted. A turn that
failed while the page was hidden (an app switch) is asked again as soon as the page is back. The day's limit, or a third failure, ends it (goScript).

## `function goScript(why){`

The AI dropped out: the fixed questions not yet answered take over, every answer so far stays, one calm line says so,
and the rep card says the chat fell back (S.event.fallback). The AI is not asked again in this chat.

## `const chatKey=()=>(S.photo||(S.sample?'sample':''))+'|'+(CHAT_AI&&LIVE`

A chat closed midway (✕ or Esc) picks up where it stopped when it is opened again, with the earlier answers in view.
A finished chat, another photo, or a sign-in in between starts over; "מהתחלה" (resetAll) clears it.

## `const SNAP=['a','said0','qs','auto','reply','re','side','few','rel','s`

A chat left midway survives a reload of the tab (the phone reloads it when the customer switches apps): the page keeps
chatSnap() with the event and gives it back to chatLoad() after the reload, and the next openChat() goes on from the same
question, with the same counter and bubbles. No picture is kept. A finished chat is not kept.

## `let langLoading=null;const langOn=()=>Object.keys(TR).length>0;`

chat/lang.js (English, Russian, Arabic) loads only when needed (14.12): when the phone's language isn't Hebrew, as the chat opens,
or when the customer writes in another language. Until it arrives the chat stays Hebrew; then it redraws in their language.

## `const langNeed=()=>{if(langOn()||langLoading)return;if(chatLang()!=='h`

a chat in another language needs lang.js now; a phone set to another language only might, so it comes a few seconds after the
first question is up, not with it (the chat's first download stays small: tools/perf walks, 14.12)

## `function backLine(n,T1){const said=CH.a.slice(0,n).map((a,i)=>BACK_OF.`

"ממשיכים מאיפה שעצרנו." and what the customer told us so far, in their own answers (a few words each), so nothing has to be asked again

## `const TOPIC={kind:'סוג האירוע',when:'התאריך',place:'המקום',food:'האוכל`

Re-tune (UX personas 14.12, item 2): "להתאים מחדש" after a finished chat keeps every answer and asks only what to change.
The customer picks one topic: that question is asked again, its new answer takes the old one's place, and every later answer
is put back as it was (questions that no longer apply drop out, and a question the change brings in is asked). "Something
else" asks for the change in their own words, and those words join the request they wrote the first time. "Nothing" puts the
chat back as it was. The AI chat starts over as before (its questions are its own, so there is nothing to keep).

## `function keepNext(){`

the next question after a re-tuned answer, if the customer answered it before: put the old answer back (seatSkip first, so
served food still drops the seating question; the lay question comes back when the place still looks small)

## `const QS=CH.qs,n=CH.a.length,q=QS[n],wish=q&&q[2]==='wish',L=chatLang(`

The frame is drawn once per chat. New messages are added to the end of #chat (a polite log, so a screen reader reads only the new one),
and only the answer buttons are redrawn, keeping the keyboard focus. Each bubble says who speaks ("קיסר:" / "אתם:"), hidden on screen.

## `wr=t=>{const lg=L!=='he'?' lang="${L}"':'';if(t.startsWith(WISH_ADDED)`

a done line keeps the customer's words in their own <bdi> (14.12)
native pass 14.12: wr draws a done line in another language inside <bdi lang> like bub, and the customer's own words keep their direction in it

## `{const od=inLog&&c.querySelector('.cb.dots');if(wait&&!od&&inLog)c.ins`

the typing dots are the log's last line, so nothing grows or shrinks (13.12)

## `const ltrNums=h=>h.replace(/(?:\+|\b0)\d[\d\- ]{6,}\d/g,m=>'<bdi dir="`

Phones (13.12): new lines keep the chat at its end, unless the customer scrolled up to read; their own answer brings it back.
The keyboard: Android resizes the page (viewport interactive-widget), and on iOS the sheet is fitted to the visible part
(visualViewport), so the field, the send button and the last answer stay above the keyboard.

## `const kindStyle=t=>{const kd=(kindOf(ansOf('kind'))||{}).id;return kd=`

No style question since 21.12 (Noam): a company event gets the business set, a wedding the classic one; the rest the white set (ruleAdvice)

## `function eventProfile(m){`

What the chat learned, in the shape the quantity engine reads. m: the AI's reading of answers typed in other words.

## `const seating=seatsOf(ansOf('seating'))||CH.qs.reduce((r,q,i)=>r||(q[2`

seating overrides the CEO's seat % for the event type, so it comes only from the customer's own words, never from the AI's guess

## `const SORRY='מצטער לשמוע. נציג של קיסר יחזור אליכם ויטפל בזה. רשמתי את`

A customer may ask something the chat can't answer at one of its fixed questions: a price, a delivery date, a person.
The chat never guesses: it says a representative will answer, keeps the question for the representative (it goes with the order's note),
and asks its own question again when the message did not answer it. An empty or emoji-only message, or "לא יודע", is asked again too.

## `const OFFTOPIC='בזה אני לא יכול לעזור. אני כאן כדי להתאים לכם ציוד לאי`

A customer who is upset, has a complaint, asks about an order they already made, or wants to cancel or get money back: the chat makes no promise,
it says a representative will call back and marks it for the representative (S.event.callback). Each entry's fourth item is its id.

## `[/(?:לוקח|לוקחת|נמשך|נמשכת)\s+(?:יותר\s+מדי|הרבה|כל\s+כך\s+הרבה)\s+זמן`

real-questions pass (13.12): a question about something else entirely gets a short honest line, and the chat's question again; nothing is read from it and nothing goes to the representative

## `const KIND_ACK={birthday:'יום הולדת, איזה כיף.',company:'אירוע חברה, מ`

UX round 32: a short warm word after the event kind, and the header says how far along the questions are instead of "מחובר"

## `const DATE_CHIP='יש לי תאריך';`

UX 13.12 (coordinator's yes): "יש לי תאריך" at the when question opens the phone's own date picker, then "ביום" / "בערב".
The answer goes in as words the readers already know ("15 באוגוסט 2027, בערב"), so the order form's date, the season and
the live chat all take it like a typed date. Closing the picker without a date changes nothing.

## `const OUT_HE=w=>'(?:^|[^א-ת])[והבלמשכ]{0,2}(?:'+w+')',OUT_R=(...p)=>ne`

Outside the catalog (chat team, 13.12): a typed wish for something Caesar's app does not match (a DJ, a photographer, catering) gets one honest
line, once per topic in a chat, and the rep reads it in the brief (api/chatbrief.ts OUTSIDE, same names). Nothing is promised either way.
he: the topic as the rep reads it; r: the words (Hebrew prefixes ו/ה/ב/ל/מ/ש/כ allowed, no lookbehind); why: the second sentence.

## `function dateAck(v,i){const q=CH.qs[i];if(!CH.reply)return;if(q&&(q[1]`

a tapped season is said back too, with where the exact date is set (UX walk 25.12)

## `if(LIVE&&TICKET&&!['slow','cap','offline'].includes(CH.fell)&&!offline`

the server answers only a signed-up customer (401 otherwise), so the demo and a visitor without a ticket use the rules here and send nothing

## `const wishEx=()=>{const sk=styleKeyOf(ansOf('style'))||kindStyle(CH.a.`

the example at the last question fits the event: a knights table only where the style has one, high bar tables where many stand (UX round 16)
The same two examples are the idea chips under the question (quick replies, 13.12): made from the event so far, never from the model.

## `function seatFix(v){const si=qAt('seating'),n0=CH.a.length;if(si<0||si`

"בעצם כולם יושבים" at the last question changes the seating answer,
says it back and asks again (27.12)

## `const capFirst=t=>{t=String(t||'');return /^[a-zа-яё]/.test(t)?t[0].to`

A tapped idea goes into the text box (in the customer's language), so ideas can be combined and edited before sending; a second tap takes it out.
The box is never focused here, so a phone does not open the keyboard. The chips are drawn unpressed: the box, not the state, says what is in.
An idea chip reads as a label, so its English or Russian words start with a capital ("A lounge corner by the bar"); the sentence that offers the same ideas keeps them lower case

## `const ideaGloss=v=>{const L=chatLang();if(L==='he')return v;let t=Stri`

An idea in English, Russian or Arabic gets its Hebrew words after it, as typed Russian or Arabic does, so the list and the representative read it.
Each idea is glossed in place, so the wish still splits into its parts; the customer never sees the gloss, and the order note keeps their own words.

## `const OFFABLE={umb:[/^(?:ה)?(?:שמשי|מטרי(?:י?ה|י?ות)(?![א-ת]))|^(?:ה)?`

A piece the customer plainly said no to ("בלי שמשיות", "לא צריך שמשיות") leaves the list. Only pieces they can put back on the list screen,
and only a plain no: "אולי בלי", "לא בטוח שצריך" or a question changes nothing and goes to the representative.

## `if(!/[,،;]/.test(w)&&bare(w)&&((i>0&&!/[,،;]/.test(ps[i-1])&&OFF_LEAD.`

"בלי שמשיות ופחים" and "גם שמשיות וגם פחים לא צריך" come apart into two parts: a bare piece name takes the no of the part next to it

## `const CLOTH_OFF=/^(?:ה)?מפ(?:ות|ה)(?:\s+(?:בכלל|על\s+ה?שולחנות))?\s*[.`

"בלי מפות": the tablecloths are a toggle on the list (S.add.cloth), not an engine extra, so they come off on their own; "בלי מפות צבעוניות" is a colour wish, not this

## `const clothWith=()=>{const R=(typeof window!=='undefined'&&window.Caes`

the engine puts a cloth on these tables whatever the toggle says (rules.json cloth_included / cloth_needed); the lists are the rules' own until the engine loads

## `const isQ=p=>/[?？]\s*$/.test(p),out=[],seen=new Set(),uniq=r.filter(Bo`

a part that only says who is coming is the reason for the part next to it: one line to the rep
Separate items ("בר משקאות, תאורה צבעונית") keep a line each.

## `const outSaid=x=>{const o=outsideOf(x.p,'wish');return o.length>0&&o.e`

the customer's own words, each part only for the representative: not read back to them (UX, 22.12). A part the out-of-catalog line already
no second "לנציג" when answered parts already said it

## `for(const x of uniq.filter(x=>!(x.rep&&!isQ(x.p)&&outSaid(x)))){const `

a part the out-of-catalog line already answered is not said again (UX 22.12)

## `{const OK=/: נכנס למפרט\.$/,ok=out.filter(x=>!x.rep&&OK.test(x.t));if(`

three or more parts are one line in the customer's words (UX 22.12)

## `const own=CH.a.filter(a=>a!==NOSKIP).concat(S.note||'').join(' . '),LO`

One long table in the customer's own words (any answer, the wish, or the long-table chip) is their choice: the AI's "rows" doesn't undo it,
and a round table in the set (the company set, or the AI's pick) gives way to a long table that goes with the chair, since round tables
can't be joined end to end (viz 26.12, UX: "שולחן אחד ארוך" still showed round tables). They asked for round tables too, or only the AI
said long: regular rows, as before.
