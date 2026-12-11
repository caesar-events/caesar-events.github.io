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
export function styleWords(v: unknown, max = 60): string {
  return plain(v, max).replace(/[^\p{L}\p{M}\s,'-]/gu, " ").replace(/\s{2,}/g, " ").trim();
}
