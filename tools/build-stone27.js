// Makes the pack "2027 Stream, Stone": frames cut from stone for the church's stream (tools/stone27), drawn by tools/newyear20/render.js
// --set=stone27 and put together the way of New Year's 2027, Set 2 (tools/build-newyear20.js: what to call it with is told there):
//   overlays/stone-2027/pack.json, media.json, thumbs.bin   and   looks/stone-2027/<design>.json
//
//   node tools/build-stone27.js [--in=media-out/stone27] [--files=<dir>]        node tools/build-stone27.js --looks
'use strict';
const B = require('./build-newyear20.js').make({ ID: 'stone-2027', NAME: '2027 Stream, Stone', FROM: 'https://github.com/mrlegacy29/lower-thirds-engine/releases/download/stone27-1/', SET: 'stone27', SEASON: null, SMALL: 8,
  COMES: { arch: 'sides', tide: 'dissolve', emerald: 'runround', lapis: 'dissolve', mended: 'corners', living: 'dissolve', comb: 'corners', pillar: 'sides', ripple: 'corners', geode: 'dissolve' },
  ABOUT: 'Ten thin frames cut from stone for the 2027 stream, none a plain rectangle: marble as an arch, a wave, tiles, pillars and rings, an emerald, a night of lapis, an amethyst geode, stone mended with gold, rock with fire in it. Light pulses through each. Still and moving, with plates for scripture, songs, pictures and names, three frames for a small camera and a plate for the church\u2019s name.' });
module.exports = B;
if (require.main === module) B.main().catch((e) => { console.error(e); process.exit(1); });
