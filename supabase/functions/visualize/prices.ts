// What each Google call of a picture cost, from what Google reports it used (usageMetadata), kept per call in the
// events table as "viz_cost" (live) or "viz_cost_next" (test copy), so the back office shows the real cost per day.
// One place for the prices: when Google changes one, change it here (a new line with its first day in `from`) and PRICES_DATE.
//
// USD per 1 million tokens, Gemini API paid tier, Standard (not Batch). `img` is the price of output IMAGE tokens;
// `out` covers output text and thinking. A model missing here still gets its row, with usd null and the token counts,
// so its cost can be worked out later.
// Sources, read 29.12.2026: ai.google.dev/gemini-api/docs/pricing for gemini-3-pro-image, gemini-3.1-flash-image,
// gemini-3.8-flash (its price rises on 1.1.2027, Google's page says so) and gemini-3.5-flash-lite. gemini-nano-banana-3
// was not on Google's page that day: its figures are the ones reported from it (beri.net, 12.12.2026: a 1K picture is
// 1,120 image tokens, $0.0336), and they fit what our own pictures cost on 25.12 and 28.12.
export const PRICES_DATE = "2026-12-29";

export type Price = { in: number; out: number; img?: number; from?: string };

// These are list prices: usd is what the tokens cost at them, an estimate of Google's bill and not the bill itself.
export const PRICES: Record<string, Price[]> = {
  // NOT on ai.google.dev/gemini-api/docs/pricing on 29.12.2026; reported from it by beri.net (12.12.2026), and it fits our own pictures
  "gemini-nano-banana-3": [{ in: 1.5, out: 7.5, img: 30 }],
  // ai.google.dev/gemini-api/docs/pricing, read 29.12.2026 ($0.134 a 1K/2K picture)
  "gemini-3-pro-image": [{ in: 2, out: 12, img: 120 }],
  // ai.google.dev/gemini-api/docs/pricing, read 29.12.2026 ($0.067 a 1K picture)
  "gemini-3.1-flash-image": [{ in: 0.5, out: 3, img: 60 }],
  // ai.google.dev/gemini-api/docs/pricing, read 29.12.2026: $0.75/$3.75 through 31.12.2026, $1.50/$7.50 from 1.1.2027
  "gemini-3.8-flash": [{ in: 0.75, out: 3.75 }, { from: "2027-01-01", in: 1.5, out: 7.5 }],
  // ai.google.dev/gemini-api/docs/pricing, read 29.12.2026
  "gemini-3.5-flash-lite": [{ in: 0.3, out: 2.5 }],
};
// a name that points at another model (what gemini-flash-latest answered as on 28.12)
export const ALIASES: Record<string, string> = { "gemini-flash-latest": "gemini-3.8-flash" };

// "models/gemini-3-pro-image-preview" or "gemini-3.8-flash-001" → the table's name, or "" when none fits
export function modelKey(model: string): string {
  const m = String(model || "").toLowerCase().replace(/^models\//, "").trim();
  const names = [...Object.keys(PRICES), ...Object.keys(ALIASES)].sort((a, b) => b.length - a.length);
  // only a version ending may follow the name (-preview, -001, -09-2026): "gemini-3.8-flash-lite" is another model
  const hit = names.find((n) => m === n || (m.startsWith(n + "-") && /^(-(preview|exp|\d[\d-]*))+$/.test(m.slice(n.length))));
  return hit ? ALIASES[hit] || hit : "";
}

export function priceOf(model: string, at: Date = new Date()): Price | null {
  const list = PRICES[modelKey(model)];
  if (!list) return null;
  const day = at.toISOString().slice(0, 10);
  let p: Price | null = null;
  for (const x of list) if (!x.from || x.from <= day) p = x; // the last line whose first day has come
  return p;
}

const whole = (v: unknown) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 0 && n < 1e8 ? n : 0; };

// The counts Google reports. thoughtsTokenCount is billed as output beside candidatesTokenCount.
export function tokensOf(d: unknown) {
  const u = (d && typeof d === "object" ? (d as Record<string, unknown>).usageMetadata : null) as Record<string, unknown> | null;
  if (!u || typeof u !== "object") return null;
  const details = Array.isArray(u.candidatesTokensDetails) ? u.candidatesTokensDetails as Record<string, unknown>[] : [];
  const img = details.filter((x) => x && String(x.modality || "").toUpperCase() === "IMAGE").reduce((a, x) => a + whole(x.tokenCount), 0);
  return { in: whole(u.promptTokenCount), out: whole(u.candidatesTokenCount), think: whole(u.thoughtsTokenCount), img };
}

export function costUsd(model: string, t: { in: number; out: number; think: number; img: number }, at: Date = new Date()): number | null {
  const p = priceOf(model, at);
  if (!p || (t.img > 0 && p.img === undefined)) return null;
  const text = Math.max(0, t.out - t.img) + t.think;
  const usd = (t.in * p.in + t.img * (p.img || 0) + text * p.out) / 1e6;
  return Math.round(usd * 1e6) / 1e6;
}

export const STEPS = ["clear", "styled", "second", "guide", "update", "check", "floor"] as const;
export type Step = typeof STEPS[number];

// The props of one viz_cost row. Nothing about the customer: no user, no picture id, no text of the order.
// `req` is a random id of the one request, so the calls of one picture can be summed together.
export function costRow(step: Step, model: string, d: unknown, ok: boolean, req: string, at: Date = new Date()) {
  const t = tokensOf(d);
  if (!t) return null; // Google reported nothing: nothing to keep
  const answered = d && typeof d === "object" ? String((d as Record<string, unknown>).modelVersion || "") : "";
  const name = (answered || model).toLowerCase().replace(/^models\//, "").replace(/[^a-z0-9.\-]/g, "").slice(0, 60);
  return { step: STEPS.includes(step) ? step : "styled", model: name, ok: !!ok, ...t, usd: costUsd(name, t, at) ?? (answered ? costUsd(model, t, at) : null), pv: PRICES_DATE, req: String(req).replace(/[^a-z0-9]/gi, "").slice(0, 12) };
}
