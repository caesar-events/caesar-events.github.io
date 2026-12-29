// The back office's daily cost (Noam 29.12: "כמה כסף עולה השימוש ביום יומי (תכלס כמה עולה ההדמיות)").
// Read-only and with no database change: the rows of visualizations (one per call to the picture model) and the chat calls in
// events are counted per day by Israel time (admin_costs cuts days by the database's clock), and each call is priced from
// PRICE_USD, the price per call that viz read from the live visualize function. Where a call's exact price was kept (an
// events row named "viz_cost" with props.usd, written by visualize from Google's own token counts), that price is used and the
// day is marked exact; everything else is an estimate and the page says so. Shekels from dollars at USD_ILS, also an estimate.
export const USD_ILS = 3.6;
// "all": every admin code sees the costs; "owner": only with the owner code too; "off": no owner code set, so nobody does
export function costsModeOf(costsFor: string | undefined, ownerCode: string | undefined): "all" | "owner" | "off" {
  if ((costsFor || "").trim().toLowerCase() === "all") return "all";
  return (ownerCode || "").length >= 8 ? "owner" : "off";
}
// dollars per call, by visualizations.provider; a call that failed before the model drew anything (ok false) costs nothing
export const PRICE_USD: Record<string, number> = {
  // viz 29.12, from visualize v33 (gemini-nano-banana-3) and the measured runs of 25.12 and 28.12; all are ESTIMATES
  "gemini:clear": 0.052, // emptying the venue photo, $0.04-0.06, plus the photo check (gemini-3.8-flash, ~$0.002, no row of its own)
  "gemini:styled": 0.08, // the event picture with the product photos, $0.057-0.099 with its count check; a second try is a row of its own
  "gemini:update": 0.08, // a change to the picture on screen
  "gemini:pano": 0.08,
  "gemini:floor": 0.002, // no picture: the floor check refused the photo (that check alone was paid); saved with ok false
};
export const CHAT_USD = 0.008; // one call to the chat model ("advise" in events), ESTIMATE
export const CHAT_EVENTS = ["advise"];
const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" });
export const ilDay = (at: string | number | Date) => DAY.format(new Date(at)); // "2026-12-29"
const r2 = (n: number) => Math.round(n * 100) / 100, r3 = (n: number) => Math.round(n * 1000) / 1000;
export type Viz = { at: string; provider: string | null; ok: boolean | null; ms?: number | null };
// a picture the customer saw: an event picture or a change to it that the model drew (a second try is saved with ms 0)
const isPicture = (p: string, v: Viz) => (p === "gemini:styled" || p === "gemini:update") && v.ok === true && (v.ms ?? 1) > 0;
export type Ev = { at: string; name: string; props?: unknown };
type Day = { d: string; pictures: number; calls: number; usd: number; chats: number; chat_usd: number; exact: number };
// pictures: what the customer saw (isPicture); calls: every priced call, the emptying step and a second try included
export function dailyCosts(viz: Viz[], ev: Ev[], now = Date.now()) {
  const days = new Map<string, Day>(), get = (d: string) => days.get(d) ?? (days.set(d, { d, pictures: 0, calls: 0, usd: 0, chats: 0, chat_usd: 0, exact: 0 }), days.get(d)!);
  const exact = new Map<string, number[]>(); // exact prices per day, used in place of the estimate for that many calls
  for (const e of ev) {
    if (e.name === "viz_cost") { const u = Number((e.props as { usd?: unknown } | null)?.usd); if (u >= 0 && u < 5) { const d = ilDay(e.at); (exact.get(d) ?? exact.set(d, []).get(d)!).push(u); } }
    else if (CHAT_EVENTS.includes(e.name)) { const x = get(ilDay(e.at)); x.chats++; x.chat_usd += CHAT_USD; }
  }
  for (const v of viz) {
    const p = String(v.provider || ""), price = PRICE_USD[p] ?? PRICE_USD["gemini:styled"];
    if (!v.ok && p !== "gemini:floor") continue; // a call refused before the model drew anything is not billed
    const x = get(ilDay(v.at));
    x.calls++;
    if (isPicture(p, v)) x.pictures++;
    const ex = exact.get(x.d);
    if (ex && ex.length) { x.usd += ex.shift()!; x.exact++; } else x.usd += price;
  }
  const list = [...days.values()].sort((a, b) => (a.d < b.d ? 1 : -1)).map((x) => ({ ...x, usd: r3(x.usd), chat_usd: r3(x.chat_usd), ils: r2(x.usd * USD_ILS), chat_ils: r2(x.chat_usd * USD_ILS), estimate: x.exact < x.calls }));
  const today = ilDay(now), yday = ilDay(now - 864e5), month = today.slice(0, 7);
  const sum = (f: (x: (typeof list)[number]) => boolean) => { const s = list.filter(f); const pictures = s.reduce((a, x) => a + x.pictures, 0), usd = s.reduce((a, x) => a + x.usd, 0), chat = s.reduce((a, x) => a + x.chat_usd, 0);
    return { pictures, usd: r3(usd), ils: r2(usd * USD_ILS), chat_ils: r2(chat * USD_ILS) }; };
  const all = sum(() => true);
  return { usd_ils: USD_ILS, today: sum((x) => x.d === today), yesterday: sum((x) => x.d === yday), month: sum((x) => x.d.startsWith(month)),
    avg_ils: all.pictures ? r2(all.ils / all.pictures) : null, avg_usd: all.pictures ? r3(all.usd / all.pictures) : null, days: list };
}
