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
