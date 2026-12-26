# deno.lock for the server functions

The server functions (`supabase/functions`) import two outside packages from jsr.io, each at one exact version:
`@supabase/supabase-js` and the runtime types in `@supabase/functions-js`. Beneath them sit about 45 npm packages
(tslib, ws, openai's types and so on), some named only by a version range. `deno.lock` holds the exact version and the
hash of every one of them, so a changed or swapped package is caught before it is deployed.

- `deps.ts` lists every `jsr:` and `npm:` import that the functions use, nothing else. `tests/deno-lock.test.mjs`
  (part of `sh tools/test.sh`) fails when a function imports something that isn't here, or this file lists something no
  function imports, or the lock doesn't name it.
- `sh tools/deno-lock.sh` checks the lock with `--frozen`: any difference fails. CI's `deno-lock` job runs it on every
  push; `tools/test.sh` runs it too when Deno is installed (`npm ci --ignore-scripts`).

## Changing a version

1. Change the version in every function that imports it (`grep -rn "supabase-js@" supabase/functions`), in
   `tools/tsc/edge-shim.d.ts` and `tools/fake-supabase.mts` where it is named, and in `deps.ts`.
2. `sh tools/deno-lock.sh --update`, then `sh tools/test.sh`.
3. Commit `deno.lock` with the change. The diff shows every package that moved; read it before the PR.

## What the lock does not cover

- `https://deno.land/x/imagescript@1.3.0/mod.ts` (the picture shrinker in `visualize` and `pano`). deno.land/x keeps a
  published release unchanged, and `tests/deps-pinned.test.mjs` holds it to that exact release.
- The deploy itself: `supabase functions deploy` doesn't read this lock (it looks for a `deno.json` in each function's
  folder, and there is none, so nothing about the deploy changes). The lock is a check in CI: the deploy fetches the same
  exact versions, and this check says whether what sits under them is still what was reviewed.
