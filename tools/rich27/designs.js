// The pack "2027 Stream, Mix": thirty frames of every kind, a notch richer than the quiet ones, that leave the camera open.
// Told like the designs of tools/slim27; what they share is in tools/quiet27/grace.js. A file for each five (a.js to f.js), in the order they are shown in here
'use strict';
const K = require('../newyear20/kit.js'), ALL = ['a', 'b', 'c', 'd', 'e', 'f'].flatMap((n) => require('./' + n + '.js').list);
const ORDER = 'strings ribbons mosaic aspen knot golden wood palms circuit weave contour blossom crown truss rain mesa race paper lantern deep kaleido puzzle armor meadow song dunes clay crystal signal incense'.split(' ');
const LIST = ORDER.map((id) => { const d = ALL.find((q) => q.id === id); if (!d) throw new Error('no design ' + id); return d; });
module.exports = { LIST, LEVELS: ['Modern', 'Crafted', 'Creation'], key: (d) => d.id, stillOf: (d) => d.still == null ? K.STILL : d.still, fonts: [...new Set(LIST.flatMap((d) => [d.font, ...(d.also || [])]))] };
