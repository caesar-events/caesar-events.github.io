# tools/perf/

Speed and accessibility on a slow phone. Run by `.github/workflows/speed.yml` on every PR and push to `integration`.

| File | What it does |
|---|---|
| `serve.mjs` | a small static server that gzips text files the way GitHub Pages does, so sizes and times match a real phone: `node tools/perf/serve.mjs [port]` |
| `steps.mjs` | walks every step of the customer flow as an iPhone 13 on slow 4G with a 4x slower CPU, and prints how long each screen took to appear |
| `walks.mjs` | the regression pass: a low-end Android phone (Moto G4, CPU 6x, slow 4G) walks the whole flow as three kinds of customer, then the rep desk with 60 sample specs, then an item's 3D view (in its own browser with software WebGL); fails when a step goes over its budget (`BUDGET` at the top) |
| `summary.mjs` | reads Lighthouse JSON reports and prints scores, load times, the heaviest files and every failed accessibility check; exits 1 when a page falls under its floors |
