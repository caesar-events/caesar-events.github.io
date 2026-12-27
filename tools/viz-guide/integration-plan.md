# Guide method in the app: plan (viz, 27.12 evening; nothing built in the app yet, nothing live)

Goal: the app places every piece; the model (gemini-nano-banana-3) only finishes the mock-up. Always off unless the switch is on; any doubt falls back to today's one-step picture, which Noam likes.

## Where each part runs
- **Phone (index.html), free:** it already has the photo, the product cut-outs (assets/products/f-*-sun.webp, RGBA, same origin) and, from the emptying answer, the photo check's reading (`d.floor`: horizon, floor corners, far width). Today it keeps only `floor.size`; keep the whole reading too.
  1. `CaesarGuide.layout(reading, W, H, order)` (viz/guide-layout.js, done and tested) gives every piece's box.
  2. A small canvas step pastes the cut-outs far to near onto the emptied photo (or the photo itself when the floor was already clear). Chairs on the camera's side use the rear view (nap-rear.png; only the white Napoleon has one today, the other seven ~5 cents each, one time).
  3. It sends the mock-up as `place`, with `guide: {tables, chairs, round}` (numbers only).
- **Server (visualize), behind `GUIDE` / `GUIDE_NEXT` (off unless "on"; the test copy first):** when `guide` is valid and the request is a new picture (not an edit), it sends the mock-up with the short request (tools/viz-guide/guide-run.mts, textA), then the count check and the place check against the customer's own photo as today.
  - Falls back to today's request (one more picture, its own slot) when: no reading or no layout on the phone; tables off by more than 1; the place check says "other"; the model refused.
- **Words:** when the layout places fewer than ordered, the line in customer-words.md under the picture.

## Tests before the test copy
- Phone: layout + paste with a fake canvas (order of drawing, rear view on the near side, nothing drawn when the reading is missing), the body carries `guide` only with a layout.
- Server: the switch off sends today's request unchanged; on with `guide` sends the short request; each fallback case; the slot counted once per picture.
- Then the $0.58 left: 4 end-to-end requests on the test copy (sample venue, garden, 60 guests, a long table), judged against pass-marks.md.

## Size of the work
About a day: the phone paste (half a day with tests), the server branch (a few hours), the review. Then Noam's yes by name to deploy visualize and turn the switch on.

## When the floor reading is poor
- No reading (the check off, timed out or odd): no layout, today's picture.
- A reading the layout can't build on (far edge at or above the horizon, no width, camera height outside 0.8-4 m): `layout()` already answers null, so today's picture.
- A plausible reading that may still be wrong (a narrow strip, a far width far from what the size in m² implies, fewer than half the ordered tables fit): use the layout only when at least one table and its chairs fit, and the camera height from the far width and from the size in m² agree within about 40%; otherwise today's picture. The place check after the picture is the last guard.
- What the customer sees doesn't change: one picture, or today's picture when the guide isn't safe.

## Indoor rooms
- The same reading works indoors (walls, floor corners, a door as the scale); the floor is usually a smaller, closer trapezoid and the camera is often nearer the floor than 1.5 m, which the far width fixes.
- Differences to handle: tables start nearer than 5.5 m (start at the near floor edge plus 1 m when the room is small), no pieces on "lawn", and walls: nothing may stand past the floor's side edges (indoors the frame edge is often a wall, so the "past the edge" rule is off when the check says indoor).
- Light: indoor light is warmer and dimmer; the short request already asks the model to match the photo's light.
- We have no indoor or small-room photo that isn't Noam's own; the first test needs one he chooses.
