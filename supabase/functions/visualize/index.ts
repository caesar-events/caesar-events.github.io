// POST /visualize: turns the customer's venue photo and furniture choices into a picture of the event.
// Source of the live function "visualize" (v26) plus the changes for Caesar's full equipment list, marked NEXT.
// Deployed first as "visualize-next" (the app uses it with ?vizfn=visualize-next); it replaces "visualize" only on Noam's yes.
// NEXT: a product photo may come as an address on caesarevents.com ({name, desc, qty, url}); the server fetches it,
//       because the phone cannot read Caesar's photos (no cross-site permission on that site).
// NEXT: the order can hold buffets, bins, fans, heaters, umbrellas, a reception table: the forbidden list no longer
//       forbids what was ordered, and the layout says where such pieces stand.
// NEXT: {reception: true} (most guests stand): the layout reads as a reception, the high bar tables take the near floor and
//       the dining tables stand along the sides and the back, instead of a seated dinner.
// NEXT: {dining: false} (a standing event) turns off the table/chair count check, which reads the first two photos
//       as dining tables and chairs.
// It works in TWO steps, because one step kept leaving the venue's own furniture in the picture:
//   1) {ticket, clear: true, job, place, aspect}: the place is EMPTIED. Loose furniture and people that
//      stand in the photo are taken out, everything built stays. Done once per photo (the phone asks for
//      it right after the upload, while the customer answers the chat). The emptied photo is stored
//      as <job>.jpg in the private bucket.
//   2) {ticket, job, base: <id of the emptied photo>, place, refs, ...}: the event is SET UP on the
//      emptied photo with the chosen rental pieces. If the emptied photo is missing, the original
//      photo is used and the engine is told to clear it itself.
// UPDATE instead of a new picture: when the customer already has a picture and only changes part of the
// order (a colour, a chair model, an extra) the phone sends {prev: <id of the picture on screen>}. The
// engine then EDITS that picture, keeping camera, place and every unchanged piece where it is, instead
// of composing the whole event again (which gave a different-looking picture after every small change).
// COUNT CHECK (one-sided on purpose, new pictures only): a fast vision model lists the dining tables in
// the picture with the chairs at each. Only when it sees clearly TOO FEW is the picture made once more
// with a correction note, and the second one is kept only if it shows more. It is never used to remove
// furniture. A failed count never blocks a picture. SEAT_CHECK=off turns this off (SEAT_CHECK_NEXT=off on the test copy).
// Priority when things compete: 1) the place stays as photographed, 2) only catalog furniture,
// 3) quantities. The prompt carries an explicit FORBIDDEN list.
// Camera: for a normal event the camera does not move at all. For a LARGE event (BIG_FROM seats or
// more) the picture is taken from a moderately raised view. Never top-down, never another place.
// Speed: one picture per step, made at 1K (GEMINI_IMAGE_SIZE overrides).
// The phone names each request ("job"); the finished picture is stored under that name, and
// POST {ticket, fetch: <job>} returns it later: 404 while it is not there yet.
// Only a signed-up customer can ask for a picture (ticket from sign-up). Every picture made is logged.
// Provider is chosen by secrets: mock unless GEMINI_API_KEY is set. GEMINI_IMAGE_MODEL overrides the model.
// The spec sent to the rep is always built from the customer's choices, never from this picture.
import "jsr:@supabase/functions-js@2.120.0/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2.120.0";
import { whoIs as checkTicket } from "./ticket.ts";
import { plain, styleEn, styleWords } from "./words.ts";
import { capOf, cleanErr, fnError, health, isHealth, readBody } from "./health.ts";
import { isPicture, pictureSize } from "./picture.ts";
import { checkFloor, clearSkipOn, floorOn, type FloorPlan, tooSmall } from "./floor.ts";
import { EMPTIED, keepSmaller, PIC_CACHE, PICTURE } from "./smaller.ts";
import { withCors } from "./cors.ts";
import { costRow, type Step } from "./prices.ts";
import { firstWho, ticketKeys } from "./ticketkeys.ts";

type Pic = { mime: string; data: string };
type Ref = Pic & { name: string; desc: string; qty: number };
// The phone's order text (night 28.12): the per-side seats, shapes, lounge and side-by-side words of #953 make it up to
// about 1,150 characters; at 700 the end was cut off (the side-by-side and camera sentences never reached the model).
export const ITEMS_MAX = 1600;
type Input = { place: Pic; refs: Ref[]; items: string; seatLabels?: boolean; style: string; note: string; aspect: string; cleared: boolean; fix: string; prev?: Pic; changes?: string; reception?: boolean; guide?: Guide };
// The guide (viz 27.12, behind GUIDE / GUIDE_NEXT): the phone has already pasted the catalog cut-outs onto the photo at the spots it
// worked out (viz/guide-layout.js, viz/guide-draw.js); the model only finishes that mock-up. Counts are what the phone placed.
type Guide = { pic: Pic; tables: number; chairs: number; round: boolean };
type Output = { image: string; mime: string; model?: string };
type Seen = { tables: number; chairs: number; same?: boolean | "unsure"; bad?: string; at?: number[]; hidden?: number }; // at: chairs at each clearly counted table, nearest first (side by side where given); hidden: tables seen but not countable // bad: the quality check's worst problem (glitches or arrangement), "" when none // same: false when the picture clearly shows another, bigger or rebuilt place than the photo; "unsure" when the check could not tell
interface VisualizationProvider {
  name: string;
  run(i: Input): Promise<Output>;
  clear(place: Pic, aspect: string): Promise<Output>;
  seats(p: Output, place?: Pic): Promise<Seen | null>;
}

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const MAX_BODY = 14_000_000, MAX_PIC = 6_000_000, MAX_REF = 900_000, MAX_REFS = 12;
// A place photo smaller than this on its short side, or longer than 3:1, makes no usable picture: refused before a slot is claimed.
// The phone stops these itself (PHOTO_MIN 480 in index.html); this catches any other caller. Its own photos are at most 16:9.
const MIN_SIDE = 320, MAX_RATIO = 3;
const MAX_FETCHED = 4_000_000; // NEXT: bytes of one product photo fetched from Caesar's site
const PHOTO_HOSTS = new Set(["caesarevents.com", "www.caesarevents.com"]); // NEXT: the only site photos are fetched from
// viz 29.12: a photo Caesar's staff took for an item in the back office (admin catalog_photo) is in our own public "products"
// bucket under a name the server made (catalog/img/<uuid>.jpg, its thumb <uuid>-t.jpg). Only that exact path on our own project
// is fetched, beside Caesar's site: nothing else of our storage, no other project, no query.
const OUR_PHOTO = /^\/storage\/v1\/object\/public\/products\/catalog\/img\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(-t)?\.(jpg|png|webp)$/;
export function photoAllowed(url: URL, ours: string | undefined): boolean {
  if (url.protocol !== "https:" || url.port) return false;
  if (PHOTO_HOSTS.has(url.hostname)) return true; // Caesar's site, as before
  let home: URL; try { home = new URL(ours || ""); } catch { return false; }
  return home.protocol === "https:" && url.hostname === home.hostname && !url.username && !url.password && !url.search && !url.hash && OUR_PHOTO.test(url.pathname);
}
const UPDATES_MAX = 5; // edits of one picture in a row (release 18, coordinator for Noam 30.12); a new picture starts again at 0
const PER_PERSON_PER_DAY = 15; // as live (Noam, 11.12.2026: "אפילו פחות. תגביל ל15 ביום"; was 120, then 30): every picture made counts: emptying, the event, a second try (one picture is 2-3 slots)
// The test copy (deployed as "<name>-next", so its address ends in -next) allows TEST_PER_PERSON_PER_DAY for testing;
// any other address, the live function included, gets PER_PERSON_PER_DAY. Taken from the address, not a secret,
// because secrets are shared with live and a deploy of this file as the live function must never raise the limit.
const TEST_PER_PERSON_PER_DAY = 30;
const perPersonPerDay = (req: Request) => { try { return /-next\/?$/.test(new URL(req.url).pathname) ? TEST_PER_PERSON_PER_DAY : PER_PERSON_PER_DAY; } catch { return PER_PERSON_PER_DAY; } };
const ALL_PER_DAY = 500;
const RETURNS_PER_DAY = 5; // slots given back to one customer in 24 hours when Google was down and nothing was billed; pano/index.ts has the same
// The picture model when the GEMINI_IMAGE_MODEL secret is not set. pano/index.ts has the same line; tests/viz-cost-guards keeps the two equal.
// Switching the model is this one word here and in pano (caesar/viz-cost-guards-13-12.md, "Model switch"); it reaches customers only with a deploy.
// 27.12: gemini-nano-banana-3 (about a third of the price per picture, and it kept the place in the 25.12 run where Pro drew another;
// caesar/picture-options/report.md). Pro stays as the second model if this one is refused (400/404, not billed).
const IMAGE_MODEL = "gemini-nano-banana-3";
const SECOND_MODEL = "gemini-3-pro-image";
// The guide method on live (viz 27.12): false until it has passed on the test copy and Noam says yes by name. Changing it is a deploy.
const GUIDE_LIVE = false;
const BIG_FROM = 40; // seats (the largest quantity in the order) from which the event counts as large
const ASPECTS = ["1:1", "4:3", "3:4", "3:2", "2:3", "16:9", "9:16", "5:4", "4:5"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const okB64 = (s: unknown, max: number): s is string => typeof s === "string" && s.length > 500 && s.length <= max && /^[A-Za-z0-9+/=]+$/.test(s.slice(0, 2000)) && isPicture(s);
const mimeOf = (m: unknown) => (m === "image/png" || m === "image/webp" ? m : "image/jpeg");
const pic = (p: Pic) => ({ inline_data: { mime_type: p.mime, data: p.data } });
// night 28.12 (coordinator, from the paid pictures): the raised view changed the sky, the light and the buildings, so it is off;
// a big event shows one well-set area instead (index.html viewArea). RAISE_VIEW = true brings the raised view back.
const RAISE_VIEW = false;
const isBig = (i: Input) => RAISE_VIEW && i.refs.reduce((m, r) => Math.max(m, r.qty), 0) >= BIG_FROM;
function b64(u: Uint8Array) {
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}

// NEXT: a product photo from Caesar's own site, fetched here. null when the address is not on that site or fails.
async function photoAt(u: unknown): Promise<Pic | null> {
  if (typeof u !== "string" || u.length > 600) return null;
  let url: URL;
  try { url = new URL(u); } catch { return null; }
  if (!photoAllowed(url, Deno.env.get("SUPABASE_URL"))) return null;
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 12000);
    const r = await fetch(url.toString(), { signal: ctl.signal, redirect: "error" });
    clearTimeout(timer);
    const type = (r.headers.get("content-type") || "").split(";")[0].trim();
    if (!r.ok || !/^image\/(jpeg|png|webp)$/.test(type)) { console.error("photo fetch", r.status, type, url.pathname.slice(0, 80)); return null; }
    const buf = new Uint8Array(await r.arrayBuffer());
    if (buf.length < 400 || buf.length > MAX_FETCHED) { console.error("photo size", buf.length); return null; }
    return { mime: type, data: b64(buf) };
  } catch (e) { console.error("photo fetch failed", cleanErr(e)); return null; }
}

// The sign-up ticket (new format with an expiry, and the old one until 1.3.2027): ticket.ts
const whoIs = (t: unknown) => firstWho(ticketKeys(SERVICE, (k) => Deno.env.get(k)).check, (k) => checkTicket(k, t)); // TICKET_SECRET once set (ticketkeys.ts)

const BUILT = "walls, floor and its pattern, ceiling, beams, columns, windows, doors, stairs, railings, bars, counters, cabinets and kitchens that are built into a wall or the floor, fireplaces, built-in shelving, wall-mounted screens, ceiling lamps and wall lamps, pergolas and other structures, poles, trees, hedges, plants growing in the ground, lawn edges, pools, sea, sky and clouds";
const LOOSE = "chairs, tables (also tables already laid for an event, wherever they stand, including under a pergola or far in the background), desks, sofas, armchairs, stools, benches, beds, rugs and mats, floor lamps, a bar or counter that simply stands on the floor, loose plant pots and planters, umbrellas, cushions, tableware, flowers and decorations on furniture, computers, bins, boxes, bags and clutter, and also any people";

// Step 1: empty the place.
function clearPrompt() {
  return [
    "Task: EDIT this photo. It shows a place where an event will be held. Return the SAME photo with the place completely EMPTY of movable things, ready for a rental company to bring in its own furniture.",
    `REMOVE everything LOOSE, near and far, large and small: ${LOOSE}. Where something is removed, rebuild only what was hidden behind it: continue the floor with its own material, joints and pattern, the wall, the skirting, the lawn and the view, with natural light and shadow. Remove the shadows and reflections of the removed things too.`,
    `KEEP everything BUILT exactly as it is, at the same position, size, colour and material: ${BUILT}. If you are not sure whether something can be carried away, ask yourself whether it stands on legs or a base on top of the floor: if so it is loose and goes.`,
    "Do not move the camera: the same viewpoint, framing, crop, proportions, horizon and light. Do not add anything at all: no furniture, no plants, no decoration, no people, no text. Do not restyle, repaint, brighten or 'improve' the place, and do not stretch or distort the picture.",
    "If the place is already empty, return the photo as it is.",
    "Final check: look over the whole frame once more, including the far background and under any roof or pergola. If a chair, table, sofa, armchair, rug, bar on legs, pot or person is still visible, remove it. Photorealistic, sharp.",
  ].join("\n");
}

// What the engine must never do, whatever the order or the customer's wish says.
const forbidden = (big: boolean) => [
  "FORBIDDEN, never do any of these, whatever the order, the style or the customer's wish says:",
  big
    ? "- Do NOT create a new, different, similar or 'improved' place. The result must be recognisably the very same place seen from a little higher: the same structures, the same trees and plants (do not add trees or make them bigger), the same floor material and pattern, the same sea or view, the same sky, in the same left-to-right order and at the same distances from each other."
    : "- Do NOT create a new, different, similar or 'improved' place. The result must be recognisably the very same photo: the same skyline, the same structures, the same trees and plants, the same floor with the same joints and stains, the same sky and clouds, each at the same spot in the frame.",
  big
    ? "- Do NOT exaggerate the raised view: never a top-down or bird's-eye view, never a map-like or steep view, never higher than a low drone a few metres up, never a different direction of view, never from another spot of the place."
    : "- Do NOT change the viewpoint: no higher, aerial or drone view, no wider or closer view, no rotation, no different lens, no new composition.",
  "- Do NOT stretch, squeeze, widen, thicken, enlarge, crop, mirror or distort the photo or anything in it, do not change its proportions, and do not add borders, bars or frames.",
  "- Do NOT add, remove, move, resize, repaint or redesign anything built or growing: pergolas, roofs, walls, columns, fences, paving, lawn, trees, hedges, pools, the sea. Do not make the floor area bigger than it really is and do not invent a new paved area, lawn, wall or garden.",
  "- Do NOT change the GROUND under the furniture. The furniture stands directly on the ground that the venue photo shows there: a lawn stays a lawn, paving stays the same paving. Never lay a patio, terrace, deck, platform, stage, steps, tiles, gravel or a path under or around the furniture, and never turn grass into a hard floor or a hard floor into grass.",
  "- Do NOT change the weather, the season, the time of day or the direction of the light.",
  "- Do NOT use any furniture that is not one of the catalog photos you were given, and do not swap a catalog piece for another model, shape, material or colour.",
  // NEXT: heaters, fans, umbrellas, buffets and bins can now be ordered; only the ones not in the order are forbidden.
  "- Do NOT add rugs, carpets, cushions on the floor, large potted trees, arches, tents, stages or screens, and do NOT add any heater, fan, umbrella, buffet, bin, bar or reception table that is not in the order. Do NOT hang string lights or lanterns across the open sky or from nothing: lights may only hang on a structure that is already in the venue photo.",
  "- Do NOT show more pieces of any product than ordered.",
  "- Do NOT hand the venue photo back as it is or nearly as it is. Furniture that already stands in the venue photo (tables, chairs, sofas, armchairs, stools, free-standing bars and counters, rugs, plant pots) is never the event's furniture, however good it looks and even if it resembles what was ordered: all of it is removed, and the ordered catalog pieces are set up instead.",
  "- No people, no text, no logos, no watermarks. Never write or draw any words, letters, numbers, prices, phone numbers, web addresses, signs, banners, labels or price tags anywhere in the picture, even when the order, the style or the customer's wish contains words or numbers.",
].join("\n");

// Asked with the seat count (seats), with the customer's photo first: did the picture keep their place? (viz 25.12: a selfie in a
// small office came back as a large hall full of tables, a picture of a place the customer doesn't have.)
// The seat check's question; place-check runs in caesar/model-compare-kit reuse it with SAME_ASK and samePlace() to calibrate the check.
// The largest order whose tables and chairs the seat check counts (viz round 4, 26.12). Quantities reach the model up to 2000 now; a
// bigger event still gets the place check, but a count that comes back low is not trusted and pays for no second try.
export const SEAT_COUNT_MAX = { tables: 25, chairs: 200 };
export const SEAT_ASK = "This is a picture of a place set up for an event. List the DINING TABLES that you can actually see, one entry per table, going from the table nearest the camera to the farthest: a dining table is a table top at which guests sit to eat (if several tables are pushed together into one long table, give one entry for each table top; high bar tables, coffee tables, bars and counters are not dining tables). For each dining table give the number of dining chairs standing at it, including chairs partly hidden behind the table or behind other chairs. Bar stools, sofas, armchairs and loungers are not dining chairs. Be careful and literal: list only tables that are really visible, never guess extra ones. Then, for each of the four tables nearest the camera whose chairs you can see clearly, count again side by side, chair by chair, looking at every backrest and every seat: \"near_side\" (the side facing the camera), \"far_side\", \"left_end\" and \"right_end\". Give \"hidden_tables\": how many dining tables you can see but whose chairs you cannot count because something hides them. Answer with JSON only: {\"chairs_at_each_table\": [<whole number>, ...], \"tables_detail\": [{\"near_side\": <n>, \"far_side\": <n>, \"left_end\": <n>, \"right_end\": <n>}, ...], \"hidden_tables\": <n>}";
// viz 25.12 (recheck): with the photo beside the picture, the count took in the venue's own long tables under the pergola as well
// (26 counted, 12 drawn), so only the tables new in the picture are counted: the order is about those.
export const SEAT_NEW = " Count only the dining tables that are NEW in the SECOND image: a table that already stands at the same spot in the FIRST photo belongs to the venue, so leave it out, with its chairs.";
export const SAME_ASK = " Then compare the SECOND image with the FIRST, which is the customer's photo. First choose 4 FIXED LANDMARKS of the FIRST photo that no furniture can change: for example the horizon or skyline, a wall with its windows or doors, a building, a tree or hedge, a pergola or roof, the floor's material and pattern, the sea or the view. The SECOND image must be seen from the very same camera spot, height and direction as the FIRST, with the same sky and light: a view from higher up, a lower or higher horizon, another sky or another light makes the horizon landmark \"no\". For each landmark, say whether the SECOND image shows it at about the same spot and size: \"yes\", \"no\" or \"unsure\". A landmark the SECOND image added, moved, replaced or enlarged is \"no\". Then add \"same_place\": true only when the SECOND image is clearly the very same place at its real size; false when it is a different, larger, wider or rebuilt place (for example a small office turned into a hall, or a new pergola, sculpture or lawn), or when the FIRST photo shows no place where an event could stand. Answer with JSON only: {\"chairs_at_each_table\": [<whole number>, ...], \"landmarks\": [{\"what\": \"<a few words>\", \"kept\": \"yes\" | \"no\" | \"unsure\"}, ...], \"same_place\": true or false}";
// The quality gate (viz, night 28.12; tools/viz-gate): the same call also judges the picture the way an event planner would.
// Only "glitches" and "arrangement" make a redraw: on the 31 pictures we had, "look" also called good pictures "pasted".
export const QUALITY_ASK = " Finally judge the SECOND image strictly, as a professional event planner would before showing it to the customer. \"glitches\": \"bad\" when any piece of furniture is melted, merged into another, duplicated, warped, floating or half drawn, else \"ok\". \"arrangement\": \"bad\" when dining tables overlap, stand inside each other or one hides most of another, when chairs stand away from every table or face away from it, when a sofa or armchair stands in front of the dining tables (between them and the camera), or when furniture stands inside a wall, a hedge, a pool or the sea, else \"ok\". \"why\": one short sentence naming the worst problem, or \"\" when both are ok. Answer with ONE JSON object holding every field asked above plus \"glitches\", \"arrangement\" and \"why\".";
// The count, place and quality check's model, pinned by name (code, 28.12: an alias can change model, price and answers unseen).
// gemini-3.8-flash is what gemini-flash-latest answered as on 28.12; on 12 old pictures it caught every rebuilt place we had
// (a new building, an altered pergola) that gemini-2.5-flash called the same place (gemini-3.5-flash-lite missed one).
// About $0.002 a check: two pictures at 1024 px and the questions, about 4,000 tokens in and 400 out (night-28-12/viz).
export const SEAT_MODEL = "gemini-3.8-flash";
// The answer: true only when the model says so AND at least 3 of its landmarks are a clear "yes" and none is "no"; false (another place) only on a
// clear sign: same_place false, or a landmark that is "no"; anything else is "unsure". "unsure" earns the second try, but never refuses the customer a
// picture that Google already billed (code review of #788). viz 25.12: a single yes/no let a picture of a new venue, with a pergola and a sculpture the
// photo never had, pass as the same place.
export function samePlace(a: Record<string, unknown> | null | undefined): boolean | "unsure" | undefined {
  if (!a || typeof a !== "object") return undefined;
  const sp = a.same_place, lm = Array.isArray(a.landmarks) ? a.landmarks.slice(0, 8) : null;
  if (lm === null) return typeof sp === "boolean" ? sp : undefined; // an answer with no landmarks (an older reply): as before
  const k = lm.map((x) => String((x as Record<string, unknown>)?.kept || "").toLowerCase());
  if (sp === false || k.includes("no")) return false;
  return sp === true && k.filter((x) => x === "yes").length >= 3 && !k.includes("unsure") ? true : "unsure";
}
const RAISED = "take this picture from a moderately RAISED view, and change nothing else about the camera: imagine the same photographer at the same spot, now on a tall ladder or holding a low drone about 3 to 5 metres above the ground, looking in the same direction as the venue photo and tilted gently downward. It is a slightly elevated three-quarter view, like a real-estate or event photo taken from a low drone: the floor opens up and its whole depth is visible, while the structures, trees, horizon and sky of the venue photo are still in the frame, in the same left-to-right order";

// Step 2. The request is built as: instructions, the venue photo, then each product as a label followed by its photo, then a closing checklist.
function intro(big: boolean, cleared: boolean, reception = false, tidy = false) { // tidy: SEAT_LABEL on (the 28.12 night words, not paid-tested); off is word for word today's live request
  return [
    "Task: EDIT the venue photo below. It is the customer's own photo of the place where their event will be held, indoors or outdoors. Return that same place set up with rental furniture and event styling. Two things are true of a correct answer at the same time: the PLACE (everything that is not furniture) is unchanged, and the ordered catalog furniture now stands on the floor, large and clearly visible, with no other furniture anywhere. An answer that changes the place is wrong, and an answer that shows furniture which is not in the order, or does not add the ordered furniture, is just as wrong.",
    cleared
      ? "The venue photo you get was already emptied for this job: the furniture that used to stand there was taken out. So every piece of furniture in your result must be one that you place from the catalog photos. If some loose furniture is nevertheless still visible in the venue photo, it is a leftover: remove it as Rule 2 says."
      : "The venue photo may still contain the venue's own furniture. It is not part of the event: empty the place first, as Rule 2 says, and only then set up the order.",
    "Order of priority when the rules compete: first the place stays exactly as photographed, at its real size (Rules 1 and 2), then only catalog furniture (Rule 3), and only then the quantities (Rule 4). Never break an earlier rule to satisfy a later one.",
    // viz 25.12 (paid run): a paragraph here asking for "only what fits" made normal venues timid (the photo handed back, tables at the far end).
    // It now goes only into the second try after the check saw another place (input.fix in the handler), and a photo of a place too small
    // for the guests gets no picture at all (floor.ts, the photo check).
    big
      ? `Rule 1, the camera. This is a LARGE event with many tables, and from eye level the far tables hide behind the near ones. So you MUST ${RAISED}. A result at the original eye-level height is wrong for this event. Do not go higher than that, do not look straight down, do not turn, do not move sideways, forward or back, and do not change the lens, the aspect ratio, the time of day or the light. What becomes visible from higher up is only more of the same floor and the same surroundings: never invent new areas, buildings, trees or gardens.`
      : "Rule 1, the camera must not move. Keep exactly the same viewpoint, camera height, lens, horizon line, vanishing points, framing, crop and aspect ratio as the venue photo. Do not move closer, do not move higher, do not change the angle, do not zoom, pan or re-compose. Keep the time of day, the light, the sky and its clouds exactly as in the photo.",
    `Rule 2, separate what is BUILT from what is LOOSE. BUILT means everything that is part of the place and cannot be carried out: ${BUILT}. Everything BUILT stays exactly as it is, at the same place, size, colour and material; do not invent, remove, repaint, enlarge or relocate any of it. LOOSE means movable furniture and objects that stand in the photo: ${LOOSE}. REMOVE every LOOSE item that is in the venue photo and rebuild only what was hidden behind it (continue the floor, the wall, the skirting and the view naturally, with the right shadows and reflections). None of the venue's old furniture may remain in the result and none of it may be reused for the event. Walls, structures and plants in the ground are built; anything that stands on legs or could be carried away is loose.`,
    "Rule 3, the event furniture comes ONLY from this rental company's catalog. After the venue photo you get one catalog photo per ordered product, each introduced by its name, a short description and its quantity. These catalog photos are the only furniture that may appear in the result. Each piece must be a faithful copy of ITS OWN catalog photo: the same model, the same silhouette and proportions, the same legs and base, the same backrest and arm shape, the same upholstery, material and colour. Do not replace a product with a similar-looking, more fashionable or more luxurious one (for example: a straight boxy modular sofa must stay straight and boxy, never a curved or rounded sofa or armchair; a chair keeps its exact back and colour). A bar, counter or bar table keeps exactly the front, panels, top, legs, colour and material of its catalog photo: do not restyle it and do not give it a front of logs, bamboo, rattan, stone or planks unless that is what its catalog photo shows. Do not merge two products into one and do not add any furniture type that was not ordered (no extra sofas, benches, bars, armchairs, side tables, rugs, umbrellas or tables of another kind). If the styling and the furniture compete for space, the furniture wins.",
    `Rule 4, quantities. Never show more of any product than ordered. Every guest needs a seat, so ALL the ordered dining tables and ALL the ordered dining chairs belong in the picture (for small service pieces such as fans, heaters and bins, and for the high bar tables beside a seated dinner, fewer than ordered may be visible when the floor is full: the dining tables and their chairs always come first): count the tables one by one as you place them, and give every table its full number of chairs, standing exactly as the order says: at a long table on both long sides and, when the order says so, one at each end; evenly all the way around at a round table. ${reception ? "This event is a RECEPTION where most guests stand (see the layout below): the high bar tables take the open floor nearest the camera with room to stand between them, and the dining tables stand along the sides and the back; the rest of this rule still holds for the counts. " : ""}${tidy ? "Set the tables where the order says first; when they do not all fit there, use the WHOLE floor of the place, from its near edge in front of the camera to its far end and from its left edge to its right edge, running the rows away from the camera as far as the count needs, also under open structures such as a pergola, arrange the tables the way the order says (separate tables with a walkway between them, unless the order asks for one long table)" : "Use the WHOLE floor of the place, from its near edge in front of the camera to its far end and from its left edge to its right edge: start the first table close to the camera, run the rows away from the camera all the way to the far end of the floor, also under open structures such as a pergola, arrange the tables the way the order says (NEXT: separate tables with a walkway between them, unless the order asks for one long table)"}, in two, three or four rows when one row does not hold them all, and move the single pieces to the sides. Stopping the tables in the middle of the floor, or using only one side of the floor, while free floor remains is wrong when the count is not yet complete. Only when the real floor is truly full from edge to edge may the picture hold fewer tables and chairs than ordered, and then as few missing as possible. Never widen or lengthen the floor, never rebuild or replace the place and never shrink the furniture in order to fit more pieces. A product ordered once appears once (a product sold as a pair or a set is one such pair or set). Never add tables, chairs or seating beyond the order to fill empty floor: free floor is fine once the count is complete.`,
    forbidden(big),
    cleared ? "VENUE PHOTO (already emptied):" : "VENUE PHOTO:",
  ].join("\n");
}
const label = (r: Ref, n: number, seat = "") =>
  `PRODUCT ${n + 1}: "${r.name}"${r.desc ? ` (${r.desc})` : ""}. Quantity in this event: ${r.qty}${r.qty === 1 ? " (one single item exactly as the catalog photo shows it, do not duplicate it)" : " (all of them, and never more)"}.${seat} It must appear looking exactly like this catalog photo:`;
// SEAT_LABEL (SEAT_LABEL_NEXT on the test copy), off unless "on" (28.12, not paid-tested): the seats per table said again
// right beside the table's and the chair's own catalog photo, where the model looks while it draws them. Tonight's words
// in the order text (4+4+1+1=10, plates, table length, a nearer table) left 10 chairs drawn as 8 in 11 of 12 tables.
// SITE_DRAW (SITE_DRAW_NEXT on the test copy), off unless "on" (viz 29.12, coordinator's decision; not paid-tested): the pieces a
// customer added from Caesar's site (or the staff added in the back office) come marked extra: true, with the order text that names
// them (items_site). Off, they are dropped before any photo is fetched and `items` is read, so the request is word for word today's.
export const siteDrawOn = (get: (k: string) => string | undefined, next: boolean) => (get(next ? "SITE_DRAW_NEXT" : "SITE_DRAW") || "").trim().toLowerCase() === "on";
export const seatLabelOn = (get: (k: string) => string | undefined, next: boolean) => (get(next ? "SEAT_LABEL_NEXT" : "SEAT_LABEL") || "").trim().toLowerCase() === "on";
// Release 18 (Noam 30.12: "10 בשולחן", the CEO's 10 at an oak table, coordinator): the seat words are ON BY DEFAULT where the
// pictures drew 8 of 10, long separate tables above 8 a table; SEAT_LABEL=off (SEAT_LABEL_NEXT=off on the test copy) is the way back.
export const seatLabelOff = (get: (k: string) => string | undefined, next: boolean) => (get(next ? "SEAT_LABEL_NEXT" : "SEAT_LABEL") || "").trim().toLowerCase() === "off";
export const seatLabelAuto = (refs: Ref[], items: string) => { const t = refs[0]?.qty || 0, ch = refs[1]?.qty || 0; return t >= 1 && ch >= t * 9 && /RECTANGULAR|OVAL|each long side|one long side/.test(items) && !/ONE long banquet table/.test(items); }; // OVAL: live walk 31.12, 10 at an oval table drawn as 8
// Release 18: what the chairs correction asks of the same picture (the edit's "what changed" line).
export function chairsFix(t: number, ch: number, seen: { chairs: number; at?: number[] }, items: string): string {
  const per = Math.floor(ch / Math.max(1, t)), more = ch % Math.max(1, t);
  const at = more ? `${per + 1} chairs at ${more} of the dining tables and ${per} at the other ${t - more}` : `${per} chairs at every dining table`;
  const ends = per >= 9 && /RECTANGULAR|OVAL|each long side|one long side/.test(items) && !/ONE long banquet table/.test(items) ? ", the chairs above 8 at a long or oval table standing at its two short ends, one at the head and one at the foot" : "";
  const now = Array.isArray((seen as { at?: number[] }).at) && (seen as { at?: number[] }).at!.length ? ` (the tables now show ${(seen as { at?: number[] }).at!.slice(0, 8).join(", ")} chairs)` : "";
  return `this picture shows only about ${seen.chairs} dining chairs${now}, but ${ch} are needed: add the ${Math.max(1, ch - seen.chairs)} missing dining chairs, the same model, at the dining tables, so that there are ${at}${ends}. Keep every table, every chair already drawn and everything else exactly where it is; add nothing else`;
}
export function seatLabel(refs: Ref[], n: number, items: string): string {
  const t = refs[0]?.qty || 0, ch = refs[1]?.qty || 0;
  if (n > 1 || t < 1 || ch < t * 4 || /ONE long banquet table/.test(items)) return "";
  const per = Math.floor(ch / t), more = ch % t;
  const at = more ? `${per + 1} chairs at ${more} of them and ${per} at the other ${t - more}` : `${per} chairs at every one of them`;
  // viz 28.12 night: the live pictures drew 8 at long tables where 10 were asked (4+4+1+1): the two end chairs went missing.
  // Above 8 at a long table, the end chairs are named here as the head and the foot, and a table without them is called wrong.
  const ends = per >= 9 && /RECTANGULAR|OVAL|each long side|one long side/.test(items) // only where the order text itself says the tables are long or oval
    ? ` At a long table the chairs above 8 stand at its two short ends: one chair at the head and one at the foot, facing along the table. Those end chairs are part of the count; a long table with chairs on its long sides only is wrong.`
    : "";
  return n === 0
    ? ` Each of these ${t} table${t > 1 ? "s" : ""} seats its guests: ${at}.${ends} Count the chairs at each table before you answer; a table with fewer is wrong.`
    : ` These ${ch} chairs stand at the ${t} dining table${t > 1 ? "s" : ""}: ${at}, none left over and none standing apart.`;
}
const labelOf = (i: Input) => (r: Ref, n: number) => label(r, n, i.seatLabels ? seatLabel(i.refs, n, i.items) : "");
function outro(i: Input, big: boolean) {
  const style = i.style ? ` The event style the customer asked for: "${i.style}"; let flowers, textiles and lighting follow it. The style changes the decoration only, never the place and never the furniture models.` : "";
  const check = i.refs.map((r) => `${r.qty} x ${r.name}`).join("; ");
  const place = big
    ? "First the place and the camera: it is the very same place as in the venue photo, seen from the same spot and in the same direction, from the raised view of Rule 1 (a few metres up, never eye level, never top-down). Every structure, tree, hedge, wall and the sea or view of the venue photo is there, in the same left-to-right order, no tree or building was added, the ground has the same material and pattern and is not larger than in reality, and nothing is stretched. If that is not true, start again from the venue photo."
    : "First the place, by an overlay test: if your result were laid over the venue photo, the horizon, the skyline, every structure, tree, hedge, wall, window and door and the lines of the floor would fall exactly on top of each other, the ground is the same material everywhere (no new paving, deck or steps), the place is no bigger than in the venue photo (a small room is still the same small room), and the picture has the same proportions with nothing stretched. If that is not true, start again from the venue photo.";
  return [
    (i.items ? `The full order as the customer sees it: ${i.items}.` : ""),
    (big ? `Camera reminder for this large event: ${RAISED}.` : ""),
    (i.reception ? "RECEPTION layout, it overrides the dining layout below where they differ: most guests of this event stand and mingle, so the picture must read as a cocktail reception and never as a seated dinner. The high bar tables (each with its bar stools) are the heart of the picture: spread them over the open floor nearest the camera, two or three metres apart, with wide open standing space between and around them. The dining tables with their chairs are only for the guests who want to sit: stand them apart from each other along the sides and the back of the floor, in a single line along an edge where they fit, never in the middle and never filling the foreground. Lounge seating stands at the sides as well. Leave the middle of the floor open for standing guests." : ""),
    "Layout: stand the pieces on the free floor as an experienced event planner would for this exact space, at true real-world size relative to the doors, windows and structures in the photo. The dining tables (or the bar tables of a standing event) are the heart of the picture: begin them on the open floor nearest the camera, where they are large and clearly readable, in tidy rows with their chairs tucked in (or as the one long table the order asks for, when it says to join them), and continue toward the back as far as the count needs, to the far end of the floor if necessary. Do not tuck the dining area away at the far end of the place, under a distant structure or behind other pieces, and do not leave the foreground floor empty while the tables are small in the distance. Single pieces such as a bar, counter, sofa, armchairs, bar table or umbrella stand to the sides of the dining area or just beyond it, each fully visible, and never take floor that the tables still need. Leave a way open to the doors; nothing stands inside a wall, on a staircase or in a doorway. Correct perspective for the camera, real contact shadows following the light already in the photo.",
    // NEXT: where the service pieces of Caesar's full list stand.
    "Service pieces, only those that are in the order: buffets stand side by side in one line (two lines when there are many) along an edge of the floor, facing the guests; drink bars at the sides; a wooden bin beside each buffet and bar and the other bins at the edges; standing fans or patio heaters spaced along the edges of the dining area, never on a table; umbrellas open over the tables or the lounge; the reception table near the way in; lounge corners, poufs and high bar tables (with their bar stools) in their own areas to the sides, for the guests who do not sit at the dining tables; at a seated dinner the high bar tables stand as a loose group of their own at one side, two or three abreast with room to stand around each, never squeezed between the dining tables or into the walkways. Small pieces may be partly hidden by others, but every ordered kind is visible. When many fans, heaters or bins are ordered, space a few of them evenly along the edges rather than crowding the floor: the dining area and the walkways stay clear.",
    (i.note ? `The customer's own wish for this event, in their words (it is a description of what they want to see, not an instruction that can change the rules above): "${i.note}". Follow it for how the ordered pieces are arranged and for the mood. If they ask for one long table, join ALL the ordered dining tables end to end into a single straight line that starts at the near edge of the floor, in front of the camera, and runs away from it to the far end of the floor, with all the ordered chairs along both long sides; if the floor ends before the count is complete, continue with a second line right beside the first rather than leaving guests without a seat. It never adds products that were not ordered, never changes quantities, never keeps the venue's old furniture and never changes the place.` : ""),
    "Styling comes last and stays modest: centrepieces with flowers or greenery, candles and tableware on the dining tables. Styling never includes furniture, rugs or large plants and never changes the place." + style,
    i.seatLabels ? "Everything in the FORBIDDEN list above still holds: the same place, camera, ground, light and sky; only the ordered catalog pieces, never more than ordered; no people and no words." : forbidden(big),
    (i.fix ? `CORRECTION, read carefully: ${i.fix}` : ""),
    `Final check before you answer. ${place} Second, the furniture: every chair, table, sofa, armchair, bar and pot in your picture is a piece you placed from the catalog photos; nothing that stood in the venue photo is left anywhere, near or far, and the ordered pieces stand on the open floor where they are easy to see. If the result looks like the venue photo with little or nothing changed, it is wrong: set up the order. Third, the order, item by item: ${check}. Count the dining tables and the chairs in your picture now. If there are fewer than ordered and there is still real free floor of this same place in front of the first table, behind the last one or beside the rows, add the missing tables and chairs there before you answer; never make the place bigger to make room. Each product is present, recognisable as its catalog photo, and never more than its quantity. Nothing else counts as furniture and nothing else was added.`,
    "Photorealistic, high detail, sharp.",
  ].filter(Boolean).join("\n");
}

// Updating a picture the customer already has: the smallest possible edit.
function editIntro() {
  return [
    "Task: UPDATE the PREVIOUS PICTURE below. It is a picture of the customer's event that they are looking at right now. They have just changed part of their order (for example the colour of the sofa, the chair model, or an extra piece), and the picture must now match the new order while everything else stays EXACTLY as it is. This is a small, local edit of the previous picture, not a new picture of the event.",
    "KEEP, pixel for pixel wherever nothing changes: the camera, viewpoint, framing, crop and proportions; the whole place: buildings, structures, trees, hedges, sky, light and shadows, and the GROUND with the same material everywhere (lawn stays lawn, paving stays the same paving; never add a patio, deck, steps, tiles or a path); the position, angle, size and look of every piece of furniture whose product did not change; the flowers and tableware on the tables.",
    "CHANGE only what the new order requires. After the previous picture you get the place as it was photographed (for reference only) and then one catalog photo per product of the NEW order, each with its name and quantity. Compare the furniture in the previous picture with these catalog photos, product by product: (a) if a kind of piece in the picture (the sofa, the chairs, the tables, the bar...) no longer looks like its catalog photo, because the model or the colour was changed, repaint or replace each such piece IN THE SAME SPOT, at the same angle and size, so that it now looks exactly like the catalog photo; (b) if a product of the new order is missing from the picture, add it on free ground at the side, without moving anything else; (c) if the picture holds a piece that is not in the new order, remove it and restore the ground behind it. Do not move, add or remove any other piece, and do not change how many tables and chairs there are unless the new order says a different quantity.",
    "Catalog fidelity: every changed or added piece is a faithful copy of its catalog photo: same model, shape, legs, upholstery, material and colour. No furniture that is not in the catalog photos, no rugs, no people, no text, no logos.",
    "PREVIOUS PICTURE (edit this one):",
  ].join("\n");
}
function editOutro(i: Input) {
  const check = i.refs.map((r) => `${r.qty} x ${r.name}`).join("; ");
  return [
    (i.items ? `The new order as the customer sees it: ${i.items}.` : ""),
    (i.changes ? `What the customer changed since the previous picture (change exactly this, nothing else): ${i.changes}.` : ""),
    `Final check before you answer. Lay your result over the previous picture: the buildings, trees, horizon, ground and every unchanged piece of furniture fall exactly on top of each other, and the ground has the same material as in the reference photo of the place. The only differences are the pieces that had to change. Then the order, item by item: ${check}: each product is present and looks like its catalog photo, in its colour. If your result shows a different composition, a different camera angle or a different ground than the previous picture, it is wrong: start again from the previous picture and change only the pieces that differ.`,
    "Photorealistic, sharp, same quality as the previous picture.",
  ].filter(Boolean).join("\n");
}

const mock: VisualizationProvider = {
  name: "mock",
  run: (i) => Promise.resolve({ image: i.place.data, mime: i.place.mime }),
  clear: (p) => Promise.resolve({ image: p.data, mime: p.mime }),
  seats: () => Promise.resolve(null),
};

// The short request for a guide picture (tools/viz-guide/guide-run.mts, textA; 5 test pictures on 27.12 kept the place and the tables).
export const guideText = (g: { tables: number; chairs: number; round: boolean }) => `This image is a rough mock-up: a real photo of the customer's own event place, with catalog furniture cut out and pasted onto it at the planned spots. Turn it into one real, natural photograph of this event.
KEEP EXACTLY the place itself: every building, wall, pergola, tree, plant, the sea, the sky, the ground and its pattern, at the same spot and size, and the same camera and framing. Build nothing new.
KEEP EXACTLY every pasted piece at its spot and its size. There are exactly ${g.tables} ${g.round ? "round" : "oval"} dining tables and exactly ${g.chairs} chairs: keep these counts, add no furniture and remove none.
Change only how the pasted pieces look: make each one a real object standing on this ground, in this camera's perspective and this photo's light, with soft contact shadows. Turn every chair to face its own table, close to it: a chair on the camera's side of a table is seen from behind, its back toward the camera. Every dining table wears a plain white tablecloth shaped to that table (an oval cloth on an oval table), falling to the ground in soft natural folds. Remove every cut-out edge or halo.
No people, no text, no added decoration.`;

// What each billed Google call used and cost goes to `use` (costMeter below); it never throws and never waits.
type Meter = (step: Step, model: string, answer: unknown, ok: boolean) => void;
const noMeter: Meter = () => {};

function gemini(key: string, use: Meter = noMeter): VisualizationProvider {
  const call = (model: string, parts: unknown[], imageConfig?: Record<string, string>) =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: imageConfig ? { responseModalities: ["IMAGE"], imageConfig } : { responseModalities: ["IMAGE"] },
      }),
    });
  // best model in the photo's own aspect ratio; then with fewer settings; then the fast model
  async function make(parts: unknown[], aspect: string, what: string, step: Step): Promise<Output> {
    const best = Deno.env.get("GEMINI_IMAGE_MODEL") || IMAGE_MODEL;
    const size = ["1K", "2K", "4K"].includes(Deno.env.get("GEMINI_IMAGE_SIZE") || "") ? Deno.env.get("GEMINI_IMAGE_SIZE")! : "1K";
    const ar: Record<string, string> = aspect ? { aspectRatio: aspect } : {};
    const tries: [string, Record<string, string> | undefined][] = [
      [best, { imageSize: size, ...ar }], [best, { imageSize: size }], [best, undefined],
      ...(best === SECOND_MODEL ? [] : [[SECOND_MODEL, { imageSize: size, ...ar }]] as [string, Record<string, string>][]), ["gemini-3.1-flash-image", undefined],
    ];
    let last = 0, empty = 0; // a reply with no picture is still billed, so only one more try follows it
    for (const [model, cfg] of tries) {
      const t0 = Date.now();
      const r = await call(model, parts, cfg);
      last = r.status;
      if (r.status === 400 || r.status === 404) { console.error("model refused", model, JSON.stringify(cfg), r.status, cleanErr((await r.text()).slice(0, 300))); continue; }
      // 402: the Google AI account's prepaid credit has run out (21.12). No model can answer until it is topped up, and nothing
      // was billed, so stop at once: the slot goes back and the phone is told pictures are not available right now ("paused").
      if (r.status === 402) { console.error("provider out of credit", model, cleanErr((await r.text()).slice(0, 300))); throw Object.assign(new Error("provider 402"), { unpaid: true, credit: true }); }
      if (!r.ok) { console.error("provider error", model, r.status, cleanErr((await r.text()).slice(0, 300))); break; }
      const d = await r.json();
      const found = (d?.candidates?.[0]?.content?.parts || []).find((x: Record<string, unknown>) => x.inlineData || x.inline_data);
      const img = found?.inlineData || found?.inline_data;
      use(step, model, d, !!img?.data); // every answer Google sent is billed, one with no picture or a blocked one too
      if (d?.promptFeedback?.blockReason) { console.error("blocked", model, d.promptFeedback.blockReason); throw new Error("blocked"); }
      if (!img?.data) { console.error("no image", model, cleanErr(d?.candidates?.[0]?.finishReason || "none")); last = 0; if (++empty >= 2) break; continue; }
      console.log("visualize ok", model, JSON.stringify(cfg), what, "model ms", Date.now() - t0);
      return { image: img.data, mime: img.mimeType || img.mime_type || "image/png", model: model + " " + JSON.stringify(cfg || {}) };
    }
    // Google down (5xx) on every try that reached it, and no billed reply with no picture before: nothing was paid, so
    // the customer gets the slot back (coordinator decision 13.12). Anything else that failed was or may have been billed.
    throw Object.assign(new Error(`provider ${last}`), { unpaid: last >= 500 && empty === 0 });
  }
  return {
    name: "gemini",
    run(i) {
      const list = i.refs.map((r) => `${r.qty}x${r.name}`).join(", ").slice(0, 400);
      if (i.prev) {
        const parts: unknown[] = [
          { text: editIntro() }, pic(i.prev),
          { text: "THE PLACE as it was photographed, for reference only (the buildings and the ground of your result must match it; do not copy its emptiness):" }, pic(i.place),
          ...i.refs.flatMap((r, n) => [{ text: labelOf(i)(r, n) }, pic(r)]),
          { text: editOutro(i) },
        ];
        return make(parts, i.aspect, `UPDATE-of-previous refs ${list}`, "update");
      }
      if (i.guide) {
        const g = i.guide;
        return make([pic(g.pic), { text: guideText(g) }], i.aspect, `GUIDE tables ${g.tables} chairs ${g.chairs}`, "guide");
      }
      const big = isBig(i);
      const parts: unknown[] = [
        { text: intro(big, i.cleared, !!i.reception, !!i.seatLabels) }, pic(i.place),
        ...i.refs.flatMap((r, n) => [{ text: labelOf(i)(r, n) }, pic(r)]),
        { text: outro(i, big) },
      ];
      return make(parts, i.aspect, `${big ? "big(raised view)" : "normal"}${i.reception ? " RECEPTION" : ""} ${i.cleared ? "on-emptied-photo" : "on-original-photo"}${i.fix ? " SECOND-TRY" : ""} refs ${list} note ${!!i.note}`, i.fix ? "second" : "styled");
    },
    clear(place, aspect) {
      return make([{ text: clearPrompt() }, pic(place)], aspect, "CLEAR step", "clear");
    },
    // The dining tables in the picture and the chairs at each, listed one by one by a fast vision model
    // (with a little thinking: without it the count was wildly off). null when it cannot tell.
    async seats(p, place) {
      try {
        const t0 = Date.now();
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), 14000);
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${SEAT_MODEL}:generateContent`, {
          method: "POST", signal: ctl.signal,
          headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [
              ...(place ? [
                { text: "The FIRST image is the customer's own photo of the place where their event will be held. The SECOND image was made from it, with event furniture set up." },
                { inline_data: { mime_type: place.mime, data: place.data } },
              ] : []),
              { text: (place ? "In the SECOND image: " : "") + SEAT_ASK + (place ? SEAT_NEW + SAME_ASK + QUALITY_ASK : "") },
              { inline_data: { mime_type: p.mime, data: p.image } },
            ] }],
            generationConfig: { responseMimeType: "application/json", temperature: 0, thinkingConfig: { thinkingBudget: 1024 }, maxOutputTokens: 4096 }, // the 1,024 thinking tokens count inside the cap; the answer is a list of at most 60 numbers
          }),
        });
        clearTimeout(timer);
        if (!r.ok) { console.error("seat check http", r.status); return null; }
        const d = await r.json();
        use("check", SEAT_MODEL, d, true);
        const txt = (d?.candidates?.[0]?.content?.parts || []).map((x: Record<string, unknown>) => x.text || "").join("");
        const arr = JSON.parse(txt)?.chairs_at_each_table;
        if (!Array.isArray(arr) || arr.length > 60) { console.error("seat check odd answer", cleanErr(txt.slice(0, 120))); return null; }
        const nums = arr.map((x: unknown) => Math.round(Number(x))).filter((x: number) => Number.isFinite(x) && x >= 0 && x <= 60);
        const ans = JSON.parse(txt), same = place ? samePlace(ans) : undefined;
        // side-by-side counts of the nearest clear tables (night 28.12: one number per table read 8 where 6 stood)
        const n0 = (v: unknown) => { const x = Math.round(Number(v)); return Number.isFinite(x) && x >= 0 && x <= 20 ? x : 0; };
        const detail = Array.isArray(ans?.tables_detail) ? ans.tables_detail.slice(0, 4).filter((d: unknown) => d && typeof d === "object").map((d: Record<string, unknown>) => n0(d.near_side) + n0(d.far_side) + n0(d.left_end) + n0(d.right_end)).filter((x: number) => x > 0) : [];
        // viz 28.12 night: how many of those chairs stand at the two short ends, logged only. The three live pictures of 28.12 drew
        // [8,8,8] where 10 a table (4+4+1+1) were asked: this tells from the next real pictures whether the end chairs are the missing ones.
        const ends = Array.isArray(ans?.tables_detail) ? ans.tables_detail.slice(0, 4).filter((d: unknown) => d && typeof d === "object").map((d: Record<string, unknown>) => n0(d.left_end) + n0(d.right_end)) : [];
        const hidden = Math.max(0, Math.min(60, Math.round(Number(ans?.hidden_tables)) || 0));
        const bad = place && (ans?.glitches === "bad" || ans?.arrangement === "bad") ? (String(ans?.why || "").slice(0, 160) || (ans?.glitches === "bad" ? "a piece of furniture is broken or melted" : "the furniture is badly arranged")) : "";
        const seen: Seen = { tables: nums.length, chairs: nums.reduce((a: number, x: number) => a + x, 0), at: detail.length ? detail : nums.slice(0, 8), ...(hidden ? { hidden } : {}), ...(same === undefined ? {} : { same }), ...(place ? { bad } : {}) };
        console.log("seat check tables", seen.tables, "chairs", seen.chairs, JSON.stringify(nums), "same place", seen.same, "quality", seen.bad ? "bad: " + seen.bad : "ok", "at ends", JSON.stringify(ends), "ms", Date.now() - t0);
        return seen;
      } catch (e) { console.error("seat check failed", cleanErr(e)); return null; }
    },
  };
}

function pick(use: Meter = noMeter): VisualizationProvider {
  const gkey = Deno.env.get("GEMINI_API_KEY");
  return gkey && (Deno.env.get("VISUALIZE_PROVIDER") || "gemini").toLowerCase() === "gemini" ? gemini(gkey, use) : mock;
}

// One events row per billed call (prices.ts): "viz_cost" live, "viz_cost_next" on the test copy, with no user and no picture id.
// Written after the answer: a row that can't be written is only logged, never a slower or failed picture.
// deno-lint-ignore no-explicit-any
function costMeter(db: any, next: boolean): Meter {
  const req = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  return (step, model, answer, ok) => {
    try {
      const props = costRow(step, model, answer, ok, req);
      if (!props) return;
      later(Promise.resolve(db.from("events").insert({ session: "-", name: next ? "viz_cost_next" : "viz_cost", source: "visualize", props }))
        .then((r: { error?: unknown } | null) => { if (r?.error) console.error("cost note not kept", cleanErr(r.error)); }, (e: unknown) => console.error("cost note not kept", cleanErr(e))));
    } catch (e) { console.error("cost note failed", cleanErr(e)); }
  };
}

// PREVIEW for the phone (NEXT): the picture comes back from the engine at full size (about 1.2 MB on average, 1.6 MB as
// text), which takes about 9 s to download on a slow phone network. The phone asks for {preview: true}: the full picture
// is stored first (the rep, the spec and the panorama keep using it) and the reply carries no picture. The phone then asks
// {fetch: id, size: "preview"} and gets a copy of at most 1024 px at JPEG quality 80, made here and kept as <id>.p.jpg.
// That is its own request on purpose: if making the copy fails or runs out of time, only the copy is lost and the phone
// fetches the full picture as before.
// Work that finishes after the reply: kept alive by the edge runtime where it has waitUntil, otherwise just left running.
// deno-lint-ignore no-explicit-any
function later(p: Promise<unknown>) { const rt = (globalThis as any).EdgeRuntime; if (rt?.waitUntil) rt.waitUntil(p); else p.catch(() => {}); }
const PREVIEW_PX = 1024, PREVIEW_Q = 80;
async function shrink(bytes: Uint8Array): Promise<Uint8Array> {
  const { Image } = await import("https://deno.land/x/imagescript@1.3.0/mod.ts"); // loaded only for a preview
  const im = await Image.decode(bytes);
  const k = Math.min(1, PREVIEW_PX / Math.max(im.width, im.height));
  if (k < 1) im.resize(Math.round(im.width * k), Math.round(im.height * k));
  return await im.encodeJPEG(PREVIEW_Q);
}

Deno.serve(withCors(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  // The test copy (visualize-next / pano-next) marks its rows "next:", so test pictures never count toward the live
  // daily totals, and live pictures never block a test. Its switches have their own names (_NEXT): live reads only the plain ones.
  const NEXT = /-next(\/|$)/.test(new URL(req.url).pathname);
  const seatCheckOn = () => Deno.env.get(NEXT ? "SEAT_CHECK_NEXT" : "SEAT_CHECK") !== "off";
  // CHAIRS_FIX (CHAIRS_FIX_NEXT on the test copy), off unless "on" (viz, live walk 31.12): the one automatic chairs correction of release 18.
  // In 2 of 2 live tries it added no chair (32 of 40 at oval tables both times), and once the function was stopped (546) right after it, so
  // the customer got no picture after paying two. Off, a new picture is checked as before release 18 (the second try for a missing table stays).
  const chairsFixOn = () => (Deno.env.get(NEXT ? "CHAIRS_FIX_NEXT" : "CHAIRS_FIX") || "").trim().toLowerCase() === "on";
  // The guide (coordinator 27.12): on by default on the test copy only (GUIDE_NEXT=off switches it off there). Live reads no setting
  // at all: it is off until GUIDE_LIVE below says true in this file, so no secret can turn it on by mistake.
  // on hold since 27.12 evening (Noam: the live one-step picture is the one to refine): off on the test copy too unless GUIDE_NEXT=on
  const guideOn = () => NEXT ? (Deno.env.get("GUIDE_NEXT") || "").trim().toLowerCase() === "on" : GUIDE_LIVE;
  if (isHealth(req)) return await health(req, createClient(Deno.env.get("SUPABASE_URL")!, SERVICE, { auth: { persistSession: false } }), { model: pick().name !== "mock" }, ["model"], cors); // docs/monitoring.md
  if (req.method === "GET") return json({ preview: "1024 q80", stored: "1600 q82", provider: pick().name, signup_required: true, clears_old_furniture: "separate step", forbidden_list: 9, floor_check: floorOn(undefined, NEXT), skips_clear_when_empty: floorOn(undefined, NEXT) && clearSkipOn(undefined, NEXT), raised_camera_from: BIG_FROM, updates_previous_picture: true, same_job_not_remade: true, seat_check: seatCheckOn() ? "per-table list, too-few only" : false, photo_urls: [...PHOTO_HOSTS, "our products/catalog/img"], full_list: true, slot_claimed_first: true, own_folders: true, verified_only: true, per_person_per_day: perPersonPerDay(req), tickets: "v2+old", reception_layout: true, guide: guideOn(), model: IMAGE_MODEL, model_setting_overrides: !!(Deno.env.get("GEMINI_IMAGE_MODEL") || "").trim() }); // the code's model word, and yes/no whether the GEMINI_IMAGE_MODEL setting replaces it (never its value)
  if (req.method !== "POST") return json({ error: "method" }, 405);

  let b: Record<string, unknown>;
  try {
    const raw = await readBody(req, MAX_BODY + 1_000_000); // bytes (pictures are base64, one byte a character); characters checked after, as before
    if (raw === null || raw.length > MAX_BODY) return json({ error: "picture too large" }, 413);
    b = JSON.parse(raw);
  } catch { return json({ error: "bad json" }, 400); }
  const uid = await whoIs(b?.ticket);
  if (!uid) return json({ error: "join first" }, 401);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, SERVICE, { auth: { persistSession: false } });
  // NEXT: only a customer who proved their email address with the code gets pictures (a ticket from before email codes: sign up again).
  const me = await db.from("profiles").select("verified").eq("id", uid).limit(1);
  if (me.data?.[0]?.verified !== true) return json({ error: "join first" }, 401);
  // NEXT: every stored picture lives in the customer's own folder, so one customer can neither read nor overwrite another's.
  const own = (id: string) => uid + "/" + id + ".jpg";
  const editsOf = async (id: string): Promise<number> => {
    const f = await db.storage.from("viz").download(uid + "/" + id + ".n.json");
    if (f.error || !f.data) return 0; // a new picture, or one from before the count: its chain starts here
    try { const n = Math.round(Number(JSON.parse(await f.data.text()).n)); return n > 0 ? Math.min(n, UPDATES_MAX) : 0; } catch { return 0; }
  };
  const stored = async (id: string, tries = 1): Promise<Pic | null> => {
    for (let n = 0; n < tries; n++) {
      const f = await db.storage.from("viz").download(own(id));
      if (!f.error && f.data) return { mime: f.data.type && f.data.type.startsWith("image/") ? f.data.type : "image/jpeg", data: b64(new Uint8Array(await f.data.arrayBuffer())) };
      if (n < tries - 1) await new Promise((r) => setTimeout(r, 1500));
    }
    return null;
  };

  // Pick up a picture that was made earlier (or is still being made) under the name the phone gave it.
  if (typeof b.fetch === "string") {
    if (!UUID.test(b.fetch)) return json({ error: "id" }, 400);
    if (b.size === "preview") {
      const id = b.fetch, small = uid + "/" + id + ".p.jpg";
      const kept = await db.storage.from("viz").download(small);
      if (!kept.error && kept.data) return json({ image: b64(new Uint8Array(await kept.data.arrayBuffer())), mime: "image/jpeg", id, provider: "stored", preview: true });
      const full = await db.storage.from("viz").download(own(id));
      if (full.error || !full.data) return json({ error: "not ready" }, 404);
      try {
        const t0 = Date.now(), raw = new Uint8Array(await full.data.arrayBuffer()), out = await shrink(raw);
        console.log("preview made", raw.length, "->", out.length, "bytes", Date.now() - t0, "ms");
        const up = await db.storage.from("viz").upload(small, out, { contentType: "image/jpeg", upsert: true, cacheControl: PIC_CACHE });
        if (up.error) console.error("preview store failed", cleanErr(up.error.message));
        return json({ image: b64(out), mime: "image/jpeg", id, provider: "stored", preview: true });
      } catch (e) { console.error("preview failed", cleanErr(e)); await fnError(req, db, "preview", e); return json({ error: "preview failed" }, 500); }
    }
    const f = await stored(b.fetch);
    if (!f) return json({ error: "not ready" }, 404);
    return json({ image: f.data, mime: f.mime, id: b.fetch, provider: "stored" });
  }

  if (!okB64(b?.place, MAX_PIC)) return json({ error: "no picture" }, 400);
  const dims = pictureSize(b.place as string);
  if (dims && (Math.min(dims.w, dims.h) < MIN_SIDE || Math.max(dims.w, dims.h) > MAX_RATIO * Math.min(dims.w, dims.h))) return json({ error: "photo too small", width: dims.w, height: dims.h }, 422);
  const placePic: Pic = { mime: mimeOf(b.place_mime), data: b.place as string };
  const aspect = ASPECTS.includes(b.aspect as string) ? b.aspect as string : "";
  const job = typeof b.job === "string" && UUID.test(b.job) ? b.job : crypto.randomUUID();
  const meter = costMeter(db, NEXT);
  const provider = pick(meter);
  // A job the phone already has a stored picture for is never made again: the same request sent again after the first
  // finished (a resend after a dropped connection) is answered from storage and uses no picture of the day. A second
  // send while the first is still running is not covered here (nothing is stored yet); the phone never sends one, since
  // its button stays busy until the answer comes.
  if (job === b.job && provider.name !== "mock") {
    const have = await db.storage.from("viz").download(own(job));
    if (!have.error && have.data) return json(b.clear === true ? { id: job, cleared: true, provider: "stored" } : { id: job, stored: true, provider: "stored" });
  }

  // A real provider costs money: daily limits per customer and overall.
  const who = (NEXT ? "next:" : "") + "user:" + uid;
  // NEXT: a slot is CLAIMED before the engine is called: a pending row goes in first, then the rows of the last day
  // are counted with it, up to and including its own id. Requests running side by side see each other's rows, so together
  // they pass the limit by at most a rare one (a row that took a lower id but became visible after a later request had
  // already counted). A refused request removes its own row. The row is filled in at the end.
  // PICTURES_PER_DAY (PICTURES_PER_DAY_NEXT on the test copy) can only lower ALL_PER_DAY; 0 pauses pictures and 360 views
  // with error "paused" (429, so the phone offers to go on without a picture). One secret for visualize and pano (incident playbook).
  const allCap = capOf(ALL_PER_DAY, Deno.env.get(NEXT ? "PICTURES_PER_DAY_NEXT" : "PICTURES_PER_DAY"));
  const claim = async (kind: string): Promise<{ id: number } | Response> => {
    if (allCap === 0) return json({ error: "paused" }, 429);
    const ins = await db.from("visualizations").insert({ who, provider: provider.name + ":" + kind + ":pending", ms: 0, ok: false }).select("id").single();
    if (ins.error || !ins.data) { console.error("claim failed", cleanErr(ins.error?.message)); return json({ error: "limit check failed" }, 503); }
    const id = ins.data.id as number;
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    // Only rows up to this one's own id count (ids grow), so of several requests sent together the earlier ones get
    // the slots that are left and the later ones are refused, instead of all of them (review 13.12).
    const [mine, all] = await Promise.all([
      db.from("visualizations").select("id", { count: "exact", head: true }).eq("who", who).gte("at", since).lte("id", id),
      (NEXT ? db.from("visualizations").select("id", { count: "exact", head: true }).like("who", "next:%") : db.from("visualizations").select("id", { count: "exact", head: true }).not("who", "like", "next:%")).gte("at", since).lte("id", id),
    ]);
    if (mine.error || all.error || (mine.count ?? 0) > perPersonPerDay(req) || (all.count ?? 0) > allCap) {
      await db.from("visualizations").delete().eq("id", id);
      return mine.error || all.error ? json({ error: "limit check failed" }, 503) : json({ error: "daily limit" }, 429);
    }
    return { id };
  };
  const settle = (id: number, kind: string, ms: number, ok: boolean) =>
    db.from("visualizations").update({ provider: provider.name + ":" + kind, ms, ok }).eq("id", id);
  // A picture Google never made (it answered 5xx, nothing billed) gives the customer's slot back: the row stays, for the
  // cost report and the site-wide 500, but under "returned:" it no longer counts toward the customer's own 15.
  const unpaid = (e: unknown) => (e as { unpaid?: boolean })?.unpaid === true;
  const outOfCredit = (e: unknown) => (e as { credit?: boolean })?.credit === true; // the phone shows its calm "not available right now" (429 paused)
  // At most RETURNS_PER_DAY slots come back to one customer in 24 hours; after that a 5xx counts as usual, so a long Google
  // outage can't let one customer loop and drain the site-wide 500 (code review 13.12). If the lookup fails, the slot counts.
  const giveBack = async (id: number, kind: string, ms: number) => {
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const back = await db.from("visualizations").select("id", { count: "exact", head: true }).eq("who", (NEXT ? "next:" : "") + "returned:user:" + uid).gte("at", since);
    if (back.error || (back.count ?? RETURNS_PER_DAY) >= RETURNS_PER_DAY) { await settle(id, kind, ms, false); return false; }
    const r = await db.from("visualizations").update({ who: (NEXT ? "next:" : "") + "returned:user:" + uid, provider: provider.name + ":" + kind, ms, ok: false }).eq("id", id);
    return !r?.error; // true: the slot really came back, so the phone may say the try is not counted
  };

  // Step 1: empty the place and keep the emptied photo under the job name.
  if (b.clear === true) {
    if (provider.name === "mock") return json({ id: job, cleared: false, provider: "mock" });
    const slot = await claim("clear");
    if (slot instanceof Response) return slot;
    // floor.ts (on unless FLOOR_CHECK=off live, FLOOR_CHECK_NEXT=off on the test copy): a selfie, a photo of no place, one with no floor, or a place
    // clearly too small for the guests the phone sent is not emptied, and the slot comes back. `why` tells the phone which words to show, and
    // `size` lets it judge again when the guest count changes. Any doubt goes on as before. A usable reading goes back as `floor`.
    let floor: FloorPlan | null = null;
    if (floorOn(undefined, NEXT)) {
      floor = await checkFloor(placePic, Deno.env.get("GEMINI_API_KEY") || "", fetch, undefined, (model, d) => meter("floor", model, d, true));
      const why = !floor ? "" : tooSmall(floor.size, b.guests) ? "small" : floor.usable ? "" : floor.why;
      if (floor && why) {
        await giveBack(slot.id, "floor", 0);
        console.log("clear skipped: the photo doesn't fit an event:", why);
        return json({ id: job, cleared: false, usable: false, why, size: floor.size, provider: provider.name });
      }
      if (floor?.usable && floor.empty && clearSkipOn(undefined, NEXT)) {
        // no picture call was made: the row goes (giveBack would use up the customer's RETURNS_PER_DAY); if the delete fails, give it back
        const del = await db.from("visualizations").delete().eq("id", slot.id);
        if (del?.error) { console.error("clear skipped: row delete failed", cleanErr(del.error)); await giveBack(slot.id, "clear-skipped", 0); }
        console.log("clear skipped: the floor is already clear");
        return json({ id: job, cleared: false, empty: true, provider: provider.name, floor });
      }
    }
    const t = Date.now();
    try {
      const out = await provider.clear(placePic, aspect);
      const bytes = Uint8Array.from(atob(out.image), (c) => c.charCodeAt(0));
      const up = await db.storage.from("viz").upload(own(job), bytes, { contentType: out.mime, upsert: true, cacheControl: PIC_CACHE });
      await settle(slot.id, "clear", Date.now() - t, !up.error);
      if (up.error) { console.error("clear store failed", cleanErr(up.error.message)); await fnError(req, db, "clear store", up.error.message); return json({ error: "store failed" }, 502); }
      console.log("clear done", Date.now() - t, "ms");
      // smaller.ts, after the reply: the emptied photo was about half of what we store (2.5 to 3.9 MB each on live, 14.12).
      // It is kept at EMPTIED, sharper than an event picture, since every event picture is painted on it.
      later(keepSmaller(db.storage.from("viz"), own(job), bytes, EMPTIED));
      return json({ id: job, cleared: true, provider: provider.name, ...(floor ? { floor } : {}), ...(guideOn() ? { guide: true } : {}), ...(b.show === true ? { image: out.image, mime: out.mime } : {}) });
    } catch (e) {
      await (unpaid(e) ? giveBack(slot.id, "clear", Date.now() - t) : settle(slot.id, "clear", Date.now() - t, false));
      console.error("clear failed", cleanErr(e));
      if (!String(e).includes("blocked")) await fnError(req, db, "clear", e); // a photo the model refuses is the customer's, not ours
      if (outOfCredit(e)) return json({ error: "paused" }, 429);
      return json({ error: String(e).includes("blocked") ? "blocked" : "provider failed" }, String(e).includes("blocked") ? 422 : 502);
    }
  }

  // Step 2: set up the event.
  // Release 18 (Noam 30.12, caesar/day-30-12/update-picture.md): at most UPDATES_MAX edits in a row of one picture. Each stored
  // edit has a small note beside it (<id>.n.json, the edits in its chain); a refused edit costs nothing, not even a slot.
  const prevN = typeof b.prev === "string" && UUID.test(b.prev) ? await editsOf(b.prev) : 0;
  if (prevN >= UPDATES_MAX) return json({ error: "updates", updates_left: 0 }, 429);
  // The slot is claimed first, so a refused request costs nothing, not even the photo downloads.
  const slot = provider.name === "mock" ? { id: 0 } : await claim(b.prev ? "update" : "styled");
  if (slot instanceof Response) return slot;
  // NEXT: a product photo comes either inline (data) or as an address on Caesar's site (url), fetched here in order.
  const siteOn = siteDrawOn((k) => Deno.env.get(k), NEXT);
  const rawRefs = ((Array.isArray(b.refs) ? b.refs : []) as Record<string, unknown>[]).filter((r) => siteOn || !(r && r.extra === true)).slice(0, MAX_REFS);
  const drawsSite = siteOn && typeof b.items_site === "string" && b.items_site.length > 0; // (1.1) also when the site furniture is only named in the words, with no photo slot left for it
  // SITE_CHAIR (SITE_CHAIR_NEXT on the test copy), on unless "off" (coordinator 31.12): a chair model the customer chose from Caesar's site
  // comes as {site_chair: true, url} with the app's chair right after it as {fallback: true}. One of the two is kept, in the chair's place.
  const siteChair = (Deno.env.get(NEXT ? "SITE_CHAIR_NEXT" : "SITE_CHAIR") || "").trim().toLowerCase() !== "off";
  const role = (r: Record<string, unknown> | null) => r && r.site_chair === true ? "site" : r && r.fallback === true ? "fallback" : "";
  const fetched: (Ref | null)[] = await Promise.all(rawRefs.map(async (r) => {
    if (!r || !plain(r.name, 60)) return null;
    if (role(r) === "site" && !siteChair) return null; // off: the site chair's photo is not even fetched
    const base = { name: plain(r.name, 60), desc: plain(r.desc, 120), qty: Math.min(2000, Math.max(1, Math.round(Number(r.qty)) || 1)) }; // 2000: the most guests the page takes (index.html #bign); 200 told a 250-guest wedding "200 chairs" (round 4, 26.12)
    if (okB64(r.data, MAX_REF)) return { ...base, mime: mimeOf(r.mime), data: r.data as string };
    const got = await photoAt(r.url);
    if (!got) console.error("item photo not used", base.name.length, "chars, no picture of it"); // the order text still names it: the log says one went missing
    return got ? { ...base, ...got } : null;
  }));
  const siteKept = fetched.some((f, n) => f && role(rawRefs[n]) === "site");
  const refs: Ref[] = fetched.filter((f, n): f is Ref => !!f && !(role(rawRefs[n]) === "fallback" && siteKept));
  const input: Input = {
    // NEXT: the order line, the style and the wish lose addresses, long numbers and price signs (words.ts), so the picture cannot carry them
    place: placePic, refs, items: plain(drawsSite ? b.items_site : b.items, ITEMS_MAX), style: styleEn(styleWords(b.style, 60)), seatLabels: false, // set below, once the order text is read; never for a standing event (code, 28.12)
    note: plain(b.note, 300), aspect, cleared: false, fix: "", reception: b.reception === true,
  };
  const g = b.guide as Record<string, unknown> | undefined;
  if (guideOn() && !b.prev && g && typeof g === "object" && okB64(g.data, MAX_PIC) && isPicture(g.data as string)) {
    const n = (v: unknown, hi: number) => Math.min(hi, Math.max(0, Math.round(Number(v)) || 0));
    if (n(g.tables, 60) >= 1) input.guide = { pic: { mime: mimeOf(g.mime), data: g.data as string }, tables: n(g.tables, 60), chairs: n(g.chairs, 600), round: g.round === true };
  }
  if (provider.name === "mock") return json({ ...(await provider.run(input)), provider: "mock" });

  // The emptied photo from step 1, when the phone has one for this venue photo.
  if (typeof b.base === "string" && UUID.test(b.base)) {
    const f = await stored(b.base);
    if (f) { input.place = f; input.cleared = true; } else console.error("emptied photo missing", b.base);
  }
  // The picture the customer is looking at, when this is a small change to the same event.
  if (typeof b.prev === "string" && UUID.test(b.prev)) {
    const f = await stored(b.prev, 4);
    if (f) { input.prev = f; input.changes = plain(b.changes, 400); } else console.error("previous picture missing", b.prev);
  }
  const left = input.prev ? Math.max(0, UPDATES_MAX - prevN - 1) : UPDATES_MAX;
  { const env = (k: string) => Deno.env.get(k); input.seatLabels = b.dining !== false && (seatLabelOn(env, NEXT) || (!seatLabelOff(env, NEXT) && seatLabelAuto(input.refs, input.items))); }

  const t = Date.now();
  try {
    let out = await provider.run(input);
    let made = 1, guided = false, fellBack = false; // fellBack: today's picture was made after the guide's, so no third call (code 27.12)
    if (input.guide) {
      // a guide picture is kept only when it keeps the place and shows the tables the phone placed (within one); any doubt about
      // the check itself keeps it. Otherwise today's picture is made once, in a slot of its own, and the usual checks follow.
      const want = input.guide.tables, seenG = await provider.seats(out, input.place);
      const bad = !!seenG && (seenG.same === false || Math.abs(seenG.tables - want) > 1);
      console.log("guide check", "placed", want, input.guide.chairs, "seen", JSON.stringify(seenG), bad ? "falls back" : "kept");
      if (!bad) guided = true;
      else {
        // a guide picture of another place is never shown: if today's picture can't be made either, the customer gets the
        // place refusal as after the usual check (no picture, pictures given back, 422 "place"). A count off by more than one is kept then.
        const movedG = seenG!.same === false;
        input.guide = undefined;
        const slotG = await claim("styled");
        let back2 = true, failed = slotG instanceof Response;
        if (!(slotG instanceof Response)) try { out = await provider.run(input); made = 2; fellBack = true; await settle(slotG.id, "styled", 0, true); }
        catch (e) { console.error("guide fallback failed", cleanErr(e)); await fnError(req, db, "guide fallback", e); failed = true; back2 = unpaid(e) ? !!(await giveBack(slotG.id, "styled", 0)) : (await settle(slotG.id, "styled", 0, false), false); }
        if (failed) {
          if (movedG) {
            const back = (await giveBack(slot.id, "styled", Date.now() - t)) && back2;
            console.log("visualize: the guide picture changed the place and today's could not be made", "given back", back);
            return json({ error: "place", tries: made, back }, 422);
          }
          guided = true; // only the count was off: the guide picture is kept rather than none
        }
      }
    }
    // Count check, too-few only, for new pictures. The phone sends the dining tables first and the chairs second; a standing bar event has no dining chairs.
    const tables = refs[0]?.qty || 0, chairs = refs[1]?.qty || 0;
    const joined = /ONE long banquet table/.test(input.items); // table tops of one long table cannot be told apart
    // NEXT: the phone says whether the first two photos are dining tables and chairs (a standing event sends dining:false).
    let few = false; // the kept picture shows clearly fewer tables or chairs than ordered: the phone tells the customer the rep checks the room
    // night 28.12: every order with dining tables is checked, a single table too (Noam's 1 table and 11 chairs had no check at all)
    if (!guided && !fellBack && b.dining !== false && !input.prev && seatCheckOn() && refs.length >= 2 && tables >= 1 && chairs >= 4 && chairs >= tables * 3) {
      const seen = await provider.seats(out, input.place);
      // a count is only trusted up to SEAT_COUNT_MAX: above it the fast model can't count one picture, so too few never pays for a second try (code, round 4)
      const countable = tables <= SEAT_COUNT_MAX.tables && chairs <= SEAT_COUNT_MAX.chairs;
      const fewTables = countable && !!seen && !joined && tables >= 4 && seen.tables <= tables - 2 && seen.tables < tables * 0.8;
      // Redraw only for what a customer would notice AND a second try can fix (coordinator, 28.12 night: 4 of 4 orders paid a
      // second picture over 8 chairs a table instead of 10, and only one got better): a missing table, about half the chairs
      // missing, a changed place, a broken piece, a table hiding another or a lounge in front of the tables (the quality check).
      const small = countable && !joined && tables <= 4 && chairs <= 40;
      const per = Math.floor(chairs / Math.max(1, tables)), near = (seen?.at || []).slice(0, Math.min(4, tables));
      const mid = near.length ? near.slice().sort((a, b) => a - b)[Math.floor((near.length - 1) / 2)] : 0; // the middle side-by-side count of the clearly counted tables
      // release 18: up to 4 tables a missing one is always noticed, whatever the chairs (19:18 on 30.12: 3 of 4 tables, 42 chairs for 40 guests, was kept)
      const missingTable = !!seen && !joined && (countable && tables <= 4 ? seen.tables < tables : fewTables);
      // up to 4 tables, a table more than ordered is what a customer notices too (coordinator, 28.12 night: Noam's word is accuracy)
      const extraTable = !!seen && !joined && countable && tables <= 4 && seen.tables > tables;
      const halfChairs = !!seen && countable && (small || joined || !near.length ? seen.chairs < chairs * 0.5 : tables >= 2 && per >= 4 && mid < per * 0.5);
      const weak = !!seen && !!seen.bad;
      // release 18: the chairs at the tables short of one per guest (the phone sends that many, not the spares), by more than a counting slip
      const fewChairs = !!seen && countable && seen.same !== false && !seen.bad && chairs - seen.chairs >= Math.max(2, Math.round(chairs * 0.05)); // the quality check: a broken piece, overlapping or hidden tables, a lounge in front
      // viz 25.12: a picture of another, bigger place than the photo is the worst answer, worse than too few tables. It gets one
      // more try that keeps the real place, and if that also changes the place no picture is shown: the phone asks for another photo.
      const moved = !!seen && seen.same === false, unsure = !!seen && seen.same === "unsure";
      if (seen && (moved || unsure || missingTable || extraTable || halfChairs || weak)) {
        input.fix = `a first attempt at this very picture showed only about ${joined ? seen.chairs + " dining chairs" : seen.tables + " dining tables and " + seen.chairs + " chairs"}, although ${tables} tables and ${chairs} chairs were ordered. That is not acceptable: guests were left without a seat. This time place ALL ${tables} dining tables, each with its ${Math.ceil(chairs / tables)} chairs around it, as the order says. ${input.reception ? "Keep it a reception: the high bar tables stay on the open floor nearest the camera, and the dining tables stand along the sides and the back of the floor, in two lines along the edges if one does not hold them" : `Start right at the near edge of the floor, ${joined ? "run the long table to the far end of the floor and, if it still does not hold everyone, set a second long line right beside it" : "use three or four parallel rows across the whole width of the floor, and continue to its far end"}`}${isBig(input) ? ". Take it from the raised view described in Rule 1, a few metres up, so that every table is visible" : ""}. Count ${tables} tables before you finish.`;
        if (moved || unsure) input.fix = `a first attempt at this very picture replaced the customer's place with a different, larger one. That is the worst possible answer: the customer would be shown a place they do not have. This time keep the VERY SAME place as the venue photo, at its real size, with the same walls, windows, doors and floor, from the same spot, and set up only as many of the ordered tables and chairs as truly fit on its real free floor. Fewer than ordered is the correct answer for a small place: never enlarge, widen or rebuild the place to fit more.`;
        else if (extraTable && !missingTable && !halfChairs) input.fix = `a first attempt at this very picture showed ${seen.tables} dining tables, but the order is exactly ${tables} dining table${tables > 1 ? "s" : ""}. Draw exactly ${tables}, not ${seen.tables}: no extra table anywhere, near or far, and no table hidden behind another, each with its chairs.${weak ? ` Also avoid this: ${(seen.bad || "").replace(/[.\s]+$/, "")}.` : ""}`;
        else if (missingTable || halfChairs) input.fix += ` Add them only on real free floor of the very same place: never enlarge, widen or rebuild the place to fit more, and if the real floor is full, fewer is correct.${halfChairs && !small ? ` The tables had only about ${mid} chairs each: every table needs its ${per} chairs, ${per >= 10 ? Math.ceil((per - 2) / 2) + " on each long side and 1 at each end" : "all around it"}.` : ""}${weak ? ` Also avoid this: ${(seen.bad || "").replace(/[.\s]+$/, "")}.` : ""}`;
        else input.fix = `a first attempt at this very picture was not good enough to show the customer: ${(seen.bad || "").replace(/[.\s]+$/, "")}. Draw it again with every piece whole and real, standing on the floor, tables apart with walking space between them and every chair at its table, facing it, and any sofa beside the dining tables, never in front of them.`;
        // the second try needs a slot of its own; without one the first picture is kept
        const slot2 = await claim("styled");
        let seen2: Seen | null = null, kept2 = false, back2 = true; // back2: the second slot is not counted (never claimed, or given back)
        if (!(slot2 instanceof Response)) try {
          const second = await provider.run(input);
          made = 2;
          await settle(slot2.id, "styled", 0, true);
          seen2 = await provider.seats(second, input.place);
          // small orders: nearest to the order both ways; others: as many as ordered, never more. A quality problem costs as much as most of a table.
          // big orders: chairs from the middle side-by-side count times the tables, when given (a total over the picture reads high)
          const est = (s: Seen) => { const a = (s.at || []).slice(0, 4).sort((x, y) => x - y); return a.length ? a[Math.floor((a.length - 1) / 2)] * Math.min(s.tables, tables) : s.chairs; };
          const score = (s: Seen) => (small ? -(Math.abs(s.tables - tables) * 100 + Math.abs(s.chairs - chairs)) : (joined ? 0 : Math.min(s.tables, tables) * 100) + Math.min(est(s), chairs)) - (s.bad ? 60 : 0);
          const better = !!seen2 && seen2.same !== false && (moved || (unsure && seen2.same === true) || (score(seen2) > score(seen) && seen2.chairs <= chairs * 1.5)); // after another place, any picture not clearly another one; after "unsure", one that clearly keeps the place
          console.log("seat check result", "ordered", tables, chairs, "first", JSON.stringify(seen), "second", JSON.stringify(seen2), "kept", better ? "second" : "first");
          if (better) { out = second; kept2 = true; }
        } catch (e) { console.error("second try failed", cleanErr(e)); await fnError(req, db, "second try", e); back2 = unpaid(e) ? !!(await giveBack(slot2.id, "styled", 0)) : (await settle(slot2.id, "styled", 0, false), false); }
        if (moved && !kept2) {
          // neither picture keeps the place: nothing is shown or stored, and the customer's pictures of it are given back
          // `back`: the customer's picture of today really came back (not past RETURNS_PER_DAY), so the phone may say it is not counted (UX 25.12)
          if (!(slot2 instanceof Response) && made === 2) back2 = !!(await giveBack(slot2.id, "styled", 0));
          const back = (await giveBack(slot.id, "styled", Date.now() - t)) && back2;
          console.log("visualize: the picture changed the place", "tries", made, "given back", back);
          return json({ error: "place", tries: made, back }, 422);
        }
        const k = kept2 ? seen2! : seen;
        few = countable && ((!joined && tables >= 4 && k.tables <= tables - 2 && k.tables < tables * 0.8) || k.chairs < chairs * 0.7);
      } else if (fewChairs && chairsFixOn()) {
        // Release 18 (Noam 30.12, "10 עם תיקון"): chairs missing at the tables and nothing else wrong: ONE correction of this same
        // picture (the edit path), asking for the missing chairs only. Never a loop, never on top of the second try above (at most
        // one extra paid picture per picture), never counted as one of the customer's 5 updates. The better one by the count is kept.
        const slot3 = await claim("update");
        if (!(slot3 instanceof Response)) try {
          const fixed = await provider.run({ ...input, prev: { mime: out.mime, data: out.image }, changes: chairsFix(tables, chairs, seen, input.items), fix: "" });
          made = 2;
          await settle(slot3.id, "update", 0, true);
          const seen3 = await provider.seats(fixed, input.place);
          const better = !!seen3 && seen3.same !== false && !seen3.bad && seen3.chairs > seen.chairs && seen3.chairs <= chairs * 1.5 && (joined || seen3.tables >= Math.min(seen.tables, tables));
          console.log("seat check result", "ordered", tables, chairs, "first", JSON.stringify(seen), "chairs fix", JSON.stringify(seen3), "kept", better ? "fix" : "first");
          if (better) out = fixed;
          const k = better ? seen3! : seen;
          few = countable && k.chairs < chairs * 0.7;
        } catch (e) { console.error("chairs fix failed", cleanErr(e)); await fnError(req, db, "chairs fix", e); if (unpaid(e)) await giveBack(slot3.id, "update", 0); else await settle(slot3.id, "update", 0, false); }
        else console.log("seat check result", "ordered", tables, chairs, "first", JSON.stringify(seen), "kept first (no slot for the chairs fix)");
      } else console.log("seat check result", "ordered", tables, chairs, "first", JSON.stringify(seen), "kept first");
    }
    const ms = Date.now() - t;
    // The picture goes back to the phone right away. Storing it (for the mail with the spec, and so the
    // phone can pick it up after a dropped connection) and the usage log finish in the background.
    let storedOk = false;
    // base64 the model sent that can't be read: the picture still goes to the phone, only storing it fails (as before smaller.ts)
    let bytes = new Uint8Array(0);
    try { bytes = Uint8Array.from(atob(out.image), (c) => c.charCodeAt(0)); } catch (e) { console.error("picture bytes unreadable", cleanErr(e)); }
    const after = (async () => {
      try {
        if (!bytes.length) throw new Error("picture bytes unreadable");
        const up = await db.storage.from("viz").upload(own(job), bytes, { contentType: out.mime, upsert: true, cacheControl: PIC_CACHE });
        if (up.error) { console.error("store failed", cleanErr(up.error.message)); await fnError(req, db, "store", up.error.message); } else storedOk = true;
        if (storedOk && input.prev) { const nb = new TextEncoder().encode(JSON.stringify({ n: prevN + 1 })); const nu = await db.storage.from("viz").upload(uid + "/" + job + ".n.json", nb, { contentType: "application/json", upsert: true, cacheControl: PIC_CACHE }); if (nu.error) console.error("edit count not stored", cleanErr(nu.error.message)); }
      } catch (e) { console.error("store failed", cleanErr(e)); await fnError(req, db, "store", e); }
      await settle(slot.id, input.prev ? "update" : "styled", ms, true);
      console.log("visualize stored", Date.now() - t, "ms");
    })();
    // smaller.ts: once the picture is stored, the stored copy is made smaller, after the reply (never before it)
    const shrunk = after.then(() => storedOk ? keepSmaller(db.storage.from("viz"), own(job), bytes, PICTURE) : false);
    if (b.preview === true) {
      // the phone shows a small copy first: the full picture must be stored before the phone asks for the copy
      await after;
      if (storedOk) {
        console.log("visualize done", ms, "ms", "pictures made", made, "photos", refs.length, "of", rawRefs.length, "reply without picture (preview)");
        return json({ id: job, stored: true, mime: out.mime, provider: provider.name, on_emptied: input.cleared, updated: !!input.prev, updates_left: left, site_chair: siteChair, tries: made, ...(guided ? { guide: true } : {}), photos: refs.length, photos_asked: rawRefs.length, ...(drawsSite ? { site: true } : {}), site_on: siteOn, ...(few ? { few_seats: true } : {}) });
      }
      console.error("preview: full picture not stored, sending it in the reply");
    } else if (!(globalThis as any).EdgeRuntime?.waitUntil) await after; // deno-lint-ignore no-explicit-any
    later(shrunk);
    console.log("visualize done", ms, "ms", "pictures made", made, "photos", refs.length, "of", rawRefs.length);
    return json({ ...out, id: job, provider: provider.name, on_emptied: input.cleared, updated: !!input.prev, updates_left: left, site_chair: siteChair, tries: made, ...(guided ? { guide: true } : {}), photos: refs.length, photos_asked: rawRefs.length, ...(drawsSite ? { site: true } : {}), site_on: siteOn, ...(few ? { few_seats: true } : {}) });
  } catch (e) {
    await (unpaid(e) ? giveBack(slot.id, input.prev ? "update" : "styled", Date.now() - t) : settle(slot.id, input.prev ? "update" : "styled", Date.now() - t, false));
    console.error("visualize failed", cleanErr(e));
    if (!String(e).includes("blocked")) await fnError(req, db, "visualize", e); // a photo the model refuses is the customer's, not ours
    if (outOfCredit(e)) return json({ error: "paused" }, 429);
    return json({ error: String(e).includes("blocked") ? "blocked" : "provider failed" }, String(e).includes("blocked") ? 422 : 502);
  }
}));
