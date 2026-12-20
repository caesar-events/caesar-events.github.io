// Types for the type check of every server function (tools/tsc.sh); never deployed and never run.
// The server functions run on Supabase's Deno edge runtime, whose `Deno` global and `jsr:` imports plain tsc can't see.
// These lines describe only what the functions use, so tsc can check everything else. The database client stays untyped
// (`any`), exactly as tsc saw it before this file existed; rows read from it are typed where they are used.
declare namespace Deno {
  const env: { get(key: string): string | undefined };
  function serve(handler: (req: Request) => Response | Promise<Response>): unknown;
}
declare module "jsr:@supabase/functions-js@2.120.0/edge-runtime.d.ts" {}
declare module "jsr:@supabase/supabase-js@2.120.0" {
  // deno-lint-ignore no-explicit-any
  export function createClient(url: string, key: string, options?: unknown): any;
}
// visualize's preview copy (shrink): only the calls it makes.
declare module "https://deno.land/x/imagescript@1.3.0/mod.ts" {
  export class Image {
    static decode(bytes: Uint8Array): Promise<Image>;
    readonly width: number;
    readonly height: number;
    resize(width: number, height: number): Image;
    encodeJPEG(quality?: number): Promise<Uint8Array>;
  }
}
