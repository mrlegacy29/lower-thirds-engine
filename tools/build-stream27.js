// Makes the pack "2027 Stream": frames for the church's stream the whole year (tools/stream27), drawn by tools/newyear20/render.js
// --set=stream27 and put together the way of New Year's 2027, Set 2 (tools/build-newyear20.js: what to call it with is told there):
//   overlays/stream-2027/pack.json, media.json, thumbs.bin   and   looks/stream-2027/<design>.json
//
//   node tools/build-stream27.js [--in=media-out/stream27] [--files=<dir>]        node tools/build-stream27.js --looks
'use strict';
const B = require('./build-newyear20.js').make({ ID: 'stream-2027', NAME: '2027 Stream', FROM: 'https://github.com/mrlegacy29/lower-thirds-engine/releases/download/stream27-1/', SET: 'stream27', SEASON: null,
  COMES: { clean: 'trace', goldbar: 'sides', angles: 'corners', dots: 'dissolve', waves: 'dissolve', marble: 'runround', peak: 'dissolve', world: 'dissolve', seasons: 'runround', olive: 'corners' },
  ABOUT: 'Ten frames for the stream all through 2027: a clean line, a black and gold bar, the mountains at sunrise, a globe, gold waves, burgundy angles, the four seasons, halftone dots, black marble and olive branches. Each still and moving, with its own scripture, song, picture and lower third plates, three frames for a small camera and a plate for the church\u2019s name.' });
module.exports = B;
if (require.main === module) B.main().catch((e) => { console.error(e); process.exit(1); });
