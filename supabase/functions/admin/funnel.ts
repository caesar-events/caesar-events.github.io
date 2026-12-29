// The customer funnel for the stats tab (UX 14.12). The app sends one "funnel_<step>" event per visit for each step it reaches
// (index.html fstep), with the route (from=) only, nothing about the customer. The test copy stores them as funnel_<step>_next.
// Main chain in the app's own order; the questions are optional (a customer can skip them), so they are a side line.
// since release 11 the brown button asks for the sign-up first, then the photo (startFlow in index.html), so join comes before photo
export const FUNNEL_STEPS = ["open", "join", "photo", "list", "sent"] as const;
export const FUNNEL_SIDE = ["qs", "qs_done"] as const;
export const FUNNEL_ROUTES = ["ad", "site", "rep", "none"] as const;
type Step = typeof FUNNEL_STEPS[number] | typeof FUNNEL_SIDE[number];
type Route = typeof FUNNEL_ROUTES[number];
export type Funnel = Record<Step, Record<Route, number>>;

export const funnelEvent = (step: string, test: boolean) => "funnel_" + step + (test ? "_next" : "");

// count(event, route) returns a row count, or null when the read failed. One failed read leaves the whole funnel out
// (null), so the tab never shows a drop-off made up from a missing number.
export async function funnelCounts(count: (event: string, route: Route) => Promise<number | null>, test: boolean): Promise<Funnel | null> {
  const steps: Step[] = [...FUNNEL_STEPS, ...FUNNEL_SIDE];
  const jobs = steps.flatMap((s) => FUNNEL_ROUTES.map((r) => count(funnelEvent(s, test), r).then((n) => [s, r, n] as const)));
  const got = await Promise.all(jobs);
  const out = {} as Funnel;
  for (const [s, r, n] of got) {
    if (n === null || !Number.isFinite(n) || n < 0) return null;
    (out[s] ||= { ad: 0, site: 0, rep: 0, none: 0 })[r] = Math.round(n);
  }
  return out;
}
