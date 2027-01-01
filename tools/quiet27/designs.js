// The pack "2027 Stream, Quiet": twenty frames, thin, soft and gently of the church. The camera is what one looks at.
// Told like the designs of tools/slim27; what they share is in grace.js
'use strict';
const K = require('../newyear20/kit.js'), LIST = [...require('./one.js').list, ...require('./two.js').list];
module.exports = { LIST, LEVELS: ['Simple', 'Warm', 'Fresh'], key: (d) => d.id, stillOf: (d) => d.still == null ? K.STILL : d.still, fonts: [...new Set(LIST.flatMap((d) => [d.font, ...(d.also || [])]))] };
