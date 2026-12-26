// The New Year's 2027 pack: its frames, each with its plates, and its effects.
'use strict';
const DESIGNS = ['clock', 'seams', 'glass', 'lanterns', 'marquee', 'fireworks'].map((n) => require('./' + n + '.js'));
module.exports = { DESIGNS, EFFECTS: require('./effects.js') };
