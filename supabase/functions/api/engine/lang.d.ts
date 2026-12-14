// Types for lang.js, the copy of chat/lang.js that tools/sync-lang.mjs writes. Hand-written: lang.js is generated.
type Words = Record<string, string[]>;
export function chatWords(): {
  TR: Words;
  TRI: Record<"en" | "ru" | "ar", number>;
  trLine: (s: string, L: string) => string;
  uiLine: (s: string, L: string) => string;
  SN: Words;
  CN: Words;
};
