// Makes the pack "New Year Revival": ten frames after the church's flyer for its revival (tools/revival27), drawn by
// tools/newyear20/render.js --set=revival27 and put together the way of New Year's 2027, Set 2 (tools/build-newyear20.js: what to call it with is told there):
//   overlays/revival-2027/pack.json, media.json, thumbs.bin   and   looks/revival-2027/<design>.json
//
//   node tools/build-revival27.js [--in=media-out/revival27] [--files=<dir>]        node tools/build-revival27.js --looks
'use strict';
const B = require('./build-newyear20.js').make({ ID: 'revival-2027', NAME: 'New Year Revival', FROM: 'https://github.com/mrlegacy29/lower-thirds-engine/releases/download/revival27-1/', SET: 'revival27', SEASON: ['12-20', '01-15'], SMALL: 8,
  COMES: { tiles: 'sides', goldbar: 'runround', bows: 'corners', embers: 'dissolve', painted: 'runround', denim: 'trace', dawn: 'dissolve', pane: 'corners', layers: 'sides', lamps: 'trace' },
  ABOUT: 'Ten frames for the New Year Revival of January 3-6, after the church\u2019s own flyer: its tiles and bows, its cloth, its gold and its lettering, with a low fire, a morning, colored glass and four lamps, one for each night. Still and moving, with plates for scripture, songs, pictures and names, three frames for a small camera and a plate for the church\u2019s name.' });
module.exports = B;
if (require.main === module) B.main().catch((e) => { console.error(e); process.exit(1); });
