// Every jsr: and npm: import of the server functions (supabase/functions), in one file, so deno.lock beside it
// holds the exact contents of each and of everything beneath them. tests/deno-lock.test.mjs keeps this list equal
// to the functions' own imports; sh tools/deno-lock.sh checks the lock (--frozen). Never deployed or run.
import "jsr:@supabase/functions-js@2.120.0/edge-runtime.d.ts";
export { createClient } from "jsr:@supabase/supabase-js@2.120.0";
