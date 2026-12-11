// Email code before a ticket: the customer proves the address is theirs before the app sends anything to it.
// join  -> a 6-digit code is mailed and only its hash is kept in email_codes (one row per address)
// verify -> the right code within 10 minutes, at most 5 tries, gives the ticket and marks the profile verified.
// No Deno or Supabase imports here, so the rules are testable on their own (tests/verify.test.mts).

export const CODE_MINUTES = 10;   // the join screen tells the customer "valid for 10 minutes"
export const MAX_TRIES = 5;       // wrong codes per sent code; then a new code is needed
export const RESEND_SECONDS = 60; // a new code for the same address at most once a minute
export const CODES_PER_DAY = 6;    // per address: 6 codes x 5 tries = 30 guesses a day out of a million
export const CODES_PER_HOUR = 100; // all addresses together: stops anyone using the app to mail many strangers

// 6 random digits, without the bias of a plain modulo.
export function newCode(rand: (a: Uint32Array) => Uint32Array = (a) => crypto.getRandomValues(a)): string {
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

export type CodeRow = { email: string; code_hash: string; phone: string | null; sent_at: string; tries: number };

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

export function codeEmail(code: string) {
  const subject = `קוד האימות שלכם לקיסר אירועים: ${code}`;
  const html = `<div dir="rtl" lang="he" style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:#1f1f1f;max-width:520px;margin:0 auto;padding:8px">
<p style="margin:0 0 6px;color:#8a6a45;font-weight:bold">קיסר אירועים</p>
<p style="margin:0 0 12px">זה הקוד שלכם לאפליקציה:</p>
<p style="margin:0 0 12px;font-size:32px;font-weight:bold;letter-spacing:6px" dir="ltr">${code}</p>
<p style="margin:0 0 12px">הוא תקף ל-${CODE_MINUTES} דקות.</p>
<p style="margin:0;color:#77736c;font-size:13px">לא ביקשתם קוד? אפשר להתעלם מהמייל הזה, ולא יקרה כלום.</p></div>`;
  return { subject, html, text: `קוד האימות שלכם לקיסר אירועים: ${code}. הוא תקף ל-${CODE_MINUTES} דקות. לא ביקשתם? אפשר להתעלם.` };
}
