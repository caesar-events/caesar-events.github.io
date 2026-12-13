// Types for the type check only (tools/tsc.sh); never deployed and never run.
// The server functions run on Supabase's Deno edge runtime, whose `Deno` global and `jsr:` imports plain tsc can't see.
// These lines describe only what the functions use, so tsc can check everything else. The database client stays untyped
// (`any`), exactly as tsc saw it before this file existed; rows read from it are typed where they are used.
declare namespace Deno {
  const env: { get(key: string): string | undefined };
  function serve(handler: (req: Request) => Response | Promise<Response>): unknown;
}
declare module "jsr:@supabase/functions-js/edge-runtime.d.ts" {}
declare module "jsr:@supabase/supabase-js@2.120.0" {
  // deno-lint-ignore no-explicit-any
  export function createClient(url: string, key: string, options?: unknown): any;
}
