// The twenty, in the order the bin shows them
'use strict';
const K = require('./kit.js'), LIST = [...require('./designs-a.js').list, ...require('./designs-b.js').list];
module.exports = { LIST, LEVELS: ['Elegant', 'Meaningful', 'Modern', 'Festive'], key: (d) => d.id, stillOf: (d) => d.still == null ? K.STILL : d.still, fonts: [...new Set(LIST.map((d) => d.font))] };
