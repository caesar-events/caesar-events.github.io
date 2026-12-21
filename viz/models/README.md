# viz/models/

3D models for the product preview ("see it in your space"): `m-<name>.glb` for Android and desktop, `m-<name>.usdz` for iPhone's Quick Look. They are a preview of a single product, not part of the venue picture.

Who loads them: `index.html` builds the address `viz/models/m-<name>` from its `M3` map (product id → model name) and shows it in Google's `<model-viewer>` (`viz/model-viewer.min.js`).

| Model | Products |
|---|---|
| `m-oak` | `tb-oak`, `tb-knight` |
| `m-xt` | `tb-x` |
| `m-round` | `tb-round` |
| `m-milano` | `hibar` |
| `m-umb` | `umb` |

To add one, put both files here and add the product id to `M3` in `index.html`.

## Keep them light

A phone on a slow connection downloads the model when the customer taps the 3D button, so each `.glb` stays under 40 KB
(the speed check in `tools/perf/walks.mjs` and `tests/models-light.test.mjs` hold this). The shapes are tiny; the weight is the
wood picture. After adding or changing a model, run `python3 tools/models/glb-jpeg.py viz/models/m-<name>.glb`: it turns the
model's PNG pictures into JPEG at a quality that looks the same (14.12: about a tenth of the size). Don't use Draco or meshopt
compression: the viewer would then fetch a decoder from another site, which the site doesn't allow.
The `.usdz` copies for iPhone keep PNG pictures; they are fetched only when an iPhone opens the camera view.
