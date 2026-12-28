// The house default furniture (coordinator 28.12): the demo's rule chat and the server pick the same set for the same event.
// A company event gets the business set, a wedding the classic set, anything else the white set ("ציוד לבן", never Greek;
// the default since 21.12). The page sends its set as `base`; the model leaves it only when the customer's own words or a
// tapped style ask for other furniture. The same three sets are STYLES.business, STYLES.classic and STYLES.greek in index.html
// (tests/advise-house.test.mts keeps them equal).
export const HOUSE: Record<string, { chair: string; table: string; cloth: boolean }> = {
  white: { chair: "ch-nap", table: "tb-oval", cloth: true },
  business: { chair: "ch-napblk", table: "tb-round", cloth: true },
  classic: { chair: "ch-louis", table: "tb-knight", cloth: true },
};
const COMPANY = /אירוע חברה|חברה|עובדים|צוות|company|corporate|office|team|staff|employees|корпоратив|сотрудник|коллег|شركة|الشركة|موظف|زملاء/i;
const WEDDING = /חתונה|אירוסין|wedding|engagement|свадьб|помолвк|عرس|زفاف|خطوب/i;
// the set for this event: the page's own base when it is one of the three, otherwise from the event's kind or its words
export function houseOf(base: unknown, kind: string, words: string): string {
  if (typeof base === "string" && Object.hasOwn(HOUSE, base)) return base; // own keys only: "constructor" or "__proto__" is no set (code review 28.12)
  if (kind === "company" || COMPANY.test(words)) return "business";
  if (kind === "wedding" || WEDDING.test(words)) return "classic";
  return "white";
}
// the customer's own words ask for furniture or a look: then the model's choice stands
const OWN = /סגנון|בוהו|כפרי|קלאסי|מודרני|מינימל|אלגנט|יוקרת|עסקי|לבן|שחור|עץ|אלון|אבירים|עגול|מרובע|ארוך|נפוליאון|לואי|כיסא|כיסאות|כסאות|שולחן|שולחנות|style|boho|rustic|classic|modern|minimal|elegant|luxury|business|white|black|wood|oak|knight|round|square|long table|napoleon|louis|chairs?|tables?|стил|бохо|деревен|классик|модерн|элегант|бел|ч[её]рн|дерев|дуб|кругл|длинн|стул|стол|نمط|ستايل|بوهو|ريفي|كلاسيك|مودرن|أنيق|أبيض|بيضاء|أسود|خشب|دائري|مستدير|طويل|كرسي|كراسي|طاول/i;
// a table for a use ("שולחן לעוגה"), high bar tables or a bar stool are extras, not the dining set
const NOT_SET = /שולח(?:ן|נות)\s+(?:נפרד(?:ים)?\s+)?(?:עבור\s+|ל)ה?(?:עוגה|עוגות|מתנות|קינוחים|מתוקים|כיבוד|ברכות)|שולחנו?ת?\s+(?:ה)?בר|כיס(?:א|אות)\s+בר|tables?\s+for\s+(?:the\s+)?(?:cakes?|gifts|presents|desserts|sweets)|(?:bar|high|cocktail)\s+tables?|bar\s+stools?|стол\S*\s+(?:для|под)\s+(?:торт|подарк|десерт|сладк)\S*|барн\S*\s+(?:стол|стул)\S*|طاول\S*\s+(?:لل|ل)(?:كعكة|كيكة|كيك|هدايا|حلويات)|(?:طاول|كراسي)\S*\s+(?:ال)?بار/gi;
export const ownFurniture = (words: string) => OWN.test(String(words || "").replace(NOT_SET, " "));
