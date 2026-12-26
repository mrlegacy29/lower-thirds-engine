// The calm frames of the pack "Victory World Outreach": flat, solid colors and thin lines, nothing that shines or moves.
// Each design is drawn in three colors, and each of those comes blank, with the church's name, and with the name and the
// medallion, all of it in the picture itself. The medallion comes in four ways (MARKS).
//
// Drawn as SVG at 1920 by 1080 by tools/calm/render.js. The list alone (no drawing) is read by tools/build-calm.js and the tests.
'use strict';
const NAME = 'VICTORY WORLD OUTREACH', M = 26;      // M: the room round a plate, as in the other packs
// as in tools/render-pieces.js (NAME, SHAPES), which draws as soon as Electron reads it
const SEAT = { w: 560, h: 66, r: 48, m: 22 }, SHAPES = { wide: [960, 540], standard: [800, 600], ultra: [1120, 480] };
const MARKS = [['outline', 'medallion outline'], ['solid', 'solid medallion'], ['silver', 'silver medallion'], ['gold', 'gold medallion']];
// blank, with the name, with the name and the medallion, with the medallion alone (m-)
const VERS = ['blank', 'name', ...MARKS.map((m) => m[0]), ...MARKS.map((m) => 'm-' + m[0])];

// bar: the solid color. ink: the words on it. acc: the thin line. light: dark words on a light color
const T = {
  charcoal: { id: 'charcoal', name: 'Charcoal', bar: '#171a20', ink: '#ffffff', acc: '#8d97a6' },
  black: { id: 'black', name: 'Black & Gold', bar: '#0b0b0c', ink: '#f3eee2', acc: '#b99a5b' },
  navy: { id: 'navy', name: 'Navy', bar: '#0f1b2d', ink: '#ffffff', acc: '#c8a45c' },
  slate: { id: 'slate', name: 'Slate', bar: '#2b3847', ink: '#ffffff', acc: '#a9bdd4' },
  royal: { id: 'royal', name: 'Royal Blue', bar: '#183b78', ink: '#ffffff', acc: '#a7c4f2' },
  burgundy: { id: 'burgundy', name: 'Burgundy', bar: '#5b1a26', ink: '#ffffff', acc: '#d9ba8c' },
  pine: { id: 'pine', name: 'Pine', bar: '#17332c', ink: '#ffffff', acc: '#cbb57f' },
  ivory: { id: 'ivory', name: 'Ivory', bar: '#f4f0e7', ink: '#171a20', acc: '#7c5f2c', light: true },
  white: { id: 'white', name: 'White', bar: '#ffffff', ink: '#12161d', acc: '#1f4e8c', light: true },
};
const LINE = (id, name, line, panel) => ({ id, name, line, bar: panel || '#12161d', ink: '#ffffff', acc: line });
const W3 = [LINE('white', 'White', '#ffffff'), LINE('champagne', 'Champagne', '#e6d3a6'), LINE('sky', 'Sky Blue', '#b7d2ee', '#101a28')];

/* ---- what the drawings are made of (in the page of render.js) ---- */
const FONT = { sans: 'LTE Archivo', serif: 'Baskerville' };
let boxes = [], seq = 0, pen = null;
const R = (v) => Math.round(v * 100) / 100;
const esc = (o) => `font-family="${FONT[o.f]}" font-size="${o.s}" font-weight="${o.w}" letter-spacing="${R(o.l * o.s)}" style="font-stretch:${o.st}%"`;
const words = (o) => Object.assign({ t: NAME, f: 'sans', s: 32, w: 560, l: .15, st: 100, c: '#fff', a: 'start' }, o);
// how wide a line of words is, without the space after its last letter
function wide(o) { o = words(o); if (!pen) { pen = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); pen.setAttribute('style', 'position:absolute;visibility:hidden'); document.body.append(pen); } pen.innerHTML = `<text ${esc(o)}>${o.t}</text>`; return pen.firstChild.getComputedTextLength() - o.l * o.s; }
// the words, their left end (or middle, or right end) at x, their foot at y
function say(x, y, o) { o = words(o); const w = wide(o), x0 = o.a === 'middle' ? x - w / 2 : o.a === 'end' ? x - w : x; boxes.push([x0, y - o.s * .74, w, o.s * .78]); return `<text x="${R(x0)}" y="${R(y)}" fill="${o.c}" ${esc(o)}>${o.t}</text>`; }
// the foot of a line of capitals whose middle is at y
const mid = (y, s, f) => y + s * (f === 'serif' ? .335 : .345);
// the medallion. k: which of MARKS. ink: the ring and the figure; field: what is in the ring; on: the figure on a solid one; light: it stands on a light color
function mark(k, x, y, r, o) {
  o = Object.assign({ ink: '#fff', field: 'none', on: '#12161d', ring: Math.max(2.5, r * .062) }, o); boxes.push([x - r, y - r, 2 * r, 2 * r]);
  if (k === 'silver' || k === 'gold') return `<image href="coin-${k}${o.light ? '-light' : ''}.png" x="${R(x - r * 1.05)}" y="${R(y - r * 1.05)}" width="${R(2.1 * r)}" height="${R(2.1 * r)}"/>`;
  const id = 'm' + (seq++), solid = k === 'solid', in1 = solid ? r : r - o.ring;
  return `<circle cx="${x}" cy="${y}" r="${R(solid ? r : r - o.ring / 2)}" fill="${solid ? o.ink : o.field}"${solid ? '' : ` stroke="${o.ink}" stroke-width="${R(o.ring)}"`}/><clipPath id="${id}"><circle cx="${x}" cy="${y}" r="${R(in1)}"/></clipPath><g clip-path="url(#${id})"><rect x="${R(x - r * .8)}" y="${R(y - r * .74)}" width="${R(r * 1.6)}" height="${R(r * 1.86)}" fill="${solid ? o.on : o.ink}" style="-webkit-mask:url(mark.png) center top/100% auto no-repeat"/></g>`;
}
// it gets darker toward the foot (or the top) of the picture, so that thin lines and words read on any camera
const shade = (y0, y1, o, c) => { const id = 's' + (seq++), up = y1 < y0, y = Math.min(y0, y1), h = Math.abs(y1 - y0); return `<defs><linearGradient id="${id}" x1="0" x2="0" y1="${up ? 1 : 0}" y2="${up ? 0 : 1}"><stop offset="0" stop-color="${c || '#05070b'}" stop-opacity="0"/><stop offset=".5" stop-color="${c || '#05070b'}" stop-opacity="${R(o * .42)}"/><stop offset="1" stop-color="${c || '#05070b'}" stop-opacity="${o}"/></linearGradient></defs><rect x="0" y="${y}" width="1920" height="${h}" fill="url(#${id})"/>`; };
const box = (x, y, w, h, c, r, op) => `<rect x="${R(x)}" y="${R(y)}" width="${R(w)}" height="${R(h)}" fill="${c}"${r ? ` rx="${r}"` : ''}${op ? ` opacity="${op}"` : ''}/>`;
const line = (d, c, w, op) => `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linejoin="miter"${op ? ` opacity="${op}"` : ''}/>`;
const fill = (d, c, op) => `<path d="${d}" fill="${c}" fill-rule="evenodd"${op ? ` opacity="${op}"` : ''}/>`;
const round = (x, y, w, h, r) => `M${x + r} ${y}H${x + w - r}a${r} ${r} 0 0 1 ${r} ${r}V${y + h - r}a${r} ${r} 0 0 1 -${r} ${r}H${x + r}a${r} ${r} 0 0 1 -${r} -${r}V${y + r}a${r} ${r} 0 0 1 ${r} -${r}Z`;
const ALL = 'M0 0H1920V1080H0Z ', nm = (v) => v === 1 || v === 2;

/* ---- the designs. art(v, c, k): v 0 blank, 1 with the name, 2 with the medallion too (k: which), 3 with the medallion alone ----
   level: the folder it is in. plate: how its scripture, song, picture, name and camera pieces look (PLATE), its own for each. foot: how far up
   from the foot of the screen its plates stand, clear of the name */
const LARGE = 'Large name and medallion', LINES = 'Thin lines', EDGES = 'Solid borders', BARS = 'Bars', SIDES = 'Corners and sides', LEVELS = [LARGE, LINES, EDGES, BARS, SIDES];
// the medallion on a disk in the color of the bar it lies on; the line at the edge of a shape
const seat = (k, x, y, r, c) => `<circle cx="${R(x)}" cy="${R(y)}" r="${r + 10}" fill="${c.bar}"/>` + mark(k, x, y, r, { ink: c.ink, field: c.bar, on: c.bar, light: c.light });
const halves = (y, s, o, gap) => say(960 - gap, mid(y, s), { ...o, s, t: 'VICTORY WORLD', a: 'end' }) + say(960 + gap, mid(y, s), { ...o, s, t: 'OUTREACH' });
const DESIGNS = [
  // the name and the medallion half as large again as on the others
  { id: 'crest-bar', name: 'Crest Bar', level: LARGE, plate: 'cap', foot: 134, footMark: 206, colors: [T.navy, T.ivory, T.charcoal],
    art(v, c, k) { const h = nm(v) ? 104 : 28, y = 1080 - h, o = { w: 640, l: .13, c: c.ink }; return box(0, y, 1920, h, c.bar) + box(0, y - 6, 1920, 6, c.acc) + (v > 1 ? seat(k, 960, 976, 90, c) : '') + (v === 2 ? halves(y + h / 2, 54, o, 148) : v === 1 ? say(960, mid(y + h / 2, 60), { ...o, s: 60, a: 'middle' }) : ''); } },
  { id: 'top-crest', name: 'Top Crest', level: LARGE, plate: 'hang', foot: 52, colors: [T.burgundy, T.white, T.black],
    art(v, c, k) { const h = nm(v) ? 100 : 28, o = { w: 640, l: .13, c: c.ink }; return box(0, 0, 1920, h, c.bar) + box(0, h, 1920, 6, c.acc) + box(0, 1066, 1920, 14, c.bar) + (v > 1 ? seat(k, 960, 102, 90, c) : '') + (v === 2 ? halves(h / 2, 54, o, 148) : v === 1 ? say(960, mid(h / 2, 58), { ...o, s: 58, a: 'middle' }) : ''); } },
  { id: 'keystone', name: 'Keystone', level: LARGE, plate: 'key', foot: 128, colors: [T.black, T.royal, T.ivory],
    art(v, c, k) { const e = 18, o = { s: 54, w: 640, l: .12, c: c.ink, a: 'middle' }, w = nm(v) ? wide(o) / 2 + 44 : 100, h = nm(v) ? 98 : 44, y = 1080 - h, a = h * .5, d = `M${R(960 - w - a)} 1080L${R(960 - w)} ${y}H${R(960 + w)}L${R(960 + w + a)} 1080`, t = `M812 0L852 172H1068L1108 0`;
      return fill(ALL + `M${e} ${e}H${1920 - e}V${1080 - e}H${e}Z`, c.bar) + line(`M${e + 2} ${e + 2}H${1918 - e}V${1078 - e}H${e + 2}Z`, c.acc, 4) + fill(d + 'Z', c.bar) + line(d, c.acc, 4) + (v > 1 ? fill(t + 'Z', c.bar) + line(t, c.acc, 4) + mark(k, 960, 86, 74, { ink: c.ink, on: c.bar, light: c.light }) : '') + (nm(v) ? say(960, mid(y + h / 2, 54), o) : ''); } },
  { id: 'corner-badge', name: 'Corner Badge', level: LARGE, plate: 'quarter', foot: 124, colors: [T.royal, T.burgundy, T.white],
    art(v, c, k) { const h = nm(v) ? 88 : 18, q = v > 1 ? 258 : 150, y = 1080 - h, d = (a) => `M0 ${1080 - q - a}A${q + a} ${q + a} 0 0 1 ${q + a} 1080`; return box(0, y, 1920, h, c.bar) + box(0, y - 5, 1920, 5, c.acc) + fill(d(9) + 'H0Z', c.acc) + fill(d(0) + 'H0Z', c.bar) + (v > 1 ? mark(k, 112, 966, 90, { ink: c.ink, on: c.bar, light: c.light }) : '') + (nm(v) ? say(v === 2 ? 306 : 190, mid(y + h / 2, 54), { s: 54, w: 640, l: .13, c: c.ink }) : ''); } },
  { id: 'right-rail', name: 'Right Rail', level: LARGE, plate: 'railr', foot: 58, colors: [T.navy, T.pine, T.white],
    art(v, c, k) { const w = nm(v) ? 116 : 30, x = 1920 - w, o = { s: 50, w: 640, l: .1, c: c.ink }, out = box(x, 0, w, 1080, c.bar) + box(x - 6, 0, 6, 1080, c.acc) + (v > 1 ? seat(k, 1814, 116, 88, c) : ''); if (!nm(v)) return out; const tw = wide(o), y = v === 2 ? 648 - tw / 2 : 540 - tw / 2, s = say(0, 0, o); boxes.pop(); boxes.push([x + w / 2 - 19, y, 38, tw]); return out + `<g transform="translate(${R(1920 - w / 2 - 50 * .345)} ${R(y)}) rotate(90)">${s}</g>`; } },
  { id: 'horizon', name: 'Horizon', level: LARGE, plate: 'horizon', foot: 172, colors: W3,
    art(v, c, k) { const y = 944, x = 1744, r = 90; return shade(760, 1080, .8) + (v > 1 ? line(`M0 ${y}H${x - r - 20}M${x + r + 20} ${y}H1920`, c.line, 4) + mark(k, x, y, r, { ink: c.line, field: 'rgba(8,10,14,.4)' }) : line(`M0 ${y}H1920`, c.line, 4)) + (nm(v) ? say(72, mid(1012, 60), { s: 60, w: 600, l: .14, c: c.line }) : ''); } },
  { id: 'brackets', name: 'Brackets', level: LARGE, plate: 'bracket', foot: 148, colors: [LINE('white', 'White', '#ffffff'), LINE('gold', 'Gold', '#d8b56a'), LINE('blue', 'Blue', '#7fb0e6', '#101a28')],
    art(v, c, k) { const I = 42, n = 150, o = { s: 54, w: 640, l: .13, c: '#ffffff' }, r = 66, tw = nm(v) ? wide(o) : 0, all = v === 2 ? 2 * r + 34 + tw : v > 2 ? 2 * r : tw, x = 960 - all / 2, X = 1920 - I, Y = 1080 - I; return shade(800, 1080, .74) + line(`M${I + n} ${I}H${I}V${Y}H${I + n}M${X - n} ${I}H${X}V${Y}H${X - n}`, c.line, 9) + (v > 1 ? mark(k, x + r, 992, r, { ink: c.line }) : '') + (nm(v) ? say(x + (v === 2 ? 2 * r + 34 : 0), mid(994, 54), o) : ''); } },
  { id: 'inset', name: 'Inset', level: LARGE, plate: 'inset', foot: 152, colors: [T.white, T.navy, T.burgundy],
    art(v, c, k) { const e = 40, b = nm(v) ? 118 : 40, y = 1080 - b, i = e + 14; return fill(ALL + `M${e} ${e}H${1920 - e}V${y}H${e}Z`, c.bar) + line(`M${i} ${i}H${1920 - i}V${y - 14}H${i}Z`, c.light ? '#ffffff' : c.acc, 3) + (v > 1 ? seat(k, 1756, v > 2 ? 970 : 966, 90, c) : '') + (nm(v) ? say(60, mid(y + b / 2, 60), { s: 60, w: 640, l: .13, c: c.ink }) : ''); } },
  { id: 'swoosh', name: 'Swoosh', level: LARGE, plate: 'swoosh', foot: 176, colors: [{ ...T.navy, name: 'Navy & Sky', acc: '#7fb0e6' }, { ...T.white, name: 'White & Red', id: 'red', acc: '#b3262f' }, { ...T.charcoal, name: 'Charcoal & Gold', id: 'gold', acc: '#cfa95a' }],
    art(v, c, k) { const d = (a) => nm(v) ? `M0 ${878 - a}C420 ${968 - a} 1050 ${1012 - a} 1920 ${926 - a}` : `M0 ${958 - a}C420 ${1034 - a} 1050 ${1066 - a} 1920 ${1002 - a}`; return line(d(16), c.acc, 7) + fill(d(0) + 'V1080H0Z', c.bar) + (v > 1 ? seat(k, 118, 964, 90, c) : '') + (nm(v) ? say(v === 2 ? 246 : 60, mid(1040, 54), { s: 54, w: 640, l: .13, c: c.ink }) : ''); } },
  { id: 'stage', name: 'Stage', level: LARGE, plate: 'stage', foot: 132, colors: [T.slate, T.black, T.pine],
    art(v, c, k) { const y = nm(v) ? 976 : 1050, a = nm(v) ? 922 : 1006, d = `M0 ${a}H262L322 ${y}H1598L1658 ${a}H1920`; return fill(d + 'V1080H0Z', c.bar) + line(d, c.acc, 5) + (v > 1 ? seat(k, 130, 968, 90, c) : '') + (nm(v) ? say(960, mid(1028, 56), { s: 56, w: 640, l: .13, c: c.ink, a: 'middle' }) : ''); } },
  { id: 'architect', name: 'Architect', level: LARGE, plate: 'cross2', foot: 158, colors: W3,
    art(v, c, k) { const I = 56, y = 960; return shade(780, 1080, .78) + (v > 1 ? shade(240, 0, .5) : '') + line(`M${I} 0V1080M${1920 - I} 0V1080M0 ${y}H1920` + (v > 1 ? `M0 ${I}H852M1068 ${I}H1920` : `M0 ${I}H1920`), c.line, 3) + (v > 1 ? mark(k, 960, 100, 88, { ink: c.line, field: 'rgba(8,10,14,.4)' }) : '') + (nm(v) ? say(960, mid(1020, 58), { s: 58, w: 560, l: .15, c: c.line, a: 'middle' }) : ''); } },
  { id: 'ribbon', name: 'Ribbon', level: LARGE, plate: 'ribbon', foot: 60, colors: [T.burgundy, T.navy, T.black],
    art(v, c, k) { const x = 92, w = 224, h = v > 1 ? 292 : 176, X = x + w, m = x + w / 2; return (nm(v) ? shade(230, 0, .7) : '') + box(0, 1062, 1920, 18, c.bar) + fill(`M${x} 0H${X}V${h}L${m} ${h - 48}L${x} ${h}Z`, c.bar) + line(`M${x + 10} 0V${h - 21}L${m} ${h - 60}L${X - 10} ${h - 21}V0`, c.acc, 4) + (v > 1 ? mark(k, m, 116, 88, { ink: c.ink, on: c.bar }) : line(`M${m} 18V108M${m - 28} 46H${m + 28}`, c.ink, 7)) + (nm(v) ? say(X + 40, mid(78, 60), { s: 60, w: 640, l: .12, c: '#ffffff' }) : ''); } },
  { id: 'capsule', name: 'Capsule', level: LARGE, plate: 'capsule', foot: 150, colors: [T.white, T.charcoal, T.royal],
    art(v, c, k) { const y = 1004, h = 108, r = v > 2 ? 80 : 70, o = { s: 54, w: 640, l: .12, c: c.ink }, tw = nm(v) ? wide(o) : 0, W = nm(v) ? tw + 100 + (v === 2 ? 2 * r - 22 : 0) : v ? 0 : 180, H = nm(v) ? h : 26, x = 960 - W / 2, g = v > 2 ? 88 : W / 2; return box(0, y - 3, 960 - g, 6, c.bar) + box(960 + g, y - 3, 960 - g, 6, c.bar) + (W ? box(x, y - H / 2, W, H, c.bar, H / 2) : '') + (v > 1 ? seat(k, v > 2 ? 960 : x + r - 10, y - (v > 2 ? 24 : 0), r, c) : '') + (nm(v) ? say(x + 50 + (v === 2 ? 2 * r - 22 : 0), mid(y, 54), o) : ''); } },
  { id: 'masthead', name: 'Masthead', level: LARGE, plate: 'mast', foot: 54, serif: true, colors: [T.ivory, T.black, { ...T.navy, ink: '#f3eee2' }],
    art(v, c, k) { const h = nm(v) ? 116 : 30; return box(0, 0, 1920, h, c.bar) + box(0, h, 1920, 7, c.acc) + box(0, h + 13, 1920, 2.5, c.acc) + box(0, 1064, 1920, 16, c.bar) + (v > 1 ? seat(k, 124, 110, 90, c) : '') + (nm(v) ? say(960, mid(h / 2, 70, 'serif'), { f: 'serif', s: 70, w: 400, l: .14, c: c.ink, a: 'middle' }) : ''); } },
  { id: 'pillars', name: 'Pillars', level: LARGE, plate: 'pillar', foot: 142, colors: [T.charcoal, T.ivory, T.royal],
    art(v, c, k) { const w = 52, b = nm(v) ? 108 : 40, y = 1080 - b, cap = (x) => box(x, 0, w + 24, 34, c.bar) + box(x, 34, w + 24, 5, c.acc) + box(x, y - 34, w + 24, 34, c.bar); return box(0, 0, 1920, 24, c.bar) + box(0, 0, w, 1080, c.bar) + box(1920 - w, 0, w, 1080, c.bar) + cap(0) + cap(1920 - w - 24) + box(0, y - 5, 1920, 5, c.acc) + box(0, y, 1920, b, c.bar) + (v > 1 ? seat(k, 960, 102, 88, c) : '') + (nm(v) ? say(960, mid(y + b / 2, 60), { s: 60, w: 640, l: .13, c: c.ink, a: 'middle' }) : ''); } },
  { id: 'chapel', name: 'Chapel Arch', level: LARGE, plate: 'archp', foot: 150, colors: [T.navy, T.white, T.pine],
    art(v, c, k) { const b = nm(v) ? 112 : 24, y = 1080 - b, d = `M22 ${y}V290C22 104 430 22 960 22S1898 104 1898 290V${y}Z`; return fill(ALL + d, c.bar) + line(d, c.acc, 5) + (v > 1 ? seat(k, 124, 966, 90, c) : '') + (nm(v) ? say(v === 2 ? 252 : 48, mid(y + b / 2, 58), { s: 58, w: 640, l: .13, c: c.ink }) : ''); } },

  { id: 'hairline', name: 'Hairline', level: LINES, plate: 'line', foot: 104, colors: W3,
    art(v, c, k) { const I = 48, y = 1032, r = 47, o = { s: 38, w: 520, l: .18, c: c.line }, tw = wide(o), all = v === 2 ? 2 * r + 24 + tw : v > 2 ? 2 * r : tw, g = all / 2 + 34, x = 960 - all / 2;
      return shade(850, 1080, .62) + line(v ? `M${960 - g} ${y}H${I}V${I}H${1920 - I}V${y}H${960 + g}` : `M${I} ${I}H${1920 - I}V${y}H${I}Z`, c.line, 3, .94) + (v > 1 ? mark(k, x + r, y - 3, r, { ink: c.line }) : '') + (nm(v) ? say(x + (v === 2 ? 2 * r + 24 : 0), mid(y, 38), o) : ''); } },
  { id: 'bulletin', name: 'Bulletin', level: LINES, plate: 'double', foot: 106, serif: true, colors: [LINE('cream', 'Cream', '#e9dcbc'), LINE('white', 'White', '#ffffff'), LINE('sky', 'Sky Blue', '#b7d2ee', '#101a28')],
    art(v, c, k) { const o = { f: 'serif', s: 43, w: 400, l: .15, c: c.line, a: 'middle' }, g = nm(v) ? wide(o) / 2 + 34 : 0, t = v > 1 ? 82 : 0, L = (i, w) => { const y = 1080 - i; return line(v ? `M${960 - g} ${y}H${i}V${i}` + (t ? `H${960 - t}M${960 + t} ${i}` : '') + `H${1920 - i}V${y}H${960 + g}` : `M${i} ${i}H${1920 - i}V${y}H${i}Z`, c.line, w, .95); };
      return shade(850, 1080, .64) + (v > 1 ? shade(170, 0, .4) : '') + L(38, 4) + L(52, 1.6) + (v > 1 ? mark(k, 960, 66, 58, { ink: c.line, field: 'rgba(10,10,12,.5)' }) : '') + (nm(v) ? say(960, mid(1035, 43, 'serif'), o) : ''); } },
  { id: 'corners', name: 'Corner Marks', level: LINES, plate: 'corners', foot: 66, colors: W3,
    art(v, c, k) { const I = 46, n = 116, w = 5, X = 1920 - I, Y = 1080 - I, r = 46, x = I + 34, o = { s: 38, w: 600, l: .14, c: c.line }; return shade(880, 1080, .5) + (v ? shade(210, 0, .55) : '') + line(`M${I} ${I + n}V${I}H${I + n}M${X - n} ${I}H${X}V${I + n}M${X} ${Y - n}V${Y}H${X - n}M${I + n} ${Y}H${I}V${Y - n}`, c.line, w) + (v > 1 ? mark(k, x + r - 6, I + 78, r, { ink: c.line }) : '') + (nm(v) ? say(v === 2 ? x + 2 * r + 16 : x, v === 2 ? mid(I + 78, 38) : I + 66, o) : ''); } },
  { id: 'rounded', name: 'Rounded', level: LINES, plate: 'round', foot: 112, colors: [{ ...T.white, id: 'white', line: '#ffffff' }, { ...T.navy, line: '#ffffff' }, { ...T.black, name: 'Black & Champagne', id: 'black', ink: '#efe0ba', line: '#e6d3a6' }],
    art(v, c, k) { const I = 40, y = 1040, my = v > 2 ? 1010 : y - 13, h = 72, r = 57, o = { s: 35, w: 640, l: .13, c: c.ink }, tw = wide(o), pad = 40, x0 = v > 2 ? 964 - r : 960 - (tw + 2 * pad + (v === 2 ? 2 * r - 6 : 0)) / 2, W = 2 * (960 - x0); return (c.light ? '' : line(round(I, I, 1840, 1000, 46), c.bar, 16, .92)) + line(round(I, I, 1840, 1000, 46), c.line, 4) + (nm(v) ? box(x0, y - h / 2 - 5, W, h, c.bar, h / 2) + (c.light ? '' : line(round(x0, y - h / 2 - 5, W, h, h / 2), c.line, 3)) : '') + (v > 1 ? `<circle cx="${R(x0 + r - 4)}" cy="${my}" r="${r}" fill="${c.bar}"${c.light ? '' : ` stroke="${c.line}" stroke-width="3"`}/>` + mark(k, R(x0 + r - 4), my, r - 7, { ink: c.ink, field: c.bar, on: c.bar, light: c.light }) : '') + (nm(v) ? say(x0 + pad + (v === 2 ? 2 * r - 6 : 0), mid(y - 11 + 6, 35), o) : ''); } },
  { id: 'open-line', name: 'Open Line', level: LINES, plate: 'open', foot: 68, colors: W3,
    art(v, c, k) { const I = 44, y = 64, r = 48, o = { s: 38, w: 560, l: .16, c: c.line }, tw = v ? wide(o) : 0, x = v === 2 ? I + 2 * r + 22 : I, e = nm(v) ? x + tw + 30 : v ? I + 2 * r + 26 : I + 130; return shade(230, 0, .6) + shade(930, 1080, .4) + line(`M${R(e)} ${y}H${1920 - I}V${1080 - I}H${I}V${v > 1 ? y + r + 26 : v ? y + 40 : y + 130}`, c.line, 3.5) + (v > 1 ? mark(k, I + r, y + 2, r, { ink: c.line }) : '') + (nm(v) ? say(x, mid(y, 38), o) : ''); } },
  { id: 'side-lines', name: 'Side Lines', level: LINES, plate: 'sides', foot: 116, colors: W3,
    art(v, c, k) { const o = { s: 38, w: 500, l: .22, c: c.line, a: 'middle' }, y = 1030, g = nm(v) ? wide(o) / 2 + 36 : 0, t = 52; return shade(820, 1080, .66) + line(`M48 96V984M1872 96V984`, c.line, 3.5) + (nm(v) ? line(`M${R(960 - g - 190)} ${y}H${R(960 - g)}M${R(960 + g)} ${y}H${R(960 + g + 190)}`, c.line, 3.5) + say(960, mid(y, 38), o) : line(`M770 ${y}H1150`, c.line, 3.5)) + (v > 1 ? mark(k, 960, 948, t, { ink: c.line, field: 'rgba(6,8,12,.35)' }) : ''); }, footMark: 176 },
  { id: 'ridge', name: 'Ridge Line', front: 1, level: LINES, plate: 'over', foot: 92, colors: W3,
    art(v, c, k) { const p = 'M0 970 L150 964 L236 942 L300 956 L392 920 L470 950 L604 960 L760 952 L846 962 L1010 956 L1120 940 L1210 950 L1310 904 L1372 926 L1436 874 L1476 896 L1536 832 L1580 872 L1612 856 L1668 908 L1736 890 L1800 936 L1866 922 L1920 944', o = { s: 39, w: 540, l: .16, c: c.line }; return shade(740, 1080, .84, '#0a1420') + fill(p + ' V1080 H0 Z', '#0a1420', .55) + line(p, c.line, 3) + (v > 1 ? mark(k, 98, 1022, 47, { ink: c.line }) : '') + (nm(v) ? say(v === 2 ? 168 : 52, mid(1023, 39), o) : ''); } },
  { id: 'cross', name: 'Small Cross', level: LINES, plate: 'rails', foot: 104, colors: W3,
    art(v, c, k) { const I = 44, y = 1036, o = { s: 38, w: 520, l: .18, c: c.line, a: 'middle' }, g = nm(v) ? wide(o) / 2 + 34 : 0, t = v > 1 ? 76 : 40, top = `H${960 - t}M${960 + t} ${I}H${1920 - I}`; return shade(850, 1080, .62) + shade(190, 0, .42) + line(v ? `M${R(960 - g)} ${y}H${I}V${I}${top}V${y}H${R(960 + g)}` : `M${960 - t} ${I}H${I}V${y}H${1920 - I}V${I}H${960 + t}`, c.line, 3) + (v > 1 ? mark(k, 960, 66, 56, { ink: c.line, field: 'rgba(8,10,14,.45)' }) : line(`M960 16V86M936 40H984`, c.line, 5)) + (nm(v) ? say(960, mid(y, 38), o) : ''); } },

  { id: 'mat', name: 'Mat', level: EDGES, plate: 'soft', foot: 142, colors: [T.charcoal, T.ivory, T.navy],
    art(v, c, k) { const s = 32, b = nm(v) ? 112 : 32; return fill(ALL + round(s, s, 1920 - 2 * s, 1080 - s - b, 24), c.bar) + (v > 2 ? `<circle cx="960" cy="1004" r="76" fill="${c.bar}"/>` + mark(k, 960, 1000, 60, { ink: c.ink, on: c.bar, light: c.light }) : v === 2 ? mark(k, 82, 1024, 48, { ink: c.ink, on: c.bar, light: c.light }) : '') + (nm(v) ? say(v === 2 ? 154 : 36, mid(1024, 40), { s: 40, w: 580, l: .13, c: c.ink }) : ''); } },
  { id: 'tab', name: 'Tab', level: EDGES, plate: 'flat', foot: 58, colors: [T.ivory, T.navy, T.burgundy],
    art(v, c, k) { const e = 14, h = 90, r = 22, o = { s: 35, w: 640, l: .11, c: c.ink }, x = v > 1 ? 128 : 36, W = x + (nm(v) ? wide(o) : v ? -36 : 0) + 24; return fill(ALL + `M${e} ${e}H${1920 - e}V${1080 - e}H${e}Z`, c.bar) + (v ? fill(`M0 0H${R(W + r)}V${e - 1}a${r} ${r} 0 0 0 -${r} ${r}V${h - r}a${r} ${r} 0 0 1 -${r} ${r}H${e - 1 + r}a${r} ${r} 0 0 0 -${r} ${r}H0Z`, c.bar) : '') + (v > 1 ? mark(k, 66, 48, 40, { ink: c.ink, on: c.bar, light: c.light }) : '') + (nm(v) ? say(x, mid(48, 35), o) : ''); } },
  { id: 'notch', name: 'Notch', level: EDGES, plate: 'notch', foot: 62, colors: [T.black, T.white, T.slate],
    art(v, c, k) { const e = 16, h = v > 1 ? 104 : 82, r = 26, o = { s: 35, w: 620, l: .14, c: c.ink }, tw = nm(v) ? wide(o) : 0, m = 42, all = v === 2 ? 2 * m + 20 + tw : v > 2 ? 2 * m : tw, w = v ? all / 2 + 38 : 120, y = v > 1 ? 52 : 43, H = v ? h : 34, q = v ? r : 9; return fill(ALL + round(e, e, 1920 - 2 * e, 1080 - 2 * e, 34), c.bar) + fill(`M${R(960 - w - q)} 0H${R(960 + w + q)}V${e - .5}a${q} ${q} 0 0 0 -${q} ${q}V${H - q}a${q} ${q} 0 0 1 -${q} ${q}H${R(960 - w + q)}a${q} ${q} 0 0 1 -${q} -${q}V${e - .5 + q}a${q} ${q} 0 0 0 -${q} -${q}Z`, c.bar) + (v > 1 ? mark(k, R(960 - all / 2 + m), y, m, { ink: c.ink, on: c.bar, light: c.light }) : '') + (nm(v) ? say(960 - all / 2 + (v === 2 ? 2 * m + 20 : 0), mid(y, 35), o) : ''); } },
  { id: 'two-tone', name: 'Two Tone', level: EDGES, plate: 'two', foot: 116, colors: [{ ...T.navy, name: 'Navy & Sand', two: '#cdb588', acc: '#cdb588' }, { ...T.charcoal, name: 'Charcoal & Blue', two: '#5d86b8', acc: '#8fb2dc' }, { ...T.burgundy, name: 'Burgundy & Cream', two: '#e8dcc3', acc: '#e8dcc3' }],
    art(v, c, k) { const q = v > 2 ? 992 : 0, e = 20, h = nm(v) ? 82 : 20, y = 1080 - h, o = { s: 39, w: 600, l: .14, c: c.ink, a: 'end' }; return fill(`M0 0H1920L${1920 - e} ${e}H${e}V${y}L0 1080Z`, c.two) + fill(`M1920 0V1080H0L${e} ${y}H${1920 - e}V${e}Z`, c.bar) + (v > 1 ? `<circle cx="1806" cy="${q || y + 4}" r="75" fill="${c.bar}"/>` + mark(k, 1806, q || y + 4, 66, { ink: c.ink, field: c.bar, on: c.bar }) : '') + (nm(v) ? say(v === 2 ? 1704 : 1868, mid(1080 - h / 2, 39), o) : ''); } },
  { id: 'cornerstone', name: 'Cornerstone', front: 1, level: EDGES, plate: 'right', foot: 60, colors: [T.navy, T.white, T.pine],
    art(v, c, k) { const e = 14, o = { s: 38, w: 680, l: .09, c: c.ink }, L = NAME.split(' '), tw = nm(v) ? Math.max(...L.map((t) => wide({ ...o, t }))) : 0, r = 66, x = v === 2 ? 46 + 2 * r + 28 : 46, W = v > 2 ? 2 * 46 + 2 * r : x + tw + 40, H = 192, y = 1080 - H; return fill(ALL + `M${e} ${e}H${1920 - e}V${1080 - e}H${e}Z`, c.bar) + (v ? fill(`M0 ${y}H${R(W)}V1080H0Z`, c.bar) + box(W, y, 6, H, c.acc) : box(e, 1080 - e - 6, 220, 6, c.acc)) + (v > 1 ? mark(k, 46 + r, y + H / 2 - 2, r, { ink: c.ink, on: c.bar, light: c.light }) : '') + (nm(v) ? L.map((t, i) => say(x, y + 65 + i * 46, { ...o, t })).join('') : ''); } },

  { id: 'baseline', name: 'Baseline', level: BARS, plate: 'under', foot: 118, colors: [T.navy, T.charcoal, { ...T.ivory, name: 'Ivory & Burgundy', acc: '#7a2333' }],
    art(v, c, k) { const h = nm(v) ? 88 : 30, y = 1080 - h, q = v > 2 ? 990 : y; return box(0, y, 1920, h, c.bar) + box(0, y - 5, 1920, 5, c.acc) + (v > 1 ? `<circle cx="118" cy="${q}" r="78" fill="${c.bar}"/>` + mark(k, 118, q, 68, { ink: c.ink, field: c.bar, on: c.bar, light: c.light }) : '') + (nm(v) ? say(v === 2 ? 222 : 56, mid(1080 - h / 2, 40), { s: 40, w: 580, l: .15, c: c.ink }) : ''); } },
  { id: 'letterbox', name: 'Letterbox', level: BARS, plate: 'both', foot: 108, serif: true, colors: [T.black, { ...T.black, id: 'silver', name: 'Black & Silver', ink: '#f2f4f7', acc: '#a8b0bb' }, { ...T.navy, ink: '#f3eee2' }],
    art(v, c, k) { const h = 76; return box(0, 0, 1920, h, c.bar) + box(0, 1080 - h, 1920, h, c.bar) + box(0, h, 1920, 2.5, c.acc) + box(0, 1080 - h - 2.5, 1920, 2.5, c.acc) + (v > 1 ? `<circle cx="960" cy="${h - 6}" r="71" fill="${c.bar}"/>` + mark(k, 960, h - 6, 61, { ink: c.ink, field: c.bar, on: c.bar }) : '') + (nm(v) ? say(960, mid(1080 - h / 2, 42, 'serif'), { f: 'serif', s: 42, w: 400, l: .2, c: c.ink, a: 'middle' }) : ''); } },
  { id: 'header', name: 'Header', level: BARS, plate: 'head', foot: 48, colors: [T.charcoal, T.white, T.royal],
    art(v, c, k) { const h = nm(v) ? 82 : 26, q = v > 2 ? 86 : h + 6; return box(0, 0, 1920, h, c.bar) + box(0, h, 1920, 5, c.acc) + box(0, 1068, 1920, 12, c.bar) + (v > 1 ? `<circle cx="124" cy="${q}" r="75" fill="${c.bar}"/>` + mark(k, 124, q, 65, { ink: c.ink, field: c.bar, on: c.bar, light: c.light }) : '') + (nm(v) ? say(v === 2 ? 226 : 56, mid(h / 2, 39), { s: 39, w: 600, l: .14, c: c.ink }) : ''); } },
  { id: 'split', name: 'Split Bar', level: BARS, plate: 'left', foot: 118, colors: [{ ...T.charcoal, name: 'Charcoal & Blue', two: '#2a63ad', acc: '#6ea2e6' }, { ...T.navy, name: 'Navy & Gold', two: '#a9853f', acc: '#d9b872' }, { ...T.black, id: 'burgundy', name: 'Black & Burgundy', ink: '#ffffff', two: '#7a2333', acc: '#dba3a9' }],
    art(v, c, k) { const h = nm(v) ? 84 : 30, y = 1080 - h, o = { s: 39, w: 660, l: .12, c: '#ffffff' }, q = 156, x = v > 1 ? q : 0, w = nm(v) ? wide(o) + 84 : 560; return box(0, y, 1920, h, c.bar, 0, .94) + box(x, y, w, h, c.two) + (v > 1 ? box(0, 1080 - q, q, q, c.bar) + mark(k, q / 2, 1080 - q / 2, 61, { ink: '#ffffff', on: c.bar }) : '') + (nm(v) ? say(x + 42, mid(1080 - h / 2, 39), o) : ''); } },
  { id: 'slant', name: 'Slant', level: BARS, plate: 'slash', foot: 118, colors: [{ ...T.navy, id: 'navy', name: 'Navy & Sky', acc: '#7fb0e6' }, { ...T.charcoal, id: 'gold', name: 'Charcoal & Gold', acc: '#cfa95a' }, { ...T.white, name: 'White & Red', id: 'red', acc: '#b3262f' }],
    art(v, c, k) { const h = nm(v) ? 88 : 34, y = 1080 - h, a = h * .5, o = { s: 40, w: 660, l: .12, c: c.ink }, x = v === 2 ? 212 : 52, w = nm(v) ? x + wide(o) + 62 : 560, q = v > 2 ? 990 : y + 2, sl = (x0, w1) => `M${R(x0 + a)} ${y}h${w1}L${R(x0 + w1)} 1080h-${w1}Z`; return box(0, 1070, 1920, 10, c.bar) + fill(`M0 ${y}H${R(w + a)}L${R(w)} 1080H0Z`, c.bar) + fill(sl(w + 12, 22), c.acc) + fill(sl(w + 46, 8), c.acc) + (v > 1 ? `<circle cx="112" cy="${q}" r="76" fill="${c.bar}"/>` + mark(k, 112, q, 66, { ink: c.ink, field: c.bar, on: c.bar, light: c.light }) : '') + (nm(v) ? say(x, mid(1080 - h / 2, 40), o) : ''); } },
  { id: 'arc', name: 'Arc', level: BARS, plate: 'crest', foot: 132, colors: [T.navy, T.burgundy, T.ivory],
    art(v, c, k) { const e = nm(v) ? 1040 : 1062, t = nm(v) ? 906 : 990, q = v > 2 ? 994 : 944, d = `M0 ${e}Q960 ${t} 1920 ${e}`; return fill(d + 'V1080H0Z', c.bar) + line(d, c.acc, 5) + (v > 1 ? `<circle cx="960" cy="${q}" r="${v > 2 ? 78 : 66}" fill="${c.bar}"/>` + mark(k, 960, q, v > 2 ? 68 : 57, { ink: c.ink, field: c.bar, on: c.bar, light: c.light }) : '') + (nm(v) ? say(960, v === 2 ? 1060 : 1044, { s: 39, w: 580, l: .17, c: c.ink, a: 'middle' }) : ''); }, footMark: 206 },
  { id: 'float', name: 'Floating Bar', level: BARS, plate: 'pill', foot: 128, colors: [T.charcoal, T.white, T.navy],
    art(v, c, k) { const h = 74, y = 972; return nm(v) ? box(40, y, 1840, h, c.bar, h / 2, .96) + (v > 1 ? `<circle cx="98" cy="${y + h / 2}" r="62" fill="${c.bar}"/>` + mark(k, 98, y + h / 2, 53, { ink: c.ink, field: c.bar, on: c.bar, light: c.light }) : '') + say(v === 2 ? 188 : 86, mid(y + h / 2, 38), { s: 38, w: 600, l: .14, c: c.ink }) : box(40, 1022, 1840, 22, c.bar, 11, .96) + (v > 1 ? `<circle cx="116" cy="986" r="76" fill="${c.bar}"/>` + mark(k, 116, 986, 66, { ink: c.ink, field: c.bar, on: c.bar, light: c.light }) : ''); } },
  { id: 'layers', name: 'Layers', level: BARS, plate: 'stack', foot: 134, colors: [{ ...T.navy, name: 'Navy & Sky', two: '#4f7fb5', acc: '#8fb7e4' }, { ...T.pine, name: 'Pine & Sand', two: '#b79f6b', acc: '#cfb981' }, { ...T.charcoal, name: 'Charcoal & Silver', two: '#8b95a3', acc: '#b9c1cc' }],
    art(v, c, k) { const h = nm(v) ? 82 : 30, y = 1080 - h, o = { s: 39, w: 600, l: .14, c: c.ink }, x = v === 2 ? 224 : 56, w = nm(v) ? x + wide(o) + 70 : 760, q = v > 2 ? 986 : y - 4; return box(0, y - 20, w + 180, h + 20, c.two, 0, .55) + box(0, y - 10, w + 90, h + 10, c.two, 0, .8) + box(0, y, w, h, c.bar) + box(w, 1070, 1920 - w, 10, c.bar) + (v > 1 ? `<circle cx="118" cy="${q}" r="75" fill="${c.bar}"/>` + mark(k, 118, q, 65, { ink: c.ink, field: c.bar, on: c.bar }) : '') + (nm(v) ? say(x, mid(1080 - h / 2, 39), o) : ''); } },

  { id: 'corner-edge', name: 'Corner Edge', level: SIDES, plate: 'corner', foot: 116, colors: [T.burgundy, T.navy, T.ivory],
    art(v, c, k) { const t = 22, h = nm(v) ? 82 : 22; return fill(`M0 0H${t}V${1080 - h}H1920V1080H0Z`, c.bar) + (v > 1 ? fill(`M0 884H132a44 44 0 0 1 44 44V1080H0Z`, c.bar) + mark(k, 90, 982, 66, { ink: c.ink, on: c.bar, light: c.light }) : '') + (nm(v) ? say(v === 2 ? 206 : 48, mid(1080 - h / 2, 40), { s: 40, w: 580, l: .15, c: c.ink }) : ''); } },
  { id: 'side-rail', name: 'Side Rail', level: SIDES, plate: 'rail', foot: 58, colors: [T.charcoal, T.white, T.royal],
    art(v, c, k) { const w = nm(v) ? 88 : 30, o = { s: 39, w: 600, l: .18, c: c.ink }, tw = nm(v) ? wide(o) : 0, y = v === 2 ? 884 : 1032; const out = box(0, 0, w, 1080, c.bar) + box(w, 0, 4, 1080, c.acc) + (v > 1 ? `<circle cx="84" cy="980" r="76" fill="${c.bar}"/>` + mark(k, 84, 980, 66, { ink: c.ink, field: c.bar, on: c.bar, light: c.light }) : ''); if (!nm(v)) return out; const s = say(0, 0, o); boxes.pop(); boxes.push([w / 2 - 14, y - tw, 28, tw]); return out + `<g transform="translate(${R(mid(w / 2, 39))} ${y}) rotate(-90)">${s}</g>`; } },
  { id: 'corner-card', name: 'Corner Card', level: SIDES, plate: 'card', foot: 58, colors: [T.navy, T.white, T.charcoal],
    art(v, c, k) { const o = { s: 34, w: 660, l: .1, c: c.ink }, A = ['VICTORY WORLD', 'OUTREACH'], tw = nm(v) ? Math.max(...A.map((t) => wide({ ...o, t }))) : 0, r = 53, W = v > 2 ? 2 * r + 44 : 34 + (v === 2 ? 2 * r + 24 : 0) + tw + 36, H = 136, x = 1920 - 40 - W, y = 40, x1 = x + 34 + (v === 2 ? 2 * r + 24 : 0); return box(0, 1056, 1920, 24, c.bar) + box(0, 1051, 1920, 5, c.acc) + (v ? box(x, y, W, H, c.bar, 20, .97) : '') + (v > 1 ? mark(k, R(v > 2 ? x + W / 2 : x + 34 + r - 6), y + H / 2, r, { ink: c.ink, on: c.bar, light: c.light }) : '') + (nm(v) ? A.map((t, i) => say(x1, y + 58 + i * 45, { ...o, t })).join('') : ''); } },
  { id: 'lockup', name: 'Lockup', front: 1, level: SIDES, plate: 'bar', foot: 62, colors: W3,
    art(v, c, k) { const L = NAME.split(' '), o = { s: 43, w: 640, l: .1, c: c.line }, r = 64, x = v === 2 ? 56 + 2 * r + 30 : 60, y = 894; return shade(700, 1080, .72) + (v > 2 ? '' : box(x, y, 5, 136, c.line)) + (v ? '' : box(x, y + 131, 1800, 5, c.line)) + (v > 1 ? mark(k, 56 + r, y + 68, r, { ink: c.line }) : '') + (nm(v) ? L.map((t, i) => say(x + 34, y + 31 + i * 52, { ...o, t })).join('') : ''); } },
  { id: 'underline', name: 'Underline', level: SIDES, plate: 'dash', foot: 60, colors: [LINE('gold', 'Gold', '#d8b56a'), LINE('blue', 'Blue', '#6fa5e8', '#101a28'), LINE('red', 'Red', '#e0565b')],
    art(v, c, k) { const o = { s: 42, w: 640, l: .11, c: '#ffffff' }, r = 50, x = v === 2 ? 56 + 2 * r + 24 : 56, tw = nm(v) ? wide(o) : 0; return shade(280, 0, .68) + (nm(v) ? box(x, 112, 132, 6, c.line) + say(x, 88, o) : v ? box(180, 83, 240, 6, c.line) : box(56, 56, 240, 6, c.line)) + (v > 1 ? mark(k, 56 + r, 86, r, { ink: '#ffffff' }) : '') + box(0, 1074, 1920, 6, c.line); } },
  { id: 'soft', name: 'Soft Shade', level: SIDES, plate: 'glass', foot: 106, colors: [{ ...LINE('black', 'Black', '#ffffff', '#0c0e12'), tint: '#05070b' }, { ...LINE('navy', 'Navy', '#ffffff', '#0c1a30'), tint: '#07132a' }, { ...LINE('plum', 'Plum', '#ffffff', '#2a1024'), tint: '#210a1c' }],
    art(v, c, k) { const o = { s: 38, w: 420, l: .34, st: 112, c: '#ffffff' }, r = 46, tw = nm(v) ? wide(o) : 0, all = v === 2 ? 2 * r + 28 + tw : v > 2 ? 2 * r : tw, x = 960 - all / 2; return shade(760, 1080, .88, c.tint) + shade(250, 0, .6, c.tint) + (v > 1 ? mark(k, R(x + r), 1026, r, { ink: '#ffffff' }) : '') + (nm(v) ? say(x + (v === 2 ? 2 * r + 28 : 0), mid(1028, 38), o) : ''); } },
];
for (const d of DESIGNS) { d.m = M; d.kit = { font: d.serif ? 'serif' : 'sans', bold: !d.serif, foot: d.footMark || d.foot, pad: [66, 30], song: [56, 22], pic: [18, 18] }; }

/* ---- the pieces that go with a design ----
   r: how round the corners are. a: how solid the color is. d: the line or strip on it. Everything but straight runs stays in the
   corners: the app keeps those as they are when a plate is made wider or higher (mediaFit "edges") */
const PLATE = {
  line: { r: 6, d: 'box' }, double: { d: 'double' }, corners: { d: 'cut' }, round: { r: 32, d: 'edge' }, open: { d: 'open' }, sides: { d: 'sides' }, over: { d: 'over' }, rails: { d: 'rails' },
  soft: { r: 20 }, flat: {}, notch: { r: 28 }, two: { d: 'two' }, right: { d: 'right' },
  under: { d: 'under' }, both: { d: 'both' }, head: { d: 'head' }, left: { d: 'left' }, slash: { d: 'slash' }, crest: { r: 20, d: 'head' }, pill: { r: 34 }, stack: { d: 'stack' },
  corner: { d: 'corner' }, rail: { d: 'rail' }, card: { r: 20, d: 'left' }, bar: { d: 'bar' }, dash: { d: 'dash' }, glass: { r: 14, a: .86 },
  // q: how round (or cut) each corner is, from the top left; e: a line all along the edge
  cap: { d: 'cap' }, hang: { d: 'hang' }, key: { q: [30, 30, 30, 30], cut: true, e: 4 }, quarter: { q: [70, 0, 0, 0], e: 4 }, railr: { d: 'railr' }, horizon: { d: 'horizon' }, bracket: { d: 'bracket' }, inset: { d: 'inset' },
  swoosh: { q: [0, 64, 0, 64], d: 'head' }, stage: { d: 'stage' }, cross2: { d: 'cross2' }, ribbon: { d: 'ribbon' }, capsule: { r: 46, d: 'edge' }, mast: { d: 'mast' }, pillar: { d: 'pillar' }, archp: { q: [80, 80, 0, 0], e: 4 },
};
// i: how far in the lines stand. k: how large it is all drawn. flip: what stands at the left goes to the right (the medallion is at the left of a name plate)
function deco(d, c, x, y, w, h, r, i, k, flip) {
  const L = c.line || c.acc, X = x + w, Y = y + h, q = (v) => Math.max(1, v * k), lx = (a, b) => flip ? X - a - b : x + a, V = (a, t, y0, y1) => box(lx(a, t), y0, t, y1 - y0, L);
  if (d === 'box') return `<rect x="${x + i}" y="${y + i}" width="${w - 2 * i}" height="${h - 2 * i}" rx="${Math.max(0, r - i)}" fill="none" stroke="${L}" stroke-width="${q(2.5)}"/>`;
  if (d === 'double') return [[i * .8, 2.6], [i * 1.35, 1.3]].map(([j, t]) => `<rect x="${x + j}" y="${y + j}" width="${w - 2 * j}" height="${h - 2 * j}" fill="none" stroke="${L}" stroke-width="${q(t)}"/>`).join('');
  if (d === 'edge') { const e = q(3); return line(round(x + e / 2, y + e / 2, w - e, h - e, Math.max(1, r - e / 2)), L, e); }
  if (d === 'cut') { const n = 40 * k; return line(`M${x + i} ${y + i + n}V${y + i}H${x + i + n}M${X - i - n} ${y + i}H${X - i}V${y + i + n}M${X - i} ${Y - i - n}V${Y - i}H${X - i - n}M${x + i + n} ${Y - i}H${x + i}V${Y - i - n}`, L, q(4)); }
  if (d === 'open') { const n = 110 * k, m = 34 * k; return line(flip ? `M${X - i - n} ${y + i}H${x + i}V${Y - i}H${X - i}V${y + i + m}` : `M${x + i + n} ${y + i}H${X - i}V${Y - i}H${x + i}V${y + i + m}`, L, q(3)); }
  if (d === 'sides') return V(i, q(3), y + i, Y - i) + box(flip ? x + i : X - i - q(3), y + i, q(3), h - 2 * i, L);
  if (d === 'rails') return box(x + i, y + i, w - 2 * i, q(2.5), L) + box(x + i, Y - i - q(2.5), w - 2 * i, q(2.5), L);
  if (d === 'over') return box(x, y, w, q(3.5), L);
  if (d === 'bar') return V(i * 1.7, q(5), y + i * 1.7, Y - i * 1.7);
  if (d === 'left') return V(0, q(10), y, Y);
  if (d === 'rail') return V(0, q(5), y, Y) + V(q(11), q(3), y, Y);
  if (d === 'right') return box(X - q(8), y, q(8), h, L);
  if (d === 'under') return box(x, Y - q(6), w, q(6), L);
  if (d === 'head') return box(x, y, w, q(5), L);
  if (d === 'both') return box(x, y, w, q(4), L) + box(x, Y - q(4), w, q(4), L);
  if (d === 'two') { const t = q(8); return fill(flip ? `M${X} ${y}H${x}L${x + t} ${y + t}H${X - t}V${Y - t}L${X} ${Y}Z` : `M${x} ${y}H${X}L${X - t} ${y + t}H${x + t}V${Y - t}L${x} ${Y}Z`, c.two || L); }
  if (d === 'stack') return box(x, Y - q(12), w, q(12), c.two || L) + box(x, Y - q(12), w, q(3), L);
  if (d === 'corner') { const t = q(8), a = 84 * k, n = Math.min(h * .4, 66 * k); return box(lx(0, t), Y - n, t, n, L) + box(lx(0, a), Y - t, a, t, L); }
  if (d === 'cap') return box(x, y, w, q(8), L) + box(x, Y - q(2), w, q(2), L);
  if (d === 'hang') return box(x, Y - q(8), w, q(8), L) + box(x, Y - q(17), w, q(2.5), L);
  if (d === 'railr') { const a = (t, o) => box(flip ? x + o : X - t - o, y, t, h, L); return a(q(9), 0) + a(q(3), q(15)); }
  if (d === 'horizon') return box(x, y + i, w, q(3), L);
  if (d === 'bracket') { const n = 46 * k; return line(`M${x + i + n} ${y + i}H${x + i}V${Y - i}H${x + i + n}M${X - i - n} ${y + i}H${X - i}V${Y - i}H${X - i - n}`, L, q(5)); }
  if (d === 'inset') return [[q(4), 8], [q(16), 2]].map(([j, t]) => `<rect x="${x + j}" y="${y + j}" width="${w - 2 * j}" height="${h - 2 * j}" fill="none" stroke="${L}" stroke-width="${q(t)}"/>`).join('');
  if (d === 'stage') { const n = Math.min(h * .4, 54 * k); return line(`M${x} ${Y - n}V${Y}H${X}V${Y - n}`, L, 2 * q(7)); }
  if (d === 'cross2') return box(x + i, y, q(2.5), h, L) + box(X - i - q(2.5), y, q(2.5), h, L) + box(x, y + i, w, q(2.5), L) + box(x, Y - i - q(2.5), w, q(2.5), L);
  if (d === 'ribbon') return V(0, q(22), y, Y) + V(q(27), q(2.5), y, Y);
  if (d === 'mast') return box(x, y, w, q(6), L) + box(x, y + q(11), w, q(2), L) + box(x, Y - q(6), w, q(6), L) + box(x, Y - q(13), w, q(2), L);
  if (d === 'pillar') return box(x, y, q(11), h, L) + box(X - q(11), y, q(11), h, L);
  if (d === 'dash') return box(lx(i * 1.7, 84 * k), Y - i * .7 - q(5), 84 * k, q(5), L);
  if (d === 'slash') { const s = Math.min(26 * k, h * .4), y0 = Y - i * .6 - s, x0 = X - i - 40 * k; return [[0, 13], [21, 5]].map(([a, t]) => fill(`M${x0 + a * k + s / 2} ${y0}h${t * k}l${-s / 2} ${s}h${-t * k}Z`, L)).join(''); }
  return '';
}
const inside = (path, what) => { const id = 'c' + (seq++); return `<clipPath id="${id}"><path d="${path}" clip-rule="evenodd"/></clipPath><g clip-path="url(#${id})">${what}</g>`; };
const rect = (x, y, w, h, r) => r ? round(x, y, w, h, r) : `M${x} ${y}h${w}v${h}h${-w}Z`;
function corners(x, y, w, h, [a, b, c, d], cut) { const A = (r, sx, sy) => !r ? '' : cut ? `l${sx * r} ${sy * r}` : `a${r} ${r} 0 0 1 ${sx * r} ${sy * r}`; return `M${x + a} ${y}H${x + w - b}${A(b, 1, 1)}V${y + h - c}${A(c, -1, 1)}H${x + d}${A(d, -1, -1)}V${y + a}${A(a, 1, -1)}Z`; }
function panel(c, p, x, y, w, h, i) { const s = PLATE[p], r = s.r || 0, path = s.q ? corners(x, y, w, h, s.q.map((v) => Math.min(v, h * .4)), s.cut) : rect(x, y, w, h, r); return fill(path, c.bar, s.a) + inside(path, deco(s.d, c, x, y, w, h, r, i || 12, 1) + (s.e ? line(path, c.line || c.acc, 2 * s.e) : '')); }
const INSET = { plate: 13, song: 11, picture: 7 };
// round a small camera: open in the middle (w by h), with a border in the color of the plates
const CAM = { m: 12, b: 14 };
function camera(c, p, w, h) { const s = PLATE[p], { m, b } = CAM, r = s.r >= 14 ? s.r : 0, W = w + 2 * (m + b), H = h + 2 * (m + b), ring = rect(m, m, W - 2 * m, H - 2 * m, r) + ' ' + rect(m + b, m + b, w, h, r ? r - b * .7 : 0);
  return { svg: fill(ring, c.bar) + inside(ring, deco(s.d, c, m, m, W - 2 * m, H - 2 * m, r, 5, 1)), w: W, h: H, win: [m + b - 2, m + b - 2, m + b - 2, m + b - 2, r ? r - b * .7 + 2 : 0] }; }
// the plate for the church's name with a seat for the medallion, drawn as NPLATE in lt.html says
function nameplate(c, p) { const N = SEAT, s = PLATE[p], W = N.w + 2 * N.m, H = 2 * N.r + 16 + 2 * N.m, cx = N.m + N.r + 4, cy = H / 2, r = s.r >= 14 ? Math.min(N.h / 2, s.r) : 0, w = W - N.m - cx, y = cy - N.h / 2, path = rect(cx, y, w, N.h, r);
  return { svg: fill(path, c.bar) + inside(path, deco(s.d, c, cx, y, w, N.h, r, 6, .8, true)) + `<circle cx="${cx}" cy="${cy}" r="${N.r}" fill="${c.bar}"/>` + (c.line ? `<circle cx="${cx}" cy="${cy}" r="${N.r - 1.5}" fill="none" stroke="${c.line}" stroke-width="3"/>` : ''), w: W, h: H }; }

// the picture of a design: {svg, keep: the places of the name and the medallion, [x, y, w, h] each}
function frame(d, c, ver) { boxes = []; const one = /^m-/.test(ver), v = ver === 'blank' ? 0 : ver === 'name' ? 1 : one ? 3 : 2, svg = d.art(v, c, one ? ver.slice(2) : ver); return { svg, w: 1920, h: 1080, keep: boxes.map((b) => b.map(Math.round)) }; }
module.exports = { NAME, M, SEAT, SHAPES, INSET, MARKS, VERS, LEVELS, DESIGNS, PLATE, frame, panel, camera, nameplate, mark, all: () => DESIGNS.flatMap((f) => f.colors.map((c) => ({ f, c, id: f.id + '-' + c.id, name: f.name + ', ' + c.name }))) };
