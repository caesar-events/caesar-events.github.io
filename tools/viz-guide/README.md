# Guide picture (experiment, 27.12)

An idea, not in the app. Today the model decides where the furniture goes and how many pieces it draws. Here the app decides, and the model only finishes the picture:

1. `guide.py` lays the dining tables with their chairs, the bars, buffets and lounge on the floor the photo shows. It uses a simple camera guess: a phone held level at 1.5 m, the horizon at mid height unless given, and a focal length of 0.6 × the picture's diagonal (a 26 mm main lens). Real sizes come from `engine/floor-sizes.json`.
2. It draws three kinds of guide over the emptied photo: `flat` (coloured footprints on the floor), `box` (blocks of the real size) and `cut` (the catalog cut-outs from `assets/products/`, scaled to their real size at that depth, far pieces first).
3. `guide-run.mts` builds the picture requests. Method A sends the cut-out mock-up to be finished. Method B sends the emptied photo, the coloured guide and the catalog photos. `--dry` is the default and sends nothing. `--paid` goes through the test relay and needs the owner's yes.

Layout (second version): tables in rows from 4.5 m out, every other row shifted by half a place so a table behind shows between those in front; chairs tucked in and turned to their table (the side view is mirrored for the left end); the lounge kept together; bars and buffets behind the tables, not against the far edge. Bars, buffets, lounge pieces and chairs are scaled by their real height; tables by their width. Catalog photos that show a pair (armchairs, side tables) are cut to one.

How the app would find the floor: the live photo check (visualize/floor.ts), which already runs on every photo before it's emptied, asks the fast model for the horizon, the floor's four corners and the far edge's width in metres, and the server already sends that answer back to the phone with the emptied photo. So the floor, the horizon and the scale come at no extra cost and with no taps; the width in metres also fixes zoomed photos. Here the same values are set by hand, because a call costs money.

Limits found so far:
- The floor's outline is marked by hand per photo here (see above for the app).
- Sizes depend on the horizon: an object's size at a floor row is (row − horizon) / camera height. The garden's horizon was set from its windows (a ground-floor window of about 2.2 m). The photo check's far width gives the same in the app.
- A narrow portrait photo shows a narrow wedge of floor, so near the camera only one table fits across; what doesn't fit (S1's buffet, S5's buffets, 7 of S5's 12 tables) is left out and would be said in words.
- Only what fits on the visible floor is placed. A bigger order shows part of the tables, and the rest would be said in words.

The photos it reads are in the project files, not in this repo.

## State on 27.12, 20:00 (paid test on Noam's yes, $0.42 of $1 spent)
- Pictures (project files, caesar/guide-check/run): G1 venue, G3 garden (first layout), G5 venue and G6 60 guests (second layout), G7 60 guests with the near chairs from behind. Every one kept the place (place check 0.95-0.98) and the ordered number of tables; chairs within 2 of the guide (G6 counted 32 of 40, G7 41 of 40).
- Rear view of the white Napoleon chair: made once with the new model ($0.055), keyed off a green background, in caesar/guide-check/rear/nap-rear.png. The other seven chair models have no rear view yet.
- `viz/guide-layout.js`: the layout as a pure module the server or the phone can use, built on the photo check's reading (horizon, floor corners, far width in metres). Tested in tests/viz-guide-layout.test.js. Not used by the app yet.
- Next: the server part behind a switch that falls back to today's picture (paste the cut-outs with imagescript, the short request, place and count check), then end-to-end tests on the test copy with the $0.58 left.
