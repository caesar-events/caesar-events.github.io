// SERVER-SIDE PHOTO CHECK (known-issues #42; Noam 25.12, on live by his yes 26.12). On in both copies unless switched off.
// Why: the phone's own reading (index.html askPlan) runs only inside Claude. On the site nothing read the photo, so a selfie in a small
// office was emptied and came back as a hall that doesn't exist. Here a fast vision model reads the photo with the same question before
// anything is emptied (one call per photo, a fraction of a cent, far less than the emptying it saves). It stops the photo when
//   people: people near the camera hide the place (a selfie) · place: no place in the photo · floor: no floor or ground to stand on
//   small: the whole place, at the largest it could reasonably be, is clearly too small for the guest count the phone sent.
// Then nothing is emptied, the customer's slot is given back, and the phone asks for another photo. Any doubt (no answer, a timeout, an
// odd answer, a size it can't tell) goes on as before: the check can only stop a picture, never break one.
// Live reads only FLOOR_CHECK, the test copy (visualize-next) only FLOOR_CHECK_NEXT: each is on unless its secret says "off".
// (Until 26.12 live needed FLOOR_CHECK=on; an existing "on" still reads as on, so nothing has to be changed by hand.)

type Pic = { mime: string; data: string };
type Pt = [number, number];
export type FloorPlan =
  | { usable: false; why: "people" | "place" | "floor"; size: number }
  | { usable: true; size: number; empty: boolean; horizon: number; floor: { farLeft: Pt; farRight: Pt; nearRight: Pt; nearLeft: Pt }; farWidthM: number; brightness: number; shadow: string };

// The same question the phone asks (index.html ASK); tests/viz-floor.test.mts keeps the two equal.
export const FLOOR_ASK = `You are helping place rental event furniture into a photo of an empty space. The image is square.
Give every position as percentages: x from the left edge (0-100), y from the top edge (0-100).
Return ONLY a JSON object with these keys:
"usable": true or false (false only if no usable floor or ground is visible; floor under furniture that can be carried out counts),
"reason": one short Hebrew sentence, only when usable is false,
"eventPlace": false only when the photo clearly shows no place at all, such as a close-up of a person or an object, a document, a screen or the inside of a car. Any room, hall, office, garden, yard, roof, street or beach is true,
"people": "close" when people near the camera hide much of the place, as in a selfie, a portrait or a group photo; "some" when they are farther away or at the edge; otherwise "none",
"loose": true when anything that can be carried out (furniture, decorations, equipment, boxes) stands on the floor where the event would be set up; false only when that floor is already clear, built things (walls, columns, steps, fixed planters) aside,
"sizeM2": the area of the whole place in square meters, the largest it could reasonably be, counting floor outside the frame and under furniture and people. null for an open place with no clear limits, or when you cannot tell,
"horizon": the y of the camera's eye-level line, where receding floor lines would meet (may be below 0 or above 100),
"floor": {"farLeft":[x,y],"farRight":[x,y],"nearRight":[x,y],"nearLeft":[x,y]} - the largest free, empty, walkable floor area where banquet tables could stand, as a four-corner shape. Near corners may sit on the bottom edge (y=100). Do not include walls, furniture or planted areas.
"farWidthM": the real-world distance in meters between farLeft and farRight. Judge it from objects of known size (a door is about 2 m tall, a chair 0.9 m, a person 1.7 m, floor tiles).
"brightness": light on the floor, from 0.5 (dim indoor) to 1.0 (bright daylight),
"shadow": the direction in which objects cast shadows on the ground, as seen in the image: "left", "right", "toward" (toward the camera), "away", or "none" when there are no clear shadows,
"place": two to four Hebrew words naming the space.`;

// Tried in order when Google refuses a name (a retired model answers 404). gemini-2.5-flash was retired 1.12.2026.
export const FLOOR_MODELS: [string, Record<string, unknown>][] = [["gemini-3.5-flash-lite", { thinkingConfig: { thinkingLevel: "low" } }], ["gemini-flash-latest", {}]];
export const M2_GUEST = 0.7; // less floor than this for each guest is not even standing room; index.html has the same number
export const FLOOR_MAX_OUT = 8192; // a looping answer stops here instead of at 65k output tokens (about 2 cents, not 16)
export const FLOOR_MS = 12000;
// CLEAR_SKIP (CLEAR_SKIP_NEXT on the test copy): off unless "on" (code, 27.12: a wrong "already clear" would leave the customer's
// own furniture in the photo, so it ships dark and is turned on after test-copy pictures). On, a photo whose floor the check reads
// as already clear is not emptied: no picture call, its row is removed (nothing was made), and the event picture is drawn on the
// photo itself (about 13 s and one picture saved). The event picture still tells the model to leave out any loose furniture it finds.
export const clearSkipOn = (get: (k: string) => string | undefined = (k) => (globalThis as any).Deno?.env.get(k), next = false) =>
  word(get(next ? "CLEAR_SKIP_NEXT" : "CLEAR_SKIP")) === "on";

const word = (v?: string) => (v || "").trim().toLowerCase();
// deno-lint-ignore no-explicit-any
export const floorOn = (get: (k: string) => string | undefined = (k) => (globalThis as any).Deno?.env.get(k), next = false) =>
  word(get(next ? "FLOOR_CHECK_NEXT" : "FLOOR_CHECK")) !== "off";

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const pt = (a: unknown): Pt | null => Array.isArray(a) && num(a[0]) && num(a[1]) ? [clamp(a[0], 0, 100), clamp(a[1], 0, 100)] : null;
const SHADOWS = ["left", "right", "toward", "away", "none"];

// The size and the guest count the phone sent, both checked. 0 (not known) is never too small.
export const tooSmall = (size: number, guests: unknown) => { const g = Math.round(Number(guests)); return size > 0 && g > 0 && g <= 5000 && g * M2_GUEST > size; };

// The model's answer, checked: only the plain words asked for stop a photo; a usable answer keeps only numbers and a known shadow word,
// so nothing the model writes reaches the phone as text. null when the answer can't be used (then the photo goes on as today).
export function readFloor(v: unknown): FloorPlan | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const size = num(o.sizeM2) && o.sizeM2 > 0 ? clamp(Math.round(o.sizeM2), 1, 100000) : 0;
  const why = o.people === "close" ? "people" : o.eventPlace === false ? "place" : o.usable === false ? "floor" : "";
  if (why) return { usable: false, why, size };
  if (o.usable !== true) return null;
  const f = (o.floor && typeof o.floor === "object" ? o.floor : {}) as Record<string, unknown>;
  const farLeft = pt(f.farLeft), farRight = pt(f.farRight), nearRight = pt(f.nearRight), nearLeft = pt(f.nearLeft);
  if (!farLeft || !farRight || !nearRight || !nearLeft) return null;
  return {
    usable: true, size,
    empty: o.loose === false, // only a plain false: no answer or any doubt means the photo is emptied as today
    horizon: num(o.horizon) ? clamp(o.horizon, -200, 300) : 50,
    floor: { farLeft, farRight, nearRight, nearLeft },
    farWidthM: num(o.farWidthM) ? clamp(o.farWidthM, 1.5, 40) : 6,
    brightness: num(o.brightness) ? clamp(o.brightness, 0.5, 1) : 1,
    shadow: typeof o.shadow === "string" && SHADOWS.includes(o.shadow) ? o.shadow : "none",
  };
}

// One call to the fast model with the photo. Never throws; null on any doubt.
// `use` hears what Google reports the call used (prices.ts); it is never awaited and never throws.
export async function checkFloor(place: Pic, key: string, f: typeof fetch = fetch, ms = FLOOR_MS, use: (model: string, answer: unknown) => void = () => {}): Promise<FloorPlan | null> {
  const t0 = Date.now();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    let r: Response | null = null, asked = "";
    for (const [model, extra] of FLOOR_MODELS) {
      asked = model;
      r = await f(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST", signal: ctl.signal,
        headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: FLOOR_ASK }, { inline_data: { mime_type: place.mime, data: place.data } }] }],
          generationConfig: { responseMimeType: "application/json", maxOutputTokens: FLOOR_MAX_OUT, ...extra }, // thinking counts inside the cap; the answer is one short JSON
        }),
      });
      if (r.ok) break;
      console.error("photo check http", model, r.status);
      if (r.status !== 404 && r.status !== 400) return null; // busy or down: the photo goes on, no second call
    }
    if (!r || !r.ok) return null;
    const d = await r.json();
    try { use(asked, d); } catch { /* the cost note never stops the check */ }
    const txt = (d?.candidates?.[0]?.content?.parts || []).map((x: Record<string, unknown>) => x.text || "").join("");
    const plan = readFloor(JSON.parse(txt));
    console.log("photo check", plan ? (plan.usable ? "usable" : plan.why) : "no answer", "size", plan?.size || 0, "ms", Date.now() - t0);
    return plan;
  } catch (e) {
    console.error("photo check failed", String((e as Error)?.name || e).slice(0, 60));
    return null;
  } finally { clearTimeout(timer); }
}
