// What the ten frames of the pack "New Year Revival" (January 3-6, 2027) share, all taken from the church's flyer: its colors,
// its lettering (traced: letters.json), its tiles and its cloth. On tools/quiet27/grace.js
'use strict';
const fs = require('fs'), path = require('path'), S = require('../quiet27/grace.js');
const { TAU, clamp, mix, ease, wave, beat, see, tint, dice, once, lay, lin, rad, glow, disc, rr, poly } = S;
const LET = JSON.parse(fs.readFileSync(path.join(__dirname, 'letters.json'), 'utf8'));
const PAL = { navy: '#001127', ink: '#000917', deep: '#04233a', teal: '#0d475b', teal2: '#1e5f79', blue: '#2274a8', sky: '#4981b2', mid: '#6a9ac4', soft: '#87abcd', aqua: '#9dd7e5', cream: '#e9e8e3', paper: '#f9f9f9', gold: '#cb9614', brush: '#dbb04a', light: '#f0cf7c' };
const SANS = 'Schibsted Grotesk', HAND = 'Covered By Your Grace';
// ---- the flyer's own words: newyear, revival, january (JANUARY 3-6)
const P = {}, pathOf = (n) => P[n] || (P[n] = (() => { const p = new Path2D(), w = LET[n]; for (const r of w.rings) { r.forEach(([a, b], i) => i ? p.lineTo(a, b) : p.moveTo(a, b)); p.closePath(); } return p; })());
const size = (n) => { const b = LET[n].box; return [b[2] - b[0], b[3] - b[1]]; };
// n at X, Y (its upper left corner; al 'center' or 'right': X is its middle or its right end), w wide; gives back how high it is. fill: a color or a gradient (made for the places on the screen)
const word = (x, n, X, Y, w, fill, al) => { const [a, b] = size(n), s = w / a; if (al === 'center') X -= w / 2; if (al === 'right') X -= w; x.save(); x.fillStyle = fill; x.beginPath(); const q = new Path2D(); q.addPath(pathOf(n), new DOMMatrix([s, 0, 0, s, X, Y])); x.fill(q, 'evenodd'); x.restore(); return b * s; };
// the same as a way, to clip with it or to draw its edge: x.clip(wordPath(...), 'evenodd')
const wordPath = (n, X, Y, w, al) => { const [a] = size(n), s = w / a; if (al === 'center') X -= w / 2; if (al === 'right') X -= w; const q = new Path2D(); q.addPath(pathOf(n), new DOMMatrix([s, 0, 0, s, X, Y])); return q; };
// "New year" over "REVIVAL" as on the flyer, w wide (that is the width of REVIVAL); its height is LOCK * w. al as above
const LOCK = (449.66 - 116.61) / 783.09, lockup = (x, X, Y, w, script, serif, al) => { if (al === 'center') X -= w / 2; if (al === 'right') X -= w; const s = w / 783.09; word(x, 'revival', X, Y + (327.06 - 116.61) * s, w, serif); word(x, 'newyear', X + (1025.43 - 968.49) * s, Y, 675.04 * s, script); return LOCK * w; };
// plain words in the flyer's kind of letters. o: {w: weight, al, sp: room between letters as part of the size, font}
const text = (x, s, X, Y, px, fill, o) => { o = o || {}; x.save(); x.font = (o.w || 800) + ' ' + px + "px 'LTE " + (o.font || SANS) + "'"; x.textAlign = o.al || 'left'; x.textBaseline = 'alphabetic'; x.letterSpacing = (o.sp == null ? .05 : o.sp) * px + 'px'; x.fillStyle = fill; x.fillText(s, X + (o.al === 'center' ? (o.sp == null ? .05 : o.sp) * px / 2 : 0), Y); const m = x.measureText(s).width; x.restore(); return m; };
// ---- the cloth of the flyer: fine slanting threads and a soft unevenness, grey about the middle, to lay over flat color
let cloth = null; const clothOf = () => { if (cloth) return cloth; const n = 768, c = S.canvas(n, n), g = c.getContext('2d'), im = g.createImageData(n, n), r = dice(77), low = new Float32Array(4096), L = (a, b) => low[((b & 63) << 6) + (a & 63)]; for (let i = 0; i < 4096; i++) low[i] = r(); const thread = Float32Array.from({ length: n }, () => r()); for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const u = a / 12, v = b / 12, i = Math.floor(u), j = Math.floor(v), f = ease(u - i), h = ease(v - j), soft = mix(mix(L(i, j), L(i + 1, j), f), mix(L(i, j + 1), L(i + 1, j + 1), f), h), d = (a + b) % n, t = .5 + .5 * Math.sin((a + b) * TAU / 6), q = (t - .5) * .55 + (thread[d] - .5) * .3 + (soft - .5) * .5 + (r() - .5) * .55, o = (b * n + a) * 4, on = q > 0 ? 255 : 0; im.data[o] = im.data[o + 1] = im.data[o + 2] = on; im.data[o + 3] = Math.min(255, Math.abs(q) * 120); } g.putImageData(im, 0, 0); return cloth = c; };
// lays the cloth over a box (a: how strong, 0 to 1; .35 is as on the flyer)
const fabric = (x, X, Y, w, h, a) => { x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip(); x.globalAlpha = a == null ? .35 : a; x.fillStyle = x.createPattern(clothOf(), 'repeat'); x.translate(X, Y); x.scale(.62, .62); x.fillRect(0, 0, w / .62, h / .62); x.restore(); };
// ---- the tiles of the flyer: s wide, upper left corner X, Y, turned by turn (1: a quarter). c: the colors [ground, a, b, c]
const TILES = {
  plain: () => {},
  ring: (x, s, c) => { disc(x, 0, 0, s * .5 + s * .125, c[1]); disc(x, 0, 0, s * .385 + s * .0, c[2]); },                 // a quarter ring round a corner, filled
  arch: (x, s, c) => { disc(x, s, s, s, c[1]); disc(x, s, s, s * .79, c[2]); if (c[3]) disc(x, s, s, s * .5, c[3]); },       // the large bow at the upper left
  moon: (x, s, c) => { x.fillStyle = c[1]; x.fillRect(0, s / 2, s, s / 2); x.beginPath(); x.arc(s / 2, s / 2, s * .22, Math.PI, 0); x.fillStyle = c[2]; x.fill(); x.beginPath(); x.arc(s / 2, s / 2, s * .22, 0, Math.PI); x.fillStyle = c[3] || c[0]; x.fill(); },   // the round one, half in each color
  tri: (x, s, c) => poly(x, [[0, s], [s, 0], [s, s]], c[1]),
  two: (x, s, c) => { disc(x, 0, 0, s * .5, c[1]); disc(x, 0, 0, s * .385, c[2]); disc(x, s, s, s * .5, c[1]); disc(x, s, s, s * .385, c[2]); },   // two rings across, the one at the bottom of the flyer
  half: (x, s, c) => { x.fillStyle = c[1]; x.fillRect(0, s / 2, s, s / 2); },
  dot: (x, s, c) => { disc(x, s / 2, s / 2, s * .3, c[1]); if (c[2]) disc(x, s / 2, s / 2, s * .15, c[2]); },
  leaf: (x, s, c) => { x.beginPath(); x.moveTo(0, 0); x.arcTo(s, 0, s, s, s); x.lineTo(s, s); x.arcTo(0, s, 0, 0, s); x.closePath(); x.fillStyle = c[1]; x.fill(); } };
const tile = (x, kind, X, Y, s, c, turn) => { x.save(); x.beginPath(); x.rect(X, Y, s, s); x.clip(); x.fillStyle = c[0]; x.fillRect(X, Y, s, s); x.translate(X + s / 2, Y + s / 2); x.rotate((turn || 0) * Math.PI / 2); if ((turn || 0) % 1) x.scale(1.0, 1.0); x.translate(-s / 2, -s / 2); TILES[kind](x, s, c); x.restore(); };
// on while a still is drawn: every tile then lies square
const REST = { on: false };
// quarter turns in a loop of 16 s: n of them (4, or 2 for a tile that looks the same half round), each `long` seconds, beginning at `off` (0 to 1 of the time between two)
const turns = (t, n, off, long) => { const gap = S.LOOP / n, u = ((t / gap + off) % n + n) % n, i = Math.floor(u), f = clamp((u - i) * gap / (long || 1.6)); return REST.on ? i : i + ease(f); };
// dry brush: a stroke of paint from [x0, y0] to [x1, y1], w wide, bristles to be seen at its ends. seed: which one; to (0 to 1): how far it is painted
const stroke = (x, x0, y0, x1, y1, w, color, seed, to) => { const r = dice(seed || 7), L = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0), n = Math.round(w / 1.6); x.save(); x.translate(x0, y0); x.rotate(a); x.lineCap = 'round'; x.strokeStyle = color; const bow = (r() - .5) * w * .5, end = to == null ? 1 : to; for (let i = 0; i < n; i++) { const v = (i + .5) / n - .5, e = Math.abs(v) * 2, s0 = L * (.0 + r() * .035 + e * e * .03), s1 = L * (1 - r() * .09 - e * e * .04 - (r() < .2 ? r() * .16 : 0)), y = v * w * (1 - .1 * e); if (s0 > end * L) continue; x.globalAlpha = .82 + r() * .18; x.lineWidth = w / n * (1.5 + r() * 1.1); let p = s0; const stop = Math.min(s1, end * L); while (p < stop) { const gap = r() < .16 + e * .25 && p > L * .35, q = Math.min(stop, p + L * (.12 + r() * .5)); x.beginPath(); for (let k = 0; k <= 8; k++) { const d = mix(p, q, k / 8), yy = y + Math.sin(d / L * Math.PI) * bow; k ? x.lineTo(d, yy) : x.moveTo(d, yy); } x.stroke(); p = q + (gap ? L * r() * .05 : 0); } } x.restore(); };
// paper: a soft, nearly white ground as on the flyer
const paper = (x, X, Y, w, h) => { x.fillStyle = PAL.paper; x.fillRect(X, Y, w, h); x.fillStyle = lin(x, X, Y, X + w, Y + h, 'rgba(255,255,255,0)', 'rgba(120,135,150,.07)'); x.fillRect(X, Y, w, h); };
module.exports = { ...S, PAL, SANS, HAND, size, word, wordPath, lockup, LOCK, text, fabric, TILES, tile, REST, turns, stroke, paper };
