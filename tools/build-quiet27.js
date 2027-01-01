// Makes the pack "2027 Stream, Quiet": twenty thin, soft frames, gently of the church (tools/quiet27), drawn by
// tools/newyear20/render.js --set=quiet27 and put together the way of New Year's 2027, Set 2 (tools/build-newyear20.js: what to call it with is told there):
//   overlays/quiet-2027/pack.json, media.json, thumbs.bin   and   looks/quiet-2027/<design>.json
//
//   node tools/build-quiet27.js [--in=media-out/quiet27] [--files=<dir>]        node tools/build-quiet27.js --looks
'use strict';
const B = require('./build-newyear20.js').make({ ID: 'quiet-2027', NAME: '2027 Stream, Quiet', FROM: 'https://github.com/mrlegacy29/lower-thirds-engine/releases/download/quiet27-1/', SET: 'quiet27', SEASON: null,
  COMES: { cross: 'trace', glass: 'sides', candle: 'runround', water: 'dissolve', vine: 'trace', dove: 'runround', star: 'trace', pages: 'sides', wheat: 'trace', arches: 'runround', nets: 'sides', hands: 'dissolve', rays: 'dissolve', holy: 'trace', staff: 'trace', cup: 'runround', heavens: 'dissolve', breath: 'runround', embers: 'dissolve', house: 'trace' },
  ABOUT: 'Twenty thin, calm frames for the stream all through 2027, each with one small sign of the church: a cross, a chapel window, candles, a vine, a dove, wheat, a shepherd\u2019s staff and more, with slow, soft light. Still and moving, with plates for scripture, songs, pictures and names, three frames for a small camera and a plate for the church\u2019s name.' });
module.exports = B;
if (require.main === module) B.main().catch((e) => { console.error(e); process.exit(1); });
