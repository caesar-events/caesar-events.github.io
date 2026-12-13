# Keisar Studio

Static site. Publish this folder as-is with GitHub Pages (Settings → Pages → Deploy from a branch → main, root).

- `index.html` is the customer app. On a github.io address it runs in live mode: sign-up, orders and usage events go to the Supabase project `keisar-studio`.
- `admin.html` is the back office (usage, orders, catalog). It needs the `ADMIN_CODE` Edge Function secret.
- Server code lives in Supabase Edge Functions: `api`, `admin`, `visualize`.
- Payment is simulated. Email addresses are not verified yet.

## Tests

Run every test before you push, from the repo folder:

```
sh tools/test.sh
```

`npm test` runs the same thing. It needs Node 22.6 or newer, installs nothing, and stops with "some tests failed: do not push" if any test fails. The tests cover the quantity engine (including `tests/engine-matrix.test.js`, every event type, season, place, time of day and food style at 10 to 100 guests), the chat, the spec, delivery to the rep, email codes and the picture.

Work goes to the `integration` branch first, and is checked there on the joint test link before anything reaches `main`, which is the live site.
