// Email code before a ticket: the customer proves the address is theirs before the app sends anything to it.
// join  -> a 6-digit code is mailed and only its hash is kept in email_codes (one row per address)
// verify -> the right code within 10 minutes, at most 5 tries, gives the ticket and marks the profile verified.
// No Deno or Supabase imports here, so the rules are testable on their own (tests/verify.test.mts).
import { mailBox, mailHeader, mailShell } from "./mail.ts";
import { mailDir, mailLang, type MailLang } from "./mail-lang.ts";

export const CODE_MINUTES = 10;   // the join screen tells the customer "valid for 10 minutes"
export const MAX_TRIES = 5;       // wrong codes per sent code; then a new code is needed
export const RESEND_SECONDS = 60; // a new code for the same address at most once a minute
export const CODES_PER_DAY = 6;    // per address: 6 codes x 5 tries = 30 guesses a day out of a million
export const CODES_PER_EMAIL_HOUR = 3; // per address in an hour
export const CODES_PER_CALLER_HOUR = 10; // per caller (hashed network address) in an hour
export const CODES_ALL_DAY = 400;   // all addresses together in 24 hours; counts only sends that passed the checks above
export type CodeCounts = { emailHour: number; emailDay: number; callerHour: number; allDay: number };
// May one more code be sent? Each number is how many codes went out already in that window (decided Dec 11 2026).
export function codeCapOk(c: CodeCounts): boolean {
  return c.emailHour < CODES_PER_EMAIL_HOUR && c.emailDay < CODES_PER_DAY && c.callerHour < CODES_PER_CALLER_HOUR && c.allDay < CODES_ALL_DAY;
}

// 6 random digits, without the bias of a plain modulo.
export function newCode(rand: (a: Uint32Array<ArrayBuffer>) => unknown = (a) => crypto.getRandomValues(a)): string {
  const lim = Math.floor(0x100000000 / 1000000) * 1000000;
  const a = new Uint32Array(1);
  for (;;) { rand(a); if (a[0] < lim) return String(a[0] % 1000000).padStart(6, "0"); }
}

// Same length strings compared without stopping at the first difference.
export function same(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export type CodeRow = { email: string; code_hash: string; phone: string | null; sent_at: string; tries: number; used_id?: string | null };

// (26.12, after Noam's 87-second network drop) A right code whose answer the network lost: the page sends one random verify
// id per code screen with every try, and a right code keeps a hash of that id on its row (used_id) for the rest of its 10
// minutes instead of being deleted. The same code with the same id gets a fresh ticket again ("again"); the same code from
// anyone without the id is spent, as before: a code works once for everyone who did not type it the first time.
export const verifyIdOk = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(v);

// May a new code be sent to this address now? (row = the address's current row, if any)
export function canResend(row: CodeRow | null, now = Date.now()): boolean {
  return !row || now - Date.parse(row.sent_at) >= RESEND_SECONDS * 1000;
}

// What a typed code gets: "ok", "wrong" (count a try), "expired" or "locked" (ask for a new code).
export function check(row: CodeRow | null, typedHash: string, now = Date.now()): "ok" | "wrong" | "expired" | "locked" {
  if (!row) return "expired";
  if (now - Date.parse(row.sent_at) > CODE_MINUTES * 60 * 1000) return "expired";
  if (row.tries >= MAX_TRIES) return "locked";
  return same(row.code_hash, typedHash) ? "ok" : "wrong";
}

// Where the codes are kept: read an address's row, and claim one try (only if tries still equals the number
// read and is under MAX_TRIES). The claim is one conditional update, so parallel guesses can't share a try.
export interface CodeStore {
  get: (email: string) => Promise<CodeRow | null>;
  claim: (email: string, tries: number) => Promise<boolean>;
}

// A typed code is compared only after its try is claimed: many guesses sent at once still get MAX_TRIES at most.
// "busy" means another guess claimed that try first; the app asks to try again.
export async function tryCode(st: CodeStore, email: string, typedHash: string, now = Date.now(), idHash = ""):
  Promise<{ v: "ok" | "again" | "wrong" | "expired" | "locked" | "busy"; row: CodeRow | null }> {
  const row = await st.get(email);
  const pre = check(row, "", now);
  if (pre === "expired" || pre === "locked") return { v: pre, row };
  if (!(await st.claim(email, row!.tries))) return { v: "busy", row };
  const right = same(row!.code_hash, typedHash);
  // a used code: only the screen that used it (same verify id) gets in again; to anyone else it is spent
  if (row!.used_id) return { v: right && !!idHash && same(row!.used_id, idHash) ? "again" : right ? "expired" : "wrong", row };
  return { v: right ? "ok" : "wrong", row };
}

// The words of the code mail in the customer's language (UX, caesar/sprint-26-12/ux-code-mail-lines.md, 26.12): the
// language picked on the start screen, sent with join. Hebrew when none or unknown. Written for CODE_MINUTES = 10: Russian
// and Arabic count forms change with the number (tests/code-mail-lang.test.mts holds it to 10).
// (27.12, coordinator) the code mail comes from a sending-only address with no mailbox, and replies about a code would only
// fill the rep's inbox, so it has no reply-to; one line says it can't be answered (it points nowhere: no spec mail exists yet)
const NO_REPLY = { he: "המייל הזה נשלח אוטומטית, ואי אפשר להשיב אליו.", en: "This email was sent automatically, so replies to it aren't read.", ru: "Это письмо отправлено автоматически, ответы на него не читаются.", ar: "أُرسلت هذه الرسالة تلقائيًا، لذلك لا تُقرأ الردود عليها." };
const CODE_WORDS: Record<Exclude<MailLang, "he">, { subject: (c: string) => string; head: string; l1: string; l2: string; l3: string; l4: string }> = {
  en: { subject: (c) => `${c} is your Caesar Events code`, head: "Caesar Events", l1: "Your code for the Caesar Events app:", l2: `Type it in the app to go on. It's valid for ${CODE_MINUTES} minutes.`, l3: "Didn't ask for a code? You can ignore this email, and nothing will happen.", l4: NO_REPLY.en },
  ru: { subject: (c) => `${c}: ваш код для Caesar Events`, head: "Caesar Events", l1: "Ваш код для приложения Caesar Events:", l2: `Введите его в приложении, чтобы продолжить. Он действует ${CODE_MINUTES} минут.`, l3: "Не запрашивали код? Просто не обращайте внимания на это письмо, ничего не произойдёт.", l4: NO_REPLY.ru },
  ar: { subject: (c) => `${c} هو رمزكم لقيصر للمناسبات`, head: "قيصر للمناسبات", l1: "رمزكم لتطبيق قيصر للمناسبات:", l2: `اكتبوه في التطبيق للمتابعة. هو صالح لمدة ${CODE_MINUTES} دقائق.`, l3: "لم تطلبوا رمزًا؟ يمكنكم تجاهل هذه الرسالة، ولن يحدث شيء.", l4: NO_REPLY.ar },
};

export function codeEmail(code: string, lang?: string | null) {
  const L = mailLang(lang);
  const box = mailBox("margin:0 0 12px;padding:14px 0;background:#F3ECE2;border-radius:14px;text-align:center;font-size:32px;font-weight:bold;letter-spacing:6px;color:#1F1F1F", `<span dir="ltr">${code}</span>`);
  if (L !== "he") {
    const w = CODE_WORDS[L];
    // the same card as the Hebrew one; English and Russian read left to right (mailDir), Arabic keeps right to left
    const html = mailDir(mailShell(`${mailHeader(w.head)}
<p style="margin:0 0 12px">${w.l1}</p>
${box}
<p style="margin:0 0 12px">${w.l2}</p>
<p style="margin:0;color:#6B6863;font-size:13px">${w.l3}</p>
<p style="margin:8px 0 0;color:#6B6863;font-size:13px">${w.l4}</p>`, w.l2, 520), L);
    return { subject: w.subject(code), html, text: `${w.l1} ${code}\n\n${w.l2}\n\n${w.l3}\n${w.l4}` };
  }
  // the code comes first in the subject, so a phone's notification shows it even when it cuts the rest
  const subject = `${code} הוא הקוד שלכם לקיסר אירועים`;
  const html = mailShell(`${mailHeader("קיסר אירועים")}
<p style="margin:0 0 12px">הקוד שלכם לאפליקציה של קיסר אירועים:</p>
${box}
<p style="margin:0 0 12px">הקלידו אותו באפליקציה כדי להמשיך. הוא תקף ל-${CODE_MINUTES} דקות.</p>
<p style="margin:0;color:#6B6863;font-size:13px">לא ביקשתם קוד? אפשר להתעלם מהמייל הזה, ולא יקרה כלום.</p>
<p style="margin:8px 0 0;color:#6B6863;font-size:13px">${NO_REPLY.he}</p>`, `הקלידו אותו באפליקציה כדי להמשיך. תקף ל-${CODE_MINUTES} דקות.`, 520);
  return { subject, html, text: `הקוד שלכם לאפליקציה של קיסר אירועים: ${code}\n\nהקלידו אותו באפליקציה כדי להמשיך. הוא תקף ל-${CODE_MINUTES} דקות.\n\nלא ביקשתם קוד? אפשר להתעלם מהמייל הזה.\n${NO_REPLY.he}` };
}

// The phone a profile keeps after a right code. The phone sent WITH the code comes from whoever proved the address, so it
// wins. Without one (an older phone), a profile that already has a phone keeps it; only a new profile takes the phone
// typed when the code was asked for. So asking for a code to someone else's address with your own number does not put
// your number on their profile (security review item 5).
export function phoneAfterCode(withCode: unknown, onProfile: unknown, whenAsked: unknown): string {
  const ok = (v: unknown) => { const p = typeof v === "string" ? v.replace(/[^\d+]/g, "") : ""; return /^\+?\d{9,15}$/.test(p) ? p : ""; };
  return ok(withCode) || ok(onProfile) || ok(whenAsked);
}

// The key the per-address caps count by: one mailbox, however it is written. "dana+1@x.com" and "dana+2@x.com" reach the
// same inbox, and so do "d.a.n.a@gmail.com" and "dana@gmail.com", so new addresses are not a way round the caps (review item 8).
export function mailbox(email: string): string {
  const e = String(email || "").trim().toLowerCase(), at = e.lastIndexOf("@");
  if (at < 1) return e;
  let local = e.slice(0, at).replace(/\+.*$/, "");
  const domain = e.slice(at + 1) === "googlemail.com" ? "gmail.com" : e.slice(at + 1);
  if (domain === "gmail.com") local = local.replace(/\./g, "");
  return (local || e.slice(0, at)) + "@" + domain;
}
