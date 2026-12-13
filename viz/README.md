# viz/

The venue picture and the seating diagram.

- `viz.js` turns the engine's list into the request for the `visualize` function (what to draw, tables with their guests). Pure.
- `seatplan.js` draws the seating sketch as SVG. It needs no AI, so it shows even when the picture fails.
- `model-viewer.min.js` (vendored Google model-viewer, BSD-3) and `models/` (`m-*.glb`, `m-*.usdz`) show the 3D tables.

Tests: `tests/seatplan*.test.js`, `tests/viz-*.test.mts`, `tests/reception-sketch.test.js`.
