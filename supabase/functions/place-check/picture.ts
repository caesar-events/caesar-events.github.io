// Is this base64 text really a JPEG, PNG or WebP picture? Only its first bytes are read. Text, a PDF or random bytes
// are refused before a daily slot is claimed or a paid model is called (abuse and cost review, 13.12).
// The same file is in admin/, advise/, pano/ and visualize/ (each function is deployed on its own); tests/picture.test.mts keeps them equal.
export function isPicture(b64: string): boolean {
  let h = "";
  try { h = atob(b64.slice(0, 16)); } catch { return false; }
  const c = (i: number) => h.charCodeAt(i);
  if (c(0) === 0xff && c(1) === 0xd8 && c(2) === 0xff) return true; // JPEG
  if (h.startsWith("\x89PNG\r\n\x1a\n")) return true; // PNG
  return h.startsWith("RIFF") && h.slice(8, 12) === "WEBP"; // WebP
}

// The width and height written in a JPEG, PNG or WebP header, read without decoding the picture; null when not found.
// JPEG: the first frame marker (SOF0-SOF15, not DHT/JPG/DAC) within the first ~150 KB, so a large EXIF block is skipped over.
// The visualize function refuses a photo too small to make a picture before any slot is claimed (viz, 13.12).
export function pictureSize(b64: string): { w: number; h: number } | null {
  let s = "";
  try { s = atob(b64.length > 200_000 ? b64.slice(0, 200_000) : b64); } catch { return null; } // 200,000 is a multiple of 4, so a cut is still whole base64
  const c = (i: number) => s.charCodeAt(i), be16 = (i: number) => (c(i) << 8) | c(i + 1), le16 = (i: number) => c(i) | (c(i + 1) << 8);
  if (s.startsWith("\x89PNG\r\n\x1a\n") && s.slice(12, 16) === "IHDR") return { w: (be16(16) << 16 | be16(18)) >>> 0, h: (be16(20) << 16 | be16(22)) >>> 0 };
  if (s.startsWith("RIFF") && s.slice(8, 12) === "WEBP") {
    const k = s.slice(12, 16);
    if (k === "VP8 " && s.length >= 30) return { w: le16(26) & 0x3fff, h: le16(28) & 0x3fff };
    if (k === "VP8L" && s.length >= 25) { const b = c(21) | c(22) << 8 | c(23) << 16 | c(24) << 24; return { w: (b & 0x3fff) + 1, h: ((b >>> 14) & 0x3fff) + 1 }; }
    if (k === "VP8X" && s.length >= 30) return { w: (c(24) | c(25) << 8 | c(26) << 16) + 1, h: (c(27) | c(28) << 8 | c(29) << 16) + 1 };
    return null;
  }
  if (c(0) !== 0xff || c(1) !== 0xd8) return null;
  let i = 2;
  while (i + 9 < s.length) {
    if (c(i) !== 0xff) { i++; continue; }
    const m = c(i + 1);
    if (m === 0xff) { i++; continue; }
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: be16(i + 7), h: be16(i + 5) };
    if (m === 0xda || m === 0xd9) return null; // the picture data starts before any size was given
    i += 2 + be16(i + 2);
  }
  return null;
}
