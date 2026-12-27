// Guide drawing (experiment, 27.12; not used by the app yet): pastes the catalog cut-outs onto the customer's (emptied) photo
// at the spots viz/guide-layout.js gives, far pieces first, so the picture model only has to finish a mock-up.
// Works on any 2D canvas context; the cut-outs are passed in already loaded, so this file loads nothing. No DOM of its own.
(function (root) {
  'use strict';
  // which cut-out each piece uses: a chair by its view (b = seen from behind, only where a rear view exists, else the front view)
  function cutFor(p, cuts) {
    if (p.kind === 'chair') return (p.view === 'b' && cuts['chair-b']) || (p.view === 'q' && cuts['chair-q']) || cuts['chair-f'] || cuts.chair;
    return cuts[p.kind];
  }
  // ctx: the canvas the photo is already drawn on. pieces: layout().pieces (far first). cuts: { 'tb-oval': img, 'chair-f': img, ... }
  // Tables are scaled by their width (their top shows); everything else by its real height, keeping the photo's own shape.
  function draw(ctx, pieces, cuts) {
    let drawn = 0, missing = 0;
    for (const p of pieces) {
      const im = cutFor(p, cuts); if (!im || !im.width || !im.height) { missing++; continue; }
      const table = p.kind === 'tb-oval' || p.kind === 'tb-round';
      const w = table ? p.px.w : p.px.h * im.width / im.height, h = table ? p.px.w * im.height / im.width : p.px.h;
      const x = p.px.x + p.px.w / 2 - w / 2, y = p.px.base - h;
      if (p.flip) { ctx.save(); ctx.translate(x + w, y); ctx.scale(-1, 1); ctx.drawImage(im, 0, 0, w, h); ctx.restore(); }
      else ctx.drawImage(im, x, y, w, h);
      drawn++;
    }
    return { drawn, missing };
  }
  const api = { draw, cutFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CaesarGuideDraw = api;
})(typeof window !== 'undefined' ? window : globalThis);
