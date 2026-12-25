// Builds the New Year's Eve look pack in looks/newyear/.
//
//   node tools/build-newyear-looks.js
//
// Each output file is an ordinary "look" export (the same envelope the console's
// Graphics -> Export look writes), so the operator brings it in with Graphics -> Import, or
// from the console's Ready-made packs panel, and nothing in lt.html has to know these exist.
// The files only carry the fields that differ from the factory defaults: parseGfx()
// rebuilds every element from a fresh createElement() and deep-merges these values on top.
// test/newyear_test.js pins that every file imports clean and renders, and that this script
// rebuilds exactly the committed files.
//
// Three colourways, the frame's own (overlays/newyear/frame.html STYLES):
//   Midnight & Gold       navy panels, warm gold
//   Black & Champagne     onyx panels, pale champagne gold
//   Silver & Royal Blue   royal-blue panels, silver
// and for each, five looks on one layout, so a church can switch between them without
// moving a box:
//   <c>.json                   plated lower thirds: a panel behind every line
//   <c>-text.json              text only: no panels, just a soft dark feather behind the words
//                              and a fine metal rule, for a clean shot
//   <c>-framed.json            for frame.html?style=<c>: the scripture (and song) rise on the
//                              frame's own plate, everything else clear of it
//   <c>-backdrop.json          the plated look over a full-screen night sky (sky.js) - the
//                              lower thirds with a moving-looking background of their own
//   <c>-backdrop-text.json     the text-only look over that sky
// Every look also has a Refined twin (<name>-refined.json, "... (Refined)"): the quieter
// tone - frame.html's REFINED_STYLES colours, a slim metal rule down the leading edge and no
// outline, lighter type and small letter-spaced labels.
//
// The layers in every look: Scripture (live, needs a reference), Song lyrics (live text,
// centred low - a rule hides it whenever the live slide has a scripture reference, so the
// two never share the screen), Quote (a manual quote and its author, in the scripture's
// place, off), Name / title, Message title, the reference list, the Midnight countdown (a
// clock to 24:00 that reads "Happy New Year!" at zero, rides ProPresenter clears, off), the
// Happy New Year greeting (off) and a QR card (off). Layers that ship on never overlap.
//
// Type is Georgia throughout (it ships with Windows and macOS, so OBS renders it with no
// web-font download); the countdown's figures are Helvetica / Arial.
'use strict';
const fs = require('fs');
const path = require('path');

const SERIF = "Georgia,'Times New Roman',serif";
const SANS = "'Helvetica Neue',Arial,sans-serif";
// LOOKS_OUT lets test/newyear_test.js rebuild into a temp dir and diff against the
// committed files, so a hand-edit to the JSON that the generator does not know about fails.
const OUT = process.env.LOOKS_OUT || path.join(__dirname, '..', 'looks', 'newyear');

// The frame's geometry and colours come straight from overlays/newyear/frame.html (its GEOM,
// STYLES and REFINED_STYLES blocks), so the scripture plate can never drift from the border.
const FRAME_HTML = fs.readFileSync(path.join(__dirname, '..', 'overlays', 'newyear', 'frame.html'), 'utf8');
const block = (name) => Function('return ' + FRAME_HTML.match(new RegExp('const ' + name + ' = (\\{[\\s\\S]*?\\n\\});'))[1])();
const GEOM = block('GEOM'), STYLES = block('STYLES'), REFINED = block('REFINED_STYLES');
// The night sky, drawn by the very code backdrop.html runs (overlays/newyear/sky.js).
const NYSky = require('../overlays/newyear/sky.js');
// The plate pictures, drawn by frame.html itself (tools/render-newyear-plates.js).
const PLATES = path.join(__dirname, '..', 'looks', 'newyear', 'plates');

const mix = (a, b, u) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.substr(i, 2), 16) +
  (parseInt(b.substr(i, 2), 16) - parseInt(a.substr(i, 2), 16)) * u).toString(16).padStart(2, '0')).join('');
const uri = (svg) => 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
function plateArt(name) {
  const file = path.join(PLATES, name + '.svg');
  if (!fs.existsSync(file)) throw new Error('missing ' + file + ' - run node tools/render-newyear-plates.js first');
  return 'data:image/svg+xml;base64,' + fs.readFileSync(file).toString('base64');
}

// panel / gold MUST be the frame's STYLES panel and plate colour (the test compares them).
const PALETTES = {
  midnight: { name: 'Midnight & Gold', panel: STYLES.midnight.panel, panel2: STYLES.midnight.panelTop,
    gold: STYLES.midnight.plate.color, ink: '#fbf6ea', muted: '#e3dccb', deep: '#030716' },
  champagne: { name: 'Black & Champagne', panel: STYLES.champagne.panel, panel2: STYLES.champagne.panelTop,
    gold: STYLES.champagne.plate.color, ink: '#f8f5ee', muted: '#dcd6ca', deep: '#030304' },
  royal: { name: 'Silver & Royal Blue', panel: STYLES.royal.panel, panel2: STYLES.royal.panelTop,
    gold: STYLES.royal.plate.color, ink: '#ffffff', muted: '#dfe6f3', deep: '#040f3a' },
};
function refinedOf(p, style) {
  const r = REFINED[style];
  if (!r) throw new Error('frame.html REFINED_STYLES has no ' + style);
  return Object.assign({}, p, { refined: true, panel: r.glass, panel2: mix(r.band, '#ffffff', 0.05), gold: r.accent,
    ink: style === 'royal' ? '#ffffff' : '#f8f3ea', muted: style === 'royal' ? '#d6deec' : '#dcd3c0' });
}

// TEXT ONLY: no panel, so the words carry their own shade - a soft feather of the
// colourway's deepest colour behind them, densest where the words are and fading out to
// nothing at the edges, and a fine metal rule. Drawn to the layer's exact size (stretched
// onto the box, so it must be the box's own proportions).
function feather(p, w, h, align) {
  const id = 'f', c = p.deep, g = p.gold, R = !!p.refined;
  const dense = R ? 0.62 : 0.7;
  let shade, rule = '';
  if (align === 'center') {
    shade = `<radialGradient id="${id}" cx=".5" cy=".55" r=".5" gradientTransform="translate(0 .05) scale(1 .9)">` +
      `<stop offset="0" stop-color="${c}" stop-opacity="${dense}"/><stop offset=".6" stop-color="${c}" stop-opacity="${dense * 0.6}"/>` +
      `<stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient><rect width="${w}" height="${h}" fill="url(#${id})"/>`;
    const L = w * 0.16, y = 10;
    rule = `<linearGradient id="r" x1="0" x2="1"><stop offset="0" stop-color="${g}" stop-opacity="0"/><stop offset=".5" stop-color="${g}"/>` +
      `<stop offset="1" stop-color="${g}" stop-opacity="0"/></linearGradient>` +
      `<rect x="${w / 2 - L}" y="${y}" width="${L * 2}" height="1.5" fill="url(#r)"/>` +
      `<path d="M${w / 2},${y - 7}Q${w / 2},${y + 0.75} ${w / 2 + 7},${y + 0.75}Q${w / 2},${y + 0.75} ${w / 2},${y + 8.5}Q${w / 2},${y + 0.75} ${w / 2 - 7},${y + 0.75}Q${w / 2},${y + 0.75} ${w / 2},${y - 7}Z" fill="${g}"/>`;
  } else {
    const right = align === 'right', x1 = right ? 1 : 0, x2 = right ? 0 : 1;
    shade = `<linearGradient id="${id}h" x1="${x1}" x2="${x2}"><stop offset="0" stop-color="${c}" stop-opacity="${dense}"/>` +
      `<stop offset=".55" stop-color="${c}" stop-opacity="${dense * 0.55}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient>` +
      `<linearGradient id="${id}v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/>` +
      `<stop offset=".2" stop-color="#fff"/><stop offset=".8" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
      `<mask id="${id}m"><rect width="${w}" height="${h}" fill="url(#${id}v)"/></mask>` +
      `<rect width="${w}" height="${h}" fill="url(#${id}h)" mask="url(#${id}m)"/>`;
    const x = right ? w - 18 : 18, top = h * 0.16, bot = h * 0.84;
    rule = `<linearGradient id="r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${g}" stop-opacity="0"/>` +
      `<stop offset=".25" stop-color="${g}"/><stop offset=".75" stop-color="${g}"/><stop offset="1" stop-color="${g}" stop-opacity="0"/></linearGradient>` +
      `<rect x="${x - (R ? 1 : 1.5)}" y="${top}" width="${R ? 2 : 3}" height="${bot - top}" fill="url(#r)"/>`;
  }
  return uri(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><defs></defs>${shade}${rule}</svg>`);
}

function look(style, p, kind) {
  const R = !!p.refined, TEXT = kind === 'text' || kind === 'backdrop-text', FRAMED = kind === 'framed';
  const SKY = kind === 'backdrop' || kind === 'backdrop-text';
  // The classic plate: a soft two-tone gradient, a hairline metal border and a metal rule
  // down the leading edge. Refined: a shade deeper, a 3px rule, no outline.
  const plate = (over) => Object.assign(R ? {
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
  // Text only: the feather is the layer's picture; the box itself draws nothing.
  const bare = (L, over) => {
    const o = Object.assign({ align: 'left' }, over || {});
    return Object.assign(plate(), {
      style: 'minimal', useGrad: false, opacity: 1, radius: 0, shadow: false, border: false, accent: false,
      padX: o.align === 'center' ? 40 : 48, padY: 26,
      mediaSrc: feather(p, L.w, L.h, o.align), mediaType: 'image', mediaFit: 'stretch',
    }, o);
  };
  const box = (L, over) => TEXT ? bare(L, over) : plate(over);
  // Slow, sure moves: a church at midnight, not a stadium.
  const anim = (over) => Object.assign({
    in: 'slide-up', out: 'fade', durIn: 700, durOut: 500,
    easing: 'cubic-bezier(.22,.61,.36,1)', dist: 40, delay: 0,
  }, over || {});
  const label = (over) => Object.assign({ font: '@display', color: '@accent', upper: true, letter: 4, weight: '400' }, over);
  const small = (over) => Object.assign({ font: '@display', color: '@muted', upper: true, letter: 5, weight: '400', italic: false }, over);
  const face = (font, size, color, over) => Object.assign({ font, size, weight: '400', color }, over || {});

  // The layout: the verse along the bottom left, the song centred low (never at once - see
  // the rule below), the name bar above them, the reading list above that, the message title
  // at the top; down the right, the greeting, the QR card and the midnight clock (all off).
  const L = {
    scripture: { x: 120, y: 700, w: 1160, h: 300 },
    song: { x: 260, y: 800, w: 1400, h: 200 },
    name: { x: 120, y: 524, w: 860, h: 160 },
    history: { x: 120, y: 246, w: 620, h: 262 },
    sermon: { x: 120, y: 80, w: 1040, h: 150 },
    greeting: { x: 1380, y: 70, w: 420, h: 140 },
    qr: { x: 1540, y: 236, w: 280, h: 360 },
    clock: { x: 1420, y: 620, w: 380, h: 160 },
  };
  if (FRAMED) {
    // Everything but the plate stays above the plate's lane, and below the crest.
    const P = GEOM.plate, lane = P.top - P.margin - 16;
    L.name = { x: 90, y: lane - 150, w: 760, h: 150 };
    L.history = { x: 120, y: L.name.y - 16 - 300, w: 620, h: 300 };
    L.sermon = { x: 220, y: 132, w: 1000, h: 150 };
    L.greeting = { x: 1280, y: 132, w: 420, h: 130 };
    L.qr = { x: 1540, y: lane - 360, w: 280, h: 360 };
    L.clock = { x: 1420, y: L.qr.y - 16 - 150, w: 380, h: 150 };
  }

  const elements = [
    {
      id: 'xScripture', type: 'scripture', name: 'Scripture',
      layout: L.scripture,
      source: { kind: 'live', requireRef: true },
      content: { ref: 'Lamentations 3:22-23', translation: 'KJV',
        body: 'It is of the LORD’s mercies that we are not consumed, because his compassions fail not. They are new every morning: great is thy faithfulness.' },
      style: R ? { ref: label({ size: 20, letter: 5 }), body: face('@body', 38, '@ink', { lh: 1.34, maxLines: 3 }) }
               : { ref: label({ size: 28 }), body: face('@body', 42, '@ink', { lh: 1.28, maxLines: 3 }) },
      showTr: true,
      box: box(L.scripture), anim: anim(),
    },
    {
      // A quote and its author (the author on the small line), in the verse's place. Off:
      // turn it on for the moment, and the verse layer off.
      id: 'xQuote', type: 'scripture', name: 'Quote',
      layout: Object.assign({}, L.scripture),
      source: { kind: 'manual' },
      content: { ref: 'Alfred, Lord Tennyson', translation: '',
        body: '“Ring out the old, ring in the new, ring, happy bells, across the snow: the year is going, let him go; ring out the false, ring in the true.”' },
      style: R ? { ref: small({ size: 18 }), body: face('@body', 38, '@ink', { italic: true, lh: 1.34, maxLines: 3 }) }
               : { ref: label({ size: 24 }), body: face('@body', 42, '@ink', { italic: true, lh: 1.28, maxLines: 3 }) },
      showTr: false,
      box: box(L.scripture), anim: anim(),
      visible: false,
    },
    {
      // Song lyrics: whatever ProPresenter puts up, centred low on the screen. A rule (below)
      // takes it down whenever the live slide carries a scripture reference, so a verse and a
      // lyric never share the screen. Bind it to your song group (Shows on) to keep sermon
      // notes off it.
      id: 'xSong', type: 'text', name: 'Song lyrics',
      layout: L.song,
      source: { kind: 'live' },
      content: { text: 'O God, our help in ages past, our hope for years to come' },
      style: { text: R ? face('@body', 42, '@ink', { lh: 1.3, maxLines: 2, letter: 0.3 })
                       : face('@body', 46, '@ink', { lh: 1.24, maxLines: 2 }) },
      box: box(L.song, { align: 'center', accentSide: 'both', accentW: R ? 2 : 3, padX: 64 }),
      anim: anim({ in: 'fade', durIn: 500, durOut: 400 }),
    },
    {
      id: 'xHistory', type: 'history', name: 'Scripture reference list',
      layout: L.history,
      source: { kind: 'history' },
      content: { heading: 'Tonight’s Readings', max: 5, order: 'new' },
      style: R ? { heading: small({ size: 18 }), item: face('@display', 26, '@ink', { letter: 0.5 }) }
               : { heading: label({ size: 22 }), item: face('@display', 28, '@ink', { letter: 1 }) },
      chipBg: p.panel + (R ? 'cc' : 'e6'), accentColor: p.gold,
      histAnim: 'fade', histDur: 500,
    },
    {
      id: 'xName', type: 'name', name: 'Name / title',
      layout: L.name,
      source: { kind: 'manual' },
      content: { name: 'Pastor Name', title: 'Lead Pastor' },
      style: R ? { name: face('@display', 50, '@ink', { letter: 0.5 }), title: small({ font: '@body', size: 18 }) }
               : { name: face('@display', 54, '@ink'), title: label({ font: '@body', size: 24, italic: false }) },
      box: box(L.name), anim: anim(),
    },
    {
      id: 'xSermon', type: 'sermonTitle', name: 'Message title',
      layout: L.sermon,
      source: { kind: 'manual' },
      content: { title: 'A New Thing', sub: 'Isaiah 43:19' },
      style: R ? { title: face('@display', 50, '@ink', { letter: 0.5 }), sub: face('@body', 22, '@muted', { italic: true }) }
               : { title: face('@display', 56, '@ink'), sub: face('@body', 26, '@accent', { italic: true }) },
      box: box(L.sermon), anim: anim({ in: 'slide-down', dist: 30 }),
    },
    {
      // The countdown to midnight in a corner. It rides ProPresenter clears (clearImmune), so
      // a blank slide does not take it down; at zero it reads Happy New Year!. Off: turn it
      // on for the last part of the night.
      id: 'xCountdown', type: 'clock', name: 'Midnight countdown',
      layout: L.clock,
      source: { kind: 'manual' },
      content: { mode: 'countdown', label: 'Midnight in', target: '24:00', fmt: 'h:mm',
                 hideAtZero: false, zeroText: 'Happy New Year!' },
      style: R ? { label: small({ font: '@body', size: 15 }), time: face(SANS, 60, '@ink', { weight: '300' }) }
               : { label: label({ font: '@body', size: 20, letter: 3 }), time: face(SANS, 66, '@ink', { weight: '300' }) },
      box: box(L.clock, { align: 'center', accent: false, padX: 30, padY: 22 }),
      anim: anim({ in: 'fade' }),
      clearImmune: true, visible: false,
    },
    {
      // The corner greeting, top right. Off: turn it on from the Logo / Slogan row.
      id: 'xGreeting', type: 'logo', name: 'Happy New Year greeting',
      layout: L.greeting,
      source: { kind: 'manual' },
      content: { title: 'Happy New Year!', sub: 'from Victory World Outreach' },
      style: R ? { title: face('@display', 36, '@ink', { italic: true, letter: 0.5 }), sub: face('@body', 18, '@muted', { italic: true }) }
               : { title: face('@display', 42, '@ink', { italic: true }), sub: face('@body', 22, '@accent', { italic: true }) },
      box: box(L.greeting, { align: 'right', accentSide: 'right', padX: 36, padY: 20, mediaFit: TEXT ? 'stretch' : 'contain' }),
      anim: anim({ in: 'fade', out: 'fade', durIn: 1200, durOut: 900 }),
      vis: 'always', layer: 10, visible: false,
    },
    {
      id: 'xQr', type: 'qr', name: 'Give / connect QR',
      layout: L.qr,
      source: { kind: 'manual' },
      content: { text: 'https://', label: 'Year-End Giving', fg: R ? '#141414' : '#0b0f1c', bg: R ? '#f7f3ea' : p.ink, quiet: 4, plate: true },
      style: { label: R ? small({ font: '@body', size: 18, letter: 3, color: '@ink' }) : label({ font: '@body', size: 20, letter: 2, color: '@ink' }) },
      anim: anim({ in: 'fade' }),
      visible: false,
    },
  ];

  if (FRAMED) {
    // FRAMED: the scripture becomes a piece of the frame. Its picture is the plate frame.html
    // draws (mode=plate), with the border's own trim running up its sides and curving down
    // into the bottom border - so when it rises it locks onto the frame like a puzzle piece.
    // The song (and the quote) ride the same plate, centred: they never share it.
    const P = GEOM.plate;
    const pb = { x: P.x - P.margin, y: P.top - P.margin, w: P.w + 2 * P.margin, h: 1080 - (P.top - P.margin) };
    const art = plateArt(style + (R ? '-refined' : ''));
    const onPlate = (e, align) => {
      e.layout = Object.assign({}, pb);
      e.box = plate({ useGrad: false, fill1: '@panel', fill2: '@panel', gradAngle: 180, opacity: 1, radius: 0, shadow: false,
                      border: false, accent: false, align, valign: 'bottom', padX: P.margin + 76, padY: 48,
                      mediaSrc: art, mediaType: 'image', mediaFit: 'stretch' });
      // Fly at 90 degrees: in from straight below, off the bottom of the screen, out the same way.
      e.anim = anim({ in: 'fly', out: 'fly', angle: 90, dist: pb.h + 20, durIn: 750, durOut: 550, easing: 'cubic-bezier(.2,.7,.2,1)' });
    };
    const by = (id) => elements.find(e => e.id === id);
    onPlate(by('xScripture'), 'center'); onPlate(by('xQuote'), 'center'); onPlate(by('xSong'), 'center');
    for (const id of ['xScripture', 'xQuote']) {
      Object.assign(by(id).style.ref, { size: R ? 20 : 22 });
      Object.assign(by(id).style.body, { size: 32, lh: 1.2, maxLines: 3 });
    }
    Object.assign(by('xSong').style.text, { size: R ? 38 : 40, lh: 1.22, maxLines: 2 });
    by('xSong').box.padY = 56;
  }

  if (SKY) {
    // The night sky behind everything: the first layer (the back of the stack), up all the
    // time and through ProPresenter clears. The picture is sky.js's, the same sky
    // backdrop.html draws (its stars twinkle; the drifting lights are backdrop.html's own).
    const sky = NYSky.svg({ theme: style, tone: R ? 'refined' : 'classic' });
    elements.unshift({
      id: 'xSky', type: 'media', name: 'Night sky',
      layout: { x: 0, y: 0, w: 1920, h: 1080 },
      source: { kind: 'manual' },
      box: { style: 'minimal', useGrad: false, opacity: 0, accent: false, shadow: false, blur: 0, padX: 0, padY: 0, radius: 0,
             mediaSrc: uri(sky), mediaType: 'image', mediaFit: 'cover' },
      anim: anim({ in: 'fade', out: 'fade', durIn: 1200, durOut: 800, dist: 0 }),
      vis: 'always', clearImmune: true,
    });
  }

  // Names stay within the 80 characters parseGfx keeps (the longest is 69).
  const KIND = { plated: '', text: ' - Text only', framed: ' - Framed', backdrop: ' - Night sky background',
    'backdrop-text': ' - Night sky, text only' };
  return {
    format: 'lower-thirds-engine', version: 1, kind: 'look',
    name: "New Year's Eve - " + p.name + KIND[kind] + (R ? ' (Refined)' : ''),
    config: {
      out: { bg: 'transparent', safe: false },
      theme: { accent: p.gold, ink: p.ink, muted: p.muted, panel: p.panel, display: SERIF, body: SERIF },
      // A verse on the live slide takes the song lyrics down, so the two never overlap.
      rules: [{ id: 'rSongOffForVerse', enabled: true, on: 'ref', match: 'regex', pattern: '\\S', act: 'hide', target: 'xSong' }],
      data: { sources: [] },
      elements,
    },
  };
}

const KINDS = { plated: '', text: '-text', framed: '-framed', backdrop: '-backdrop', 'backdrop-text': '-backdrop-text' };
module.exports = { PALETTES, KINDS, GEOM, STYLES, REFINED };

if (require.main === module) {
  fs.mkdirSync(OUT, { recursive: true });
  for (const [style, p] of Object.entries(PALETTES)) {
    for (const [kind, suffix] of Object.entries(KINDS)) {
      for (const [tone, q] of [['', p], ['-refined', refinedOf(p, style)]]) {
        const dest = path.join(OUT, style + suffix + tone + '.json');
        fs.writeFileSync(dest, JSON.stringify(look(style, q, kind), null, 2) + '\n');
        console.log('wrote', path.relative(process.cwd(), dest));
      }
    }
  }
}
