// Makes the pack "New Year's 2027, Set 3": thirty designs (tools/newyear30), ten simple, ten in between and ten that do the most,
// drawn by tools/newyear20/render.js --set=newyear30 and put together the way of Set 2 (tools/build-newyear20.js: what to call it with is told there):
//   overlays/new-year-2027-c/pack.json, media.json, thumbs.bin   and   looks/new-year-2027-c/<design>.json
//
//   node tools/build-newyear30.js [--in=media-out/newyear30] [--files=<dir>]        node tools/build-newyear30.js --looks
'use strict';
const B = require('./build-newyear20.js').make({ ID: 'new-year-2027-c', NAME: 'New Year\'s 2027, Set 3', FROM: 'https://github.com/mrlegacy29/lower-thirds-engine/releases/download/newyear30-1/', SET: 'newyear30',
  COMES: {
    thread: 'trace', seconds: 'runround', pearls: 'runround', corners: 'corners', dawn: 'dissolve', script: 'trace', softglow: 'dissolve', retro: 'sides', moons: 'trace', sound: 'dissolve',
    sparklers: 'trace', watch: 'runround', bokeh: 'dissolve', lights: 'sides', pennants: 'corners', neon: 'trace', stops: 'runround', chapter: 'sides', compass: 'runround', trumpets: 'corners',
    goldrain: 'dissolve', glitter: 'dissolve', balldrop: 'trace', aurora: 'dissolve', clockwork: 'corners', frost: 'dissolve', lighthouse: 'dissolve', facets: 'corners', hotair: 'corners', galaxy: 'dissolve' },
  ABOUT: 'Thirty more frames for the turn of the year: ten simple, ten moderate and ten advanced. Sparklers that write 2027, a pocket watch, party lights, a ball drop, gears, the northern lights, a lighthouse, hot air balloons and more. Each still and moving, with its own scripture, song, picture and lower third plates that come out of it, three frames for a small camera and a plate for the church\u2019s name.' });
module.exports = B;
if (require.main === module) B.main().catch((e) => { console.error(e); process.exit(1); });
