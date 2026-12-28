// Folder chat/: questions.js holds the chat's fixed questions and what it says back. Data only; needs words.js loaded first.
const NOSKIP='להראות לי את האירוע',OLD_NOSKIP='זה הכול, אפשר להמשיך'; // the summary's one button (new chat, night 28.12)
// What the chat learned about the event, in words for the spec and the rep: when, where, food.
const EVW={summer:'בקיץ',winter:'בחורף',mid:'באביב או בסתיו',morning:'בבוקר',day:'ביום',evening:'בערב',outdoor:'בחוץ',indoor:'בפנים',both:'בפנים ובחוץ',buffet:'מזנון',served:'הגשה לשולחנות',light:'כיבוד קל',none:'בלי אוכל'};
// The questions: [question, tappable answers, what it is about]
const Q={kind:['ספרו לי על האירוע שלכם',['חתונה','בר / בת מצווה','יום הולדת','אירוע חברה','ברית / בריתה','אירוח משפחתי'],'kind'],
 guests:['כמה אורחים מגיעים?',['20','30','50','80'],'guests'],
 when:['מתי האירוע, בערך?',['עוד לא יודעים'],'when'], // Noam 28.12: an approximate date in the phone's calendar, then "באיזו שעה?" (TIME_Q); no season buttons
 place:['האירוע בחוץ או בפנים?',['בחוץ, בחצר או בגינה','בפנים','גם וגם'],'place'],
 food:['איך מגישים את האוכל?',['מזנון','הגשה לשולחנות','רק כיבוד קל'],'food'],
 seating:['ואיך האורחים, יושבים או עומדים?',['כולם סביב שולחנות','חלק יושבים וחלק עומדים','קבלת פנים עם מקום לעמידה'],'seating'],
 holiday:['איזה חג?',HOLIDAYS.filter(h=>h.id!=='independence').map(h=>h.n),'holiday'],
 style:['איזה סגנון אתם רוצים?',['לבן','בוהו שיק','כפרי','קלאסי'],'style'], // "ציוד לבן", never "יווני" (Noam 21.12); the style question itself is no longer asked
 wish:['זה מה שהבנתי. משהו לשנות או להוסיף?',[NOSKIP],'wish']};
const STYLE_WORK=['עסקי נקי','מודרני','קלאסי','כפרי'];
const QS=[Q.kind,Q.when,Q.place,Q.food,Q.wish];
const OVER100='יותר מ-100',OTHER_N='מספר אחר',GQ=['כמה אורחים בערך?',['20','40','60','80','100',OTHER_N,OVER100],'guests']; // coordinator 28.12: only the buttons; "מספר אחר" opens the − / + picker from the count so far // the page's quick numbers; Caesar's lists go up to 100, more goes to the rep // night 28.12: the count inside the chat, asked only when the page sets S.guestsAsk (no guests screen) and the first answer gave none // night 28.12 (Noam: "השאלות ממש מסורבלות"): one open question, then only when and food if missing; the place comes from the photo, the seating is a default shown in the summary, and the wish question is the summary
const OLD_QS=[Q.kind,Q.when,Q.place,Q.food,Q.seating,Q.wish]; // the old model-led chat (?chat=ai) and its fallback keep the seating question
const QUIET='\u2063'; // an answer the chat fills by itself without a line of its own: the summary shows it
const PLACE_GUESS='בחוץ (נבחר בשבילכם)',FOOD_GUESS=' (נבחר בשבילכם)',SEAT_ROW={full:'כיסא לכולם',mixed:'חלק יושבים וחלק עומדים',standing:'קבלת פנים עם מקום לעמידה'};
const OPEN_EX='למשל: חתונה באוגוסט, כ-100 אורחים',WISH_EX='משהו נוסף? למשל שולחן לעוגה'; // the fixed script (guests come from the guests screen). No style question: the customer doesn't pick furniture in the chat, we do (Noam, 21.12)
const AIQ=[Q.kind,Q.when,Q.place,Q.food]; // the AI-led chat opens with these (guests come from the guests screen), asks about the place, and ends with Q.wish
const MAX_AI=2; // the AI's own questions, at most
// When the customer's own photo plainly shows whether the place is outdoors or indoors, the chat does not ask it:
// it answers the question itself and tells the customer what it saw. The sample place is outdoors (a paved square by the sea), so it is not asked either.
const SEEN={outdoor:['בחוץ (לפי התמונה)','לפי התמונה, האירוע בחוץ.'],indoor:['בפנים (לפי התמונה)','לפי התמונה, האירוע בפנים.'],both:['גם וגם (לפי התמונה)','לפי התמונה, יש חלק בפנים וחלק בחוץ.'],sample:['בחוץ (המקום לדוגמה)','המקום לדוגמה נמצא בחוץ, מול הים.']};
// The same for a question that an earlier answer already answered ("ארוחת ערב של חנוכה בחצר" answers when and where):
// the chat fills it in and says what it understood, so the customer is not asked twice.
const SAID={place:{outdoor:['בחוץ','בחוץ, רשמתי.'],indoor:['בפנים','בפנים, רשמתי.'],both:['גם וגם','גם בפנים וגם בחוץ, רשמתי.']},
 food:{buffet:['מזנון','מזנון, רשמתי.'],served:['הגשה לשולחנות','הגשה לשולחנות, רשמתי.'],light:['רק כיבוד קל','רק כיבוד קל, רשמתי.'],none:['בלי אוכל','בלי אוכל, רשמתי.']},
 seating:{full:['כולם סביב שולחנות','כולם סביב שולחנות, רשמתי.'],mixed:['חלק יושבים וחלק עומדים','חלק יושבים וחלק עומדים, רשמתי.'],standing:['קבלת פנים עם מקום לעמידה','קבלת פנים: ישיבה לרוב האורחים, ומקום לעמוד.']},
 season:{summer:['קיץ','בקיץ'],winter:['חורף','בחורף'],mid:['אביב או סתיו','באביב או בסתיו']},time:{morning:'בבוקר',day:'ביום',evening:'בערב'}};
const THE_KIND={brit:t=>/קריאת (?:ה)?שם|naming ceremony/i.test(t)?'קריאת השם':/פדיון (?:ה)?בן/.test(t)?'פדיון הבן':(/בריתה|זבד|שמחת בת/.test(t)||KIDDUSH_GIRL.test(t))?'הבריתה':'הברית',henna:'החינה',enlist:'מסיבת הגיוס',birthday:'יום ההולדת',family:'האירוח',mitzvah:t=>/בת[ -]?מצו/.test(t)?'בת המצווה':/בר[ -]?מצו/.test(t)?'בר המצווה':'האירוע',
 mimouna:'המימונה',bachelorette:t=>/רווקים|bachelor(?!ette)/i.test(t)&&!/רווקות|רוקות|bachelorette/i.test(t)?'מסיבת הרווקים':'מסיבת הרווקות',toast:'הרמת הכוסית',wedding:t=>/אירוסין|ארוסין|engagement|помолвк|خطوب|خطبة/i.test(t)?'האירוסין':'החתונה',company:'אירוע החברה',holiday:'אירוע החג'};
// The translations live in chat/lang.js, loaded only for a chat in another language (14.12). Until then nothing is translated.
let TR={},trLine=()=>'';const TRI={en:0,ru:1,ar:2},trWhole=(s,L)=>TR[s]&&TR[s][TRI[L]]||trLine(s,L)||'';
