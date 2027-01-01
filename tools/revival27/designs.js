// The pack "New Year Revival": ten stream frames after the church's flyer for the revival of January 3-6, 2027: its tiles, bows, cloth,
// gold and lettering. Told like the designs of tools/quiet27; what they share is in rev.js. d.js, e.js and f.js hold them, in the order they are shown in here
'use strict';
const K = require('../newyear20/kit.js'), ALL = ['d', 'e', 'f'].flatMap((n) => require('./' + n + '.js').list);
// the verse each shows until a live one comes (a part of it, word for word as the King James Version has it)
const VERSE = {
  tiles: ['Psalm 85:6', 'Wilt thou not revive us again: that thy people may rejoice in thee?'],
  goldbar: ['Ephesians 5:14', 'Awake thou that sleepest, and arise from the dead, and Christ shall give thee light.'],
  bows: ['Acts 3:19', 'the times of refreshing shall come from the presence of the Lord'],
  embers: ['Habakkuk 3:2', 'O LORD, revive thy work in the midst of the years'],
  painted: ['Joel 2:28', 'I will pour out my spirit upon all flesh'],
  denim: ['Isaiah 61:3', 'the garment of praise for the spirit of heaviness'],
  dawn: ['Romans 13:12', 'The night is far spent, the day is at hand'],
  pane: ['Isaiah 54:12', 'I will make thy windows of agates, and thy gates of carbuncles'],
  layers: ['2 Chronicles 7:14', 'If my people, which are called by my name, shall humble themselves, and pray'],
  lamps: ['Hosea 6:2', 'After two days will he revive us: in the third day he will raise us up, and we shall live in his sight.'] };
const LIST = Object.keys(VERSE).map((id) => { const d = ALL.find((q) => q.id === id); if (!d) throw new Error('no design ' + id); return { ...d, verse: VERSE[id] }; });
module.exports = { LIST, LEVELS: ['Revival'], key: (d) => d.id, stillOf: (d) => d.still == null ? K.STILL : d.still, fonts: [...new Set(LIST.flatMap((d) => [d.font, ...(d.also || [])]))] };
