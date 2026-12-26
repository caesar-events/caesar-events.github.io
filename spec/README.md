# spec/

The customer's spec and sending it.

- `spec.js` builds the spec page and its download from the engine's list. It adds nothing of its own. No prices anywhere (the owner, 22.12), and Greek-style pieces read "לבן" (`whiteName`).
- `order-send.js` sends the order to the `api` function. There is one order key per spec, kept until the server confirms it, so a retry never makes a second order. When there is no answer, it waits for the network (`netWait`, at most 90 s across all tries, 26.12) and tries again. The page uses the same `netWait` for sign-up and for typing the code.

What happens on the server (recomputing lines, mail to the rep and the customer, the delivery log) is in `supabase/functions/api/` (`lines.ts`, `deliver.ts`). The sign-up code mail is in `verify.ts`: Hebrew, or English, Russian or Arabic when the customer chose that language.

The customer's own words for the event ("מסיבת רווקות"), when it is not one of the app's event types, reach the rep as one plain line marked "(במילים של הלקוח)" (`saidText` in `lines.ts`, `kindSaid` in `deliver.ts`). They never go in a mail subject or the customer's copy.

Tests: `tests/spec*.test.cjs`, `tests/order-send.test.js`, `tests/net-drop.test.js`, `tests/code-mail-lang.test.mts`, `tests/kind-said.test.mts`, `tests/cloth-picked.test.mts`.
For release 4, waiting in PRs: the desk links one customer's specs to each other (#879), and the rep's WhatsApp opening gets a line in the customer's language (#881). After release 3, with a database step: a lost answer to a right code (#861, #863).
