// SERVER-SIDE FLOOR CHECK (known-issues #42). OFF unless the FLOOR_CHECK secret is "on"; with it off nothing here runs.
// Why: the phone reads the floor of the customer's photo with Claude's own sampler (index.html askPlan), which exists
// only inside Claude; on the live site it is missing, so a photo with no free floor (a close-up, a wall, a person) is
// still sent to be emptied, and that costs one of the customer's pictures. Here a fast vision model (gemini-2.5-flash,
// about a tenth of a cent a call) reads the photo with the same question first. When it clearly says "no free floor",
// nothing is emptied and the customer's slot is given back. Any doubt (no answer, a timeout, an odd answer) goes on
// exactly as today: the check can only stop a picture, never break one.
// Switch on: set the FLOOR_CHECK secret to "on" (Supabase > Edge Functions > Secrets); off: delete it or set "off".
// The test copy (visualize-next) reads only FLOOR_CHECK_NEXT and live reads only FLOOR_CHECK, so it can be tried on test first.

type Pic = { mime: string; data: string };
type Pt = [number, number];
export type FloorPlan =
  | { usable: false; reason: string }
  | { usable: true; horizon: number; floor: { farLeft: Pt; farRight: Pt; nearRight: Pt; nearLeft: Pt }; farWidthM: number; brightness: number; shadow: string };

// The same question the phone asks (index.html ASK); tests/viz-floor.test.mts keeps the two equal.
export const FLOOR_ASK = `You are helping place rental event furniture into a photo of an empty space. The image is square.
Give every position as percentages: x from the left edge (0-100), y from the top edge (0-100).
Return ONLY a JSON object with these keys:
"usable": true or false (false if no free floor is visible),
"reason": one short Hebrew sentence, only when usable is false,
"horizon": the y of the camera's eye-level line, where receding floor lines would meet (may be below 0 or above 100),
"floor": {"farLeft":[x,y],"farRight":[x,y],"nearRight":[x,y],"nearLeft":[x,y]} - the largest free, empty, walkable floor area where banquet tables could stand, as a four-corner shape. Near corners may sit on the bottom edge (y=100). Do not include walls, furniture or planted areas.
"farWidthM": the real-world distance in meters between farLeft and farRight. Judge it from objects of known size (a door is about 2 m tall, a chair 0.9 m, a person 1.7 m, floor tiles).
"brightness": light on the floor, from 0.5 (dim indoor) to 1.0 (bright daylight),
"shadow": the direction in which objects cast shadows on the ground, as seen in the image: "left", "right", "toward" (toward the camera), "away", or "none" when there are no clear shadows,
"place": two to four Hebrew words naming the space.`;

export const FLOOR_MODEL = "gemini-2.5-flash";
export const FLOOR_MAX_OUT = 8192; // a looping answer stops here instead of at 65k output tokens (about 2 cents, not 16)
export const FLOOR_MS = 12000; // after this the check gives up and the photo is emptied as today

// deno-lint-ignore no-explicit-any
export const floorOn = (get: (k: string) => string | undefined = (k) => (globalThis as any).Deno?.env.get(k), next = false) =>
  (get(next ? "FLOOR_CHECK_NEXT" : "FLOOR_CHECK") || "").trim().toLowerCase() === "on";

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const pt = (a: unknown): Pt | null => Array.isArray(a) && num(a[0]) && num(a[1]) ? [clamp(a[0], 0, 100), clamp(a[1], 0, 100)] : null;
const SHADOWS = ["left", "right", "toward", "away", "none"];

// The model's answer, checked: only a plain false is "no floor"; a usable answer keeps only numbers and a known shadow word,
// so nothing the model writes reaches the phone as text. null when the answer can't be used (then the photo goes on as today).
export function readFloor(v: unknown): FloorPlan | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (o.usable === false) return { usable: false, reason: typeof o.reason === "string" ? o.reason.slice(0, 120) : "" };
  if (o.usable !== true) return null;
  const f = (o.floor && typeof o.floor === "object" ? o.floor : {}) as Record<string, unknown>;
  const farLeft = pt(f.farLeft), farRight = pt(f.farRight), nearRight = pt(f.nearRight), nearLeft = pt(f.nearLeft);
  if (!farLeft || !farRight || !nearRight || !nearLeft) return null;
  return {
    usable: true,
    horizon: num(o.horizon) ? clamp(o.horizon, -200, 300) : 50,
    floor: { farLeft, farRight, nearRight, nearLeft },
    farWidthM: num(o.farWidthM) ? clamp(o.farWidthM, 1.5, 40) : 6,
    brightness: num(o.brightness) ? clamp(o.brightness, 0.5, 1) : 1,
    shadow: typeof o.shadow === "string" && SHADOWS.includes(o.shadow) ? o.shadow : "none",
  };
}

// One call to the fast model with the photo. Never throws; null on any doubt.
export async function checkFloor(place: Pic, key: string, f: typeof fetch = fetch, ms = FLOOR_MS): Promise<FloorPlan | null> {
  const t0 = Date.now();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await f(`https://generativelanguage.googleapis.com/v1beta/models/${FLOOR_MODEL}:generateContent`, {
      method: "POST", signal: ctl.signal,
      headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: FLOOR_ASK }, { inline_data: { mime_type: place.mime, data: place.data } }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0, maxOutputTokens: FLOOR_MAX_OUT }, // thinking counts inside the cap; the answer is one short JSON
      }),
    });
    if (!r.ok) { console.error("floor check http", r.status); return null; }
    const d = await r.json();
    const txt = (d?.candidates?.[0]?.content?.parts || []).map((x: Record<string, unknown>) => x.text || "").join("");
    const plan = readFloor(JSON.parse(txt));
    console.log("floor check", plan ? (plan.usable ? "usable" : "no floor") : "no answer", "ms", Date.now() - t0);
    return plan;
  } catch (e) {
    console.error("floor check failed", String((e as Error)?.name || e).slice(0, 60));
    return null;
  } finally { clearTimeout(timer); }
}
