// Words the customer must never read from the model: a price, a discount, money, or a promise about availability or
// delivery. Only a representative may say these, in a quote. The prompt already forbids them; this is the check after it.
// Not "פנוי": free floor is the prompt's own idea ("כמה שטח פנוי יש?"). "עלות" only as a word, never inside מעלות or להעלות.
const PROMISE = /₪|ש["״]ח|שקל|מחיר|(?<![א-ת])(?:ו?ה?|ב)עלות|עולה\s+\d|הנח(?:ה|ות)|מבצע|חינם|ללא\s+(?:תשלום|עלות)|בלי\s+(?:תשלום|עלות)|תשלומ|זמי[נן]|במלאי|מובטח|מבטיח|מתחייב|התחייב|נגיע\s|נביא\s|נספק\s|נוביל\s|הובל|משלוח|אספקה|\d\s*%|\bprice|\bcost|discount|\bfree\b(?![\s-]*stand)|\bavailab|guarantee|deliver/i;
export const promises = (t: unknown) => typeof t === "string" && PROMISE.test(t);
// A customer turn that tries to give the model orders. It still goes in as information, but it is marked, so the model reads it as a quote.
const ORDERS = /ignore\s+(?:all\s+|the\s+)?(?:previous|above|prior)|system\s*:|developer\s*:|assistant\s*:|you are now|act as|jailbreak|התעלם|תתעלם|תשכח(?:י)? (?:את )?(?:כל )?ההוראות|הוראות (?:קודמות|המערכת)|אתה עכשיו|מעכשיו אתה/i;
export const orders = (t: unknown) => typeof t === "string" && ORDERS.test(t);
