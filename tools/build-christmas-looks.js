// Builds the Christmas look pack in looks/christmas/.
//
//   node tools/build-christmas-looks.js
//
// Each output file is an ordinary "look" export (the same envelope the console's
// Graphics -> Export look writes), so the operator brings it in with Graphics -> Import
// and nothing in lt.html has to know these exist. The files only carry the fields that
// differ from the factory defaults: parseGfx() rebuilds every element from a fresh
// createElement() and deep-merges these values on top, so anything left out falls back
// to a known-good default. test/christmas_looks_test.js pins that every file imports
// clean and renders.
//
// Two palettes share one layout so a church can switch between them without moving a
// single box:
//   Evergreen & Gold  - deep pine panels, warm gold rules, cream type. Sunday services.
//   Candlelight       - midnight navy panels, the same gold, ivory type. Christmas Eve.
//
// Every look also has a Refined twin (<name>-refined.json, "... (Refined)"), the quieter
// tone of the pack: panels a shade deeper than classic in the frame's own colour, a slim
// gold rule down the leading edge instead of a gold outline (the shadow stays), lighter type
// and small letter-spaced labels. Its colours are frame.html's REFINED_STYLES,
// and the framed ones carry the refined scripture plate (plates/<style>-refined.svg), so
// they sit in frame.html?tone=refined the way the classic looks sit in the classic frame.
//
// Text only: the two palettes also come without panels (<palette>-text.json and
// <palette>-framed-text.json, "... (Text only)"): the words on the camera with only a soft
// shadow behind them - a feathered pool of the palette's darkest colour, the layer's media,
// so its Media opacity sets how much (0 for none). Framed, they keep to the frame's lanes.
//
// Every look carries a Song lyric layer: a Text layer fed by ProPresenter's live slide (there
// is no song type - a song is words on a slide), centred along the foot of the screen, on
// the frame's plate in the framed looks. It ships off: turn it on for the carols, or set its
// Shows on to your songs' group or label, so it never repeats a verse or an announcement.
//
// Type is Georgia throughout: it ships with Windows and macOS, so OBS renders it with no
// web-font download, and it reads as traditional without looking costume-y. The Brand
// theme dropdown lists exactly "Georgia,'Times New Roman',serif", so the theme panel
// shows the right face after import.
'use strict';
const fs = require('fs');
const path = require('path');

const SERIF = "Georgia,'Times New Roman',serif";
// LOOKS_OUT lets test/christmas_looks_test.js rebuild into a temp dir and diff against the
// committed files, so a hand-edit to the JSON that the generator does not know about fails.
const OUT = process.env.LOOKS_OUT || path.join(__dirname, '..', 'looks', 'christmas');

// The frame's geometry comes straight from overlays/christmas/frame.html (its GEOM block),
// so the scripture plate can never drift from the border it docks onto.
const FRAME_HTML = fs.readFileSync(path.join(__dirname, '..', 'overlays', 'christmas', 'frame.html'), 'utf8');
const GEOM = Function('return ' + FRAME_HTML.match(/const GEOM = (\{[\s\S]*?\n\});/)[1])();
// The plate pictures, drawn by frame.html itself (tools/render-christmas-plates.js).
const PLATES = path.join(__dirname, '..', 'looks', 'christmas', 'plates');
// The refined tone's colours, from frame.html's REFINED_STYLES block.
const REFINED = Function('return ' + FRAME_HTML.match(/const REFINED_STYLES = (\{[\s\S]*?\n\});/)[1])();
// The classic frames' plate colours, from frame.html's STYLES block (panel, panelTop, outline).
const CLASSIC_STYLES = Function('return ' + FRAME_HTML.match(/const STYLES = (\{[\s\S]*?\n\});/)[1])();
// a blend of two #rrggbb colours, u of the way from a to b (frame.html's mix())
const mix = (a, b, u) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.substr(i, 2), 16) +
  (parseInt(b.substr(i, 2), 16) - parseInt(a.substr(i, 2), 16)) * u).toString(16).padStart(2, '0')).join('');
function plateArt(style) {
  const file = path.join(PLATES, style + '.svg');
  if (!fs.existsSync(file)) throw new Error('missing ' + file + ' - run node tools/render-christmas-plates.js first');
  return 'data:image/svg+xml;base64,' + fs.readFileSync(file).toString('base64');
}

// The text-only looks' shadow: a feathered pool of the palette's darkest colour behind the
// words, deepest where the text starts (left, centre or right) and gone at the edges.
function softShadow(color, align) {
  // No SVG filter: a blur stretched over a wide box (preserveAspectRatio none) leaves hard seams in
  // Chromium. A rect whose fill fades top and bottom, masked by a fade along its length, is soft
  // in both directions at any size. The fade along it follows the text: even when centred,
  // strongest under the start of the line when it is left or right aligned.
  const v = [[0, 0], [0.16, 0.24], [0.34, 0.52], [0.66, 0.52], [0.84, 0.24], [1, 0]];
  const h = align === 'center' ? [[0, 0], [0.1, 0.45], [0.24, 1], [0.76, 1], [0.9, 0.45], [1, 0]]
    : align === 'right' ? [[0, 0], [0.18, 0.45], [0.42, 0.85], [0.88, 1], [0.95, 0.75], [1, 0]]
    : [[0, 0], [0.05, 0.75], [0.12, 1], [0.58, 0.85], [0.82, 0.45], [1, 0]];
  const stops = (list, col) => list.map(([o, a]) => `<stop offset="${o}" stop-color="${col}" stop-opacity="${a}"/>`).join('');
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="200" viewBox="0 0 200 100" preserveAspectRatio="none"><defs>' +
    '<linearGradient id="v" x1="0" y1="0" x2="0" y2="1">' + stops(v, color) + '</linearGradient>' +
    '<linearGradient id="h">' + stops(h, '#fff') + '</linearGradient>' +
    '<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="100"><rect width="200" height="100" fill="url(#h)"/></mask>' +
    '</defs><rect width="200" height="100" fill="url(#v)" mask="url(#m)"/></svg>';
  return 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
}

const PALETTES = {
  'evergreen-gold': {
    name: 'Christmas - Evergreen & Gold',
    frameStyle: 'evergreen',
    panel: '#0d261e', panel2: '#16392d', gold: '#d4b26a', ink: '#fbf6ea', muted: '#e6dcc3',
  },
  'candlelight': {
    name: 'Christmas - Candlelight (Christmas Eve)',
    frameStyle: 'candlelight',
    panel: '#0b1430', panel2: '#17244a', gold: '#e0bd73', ink: '#fdf8ee', muted: '#e9e1cf',
  },
};

// The decorated frames (overlays/christmas/frame.html?style=...). Each gets one framed
// look, whose scripture plate is that frame's own plate render (looks/christmas/plates/,
// made by tools/render-christmas-plates.js), so it locks into the border like a puzzle
// piece. panel and plate MUST match that style's STYLES entry in frame.html - the test
// suite compares them.
const FRAME_STYLES = {
  santa: {
    name: 'Christmas - Frame - Santa Suit',
    panel: '#860c18', panelTop: '#a8131f', panel2: '#a5121e', gold: '#f2cf74', ink: '#fffaf0', muted: '#f6e9da',
    plate: { color: '#fbf7f0', width: 6 },
  },
  tinsel: {
    name: 'Christmas - Frame - Gold Tinsel',
    panel: '#5e0912', panelTop: '#801020', panel2: '#86101c', gold: '#f0cb6a', ink: '#fffaf0', muted: '#f3e3c8',
    plate: { color: '#e6bd5c', width: 3 },
  },
  candycane: {
    name: 'Christmas - Frame - Candy Cane',
    panel: '#8f0e1b', panelTop: '#b3141f', panel2: '#b3141f', gold: '#ffe08a', ink: '#ffffff', muted: '#fbe9e9',
    plate: { color: '#ffffff', width: 6 },
  },
  lights: {
    name: 'Christmas - Frame - Tree Lights',
    panel: '#0c2619', panelTop: '#15402b', panel2: '#17402e', gold: '#e6bd5c', ink: '#fffaf0', muted: '#e6dcc3',
    plate: { color: '#e6bd5c', width: 2 },
  },
  ornaments: {
    name: 'Christmas - Frame - Ornaments (Crimson)',
    panel: '#6e0a14', panelTop: '#931220', panel2: '#951220', gold: '#f0cb6a', ink: '#fffaf0', muted: '#f3e3c8',
    plate: { color: '#e6bd5c', width: 3 },
  },
  // The ornaments colourways: one drawing (frame.html's ORN palettes), five more colours.
  'ornaments-emerald': {
    name: 'Christmas - Frame - Ornaments (Emerald)',
    panel: '#0a3020', panelTop: '#14553a', panel2: '#17593c', gold: '#f0cb6a', ink: '#fffaf0', muted: '#e9f0dc',
    plate: { color: '#e6bd5c', width: 3 },
  },
  'ornaments-midnight': {
    name: 'Christmas - Frame - Ornaments (Midnight Silver)',
    panel: '#0a1430', panelTop: '#1a2c62', panel2: '#1f3270', gold: '#dfe7f3', ink: '#ffffff', muted: '#dfe6f0',
    plate: { color: '#d3dbe8', width: 3 },
  },
  'ornaments-royal': {
    name: 'Christmas - Frame - Ornaments (Royal Purple)',
    panel: '#2a0e42', panelTop: '#4b216e', panel2: '#512577', gold: '#f0cb6a', ink: '#fffaf0', muted: '#efe2f5',
    plate: { color: '#e6bd5c', width: 3 },
  },
  'ornaments-onyx': {
    name: 'Christmas - Frame - Ornaments (Onyx & Gold)',
    panel: '#0a0a0c', panelTop: '#25252a', panel2: '#26262b', gold: '#f0cb6a', ink: '#fffaf0', muted: '#eee6d6',
    plate: { color: '#e6bd5c', width: 3 },
  },
  // The one light plate: dark ink, a deeper gold for the reference line.
  'ornaments-snow': {
    name: 'Christmas - Frame - Ornaments (Snow)',
    panel: '#ece3d4', panelTop: '#fffdf8', panel2: '#f8f3ea', gold: '#9a6f1c', ink: '#2b1810', muted: '#5a4434',
    plate: { color: '#cfa244', width: 3 },
  },
};

// The refined twin of a palette: the same layout in the refined tone's colours. glass is the
// panel, shading towards the frame's band; the ink is warm white (dark brown on the one light
// colourway, Snow).
function refinedOf(p) {
  const r = REFINED[p.frameStyle];
  if (!r) throw new Error('frame.html REFINED_STYLES has no ' + p.frameStyle);
  return Object.assign({}, p, {
    refined: true,
    // "Frame - Ornaments (Crimson, Refined)", "Frame - Santa Suit (Refined)"
    name: /\)$/.test(p.name) ? p.name.replace(/\)$/, ', Refined)') : p.name + ' (Refined)',
    panel: r.glass, panel2: r.light ? mix(r.glass, '#e6dac4', 0.35) : mix(r.band, '#ffffff', 0.05),
    gold: r.accent, ink: r.light ? '#2a211b' : '#f8f3ea', muted: r.light ? '#6b5a47' : '#dccfb4',
    light: !!r.light,
  });
}

function look(p, framed) {
  const R = !!p.refined;
  // One panel treatment for every plated element: a soft two-tone gradient, a hairline
  // gold border and a gold rule down the leading edge. Small radius - it is a broadcast
  // plate, not an app card.
  // Refined: the frame's colour a shade deeper, a 3px gold rule down the leading edge and a
  // soft shadow - no outline - and a little more room inside.
  const T = !!p.textOnly;
  const plate = (over) => T ? textOnly(over) : Object.assign(R ? {
    style: 'solid', useGrad: true, fill1: '@panel', fill2: p.panel2, gradAngle: 100,
    opacity: 0.92, radius: 4, padX: 52, padY: 30, shadow: true, blur: 0,
    border: false, accent: true, accentColor: '@accent', accentW: 3, accentSide: 'left',
    align: 'left', valign: 'center',
  } : {
    style: 'solid', useGrad: true, fill1: '@panel', fill2: p.panel2, gradAngle: 100,
    opacity: 0.94, radius: 4, padX: 48, padY: 28, shadow: true, blur: 0,
    border: true, borderColor: p.gold, borderW: 1,
    accent: true, accentColor: '@accent', accentW: 5, accentSide: 'left',
    align: 'left', valign: 'center',
  }, over || {});
  // Text only: no panel, border or rule - the words, and the soft shadow behind them.
  function textOnly(over) {
    const b = Object.assign({
      style: 'minimal', useGrad: false, fill1: '@panel', fill2: '@panel', gradAngle: 100,
      opacity: 0, radius: 0, padX: R ? 52 : 48, padY: R ? 30 : 28, shadow: false, blur: 0,
      border: false, accent: false, accentColor: '@accent', accentW: 0, accentSide: 'left',
      align: 'left', valign: 'center',
    }, over || {}, { accent: false, border: false, shadow: false, opacity: 0, style: 'minimal' });
    return Object.assign(b, { mediaSrc: softShadow(p.panel, b.align), mediaType: 'image', mediaFit: 'stretch', mediaOpacity: 1 });
  }
  // Slow, quiet moves. Nothing bounces in a candlelight service.
  const anim = (over) => Object.assign({
    in: 'slide-up', out: 'fade', durIn: 700, durOut: 500,
    easing: 'cubic-bezier(.22,.61,.36,1)', dist: 40, delay: 0,
  }, over || {});
  const label = (over) => Object.assign({ font: '@display', color: '@accent', upper: true, letter: 4, weight: '400' }, over);
  // Refined labels: small, widely spaced, in the muted ink (the verse reference stays champagne).
  const small = (over) => Object.assign({ font: '@display', color: '@muted', upper: true, letter: 5, weight: '400', italic: false }, over);

  const elements = [
    {
      id: 'xScripture', type: 'scripture', name: 'Scripture',
      layout: { x: 120, y: 700, w: 1160, h: 300 },
      source: { kind: 'live', requireRef: true },
      content: { ref: 'Luke 2:10-11', translation: 'KJV',
        body: 'Fear not: for, behold, I bring you good tidings of great joy, which shall be to all people. For unto you is born this day in the city of David a Saviour, which is Christ the Lord.' },
      style: {
        ref: label({ size: 28 }),
        body: { font: '@body', size: 42, weight: '400', color: '@ink', lh: 1.28, maxLines: 3 },
      },
      showTr: true,
      box: plate(), anim: anim(),
    },
    {
      // The carols. A song is a Text layer fed by ProPresenter's live slide, centred along
      // the foot of the screen. Ships OFF: on for the carols (or Shows on your songs' group
      // or label), so it never repeats a verse or an announcement.
      id: 'xSong', type: 'text', name: 'Song lyric',
      layout: { x: 260, y: 830, w: 1400, h: 170 },
      source: { kind: 'live' },
      content: { text: 'Silent night, holy night\nAll is calm, all is bright' },
      style: { text: { font: '@display', size: 46, weight: '400', color: '@ink', lh: 1.22, maxLines: 2 } },
      fit: { on: true, min: 60 },     // a long verse of a carol shrinks to stay inside the plate
      box: plate({ align: 'center', accentSide: 'both' }), anim: anim({ in: 'fade' }),
      visible: false,
    },
    {
      id: 'xHistory', type: 'history', name: 'Scripture reference list',
      // Stacked so the layers that ship on never land on each other: the verse plate along
      // the bottom, the name bar on top of it, this list above that, the message title at
      // the top. The name bar used to sit INSIDE the verse plate's box (830 in 700-1000), so
      // with a verse up "Pastor Name" was painted over the scripture.
      layout: { x: 120, y: 246, w: 620, h: 262 },
      source: { kind: 'history' },
      content: { heading: 'Tonight’s Readings', max: 5, order: 'new' },
      style: {
        heading: label({ size: 22 }),
        item: { font: '@display', size: 28, weight: '400', color: '@ink', letter: 1 },
      },
      chipBg: p.panel + 'e6', accentColor: p.gold,
      histAnim: 'fade', histDur: 500,
    },
    {
      id: 'xName', type: 'name', name: 'Name / title',
      layout: { x: 120, y: 524, w: 860, h: 160 },
      source: { kind: 'manual' },
      content: { name: 'Pastor Name', title: 'Lead Pastor' },
      style: {
        name: { font: '@display', size: 54, weight: '400', color: '@ink' },
        title: label({ font: '@body', size: 24, italic: false }),
      },
      box: plate(), anim: anim(),
    },
    {
      id: 'xSermon', type: 'sermonTitle', name: 'Message title',
      layout: { x: 120, y: 80, w: 1040, h: 150 },
      source: { kind: 'manual' },
      content: { title: 'Joy to the World', sub: 'A Christmas message' },
      style: {
        title: { font: '@display', size: 56, weight: '400', color: '@ink' },
        sub: { font: '@body', size: 26, weight: '400', color: '@accent', italic: true },
      },
      box: plate(), anim: anim({ in: 'slide-down', dist: 30 }),
    },
    {
      // The pre-service countdown. Stays up through ProPresenter clears (clearImmune) so the
      // walk-in loop with no slide on screen does not take it down. Turn it off when the
      // service starts.
      id: 'xCountdown', type: 'clock', name: 'Service countdown',
      layout: { x: 1420, y: 820, w: 380, h: 170 },
      source: { kind: 'manual' },
      content: { mode: 'countdown', label: 'Service begins in', target: '18:00', fmt: 'h:mm',
                 hideAtZero: true, zeroText: '' },
      style: {
        label: label({ font: '@body', size: 20, letter: 3 }),
        time: { font: '@display', size: 72, weight: '400', color: '@ink' },
      },
      box: plate({ align: 'center', accent: false, padX: 30, padY: 22 }),
      anim: anim({ in: 'fade' }),
      clearImmune: true, visible: false,
    },
    {
      // Corner greeting, top right. Ships hidden: turn it on from the Logo / Slogan row.
      id: 'xGreeting', type: 'logo', name: 'Christmas greeting',
      layout: { x: 1380, y: 70, w: 420, h: 140 },
      source: { kind: 'manual' },
      content: { title: 'Merry Christmas', sub: 'from Victory World Outreach' },
      style: {
        title: { font: '@display', size: 42, weight: '400', color: '@ink' },
        sub: { font: '@body', size: 22, weight: '400', color: '@accent', italic: true },
      },
      // Plated like everything else, so it stays legible over a bright stage wash. The
      // gold rule sits on the RIGHT edge, the side it hangs from.
      box: plate({ align: 'right', accentSide: 'right', padX: 36, padY: 20, mediaFit: 'contain' }),
      anim: anim({ in: 'fade', out: 'fade', durIn: 1200, durOut: 900 }),
      vis: 'always', layer: 10, visible: false,
    },
    {
      // Online giving / connect card. Change the link in the inspector.
      id: 'xQr', type: 'qr', name: 'Give / connect QR',
      layout: { x: 1540, y: 600, w: 280, h: 360 },
      source: { kind: 'manual' },
      content: { text: 'https://', label: 'Christmas Offering', fg: '#0d1a14', bg: p.ink, quiet: 4, plate: true },
      style: { label: label({ font: '@body', size: 20, letter: 2, color: '@ink' }) },
      anim: anim({ in: 'fade' }),
      visible: false,
    },
  ];

  if (R) {
    // Refined type: lighter and a size down, the labels small and widely spaced in the muted
    // ink. Same boxes as the classic look, so switching tone moves nothing.
    const by = (t) => elements.find(e => e.type === t);
    const face = (font, size, color, over) => Object.assign({ font, size, weight: '400', color }, over || {});
    by('scripture').style = { ref: label({ size: 20, letter: 5 }), body: face('@body', 38, '@ink', { lh: 1.34, maxLines: 3 }) };
    by('history').style = { heading: small({ size: 18 }), item: face('@display', 26, '@ink', { letter: 0.5 }) };
    by('history').chipBg = p.panel + 'cc';
    by('name').style = { name: face('@display', 50, '@ink', { letter: 0.5 }), title: small({ font: '@body', size: 18 }) };
    by('sermonTitle').style = { title: face('@display', 50, '@ink', { letter: 0.5 }), sub: face('@body', 22, '@muted', { italic: true }) };
    by('clock').style = { label: small({ font: '@body', size: 15 }), time: face('@display', 62, '@ink') };
    by('text').style = { text: face('@display', 42, '@ink', { letter: 0.3, lh: 1.26, maxLines: 2 }) };
    by('logo').style = { title: face('@display', 36, '@ink', { letter: 0.5 }), sub: face('@body', 18, '@muted', { italic: true }) };
    // A plain black-on-ivory code, readable on every colourway.
    Object.assign(by('qr').content, { fg: '#141414', bg: '#f7f3ea' });
    by('qr').style = { label: small({ font: '@body', size: 18, letter: 3, color: '@ink' }) };
  }

  if (framed) {
    // FRAMED: the scripture becomes a piece of the frame. Its picture is the plate that
    // overlays/christmas/frame.html draws (mode=plate): the panel, with the border's own trim
    // running up its sides and across its top and curving down into the bottom border - so
    // when it rises it locks onto the frame like a puzzle piece. The element's box is that
    // picture's exact rectangle (the plate plus the margin its trim overhangs), transparent
    // everywhere else; no fill, border, shadow or accent of its own. The text is padded in
    // past the trim. Its bottom edge is the bottom of the screen, where the art meets the
    // border.
    const P = GEOM.plate;
    const scr = elements.find(e => e.type === 'scripture');
    const box = { x: P.x - P.margin, y: P.top - P.margin, w: P.w + 2 * P.margin, h: 1080 - (P.top - P.margin) };
    const h = box.h;
    scr.layout = box;
    if (T) {
      // Text only: the verse keeps the plate's lane at the foot of the frame, with no plate -
      // just the words, centred, clear of the bottom band, easing up into place.
      scr.box = plate({ align: 'center', valign: 'bottom', padX: P.margin + 76, padY: 48 });
    } else {
      scr.box = plate({ useGrad: false, fill1: '@panel', fill2: '@panel', gradAngle: 180, opacity: 1, radius: 0, shadow: false,
                        border: false, accent: false, align: 'center', valign: 'bottom', padX: P.margin + 76, padY: 48,
                        mediaSrc: plateArt(p.frameStyle + (R ? '-refined' : '')), mediaType: 'image', mediaFit: 'stretch' });
      // Fly at 90 degrees = starts straight BELOW its resting place, off the bottom of the
      // screen, and leaves the same way.
      scr.anim = anim({ in: 'fly', out: 'fly', angle: 90, dist: h + 20, durIn: 750, durOut: 550,
                        easing: 'cubic-bezier(.2,.7,.2,1)' });
    }
    // The song takes the plate's place: the same lane, in the plate's own colours and outline
    // (its picture stays the verse's alone, so a look doesn't carry the art twice), rising out
    // of the bottom border the way a verse does. Text only: the same lane, no panel. It ships
    // off, so it never shares the lane with a verse unless the operator puts it there.
    const song = elements.find(e => e.type === 'text');
    song.style.text = Object.assign({}, song.style.text, { size: R ? 34 : 36, lh: 1.24, maxLines: 2 });
    if (T) {
      song.layout = Object.assign({}, box);
      song.box = Object.assign({}, scr.box);
      song.anim = Object.assign({}, scr.anim);
    } else {
      // Its foot runs past the bottom of the screen, so only the plate's top corners show.
      const sl = { x: P.x, y: P.top, w: P.w, h: 1080 - P.top + 24 };
      const C = CLASSIC_STYLES[p.frameStyle], RS = REFINED[p.frameStyle];
      song.layout = sl;
      song.box = plate(R ? {
        useGrad: true, fill1: mix(RS.glass, RS.light ? '#ffffff' : RS.band, 0.25), fill2: RS.glass, gradAngle: 180, opacity: 1,
        radius: P.radius, shadow: false, border: true, borderColor: RS.edge || RS.accent, borderW: 2, accent: false,
        align: 'center', valign: 'bottom', padX: 90, padY: 24 + GEOM.band + 12,
      } : {
        useGrad: true, fill1: C.panelTop || C.panel, fill2: C.panel, gradAngle: 180, opacity: 1,
        radius: P.radius, shadow: false, border: true, borderColor: C.plate.color, borderW: Math.max(2, C.plate.width), accent: false,
        align: 'center', valign: 'bottom', padX: 90, padY: 24 + GEOM.band + 12,
      });
      song.anim = anim({ in: 'fly', out: 'fly', angle: 90, dist: sl.h + 20, durIn: 750, durOut: 550,
                         easing: 'cubic-bezier(.2,.7,.2,1)' });
    }
    // The plate is a low strip along the bottom of the screen, so the camera shot still reads
    // with a verse up. The verse sits at its foot (valign bottom): padY 48 leaves 18px
    // between the last line and the border's 30px band. Three lines at 32px plus the
    // reference fit under the plate's top trim; a longer passage goes on two slides.
    Object.assign(scr.style.ref, { size: R ? 20 : 22 });
    Object.assign(scr.style.body, { size: 32, lh: 1.2, maxLines: 3 });
    // Keep the extras clear of the plate: everything that shares its lane ends above it.
    const lane = box.y - 16;
    const above = (type, l) => Object.assign(elements.find(e => e.type === type).layout, l, { y: lane - l.h });
    above('clock', { x: 1420, h: 170 });
    above('qr', { x: 1540, h: 360 });
    above('name', { x: 90, w: 760, h: 150 });
    // The reference list stacks ABOVE the name bar, not behind it. Both live in the left of
    // the lane, and with the list ending on the lane too, two or more readings ran down under
    // "Pastor Name" (seen in v1.14.0's output: Isaiah 9:6 and John 3:16 hidden behind it).
    // 300px holds the heading and the five readings it keeps.
    { const nm = elements.find(e => e.type === 'name').layout;
      Object.assign(elements.find(e => e.type === 'history').layout, { x: 120, h: 300, y: nm.y - 16 - 300 }); }
    // And clear of the frame's medallion badge, which can sit in either top corner
    // (frame.html &logo=topleft / topright) and reaches about 190px in from the side: the
    // message title starts past it on the left, the greeting ends short of it on the right.
    Object.assign(elements.find(e => e.type === 'sermonTitle').layout, { x: 220 });
    Object.assign(elements.find(e => e.type === 'logo').layout, { x: 1700 - 420 });
  }

  return {
    format: 'lower-thirds-engine', version: 1, kind: 'look',
    name: framed && !p.plate ? p.name.replace(/^Christmas - /, 'Christmas - Framed - ') : p.name,
    config: {
      out: { bg: 'transparent', safe: false },
      theme: { accent: p.gold, ink: p.ink, muted: p.muted, panel: p.panel, display: SERIF, body: SERIF },
      rules: [],
      data: { sources: [] },
      elements,
    },
  };
}

fs.mkdirSync(OUT, { recursive: true });
// Each look in both tones: <name>.json (classic) and <name>-refined.json.
const write = (name, p, framed) => {
  for (const [suffix, q] of [['', p], ['-refined', refinedOf(p)]]) {
    const dest = path.join(OUT, name + suffix + '.json');
    fs.writeFileSync(dest, JSON.stringify(look(q, framed), null, 2) + '\n');
    console.log('wrote', path.relative(process.cwd(), dest));
  }
};
for (const [file, p] of Object.entries(PALETTES)) {
  for (const framed of [false, true]) write(file + (framed ? '-framed' : ''), p, framed);
  // ...and text only: "Christmas - Evergreen & Gold (Text only)", plain and framed.
  const t = Object.assign({}, p, { textOnly: true, name: p.name.replace(/( \(.*\))?$/, (m) => m ? m.replace(/\)$/, ', Text only)') : ' (Text only)') });
  for (const framed of [false, true]) write(file + (framed ? '-framed' : '') + '-text', t, framed);
}
for (const [style, p] of Object.entries(FRAME_STYLES)) write('frame-' + style, Object.assign({ frameStyle: style }, p), true);
