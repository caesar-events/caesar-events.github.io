# Guide picture (experiment, 27.12)

An idea, not in the app. Today the model decides where the furniture goes and how many pieces it draws. Here the app decides, and the model only finishes the picture:

1. `guide.py` lays the dining tables with their chairs, the bars, buffets and lounge on the floor the photo shows. It uses a simple camera guess: a phone held level at 1.5 m, the horizon at mid height unless given, and a focal length of 0.6 × the picture's diagonal (a 26 mm main lens). Real sizes come from `engine/floor-sizes.json`.
2. It draws three kinds of guide over the emptied photo: `flat` (coloured footprints on the floor), `box` (blocks of the real size) and `cut` (the catalog cut-outs from `assets/products/`, scaled to their real size at that depth, far pieces first).
3. `guide-run.mts` builds the picture requests. Method A sends the cut-out mock-up to be finished. Method B sends the emptied photo, the coloured guide and the catalog photos. `--dry` is the default and sends nothing. `--paid` goes through the test relay and needs the owner's yes.

Limits found so far:
- The floor's outline is marked by hand per photo here. The app would need the customer to tap the floor's corners, or a cheap check of the photo.
- The camera guess fails on zoomed or edited photos, where the sizes come out too big. Reading the lens from the photo on the phone, before it's re-encoded, would fix the phone's own photos.
- Only what fits on the visible floor is placed. A bigger order shows part of the tables, and the rest would be said in words.

The photos it reads are in the project files, not in this repo.
