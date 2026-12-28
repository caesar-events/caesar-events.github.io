# engine/site/ · the source lists for Caesar's site catalog

These files are read by `tools/site-catalog.mjs`, which writes `engine/site-catalog.json` (972 pieces from the 1,070 listings on
caesarevents.com) and the api's slim copy `supabase/functions/api/engine/site.json`. Don't edit the two JSON files by hand.
Edit a file here, run `node tools/site-catalog.mjs` (or `sh tools/sync-engine.sh`), then `sh tools/test.sh`. Nothing in these files says what a piece costs
(Noam 22.12), and tests/site-catalog.test.js checks every file here for that, this one too.

| File | One line is | Read |
|---|---|---|
| `<category>.tsv` (`42.tsv`, `49_48.tsv`, ...) | the site's product id, a tab, its Hebrew name exactly as the site shows it (kids' seats: a third column with the size). The file name is the site's category number, or several joined by `_` when the site lists them together. `SITE_CATS` in tools/site-catalog.mjs names each category, and `FILES` sets the order. | 22.12 and 23.12, from the site's public product list (WooCommerce Store API) |
| `leaf-ids.txt` | a category number, then the product ids in it, for files that hold two or more categories (which narrower one a product belongs to) | 22.12 and 23.12 |
| `media.tsv` | the site's product id, a tab, the media id of its main picture (1,070 lines) | 22.12 and 23.12, wp/v2/product featured_media |
| `sizes.tsv` | the site's product id, the size from its product page, and the seats where the page says how many | 22.12, tables, chairs, bar and side tables |
| `same-as.tsv` | the site's product id and the app's own id (engine/catalog.json) where the site uses another name for the same piece | by hand |
| `event-kinds.tsv` | the site's product id, a tab, the event kinds (docs/contract.md `event.kind`, joined by commas) where the customer's "add more" list does not offer it: a wedding canopy's pieces only at a wedding or `other`, a Torah ark not at an event with no prayer. Becomes `skip_kinds`; a piece the customer picked always stays | by hand, 28.12 (UX's walk) |
| `pictures.tsv` (not there yet) | the site's product id, the copied picture's path, its bytes: written by `tools/site-images.mjs` when the pictures are copied (901, one per piece without the app's own picture; waits for Noam) | |

How a listing becomes a piece:
- A listing with the same name and picture as another is a twin. It is shown once, and its ids are kept in `also_site_ids`.
- A piece the app already has (by name, link or `same-as.tsv`) gets `app_ids`. Screens show it once, under the app's id.
- The group (seating, tables, lounge, ...) comes from the category and the name (`groupOf` in tools/site-catalog.mjs).
- `per_table` comes from rules.json, the page or the size (`seatsOf`), and `model` marks the tables and chairs that can be
  "another model".

The rest is in engine/README.md (site-catalog.json) and docs/contract.md (the `site` input and "another model").
