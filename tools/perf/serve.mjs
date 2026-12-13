// A small static server for the speed check that compresses text files the way GitHub Pages does (gzip),
// so the sizes and times in the report match what a phone really downloads. Run: node tools/perf/serve.mjs [port]
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { gzipSync } from "node:zlib";

const root = resolve(process.cwd());
const port = Number(process.argv[2] || 8080);
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".svg": "image/svg+xml", ".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".ico": "image/x-icon",
  ".woff2": "font/woff2", ".glb": "model/gltf-binary", ".txt": "text/plain; charset=utf-8", ".webmanifest": "application/manifest+json" };
const text = /^(text\/|application\/(json|manifest)|image\/svg)/;

createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    let f = normalize(join(root, p));
    if (!f.startsWith(root)) throw 0;
    if ((await stat(f)).isDirectory()) f = join(f, "index.html");
    let body = await readFile(f);
    const type = types[extname(f).toLowerCase()] || "application/octet-stream";
    const h = { "content-type": type, "cache-control": "max-age=600" };
    if (text.test(type) && /gzip/.test(req.headers["accept-encoding"] || "")) { body = gzipSync(body); h["content-encoding"] = "gzip"; }
    res.writeHead(200, h).end(body);
  } catch { res.writeHead(404).end(); }
}).listen(port, () => console.log(`serving ${root} on ${port}`));
