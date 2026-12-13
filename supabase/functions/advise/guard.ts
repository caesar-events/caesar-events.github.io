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
