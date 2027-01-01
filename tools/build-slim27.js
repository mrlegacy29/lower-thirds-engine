// Makes the pack "2027 Stream, Slim": frames that stay at the edge, for a stream where the camera is what one looks at (tools/slim27), drawn by
// tools/newyear20/render.js --set=slim27 and put together the way of New Year's 2027, Set 2 (tools/build-newyear20.js: what to call it with is told there):
//   overlays/slim-2027/pack.json, media.json, thumbs.bin   and   looks/slim-2027/<design>.json
//
//   node tools/build-slim27.js [--in=media-out/slim27] [--files=<dir>]        node tools/build-slim27.js --looks
'use strict';
const B = require('./build-newyear20.js').make({ ID: 'slim-2027', NAME: '2027 Stream, Slim', FROM: 'https://github.com/mrlegacy29/lower-thirds-engine/releases/download/slim27-1/', SET: 'slim27', SEASON: null,
  COMES: { chains: 'trace', arc: 'runround', chrome: 'runround', prism: 'runround', keys: 'sides', rope: 'trace', paint: 'corners', cubes: 'dissolve', fire: 'dissolve', wings: 'corners' },
  ABOUT: 'Ten slim frames for the stream all through 2027. They stay at the edge and leave the camera open: broken chains, lightning, liquid chrome, a prism, piano keys, an anchor on a rope, paint, cubes, flames and wings. Still and moving, with plates for scripture, songs, pictures and names, three frames for a small camera and a plate for the church\u2019s name.' });
module.exports = B;
if (require.main === module) B.main().catch((e) => { console.error(e); process.exit(1); });
