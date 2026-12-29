// The customer's mail in the language they chatted in (14.12, coordinator: yes; the rep's copy stays Hebrew).
// The chat answers in English, Russian or Arabic (details.lang); the screens after it follow (chat/lang.js), and so does
// this copy of the spec. Only the mail's own words change: item names, reasons, the address, the style's name and the
// customer's note stay as they were written, and one line says so. Hebrew (or no language) gives the mail as before.
export type MailLang = "he" | "en" | "ru" | "ar";
export const MAIL_LANGS = ["en", "ru", "ar"] as const;
export const mailLang = (l?: string | null): MailLang => (MAIL_LANGS as readonly string[]).includes(String(l)) ? l as MailLang : "he";
const IX: Record<string, number> = { en: 0, ru: 1, ar: 2 };

// Every fixed customer-mail line, keyed by its Hebrew as deliver.ts writes it: [English, Russian, Arabic].
const WORDS: Record<string, [string, string, string]> = {
  // the tableware set's name in the customer's copy (same words as chat/lang.js), spec night 29.12
  "סט כלים לסועד": ["Place setting", "Набор посуды на гостя", "طقم أدوات لكل ضيف"],
  "סט כיבוד קל לסועד": ["Light refreshments set", "Набор для лёгкого угощения на гостя", "طقم ضيافة خفيفة لكل ضيف"],
  "כוסות ומפיות לסועד": ["Glasses and napkins", "Стаканы и салфетки на гостя", "أكواب ومناديل لكل ضيف"],
  "המפרט שלכם אצלנו": ["we have your list", "ваш список у нас", "قائمتكم لدينا"],
  "נציג של קיסר אירועים עובר על המפרט וחוזר אליכם עם הפרטים": ["A Caesar Events representative goes over your list and gets back to you with the details", "Представитель Caesar Events просмотрит ваш список и свяжется с вами", "يراجع مندوب من قيصر للمناسبات قائمتكم ويعود إليكم بالتفاصيل"],
  "במייל או בטלפון": ["by email or by phone at", "по почте или по телефону", "عبر البريد الإلكتروني أو الهاتف"],
  "במייל, או בטלפון למספר": ["by email, or by phone at", "по почте или по телефону", "عبر البريد الإلكتروني، أو على الهاتف"],
  "מה קורה עכשיו:": ["What happens now:", "Что дальше:", "ماذا يحدث الآن:"],
  "הנציג חוזר אליכם עם הפרטים.": ["The representative gets back to you with the details.", "Представитель связывается с вами и всё уточняет.", "يعود إليكم المندوب بالتفاصيل."],
  "מאשרים עם הנציג, ורק אז ההזמנה נסגרת.": ["You confirm with the representative, and only then is the order final.", "Вы подтверждаете с представителем, и только тогда заказ оформлен.", "تؤكدون مع المندوب، وعندها فقط يُثبَّت الطلب."],
  "את מועדי ההבאה והאיסוף של הציוד קובעים עם הנציג.": ["You set the delivery and pick-up times with the representative.", "Время доставки и вывоза оборудования вы согласуете с представителем.", "تحددون مواعيد توصيل المعدات واستلامها مع المندوب."],
  "רוצים לשנות משהו? ספרו לנציג כשיחזור אליכם, אין צורך לשלוח מפרט חדש.": ["Want to change something? Tell the representative when they get back to you. There's no need to send a new list.", "Хотите что-то изменить? Скажите представителю, когда он с вами свяжется. Новый список отправлять не нужно.", "تريدون تغيير شيء؟ أخبروا المندوب عندما يعود إليكم، ولا حاجة لإرسال قائمة جديدة."],
  "את השאלות מהשיחה העברנו לנציג, והוא יענה עליהן כשיחזור אליכם.": ["We passed the questions from the chat to the representative, who will answer them when they get back to you.", "Вопросы из чата мы передали представителю, он ответит на них, когда свяжется с вами.", "نقلنا الأسئلة من المحادثة إلى المندوب، وسيجيب عنها عندما يعود إليكم."],
  "הבקשה המיוחדת שלכם": ["Your special request", "Ваша особая просьба", "طلبكم الخاص"],
  "יש שאלה או שינוי? אפשר להשיב למייל הזה, והתשובה תגיע לנציג.": ["Any question or change? Reply to this email and it will reach the representative.", "Есть вопрос или изменение? Ответьте на это письмо, и ответ получит представитель.", "هل لديكم سؤال أو تغيير؟ يمكنكم الرد على هذا البريد، وسيصل الرد إلى المندوب."],
  "הדמיה של האירוע": ["A visualization of the event", "Визуализация мероприятия", "صورة توضيحية للمناسبة"],
  "ההדמיה להמחשה בלבד": ["The visualization is for illustration only", "Визуализация только для наглядности", "الصورة التوضيحية للعرض فقط"],
  " ומצורפת גם כקובץ": [" and is also attached as a file", " и также приложена файлом", " ومرفقة أيضًا كملف"],
  "העיצוב שעל השולחנות (פרחים, נרות ותאורה) אינו כלול בציוד, והרשימה שלמטה היא שקובעת.": ["Table styling (flowers, candles and lighting) isn't part of the equipment, and the list below is what counts.", "Оформление столов (цветы, свечи и освещение) не входит в оборудование, а решает список ниже.", "تزيين الطاولات (الزهور والشموع والإضاءة) غير مشمول في المعدات، والقائمة أدناه هي التي تحدد."],
  "לפתוח את ההדמיה": ["Open the visualization", "Открыть визуализацию", "فتح الصورة التوضيحية"],
  "(הקישור פתוח 30 ימים. אחרי זה אפשר לבקש את ההדמיה מהנציג).": ["(the link works for 30 days. After that, you can ask the representative for the visualization).", "(ссылка действует 30 дней. После этого визуализацию можно попросить у представителя).", "(الرابط صالح لمدة 30 يومًا. بعد ذلك يمكنكم طلب الصورة التوضيحية من المندوب)."],
  "ההדמיה (הקישור פתוח 30 ימים, ואחרי זה אפשר לבקש אותה מהנציג):": ["The visualization (the link works for 30 days, and after that you can ask the representative for it):", "Визуализация (ссылка действует 30 дней, а после этого её можно попросить у представителя):", "الصورة التوضيحية (الرابط صالح لمدة 30 يومًا، وبعد ذلك يمكنكم طلبها من المندوب):"],
  "הציוד, ולמה הוא ברשימה": ["The equipment, and why it's on the list", "Оборудование и почему оно в списке", "المعدات، ولماذا هي في القائمة"],
  "שמות הפריטים וחלק מההסברים לידם כתובים בעברית. הנציג יעבור איתכם על הרשימה.": ["Item names, and some of the notes beside them, are in Hebrew. The representative will go over the list with you.", "Названия позиций и некоторые пояснения к ним на иврите. Представитель пройдёт по списку вместе с вами.", "أسماء البنود وبعض الملاحظات بجانبها بالعبرية. سيراجع المندوب القائمة معكم."],
  "מה שהורדנו לבקשתכם": ["What we removed at your request", "Что мы убрали по вашей просьбе", "ما أزلناه بناءً على طلبكم"],
  "הבקשה שלכם": ["Your request", "Ваша просьба", "طلبكم"],
  "פרטי האירוע": ["Event details", "Детали мероприятия", "تفاصيل المناسبة"],
  "תאריך": ["Date", "Дата", "التاريخ"], "כתובת": ["Address", "Адрес", "العنوان"], "אורחים": ["Guests", "Гости", "الضيوف"], "סגנון": ["Style", "Стиль", "النمط"], "מספר בקשה": ["Request number", "Номер заявки", "رقم الطلب"],
  "קיבלתם את המייל הזה כי שלחתם מפרט דרך האפליקציה של קיסר אירועים. זו בקשה לנציג, עוד לא הזמנה. הכול בכפוף לזמינות. סבלות לא כלולה: הציוד נפרק ליד המשאית.": ["You're getting this email because you sent an equipment list through the Caesar Events app. It's a request to the representative, not an order yet. Everything depends on availability. Carrying isn't included: the equipment is unloaded next to the truck.", "Вы получили это письмо, потому что отправили список оборудования через приложение Caesar Events. Это запрос представителю, ещё не заказ. Всё зависит от наличия. Перенос не входит: оборудование выгружается у грузовика.", "وصلكم هذا البريد لأنكم أرسلتم قائمة معدات عبر تطبيق قيصر للمناسبات. هذا طلب إلى المندوب، وليس طلب شراء بعد. كل شيء حسب التوفر. الحمل غير مشمول: تُفرَّغ المعدات بجانب الشاحنة."],
  "קיבלתם את המייל הזה כי שלחתם מפרט דרך האפליקציה של קיסר אירועים. זו בקשה לנציג, עוד לא הזמנה. הכול בכפוף לזמינות.": ["You're getting this email because you sent an equipment list through the Caesar Events app. It's a request to the representative, not an order yet. Everything depends on availability.", "Вы получили это письмо, потому что отправили список оборудования через приложение Caesar Events. Это запрос представителю, ещё не заказ. Всё зависит от наличия.", "وصلكم هذا البريد لأنكم أرسلتم قائمة معدات عبر تطبيق قيصر للمناسبات. هذا طلب إلى المندوب، وليس طلب شراء بعد. كل شيء حسب التوفر."],
  // the group headings of a long list (deliver.ts GROUP_HEADS), in the same words as the spec page (chat/lang.js)
  "שולחנות": ["Tables", "Столы", "الطاولات"], "ישיבה": ["Seating", "Сидячие места", "الجلوس"], "פינות ישיבה": ["Lounge corners", "Зоны отдыха", "زوايا جلوس"],
  "בר": ["Bar", "Бар", "البار"], "מזנונים": ["Buffets", "Буфеты", "البوفيهات"], "נוחות במקום": ["Comfort on site", "Комфорт на месте", "الراحة في المكان"],
  "שירות ואירוח": ["Service and hosting", "Обслуживание и приём гостей", "الخدمة والضيافة"], "מפות וטקסטיל": ["Tablecloths and textiles", "Скатерти и текстиль", "المفارش والأقمشة"],
  "כלי אוכל": ["Tableware", "Посуда", "أدوات الطعام"],
  "עיצוב ואווירה": ["Decor", "Декор", "الديكور"], "ציוד מטבח": ["Kitchen equipment", "Кухонное оборудование", "معدات المطبخ"], "מבנים וחזיתות": ["Structures and facades", "Конструкции и фасады", "هياكل وواجهات"],
  "ציוד נוסף": ["More equipment", "Дополнительное оборудование", "معدات إضافية"],
  "חלק מהפריטים שבחרתם מהאתר לא נכנסו לבקשה הזו: אפשר לשלוח עד 60 פריטים מהאתר בבקשה אחת. הנציג ישלים איתכם את השאר.": ["Some of the pieces you picked from the site aren't in this request: one request takes up to 60 pieces from the site. The representative will go over the rest with you.", "Часть предметов, которые вы выбрали на сайте, не вошла в эту заявку: в одну заявку можно включить до 60 предметов с сайта. Представитель обсудит с вами остальные.", "بعض القطع التي اخترتموها من الموقع لم تدخل في هذا الطلب: يمكن إرسال حتى 60 قطعة من الموقع في طلب واحد. سيراجع المندوب الباقي معكم."],
  "בחרתם": ["You chose this", "Вы выбрали", "اخترتم هذا"], // the reason on a piece the customer picked (CUST_REASON), as the screens say it (chat/lang.js)
  "הוספנו": ["Added by us", "Мы добавили", "أضفناه"], "לאישורכם": ["For your approval", "На согласование", "بانتظار موافقتكم"],
  "לא בטוח שנכנס במקום שצילמתם. הנציג יבדוק איתכם.": ["It may not fit in the place you photographed. The representative will check with you.", "Может не поместиться в месте на вашем фото. Представитель уточнит у вас.", "قد لا يتسع في المكان الذي صوّرتموه. سيتحقق المندوب معكم."],
  "לא בטוח שנכנס במקום לדוגמה. הנציג יבדוק איתכם.": ["It may not fit in the sample place. The representative will check with you.", "Может не поместиться в примерном месте. Представитель уточнит у вас.", "قد لا يتسع في المكان النموذجي. سيتحقق المندوب معكم."],
  "קיסר אירועים": ["Caesar Events", "Caesar Events", "قيصر للمناسبات"],
  "השרון וקיסריה": ["Sharon and Caesarea", "Шарон и Кесария", "الشارون وقيسارية"], "גוש דן והמרכז": ["Tel Aviv area and the center", "Гуш-Дан и центр", "غوش دان والمركز"], "ירושלים והסביבה": ["Jerusalem and the area", "Иерусалим и окрестности", "القدس والمنطقة"], "צפון / דרום": ["North / South", "Север / Юг", "الشمال / الجنوب"], // the area in the customer's language, as the app says it (five orders, 28.12)
  "ההדמיה מצורפת כקובץ. היא להמחשה בלבד: העיצוב שעל השולחנות אינו כלול בציוד, והרשימה היא שקובעת.": ["The visualization is attached as a file. It's for illustration only: table styling isn't part of the equipment, and the list is what counts.", "Визуализация приложена файлом. Она только для наглядности: оформление столов не входит в оборудование, а решает список.", "الصورة التوضيحية مرفقة كملف. وهي للعرض فقط: تزيين الطاولات غير مشمول في المعدات، والقائمة هي التي تحدد."],
  "ההדמיה:": ["The visualization:", "Визуализация:", "الصورة التوضيحية:"],
  "בדיקה בלבד.": ["Test only.", "Только проверка.", "اختبار فقط."],
  "כלול": ["Included", "Включено", "مشمول"], "יחידה אחת": ["1 unit", "1 штука", "قطعة واحدة"], "זוג אחד": ["1 pair", "1 пара", "زوج واحد"],
  // the event's date as the chat now asks it (release 9): an approximate day ("בערך 12.6.2027"), or none yet, and the time of day
  "בערך": ["about", "примерно", "حوالي"], "התאריך עוד פתוח": ["The date is still open", "Дата ещё не выбрана", "التاريخ لم يُحدَّد بعد"],
  "בבוקר": ["in the morning", "утром", "صباحًا"], "בצהריים": ["at noon", "днём", "ظهرًا"], "ביום": ["during the day", "днём", "نهارًا"], "בערב": ["in the evening", "вечером", "مساءً"],
  "(משוער)": ["(approximate)", "(примерно)", "(تقريبي)"],
  "אפשר גם להתקשר למשרד:": ["You can also call the office:", "Можно также позвонить в офис:", "يمكنكم أيضًا الاتصال بالمكتب:"],
};
export const mailWords = (L: MailLang) => (he: string) => L === "he" ? he : ((Object.hasOwn(WORDS, he) ? WORDS[he][IX[L]] : undefined) ?? he);
export const MAIL_WORD_KEYS = Object.keys(WORDS); // for the test: every key has three non-Hebrew words

const ruN = (n: number, a: string, b: string, c: string) => { const r = n % 100, d = n % 10; return r > 10 && r < 20 ? c : d === 1 ? a : d > 1 && d < 5 ? b : c; };
// Arabic counted nouns: 1 the singular, 2 the dual alone (no numeral), 3-10 the plural, 11-99 the singular accusative, 100, 101, 102... the singular
const arN = (n: number, pl: string, acc: string, two: string, one: string) => { const r = n % 100; return n === 2 ? two : `${n} ${r >= 3 && r <= 10 ? pl : r >= 11 ? acc : one}`; };
const UNITS: Record<string, [[string, string], [string, string, string], [string, string, string, string]]> = {
  "יחידות": [["unit", "units"], ["штука", "штуки", "штук"], ["قطع", "قطعة", "قطعتان", "قطعة"]],
  "סטים": [["set", "sets"], ["набор", "набора", "наборов"], ["أطقم", "طقمًا", "طقمان", "طقم"]],
  "סוגים": [["kind", "kinds"], ["вид", "вида", "видов"], ["أنواع", "نوعًا", "نوعان", "نوع"]],
  "זוגות": [["pair", "pairs"], ["пара", "пары", "пар"], ["أزواج", "زوجًا", "زوجان", "زوج"]],
};
// the engine writes the singular for one ("1 יחידה"): the same words as the plural
Object.assign(UNITS, { "יחידה": UNITS["יחידות"], "סט": UNITS["סטים"], "סוג": UNITS["סוגים"], "זוג": UNITS["זוגות"] });
// "4 יחידות" in the customer's language; a unit the engine names that is not here stays Hebrew ("3 פינות")
export function qtyIn(he: string, L: MailLang): string {
  if (L === "he") return he;
  const w = mailWords(L)(he); if (w !== he) return w;
  const m = he.match(/^(\d+) (\S+)$/); const u = m && Object.hasOwn(UNITS, m[2]) ? UNITS[m[2]] : undefined; if (!m || !u) return he;
  const n = +m[1];
  return L === "en" ? `${n} ${u[0][n === 1 ? 0 : 1]}` : L === "ru" ? `${n} ${ruN(n, ...u[1])}` : arN(n, ...u[2]);
}

// When, in the customer's language (release 9): "Thursday, 24 December 2026, in the evening", "about 12 June 2027, at noon"
// (an approximate day has no weekday: it isn't fixed), or "The date is still open". time: morning | noon | day | evening.
export const TIME_WORDS: Record<string, string> = { morning: "בבוקר", noon: "בצהריים", day: "בצהריים", evening: "בערב" };
export function whenIn(iso: string, L: MailLang, o: { soft?: boolean; open?: boolean; time?: string } = {}): string {
  const w = mailWords(L);
  if (o.open) return w("התאריך עוד פתוח");
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(iso || ""), d = new Date((iso || "") + "T12:00:00Z");
  const real = ok && !isNaN(+d) && d.toISOString().slice(0, 10) === iso;
  const day = !real ? (iso || "") : o.soft ? `${w("בערך")} ${new Intl.DateTimeFormat(L === "en" ? "en-GB" : L === "ar" ? "ar-JO-u-nu-latn" : L, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(d)}` : dateIn(iso, L);
  const tm = Object.hasOwn(TIME_WORDS, o.time || "") ? w(TIME_WORDS[o.time || ""]) : ""; // own keys only
  return [day, tm].filter(Boolean).join(L === "ar" ? "، " : ", ");
}
// "Thursday, 24 December 2026" in the customer's language (the date is the event's own day, so no time zone moves it). Arabic uses the local month names ("حزيران"), as the app does, with Latin digits (28.12)
export function dateIn(iso: string, L: MailLang, soft = false): string {
  // A date that only looks right ("2026-99-99", "2026-02-31") is shown as it came, never thrown on or rolled over
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(iso || ""), d = new Date((iso || "") + "T12:00:00Z");
  const real = ok && !isNaN(+d) && d.toISOString().slice(0, 10) === iso;
  const t = real ? new Intl.DateTimeFormat(L === "en" ? "en-GB" : L === "ar" ? "ar-JO-u-nu-latn" : L, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(d) : (iso || "");
  return t + (soft ? " " + mailWords(L)("(משוער)") : "");
}
// (26.12, the rep-reading pass) over 100 guests the list is built for 100: the customer's mail says so in one line, in the
// words the guests screen uses (chat/lang.js "רשימה ל-… אורחים מתוך כ-…"), so "100 מתוך כ-400" never stands alone
const ruGuests = (n: number) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? "гостя" : "гостей"}`; // "на 100 гостей", "на 21 гостя"
const arGuests = (n: number) => { const r = n % 100; return `${n} ${r > 2 && r < 11 ? "ضيوف" : r > 10 ? "ضيفًا" : "ضيف"}`; };
export const bigLineIn = (guests: number, big: number | undefined, L: MailLang) =>
  !big || big <= guests ? "" : L === "he" ? `רשימה ל-${guests} אורחים מתוך כ-${big}. נציג של קיסר ישלים את השאר.`
    : [`A list for ${guests} guests out of about ${big}. A Caesar representative will complete the rest.`, `Список на ${ruGuests(guests)} из примерно ${big}. Представитель Caesar дополнит остальное.`, `قائمة لـ${arGuests(guests)} من نحو ${big}. سيُكمل مندوب قيصر الباقي.`][IX[L]];
export const guestsIn = (guests: number, big: number | undefined, L: MailLang) =>
  big && big > guests ? [`${guests} of about ${big}`, `${guests} из примерно ${big}`, `${guests} من نحو ${big}`][IX[L]] : String(guests);
// After "на" Russian takes the weekday in the accusative ("на пятницу", not "на пятница"); the three that change (26.12)
const RU_ACC: Record<string, string> = { "среда": "среду", "пятница": "пятницу", "суббота": "субботу" };
export const ruOn = (date: string) => date.replace(/^(среда|пятница|суббота)(?=,|\s|$)/, (m) => RU_ACC[m]);
export const subjectIn = (no: string, date: string, L: MailLang) =>
  [`We got your equipment list${date ? " for " + date : ""} · request ${no}`, `Мы получили ваш список оборудования${date ? " на " + ruOn(date) : ""} · заявка ${no}`, `استلمنا قائمة معداتكم${date ? " ليوم " + date : ""} · الطلب ${no}`][IX[L]];
export const hiIn = (name: string, L: MailLang) => {
  const w = mailWords(L)("המפרט שלכם אצלנו");
  return name ? `${name}, ${w}` : w.charAt(0).toUpperCase() + w.slice(1);
};

// The style's name in the customer's language: the six styles the app offers, in the same words as the screens and the spec
// page (chat/lang.js). A style the app doesn't know stays as written (21.12).
const STYLES: Record<string, [string, string, string]> = {
  "לבן": ["White", "Белый", "أبيض"], "יווני": ["White", "Белый", "أبيض"], "בוהו שיק": ["Boho chic", "Бохо-шик", "بوهو شيك"], "כפרי": ["Rustic", "Деревенский", "ريفي"],
  "קלאסי": ["Classic", "Классический", "كلاسيكي"], "עסקי נקי": ["Clean and businesslike", "Строгий деловой", "عملي أنيق"], "מודרני": ["Modern", "Современный", "عصري"],
};
export const styleIn = (style: string, L: MailLang) => L === "he" || !Object.hasOwn(STYLES, style) ? style : STYLES[style][IX[L]];

// deliver.ts warm(): the line under the title, by style, in the customer's language
export function warmIn(style: string, guests: number, L: MailLang): string {
  const s = style || "", g = guests, i = IX[L];
  if (/לבן|יווני/.test(s)) return [`White, clean and full of light: an event for ${g} guests that feels like a holiday. All that's left is to raise a glass.`, `Белый цвет, чистые линии и много света: мероприятие на ${g} ${ruN(g, "гостя", "гостей", "гостей")}, как отпуск. Осталось только поднять бокалы.`, `أبيض ونظيف وكثير من الضوء: مناسبة لـ${arGuests(g)} تشعر وكأنها إجازة. لم يبقَ إلا رفع الكؤوس.`][i]; // the white set (once "יווני": Noam 21.12, the customer reads "לבן")
  if (/בוהו/.test(s)) return [`Boho chic at its best: natural wood, soft fabrics and lounge corners that invite your ${g} guests to stay a little longer.`, `Бохо-шик во всей красе: натуральное дерево, мягкие ткани и уголки отдыха, где вашим ${g} ${ruN(g, "гостю", "гостям", "гостям")} захочется задержаться.`, `بوهو شيك في أفضل حالاته: خشب طبيعي وأقمشة ناعمة وزوايا جلوس تدعو ضيوفكم الـ${g} للبقاء قليلًا.`][i];
  if (/כפרי/.test(s)) return [`A warm country feel: long wooden tables, soft light and ${g} guests around one good meal.`, `Тёплая деревенская атмосфера: длинные деревянные столы, мягкий свет и ${g} ${ruN(g, "гость", "гостя", "гостей")} за одним хорошим столом.`, `أجواء ريفية دافئة: طاولات خشبية طويلة وضوء ناعم و${arGuests(g)} حول وجبة واحدة طيبة.`][i];
  if (/עסקי/.test(s)) return [`Clean and tidy: a company event for ${g} guests where everything works, with time left for good conversations.`, `Чисто и чётко: корпоративное мероприятие на ${g} ${ruN(g, "гостя", "гостей", "гостей")}, где всё работает и остаётся время для хороших разговоров.`, `أنيق ومنظّم: مناسبة شركة لـ${arGuests(g)} يعمل فيها كل شيء، ويبقى وقت للأحاديث الجيدة.`][i];
  if (/מודרני/.test(s)) return [`Modern and clean: black, wood and a lounge corner where your ${g} guests will want to stay.`, `Современно и чисто: чёрный цвет, дерево и лаунж-зона, где вашим ${g} ${ruN(g, "гостю", "гостям", "гостям")} захочется остаться.`, `عصري وأنيق: أسود وخشب وزاوية استرخاء سيرغب ضيوفكم الـ${g} في البقاء فيها.`][i];
  if (/קלאסי/.test(s)) return [`Classic and elegant: an event where every detail is in place, and your ${g} guests feel you thought of them.`, `Классика и элегантность: мероприятие, где каждая деталь на месте, и ваши ${g} ${ruN(g, "гость чувствует", "гостя чувствуют", "гостей чувствуют")}, что о них подумали.`, `كلاسيكي وأنيق: مناسبة كل تفصيل فيها في مكانه، ويشعر ضيوفكم الـ${g} بأنكم فكّرتم بهم.`][i];
  return [`Your event is taking shape: ${g} guests, one place, and an event everyone will remember.`, `Ваше мероприятие обретает форму: ${g} ${ruN(g, "гость", "гостя", "гостей")}, одно место и праздник, который все запомнят.`, `مناسبتكم تأخذ شكلها: ${arGuests(g)}، ومكان واحد، ومناسبة سيتذكرها الجميع.`][i];
}

// A left-to-right copy of a right-to-left mail, for English and Russian. Gmail keeps only inline styles and drops logical
// CSS, so the mail is written with physical sides (mail.ts): this swaps them, right for left and left for right, in the
// attributes, the inline styles and the dark-mode selectors alike. Four-value padding and margin swap their sides too.
// Arabic keeps the right-to-left mail and only says its language. A Hebrew item name marked dir='rtl' (single quotes) keeps
// its own direction inside a left-to-right mail.
export function mailDir(html: string, L: MailLang): string {
  if (L === "he") return html;
  let h = html.replace(/<html lang="he"/, `<html lang="${L}"`).replace(/ lang="he"/g, ` lang="${L}"`);
  if (L === "ar") return h;
  const T = '[^\\s;"]+';
  const four = new RegExp(`\\b(padding|margin):(${T}) (${T}) (${T}) (${T})`, "g");
  const flip = (t: string) => t.replace(/direction:rtl/g, "direction:ltr")
    .replace(four, (_m, p, a, b, c, d) => `${p}:${a} ${d} ${c} ${b}`)
    .replace(/\b(right|left)\b/g, (x) => (x === "right" ? "left" : "right"));
  // only the layout: the style sheet, and the dir, align and style attributes; never the words, links or picture text
  h = h.replace(/<style>[\s\S]*?<\/style>/g, flip).replace(/ dir="rtl"/g, ' dir="ltr"').replace(/ (align|style)="[^"]*"/g, flip);
  return h;
}
