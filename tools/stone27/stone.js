// Stone, for the frames of "2027 Stream" that are cut from it: marble with veins, drawn dot by dot once; a gold line along the cut;
// and light that goes through the veins and along the line while the frame is up.
'use strict';
const P = require('../newyear30/pen.js'), { TAU, LOOP, H, dice, clamp, mix, ease, tint, see, disc, lin, rad, glow, canvas, lay, once, memo, way, along, font, word } = P;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
// noise: a table of 256 by 256 numbers, smooth between them; and the sum of finer and finer ones
const table = (seed) => memo('table' + seed, () => { const q = dice(seed * 7919 + 13), a = new Float32Array(65536); for (let i = 0; i < 65536; i++) a[i] = q(); return a; });
const noise = (L, x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = u * u * (3 - 2 * u), z = v * v * (3 - 2 * v), p = (j & 255) << 8, q = ((j + 1) & 255) << 8, a = i & 255, b = (i + 1) & 255, m = L[p | a] + (L[p | b] - L[p | a]) * s, n = L[q | a] + (L[q | b] - L[q | a]) * s; return m + (n - m) * z; };
const fbm = (L, x, y, o) => { let s = 0, a = .5, n = 0; while (o--) { s += a * noise(L, x, y); n += a; a *= .5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; } return s / n; };
const smooth = (a, b, v) => ease((v - a) / (b - a));
const canvasR = (w, h) => { const c = canvas(w, h); c.x = c.getContext('2d', { willReadFrequently: true }); return c; };
/* A slab over all of the picture, where cut(g) draws it (even-odd). S:
     seed, base  [dark, middle, light]: the clouds in it;  size  how large they are
     veins       [{ size, w, warp, amt, c: [from, to], light }]: light: the ones light goes through
     calm        [[x, y, w, h], ...]: where words stand; hush: what is left of the veins there
   gives { c: the slab, v: its veins alone, in white } */
const slab = (key, k, S, cut) => memo('slab' + key + '@' + k, () => {
  const W = 1920 * k, HH = 1080 * k, c = canvasR(W, HH), g = c.x; g.scale(k, k); g.fillStyle = '#fff'; cut(g); g.fill('evenodd'); const im = g.getImageData(0, 0, W, HH), a = im.data, v = canvasR(W, HH), iv = v.x.createImageData(W, HH), b = iv.data;
  const L = table(S.seed), M = table(S.seed + 1), N = table(S.seed + 2), base = S.base.map(rgb), size = S.size || 420, veins = S.veins.map((q, i) => ({ ...q, a: rgb(q.c[0]), b: rgb(q.c[1]), T: table(S.seed + 5 + i) })), calm = S.calm || [], hush = S.hush == null ? .12 : S.hush, grain = S.grain == null ? 5 : S.grain;
  for (let j = 0, i = 0; j < HH; j++) for (let n = 0; n < W; n++, i += 4) { if (!a[i + 3]) continue; const X = n / k, Y = j / k;
    const wx = fbm(M, X / 330 + 3, Y / 330 + 7, 4), wy = fbm(N, X / 330 + 11, Y / 330 + 1, 4), cl = clamp((fbm(L, X / size + 2.2 * wx, Y / size + 2.2 * wy, 5) - .28) / .44), lo = cl < .5 ? base[0] : base[1], hi = cl < .5 ? base[1] : base[2], f = cl < .5 ? cl * 2 : cl * 2 - 1;
    let r = lo[0] + (hi[0] - lo[0]) * f, e = lo[1] + (hi[1] - lo[1]) * f, d = lo[2] + (hi[2] - lo[2]) * f, li = 0, still = 1; for (const [x0, y0, w0, h0] of calm) still = Math.min(still, 1 - smooth(-34, 6, Math.min(X - x0, x0 + w0 - X)) * smooth(-26, 4, Math.min(Y - y0, y0 + h0 - Y))); const loud = hush + (1 - hush) * still;
    for (const q of veins) { const u = fbm(q.T, X / q.size + q.warp * wx, Y / q.size * (q.flat || 1) + q.warp * wy, 4), gate = noise(q.T, X / q.size * .9 + 40, Y / q.size * .9 + 40), wd = q.w * (.25 + 1.5 * gate * gate), z = 1 - Math.abs(u * 2 - 1) / wd; if (z <= 0) continue; const p = Math.min(1, z * 1.7) * smooth(.16, .5, gate) * q.amt * loud; if (p <= 0) continue; const m = noise(N, X / 26, Y / 26), R = q.a[0] + (q.b[0] - q.a[0]) * m, G = q.a[1] + (q.b[1] - q.a[1]) * m, B = q.a[2] + (q.b[2] - q.a[2]) * m; r += (R - r) * p; e += (G - e) * p; d += (B - d) * p; if (q.light) li = Math.max(li, p); }
    const gr = (noise(L, X * .9, Y * .9) - .5) * grain; a[i] = r + gr; a[i + 1] = e + gr; a[i + 2] = d + gr; if (li > .02) { b[i] = b[i + 1] = b[i + 2] = 255; b[i + 3] = li * a[i + 3]; } }
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, HH); g.putImageData(im, 0, 0); v.x.putImageData(iv, 0, 0); return { c, v: v }; });
// light in the veins: paint(g) says where it is
const inVeins = (x, k, s, paint, a) => { const c = memo('vt@' + k, () => canvasR(1920 * k, 1080 * k)), g = c.x; g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, c.width, c.height); g.setTransform(k, 0, 0, k, 0, 0); paint(g); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-in'; g.drawImage(s.v, 0, 0); g.globalCompositeOperation = 'source-over'; x.save(); x.globalAlpha = a == null ? 1 : a; lay(x, k, c, 0, 0); x.restore(); };
// a ring of light, r from the middle, w wide
const ring = (g, X, Y, r, w, c, a) => { if (a <= .003) return; const o = r + w, i = Math.max(0, r - w), f = (v) => clamp(v / o, 0, 1); const G = g.createRadialGradient(X, Y, 0, X, Y, o); G.addColorStop(0, see(c, i ? 0 : a * .5)); G.addColorStop(f(i), see(c, i ? 0 : a * .5)); G.addColorStop(f(r), see(c, a)); G.addColorStop(1, see(c, 0)); g.fillStyle = G; g.fillRect(0, 0, 1920, 1080); };
// the points of a line moved to its side (out of an opening that goes round as the clock does)
const off = (p, d, closed) => p.map((v, i) => { const n = p.length, a = closed ? p[(i + n - 1) % n] : p[Math.max(0, i - 1)], b = closed ? p[(i + 1) % n] : p[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [v[0] + (b[1] - a[1]) / l * d, v[1] - (b[0] - a[0]) / l * d]; });
// a glow along the line that was just drawn: W wide, a at its middle, without a step in it
const soft = (g, W, c, a, n) => { n = n || 12; let had = 0; for (let i = 0; i < n; i++) { const want = a * ((i + 1) / n) ** 1.7; g.strokeStyle = see(c, (want - had) / (1 - had)); g.lineWidth = W * (1 - i / n); g.stroke(); had = want; } };
// the places of the name and the year, laid down again over the light that went by: c is what stands still
const quiet = (x, k, key, c, at) => { const m = memo('quiet' + key + '@' + k, () => { const q = canvasR(1920 * k, 1080 * k), g = q.x; g.filter = 'blur(' + 7 * k + 'px)'; g.fillStyle = '#fff'; for (const [X, Y, w, h] of at) g.fillRect(X * k, Y * k, w * k, h * k); g.filter = 'none'; g.globalCompositeOperation = 'source-in'; g.drawImage(c, 0, 0); return q; }); lay(x, k, m, 0, 0); };
const line = (g, p, closed, join) => { if (join !== false) g.beginPath(); p.forEach((v, i) => i ? g.lineTo(v[0], v[1]) : g.moveTo(v[0], v[1])); if (closed) g.closePath(); };
const GOLD = ['#a87b2c', '#f7dfa3', '#c99a45', '#fbe6ae', '#b98a37'], gold = (g, a, b, c, d, st) => lin(g, a || 0, b || 0, c == null ? 1920 : c, d || 0, ...(st || GOLD));
// a light along a way: its middle at s, len to each side
const light = (x, w, s, len, c, lw, a, open) => { x.save(); x.lineCap = 'butt'; x.lineJoin = 'round'; const n = 24, A = Math.min(.985, a == null ? 1 : a); let had = 0; x.lineWidth = lw; for (let i = 0; i < n; i++) { const h = len * (1 - i / n), want = A * ease((i + 1) / n); let p = s - h, q = s + h; if (open) { p = Math.max(0, p); q = Math.min(w.L, q); } if (q - p > .5) { along(x, w, p, q, null, 6); x.strokeStyle = see(c, (want - had) / (1 - had)); x.stroke(); } had = want; } if (!open || (s > 0 && s < w.L)) { const [X, Y] = w.at(s), v = clamp(Math.min(X, 1920 - X) / 30) * clamp(Math.min(Y, 1080 - Y) / 16); glow(x, X, Y, lw * 11, c, .55 * A * v); } x.restore(); };
// a slab laid down: its shade on the picture, a gloss, light on the edge of the cut, the gold line. rims: [[points, closed, how wide], ...]
const laid = (g, k, s, cut, rims, o) => { o = o || {}; g.save(); g.shadowColor = 'rgba(2,4,10,.58)'; g.shadowBlur = 18 * k; g.shadowOffsetY = 3 * k; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(s.c, 0, 0); g.restore();
  g.save(); cut(g); g.clip('evenodd'); const W = o.white ? .30 : .10; g.fillStyle = lin(g, 0, 0, 1920, 1080, 'rgba(255,255,255,0)', [.16, see('#ffffff', W)], [.24, 'rgba(255,255,255,0)'], [.52, 'rgba(255,255,255,0)'], [.61, see('#ffffff', W * .8)], [.70, 'rgba(255,255,255,0)'], [.9, see('#ffffff', W * .6)], [1, 'rgba(255,255,255,0)']); g.fillRect(0, 0, 1920, 1080); g.lineJoin = 'round'; for (const [p, closed] of rims) { line(g, p, closed); soft(g, 34, '#fff0d2', .15); } g.restore();
  g.lineJoin = 'round'; for (const [p, closed, w, st] of rims) { line(g, p, closed); g.strokeStyle = 'rgba(20,12,2,.55)'; g.lineWidth = (w || 4) + 2; g.stroke(); line(g, p, closed); g.strokeStyle = gold(g, 0, 0, 1920, 500, st || o.metal); g.lineWidth = w || 4; g.stroke(); } };
// a seat for the medallion, and the year
const seat = (g, [X, Y, r], c, m) => { disc(g, X, Y, r + 6, lin(g, X - r, Y - r, X + r, Y + r, ...(m || GOLD))); disc(g, X, Y, r + 3.5, c || '#0d0d10'); };
const year = (g, X, Y, px, f, c, o) => { o = o || {}; font(g, o.w || 700, px, '"LTE ' + (f || 'Cinzel') + '"', o.al || 'right'); g.letterSpacing = (o.sp == null ? 3 : o.sp) + 'px'; if (o.shade !== false) { g.save(); g.shadowColor = o.shade || 'rgba(0,0,0,.6)'; g.shadowBlur = 8; word(g, '2027', X, Y, c); g.restore(); } word(g, '2027', X, Y, c); g.letterSpacing = '0px'; };
// how strong something is that comes and goes: 0 at a and d, 1 from b to c
const swell = (v, a, b, c, d) => ease((v - a) / (b - a)) * (1 - ease((v - c) / (d - c)));
// two beats and a rest, n times in the loop
const heart = (t, n) => { const u = ((t / LOOP * n) % 1 + 1) % 1, b = (c, w) => Math.exp(-(((u - c) / w) ** 2)); return clamp(b(.14, .045) + .62 * b(.30, .06)); };
module.exports = { ...P, rgb, table, noise, fbm, smooth, canvasR, slab, inVeins, ring, off, soft, quiet, line, GOLD, gold, light, laid, seat, year, swell, heart };
