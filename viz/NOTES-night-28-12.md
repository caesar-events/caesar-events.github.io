# Picture accuracy, night 27-28.12 (viz)

Noam's bar for a good picture is today's live one-step picture (gemini-nano-banana-3). This night makes it hold its numbers and its look.

- **Exact seats per table** (viz.js `around`, index.html `seatWords`): the request says how many chairs stand on each long side and at the ends ("5 chairs on one long side and 4 on the other, and 1 at each end"), not only a total.
- **Every order is counted** (visualize): the count, place and quality check now runs for a single table too (it needed 2 tables and 12 chairs before). Small orders (up to 4 tables and 40 chairs) are held both ways: tables exact, chairs within 2 or 15%. Too many gets a redraw that asks for exactly the order.
- **Quality gate** (visualize `QUALITY_ASK`, same call as the count): "glitches" (melted, merged, duplicated, floating, half drawn) or "arrangement" (tables overlapping, chairs away from tables, furniture in a wall, hedge, pool or sea) makes one more try; the better picture by count and quality is kept. At most 2 pictures per request, as before.
- **Check model** `gemini-flash-latest` (was gemini-2.5-flash): on 12 old pictures it caught a rebuilt lawn and an altered pergola that the old model called the same place.
- **Big events** (index.html `viewArea`): above 3 to 8 tables (one per 16 m² of the photo's floor, 6 when unknown) the picture shows one well-set area of that many tables with their chairs, and the extras scaled to it; the check counts that area. The spec keeps the full list. `VZ.area = {shown, of}` is for the customer's line (UX).
- The guide method is on hold: off on the test copy too unless GUIDE_NEXT=on, off on live in code.
- Tried on existing pictures first: /mnt/project-files/caesar/night-28-12/viz/ (gate sheet, ledger).

## When a second picture is made (later the same night)
Paid runs showed that 4 of 4 orders paid for a second picture because the check saw 8 chairs at tables ordered with 10,
and only one second picture was better. A second try rarely fixes a chair count. So now the server draws again only for
what a customer would notice and a second try can fix:
- a dining table is missing (small orders: fewer tables than ordered; bigger ones: two or more missing);
- about half the chairs are missing (under half of the total for small orders, under half per table at the nearest tables for big ones);
- the place changed (as before);
- the quality check says bad: a broken or floating piece, overlapping tables, one table hiding another, or a sofa in front of the tables.
The second request says exactly what was wrong. The customer sees whichever of the two pictures scores better on the check.
The first request spells the chairs out per side with the sum, e.g. "4 chairs on each long side and 1 at each end (4+4+1+1=10)".
