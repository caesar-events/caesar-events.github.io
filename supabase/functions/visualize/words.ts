// Customer text that goes into the picture prompt (the order line, the style, the customer's wish, product names).
// The picture engine may draw words it reads, so anything that looks like contact details or an offer is taken out
// here first: web and mail addresses, phone-like numbers (5 digits or more), and %, ₪, $, € and £ signs.
// Quotes become ' so the text cannot close the quotes it sits in. Security review (caesar/security-review.md) item 11.
// No Deno-only code, so the tests can run it in Node.
const ADDRESS = /\b(?:https?:\/\/|www\.)\S*|\S+@\S+|\b[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|info|biz|io|me|app|ly|to|co|il|shop|site|online|store)\b\S*/gi;
const NUMBERLIKE = /\+?\d[\d\s().\/-]*\d/g;
// a free-text field: control characters out, addresses and long numbers out, at most max characters
export function plain(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  return v.slice(0, max * 4)
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(ADDRESS, " ")
    .replace(NUMBERLIKE, (m) => (m.replace(/\D/g, "").length >= 5 ? " " : m))
    .replace(/[%₪$€£]/g, " ")
    .replace(/"/g, "'")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, max);
}
// the event style is a short word or two ("בוהו שיק", "modern"): letters, spaces, hyphens, commas and apostrophes only
// The page's six styles (index.html STYLES, with the words a customer may use for each) in the model's own language, so the prompt
// reads "boho chic" and not "בוהו" (viz round 4, 26.12). "יווני" or "Greek" is always "all white" (Noam 21.12: never Greek). A style
// that is none of these goes as the customer wrote it.
const STYLE_EN: [RegExp, string][] = [
  [/בוהו|הובו|boho/i, "boho chic"],
  [/כפרי|טבע|חצר|rustic/i, "rustic, natural wood"],
  [/קלאסי|אלגנט|חגיגי|classic/i, "classic and elegant"],
  [/עסקי|רשמי|business|formal/i, "clean business"],
  [/מודרני|מינימל|עכשווי|modern|minimal/i, "modern minimal"],
  [/יווני|יוון|greek|ים תיכוני|(?:^|\s)לבן(?:$|\s)|white/i, "all white"], // last, so "בוהו לבן" stays boho
];
export function styleEn(v: string): string {
  const hit = STYLE_EN.find(([re]) => re.test(v));
  return hit ? hit[1] : v.replace(/יווני|greek/gi, "white");
}
export function styleWords(v: unknown, max = 60): string {
  return plain(v, max).replace(/[^\p{L}\p{M}\s,'-]/gu, " ").replace(/\s{2,}/g, " ").trim();
}
