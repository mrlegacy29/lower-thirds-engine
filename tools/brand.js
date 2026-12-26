// The church's name and its medallion, as two layers of a look that go with the frame: up when it is up, down when it
// goes down, each with an eye of its own (Builder, the frame's settings: "Church name", "Medallion").
//
// The frames of overlays/victory were drawn with a place for both (badge, words, in dots of the 1920 by 1080 screen).
// The frames from before get a plate of their own art (tools/render-pieces.js, name-<frame>.png): PLACE says where the
// middle of its medallion is on the screen, and how large it is next to how it was drawn.
'use strict';
const { NAME, coinOf } = require('./render-pieces.js');
const EDGE = 0.94, TEXT = 'VICTORY WORLD OUTREACH';      // EDGE: how much of its picture the coin fills (tools/church/coin.js)
const PLACE = {
  everyday: { fineline: [112, 108, 1], brackets: [126, 122, 1], glow: [98, 96, 1], silk: [104, 92, 1], paper: [130, 96, 1], metal: [104, 92, 1], glass: [136, 104, 1], branch: [1348, 108, 1], marble: [118, 98, 1], wood: [118, 98, 1] },
  newyear27: { clock: [156, 150, .9], lanterns: [200, 186, .9], seams: [136, 122, 1], glass: [1319, 146, .9], marquee: [124, 118, 1], fireworks: [100, 92, 1] },
};
const NONE = { style: 'minimal', opacity: 0, useGrad: false, radius: 0, padX: 0, padY: 0, shadow: false, border: false, accent: false };

// K: the kit of the frame (its letters). bin(key): the address of a file of this pack; coin(key): one of the medallion's
function layers({ set, f, c, id, K, bin, coin, frame }) {
  const metal = coinOf(set, f, c), own = set === 'church', anim = { in: 'fade', out: 'fade', durIn: 650, durOut: 420, easing: 'cubic-bezier(.22,.61,.36,1)', dist: 40, delay: 0 };
  const link = { vis: 'linked', visWith: frame, clearImmune: true, anim }, R = Math.round, q = (v) => Math.round(v * 10000) / 10000;
  let cx, cy, r, name;
  if (own) {
    const b = f.badge, w = f.words; cx = b.x; cy = b.y; r = b.r - 5; const wh = Math.min(w.h, R(w.size * 1.5));      // as high as one line: longer words get smaller, they don't break
    // turned words are given by their middle
    name = { layout: w.turn ? { x: R(w.x - w.w / 2), y: R(w.y - wh / 2), w: w.w, h: wh } : { x: w.x, y: R(w.y + (w.h - wh) / 2), w: w.w, h: wh }, ...(w.turn ? { rot: w.turn } : {}), box: { ...NONE, align: w.align, valign: 'center' }, size: w.size, color: c.nameInk || '#ffffff' };
  } else {
    const [x, y, k] = PLACE[set][f.id], M = NAME.m; cx = x; cy = y; r = (NAME.r - 4) * k;
    const W = NAME.w + 2 * M, H = 2 * NAME.r + 16 + 2 * M;
    name = { layout: { x: R(x - (M + NAME.r + 4) * k), y: R(y - H / 2 * k), w: R(W * k), h: R(H * k) }, size: R(27 * k), color: c.ink,
      box: { ...NONE, align: 'center', valign: 'center', mediaSrc: bin('name-' + id), mediaType: 'image', mediaFit: 'contain', tbox: { x: q((M + NAME.x) / W), y: q((M + 15 + 8 + 13) / H), w: q((NAME.w - NAME.x - NAME.right) / W), h: q((NAME.h - 26) / H) } } };
  }
  const D = 2 * r / EDGE;
  return [
    { id: 'xChurch', type: 'text', brand: 'name', name: 'Church name', source: { kind: 'manual' }, content: { text: TEXT }, style: { text: { font: K.font, size: name.size, weight: K.bold ? '700' : '600', color: name.color, letter: K.bold ? 1.6 : 2.2, lh: 1.1, maxLines: 1 } }, layout: name.layout, ...(name.rot ? { rot: name.rot } : {}), box: name.box, fit: { on: true, min: 45 }, ...link },
    { id: 'xCoin', type: 'media', brand: 'coin', name: 'Medallion', source: { kind: 'manual' }, layout: { x: R(cx - D / 2), y: R(cy - D / 2), w: R(D), h: R(D) }, box: { ...NONE, mediaSrc: coin('coin-' + metal + '-video'), mediaType: 'video', mediaFit: 'contain' }, ...link },
  ];
}
module.exports = { layers, PLACE, TEXT };
