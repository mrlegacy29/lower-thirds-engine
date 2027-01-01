// Makes the pack "2027 Stream, Mix": frames of every kind, a notch richer than the quiet ones (tools/rich27), drawn by
// tools/newyear20/render.js --set=rich27 and put together the way of New Year's 2027, Set 2 (tools/build-newyear20.js: what to call it with is told there):
//   overlays/rich-2027/pack.json, media.json, thumbs.bin   and   looks/rich-2027/<design>.json
//
//   node tools/build-rich27.js [--in=media-out/rich27] [--files=<dir>]        node tools/build-rich27.js --looks
'use strict';
const B = require('./build-newyear20.js').make({ ID: 'rich-2027', NAME: '2027 Stream, Mix', FROM: 'https://github.com/mrlegacy29/lower-thirds-engine/releases/download/rich27-1/', SET: 'rich27', SEASON: null, SMALL: 8,
  COMES: { strings: 'sides', ribbons: 'runround', mosaic: 'trace', aspen: 'corners', knot: 'runround', golden: 'trace', wood: 'sides', palms: 'corners', circuit: 'trace', weave: 'corners', contour: 'runround', blossom: 'corners', crown: 'trace', truss: 'sides', rain: 'dissolve', mesa: 'runround', race: 'runround', paper: 'dissolve', lantern: 'corners', deep: 'dissolve', kaleido: 'corners', puzzle: 'corners', armor: 'sides', meadow: 'corners', song: 'trace', dunes: 'dissolve', clay: 'dissolve', crystal: 'corners', signal: 'trace', incense: 'dissolve' },
  ABOUT: 'Frames of every kind for the stream all through 2027, a notch richer than the quiet ones: made of strings, wood, cloth, gold tiles, paper, light, leaves and water, each with a verse that fits. Still and moving, with plates for scripture, songs, pictures and names, three frames for a small camera and a plate for the church\u2019s name.' });
module.exports = B;
if (require.main === module) B.main().catch((e) => { console.error(e); process.exit(1); });
