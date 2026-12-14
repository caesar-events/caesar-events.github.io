# Security helpers in the customer page

## Human check on sign-up (Cloudflare Turnstile)
**Why:** sign-up is the one step that mails an address the visitor typed. The per-address, per-caller and daily caps
stop a single script, but a bot spread over many addresses could use up the day's sign-up codes, or fill the rep inbox
with fake specs from throwaway mailboxes. A human check on the sign-up screen stops that before anything is sent.

**State in git: OFF.** The site keys in `human-check.js` are empty and the server has no secret, so nothing loads,
no widget shows, the page's security policy allows nothing from Cloudflare, and sign-up works exactly as before.

| Part | File |
|---|---|
| Widget on the sign-up screen (only while a key is set; most people never see it, a box shows only when Cloudflare isn't sure) | `security/human-check.js`, the `#hc` place in `index.html`'s join screen |
| Server check before any code is counted, kept or mailed | `supabase/functions/api/human.ts`, called in `join()` |
| Switch for the page (key + security policy together) | `node tools/human-check-on.mjs --live <key>` / `--next <key>` / `--off` |
| Tests | `tests/human-check.test.mts`, the "human check" cases in `tests/api-handler.test.mts`, `tests/csp.test.js` |

**Server answers.** No token, or one Cloudflare rejects (wrong, used twice, expired, made for another action): 403
`{"error":"human"}`. If Cloudflare can't be reached, or our secret is wrong, sign-up is let through and the log says so,
so a fault never locks every customer out; the other caps still hold. `GET /api` shows `human: true|false`.
The test server (`api-next`) reads only `TURNSTILE_SECRET_NEXT`, so switching on live never changes the test page.

### Switching on (needs Noam's yes: a free Cloudflare account and a live secret)
1. In Cloudflare (free): Turnstile → add a widget, mode **Managed**, hostnames `caesar-events.github.io` and
   `caesarevents.co.il` (and `raw.githack.com` for a separate test widget if wanted). It gives a **site key** (public)
   and a **secret key**.
2. `node tools/human-check-on.mjs --live <site key>`, commit, PR, merge and publish the page. The widget now shows and
   the page sends a token, which the server still ignores.
3. Only then: Supabase → Edge Functions → Secrets → `TURNSTILE_SECRET` = the secret key. No redeploy is needed: the
   function reads it on the next request. Check: `GET /api` says `human: true`, and a sign-up on the phone still works.

**The order matters.** A secret on the server with no key in the page refuses every sign-up.
**Switching off** is the reverse: remove the secret first, then `node tools/human-check-on.mjs --off` and publish.

Privacy: Cloudflare sees the visitor's address and browser signals during the check. Add it to the privacy notice's list
of service providers (with Google and Resend) when it goes on.
