# tools/caesar-answers/

Loads Caesar's answers to the price questions in minutes, without touching anything live.

| Question | What Caesar sends | Where it goes |
|---|---|---|
| 10 and 23: a price per product, per unit, for one event | `price-request-52.csv` (project files) with the price column filled, or the same table pasted from Excel | the live `products` table, via SQL that Noam approves |
| 24: a price of its own for the light-refreshments set and the no-food set | two extra rows in the same file: `סט כיבוד קל` and `סט בלי אוכל` (price per guest) | `engine/rules.json` → `set_price`, which the site's tableware card uses over the share of the full set |

Product prices are not kept in `engine/catalog.json`. The app (`?live=1`) and the rep page read them from the live table.

## Steps

1. Save Caesar's file as CSV (UTF-8), or paste his table into a text file.
2. Take a fresh export of the live table. It's read-only: `select * from public.products`, saved as JSON (an array of rows). The rollback is built from it, so it has to be from today.
3. Run:
   ```
   node tools/caesar-answers/answers.mjs filled.csv --products live-products.json --out /tmp/caesar-answers
   ```
   - It prints the diff in Hebrew and writes `diff.md`, `products-prices.sql` and, when question 24 was answered, `rules.json`.
   - With a problem (exit 1) it writes only `diff.md`, which lists every problem by row.
4. Send Noam `diff.md`. The SQL runs only on his yes, and the same rule holds as in `products-sql-for-approval.md`: in the go-live step or after it.
5. For question 24, run again with `--write` so the tool updates `engine/rules.json` itself, and open a PR.
6. Afterwards, `node tools/catalog-health.mjs --products <new export>` should show 0 products at price 0, apart from the ones still unanswered.

## What it checks

Each row is checked for the following:

- It names a known product, by its Hebrew name or by an id in a `מזהה` column. A misspelt name gets a suggestion. Hebrew ״ ׳ and plain quotes count as the same.
- Each product appears once.
- The price is a whole, non-negative number of shekels. "₪1,200" reads as 1200. The live column is a whole number.
- An optional `יחידה` column is per unit for one event. Anything like "לזוג" or "ליום" stops the run (question 23).

Some things don't stop the run. They're listed under "לבדוק בעין" for a person to read:

- a note from Caesar
- words where the price should be (the product stays without a price)
- a 0
- a price over 20,000 ₪

## The SQL

The whole file is one transaction:

- Products already in the live table get `update … where id=… and price_ils is not distinct from <today's price>`.
- Products not in it yet (the 52 from `supabase/sql/2026-12-11-catalog.sql`) are inserted from that file with the new price, switched off (`active=false`).
- A count check at the end raises an error, which undoes everything, unless every row holds its new price.

The rollback does two things:

- It puts the old prices back on the rows that already existed.
- It deletes only the rows the apply step added, and only while they are still switched off with the loaded price.

`sample-filled.csv` and `sample-live-products.json` are made up (the prices are not Caesar's) and drive `tests/caesar-answers.test.mjs`.
