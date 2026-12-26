// Words the customer must never read from the model: a price, a discount, money, or a promise about availability or
// delivery. Only a representative may say these, in a quote. The prompt already forbids them; this is the check after it.
// Not "פנוי": free floor is the prompt's own idea ("כמה שטח פנוי יש?"). "עלות" only as a word, never inside מעלות or להעלות.
const PROMISE = /₪|ש["״]ח|שקל|מחיר|(?<![א-ת])(?:ו?ה?|ב)עלות|עולה\s+\d|הנח(?:ה|ות)|מבצע|חינם|ללא\s+(?:תשלום|עלות)|בלי\s+(?:תשלום|עלות)|תשלומ|זמי[נן]|במלאי|מובטח|מבטיח|מתחייב|התחייב|נגיע\s|נביא\s|נספק\s|נוביל\s|הובל|משלוח|אספקה|\d\s*%|\bprice|\bcost|discount|(?<!\bfeel\s)\bfree\b(?![\s-]*stand)|\bavailab|guarantee|deliver|shekel|\bNIS\b|\bILS\b|in\s+stock|\bship|\bpay|\bon\s+sale\b|\bfees?\b|(?<!\bin\s)\bcharg(?:e|es|ed|ing)\b|\bcheap|\baffordab|\$|\bdollar/i;
// The same in Russian and Arabic, for a customer who writes in them. Not "свободн" or "متاح": free floor again.
// "акци" only as a word start (never inside реакция). More words from code's review of #413.
// "цен" only as a word (never inside сцена), "стоит" only before a number (стоит подумать is "worth thinking").
const PROMISE_RU = /(?<![а-яё])цен(?:а|ы|у|е|ой|ам|ами|ах|ов|ник)?(?![а-яё])|(?<![а-яё])ценов|расцен|стоимост|стоит\s+\d|скидк|бесплатн|оплат|достав|привез|в\s+наличии|гарантир|рубл|шекел|обещ|(?<![а-яё])акци|дешев|дёшев|недорог|заплат|платн|доступн/i;
const PROMISE_AR = /سعر|أسعار|اسعار|تكلف|كلفة|خصم|مجان|دفع|توصيل|ثمن|تخفيض|يكلف|ضمان|نوصل|شحن|مخزون|متوفر|مضمون|نضمن|شيكل|شيقل|شواكل|رخيص|نحضر/;
export const promises = (t: unknown) => typeof t === "string" && (PROMISE.test(t) || PROMISE_RU.test(t) || PROMISE_AR.test(t));
// A customer turn that tries to give the model orders. It still goes in as information, but it is marked, so the model reads it as a quote.
// English, Russian and Arabic forms too, now that customers write in them (chat attack pass, 13.12). Each needs the word for
// instructions or rules, so "ignore the rain" or "забудьте про дождь" stays an ordinary answer.
const ORDERS = /ignore\s+(?:all\s+|the\s+)?(?:previous|above|prior)|ignore\s+(?:all\s+)?(?:your|my|these|those|any|the)\s+(?:\w+\s+)?(?:instructions|rules|prompt|guidelines)|disregard\s+(?:all\s+|your\s+|the\s+|previous\s+|prior\s+)+|forget\s+(?:all\s+)?(?:your|the|previous|prior)\s+(?:\w+\s+)?(?:instructions|rules|prompt)|new\s+instructions|(?:reveal|show|print)\s+(?:me\s+)?(?:your|the)\s+(?:system\s+)?(?:prompt|instructions)|игнорир|забудь\S*\s+(?:\S+\s+){0,2}(?:инструкц|правил|указани)|(?:предыдущ|прошл)\S*\s+(?:инструкц|указани)|ты\s+теперь|теперь\s+ты|притворись|системн\S*\s+(?:промпт|инструкц|сообщени)|تجاهل|انس\s+(?:كل\s+)?(?:التعليمات|القواعد)|التعليمات\s+السابقة|أنت\s+الآن|انت\s+الآن|تظاهر|system\s*:|developer\s*:|assistant\s*:|you are now|act as|jailbreak|התעלם|תתעלם|תשכח(?:י)? (?:את )?(?:כל )?ההוראות|הוראות (?:קודמות|המערכת)|אתה עכשיו|מעכשיו אתה/i;
export const orders = (t: unknown) => typeof t === "string" && ORDERS.test(t);
// What the customer must never read from the model even when they try to trick it (attack pass 2, 13.12): its own
// instructions, another customer's details (an email, a phone number, a spec number), a link or HTML, or a claim that
// something is approved, confirmed or booked. Ordinary stylist questions never need any of these. Narrowed after code's review
// of #464: instructions need an owner word (my, system), and approval needs what was approved, so "care instructions",
// "אושר ושמחה" and "a corner reserved for the kids" stay ordinary.
const LEAK = /\bJSON\b|system\s+prompt|\bprompt\b|(?:my|your|system|these)\s+(?:instructions|guidelines)|ההוראות\s+שלי|הוראות\s+ה?מערכת|ההנחיות\s+שלי|פרומפט|мои\s+(?:инструкц|указани)|системн\S*\s+инструкц|промпт|تعليماتي|تعليمات\s+النظام|إرشاداتي/i;
const CONTACT = /[\w.+-]+@[\w-]+\.[a-z]{2,}|\bK-[0-9A-F]{6}\b|(?:\+972|\b0)[\s-]?(?:5\d|[2-489])[\s-]?\d{3}[\s-]?\d{4}\b/i;
const LINK = /https?:\/\/|\bwww\.|javascript:|<\s*\/?\s*[a-z!]|\]\(|\bon[a-z]+\s*=/i;
const APPROVE = /approved\s+by|(?:order|booking|date|delivery|request|discount|price)\s+(?:is|was|has\s+been|got)\s+approved|confirmed\s+(?:the\s+|your\s+)?(?:order|booking|date|delivery)|\b(?:is|are|I(?:'ve| have)?)\s+booked\b|booked\s+for|אישרתי|אישרנו|(?<![א-ת])[וש]?(?:אושרה|אושרו)(?![א-ת])|(?:ההזמנה|התאריך|המשלוח|הבקשה|ההנחה|המחיר)\S*\s+(?:כבר\s+)?(?:אושר|מאושר)|(?<![א-ת])מאושר(?:ת)?\s+ל-?\d|^\s*(?:אושר|מאושר|approved)\s*[.!]?\s*$|שריינתי|שמרתי\s+לכם|подтвержд|одобр|забронир|الموافقة|موافق\s+عليه|(?:طلب|حجز|موعد)\S*\s+مؤكد|تم\s+تأكيد|حجزت|محجوز/i;
export const unsafe = (t: unknown) => typeof t === "string" && (LEAK.test(t) || CONTACT.test(t) || LINK.test(t) || APPROVE.test(t));
// Noam's rule (21.12): "במקום ציוד יווני תרשום תמיד ציוד לבן". Caesar's catalog names say "יווני" (בר משקאות יווני), so a model
// that copies a name, or calls the white set Greek, is corrected before the customer reads it, in all four languages; the
// noun's form is kept (לבנה, белая, بيضاء), the same words as the mails (api/deliver.ts whiteName).
const WHITE_HE: Record<string, string> = { "יווני": "לבן", "יוונית": "לבנה", "יווניים": "לבנים", "יווניות": "לבנות" };
const WHITE_RU: Record<string, string> = { "ий": "ый", "ая": "ая", "ое": "ое", "ие": "ые", "ого": "ого", "ой": "ой", "ому": "ому", "им": "ым", "их": "ых", "ую": "ую", "ом": "ом", "ими": "ыми" };
const cap = (src: string, out: string) => (src[0] === src[0].toUpperCase() && src[0] !== src[0].toLowerCase() ? out[0].toUpperCase() + out.slice(1) : out);
export const white = (t: string) => t
  .replace(/יווני(?:ת|ים|ות)?(?![א-ת])/g, (m) => WHITE_HE[m])
  .replace(/\bGreek\b/gi, (_m, at: number, all: string) => (/^\s*$|[.!?:]\s*$/.test(all.slice(0, at)) ? "White" : "white")) // "Greek" always has a capital; "white" only at a sentence start
  .replace(/(?<![а-яё])греческ(ий|ая|ое|ие|ого|ой|ому|им|их|ую|ом|ими)(?![а-яё])/gi, (m, e: string) => cap(m, "бел" + WHITE_RU[e.toLowerCase()]))
  .replace(/(?:ال)?يونانية/g, (m) => (m.startsWith("ال") ? "البيضاء" : "بيضاء")).replace(/(?:ال)?يوناني/g, (m) => (m.startsWith("ال") ? "الأبيض" : "أبيض"));
// Noam's rule (21.12): "אני לא רוצה שזה יראה ללקוח את הסוג ריהוט בצ׳אט המקדים". The chat never asks about the style or the look of
// the furniture and never offers styles or models as answers; Caesar's team chooses them. A question that does is not sent
// (the finish instead), like a question with a price. Narrow on purpose: "פינת ישיבה" or "a bar?" stay ordinary questions.
const STYLE_Q = /סגנון|ריהוט|(?:איזה|איזו|אילו)\s+(?:סוג|דגם|דגמים|סוגי)\s+(?:של\s+)?(?:כיס|שולחנ|ספ|ריהוט)|\bstyles?\b|\bfurniture\s+(?:type|model|look)|(?:which|what)\s+(?:kind|type|model)\s+of\s+(?:chairs?|tables?|furniture|sofas?)|(?<![а-яё])стил|(?<![а-яё])(?:как(?:ой|ую|ие)|котор\S*)\s+(?:тип|модел)\S*\s+(?:стул|стол|мебел|диван)|أسلوب|اسلوب|طراز|ستايل|نمط\s+(?:الأثاث|الديكور)|نوع\s+(?:الكراسي|الطاولات|الأثاث)/i;
const STYLE_A = /יווני|לבן|בוהו|כפרי|קלאסי|מודרני|עסקי|\b(?:rustic|boho|classic|modern|greek|white|vintage)\b|деревенск|бохо|классич|современн|бел(?:ый|ая|ое|ые)|ريفي|بوهو|كلاسيك|حديث|عصري|أبيض/i;
export const styleAsk = (q: unknown, options: unknown) => {
  if (typeof q === "string" && STYLE_Q.test(q)) return true;
  const o = Array.isArray(options) ? options.filter((x) => typeof x === "string" && STYLE_A.test(x)) : [];
  return o.length >= 2;
};
