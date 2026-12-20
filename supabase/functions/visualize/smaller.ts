// SMALLER STORED PICTURES (14.12). The picture engine sends its pictures as large, near-lossless files (about 1.2 MB
// each on average), and the free storage plan holds 1 GB. Every picture is stored as it came first, so nothing is
// lost if the steps below fail; then, after the reply has gone to the phone, it is decoded once, made at most
// KEEP_PX on its longer side, encoded as a JPEG at quality KEEP_Q and stored again under the same name. The smaller
// copy is kept only when it saves at least a sixth (a picture that is already small is left as it is).
// Each function is deployed on its own, so the same file is in visualize/ and pano/; tests/viz-smaller.test.mts keeps them equal.
export type Img = { width: number; height: number; resize(w: number, h: number): unknown; encodeJPEG(q: number): Promise<Uint8Array> };
export type Decoder = (bytes: Uint8Array) => Promise<Img>;
export type Keep = { px: number; q: number };
export const PICTURE: Keep = { px: 1600, q: 82 }; // a picture of the event: sharper than the 1024 px copy the phone shows
export const PANORAMA: Keep = { px: 4096, q: 85 }; // a 360 view is looked at up close in the viewer, so it keeps more
// the emptied photo is the base the model paints every event picture on: kept sharper than a picture (2048 px, quality 90:
// on our samples it looks the same as the original, SSIM 0.995 or more), and the model reads it at a lower size anyway
export const EMPTIED: Keep = { px: 2048, q: 90 };
// A browser may keep a stored picture for an hour, so reopening the rep desk or the result gets it from the browser. A name
// always shows the same picture: the only rewrite under a name is the smaller copy saved right after the reply (keepSmaller,
// also for the emptied photo), which looks the same, so a cached copy of either is fine. Not longer than an hour: a picture can
// be deleted on purpose ("forget me", the deletion job, the sweeps), and a copy kept past that would still show to anyone
// holding an issued link (code's review of #577).
export const PIC_CACHE = "3600";
const MIN_GAIN = 5 / 6;

const imagescript: Decoder = async (bytes) => {
  const { Image } = await import("https://deno.land/x/imagescript@1.3.0/mod.ts"); // the same library the phone's small copy uses
  return await Image.decode(bytes) as unknown as Img;
};

// The smaller copy, or null when it would not save enough or could not be made.
export async function smaller(bytes: Uint8Array, keep: Keep, decode: Decoder = imagescript): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
  try {
    const im = await decode(bytes);
    const k = Math.min(1, keep.px / Math.max(im.width, im.height));
    if (k < 1) im.resize(Math.round(im.width * k), Math.round(im.height * k));
    const out = await im.encodeJPEG(keep.q);
    return out.length <= bytes.length * MIN_GAIN ? { bytes: out, width: im.width, height: im.height } : null;
  } catch (e) {
    console.error("smaller failed", String(e).slice(0, 160));
    return null;
  }
}

// deno-lint-ignore no-explicit-any
type Bucket = { upload(path: string, body: Uint8Array, o: { contentType: string; upsert: boolean; cacheControl?: string }): Promise<{ error: any }> };
// Store the smaller copy over the picture that is already stored. Never throws: the stored original stays on any failure.
export async function keepSmaller(bucket: Bucket, path: string, bytes: Uint8Array, keep: Keep, decode?: Decoder): Promise<boolean> {
  const t0 = Date.now(), s = await smaller(bytes, keep, decode);
  if (!s) return false;
  try {
    const up = await bucket.upload(path, s.bytes, { contentType: "image/jpeg", upsert: true, cacheControl: PIC_CACHE });
    if (up.error) { console.error("smaller store failed", String(up.error.message || up.error).slice(0, 160)); return false; }
    console.log("stored smaller", bytes.length, "->", s.bytes.length, "bytes", s.width + "x" + s.height, Date.now() - t0, "ms");
    return true;
  } catch (e) { console.error("smaller store failed", String(e).slice(0, 160)); return false; }
}
