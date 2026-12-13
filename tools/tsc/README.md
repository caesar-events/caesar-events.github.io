# tools/tsc/

The type check of the six server functions, run by `sh tools/tsc.sh` (CI job `types` in `.github/workflows/tests.yml`, which installs the pinned TypeScript). It must print `0 errors` six times.

| File | What it is |
|---|---|
| `tsconfig.<function>.json` | one config per function folder in `supabase/functions/` (admin, advise, api, brief, pano, visualize) |
| `edge-shim.d.ts` | types for what the functions use from Supabase's Deno runtime (`Deno`, `jsr:` imports), which plain `tsc` can't see. Never deployed and never run |

A new server function needs its own `tsconfig.<name>.json` here and a line in `tools/tsc.sh`.
