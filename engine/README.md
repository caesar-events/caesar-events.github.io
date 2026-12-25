# engine/ · the quantity engine

Three files decide what goes on every order (a fourth, `site-catalog.json`, is Caesar's whole site list: see the end):

| File | What it holds |
|---|---|
| `engine.js` | the code: `E.use(rules, catalog)` once, then `E.compute(input)` gives the equipment list. No dependencies, no network, the same file runs in the browser and on the server. |
| `rules.json` | every number and rule: seating shares, ratios, tableware sets, kits, seasons, notes to the rep. |
| `catalog.json` | the products: id, group, Hebrew name, picture, sizes, whether it is shown in the app. |

The server checks every order with the same engine (`supabase/functions/api/lines.ts`), so a list the browser sends can't put items in the rep's mouth. A Supabase function deploys only its own folder, so the api carries a **copy** in `supabase/functions/api/engine/`. After any change here run `sh tools/sync-engine.sh`; `tests/lines.test.mts` and `tests/unknowns.test.js` fail if the two differ.

The input and output fields, and what every team relies on, are in **`docs/contract.md`** (the reference; this file doesn't repeat it).

## Where the rules come from

The CEO of Caesar Events answered a spec questionnaire (closed 11.12.2026). `tools/rules-from-brief.mjs answers.json` copies the numbers he wrote into `rules.json` and prints every change for a person to check. The raw answers are not in this repo.

| Rule | Source |
|---|---|
| ratios: buffet per 10, bar per 20, umbrella/heater/fan per 5, one reception per event, bar tables, lounge corners | CEO's questionnaire |
| `seat_pct` by seating kind (full 100, mitzvah 95, reception 70) | CEO's questionnaire |
| `kit_overrides`: bins per 5 (not 10), company events 70% seated (not 80), no bar at family/home events | CEO's own meal kits, which disagree with his questionnaire; kits win. Asked back in `ceo-questions.md` items 1 and 2. |
| `kind_profile` (which event kind seats like which) | **our assumption** (`kind_profile_assumed: true`); ceo-questions item 5 |
| `small_full_seating_max` 30, `alt_min` 5 | our reading of his kits; ceo-questions item 6 |
| `max_guests` 100 | CEO; the over-limit handling is ours, item 7 |
| light refreshments (`tableware_light`, one buffet) | **our assumption**; item 8 |
| `served_full_seating` (a served meal seats everyone) | **our inference** from his kits; item 19 |
| `bar_by_style`, `buffet_by_style` | **our assumption**; item 12 |
| `season_by_month`, `season_by_holiday` | ours (Israeli calendar) |
| `kids_event` (soft cups, soft-drinks bar) | ours |
| catalog prices, sizes, pictures | Caesar's site and back office; gaps in `caesar/catalog-health.md`, items 9–11 and 17 |

`ceo-questions.md` lives in the project's shared folder (`caesar/`), not in the repo, because it quotes the CEO. Every "our assumption" also shows to the rep as a line in the order's `assumptions`, from `rules.pending` or the engine itself.

## How a list is computed (`engine.js`, in order)

0. **Season.** An exact date (`input.date`, YYYY-MM-DD, a real day) wins, then the customer's season answer, then the holiday's usual month. `season_from` says which.
1. **Who sits.** The event kind gives a profile (`kind_profile`), the seating answer can override it (standing → reception, mixed → mixed), a served meal seats 100%, an event of 30 or fewer seats everyone, and if fewer than 5 would stand they get chairs too. Guests are clamped to 1..1000; over 100 sets `over_max`, a note for the rep, and `large_note`, one line for the customer that the rep will size the large items on the list.
2. **Dining tables and chairs** for the seated guests, by the table's seats (`per_table`), plus `spare_pct`.
3. **Guests who stand** get lounge corners and high bar tables with stools.
4. **Ratio items:** buffets, bars, bins (at least one by each buffet and bar), reception, umbrellas (summer day outside), heaters (winter outside), fans (summer). Then what the customer picked or asked for, at least one of each.
5. **Tablecloths** when the style or the customer wants them.
6. **Tableware per diner:** the full set for a meal, the light set for light refreshments, none when there's no food; kids' events swap wine glasses for soft-drink cups.

Every line carries `reason` (Hebrew, shown to the customer and rep) and `rule` (which rule made it, for debugging). Quantities are whole numbers, rounded up.

## Changing a ratio safely

1. Edit the number in `rules.json` (e.g. `ratios.fan.per`). If it's in `kit_overrides`, change it there too, or `rules-from-brief.mjs` will keep the old value.
2. `sh tools/sync-engine.sh`
3. `sh tools/test.sh`. `tests/engine-defaults.test.js` pins each default we ship with while Caesar hasn't answered (`caesar/assumptions-if-no-answer.md`, one test per item number): when an answer changes a default, the test for that item fails on purpose; update its number and the doc line together. `tests/engine-samples.test.js` compares 32 written-out events with the CEO's kits and will fail on purpose if a kit no longer matches: decide whether the kit or the new number is right, and update the expected table only if the change is meant.
4. Update `docs/contract.md` if an output field or a note's wording changed, and `caesar/ceo-questions.md` if the change answers or raises a question for Caesar.
5. Open a PR into `integration`. Another team reviews; the api test copy (`api-next`) must be redeployed after the merge.
6. After that redeploy, `sh engine/check-deployed.sh` says whether `api-next` now runs this engine (read-only; `live` checks the live api after go-live).

A new product: add it to `catalog.json` (id, group, name, img, `pictured`, sizes in metres), and to the live `products` table through `admin.html` or an SQL file in `supabase/sql/`. `node tools/catalog-health.mjs` lists what's missing.

## Tests

```sh
sh tools/test.sh                     # everything, as CI runs it
node tests/engine.test.js            # unit tests for each rule
node tests/engine-samples.test.js    # 32 events against the CEO's kits
node tests/engine-matrix.test.js     # every kind × season × setting × time × food
node tests/engine-sweep.test.js      # ~100k random inputs: whole numbers, seats, no NaN
node tests/engine-edges.test.js      # 0–5000 guests, every day of two years, holidays, kids, mixed/standing
node tests/engine-season.test.js     # the date beats the answer
node tests/engine-ratios.test.js     # ratio items at their limits
node tests/engine-defaults.test.js   # the defaults while Caesar hasn't answered, pinned per question number
node tests/catalog-defaults.test.mjs # the same for prices, pictures and sizes (items 10, 11, 13, 17)
sh engine/check-deployed.sh          # after a redeploy: does api-next answer this engine's stamp?
```

## site-catalog.json (22.12)

Everything on caesarevents.com (Noam 22.12, "הכל"; 1,070 site listings, 972 pieces): first chairs, tables, bars, buffets and
counters, event extras, tableware and kitchen equipment, then sofas, low seating, decor, stages and the rest, so the rep and launch day have the site's full list. Built by
`node tools/site-catalog.mjs` from `engine/site/*.tsv` (the site's product id and name, category by category); do not edit
the JSON by hand. Each product keeps its site id, its group in the app's words, the site's category, a size (from its page on
the site, `engine/site/sizes.tsv`, tables, chairs, bar and side tables so far; otherwise where the name gives one), `seats` where the page says how many, and `site_media_id` (the site's media id of its main picture, from `engine/site/media.tsv`); `app_ids` marks the ones already in catalog.json (by name or link, or by hand in `engine/site/same-as.tsv` where the site uses another name): a screen, preview or products file that shows the site list shows such a piece once, under the app's own id, and leaves the site row out (tools/site-catalog.mjs --sql already does; tests/site-catalog.test.js checks the preview). Tables and chairs also get `per_table` (with `per_table_from`: rules, page or size), `with_chairs` for a set sold with its chairs, and `model: true` for the ones that can be "another model". No prices. What each file in `engine/site/` holds is in `engine/site/README.md`.

Who reads it (23.12 on): the customer's whole-catalog sheet and "another model" (`ui/catalog.js`, loaded when first needed), the event picture (`viz/viz.js`), and the api through its slim copy. **The quantity engine never reads it**: a site piece is on a list only when the customer picks one, or picks it as "another model" (`tests/site-never-auto.test.js`). With "another model" the api counts the site table from the seated guests and its `per_table`, the site chair as the engine's chairs, and the cloths as one per site table when cloths are on (`supabase/functions/api/lines.ts`; the screen does the same in `ui/catalog.js` `clothFor`).
A piece the site lists twice (same name, same picture) shows once, with its other ids in `also_site_ids`. The api's copy of
the names and groups is `supabase/functions/api/engine/site.json` (`sh tools/sync-engine.sh` writes it): a piece the customer
picks from the list (`site` in the engine input, docs/contract.md) reaches the rep by that name.
`node tools/site-catalog.mjs --sql` prints the launch-day rows for the products table (inactive, price 0 = none shown).

### Copying the site's pictures into this site

The app shows only pictures from its own host (the pages' security policy), so each product's main picture is copied here
once, never linked to Caesar's site. On a computer that can open caesarevents.com (the cloud machines cannot), from the
repository folder, with Node 18+ and ImageMagick (or a Mac, which has `sips`):

```
node tools/site-images.mjs --limit 20   # try 20 first
node tools/site-images.mjs              # the rest (901: one per piece the app shows, none where the app has its own; safe to stop and run again, it carries on)
node tools/site-catalog.mjs             # puts each copied picture's path on its product (img)
sh tools/test.sh
```

Then commit `assets/products/site/`, `engine/site/pictures.tsv` and `engine/site-catalog.json` on a branch. Each picture is
asked for at the site's media list by its id, taken only from https on caesarevents.com under `/wp-content/uploads/`, and kept
as a JPEG of at most 480 px (about 20–45 KB, so roughly 18–40 MB for the 901; the app's own pictures are about 330 px and 13 KB). It only reads the site's public pages.
`node tools/site-images.mjs --check` (and tests/site-images.test.mjs) checks what was copied without the network.
