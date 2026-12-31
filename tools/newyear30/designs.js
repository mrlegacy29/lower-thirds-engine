// The thirty, in the order the bin shows them
'use strict';
const K = require('../newyear20/kit.js'), has = (f) => { try { return require(f).list; } catch (e) { if (e.code === 'MODULE_NOT_FOUND') return []; throw e; } }, LIST = [...has('./simple.js'), ...has('./moderate.js'), ...has('./advanced.js')];
module.exports = { LIST, LEVELS: ['Simple', 'Moderate', 'Advanced'], key: (d) => d.id, stillOf: (d) => d.still == null ? K.STILL : d.still, fonts: [...new Set(LIST.flatMap((d) => [d.font, ...(d.also || [])]))] };
