// Guide layout (experiment, 27.12; not used by the app yet): the app decides where every table, chair, bar and lounge
// piece stands on the floor of the customer's photo, so the picture model only has to render them (tools/viz-guide).
// Input: the photo check's own reading (visualize/floor.ts: horizon, the free floor's four corners in percent, and
// the far edge's width in metres), the photo's size, and the order. Output: each piece with its spot on the floor
// (metres) and its box in the picture (pixels), far pieces first, and how many fit. Pure, no DOM, no picture work.
(function (root) {
  'use strict';
  // real sizes in metres: width across the picture, depth, height (engine/floor-sizes.json where known)
  const SIZE = { 'tb-oval': [2.4, 1.2, 0.76], 'tb-round': [1.6, 1.6, 0.76], 'tb-oak': [2.44, 1.22, 0.76], 'tb-x': [2.44, 1.22, 0.76], 'tb-knight': [2.2, 1.0, 0.76], chair: [0.43, 0.43, 0.95], bar: [1.8, 0.6, 1.1],
    buffet: [2.0, 0.7, 0.95], sofa: [2.4, 0.9, 0.75], arm: [0.8, 0.8, 0.75], coffee: [0.5, 0.5, 0.5] };
  const TUCK = 0.22, AISLE = 1.5, ZMIN = 5.5;

  // The camera, from the reading: a phone held level; the size of anything standing on a floor row is
  // (row - horizon) / camera height pixels per metre, so the far width in metres fixes the camera height.
  function camera(read, W, H) {
    const pt = (p) => [p[0] / 100 * W, p[1] / 100 * H];
    const fl = read.floor, poly = [pt(fl.farLeft), pt(fl.farRight), pt(fl.nearRight), pt(fl.nearLeft)];
    const yh = read.horizon / 100 * H, f = 0.6 * Math.hypot(W, H), cx = W / 2;
    const farY = (poly[0][1] + poly[1][1]) / 2, farPx = Math.abs(poly[1][0] - poly[0][0]);
    if (!(farY > yh + 4) || !(farPx > 4) || !(read.farWidthM > 0)) return null; // a reading we can't build on: no layout
    const h = Math.min(4, Math.max(0.8, (farY - yh) * read.farWidthM / farPx));
    return { W, H, f, cx, yh, h, poly,
      img: (X, Z, Y = 0) => [cx + f * X / Z, yh + f * (h - Y) / Z],
      zAt: (y) => f * h / (y - yh) };
  }
  function inside(p, poly) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [x1, y1] = poly[i], [x2, y2] = poly[j];
      if ((y1 > p[1]) !== (y2 > p[1]) && p[0] < x1 + (p[1] - y1) * (x2 - x1) / (y2 - y1)) c = !c;
    }
    return c;
  }
  // a w x d block centred at X, Z stands on the free floor; pastEdge: its sides may run out of the frame (the floor goes on)
  function fits(cam, X, Z, w, d, pastEdge) {
    if (Z - d / 2 < 0.5) return false;
    if (pastEdge && Math.abs(X) * cam.f / Z > cam.W * 0.3) return false;
    for (const xc of [X - w / 2, X + w / 2]) for (const zc of [Z - d / 2, Z + d / 2]) {
      let [x, y] = cam.img(xc, zc);
      if (pastEdge) x = Math.min(Math.max(x, 0), cam.W - 1);
      if (!inside([x, y], cam.poly)) return false;
    }
    return true;
  }
  function box(cam, X, Z, w, d, h) {
    const ps = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const sy of [0, 1]) ps.push(cam.img(X + sx * w / 2, Z + sz * d / 2, sy * h));
    const xs = ps.map((p) => p[0]), ys = ps.map((p) => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }
  function hidden(b, others) {
    const area = Math.max(1e-6, (b[2] - b[0]) * (b[3] - b[1])); let worst = 0;
    for (const o of others) {
      const ix = Math.max(0, Math.min(b[2], o[2]) - Math.max(b[0], o[0])), iy = Math.max(0, Math.min(b[3], o[3]) - Math.max(b[1], o[1]));
      worst = Math.max(worst, ix * iy / area);
    }
    return worst;
  }
  // chairs round one table; view f = faces the camera, b = its back to the camera, q = side view (flip: faces right)
  function chairsFor(kind, n, X, Z) {
    const [w, d] = SIZE[kind], out = [];
    if (kind === 'tb-round') {
      const r = w / 2 + TUCK;
      for (let i = 0; i < n; i++) {
        const a = 2 * Math.PI * i / n + Math.PI / n, dx = r * Math.sin(a), dz = -r * Math.cos(a);
        const view = dz < -0.45 * r ? 'b' : dz > 0.45 * r ? 'f' : 'q';
        out.push({ kind: 'chair', X: X + dx, Z: Z + dz, view, flip: view === 'q' && dx < 0 });
      }
      return out;
    }
    const ends = n >= 6 ? 2 : 0, side = n - ends, far = Math.ceil(side / 2), near = side - far;
    for (const [cnt, dz, view] of [[far, d / 2 + TUCK, 'f'], [near, -d / 2 - TUCK, 'b']])
      for (let i = 0; i < cnt; i++) out.push({ kind: 'chair', X: X - w * 0.38 + w * 0.76 * (i + 0.5) / cnt, Z: Z + dz, view, flip: false });
    if (ends) out.push({ kind: 'chair', X: X - w / 2 - TUCK + 0.05, Z, view: 'q', flip: true }, { kind: 'chair', X: X + w / 2 + TUCK - 0.05, Z, view: 'q', flip: false });
    return out;
  }
  // free spots for one block, near first, each clearly separate in the picture and hiding nothing behind it
  function spread(cam, taken, w, d, h, zmin, zmax, walk) {
    let best = null;
    for (let z = Math.ceil(zmin * 4); z < zmax * 4; z++) for (let x = -160; x <= 160; x++) {
      const X = x / 4, Z = z / 4;
      if (!fits(cam, X, Z, w - walk, d - walk, false)) continue;
      if (taken.some((t) => Math.abs(X - t.X) < (w + t.w) / 2 && Math.abs(Z - t.Z) < (d + t.d) / 2)) continue;
      const b = box(cam, X, Z, w * 0.8, d * 0.8, h);
      const hid = hidden(b, taken.filter((t) => t.Z < Z).map((t) => t.box));
      if (hid > 0.5 || taken.some((t) => t.Z > Z && hidden(t.box, [b]) > 0.3)) continue;
      const score = Z + 6 * hid + 0.15 * Math.abs(X);
      if (!best || score < best.score) best = { score, X, Z, box: b };
    }
    if (best) taken.push({ X: best.X, Z: best.Z, w, d, box: best.box });
    return best;
  }

  // order: { tables, table: 'tb-oval' | 'tb-round' | the long wooden ones 'tb-oak' | 'tb-x' | 'tb-knight', chairs, extras: ['bar', 'buffet', 'sofa', 'arm', 'coffee', ...] }
  function layout(read, W, H, order) {
    if (!read || !read.usable || !read.floor) return null;
    const cam = camera(read, W, H); if (!cam) return null;
    const kind = SIZE[order.table] ? order.table : 'tb-oval', [tw, td] = SIZE[kind], n = Math.max(0, order.tables | 0);
    const per = Array.from({ length: n }, (_, i) => Math.floor(order.chairs / Math.max(1, n)) + (i < order.chairs % Math.max(1, n) ? 1 : 0));
    const fw = tw + 2 * (TUCK + 0.45), fd = td + 2 * (TUCK + 0.45), gw = fw + AISLE, gd = fd + AISLE;
    const taken = [], placed = [];
    let Z = ZMIN, row = 0;
    while (placed.length < n && Z < 40) {
      const ok = [];
      for (let x = -300; x <= 300; x++) if (fits(cam, x / 10, Z, fw, fd, true)) ok.push(x / 10);
      if (!ok.length) { Z += 0.25; continue; }
      const lo = ok[0], hi = ok[ok.length - 1], k = Math.min(n - placed.length, Math.floor((hi - lo) / gw) + 1);
      let xs = Array.from({ length: k }, (_, i) => (lo + hi) / 2 + (i - (k - 1) / 2) * gw);
      if (row % 2) xs = k > 1 ? xs.map((x) => x + gw / 2) : [row % 4 === 1 ? Math.min(hi, xs[0] + gw / 2) : Math.max(lo, xs[0] - gw / 2)];
      for (const x of xs.filter((x) => x >= lo && x <= hi)) { placed.push([x, Z]); taken.push({ X: x, Z, w: gw, d: gd, box: box(cam, x, Z, fw * 0.8, fd * 0.8, 0.95) }); }
      row++; Z += gd;
    }
    const pieces = [];
    placed.forEach(([X, Z], i) => { pieces.push({ kind, X, Z }); pieces.push(...chairsFor(kind, per[i], X, Z)); });
    const zFar = cam.zAt(Math.min(...cam.poly.map((p) => p[1]))), zLast = placed.length ? Math.max(...placed.map((p) => p[1])) : ZMIN;
    const lounge = (order.extras || []).filter((e) => e === 'sofa' || e === 'arm' || e === 'coffee'), left = [];
    if (lounge.length) {
      const s = spread(cam, taken, 4.6, 2.8, 0.8, ZMIN + 2, 11, 0.9) || spread(cam, taken, 4.6, 2.8, 0.8, ZMIN + 2, zFar - 2, 0.9);
      if (s) { let arms = 0; for (const e of lounge) {
        if (e === 'sofa') pieces.push({ kind: 'sofa', X: s.X, Z: s.Z + 0.8 });
        else if (e === 'coffee') pieces.push({ kind: 'coffee', X: s.X, Z: s.Z - 0.1 });
        else { pieces.push({ kind: 'arm', X: s.X + (arms ? 1.6 : -1.6), Z: s.Z - 0.3, flip: !arms }); arms++; }
      } } else left.push(...lounge);
    }
    for (const e of (order.extras || []).filter((e) => !lounge.includes(e))) {
      const sz = SIZE[e]; if (!sz) { left.push(e); continue; }
      const top = Math.min(zFar - 2.5, zFar * 0.8);
      const s = spread(cam, taken, sz[0] + 0.4, sz[1] + 0.8, sz[2], zLast, top, 0.4) || spread(cam, taken, sz[0] + 0.4, sz[1] + 0.8, sz[2], ZMIN, top, 0.4);
      if (s) pieces.push({ kind: e, X: s.X, Z: s.Z }); else left.push(e);
    }
    // each piece's box in the picture: standing on the floor at its front edge (a chair at its centre), far first
    for (const p of pieces) {
      const [w, d, h] = SIZE[p.kind === 'chair' ? 'chair' : p.kind], z0 = p.kind === 'chair' ? p.Z : p.Z - d / 2;
      const [x, y] = cam.img(p.X, z0), ppm = cam.f / z0;
      p.px = { x: x - w * ppm / 2, y: y - h * ppm, w: w * ppm, h: h * ppm, base: y };
    }
    pieces.sort((a, b) => b.Z - a.Z);
    return { pieces, tablesPlaced: placed.length, tablesAsked: n, chairsPlaced: pieces.filter((p) => p.kind === 'chair').length, left, camera: { horizon: cam.yh, height: cam.h } };
  }

  const api = { layout, camera, SIZE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CaesarGuide = api;
})(typeof window !== 'undefined' ? window : globalThis);
