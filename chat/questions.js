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
 style:['איזה סגנון אתם רוצים?',['יווני','בוהו שיק','כפרי','קלאסי'],'style'],
 wish:['רוצים להוסיף משהו במילים שלכם? למשל: שולחן אבירים ארוך במרכז, או פינת ישיבה ליד הבר.',[NOSKIP],'wish']};
const STYLE_WORK=['עסקי נקי','מודרני','קלאסי','כפרי'];
const QS=[Q.kind,Q.when,Q.place,Q.food,Q.seating,Q.style,Q.wish]; // the fixed script (guests come from the guests screen)
const AIQ=[Q.kind,Q.when,Q.place,Q.food,Q.style]; // the AI-led chat opens with these (guests come from the guests screen), asks about the place, and ends with Q.wish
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
 mimouna:'המימונה',bachelorette:t=>/רווקים|bachelor(?!ette)/i.test(t)&&!/רווקות|רוקות|bachelorette/i.test(t)?'מסיבת הרווקים':'מסיבת הרווקות',toast:'הרמת הכוסית',wedding:'החתונה',company:'אירוע החברה',holiday:'אירוע החג'};
// What the chat says, for a customer who writes in English, Russian or Arabic (13.12). The keys are the Hebrew the chat uses;
// the customer reads the translation, while answers, the spec and the rep's note stay Hebrew. A line that is not here stays Hebrew.
const TR={
 'קיסר:':['Caesar:','Caesar:','قيصر:'],'אתם:':['You:','Вы:','أنتم:'], // who speaks, read by a screen reader only (phone pass, 13.12)
 // the warm word after the kind of event (KIND_ACK in chat.js)
 'יום הולדת, איזה כיף.':['A birthday, how fun.','День рождения, как здорово.','عيد ميلاد، ما أجمل ذلك.'],'מעולה.':['Great.','Отлично.','ممتاز.'],
 'נשמע נהדר.':['Sounds wonderful.','Звучит чудесно.','يبدو رائعًا.'],'מזל טוב!':['Congratulations!','Поздравляем!','مبروك!'],
 'כמה שאלות קצרות ואני מתאים לכם ציוד לאירוע.':['A few short questions and I\'ll match equipment to your event.','Несколько коротких вопросов, и я подберу оборудование для вашего мероприятия.','بعض الأسئلة القصيرة وسأختار لكم المعدات المناسبة لمناسبتكم.'],
 'איזה אירוע אתם מתכננים?':['What event are you planning?','Какое мероприятие вы планируете?','ما المناسبة التي تخططون لها؟'],
 'כמה אורחים מגיעים?':['How many guests are coming?','Сколько будет гостей?','كم عدد الضيوف؟'],
 'מתי האירוע? אפשר גם לכתוב תאריך, למשל 15 באוגוסט.':['When is the event? You can also write a date, for example August 15.','Когда мероприятие? Можно написать и дату, например 15 августа.','متى المناسبة؟ يمكنكم أيضًا كتابة تاريخ، مثلًا 15 أغسطس.'],
 'האירוע בחוץ או בפנים?':['Is the event outdoors or indoors?','Мероприятие на улице или в помещении?','هل المناسبة في الخارج أم في الداخل؟'],
 'איך מגישים את האוכל?':['How is the food served?','Как будет подаваться еда?','كيف سيُقدَّم الطعام؟'],
 'איך האורחים יושבים?':['How do the guests sit?','Как будут сидеть гости?','كيف سيجلس الضيوف؟'],
 'איזה חג?':['Which holiday?','Какой праздник?','أي عيد؟'],
 'איזה סגנון אתם רוצים?':['Which style would you like?','Какой стиль вы хотите?','ما الأسلوب الذي تريدونه؟'],
 'רוצים להוסיף משהו במילים שלכם? למשל: עוד שולחנות בר גבוהים, או פינת ישיבה ליד הבר.':['Anything to add in your own words? For example: more high tables, or a lounge corner by the bar.','Хотите добавить что-то своими словами? Например: ещё высокие барные столы или зона отдыха у бара.','هل تريدون إضافة شيء بكلماتكم؟ مثلًا: المزيد من طاولات البار العالية، أو ركن جلوس بجانب البار.'],
 'רוצים להוסיף משהו במילים שלכם? למשל: פינת ישיבה ליד הבר, או פופים לילדים.':['Anything to add in your own words? For example: a lounge corner by the bar, or poufs for the kids.','Хотите добавить что-то своими словами? Например: зона отдыха у бара или пуфы для детей.','هل تريدون إضافة شيء بكلماتكم؟ مثلًا: ركن جلوس بجانب البار، أو مقاعد بوف للأطفال.'],
 // the idea chips under the last question (wishEx): the same examples, one by one
 'עוד שולחנות בר גבוהים':['more high tables','ещё высокие барные столы','المزيد من طاولات البار العالية'],'פינת ישיבה ליד הבר':['a lounge corner by the bar','зона отдыха у бара','ركن جلوس بجانب البار'],
 'שולחן אבירים ארוך במרכז':['a long knights table in the middle','длинный рыцарский стол в центре','طاولة فرسان طويلة في الوسط'],'רעיונות לבקשה':['Ideas for your request','Идеи для пожелания','أفكار للطلب'],'פופים לילדים':['poufs for the kids','пуфы для детей','مقاعد بوف للأطفال'],
 'רוצים להוסיף משהו במילים שלכם? למשל: שולחן אבירים ארוך במרכז, או פינת ישיבה ליד הבר.':['Anything to add in your own words? For example: a long knights table in the middle, or a lounge corner by the bar.','Хотите добавить что-то своими словами? Например: длинный рыцарский стол в центре или зона отдыха у бара.','هل تريدون إضافة شيء بكلماتكم؟ مثلًا: طاولة فرسان طويلة في الوسط، أو ركن جلوس بجانب البار.'],
 'זה הכול, אפשר להמשיך':['That\'s all, let\'s continue','Это всё, можно продолжать','هذا كل شيء، يمكن المتابعة'],
 'תבחרו בשבילנו':['You choose for us','Выберите за нас','اختاروا لنا'],
 'יש לי תאריך':['I have a date','У меня есть дата','لدي تاريخ'],
 'לראות את האירוע':['See the event','Посмотреть мероприятие','مشاهدة المناسبة'],
 'קיבלתי. בודק מה מזה נכנס למפרט…':['Got it. Checking what of this goes into the list…','Понял. Проверяю, что из этого войдёт в список…','وصلني. أتحقق مما يدخل منه في القائمة…'],
 'מעולה, יש לי הכול. מכין לכם את האירוע…':['Great, I have everything. Preparing your event…','Отлично, у меня всё есть. Готовлю ваше мероприятие…','ممتاز، لدي كل شيء. أجهّز لكم المناسبة…'],
 // the tappable answers
 'ברית / בריתה':['Brit / baby naming','Брит / наречение','بريت / تسمية مولود'],'חינה':['Henna','Хина','حنّاء'],'מסיבת גיוס':['Enlistment party','Проводы в армию','حفلة تجنيد'],'יום הולדת':['Birthday','День рождения','عيد ميلاد'],
 'אירוח משפחתי':['Family gathering','Семейный приём','لقاء عائلي'],'בר / בת מצווה':['Bar / bat mitzvah','Бар / бат-мицва','بار / بات ميتسفا'],'מימונה':['Mimouna','Мимуна','ميمونة'],'מסיבת רווקות':['Bachelorette party','Девичник','حفلة توديع العزوبية'],
 'הרמת כוסית':['Toast','Тост','نخب'],'חתונה קטנה':['Small wedding','Небольшая свадьба','عرس صغير'],'אירוע חברה':['Company event','Корпоратив','مناسبة شركة'],'חג':['Holiday','Праздник','عيد'],
 'ראש השנה':['Rosh Hashanah','Рош а-Шана','رأس السنة العبرية'],'סוכות':['Sukkot','Суккот','عيد العُرش'],'חנוכה':['Hanukkah','Ханука','حانوكا'],'פורים':['Purim','Пурим','بوريم'],'פסח':['Passover','Песах','عيد الفصح اليهودي'],'שבועות':['Shavuot','Шавуот','شفوعوت'],'חג אחר':['Another holiday','Другой праздник','عيد آخر'],
 'קיץ, ביום':['Summer, daytime','Лето, днём','صيف، نهارًا'],'קיץ, בערב':['Summer, evening','Лето, вечером','صيف، مساءً'],'אביב או סתיו, ביום':['Spring or autumn, daytime','Весна или осень, днём','ربيع أو خريف، نهارًا'],'אביב או סתיו, בערב':['Spring or autumn, evening','Весна или осень, вечером','ربيع أو خريف، مساءً'],'חורף, ביום':['Winter, daytime','Зима, днём','شتاء، نهارًا'],'חורף, בערב':['Winter, evening','Зима, вечером','شتاء، مساءً'],
 'בחוץ, בחצר או בגינה':['Outdoors, in a yard or garden','На улице, во дворе или в саду','في الخارج، في ساحة أو حديقة'],'בפנים':['Indoors','В помещении','في الداخل'],'גם וגם':['Both','И то и другое','الاثنان معًا'],
 'מזנון':['Buffet','Шведский стол','بوفيه'],'הגשה לשולחנות':['Served at the tables','Подача к столам','تقديم على الطاولات'],'רק כיבוד קל':['Only light refreshments','Только лёгкие закуски','ضيافة خفيفة فقط'],
 'כולם סביב שולחנות':['Everyone at tables','Все за столами','الجميع حول الطاولات'],'חלק יושבים וחלק עומדים':['Some sit, some stand','Часть сидят, часть стоят','بعضهم يجلس وبعضهم يقف'],'קבלת פנים עם מקום לעמידה':['A reception with room to stand','Фуршет с местом, где можно стоять','استقبال مع مكان للوقوف'],
 'יווני':['Greek','Греческий','يوناني'],'בוהו שיק':['Boho chic','Бохо-шик','بوهو شيك'],'כפרי':['Rustic','Деревенский','ريفي'],'קלאסי':['Classic','Классический','كلاسيكي'],'עסקי נקי':['Clean and businesslike','Строгий деловой','عملي أنيق'],'מודרני':['Modern','Современный','عصري'],
 // what the chat says back
 'ראיתי בתמונה שהאירוע בחוץ.':['I saw in the photo that the event is outdoors.','Я увидел на фото, что мероприятие на улице.','رأيت في الصورة أن المناسبة في الخارج.'],
 'ראיתי בתמונה שהאירוע בפנים.':['I saw in the photo that the event is indoors.','Я увидел на фото, что мероприятие в помещении.','رأيت في الصورة أن المناسبة في الداخل.'],
 'ראיתי בתמונה שיש גם חלק פנימי וגם חלק בחוץ.':['I saw in the photo that there is an indoor part and an outdoor part.','Я увидел на фото, что есть часть в помещении и часть на улице.','رأيت في الصورة أن هناك جزءًا داخليًا وجزءًا خارجيًا.'],
 'המקום לדוגמה נמצא בחוץ, מול הים.':['The sample venue is outdoors, facing the sea.','Место для примера находится на улице, у моря.','المكان النموذجي في الخارج، مقابل البحر.'],
 'הבנתי שהאירוע בחוץ.':['I understood the event is outdoors.','Понял, мероприятие на улице.','فهمت أن المناسبة في الخارج.'],'הבנתי שהאירוע בפנים.':['I understood the event is indoors.','Понял, мероприятие в помещении.','فهمت أن المناسبة في الداخل.'],
 'הבנתי שיש גם חלק בפנים וגם חלק בחוץ.':['I understood there is an indoor part and an outdoor part.','Понял, часть в помещении и часть на улице.','فهمت أن هناك جزءًا في الداخل وجزءًا في الخارج.'],
 'הבנתי שהאוכל יוגש במזנון.':['I understood the food will be a buffet.','Понял, еда будет на шведском столе.','فهمت أن الطعام سيُقدَّم في بوفيه.'],'הבנתי שהאוכל יוגש לשולחנות.':['I understood the food will be served at the tables.','Понял, еду будут подавать к столам.','فهمت أن الطعام سيُقدَّم على الطاولات.'],
 'הבנתי שיהיה רק כיבוד קל.':['I understood there will be only light refreshments.','Понял, будут только лёгкие закуски.','فهمت أنه ستكون ضيافة خفيفة فقط.'],'הבנתי שלא יהיה אוכל.':['I understood there will be no food.','Понял, еды не будет.','فهمت أنه لن يكون هناك طعام.'],
 'הבנתי שכולם יושבים סביב שולחנות.':['I understood everyone sits at tables.','Понял, все сидят за столами.','فهمت أن الجميع يجلسون حول الطاولات.'],'הבנתי שחלק מהאורחים יושבים וחלק עומדים.':['I understood some guests sit and some stand.','Понял, часть гостей сидят, часть стоят.','فهمت أن بعض الضيوف يجلسون وبعضهم يقف.'],
 'הבנתי שזו קבלת פנים. נכין ישיבה לרוב האורחים, ויהיה גם מקום לעמוד.':['I understood it\'s a reception. We\'ll seat most guests, with room to stand too.','Понял, это фуршет. Подготовим места для большинства гостей, и будет где постоять.','فهمت أنه استقبال. سنجهّز مقاعد لمعظم الضيوف، وسيكون هناك مكان للوقوف أيضًا.'],
 'הבנתי שרוב האורחים יושבים, אז נכין כיסא לכל אחד.':['I understood most guests sit, so we\'ll prepare a chair for everyone.','Понял, большинство гостей сидят, поэтому подготовим стул для каждого.','فهمت أن معظم الضيوف يجلسون، لذا سنجهّز كرسيًا لكل واحد.'],
 'הבנתי שהרבה מהאורחים יעמדו. נכין ישיבה לרוב האורחים, ויהיה גם מקום לעמוד.':['I understood many guests will stand. We\'ll seat most guests, with room to stand too.','Понял, многие гости будут стоять. Подготовим места для большинства, и будет где постоять.','فهمت أن كثيرًا من الضيوف سيقفون. سنجهّز مقاعد لمعظمهم، وسيكون هناك مكان للوقوف.'],
 'השאלה שלכם תגיע לנציג עם המפרט.':['Your question will reach our representative with the list.','Ваш вопрос получит наш представитель вместе со списком.','سيصل سؤالكم إلى مندوبنا مع القائمة.'],
 'השאלה שלכם תגיע לנציג עם המפרט, והוא יענה עליה.':['Your question will reach our representative with the list, and they will answer it.','Ваш вопрос получит наш представитель вместе со списком и ответит на него.','سيصل سؤالكم إلى مندوبنا مع القائمة، وسيجيب عنه.'],
 'בינתיים בחרו את מה שהכי קרוב.':['Meanwhile, pick whatever is closest.','А пока выберите самый близкий вариант.','في هذه الأثناء اختاروا الأقرب.'],
 'נמשיך, והנציג ישלים את זה איתכם.':['Let\'s go on; the representative will complete this with you.','Продолжим, а представитель уточнит это с вами.','سنكمل، والمندوب سيكمل هذا معكم.'],
 'אין בעיה, נמשיך.':['No problem, let\'s go on.','Без проблем, продолжим.','لا مشكلة، سنكمل.'],'הנציג יבדוק את זה איתכם.':['The representative will check this with you.','Представитель уточнит это с вами.','المندوب سيتحقق من هذا معكم.'],
 'אין בעיה, נבחר לכם סגנון שמתאים למקום ולאירוע.':['No problem, we\'ll pick a style that suits the place and the event.','Без проблем, подберём стиль под место и мероприятие.','لا مشكلة، سنختار لكم أسلوبًا يناسب المكان والمناسبة.'],'אפשר להחליף אותו בשלב הבא.':['You can change it in the next step.','Его можно изменить на следующем шаге.','يمكن تغييره في الخطوة التالية.'],
 'לא הבנתי.':['I didn\'t understand.','Я не понял.','لم أفهم.'],'אפשר לבחור אחת מהתשובות, או לכתוב במילים שלכם.':['You can pick one of the answers, or write in your own words.','Можно выбрать один из ответов или написать своими словами.','يمكنكم اختيار إحدى الإجابات أو الكتابة بكلماتكم.'],
 'אין בעיה.':['No problem.','Без проблем.','لا مشكلة.'],'בחרו את מה שהכי קרוב, והנציג יעבור על זה איתכם.':['Pick whatever is closest, and the representative will go over it with you.','Выберите самый близкий вариант, а представитель всё уточнит с вами.','اختاروا الأقرب، والمندوب سيراجع ذلك معكم.'],
 'את המחיר תקבלו מנציג בהצעת מחיר, אחרי שתשלחו לו את המפרט בסוף.':['A representative will give you the price in a quote, after you send them the list at the end.','Цену вам назовёт представитель в предложении, после того как вы отправите ему список в конце.','سيعطيكم المندوب السعر في عرض سعر، بعد أن ترسلوا له القائمة في النهاية.'],
 'השאלה שלכם תגיע אליו.':['Your question will reach them.','Ваш вопрос дойдёт до него.','سيصله سؤالكم.'],
 'את מועד ההובלה ואת הזמינות יאשר לכם נציג, אחרי שתשלחו לו את המפרט בסוף.':['A representative will confirm the delivery time and availability, after you send them the list at the end.','Время доставки и наличие подтвердит представитель, после того как вы отправите ему список в конце.','سيؤكد لكم المندوب موعد التوصيل والتوفر، بعد أن ترسلوا له القائمة في النهاية.'],
 'אני עוזר דיגיטלי של קיסר אירועים, לא אדם.':['I\'m Caesar Events\' digital assistant, not a person.','Я цифровой помощник Caesar Events, а не человек.','أنا مساعد رقمي لشركة قيصر للمناسبات، ولست إنسانًا.'],
 'נציג אנושי יחזור אליכם אחרי שתשלחו לו את המפרט בסוף.':['A human representative will get back to you after you send them the list at the end.','Живой представитель свяжется с вами после того, как вы отправите ему список в конце.','سيعود إليكم مندوب بشري بعد أن ترسلوا له القائمة في النهاية.'],
 'נציג יחזור אליכם אחרי שתשלחו לו את המפרט בסוף.':['A representative will get back to you after you send them the list at the end.','Представитель свяжется с вами после того, как вы отправите ему список в конце.','سيعود إليكم مندوب بعد أن ترسلوا له القائمة في النهاية.'],
 'עוד כמה שאלות קצרות ונגיע לשם.':['A few more short questions and we\'ll get there.','Ещё несколько коротких вопросов, и мы дойдём до этого.','بضعة أسئلة قصيرة أخرى وسنصل إلى هناك.'],
 // the lines at the end, after each request or question
 'נכנס למפרט.':['Added to the list.','Добавлено в список.','أُضيف إلى القائمة.'],'העברתי לנציג.':['Passed to the representative.','Передал представителю.','حوّلته إلى المندوب.'],
 'העברתי לנציג, והוא יחזור אליכם.':['Passed to the representative, who will get back to you.','Передал представителю, он свяжется с вами.','حوّلته إلى المندوب، وسيعود إليكم.'],
 'מצטער לשמוע.':['Sorry to hear that.','Мне жаль это слышать.','يؤسفني سماع ذلك.'],
 'נציג של קיסר יחזור אליכם ויטפל בזה.':['A Caesar representative will call you back and take care of it.','Представитель Caesar перезвонит вам и займётся этим.','سيتصل بكم مندوب من قيصر ويهتم بالأمر.'],
 'רשמתי את זה בשבילו, ובינתיים נמשיך עם האירוע.':['I noted it for them. Meanwhile, let\'s go on with your event.','Я записал это для него. А пока продолжим с вашим мероприятием.','سجّلت ذلك له، وفي هذه الأثناء نكمل مع مناسبتكم.'],
 'בחוץ בחורף: נוסיף פטריות חימום.':['Outdoors in winter: we will add patio heaters.','На улице зимой: добавим уличные обогреватели.','في الخارج في الشتاء: سنضيف مدافئ خارجية.'],
 // outside the catalog (chat team, 13.12): chat.js OUT, one line per topic and the second sentence
 'שאלה על ביטוח אעביר לנציג, והוא יענה לכם.':['I\'ll pass a question about insurance to the representative, and they\'ll answer you.','Вопрос о страховке я передам представителю, и он вам ответит.','سأنقل سؤال التأمين إلى المندوب، وسيجيبكم.'],
 'העברתי לנציג, והוא יחזור אליכם על זה.':['Passed to the representative, who will get back to you about it.','Передал представителю, он свяжется с вами по этому поводу.','حوّلته إلى المندوب، وسيعود إليكم بخصوصه.'],
 'העברתי לנציג, והוא ייתן לכם הצעת מחיר.':['Passed to the representative, who will give you a quote.','Передал представителю, он пришлёт вам предложение с ценой.','حوّلته إلى المندوب، وسيعطيكم عرض سعر.'],
 'העברתי לנציג, והוא יאשר לכם את מועד ההובלה.':['Passed to the representative, who will confirm the delivery time.','Передал представителю, он подтвердит время доставки.','حوّلته إلى المندوب، وسيؤكد لكم موعد التوصيل.'],
 'אני עוזר דיגיטלי, לא אדם.':['I\'m a digital assistant, not a person.','Я цифровой помощник, а не человек.','أنا مساعد رقمي، ولست إنسانًا.'],
 // real-questions pass (13.12): lines that showed in Hebrew inside an English, Russian or Arabic chat, and the off-topic answer
 'לא הבנתי עד הסוף.':['I didn\'t quite get that.','Я не совсем понял.','لم أفهم تمامًا.'],
 'בזה אני לא יכול לעזור.':['I can\'t help with that.','С этим я не помогу.','لا أستطيع المساعدة في ذلك.'],
 'העוזר החכם לא עונה כרגע, אז נמשיך בשאלות קצרות.':["The smart assistant isn't answering right now, so let's go on with a few short questions.",'Умный помощник сейчас не отвечает, поэтому продолжим с короткими вопросами.','المساعد الذكي لا يجيب الآن، لذلك نكمل بأسئلة قصيرة.'],
 'כל מה שעניתם נשמר.':['Everything you answered is saved.','Всё, что вы ответили, сохранено.','كل ما أجبتم عليه محفوظ.'],
 'נראה שהחיבור לאינטרנט נפל.':['It looks like the internet connection dropped.','Похоже, пропало подключение к интернету.','يبدو أن الاتصال بالإنترنت انقطع.'],
 'נמשיך בשאלות קצרות, וכל מה שעניתם נשמר.':["Let's go on with a few short questions, and everything you answered is saved.",'Продолжим с короткими вопросами, и всё, что вы ответили, сохранено.','نكمل بأسئلة قصيرة، وكل ما أجبتم عليه محفوظ.'],
 'אני כאן כדי להתאים לכם ציוד לאירוע, אז נמשיך עם זה.':['I\'m here to match equipment to your event, so let\'s carry on with that.','Я здесь, чтобы подобрать оборудование для вашего мероприятия, так что продолжим.','أنا هنا لأختار لكم معدات لمناسبتكم، فلنكمل بذلك.'],
 // the field and the header
 'כתבו כאן בקצרה מה חשוב לכם':['Write briefly what matters to you','Коротко напишите, что для вас важно','اكتبوا هنا باختصار ما يهمكم'],'או כתבו במילים שלכם':['Or write in your own words','Или напишите своими словами','أو اكتبوا بكلماتكم'],
 'מקליד…':['typing…','печатает…','يكتب…'],'סיימנו':['Done','Готово','انتهينا'],
};
const TRI={en:0,ru:1,ar:2};
// Lines with a number or a date in them (real-questions pass, 13.12): "5 ביוני, רשמתי." and "הבנתי שיגיעו 60 אורחים, ועדכנתי את המספר."
const MON_TR=[['January','February','March','April','May','June','July','August','September','October','November','December'],
 ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'],
 ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر']];
const MON_HE_ALL=['ינואר','פברואר','מרץ','אפריל','מאי','יוני','יולי','אוגוסט','ספטמבר','אוקטובר','נובמבר','דצמבר'];
const ACKW={'קיץ':['Summer','Лето','الصيف'],'חורף':['Winter','Зима','الشتاء'],'אביב':['Spring','Весна','الربيع'],'סתיו':['Autumn','Осень','الخريف'],'אביב או סתיו':['Spring or autumn','Весна или осень','الربيع أو الخريف'],
 'בבוקר':['In the morning','Утром','في الصباح'],'ביום':['During the day','Днём','في النهار'],'בערב':['In the evening','Вечером','في المساء']};
const NOTED=[' noted.',', записал.','، سجّلت ذلك.'];
// outside the catalog: the topic names of chat.js OUT, for its one line (trLine below builds the sentence around them)
const OUT_TR={'מוזיקה והגברה':['Music and sound','Музыка и звук','الموسيقى والصوت'],'תאורה':['Lighting','Освещение','الإضاءة'],'פרחים, נרות ועיצוב':['Flowers, candles and decor','Цветы, свечи и декор','الزهور والشموع والزينة'],'מלצרים':['Waiters','Официанты','النُدُل'],'ברמן ואלכוהול':['A bartender and alcohol','Бармен и алкоголь','الساقي والكحول'],'צלם':['A photographer','Фотограф','المصوّر'],'אוהל, במה או חופה':['A tent, stage or chuppah','Шатёр, сцена или хупа','الخيمة أو المنصة أو الحوبا'],'גנרטור':['A generator','Генератор','المولّد'],'אטרקציות לילדים':['Kids\' attractions','Развлечения для детей','ألعاب الأطفال'],'עוגה':['The cake','Торт','الكعكة'],'שירותים ניידים':['Portable toilets','Мобильные туалеты','الحمامات المتنقلة'],'קייטרינג':['Catering','Кейтеринг','التموين'],'רחבת ריקודים':['A dance floor','Танцпол','حلبة الرقص'],'ניקיון':['Cleaning','Уборка','التنظيف'],'אבטחה':['Security','Охрана','الحراسة']};
function trLine(s,L){const i=TRI[L];if(i===undefined)return '';let x;
  if((x=s.match(/^(.+): את זה אני לא מוסיף לרשימה(, אבל רשמתי לנציג(?:, כדי שיתכנן (מקום וחשמל|את המקום))?)?\.$/))&&OUT_TR[x[1]]){const t=OUT_TR[x[1]][i],w=x[3]==='מקום וחשמל'?0:x[3]?1:x[2]?2:3; // UX, 14.12: one sentence, the rep part only when the reply doesn't say it already
    return [`${t}: I don't add this to the list${[', but I\'ve noted it for the representative, so they can plan space and power',', but I\'ve noted it for the representative, so they can plan the space',', but I\'ve noted it for the representative',''][w]}.`,`${t}: это я в список не добавляю${[', но записал для представителя, чтобы он спланировал место и электричество',', но записал для представителя, чтобы он спланировал место',', но записал для представителя',''][w]}.`,`${t}: هذا لا أضيفه إلى القائمة${['، لكني سجّلته للمندوب ليخطط للمكان والكهرباء','، لكني سجّلته للمندوب ليخطط للمكان','، لكني سجّلته للمندوب',''][w]}.`][i]}
  if((x=s.match(/^הבנתי שיגיעו (\d+) אורחים, ועדכנתי את המספר\.$/)))return [`Got it, ${x[1]} guests. I updated the number.`,`Понял, гостей будет ${x[1]}. Я обновил число.`,`فهمت، سيحضر ${x[1]} ضيفًا. حدّثت العدد.`][i];
  if((x=s.match(/^הבנתי שיגיעו בערך (\d+) אורחים\. נבנה רשימה ל-(\d+), ונציג של קיסר ישלים את השאר\.$/)))return [`Got it, about ${x[1]} guests. We'll build a list for ${x[2]}, and a Caesar representative will complete the rest.`,`Понял, около ${x[1]} гостей. Мы составим список на ${x[2]}, а представитель Caesar дополнит остальное.`,`فهمت، حوالي ${x[1]} ضيفًا. سنعدّ قائمة لـ ${x[2]}، وسيكمل مندوب قيصر الباقي.`][i];
  if((x=s.match(/^(.+), רשמתי\.$/))){ // "5 ביוני, בערב, רשמתי.", "יוני, רשמתי.", "חורף, רשמתי."
    const parts=x[1].split(/,\s*/).map(p=>{let d;const t=p.trim();
      if((d=t.match(/^(?:ב-?)?(\d{1,2}) ב(ינואר|פברואר|מרץ|מרס|אפריל|מאי|יוני|יולי|אוגוסט|ספטמבר|אוקטובר|נובמבר|דצמבר)(?: (\d{4}))?$/))){const m=MON_HE_ALL.indexOf(d[2]==='מרס'?'מרץ':d[2]);
        return (i===0?`${MON_TR[0][m]} ${d[1]}`:`${d[1]} ${MON_TR[i][m]}`)+(d[3]?(i===0?', ':' ')+d[3]:'')}
      if(/^\d{4}$/.test(t))return t;
      const m=MON_HE_ALL.indexOf(t==='מרס'?'מרץ':t);if(m>=0)return i===1?['январь','февраль','март','апрель','май','июнь','июль','август','сентябрь','октябрь','ноябрь','декабрь'][m]:MON_TR[i][m];
      return (ACKW[t]||[])[i]||''});
    if(parts.every(Boolean)){const j=parts.map((p,k)=>k?p.charAt(0).toLowerCase()+p.slice(1):p.charAt(0).toUpperCase()+p.slice(1)).join(i===2?'، ':', ');return j+(i===0?', noted.':NOTED[i])}}
  return ''}
