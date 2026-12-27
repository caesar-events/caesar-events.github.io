// The phone's guide picture (viz 27.12): loaded by index.html (guideLoad) only when the server asks for a guide, so the home
// page carries none of it. build() gets the page's state and helpers in e, fetches the emptied photo, lays the pieces out
// (viz/guide-layout.js), pastes the catalog cut-outs (viz/guide-draw.js) and returns the mock-up, or null on any doubt.
(function (root) {
  'use strict';
  async function build(e, n, p) {
    const { S, P, src, tint, VZ, VIZ, TICKET, fetch, Image, document, G, D } = e;
    const { tables, chairs } = n;
    const r=await fetch(VIZ,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ticket:TICKET,fetch:S.clr})});if(!r.ok)return null;
    const d=await r.json().catch(()=>({}));if(!d.image)return null;
    const load=u=>new Promise((ok,no)=>{const im=new Image();im.onload=()=>ok(im);im.onerror=no;im.src=u}),maybe=u=>u?load(u).catch(()=>null):Promise.resolve(null);
    const base=await load('data:'+(d.mime||'image/jpeg')+';base64,'+d.image);
    const extras=[...Array(n.bars).fill('bar'),...(n.sofa?['sofa']:[])];
    const lay=G.layout(S.floorRead,base.naturalWidth,base.naturalHeight,{tables,table:p.table,chairs,extras});if(!lay||!lay.tablesPlaced)return null;
    const ch=P[p.chair]||{},[tb,cf,cq,cb,bar,sofa]=await Promise.all([maybe(src(P[p.table].q+(S.add.cloth||P[p.table].cl?'-c'+tint('cloth'):''))),maybe(src(ch.f||ch.q)),maybe(src(ch.q)),maybe(ch.r&&src(ch.r)),maybe(src(P.bar.q)),maybe(src(P.sofa.q+tint('sofa')))]);
    if(!tb||!cf)return null;
    const c=document.createElement('canvas');c.width=base.naturalWidth;c.height=base.naturalHeight;const x=c.getContext('2d');x.drawImage(base,0,0);
    const out=D.draw(x,lay.pieces,{[p.table]:tb,'chair-f':cf,'chair-q':cq,'chair-b':cb,bar,sofa});if(!out.drawn)return null;
    VZ.guideCount={tables:lay.tablesPlaced,asked:lay.tablesAsked}; // for the line under the picture when not all fit (customer-words, UX)
    return {data:c.toDataURL('image/jpeg',.86).split(',')[1],mime:'image/jpeg',tables:lay.tablesPlaced,chairs:lay.chairsPlaced,round:p.table==='tb-round'};
  }
  const api = { build };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CaesarGuidePhone = api;
})(typeof window !== 'undefined' ? window : globalThis);
