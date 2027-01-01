// The pack "2027 Stream, Slim": ten frames that stay at the edge, for a stream where the camera is what one looks at.
// Told like the designs of tools/stream27; what they share is in slim.js
'use strict';
const K = require('../newyear20/kit.js'), LIST = [...require('./one.js').list, ...require('./two.js').list];
module.exports = { LIST, LEVELS: ['Bold', 'Elegant', 'Colorful'], key: (d) => d.id, stillOf: (d) => d.still == null ? K.STILL : d.still, fonts: [...new Set(LIST.flatMap((d) => [d.font, ...(d.also || [])]))] };
