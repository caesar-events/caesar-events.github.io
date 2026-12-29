// The back office's daily cost (Noam 29.12: "כמה כסף עולה השימוש ביום יומי (תכלס כמה עולה ההדמיות)").
// Read-only and with no database change: the rows of visualizations (one per call to the picture model) and the chat calls in
// events are counted per day by Israel time (admin_costs cuts days by the database's clock), and each call is priced from
// PRICE_USD, the price per call that viz read from the live visualize function. Where a call's exact price was kept (an
// events row named "viz_cost" with props.usd, written by visualize from Google's own token counts), that price is used and the
// day is marked exact; everything else is an estimate and the page says so. Shekels from dollars at USD_ILS, also an estimate.
export const USD_ILS = 3.6;
// dollars per call, by visualizations.provider; a call that failed before the model drew anything (ok false) costs nothing
export const PRICE_USD: Record<string, number> = {
  "gemini:styled": 0.07, // ESTIMATE until viz confirms (gemini-nano-banana-3, $0.06-0.08 per picture, 27.12)
  "gemini:clear": 0.07,
  "gemini:pano": 0.07,
  "gemini:floor": 0,
};
export const CHAT_USD = 0.008; // one call to the chat model ("advise" in events), ESTIMATE
export const CHAT_EVENTS = ["advise"];
const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" });
export const ilDay = (at: string | number | Date) => DAY.format(new Date(at)); // "2026-12-29"
const r2 = (n: number) => Math.round(n * 100) / 100, r3 = (n: number) => Math.round(n * 1000) / 1000;
export type Viz = { at: string; provider: string | null; ok: boolean | null; ms?: number | null };
export type Ev = { at: string; name: string; props?: unknown };
type Day = { d: string; pictures: number; calls: number; usd: number; chats: number; chat_usd: number; exact: number };
// pictures: calls that drew a picture for a customer (ok, not the 360 view); calls: every priced call, a second try included
export function dailyCosts(viz: Viz[], ev: Ev[], now = Date.now()) {
  const days = new Map<string, Day>(), get = (d: string) => days.get(d) ?? (days.set(d, { d, pictures: 0, calls: 0, usd: 0, chats: 0, chat_usd: 0, exact: 0 }), days.get(d)!);
  const exact = new Map<string, number[]>(); // exact prices per day, used in place of the estimate for that many calls
  for (const e of ev) {
    if (e.name === "viz_cost") { const u = Number((e.props as { usd?: unknown } | null)?.usd); if (u >= 0 && u < 5) { const d = ilDay(e.at); (exact.get(d) ?? exact.set(d, []).get(d)!).push(u); } }
    else if (CHAT_EVENTS.includes(e.name)) { const x = get(ilDay(e.at)); x.chats++; x.chat_usd += CHAT_USD; }
  }
  for (const v of viz) {
    if (!v.ok) continue;
    const p = String(v.provider || ""), x = get(ilDay(v.at)), price = PRICE_USD[p] ?? PRICE_USD["gemini:styled"];
    if (!price) continue;
    x.calls++;
    if (p !== "gemini:pano") x.pictures++;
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
