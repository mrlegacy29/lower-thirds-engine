// The pack "2027 Stream, Stone": ten frames cut from marble, gemstone and rock, for the church's stream all through 2027.
// Told like the designs of tools/stream27; what the stone itself is made of is in stone.js
'use strict';
const K = require('../newyear20/kit.js'), LIST = [...require('./one.js').list, ...require('./two.js').list];
module.exports = { LIST, LEVELS: ['Marble', 'Gemstone', 'Rock'], key: (d) => d.id, stillOf: (d) => d.still == null ? K.STILL : d.still, fonts: [...new Set(LIST.flatMap((d) => [d.font, ...(d.also || [])]))] };
