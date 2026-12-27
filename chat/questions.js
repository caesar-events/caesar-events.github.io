// Folder chat/: questions.js holds the chat's fixed questions and what it says back. Data only; needs words.js loaded first.
const NOSKIP='זה הכול, אפשר להמשיך';
// What the chat learned about the event, in words for the spec and the rep: when, where, food.
const EVW={summer:'בקיץ',winter:'בחורף',mid:'באביב או בסתיו',morning:'בבוקר',day:'ביום',evening:'בערב',outdoor:'בחוץ',indoor:'בפנים',both:'בפנים ובחוץ',buffet:'מזנון',served:'הגשה לשולחנות',light:'כיבוד קל',none:'בלי אוכל'};
// The questions: [question, tappable answers, what it is about]
const Q={kind:['איזה אירוע אתם מתכננים?',['mitzvah','birthday','family','brit','company','wedding','henna','holiday'].map(i=>KINDS.find(k=>k.id===i).n),'kind'],
 guests:['כמה אורחים מגיעים?',['20','30','50','80'],'guests'],
 when:['מתי האירוע? אפשר גם לכתוב תאריך, למשל 15 באוגוסט.',['קיץ, ביום','קיץ, בערב','אביב או סתיו, ביום','אביב או סתיו, בערב','חורף, ביום','חורף, בערב'],'when'],
 place:['האירוע בחוץ או בפנים?',['בחוץ, בחצר או בגינה','בפנים','גם וגם'],'place'],
 food:['איך מגישים את האוכל?',['מזנון','הגשה לשולחנות','רק כיבוד קל'],'food'],
 seating:['איך האורחים יושבים?',['כולם סביב שולחנות','חלק יושבים וחלק עומדים','קבלת פנים עם מקום לעמידה'],'seating'],
 holiday:['איזה חג?',HOLIDAYS.filter(h=>h.id!=='independence').map(h=>h.n),'holiday'],
 style:['איזה סגנון אתם רוצים?',['לבן','בוהו שיק','כפרי','קלאסי'],'style'], // "ציוד לבן", never "יווני" (Noam 21.12); the style question itself is no longer asked
 wish:['רוצים להוסיף משהו במילים שלכם? למשל: שולחן אבירים ארוך במרכז, או פינת ישיבה ליד הבר.',[NOSKIP],'wish']};
const STYLE_WORK=['עסקי נקי','מודרני','קלאסי','כפרי'];
const QS=[Q.kind,Q.when,Q.place,Q.food,Q.seating,Q.wish]; // the fixed script (guests come from the guests screen). No style question: the customer doesn't pick furniture in the chat, we do (Noam, 21.12)
const AIQ=[Q.kind,Q.when,Q.place,Q.food]; // the AI-led chat opens with these (guests come from the guests screen), asks about the place, and ends with Q.wish
const MAX_AI=2; // the AI's own questions, at most
// When the customer's own photo plainly shows whether the place is outdoors or indoors, the chat does not ask it:
// it answers the question itself and tells the customer what it saw. The sample place is outdoors (a paved square by the sea), so it is not asked either.
const SEEN={outdoor:['בחוץ (לפי התמונה)','ראיתי בתמונה שהאירוע בחוץ.'],indoor:['בפנים (לפי התמונה)','ראיתי בתמונה שהאירוע בפנים.'],both:['גם וגם (לפי התמונה)','ראיתי בתמונה שיש גם חלק פנימי וגם חלק בחוץ.'],sample:['בחוץ (המקום לדוגמה)','המקום לדוגמה נמצא בחוץ, מול הים.']};
// The same for a question that an earlier answer already answered ("ארוחת ערב של חנוכה בחצר" answers when and where):
// the chat fills it in and says what it understood, so the customer is not asked twice.
const SAID={place:{outdoor:['בחוץ','הבנתי שהאירוע בחוץ.'],indoor:['בפנים','הבנתי שהאירוע בפנים.'],both:['גם וגם','הבנתי שיש גם חלק בפנים וגם חלק בחוץ.']},
 food:{buffet:['מזנון','הבנתי שהאוכל יוגש במזנון.'],served:['הגשה לשולחנות','הבנתי שהאוכל יוגש לשולחנות.'],light:['רק כיבוד קל','הבנתי שיהיה רק כיבוד קל.'],none:['בלי אוכל','הבנתי שלא יהיה אוכל.']},
 seating:{full:['כולם סביב שולחנות','הבנתי שכולם יושבים סביב שולחנות.'],mixed:['חלק יושבים וחלק עומדים','הבנתי שחלק מהאורחים יושבים וחלק עומדים.'],standing:['קבלת פנים עם מקום לעמידה','הבנתי שזו קבלת פנים. נכין ישיבה לרוב האורחים, ויהיה גם מקום לעמוד.']},
 season:{summer:['קיץ','בקיץ'],winter:['חורף','בחורף'],mid:['אביב או סתיו','באביב או בסתיו']},time:{morning:'בבוקר',day:'ביום',evening:'בערב'}};
const THE_KIND={brit:t=>/קריאת (?:ה)?שם|naming ceremony/i.test(t)?'קריאת השם':/פדיון (?:ה)?בן/.test(t)?'פדיון הבן':(/בריתה|זבד|שמחת בת/.test(t)||KIDDUSH_GIRL.test(t))?'הבריתה':'הברית',henna:'החינה',enlist:'מסיבת הגיוס',birthday:'יום ההולדת',family:'האירוח',mitzvah:t=>/בת[ -]?מצו/.test(t)?'בת המצווה':/בר[ -]?מצו/.test(t)?'בר המצווה':'האירוע',
 mimouna:'המימונה',bachelorette:t=>/רווקים|bachelor(?!ette)/i.test(t)&&!/רווקות|רוקות|bachelorette/i.test(t)?'מסיבת הרווקים':'מסיבת הרווקות',toast:'הרמת הכוסית',wedding:t=>/אירוסין|ארוסין|engagement|помолвк|خطوب|خطبة/i.test(t)?'האירוסין':'החתונה',company:'אירוע החברה',holiday:'אירוע החג'};
// The translations live in chat/lang.js, loaded only for a chat in another language (14.12). Until then nothing is translated.
let TR={},trLine=()=>'';const TRI={en:0,ru:1,ar:2},trWhole=(s,L)=>TR[s]&&TR[s][TRI[L]]||trLine(s,L)||'';
