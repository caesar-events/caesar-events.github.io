# Release 12, frozen 29.12 01:06 at 4ff497f59fcdddbfb45c10cdc533d361ba24c6f4

Live needs (all together, in this order): api, admin, visualize, then the site (main gets a --no-ff merge of 4ff497f5).
advise is unchanged against live v12 and is not deployed.

| Function | Live now | Deploy | Undo |
|---|---|---|---|
| api | v18 @573c4d44 | api-release12-index.ts | rollback-api-v18-index.ts |
| admin | v10 @573c4d44 | admin-release12-index.ts | rollback-admin-v10-index.ts |
| visualize | v32 @65a9902b | visualize-release12-index.ts | rollback-visualize-v32-index.ts |
| site | main a569cf0e | merge 4ff497f5 | `git revert -m 1 <merge>` |

Nothing goes live without Noam's new yes. Noam sees the new chat's screens first.
