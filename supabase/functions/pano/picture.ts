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
