# spec/

The customer's spec and sending it.

- `spec.js` builds the spec page and its download from the engine's list. It adds nothing of its own.
- `order-send.js` sends the order to the `api` function. One order key per spec, kept until the server confirms it, so a retry never makes a second order.

What happens on the server (recomputing lines, mail to the rep and the customer, delivery log) is in `supabase/functions/api/` (`lines.ts`, `deliver.ts`).
Tests: `tests/spec*.test.cjs`, `tests/order-send.test.js`.
